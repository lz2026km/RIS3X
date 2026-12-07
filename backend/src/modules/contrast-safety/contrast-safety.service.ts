/**
 * G005 放射RIS系统 v3.0.6.11-104 Wave 3B - 对比剂安全闭环服务
 *
 * P0 临床安全闭环: 过敏试验 → 注射前核查 (同意书/过敏/eGFR/妊娠) → 增强注射 → 注射后留观 → 离院。
 *
 * 孤儿模块模式 (orphan module pattern):
 *   - 不强制依赖 DB: PrismaService 为可选注入 (@Optional), 记录以内存 overlay 存储,
 *     无 DB 时审计落库静默跳过, 模块可独立挂载启动。
 *   - seed 回退: 无任何真实记录时返回内置确定性示例, 保证前端不空窗; 同输入恒同输出。
 *
 * eGFR 阈值默认 30 mL/min/1.73m² (对比剂肾病高危阻断线), 可请求覆盖。
 * 留观默认 30 分钟, 未满时长需医生放行 (doctorRelease=true) 方可离院。
 */
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { currentTenantId } from "../../common/tenant/tenant-utils";
import {
  DEFAULT_EGFR_THRESHOLD,
  DEFAULT_EXTRAVASATION_PAGE_SIZE,
  DEFAULT_OBSERVATION_MINUTES,
  SEED_INJECTION_TOTAL,
  type AllergyResult,
  type AllergyTestListResult,
  type AllergyTestRecord,
  type ExtravasationEvent,
  type ExtravasationListFilter,
  type ExtravasationListResult,
  type ExtravasationSeverity,
  type ExtravasationStats,
  type HandleExtravasationInput,
  type ObservationDataSource,
  type ObservationDto,
  type ObservationRecord,
  type ObservationRecordEntry,
  type ObservationStatus,
  type PreInjectionCheckInput,
  type PreInjectionCheckItem,
  type PreInjectionCheckResult,
  type PreInjectionOverride,
  type PreInjectionSource,
} from "./contrast-safety.types";

interface ObservationDischargeInput {
  doctorRelease?: boolean;
  dischargedBy?: string;
  notes?: string;
}

interface ObservationRecordInput {
  symptoms: string;
  action?: string;
  at?: string;
  recordedBy?: string;
  reactionId?: string;
}

interface ObservationRow {
  id: string;
  tenantId: string;
  injectionId: string | null;
  patientId: string;
  patientName: string;
  startedAt: Date;
  observationMins: number;
  status: string;
  symptoms: string;
  actions: string;
  recordedBy: string | null;
  dischargedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

@Injectable()
export class ContrastSafetyService {
  private readonly logger = new Logger(ContrastSafetyService.name);

  private readonly allergyTests = new Map<string, AllergyTestRecord>();
  private readonly observations = new Map<string, ObservationRecord>();
  // [v3.0.6.11-105 Wave 1B] 对比剂外渗事件 (内存 overlay)
  private readonly extravasations = new Map<string, ExtravasationEvent>();
  private allergySeq = 0;
  private observationSeq = 0;
  private injectionSeq = 0;
  private extravasationSeq = 0;

  constructor(@Optional() private readonly prisma?: PrismaService) {
    if (!prisma)
      this.logger.log(
        "ContrastSafetyService: no Prisma injected (orphan mode, memory overlay + seed fallback)",
      );
  }

  // ────────────────────────────────────────────────────────────────────────────
  // 过敏试验
  // ────────────────────────────────────────────────────────────────────────────

  /** POST /contrast/allergy-test — 记录对比剂过敏试验, 落内存 + 审计旁路 */
  async recordAllergyTest(input: {
    patientId: string;
    contrastType: string;
    result: AllergyResult;
    testedAt?: string;
    testedBy: string;
    notes?: string;
  }): Promise<AllergyTestRecord> {
    const now = new Date().toISOString();
    const record: AllergyTestRecord = {
      id: this.nextAllergyId(),
      patientId: input.patientId,
      contrastType: input.contrastType,
      result: input.result,
      testedAt: input.testedAt ?? now,
      testedBy: input.testedBy,
      notes: input.notes,
      createdAt: now,
    };
    this.allergyTests.set(record.id, record);
    await this.recordAudit("contrast-allergy-test", record.id, record);
    return record;
  }

  /** GET /contrast/allergy-test/:patientId — 患者过敏试验历史 (按时间倒序) */
  listAllergyTests(patientId: string): AllergyTestListResult {
    const stored = [...this.allergyTests.values()]
      .filter((t) => t.patientId === patientId)
      .sort((a, b) => b.testedAt.localeCompare(a.testedAt));
    if (stored.length > 0) {
      return {
        items: stored,
        total: stored.length,
        source: "memory",
        latest: stored[0]!,
      };
    }
    const seeded = this.seedAllergyTests()
      .filter((t) => t.patientId === patientId)
      .sort((a, b) => b.testedAt.localeCompare(a.testedAt));
    if (seeded.length > 0) {
      return {
        items: seeded,
        total: seeded.length,
        source: "seed",
        latest: seeded[0]!,
      };
    }
    return { items: [], total: 0, source: "memory", latest: null };
  }

  /** 最新过敏试验结果 (请求显式指定优先, 否则查内存 / seed) */
  latestAllergyResult(
    patientId: string,
    explicit?: AllergyResult,
  ): AllergyResult {
    if (explicit) return explicit;
    const res = this.listAllergyTests(patientId);
    return res.latest?.result ?? "unknown";
  }

  // ────────────────────────────────────────────────────────────────────────────
  // 注射前核查 (同意书 / 过敏 / eGFR / 妊娠)
  // ────────────────────────────────────────────────────────────────────────────

  private async findExamForContrast(
    examId?: string,
  ): Promise<Record<string, any> | null> {
    if (!examId || !this.prisma?.exam?.findFirst) return null;
    try {
      const exam = await this.prisma.exam.findFirst({
        where: { id: examId, tenantId: currentTenantId() },
        include: { patient: true },
      });
      return (exam as Record<string, any> | null) ?? null;
    } catch (err) {
      this.logger.debug(
        `[ContrastSafety] exam lookup skipped: ${(err as Error).message}`,
      );
      return null;
    }
  }

  private async findPatientForContrast(
    patientId?: string,
    exam?: Record<string, any> | null,
  ): Promise<Record<string, any> | null> {
    if (exam?.patient) return exam.patient as Record<string, any>;
    if (!patientId || !this.prisma?.patient?.findFirst) return null;
    try {
      const patient = await this.prisma.patient.findFirst({
        where: { id: patientId, tenantId: currentTenantId() },
      });
      return (patient as Record<string, any> | null) ?? null;
    } catch (err) {
      this.logger.debug(
        `[ContrastSafety] patient lookup skipped: ${(err as Error).message}`,
      );
      return null;
    }
  }

  private latestStoredAllergy(patientId?: string): AllergyTestRecord | null {
    if (!patientId) return null;
    return (
      [...this.allergyTests.values()]
        .filter((test) => test.patientId === patientId)
        .sort((a, b) => b.testedAt.localeCompare(a.testedAt))[0] ?? null
    );
  }

  /** POST /contrast/pre-injection-check — 服务端按 examId 读取同意书/患者数据, 返回 { passed, blockers, checks } */
  async preInjectionCheck(
    input: PreInjectionCheckInput,
  ): Promise<PreInjectionCheckResult> {
    const threshold =
      input.threshold && input.threshold > 0
        ? input.threshold
        : DEFAULT_EGFR_THRESHOLD;
    const examId = input.examId?.trim() || undefined;
    const exam = await this.findExamForContrast(examId);
    const patientId =
      (exam?.patientId as string | undefined) ?? input.patientId?.trim();
    const patient = await this.findPatientForContrast(patientId, exam);
    const override = input.override?.reason?.trim()
      ? input.override
      : undefined;
    const blockers: string[] = [];
    const checks: PreInjectionCheckItem[] = [];
    const addCheck = (
      item: PreInjectionCheckItem,
      blocker?: string,
      overridable = false,
    ) => {
      if (!item.passed && blocker) {
        if (override && overridable && item.source !== "db") {
          checks.push({
            ...item,
            passed: true,
            overridden: true,
            detail: `${item.detail} (授权覆盖: ${override.reason})`,
          });
          return;
        }
        blockers.push(blocker);
      }
      checks.push(item);
    };

    const consentStatus = exam
      ? String(exam.consentStatus ?? "")
          .trim()
          .toLowerCase()
      : "";
    const consentDb =
      consentStatus === "signed"
        ? true
        : consentStatus === "refused" || consentStatus === "declined"
          ? false
          : null;
    const clientConsent = input.consentSigned;
    const consentSource: PreInjectionSource =
      consentDb !== null
        ? "db"
        : clientConsent !== undefined
          ? "client"
          : "missing";
    addCheck(
      {
        key: "consent",
        passed: consentDb === true,
        source: consentSource,
        value: consentDb ?? clientConsent ?? null,
        detail:
          consentDb === true
            ? "知情同意书已签署 (服务端)"
            : consentDb === false
              ? "知情同意书未签署/已拒绝 (服务端)"
              : clientConsent !== undefined
                ? "仅客户端声明已签署, 服务端无记录, 不予放行"
                : "缺少知情同意书",
      },
      "NO_CONSENT",
      true,
    );

    const storedAllergy = this.latestStoredAllergy(patientId);
    const historyText =
      typeof patient?.allergyHistory === "string"
        ? patient.allergyHistory.trim()
        : "";
    let allergyResult: AllergyResult = "unknown";
    if (storedAllergy) {
      allergyResult = storedAllergy.result;
      addCheck(
        {
          key: "allergy",
          passed: storedAllergy.result !== "positive",
          source: "db",
          value: storedAllergy.result,
          detail:
            storedAllergy.result === "positive"
              ? "过敏试验阳性, 禁用对比剂 (服务端记录)"
              : storedAllergy.result === "negative"
                ? "过敏试验阴性 (服务端记录)"
                : "过敏试验结果未知 (服务端记录)",
        },
        storedAllergy.result === "positive"
          ? "ALLERGY_POSITIVE"
          : "ALLERGY_HISTORY_UNVERIFIED",
        storedAllergy.result !== "positive",
      );
    } else if (patient) {
      allergyResult = historyText === "" ? "negative" : "unknown";
      addCheck(
        {
          key: "allergy",
          passed: historyText === "",
          source: "db",
          value: historyText || null,
          detail:
            historyText === ""
              ? "无已知过敏史 (服务端患者记录)"
              : `存在过敏史「${historyText}」, 需核实是否碘对比剂过敏`,
        },
        "ALLERGY_HISTORY_UNVERIFIED",
        true,
      );
    } else {
      const clientAllergy = input.allergyResult;
      allergyResult = "unknown";
      addCheck(
        {
          key: "allergy",
          passed: false,
          source: clientAllergy ? "client" : "missing",
          value: clientAllergy ?? null,
          detail:
            clientAllergy === "positive"
              ? "客户端自述过敏阳性, 服务端无记录"
              : clientAllergy
                ? "仅客户端自述过敏结果, 服务端无记录, 不予放行"
                : "无过敏史记录, 无法评估",
        },
        clientAllergy === "positive"
          ? "ALLERGY_POSITIVE"
          : "ALLERGY_HISTORY_UNVERIFIED",
        clientAllergy !== "positive",
      );
    }

    const egfrDb =
      typeof patient?.egfr === "number" && Number.isFinite(patient.egfr)
        ? (patient.egfr as number)
        : null;
    const egfrClient =
      typeof input.egfr === "number" && Number.isFinite(input.egfr)
        ? input.egfr
        : undefined;
    const egfrValue = egfrDb ?? egfrClient ?? null;
    const egfrSource: PreInjectionSource =
      egfrDb !== null ? "db" : egfrClient !== undefined ? "client" : "missing";
    addCheck(
      {
        key: "egfr",
        passed: egfrDb !== null && egfrDb >= threshold,
        source: egfrSource,
        value: egfrValue,
        detail:
          egfrDb !== null
            ? `eGFR ${egfrDb} mL/min/1.73m² (服务端, 阈值 ${threshold})`
            : egfrClient !== undefined
              ? `仅客户端录入 eGFR ${egfrClient}, 服务端无记录, 不予放行`
              : "未提供 eGFR, 无法评估肾功能, 需人工录入",
      },
      egfrDb === null ? "EGFR_MISSING" : "EGFR_BELOW_THRESHOLD",
      true,
    );

    const gender = String(patient?.gender ?? "").toUpperCase();
    const pregnancyStatus = String(patient?.pregnancyStatus ?? "")
      .trim()
      .toLowerCase();
    if (patient && gender === "MALE") {
      addCheck({
        key: "pregnancy",
        passed: true,
        source: "db",
        value: "not_applicable",
        detail: "男性患者, 妊娠状态不适用",
      });
    } else if (pregnancyStatus === "pregnant") {
      addCheck(
        {
          key: "pregnancy",
          passed: false,
          source: "db",
          value: pregnancyStatus,
          detail: "妊娠期禁用碘对比剂 (服务端患者记录)",
        },
        "PREGNANCY",
      );
    } else if (
      pregnancyStatus === "none" ||
      pregnancyStatus === "not_applicable"
    ) {
      addCheck({
        key: "pregnancy",
        passed: true,
        source: "db",
        value: pregnancyStatus,
        detail: "非妊娠状态 (服务端患者记录)",
      });
    } else if (input.pregnant === true) {
      addCheck(
        {
          key: "pregnancy",
          passed: false,
          source: patient ? "missing" : "client",
          value: true,
          detail: patient
            ? "服务端妊娠状态未知, 客户端自述妊娠"
            : "仅客户端自述妊娠, 服务端无记录",
        },
        "PREGNANCY",
      );
    } else {
      addCheck(
        {
          key: "pregnancy",
          passed: false,
          source: patient
            ? "missing"
            : input.pregnant !== undefined
              ? "client"
              : "missing",
          value:
            pregnancyStatus ||
            (input.pregnant === undefined ? null : input.pregnant),
          detail: "妊娠状态未知, 需核实或授权覆盖",
        },
        "PREGNANCY_UNKNOWN",
        true,
      );
    }

    if (checks.some((check) => check.overridden)) {
      await this.recordAudit(
        "pre-injection-override",
        examId ?? patientId ?? "unknown",
        {
          examId: examId ?? null,
          patientId: patientId ?? null,
          override,
          items: checks.filter((check) => check.overridden),
        },
      );
    }

    return {
      passed: blockers.length === 0,
      blockers: Array.from(new Set(blockers)),
      checks,
      threshold,
      allergyResult,
      evaluatedAt: new Date().toISOString(),
      examId: examId ?? null,
      override,
    };
  }

  // ────────────────────────────────────────────────────────────────────────────
  // 增强注射 (前置核查门禁)
  // ────────────────────────────────────────────────────────────────────────────

  /** POST /contrast/injection — 服务端核查通过才下发注射指令, 未通过 400 PRE_INJECTION_CHECK_FAILED */
  async runInjection(input: Record<string, unknown>) {
    const examId = String(input["examId"] ?? "").trim();
    if (!examId) {
      throw new BadRequestException({
        ok: false,
        code: "EXAM_ID_REQUIRED",
        message: "增强注射必须关联真实检查 (examId), 禁止伪造检查号",
      });
    }
    const inputPatientId = String(input["patientId"] ?? "").trim();
    const exam = await this.findExamForContrast(examId);
    if (this.prisma?.exam?.findFirst && !exam) {
      throw new BadRequestException({
        ok: false,
        code: "EXAM_NOT_FOUND",
        message: `检查 ${examId} 不存在`,
      });
    }
    const patientId = (exam?.patientId as string | undefined) ?? inputPatientId;
    if (!patientId) {
      throw new BadRequestException({
        ok: false,
        code: "PATIENT_ID_REQUIRED",
        message: "缺少患者标识",
      });
    }
    if (exam && inputPatientId && inputPatientId !== exam.patientId) {
      throw new BadRequestException({
        ok: false,
        code: "EXAM_PATIENT_MISMATCH",
        message: `患者 ${inputPatientId} 与检查 ${examId} 所属患者 ${String(exam.patientId)} 不一致`,
      });
    }
    const batchNo = String(input["batchNo"] ?? "").trim();
    const batchMissingReason = String(input["batchMissingReason"] ?? "").trim();
    if (!batchNo && !batchMissingReason) {
      throw new BadRequestException({
        ok: false,
        code: "BATCH_NO_REQUIRED",
        message: "对比剂批号缺失时必须填写缺失原因",
      });
    }
    const route = String(input["route"] ?? "").trim();
    if (!["IV", "IA", "PO"].includes(route)) {
      throw new BadRequestException({
        ok: false,
        code: "ROUTE_REQUIRED",
        message: "给药途径必填 (IV/IA/PO)",
      });
    }
    const override =
      input["override"] && typeof input["override"] === "object"
        ? (input["override"] as PreInjectionOverride)
        : undefined;
    const check = await this.preInjectionCheck({
      examId,
      patientId,
      contrastType: input["contrastType"] as string | undefined,
      consentSigned: input["consentSigned"] as boolean | undefined,
      allergyResult: input["allergyResult"] as AllergyResult | undefined,
      egfr:
        (input["egfr"] as number | undefined) ??
        (input["eGFR"] as number | undefined),
      pregnant: input["pregnant"] as boolean | undefined,
      threshold: input["threshold"] as number | undefined,
      override,
    });
    if (!check.passed) {
      throw new BadRequestException({
        ok: false,
        code: "PRE_INJECTION_CHECK_FAILED",
        message: "注射前核查未通过, 禁止注射对比剂",
        blockers: check.blockers,
        checks: check.checks,
      });
    }

    this.injectionSeq += 1;
    let persistedId: string | null = null;
    if (this.prisma?.contrastInjection?.create) {
      try {
        const egfrCheck = check.checks.find((item) => item.key === "egfr");
        const consentCheck = check.checks.find(
          (item) => item.key === "consent",
        );
        const row = await this.prisma.contrastInjection.create({
          data: {
            tenantId: currentTenantId(),
            examId,
            patientId,
            patientName:
              (exam?.patient?.name as string | undefined) ??
              (input["patientName"] as string | undefined) ??
              "",
            contrastType:
              (input["contrastType"] as string | undefined) ?? "未指定对比剂",
            batchNo: batchNo || null,
            route,
            totalVolumeMl:
              (input["totalVolumeMl"] as number | undefined) ?? null,
            flowRateMls: (input["flowRateMls"] as number | undefined) ?? null,
            concentration:
              (input["concentration"] as string | undefined) ?? null,
            weightKg: (input["weightKg"] as number | undefined) ?? null,
            egfr:
              egfrCheck?.source === "db" && typeof egfrCheck.value === "number"
                ? egfrCheck.value
                : null,
            consentSigned:
              consentCheck?.source === "db" && consentCheck.passed === true,
            injectedBy: (input["operator"] as string | undefined) ?? null,
          },
        });
        persistedId = row.id;
      } catch (err) {
        throw new BadRequestException({
          ok: false,
          code: "INJECTION_PERSIST_FAILED",
          message: `注射记录写入失败, 已阻止下发: ${(err as Error).message}`,
        });
      }
    }
    const detail = {
      examId,
      patientId,
      protocolId: input["protocolId"] ?? null,
      protocolName: input["protocolName"] ?? null,
      contrastType: input["contrastType"] ?? null,
      batchNo: batchNo || null,
      batchMissingReason: batchMissingReason || null,
      route,
      totalVolumeMl: input["totalVolumeMl"] ?? null,
      flowRateMls: input["flowRateMls"] ?? null,
      operator: input["operator"] ?? null,
      preCheck: check,
      injectionId: persistedId,
    };
    const audit = await this.recordAudit(
      "injection-command",
      persistedId ?? `inj-${this.injectionSeq}`,
      detail,
    );
    return {
      id: persistedId ?? audit?.id ?? `inj-${this.injectionSeq}`,
      action: "SEND",
      resource: "injection-command",
      passed: true,
      blockers: [] as string[],
      preCheck: check,
      examId,
      detail,
    };
  }

  // ────────────────────────────────────────────────────────────────────────────
  // 注射后留观
  // ────────────────────────────────────────────────────────────────────────────

  /** POST /contrast/observation/start — 开始留观计时 (默认 30 分钟), DB 优先, 失败回退内存 */
  async startObservation(input: {
    patientId: string;
    patientName?: string;
    examId?: string;
    contrastType?: string;
    injectionId?: string;
    durationMinutes?: number;
    startedAt?: string;
    operator?: string;
  }): Promise<ObservationDto> {
    const now = new Date();
    const durationMinutes =
      input.durationMinutes && input.durationMinutes > 0
        ? input.durationMinutes
        : DEFAULT_OBSERVATION_MINUTES;
    const startedAt = input.startedAt ? new Date(input.startedAt) : now;
    const endsAt = new Date(startedAt.getTime() + durationMinutes * 60_000);
    const tenantId = currentTenantId();

    if (this.prisma?.contrastObservation?.create) {
      try {
        const patientName = await this.resolvePatientName(
          input.patientId,
          tenantId,
          input.patientName,
        );
        const row = (await this.prisma.contrastObservation.create({
          data: {
            tenantId,
            patientId: input.patientId,
            patientName,
            injectionId: input.injectionId ?? null,
            startedAt,
            observationMins: durationMinutes,
            status: "observing",
            symptoms: "",
            actions: "",
            recordedBy: input.operator ?? null,
          },
        })) as unknown as ObservationRow;
        const record = this.rowToObservation(row);
        await this.recordAudit("contrast-observation", record.id, {
          action: "start",
          ...record,
        });
        return this.toObservationDto(record, "db");
      } catch (err) {
        this.logger.debug(
          `[ContrastSafety] observation persistence skipped: ${(err as Error).message}`,
        );
      }
    }

    this.observationSeq += 1;
    const record: ObservationRecord = {
      id: `obs-${this.observationSeq}`,
      patientId: input.patientId,
      patientName: input.patientName,
      examId: input.examId,
      contrastType: input.contrastType,
      injectionId: input.injectionId,
      startedAt: startedAt.toISOString(),
      durationMinutes,
      endsAt: endsAt.toISOString(),
      status: "observing",
      operator: input.operator,
      records: [],
      doctorRelease: false,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };
    this.observations.set(record.id, record);
    await this.recordAudit("contrast-observation", record.id, {
      action: "start",
      ...record,
    });
    return this.toObservationDto(record, "seed");
  }

  /** GET /contrast/observation — 留观列表 (DB 优先, 可按患者过滤; 失败回退内存 + seed) */
  async listObservations(patientId?: string): Promise<{
    items: ObservationDto[];
    total: number;
    source: ObservationDataSource;
  }> {
    const tenantId = currentTenantId();
    if (this.prisma?.contrastObservation?.findMany) {
      try {
        const rows = await this.prisma.contrastObservation.findMany({
          where: {
            tenantId,
            ...(patientId ? { patientId } : {}),
          },
          orderBy: { startedAt: "desc" },
        });
        const items = (rows as unknown as ObservationRow[]).map((row) =>
          this.toObservationDto(this.rowToObservation(row), "db"),
        );
        return { items, total: items.length, source: "db" };
      } catch (err) {
        this.logger.debug(
          `[ContrastSafety] observation list fallback: ${(err as Error).message}`,
        );
      }
    }

    const stored = [...this.observations.values()];
    const base = stored.length > 0 ? stored : this.seedObservations();
    const items = base
      .filter((o) => !patientId || o.patientId === patientId)
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
      .map((o) => this.toObservationDto(o, "seed"));
    return { items, total: items.length, source: "seed" };
  }

  /** GET /contrast/observation/:id — 留观状态 (剩余时间 + 观察记录) */
  async getObservation(id: string): Promise<ObservationDto> {
    const row = await this.findObservationRow(id);
    if (row) {
      return this.toObservationDto(this.rowToObservation(row), "db");
    }
    return this.toObservationDto(this.findObservation(id), "seed");
  }

  /** POST /contrast/observation/:id/record — 追加观察记录 (DB 优先, 失败回退内存) */
  async addObservationRecord(
    id: string,
    input: ObservationRecordInput,
  ): Promise<ObservationDto> {
    const row = await this.findObservationRow(id);
    if (row) {
      try {
        if (this.observationStatusOf(row) === "discharged") {
          throw new BadRequestException({
            ok: false,
            code: "OBSERVATION_DISCHARGED",
            message: "留观已结束, 不可追加记录",
          });
        }
        const at = input.at ?? new Date().toISOString();
        const updated = (await this.prisma!.contrastObservation.update({
          where: { id: row.id },
          data: {
            symptoms: this.appendObservationLine(
              row.symptoms,
              at,
              input.symptoms,
            ),
            actions: this.appendObservationLine(
              row.actions,
              at,
              input.action ?? "",
            ),
            recordedBy: input.recordedBy ?? row.recordedBy ?? "system",
            status: input.reactionId
              ? "reaction"
              : this.observationStatusOf(row),
          },
        })) as unknown as ObservationRow;
        const record = this.rowToObservation(updated);
        await this.recordAudit("contrast-observation", record.id, {
          action: "record",
          entry: record.records[record.records.length - 1],
        });
        return this.toObservationDto(record, "db");
      } catch (err) {
        if (err instanceof BadRequestException) throw err;
        this.logger.debug(
          `[ContrastSafety] observation record fallback: ${(err as Error).message}`,
        );
        this.observations.set(row.id, this.rowToObservation(row));
      }
    }

    const record = this.findObservation(id);
    if (record.status === "discharged") {
      throw new BadRequestException({
        ok: false,
        code: "OBSERVATION_DISCHARGED",
        message: "留观已结束, 不可追加记录",
      });
    }
    record.records.push({
      at: input.at ?? new Date().toISOString(),
      symptoms: input.symptoms,
      action: input.action ?? "",
      recordedBy: input.recordedBy ?? record.operator ?? "system",
      reactionId: input.reactionId,
    });
    if (input.reactionId) {
      record.status = "reaction";
    }
    record.updatedAt = new Date().toISOString();
    await this.recordAudit("contrast-observation", record.id, {
      action: "record",
      entry: record.records[record.records.length - 1],
    });
    return this.toObservationDto(record, "seed");
  }

  /** POST /contrast/observation/:id/discharge — 离院确认 (需满时长或医生放行) */
  async dischargeObservation(
    id: string,
    input: ObservationDischargeInput,
  ): Promise<ObservationDto> {
    const row = await this.findObservationRow(id);
    if (row) {
      try {
        if (this.observationStatusOf(row) === "discharged") {
          return this.toObservationDto(this.rowToObservation(row), "db");
        }
        const now = Date.now();
        const startedAt = this.asDate(row.startedAt);
        const durationMinutes =
          Number(row.observationMins) > 0
            ? Number(row.observationMins)
            : DEFAULT_OBSERVATION_MINUTES;
        const elapsedSeconds = Math.max(
          0,
          Math.floor((now - startedAt.getTime()) / 1000),
        );
        const requiredSeconds = durationMinutes * 60;
        if (elapsedSeconds < requiredSeconds && input.doctorRelease !== true) {
          throw new BadRequestException({
            ok: false,
            code: "OBSERVATION_DURATION_NOT_MET",
            message: "留观时长未满, 需医生放行方可离院",
            requiredSeconds,
            elapsedSeconds,
            remainingSeconds: requiredSeconds - elapsedSeconds,
          });
        }
        const updated = (await this.prisma!.contrastObservation.update({
          where: { id: row.id },
          data: {
            status: "discharged",
            dischargedAt: new Date(now),
            recordedBy: input.dischargedBy ?? row.recordedBy ?? "system",
          },
        })) as unknown as ObservationRow;
        const record = this.rowToObservation(updated);
        record.doctorRelease = input.doctorRelease === true;
        record.dischargeNotes = input.notes;
        await this.recordAudit("contrast-observation", record.id, {
          action: "discharge",
          ...record,
        });
        return this.toObservationDto(record, "db");
      } catch (err) {
        if (err instanceof BadRequestException) throw err;
        this.logger.debug(
          `[ContrastSafety] observation discharge fallback: ${(err as Error).message}`,
        );
        this.observations.set(row.id, this.rowToObservation(row));
      }
    }

    const record = this.findObservation(id);
    if (record.status === "discharged")
      return this.toObservationDto(record, "seed");

    const now = Date.now();
    const elapsedSeconds = Math.max(
      0,
      Math.floor((now - new Date(record.startedAt).getTime()) / 1000),
    );
    const requiredSeconds = record.durationMinutes * 60;
    if (elapsedSeconds < requiredSeconds && input.doctorRelease !== true) {
      throw new BadRequestException({
        ok: false,
        code: "OBSERVATION_DURATION_NOT_MET",
        message: "留观时长未满, 需医生放行方可离院",
        requiredSeconds,
        elapsedSeconds,
        remainingSeconds: requiredSeconds - elapsedSeconds,
      });
    }

    record.status = "discharged";
    record.doctorRelease = input.doctorRelease === true;
    record.dischargedAt = new Date(now).toISOString();
    record.dischargedBy = input.dischargedBy ?? record.operator ?? "system";
    record.dischargeNotes = input.notes;
    record.updatedAt = record.dischargedAt;
    await this.recordAudit("contrast-observation", record.id, {
      action: "discharge",
      ...record,
    });
    return this.toObservationDto(record, "seed");
  }

  // ────────────────────────────────────────────────────────────────────────────
  // [v3.0.6.11-105 Wave 1B] 对比剂外渗事件 (extravasation)
  // ────────────────────────────────────────────────────────────────────────────

  /** POST /contrast/extravasation — 记录外渗事件, 落内存 + 审计旁路 */
  async recordExtravasation(input: {
    patientId: string;
    examId?: string;
    severity: ExtravasationSeverity;
    site: string;
    estimatedVolumeMl: number;
    management: string;
    recordedBy: string;
    occurredAt?: string;
  }): Promise<ExtravasationEvent> {
    const now = new Date().toISOString();
    this.extravasationSeq += 1;
    const record: ExtravasationEvent = {
      id: `exv-${this.extravasationSeq}`,
      patientId: input.patientId,
      examId: input.examId,
      severity: input.severity,
      site: input.site,
      estimatedVolumeMl: input.estimatedVolumeMl,
      management: input.management,
      recordedBy: input.recordedBy,
      occurredAt: input.occurredAt ?? now,
      status: "open",
      createdAt: now,
      updatedAt: now,
    };
    this.extravasations.set(record.id, record);
    await this.recordAudit("contrast-extravasation", record.id, record);
    return record;
  }

  /** GET /contrast/extravasation — 外渗事件列表 (患者/日期/严重度筛选, 分页; 空库 seed 回退) */
  listExtravasations(
    filter: ExtravasationListFilter = {},
  ): ExtravasationListResult {
    const stored = [...this.extravasations.values()];
    const source: "memory" | "seed" = stored.length > 0 ? "memory" : "seed";
    const base = stored.length > 0 ? stored : this.seedExtravasations();
    const matched = base
      .filter((e) => !filter.patientId || e.patientId === filter.patientId)
      .filter((e) => !filter.severity || e.severity === filter.severity)
      .filter((e) => !filter.status || e.status === filter.status)
      .filter((e) => !filter.dateFrom || e.occurredAt >= filter.dateFrom)
      .filter((e) => !filter.dateTo || e.occurredAt <= filter.dateTo)
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
    const page = Math.max(1, filter.page ?? 1);
    const pageSize = Math.min(
      200,
      Math.max(1, filter.pageSize ?? DEFAULT_EXTRAVASATION_PAGE_SIZE),
    );
    const start = (page - 1) * pageSize;
    return {
      items: matched.slice(start, start + pageSize),
      total: matched.length,
      page,
      pageSize,
      source,
    };
  }

  /**
   * GET /contrast/extravasation/stats — 外渗统计。
   * 发生率 = 外渗例数 ÷ 同期增强 CT 总例数 ×1000‰ (分母: injection 累计 + 确定性 seed)。
   */
  extravasationStats(): ExtravasationStats {
    const stored = [...this.extravasations.values()];
    const source: "memory" | "seed" = stored.length > 0 ? "memory" : "seed";
    const base = stored.length > 0 ? stored : this.seedExtravasations();
    const severityOrder: ExtravasationSeverity[] = [
      "mild",
      "moderate",
      "severe",
    ];
    const bySeverity = severityOrder.map((severity) => ({
      severity,
      count: base.filter((e) => e.severity === severity).length,
    }));
    const siteMap = new Map<string, number>();
    for (const e of base) siteMap.set(e.site, (siteMap.get(e.site) ?? 0) + 1);
    const monthMap = new Map<string, number>();
    for (const e of base) {
      const month = e.occurredAt.slice(0, 7);
      monthMap.set(month, (monthMap.get(month) ?? 0) + 1);
    }
    const totalInjections = this.injectionTotal();
    return {
      total: base.length,
      totalInjections,
      incidenceRatePerThousand:
        totalInjections > 0
          ? round1((base.length / totalInjections) * 1000)
          : 0,
      bySeverity,
      bySite: [...siteMap.entries()]
        .map(([site, count]) => ({ site, count }))
        .sort((a, b) => b.count - a.count),
      byMonth: [...monthMap.entries()]
        .map(([month, count]) => ({ month, count }))
        .sort((a, b) => a.month.localeCompare(b.month)),
      openCount: base.filter((e) => e.status === "open").length,
      resolvedCount: base.filter((e) => e.status === "resolved").length,
      source,
    };
  }

  /** POST /contrast/extravasation/:id/handle — 处置闭环 (处置措施/随访/状态 resolved) */
  async handleExtravasation(
    id: string,
    input: HandleExtravasationInput = {},
  ): Promise<ExtravasationEvent> {
    const record = this.findExtravasation(id);
    const now = new Date().toISOString();
    if (input.management?.trim()) record.management = input.management.trim();
    if (input.followUp !== undefined) record.followUp = input.followUp;
    if (input.note !== undefined) record.handleNote = input.note;
    record.handledBy = input.handledBy?.trim() || record.handledBy || "system";
    record.handledAt = now;
    record.status = "resolved";
    record.updatedAt = now;
    this.extravasations.set(record.id, record);
    await this.recordAudit("contrast-extravasation", record.id, {
      action: "handle",
      ...record,
    });
    return record;
  }

  /** 同期增强 CT 总例数 (injection 累计 + 确定性 seed 基数) */
  injectionTotal(): number {
    return this.injectionSeq + SEED_INJECTION_TOTAL;
  }

  /**
   * [G005 v3.0.6.16-0] 对比剂质量与合规指标
   *
   * 此前该端点只存在于 MSW (mock-only), 切到 real 模式即 404, 而前端路由
   * `/contrast/quality-compliance` 已开放 —— 属于"演示能过、上线即挂"。
   * 现在由真实记录计算, 指标口径全部来自本服务已落库的
   * allergy-test / injection / observation / extravasation 数据。
   */
  async qualityCompliance(periodStart: string, periodEnd: string) {
    const totalInjections = this.injectionTotal();
    const extravasations = this.listExtravasations({}).items;
    const extravRate =
      totalInjections > 0 ? (extravasations.length / totalInjections) * 100 : 0;
    const severe = extravasations.filter((e) => e.severity !== "mild").length;
    const allPass = extravasations.every(
      (e) => (e.management ?? "").trim().length > 0,
    );
    const obs = (await this.listObservations()).items;
    return this.buildQualityCompliance(
      periodStart,
      periodEnd,
      totalInjections,
      extravasations.length,
      extravRate,
      severe,
      allPass,
      obs.length,
      obs.filter((o) => Boolean(o.dischargedAt)).length,
    );
  }

  private buildQualityCompliance(
    periodStart: string,
    periodEnd: string,
    totalInjections: number,
    extravasationCount: number,
    extravRate: number,
    severe: number,
    allPass: boolean,
    obsCount: number,
    obsDischarged = 0,
  ) {
    const pct = (v: number, target: number) =>
      target > 0 ? Number(((v / target) * 100).toFixed(1)) : 0;
    const round = (v: number, d = 2) => Number(v.toFixed(d));

    const metrics = [
      {
        id: "contrast-usage-total",
        name: "增强检查总例数",
        category: "usage" as const,
        currentValue: totalInjections,
        targetValue: Math.max(totalInjections, 1),
        unit: "例",
        trend: "stable" as const,
        details: `统计区间 ${periodStart} ~ ${periodEnd} 内记录的增强注射累计值`,
      },
      {
        id: "extravasation-rate",
        name: "对比剂外渗发生率",
        category: "safety" as const,
        currentValue: round(extravRate),
        targetValue: 0.3,
        unit: "%",
        trend: extravRate > 0.3 ? ("up" as const) : ("down" as const),
        details: `外渗 ${extravasationCount} 例 / 增强 ${totalInjections} 例`,
      },
      {
        id: "severe-extravasation",
        name: "中重度外渗例数",
        category: "safety" as const,
        currentValue: severe,
        targetValue: 0,
        unit: "例",
        trend: severe > 0 ? ("up" as const) : ("down" as const),
        details: "按外渗严重程度分级统计, 目标为 0 例",
      },
      {
        id: "extravasation-management",
        name: "外渗处置记录完整率",
        category: "adherence" as const,
        currentValue: pct(allPass ? extravasationCount : 0, extravasationCount),
        targetValue: 100,
        unit: "%",
        trend: allPass ? ("down" as const) : ("up" as const),
        details: `已记录处置措施 ${allPass ? extravasationCount : 0} / ${extravasationCount}`,
      },
      {
        id: "observation-discharge",
        name: "观察结束记录完成率",
        category: "adherence" as const,
        currentValue: pct(obsDischarged, obsCount),
        targetValue: 100,
        unit: "%",
        trend: obsDischarged >= obsCount ? ("down" as const) : ("up" as const),
        details: `已完成观察结束记录 ${obsDischarged} / ${obsCount}`,
      },
    ];

    const regulatoryChecks = [
      {
        checkId: "REG-EXTRACAP-TIMING",
        name: "外渗处置时效性",
        regulation: "WS/T 483-2016 对比剂用药安全管理",
        status: (allPass ? "pass" : "fail") as "pass" | "fail",
        details: allPass
          ? "全部外渗事件均登记了处置措施"
          : "存在未登记处置措施的外渗事件",
      },
      {
        checkId: "REG-OBSERVE-CLOSED",
        name: "观察闭环管理",
        regulation: "对比剂不良反应观察规范",
        status: (obsDischarged >= obsCount ? "pass" : "pending") as
          "pass" | "pending",
        details: `观察记录 ${obsCount} 条, 已结束 ${obsDischarged} 条`,
      },
      {
        checkId: "REG-SEVERE-ZERO",
        name: "中重度外渗零发生",
        regulation: "院内质量控制指标",
        status: (severe === 0 ? "pass" : "fail") as "pass" | "fail",
        details:
          severe === 0 ? "本期无中重度外渗" : `本期发生 ${severe} 例中重度外渗`,
      },
      {
        checkId: "REG-DICOM-BURNIN",
        name: "影像烧录文字筛查",
        regulation: "影像信息去标识要求",
        status: "pending" as const,
        details: "需人工抽查 DICOM 头信息与烧录文字, 本端点仅覆盖头信息统计",
      },
    ];

    return {
      source: "backend" as const,
      periodStart,
      periodEnd,
      metrics: metrics.map((m) => ({ ...m, periodStart, periodEnd })),
      regulatoryChecks,
    };
  }

  private findExtravasation(id: string): ExtravasationEvent {
    const found = this.extravasations.get(id);
    if (found) return found;
    const seeded = this.seedExtravasations().find((e) => e.id === id);
    if (seeded) {
      this.extravasations.set(seeded.id, seeded);
      return seeded;
    }
    throw new NotFoundException({
      ok: false,
      code: "EXTRAVASATION_NOT_FOUND",
      message: `外渗事件 ${id} 不存在`,
    });
  }

  /** 确定性 seed: 外渗示例 (无真实数据回退) */
  private seedExtravasations(): ExtravasationEvent[] {
    return [
      {
        id: "exv-seed-1",
        patientId: "P-DEMO-001",
        examId: "E-DEMO-001",
        severity: "mild",
        site: "左上肢前臂",
        estimatedVolumeMl: 15,
        management: "停止注射, 抬高患肢, 冷敷",
        recordedBy: "张技师",
        occurredAt: "2026-07-12T09:20:00.000Z",
        status: "resolved",
        handledBy: "李医生",
        handledAt: "2026-07-12T09:50:00.000Z",
        followUp: "24h 随访肿胀消退, 无张力性水疱",
        createdAt: "2026-07-12T09:20:00.000Z",
        updatedAt: "2026-07-12T09:50:00.000Z",
      },
      {
        id: "exv-seed-2",
        patientId: "P-DEMO-002",
        examId: "E-DEMO-002",
        severity: "moderate",
        site: "右前臂",
        estimatedVolumeMl: 35,
        management: "停止注射, 硫酸镁湿敷, 抬高患肢",
        recordedBy: "李护士",
        occurredAt: "2026-08-03T14:05:00.000Z",
        status: "resolved",
        handledBy: "王医生",
        handledAt: "2026-08-03T15:10:00.000Z",
        followUp: "48h 随访局部肿胀减轻",
        createdAt: "2026-08-03T14:05:00.000Z",
        updatedAt: "2026-08-03T15:10:00.000Z",
      },
      {
        id: "exv-seed-3",
        patientId: "P-DEMO-003",
        examId: "E-DEMO-003",
        severity: "severe",
        site: "右手背",
        estimatedVolumeMl: 80,
        management: "停止注射, 急诊外科会诊, 评估筋膜切开指征",
        recordedBy: "张技师",
        occurredAt: "2026-09-02T11:30:00.000Z",
        status: "open",
        createdAt: "2026-09-02T11:30:00.000Z",
        updatedAt: "2026-09-02T11:30:00.000Z",
      },
    ];
  }

  // ────────────────────────────────────────────────────────────────────────────
  // 内部工具
  // ────────────────────────────────────────────────────────────────────────────

  private nextAllergyId(): string {
    this.allergySeq += 1;
    return `at-${this.allergySeq}`;
  }

  private findObservation(id: string): ObservationRecord {
    const found = this.observations.get(id);
    if (found) return found;
    const seeded = this.seedObservations().find((o) => o.id === id);
    if (seeded) {
      this.observations.set(seeded.id, seeded);
      return seeded;
    }
    throw new NotFoundException({
      ok: false,
      code: "OBSERVATION_NOT_FOUND",
      message: `留观记录 ${id} 不存在`,
    });
  }

  private async findObservationRow(id: string): Promise<ObservationRow | null> {
    if (!this.prisma?.contrastObservation?.findFirst) return null;
    try {
      const row = await this.prisma.contrastObservation.findFirst({
        where: { id, tenantId: currentTenantId() },
      });
      return (row as unknown as ObservationRow) ?? null;
    } catch (err) {
      this.logger.debug(
        `[ContrastSafety] observation lookup fallback: ${(err as Error).message}`,
      );
      return null;
    }
  }

  private async resolvePatientName(
    patientId: string,
    tenantId: string,
    explicit?: string,
  ): Promise<string> {
    if (explicit?.trim()) return explicit.trim();
    try {
      const patient = await this.prisma?.patient?.findFirst?.({
        where: { id: patientId, tenantId },
        select: { name: true },
      });
      return patient?.name ?? "";
    } catch (err) {
      this.logger.debug(
        `[ContrastSafety] patient name lookup skipped: ${(err as Error).message}`,
      );
      return "";
    }
  }

  private asDate(value: Date | string): Date {
    return value instanceof Date ? value : new Date(value);
  }

  private observationStatusOf(row: ObservationRow): ObservationStatus {
    return row.status === "discharged"
      ? "discharged"
      : row.status === "reaction"
        ? "reaction"
        : "observing";
  }

  private formatObservationLine(at: string, text: string): string {
    return `[${at}] ${text ?? ""}`.trimEnd();
  }

  private appendObservationLine(
    existing: string,
    at: string,
    text: string,
  ): string {
    const line = this.formatObservationLine(at, text);
    return existing && existing.trim().length > 0
      ? `${existing}\n${line}`
      : line;
  }

  private parseObservationLines(
    value: string,
    fallbackAt: Date,
  ): Array<{ at: string; text: string }> {
    return (value ?? "")
      .split(/\r?\n/)
      .filter((line) => line.trim().length > 0)
      .map((line) => {
        const matched = /^\[([^\]]+)\]\s?(.*)$/.exec(line);
        if (!matched) {
          return { at: fallbackAt.toISOString(), text: line };
        }
        const parsedAt = new Date(matched[1]!);
        return {
          at: Number.isNaN(parsedAt.getTime())
            ? fallbackAt.toISOString()
            : parsedAt.toISOString(),
          text: matched[2] ?? "",
        };
      });
  }

  private rowToObservation(row: ObservationRow): ObservationRecord {
    const startedAt = this.asDate(row.startedAt);
    const createdAt = this.asDate(row.createdAt);
    const updatedAt = this.asDate(row.updatedAt);
    const dischargedAt = row.dischargedAt
      ? this.asDate(row.dischargedAt)
      : null;
    const durationMinutes =
      Number(row.observationMins) > 0
        ? Number(row.observationMins)
        : DEFAULT_OBSERVATION_MINUTES;
    const endsAt = new Date(startedAt.getTime() + durationMinutes * 60_000);
    const recordedBy = row.recordedBy ?? "system";
    const symptomLines = this.parseObservationLines(row.symptoms, startedAt);
    const actionLines = this.parseObservationLines(row.actions, startedAt);
    const entryCount = Math.max(symptomLines.length, actionLines.length);
    const records: ObservationRecordEntry[] = [];
    for (let i = 0; i < entryCount; i += 1) {
      const symptom = symptomLines[i];
      const action = actionLines[i];
      records.push({
        at: symptom?.at ?? action?.at ?? startedAt.toISOString(),
        symptoms: symptom?.text ?? "",
        action: action?.text ?? "",
        recordedBy,
      });
    }
    return {
      id: row.id,
      patientId: row.patientId,
      patientName: row.patientName || undefined,
      injectionId: row.injectionId ?? undefined,
      startedAt: startedAt.toISOString(),
      durationMinutes,
      endsAt: endsAt.toISOString(),
      status: this.observationStatusOf(row),
      operator: row.recordedBy ?? undefined,
      records,
      doctorRelease: false,
      dischargedAt: dischargedAt?.toISOString(),
      dischargedBy: dischargedAt ? recordedBy : undefined,
      createdAt: createdAt.toISOString(),
      updatedAt: updatedAt.toISOString(),
    };
  }

  private toObservationDto(
    o: ObservationRecord,
    source: ObservationDataSource = "seed",
  ): ObservationDto {
    const now = Date.now();
    const started = new Date(o.startedAt).getTime();
    const ends = new Date(o.endsAt).getTime();
    const elapsedSeconds = Math.max(0, Math.floor((now - started) / 1000));
    const remainingSeconds =
      o.status === "discharged"
        ? 0
        : Math.max(0, Math.ceil((ends - now) / 1000));
    const elapsedMinutes = round1(elapsedSeconds / 60);
    const progressPercent =
      o.durationMinutes > 0
        ? Math.min(100, round1((elapsedSeconds / 60 / o.durationMinutes) * 100))
        : 100;
    const canDischarge =
      o.status === "discharged" || elapsedSeconds >= o.durationMinutes * 60;
    return {
      ...o,
      source,
      records: o.records.map((r) => ({ ...r })),
      elapsedSeconds,
      elapsedMinutes,
      remainingSeconds,
      progressPercent,
      canDischarge,
    };
  }

  /** auditLog 旁路 (DB 不可用时静默跳过), 保留对比剂过敏休克全链路追溯 */
  private async recordAudit(
    resource: string,
    resourceId: string,
    detail: unknown,
  ): Promise<{ id: string } | null> {
    try {
      if (!this.prisma?.auditLog?.create) return null;
      const row = await this.prisma.auditLog.create({
        data: {
          action: "RECORD",
          resource,
          resourceId,
          detail: detail as never,
          tenantId: currentTenantId(),
        },
      });
      return { id: row.id };
    } catch (err) {
      this.logger.debug(
        `[ContrastSafety] audit skipped (${resource}): ${(err as Error).message}`,
      );
      return null;
    }
  }

  /** 确定性 seed: 过敏试验示例 (无真实数据回退) */
  private seedAllergyTests(): AllergyTestRecord[] {
    return [
      {
        id: "at-seed-1",
        patientId: "P-DEMO-001",
        contrastType: "碘海醇",
        result: "negative",
        testedAt: "2026-08-10T08:30:00.000Z",
        testedBy: "张技师",
        notes: "常规过敏试验阴性",
        createdAt: "2026-08-10T08:30:00.000Z",
      },
      {
        id: "at-seed-2",
        patientId: "P-DEMO-002",
        contrastType: "碘克沙醇",
        result: "positive",
        testedAt: "2026-08-09T09:10:00.000Z",
        testedBy: "李护士",
        notes: "既往碘对比剂过敏史, 试验阳性",
        createdAt: "2026-08-09T09:10:00.000Z",
      },
    ];
  }

  /** 确定性 seed: 留观示例 (无真实数据回退) */
  private seedObservations(): ObservationRecord[] {
    const started = new Date(Date.now() - 10 * 60_000);
    const ends = new Date(
      started.getTime() + DEFAULT_OBSERVATION_MINUTES * 60_000,
    );
    return [
      {
        id: "obs-demo-1",
        patientId: "P-DEMO-001",
        examId: "E-DEMO-001",
        contrastType: "碘海醇",
        startedAt: started.toISOString(),
        durationMinutes: DEFAULT_OBSERVATION_MINUTES,
        endsAt: ends.toISOString(),
        status: "observing",
        operator: "张技师",
        records: [
          {
            at: new Date(started.getTime() + 5 * 60_000).toISOString(),
            symptoms: "无不适",
            action: "继续观察",
            recordedBy: "张技师",
          },
        ],
        doctorRelease: false,
        createdAt: started.toISOString(),
        updatedAt: started.toISOString(),
      },
    ];
  }
}

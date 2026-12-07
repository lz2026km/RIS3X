/**
 * G005 放射RIS系统 - 登记工作站服务 (orphan module, DB-less-safe)
 *
 * 覆盖:
 *   - GET  /registration/scan              条码 / 二维码 / 身份证号 / EMPI / 手机号 → 患者检索
 *   - POST /registration/:visitId/prep-confirm 准备项合规确认 (检查前清单)
 *   - POST /registration/:visitId/consent      预约/登记采集知情同意
 *   - GET  /registration/:visitId/charge       缴费单 (费用明细)
 *   - POST /registration/:visitId/pay          缴费 (stub, 可接 finance)
 *
 * 无 DB 时全部走内存 overlay + 确定性 seed, 同一输入恒同输出。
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
import { APPOINTMENT_TRANSITIONS } from "../../appointments/appointments.service";
import { EXAM_TRANSITIONS } from "../worklist/worklist.service";
import {
  type ClinicalProfileDto,
  type IdType,
} from "../patient/patient.service";

export interface RegistrationPatient {
  patientId: string;
  name: string;
  gender: "MALE" | "FEMALE" | "OTHER";
  birthDate: string;
  age: number;
  idType: IdType;
  documentNo: string;
  empiId: string;
  insuranceNo?: string;
  phone?: string;
  isolationFlag: ClinicalProfileDto["isolationFlag"];
  structuredAllergyCodes: ClinicalProfileDto["structuredAllergyCodes"];
  pregnancyStatus: ClinicalProfileDto["pregnancyStatus"];
  renalFunction: ClinicalProfileDto["renalFunction"];
  vitals: ClinicalProfileDto["vitals"];
}

export interface ScanResult {
  query: string;
  type: string;
  matched: RegistrationPatient | null;
  candidates: RegistrationPatient[];
  source: "db" | "seed";
  scannedAt: string;
}

export interface PrepItem {
  key: string;
  label: string;
  required: boolean;
  checked: boolean;
}

export interface PrepConfirmResult {
  visitId: string;
  items: PrepItem[];
  allRequiredChecked: boolean;
  pendingKeys: string[];
  confirmedBy?: string;
  confirmedAt: string;
}

export interface ConsentRecordDto {
  id: string;
  visitId: string;
  examId?: string;
  patientId?: string;
  consentType: string;
  procedure: string;
  agreed: boolean;
  signedBy?: string;
  witnessName?: string;
  signedAt: string;
  status: "signed" | "refused" | "pending";
}

export interface ChargeItemDto {
  code: string;
  name: string;
  category: string;
  unitPrice: number;
  quantity: number;
  amount: number;
  insuranceEligible: boolean;
  voided?: boolean;
}

export interface ChargeDto {
  visitId: string;
  visitNumber: string;
  patientId: string;
  patientName: string;
  items: ChargeItemDto[];
  totalAmount: number;
  insuranceAmount: number;
  selfPayAmount: number;
  paidAmount: number;
  refundedAmount?: number;
  balance: number;
  status: "UNPAID" | "PARTIAL" | "PAID";
  paymentOrderId?: string;
  updatedAt: string;
}

export interface RegisterInput {
  appointmentId?: string;
  examId?: string;
  patientId: string;
  prepConfirmed?: boolean;
  consent?: boolean;
  paymentId?: string;
}

export interface RegisterResult {
  alreadyRegistered: boolean;
  patientId: string;
  patientName?: string;
  appointmentId?: string;
  appointmentState?: string;
  examId?: string;
  examState?: string;
  accessionNumber?: string;
  registrationNo: string;
  visitId: string;
  registeredAt: string;
  operatorId?: string;
}

export interface RegistrationCandidateAppointment {
  id: string;
  examId?: string;
  accessionNumber?: string;
  modality: string;
  bodyPart?: string;
  scheduledAt?: string;
  state: string;
  priority?: string;
}

export interface RegistrationCandidateExam {
  id: string;
  accessionNumber: string;
  modality: string;
  bodyPart: string;
  scheduledAt?: string;
  state: string;
}

export interface RegistrationCandidates {
  patientId: string;
  appointments: RegistrationCandidateAppointment[];
  exams: RegistrationCandidateExam[];
  source: "db" | "seed" | "unavailable";
}

export const DEFAULT_PREP_ITEMS: ReadonlyArray<{
  key: string;
  label: string;
  required: boolean;
}> = [
  {
    key: "identity",
    label: "患者身份双标识核对 (姓名 + 证件号)",
    required: true,
  },
  { key: "order", label: "申请单与检查项目核对", required: true },
  { key: "consent", label: "知情同意已签署", required: true },
  { key: "allergy", label: "过敏史 / 对比剂禁忌评估", required: true },
  { key: "pregnancy", label: "育龄女性妊娠状态确认", required: true },
  { key: "renal", label: "肾功能 (eGFR) 评估", required: false },
  { key: "isolation", label: "隔离 / 感染防护确认", required: false },
  {
    key: "prep",
    label: "检查前准备 (禁食/肠道准备/金属物品)",
    required: false,
  },
  { key: "barcode", label: "条码 / 腕带打印", required: false },
];

const FALLBACK_PATIENTS: RegistrationPatient[] = [
  {
    patientId: "P100001",
    name: "张伟",
    gender: "MALE",
    birthDate: "1968-03-12",
    age: 58,
    idType: "ID_CARD",
    documentNo: "110101196803120011",
    empiId: "EMPI-000001",
    insuranceNo: "YB-1101010001",
    phone: "13800001001",
    isolationFlag: "NONE",
    structuredAllergyCodes: [
      {
        code: "373255001",
        display: "碘对比剂过敏",
        severity: "MODERATE",
        reaction: "皮疹/瘙痒",
      },
    ],
    pregnancyStatus: "NOT_APPLICABLE",
    renalFunction: {
      egfr: 78,
      creatinine: 92,
      egfrSource: "LIS",
      measuredAt: "2026-08-07T07:30:00.000Z",
    },
    vitals: {
      systolicBp: 158,
      diastolicBp: 92,
      heartRate: 88,
      temperature: 36.8,
      spo2: 96,
      respiratoryRate: 18,
      measuredAt: "2026-08-07T08:40:00.000Z",
    },
  },
  {
    patientId: "P100002",
    name: "李娜",
    gender: "FEMALE",
    birthDate: "1992-11-05",
    age: 33,
    idType: "ID_CARD",
    documentNo: "110101199211050028",
    empiId: "EMPI-000002",
    insuranceNo: "YB-1101010002",
    phone: "13800001002",
    isolationFlag: "CONTACT",
    structuredAllergyCodes: [],
    pregnancyStatus: "PREGNANT",
    renalFunction: {
      egfr: 102,
      creatinine: 61,
      egfrSource: "CALCULATED",
      measuredAt: "2026-08-07T08:10:00.000Z",
    },
    vitals: {
      systolicBp: 112,
      diastolicBp: 70,
      heartRate: 96,
      temperature: 36.6,
      spo2: 99,
      respiratoryRate: 16,
      measuredAt: "2026-08-07T08:42:00.000Z",
    },
  },
  {
    patientId: "P100003",
    name: "王芳",
    gender: "FEMALE",
    birthDate: "1974-06-20",
    age: 52,
    idType: "PASSPORT",
    documentNo: "E12345678",
    empiId: "EMPI-000003",
    insuranceNo: "YB-1101010003",
    phone: "13800001003",
    isolationFlag: "NONE",
    structuredAllergyCodes: [
      {
        code: "294595009",
        display: "青霉素过敏",
        severity: "MILD",
        reaction: "皮疹",
      },
    ],
    pregnancyStatus: "NOT_APPLICABLE",
    renalFunction: {
      egfr: 68,
      creatinine: 88,
      egfrSource: "MANUAL",
      measuredAt: "2026-08-06T09:00:00.000Z",
    },
    vitals: {
      systolicBp: 132,
      diastolicBp: 84,
      heartRate: 76,
      temperature: 36.5,
      spo2: 97,
      respiratoryRate: 17,
      measuredAt: "2026-08-07T08:20:00.000Z",
    },
  },
  {
    patientId: "P100004",
    name: "陈杰",
    gender: "MALE",
    birthDate: "1986-01-30",
    age: 40,
    idType: "ID_CARD",
    documentNo: "110101198601300037",
    empiId: "EMPI-000004",
    insuranceNo: "YB-1101010004",
    phone: "13800001004",
    isolationFlag: "DROPLET",
    structuredAllergyCodes: [],
    pregnancyStatus: "NOT_APPLICABLE",
    renalFunction: {
      egfr: 41,
      creatinine: 152,
      egfrSource: "LIS",
      measuredAt: "2026-08-07T07:50:00.000Z",
    },
    vitals: {
      systolicBp: 176,
      diastolicBp: 104,
      heartRate: 118,
      temperature: 38.4,
      spo2: 92,
      respiratoryRate: 24,
      measuredAt: "2026-08-07T08:44:00.000Z",
    },
  },
];

function ageFrom(birthDate: string): number {
  const d = new Date(birthDate);
  if (Number.isNaN(d.getTime())) return 0;
  return Math.max(
    0,
    Math.floor((Date.now() - d.getTime()) / (365.25 * 86400_000)),
  );
}

function hashNum(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

@Injectable()
export class RegistrationService {
  private readonly logger = new Logger(RegistrationService.name);

  private readonly prepResults = new Map<string, PrepConfirmResult>();
  private readonly consents = new Map<string, ConsentRecordDto[]>();
  private readonly charges = new Map<string, ChargeDto>();
  private readonly extraPatients = new Map<string, RegistrationPatient>();
  private consentSeq = 0;

  constructor(@Optional() private readonly prisma?: PrismaService) {
    if (!prisma)
      this.logger.log(
        "RegistrationService: no Prisma injected (orphan mode, memory overlay + seed fallback)",
      );
  }

  // ────────────────────────────────────────────────────────────────────────────
  // 患者检索 (条码/二维码/身份证号/EMPI/手机号)
  // ────────────────────────────────────────────────────────────────────────────

  private allSeedPatients(): RegistrationPatient[] {
    return [...this.extraPatients.values(), ...FALLBACK_PATIENTS];
  }

  private matchPatients(query: string): RegistrationPatient[] {
    const q = query.trim();
    if (!q) return [];
    const lower = q.toLowerCase();
    return this.allSeedPatients().filter(
      (p) =>
        p.patientId.toLowerCase() === lower ||
        p.empiId.toLowerCase() === lower ||
        p.documentNo.toLowerCase() === lower ||
        (p.insuranceNo ?? "").toLowerCase() === lower ||
        (p.phone ?? "") === q ||
        p.name.includes(q),
    );
  }

  private async lookupDb(query: string): Promise<RegistrationPatient | null> {
    if (!this.prisma?.patient?.findFirst) return null;
    try {
      const p = await this.prisma.patient.findFirst({
        where: {
          tenantId: currentTenantId(),
          deletedAt: null,
          OR: [
            { id: query },
            { idCard: query },
            { phone: query },
            { name: query },
          ],
        },
      });
      if (!p) return null;
      const pregnancyStatus: ClinicalProfileDto["pregnancyStatus"] = (() => {
        const v = String(p.pregnancyStatus ?? "")
          .trim()
          .toLowerCase();
        if (v === "pregnant") return "PREGNANT";
        if (v === "none" || v === "not_pregnant") return "NONE";
        if (v === "postpartum") return "POSTPARTUM";
        if (v === "not_applicable" || v === "na") return "NOT_APPLICABLE";
        return "UNKNOWN";
      })();
      return {
        patientId: p.id,
        name: p.name,
        gender: (p.gender as RegistrationPatient["gender"]) ?? "OTHER",
        birthDate: p.birthDate ? p.birthDate.toISOString().slice(0, 10) : "",
        age: p.birthDate ? ageFrom(p.birthDate.toISOString()) : 0,
        idType: (p.idCard ? "ID_CARD" : "OTHER") as IdType,
        documentNo: p.idCard ?? "",
        empiId: p.id,
        phone: p.phone ?? undefined,
        isolationFlag: p.isolationFlag ? "CONTACT" : "NONE",
        structuredAllergyCodes: p.allergyHistory
          ? [{ code: "", display: p.allergyHistory, severity: "UNKNOWN" }]
          : [],
        pregnancyStatus,
        renalFunction:
          p.egfr != null ? { egfr: p.egfr, egfrSource: "LIS" } : {},
        vitals: {},
      };
    } catch {
      return null;
    }
  }

  /** GET /registration/scan?code=&type= — 解码条码/二维码/身份证号并检索患者 */
  async scan(code: string, type?: string): Promise<ScanResult> {
    const query = (code ?? "").trim();
    if (!query) throw new BadRequestException("扫描内容不能为空");
    const dbMatch = await this.lookupDb(query);
    const seeded = this.matchPatients(query);
    const matched = dbMatch ?? seeded[0] ?? null;
    return {
      query,
      type: type ?? this.inferScanType(query),
      matched,
      candidates: dbMatch
        ? [dbMatch, ...seeded.filter((p) => p.patientId !== dbMatch.patientId)]
        : seeded,
      source: dbMatch ? "db" : "seed",
      scannedAt: new Date().toISOString(),
    };
  }

  private inferScanType(query: string): string {
    if (/^EMPI-/i.test(query)) return "EMPI";
    if (/^\d{17}[\dXx]$/.test(query)) return "ID_CARD";
    if (/^1[3-9]\d{9}$/.test(query)) return "PHONE";
    if (/^(BC|QR)/i.test(query)) return "BARCODE";
    return "UNKNOWN";
  }

  /** 供前端登记页组合调用: 直接按 patientId 取患者档案 */
  async getPatient(patientId: string): Promise<RegistrationPatient | null> {
    const dbMatch = await this.lookupDb(patientId);
    if (dbMatch) return dbMatch;
    return (
      this.allSeedPatients().find((p) => p.patientId === patientId) ?? null
    );
  }

  // ────────────────────────────────────────────────────────────────────────────
  // 登记候选 (真实预约/检查) + 完成登记
  // ────────────────────────────────────────────────────────────────────────────

  /** GET /registration/candidates?patientId= — 当前患者的可登记预约/检查 */
  async getCandidates(patientId: string): Promise<RegistrationCandidates> {
    const pid = (patientId ?? "").trim();
    if (!pid) throw new BadRequestException("patientId 不能为空");
    const tenantId = currentTenantId();
    if (!this.prisma?.patient?.findFirst)
      return {
        patientId: pid,
        appointments: [],
        exams: [],
        source: "unavailable",
      };
    try {
      const patient = await this.prisma?.patient?.findFirst?.({
        where: { id: pid, tenantId, deletedAt: null },
        select: { id: true },
      });
      if (!patient) throw new NotFoundException(`Patient ${pid} not found`);
      const appointments =
        (await this.prisma?.appointment?.findMany?.({
          where: {
            tenantId,
            patientId: pid,
            state: {
              in: ["SCHEDULED", "CONFIRMED", "REGISTERED", "CHECKED_IN"],
            },
          },
          orderBy: { scheduledAt: "asc" },
          take: 50,
        })) ?? [];
      const exams =
        (await this.prisma?.exam?.findMany?.({
          where: {
            tenantId,
            patientId: pid,
            state: { in: ["SCHEDULED", "ARRIVED", "IN_PROGRESS"] },
          },
          orderBy: { createdAt: "desc" },
          take: 50,
        })) ?? [];
      const examById = new Map<string, any>(
        (exams as any[]).map((e) => [String(e.id), e]),
      );
      const appointmentExamIds = (appointments as any[])
        .map((a) => a.examId)
        .filter((id): id is string => Boolean(id));
      const missingIds = appointmentExamIds.filter((id) => !examById.has(id));
      if (missingIds.length > 0) {
        const extra =
          (await this.prisma?.exam?.findMany?.({
            where: { tenantId, id: { in: missingIds } },
            take: 50,
          })) ?? [];
        for (const e of extra as any[]) examById.set(String(e.id), e);
      }
      return {
        patientId: pid,
        appointments: (appointments as any[]).map((a) => ({
          id: String(a.id),
          examId: a.examId ?? undefined,
          accessionNumber: a.examId
            ? examById.get(String(a.examId))?.accessionNumber
            : undefined,
          modality: String(a.modality ?? ""),
          bodyPart: a.bodyPart ?? undefined,
          scheduledAt:
            a.scheduledAt instanceof Date
              ? a.scheduledAt.toISOString()
              : (a.scheduledAt ?? undefined),
          state: String(a.state ?? "SCHEDULED"),
          priority: a.priority ?? undefined,
        })),
        exams: (exams as any[]).map((e) => ({
          id: String(e.id),
          accessionNumber: String(e.accessionNumber ?? ""),
          modality: String(e.modality ?? ""),
          bodyPart: String(e.bodyPart ?? ""),
          scheduledAt:
            e.scheduledAt instanceof Date
              ? e.scheduledAt.toISOString()
              : (e.scheduledAt ?? undefined),
          state: String(e.state ?? "SCHEDULED"),
        })),
        source: "db",
      };
    } catch (err) {
      if (err instanceof NotFoundException) throw err;
      this.logger.warn(
        `[Registration] candidates unavailable: ${(err as Error)?.message}`,
      );
      return {
        patientId: pid,
        appointments: [],
        exams: [],
        source: "unavailable",
      };
    }
  }

  /**
   * POST /registration/register — 完成登记:
   * 预约 SCHEDULED/CONFIRMED → REGISTERED, 检查 SCHEDULED → ARRIVED。
   * 已登记幂等返回当前状态, 不重复推进。
   */
  async register(
    input: RegisterInput,
    operatorId?: string,
  ): Promise<RegisterResult> {
    const patientId = (input.patientId ?? "").trim();
    if (!patientId) throw new BadRequestException("patientId 不能为空");
    if (!input.appointmentId && !input.examId)
      throw new BadRequestException("appointmentId 或 examId 至少提供一个");
    const tenantId = currentTenantId();
    const db = this.prisma as any;
    if (
      !db?.appointment?.findFirst ||
      !db?.exam?.findFirst ||
      !db?.patient?.findFirst
    )
      throw new BadRequestException("登记需要真实预约/检查数据源");
    const now = new Date();
    try {
      let appointment: any = null;
      if (input.appointmentId) {
        appointment = await db.appointment.findFirst({
          where: { id: input.appointmentId, tenantId },
        });
        if (!appointment)
          throw new NotFoundException(
            `Appointment ${input.appointmentId} not found`,
          );
        if (appointment.patientId !== patientId)
          throw new BadRequestException("预约不属于当前患者");
        if (["CANCELLED", "NO_SHOW", "COMPLETED"].includes(appointment.state))
          throw new BadRequestException(
            `预约状态 ${appointment.state} 不可登记`,
          );
      }
      if (
        appointment?.examId &&
        input.examId &&
        appointment.examId !== input.examId
      )
        throw new BadRequestException("检查与预约不匹配");
      const effectiveExamId = input.examId ?? appointment?.examId ?? undefined;
      let exam: any = null;
      if (effectiveExamId) {
        exam = await db.exam.findFirst({
          where: { id: effectiveExamId, tenantId },
        });
        if (!exam)
          throw new NotFoundException(`Exam ${effectiveExamId} not found`);
        if (exam.patientId !== patientId)
          throw new BadRequestException("检查不属于当前患者");
        if (exam.state === "CANCELLED")
          throw new BadRequestException("检查已取消, 不可登记");
      }
      const patient = await db.patient.findFirst({
        where: { id: patientId, tenantId, deletedAt: null },
        select: { id: true, name: true },
      });
      if (!patient)
        throw new NotFoundException(`Patient ${patientId} not found`);

      let changed = false;
      const appointmentFrom = appointment?.state as string | undefined;
      if (
        appointment &&
        !["REGISTERED", "CHECKED_IN", "IN_PROGRESS"].includes(appointment.state)
      ) {
        this.assertAppointmentRegisterTransition(
          appointment.state,
          appointment.id,
        );
        await db.appointment.update({
          where: { id: appointment.id, tenantId },
          data: { state: "REGISTERED" },
        });
        appointment.state = "REGISTERED";
        changed = true;
      }
      const examFrom = exam?.state as string | undefined;
      const examPastArrival = [
        "ARRIVED",
        "IN_PROGRESS",
        "PAUSED",
        "COMPLETED",
        "IMAGE_READY",
        "QC_REJECT",
        "QC_PASS",
        "PENDING_REPORT",
      ].includes(exam?.state);
      if (exam && !examPastArrival) {
        this.assertExamArriveTransition(exam.state, exam.id);
        await db.exam.update({
          where: { id: exam.id, tenantId },
          data: { state: "ARRIVED", arrivedAt: exam.arrivedAt ?? now },
        });
        exam.state = "ARRIVED";
        changed = true;
      }

      const visitId = String(
        exam?.id ?? appointment?.id ?? effectiveExamId ?? "",
      );
      const result: RegisterResult = {
        alreadyRegistered: !changed,
        patientId,
        patientName: patient.name,
        appointmentId: appointment?.id,
        appointmentState: appointment?.state,
        examId: exam?.id ?? effectiveExamId,
        examState: exam?.state,
        accessionNumber: exam?.accessionNumber ?? undefined,
        registrationNo: String(
          exam?.accessionNumber ??
            appointment?.id ??
            exam?.id ??
            effectiveExamId ??
            "",
        ),
        visitId,
        registeredAt: now.toISOString(),
        operatorId,
      };
      if (input.paymentId) {
        const linkedCharge = this.charges.get(visitId);
        if (linkedCharge) linkedCharge.paymentOrderId = input.paymentId;
      }
      await this.writeRegistrationAudit(result, {
        appointmentFrom,
        examFrom,
        prepConfirmed: Boolean(input.prepConfirmed),
        consent: Boolean(input.consent),
        paymentId: input.paymentId,
      });
      return result;
    } catch (err) {
      if (
        err instanceof BadRequestException ||
        err instanceof NotFoundException
      )
        throw err;
      throw new BadRequestException(
        `登记失败: ${(err as Error)?.message ?? "数据源不可用"}`,
      );
    }
  }

  private assertAppointmentRegisterTransition(from: string, id: string): void {
    const allowed =
      APPOINTMENT_TRANSITIONS[from as keyof typeof APPOINTMENT_TRANSITIONS] ??
      [];
    if (!allowed.includes("REGISTERED"))
      throw new BadRequestException(
        `INVALID_TRANSITION: Appointment ${id} ${from} → REGISTERED 不允许 (合法流转: ${allowed.length > 0 ? allowed.join("/") : "无 (终态)"})`,
      );
  }

  private assertExamArriveTransition(from: string, id: string): void {
    const allowed =
      EXAM_TRANSITIONS[from as keyof typeof EXAM_TRANSITIONS] ?? [];
    if (!allowed.includes("ARRIVED"))
      throw new BadRequestException(
        `INVALID_TRANSITION: Exam ${id} ${from} → ARRIVED 不允许 (合法流转: ${allowed.length > 0 ? allowed.join("/") : "无 (终态)"})`,
      );
  }

  private async writeRegistrationAudit(
    result: RegisterResult,
    extra: Record<string, unknown>,
  ): Promise<void> {
    const audit = (this.prisma as any)?.auditLog?.create;
    if (!audit) return;
    try {
      const detail = JSON.parse(
        JSON.stringify({
          patientId: result.patientId,
          appointmentId: result.appointmentId,
          appointmentState: result.appointmentState,
          examId: result.examId,
          examState: result.examState,
          accessionNumber: result.accessionNumber,
          alreadyRegistered: result.alreadyRegistered,
          ...extra,
        }),
      ) as Record<string, unknown>;
      await audit.call((this.prisma as any).auditLog, {
        data: {
          tenantId: currentTenantId(),
          userId: result.operatorId ?? null,
          action: "REGISTER",
          resource: "registration",
          resourceId: result.visitId || null,
          detail,
          success: true,
        },
      });
    } catch (err) {
      this.logger.warn(
        `[Registration] audit write skipped: ${(err as Error)?.message}`,
      );
    }
  }

  // ────────────────────────────────────────────────────────────────────────────
  // 准备项确认
  // ────────────────────────────────────────────────────────────────────────────

  /** POST /registration/:visitId/prep-confirm — 准备项合规确认 */
  async prepConfirm(
    visitId: string,
    body: { items?: PrepItem[]; confirmedBy?: string },
  ): Promise<PrepConfirmResult> {
    const provided = Array.isArray(body.items) ? body.items : [];
    const items: PrepItem[] = DEFAULT_PREP_ITEMS.map((def) => {
      const incoming = provided.find((i) => i.key === def.key);
      return {
        key: def.key,
        label: incoming?.label ?? def.label,
        required: incoming?.required ?? def.required,
        checked: Boolean(incoming?.checked),
      };
    });
    const pendingKeys = items
      .filter((i) => i.required && !i.checked)
      .map((i) => i.key);
    const result: PrepConfirmResult = {
      visitId,
      items,
      allRequiredChecked: pendingKeys.length === 0,
      pendingKeys,
      confirmedBy: body.confirmedBy,
      confirmedAt: new Date().toISOString(),
    };
    this.prepResults.set(visitId, result);
    return result;
  }

  getPrepConfirm(visitId: string): PrepConfirmResult | null {
    return this.prepResults.get(visitId) ?? null;
  }

  // ────────────────────────────────────────────────────────────────────────────
  // 知情同意
  // ────────────────────────────────────────────────────────────────────────────

  /** POST /registration/:visitId/consent — 预约/登记采集知情同意 (同步 Exam.consentStatus 供 Time-Out 门禁) */
  async recordConsent(
    visitId: string,
    body: {
      patientId?: string;
      examId?: string;
      consentType?: string;
      procedure?: string;
      agreed?: boolean;
      signedBy?: string;
      witnessName?: string;
    },
  ): Promise<ConsentRecordDto> {
    const record: ConsentRecordDto = {
      id: `consent-${++this.consentSeq}`,
      visitId,
      examId: body.examId,
      patientId: body.patientId,
      consentType: body.consentType ?? "registration",
      procedure: body.procedure ?? "影像检查登记",
      agreed: body.agreed !== false,
      signedBy: body.signedBy,
      witnessName: body.witnessName,
      signedAt: new Date().toISOString(),
      status: body.agreed === false ? "refused" : "signed",
    };
    const list = this.consents.get(visitId) ?? [];
    list.push(record);
    this.consents.set(visitId, list);
    await this.persistConsentStatus(
      body.examId,
      visitId,
      record.status === "refused" ? "refused" : "signed",
    );
    return record;
  }

  /** 同意书状态落 Exam (精确到当前检查; 无 examId 时仅尝试 visitId 直匹配, 不按患者猜测) */
  private async persistConsentStatus(
    examId: string | undefined,
    visitId: string,
    status: "signed" | "refused",
  ): Promise<void> {
    if (!this.prisma?.exam?.updateMany) return;
    const tenantId = currentTenantId();
    try {
      if (examId) {
        await this.prisma.exam.updateMany({
          where: { id: examId, tenantId },
          data: { consentStatus: status },
        });
        return;
      }
      await this.prisma.exam.updateMany({
        where: { id: visitId, tenantId },
        data: { consentStatus: status },
      });
    } catch (err) {
      this.logger.warn(
        `[Registration] consent status persist skipped: ${(err as Error)?.message}`,
      );
    }
  }

  listConsents(visitId: string): ConsentRecordDto[] {
    return this.consents.get(visitId) ?? [];
  }

  // ────────────────────────────────────────────────────────────────────────────
  // 缴费
  // ────────────────────────────────────────────────────────────────────────────

  private seedCharge(
    visitId: string,
    patientId?: string,
    patientName?: string,
  ): ChargeDto {
    const h = hashNum(visitId || "VISIT");
    const catalog: Array<{
      code: string;
      name: string;
      category: string;
      price: number;
      ins: boolean;
    }> = [
      {
        code: "EXAM-CT",
        name: "CT 平扫 (单部位)",
        category: "检查费",
        price: 380,
        ins: true,
      },
      {
        code: "EXAM-CT-ENH",
        name: "CT 增强 (含对比剂)",
        category: "检查费",
        price: 680,
        ins: true,
      },
      {
        code: "CONTRAST",
        name: "碘对比剂 (碘海醇 300mgI/ml)",
        category: "药品费",
        price: 260,
        ins: false,
      },
      {
        code: "FILM",
        name: "激光胶片 (14x17)",
        category: "材料费",
        price: 45,
        ins: false,
      },
      {
        code: "SERVICE",
        name: "影像诊断服务费",
        category: "服务费",
        price: 120,
        ins: true,
      },
    ];
    const count = 2 + (h % 3);
    const items: ChargeItemDto[] = catalog.slice(0, count).map((c) => ({
      code: c.code,
      name: c.name,
      category: c.category,
      unitPrice: c.price,
      quantity: 1,
      amount: c.price,
      insuranceEligible: c.ins,
    }));
    const totals = this.computeChargeTotals(items, 0);
    return {
      visitId,
      visitNumber: `V${new Date().getFullYear()}${String(h % 100000).padStart(5, "0")}`,
      patientId: patientId?.trim() ?? "",
      patientName: patientName?.trim() || patientId?.trim() || "未知患者",
      items,
      ...totals,
      paidAmount: 0,
      refundedAmount: 0,
      status: "UNPAID",
      updatedAt: new Date().toISOString(),
    };
  }

  private computeChargeTotals(
    items: ChargeItemDto[],
    paidAmount: number,
  ): Pick<
    ChargeDto,
    "totalAmount" | "insuranceAmount" | "selfPayAmount" | "balance" | "status"
  > {
    const active = items.filter((i) => !i.voided);
    const totalAmount = active.reduce((a, i) => a + i.amount, 0);
    const insuranceAmount = Math.round(
      active
        .filter((i) => i.insuranceEligible)
        .reduce((a, i) => a + i.amount, 0) * 0.7,
    );
    const balance = Math.max(0, totalAmount - paidAmount);
    return {
      totalAmount,
      insuranceAmount,
      selfPayAmount: totalAmount - insuranceAmount,
      balance,
      status:
        balance <= 0 && paidAmount > 0
          ? "PAID"
          : paidAmount > 0
            ? "PARTIAL"
            : "UNPAID",
    };
  }

  /** GET /registration/:visitId/charge?patientId=&patientName= — 缴费单 (患者来自当前登记上下文) */
  getCharge(
    visitId: string,
    patientId?: string,
    patientName?: string,
  ): ChargeDto {
    const existing = this.charges.get(visitId);
    if (existing) {
      if (patientId?.trim()) existing.patientId = patientId.trim();
      if (patientName?.trim() || patientId?.trim())
        existing.patientName =
          patientName?.trim() || patientId?.trim() || existing.patientName;
      return existing;
    }
    const seeded = this.seedCharge(visitId, patientId, patientName);
    this.charges.set(visitId, seeded);
    return seeded;
  }

  /** POST /registration/:visitId/pay — 登记缴费单落账 */
  async pay(
    visitId: string,
    body: {
      amount?: number;
      method?: string;
      operator?: string;
      paymentId?: string;
    },
  ): Promise<
    ChargeDto & { method: string; paidAt: string; operator?: string }
  > {
    const charge = this.getCharge(visitId);
    if (charge.balance <= 0 && charge.status === "PAID") {
      return {
        ...charge,
        method: body.method ?? "CASH",
        paidAt: new Date().toISOString(),
        operator: body.operator,
      };
    }
    const amount = body.amount ?? charge.balance;
    if (!Number.isFinite(amount) || amount <= 0)
      throw new BadRequestException("缴费金额必须大于 0");
    if (amount > charge.balance + 0.001)
      throw new BadRequestException("缴费金额不能超过待缴金额");
    const paidAmount = Math.min(charge.totalAmount, charge.paidAmount + amount);
    const totals = this.computeChargeTotals(charge.items, paidAmount);
    const updated: ChargeDto = {
      ...charge,
      ...totals,
      paidAmount,
      paymentOrderId: body.paymentId ?? charge.paymentOrderId,
      updatedAt: new Date().toISOString(),
    };
    this.charges.set(visitId, updated);
    return {
      ...updated,
      method: body.method ?? "CASH",
      paidAt: new Date().toISOString(),
      operator: body.operator,
    };
  }

  /** PATCH /registration/:visitId/charge/items/:code — 改量/作废 */
  updateChargeItem(
    visitId: string,
    code: string,
    body: { quantity?: number; voided?: boolean; reason?: string },
  ): ChargeDto {
    const charge = this.getCharge(visitId);
    const item = charge.items.find((i) => i.code === code);
    if (!item) throw new NotFoundException(`Charge item ${code} not found`);
    if (body.voided) {
      item.voided = true;
      item.quantity = 0;
      item.amount = 0;
    } else if (body.quantity !== undefined) {
      if (!Number.isInteger(body.quantity) || body.quantity < 1)
        throw new BadRequestException("数量必须为大于 0 的整数");
      item.voided = false;
      item.quantity = body.quantity;
      item.amount = item.unitPrice * body.quantity;
    } else {
      throw new BadRequestException("quantity 或 voided 至少提供一个");
    }
    const totals = this.computeChargeTotals(charge.items, charge.paidAmount);
    const updated: ChargeDto = {
      ...charge,
      ...totals,
      updatedAt: new Date().toISOString(),
    };
    this.charges.set(visitId, updated);
    return updated;
  }

  /** POST /registration/:visitId/refund — 退费后回写登记缴费单 */
  refundCharge(
    visitId: string,
    body: {
      amount?: number;
      reason?: string;
      paymentId?: string;
      operator?: string;
    },
  ): ChargeDto {
    const charge = this.getCharge(visitId);
    const refundable = Math.max(
      0,
      charge.paidAmount - (charge.refundedAmount ?? 0),
    );
    if (refundable <= 0)
      throw new BadRequestException("无可退金额 (缴费单尚未支付)");
    const amount = body.amount ?? refundable;
    if (!Number.isFinite(amount) || amount <= 0)
      throw new BadRequestException("退费金额必须大于 0");
    if (amount > refundable + 0.001)
      throw new BadRequestException(`退费金额不能超过可退金额 ${refundable}`);
    const paidAmount = Math.max(0, charge.paidAmount - amount);
    const totals = this.computeChargeTotals(charge.items, paidAmount);
    const updated: ChargeDto = {
      ...charge,
      ...totals,
      paidAmount,
      refundedAmount: (charge.refundedAmount ?? 0) + amount,
      paymentOrderId: body.paymentId ?? charge.paymentOrderId,
      updatedAt: new Date().toISOString(),
    };
    this.charges.set(visitId, updated);
    return updated;
  }
}

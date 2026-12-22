import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
  PreconditionFailedException,
  HttpException,
  OnModuleInit,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { QueueService } from "../queue/queue.service";
import { NotificationsGateway } from "../notifications/notifications.gateway";
import { randomUUID, createHmac } from "crypto";
import { setTimeout } from "timers/promises";
import {
  BundleSchema,
  CreatePatientSchema,
  CreateSubscriptionSchema,
  UpdatePatientSchema,
} from "./fhir.schema";
import { isPublicUrl } from "./fhir-ssrf";
import { getCurrentTenantId } from "../common/interceptors/tenant-context.interceptor";
import {
  applyJsonPatch,
  JsonPatchError,
  parseJsonPatch,
} from "./fhir-json-patch";
import { operationOutcome } from "./fhir-operation-outcome";
import { z } from "zod";
import type { Prisma } from "@prisma/client";

type CreatePatientDto = z.infer<typeof CreatePatientSchema>;
type UpdatePatientDto = z.infer<typeof UpdatePatientSchema>;
type CreateSubscriptionDto = z.infer<typeof CreateSubscriptionSchema>;
type BundleDto = z.infer<typeof BundleSchema>;

/**
 * [v3.0.6.35-1] Practitioner = 临床人员 (医生/主任/技师/护士)。
 * 行政管理 (ADMIN) 不属于 Practitioner; 与前端 DOCTOR_MASTER (医生/技师/护士) 对齐。
 */
const PRACTITIONER_ROLES = [
  "DOCTOR",
  "DIRECTOR",
  "TECHNICIAN",
  "NURSE",
] as const;

/** Practitioner identifier 的 system 命名空间 (与 search 的 token 解析共用) */
const PRACTITIONER_ID_SYSTEM = "http://ris.local/practitioner-id";
const PRACTITIONER_USERNAME_SYSTEM = "http://ris.local/username";

/**
 * [v3.0.6.34-1] Bundle 条目执行的数据库客户端窄接口。
 * batch 直接传 PrismaService; transaction 传 $transaction 回调里的 tx,
 * 保证事务内不再出现 this.prisma 硬编码。
 */
type BundleDbClient = Prisma.TransactionClient;

interface BundleNotification {
  resourceType: string;
  resource: Record<string, unknown>;
}

interface BundleEntryResult {
  resource: Record<string, unknown>;
  status: string;
  location: string;
  notifications: BundleNotification[];
}

@Injectable()
export class FhirService implements OnModuleInit {
  private readonly logger = new Logger(FhirService.name);
  private subscriptions: Map<
    string,
    { endpoint: string; criteria: unknown; channel: Record<string, unknown> }
  > = new Map();

  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: QueueService,
    private readonly gateway: NotificationsGateway,
  ) {}

  async onModuleInit() {
    try {
      await this.reloadSubscriptions();
    } catch (error) {
      // [W6] DB 不可用时降级启动: 订阅缓存留空, 请求时再懒加载
      this.logger.warn(
        `[W6] reloadSubscriptions failed (${error instanceof Error ? error.message : "unknown error"}); starting with empty subscription cache.`,
      );
    }
  }

  private async reloadSubscriptions() {
    const subs = await this.prisma.fhirResource.findMany({
      where: { resourceType: "Subscription", tenantId: getCurrentTenantId() },
    });
    this.subscriptions.clear();
    for (const s of subs) {
      const content = s.content as any;
      if (content?.status === "active" && content?.channel?.type) {
        this.subscriptions.set(s.id, {
          endpoint: content.channel.endpoint,
          criteria: content.criteria,
          channel: content.channel,
        });
      }
    }
  }

  // ── Patient ────────────────────────────────────────────
  async readPatient(id: string) {
    const p = await this.prisma.patient.findFirst({
      where: { id, tenantId: getCurrentTenantId() },
    });
    if (!p) throw new NotFoundException(`Patient ${id} not found`);
    return this.toFhirPatient(p);
  }

  async searchPatient(query: {
    name?: string;
    identifier?: string;
    birthdate?: string;
    _count?: string;
  }) {
    const where = this.patientSearchWhere(query);
    const take = Number(query._count ?? 50);
    const patients = await this.prisma.patient.findMany({ where, take });
    return this.Bundle(patients.map((p) => this.toFhirPatient(p)));
  }

  /**
   * [v3.0.6.33-1] 患者搜索条件 -> Prisma where (search-type 与条件写操作共用一套语义)。
   * identifier 支持 FHIR token 形式 `system|value` (system 未落库, 仅按 value 匹配)。
   */
  private patientSearchWhere(query: {
    name?: string;
    identifier?: string;
    birthdate?: string;
    _id?: string;
  }): Record<string, unknown> {
    const where: Record<string, unknown> = {
      tenantId: getCurrentTenantId(),
    };
    if (query.name) {
      where.name = { contains: query.name, mode: "insensitive" };
    }
    if (query.identifier) {
      const raw = query.identifier;
      const value = raw.includes("|") ? raw.slice(raw.indexOf("|") + 1) : raw;
      if (!value) {
        throw new BadRequestException(
          operationOutcome("invalid", "identifier 条件缺少 value", {
            expression: "identifier",
          }),
        );
      }
      where.idCard = value;
    }
    if (query.birthdate) {
      const date = new Date(query.birthdate);
      if (Number.isNaN(date.getTime())) {
        throw new BadRequestException(
          operationOutcome("invalid", `无效的 birthdate: ${query.birthdate}`, {
            expression: "birthdate",
          }),
        );
      }
      where.birthDate = date;
    }
    if (query._id) where.id = query._id;
    return where;
  }

  /**
   * [v3.0.6.33-1] 解析条件查询串 (If-None-Exist 头 / PUT 条件更新的 URL 参数)。
   * 只接受服务端真实支持的搜索参数, 编码错误 / 重复参数 / 未知参数一律 400。
   */
  private parseConditionalQuery(rawQuery: string): {
    name?: string;
    identifier?: string;
    birthdate?: string;
    _id?: string;
  } {
    const text = (rawQuery ?? "").trim().replace(/^\?/, "");
    if (!text) {
      throw new BadRequestException(
        operationOutcome("invalid", "条件查询不能为空 (例如 identifier=xxx)"),
      );
    }
    const params: Record<string, string> = {};
    for (const pair of text.split("&")) {
      if (!pair) continue;
      const eq = pair.indexOf("=");
      const rawKey = eq === -1 ? pair : pair.slice(0, eq);
      const rawValue = eq === -1 ? "" : pair.slice(eq + 1);
      let key: string;
      let value: string;
      try {
        key = decodeURIComponent(rawKey);
        value = decodeURIComponent(rawValue.replace(/\+/g, " "));
      } catch {
        throw new BadRequestException(
          operationOutcome("invalid", `条件查询编码无效: ${pair}`),
        );
      }
      if (Object.prototype.hasOwnProperty.call(params, key)) {
        throw new BadRequestException(
          operationOutcome("not-supported", `暂不支持重复参数: ${key}`),
        );
      }
      params[key] = value;
    }
    const allowed = ["name", "identifier", "birthdate", "_id"];
    for (const key of Object.keys(params)) {
      if (!allowed.includes(key)) {
        throw new BadRequestException(
          operationOutcome("not-supported", `不支持的条件查询参数: ${key}`),
        );
      }
    }
    return params;
  }

  /** 条件写操作: 最多取 2 条即可区分 0 / 1 / 多条 (多条在 FHIR 里是 412) */
  private async findPatientsByCondition(query: {
    name?: string;
    identifier?: string;
    birthdate?: string;
    _id?: string;
  }) {
    return this.prisma.patient.findMany({
      where: this.patientSearchWhere(query),
      take: 2,
    });
  }

  /**
   * [v3.0.6.33-1] POST /fhir/r4/Patient + If-None-Exist (FHIR conditional create)
   *   命中 1 条 -> 返回已存在资源 (HTTP 200)
   *   命中多条 -> 412 OperationOutcome
   *   未命中   -> 正常创建 (HTTP 201)
   */
  async conditionalCreatePatient(
    body: CreatePatientDto,
    ifNoneExist: string,
  ): Promise<{ created: boolean; resource: Record<string, unknown> }> {
    const matches = await this.findPatientsByCondition(
      this.parseConditionalQuery(ifNoneExist),
    );
    if (matches.length > 1) {
      throw new PreconditionFailedException(
        operationOutcome(
          "multiple-matches",
          "If-None-Exist 匹配到多个 Patient, 拒绝创建",
          { expression: "If-None-Exist" },
        ),
      );
    }
    const existing = matches[0];
    if (existing) {
      return { created: false, resource: this.toFhirPatient(existing) };
    }
    return { created: true, resource: await this.createPatient(body) };
  }

  /**
   * [v3.0.6.33-1] PUT /fhir/r4/Patient?<search> (FHIR conditional update)
   *   命中 1 条 -> 更新该条 (HTTP 200)
   *   命中多条 -> 412 OperationOutcome
   *   未命中   -> 请求体足以创建时新建 (HTTP 201), 否则 400
   */
  async conditionalUpdatePatient(
    body: UpdatePatientDto,
    rawQuery: string,
  ): Promise<{ created: boolean; resource: Record<string, unknown> }> {
    const matches = await this.findPatientsByCondition(
      this.parseConditionalQuery(rawQuery),
    );
    if (matches.length > 1) {
      throw new PreconditionFailedException(
        operationOutcome(
          "multiple-matches",
          "条件更新匹配到多个 Patient, 拒绝更新",
        ),
      );
    }
    const existing = matches[0];
    if (existing) {
      return {
        created: false,
        resource: await this.updatePatient(existing.id, body),
      };
    }
    const parsed = CreatePatientSchema.safeParse({
      resourceType: "Patient",
      ...body,
    });
    if (!parsed.success) {
      throw new BadRequestException(
        operationOutcome(
          "required",
          "条件更新未命中且请求体不足以创建 Patient (至少需要 name)",
          { expression: "Patient.name" },
        ),
      );
    }
    return { created: true, resource: await this.createPatient(parsed.data) };
  }

  /**
   * [v3.0.6.35-1] DELETE /fhir/r4/Patient?<search> (FHIR conditional delete)
   *   命中 1 条 -> 删除并返回 OperationOutcome (HTTP 200, 与 DELETE /Patient/:id 一致)
   *   未命中   -> 404 OperationOutcome
   *   命中多条 -> 412 OperationOutcome
   * 查询参数非法 (空 / 未知 / 重复) 时由 parseConditionalQuery 抛 400。
   */
  async conditionalDeletePatient(
    rawQuery: string,
  ): Promise<Record<string, unknown>> {
    const matches = await this.findPatientsByCondition(
      this.parseConditionalQuery(rawQuery),
    );
    if (matches.length === 0) {
      throw new NotFoundException(
        operationOutcome("not-found", "条件删除未匹配到 Patient", {
          expression: rawQuery,
        }),
      );
    }
    if (matches.length > 1) {
      throw new PreconditionFailedException(
        operationOutcome(
          "multiple-matches",
          "条件删除匹配到多个 Patient, 拒绝删除",
          { expression: rawQuery },
        ),
      );
    }
    return this.deletePatientIn(this.prisma, matches[0]!.id);
  }

  /**
   * [v3.0.6.33-1] PATCH /fhir/r4/Patient/:id —— RFC 6902 JSON Patch。
   * 在 toFhirPatient 的 JSON 视图上原子应用补丁, 校验后写回 Patient 列;
   * 完整补丁结果另存 FhirResource.content (版本号 +1) 以便审计追溯。
   */
  async patchPatient(
    id: string,
    payload: unknown,
  ): Promise<Record<string, unknown>> {
    let operations: ReturnType<typeof parseJsonPatch>;
    try {
      operations = parseJsonPatch(payload);
    } catch (error) {
      throw this.patchException(error);
    }
    const tenantId = getCurrentTenantId();
    const existing = await this.prisma.patient.findFirst({
      where: { id, tenantId },
    });
    if (!existing) {
      throw new NotFoundException(
        operationOutcome("not-found", `Patient ${id} not found`, {
          expression: `Patient/${id}`,
        }),
      );
    }
    const current = this.toFhirPatient(existing);
    let patched: Record<string, unknown>;
    try {
      patched = applyJsonPatch(current, operations);
    } catch (error) {
      throw this.patchException(error);
    }
    if (patched.resourceType !== "Patient") {
      throw new BadRequestException(
        operationOutcome(
          "invalid",
          "PATCH 结果 resourceType 必须保持为 Patient",
          { expression: "/resourceType" },
        ),
      );
    }
    if (patched.id !== id) {
      throw new BadRequestException(
        operationOutcome("invalid", "PATCH 不允许修改资源 id", {
          expression: "/id",
        }),
      );
    }
    const data = this.patientDataFromFhir(patched);
    let updated;
    try {
      updated = await this.prisma.patient.update({
        where: { id, tenantId },
        data,
      });
    } catch (error) {
      if ((error as { code?: string }).code === "P2002") {
        throw new ConflictException(
          operationOutcome("duplicate", "identifier 已被其他 Patient 占用", {
            expression: "/identifier",
          }),
        );
      }
      throw error;
    }
    await this.prisma.fhirResource
      .updateMany({
        where: { id, tenantId },
        data: { content: patched as never, versionId: { increment: 1 } },
      })
      .catch((error: Error) =>
        this.logger.warn(
          `Failed to persist patched FHIR Patient ${id}: ${error.message}`,
        ),
      );
    return this.toFhirPatient(updated);
  }

  private patchException(error: unknown): BadRequestException {
    if (error instanceof JsonPatchError) {
      const at =
        error.index >= 0
          ? ` (操作 #${error.index}${error.path ? ` @ ${error.path}` : ""})`
          : "";
      return new BadRequestException(
        operationOutcome(
          "invalid",
          `JSON Patch 无效${at}: ${error.message}`,
          error.path ? { expression: error.path } : {},
        ),
      );
    }
    return new BadRequestException(
      operationOutcome(
        "invalid",
        error instanceof Error ? error.message : String(error),
      ),
    );
  }

  /**
   * PATCH 后的 FHIR 视图 -> Patient 表可写列。
   * 只映射服务端真实存储的字段 (name/gender/birthDate/idCard/phone);
   * name 列与 create/update 一致取 family。
   */
  private patientDataFromFhir(
    resource: Record<string, unknown>,
  ): Record<string, unknown> {
    const genderMap: Record<string, "MALE" | "FEMALE" | "OTHER"> = {
      male: "MALE",
      female: "FEMALE",
      other: "OTHER",
      unknown: "OTHER",
    };
    const data: Record<string, unknown> = {};

    const names = Array.isArray(resource.name)
      ? (resource.name as Array<Record<string, unknown>>)
      : [];
    const first = names[0];
    const family = typeof first?.family === "string" ? first.family : "";
    const given = Array.isArray(first?.given)
      ? (first.given as unknown[]).filter(
          (g): g is string => typeof g === "string",
        )
      : [];
    if (family) data.name = family;
    else if (given.length > 0) data.name = given.join(" ");

    if (typeof resource.gender === "string") {
      if (!Object.prototype.hasOwnProperty.call(genderMap, resource.gender)) {
        throw new BadRequestException(
          operationOutcome(
            "code-invalid",
            `无效的 gender: ${resource.gender}`,
            {
              expression: "/gender",
            },
          ),
        );
      }
      data.gender = genderMap[resource.gender];
    }

    if (resource.birthDate === null) {
      data.birthDate = null;
    } else if (typeof resource.birthDate === "string") {
      const date = new Date(resource.birthDate);
      if (Number.isNaN(date.getTime())) {
        throw new BadRequestException(
          operationOutcome(
            "invalid",
            `无效的 birthDate: ${resource.birthDate}`,
            { expression: "/birthDate" },
          ),
        );
      }
      data.birthDate = date;
    }

    if (resource.identifier === undefined || resource.identifier === null) {
      // 视图恒含 identifier 数组; 缺失只可能来自 PATCH remove
      data.idCard = null;
    } else if (Array.isArray(resource.identifier)) {
      const identifier = resource.identifier[0] as
        Record<string, unknown> | undefined;
      data.idCard =
        typeof identifier?.value === "string" && identifier.value
          ? identifier.value
          : null;
    } else {
      throw new BadRequestException(
        operationOutcome("invalid", "identifier 必须是数组", {
          expression: "/identifier",
        }),
      );
    }

    if (resource.telecom === undefined || resource.telecom === null) {
      data.phone = null;
    } else if (Array.isArray(resource.telecom)) {
      const phone = (resource.telecom as Array<Record<string, unknown>>).find(
        (t) => t.system === "phone",
      );
      data.phone =
        typeof phone?.value === "string" && phone.value ? phone.value : null;
    } else {
      throw new BadRequestException(
        operationOutcome("invalid", "telecom 必须是数组", {
          expression: "/telecom",
        }),
      );
    }

    return data;
  }

  // ── [v3.0.6.34-1] 写操作拆成 "In(client, ...)" 核心 + 公开入口 ──
  // 核心方法只接收数据库客户端 (PrismaService 或事务 tx), 供 batch/transaction 复用;
  // 公开入口负责事务外的副作用 (订阅通知)。

  private async createPatientIn(
    client: BundleDbClient,
    body: CreatePatientDto,
  ): Promise<Record<string, unknown>> {
    const genderMap: Record<string, "MALE" | "FEMALE" | "OTHER"> = {
      male: "MALE",
      female: "FEMALE",
      other: "OTHER",
      unknown: "OTHER",
    };
    const p = await client.patient.create({
      data: {
        tenantId: getCurrentTenantId(),
        name: body.name?.[0]?.family ?? "",
        gender: genderMap[body.gender ?? ""] ?? "OTHER",
        birthDate: body.birthDate ? new Date(body.birthDate) : null,
        idCard: body.identifier?.[0]?.value ?? null,
        phone: body.telecom?.find((t) => t.system === "phone")?.value ?? null,
      },
    });
    const resource = this.toFhirPatient(p);
    await this.storeResourceIn(client, resource);
    return resource;
  }

  async createPatient(body: CreatePatientDto) {
    const resource = await this.createPatientIn(this.prisma, body);
    await this.notifySubscriptions("Patient", resource);
    return resource;
  }

  private async updatePatientIn(
    client: BundleDbClient,
    id: string,
    body: UpdatePatientDto,
  ): Promise<Record<string, unknown>> {
    const genderMap: Record<string, "MALE" | "FEMALE" | "OTHER"> = {
      male: "MALE",
      female: "FEMALE",
      other: "OTHER",
      unknown: "OTHER",
    };
    const tenantId = getCurrentTenantId();
    const existing = await client.patient.findFirst({
      where: { id, tenantId },
    });
    if (!existing) throw new NotFoundException(`Patient ${id} not found`);
    const p = await client.patient.update({
      where: { id, tenantId },
      data: {
        name: body.name?.[0]?.family ?? existing.name,
        gender: body.gender
          ? (genderMap[body.gender] ?? "OTHER")
          : existing.gender,
        birthDate: body.birthDate
          ? new Date(body.birthDate)
          : existing.birthDate,
        idCard: body.identifier?.[0]?.value ?? existing.idCard,
        phone:
          body.telecom?.find((t) => t.system === "phone")?.value ??
          existing.phone,
      },
    });
    return this.toFhirPatient(p);
  }

  async updatePatient(id: string, body: UpdatePatientDto) {
    return this.updatePatientIn(this.prisma, id, body);
  }

  private async deletePatientIn(
    client: BundleDbClient,
    id: string,
  ): Promise<Record<string, unknown>> {
    await client.patient.deleteMany({
      where: { id, tenantId: getCurrentTenantId() },
    });
    return {
      resourceType: "OperationOutcome",
      issue: [{ severity: "information", code: "deleted" }],
    };
  }

  async deletePatient(id: string) {
    return this.deletePatientIn(this.prisma, id);
  }

  // ── Practitioner ──────────────────────────────────────
  // [v3.0.6.35-1] 本仓库没有独立的 Doctor 模型, 医生主数据就是 users 表里的
  // 临床人员 (医生/主任/技师/护士), 因此 Practitioner 由 User 映射:
  //   id -> Practitioner.id, username -> identifier, fullName -> name, active -> active。
  // User 模型没有 gender / phone 列, 对应元素只在源数据存在时输出, 不编造。

  async readPractitioner(id: string) {
    const u = await this.prisma.user.findFirst({
      where: {
        id,
        tenantId: getCurrentTenantId(),
        role: { in: [...PRACTITIONER_ROLES] },
      },
    });
    if (!u) {
      throw new NotFoundException(
        operationOutcome("not-found", `Practitioner ${id} not found`, {
          expression: `Practitioner/${id}`,
        }),
      );
    }
    return this.toFhirPractitioner(u);
  }

  async searchPractitioner(query: {
    name?: string;
    identifier?: string;
    _count?: string;
  }) {
    const where = this.practitionerSearchWhere(query);
    const take = Number(query._count ?? 50);
    const users = await this.prisma.user.findMany({ where, take });
    return this.Bundle(users.map((u) => this.toFhirPractitioner(u)));
  }

  /** Practitioner 搜索条件 -> Prisma User where (identifier 支持 `system|value`) */
  private practitionerSearchWhere(query: {
    name?: string;
    identifier?: string;
    _id?: string;
  }): Prisma.UserWhereInput {
    const where: Prisma.UserWhereInput = {
      tenantId: getCurrentTenantId(),
      role: { in: [...PRACTITIONER_ROLES] },
    };
    if (query.name) {
      where.fullName = { contains: query.name, mode: "insensitive" };
    }
    if (query.identifier) {
      const raw = query.identifier;
      const sep = raw.indexOf("|");
      const system = sep >= 0 ? raw.slice(0, sep) : undefined;
      const value = sep >= 0 ? raw.slice(sep + 1) : raw;
      if (!value) {
        throw new BadRequestException(
          operationOutcome("invalid", "identifier 条件缺少 value", {
            expression: "identifier",
          }),
        );
      }
      if (system === PRACTITIONER_ID_SYSTEM) where.id = value;
      else if (system === PRACTITIONER_USERNAME_SYSTEM) where.username = value;
      else where.OR = [{ id: value }, { username: value }];
    }
    if (query._id) where.id = query._id;
    return where;
  }

  /**
   * Practitioner 姓名拆分: 中文姓名"姓在前"(首字为 family), 与前端
   * DOCTOR_MASTER 映射一致; 其他姓名回退到 splitName。
   * (不改动 splitName 本身, 避免影响 Patient 的 PATCH 往返。)
   */
  private splitPractitionerName(fullName: string): {
    family: string;
    given: string[];
  } {
    const trimmed = (fullName ?? "").trim();
    if (/^[\u4e00-\u9fff]{2,}$/.test(trimmed)) {
      return { family: trimmed.slice(0, 1), given: [trimmed.slice(1)] };
    }
    return this.splitName(trimmed);
  }

  private toFhirPractitioner(u: any): Record<string, unknown> {
    const { family, given } = this.splitPractitionerName(
      u.fullName ?? u.username ?? u.id,
    );
    return {
      resourceType: "Practitioner",
      id: u.id,
      active: u.active,
      identifier: [
        { system: PRACTITIONER_ID_SYSTEM, value: u.id },
        ...(u.username
          ? [{ system: PRACTITIONER_USERNAME_SYSTEM, value: u.username }]
          : []),
      ],
      name: [{ use: "official", family, given }],
      ...(u.gender ? { gender: u.gender } : {}),
      ...(u.phone ? { telecom: [{ system: "phone", value: u.phone }] } : {}),
      ...(u.title || u.department
        ? {
            qualification: [
              {
                ...(u.title ? { code: { text: u.title } } : {}),
                ...(u.department ? { issuer: { display: u.department } } : {}),
              },
            ],
          }
        : {}),
      meta: { lastUpdated: (u.updatedAt ?? u.createdAt)?.toISOString() },
    };
  }

  /**
   * [v3.0.6.16-7] POST /fhir/r4/DiagnosticReport —— 接收/保存 DiagnosticReport。
   *
   * 背景: 前端 FHIRDiagnosticReport「推送到 FHIR 服务器」此前打到不存在的端点
   * (旧实现直接伪造 201 Created)。此处用既有的 FhirResource 表做真实落库。
   */
  private async createDiagnosticReportIn(
    client: BundleDbClient,
    body: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    const id = typeof body.id === "string" && body.id ? body.id : randomUUID();
    const resource = { resourceType: "DiagnosticReport", ...body, id };
    const patientId =
      typeof body.subject === "object" && body.subject !== null
        ? String(
            (body.subject as { reference?: string }).reference ?? "",
          ).replace(/^Patient\//, "") || null
        : null;
    const saved = await client.fhirResource.upsert({
      where: { id },
      create: {
        id,
        tenantId: getCurrentTenantId(),
        resourceType: "DiagnosticReport",
        content: resource as never,
        patientId,
      },
      update: { content: resource as never, versionId: { increment: 1 } },
    });
    return { ...resource, meta: { versionId: String(saved.versionId) } };
  }

  async createDiagnosticReport(body: Record<string, unknown>) {
    return this.createDiagnosticReportIn(this.prisma, body);
  }

  /**
   * [v3.0.6.30-1] FHIR Bundle 处理 (batch)。
   * [v3.0.6.34-1] 同时支持 transaction (原子):
   *   - batch: 每条 entry 独立执行, 失败只影响该条 (非原子);
   *   - transaction: 所有 entry 在同一个数据库事务中执行, 任一条失败整体回滚,
   *     抛出 OperationOutcome (4xx) 而不是部分成功; 成功返回 transaction-response。
   *   其他 Bundle.type 明确拒绝。
   */
  async processBundle(bundle: BundleDto) {
    if (bundle.type === "batch") return this.processBatch(bundle);
    if (bundle.type === "transaction") return this.processTransaction(bundle);
    throw new BadRequestException(
      operationOutcome(
        "not-supported",
        `Bundle.type=${bundle.type} 不支持: 仅实现 batch / transaction`,
      ),
    );
  }

  private async processBatch(bundle: BundleDto) {
    const entries = bundle.entry ?? [];
    const responseEntry = [];
    for (const entry of entries) {
      const method = entry.request.method.toUpperCase();
      try {
        const result = await this.dispatchBundleEntry(
          this.prisma,
          method,
          entry.request.url,
          entry.resource,
        );
        for (const n of result.notifications) {
          await this.notifySubscriptions(n.resourceType, n.resource);
        }
        responseEntry.push({
          resource: result.resource,
          response: { status: result.status, location: result.location },
        });
      } catch (error) {
        responseEntry.push({
          resource: {
            resourceType: "OperationOutcome",
            issue: [
              {
                severity: "error",
                code: "processing",
                diagnostics: this.errorDiagnostics(error),
              },
            ],
          },
          response: { status: "422 Unprocessable Entity" },
        });
      }
    }
    return {
      resourceType: "Bundle",
      type: "batch-response",
      entry: responseEntry,
    };
  }

  /**
   * [v3.0.6.34-1] FHIR transaction: 原子提交。
   *
   * 所有 entry 通过 PrismaService.$transaction 在同一个事务里执行, 任一条失败
   * 即抛出异常 -> Prisma 回滚整个事务 -> 控制器返回 OperationOutcome (4xx)。
   * 订阅通知等外部副作用必须等事务提交后再发, 不能放在事务内 (会拖住事务且无法回滚)。
   */
  private async processTransaction(bundle: BundleDto) {
    const entries = bundle.entry ?? [];
    const notifications: BundleNotification[] = [];
    // 单个 Bundle 最多 100 条 entry, Prisma 默认 5s 交互事务超时偏紧, 显式放宽。
    const responseEntry = await this.prisma.$transaction(
      async (tx) => {
        const results: Array<{
          resource: Record<string, unknown>;
          response: { status: string; location: string };
        }> = [];
        for (let index = 0; index < entries.length; index++) {
          const entry = entries[index]!;
          const method = entry.request.method.toUpperCase();
          try {
            const result = await this.dispatchBundleEntry(
              tx,
              method,
              entry.request.url,
              entry.resource,
            );
            notifications.push(...result.notifications);
            results.push({
              resource: result.resource,
              response: { status: result.status, location: result.location },
            });
          } catch (error) {
            throw this.bundleEntryException(index, entry, error);
          }
        }
        return results;
      },
      { timeout: 30_000 },
    );
    for (const n of notifications) {
      await this.notifySubscriptions(n.resourceType, n.resource);
    }
    return {
      resourceType: "Bundle",
      type: "transaction-response",
      entry: responseEntry,
    };
  }

  /**
   * [v3.0.6.34-1] Bundle entry request.url 按 FHIR 规则解析:
   *   - 相对路径 (Patient / Patient/1) 以服务端 base 为基准;
   *   - 绝对 URL (https://host/fhir/r4/Patient/1) 去掉 base path 后按 [type]/[id] 处理;
   *   - 查询串 (Patient?identifier=x) 不参与写操作路由。
   */
  private parseBundleEntryUrl(rawUrl: string): {
    type: string;
    id?: string;
    url: string;
  } {
    let url = (rawUrl ?? "").trim();
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) {
      try {
        // 绝对 URL = 服务端 base path + [type]/[id]。
        // base path 段 (fhir/r4 等) 通常小写, FHIR 资源类型是 PascalCase,
        // 因此从第一个大写开头的段开始截取; 找不到则保守取最后两段。
        const segments = new URL(url).pathname.split("/").filter(Boolean);
        const typeIndex = segments.findIndex((s) => /^[A-Z]/.test(s));
        const rest =
          typeIndex >= 0 ? segments.slice(typeIndex) : segments.slice(-2);
        url = rest.join("/");
      } catch {
        /* 保留原值, 下面按相对路径处理 */
      }
    }
    url = url.replace(/^\/+/, "");
    const queryIndex = url.indexOf("?");
    if (queryIndex >= 0) url = url.slice(0, queryIndex);
    const segments = url.split("/").filter(Boolean);
    const [type, id, ...rest] = segments;
    if (!type) {
      throw new BadRequestException(
        operationOutcome("invalid", "Bundle entry request.url 为空"),
      );
    }
    if (rest.length > 0) {
      throw new BadRequestException(
        operationOutcome(
          "not-supported",
          `不支持带 _history 等多级路径的 Bundle 条目: ${rawUrl}`,
        ),
      );
    }
    return { type, id, url: id ? `${type}/${id}` : type };
  }

  private async dispatchBundleEntry(
    client: BundleDbClient,
    method: string,
    rawUrl: string,
    resource?: Record<string, unknown>,
  ): Promise<BundleEntryResult> {
    const { type, id, url } = this.parseBundleEntryUrl(rawUrl);
    if (type === "Patient") {
      if (method === "POST" && !id) {
        const created = await this.createPatientIn(
          client,
          CreatePatientSchema.parse(resource),
        );
        return {
          resource: created,
          status: "201 Created",
          location: `Patient/${String(created.id)}`,
          notifications: [{ resourceType: "Patient", resource: created }],
        };
      }
      if (method === "PUT" && id) {
        const updated = await this.updatePatientIn(
          client,
          id,
          UpdatePatientSchema.parse(resource),
        );
        return {
          resource: updated,
          status: "200 OK",
          location: `Patient/${id}`,
          notifications: [],
        };
      }
      if (method === "DELETE" && id) {
        const deleted = await this.deletePatientIn(client, id);
        return {
          resource: deleted,
          status: "200 OK",
          location: `Patient/${id}`,
          notifications: [],
        };
      }
    }
    if (type === "DiagnosticReport" && method === "POST" && !id) {
      const created = await this.createDiagnosticReportIn(
        client,
        resource ?? {},
      );
      return {
        resource: created,
        status: "201 Created",
        location: `DiagnosticReport/${String(created.id)}`,
        notifications: [],
      };
    }
    throw new BadRequestException(
      operationOutcome("not-supported", `不支持 Bundle 条目: ${method} ${url}`),
    );
  }

  /** 事务内某条 entry 失败 -> 带回条目序号的 OperationOutcome (整体回滚) */
  private bundleEntryException(
    index: number,
    entry: { request: { method: string; url: string } },
    error: unknown,
  ): HttpException {
    const method = entry.request.method.toUpperCase();
    const outcome = operationOutcome(
      "processing",
      `Bundle.entry[${index}] (${method} ${entry.request.url}) 执行失败, 事务已回滚: ${this.errorDiagnostics(error)}`,
      { expression: `Bundle.entry[${index}]` },
    );
    const status = error instanceof HttpException ? error.getStatus() : 400;
    if (status === 404) return new NotFoundException(outcome);
    if (status === 409) return new ConflictException(outcome);
    if (status === 412) return new PreconditionFailedException(outcome);
    return new BadRequestException(outcome);
  }

  /** 从异常中提取可读 diagnostics (优先 OperationOutcome.issue) */
  private errorDiagnostics(error: unknown): string {
    if (error instanceof HttpException) {
      const response = error.getResponse();
      if (response && typeof response === "object") {
        const obj = response as {
          resourceType?: string;
          issue?: Array<{
            diagnostics?: string;
            details?: { text?: string };
          }>;
          message?: unknown;
        };
        if (obj.resourceType === "OperationOutcome") {
          const issue = obj.issue?.[0];
          return issue?.diagnostics ?? issue?.details?.text ?? error.message;
        }
        if (typeof obj.message === "string") return obj.message;
        if (Array.isArray(obj.message)) return obj.message.join("; ");
      }
      if (typeof response === "string") return response;
      return error.message;
    }
    return error instanceof Error ? error.message : String(error);
  }

  // ── Observation ────────────────────────────────────────
  async readObservation(id: string) {
    const o = await this.prisma.report.findFirst({
      where: { id, tenantId: getCurrentTenantId() },
    });
    if (!o) throw new NotFoundException(`Observation ${id} not found`);
    return this.toFhirObservation(o);
  }

  async searchObservation(query: { patient?: string; _count?: string }) {
    const where: any = { tenantId: getCurrentTenantId() };
    if (query.patient) where.patientId = query.patient;
    const take = Number(query._count ?? 50);
    const obs = await this.prisma.report.findMany({ where, take });
    return this.Bundle(obs.map((o) => this.toFhirObservation(o)));
  }

  // ── DiagnosticReport ───────────────────────────────────
  async readDiagnosticReport(id: string) {
    const r = await this.prisma.report.findFirst({
      where: { id, tenantId: getCurrentTenantId() },
      include: { patient: true },
    });
    if (!r) throw new NotFoundException(`DiagnosticReport ${id} not found`);
    return this.toFhirDiagnosticReport(r);
  }

  async searchDiagnosticReport(query: {
    patient?: string;
    status?: string;
    _count?: string;
  }) {
    const where: any = { tenantId: getCurrentTenantId() };
    if (query.patient) where.patientId = query.patient;
    if (query.status) where.state = query.status;
    const take = Number(query._count ?? 50);
    const reports = await this.prisma.report.findMany({
      where,
      include: { patient: true },
      take,
    });
    return this.Bundle(reports.map((r) => this.toFhirDiagnosticReport(r)));
  }

  // ── ImagingStudy ───────────────────────────────────────
  async readImagingStudy(id: string) {
    const e = await this.prisma.exam.findFirst({
      where: { id, tenantId: getCurrentTenantId() },
    });
    if (!e) throw new NotFoundException(`ImagingStudy ${id} not found`);
    return this.toFhirImagingStudy(e);
  }

  async searchImagingStudy(query: {
    patient?: string;
    modality?: string;
    _count?: string;
  }) {
    const where: any = { tenantId: getCurrentTenantId() };
    if (query.patient) where.patientId = query.patient;
    if (query.modality) where.modality = query.modality;
    const take = Number(query._count ?? 50);
    const exams = await this.prisma.exam.findMany({ where, take });
    return this.Bundle(exams.map((e) => this.toFhirImagingStudy(e)));
  }

  // ── FHIR $everything ───────────────────────────────────
  async patientEverything(id: string) {
    const patient = await this.prisma.patient.findFirst({
      where: { id, tenantId: getCurrentTenantId() },
    });
    if (!patient) throw new NotFoundException(`Patient ${id} not found`);
    const tenantId = getCurrentTenantId();
    const reports = await this.prisma.report.findMany({
      where: { patientId: id, tenantId },
    });
    const exams = await this.prisma.exam.findMany({
      where: { patientId: id, tenantId },
    });
    return this.Bundle([
      this.toFhirPatient(patient),
      ...reports.map((r) => this.toFhirDiagnosticReport(r)),
      ...exams.map((e) => this.toFhirImagingStudy(e)),
    ]);
  }

  // ── FHIR $export (Bulk Data Export) ────────────────────
  private exportJobs = new Map<
    string,
    { status: "running" | "completed" | "failed"; output: unknown }
  >();

  async bulkExport(_outputFormat?: string, _since?: string, _type?: string) {
    const jobId = randomUUID();
    this.exportJobs.set(jobId, { status: "running", output: null });
    const sinceDate = _since ? new Date(_since) : null;
    const types = _type ? _type.split(",") : null;
    setTimeout(0).then(async () => {
      const lines: string[] = [];
      try {
        if (!types || types.includes("Patient")) {
          const where: any = { tenantId: getCurrentTenantId() };
          if (sinceDate) where.updatedAt = { gte: sinceDate };
          const patients = await this.prisma.patient.findMany({ where });
          for (const p of patients)
            lines.push(JSON.stringify(this.toFhirPatient(p)));
        }
        if (
          !types ||
          types.includes("Observation") ||
          types.includes("DiagnosticReport")
        ) {
          const where: any = { tenantId: getCurrentTenantId() };
          if (sinceDate) where.updatedAt = { gte: sinceDate };
          const reports = await this.prisma.report.findMany({ where });
          for (const r of reports) {
            if (!types || types.includes("Observation"))
              lines.push(JSON.stringify(this.toFhirObservation(r)));
            if (!types || types.includes("DiagnosticReport"))
              lines.push(JSON.stringify(this.toFhirDiagnosticReport(r)));
          }
        }
        if (!types || types.includes("ImagingStudy")) {
          const where: any = { tenantId: getCurrentTenantId() };
          if (sinceDate) where.createdAt = { gte: sinceDate };
          const exams = await this.prisma.exam.findMany({ where });
          for (const e of exams)
            lines.push(JSON.stringify(this.toFhirImagingStudy(e)));
        }
      } catch (err) {
        this.logger.error("Bulk export failed", (err as Error).stack);
        this.exportJobs.set(jobId, {
          status: "failed",
          output: { message: "Bulk export failed" },
        });
        return;
      }
      this.exportJobs.set(jobId, {
        status: "completed",
        output: lines.join("\n"),
      });
    });
    return { jobId };
  }

  async bulkExportStatus(jobId: string) {
    const job = this.exportJobs.get(jobId);
    if (!job) throw new NotFoundException(`Export job ${jobId} not found`);
    if (job.status === "running") {
      return { status: "running" };
    }
    return job.output;
  }

  // ── FHIR Subscription ──────────────────────────────────
  private validateSubscription(body: CreateSubscriptionDto): string[] {
    const errors: string[] = [];
    if (!body.criteria || typeof body.criteria !== "string")
      errors.push("Subscription.criteria is required and must be a string");
    if (!body.channel || typeof body.channel !== "object") {
      errors.push("Subscription.channel is required");
    } else if (!body.channel.type) {
      errors.push("Subscription.channel.type is required");
    } else if (!isPublicUrl(body.channel.endpoint ?? "")) {
      errors.push("SUBSCRIPTION_ENDPOINT_BLOCKED");
    }
    if (
      body.status &&
      !["requested", "active", "error", "off"].includes(body.status)
    ) {
      errors.push(
        "Subscription.status must be one of: requested, active, error, off",
      );
    }
    return errors;
  }

  async createSubscription(body: CreateSubscriptionDto) {
    const validationErrors = this.validateSubscription(body);
    if (validationErrors.length > 0) {
      throw new BadRequestException({
        resourceType: "OperationOutcome",
        issue: validationErrors.map((e) => ({
          severity: "error",
          code: "required",
          details: { text: e },
        })),
      });
    }
    const resource = {
      ...body,
      id: randomUUID(),
    };
    await this.prisma.fhirResource.upsert({
      where: { id: resource.id },
      create: {
        id: resource.id,
        tenantId: getCurrentTenantId(),
        resourceType: "Subscription",
        content: resource,
      },
      update: { content: resource, versionId: { increment: 1 } },
    });
    await this.reloadSubscriptions();
    return resource;
  }

  async deleteSubscription(id: string) {
    await this.prisma.fhirResource
      .deleteMany({ where: { id, tenantId: getCurrentTenantId() } })
      .catch((err) =>
        this.logger.warn(
          `Failed to delete FHIR resource ${id}: ${(err as Error).message}`,
        ),
      );
    this.subscriptions.delete(id);
    return {
      resourceType: "OperationOutcome",
      issue: [{ severity: "information", code: "deleted" }],
    };
  }

  async getSubscription(id: string) {
    const s = await this.prisma.fhirResource.findFirst({
      where: { id, tenantId: getCurrentTenantId() },
    });
    if (!s) throw new NotFoundException(`Subscription ${id} not found`);
    return s.content;
  }

  async searchSubscription() {
    const subs = await this.prisma.fhirResource.findMany({
      where: { resourceType: "Subscription", tenantId: getCurrentTenantId() },
    });
    return this.Bundle(subs.map((s) => s.content as any));
  }

  private hmacSecret(): string {
    const secret = process.env["FHIR_SUBSCRIPTION_HMAC_SECRET"];
    if (!secret) {
      throw new Error(
        "FHIR_SUBSCRIPTION_HMAC_SECRET environment variable is required",
      );
    }
    return secret;
  }

  private signPayload(payload: string): string {
    return createHmac("sha256", this.hmacSecret())
      .update(payload)
      .digest("hex");
  }

  private async notifySubscriptions(
    resourceType: string,
    resource: Record<string, unknown>,
  ) {
    const now = new Date().toISOString();
    for (const [id, sub] of this.subscriptions) {
      if (
        !sub.criteria ||
        (typeof sub.criteria === "string" &&
          sub.criteria.includes(resourceType))
      ) {
        const payload = JSON.stringify({
          resourceType: "Bundle",
          type: "notification",
          entry: [{ resource }],
        });
        const signature = this.signPayload(payload);
        const channelType = sub.channel?.type ?? "rest-hook";

        let deliveryOk = false;
        try {
          if (channelType === "rest-hook" && sub.endpoint) {
            if (isPublicUrl(sub.endpoint)) {
              const res = await fetch(sub.endpoint, {
                method: "POST",
                headers: {
                  "Content-Type": "application/fhir+json",
                  "X-Subscription-Signature": signature,
                },
                body: payload,
                signal: AbortSignal.timeout(10_000),
              });
              deliveryOk = res.ok;
              if (!deliveryOk) throw new Error(`HTTP ${res.status}`);
            } else {
              // SSRF 防护: 内网/回环 endpoint 不发回调、不排队重试
              this.logger.warn(
                `[FHIR] Subscription ${id} endpoint blocked by SSRF policy, skipping delivery`,
              );
            }
          } else if (channelType === "email" && sub.endpoint) {
            await this.queue
              .addHl7Send({ reportId: id, destination: sub.endpoint, payload })
              .catch((err) =>
                this.logger.warn(
                  `FHIR email delivery fallback: ${(err as Error).message}`,
                ),
              );
            deliveryOk = true;
          } else if (channelType === "sms" && sub.endpoint) {
            await this.queue
              .addHl7Send({ reportId: id, destination: sub.endpoint, payload })
              .catch((err) =>
                this.logger.warn(
                  `FHIR SMS delivery fallback: ${(err as Error).message}`,
                ),
              );
            deliveryOk = true;
          } else if (channelType === "websocket") {
            this.gateway.push("*", {
              type: "fhir:notification",
              payload: JSON.parse(payload),
            });
            deliveryOk = true;
          }
        } catch {
          await this.queue
            .addHl7Send({
              reportId: id,
              destination: sub.endpoint ?? "",
              payload,
            })
            .catch((err) =>
              this.logger.warn(
                `FHIR delivery retry failed: ${(err as Error).message}`,
              ),
            );
        }

        await this.prisma.fhirResource
          .update({
            where: { id },
            data: {
              content: {
                ...(sub.channel ? { channel: sub.channel } : {}),
                criteria: String(sub.criteria ?? ""),
                status: "active",
                _delivery: {
                  lastDeliveryStatus: deliveryOk ? "success" : "failed",
                  lastDeliveryAt: now,
                },
              } as any,
            },
          })
          .catch((err) =>
            this.logger.warn(
              `Failed to update FHIR subscription delivery status: ${(err as Error).message}`,
            ),
          );
      }
    }
  }

  private async storeResourceIn(client: BundleDbClient, resource: any) {
    const patientId =
      resource.resourceType === "Patient"
        ? resource.id
        : resource.subject?.reference?.replace("Patient/", "");
    await client.fhirResource.upsert({
      where: { id: resource.id },
      create: {
        id: resource.id,
        tenantId: getCurrentTenantId(),
        resourceType: resource.resourceType,
        content: resource as any,
        patientId,
      },
      update: {
        content: resource as any,
        versionId: { increment: 1 },
        patientId,
      },
    });
  }

  async readFhirResource(resourceType: string, id: string) {
    const r = await this.prisma.fhirResource.findFirst({
      where: { id, tenantId: getCurrentTenantId() },
    });
    if (!r || r.resourceType !== resourceType)
      throw new NotFoundException(`${resourceType} ${id} not found`);
    return r.content;
  }

  async searchFhirResource(
    resourceType: string,
    query: Record<string, string>,
  ) {
    const where: any = { resourceType, tenantId: getCurrentTenantId() };
    if (query.patient) where.patientId = query.patient;
    const resources = await this.prisma.fhirResource.findMany({ where });
    return this.Bundle(resources.map((r) => r.content as any));
  }

  // ── FHIR Resource Builders ─────────────────────────────
  private splitName(fullName: string): { family: string; given: string[] } {
    const parts = fullName.trim().split(/\s+/);
    if (parts.length <= 1) return { family: fullName, given: [fullName] };
    const family = parts[parts.length - 1]!;
    const given = parts.slice(0, -1);
    return { family, given };
  }

  private toFhirPatient(p: any): Record<string, unknown> {
    const { family, given } = this.splitName(p.name);
    return {
      resourceType: "Patient",
      id: p.id,
      identifier: p.idCard
        ? [{ system: "urn:oid:1.2.36.146.595.217.0.1", value: p.idCard }]
        : [],
      name: [{ family, given }],
      gender: p.gender?.toLowerCase(),
      birthDate: p.birthDate?.toISOString().split("T")[0],
      telecom: p.phone ? [{ system: "phone", value: p.phone }] : [],
      meta: {
        lastUpdated: p.updatedAt?.toISOString() ?? p.createdAt.toISOString(),
      },
    };
  }

  private toFhirObservation(o: any): Record<string, unknown> {
    return {
      resourceType: "Observation",
      id: o.id,
      status: "final",
      code: {
        coding: [
          {
            system: "http://loinc.org",
            code: "18782-3",
            display: "Radiology study observation",
          },
        ],
      },
      subject: { reference: `Patient/${o.patientId}` },
      effectiveDateTime: o.createdAt?.toISOString(),
      valueString: o.findings,
      meta: {
        lastUpdated: o.updatedAt?.toISOString() ?? o.createdAt.toISOString(),
      },
    };
  }

  private toFhirDiagnosticReport(r: any): Record<string, unknown> {
    return {
      resourceType: "DiagnosticReport",
      id: r.id,
      status: r.state === "PUBLISHED" ? "final" : "preliminary",
      code: {
        coding: [
          {
            system: "http://loinc.org",
            code: "18782-3",
            display: "Radiology Diagnostic report",
          },
        ],
      },
      subject: { reference: `Patient/${r.patientId}` },
      effectiveDateTime: r.createdAt?.toISOString(),
      result: [{ reference: `urn:uuid:${r.id}` }],
      conclusion: r.conclusion,
      meta: {
        lastUpdated: r.updatedAt?.toISOString() ?? r.createdAt.toISOString(),
      },
    };
  }

  private toFhirImagingStudy(e: any): Record<string, unknown> {
    return {
      resourceType: "ImagingStudy",
      id: e.id,
      status: "available",
      subject: { reference: `Patient/${e.patientId}` },
      started: e.startedAt?.toISOString(),
      numberOfSeries: 1,
      numberOfInstances: 1,
      series: [
        {
          uid: `urn:oid:${e.id}`,
          modality: {
            coding: [
              {
                system: "http://dicom.nema.org/resources/ontology/DCM",
                code: e.modality,
              },
            ],
          },
          bodySite: e.bodyPart
            ? {
                coding: [
                  { system: "http://snomed.info/sct", code: e.bodyPart },
                ],
              }
            : undefined,
          numberOfInstances: 1,
        },
      ],
      meta: { lastUpdated: e.createdAt?.toISOString() },
    };
  }

  private fhirBaseUrl(): string {
    return process.env["FHIR_BASE_URL"] ?? "https://fhir.local";
  }

  private Bundle(entries: Record<string, unknown>[]) {
    const base = this.fhirBaseUrl();
    return {
      resourceType: "Bundle",
      type: "searchset",
      total: entries.length,
      entry: entries.map((e) => ({
        resource: e,
        fullUrl: `${base}/${e.resourceType}/${e.id}`,
      })),
    };
  }
}

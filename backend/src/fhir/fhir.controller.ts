import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { Roles } from "../common/decorators/roles.decorator";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { FhirService } from "./fhir.service";
import { FhirCapabilityService } from "./fhir-capability.service";
import { operationOutcome } from "./fhir-operation-outcome";
import { ZodValidationPipe } from "../common/pipes/zod-validation.pipe";
import {
  BundleSchema,
  CreatePatientSchema,
  CreateSubscriptionSchema,
  UpdatePatientSchema,
} from "./fhir.schema";
import { z } from "zod";

type CreatePatientDto = z.infer<typeof CreatePatientSchema>;
type UpdatePatientDto = z.infer<typeof UpdatePatientSchema>;
type CreateSubscriptionDto = z.infer<typeof CreateSubscriptionSchema>;
type BundleDto = z.infer<typeof BundleSchema>;

@ApiTags("fhir")
@Controller("fhir/r4")
@ApiBearerAuth()
@Roles("ADMIN", "DIRECTOR", "DOCTOR", "TECHNICIAN")
export class FhirController {
  constructor(
    private readonly service: FhirService,
    private readonly capability: FhirCapabilityService,
  ) {}

  // --- CapabilityStatement ---
  // [G005 v3.0.6.16-0] 此前后端没有 metadata 端点, 前端硬编码了一份含
  // `SMART: true` / `create` / `update` 的 CapabilityStatement 对客户超报能力。
  // 现改为由实际路由推导, 并且 SMART 显式为 false。
  @Get("metadata")
  metadata(
    @Req() req?: { protocol?: string; get?: (k: string) => string | undefined },
  ) {
    const proto = req?.protocol ?? "https";
    const host = req?.get?.("host") ?? "localhost";
    const baseUrl = `${proto}://${host}`;
    return {
      ...this.capability.capabilityStatement(baseUrl),
      gaps: this.capability.gaps(),
      supportedResourceTypes: this.capability.supportedResourceTypes(),
    };
  }

  // --- Bundle (batch / transaction) ---
  // [v3.0.6.30-1] FHIR batch: 每条 entry 独立执行并各自返回结果 (batch 语义本身非原子)。
  // [v3.0.6.34-1] FHIR transaction: 所有 entry 在同一数据库事务中原子执行,
  //   任一条失败整体回滚并返回 OperationOutcome (4xx)。
  @Post()
  @HttpCode(HttpStatus.OK)
  processBundle(@Body(new ZodValidationPipe(BundleSchema)) body: BundleDto) {
    return this.service.processBundle(body);
  }

  // --- Patient ---
  @Get("Patient/:id")
  readPatient(@Param("id") id: string) {
    return this.service.readPatient(id);
  }

  @Get("Patient")
  searchPatient(
    @Query("name") name?: string,
    @Query("identifier") identifier?: string,
    @Query("birthdate") birthdate?: string,
    @Query("_count") _count?: string,
  ) {
    return this.service.searchPatient({ name, identifier, birthdate, _count });
  }

  @Post("Patient")
  @HttpCode(HttpStatus.CREATED)
  async createPatient(
    @Body(new ZodValidationPipe(CreatePatientSchema)) body: CreatePatientDto,
    @Headers("if-none-exist") ifNoneExist?: string,
    @Res({ passthrough: true }) res?: Response,
  ) {
    // [v3.0.6.33-1] FHIR conditional create: If-None-Exist 命中则 200 + 已有资源
    if (ifNoneExist !== undefined) {
      const result = await this.service.conditionalCreatePatient(
        body,
        ifNoneExist,
      );
      if (!result.created) res?.status(HttpStatus.OK);
      return result.resource;
    }
    return this.service.createPatient(body);
  }

  @Put("Patient/:id")
  updatePatient(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(UpdatePatientSchema)) body: UpdatePatientDto,
  ) {
    return this.service.updatePatient(id, body);
  }

  /**
   * [v3.0.6.33-1] FHIR conditional update: PUT /fhir/r4/Patient?identifier=xxx
   * 命中 1 条更新, 未命中创建, 多条 412。
   */
  @Put("Patient")
  async conditionalUpdatePatient(
    @Query() query: Record<string, string>,
    @Body(new ZodValidationPipe(UpdatePatientSchema)) body: UpdatePatientDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const rawQuery = this.rawQueryString(query);
    const result = await this.service.conditionalUpdatePatient(body, rawQuery);
    if (result.created) res.status(HttpStatus.CREATED);
    return result.resource;
  }

  /**
   * [v3.0.6.35-1] FHIR conditional delete: DELETE /fhir/r4/Patient?identifier=xxx
   * 命中 1 条删除 (200), 未命中 404, 多条 412, 非法参数 400。
   */
  @Delete("Patient")
  conditionalDeletePatient(@Query() query: Record<string, string>) {
    return this.service.conditionalDeletePatient(this.rawQueryString(query));
  }

  /** @Query() 对象还原为原始查询串, 复用后端 parseConditionalQuery 的统一校验 */
  private rawQueryString(query: Record<string, string> | undefined): string {
    return Object.entries(query ?? {})
      .map(
        ([key, value]) =>
          `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`,
      )
      .join("&");
  }

  /**
   * [v3.0.6.33-1] PATCH /fhir/r4/Patient/:id —— RFC 6902 JSON Patch。
   * 支持 Content-Type: application/json-patch+json (Nest 默认 body parser 不解析
   * 该类型, 因此未解析时由本方法读取原始请求流) 以及 application/json。
   */
  @Patch("Patient/:id")
  async patchPatient(
    @Param("id") id: string,
    @Body() body: unknown,
    @Req() req: Request,
  ) {
    const payload = body === undefined ? await this.readRawJsonBody(req) : body;
    return this.service.patchPatient(id, payload);
  }

  /** 读取未被 body parser 消费的 JSON 请求体 (上限 1MB) */
  private async readRawJsonBody(req: Request): Promise<unknown> {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of req) {
      const buffer = Buffer.isBuffer(chunk)
        ? chunk
        : Buffer.from(chunk as string);
      size += buffer.length;
      if (size > 1_000_000) {
        throw new BadRequestException(
          operationOutcome("too-cost", "PATCH 请求体过大 (上限 1MB)"),
        );
      }
      chunks.push(buffer);
    }
    const raw = Buffer.concat(chunks).toString("utf8");
    if (!raw.trim()) {
      throw new BadRequestException(
        operationOutcome("required", "PATCH 请求体为空"),
      );
    }
    try {
      return JSON.parse(raw);
    } catch {
      throw new BadRequestException(
        operationOutcome("invalid", "PATCH 请求体不是合法 JSON"),
      );
    }
  }

  @Delete("Patient/:id")
  deletePatient(@Param("id") id: string) {
    return this.service.deletePatient(id);
  }

  @Get("Patient/:id/$everything")
  patientEverything(@Param("id") id: string) {
    return this.service.patientEverything(id);
  }

  // --- Practitioner ---
  // [v3.0.6.35-1] 医生主数据 (users 表中的临床人员) 映射为 FHIR Practitioner。
  @Get("Practitioner/:id")
  readPractitioner(@Param("id") id: string) {
    return this.service.readPractitioner(id);
  }

  @Get("Practitioner")
  searchPractitioner(
    @Query("name") name?: string,
    @Query("identifier") identifier?: string,
    @Query("_count") _count?: string,
  ) {
    return this.service.searchPractitioner({ name, identifier, _count });
  }

  // --- Observation ---
  @Get("Observation/:id")
  readObservation(@Param("id") id: string) {
    return this.service.readObservation(id);
  }

  @Get("Observation")
  searchObservation(
    @Query("patient") patient?: string,
    @Query("_count") _count?: string,
  ) {
    return this.service.searchObservation({ patient, _count });
  }

  // --- DiagnosticReport ---
  @Get("DiagnosticReport/:id")
  readDiagnosticReport(@Param("id") id: string) {
    return this.service.readDiagnosticReport(id);
  }

  /**
   * [v3.0.6.16-7] 接收 DiagnosticReport。
   * 前端 FHIRDiagnosticReport「推送到 FHIR 服务器」此前打到不存在的端点
   * (旧实现直接伪造 201 Created) —— 现真实落库到 FhirResource。
   */
  @Post("DiagnosticReport")
  @HttpCode(HttpStatus.CREATED)
  createDiagnosticReport(@Body() body: Record<string, unknown>) {
    return this.service.createDiagnosticReport(body);
  }

  @Get("DiagnosticReport")
  searchDiagnosticReport(
    @Query("patient") patient?: string,
    @Query("status") status?: string,
    @Query("_count") _count?: string,
  ) {
    return this.service.searchDiagnosticReport({ patient, status, _count });
  }

  // --- ImagingStudy ---
  @Get("ImagingStudy/:id")
  readImagingStudy(@Param("id") id: string) {
    return this.service.readImagingStudy(id);
  }

  @Get("ImagingStudy")
  searchImagingStudy(
    @Query("patient") patient?: string,
    @Query("modality") modality?: string,
    @Query("_count") _count?: string,
  ) {
    return this.service.searchImagingStudy({ patient, modality, _count });
  }

  // --- Subscription ---
  @Post("Subscription")
  @Roles("ADMIN", "DIRECTOR")
  @HttpCode(HttpStatus.CREATED)
  createSubscription(
    @Body(new ZodValidationPipe(CreateSubscriptionSchema))
    body: CreateSubscriptionDto,
  ) {
    return this.service.createSubscription(body);
  }

  @Get("Subscription/:id")
  @Roles("ADMIN", "DIRECTOR")
  getSubscription(@Param("id") id: string) {
    return this.service.getSubscription(id);
  }

  @Get("Subscription")
  @Roles("ADMIN", "DIRECTOR")
  searchSubscription() {
    return this.service.searchSubscription();
  }

  @Delete("Subscription/:id")
  @Roles("ADMIN", "DIRECTOR")
  deleteSubscription(@Param("id") id: string) {
    return this.service.deleteSubscription(id);
  }

  // --- Bulk Data Export ---
  @Get("$export")
  @Roles("ADMIN", "DIRECTOR", "TECHNICIAN")
  async bulkExport(
    @Query("_outputFormat") _outputFormat?: string,
    @Query("_since") _since?: string,
    @Query("_type") _type?: string,
    @Res({ passthrough: true }) res?: Response,
  ) {
    const { jobId } = await this.service.bulkExport(
      _outputFormat,
      _since,
      _type,
    );
    if (res) {
      res.setHeader("Content-Location", `/fhir/r4/$export-status/${jobId}`);
    }
    return { jobId, statusCode: 202 };
  }

  @Get("$export-status/:jobId")
  @Roles("ADMIN", "DIRECTOR", "TECHNICIAN")
  async bulkExportStatus(
    @Param("jobId") jobId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.service.bulkExportStatus(jobId);
    res.setHeader(
      "Content-Type",
      typeof result === "string"
        ? "application/fhir+ndjson"
        : "application/json",
    );
    if (typeof result === "string") {
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="export.ndjson"',
      );
    }
    return result;
  }
}

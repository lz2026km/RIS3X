import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  Req,
  HttpCode,
} from "@nestjs/common";
import { Roles } from "../common/decorators/roles.decorator";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import type { Request } from "express";
import { currentUserId } from "../common/auth/current-user";
import { DentalService } from "./dental.service";
import { ZodValidationPipe } from "../common/pipes/zod-validation.pipe";
import {
  AddInventoryItemSchema,
  CreateAiFindingSchema,
  UpdateAiFindingSchema,
  CreateDentalAppointmentSchema,
  CreateDentalInvoiceSchema,
  CreateDentalStudySchema,
  CreateImplantSchema,
  UpdateDentalAppointmentSchema,
  UpdateDentalStudySchema,
  UpdateImplantSchema,
  UpdateInventoryItemSchema,
} from "./dental.schema";
import { z } from "zod";

const LooseBodySchema = z.object({}).passthrough();

type CreateDentalStudyDto = z.infer<typeof CreateDentalStudySchema>;
type UpdateDentalStudyDto = z.infer<typeof UpdateDentalStudySchema>;
type CreateAiFindingDto = z.infer<typeof CreateAiFindingSchema>;
type UpdateAiFindingDto = z.infer<typeof UpdateAiFindingSchema>;
type CreateImplantDto = z.infer<typeof CreateImplantSchema>;
type UpdateImplantDto = z.infer<typeof UpdateImplantSchema>;
type CreateDentalAppointmentDto = z.infer<typeof CreateDentalAppointmentSchema>;
type UpdateDentalAppointmentDto = z.infer<typeof UpdateDentalAppointmentSchema>;
type CreateDentalInvoiceDto = z.infer<typeof CreateDentalInvoiceSchema>;
type AddInventoryItemDto = z.infer<typeof AddInventoryItemSchema>;
type UpdateInventoryItemDto = z.infer<typeof UpdateInventoryItemSchema>;

@ApiTags("dental")
@ApiBearerAuth()
@Roles("ADMIN", "DIRECTOR", "DOCTOR", "TECHNICIAN")
@Controller("dental")
export class DentalController {
  constructor(private readonly svc: DentalService) {}

  @Get("studies")
  listStudies() {
    return this.svc.listStudies();
  }

  @Get("studies/:id")
  getStudy(@Param("id") id: string) {
    return this.svc.getStudy(id);
  }

  @Post("studies")
  createStudy(
    @Body(new ZodValidationPipe(CreateDentalStudySchema))
    body: CreateDentalStudyDto,
  ) {
    return this.svc.createStudy(body);
  }

  @Put("studies/:id")
  updateStudy(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(UpdateDentalStudySchema))
    body: UpdateDentalStudyDto,
  ) {
    return this.svc.updateStudy(id, body);
  }

  @Delete("studies/:id")
  deleteStudy(@Param("id") id: string) {
    return this.svc.deleteStudy(id);
  }

  @Get("ai-findings")
  listAiFindings() {
    return this.svc.listAiFindings();
  }

  @Post("ai-findings")
  createAiFinding(
    @Body(new ZodValidationPipe(CreateAiFindingSchema))
    body: CreateAiFindingDto,
  ) {
    return this.svc.createAiFinding(body);
  }

  // [v3.0.6.11-104 Wave 1A] 前端 dentalApi.updateAiFinding 走 PATCH /dental/ai-findings/:id (原后端缺失)
  @Patch("ai-findings/:id")
  updateAiFinding(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(UpdateAiFindingSchema))
    body: UpdateAiFindingDto,
  ) {
    return this.svc.updateAiFinding(id, body);
  }

  @Get("implants")
  listImplants() {
    return this.svc.listImplants();
  }

  @Post("implants")
  createImplant(
    @Body(new ZodValidationPipe(CreateImplantSchema)) body: CreateImplantDto,
  ) {
    return this.svc.createImplant(body);
  }

  @Put("implants/:id")
  updateImplant(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(UpdateImplantSchema)) body: UpdateImplantDto,
  ) {
    return this.svc.updateImplant(id, body);
  }

  @Get("appointments")
  listAppointments() {
    return this.svc.listAppointments();
  }

  @Post("appointments")
  createAppointment(
    @Body(new ZodValidationPipe(CreateDentalAppointmentSchema))
    body: CreateDentalAppointmentDto,
  ) {
    return this.svc.createAppointment(body);
  }

  @Put("appointments/:id")
  updateAppointment(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(UpdateDentalAppointmentSchema))
    body: UpdateDentalAppointmentDto,
  ) {
    return this.svc.updateAppointment(id, body);
  }

  @Get("invoices")
  listInvoices() {
    return this.svc.listInvoices();
  }

  @Post("invoices")
  createInvoice(
    @Body(new ZodValidationPipe(CreateDentalInvoiceSchema))
    body: CreateDentalInvoiceDto,
  ) {
    return this.svc.createInvoice(body);
  }

  // ── [G005 Wave1A P0] 收费/划价/医保 (DentalBillingPage, 与 MSW dentalBillingModule 对齐) ──

  @Get("billing/fee-catalog")
  getFeeCatalog() {
    return this.svc.getFeeCatalog();
  }

  @Get("billing/payment-methods")
  getPaymentMethods() {
    return this.svc.getPaymentMethods();
  }

  @Get("billing/invoices")
  listBillingInvoices(@Query("patientId") patientId?: string) {
    return this.svc.listBillingInvoices(patientId);
  }

  @Post("billing/invoices")
  createBillingInvoice(
    @Body(new ZodValidationPipe(LooseBodySchema)) body: Record<string, unknown>,
  ) {
    return this.svc.createBillingInvoice(body);
  }

  @Post("billing/invoices/:id/pay")
  payBillingInvoice(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(LooseBodySchema))
    body: {
      paymentMethod?: string;
      transactionId?: string;
      outTradeNo?: string;
    },
  ) {
    return this.svc.payBillingInvoice(id, body);
  }

  @Post("billing/insurance-verify")
  verifyInsurance(
    @Body(new ZodValidationPipe(LooseBodySchema))
    body: {
      patientId?: string;
      insuranceType?: string;
      feeTotal?: number;
    },
  ) {
    return this.svc.verifyInsurance(body);
  }

  @Get("inventory")
  listInventory() {
    return this.svc.listInventory();
  }

  @Post("inventory")
  addInventoryItem(
    @Body(new ZodValidationPipe(AddInventoryItemSchema))
    body: AddInventoryItemDto,
  ) {
    return this.svc.addInventoryItem(body);
  }

  @Put("inventory/:id")
  updateInventoryItem(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(UpdateInventoryItemSchema))
    body: UpdateInventoryItemDto,
  ) {
    return this.svc.updateInventoryItem(id, body);
  }

  // [v3.0.6.16-6] 删除库存项 (前端「删除」此前只改本地 state)
  @Delete("inventory/:id")
  deleteInventoryItem(@Param("id") id: string) {
    return this.svc.deleteInventoryItem(id);
  }

  // ── [G005-P1] 在用孤儿补齐: 核心 8 个 (DentalStudy/DentalAppointment 表查 + seed) ──

  @Get("cbct/list")
  listCbct() {
    return this.svc.listCbct();
  }

  @Get("panoramic/list")
  listPanoramic() {
    return this.svc.listPanoramic();
  }

  @Get("panoramic/:id")
  getPanoramic(@Param("id") id: string) {
    return this.svc.getPanoramic(id);
  }

  @Get("periapical/list")
  listPeriapical() {
    return this.svc.listPeriapical();
  }

  @Get("periapical/:id")
  getPeriapical(@Param("id") id: string) {
    return this.svc.getPeriapical(id);
  }

  @Get("scan/list")
  listScan() {
    return this.svc.listScan();
  }

  @Get("bitewing/list")
  listBitewing() {
    return this.svc.listBitewing();
  }

  @Get("compare/:idA/:idB")
  compareStudies(@Param("idA") idA: string, @Param("idB") idB: string) {
    return this.svc.compareStudies(idA, idB);
  }

  @Get("stats")
  getStats() {
    return this.svc.getStats();
  }

  @Get("treatments/types")
  listTreatmentTypes() {
    return this.svc.listTreatmentTypes();
  }

  @Get("treatments")
  listTreatments(
    @Query("status") status?: string,
    @Query("patientId") patientId?: string,
    @Query("pageSize") pageSize?: string,
  ) {
    return this.svc.listTreatments({
      status,
      patientId,
      pageSize: pageSize ? Number(pageSize) : undefined,
    });
  }

  // ── [G005 W1-A] 在用孤儿补齐: 治疗 CRUD / 状态流转 ──

  @Get("treatments/:id")
  getTreatment(@Param("id") id: string) {
    return this.svc.getTreatment(id);
  }

  @Post("treatments")
  createTreatment(
    @Body(new ZodValidationPipe(LooseBodySchema)) body: Record<string, unknown>,
  ) {
    return this.svc.createTreatment(body);
  }

  @Put("treatments/:id")
  updateTreatment(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(LooseBodySchema)) body: Record<string, unknown>,
  ) {
    return this.svc.updateTreatment(id, body);
  }

  // [v3.0.6.16-6] 删除治疗记录 (前端 5 个口腔页的「删除」此前为本地假成功, 刷新后记录复活)
  @Delete("treatments/:id")
  deleteTreatment(@Param("id") id: string) {
    return this.svc.deleteTreatment(id);
  }

  @Post("treatments/:id/start")
  startTreatment(@Param("id") id: string) {
    return this.svc.startTreatment(id);
  }

  @Post("treatments/:id/complete")
  completeTreatment(@Param("id") id: string) {
    return this.svc.completeTreatment(id);
  }

  // ── [G005 W1-A] 在用孤儿补齐: 牙椅排班 / 患者 / 医生 ──

  @Get("schedule/chairs")
  listScheduleChairs() {
    return this.svc.listScheduleChairs();
  }

  @Get("schedule/appointments")
  listScheduleAppointments(@Query("date") date?: string) {
    return this.svc.listScheduleAppointments(date);
  }

  // [G005 W3-A] 补缺: 单条排班预约详情 (DentalAppointment 表 + seed)
  @Get("schedule/appointments/:id")
  getScheduleAppointment(@Param("id") id: string) {
    return this.svc.getScheduleAppointment(id);
  }

  @Post("schedule/appointments")
  createScheduleAppointment(
    @Body(new ZodValidationPipe(LooseBodySchema)) body: Record<string, unknown>,
  ) {
    return this.svc.createScheduleAppointment(body);
  }

  @Post("schedule/appointments/:id/status")
  updateScheduleAppointmentStatus(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(LooseBodySchema)) body: { status?: string },
  ) {
    return this.svc.updateScheduleAppointmentStatus(id, body);
  }

  @Get("schedule/stats")
  getScheduleStats() {
    return this.svc.getScheduleStats();
  }

  @Get("patients")
  listDentalPatients() {
    return this.svc.listDentalPatients();
  }

  // ── [G005 W2-A P0] 患者 360° 视图 7 端点 (DentalEmrPage 在用; 对齐 dentalHandlers dentalEmrModule) ──
  // 注意: overview/treatments 等具体子路径需声明在 /patients/:id/overview 之前 (Express 通配顺序)

  @Get("patients/:id/overview/treatments")
  getPatientOverviewTreatments(@Param("id") id: string) {
    return this.svc.getPatientOverviewTreatments(id);
  }

  @Get("patients/:id/overview/appointments")
  getPatientOverviewAppointments(@Param("id") id: string) {
    return this.svc.getPatientOverviewAppointments(id);
  }

  @Get("patients/:id/overview/billing")
  getPatientOverviewBilling(@Param("id") id: string) {
    return this.svc.getPatientOverviewBilling(id);
  }

  @Get("patients/:id/overview/prescriptions")
  getPatientOverviewPrescriptions(@Param("id") id: string) {
    return this.svc.getPatientOverviewPrescriptions(id);
  }

  @Get("patients/:id/overview/consents")
  getPatientOverviewConsents(@Param("id") id: string) {
    return this.svc.getPatientOverviewConsents(id);
  }

  @Get("patients/:id/overview/recalls")
  getPatientOverviewRecalls(@Param("id") id: string) {
    return this.svc.getPatientOverviewRecalls(id);
  }

  @Get("patients/:id/overview")
  getPatientOverview(@Param("id") id: string) {
    return this.svc.getPatientOverview(id);
  }

  @Get("dentists")
  listDentists() {
    return this.svc.listDentists();
  }

  @Get("chart/:patientId/psr")
  listPsrRecords(@Param("patientId") patientId: string) {
    return this.svc.listPsrRecords(patientId);
  }

  // [G005 W3-A] 补缺: 患者牙位图 (DentalStudy 表驱动 + seed, ToothChartPage 在用)
  @Get("chart/:patientId")
  getDentalChart(@Param("patientId") patientId: string) {
    return this.svc.getDentalChart(patientId);
  }

  @Post("chart/:patientId/psr")
  createPsrRecord(
    @Param("patientId") patientId: string,
    @Body(new ZodValidationPipe(LooseBodySchema)) body: Record<string, unknown>,
  ) {
    return this.svc.createPsrRecord(patientId, body);
  }

  // ── [G005 W1-A] 在用孤儿补齐: 转诊 / 远程会诊 ──

  @Get("referrals")
  listReferrals() {
    return this.svc.listReferrals();
  }

  @Post("referrals")
  createReferral(
    @Body(new ZodValidationPipe(LooseBodySchema)) body: Record<string, unknown>,
  ) {
    return this.svc.createReferral(body);
  }

  @Post("referrals/:id/accept")
  acceptReferral(@Param("id") id: string) {
    return this.svc.acceptReferral(id);
  }

  /** [v3.0.6.16-7] 撤销/删除转诊 (前端「撤销转诊」此前打到不存在的端点) */
  @Delete("referrals/:id")
  deleteReferral(@Param("id") id: string) {
    return this.svc.deleteReferral(id);
  }

  /** [v3.0.6.16-7] 口腔患者照片列表 (DentalPhotoPage 此前 GET 到不存在的端点) */
  @Get("patient/:patientId/photos")
  listPatientPhotos(@Param("patientId") patientId: string) {
    return this.svc.listPatientPhotos(patientId);
  }

  /** [v3.0.6.16-7] 新增口腔患者照片 */
  @Post("patient/:patientId/photos")
  addPatientPhoto(
    @Param("patientId") patientId: string,
    @Body()
    body: { category?: string; label?: string; url?: string; takenAt?: string },
  ) {
    return this.svc.addPatientPhoto(patientId, body);
  }

  @Get("tele/sessions")
  listTeleSessions() {
    return this.svc.listTeleSessions();
  }

  @Post("tele/sessions")
  createTeleSession(
    @Body(new ZodValidationPipe(LooseBodySchema)) body: Record<string, unknown>,
  ) {
    return this.svc.createTeleSession(body);
  }

  @Delete("tele/sessions/:id")
  endTeleSession(@Param("id") id: string) {
    return this.svc.endTeleSession(id);
  }

  // [G005 8A] 远程会诊加入: 记录参与者并置为 in_progress
  @Post("tele/sessions/:id/join")
  joinTeleSession(
    @Param("id") id: string,
    @Req() req: Request,
    @Body(new ZodValidationPipe(LooseBodySchema))
    body: { name?: string; role?: string },
  ) {
    return this.svc.joinTeleSession(id, currentUserId(req), body);
  }

  @Post("tele-sessions/:id/join")
  joinTeleSessionAlias(
    @Param("id") id: string,
    @Req() req: Request,
    @Body(new ZodValidationPipe(LooseBodySchema))
    body: { name?: string; role?: string },
  ) {
    return this.svc.joinTeleSession(id, currentUserId(req), body);
  }

  // [G005 8A] 照片分享: 生成内部 token/URL 并持久化有效期
  @Post("photos/:id/share")
  sharePhoto(
    @Param("id") id: string,
    @Req() req: Request,
    @Body(new ZodValidationPipe(LooseBodySchema))
    body: { expiresInHours?: number },
  ) {
    return this.svc.sharePhoto(id, currentUserId(req), body);
  }

  @Get("photos/shared/:token")
  getSharedPhoto(@Param("token") token: string) {
    return this.svc.getSharedPhoto(token);
  }

  // ── [G005 W1-A] 在用孤儿补齐: CAD/CAM ──

  @Get("cad/materials")
  getCadMaterials() {
    return this.svc.getCadMaterials();
  }

  @Get("cad/shades")
  getCadShades() {
    return this.svc.getCadShades();
  }

  @Get("cad/milling-units")
  getCadMillingUnits() {
    return this.svc.getCadMillingUnits();
  }

  @Get("cad/templates")
  getCadTemplates() {
    return this.svc.getCadTemplates();
  }

  @Post("cad/design")
  createCadDesign(
    @Body(new ZodValidationPipe(LooseBodySchema)) body: Record<string, unknown>,
  ) {
    return this.svc.createCadDesign(body);
  }

  @Get("cad/design/:id")
  getCadDesign(@Param("id") id: string) {
    return this.svc.getCadDesign(id);
  }

  @Get("cad/designs")
  listCadDesigns(@Query("patientId") patientId?: string) {
    return this.svc.listCadDesigns(patientId);
  }

  @Put("cad/design/:id/margin-line")
  saveMarginLine(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(LooseBodySchema))
    body: { marginLine?: number[][] },
  ) {
    return this.svc.saveMarginLine(id, body);
  }

  @Put("cad/design/:id/anatomy")
  saveAnatomy(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(LooseBodySchema)) body: Record<string, unknown>,
  ) {
    return this.svc.saveAnatomy(id, body);
  }

  @Post("cad/design/:id/preview")
  previewCadDesign(@Param("id") id: string) {
    return this.svc.previewCadDesign(id);
  }

  @Post("cad/design/:id/export-stl")
  exportCadStl(@Param("id") id: string) {
    return this.svc.exportCadStl(id);
  }

  @Put("cad/design/:id/status")
  updateCadStatus(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(LooseBodySchema)) body: { status?: string },
  ) {
    return this.svc.updateCadStatus(id, body);
  }

  @Post("cad/design/:id/submit-mill")
  submitMill(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(LooseBodySchema))
    body: { millingUnit?: string },
  ) {
    return this.svc.submitMill(id, body);
  }

  // ── [G005 W1-A] 在用孤儿补齐: 种植 3D 规划 ──

  @Get("implant/inventory/brands")
  getImplantBrands() {
    return this.svc.getImplantBrands();
  }

  @Get("implant/inventory/models")
  getImplantModels(
    @Query("brandId") brandId?: string,
    @Query("toothNo") toothNo?: string,
  ) {
    return this.svc.getImplantModels(
      brandId,
      toothNo ? Number(toothNo) : undefined,
    );
  }

  @Get("implant/inventory/sleeves")
  getGuideSleeves(@Query("brand") brand?: string) {
    return this.svc.getGuideSleeves(brand);
  }

  @Post("implant/plan-3d")
  createImplantPlan3d(
    @Body(new ZodValidationPipe(LooseBodySchema)) body: Record<string, unknown>,
  ) {
    return this.svc.createImplantPlan3d(body);
  }

  @Get("implant/plan-3d")
  listImplantPlans3d() {
    return this.svc.listImplantPlans3d();
  }

  @Get("implant/plan-3d/:id")
  getImplantPlan3d(@Param("id") id: string) {
    return this.svc.getImplantPlan3d(id);
  }

  @Put("implant/plan-3d/:id/placement")
  updateImplantPlacement(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(LooseBodySchema)) body: Record<string, unknown>,
  ) {
    return this.svc.updateImplantPlacement(id, body);
  }

  @Put("implant/plan-3d/:id/implant")
  updateImplantModel(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(LooseBodySchema))
    body: { brand?: string; model?: string },
  ) {
    return this.svc.updateImplantModel(id, body);
  }

  @Get("implant/plan-3d/:id/nerve-distance")
  getImplantNerveDistance(@Param("id") id: string) {
    return this.svc.getImplantNerveDistance(id);
  }

  @Post("implant/plan-3d/:id/bone-density-roi")
  getImplantBoneDensityRoi(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(LooseBodySchema)) body: Record<string, unknown>,
  ) {
    return this.svc.getImplantBoneDensityRoi(id, body);
  }

  @Post("implant/plan-3d/:id/nerve-mark")
  markImplantNerve(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(LooseBodySchema)) body: { points?: unknown[] },
  ) {
    return this.svc.markImplantNerve(id, body);
  }

  @Post("implant/plan-3d/:id/validate")
  validateImplantPlan(@Param("id") id: string) {
    return this.svc.validateImplantPlan(id);
  }

  @Post("implant/plan-3d/:id/approve")
  approveImplantPlan(@Param("id") id: string) {
    return this.svc.approveImplantPlan(id);
  }

  // ── [G005 W1-A] 在用孤儿补齐: 导板 / 口扫模型 / 口腔 AI ──

  @Get("guide/materials")
  getGuideMaterials() {
    return this.svc.getGuideMaterials();
  }

  @Get("guide/list")
  listSurgicalGuides() {
    return this.svc.listSurgicalGuides();
  }

  @Post("guide")
  createSurgicalGuide(
    @Body(new ZodValidationPipe(LooseBodySchema)) body: Record<string, unknown>,
  ) {
    return this.svc.createSurgicalGuide(body);
  }

  // [v3.0.6.11-92 Wave2A P1] 导板套筒配置: PUT /dental/guide/:id/sleeve (DentalGuidePage 补发套筒, 对齐 MSW dentalHandlers)
  @Put("guide/:id/sleeve")
  updateGuideSleeve(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(LooseBodySchema))
    body: {
      sleeveType?: string;
      diameter?: number;
      height?: number;
      angle?: number;
    },
  ) {
    return this.svc.updateGuideSleeve(id, body);
  }

  @Post("guide/:id/export")
  exportSurgicalGuide(@Param("id") id: string) {
    return this.svc.exportSurgicalGuide(id);
  }

  @Get("scan/:id/model")
  getScanModel(@Param("id") id: string) {
    return this.svc.getScanModel(id);
  }

  @Post("ai/caries-detection")
  detectCaries() {
    return this.svc.detectCaries();
  }

  @Post("ai/periapical-grading")
  gradePeriapical() {
    return this.svc.gradePeriapical();
  }

  @Post("ai/bone-loss")
  measureBoneLoss() {
    return this.svc.measureBoneLoss();
  }

  @Post("ai/root-canal-detection")
  detectRootCanal() {
    return this.svc.detectRootCanal();
  }

  @Post("ai/oral-cavity-screening")
  screenOralCavity() {
    return this.svc.screenOralCavity();
  }

  // ── [G005 Wave1B] 正畸 ortho 真实化 (DentalOrthoPage / DentalAlignerPage; 形状对齐 dentalHandlers) ──

  @Get("ortho/plans")
  listOrthoPlans() {
    return this.svc.listOrthoPlans();
  }

  @Post("ortho/plans")
  @HttpCode(201)
  createOrthoPlan(
    @Body(new ZodValidationPipe(LooseBodySchema)) body: Record<string, unknown>,
  ) {
    return this.svc.createOrthoPlan(body);
  }

  @Get("ortho/plans/:id")
  getOrthoPlan(@Param("id") id: string) {
    return this.svc.getOrthoPlan(id);
  }

  @Post("ortho/arch-analysis")
  archAnalysis(
    @Body(new ZodValidationPipe(LooseBodySchema)) body: Record<string, unknown>,
  ) {
    return this.svc.archAnalysis(body);
  }

  @Get("ortho/aligner-plans")
  listAlignerPlans() {
    return this.svc.listAlignerPlans();
  }

  @Post("ortho/aligner-plans")
  @HttpCode(201)
  createAlignerPlan(
    @Body(new ZodValidationPipe(LooseBodySchema)) body: Record<string, unknown>,
  ) {
    return this.svc.createAlignerPlan(body);
  }

  @Get("ortho/aligner-plans/:id")
  getAlignerPlan(@Param("id") id: string) {
    return this.svc.getAlignerPlan(id);
  }

  @Get("ortho/aligner-plans/:id/stages")
  getAlignerStages(@Param("id") id: string) {
    return this.svc.getAlignerStages(id);
  }

  @Post("ortho/aligner-plans/:id/stages")
  generateAlignerStages(@Param("id") id: string) {
    return this.svc.generateAlignerStages(id);
  }

  @Get("ortho/aligner-plans/:id/progress")
  getAlignerProgress(@Param("id") id: string) {
    return this.svc.getAlignerProgress(id);
  }

  @Post("ortho/aligner-plans/:id/progress")
  updateAlignerProgress(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(LooseBodySchema)) body: Record<string, unknown>,
  ) {
    return this.svc.updateAlignerProgress(id, body);
  }

  @Post("ortho/aligner-plans/:id/approve")
  approveAlignerPlan(@Param("id") id: string) {
    return this.svc.approveAlignerPlan(id);
  }

  @Post("ortho/aligner-plans/:id/order-lab")
  orderAlignerLab(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(LooseBodySchema))
    body: { lab?: string; quantity?: number; shippingMethod?: string },
  ) {
    return this.svc.orderAlignerLab(id, body);
  }

  // ── [G005 Wave1B] 头影测量 ceph 真实化 (DentalCephPage; 形状对齐 dentalHandlers dentalCephModule) ──

  @Get("ceph/studies")
  listCephStudies() {
    return this.svc.listCephStudies();
  }

  @Post("ceph/studies")
  @HttpCode(201)
  createCephStudy(
    @Body(new ZodValidationPipe(LooseBodySchema)) body: Record<string, unknown>,
  ) {
    return this.svc.createCephStudy(body);
  }

  @Get("ceph/studies/:id")
  getCephStudy(@Param("id") id: string) {
    return this.svc.getCephStudy(id);
  }

  @Get("ceph/analysis-types")
  listCephAnalysisTypes() {
    return this.svc.listCephAnalysisTypes();
  }

  @Get("ceph/landmarks")
  getDefaultCephLandmarks() {
    return this.svc.getDefaultCephLandmarks();
  }

  @Get("ceph/:id/landmarks")
  getCephLandmarks(@Param("id") id: string) {
    return this.svc.getCephLandmarks(id);
  }

  @Put("ceph/:id/landmarks")
  saveCephLandmarks(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(LooseBodySchema))
    body: { landmarks?: Record<string, { x: number; y: number }> },
  ) {
    return this.svc.saveCephLandmarks(id, body);
  }

  @Get("ceph/:id/analysis")
  getCephAnalysis(@Param("id") id: string) {
    return this.svc.getCephAnalysis(id);
  }

  @Post("ceph/:id/analysis")
  runCephAnalysis(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(LooseBodySchema)) body: { type?: string },
  ) {
    return this.svc.runCephAnalysis(id, body);
  }

  // ── [G005 Wave 10A] CBCT 体绘制 volume 真实化 (DentalVolumeViewerPage, /dental/volume/*) ──

  @Get("volume/studies")
  listVolumeStudies() {
    return this.svc.listVolumeStudies();
  }

  @Get("volume/studies/:id")
  getVolumeStudy(@Param("id") id: string) {
    return this.svc.getVolumeStudy(id);
  }

  @Get("volume/presets")
  listVolumePresets() {
    return this.svc.listVolumePresets();
  }

  // [v3.0.6.11-99 Wave1B] apply 为 POST (MSW 旧 GET 兜底保留, 页面 dentalApi.applyVolumePreset 走 POST)
  @Post("volume/presets/:id/apply")
  applyVolumePreset(@Param("id") id: string) {
    return this.svc.applyVolumePreset(id);
  }

  @Get("volume/studies/:id/curve-path")
  getVolumeCurvePath(@Param("id") id: string) {
    return this.svc.getVolumeCurvePath(id);
  }
}

import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Put,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  Req,
} from "@nestjs/common";
import { Roles } from "../common/decorators/roles.decorator";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import type { Request } from "express";
import { DeviceMgmtService } from "./devicemgmt.service";
import { ZodValidationPipe } from "../common/pipes/zod-validation.pipe";
import { currentUserId } from "../common/auth/current-user";
import {
  AddMaterialSchema,
  CreateMaintenancePlanSchema,
  RecordDoseSchema,
  ReportAdverseReactionSchema,
  ReportDeviceFaultSchema,
  UpdateDeviceFaultSchema,
  SendInjectionCommandSchema,
  UpdateContrastInventorySchema,
  UpdateDeviceSchema,
  UpdateEquipmentLifecycleSchema,
  UpdateMaintenancePlanSchema,
  RequestRetirementSchema,
  ApproveRetirementSchema,
} from "./devicemgmt.schema";

@ApiTags("device-mgmt")
@ApiBearerAuth()
@Roles("ADMIN", "DIRECTOR")
@Controller("device-mgmt")
export class DeviceMgmtController {
  constructor(private readonly svc: DeviceMgmtService) {}

  // [v3.0.6.11-99 Wave 10D] 设备总览 (总数/在线/故障/维护中)
  @Get("overview")
  getOverview() {
    return this.svc.getOverview();
  }

  // [v3.0.6.11-99 Wave 10D] 设备使用趋势 (近 N 日)
  @Get("usage-trend")
  getUsageTrend(@Query("days") days?: string) {
    return this.svc.getUsageTrend(Number(days ?? 30));
  }

  // [v3.0.6.11-99 Wave 10D] 房间设备分布
  @Get("by-room")
  getByRoom() {
    return this.svc.getByRoom();
  }

  // [v3.0.6.11-99 Wave 10D] 维护计划日历 (按月分组)
  @Get("maintenance-calendar")
  getMaintenanceCalendar(@Query("month") month?: string) {
    return this.svc.getMaintenanceCalendar(month);
  }

  @Get("equipment-lifecycle")
  listEquipmentLifecycle() {
    return this.svc.listEquipmentLifecycle();
  }

  @Get("equipment-lifecycle/:id")
  getEquipmentLifecycle(@Param("id") id: string) {
    return this.svc.getEquipmentLifecycle(id);
  }

  @Put("equipment-lifecycle/:id")
  updateEquipmentLifecycle(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(UpdateEquipmentLifecycleSchema))
    body: Record<string, unknown>,
  ) {
    return this.svc.updateEquipmentLifecycle(id, body);
  }

  // [v3.0.6.16-9] 报废审批: 申请 -> 批准/驳回 (保留审批轨迹, 不再直接改状态)
  @Post("equipment-lifecycle/:id/retire-request")
  @HttpCode(HttpStatus.OK)
  requestRetirement(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(RequestRetirementSchema))
    body: { reason?: string; requestedBy?: string },
  ) {
    return this.svc.requestRetirement(id, body);
  }

  @Post("equipment-lifecycle/:id/retire-approve")
  @HttpCode(HttpStatus.OK)
  approveRetirement(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(ApproveRetirementSchema))
    body: { approved: boolean; approvedBy?: string; opinion?: string },
  ) {
    return this.svc.approveRetirement(id, body);
  }

  @Get("devices")
  listDevices() {
    return this.svc.listDevices();
  }

  @Get("devices/:id")
  getDevice(@Param("id") id: string) {
    return this.svc.getDevice(id);
  }

  @Put("devices/:id")
  updateDevice(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(UpdateDeviceSchema))
    body: Record<string, unknown>,
  ) {
    return this.svc.updateDevice(id, body);
  }

  @Get("faults")
  listDeviceFaults() {
    return this.svc.listDeviceFaults();
  }

  @Post("faults")
  reportDeviceFault(
    @Body(new ZodValidationPipe(ReportDeviceFaultSchema))
    body: Record<string, unknown>,
  ) {
    return this.svc.reportDeviceFault(body);
  }

  // [G005 8A] 故障验收/指派/解决: 状态机校验 + 追加审计记录
  @Patch("faults/:id")
  updateDeviceFault(
    @Param("id") id: string,
    @Req() req: Request,
    @Body(new ZodValidationPipe(UpdateDeviceFaultSchema))
    body: {
      status?: "ACCEPTED" | "ASSIGNED" | "RESOLVED";
      assignee?: string;
      note?: string;
    },
  ) {
    return this.svc.updateDeviceFault(id, body, currentUserId(req));
  }

  @Get("materials")
  listMaterials() {
    return this.svc.listMaterials();
  }

  @Post("materials")
  addMaterial(
    @Body(new ZodValidationPipe(AddMaterialSchema))
    body: Record<string, unknown>,
  ) {
    return this.svc.addMaterial(body);
  }

  @Get("dose-tracking")
  getDoseTracking() {
    return this.svc.getDoseTracking();
  }

  @Post("dose-tracking")
  recordDose(
    @Body(new ZodValidationPipe(RecordDoseSchema))
    body: Record<string, unknown>,
  ) {
    return this.svc.recordDose(body);
  }

  @Get("contrast/adverse-reactions")
  listAdverseReactions() {
    return this.svc.listAdverseReactions();
  }

  @Post("contrast/adverse-reactions")
  @HttpCode(HttpStatus.CREATED)
  reportAdverseReaction(
    @Body(new ZodValidationPipe(ReportAdverseReactionSchema))
    body: Record<string, unknown>,
  ) {
    return this.svc.reportAdverseReaction(body);
  }

  @Get("contrast/injection")
  getInjectionWorkstation() {
    return this.svc.getInjectionWorkstation();
  }

  // [W1-B] 注射指令下发: ContrastInjectionWorkstationPage 开始注射按钮
  @Post("contrast/injection")
  @HttpCode(HttpStatus.CREATED)
  sendInjectionCommand(
    @Body(new ZodValidationPipe(SendInjectionCommandSchema))
    body: Record<string, unknown>,
  ) {
    return this.svc.sendInjectionCommand(body);
  }

  @Get("contrast/inventory")
  getContrastInventory() {
    return this.svc.getContrastInventory();
  }

  @Put("contrast/inventory/:id")
  updateContrastInventory(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(UpdateContrastInventorySchema))
    body: Record<string, unknown>,
  ) {
    return this.svc.updateContrastInventory(id, body);
  }

  @Get("contrast/quality")
  getContrastQuality() {
    return this.svc.getContrastQuality();
  }

  // [W4-B] 保养计划 CRUD + 到期提醒 (静态子路由 maintenance-due 先于 :id 注册)
  @Get("maintenance-due")
  maintenanceDue(@Query("days") days?: string) {
    return this.svc.maintenanceDue(Number(days ?? 30));
  }

  @Get("maintenance-plans")
  listMaintenancePlans(
    @Query("deviceId") deviceId?: string,
    @Query("status") status?: string,
  ) {
    return this.svc.listMaintenancePlans({ deviceId, status });
  }

  @Post("maintenance-plans")
  @HttpCode(HttpStatus.CREATED)
  createMaintenancePlan(
    @Body(new ZodValidationPipe(CreateMaintenancePlanSchema))
    body: Record<string, unknown>,
  ) {
    return this.svc.createMaintenancePlan(body);
  }

  @Put("maintenance-plans/:id")
  updateMaintenancePlan(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(UpdateMaintenancePlanSchema))
    body: Record<string, unknown>,
  ) {
    return this.svc.updateMaintenancePlan(id, body);
  }

  @Delete("maintenance-plans/:id")
  deleteMaintenancePlan(@Param("id") id: string) {
    return this.svc.deleteMaintenancePlan(id);
  }
}

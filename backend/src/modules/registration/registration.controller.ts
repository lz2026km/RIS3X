/**
 * G005 放射RIS系统 - 登记工作站控制器
 *
 * - GET  /registration/scan                  条码/二维码/身份证号/EMPI 检索
 * - GET  /registration/candidates            当前患者可登记预约/检查
 * - POST /registration/register              完成登记 (预约 REGISTERED / 检查 ARRIVED)
 * - GET  /registration/:visitId/prep-confirm 准备项已确认状态
 * - POST /registration/:visitId/prep-confirm 准备项合规确认
 * - GET  /registration/:visitId/consents     知情同意记录
 * - POST /registration/:visitId/consent      预约/登记知情同意
 * - GET  /registration/:visitId/charge       缴费单
 * - POST /registration/:visitId/pay          缴费
 * - PATCH /registration/:visitId/charge/items/:code 改量/作废
 * - POST /registration/:visitId/refund       退费回写
 */
import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import { Roles } from "../../common/decorators/roles.decorator";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { currentUserId } from "../../common/auth/current-user";
import type { Request } from "express";
import { RegistrationService, type PrepItem } from "./registration.service";

const PrepItemSchema = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  required: z.boolean().optional(),
  checked: z.boolean().optional(),
});

const PrepConfirmSchema = z.object({
  items: z.array(PrepItemSchema).max(50).optional(),
  confirmedBy: z.string().optional(),
});

const ConsentSchema = z.object({
  patientId: z.string().optional(),
  examId: z.string().optional(),
  consentType: z.string().optional(),
  procedure: z.string().optional(),
  agreed: z.boolean().optional(),
  signedBy: z.string().optional(),
  witnessName: z.string().optional(),
});

const PaySchema = z.object({
  amount: z.number().positive().optional(),
  method: z.string().optional(),
  operator: z.string().optional(),
  paymentId: z.string().optional(),
});

const RegisterSchema = z.object({
  appointmentId: z.string().min(1).optional(),
  examId: z.string().min(1).optional(),
  patientId: z.string().min(1),
  prepConfirmed: z.boolean().optional(),
  consent: z.boolean().optional(),
  paymentId: z.string().optional(),
});

const ChargeItemSchema = z.object({
  quantity: z.number().int().min(1).optional(),
  voided: z.boolean().optional(),
  reason: z.string().optional(),
});

const RefundSchema = z.object({
  amount: z.number().positive().optional(),
  reason: z.string().optional(),
  paymentId: z.string().optional(),
  operator: z.string().optional(),
});

@ApiTags("registration")
@ApiBearerAuth()
@Roles("ADMIN", "DIRECTOR", "NURSE", "TECHNICIAN", "DOCTOR")
@Controller("registration")
export class RegistrationController {
  constructor(private readonly service: RegistrationService) {}

  // 静态路径先注册 (避免被 :visitId 参数路由影响)
  @Get("scan")
  scan(@Query("code") code: string, @Query("type") type?: string) {
    return this.service.scan(code, type);
  }

  @Get("candidates")
  candidates(@Query("patientId") patientId: string) {
    return this.service.getCandidates(patientId);
  }

  @Post("register")
  register(
    @Body(new ZodValidationPipe(RegisterSchema))
    body: z.infer<typeof RegisterSchema>,
    @Req() req: Request,
  ) {
    return this.service.register(body, currentUserId(req));
  }

  @Get(":visitId/prep-confirm")
  getPrepConfirm(@Param("visitId") visitId: string) {
    return this.service.getPrepConfirm(visitId);
  }

  @Post(":visitId/prep-confirm")
  prepConfirm(
    @Param("visitId") visitId: string,
    @Body(new ZodValidationPipe(PrepConfirmSchema))
    body: { items?: PrepItem[]; confirmedBy?: string },
  ) {
    return this.service.prepConfirm(visitId, body);
  }

  @Get(":visitId/consents")
  listConsents(@Param("visitId") visitId: string) {
    return this.service.listConsents(visitId);
  }

  @Post(":visitId/consent")
  consent(
    @Param("visitId") visitId: string,
    @Body(new ZodValidationPipe(ConsentSchema))
    body: z.infer<typeof ConsentSchema>,
  ) {
    return this.service.recordConsent(visitId, body);
  }

  @Get(":visitId/charge")
  getCharge(
    @Param("visitId") visitId: string,
    @Query("patientId") patientId?: string,
    @Query("patientName") patientName?: string,
  ) {
    return this.service.getCharge(visitId, patientId, patientName);
  }

  @Patch(":visitId/charge/items/:code")
  updateChargeItem(
    @Param("visitId") visitId: string,
    @Param("code") code: string,
    @Body(new ZodValidationPipe(ChargeItemSchema))
    body: z.infer<typeof ChargeItemSchema>,
  ) {
    return this.service.updateChargeItem(visitId, code, body);
  }

  @Post(":visitId/pay")
  pay(
    @Param("visitId") visitId: string,
    @Body(new ZodValidationPipe(PaySchema)) body: z.infer<typeof PaySchema>,
  ) {
    return this.service.pay(visitId, body);
  }

  @Post(":visitId/refund")
  refund(
    @Param("visitId") visitId: string,
    @Body(new ZodValidationPipe(RefundSchema))
    body: z.infer<typeof RefundSchema>,
  ) {
    return this.service.refundCharge(visitId, body);
  }
}

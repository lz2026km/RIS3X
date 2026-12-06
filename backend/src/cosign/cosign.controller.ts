import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Body,
  Query,
  Req,
} from "@nestjs/common";
import { Roles } from "../common/decorators/roles.decorator";
import { currentUserId } from "../common/auth/current-user";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import type { Request } from "express";
import { CosignService } from "./cosign.service";
import { ZodValidationPipe } from "../common/pipes/zod-validation.pipe";
import {
  ApproveCosignSchema,
  CreateCosignRuleSchema,
  RejectCosignSchema,
} from "./cosign.schema";

@ApiTags("cosign")
@ApiBearerAuth()
// [v3.0.6.19] 双签是医师职责: 医生/主任/管理员; 规则维护仅主任/管理员
@Roles("DOCTOR", "DIRECTOR", "ADMIN")
@Controller("cosign")
export class CosignController {
  constructor(private readonly svc: CosignService) {}

  @Get("pending")
  listPendingCosigns() {
    return this.svc.listPendingCosigns();
  }

  @Get("pending/:id")
  getPendingCosign(@Param("id") id: string) {
    return this.svc.getPendingCosign(id);
  }

  @Post("pending/:id/approve")
  approveCosign(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(ApproveCosignSchema))
    body: { comment?: string },
    @Req() req: Request,
  ) {
    const actorId = currentUserId(req);
    return this.svc.approveCosign(id, actorId, body);
  }

  @Post("pending/:id/reject")
  rejectCosign(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(RejectCosignSchema)) body: { reason: string },
    @Req() req: Request,
  ) {
    const actorId = currentUserId(req);
    return this.svc.rejectCosign(id, actorId, body);
  }

  @Get("history")
  listCosignHistory() {
    return this.svc.listCosignHistory();
  }

  @Get("rules")
  @Roles("ADMIN", "DIRECTOR")
  listCosignRules() {
    return this.svc.listCosignRules();
  }

  @Post("rules")
  @Roles("ADMIN", "DIRECTOR")
  createCosignRule(
    @Body(new ZodValidationPipe(CreateCosignRuleSchema))
    body: Record<string, unknown>,
  ) {
    return this.svc.createCosignRule(body);
  }

  @Delete("rules/:key")
  @Roles("ADMIN", "DIRECTOR")
  deleteCosignRule(@Param("key") key: string) {
    return this.svc.deleteCosignRule(key);
  }

  @Get("stats")
  getCosignStats() {
    return this.svc.getCosignStats();
  }
}

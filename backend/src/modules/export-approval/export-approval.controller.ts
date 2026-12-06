import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  Res,
} from "@nestjs/common";
import { Roles } from "../../common/decorators/roles.decorator";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { z } from "zod";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { currentUserId } from "../../common/auth/current-user";
import { ExportApprovalService } from "./export-approval.service";

const RequestSchema = z.object({
  resource: z.string(),
  resourceId: z.string().optional(),
  reason: z.string().min(1),
});
const RejectSchema = z.object({ reason: z.string().min(1) });

@ApiTags("export-approval")
@Controller("export-approval")
@ApiBearerAuth()
@Roles("ADMIN", "DIRECTOR")
export class ExportApprovalController {
  constructor(private readonly svc: ExportApprovalService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "申请导出" })
  request(
    @Req() req: { user: { sub: string } },
    @Body(new ZodValidationPipe(RequestSchema))
    dto: z.infer<typeof RequestSchema>,
  ) {
    return this.svc.request({ requesterId: req.user.sub, ...dto });
  }

  @Post(":id/approve")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "批准导出" })
  approve(@Param("id") id: string, @Req() req: { user: { sub: string } }) {
    return this.svc.approve(id, req.user.sub);
  }

  @Post(":id/reject")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "拒绝导出" })
  reject(
    @Param("id") id: string,
    @Req() req: { user: { sub: string } },
    @Body(new ZodValidationPipe(RejectSchema))
    dto: z.infer<typeof RejectSchema>,
  ) {
    return this.svc.reject(id, req.user.sub, dto.reason);
  }

  // [G005 8A] 已批准导出的真实产物下载 (CSV/NDJSON): 未批准/越权/跨租户拒绝
  @Get(":id/download")
  @Roles("ADMIN", "DIRECTOR", "DOCTOR", "TECHNICIAN", "NURSE")
  @ApiOperation({ summary: "下载已批准的导出产物 (format=csv|ndjson)" })
  async download(
    @Param("id") id: string,
    @Req() req: { user?: { sub?: string; username?: string; role?: string } },
    @Query("format") format: string | undefined,
    @Res() res: Response,
  ) {
    const file = await this.svc.download(
      id,
      { userId: currentUserId(req), role: req.user?.role },
      format,
    );
    res.setHeader("Content-Type", file.contentType);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename*=UTF-8''${encodeURIComponent(file.filename)}`,
    );
    res.setHeader("X-Export-Format", file.format);
    res.setHeader("X-Export-Rows", String(file.rows));
    res.send(file.content);
  }

  @Get()
  @ApiOperation({ summary: "导出审批列表" })
  list(
    @Query()
    query: {
      page?: string;
      pageSize?: string;
      status?: string;
      requesterId?: string;
    },
  ) {
    return this.svc.list({
      page: query.page ? parseInt(query.page) : undefined,
      pageSize: query.pageSize ? parseInt(query.pageSize) : undefined,
      status: query.status,
      requesterId: query.requesterId,
    });
  }
}

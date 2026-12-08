/**
 * G005 RIS v3.0.6.16-6 — 报告分发 Controller
 *
 *   GET    /dist/tasks               任务列表
 *   GET    /dist/tasks/:id           单任务
 *   GET    /dist/tasks/:id/receipt   真实投递回执 (无回执来源 -> UNKNOWN)
 *   POST   /dist/tasks               入队分发任务
 *   POST   /dist/tasks/:id/retry     重试
 *   POST   /dist/process            手动处理一批待投递任务
 *   GET    /dist/channels            渠道列表
 *   GET    /dist/channel-configs     渠道配置列表 (DB)
 *   PUT    /dist/channel-configs/:channel  渠道配置更新 (ADMIN/DIRECTOR)
 */
import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  Query,
  Req,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import type { Request } from "express";
import { z } from "zod";
import { Roles } from "../common/decorators/roles.decorator";
import { currentUserId } from "../common/auth/current-user";
import { ZodValidationPipe } from "../common/pipes/zod-validation.pipe";
import { DistService, CreateDistTaskDto, ProcessDistDto } from "./dist.service";

const UpdateChannelConfigSchema = z.object({
  enabled: z.boolean(),
  endpoint: z.string().max(2048).nullable().optional(),
  config: z.record(z.unknown()).nullable().optional(),
});

@ApiTags("dist")
@ApiBearerAuth()
@Controller("dist")
export class DistController {
  constructor(private readonly svc: DistService) {}

  @Get("tasks")
  listTasks(
    @Query("status") status?: string,
    @Query("channel") channel?: string,
    @Query("reportId") reportId?: string,
  ) {
    return this.svc.listTasks({ status, channel, reportId });
  }

  @Get("tasks/:id")
  getTask(@Param("id") id: string) {
    return this.svc.getTask(id);
  }

  @Get("tasks/:id/receipt")
  getReceipt(@Param("id") id: string) {
    return this.svc.getReceipt(id);
  }

  @Post("tasks")
  createTask(@Body() body: CreateDistTaskDto) {
    return this.svc.createTask(body);
  }

  @Post("tasks/:id/retry")
  retryTask(@Param("id") id: string) {
    return this.svc.retryTask(id);
  }

  @Post("process")
  process(@Body() body?: ProcessDistDto) {
    return this.svc.processBatch(body);
  }

  @Get("channels")
  listChannels() {
    return this.svc.listChannels();
  }

  // [v3.0.6.21-4A] 渠道配置真实读写
  @Get("channel-configs")
  listChannelConfigs() {
    return this.svc.listChannelConfigs();
  }

  @Put("channel-configs/:channel")
  @Roles("ADMIN", "DIRECTOR")
  updateChannelConfig(
    @Param("channel") channel: string,
    @Body(new ZodValidationPipe(UpdateChannelConfigSchema))
    body: z.infer<typeof UpdateChannelConfigSchema>,
    @Req() req: Request,
  ) {
    return this.svc.updateChannelConfig(channel, body, currentUserId(req));
  }
}

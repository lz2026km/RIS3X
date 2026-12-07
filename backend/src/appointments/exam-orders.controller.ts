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
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { Roles } from "../common/decorators/roles.decorator";
import { ZodValidationPipe } from "../common/pipes/zod-validation.pipe";
import { currentUserId } from "../common/auth/current-user";
import type { Request } from "express";
import {
  ExamOrdersService,
  type CreateExamOrderDto,
  type ScheduleExamOrderDto,
  type UpdateExamOrderDto,
} from "./exam-orders.service";

const CreateExamOrderSchema = z.object({
  patientId: z.string().min(1),
  referringDept: z.string().min(1),
  referringDoctor: z.string().min(1),
  clinicalIndication: z.string().min(1),
  modality: z.string().min(1),
  bodyPart: z.string().min(1),
  laterality: z.enum(["LEFT", "RIGHT", "BILATERAL", "NONE", "NA"]).optional(),
  priority: z.enum(["ROUTINE", "URGENT", "STAT"]).optional(),
  isContrast: z.boolean().optional(),
  accessionNumber: z.string().optional(),
});

const UpdateExamOrderSchema = CreateExamOrderSchema.omit({
  patientId: true,
  accessionNumber: true,
}).partial();

const ScheduleExamOrderSchema = z.object({
  deviceId: z.string().min(1),
  deviceName: z.string().optional(),
  startAt: z.string().datetime().or(z.date()),
  endAt: z.string().datetime().or(z.date()).optional(),
  durationMin: z.number().int().positive().optional(),
  roomId: z.string().optional(),
  technicianId: z.string().optional(),
});

@ApiTags("exam-orders")
@ApiBearerAuth()
@Roles("ADMIN", "DIRECTOR", "DOCTOR", "NURSE", "TECHNICIAN")
@Controller("exam-orders")
export class ExamOrdersController {
  constructor(private readonly service: ExamOrdersService) {}

  @Get()
  list(
    @Query("skip") skip?: string,
    @Query("take") take?: string,
    @Query("status") status?: string,
    @Query("patientId") patientId?: string,
    @Query("modality") modality?: string,
  ) {
    return this.service.list({
      skip: Number(skip ?? 0),
      take: Number(take ?? 50),
      status,
      patientId,
      modality,
    });
  }

  @Post()
  @Roles("ADMIN", "DIRECTOR", "DOCTOR", "NURSE")
  create(
    @Body(new ZodValidationPipe(CreateExamOrderSchema))
    body: CreateExamOrderDto,
    @Req() req: Request,
  ) {
    return this.service.create(body, currentUserId(req));
  }

  @Get(":id")
  get(@Param("id") id: string) {
    return this.service.get(id);
  }

  @Patch(":id")
  @Roles("ADMIN", "DIRECTOR", "DOCTOR", "NURSE")
  update(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(UpdateExamOrderSchema))
    body: UpdateExamOrderDto,
    @Req() req: Request,
  ) {
    return this.service.update(id, body, currentUserId(req));
  }

  @Post(":id/cancel")
  @Roles("ADMIN", "DIRECTOR", "DOCTOR", "NURSE")
  cancel(
    @Param("id") id: string,
    @Body(
      new ZodValidationPipe(
        z.object({ reason: z.string().max(500).optional() }).optional(),
      ),
    )
    body: { reason?: string } | undefined,
    @Req() req: Request,
  ) {
    return this.service.cancel(id, body?.reason, currentUserId(req));
  }

  @Post(":id/schedule")
  @Roles("ADMIN", "DIRECTOR", "DOCTOR", "NURSE")
  schedule(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(ScheduleExamOrderSchema))
    body: ScheduleExamOrderDto,
    @Req() req: Request,
  ) {
    return this.service.schedule(id, body, currentUserId(req));
  }
}

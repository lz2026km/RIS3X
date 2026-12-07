import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { currentTenantId } from "../common/tenant/tenant-utils";
import { AppointmentsService } from "./appointments.service";

export interface CreateExamOrderDto {
  patientId: string;
  referringDept: string;
  referringDoctor: string;
  clinicalIndication: string;
  modality: string;
  bodyPart: string;
  laterality?: string;
  priority?: string;
  isContrast?: boolean;
  accessionNumber?: string;
}

export interface UpdateExamOrderDto {
  referringDept?: string;
  referringDoctor?: string;
  clinicalIndication?: string;
  modality?: string;
  bodyPart?: string;
  laterality?: string;
  priority?: string;
  isContrast?: boolean;
}

export interface ScheduleExamOrderDto {
  deviceId: string;
  deviceName?: string;
  startAt: string | Date;
  endAt?: string | Date;
  durationMin?: number;
  roomId?: string;
  technicianId?: string;
}

const ORDER_STATUSES = ["PENDING", "SCHEDULED", "REGISTERED", "CANCELLED"];

@Injectable()
export class ExamOrdersService {
  private readonly logger = new Logger(ExamOrdersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly appointments: AppointmentsService,
  ) {}

  async list(params: {
    skip?: number;
    take?: number;
    status?: string;
    patientId?: string;
    modality?: string;
  }) {
    const where: Record<string, unknown> = { tenantId: currentTenantId() };
    if (params.status) where.status = params.status;
    if (params.patientId) where.patientId = params.patientId;
    if (params.modality) where.modality = params.modality;
    const [items, total] = await Promise.all([
      this.prisma.examOrder.findMany({
        where,
        skip: params.skip ?? 0,
        take: params.take ?? 50,
        orderBy: { createdAt: "desc" },
      }),
      this.prisma.examOrder.count({ where }),
    ]);
    return { items: await this.attachPatients(items), total };
  }

  private async attachPatients(orders: any[]): Promise<any[]> {
    if (orders.length === 0) return orders;
    const tenantId = currentTenantId();
    const patients = await this.prisma.patient.findMany({
      where: { id: { in: orders.map((o) => o.patientId) }, tenantId },
      select: {
        id: true,
        name: true,
        gender: true,
        birthDate: true,
        idCard: true,
        phone: true,
      },
    });
    const byId = new Map(patients.map((p) => [p.id, p]));
    return orders.map((order) => {
      const patient = byId.get(order.patientId) ?? null;
      return { ...order, patient, patientName: patient?.name ?? "" };
    });
  }

  async get(id: string) {
    const order = await this.prisma.examOrder.findFirst({
      where: { id, tenantId: currentTenantId() },
    });
    if (!order) throw new NotFoundException(`ExamOrder ${id} not found`);
    return (await this.attachPatients([order]))[0];
  }

  async create(dto: CreateExamOrderDto, actorId: string) {
    const tenantId = currentTenantId();
    const patient = await this.prisma.patient.findFirst({
      where: { id: dto.patientId, tenantId, deletedAt: null },
    });
    if (!patient) throw new BadRequestException(`患者不存在: ${dto.patientId}`);
    return this.prisma.examOrder.create({
      data: {
        tenantId,
        patientId: patient.id,
        accessionNumber: dto.accessionNumber ?? null,
        referringDept: dto.referringDept,
        referringDoctor: dto.referringDoctor,
        clinicalIndication: dto.clinicalIndication,
        modality: dto.modality,
        bodyPart: dto.bodyPart,
        laterality: dto.laterality ?? null,
        priority: dto.priority ?? "ROUTINE",
        isContrast: dto.isContrast ?? false,
        status: "PENDING",
        createdBy: actorId,
      },
    });
  }

  async update(id: string, dto: UpdateExamOrderDto, actorId: string) {
    const current = await this.get(id);
    if (current.status === "CANCELLED")
      throw new BadRequestException("已取消申请单不可修改");
    const data: Record<string, unknown> = {};
    for (const key of [
      "referringDept",
      "referringDoctor",
      "clinicalIndication",
      "modality",
      "bodyPart",
      "laterality",
      "priority",
      "isContrast",
    ] as const) {
      if (dto[key] !== undefined) data[key] = dto[key];
    }
    if (Object.keys(data).length === 0) return current;
    return this.prisma.examOrder.update({
      where: { id, tenantId: currentTenantId() },
      data: { ...data, updatedAt: new Date() },
    });
  }

  async cancel(id: string, reason: string | undefined, actorId: string) {
    const tenantId = currentTenantId();
    const current = await this.get(id);
    if (current.status === "CANCELLED") return current;
    if (current.status === "REGISTERED")
      throw new BadRequestException("已登记申请单不可直接取消");
    if (current.appointmentId) {
      try {
        await this.appointments.cancel(
          current.appointmentId,
          reason ?? "申请单取消",
          actorId,
        );
      } catch (err) {
        if (!(err instanceof BadRequestException)) throw err;
        this.logger.warn(
          `[ExamOrder] cancel linked appointment ${current.appointmentId}: ${err.message}`,
        );
      }
    }
    return this.prisma.examOrder.update({
      where: { id, tenantId },
      data: {
        status: "CANCELLED",
        cancelledAt: new Date(),
        cancelledBy: actorId,
        cancelReason: reason ?? null,
      },
    });
  }

  async schedule(id: string, dto: ScheduleExamOrderDto, actorId: string) {
    const tenantId = currentTenantId();
    const order = await this.get(id);
    if (order.status !== "PENDING")
      throw new BadRequestException(
        `申请单 ${id} 状态为 ${order.status}, 仅 PENDING 可预约`,
      );
    const patient = await this.prisma.patient.findFirst({
      where: { id: order.patientId, tenantId, deletedAt: null },
    });
    if (!patient)
      throw new BadRequestException(`患者不存在: ${order.patientId}`);
    const startAt = new Date(dto.startAt);
    const durationMin =
      dto.durationMin ??
      (dto.endAt
        ? Math.max(
            1,
            Math.round(
              (new Date(dto.endAt).getTime() - startAt.getTime()) / 60000,
            ),
          )
        : 30);
    const appointment = await this.appointments.create({
      patientId: patient.id,
      patientName: patient.name,
      modality: order.modality,
      bodyPart: order.bodyPart,
      startAt,
      endAt: dto.endAt ?? new Date(startAt.getTime() + durationMin * 60 * 1000),
      durationMin,
      deviceId: dto.deviceId,
      deviceName: dto.deviceName ?? dto.deviceId,
      roomId: dto.roomId,
      technicianId: dto.technicianId,
      priority: order.priority,
      createdById: actorId,
      referringDept: order.referringDept,
      laterality: order.laterality ?? undefined,
      clinicalIndication: order.clinicalIndication,
      contrastAgent: order.isContrast,
    });
    if (appointment.examId) {
      await this.prisma.exam.update({
        where: { id: appointment.examId, tenantId },
        data: {
          referringDept: order.referringDept,
          clinicalIndication: order.clinicalIndication,
          laterality: order.laterality ?? null,
          isContrastExam: order.isContrast,
        },
      });
    }
    const exam = appointment.examId
      ? await this.prisma.exam.findFirst({
          where: { id: appointment.examId, tenantId },
          select: { accessionNumber: true },
        })
      : null;
    return this.prisma.examOrder.update({
      where: { id, tenantId },
      data: {
        status: "SCHEDULED",
        appointmentId: appointment.id,
        examId: appointment.examId ?? null,
        accessionNumber: exam?.accessionNumber ?? order.accessionNumber,
      },
    });
  }

  static isKnownStatus(status: string): boolean {
    return ORDER_STATUSES.includes(status);
  }
}

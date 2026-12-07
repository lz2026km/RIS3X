import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { currentTenantId } from "../../common/tenant/tenant-utils";
import { QueueService } from "../queue/queue.service";

export interface KioskPatientDto {
  patientId: string;
  patientName: string;
  idCardLast4: string;
  exams: Array<{ id: string; name: string }>;
}

export interface KioskCheckInResultDto {
  patientId: string;
  patientName: string;
  examItemId: string;
  queueNumber: string;
  estimatedWaitMinutes: number;
  roomName: string;
  checkedInAt: string;
}

export interface KioskStatsDto {
  todayCount: number;
  waitingCount: number;
  avgWaitMinutes: number;
  activeRooms: number;
}

export interface KioskSetting {
  key: string;
  value: string;
  description: string;
}

export interface KioskMessage {
  id: string;
  title: string;
  content: string;
  level: "info" | "warning" | "urgent";
  active: boolean;
  updatedAt: string;
}

const SEED_SETTINGS: KioskSetting[] = [
  { key: "kiosk_enabled", value: "true", description: "自助签到机启用" },
  {
    key: "checkin_grace_minutes",
    value: "30",
    description: "报到宽限期(分钟)",
  },
  {
    key: "default_wait_minutes",
    value: "15",
    description: "默认预计等待(分钟)",
  },
  {
    key: "announcement",
    value: "请携带检查申请单, 提前 15 分钟报到",
    description: "屏幕公告",
  },
];

const SEED_MESSAGES: KioskMessage[] = [
  {
    id: "MSG-001",
    title: "MR 检查室检修",
    content: "MR-1室 今日 14:00-16:00 设备维护, 相关检查顺延",
    level: "warning",
    active: true,
    updatedAt: "2026-08-08T08:00:00Z",
  },
  {
    id: "MSG-002",
    title: "签到提示",
    content: "请使用就诊卡或身份证后 4 位进行签到",
    level: "info",
    active: true,
    updatedAt: "2026-08-01T08:00:00Z",
  },
];

const memMessages: KioskMessage[] = [];

@Injectable()
export class KioskService {
  private readonly logger = new Logger(KioskService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly queue?: QueueService,
  ) {}

  async lookupPatients(last4: string): Promise<KioskPatientDto[]> {
    if (!last4) return [];
    const tenantId = currentTenantId();
    try {
      const patients = await this.prisma.patient.findMany({
        where: { tenantId, deletedAt: null, idCard: { endsWith: last4 } },
        select: { id: true, name: true, idCard: true },
        take: 20,
      });
      if (patients.length === 0) return [];
      const ids = patients.map((p) => p.id);
      const [exams, appointments] = await Promise.all([
        this.prisma.exam.findMany({
          where: {
            tenantId,
            patientId: { in: ids },
            state: { in: ["SCHEDULED", "ARRIVED", "IN_PROGRESS", "PAUSED"] },
          },
          select: { id: true, bodyPart: true, modality: true, patientId: true },
          take: 60,
        }),
        this.prisma.appointment.findMany({
          where: {
            tenantId,
            patientId: { in: ids },
            state: {
              in: ["SCHEDULED", "CONFIRMED", "REGISTERED", "CHECKED_IN"],
            },
          },
          select: { id: true, bodyPart: true, modality: true, patientId: true },
          take: 60,
        }),
      ]);
      const examByPatient = new Map<
        string,
        Array<{ id: string; name: string }>
      >();
      for (const e of exams) {
        const list = examByPatient.get(e.patientId) ?? [];
        list.push({
          id: e.id,
          name: `${e.modality} ${e.bodyPart ?? ""}`.trim(),
        });
        examByPatient.set(e.patientId, list);
      }
      const apptByPatient = new Map<
        string,
        Array<{ id: string; name: string }>
      >();
      for (const a of appointments) {
        const list = apptByPatient.get(a.patientId) ?? [];
        list.push({
          id: a.id,
          name: `${a.modality ?? ""} ${a.bodyPart ?? "待检项目"}`.trim(),
        });
        apptByPatient.set(a.patientId, list);
      }
      return patients.map((p) => ({
        patientId: p.id,
        patientName: p.name,
        idCardLast4: (p.idCard ?? "").slice(-4) || last4,
        exams: [
          ...(examByPatient.get(p.id) ?? []).slice(0, 3),
          ...(apptByPatient.get(p.id) ?? []).slice(0, 3),
        ],
      }));
    } catch (err) {
      this.logger.warn(
        `[Kiosk] patients DB query failed: ${(err as Error).message}`,
      );
      return [];
    }
  }

  async checkIn(data: {
    patientId: string;
    patientName?: string;
    examItemId: string;
    modality?: string;
  }): Promise<KioskCheckInResultDto> {
    const tenantId = currentTenantId();
    const patient = await this.prisma.patient.findFirst({
      where: { id: data.patientId, tenantId, deletedAt: null },
    });
    if (!patient) throw new NotFoundException(`患者不存在: ${data.patientId}`);

    let exam = await this.prisma.exam.findFirst({
      where: {
        tenantId,
        OR: [
          { id: data.examItemId },
          { accessionNumber: data.examItemId },
          { patientId: patient.id, state: { in: ["SCHEDULED", "ARRIVED"] } },
        ],
      },
      orderBy: { scheduledAt: "asc" },
    });
    if (!exam) {
      const appointment = await this.prisma.appointment.findFirst({
        where: { tenantId, id: data.examItemId, patientId: patient.id },
      });
      if (appointment?.examId) {
        exam = await this.prisma.exam.findFirst({
          where: { id: appointment.examId, tenantId },
        });
      }
    }
    if (!exam) throw new BadRequestException(`无待检检查: ${data.examItemId}`);

    const now = new Date();
    const checkedIn = await this.prisma.$transaction(async (tx: any) => {
      let appointment = await tx.appointment.findFirst({
        where: { tenantId, examId: exam!.id },
      });
      if (appointment) {
        if (["CANCELLED", "COMPLETED", "NO_SHOW"].includes(appointment.state))
          throw new BadRequestException(
            `预约状态 ${appointment.state} 不可签到`,
          );
        if (
          ["SCHEDULED", "CONFIRMED", "REGISTERED"].includes(appointment.state)
        ) {
          appointment = await tx.appointment.update({
            where: { id: appointment.id, tenantId },
            data: { state: "CHECKED_IN" },
          });
        }
      }
      let updatedExam = exam!;
      if (updatedExam.state === "SCHEDULED") {
        updatedExam = await tx.exam.update({
          where: { id: updatedExam.id, tenantId },
          data: { state: "ARRIVED", arrivedAt: updatedExam.arrivedAt ?? now },
        });
      } else if (
        !["ARRIVED", "IN_PROGRESS", "PAUSED"].includes(updatedExam.state)
      ) {
        throw new BadRequestException(`检查状态 ${updatedExam.state} 不可签到`);
      }
      if (tx.examOrder?.updateMany) {
        await tx.examOrder.updateMany({
          where: { examId: updatedExam.id, tenantId, status: "SCHEDULED" },
          data: { status: "REGISTERED" },
        });
      }
      return { appointment, exam: updatedExam };
    });

    const roomId =
      checkedIn.exam.deviceId ?? checkedIn.exam.roomId ?? "DEFAULT";
    const device = checkedIn.exam.deviceId
      ? await this.prisma.device.findFirst({
          where: { id: checkedIn.exam.deviceId, tenantId },
        })
      : null;
    const room = checkedIn.exam.roomId
      ? await this.prisma.examRoom.findFirst({
          where: { id: checkedIn.exam.roomId, tenantId },
        })
      : null;
    const roomName = room?.name ?? device?.name ?? "未分配检查室";

    let queueNumber = "";
    if (this.queue) {
      queueNumber = await this.queue.allocateQueueNumber(
        checkedIn.exam.id,
        device?.id ?? checkedIn.exam.roomId ?? "DEFAULT",
      );
    } else {
      queueNumber = await this.fallbackQueueNumber(checkedIn.exam.id, roomId);
    }

    const queueItems = this.queue ? await this.queue.list() : [];
    const roomQueue = queueItems
      .filter((item) => item.roomId === roomId && item.status === "等待中")
      .sort((a, b) => a.queueNum.localeCompare(b.queueNum));
    const position = Math.max(
      1,
      roomQueue.findIndex((item) => item.examId === checkedIn.exam.id) + 1,
    );

    return {
      patientId: patient.id,
      patientName: patient.name,
      examItemId: checkedIn.exam.id,
      queueNumber,
      estimatedWaitMinutes: position * 8,
      roomName,
      checkedInAt: (checkedIn.exam.arrivedAt ?? now).toISOString(),
    };
  }

  private async fallbackQueueNumber(
    examId: string,
    roomId: string,
  ): Promise<string> {
    const entryId = `q-${examId}`;
    const existing = await (this.prisma as any).queueState?.findFirst({
      where: { tenantId: currentTenantId(), entryId },
    });
    if (existing?.currentNumber) return existing.currentNumber;
    const count = await (this.prisma as any).queueState?.count({
      where: { tenantId: currentTenantId(), roomId },
    });
    const queueNumber = `Q${String((count ?? 0) + 1).padStart(3, "0")}`;
    await (this.prisma as any).queueState?.upsert({
      where: { tenantId_entryId: { tenantId: currentTenantId(), entryId } },
      create: {
        tenantId: currentTenantId(),
        roomId,
        entryId,
        status: "waiting",
        currentNumber: queueNumber,
      },
      update: { roomId, currentNumber: queueNumber },
    });
    return queueNumber;
  }

  async getStats(): Promise<KioskStatsDto> {
    const tenantId = currentTenantId();
    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const [todayCount, waitingCount, activeRooms] = await Promise.all([
        this.prisma.exam.count({
          where: { tenantId, createdAt: { gte: today } },
        }),
        this.prisma.exam.count({
          where: {
            tenantId,
            state: { in: ["ARRIVED", "IN_PROGRESS", "PAUSED"] },
          },
        }),
        this.prisma.device.count({
          where: { tenantId, state: { in: ["IDLE", "IN_USE"] } },
        }),
      ]);
      return {
        todayCount,
        waitingCount,
        avgWaitMinutes: 0,
        activeRooms,
      };
    } catch (err) {
      this.logger.warn(
        `[Kiosk] stats DB query failed: ${(err as Error).message}`,
      );
      return {
        todayCount: 0,
        waitingCount: 0,
        avgWaitMinutes: 0,
        activeRooms: 0,
      };
    }
  }

  listSettings(): KioskSetting[] {
    return SEED_SETTINGS.map((s) => ({ ...s }));
  }

  listMessages(): KioskMessage[] {
    return [...memMessages, ...SEED_MESSAGES];
  }
}

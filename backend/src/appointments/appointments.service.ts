/**
 * G005 放射RIS系统 v3.0.6.11-70 - 预约服务 (P0: 预约→检查联动)
 * - create: 完整字段落库 + 同事务创建 Exam (工作列表可见)
 * - 5 个子资源: rules / waitlist / reminders / reschedules / cancellations
 *
 * [W5 深度增强] 资源模型 + 冲突引擎 + 提醒引擎 + 失约引擎 + 急诊绿色通道 + 编号策略
 *   - 扩展预约字段 (roomId/technicianId/durationMin/bufferMin/prepInstruction/
 *     consentRequired/insuranceType/insurancePreAuthNo/greenChannel/waitlistSeq/
 *     noShowAt/cancelReason/rescheduleOf/weightKg/heightCm) 存于内存增强表, DB-less 安全
 *   - 跨 设备/机房/技师/患者/时段容量/工作时间/维护 冲突检测 (conflict.engine)
 *   - 检查号策略 (accession.policy): {模态}{年}{序列5}{校验位}
 */
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { PrismaService } from "../prisma/prisma.service";
import { currentTenantId } from "../common/tenant/tenant-utils";
import { NotificationChannelService } from "../modules/notification-channel/notification-channel.service";
import type {
  Appointment,
  AppointmentPriority,
  AppointmentState,
  Gender,
} from "@prisma/client";
import {
  conflictEngine,
  type AppointmentConflict,
  type ConflictCandidate,
  type DeviceResource,
  type ExistingAppointment,
  type RoomResource,
  type TechnicianResource,
} from "./conflict.engine";
import {
  AccessionPolicy,
  type AccessionCounter,
  type AccessionCounterInput,
} from "./accession.policy";

export interface CreateAppointmentDto {
  patientName: string;
  patientId: string;
  modality: string;
  bodyPart?: string;
  startAt: string | Date;
  endAt: string | Date;
  deviceId: string;
  deviceName: string;
  room?: string;
  priority?: string;
  note?: string;
  referringDoctor?: string;
  createdById: string;
  /** 仅在 patientId 无法匹配现有患者时用于新建患者 (可选) */
  gender?: "MALE" | "FEMALE" | "OTHER";
  phone?: string;
  // ===== [W5] 资源与安全字段 (内存增强, DB-less 安全) =====
  roomId?: string;
  roomName?: string;
  technicianId?: string;
  technicianName?: string;
  durationMin?: number;
  bufferMin?: number;
  prepInstruction?: string;
  consentRequired?: boolean;
  insuranceType?: string;
  insurancePreAuthNo?: string;
  greenChannel?: boolean;
  rescheduleOf?: string;
  weightKg?: number;
  heightCm?: number;
  // ===== [W5] 安全与准备 (向导步骤3) =====
  allergyHistory?: string;
  pregnant?: boolean;
  renalFunction?: string;
  contrastAgent?: boolean;
  clinicalIndication?: string;
}

export interface UpdateAppointmentDto {
  id?: string;
  state?: AppointmentState;
  startAt?: string | Date;
  endAt?: string | Date;
  note?: string;
  deviceId?: string;
  roomId?: string;
  technicianId?: string;
  durationMin?: number;
  bufferMin?: number;
  consentRequired?: boolean;
  cancelReason?: string;
  rescheduleOf?: string;
  greenChannel?: boolean;
  insuranceType?: string;
  insurancePreAuthNo?: string;
}

export interface AppointmentRuleDto {
  id?: string;
  deviceId: string;
  deviceName?: string;
  modality: string;
  maxDailyAppointments?: number;
  maxPerTimeSlot?: number;
  minAdvanceDays?: number;
  maxAdvanceDays?: number;
  noShowPenalty?: number;
  enabled?: boolean;
  openTime?: string;
  closeTime?: string;
  source?: "db" | "default";
}

export interface RoomDto {
  id?: string;
  name: string;
  modality: string;
  location?: string;
  maxPerSlot?: number;
  openTime?: string;
  closeTime?: string;
  status?: string;
}

export interface WaitlistEntryDto {
  patientName: string;
  patientId?: string;
  phone?: string;
  modality: string;
  bodyPart?: string;
  examItemName?: string;
  priority?: string;
  preferredDate?: string;
  preferredTime?: string;
}

export type ReminderChannel = "SMS" | "WECHAT" | "PHONE";

export interface ReminderPlanDto {
  appointmentId?: string;
  patientName: string;
  phone?: string;
  channel: ReminderChannel;
  scheduledAt: string | Date;
  template?: string;
}

const PRIORITY_MAP: Record<string, AppointmentPriority> = {
  ROUTINE: "ROUTINE",
  URGENT: "URGENT",
  STAT: "STAT",
  normal: "ROUTINE",
  urgent: "URGENT",
  critical: "STAT",
};

// [v3.0.6.11-104 Wave 1B] 预约状态机合法流转表 (流程质量门禁, 对齐 Prisma AppointmentState 8 态):
//   主链: SCHEDULED→CONFIRMED→REGISTERED→CHECKED_IN→IN_PROGRESS→COMPLETED
//   侧链: 取消/失约 (SCHEDULED/CONFIRMED/REGISTERED/CHECKED_IN/IN_PROGRESS→CANCELLED, ...→NO_SHOW)
//   终态: COMPLETED / CANCELLED / NO_SHOW 不可再流转。
//   对照前端 src/machines/orderMachine.ts 的线性推进 + 取消/退回侧链。
export const APPOINTMENT_TRANSITIONS: Record<
  AppointmentState,
  AppointmentState[]
> = {
  SCHEDULED: ["CONFIRMED", "REGISTERED", "CHECKED_IN", "CANCELLED", "NO_SHOW"],
  CONFIRMED: ["REGISTERED", "CHECKED_IN", "CANCELLED", "NO_SHOW"],
  REGISTERED: ["CHECKED_IN", "CANCELLED", "NO_SHOW"],
  CHECKED_IN: ["IN_PROGRESS", "CANCELLED", "NO_SHOW"],
  IN_PROGRESS: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
  NO_SHOW: [],
};

// ===== 内存 seed: 提醒 / 改期 / 取消记录 (轻量实现, 后续可落表) =====
const seedReminders = [
  {
    id: "RM-001",
    patientName: "张三",
    phone: "13800138001",
    examType: "胸部CT平扫",
    examDate: "2026-08-05",
    examTime: "09:00",
    reminderTime: "2026-08-04 20:00",
    channel: "短信",
    status: "已确认",
    responseTime: "0.5h",
  },
  {
    id: "RM-002",
    patientName: "李四",
    phone: "13800138002",
    examType: "头颅MR平扫",
    examDate: "2026-08-05",
    examTime: "10:30",
    reminderTime: "2026-08-05 07:00",
    channel: "微信",
    status: "已发送",
    responseTime: "未响应",
  },
  {
    id: "RM-003",
    patientName: "王五",
    phone: "13800138003",
    examType: "腹部CT平扫+增强",
    examDate: "2026-08-06",
    examTime: "14:00",
    reminderTime: "2026-08-05 20:00",
    channel: "APP推送",
    status: "已改期",
    responseTime: "2h",
  },
  {
    id: "RM-004",
    patientName: "张三",
    phone: "13800138001",
    examType: "腰椎MR平扫",
    examDate: "2026-08-07",
    examTime: "08:30",
    reminderTime: "2026-08-06 20:00",
    channel: "短信",
    status: "已取消",
    responseTime: "未响应",
  },
  {
    id: "RM-005",
    patientName: "李四",
    phone: "13800138002",
    examType: "胸部DR正侧位",
    examDate: "2026-08-08",
    examTime: "11:00",
    reminderTime: "2026-08-07 20:00",
    channel: "微信",
    status: "已发送",
    responseTime: "未响应",
  },
];

const seedReschedules = [
  {
    id: "RS-001",
    patientName: "张三",
    phone: "13800138001",
    examType: "腹部CT平扫+增强",
    originalDate: "2026-08-03",
    originalTime: "09:00",
    newDate: "2026-08-05",
    newTime: "14:00",
    reason: "patient",
    operateTime: "2026-08-02 16:20",
  },
  {
    id: "RS-002",
    patientName: "李四",
    phone: "13800138002",
    examType: "头颅MR平扫",
    originalDate: "2026-08-04",
    originalTime: "10:30",
    newDate: "2026-08-06",
    newTime: "10:00",
    reason: "doctor",
    operateTime: "2026-08-03 09:15",
  },
  {
    id: "RS-003",
    patientName: "王五",
    phone: "13800138003",
    examType: "胸部CT平扫",
    originalDate: "2026-08-05",
    originalTime: "08:00",
    newDate: "2026-08-07",
    newTime: "09:30",
    reason: "device",
    operateTime: "2026-08-04 11:40",
  },
];

const seedCancellations = [
  {
    id: "CX-001",
    patientName: "张三",
    phone: "13800138001",
    examType: "腰椎MR平扫",
    cancelTime: "2026-08-02 10:00",
    reason: "患者主动取消",
    rebooked: "是",
  },
  {
    id: "CX-002",
    patientName: "李四",
    phone: "13800138002",
    examType: "胸部DR正侧位",
    cancelTime: "2026-08-01 15:30",
    reason: "设备故障",
    rebooked: "待确认",
  },
  {
    id: "CX-003",
    patientName: "王五",
    phone: "13800138003",
    examType: "冠脉CTA",
    cancelTime: "2026-07-31 09:20",
    reason: "医生调整时间",
    rebooked: "否",
  },
];

// ===== [W5] 资源 seed: 机房 / 技师 =====
const seedRooms: Required<RoomDto>[] = [
  {
    id: "ROOM-CT-01",
    name: "CT-1 机房",
    modality: "CT",
    location: "门诊楼1F-放射科",
    maxPerSlot: 4,
    openTime: "07:30",
    closeTime: "20:00",
    status: "ACTIVE",
  },
  {
    id: "ROOM-CT-02",
    name: "CT-2 机房",
    modality: "CT",
    location: "门诊楼1F-放射科",
    maxPerSlot: 4,
    openTime: "07:30",
    closeTime: "20:00",
    status: "ACTIVE",
  },
  {
    id: "ROOM-MR-01",
    name: "MR-1 机房",
    modality: "MR",
    location: "门诊楼B1-放射科",
    maxPerSlot: 2,
    openTime: "08:00",
    closeTime: "18:00",
    status: "ACTIVE",
  },
  {
    id: "ROOM-MR-02",
    name: "MR-2 机房",
    modality: "MR",
    location: "门诊楼B1-放射科",
    maxPerSlot: 2,
    openTime: "08:00",
    closeTime: "18:00",
    status: "MAINTENANCE",
  },
  {
    id: "ROOM-DR-01",
    name: "DR-1 机房",
    modality: "DR",
    location: "门诊楼1F-放射科",
    maxPerSlot: 5,
    openTime: "07:00",
    closeTime: "21:00",
    status: "ACTIVE",
  },
  {
    id: "ROOM-US-01",
    name: "超声-1 诊室",
    modality: "US",
    location: "门诊楼2F-超声科",
    maxPerSlot: 3,
    openTime: "08:00",
    closeTime: "17:30",
    status: "ACTIVE",
  },
];

const seedTechnicians: TechnicianResource[] = [
  {
    id: "TECH-CT-01",
    name: "王技师",
    modality: "CT",
    status: "ACTIVE",
    shiftStart: "08:00",
    shiftEnd: "16:00",
  },
  {
    id: "TECH-CT-02",
    name: "赵技师",
    modality: "CT",
    status: "ACTIVE",
    shiftStart: "12:00",
    shiftEnd: "20:00",
  },
  {
    id: "TECH-MR-01",
    name: "孙技师",
    modality: "MR",
    status: "ACTIVE",
    shiftStart: "08:00",
    shiftEnd: "16:00",
  },
  {
    id: "TECH-MR-02",
    name: "周技师",
    modality: "MR",
    status: "LEAVE",
    shiftStart: "08:00",
    shiftEnd: "16:00",
  },
  {
    id: "TECH-DR-01",
    name: "吴技师",
    modality: "DR",
    status: "ACTIVE",
    shiftStart: "07:00",
    shiftEnd: "15:00",
  },
  {
    id: "TECH-US-01",
    name: "郑技师",
    modality: "US",
    status: "ACTIVE",
    shiftStart: "08:00",
    shiftEnd: "17:00",
  },
];

const seedWaitlistQueue = [
  {
    id: "WL-001",
    patientName: "陈六",
    patientId: "P-10086",
    phone: "13800138006",
    modality: "MR",
    bodyPart: "膝关节",
    examItemName: "MR 膝关节平扫",
    priority: "urgent",
    preferredDate: "2026-08-05",
    preferredTime: "09:00",
    seq: 1,
    notified: false,
    status: "WAITING",
    addedAt: "2026-08-04 09:00",
  },
  {
    id: "WL-002",
    patientName: "冯七",
    patientId: "P-10087",
    phone: "13800138007",
    modality: "CT",
    bodyPart: "胸部",
    examItemName: "CT 胸部增强",
    priority: "critical",
    preferredDate: "2026-08-05",
    preferredTime: "08:00",
    seq: 2,
    notified: false,
    status: "WAITING",
    addedAt: "2026-08-04 09:20",
  },
  {
    id: "WL-003",
    patientName: "褚八",
    patientId: "P-10088",
    phone: "13800138008",
    modality: "CT",
    bodyPart: "头颅",
    examItemName: "CT 头颅平扫",
    priority: "normal",
    preferredDate: "2026-08-06",
    preferredTime: "10:00",
    seq: 3,
    notified: false,
    status: "WAITING",
    addedAt: "2026-08-04 10:05",
  },
];

const REMINDER_TEMPLATES: Record<ReminderChannel, string> = {
  SMS: "【G005医院】{{patient}}您好，您预约的{{exam}}将于{{time}}在{{room}}进行，请携带身份证提前30分钟到达并完成准备：{{prep}}。回复TD退订。",
  WECHAT:
    "{{patient}}您好，预约提醒：{{exam}} · {{time}} · {{room}}。准备须知：{{prep}}。请点击确认。",
  PHONE:
    "电话提醒脚本：您好，请问是{{patient}}吗？提醒您{{time}}在{{room}}进行{{exam}}，请提前准备：{{prep}}。",
};

const DEFAULT_DEVICE_RULES: Record<
  string,
  { maxPerSlot: number; openTime: string; closeTime: string }
> = {
  CT: { maxPerSlot: 4, openTime: "07:30", closeTime: "20:00" },
  MR: { maxPerSlot: 2, openTime: "08:00", closeTime: "18:00" },
  DR: { maxPerSlot: 5, openTime: "07:00", closeTime: "21:00" },
  US: { maxPerSlot: 3, openTime: "08:00", closeTime: "17:30" },
};
const DEFAULT_RULE = { maxPerSlot: 4, openTime: "08:00", closeTime: "18:00" };

export interface ExtendedAppointmentFields {
  roomId?: string;
  roomName?: string;
  technicianId?: string;
  technicianName?: string;
  durationMin?: number;
  bufferMin?: number;
  prepInstruction?: string;
  consentRequired?: boolean;
  insuranceType?: string;
  insurancePreAuthNo?: string;
  greenChannel?: boolean;
  waitlistSeq?: number;
  noShowAt?: string | null;
  /** 标记失约前的预约状态 (恢复失约时回写) */
  noShowFromState?: string | null;
  cancelReason?: string;
  rescheduleOf?: string;
  weightKg?: number;
  heightCm?: number;
  allergyHistory?: string;
  pregnant?: boolean;
  renalFunction?: string;
  contrastAgent?: boolean;
  clinicalIndication?: string;
}

@Injectable()
export class AppointmentsService {
  private readonly logger = new Logger(AppointmentsService.name);

  // ===== [W5] 内存资源/流程存储 (DB-less 安全; 单实例生命周期内有效) =====
  private rooms: Required<RoomDto>[] = seedRooms.map((r) => ({ ...r }));
  private technicians: TechnicianResource[] = seedTechnicians.map((t) => ({
    ...t,
  }));
  private waitlistQueue: Array<Record<string, any>> = seedWaitlistQueue.map(
    (w) => ({ ...w }),
  );
  private reminderPlans: Array<Record<string, any>> = [];
  private rescheduleList: Array<Record<string, any>> = seedReschedules.map(
    (r) => ({ ...r }),
  );
  private noShowRecords: Array<Record<string, any>> = [];
  private auditLog: Array<Record<string, any>> = [];
  private greenChannelReservations: Array<Record<string, any>> = [];
  private extended = new Map<string, ExtendedAppointmentFields>();
  private waitlistSeqCounter = seedWaitlistQueue.length;
  private roomSeq = 0;
  private reminderSeq = 0;
  private auditSeq = 0;
  private noShowSeq = 0;
  private readonly accession: AccessionPolicy;

  constructor(
    private readonly prisma: PrismaService,
    @Optional()
    private readonly notificationChannel?: NotificationChannelService,
  ) {
    this.accession = new AccessionPolicy(new Date().getFullYear(), (input) =>
      this.incrementAccessionSeq(this.prisma, input),
    );
  }

  private now(): Date {
    return new Date();
  }

  // ══════════════════════════════════════════════════════════════════
  // CRUD
  // ══════════════════════════════════════════════════════════════════
  async list(params: {
    skip?: number;
    take?: number;
    state?: AppointmentState;
    deviceId?: string;
    dateFrom?: string;
    dateTo?: string;
    patientId?: string;
  }) {
    const where: any = { tenantId: currentTenantId() };
    if (params.state) where.state = params.state;
    if (params.deviceId) where.deviceId = params.deviceId;
    if (params.patientId) where.patientId = params.patientId;
    if (params.dateFrom || params.dateTo) {
      where.scheduledAt = {};
      if (params.dateFrom) where.scheduledAt.gte = new Date(params.dateFrom);
      if (params.dateTo) where.scheduledAt.lte = new Date(params.dateTo);
    }
    const [items, total] = await Promise.all([
      this.prisma.appointment.findMany({
        where,
        skip: params.skip ?? 0,
        take: params.take ?? 50,
        orderBy: { scheduledAt: "asc" },
        include: { patient: true },
      }),
      this.prisma.appointment.count({ where }),
    ]);
    return { items: items.map((a: any) => this.decorate(a)), total };
  }

  async get(id: string): Promise<Appointment> {
    const a = await this.prisma.appointment.findFirst({
      where: { id, tenantId: currentTenantId() },
    });
    if (!a) throw new NotFoundException(`Appointment ${id} not found`);
    return this.decorate(a);
  }

  /**
   * 创建预约 (P0):
   * 1. 解析/新建患者 (patientId 无效时按姓名+手机号匹配, 仍未命中则新建)
   * 2. 解析/新建设备 (前端设备 id 可能与真实设备不一致, 按 code 或 name 匹配)
   * 3. 事务内完整落库 Appointment
   * 4. 同事务创建 Exam (SCHEDULED) → 工作列表立即可见
   * [W5] 冲突引擎: 设备/机房/技师/患者/容量/工作时间 全维度预检
   */
  async create(dto: CreateAppointmentDto): Promise<Appointment> {
    const tenantId = currentTenantId();
    const startAt = new Date(dto.startAt);
    const endAt = dto.endAt
      ? new Date(dto.endAt)
      : new Date(startAt.getTime() + (dto.durationMin ?? 30) * 60 * 1000);

    // [W5] 冲突预检 (事务外, 避免 DB-less 假 Prisma 缺少 findMany on tx)
    const resolvedDeviceId = await this.resolveDeviceId(
      dto.deviceId,
      dto.deviceName,
    );
    const conflicts = await this.detectConflicts({
      id: undefined,
      deviceId: resolvedDeviceId,
      roomId: dto.roomId,
      technicianId: dto.technicianId,
      patientId: dto.patientId,
      modality: dto.modality,
      startAt,
      endAt,
    });
    if (conflictEngine.hasBlockingConflict(conflicts)) {
      throw new ConflictException(
        `预约冲突: ${conflicts
          .filter((c) => c.severity === "ERROR")
          .map((c) => c.message)
          .join("; ")}`,
      );
    }

    const room = dto.roomId
      ? this.rooms.find((r) => r.id === dto.roomId)
      : undefined;
    const tech = dto.technicianId
      ? this.technicians.find((t) => t.id === dto.technicianId)
      : undefined;

    return this.prisma.$transaction(async (tx) => {
      // 1) 患者解析
      let patient = dto.patientId
        ? await tx.patient.findUnique({ where: { id: dto.patientId } })
        : null;
      if (!patient) {
        patient = await tx.patient.findFirst({
          where: { name: dto.patientName, tenantId },
        });
      }
      if (!patient) {
        patient = await tx.patient.create({
          data: {
            tenantId,
            name: dto.patientName,
            gender: (dto.gender ?? "OTHER") as Gender,
            phone: dto.phone ?? null,
          },
        });
      }

      // 2) 设备解析
      let device = dto.deviceId
        ? await tx.device.findUnique({ where: { id: dto.deviceId } })
        : null;
      if (!device && (dto.deviceId || dto.deviceName)) {
        device = await tx.device.findFirst({
          where: {
            tenantId,
            OR: [{ code: dto.deviceId }, { name: dto.deviceName }],
          },
        });
      }
      if (!device && (dto.deviceId || dto.deviceName)) {
        device = await tx.device.create({
          data: {
            tenantId,
            code: dto.deviceId ?? `DEV-${Date.now()}`,
            name: dto.deviceName ?? dto.deviceId,
            modality: dto.modality,
            state: "IDLE",
          },
        });
      }
      const deviceId = device?.id ?? null;

      // 3) 联动创建 Exam → 工作列表 (检查号走 DB 号池), 预约回填 examId
      const accessionNumber = await this.accession.next(dto.modality, {
        tenantId,
        counter: this.accessionCounter(tx),
      });
      // [v3.0.6.17-3] 结构化增强检查标记: 对比剂/增强模态/显式请求 → Exam.isContrastExam (Time-Out 门禁读取)
      const isContrastExam =
        Boolean(dto.contrastAgent) ||
        /增强|造影|对比剂|CONTRAST/i.test(
          `${dto.modality} ${dto.bodyPart ?? ""}`,
        );
      const exam = await tx.exam.create({
        data: {
          tenantId,
          patientId: patient.id,
          accessionNumber,
          modality: dto.modality,
          bodyPart: dto.bodyPart || "未指定",
          scheduledAt: startAt,
          deviceId,
          roomId: dto.roomId ?? room?.id ?? null,
          state: "SCHEDULED",
          priority: (PRIORITY_MAP[dto.priority ?? "ROUTINE"] ??
            "ROUTINE") as AppointmentPriority,
          isContrastExam,
        },
      });

      const appointment = await tx.appointment.create({
        data: {
          tenantId,
          patientId: patient.id,
          patientName: dto.patientName,
          modality: dto.modality,
          bodyPart: dto.bodyPart ?? null,
          deviceId,
          examId: exam.id,
          roomId: dto.roomId ?? room?.id ?? null,
          technicianId: dto.technicianId ?? tech?.id ?? null,
          rescheduledFromId: dto.rescheduleOf ?? null,
          greenChannel: dto.greenChannel ?? false,
          scheduledAt: startAt,
          endAt,
          priority: (PRIORITY_MAP[dto.priority ?? "ROUTINE"] ??
            "ROUTINE") as AppointmentPriority,
          createdById: dto.createdById ?? null,
          state: "SCHEDULED",
        },
      });

      // 5) [W5] 增强字段落内存 + 审计
      const waitlistSeq = dto.greenChannel
        ? undefined
        : ++this.waitlistSeqCounter;
      this.extended.set(appointment.id, {
        roomId: dto.roomId ?? room?.id,
        roomName: dto.roomName ?? room?.name,
        technicianId: dto.technicianId ?? tech?.id,
        technicianName: dto.technicianName ?? tech?.name,
        durationMin:
          dto.durationMin ??
          Math.round((endAt.getTime() - startAt.getTime()) / 60000),
        bufferMin: dto.bufferMin ?? 0,
        prepInstruction: dto.prepInstruction,
        consentRequired: dto.consentRequired ?? false,
        insuranceType: dto.insuranceType,
        insurancePreAuthNo: dto.insurancePreAuthNo,
        greenChannel: dto.greenChannel ?? false,
        waitlistSeq,
        noShowAt: null,
        cancelReason: undefined,
        rescheduleOf: dto.rescheduleOf,
        weightKg: dto.weightKg,
        heightCm: dto.heightCm,
        allergyHistory: dto.allergyHistory,
        pregnant: dto.pregnant,
        renalFunction: dto.renalFunction,
        contrastAgent: dto.contrastAgent,
        clinicalIndication: dto.clinicalIndication,
      });
      this.pushAudit(appointment.id, "CREATE", dto.createdById, {
        greenChannel: dto.greenChannel ?? false,
        accessionNumber,
      });

      return this.decorate(appointment);
    });
  }

  /**
   * [v3.0.6.11-104 Wave 1B] 预约状态机门禁: 校验 from → to 是否在 APPOINTMENT_TRANSITIONS 合法流转表内。
   * 同态幂等放行 (PATCH 重复提交不报错); 非法跳转抛 400 并给出当前态可去向列表。
   */
  private assertAppointmentTransition(
    from: AppointmentState,
    to: AppointmentState,
    id: string,
  ): void {
    if (from === to) return;
    const allowed = APPOINTMENT_TRANSITIONS[from] ?? [];
    if (!allowed.includes(to)) {
      throw new BadRequestException(
        `INVALID_TRANSITION: Appointment ${id} ${from} → ${to} 不允许 (非法跳转; 合法流转: ${from} → ${allowed.length > 0 ? allowed.join("/") : "无 (终态)"})`,
      );
    }
  }

  async update(
    id: string,
    dto: UpdateAppointmentDto,
    actorId?: string,
  ): Promise<Appointment> {
    const tenantId = currentTenantId();
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.appointment.findFirst({
        where: { id, tenantId },
      });
      if (!current) throw new NotFoundException(`Appointment ${id} not found`);
      // [v3.0.6.11-104 Wave 1B] 流程质量门禁: state 变更走合法流转表
      if (dto.state !== undefined) {
        this.assertAppointmentTransition(current.state, dto.state, id);
      }
      if (
        dto.deviceId ||
        dto.roomId ||
        dto.technicianId ||
        dto.startAt ||
        dto.endAt
      ) {
        const startAt = dto.startAt
          ? new Date(dto.startAt)
          : current.scheduledAt;
        const endAt = dto.endAt
          ? new Date(dto.endAt)
          : new Date(startAt.getTime() + (dto.durationMin ?? 30) * 60 * 1000);
        const conflicts = await this.detectConflicts({
          id,
          deviceId: dto.deviceId ?? current.deviceId ?? undefined,
          roomId: dto.roomId ?? current.roomId ?? this.extended.get(id)?.roomId,
          technicianId:
            dto.technicianId ??
            current.technicianId ??
            this.extended.get(id)?.technicianId,
          patientId: current.patientId,
          modality: current.modality,
          startAt,
          endAt,
        });
        if (conflictEngine.hasBlockingConflict(conflicts)) {
          throw new ConflictException(
            `预约冲突: ${conflicts
              .filter((c) => c.severity === "ERROR")
              .map((c) => c.message)
              .join("; ")}`,
          );
        }
      }
      const now = this.now();
      const data: any = {};
      if (dto.state !== undefined) data.state = dto.state;
      if (dto.startAt) data.scheduledAt = new Date(dto.startAt);
      if (dto.endAt) data.endAt = new Date(dto.endAt);
      else if (dto.durationMin !== undefined) {
        data.endAt = new Date(
          (dto.startAt
            ? new Date(dto.startAt)
            : current.scheduledAt
          ).getTime() +
            dto.durationMin * 60000,
        );
      }
      if (dto.deviceId !== undefined) data.deviceId = dto.deviceId;
      if (dto.roomId !== undefined) data.roomId = dto.roomId;
      if (dto.technicianId !== undefined) data.technicianId = dto.technicianId;
      if (dto.cancelReason !== undefined) data.cancelReason = dto.cancelReason;
      if (dto.rescheduleOf !== undefined)
        data.rescheduledFromId = dto.rescheduleOf;
      if (dto.greenChannel !== undefined) data.greenChannel = dto.greenChannel;
      if (dto.state === "CANCELLED") {
        data.cancelledAt = now;
        data.cancelledBy = actorId ?? null;
      }
      if (dto.state === "NO_SHOW") {
        data.noShowAt = now;
        data.noShowFromState = current.state;
      }
      try {
        const updated = await tx.appointment.update({
          where: { id, version: current.version, tenantId },
          data: { ...data, version: { increment: 1 } },
        });
        await this.syncExamFromAppointment(tx, current, dto, tenantId);
        // [W5] 合并增强字段
        const patch: ExtendedAppointmentFields = {};
        for (const k of [
          "roomId",
          "technicianId",
          "durationMin",
          "bufferMin",
          "consentRequired",
          "rescheduleOf",
          "greenChannel",
          "insuranceType",
          "insurancePreAuthNo",
          "cancelReason",
        ] as const) {
          const v = (dto as Record<string, unknown>)[k];
          if (v !== undefined) (patch as Record<string, unknown>)[k] = v;
        }
        if (Object.keys(patch).length > 0) {
          this.extended.set(id, { ...(this.extended.get(id) ?? {}), ...patch });
        }
        if (dto.cancelReason)
          this.pushAudit(id, "CANCEL_REASON", actorId ?? null, {
            cancelReason: dto.cancelReason,
          });
        if (dto.state)
          this.pushAudit(id, "STATE_CHANGE", actorId ?? null, {
            from: current.state,
            to: dto.state,
          });
        if (dto.rescheduleOf) {
          this.rescheduleList.push({
            id: `RS-${Date.now()}`,
            appointmentId: id,
            patientName: current.patientName,
            examType: current.modality,
            reason: "reschedule",
            operateTime: new Date().toISOString(),
          });
        }
        return this.decorate(updated);
      } catch (error: any) {
        if (error?.code === "P2025")
          throw new ConflictException("版本冲突：该预约已被其他用户修改");
        throw error;
      }
    });
  }

  async cancel(
    id: string,
    reason?: string,
    actorId?: string,
  ): Promise<Appointment> {
    const tenantId = currentTenantId();
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.appointment.findFirst({
        where: { id, tenantId },
      });
      if (!current) throw new NotFoundException(`Appointment ${id} not found`);
      // [v3.0.6.11-104 Wave 1B] 流程质量门禁: 取消同样走合法流转表 (COMPLETED/NO_SHOW/CANCELLED 为终态)
      this.assertAppointmentTransition(current.state, "CANCELLED", id);
      const updated = await tx.appointment.update({
        where: { id, tenantId },
        data: {
          state: "CANCELLED",
          cancelReason: reason ?? current.cancelReason ?? null,
          cancelledAt: this.now(),
          cancelledBy: actorId ?? null,
        },
      });
      await this.cancelExamIfNotStarted(tx, current, tenantId);
      this.pushAudit(id, "CANCEL", actorId ?? null, { reason });
      return this.decorate(updated);
    });
  }

  private async cancelExamIfNotStarted(
    db: any,
    appointment: any,
    tenantId: string,
  ): Promise<void> {
    if (!appointment?.examId || !db?.exam?.findFirst || !db?.exam?.update)
      return;
    const exam = await db.exam.findFirst({
      where: { id: appointment.examId, tenantId },
    });
    if (!exam || exam.startedAt) return;
    if (!["SCHEDULED", "ARRIVED"].includes(String(exam.state ?? "SCHEDULED")))
      return;
    await db.exam.update({
      where: { id: exam.id, tenantId },
      data: { state: "CANCELLED" },
    });
  }

  private async syncExamFromAppointment(
    db: any,
    current: any,
    dto: UpdateAppointmentDto,
    tenantId: string,
  ): Promise<void> {
    if (!current?.examId || !db?.exam?.findFirst || !db?.exam?.update) return;
    const exam = await db.exam.findFirst({
      where: { id: current.examId, tenantId },
    });
    if (!exam) return;
    const data: any = {};
    if (dto.startAt) data.scheduledAt = new Date(dto.startAt);
    if (dto.deviceId !== undefined) data.deviceId = dto.deviceId;
    if (dto.roomId !== undefined) data.roomId = dto.roomId;
    if (dto.state === "CANCELLED" || dto.state === "NO_SHOW") {
      if (
        !exam.startedAt &&
        ["SCHEDULED", "ARRIVED"].includes(String(exam.state ?? "SCHEDULED"))
      )
        data.state = "CANCELLED";
    }
    if (Object.keys(data).length === 0) return;
    await db.exam.update({ where: { id: exam.id, tenantId }, data });
  }

  // ══════════════════════════════════════════════════════════════════
  // [W5] 冲突引擎
  // ══════════════════════════════════════════════════════════════════
  /** 将前端设备 id/名称解析为真实设备主键 (DB-less 回退原值) */
  private async resolveDeviceId(
    deviceId: string,
    deviceName?: string,
  ): Promise<string | undefined> {
    try {
      const devices = (await this.prisma.device.findMany({
        where: { tenantId: currentTenantId() },
      })) as any[];
      const match = devices.find(
        (d) =>
          d.id === deviceId ||
          d.code === deviceId ||
          (deviceName != null && d.name === deviceName),
      );
      return match?.id ?? deviceId;
    } catch {
      return deviceId;
    }
  }

  private async detectConflicts(
    candidate: ConflictCandidate & { id?: string },
  ): Promise<AppointmentConflict[]> {
    let existing: ExistingAppointment[] = [];
    let devices: DeviceResource[] = [];
    try {
      const rows = await this.prisma.appointment.findMany({
        where: { tenantId: currentTenantId() },
      });
      existing = (rows as any[]).map((a) => ({
        id: a.id,
        deviceId: a.deviceId ?? null,
        roomId: a.roomId ?? this.extended.get(a.id)?.roomId ?? null,
        technicianId:
          a.technicianId ?? this.extended.get(a.id)?.technicianId ?? null,
        patientId: a.patientId,
        state: a.state,
        scheduledAt:
          a.scheduledAt instanceof Date
            ? a.scheduledAt
            : new Date(a.scheduledAt),
        endAt:
          a.endAt instanceof Date
            ? a.endAt
            : a.endAt
              ? new Date(a.endAt)
              : null,
      }));
      devices = (
        (await this.prisma.device.findMany({
          where: { tenantId: currentTenantId() },
        })) as any[]
      ).map((d) => ({
        id: d.id,
        name: d.name,
        modality: d.modality,
        state: d.state,
        maintenanceFrom: d.maintenanceFrom,
        maintenanceTo: d.maintenanceTo,
      }));
    } catch (err) {
      this.logger.warn(
        `[Appointments] conflict DB query failed, in-memory only: ${(err as Error).message}`,
      );
    }
    let ruleRow: any = null;
    try {
      const ruleRows = (await (this.prisma as any).appointmentRule.findMany({
        where: { tenantId: currentTenantId() },
      })) as any[];
      ruleRow =
        ruleRows.find(
          (r) => candidate.deviceId && r.deviceId === candidate.deviceId,
        ) ??
        ruleRows.find((r) => r.modality === candidate.modality) ??
        null;
    } catch (err) {
      this.logger.warn(
        `[Appointments] rule DB query failed, use default rule: ${(err as Error).message}`,
      );
    }
    const deviceRule = ruleRow
      ? {
          maxPerSlot: Number(ruleRow.maxPerTimeSlot ?? 4),
          openTime: ruleRow.openTime ?? "08:00",
          closeTime: ruleRow.closeTime ?? "18:00",
        }
      : {
          ...(DEFAULT_DEVICE_RULES[candidate.modality ?? ""] ?? DEFAULT_RULE),
        };
    const room = candidate.roomId
      ? this.rooms.find((r) => r.id === candidate.roomId)
      : undefined;
    const roomRule = room
      ? {
          maxPerSlot: room.maxPerSlot,
          openTime: room.openTime,
          closeTime: room.closeTime,
        }
      : null;
    return conflictEngine.detect({
      candidate,
      existing,
      rooms: this.rooms as RoomResource[],
      technicians: this.technicians,
      devices,
      deviceRule,
      roomRule,
      excludeId: candidate.id,
    });
  }

  /** 冲突预检端点: 返回结构化冲突 (不落库) */
  async checkConflicts(
    dto: CreateAppointmentDto & { id?: string },
  ): Promise<{ conflicts: AppointmentConflict[]; blocked: boolean }> {
    const startAt = new Date(dto.startAt);
    const endAt = dto.endAt
      ? new Date(dto.endAt)
      : new Date(startAt.getTime() + (dto.durationMin ?? 30) * 60000);
    const conflicts = await this.detectConflicts({
      id: dto.id,
      deviceId: dto.deviceId,
      roomId: dto.roomId,
      technicianId: dto.technicianId,
      patientId: dto.patientId,
      modality: dto.modality,
      startAt,
      endAt,
    });
    return {
      conflicts,
      blocked: conflictEngine.hasBlockingConflict(conflicts),
    };
  }

  // ══════════════════════════════════════════════════════════════════
  // [W5] 资源: 机房 CRUD / 技师列表 / 时段容量
  // ══════════════════════════════════════════════════════════════════
  listRooms(): Required<RoomDto>[] {
    return this.rooms.map((r) => ({ ...r }));
  }

  createRoom(dto: RoomDto): Required<RoomDto> {
    const id = dto.id ?? `ROOM-${String(++this.roomSeq).padStart(3, "0")}`;
    if (this.rooms.some((r) => r.id === id))
      throw new ConflictException(`机房 ${id} 已存在`);
    const room: Required<RoomDto> = {
      id,
      name: dto.name,
      modality: dto.modality,
      location: dto.location ?? "",
      maxPerSlot:
        dto.maxPerSlot ?? DEFAULT_DEVICE_RULES[dto.modality]?.maxPerSlot ?? 4,
      openTime:
        dto.openTime ?? DEFAULT_DEVICE_RULES[dto.modality]?.openTime ?? "08:00",
      closeTime:
        dto.closeTime ??
        DEFAULT_DEVICE_RULES[dto.modality]?.closeTime ??
        "18:00",
      status: dto.status ?? "ACTIVE",
    };
    this.rooms.push(room);
    return room;
  }

  updateRoom(id: string, dto: Partial<RoomDto>): Required<RoomDto> {
    const idx = this.rooms.findIndex((r) => r.id === id);
    if (idx < 0) throw new NotFoundException(`Room ${id} not found`);
    const updated = { ...this.rooms[idx]!, ...dto, id };
    this.rooms[idx] = updated;
    return updated;
  }

  deleteRoom(id: string): { ok: boolean; id: string } {
    const idx = this.rooms.findIndex((r) => r.id === id);
    if (idx < 0) throw new NotFoundException(`Room ${id} not found`);
    this.rooms.splice(idx, 1);
    return { ok: true, id };
  }

  listTechnicians(params?: { modality?: string }): TechnicianResource[] {
    const list = params?.modality
      ? this.technicians.filter((t) => t.modality === params.modality)
      : this.technicians;
    return list.map((t) => ({ ...t }));
  }

  /** 时段容量: 按 30 分钟切片返回各时段已用/上限 */
  async slotCapacity(params: {
    date?: string;
    deviceId?: string;
    roomId?: string;
  }): Promise<
    Array<{ slot: string; count: number; max: number; full: boolean }>
  > {
    const dateStr = params.date ?? this.now().toISOString().slice(0, 10);
    let rows: any[] = [];
    try {
      rows = (await this.prisma.appointment.findMany({
        where: { tenantId: currentTenantId() },
      })) as any[];
    } catch (err) {
      this.logger.warn(
        `[Appointments] slotCapacity DB query failed: ${(err as Error).message}`,
      );
    }
    const max = params.roomId
      ? (this.rooms.find((r) => r.id === params.roomId)?.maxPerSlot ??
        DEFAULT_RULE.maxPerSlot)
      : this.technicians && params.deviceId
        ? DEFAULT_RULE.maxPerSlot
        : DEFAULT_RULE.maxPerSlot;
    const slots: Array<{
      slot: string;
      count: number;
      max: number;
      full: boolean;
    }> = [];
    for (let m = 7 * 60; m < 21 * 60; m += 30) {
      const slot = `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
      const count = rows.filter((a) => {
        if (
          ![
            "SCHEDULED",
            "CONFIRMED",
            "REGISTERED",
            "CHECKED_IN",
            "IN_PROGRESS",
          ].includes(a.state)
        )
          return false;
        const at =
          a.scheduledAt instanceof Date
            ? a.scheduledAt
            : new Date(a.scheduledAt);
        if (at.toISOString().slice(0, 10) !== dateStr) return false;
        if (params.deviceId && a.deviceId !== params.deviceId) return false;
        if (
          params.roomId &&
          (a.roomId ?? this.extended.get(a.id)?.roomId ?? null) !==
            params.roomId
        )
          return false;
        const mins = at.getHours() * 60 + at.getMinutes();
        return mins >= m && mins < m + 30;
      }).length;
      slots.push({ slot, count, max, full: count >= max });
    }
    return slots;
  }

  // ══════════════════════════════════════════════════════════════════
  // 旧 5 子资源
  // ══════════════════════════════════════════════════════════════════
  async rules(): Promise<AppointmentRuleDto[]> {
    try {
      const rows = (await (this.prisma as any).appointmentRule.findMany({
        where: { tenantId: currentTenantId() },
        orderBy: { deviceName: "asc" },
      })) as any[];
      if (rows.length > 0) return rows.map((r) => this.mapRule(r, "db"));
    } catch (err) {
      this.logger.warn(
        `[Appointments] rules DB query failed, fallback to default rules: ${(err as Error).message}`,
      );
    }
    try {
      const devices = await this.prisma.device.findMany({
        where: { tenantId: currentTenantId() },
        orderBy: { name: "asc" },
      });
      if (devices.length > 0) {
        return devices.map((d) => ({
          deviceId: d.id,
          deviceName: d.name,
          modality: d.modality,
          maxDailyAppointments:
            d.modality === "MR" ? 40 : d.modality === "CT" ? 60 : 80,
          maxPerTimeSlot: DEFAULT_DEVICE_RULES[d.modality]?.maxPerSlot ?? 4,
          minAdvanceDays: 0,
          maxAdvanceDays: 30,
          noShowPenalty: 3,
          enabled:
            d.state !== "MAINTENANCE" &&
            d.state !== "BROKEN" &&
            d.state !== "OFFLINE",
          openTime: DEFAULT_DEVICE_RULES[d.modality]?.openTime ?? "08:00",
          closeTime: DEFAULT_DEVICE_RULES[d.modality]?.closeTime ?? "18:00",
          source: "default" as const,
        }));
      }
    } catch (err) {
      this.logger.warn(
        `[Appointments] device DB query failed, fallback to default rules: ${(err as Error).message}`,
      );
    }
    return this.defaultRules();
  }

  private defaultRules(): AppointmentRuleDto[] {
    return [
      {
        deviceId: "DEV-CT-01",
        deviceName: "CT-1（GE Revolution CT）",
        modality: "CT",
        maxDailyAppointments: 60,
        maxPerTimeSlot: 4,
        minAdvanceDays: 0,
        maxAdvanceDays: 30,
        noShowPenalty: 3,
        enabled: true,
        openTime: "07:30",
        closeTime: "20:00",
        source: "default",
      },
      {
        deviceId: "DEV-MR-01",
        deviceName: "MR-1（西门子MAGNETOM Vida）",
        modality: "MR",
        maxDailyAppointments: 40,
        maxPerTimeSlot: 3,
        minAdvanceDays: 1,
        maxAdvanceDays: 30,
        noShowPenalty: 3,
        enabled: true,
        openTime: "08:00",
        closeTime: "18:00",
        source: "default",
      },
      {
        deviceId: "DEV-DR-01",
        deviceName: "DR-1（飞利浦DigitalDiagnost）",
        modality: "DR",
        maxDailyAppointments: 80,
        maxPerTimeSlot: 5,
        minAdvanceDays: 0,
        maxAdvanceDays: 14,
        noShowPenalty: 2,
        enabled: true,
        openTime: "07:00",
        closeTime: "21:00",
        source: "default",
      },
    ];
  }

  private mapRule(r: any, source: "db" | "default"): AppointmentRuleDto {
    return {
      id: r.id,
      deviceId: r.deviceId,
      deviceName: r.deviceName,
      modality: r.modality,
      maxDailyAppointments: r.maxDailyAppointments,
      maxPerTimeSlot: r.maxPerTimeSlot,
      minAdvanceDays: r.minAdvanceDays,
      maxAdvanceDays: r.maxAdvanceDays,
      noShowPenalty: r.noShowPenalty,
      enabled: r.enabled,
      openTime: r.openTime,
      closeTime: r.closeTime,
      source,
    };
  }

  async createRule(dto: AppointmentRuleDto): Promise<AppointmentRuleDto> {
    const tenantId = currentTenantId();
    const model = (this.prisma as any).appointmentRule;
    if (!model?.create) throw new ConflictException("预约规则存储不可用");
    const existing = await model.findFirst({
      where: { tenantId, deviceId: dto.deviceId },
    });
    if (existing)
      throw new ConflictException(`设备 ${dto.deviceId} 的预约规则已存在`);
    const row = await model.create({
      data: {
        tenantId,
        deviceId: dto.deviceId,
        deviceName: dto.deviceName ?? "",
        modality: dto.modality,
        maxDailyAppointments: dto.maxDailyAppointments ?? 60,
        maxPerTimeSlot:
          dto.maxPerTimeSlot ??
          DEFAULT_DEVICE_RULES[dto.modality]?.maxPerSlot ??
          4,
        minAdvanceDays: dto.minAdvanceDays ?? 0,
        maxAdvanceDays: dto.maxAdvanceDays ?? 30,
        noShowPenalty: dto.noShowPenalty ?? 3,
        enabled: dto.enabled ?? true,
        openTime:
          dto.openTime ??
          DEFAULT_DEVICE_RULES[dto.modality]?.openTime ??
          "08:00",
        closeTime:
          dto.closeTime ??
          DEFAULT_DEVICE_RULES[dto.modality]?.closeTime ??
          "18:00",
      },
    });
    return this.mapRule(row, "db");
  }

  async updateRule(
    id: string,
    dto: Partial<AppointmentRuleDto>,
  ): Promise<AppointmentRuleDto> {
    const tenantId = currentTenantId();
    const model = (this.prisma as any).appointmentRule;
    if (!model?.update)
      throw new NotFoundException(`AppointmentRule ${id} not found`);
    const existing = await model.findFirst({ where: { id, tenantId } });
    if (!existing)
      throw new NotFoundException(`AppointmentRule ${id} not found`);
    const data: Record<string, unknown> = {};
    for (const key of [
      "deviceId",
      "deviceName",
      "modality",
      "maxDailyAppointments",
      "maxPerTimeSlot",
      "minAdvanceDays",
      "maxAdvanceDays",
      "noShowPenalty",
      "enabled",
      "openTime",
      "closeTime",
    ] as const) {
      const value = (dto as Record<string, unknown>)[key];
      if (value !== undefined) data[key] = value;
    }
    const row = await model.update({ where: { id, tenantId }, data });
    return this.mapRule(row, "db");
  }

  async deleteRule(id: string): Promise<{ ok: boolean; id: string }> {
    const tenantId = currentTenantId();
    const model = (this.prisma as any).appointmentRule;
    if (!model?.deleteMany)
      throw new NotFoundException(`AppointmentRule ${id} not found`);
    const result = await model.deleteMany({ where: { id, tenantId } });
    if (!result?.count)
      throw new NotFoundException(`AppointmentRule ${id} not found`);
    return { ok: true, id };
  }

  /** 等候名单: 待确认预约 (SCHEDULED) + [W5] 托管队列 (WAITING), 按优先级+序号排序 */
  async waitlist(): Promise<Array<Record<string, any>>> {
    let dbItems: Array<Record<string, any>> = [];
    try {
      const items = await this.prisma.appointment.findMany({
        where: { tenantId: currentTenantId(), state: "SCHEDULED" },
        orderBy: { scheduledAt: "asc" },
        take: 50,
        include: { patient: true },
      });
      dbItems = items.map((a) => ({
        id: a.id,
        patientName: a.patientName,
        phone: a.patient?.phone ?? "",
        examItemName: a.bodyPart ? `${a.modality} ${a.bodyPart}` : a.modality,
        modality: a.modality,
        preferredDate: a.scheduledAt.toISOString().slice(0, 10),
        preferredTime: `${String(a.scheduledAt.getHours()).padStart(2, "0")}:${String(a.scheduledAt.getMinutes()).padStart(2, "0")}`,
        priority:
          a.priority === "STAT"
            ? "critical"
            : a.priority === "URGENT"
              ? "urgent"
              : "normal",
        addedAt: a.createdAt.toISOString().slice(0, 16).replace("T", " "),
        notified: false,
      }));
    } catch (err) {
      this.logger.warn(
        `[Appointments] waitlist DB query failed, return managed only: ${(err as Error).message}`,
      );
    }
    const managed: Array<Record<string, any>> = this.waitlistQueue
      .filter((w) => w.status === "WAITING")
      .map((w) => ({ ...w }) as Record<string, any>);
    return [...dbItems, ...managed];
  }

  /** [W5] 加入等候队列 */
  addWaitlist(dto: WaitlistEntryDto): Record<string, any> {
    const seq = ++this.waitlistSeqCounter;
    const entry = {
      id: `WL-${String(seq).padStart(3, "0")}`,
      patientName: dto.patientName,
      patientId: dto.patientId ?? "",
      phone: dto.phone ?? "",
      modality: dto.modality,
      bodyPart: dto.bodyPart ?? "",
      examItemName:
        dto.examItemName ?? `${dto.modality} ${dto.bodyPart ?? ""}`.trim(),
      priority: dto.priority ?? "normal",
      preferredDate: dto.preferredDate ?? "",
      preferredTime: dto.preferredTime ?? "",
      seq,
      notified: false,
      status: "WAITING",
      addedAt: this.now().toISOString().slice(0, 16).replace("T", " "),
    };
    this.waitlistQueue.push(entry);
    return { ...entry };
  }

  /** [W5] 下一个可分配 (优先级 critical > urgent > normal, 同优先级按 seq) */
  nextWaitlist(): Record<string, any> | null {
    const weight: Record<string, number> = {
      critical: 0,
      urgent: 1,
      normal: 2,
    };
    const waiting = this.waitlistQueue.filter((w) => w.status === "WAITING");
    if (waiting.length === 0) return null;
    waiting.sort(
      (a, b) =>
        (weight[a.priority] ?? 9) - (weight[b.priority] ?? 9) || a.seq - b.seq,
    );
    return { ...waiting[0] };
  }

  /** [W5] 分配等候患者到预约/时段 */
  assignWaitlist(
    id: string,
    payload?: {
      appointmentId?: string;
      deviceId?: string;
      startAt?: string | Date;
    },
  ): Record<string, any> {
    const entry = this.waitlistQueue.find((w) => w.id === id);
    if (!entry) throw new NotFoundException(`Waitlist ${id} not found`);
    entry.status = "ASSIGNED";
    entry.assignedAt = this.now().toISOString();
    entry.appointmentId = payload?.appointmentId ?? null;
    entry.deviceId = payload?.deviceId ?? null;
    return { ...entry };
  }

  /** 提醒记录 (内存 seed, 兼容旧端点) */
  reminders() {
    return seedReminders;
  }

  /** [W5] 提醒计划列表 (DB 优先) */
  async listReminderPlans(): Promise<Array<Record<string, any>>> {
    try {
      const rows = await (this.prisma as any).appointmentReminderPlan.findMany({
        where: { tenantId: currentTenantId() },
        orderBy: { scheduledAt: "asc" },
      });
      return (rows as any[]).map((r) => this.mapReminderPlan(r));
    } catch {
      return this.reminderPlans.map((p) => ({ ...p }));
    }
  }

  /** [W5] 创建提醒计划 (按渠道套用模板, DB 持久化) */
  async createReminderPlan(dto: ReminderPlanDto): Promise<Record<string, any>> {
    const channel = dto.channel;
    const template =
      dto.template ?? REMINDER_TEMPLATES[channel] ?? REMINDER_TEMPLATES.SMS;
    const scheduledAt = new Date(dto.scheduledAt);
    try {
      const row = await (this.prisma as any).appointmentReminderPlan.create({
        data: {
          tenantId: currentTenantId(),
          appointmentId: dto.appointmentId ?? null,
          patientName: dto.patientName,
          phone: dto.phone ?? "",
          channel,
          scheduledAt,
          status: "PENDING",
          template,
          message: template,
        },
      });
      return this.mapReminderPlan(row);
    } catch {
      const plan = {
        id: `RP-${String(++this.reminderSeq).padStart(3, "0")}`,
        appointmentId: dto.appointmentId ?? null,
        patientName: dto.patientName,
        phone: dto.phone ?? "",
        channel,
        scheduledAt: scheduledAt.toISOString(),
        status: "PENDING",
        template,
        message: template,
        sentAt: null as string | null,
        failureReason: null as string | null,
        createdAt: this.now().toISOString(),
      };
      this.reminderPlans.push(plan);
      return { ...plan };
    }
  }

  /** [W5] 手动触发单个提醒 (真实网关发送; 无网关 → FAILED, 不得置 SENT) */
  async fireReminderPlan(id: string): Promise<Record<string, any>> {
    const tenantId = currentTenantId();
    let plan: any = null;
    try {
      plan = await (this.prisma as any).appointmentReminderPlan.findFirst({
        where: { id, tenantId },
      });
    } catch {
      plan = null;
    }
    if (!plan) plan = this.reminderPlans.find((p) => p.id === id) ?? null;
    if (!plan) throw new NotFoundException(`ReminderPlan ${id} not found`);
    if (String(plan.status) === "SENT") return this.mapReminderPlan(plan);
    const rendered = String(plan.template ?? "")
      .replace(/{{patient}}/g, String(plan.patientName))
      .replace(/{{exam}}/g, String(plan.exam ?? "影像检查"))
      .replace(/{{time}}/g, String(plan.scheduledAt))
      .replace(/{{room}}/g, String(plan.room ?? "放射科"))
      .replace(/{{prep}}/g, String(plan.prepInstruction ?? "按预约须知准备"));
    const delivery = await this.deliverReminder(
      String(plan.channel),
      String(plan.phone ?? ""),
      rendered,
    );
    const sentAt = delivery.ok ? this.now() : null;
    const patch = {
      message: rendered,
      status: delivery.ok ? "SENT" : "FAILED",
      sentAt,
      failureReason: delivery.ok
        ? null
        : (delivery.reason ?? "DELIVERY_FAILED"),
    };
    try {
      const row = await (this.prisma as any).appointmentReminderPlan.update({
        where: { id, tenantId },
        data: patch,
      });
      return this.mapReminderPlan(row);
    } catch {
      const mem = this.reminderPlans.find((p) => p.id === id);
      if (mem)
        Object.assign(mem, patch, { sentAt: sentAt?.toISOString() ?? null });
      return {
        ...plan,
        ...patch,
        sentAt: sentAt?.toISOString() ?? null,
      };
    }
  }

  private reminderGatewayConfigured(channel: string): boolean {
    if (channel === "WECHAT")
      return Boolean(
        process.env["WECHAT_GATEWAY_URL"] || process.env["WECHAT_APP_ID"],
      );
    if (channel === "PHONE") return Boolean(process.env["VOICE_GATEWAY_URL"]);
    return Boolean(process.env["SMS_GATEWAY_URL"]);
  }

  private async deliverReminder(
    channel: string,
    recipient: string,
    message: string,
  ): Promise<{ ok: boolean; reason?: string }> {
    if (!this.reminderGatewayConfigured(channel))
      return { ok: false, reason: "NO_GATEWAY_CONFIGURED" };
    if (!this.notificationChannel)
      return { ok: false, reason: "NO_NOTIFICATION_SERVICE" };
    try {
      const mapped =
        channel === "WECHAT"
          ? "WECHAT_TEMPLATE"
          : channel === "PHONE"
            ? "VOICE"
            : "SMS";
      const log = this.notificationChannel.send({
        templateCode: "APPOINTMENT_REMINDER",
        channel: mapped,
        recipient,
        variables: { message },
      });
      if (log.status === "SENT") return { ok: true };
      return { ok: false, reason: log.lastError ?? "DELIVERY_FAILED" };
    } catch (err) {
      return { ok: false, reason: (err as Error).message };
    }
  }

  /** [W5] 扫描到期提醒并发送 (cron 与手动端点共用) */
  async fireDueReminders(
    at: Date = this.now(),
  ): Promise<Array<Record<string, any>>> {
    let due: any[] = [];
    try {
      due = await (this.prisma as any).appointmentReminderPlan.findMany({
        where: {
          tenantId: currentTenantId(),
          status: "PENDING",
          scheduledAt: { lte: at },
        },
      });
    } catch {
      due = this.reminderPlans.filter(
        (p) =>
          p.status === "PENDING" &&
          new Date(p.scheduledAt).getTime() <= at.getTime(),
      );
    }
    const fired: Array<Record<string, any>> = [];
    for (const p of due) fired.push(await this.fireReminderPlan(String(p.id)));
    return fired;
  }

  /** [W5] Cron: 每 5 分钟扫描待发提醒 */
  @Cron(CronExpression.EVERY_5_MINUTES)
  async reminderTick(): Promise<void> {
    try {
      const fired = await this.fireDueReminders();
      if (fired.length > 0)
        this.logger.log(`[Reminder] fired ${fired.length} due reminders`);
    } catch (err) {
      this.logger.error(`[Reminder] tick failed: ${(err as Error).message}`);
    }
  }

  private mapReminderPlan(p: any): Record<string, any> {
    return {
      id: p.id,
      appointmentId: p.appointmentId ?? null,
      patientName: p.patientName,
      phone: p.phone ?? "",
      channel: p.channel,
      scheduledAt: this.toIsoString(p.scheduledAt),
      status: p.status,
      template: p.template ?? "",
      message: p.message ?? "",
      sentAt: p.sentAt ? this.toIsoString(p.sentAt) : null,
      failureReason: p.failureReason ?? null,
      createdAt: this.toIsoString(p.createdAt),
    };
  }

  private toIsoString(value: any): string {
    if (!value) return "";
    const d = value instanceof Date ? value : new Date(value);
    return Number.isNaN(d.getTime()) ? String(value) : d.toISOString();
  }

  private formatDateTime(value: any): string {
    if (!value) return "";
    const d = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  /** [W5] 提醒模板清单 */
  reminderTemplates(): Array<{ channel: ReminderChannel; template: string }> {
    return (Object.keys(REMINDER_TEMPLATES) as ReminderChannel[]).map(
      (channel) => ({ channel, template: REMINDER_TEMPLATES[channel] }),
    );
  }

  /** 改期记录 (DB 优先; 仅显式 source:'seed' 且 DB 为空时回退 seed) */
  async reschedules(opts?: {
    source?: string;
  }): Promise<Array<Record<string, any>>> {
    let rows: Array<Record<string, any>> = [];
    try {
      const tenantId = currentTenantId();
      const items = (await this.prisma.appointment.findMany({
        where: { tenantId, rescheduledFromId: { not: null } },
        orderBy: { createdAt: "desc" },
        take: 200,
        include: { patient: true },
      })) as any[];
      for (const a of items) {
        let original: any = null;
        if (a.rescheduledFromId) {
          original = await this.prisma.appointment.findFirst({
            where: { id: a.rescheduledFromId, tenantId },
          });
        }
        rows.push({
          id: a.id,
          appointmentId: a.id,
          patientName: a.patientName,
          phone: a.patient?.phone ?? "",
          examType: a.bodyPart ? `${a.modality} ${a.bodyPart}` : a.modality,
          originalDate: this.toIsoString(
            original?.scheduledAt ?? a.scheduledAt,
          ).slice(0, 10),
          originalTime: this.toIsoString(
            original?.scheduledAt ?? a.scheduledAt,
          ).slice(11, 16),
          newDate: this.toIsoString(a.scheduledAt).slice(0, 10),
          newTime: this.toIsoString(a.scheduledAt).slice(11, 16),
          reason: "reschedule",
          operateTime: this.formatDateTime(a.createdAt),
        });
      }
    } catch {
      rows = [];
    }
    if (rows.length > 0) return rows;
    return opts?.source === "seed" ? seedReschedules : [];
  }

  /** [W5] 改期历史 (别名, 结构化) */
  async rescheduleHistory(opts?: {
    source?: string;
  }): Promise<Array<Record<string, any>>> {
    return this.reschedules(opts);
  }

  /** 取消记录 (DB 优先; 仅显式 source:'seed' 且 DB 为空时回退 seed) */
  async cancellations(opts?: {
    source?: string;
  }): Promise<Array<Record<string, any>>> {
    let rows: Array<Record<string, any>> = [];
    try {
      const tenantId = currentTenantId();
      const items = (await this.prisma.appointment.findMany({
        where: { tenantId, state: "CANCELLED", cancelledAt: { not: null } },
        orderBy: { cancelledAt: "desc" },
        take: 200,
        include: { patient: true },
      })) as any[];
      let rebookedIds = new Set<string>();
      try {
        const rebooked = (await this.prisma.appointment.findMany({
          where: { tenantId, rescheduledFromId: { not: null } },
          select: { rescheduledFromId: true },
        })) as any[];
        rebookedIds = new Set(
          rebooked
            .map((r) => r.rescheduledFromId)
            .filter((v): v is string => Boolean(v)),
        );
      } catch {
        rebookedIds = new Set();
      }
      rows = items.map((a) => ({
        id: a.id,
        appointmentId: a.id,
        patientName: a.patientName,
        phone: a.patient?.phone ?? "",
        examType: a.bodyPart ? `${a.modality} ${a.bodyPart}` : a.modality,
        cancelTime: this.formatDateTime(a.cancelledAt),
        reason: a.cancelReason ?? "",
        rebooked: rebookedIds.has(a.id) ? "是" : "否",
      }));
    } catch {
      rows = [];
    }
    if (rows.length > 0) return rows;
    return opts?.source === "seed" ? seedCancellations : [];
  }

  // ══════════════════════════════════════════════════════════════════
  // [W5] 失约引擎 (No-show)
  // ══════════════════════════════════════════════════════════════════
  /** 扫描超时未到检的预约, 标记 NO_SHOW (元数据落库 + Exam 联动) */
  async runNoShowScan(
    thresholdMin = 30,
    actorId?: string,
  ): Promise<{ scanned: number; marked: string[] }> {
    const cutoff = new Date(this.now().getTime() - thresholdMin * 60 * 1000);
    const tenantId = currentTenantId();
    let rows: any[] = [];
    try {
      rows = (await this.prisma.appointment.findMany({
        where: { tenantId },
      })) as any[];
    } catch (err) {
      this.logger.warn(
        `[Appointments] no-show scan DB query failed: ${(err as Error).message}`,
      );
    }
    const marked: string[] = [];
    for (const a of rows) {
      if (
        !["CHECKED_IN", "SCHEDULED", "CONFIRMED", "REGISTERED"].includes(
          a.state,
        )
      )
        continue;
      const at =
        a.scheduledAt instanceof Date ? a.scheduledAt : new Date(a.scheduledAt);
      if (at.getTime() > cutoff.getTime()) continue;
      try {
        this.assertAppointmentTransition(a.state, "NO_SHOW", a.id);
        await this.prisma.$transaction(async (tx) => {
          await tx.appointment.update({
            where: { id: a.id, tenantId },
            data: {
              state: "NO_SHOW",
              noShowAt: this.now(),
              noShowFromState: a.state,
            },
          });
          await this.cancelExamIfNotStarted(tx, a, tenantId);
        });
        this.pushAudit(a.id, "NO_SHOW", actorId ?? null, { thresholdMin });
        marked.push(a.id);
      } catch (err) {
        this.logger.warn(
          `[NoShow] mark ${a.id} failed: ${(err as Error).message}`,
        );
      }
    }
    return { scanned: rows.length, marked };
  }

  /** [W5] 失约 Cron (每 10 分钟) */
  @Cron(CronExpression.EVERY_10_MINUTES)
  async noShowTick(): Promise<void> {
    try {
      const res = await this.runNoShowScan();
      if (res.marked.length > 0)
        this.logger.log(`[NoShow] marked ${res.marked.length} appointments`);
    } catch (err) {
      this.logger.error(`[NoShow] tick failed: ${(err as Error).message}`);
    }
  }

  async listNoShow(): Promise<Array<Record<string, any>>> {
    try {
      const rows = (await this.prisma.appointment.findMany({
        where: { tenantId: currentTenantId(), noShowAt: { not: null } },
        orderBy: { noShowAt: "desc" },
        take: 200,
      })) as any[];
      return rows.map((a) => ({
        id: `NS-${a.id}`,
        appointmentId: a.id,
        patientName: a.patientName,
        modality: a.modality,
        scheduledAt: this.toIsoString(a.scheduledAt),
        thresholdMin: 0,
        markedAt: this.toIsoString(a.noShowAt),
        status: "NO_SHOW",
      }));
    } catch {
      return this.noShowRecords.map((r) => ({ ...r }));
    }
  }

  /** 手工标记失约: 与扫描路径一致写 Appointment.state = NO_SHOW */
  async markNoShow(
    id: string,
    thresholdMin = 0,
    actorId?: string,
  ): Promise<Record<string, any>> {
    const tenantId = currentTenantId();
    let current: any = null;
    try {
      current = await this.prisma.appointment.findFirst({
        where: { id, tenantId },
      });
    } catch {
      current = null;
    }
    if (!current) throw new NotFoundException(`Appointment ${id} not found`);
    this.assertAppointmentTransition(current.state, "NO_SHOW", id);
    const now = this.now();
    let updated: any = current;
    try {
      updated = await this.prisma.$transaction(async (tx) => {
        const row = await tx.appointment.update({
          where: { id, tenantId },
          data: {
            state: "NO_SHOW",
            noShowAt: now,
            noShowFromState: current.state,
          },
        });
        await this.cancelExamIfNotStarted(tx, current, tenantId);
        return row;
      });
    } catch (err) {
      this.logger.warn(
        `[NoShow] manual mark ${id} DB failed: ${(err as Error).message}`,
      );
    }
    const record = {
      id: `NS-${id}`,
      appointmentId: id,
      patientName: updated.patientName,
      modality: updated.modality,
      scheduledAt: this.toIsoString(updated.scheduledAt),
      thresholdMin,
      markedAt: now.toISOString(),
      status: "NO_SHOW",
    };
    this.pushAudit(id, "NO_SHOW_MANUAL", actorId ?? null, { thresholdMin });
    return record;
  }

  /** 恢复失约: 从 DB 读取标记前状态并回写 (Exam 同步恢复) */
  async restoreNoShow(
    id: string,
    actorId?: string,
  ): Promise<Record<string, any>> {
    const tenantId = currentTenantId();
    let current: any = null;
    try {
      current = await this.prisma.appointment.findFirst({
        where: { id, tenantId },
      });
    } catch {
      current = null;
    }
    if (!current?.noShowAt) {
      const idx = this.noShowRecords.findIndex((r) => r.appointmentId === id);
      if (idx < 0)
        throw new NotFoundException(`No-show record for ${id} not found`);
      const [rec] = this.noShowRecords.splice(idx, 1);
      return { ...rec, status: "RESTORED" };
    }
    const restoreState = String(
      current.noShowFromState ?? "SCHEDULED",
    ) as AppointmentState;
    if (!(APPOINTMENT_TRANSITIONS[restoreState] ?? []).includes("NO_SHOW"))
      throw new BadRequestException(
        `RESTORE_INVALID: ${restoreState} 不是 NO_SHOW 的合法前态`,
      );
    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.appointment.update({
        where: { id, tenantId },
        data: {
          state: restoreState,
          noShowAt: null,
          noShowFromState: null,
        },
      });
      if (current.examId && tx.exam?.findFirst && tx.exam?.update) {
        const exam = await tx.exam.findFirst({
          where: { id: current.examId, tenantId },
        });
        if (exam && exam.state === "CANCELLED" && !exam.startedAt) {
          await tx.exam.update({
            where: { id: exam.id, tenantId },
            data: { state: "SCHEDULED" },
          });
        }
      }
      return row;
    });
    this.pushAudit(id, "NO_SHOW_RESTORE", actorId ?? null, { restoreState });
    return {
      id: `NS-${id}`,
      appointmentId: id,
      patientName: updated.patientName,
      modality: updated.modality,
      scheduledAt: this.toIsoString(updated.scheduledAt),
      thresholdMin: 0,
      markedAt: this.toIsoString(current.noShowAt),
      status: "RESTORED",
    };
  }

  // ══════════════════════════════════════════════════════════════════
  // [W5] 急诊绿色通道
  // ══════════════════════════════════════════════════════════════════
  /**
   * 绿色通道: 为急诊 STAT 预约保留下一个可用时段 (同设备无冲突的最近 30min 槽)
   * 返回保留记录 (不落库, 供前端向导立即创建)。
   */
  async greenChannel(dto: {
    patientName: string;
    patientId?: string;
    modality: string;
    bodyPart?: string;
    deviceId: string;
    deviceName?: string;
    roomId?: string;
    technicianId?: string;
    createdById?: string;
    startAt?: string | Date;
  }): Promise<Record<string, any>> {
    const base = dto.startAt ? new Date(dto.startAt) : this.now();
    let reservedAt: Date | null = null;
    for (let i = 0; i < 8 && !reservedAt; i += 1) {
      const candidate = new Date(base.getTime() + i * 30 * 60 * 1000);
      const conflicts = await this.detectConflicts({
        deviceId: dto.deviceId,
        roomId: dto.roomId,
        technicianId: dto.technicianId,
        patientId: dto.patientId,
        modality: dto.modality,
        startAt: candidate,
        endAt: new Date(candidate.getTime() + 30 * 60 * 1000),
      });
      if (!conflictEngine.hasBlockingConflict(conflicts))
        reservedAt = candidate;
    }
    if (!reservedAt)
      throw new ConflictException("绿色通道: 未来 4 小时内无可用时段");
    const reservation = {
      id: `GC-${Date.now()}`,
      patientName: dto.patientName,
      patientId: dto.patientId ?? "",
      modality: dto.modality,
      bodyPart: dto.bodyPart ?? "",
      deviceId: dto.deviceId,
      deviceName: dto.deviceName ?? "",
      roomId: dto.roomId ?? null,
      technicianId: dto.technicianId ?? null,
      reservedStartAt: reservedAt.toISOString(),
      reservedEndAt: new Date(
        reservedAt.getTime() + 30 * 60 * 1000,
      ).toISOString(),
      priority: "STAT",
      greenChannel: true,
      createdById: dto.createdById ?? null,
      createdAt: this.now().toISOString(),
    };
    this.greenChannelReservations.push(reservation);
    return { ...reservation };
  }

  listGreenChannel(): Array<Record<string, any>> {
    return this.greenChannelReservations.map((r) => ({ ...r }));
  }

  // ══════════════════════════════════════════════════════════════════
  // [W5] 编号策略 / 审计
  // ══════════════════════════════════════════════════════════════════
  /** 生成下一个检查号 (DB 号池, 并发安全) */
  async nextAccession(
    modality: string,
    opts?: { year?: number },
  ): Promise<string> {
    return this.accession.next(modality, {
      year: opts?.year,
      tenantId: currentTenantId(),
      counter: this.accessionCounter(this.prisma),
    });
  }

  private accessionCounter(client: any): AccessionCounter | undefined {
    if (
      !client ||
      typeof client.$queryRaw !== "function" ||
      typeof client.$executeRaw !== "function"
    )
      return undefined;
    return (input) => this.incrementAccessionSeq(client, input);
  }

  private async incrementAccessionSeq(
    client: any,
    input: AccessionCounterInput,
  ): Promise<number> {
    const lockKey = `accession:${input.modality}:${input.year}`;
    const run = async (db: any): Promise<number> => {
      await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;
      const rows = await db.$queryRaw`
        INSERT INTO "accession_counters" ("tenant_id", "modality", "year", "last_seq", "updated_at")
        VALUES (${input.tenantId}, ${input.modality}, ${input.year},
          COALESCE((SELECT MAX("last_seq") FROM "accession_counters" WHERE "modality" = ${input.modality} AND "year" = ${input.year}), 0) + 1,
          CURRENT_TIMESTAMP)
        ON CONFLICT ("tenant_id", "modality", "year")
        DO UPDATE SET
          "last_seq" = GREATEST(
            "accession_counters"."last_seq" + 1,
            COALESCE((SELECT MAX("last_seq") FROM "accession_counters" WHERE "modality" = ${input.modality} AND "year" = ${input.year}), 0) + 1
          ),
          "updated_at" = CURRENT_TIMESTAMP
        RETURNING "last_seq"`;
      return Number((rows as any[])?.[0]?.last_seq ?? 0);
    };
    if (typeof client.$transaction === "function")
      return client.$transaction(run);
    return run(client);
  }

  /** 解析检查号 */
  parseAccession(accession: string) {
    return this.accession.parse(accession);
  }

  appointmentAudit(appointmentId?: string): Array<Record<string, any>> {
    const list = appointmentId
      ? this.auditLog.filter((e) => e.appointmentId === appointmentId)
      : this.auditLog;
    return list.map((e) => ({ ...e }));
  }

  private pushAudit(
    appointmentId: string,
    action: string,
    actorId: string | null,
    detail: Record<string, unknown>,
  ): void {
    this.auditLog.push({
      id: `AA-${String(++this.auditSeq).padStart(4, "0")}`,
      appointmentId,
      action,
      actorId,
      detail,
      at: this.now().toISOString(),
    });
  }

  /** 合并增强字段到预约对象 (DB 字段优先) */
  private decorate<T extends Record<string, any>>(a: T): T {
    const ext = this.extended.get(a.id);
    if (!ext) return a;
    return { ...ext, ...a };
  }
}

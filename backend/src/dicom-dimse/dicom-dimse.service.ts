import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  Optional,
  Inject,
  type OnModuleInit,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import * as crypto from "node:crypto";
import { PrismaService } from "../prisma/prisma.service";
import { STORAGE_DRIVER } from "../common/storage/storage.module";
import { LocalStorageDriver } from "../common/storage/local-storage.driver";
import { S3StorageDriver } from "../common/storage/s3-storage.driver";
import type { StorageDriver } from "../common/storage/storage.interface";
import { currentTenantId } from "../common/tenant/tenant-utils";
import {
  EXAM_TRANSITIONS,
  assertTimeoutVerified,
  type WorklistState,
} from "../modules/worklist/worklist.service";
import type { CFindMwlDto } from "./dto";
import { MwlService } from "./mwl.service";
import type { WorklistItemState } from "./mwl.service";
import {
  DimseAssociation,
  DIMSE_STATUS,
  EXPLICIT_VR_LE,
  IMPLICIT_VR_LE,
  STORAGE_COMMITMENT_PUSH_SOP_CLASS,
  STUDY_ROOT_MOVE_SOP_CLASS,
  VERIFICATION_SOP_CLASS,
  buildCEchoRq,
  buildCMoveRq,
  buildCStoreRq,
  buildMoveIdentifier,
  buildNActionRq,
  buildStorageCommitmentDataset,
  extractDatasetFromPart10,
  parseStorageCommitmentEventReport,
  readUsField,
} from "./dimse-pdu";

/** [G005 v3.0.6.11-86 Wave 4B (G-03)] DICOM TLS 配置 (内存 + seed 回退, 对标 HL7 MLLP TLS) */
export interface DicomTlsConfig {
  enabled: boolean;
  certificate?: string;
  caCert?: string;
  port?: number;
  verifyPeer?: boolean;
}

/** [G005 v3.0.6.11-86 Wave 4B (G-05)] MPPS 进度记录 */
export interface MppsRecord {
  studyUid: string;
  status: "IN_PROGRESS" | "COMPLETED" | "DISCONTINUED";
  patientName?: string;
  patientId?: string;
  modality?: string;
  startedAt?: string;
  completedAt?: string;
  performedSteps: Array<{
    code?: string;
    description?: string;
    startTime?: string;
    endTime?: string;
  }>;
  updatedAt: string;
  source: "mpps" | "exam";
  // [G005 W7-Exec] MPPS ↔ accession 关联 (N-CREATE/N-SET 携带)
  accessionNumber?: string;
  requestedProcedureId?: string;
  examId?: string;
}

/** [G005 v3.0.6.11-90 Wave 4A (PACS P0-1)] DICOM C-STORE 传输任务记录
 * [G005 v3.0.6.11-96 Wave 2B (D)] 新增 examId/accessionNumber (worklist 联动: 反查检查或前端传入) */
export interface TransferRecord {
  id: string;
  studyUid: string;
  targetAe: string;
  status: "queued" | "sending" | "paused" | "failed" | "completed" | "canceled";
  progress: number; // 0-100
  totalInstances: number;
  completedInstances: number;
  priority: "HIGH" | "NORMAL" | "LOW";
  createdAt: string;
  updatedAt: string;
  error?: string;
  source: "queue" | "seed";
  examId?: string;
  accessionNumber?: string;
  // [v3.0.6.13] 持久化重试: 尝试次数 + 下次重试时间 (指数退避)
  attempts?: number;
  nextRetryAt?: string;
}

/** [v3.0.6.17-3] Storage Commitment (N-ACTION / N-EVENT-REPORT) 持久化记录 */
export interface StorageCommitmentRecord {
  transactionUid: string;
  studyUids: string[];
  status: "PENDING" | "COMMITTED" | "FAILED" | "UNKNOWN";
  requestedAt: string;
  updatedAt: string;
  remoteAe?: string;
  source: "n-action" | "manual" | "seed";
  failureReason?: string;
  eventReportReceivedAt?: string;
  referencedCount?: number;
}

@Injectable()
export class DicomDimseService implements OnModuleInit {
  private readonly logger = new Logger(DicomDimseService.name);
  private readonly storageDir: string;
  private readonly storage: StorageDriver;
  private readonly supportedStorageSopClasses: Set<string>;
  // [G005 v3.0.6.11-86 Wave 4B (G-03)] TLS 配置 (内存 + 环境 seed 回退)
  private tlsConfig: DicomTlsConfig;
  // [G005 v3.0.6.11-86 Wave 4B (G-03)] 节点级 TLS 开关 (内存; key = AE Title / node id)
  private readonly nodeTls = new Map<string, boolean>();
  // [G005 v3.0.6.11-86 Wave 4B (G-05)] MPPS 记录 (内存)
  private readonly mppsRecords = new Map<string, MppsRecord>();
  // [G005 v3.0.6.11-90 Wave 4A (PACS P0-1)] DICOM C-STORE 传输队列 (内存; key = 任务 id)
  private readonly transfers = new Map<string, TransferRecord>();
  private transferSeq = 0;
  // [v3.0.6.17-3] Storage Commitment 事务 (内存缓存; AuditLog 持久化)
  private readonly storageCommitments = new Map<
    string,
    StorageCommitmentRecord
  >();

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    @Optional() @Inject(STORAGE_DRIVER) storageDriver?: StorageDriver,
    @Optional() private readonly mwl?: MwlService,
  ) {
    this.storageDir = this.config.get<string>("DICOM_STORAGE_DIR", "dicom");
    this.storage =
      storageDriver ?? new LocalStorageDriver({ root: this.storageDir });
    this.tlsConfig = {
      enabled: this.config.get<string>("DIMSE_TLS_ENABLED", "false") === "true",
      certificate: this.config.get<string>("DIMSE_TLS_CERT", ""),
      caCert: this.config.get<string>("DIMSE_TLS_CA_CERT", ""),
      port: Number(this.config.get<string>("DIMSE_TLS_PORT", "2762")) || 2762,
      verifyPeer:
        this.config.get<string>("DIMSE_TLS_VERIFY_PEER", "false") === "true",
    };
    const nodeTlsSeed = this.config.get<string>("DIMSE_NODE_TLS", "");
    for (const entry of nodeTlsSeed.split(";").filter(Boolean)) {
      const [ae, flag] = entry.split("=");
      if (ae && flag !== undefined)
        this.nodeTls.set(ae.trim(), flag.trim() === "true");
    }
    // [G005 v3.0.6.11-90 Wave 4A (PACS P0-1)] 传输队列 seed (DIMSE_TRANSFER_SEED 或默认样例)
    const transferSeed = this.config.get<string>("DIMSE_TRANSFER_SEED", "");
    const seedRaw = transferSeed
      ? transferSeed
          .split("|")
          .filter(Boolean)
          .map((part) => {
            const [studyUid, targetAe, status, progress] = part.split(",");
            return {
              studyUid,
              targetAe,
              status,
              progress: Number(progress) || 0,
            };
          })
      : [
          {
            studyUid: "1.2.840.114350.1.1.20260801.001",
            targetAe: "CT_SCANNER_01",
            status: "sending",
            progress: 42,
          },
          {
            studyUid: "1.2.840.114350.1.1.20260801.002",
            targetAe: "MR_SCANNER_02",
            status: "queued",
            progress: 0,
          },
          {
            studyUid: "1.2.840.114350.1.1.20260731.003",
            targetAe: "XA_LAB_01",
            status: "completed",
            progress: 100,
          },
          {
            studyUid: "1.2.840.114350.1.1.20260730.004",
            targetAe: "US_UNIT_01",
            status: "failed",
            progress: 35,
          },
        ];
    for (const seed of seedRaw) {
      if (!seed.studyUid || !seed.targetAe) continue;
      const now = new Date().toISOString();
      const id = `TR-${String(++this.transferSeq).padStart(4, "0")}`;
      this.transfers.set(id, {
        id,
        studyUid: seed.studyUid,
        targetAe: seed.targetAe,
        status: (seed.status ?? "queued") as TransferRecord["status"],
        progress: seed.progress,
        totalInstances: 12,
        completedInstances: Math.round((seed.progress / 100) * 12),
        priority: "NORMAL",
        createdAt: now,
        updatedAt: now,
        source: "seed",
        error:
          seed.status === "failed"
            ? "DICOM Association 超时 (seed 回退)"
            : undefined,
      });
    }
    this.supportedStorageSopClasses = new Set([
      "1.2.840.10008.5.1.4.1.1.1", // CR Image
      "1.2.840.10008.5.1.4.1.1.2", // CT Image
      "1.2.840.10008.5.1.4.1.1.4", // MR Image
      "1.2.840.10008.5.1.4.1.1.7", // Secondary Capture
      "1.2.840.10008.5.1.4.1.1.12.1", // XA Image
      "1.2.840.10008.5.1.4.1.1.12.2", // XRF Image
      "1.2.840.10008.5.1.4.1.1.13.1.3", // Breast Tomosynthesis
      "1.2.840.10008.5.1.4.1.1.481.2", // NM Image
      "1.2.840.10008.5.1.4.1.1.88.33", // Comprehensive SR
      "1.2.840.10008.5.1.4.1.1.88.22", // Enhanced SR
    ]);
  }

  async cEcho(params?: {
    affectedSopClassUid?: string;
    calledAeTitle?: string;
    callingAeTitle?: string;
    host?: string;
    port?: number;
  }): Promise<{
    statusCode: number;
    affectedSopClassUid: string;
    message: string;
    calledAeTitle?: string;
    callingAeTitle?: string;
    pingMs?: number;
  }> {
    const affectedSopClassUid =
      params?.affectedSopClassUid ?? VERIFICATION_SOP_CLASS;
    const callingAeTitle = params?.callingAeTitle ?? this.callingAeTitle();
    if (!params?.calledAeTitle) {
      return {
        statusCode: DIMSE_STATUS.SUCCESS,
        affectedSopClassUid,
        message: "C-ECHO-RSP: Success (local)",
        calledAeTitle: params?.calledAeTitle,
        callingAeTitle,
      };
    }
    const target = this.resolveAe(params.calledAeTitle);
    const host = params.host ?? target.host;
    const port = params.port ?? target.port;
    const started = Date.now();
    let association: DimseAssociation | undefined;
    try {
      association = await DimseAssociation.open({
        host,
        port,
        callingAe: callingAeTitle,
        calledAe: params.calledAeTitle,
        presentationContexts: [
          {
            id: 1,
            abstractSyntax: VERIFICATION_SOP_CLASS,
            transferSyntaxes: [IMPLICIT_VR_LE],
          },
        ],
        timeoutMs: this.dimseTimeoutMs(),
      });
      const contextId = association.acceptedContextId(VERIFICATION_SOP_CLASS);
      if (contextId === undefined)
        throw new Error("对端不接受 Verification SOP Class");
      await association.send(contextId, buildCEchoRq(1, affectedSopClassUid));
      const response = await association.readMessage(this.dimseTimeoutMs());
      await association.release();
      const ok = response.command.status === DIMSE_STATUS.SUCCESS;
      return {
        statusCode: response.command.status,
        affectedSopClassUid,
        message: ok
          ? "C-ECHO-RSP: Success"
          : `C-ECHO-RSP: 0x${response.command.status.toString(16).padStart(4, "0")}`,
        calledAeTitle: params.calledAeTitle,
        callingAeTitle,
        pingMs: Date.now() - started,
      };
    } catch (error) {
      association?.abort();
      this.logger.warn(
        `C-ECHO ${params.calledAeTitle} @ ${host}:${port} failed: ${(error as Error).message}`,
      );
      return {
        statusCode: DIMSE_STATUS.OUT_OF_RESOURCES,
        affectedSopClassUid,
        message: `C-ECHO 失败: ${(error as Error).message}`,
        calledAeTitle: params.calledAeTitle,
        callingAeTitle,
        pingMs: Date.now() - started,
      };
    }
  }

  private callingAeTitle(): string {
    return this.config.get<string>("DIMSE_CALLING_AE", "G005RIS_SCU");
  }

  private dimseTimeoutMs(): number {
    return Number(this.config.get<string>("DIMSE_TIMEOUT_MS", "5000")) || 5000;
  }

  async cStore(dto: {
    sopClassUid: string;
    sopInstanceUid: string;
    studyInstanceUid: string;
    seriesInstanceUid: string;
    modality: string;
    patientId?: string;
    patientName?: string;
    studyDate?: string;
    studyDescription?: string;
    seriesNumber?: number;
    instanceNumber?: number;
    transferSyntax?: string;
    pixelData?: string;
  }): Promise<{
    sopInstanceUid: string;
    storagePath: string;
    sizeBytes: number;
  }> {
    if (!this.supportedStorageSopClasses.has(dto.sopClassUid)) {
      throw new BadRequestException(
        `Unsupported SOP Class UID: ${dto.sopClassUid}`,
      );
    }
    const tsList = [
      "1.2.840.10008.1.2",
      "1.2.840.10008.1.2.1",
      "1.2.840.10008.1.2.4.50",
      "1.2.840.10008.1.2.4.51",
      "1.2.840.10008.1.2.4.57",
      "1.2.840.10008.1.2.4.70",
      "1.2.840.10008.1.2.4.80",
      "1.2.840.10008.1.2.4.81",
      "1.2.840.10008.1.2.4.90",
      "1.2.840.10008.1.2.4.91",
    ];
    const ts = dto.transferSyntax ?? "1.2.840.10008.1.2.1";
    if (!tsList.includes(ts)) {
      throw new BadRequestException(`Unsupported Transfer Syntax UID: ${ts}`);
    }
    const safeUid = (uid: string) => {
      if (!/^[A-Za-z0-9._-]+$/.test(uid)) {
        throw new BadRequestException(`Invalid UID: ${uid}`);
      }
      if (uid.includes("..")) {
        throw new BadRequestException(`Path traversal detected: ${uid}`);
      }
      return uid;
    };
    const objectKey = `${safeUid(dto.studyInstanceUid)}/${safeUid(dto.seriesInstanceUid)}/${safeUid(dto.sopInstanceUid)}.dcm`;
    const pixelBuf = dto.pixelData
      ? Buffer.from(dto.pixelData, "base64")
      : Buffer.alloc(128, 0);
    const dicomBuffer = this.buildPart10Buffer({
      sopClassUid: dto.sopClassUid,
      sopInstanceUid: dto.sopInstanceUid,
      studyInstanceUid: dto.studyInstanceUid,
      seriesInstanceUid: dto.seriesInstanceUid,
      transferSyntax: ts,
      pixelData: pixelBuf,
      patientId: dto.patientId,
      patientName: dto.patientName,
      studyDate: dto.studyDate,
      studyDescription: dto.studyDescription,
      seriesNumber: dto.seriesNumber,
      instanceNumber: dto.instanceNumber,
      modality: dto.modality,
    });
    await this.storage.put(objectKey, dicomBuffer, {
      contentType: "application/dicom",
    });
    const sizeBytes = dicomBuffer.length;

    const model = (this.prisma as any).dicomInstance;
    if (model?.create) {
      try {
        // [v3.0.6.21-3A] 按 StudyInstanceUID 关联 Exam (完成门禁与工作列表影像数)
        const examId = await this.resolveExamIdForStudy(dto.studyInstanceUid);
        await model.create({
          data: {
            tenantId: currentTenantId(),
            studyInstanceUid: dto.studyInstanceUid,
            seriesInstanceUid: dto.seriesInstanceUid,
            sopInstanceUid: dto.sopInstanceUid,
            sopClassUid: dto.sopClassUid,
            modality: dto.modality,
            sizeBytes,
            storagePath: objectKey,
            transferSyntax: ts,
            ...(examId ? { examId } : {}),
          },
        });
        if (examId && model.updateMany) {
          await model.updateMany({
            where: {
              tenantId: currentTenantId(),
              studyInstanceUid: dto.studyInstanceUid,
              examId: null,
            },
            data: { examId },
          });
        }
      } catch (e) {
        this.logger.error(
          `Failed to persist DICOM instance metadata: ${(e as Error).message}`,
          (e as Error).stack,
        );
      }
    }

    return {
      sopInstanceUid: dto.sopInstanceUid,
      storagePath: objectKey,
      sizeBytes,
    };
  }

  getSupportedStorageSopClasses(): string[] {
    return [...this.supportedStorageSopClasses];
  }

  supportsStorageSopClass(sopClassUid: string): boolean {
    return this.supportedStorageSopClasses.has(sopClassUid);
  }

  async cStoreIncoming(params: {
    sopClassUid: string;
    sopInstanceUid: string;
    studyInstanceUid: string;
    seriesInstanceUid: string;
    modality: string;
    transferSyntax: string;
    dataset: Buffer;
    patientId?: string;
    patientName?: string;
    accessionNumber?: string;
  }): Promise<{
    sopInstanceUid: string;
    storagePath: string;
    sizeBytes: number;
    examId: string | null;
  }> {
    if (!this.supportedStorageSopClasses.has(params.sopClassUid)) {
      throw new BadRequestException(
        `Unsupported SOP Class UID: ${params.sopClassUid}`,
      );
    }
    const safeUid = (uid: string) => {
      if (!/^[A-Za-z0-9._-]+$/.test(uid)) {
        throw new BadRequestException(`Invalid UID: ${uid}`);
      }
      if (uid.includes("..")) {
        throw new BadRequestException(`Path traversal detected: ${uid}`);
      }
      return uid;
    };
    const objectKey = `${safeUid(params.studyInstanceUid)}/${safeUid(params.seriesInstanceUid)}/${safeUid(params.sopInstanceUid)}.dcm`;
    const part10 = Buffer.concat([
      Buffer.alloc(128, 0),
      Buffer.from("DICM", "ascii"),
      this.buildFileMeta({
        sopClassUid: params.sopClassUid,
        sopInstanceUid: params.sopInstanceUid,
        studyInstanceUid: params.studyInstanceUid,
        seriesInstanceUid: params.seriesInstanceUid,
        transferSyntax: params.transferSyntax,
      }),
      params.dataset,
    ]);
    await this.storage.put(objectKey, part10, {
      contentType: "application/dicom",
    });
    const sizeBytes = part10.length;
    const examId = await this.resolveExamIdForStudy(params.studyInstanceUid);
    const model = (this.prisma as any).dicomInstance;
    if (model?.create) {
      try {
        await model.create({
          data: {
            tenantId: currentTenantId(),
            studyInstanceUid: params.studyInstanceUid,
            seriesInstanceUid: params.seriesInstanceUid,
            sopInstanceUid: params.sopInstanceUid,
            sopClassUid: params.sopClassUid,
            modality: params.modality,
            sizeBytes,
            storagePath: objectKey,
            transferSyntax: params.transferSyntax,
            ...(examId ? { examId } : {}),
          },
        });
        if (examId && model.updateMany) {
          await model.updateMany({
            where: {
              tenantId: currentTenantId(),
              studyInstanceUid: params.studyInstanceUid,
              examId: null,
            },
            data: { examId },
          });
        }
      } catch (e) {
        this.logger.error(
          `Failed to persist incoming DICOM instance metadata: ${(e as Error).message}`,
          (e as Error).stack,
        );
      }
    }
    this.logger.log(
      `C-STORE SCP stored ${params.sopInstanceUid} (${sizeBytes} bytes) study=${params.studyInstanceUid}${examId ? ` exam=${examId}` : ""}`,
    );
    return {
      sopInstanceUid: params.sopInstanceUid,
      storagePath: objectKey,
      sizeBytes,
      examId,
    };
  }

  async cFindMwl(
    query: CFindMwlDto,
  ): Promise<{ matches: number; items: any[] }> {
    const where: any = {};
    if (query.patientName)
      where.patient = { name: { contains: query.patientName } };
    if (query.patientId)
      where.patient = { ...where.patient, id: { contains: query.patientId } };
    if (query.accessionNumber)
      where.accessionNumber = { contains: query.accessionNumber };
    if (query.modality) where.modality = query.modality;
    if (query.scheduledDate) {
      where.scheduledAt = {
        gte: new Date(`${query.scheduledDate}T00:00:00`),
        lte: new Date(`${query.scheduledDate}T23:59:59`),
      };
    } else if (query.scheduledDateFrom || query.scheduledDateTo) {
      where.scheduledAt = {};
      if (query.scheduledDateFrom)
        where.scheduledAt.gte = new Date(`${query.scheduledDateFrom}T00:00:00`);
      if (query.scheduledDateTo)
        where.scheduledAt.lte = new Date(`${query.scheduledDateTo}T23:59:59`);
    }
    const items = await this.prisma.exam.findMany({
      where,
      include: { patient: true, device: true },
      orderBy: { scheduledAt: "asc" },
      take: 200,
    });
    const mapped = items.map((exam) => ({
      patientName: exam.patient?.name ?? "",
      patientId: exam.patientId,
      accessionNumber: exam.accessionNumber,
      modality: exam.modality,
      bodyPart: exam.bodyPart,
      scheduledDateTime: exam.scheduledAt?.toISOString() ?? "",
      studyInstanceUid: `1.2.840.10008.${exam.id}`,
      examId: exam.id,
      deviceId: exam.deviceId,
      deviceName: (exam as any).device?.name ?? "",
      scheduledProcedureStepSequence: [
        {
          scheduledProcedureStepId: `SPS-${exam.id}`,
          scheduledStationAeTitle: (exam as any).device?.aeTitle ?? "",
          scheduledProcedureStepStartDate:
            exam.scheduledAt?.toISOString().slice(0, 10) ?? "",
          scheduledProcedureStepStartTime:
            exam.scheduledAt?.toISOString().slice(11, 19) ?? "",
          modality: exam.modality,
          scheduledPerformingPhysicianName:
            (exam as any).referringPhysician ?? "",
          requestedProcedureDescription: exam.bodyPart ?? "",
          requestedProcedureId: exam.accessionNumber ?? `RP-${exam.id}`,
        },
      ],
    }));
    return { matches: mapped.length, items: mapped };
  }

  private resolveAe(aeTitle: string): { host: string; port: number } {
    const mappingRaw = this.config.get<string>("DIMSE_AE_MAPPING", "");
    if (mappingRaw) {
      for (const entry of mappingRaw.split(";")) {
        const [ae, h, p] = entry.split(",");
        if (ae === aeTitle)
          return { host: h || "127.0.0.1", port: Number(p) || 11112 };
      }
    }
    const host = this.config.get<string>(
      `DIMSE_AE_HOST_${aeTitle}`,
      this.config.get<string>("DIMSE_DEFAULT_HOST", "127.0.0.1"),
    );
    const port = this.config.get<number>(
      `DIMSE_AE_PORT_${aeTitle}`,
      this.config.get<number>("DIMSE_DEFAULT_PORT", 11112),
    );
    return { host, port };
  }

  async cMove(dto: {
    studyInstanceUid?: string;
    seriesInstanceUid?: string;
    sopInstanceUid?: string;
    destinationAe: string;
    destinationHost?: string;
    destinationPort?: number;
    queryRetrieveLevel?: "STUDY" | "SERIES" | "IMAGE";
  }): Promise<{
    statusCode: number;
    destinationAe: string;
    numberOfCompletedSubOperations: number;
    numberOfFailedSubOperations: number;
    numberOfRemainingSubOperations: number;
    message: string;
  }> {
    const aeTarget = this.resolveAe(dto.destinationAe);
    const host = dto.destinationHost ?? aeTarget.host;
    const port = dto.destinationPort ?? aeTarget.port;
    const level =
      dto.queryRetrieveLevel ??
      (dto.sopInstanceUid
        ? "IMAGE"
        : dto.seriesInstanceUid
          ? "SERIES"
          : "STUDY");
    let association: DimseAssociation | undefined;
    try {
      association = await DimseAssociation.open({
        host,
        port,
        callingAe: this.callingAeTitle(),
        calledAe: dto.destinationAe,
        presentationContexts: [
          {
            id: 1,
            abstractSyntax: STUDY_ROOT_MOVE_SOP_CLASS,
            transferSyntaxes: [IMPLICIT_VR_LE],
          },
        ],
        timeoutMs: this.dimseTimeoutMs(),
      });
      const contextId = association.acceptedContextId(
        STUDY_ROOT_MOVE_SOP_CLASS,
      );
      if (contextId === undefined)
        throw new Error("对端不接受 Study Root C-MOVE SOP Class");
      await association.send(
        contextId,
        buildCMoveRq({ messageId: 1, moveDestination: dto.destinationAe }),
        buildMoveIdentifier(level, {
          studyInstanceUid: dto.studyInstanceUid,
          seriesInstanceUid: dto.seriesInstanceUid,
          sopInstanceUid: dto.sopInstanceUid,
        }),
      );
      let statusCode: number = DIMSE_STATUS.PENDING;
      let completed = 0;
      let failed = 0;
      let remaining = 0;
      let warnings = 0;
      for (;;) {
        const response = await association.readMessage(this.dimseTimeoutMs());
        statusCode = response.command.status;
        const field = (tag: string, fallback: number): number =>
          response.command.fields.has(tag)
            ? readUsField(response.command, tag)
            : fallback;
        completed = field("00001021", completed);
        failed = field("00001022", failed);
        remaining = field("00001020", remaining);
        warnings = field("00001023", warnings);
        if (
          statusCode !== DIMSE_STATUS.PENDING &&
          statusCode !== DIMSE_STATUS.CANCEL
        )
          break;
      }
      await association.release();
      const ok =
        statusCode === DIMSE_STATUS.SUCCESS ||
        statusCode === DIMSE_STATUS.WARNING;
      return {
        statusCode,
        destinationAe: dto.destinationAe,
        numberOfCompletedSubOperations: completed,
        numberOfFailedSubOperations: failed,
        numberOfRemainingSubOperations: remaining,
        message: ok
          ? `C-MOVE 完成: ${completed} 成功 / ${failed} 失败 / ${warnings} 警告 (${level})`
          : `C-MOVE-RSP 0x${statusCode.toString(16).padStart(4, "0")}: ${completed} 成功 / ${failed} 失败`,
      };
    } catch (error) {
      association?.abort();
      this.logger.warn(
        `C-MOVE to ${dto.destinationAe} @ ${host}:${port} failed: ${(error as Error).message}`,
      );
      return {
        statusCode: DIMSE_STATUS.MOVE_DESTINATION_UNKNOWN,
        destinationAe: dto.destinationAe,
        numberOfCompletedSubOperations: 0,
        numberOfFailedSubOperations: 0,
        numberOfRemainingSubOperations: 0,
        message: `C-MOVE 失败: ${(error as Error).message}`,
      };
    }
  }

  async uploadToS3(dto: {
    sopInstanceUid: string;
    bucketName?: string;
    endpoint?: string;
    region?: string;
  }): Promise<{ status: string; url: string }> {
    const model = (this.prisma as any).dicomInstance;
    if (!model?.findUnique) {
      throw new NotFoundException("DICOM persistence not available");
    }
    const inst = await model.findUnique({
      where: { sopInstanceUid: dto.sopInstanceUid },
    });
    if (!inst)
      throw new NotFoundException(`Instance ${dto.sopInstanceUid} not found`);
    if (!inst.storagePath) {
      throw new NotFoundException(`File not found for ${dto.sopInstanceUid}`);
    }
    const bucket =
      dto.bucketName ??
      process.env["S3_BUCKET"] ??
      this.config.get<string>("S3_BUCKET", "dicom");
    const endpoint =
      dto.endpoint ??
      process.env["S3_ENDPOINT"] ??
      this.config.get<string>("S3_ENDPOINT", "http://localhost:9000");
    const accessKey = process.env["S3_ACCESS_KEY"];
    const secretKey = process.env["S3_SECRET_KEY"];
    if (!accessKey || !secretKey) {
      throw new BadRequestException(
        "S3_ACCESS_KEY and S3_SECRET_KEY environment variables must be set",
      );
    }
    const region =
      dto.region ??
      process.env["S3_REGION"] ??
      this.config.get<string>("S3_REGION", "us-east-1");
    const objectKey = `${inst.studyInstanceUid}/${inst.seriesInstanceUid}/${inst.sopInstanceUid}.dcm`;
    const url = `${endpoint}/${bucket}/${objectKey}`;
    try {
      const fileBuffer = await this.storage.get(inst.storagePath);
      const driver = new S3StorageDriver({
        endpoint,
        bucket,
        accessKey,
        secretKey,
        region,
      });
      await driver.put(objectKey, fileBuffer, {
        contentType: "application/dicom",
      });
      this.logger.log(`Uploaded to S3 (SigV4): ${url}`);
    } catch (e) {
      this.logger.error(
        `S3 upload failed: ${(e as Error).message}`,
        (e as Error).stack,
      );
      throw new BadRequestException(
        `S3 upload failed: ${(e as Error).message}`,
      );
    }
    return { status: "SUCCESS", url };
  }

  // ═══════════ [v3.0.6.17-3] Storage Commitment (N-ACTION) + 持久化 ═══════════

  private generateTransactionUid(): string {
    const random = BigInt("0x" + crypto.randomBytes(16).toString("hex"));
    return `2.25.${random.toString()}`;
  }

  async collectStorageRefs(
    studyUids: string[],
  ): Promise<Array<{ sopClassUid: string; sopInstanceUid: string }>> {
    const model = (this.prisma as any).dicomInstance;
    if (!model?.findMany || studyUids.length === 0) return [];
    try {
      const rows = await model.findMany({
        where: { studyInstanceUid: { in: studyUids } },
      });
      return (rows as any[]).map((row) => ({
        sopClassUid: row.sopClassUid,
        sopInstanceUid: row.sopInstanceUid,
      }));
    } catch (error) {
      this.logger.warn(
        `[DicomDimse] collect storage refs failed: ${(error as Error).message}`,
      );
      return [];
    }
  }

  async requestStorageCommitment(dto: {
    studyUids: string[];
    aeTitle?: string;
    transactionUid?: string;
  }): Promise<StorageCommitmentRecord> {
    const transactionUid = dto.transactionUid ?? this.generateTransactionUid();
    const now = new Date().toISOString();
    const studyUids = Array.from(
      new Set((dto.studyUids ?? []).filter(Boolean)),
    );
    const references = await this.collectStorageRefs(studyUids);
    let status: StorageCommitmentRecord["status"] = "PENDING";
    let failureReason: string | undefined;
    if (dto.aeTitle) {
      let association: DimseAssociation | undefined;
      try {
        const target = this.resolveAe(dto.aeTitle);
        association = await DimseAssociation.open({
          host: target.host,
          port: target.port,
          callingAe: this.callingAeTitle(),
          calledAe: dto.aeTitle,
          presentationContexts: [
            {
              id: 1,
              abstractSyntax: STORAGE_COMMITMENT_PUSH_SOP_CLASS,
              transferSyntaxes: [IMPLICIT_VR_LE],
            },
          ],
          timeoutMs: this.dimseTimeoutMs(),
        });
        const contextId = association.acceptedContextId(
          STORAGE_COMMITMENT_PUSH_SOP_CLASS,
        );
        if (contextId === undefined)
          throw new Error("对端不接受 Storage Commitment Push Model SOP Class");
        await association.send(
          contextId,
          buildNActionRq({
            messageId: 1,
            sopClassUid: STORAGE_COMMITMENT_PUSH_SOP_CLASS,
            sopInstanceUid: transactionUid,
          }),
          buildStorageCommitmentDataset(transactionUid, references),
        );
        const response = await association.readMessage(this.dimseTimeoutMs());
        await association.release();
        if (response.command.status !== DIMSE_STATUS.SUCCESS) {
          status = "UNKNOWN";
          failureReason = `N-ACTION-RSP 0x${response.command.status.toString(16).padStart(4, "0")}`;
        }
      } catch (error) {
        association?.abort();
        status = "UNKNOWN";
        failureReason = `N-ACTION 失败: ${(error as Error).message}`;
      }
    } else {
      failureReason =
        "未指定 AE Title: 事务已记录, 等待外部 N-EVENT-REPORT 确认";
    }
    const record: StorageCommitmentRecord = {
      transactionUid,
      studyUids,
      status,
      requestedAt: now,
      updatedAt: now,
      remoteAe: dto.aeTitle,
      source: dto.aeTitle ? "n-action" : "manual",
      failureReason,
      referencedCount: references.length,
    };
    this.storageCommitments.set(transactionUid, record);
    await this.persistStorageCommitment(record, "REQUEST");
    return record;
  }

  async maybeRequestStorageCommitment(
    studyUids: string[],
  ): Promise<StorageCommitmentRecord | null> {
    const aeTitle = (
      this.config.get<string>("STORAGE_COMMITMENT_AE", "") ?? ""
    ).trim();
    if (!aeTitle) return null;
    const uids = Array.from(
      new Set(
        (studyUids ?? []).map((uid) => String(uid).trim()).filter(Boolean),
      ),
    );
    if (uids.length === 0) return null;
    return this.requestStorageCommitment({ studyUids: uids, aeTitle });
  }

  async handleStorageCommitmentEventReport(dto: {
    transactionUid: string;
    success: boolean;
    referencedSopSequence?: Array<{
      sopClassUid: string;
      sopInstanceUid: string;
    }>;
    failureReason?: string;
    remoteAe?: string;
    rawDataset?: string;
  }): Promise<StorageCommitmentRecord> {
    const now = new Date().toISOString();
    const existing =
      this.storageCommitments.get(dto.transactionUid) ??
      (await this.getStorageCommitment(dto.transactionUid));
    let referenced = dto.referencedSopSequence ?? [];
    if (dto.rawDataset) {
      const parsed = parseStorageCommitmentEventReport(
        Buffer.from(dto.rawDataset, "base64"),
      );
      referenced = parsed.referenced;
    }
    const record: StorageCommitmentRecord = {
      transactionUid: dto.transactionUid,
      studyUids: existing?.studyUids ?? [],
      status: dto.success ? "COMMITTED" : "FAILED",
      requestedAt: existing?.requestedAt ?? now,
      updatedAt: now,
      remoteAe: dto.remoteAe ?? existing?.remoteAe,
      source: existing?.source ?? "manual",
      failureReason: dto.failureReason,
      eventReportReceivedAt: now,
      referencedCount: referenced.length || existing?.referencedCount,
    };
    this.storageCommitments.set(dto.transactionUid, record);
    await this.persistStorageCommitment(record, "RESULT");
    await this.writeAudit(
      dto.success
        ? "STORAGE_COMMITMENT_CONFIRMED"
        : "STORAGE_COMMITMENT_FAILED",
      "dicom-storage-commitment",
      dto.transactionUid,
      { ...record, referenced },
      dto.success,
    );
    return record;
  }

  async listStorageCommitments(): Promise<StorageCommitmentRecord[]> {
    const merged = new Map<string, StorageCommitmentRecord>(
      this.storageCommitments,
    );
    try {
      const model = (this.prisma as any).auditLog;
      if (model?.findMany) {
        const rows = await model.findMany({
          where: {
            resource: "dicom-storage-commitment",
            tenantId: currentTenantId(),
          },
          orderBy: { createdAt: "asc" },
          take: 1000,
        });
        for (const row of rows as any[]) {
          const detail = (row.detail ?? {}) as StorageCommitmentRecord;
          if (!detail.transactionUid) continue;
          merged.set(detail.transactionUid, {
            ...detail,
            updatedAt: row.createdAt
              ? new Date(row.createdAt).toISOString()
              : detail.updatedAt,
          });
        }
      }
    } catch (error) {
      this.logger.warn(
        `[DicomDimse] list storage commitments failed: ${(error as Error).message}`,
      );
    }
    return [...merged.values()].sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt),
    );
  }

  async getStorageCommitment(
    transactionUid: string,
  ): Promise<StorageCommitmentRecord | undefined> {
    const cached = this.storageCommitments.get(transactionUid);
    if (cached) return cached;
    const list = await this.listStorageCommitments();
    return list.find((item) => item.transactionUid === transactionUid);
  }

  private async persistStorageCommitment(
    record: StorageCommitmentRecord,
    phase: "REQUEST" | "RESULT",
  ): Promise<void> {
    await this.writeAudit(
      phase === "REQUEST"
        ? "STORAGE_COMMITMENT_REQUEST"
        : `STORAGE_COMMITMENT_${record.status}`,
      "dicom-storage-commitment",
      record.transactionUid,
      { ...record },
      record.status !== "FAILED",
    );
  }

  // ═══════════ [G005 v3.0.6.11-86 Wave 4B (G-03)] DICOM TLS 配置 (内存 + seed 回退) ═══════════

  getTlsConfig(): DicomTlsConfig {
    return { ...this.tlsConfig };
  }

  updateTlsConfig(dto: Partial<DicomTlsConfig>): DicomTlsConfig {
    this.tlsConfig = {
      ...this.tlsConfig,
      ...dto,
      // 空串证书视为未配置 (清理)
      certificate:
        dto.certificate === ""
          ? undefined
          : (dto.certificate ?? this.tlsConfig.certificate),
      caCert:
        dto.caCert === "" ? undefined : (dto.caCert ?? this.tlsConfig.caCert),
    };
    this.logger.log(
      `DIMSE TLS config updated: enabled=${this.tlsConfig.enabled} port=${this.tlsConfig.port} verifyPeer=${this.tlsConfig.verifyPeer}`,
    );
    return { ...this.tlsConfig };
  }

  getNodeTls(id: string): {
    id: string;
    tlsEnabled: boolean;
    supported: boolean;
  } {
    const tlsEnabled = this.nodeTls.get(id) ?? false;
    return { id, tlsEnabled, supported: true };
  }

  setNodeTls(
    id: string,
    enabled: boolean,
  ): { id: string; tlsEnabled: boolean; supported: boolean } {
    this.nodeTls.set(id, enabled);
    this.logger.log(`DIMSE node TLS updated: ${id} enabled=${enabled}`);
    return { id, tlsEnabled: enabled, supported: true };
  }

  // ═══════════ [G005 v3.0.6.11-86 Wave 4B (G-05)] MPPS (N-CREATE/N-SET 简化) ═══════════
  // [G005 v3.0.6.11-96 Wave 2B (B)] MPPS 落库: Prisma mpps_records 优先, DB 不可用回退内存 Map

  private toMppsRecord(row: any, link?: Partial<MppsRecord>): MppsRecord {
    const mem = this.mppsRecords.get(row.studyUid);
    return {
      studyUid: row.studyUid,
      status: row.status as MppsRecord["status"],
      patientName: row.patientName ?? undefined,
      patientId: row.patientId ?? undefined,
      modality: row.modality ?? undefined,
      startedAt: row.startedAt
        ? new Date(row.startedAt).toISOString()
        : undefined,
      completedAt: row.completedAt
        ? new Date(row.completedAt).toISOString()
        : undefined,
      performedSteps: Array.isArray(row.steps) ? row.steps : [],
      updatedAt: new Date(row.updatedAt ?? Date.now()).toISOString(),
      source: (row.source ?? "mpps") as MppsRecord["source"],
      accessionNumber: link?.accessionNumber ?? mem?.accessionNumber,
      requestedProcedureId:
        link?.requestedProcedureId ?? mem?.requestedProcedureId,
      examId: link?.examId ?? mem?.examId,
    };
  }

  async createOrUpdateMpps(dto: {
    studyUid: string;
    status: "IN_PROGRESS" | "COMPLETED" | "DISCONTINUED";
    performedSteps?: Array<{
      code?: string;
      description?: string;
      startTime?: string;
      endTime?: string;
    }>;
    // [G005 W7-Exec] N-CREATE/N-SET 携带 accession 关联
    accessionNumber?: string;
    requestedProcedureId?: string;
    examId?: string;
  }): Promise<MppsRecord> {
    const now = new Date().toISOString();
    const existing = this.mppsRecords.get(dto.studyUid);
    const link = dto.examId
      ? { examId: dto.examId, accessionNumber: dto.accessionNumber ?? "" }
      : await this.deriveExamFromStudyUid(dto.studyUid);
    const base: MppsRecord = {
      studyUid: dto.studyUid,
      status: dto.status,
      startedAt: existing?.startedAt ?? now,
      completedAt:
        dto.status === "COMPLETED"
          ? now
          : dto.status === "DISCONTINUED"
            ? now
            : (existing?.completedAt ?? undefined),
      performedSteps: dto.performedSteps ?? existing?.performedSteps ?? [],
      updatedAt: now,
      source: existing?.source ?? "mpps",
      patientName: existing?.patientName,
      patientId: existing?.patientId,
      modality: existing?.modality,
      accessionNumber:
        dto.accessionNumber ??
        link?.accessionNumber ??
        existing?.accessionNumber,
      requestedProcedureId:
        dto.requestedProcedureId ?? existing?.requestedProcedureId,
      examId: dto.examId ?? link?.examId ?? existing?.examId,
    };
    if (!existing) {
      // 内存无记录 → 从 Exam 派生回退 (studyUid 即 exam.id 或 1.2.840.10008.<examId>)
      const derived = await this.deriveMppsFromExam(dto.studyUid);
      if (derived) {
        base.patientName = derived.patientName;
        base.patientId = derived.patientId;
        base.modality = derived.modality;
        base.source = "exam";
      }
    }
    this.mppsRecords.set(dto.studyUid, base);
    // MPPS 完成/进行中 → 联动更新 MWL worklist item 状态
    this.mwl?.applyMppsStatus({
      studyUid: dto.studyUid,
      accessionNumber: base.accessionNumber,
      requestedProcedureId: base.requestedProcedureId,
      examId: base.examId,
      status: dto.status,
    });
    // [v3.0.6.17-3] MPPS 驱动 Exam 状态机 (合法流转 + 时间戳 + 审计)
    const examTransition = await this.applyMppsToExam({
      examId: base.examId,
      accessionNumber: base.accessionNumber,
      studyUid: dto.studyUid,
      status: dto.status,
      now,
    });
    await this.writeAudit("MPPS_" + dto.status, "mpps", dto.studyUid, {
      studyUid: dto.studyUid,
      accessionNumber: base.accessionNumber,
      examId: base.examId,
      status: dto.status,
      examTransition,
    });
    // [v3.0.6.11-96 Wave 2B (B)] 落库 (mpps_records 表未迁移/DB 不可用时回退内存)
    try {
      const model = (this.prisma as any).mppsRecord;
      if (model?.upsert) {
        const row = await model.upsert({
          where: { studyUid: dto.studyUid },
          create: {
            tenantId: currentTenantId(),
            studyUid: base.studyUid,
            status: base.status,
            patientName: base.patientName ?? null,
            patientId: base.patientId ?? null,
            modality: base.modality ?? null,
            startedAt: base.startedAt ? new Date(base.startedAt) : null,
            completedAt: base.completedAt ? new Date(base.completedAt) : null,
            steps: base.performedSteps,
            source: base.source,
          },
          update: {
            status: base.status,
            patientName: base.patientName ?? null,
            patientId: base.patientId ?? null,
            modality: base.modality ?? null,
            completedAt: base.completedAt ? new Date(base.completedAt) : null,
            steps: base.performedSteps,
            source: base.source,
          },
        });
        this.logger.log(
          `MPPS ${dto.status} for study=${dto.studyUid} persisted (${base.source})`,
        );
        return this.toMppsRecord(row, base);
      }
    } catch (err) {
      this.logger.warn(
        `[DicomDimse] MPPS persist failed, fallback memory: ${(err as Error)?.message}`,
      );
    }
    this.logger.log(
      `MPPS ${dto.status} for study=${dto.studyUid} (${base.source})`,
    );
    return { ...base };
  }

  async listMpps(): Promise<MppsRecord[]> {
    // [v3.0.6.11-96 Wave 2B (B)] 优先读 DB; 表未迁移/DB 不可用或空库时回退内存 Map (seed 演示)
    try {
      const model = (this.prisma as any).mppsRecord;
      if (model?.findMany) {
        const rows = await model.findMany({
          orderBy: { updatedAt: "desc" },
          take: 200,
        });
        if (rows.length > 0) return rows.map((r: any) => this.toMppsRecord(r));
      }
    } catch (err) {
      this.logger.warn(
        `[DicomDimse] MPPS list from DB failed, fallback memory: ${(err as Error)?.message}`,
      );
    }
    return [...this.mppsRecords.values()].sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt),
    );
  }

  // [G005 W7-Exec] GET /exam/:accessionNumber/mpps — accession 关联的 MPPS 记录 + MWL 状态
  async getMppsByAccession(accessionNumber: string): Promise<{
    accessionNumber: string;
    examId: string | null;
    total: number;
    mwlState?: WorklistItemState;
    items: MppsRecord[];
  }> {
    let exam: any = null;
    try {
      exam = await this.prisma.exam.findUnique({
        where: { accessionNumber },
        include: { patient: true },
      });
    } catch {
      // DB 不可用 → 仅内存/派生
    }
    const keys = new Set<string>([accessionNumber]);
    if (exam) {
      keys.add(exam.id);
      keys.add(`1.2.840.10008.${exam.id}`);
      keys.add(`RP-${accessionNumber}`);
    }
    const matched = new Map<string, MppsRecord>();
    for (const rec of this.mppsRecords.values()) {
      if (
        rec.accessionNumber === accessionNumber ||
        (rec.requestedProcedureId && keys.has(rec.requestedProcedureId)) ||
        (exam && rec.examId === exam.id) ||
        keys.has(rec.studyUid)
      ) {
        matched.set(rec.studyUid, rec);
      }
    }
    try {
      const model = (this.prisma as any).mppsRecord;
      if (model?.findMany) {
        const or: Array<Record<string, unknown>> = [
          { studyUid: { in: [...keys] } },
        ];
        if (exam?.patientId) or.push({ patientId: exam.patientId });
        const rows = await model.findMany({
          where: { OR: or },
          orderBy: { updatedAt: "desc" },
          take: 200,
        });
        for (const row of rows) {
          if (!matched.has(row.studyUid))
            matched.set(row.studyUid, this.toMppsRecord(row));
        }
      }
    } catch (err) {
      this.logger.warn(
        `[DicomDimse] getMppsByAccession DB read failed: ${(err as Error)?.message}`,
      );
    }
    const items = [...matched.values()].sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt),
    );
    return {
      accessionNumber,
      examId: exam?.id ?? null,
      total: items.length,
      mwlState: this.mwl?.getWorklistState(accessionNumber),
      items,
    };
  }

  // ═══════════ [v3.0.6.17-3] MPPS → Exam 合法流转 + 审计 ═══════════

  private findExamPath(from: string, to: string): string[] | null {
    if (from === to) return [];
    const queue: Array<{ state: string; path: string[] }> = [
      { state: from, path: [] },
    ];
    const seen = new Set<string>([from]);
    while (queue.length > 0) {
      const current = queue.shift()!;
      for (const next of EXAM_TRANSITIONS[current.state as WorklistState] ??
        []) {
        if (next === to) return [...current.path, next];
        if (!seen.has(next)) {
          seen.add(next);
          queue.push({ state: next, path: [...current.path, next] });
        }
      }
    }
    return null;
  }

  private async findExamForMpps(link: {
    examId?: string;
    accessionNumber?: string;
  }): Promise<any | null> {
    const examModel = (this.prisma as any).exam;
    if (!examModel?.findUnique) return null;
    if (link.examId) {
      try {
        const exam = await examModel.findUnique({
          where: { id: link.examId, tenantId: currentTenantId() },
        });
        if (exam) return exam;
      } catch {
        /* DB 不可用 */
      }
    }
    if (link.accessionNumber) {
      try {
        const exam = await examModel.findUnique({
          where: {
            accessionNumber: link.accessionNumber,
            tenantId: currentTenantId(),
          },
        });
        if (exam) return exam;
      } catch {
        /* DB 不可用 */
      }
    }
    return null;
  }

  private async applyMppsToExam(params: {
    examId?: string;
    accessionNumber?: string;
    studyUid: string;
    status: "IN_PROGRESS" | "COMPLETED" | "DISCONTINUED";
    now: string;
  }): Promise<{
    from?: string;
    to?: string;
    skipped?: string;
    reportCreated?: boolean;
  }> {
    const exam = await this.findExamForMpps(params);
    if (!exam) return { skipped: "未找到关联检查" };
    const target =
      params.status === "IN_PROGRESS"
        ? "IN_PROGRESS"
        : params.status === "COMPLETED"
          ? "COMPLETED"
          : "CANCELLED";
    const from = String(exam.state ?? "SCHEDULED");
    const allowedFrom: Record<string, string[]> = {
      IN_PROGRESS: ["SCHEDULED", "ARRIVED", "PAUSED", "IN_PROGRESS"],
      COMPLETED: ["SCHEDULED", "ARRIVED", "IN_PROGRESS", "PAUSED", "COMPLETED"],
      CANCELLED: ["SCHEDULED", "ARRIVED", "IN_PROGRESS", "PAUSED", "CANCELLED"],
    };
    if (!allowedFrom[target]!.includes(from)) {
      const skipped = `状态 ${from} 不接受 MPPS ${params.status} (避免回退/误取消)`;
      await this.recordMppsSkip(
        params.studyUid,
        exam.id,
        from,
        target,
        skipped,
      );
      return { from, skipped };
    }
    const path = this.findExamPath(from, target);
    if (path === null) {
      const skipped = `${from} → ${target} 非法流转 (状态机拒绝)`;
      await this.recordMppsSkip(
        params.studyUid,
        exam.id,
        from,
        target,
        skipped,
      );
      return { from, skipped };
    }
    if (path.length === 0) return { from, to: from };
    const examModel = (this.prisma as any).exam;
    if (typeof examModel?.update !== "function")
      return { from, skipped: "exam.update 不可用" };
    // [v3.0.6.21-3A] 进入 IN_PROGRESS 前统一 Time-Out 门禁 (与 worklist start/PATCH 一致, 不可绕过)
    if (path.includes("IN_PROGRESS") && from !== "IN_PROGRESS") {
      try {
        assertTimeoutVerified(exam as Record<string, unknown>, String(exam.id));
      } catch (err) {
        const skipped = (err as Error).message;
        await this.recordMppsSkip(
          params.studyUid,
          exam.id,
          from,
          target,
          skipped,
        );
        return { from, skipped };
      }
    }
    // [v3.0.6.21-3A] 完成前阻断未处理序列质控退回 (与 worklist complete 门禁一致)
    if (target === "COMPLETED") {
      const rejected = await this.unresolvedSeriesRejects(String(exam.id));
      if (rejected.length > 0) {
        const skipped = `存在未处理序列质控退回 (序列 ${rejected.join(", ")})`;
        await this.recordMppsSkip(
          params.studyUid,
          exam.id,
          from,
          target,
          skipped,
        );
        return { from, skipped };
      }
    }
    let current = from;
    for (const next of path) {
      const data: Record<string, unknown> = { state: next };
      if (next === "IN_PROGRESS") data.startedAt = new Date(params.now);
      if (next === "COMPLETED") data.completedAt = new Date(params.now);
      await examModel.update({
        where: { id: exam.id, tenantId: currentTenantId() },
        data,
      });
      current = next;
    }
    // [v3.0.6.21-3A] 完成与 worklist complete() 同等闭环: 创建待分配报告 + 审计
    let reportCreated = false;
    if (target === "COMPLETED") {
      reportCreated = await this.ensurePendingReportForExam(exam);
      await this.writeAudit("MPPS_EXAM_COMPLETED", "exam", String(exam.id), {
        studyUid: params.studyUid,
        from,
        to: target,
        reportCreated,
      });
    }
    this.logger.log(
      `MPPS ${params.status} → Exam ${exam.id}: ${from} → ${target} (${path.join(" → ")})`,
    );
    return { from, to: target, reportCreated };
  }

  // [v3.0.6.21-3A] MPPS 非法/被门禁拒绝的流转留痕 (不静默跳过)
  private async recordMppsSkip(
    studyUid: string,
    examId: string,
    from: string,
    to: string,
    reason: string,
  ): Promise<void> {
    this.logger.warn(
      `MPPS → Exam ${examId} skipped (${from} → ${to}): ${reason}`,
    );
    await this.writeAudit(
      "MPPS_EXAM_TRANSITION_SKIPPED",
      "mpps",
      studyUid,
      { examId, from, to, reason },
      false,
    );
  }

  // 未处理序列退回: 每个序列以最新一条 QC 为准, 最新为 REJECT 即未处理
  private async unresolvedSeriesRejects(examId: string): Promise<number[]> {
    const model = (this.prisma as any).examSeriesQc;
    if (!model?.findMany) return [];
    try {
      const rows = await model.findMany({
        where: { tenantId: currentTenantId(), examId },
        orderBy: { scoredAt: "asc" },
        select: { seriesNumber: true, quality: true },
      });
      const latest = new Map<number, string>();
      for (const row of rows)
        latest.set(Number(row.seriesNumber), String(row.quality));
      return [...latest.entries()]
        .filter(([, quality]) => quality === "REJECT")
        .map(([seriesNumber]) => seriesNumber);
    } catch {
      return [];
    }
  }

  // [v3.0.6.21-3A] MPPS 完成 → 待分配报告 (与 WorklistService.complete 闭环一致)
  private async ensurePendingReportForExam(exam: any): Promise<boolean> {
    try {
      const reportModel = (this.prisma as any).report;
      if (!reportModel?.findFirst || !reportModel?.create) return false;
      const existing = await reportModel.findFirst({
        where: { examId: exam.id, tenantId: currentTenantId() },
        orderBy: { createdAt: "asc" },
      });
      if (existing) return false;
      await reportModel.create({
        data: {
          patientId: exam.patientId,
          examId: exam.id,
          state: "PENDING_ASSIGNMENT",
          tenantId: exam.tenantId ?? currentTenantId(),
        },
      });
      return true;
    } catch (err) {
      this.logger.warn(
        `[DicomDimse] ensure pending report failed: ${(err as Error)?.message}`,
      );
      return false;
    }
  }

  // [v3.0.6.21-3A] StudyInstanceUID → Exam (study 列优先, 兼容 exam.id / 1.2.840.10008.<id>)
  async resolveExamIdByStudyUid(
    studyInstanceUid: string,
  ): Promise<string | null> {
    return this.resolveExamIdForStudy(studyInstanceUid);
  }

  private async resolveExamIdForStudy(
    studyInstanceUid: string,
  ): Promise<string | null> {
    const examModel = (this.prisma as any).exam;
    if (!examModel) return null;
    const tenantId = currentTenantId();
    try {
      if (examModel.findFirst) {
        const byStudy = await examModel.findFirst({
          where: { studyInstanceUid, tenantId },
          select: { id: true },
        });
        if (byStudy?.id) return String(byStudy.id);
      }
    } catch {
      /* study_instance_uid 列不可用 → 继续 id 候选 */
    }
    const candidates = [
      studyInstanceUid,
      studyInstanceUid.replace(/^1\.2\.840\.10008\./, ""),
    ];
    for (const id of candidates) {
      try {
        const exam = examModel.findUnique
          ? await examModel.findUnique({
              where: { id, tenantId },
              select: { id: true },
            })
          : null;
        if (exam?.id) return String(exam.id);
      } catch {
        /* DB 不可用 → 跳过候选 */
      }
    }
    return null;
  }

  private async writeAudit(
    action: string,
    resource: string,
    resourceId: string,
    detail: Record<string, unknown>,
    success = true,
  ): Promise<void> {
    try {
      const model = (this.prisma as any).auditLog;
      if (!model?.create) return;
      await model.create({
        data: {
          tenantId: currentTenantId(),
          action,
          resource,
          resourceId,
          detail,
          success,
        },
      });
    } catch (error) {
      this.logger.warn(
        `[DicomDimse] audit write failed (${action}): ${(error as Error).message}`,
      );
    }
  }

  // ═══════════ [G005 v3.0.6.11-90 Wave 4A (PACS P0-1)] DICOM C-STORE 传输队列 ═══════════
  // [v3.0.6.13] 持久化 (SystemConfig JSON best-effort) + 指数退避重试

  async onModuleInit(): Promise<void> {
    await this.loadPersistedTransfers();
  }

  private async persistTransfers(): Promise<void> {
    try {
      const model = (this.prisma as any)?.systemConfig;
      if (!model?.upsert) return;
      const value = [...this.transfers.values()];
      await model.upsert({
        where: { key: "dicom_transfer_queue" },
        create: { key: "dicom_transfer_queue", value },
        update: { value },
      });
    } catch (err) {
      this.logger.warn(
        `[DicomDimse] persist transfers failed: ${(err as Error).message}`,
      );
    }
  }

  private async loadPersistedTransfers(): Promise<void> {
    try {
      const model = (this.prisma as any)?.systemConfig;
      if (!model?.findUnique) return;
      const cfg = await model.findUnique({
        where: { key: "dicom_transfer_queue" },
      });
      if (!Array.isArray(cfg?.value) || cfg.value.length === 0) return;
      this.transfers.clear();
      for (const rec of cfg.value as TransferRecord[]) {
        this.transfers.set(rec.id, rec);
        const n = Number(String(rec.id).replace(/[^0-9]/g, ""));
        if (Number.isFinite(n))
          this.transferSeq = Math.max(this.transferSeq, n);
      }
      this.logger.log(
        `[DicomDimse] loaded ${this.transfers.size} persisted transfer(s)`,
      );
    } catch (err) {
      this.logger.warn(
        `[DicomDimse] load transfers failed: ${(err as Error).message}`,
      );
    }
  }

  private backoffMs(attempts: number): number {
    return Math.min(1000 * 2 ** Math.max(0, attempts - 1), 60_000);
  }

  /** [v3.0.6.17-3] 处理到期的 queued/sending 传输: 真实 A-ASSOCIATE + C-STORE-RQ/RSP; 失败退避重试, 不再模拟推进 */
  async processTransferQueue(nowIso?: string): Promise<{
    processed: number;
    advanced: number;
    retried: number;
    completed: number;
  }> {
    const now = nowIso ?? new Date().toISOString();
    let processed = 0;
    let retried = 0;
    let completed = 0;
    for (const rec of this.transfers.values()) {
      if (rec.source === "seed") continue;
      if (rec.status !== "queued" && rec.status !== "sending") continue;
      if (rec.nextRetryAt && rec.nextRetryAt > now) continue;
      processed += 1;
      rec.status = "sending";
      rec.updatedAt = now;
      const result = await this.runTransfer(rec);
      if (result.completed) {
        rec.status = "completed";
        rec.progress = 100;
        rec.error = undefined;
        rec.nextRetryAt = undefined;
        completed += 1;
      } else {
        rec.status = "failed";
        rec.error = result.error;
        rec.attempts = (rec.attempts ?? 0) + 1;
        rec.nextRetryAt = new Date(
          Date.now() + this.backoffMs(rec.attempts),
        ).toISOString();
        retried += 1;
      }
      rec.updatedAt = new Date().toISOString();
    }
    if (processed > 0) await this.persistTransfers();
    return { processed, advanced: processed, retried, completed };
  }

  private async runTransfer(
    rec: TransferRecord,
  ): Promise<{ completed: boolean; error?: string }> {
    const model = (this.prisma as any).dicomInstance;
    if (!model?.findMany)
      return { completed: false, error: "DICOM 持久化不可用 (dicomInstance)" };
    let instances: any[];
    try {
      instances = await model.findMany({
        where: { studyInstanceUid: rec.studyUid },
      });
    } catch (error) {
      return {
        completed: false,
        error: `实例查询失败: ${(error as Error).message}`,
      };
    }
    if (!instances || instances.length === 0) {
      rec.totalInstances = 0;
      rec.completedInstances = 0;
      rec.progress = 0;
      return {
        completed: false,
        error: `Study ${rec.studyUid} 无已存储实例, 无可传输对象`,
      };
    }
    rec.totalInstances = instances.length;
    rec.completedInstances = 0;
    rec.progress = 0;
    const target = this.resolveAe(rec.targetAe);
    if (!target.host || !target.port) {
      return { completed: false, error: `目标 AE ${rec.targetAe} 未配置地址` };
    }
    let succeeded = 0;
    const errors: string[] = [];
    for (const inst of instances) {
      if (!inst.storagePath) {
        errors.push(`${inst.sopInstanceUid}: 无存储路径`);
        continue;
      }
      let part10: Buffer;
      try {
        part10 = await this.storage.get(inst.storagePath);
      } catch (error) {
        errors.push(
          `${inst.sopInstanceUid}: 读取失败 (${(error as Error).message})`,
        );
        continue;
      }
      const transferSyntax = inst.transferSyntax ?? EXPLICIT_VR_LE;
      const stored = await this.cStoreOverAssociation({
        host: target.host,
        port: target.port,
        targetAe: rec.targetAe,
        sopClassUid: inst.sopClassUid,
        sopInstanceUid: inst.sopInstanceUid,
        transferSyntax,
        dataset: extractDatasetFromPart10(part10),
      });
      if (stored.ok) {
        succeeded += 1;
      } else {
        errors.push(`${inst.sopInstanceUid}: ${stored.message}`);
      }
      rec.completedInstances = succeeded;
      rec.progress = Math.round((succeeded / instances.length) * 100);
    }
    if (succeeded === instances.length) {
      try {
        await this.maybeRequestStorageCommitment([rec.studyUid]);
      } catch (error) {
        this.logger.warn(
          `[DicomDimse] auto storage commitment failed: ${(error as Error).message}`,
        );
      }
      return { completed: true };
    }
    return {
      completed: false,
      error: `C-STORE ${succeeded}/${instances.length} 成功; ${errors.slice(0, 3).join("; ")}`,
    };
  }

  private async cStoreOverAssociation(params: {
    host: string;
    port: number;
    targetAe: string;
    sopClassUid: string;
    sopInstanceUid: string;
    transferSyntax: string;
    dataset: Buffer;
  }): Promise<{ ok: boolean; status: number; message: string }> {
    let association: DimseAssociation | undefined;
    try {
      association = await DimseAssociation.open({
        host: params.host,
        port: params.port,
        callingAe: this.callingAeTitle(),
        calledAe: params.targetAe,
        presentationContexts: [
          {
            id: 1,
            abstractSyntax: params.sopClassUid,
            transferSyntaxes: [params.transferSyntax],
          },
        ],
        timeoutMs: this.dimseTimeoutMs(),
      });
      const contextId = association.acceptedContextId(params.sopClassUid);
      if (contextId === undefined) {
        association.abort();
        return {
          ok: false,
          status: DIMSE_STATUS.SOP_CLASS_NOT_SUPPORTED,
          message: "对端不接受 SOP Class / Transfer Syntax",
        };
      }
      const acceptedTs = association.acceptedTransferSyntax(contextId);
      if (acceptedTs && acceptedTs !== params.transferSyntax) {
        association.abort();
        return {
          ok: false,
          status: DIMSE_STATUS.CANNOT_UNDERSTAND,
          message: `对端仅接受 ${acceptedTs}, 本地数据集为 ${params.transferSyntax} (不做转码)`,
        };
      }
      await association.send(
        contextId,
        buildCStoreRq({
          messageId: 1,
          sopClassUid: params.sopClassUid,
          sopInstanceUid: params.sopInstanceUid,
        }),
        params.dataset,
      );
      const response = await association.readMessage(this.dimseTimeoutMs());
      await association.release();
      return {
        ok: response.command.status === DIMSE_STATUS.SUCCESS,
        status: response.command.status,
        message: `C-STORE-RSP 0x${response.command.status.toString(16).padStart(4, "0")}`,
      };
    } catch (error) {
      association?.abort();
      return {
        ok: false,
        status: DIMSE_STATUS.OUT_OF_RESOURCES,
        message: `关联失败: ${(error as Error).message}`,
      };
    }
  }

  listTransfers(): TransferRecord[] {
    return [...this.transfers.values()].sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt),
    );
  }

  // [G005 v3.0.6.11-96 Wave 2B (D)] 从 studyUid 反查检查 (studyUid 即 exam.id 或 1.2.840.10008.<examId>)
  private async deriveExamFromStudyUid(
    studyUid: string,
  ): Promise<{ examId: string; accessionNumber: string } | null> {
    const candidates = [studyUid, studyUid.replace(/^1\.2\.840\.10008\./, "")];
    for (const id of candidates) {
      try {
        const exam = await this.prisma.exam.findUnique({ where: { id } });
        if (exam) {
          return {
            examId: exam.id,
            accessionNumber: exam.accessionNumber ?? "",
          };
        }
      } catch {
        // DB 不可用 → 跳过该候选
      }
    }
    return null;
  }

  // [G005 v3.0.6.11-96 Wave 2B (D)] 入队时关联检查 (前端传入 examId/accessionNumber 或从 studyUid 反查)
  async enqueueTransfer(dto: {
    studyUid: string;
    targetAe: string;
    priority?: "HIGH" | "NORMAL" | "LOW";
    examId?: string;
    accessionNumber?: string;
  }): Promise<TransferRecord> {
    if (this.transfers.size >= 200) {
      throw new BadRequestException(
        "传输队列已满 (上限 200), 请先清理已完成任务",
      );
    }
    const now = new Date().toISOString();
    const id = `TR-${String(++this.transferSeq).padStart(4, "0")}`;
    let total = 0;
    try {
      const model = (this.prisma as any).dicomInstance;
      if (model?.count)
        total = await model.count({
          where: { studyInstanceUid: dto.studyUid },
        });
      else if (model?.findMany)
        total = (
          await model.findMany({ where: { studyInstanceUid: dto.studyUid } })
        ).length;
    } catch {
      total = 0;
    }
    const linked = dto.examId
      ? { examId: dto.examId, accessionNumber: dto.accessionNumber ?? "" }
      : await this.deriveExamFromStudyUid(dto.studyUid);
    const record: TransferRecord = {
      id,
      studyUid: dto.studyUid,
      targetAe: dto.targetAe,
      status: "queued",
      progress: 0,
      totalInstances: total,
      completedInstances: 0,
      priority: dto.priority ?? "NORMAL",
      createdAt: now,
      updatedAt: now,
      source: "queue",
      examId: linked?.examId,
      accessionNumber: linked?.accessionNumber,
    };
    this.transfers.set(id, record);
    this.logger.log(
      `Transfer enqueued: ${id} study=${dto.studyUid} -> ${dto.targetAe}${linked ? ` exam=${linked.examId}` : ""}`,
    );
    await this.persistTransfers();
    return { ...record };
  }

  private findTransfer(id: string): TransferRecord {
    const record = this.transfers.get(id);
    if (!record) throw new NotFoundException(`Transfer ${id} not found`);
    return record;
  }

  retryTransfer(id: string): TransferRecord {
    const record = this.findTransfer(id);
    if (record.status === "sending")
      throw new BadRequestException(`传输 ${id} 正在进行中`);
    const attempts = (record.attempts ?? 0) + 1;
    const updated: TransferRecord = {
      ...record,
      status: "sending",
      source: record.source === "seed" ? "queue" : record.source,
      progress: record.status === "failed" ? 0 : record.progress,
      completedInstances:
        record.status === "failed" ? 0 : record.completedInstances,
      error: undefined,
      attempts,
      nextRetryAt: new Date(
        Date.now() + this.backoffMs(attempts),
      ).toISOString(),
      updatedAt: new Date().toISOString(),
    };
    this.transfers.set(id, updated);
    this.logger.log(`Transfer retried: ${id} (attempt ${attempts})`);
    void this.persistTransfers();
    return { ...updated };
  }

  pauseTransfer(id: string): TransferRecord {
    const record = this.findTransfer(id);
    if (record.status !== "sending" && record.status !== "queued") {
      throw new BadRequestException(
        `仅 queued/sending 状态可暂停, 当前: ${record.status}`,
      );
    }
    const updated: TransferRecord = {
      ...record,
      status: "paused",
      updatedAt: new Date().toISOString(),
    };
    this.transfers.set(id, updated);
    void this.persistTransfers();
    return { ...updated };
  }

  resumeTransfer(id: string): TransferRecord {
    const record = this.findTransfer(id);
    if (record.status !== "paused")
      throw new BadRequestException(
        `仅 paused 状态可恢复, 当前: ${record.status}`,
      );
    const updated: TransferRecord = {
      ...record,
      status: "sending",
      updatedAt: new Date().toISOString(),
    };
    this.transfers.set(id, updated);
    void this.persistTransfers();
    return { ...updated };
  }

  cancelTransfer(id: string): TransferRecord {
    const record = this.findTransfer(id);
    if (record.status === "completed")
      throw new BadRequestException(`传输 ${id} 已完成, 不可取消`);
    const updated: TransferRecord = {
      ...record,
      status: "canceled",
      updatedAt: new Date().toISOString(),
    };
    this.transfers.set(id, updated);
    void this.persistTransfers();
    return { ...updated };
  }

  getTransferStats(): {
    total: number;
    queued: number;
    sending: number;
    paused: number;
    failed: number;
    completed: number;
    canceled: number;
    activeCount: number;
    successRate: number;
    avgProgress: number;
  } {
    const all = [...this.transfers.values()];
    const count = (s: TransferRecord["status"]) =>
      all.filter((t) => t.status === s).length;
    const done = all.filter(
      (t) =>
        t.status === "completed" ||
        t.status === "failed" ||
        t.status === "canceled",
    );
    const successRate =
      done.length > 0
        ? Math.round((count("completed") / done.length) * 100)
        : 0;
    const inFlight = all.filter(
      (t) => t.status !== "completed" && t.status !== "canceled",
    );
    const avgProgress =
      inFlight.length > 0
        ? Math.round(
            inFlight.reduce((s, t) => s + t.progress, 0) / inFlight.length,
          )
        : 0;
    return {
      total: all.length,
      queued: count("queued"),
      sending: count("sending"),
      paused: count("paused"),
      failed: count("failed"),
      completed: count("completed"),
      canceled: count("canceled"),
      activeCount: count("queued") + count("sending") + count("paused"),
      successRate,
      avgProgress,
    };
  }

  private async deriveMppsFromExam(studyUid: string): Promise<{
    patientName?: string;
    patientId?: string;
    modality?: string;
  } | null> {
    const candidates = [studyUid, studyUid.replace(/^1\.2\.840\.10008\./, "")];
    for (const id of candidates) {
      try {
        const exam = await this.prisma.exam.findUnique({
          where: { id },
          include: { patient: true },
        });
        if (exam) {
          return {
            patientName: exam.patient?.name ?? "",
            patientId: exam.patientId ?? "",
            modality: exam.modality ?? "",
          };
        }
      } catch {
        // DB 不可用 → 跳过该候选
      }
    }
    return null;
  }

  private buildFileMeta(opts: {
    sopClassUid: string;
    sopInstanceUid: string;
    studyInstanceUid: string;
    seriesInstanceUid: string;
    transferSyntax: string;
  }): Buffer {
    const u16le = (n: number): Buffer => {
      const b = Buffer.alloc(2);
      b.writeUInt16LE(n, 0);
      return b;
    };
    const u32le = (n: number): Buffer => {
      const b = Buffer.alloc(4);
      b.writeUInt32LE(n, 0);
      return b;
    };
    const encodeMeta = (hexTag: string, vr: string, value: Buffer): Buffer => {
      const padded =
        value.length % 2 === 0
          ? value
          : Buffer.concat([value, Buffer.from([0])]);
      const g = parseInt(hexTag.slice(0, 4), 16);
      const e = parseInt(hexTag.slice(4, 8), 16);
      const head = Buffer.concat([
        u16le(g),
        u16le(e),
        Buffer.from(vr, "ascii"),
      ]);
      const length =
        vr === "OB" || vr === "SQ" || vr === "UN" || vr === "OW"
          ? Buffer.concat([u16le(0), u32le(padded.length)])
          : u16le(padded.length);
      return Buffer.concat([head, length, padded]);
    };
    const metaElements: Buffer[] = [
      encodeMeta("00020001", "OB", Buffer.from([0x01, 0x00])),
      encodeMeta("00020002", "UI", Buffer.from(opts.sopClassUid, "ascii")),
      encodeMeta("00020003", "UI", Buffer.from(opts.sopInstanceUid, "ascii")),
      encodeMeta("0002000D", "UI", Buffer.from(opts.studyInstanceUid, "ascii")),
      encodeMeta(
        "0002000E",
        "UI",
        Buffer.from(opts.seriesInstanceUid, "ascii"),
      ),
      encodeMeta("00020010", "UI", Buffer.from(opts.transferSyntax, "ascii")),
      encodeMeta(
        "00020012",
        "UI",
        Buffer.from("1.2.840.10008.5.1.4.1.2.1.1", "ascii"),
      ),
      encodeMeta("00020013", "SH", Buffer.from("G005-RIS-DIMSE-3.0", "ascii")),
    ];
    const metaBody = Buffer.concat(metaElements);
    const groupLen = encodeMeta("00020000", "UL", u32le(metaBody.length));
    return Buffer.concat([groupLen, metaBody]);
  }

  private buildPart10Buffer(opts: {
    sopClassUid: string;
    sopInstanceUid: string;
    studyInstanceUid: string;
    seriesInstanceUid: string;
    transferSyntax: string;
    pixelData: Buffer;
    patientId?: string;
    patientName?: string;
    studyDate?: string;
    studyDescription?: string;
    seriesNumber?: number;
    instanceNumber?: number;
    modality?: string;
  }): Buffer {
    const isExplicit = opts.transferSyntax !== "1.2.840.10008.1.2";
    const valBuf = (s: string): Buffer => {
      const b = Buffer.from(s, "utf8");
      return s.length % 2 !== 0 ? Buffer.concat([b, Buffer.from([0])]) : b;
    };
    const u16le = (n: number): Buffer => {
      const b = Buffer.alloc(2);
      b.writeUInt16LE(n, 0);
      return b;
    };
    const u32le = (n: number): Buffer => {
      const b = Buffer.alloc(4);
      b.writeUInt32LE(n, 0);
      return b;
    };
    const encodeElement = (
      tagGrp: number,
      tagEl: number,
      vr: string,
      value: Buffer,
    ): Buffer => {
      const parts: Buffer[] = [u16le(tagGrp), u16le(tagEl)];
      if (isExplicit) {
        parts.push(Buffer.from(vr.padEnd(2, " "), "ascii"));
        const longVr = ["OB", "OD", "OF", "OL", "OW", "SQ", "UC", "UN", "UR"];
        if (longVr.includes(vr)) {
          parts.push(u16le(0), u32le(value.length));
        } else {
          parts.push(u16le(value.length));
        }
      } else {
        parts.push(u32le(value.length));
      }
      parts.push(value);
      if (value.length % 2 !== 0) parts.push(Buffer.from([0]));
      return Buffer.concat(parts);
    };
    const fileMeta = this.buildFileMeta(opts);
    const preamble = Buffer.alloc(128, 0);
    const dicm = Buffer.from("DICM", "ascii");
    const datasetElements: Buffer[] = [];
    const encodeDs = (
      tagGrp: number,
      tagEl: number,
      vr: string,
      value: Buffer,
    ) => {
      datasetElements.push(encodeElement(tagGrp, tagEl, vr, value));
    };
    if (opts.patientName)
      encodeDs(0x0010, 0x0010, "PN", valBuf(opts.patientName));
    if (opts.patientId) encodeDs(0x0010, 0x0020, "LO", valBuf(opts.patientId));
    if (opts.studyDate) encodeDs(0x0008, 0x0020, "DA", valBuf(opts.studyDate));
    if (opts.studyDescription)
      encodeDs(0x0008, 0x1030, "LO", valBuf(opts.studyDescription));
    if (opts.modality) encodeDs(0x0008, 0x0060, "CS", valBuf(opts.modality));
    if (opts.seriesNumber !== undefined)
      encodeDs(0x0020, 0x0011, "IS", valBuf(String(opts.seriesNumber)));
    if (opts.instanceNumber !== undefined)
      encodeDs(0x0020, 0x0013, "IS", valBuf(String(opts.instanceNumber)));
    encodeDs(0x0008, 0x0016, "UI", valBuf(opts.sopClassUid));
    encodeDs(0x0008, 0x0018, "UI", valBuf(opts.sopInstanceUid));
    encodeDs(0x0020, 0x000d, "UI", valBuf(opts.studyInstanceUid));
    encodeDs(0x0020, 0x000e, "UI", valBuf(opts.seriesInstanceUid));
    encodeDs(0x0028, 0x0002, "US", u16le(1));
    encodeDs(0x0028, 0x0010, "US", u16le(1));
    encodeDs(0x0028, 0x0011, "US", u16le(1));
    encodeDs(0x0028, 0x0100, "US", u16le(8));
    encodeDs(0x0028, 0x0004, "CS", valBuf("MONOCHROME2"));
    encodeDs(0x7fe0, 0x0010, "OB", opts.pixelData);
    const dataset = Buffer.concat(datasetElements);
    return Buffer.concat([preamble, dicm, fileMeta, dataset]);
  }
}

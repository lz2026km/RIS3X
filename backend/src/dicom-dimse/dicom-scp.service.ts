// [v3.0.6.21-4] DICOM DIMSE SCP: MWL C-FIND / MPPS N-CREATE / N-SET / C-STORE / C-ECHO 入站服务
import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import * as net from "node:net";
import { randomBytes } from "node:crypto";
import { tenantStorage } from "../common/interceptors/tenant-context.interceptor";
import { DEFAULT_TENANT_ID } from "../common/tenant/tenant-utils";
import { DicomDimseService } from "./dicom-dimse.service";
import { MwlService, type WorklistItemEntry } from "./mwl.service";
import type { MwlQueryDto } from "./dto";
import {
  DatasetBuilder,
  DimseAssociation,
  DIMSE_STATUS,
  EXPLICIT_VR_LE,
  IMPLICIT_VR_LE,
  MPPS_SOP_CLASS,
  MWL_FIND_SOP_CLASS,
  VERIFICATION_SOP_CLASS,
  buildCEchoRsp,
  buildCFindRsp,
  buildCStoreRsp,
  buildNCreateRsp,
  buildNSetRsp,
  parseDataset,
  readDatasetText,
  readDatasetUi,
  readUiField,
  type AssociateAcContext,
  type DimseCommand,
  type DimseMessage,
  type ParsedDataset,
} from "./dimse-pdu";

export interface DicomScpStatus {
  enabled: boolean;
  listening: boolean;
  host: string;
  port: number;
  aeTitle: string;
  activeConnections: number;
  maxConnections: number;
  startedAt?: string;
  lastError?: string;
  supportedSopClasses: string[];
}

interface MppsLink {
  studyUid: string;
  accessionNumber?: string;
  requestedProcedureId?: string;
  examId?: string;
  status?: string;
}

interface SessionParams {
  association: DimseAssociation;
  message: DimseMessage;
  accepted: Map<number, string>;
}

const MAX_MPPS_LINKS = 1000;

@Injectable()
export class DicomScpService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DicomScpService.name);
  private server: net.Server | null = null;
  private readonly sockets = new Set<net.Socket>();
  private readonly mppsLinks = new Map<string, MppsLink>();
  private readonly tenantByAe = new Map<string, string>();
  private listening = false;
  private boundPort: number;
  private startedAt?: string;
  private lastError?: string;
  private readonly enabled: boolean;
  private readonly host: string;
  private readonly configuredPort: number;
  private readonly aeTitle: string;
  private readonly defaultTenant: string;
  private readonly maxConnections: number;
  private readonly idleTimeoutMs: number;
  private readonly associationTimeoutMs: number;
  private readonly messageTimeoutMs: number;
  private readonly maxPdu: number;
  private readonly maxMessageBytes: number;

  constructor(
    private readonly config: ConfigService,
    private readonly dimse: DicomDimseService,
    private readonly mwl: MwlService,
  ) {
    this.enabled =
      this.config.get<string>("DICOM_SCP_ENABLED") !== undefined
        ? this.config.get<string>("DICOM_SCP_ENABLED") === "true"
        : process.env["NODE_ENV"] !== "test";
    this.host = this.config.get<string>("DICOM_SCP_HOST", "0.0.0.0");
    const rawPort = Number(this.config.get<string>("DICOM_SCP_PORT", "11112"));
    this.configuredPort =
      Number.isInteger(rawPort) && rawPort >= 0 && rawPort <= 65535
        ? rawPort
        : 11112;
    this.boundPort = this.configuredPort;
    this.aeTitle = (
      this.config.get<string>("DICOM_SCP_AE", "G005RIS_SCP") ?? "G005RIS_SCP"
    )
      .trim()
      .slice(0, 16);
    this.defaultTenant =
      (
        this.config.get<string>("DICOM_SCP_TENANT", DEFAULT_TENANT_ID) ??
        DEFAULT_TENANT_ID
      ).trim() || DEFAULT_TENANT_ID;
    for (const entry of (
      this.config.get<string>("DICOM_SCP_TENANT_MAP", "") ?? ""
    )
      .split(";")
      .filter(Boolean)) {
      const [ae, tenant] = entry.split("=");
      if (ae?.trim() && tenant?.trim())
        this.tenantByAe.set(ae.trim(), tenant.trim());
    }
    this.maxConnections =
      Number(this.config.get<string>("DICOM_SCP_MAX_CONNECTIONS", "32")) || 32;
    this.idleTimeoutMs =
      Number(this.config.get<string>("DICOM_SCP_IDLE_TIMEOUT_MS", "300000")) ||
      300000;
    this.associationTimeoutMs =
      Number(
        this.config.get<string>("DICOM_SCP_ASSOCIATION_TIMEOUT_MS", "10000"),
      ) || 10000;
    this.messageTimeoutMs =
      Number(
        this.config.get<string>("DICOM_SCP_MESSAGE_TIMEOUT_MS", "60000"),
      ) || 60000;
    this.maxPdu =
      Number(this.config.get<string>("DICOM_SCP_MAX_PDU", "65536")) || 65536;
    this.maxMessageBytes =
      Number(
        this.config.get<string>("DICOM_SCP_MAX_MESSAGE_BYTES", "268435456"),
      ) || 268435456;
  }

  async onModuleInit(): Promise<void> {
    if (this.enabled) await this.start();
  }

  async onModuleDestroy(): Promise<void> {
    await this.stop();
  }

  async start(): Promise<void> {
    if (this.server) return;
    const server = net.createServer((socket) => this.handleSocket(socket));
    this.server = server;
    await new Promise<void>((resolve) => {
      const onError = (error: Error): void => {
        this.lastError = error.message;
        this.logger.error(
          `[DicomScp] 监听 ${this.host}:${this.configuredPort} 失败: ${error.message}`,
        );
        this.server = null;
        this.listening = false;
        resolve();
      };
      server.once("error", onError);
      server.listen(this.configuredPort, this.host, () => {
        server.removeListener("error", onError);
        server.on("error", (error: Error) => {
          this.lastError = error.message;
          this.logger.error(`[DicomScp] server error: ${error.message}`);
        });
        const address = server.address();
        this.boundPort =
          typeof address === "object" && address
            ? address.port
            : this.configuredPort;
        this.listening = true;
        this.startedAt = new Date().toISOString();
        this.logger.log(
          `[DicomScp] listening on ${this.host}:${this.boundPort} (AE ${this.aeTitle})`,
        );
        resolve();
      });
    });
  }

  async stop(): Promise<void> {
    for (const socket of this.sockets) socket.destroy();
    this.sockets.clear();
    const server = this.server;
    this.server = null;
    this.listening = false;
    if (!server) return;
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
  }

  getStatus(): DicomScpStatus {
    return {
      enabled: this.enabled,
      listening: this.listening,
      host: this.host,
      port: this.boundPort,
      aeTitle: this.aeTitle,
      activeConnections: this.sockets.size,
      maxConnections: this.maxConnections,
      startedAt: this.startedAt,
      lastError: this.lastError,
      supportedSopClasses: [
        VERIFICATION_SOP_CLASS,
        MWL_FIND_SOP_CLASS,
        MPPS_SOP_CLASS,
        ...this.dimse.getSupportedStorageSopClasses(),
      ],
    };
  }

  private handleSocket(socket: net.Socket): void {
    if (this.sockets.size >= this.maxConnections) {
      this.logger.warn(
        `[DicomScp] 连接数达到上限 ${this.maxConnections}, 拒绝新连接`,
      );
      socket.destroy();
      return;
    }
    this.sockets.add(socket);
    socket.setNoDelay(true);
    socket.setTimeout(this.idleTimeoutMs, () => {
      this.logger.warn(
        `[DicomScp] 连接空闲超过 ${this.idleTimeoutMs}ms, 发送 A-ABORT 并关闭`,
      );
      this.abortSocket(socket);
    });
    socket.on("close", () => this.sockets.delete(socket));
    socket.on("error", (error: Error) => {
      this.logger.warn(`[DicomScp] socket error: ${error.message}`);
    });
    void this.runSession(socket).catch((error: Error) => {
      this.logger.warn(`[DicomScp] session failed: ${error.message}`);
      socket.destroy();
    });
  }

  private abortSocket(socket: net.Socket): void {
    if (!socket.destroyed && socket.writable) {
      const head = Buffer.alloc(6);
      head[0] = 0x07;
      head.writeUInt32BE(4, 2);
      socket.end(Buffer.concat([head, Buffer.from([0x00, 0x00, 0x00, 0x00])]));
      return;
    }
    socket.destroy();
  }

  private async runSession(socket: net.Socket): Promise<void> {
    const { association, request } = await DimseAssociation.accept(socket, {
      timeoutMs: this.associationTimeoutMs,
      maxPdu: this.maxPdu,
      maxIncomingPdu: Math.max(this.maxPdu, 1024 * 1024),
      maxMessageBytes: this.maxMessageBytes,
    });
    if (!this.isKnownAe(request.calledAe)) {
      association.rejectAssociation({ result: 1, source: 1, reason: 3 });
      return;
    }
    const contexts = this.negotiate(request);
    association.acceptContexts({
      calledAe: request.calledAe,
      callingAe: request.callingAe,
      contexts,
      maxPdu: this.maxPdu,
    });
    const accepted = new Map<number, string>();
    for (const ctx of contexts)
      if (ctx.result === 0 && ctx.transferSyntax)
        accepted.set(ctx.id, ctx.transferSyntax);
    if (accepted.size === 0) {
      association.abort();
      return;
    }
    this.logger.log(
      `[DicomScp] association accepted: ${request.callingAe} → ${request.calledAe} (${accepted.size} context)`,
    );
    const tenantId = this.tenantForAe(request.calledAe);
    try {
      for (;;) {
        const event = await association.readEvent(this.messageTimeoutMs);
        if (event.kind !== "message") break;
        await tenantStorage.run({ tenantId, enforce: false }, () =>
          this.handleMessage({
            association,
            message: event.message!,
            accepted,
          }),
        );
      }
    } finally {
      if (!socket.destroyed) socket.end();
    }
  }

  private isKnownAe(ae: string): boolean {
    return ae === this.aeTitle || this.tenantByAe.has(ae);
  }

  private tenantForAe(ae: string): string {
    return this.tenantByAe.get(ae) ?? this.defaultTenant;
  }

  private supportedTransferSyntaxes(abstractSyntax: string): string[] {
    if (
      abstractSyntax === VERIFICATION_SOP_CLASS ||
      abstractSyntax === MWL_FIND_SOP_CLASS ||
      abstractSyntax === MPPS_SOP_CLASS
    )
      return [IMPLICIT_VR_LE, EXPLICIT_VR_LE];
    if (this.dimse.supportsStorageSopClass(abstractSyntax))
      return [IMPLICIT_VR_LE, EXPLICIT_VR_LE];
    return [];
  }

  private negotiate(request: {
    presentationContexts: Array<{
      id: number;
      abstractSyntax: string;
      transferSyntaxes: string[];
    }>;
  }): AssociateAcContext[] {
    return request.presentationContexts.map((ctx) => {
      const supported = this.supportedTransferSyntaxes(ctx.abstractSyntax);
      if (supported.length === 0) return { id: ctx.id, result: 3 };
      const transferSyntax = ctx.transferSyntaxes.find((ts) =>
        supported.includes(ts),
      );
      if (!transferSyntax) return { id: ctx.id, result: 4 };
      return { id: ctx.id, result: 0, transferSyntax };
    });
  }

  private async handleMessage(params: SessionParams): Promise<void> {
    const { command, contextId } = params.message;
    const transferSyntax = params.accepted.get(contextId) ?? IMPLICIT_VR_LE;
    switch (command.commandField) {
      case 0x0030:
        await this.handleCEcho(params, command, contextId);
        return;
      case 0x0020:
        await this.handleCFind(params, command, contextId, transferSyntax);
        return;
      case 0x0001:
        await this.handleCStore(params, command, contextId, transferSyntax);
        return;
      case 0x0140:
        await this.handleNCreate(params, command, contextId, transferSyntax);
        return;
      case 0x0120:
        await this.handleNSet(params, command, contextId, transferSyntax);
        return;
      case 0x0fff:
        return;
      default:
        this.logger.warn(
          `[DicomScp] 不支持的命令 0x${command.commandField.toString(16)} (context ${contextId})`,
        );
    }
  }

  private async handleCEcho(
    { association }: SessionParams,
    command: DimseCommand,
    contextId: number,
  ): Promise<void> {
    const sopClassUid =
      readUiField(command, "00000002") ?? VERIFICATION_SOP_CLASS;
    const status =
      sopClassUid === VERIFICATION_SOP_CLASS
        ? DIMSE_STATUS.SUCCESS
        : DIMSE_STATUS.SOP_CLASS_NOT_SUPPORTED;
    await association.send(
      contextId,
      buildCEchoRsp(command.messageId, status, sopClassUid),
    );
  }

  private toMwlQuery(
    dataset: ParsedDataset,
    transferSyntax: string,
  ): MwlQueryDto {
    const spsItem = (dataset.sequences.get("00400100") ?? [])[0];
    const sps = spsItem
      ? parseDataset(spsItem, transferSyntax)
      : {
          elements: new Map<string, Buffer>(),
          sequences: new Map<string, Buffer[]>(),
        };
    const pick = (tag: string): string | undefined =>
      readDatasetText(sps, tag) ?? readDatasetText(dataset, tag);
    const clean = (value?: string): string | undefined => {
      const stripped = value?.replace(/[*?]/g, "").trim();
      return stripped ? stripped : undefined;
    };
    const toDate = (raw?: string): string | undefined =>
      raw && /^\d{8}$/.test(raw)
        ? `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`
        : undefined;
    const rawDate = pick("00400002");
    let date: string | undefined;
    let dateFrom: string | undefined;
    let dateTo: string | undefined;
    if (rawDate) {
      const [from, to] = rawDate.split("-");
      if (to) {
        dateFrom = toDate(from);
        dateTo = toDate(to);
      } else {
        date = toDate(from);
      }
    }
    return {
      patientName: clean(readDatasetText(dataset, "00100010")),
      patientId: clean(readDatasetText(dataset, "00100020")),
      accessionNumber: clean(readDatasetText(dataset, "00080050")),
      modality: clean(pick("00080060")),
      stationAE: clean(pick("00400001")),
      date,
      dateFrom,
      dateTo,
      includeCompleted: false,
    };
  }

  private buildMwlDataset(
    item: WorklistItemEntry,
    transferSyntax: string,
  ): Buffer {
    const explicit = transferSyntax === EXPLICIT_VR_LE;
    const builder = new DatasetBuilder(explicit);
    builder.text(0x0008, 0x0005, "CS", "ISO_IR 192");
    builder.text(0x0008, 0x0050, "SH", item.accessionNumber);
    builder.text(0x0010, 0x0010, "PN", item.patientName);
    builder.text(0x0010, 0x0020, "LO", item.patientId);
    builder.text(0x0018, 0x0015, "CS", item.bodyPart);
    builder.text(0x0020, 0x000d, "UI", item.studyInstanceUid);
    builder.text(0x0020, 0x000e, "UI", item.seriesInstanceUid);
    builder.text(0x0020, 0x0010, "SH", item.accessionNumber);
    builder.text(0x0032, 0x1060, "LO", item.requestedProcedureDescription);
    builder.text(0x0040, 0x1001, "SH", item.requestedProcedureId);
    if (item.contrast && item.contrastAgent)
      builder.text(0x0018, 0x0010, "LO", item.contrastAgent);

    const sps = new DatasetBuilder(explicit);
    sps.text(0x0008, 0x0060, "CS", item.modality);
    sps.text(0x0040, 0x0001, "AE", item.scheduledStationAeTitle);
    sps.text(0x0040, 0x0002, "DA", item.scheduledDate.replace(/-/g, ""));
    sps.text(0x0040, 0x0003, "TM", item.scheduledTime.replace(/:/g, ""));
    sps.text(0x0040, 0x0006, "PN", "");
    sps.text(0x0040, 0x0007, "LO", item.requestedProcedureDescription);
    sps.text(0x0040, 0x0009, "SH", item.id);
    sps.text(0x0040, 0x0010, "SH", item.scheduledStationAeTitle);
    sps.text(0x0040, 0x0020, "CS", "SCHEDULED");
    const protocol = new DatasetBuilder(explicit);
    protocol.text(0x0008, 0x0100, "SH", item.modality);
    protocol.text(0x0008, 0x0104, "LO", item.requestedProcedureDescription);
    sps.sequence(0x0040, 0x0008, [protocol.build()]);
    builder.sequence(0x0040, 0x0100, [sps.build()]);
    builder.text(0x0040, 0x1003, "SH", item.priority);
    return builder.build();
  }

  private async handleCFind(
    { association, message }: SessionParams,
    command: DimseCommand,
    contextId: number,
    transferSyntax: string,
  ): Promise<void> {
    const sopClassUid = readUiField(command, "00000002") ?? "";
    const respond = (status: number, hasDataset = false): Promise<void> =>
      association.send(
        contextId,
        buildCFindRsp({
          messageIdRespondedTo: command.messageId,
          sopClassUid: sopClassUid || MWL_FIND_SOP_CLASS,
          status,
          hasDataset,
        }),
      );
    if (sopClassUid !== MWL_FIND_SOP_CLASS) {
      await respond(DIMSE_STATUS.SOP_CLASS_NOT_SUPPORTED);
      return;
    }
    const dataset = message.dataset
      ? parseDataset(message.dataset, transferSyntax)
      : {
          elements: new Map<string, Buffer>(),
          sequences: new Map<string, Buffer[]>(),
        };
    const query = this.toMwlQuery(dataset, transferSyntax);
    try {
      const result = await this.mwl.query(query);
      for (const item of result.items) {
        const itemDataset = this.buildMwlDataset(item, transferSyntax);
        await association.send(
          contextId,
          buildCFindRsp({
            messageIdRespondedTo: command.messageId,
            sopClassUid,
            status: DIMSE_STATUS.PENDING,
            hasDataset: true,
          }),
          itemDataset,
        );
      }
      await respond(DIMSE_STATUS.SUCCESS);
    } catch (error) {
      this.logger.warn(
        `[DicomScp] MWL C-FIND failed: ${(error as Error).message}`,
      );
      await respond(DIMSE_STATUS.OUT_OF_RESOURCES);
    }
  }

  private async handleCStore(
    params: SessionParams,
    command: DimseCommand,
    contextId: number,
    transferSyntax: string,
  ): Promise<void> {
    const { association, message } = params;
    const sopClassUid = readUiField(command, "00000002") ?? "";
    const sopInstanceUid = readUiField(command, "00001000") ?? "";
    const respond = (status: number): Promise<void> =>
      association.send(
        contextId,
        buildCStoreRsp({
          messageIdRespondedTo: command.messageId,
          sopClassUid,
          sopInstanceUid,
          status,
        }),
      );
    if (!this.dimse.supportsStorageSopClass(sopClassUid)) {
      await respond(DIMSE_STATUS.SOP_CLASS_NOT_SUPPORTED);
      return;
    }
    if (!sopInstanceUid) {
      await respond(DIMSE_STATUS.MISSING_ATTRIBUTE);
      return;
    }
    if (!message.dataset || message.dataset.length === 0) {
      await respond(DIMSE_STATUS.CANNOT_UNDERSTAND);
      return;
    }
    const dataset = parseDataset(message.dataset, transferSyntax);
    const studyInstanceUid = readDatasetUi(dataset, "0020000d");
    if (!studyInstanceUid) {
      await respond(DIMSE_STATUS.PROCESSING_FAILURE);
      return;
    }
    const seriesInstanceUid =
      readDatasetUi(dataset, "0020000e") ?? `${studyInstanceUid}.1`;
    const modality = readDatasetText(dataset, "00080060") ?? "OT";
    try {
      await this.dimse.cStoreIncoming({
        sopClassUid,
        sopInstanceUid,
        studyInstanceUid,
        seriesInstanceUid,
        modality,
        transferSyntax,
        dataset: message.dataset,
        patientId: readDatasetText(dataset, "00100020"),
        patientName: readDatasetText(dataset, "00100010"),
        accessionNumber: readDatasetText(dataset, "00080050"),
      });
      await respond(DIMSE_STATUS.SUCCESS);
      void this.dimse
        .maybeRequestStorageCommitment([studyInstanceUid])
        .catch((error: Error) =>
          this.logger.warn(
            `[DicomScp] storage commitment failed: ${error.message}`,
          ),
        );
    } catch (error) {
      this.logger.warn(
        `[DicomScp] C-STORE ${sopInstanceUid} failed: ${(error as Error).message}`,
      );
      await respond(DIMSE_STATUS.OUT_OF_RESOURCES);
    }
  }

  private mppsStatus(
    dataset: ParsedDataset,
  ): "IN_PROGRESS" | "COMPLETED" | "DISCONTINUED" | undefined {
    const raw = readDatasetText(dataset, "00400252")?.toUpperCase();
    if (!raw) return undefined;
    if (raw.includes("IN PROGRESS") || raw === "IN_PROGRESS")
      return "IN_PROGRESS";
    if (raw.startsWith("COMPLETED")) return "COMPLETED";
    if (raw.startsWith("DISCONTINUED")) return "DISCONTINUED";
    return undefined;
  }

  private generateUid(): string {
    const random = BigInt("0x" + randomBytes(16).toString("hex"));
    return `2.25.${random.toString()}`;
  }

  private rememberMppsLink(instanceUid: string, link: MppsLink): void {
    if (this.mppsLinks.size >= MAX_MPPS_LINKS) {
      const oldest = this.mppsLinks.keys().next().value;
      if (oldest) this.mppsLinks.delete(oldest);
    }
    this.mppsLinks.set(instanceUid, link);
  }

  private async handleNCreate(
    { association, message }: SessionParams,
    command: DimseCommand,
    contextId: number,
    transferSyntax: string,
  ): Promise<void> {
    const sopClassUid = readUiField(command, "00000002") ?? "";
    const instanceUid = readUiField(command, "00001000") || this.generateUid();
    const respond = (status: number): Promise<void> =>
      association.send(
        contextId,
        buildNCreateRsp({
          messageIdRespondedTo: command.messageId,
          sopClassUid: sopClassUid || MPPS_SOP_CLASS,
          sopInstanceUid: instanceUid,
          status,
        }),
      );
    if (sopClassUid !== MPPS_SOP_CLASS) {
      await respond(DIMSE_STATUS.SOP_CLASS_NOT_SUPPORTED);
      return;
    }
    if (!message.dataset) {
      await respond(DIMSE_STATUS.MISSING_ATTRIBUTE);
      return;
    }
    const dataset = parseDataset(message.dataset, transferSyntax);
    const status = this.mppsStatus(dataset);
    if (!status) {
      await respond(
        readDatasetText(dataset, "00400252")
          ? DIMSE_STATUS.INVALID_ATTRIBUTE_VALUE
          : DIMSE_STATUS.MISSING_ATTRIBUTE,
      );
      return;
    }
    const studyUid =
      readDatasetUi(dataset, "0020000d") ??
      readDatasetText(dataset, "00080050") ??
      instanceUid;
    const accessionNumber = readDatasetText(dataset, "00080050");
    const requestedProcedureId = readDatasetText(dataset, "00401001");
    try {
      const examId = await this.dimse.resolveExamIdByStudyUid(studyUid);
      const record = await this.dimse.createOrUpdateMpps({
        studyUid,
        status,
        accessionNumber,
        requestedProcedureId,
        examId: examId ?? undefined,
      });
      this.rememberMppsLink(instanceUid, {
        studyUid,
        accessionNumber,
        requestedProcedureId,
        examId: record.examId,
        status,
      });
      await respond(DIMSE_STATUS.SUCCESS);
    } catch (error) {
      this.logger.warn(
        `[DicomScp] MPPS N-CREATE failed: ${(error as Error).message}`,
      );
      await respond(DIMSE_STATUS.PROCESSING_FAILURE);
    }
  }

  private async handleNSet(
    { association, message }: SessionParams,
    command: DimseCommand,
    contextId: number,
    transferSyntax: string,
  ): Promise<void> {
    const sopClassUid = readUiField(command, "00000003") ?? MPPS_SOP_CLASS;
    const instanceUid = readUiField(command, "00001001") ?? "";
    const respond = (status: number): Promise<void> =>
      association.send(
        contextId,
        buildNSetRsp({
          messageIdRespondedTo: command.messageId,
          sopClassUid,
          sopInstanceUid: instanceUid,
          status,
        }),
      );
    if (sopClassUid !== MPPS_SOP_CLASS) {
      await respond(DIMSE_STATUS.SOP_CLASS_NOT_SUPPORTED);
      return;
    }
    if (!instanceUid) {
      await respond(DIMSE_STATUS.MISSING_ATTRIBUTE);
      return;
    }
    if (!message.dataset) {
      await respond(DIMSE_STATUS.MISSING_ATTRIBUTE);
      return;
    }
    const dataset = parseDataset(message.dataset, transferSyntax);
    const status = this.mppsStatus(dataset);
    if (!status) {
      await respond(
        readDatasetText(dataset, "00400252")
          ? DIMSE_STATUS.INVALID_ATTRIBUTE_VALUE
          : DIMSE_STATUS.MISSING_ATTRIBUTE,
      );
      return;
    }
    const link = this.mppsLinks.get(instanceUid);
    const studyUid =
      readDatasetUi(dataset, "0020000d") ?? link?.studyUid ?? instanceUid;
    const accessionNumber =
      readDatasetText(dataset, "00080050") ?? link?.accessionNumber;
    const requestedProcedureId =
      readDatasetText(dataset, "00401001") ?? link?.requestedProcedureId;
    try {
      const examId =
        link?.examId ?? (await this.dimse.resolveExamIdByStudyUid(studyUid));
      const record = await this.dimse.createOrUpdateMpps({
        studyUid,
        status,
        accessionNumber,
        requestedProcedureId,
        examId: examId ?? undefined,
      });
      this.rememberMppsLink(instanceUid, {
        studyUid,
        accessionNumber,
        requestedProcedureId,
        examId: record.examId,
        status,
      });
      await respond(DIMSE_STATUS.SUCCESS);
    } catch (error) {
      this.logger.warn(
        `[DicomScp] MPPS N-SET failed: ${(error as Error).message}`,
      );
      await respond(DIMSE_STATUS.PROCESSING_FAILURE);
    }
  }
}

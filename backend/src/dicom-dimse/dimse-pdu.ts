/**
 * [v3.0.6.17-3] 最小 DICOM UL (Upper Layer) + DIMSE SCU 实现。
 * 支持: A-ASSOCIATE-RQ/AC/RJ, P-DATA-TF (命令集 + 数据集 PDV), A-RELEASE, A-ABORT。
 * DIMSE 命令: C-ECHO / C-STORE / C-MOVE / N-ACTION; 数据集: 隐式 VR 小端。
 * 不依赖第三方 DICOM 库, 用于真实协议交互 (替代裸 socket 写字节 / 模拟进度)。
 */
import * as net from "node:net";

export const DICOM_APPLICATION_CONTEXT = "1.2.840.10008.3.1.1.1";
export const VERIFICATION_SOP_CLASS = "1.2.840.10008.1.1";
export const STUDY_ROOT_MOVE_SOP_CLASS = "1.2.840.10008.5.1.4.1.2.2.2";
export const STORAGE_COMMITMENT_PUSH_SOP_CLASS = "1.2.840.10008.1.20.1";
export const IMPLICIT_VR_LE = "1.2.840.10008.1.2";
export const EXPLICIT_VR_LE = "1.2.840.10008.1.2.1";

const IMPLEMENTATION_CLASS_UID = "1.2.840.114350.1.13.999.1";
const IMPLEMENTATION_VERSION_NAME = "G005RIS_DIMSE_306";

export const DIMSE_STATUS = {
  SUCCESS: 0x0000,
  PENDING: 0xff00,
  CANCEL: 0xfe00,
  MOVE_DESTINATION_UNKNOWN: 0xa801,
  OUT_OF_RESOURCES: 0xa700,
  SOP_CLASS_NOT_SUPPORTED: 0x0122,
  CANNOT_UNDERSTAND: 0xc000,
  WARNING: 0xb000,
} as const;

export interface PresentationContextProposal {
  id: number;
  abstractSyntax: string;
  transferSyntaxes: string[];
}

export interface AssociationOptions {
  host: string;
  port: number;
  callingAe: string;
  calledAe: string;
  presentationContexts: PresentationContextProposal[];
  timeoutMs?: number;
}

export interface DimseCommand {
  commandField: number;
  status: number;
  messageId: number;
  messageIdRespondedTo: number;
  hasDataset: boolean;
  fields: Map<string, Buffer>;
}

export interface DimseMessage {
  command: DimseCommand;
  dataset?: Buffer;
  contextId: number;
}

interface Pdu {
  type: number;
  body: Buffer;
}

const LONG_VRS = new Set([
  "OB",
  "OD",
  "OF",
  "OL",
  "OW",
  "SQ",
  "UC",
  "UN",
  "UR",
]);

function pdu(type: number, body: Buffer): Buffer {
  const head = Buffer.alloc(6);
  head[0] = type;
  head.writeUInt32BE(body.length, 2);
  return Buffer.concat([head, body]);
}

function item(type: number, payload: Buffer): Buffer {
  const head = Buffer.from([
    type,
    0x00,
    (payload.length >> 8) & 0xff,
    payload.length & 0xff,
  ]);
  return Buffer.concat([head, payload]);
}

function uiValue(uid: string): Buffer {
  const raw = Buffer.from(uid, "ascii");
  return raw.length % 2 === 0 ? raw : Buffer.concat([raw, Buffer.from([0])]);
}

function aeTitle(ae: string): Buffer {
  const buf = Buffer.alloc(16, 0x20);
  Buffer.from(String(ae ?? "").slice(0, 16), "ascii").copy(buf);
  return buf;
}

export function buildAssociateRq(options: AssociationOptions): Buffer {
  const applicationContext = item(
    0x10,
    Buffer.from(DICOM_APPLICATION_CONTEXT, "ascii"),
  );
  const contexts = options.presentationContexts.map((ctx) =>
    item(
      0x20,
      Buffer.concat([
        Buffer.from([ctx.id, 0x00, 0x00, 0x00]),
        item(0x30, Buffer.from(ctx.abstractSyntax, "ascii")),
        ...ctx.transferSyntaxes.map((ts) =>
          item(0x40, Buffer.from(ts, "ascii")),
        ),
      ]),
    ),
  );
  const maxLength = Buffer.alloc(4);
  maxLength.writeUInt32BE(16384 * 16, 0);
  const userInfo = item(
    0x50,
    Buffer.concat([
      item(0x51, maxLength),
      item(0x52, Buffer.from(IMPLEMENTATION_CLASS_UID, "ascii")),
      item(0x55, Buffer.from(IMPLEMENTATION_VERSION_NAME, "ascii")),
    ]),
  );
  const body = Buffer.concat([
    Buffer.from([0x00, 0x01, 0x00, 0x00]),
    aeTitle(options.calledAe),
    aeTitle(options.callingAe),
    Buffer.alloc(32, 0),
    applicationContext,
    ...contexts,
    userInfo,
  ]);
  return pdu(0x01, body);
}

export interface AssociateAcResult {
  contexts: Map<number, { result: number; transferSyntax: string }>;
  maxPdu: number;
}

export function parseAssociateAc(body: Buffer): AssociateAcResult {
  const contexts = new Map<
    number,
    { result: number; transferSyntax: string }
  >();
  let maxPdu = 16384;
  let offset = 2 + 2 + 16 + 16 + 32;
  while (offset + 4 <= body.length) {
    const type = body[offset]!;
    const length = body.readUInt16BE(offset + 2);
    offset += 4;
    const payload = body.subarray(offset, offset + length);
    offset += length;
    if (type === 0x21) {
      if (payload.length < 8) continue;
      const id = payload[0]!;
      const result = payload[3]!;
      const tsType = payload[4];
      const tsLength = payload.readUInt16BE(6);
      const transferSyntax =
        tsType === 0x40
          ? payload
              .subarray(8, 8 + tsLength)
              .toString("ascii")
              .replace(/\0+$/, "")
              .trim()
          : "";
      contexts.set(id, { result, transferSyntax });
    } else if (type === 0x50) {
      let sub = 0;
      while (sub + 4 <= payload.length) {
        const subType = payload[sub]!;
        const subLength = payload.readUInt16BE(sub + 2);
        sub += 4;
        if (subType === 0x51 && subLength >= 4)
          maxPdu = payload.readUInt32BE(sub);
        sub += subLength;
      }
    }
  }
  return { contexts, maxPdu };
}

export function parseAssociateRj(body: Buffer): {
  result: number;
  source: number;
  reason: number;
} {
  return { result: body[1] ?? 0, source: body[2] ?? 0, reason: body[3] ?? 0 };
}

function commandElement(group: number, element: number, value: Buffer): Buffer {
  const padded =
    value.length % 2 === 0 ? value : Buffer.concat([value, Buffer.from([0])]);
  const head = Buffer.alloc(8);
  head.writeUInt16LE(group, 0);
  head.writeUInt16LE(element, 2);
  head.writeUInt32LE(padded.length, 4);
  return Buffer.concat([head, padded]);
}

function us(value: number): Buffer {
  const buf = Buffer.alloc(2);
  buf.writeUInt16LE(value & 0xffff, 0);
  return buf;
}

function commandSet(elements: Buffer[]): Buffer {
  const rest = Buffer.concat(elements);
  const groupLength = commandElement(
    0x0000,
    0x0000,
    (() => {
      const buf = Buffer.alloc(4);
      buf.writeUInt32LE(rest.length, 0);
      return buf;
    })(),
  );
  return Buffer.concat([groupLength, rest]);
}

export function buildCEchoRq(
  messageId: number,
  affectedSopClassUid = VERIFICATION_SOP_CLASS,
): Buffer {
  return commandSet([
    commandElement(0x0000, 0x0002, uiValue(affectedSopClassUid)),
    commandElement(0x0000, 0x0100, us(0x0030)),
    commandElement(0x0000, 0x0110, us(messageId)),
    commandElement(0x0000, 0x0800, us(0x0101)),
  ]);
}

export function buildCEchoRsp(
  messageIdRespondedTo: number,
  status: number,
  affectedSopClassUid = VERIFICATION_SOP_CLASS,
): Buffer {
  return commandSet([
    commandElement(0x0000, 0x0002, uiValue(affectedSopClassUid)),
    commandElement(0x0000, 0x0100, us(0x8030)),
    commandElement(0x0000, 0x0120, us(messageIdRespondedTo)),
    commandElement(0x0000, 0x0800, us(0x0101)),
    commandElement(0x0000, 0x0900, us(status)),
  ]);
}

export function buildCStoreRq(params: {
  messageId: number;
  sopClassUid: string;
  sopInstanceUid: string;
  priority?: number;
}): Buffer {
  return commandSet([
    commandElement(0x0000, 0x0002, uiValue(params.sopClassUid)),
    commandElement(0x0000, 0x0100, us(0x0001)),
    commandElement(0x0000, 0x0110, us(params.messageId)),
    commandElement(0x0000, 0x0700, us(params.priority ?? 0x0000)),
    commandElement(0x0000, 0x0800, us(0x0001)),
    commandElement(0x0000, 0x1000, uiValue(params.sopInstanceUid)),
  ]);
}

export function buildCStoreRsp(params: {
  messageIdRespondedTo: number;
  sopClassUid: string;
  sopInstanceUid: string;
  status: number;
}): Buffer {
  return commandSet([
    commandElement(0x0000, 0x0002, uiValue(params.sopClassUid)),
    commandElement(0x0000, 0x0100, us(0x8001)),
    commandElement(0x0000, 0x0120, us(params.messageIdRespondedTo)),
    commandElement(0x0000, 0x0800, us(0x0101)),
    commandElement(0x0000, 0x0900, us(params.status)),
    commandElement(0x0000, 0x1000, uiValue(params.sopInstanceUid)),
  ]);
}

export function buildCMoveRq(params: {
  messageId: number;
  moveDestination: string;
  requestedSopClassUid?: string;
  priority?: number;
}): Buffer {
  return commandSet([
    commandElement(
      0x0000,
      0x0003,
      uiValue(params.requestedSopClassUid ?? STUDY_ROOT_MOVE_SOP_CLASS),
    ),
    commandElement(0x0000, 0x0100, us(0x0016)),
    commandElement(0x0000, 0x0110, us(params.messageId)),
    commandElement(0x0000, 0x0700, us(params.priority ?? 0x0000)),
    commandElement(0x0000, 0x0800, us(0x0001)),
    commandElement(
      0x0000,
      0x1030,
      Buffer.from(params.moveDestination, "ascii"),
    ),
  ]);
}

export function buildNActionRq(params: {
  messageId: number;
  sopClassUid: string;
  sopInstanceUid: string;
  actionTypeId?: number;
}): Buffer {
  return commandSet([
    commandElement(0x0000, 0x0003, uiValue(params.sopClassUid)),
    commandElement(0x0000, 0x0100, us(0x0130)),
    commandElement(0x0000, 0x0110, us(params.messageId)),
    commandElement(0x0000, 0x0800, us(0x0001)),
    commandElement(0x0000, 0x1001, uiValue(params.sopInstanceUid)),
    commandElement(0x0000, 0x1008, us(params.actionTypeId ?? 1)),
  ]);
}

export function buildNActionRsp(params: {
  messageIdRespondedTo: number;
  sopClassUid: string;
  sopInstanceUid: string;
  status?: number;
  actionTypeId?: number;
}): Buffer {
  return commandSet([
    commandElement(0x0000, 0x0002, uiValue(params.sopClassUid)),
    commandElement(0x0000, 0x0100, us(0x8130)),
    commandElement(0x0000, 0x0120, us(params.messageIdRespondedTo)),
    commandElement(0x0000, 0x0800, us(0x0101)),
    commandElement(0x0000, 0x0900, us(params.status ?? 0x0000)),
    commandElement(0x0000, 0x1000, uiValue(params.sopInstanceUid)),
    commandElement(0x0000, 0x1002, us(params.actionTypeId ?? 1)),
  ]);
}

export function buildCMoveRsp(params: {
  messageIdRespondedTo: number;
  status: number;
  completed?: number;
  failed?: number;
  remaining?: number;
  warning?: number;
}): Buffer {
  const elements = [
    commandElement(0x0000, 0x0003, uiValue(STUDY_ROOT_MOVE_SOP_CLASS)),
    commandElement(0x0000, 0x0100, us(0x8016)),
    commandElement(0x0000, 0x0120, us(params.messageIdRespondedTo)),
    commandElement(0x0000, 0x0800, us(0x0101)),
    commandElement(0x0000, 0x0900, us(params.status)),
  ];
  if (params.completed !== undefined)
    elements.push(commandElement(0x0000, 0x1021, us(params.completed)));
  if (params.failed !== undefined)
    elements.push(commandElement(0x0000, 0x1022, us(params.failed)));
  if (params.remaining !== undefined)
    elements.push(commandElement(0x0000, 0x1020, us(params.remaining)));
  if (params.warning !== undefined)
    elements.push(commandElement(0x0000, 0x1023, us(params.warning)));
  return commandSet(elements);
}

export function buildNEventReportRsp(params: {
  messageIdRespondedTo: number;
  sopClassUid: string;
  sopInstanceUid: string;
  eventTypeId?: number;
  status?: number;
}): Buffer {
  return commandSet([
    commandElement(0x0000, 0x0002, uiValue(params.sopClassUid)),
    commandElement(0x0000, 0x0100, us(0x8100)),
    commandElement(0x0000, 0x0120, us(params.messageIdRespondedTo)),
    commandElement(0x0000, 0x0800, us(0x0101)),
    commandElement(0x0000, 0x0900, us(params.status ?? 0x0000)),
    commandElement(0x0000, 0x1000, uiValue(params.sopInstanceUid)),
    commandElement(0x0000, 0x1002, us(params.eventTypeId ?? 1)),
  ]);
}

export function parseCommand(buffer: Buffer): DimseCommand {
  const fields = new Map<string, Buffer>();
  let offset = 0;
  while (offset + 8 <= buffer.length) {
    const group = buffer.readUInt16LE(offset);
    const element = buffer.readUInt16LE(offset + 2);
    const length = buffer.readUInt32LE(offset + 4);
    offset += 8;
    if (offset + length > buffer.length) break;
    fields.set(
      `${group.toString(16).padStart(4, "0")}${element.toString(16).padStart(4, "0")}`,
      buffer.subarray(offset, offset + length),
    );
    offset += length;
  }
  const readUs = (tag: string): number => {
    const value = fields.get(tag);
    return value && value.length >= 2 ? value.readUInt16LE(0) : 0;
  };
  return {
    commandField: readUs("00000100"),
    status: readUs("00000900"),
    messageId: readUs("00000110"),
    messageIdRespondedTo: readUs("00000120"),
    hasDataset: readUs("00000800") !== 0x0101,
    fields,
  };
}

export function readUiField(
  command: DimseCommand,
  tag: string,
): string | undefined {
  const value = command.fields.get(tag);
  if (!value) return undefined;
  return value.toString("ascii").replace(/\0+$/, "").trim();
}

export function readUsField(command: DimseCommand, tag: string): number {
  const value = command.fields.get(tag);
  return value && value.length >= 2 ? value.readUInt16LE(0) : 0;
}

function datasetElement(group: number, element: number, value: Buffer): Buffer {
  const padded =
    value.length % 2 === 0 ? value : Buffer.concat([value, Buffer.from([0])]);
  const head = Buffer.alloc(8);
  head.writeUInt16LE(group, 0);
  head.writeUInt16LE(element, 2);
  head.writeUInt32LE(padded.length, 4);
  return Buffer.concat([head, padded]);
}

function sequenceElement(
  group: number,
  element: number,
  items: Buffer[],
): Buffer {
  const body = Buffer.concat(
    items.map((entry) => {
      const head = Buffer.alloc(8);
      head.writeUInt16LE(0xfffe, 0);
      head.writeUInt16LE(0xe000, 2);
      head.writeUInt32LE(entry.length, 4);
      return Buffer.concat([head, entry]);
    }),
  );
  return datasetElement(group, element, body);
}

export function buildMoveIdentifier(
  level: "STUDY" | "SERIES" | "IMAGE",
  uids: {
    studyInstanceUid?: string;
    seriesInstanceUid?: string;
    sopInstanceUid?: string;
  },
): Buffer {
  const parts: Buffer[] = [
    datasetElement(0x0008, 0x0052, Buffer.from(level, "ascii")),
  ];
  if (uids.studyInstanceUid)
    parts.push(datasetElement(0x0020, 0x000d, uiValue(uids.studyInstanceUid)));
  if (uids.seriesInstanceUid)
    parts.push(datasetElement(0x0020, 0x000e, uiValue(uids.seriesInstanceUid)));
  if (uids.sopInstanceUid)
    parts.push(datasetElement(0x0008, 0x0018, uiValue(uids.sopInstanceUid)));
  return Buffer.concat(parts);
}

export function buildStorageCommitmentDataset(
  transactionUid: string,
  references: Array<{ sopClassUid: string; sopInstanceUid: string }>,
): Buffer {
  const items = references.map((ref) =>
    Buffer.concat([
      datasetElement(0x0008, 0x1150, uiValue(ref.sopClassUid)),
      datasetElement(0x0008, 0x1155, uiValue(ref.sopInstanceUid)),
    ]),
  );
  return Buffer.concat([
    datasetElement(0x0008, 0x1195, uiValue(transactionUid)),
    sequenceElement(0x0008, 0x1199, items),
  ]);
}

export interface ParsedDataset {
  elements: Map<string, Buffer>;
  sequences: Map<string, Buffer[]>;
}

export function parseImplicitDataset(buffer: Buffer): ParsedDataset {
  const elements = new Map<string, Buffer>();
  const sequences = new Map<string, Buffer[]>();
  let offset = 0;
  while (offset + 8 <= buffer.length) {
    const group = buffer.readUInt16LE(offset);
    const element = buffer.readUInt16LE(offset + 2);
    const length = buffer.readUInt32LE(offset + 4);
    offset += 8;
    if (offset + length > buffer.length) break;
    const value = buffer.subarray(offset, offset + length);
    offset += length;
    const tag = `${group.toString(16).padStart(4, "0")}${element.toString(16).padStart(4, "0")}`;
    if (group === 0xfffe) continue;
    elements.set(tag, value);
    if (length !== 0xffffffff && isLikelySequence(value)) {
      const items = parseSequenceItems(value);
      if (items.length > 0) sequences.set(tag, items);
    }
  }
  return { elements, sequences };
}

function isLikelySequence(value: Buffer): boolean {
  return (
    value.length >= 8 &&
    value.readUInt16LE(0) === 0xfffe &&
    value.readUInt16LE(2) === 0xe000
  );
}

function parseSequenceItems(value: Buffer): Buffer[] {
  const items: Buffer[] = [];
  let offset = 0;
  while (offset + 8 <= value.length) {
    const group = value.readUInt16LE(offset);
    const element = value.readUInt16LE(offset + 2);
    const length = value.readUInt32LE(offset + 4);
    offset += 8;
    if (group !== 0xfffe || element !== 0xe000) break;
    if (length === 0xffffffff) break;
    if (offset + length > value.length) break;
    items.push(value.subarray(offset, offset + length));
    offset += length;
  }
  return items;
}

export function readDatasetUi(
  dataset: ParsedDataset,
  tag: string,
): string | undefined {
  const value = dataset.elements.get(tag);
  return value ? value.toString("ascii").replace(/\0+$/, "").trim() : undefined;
}

export interface StorageCommitmentEventReport {
  transactionUid?: string;
  referenced: Array<{ sopClassUid: string; sopInstanceUid: string }>;
  failed: Array<{
    sopClassUid: string;
    sopInstanceUid: string;
    failureReason: number;
  }>;
}

export function parseStorageCommitmentEventReport(
  buffer: Buffer,
): StorageCommitmentEventReport {
  const dataset = parseImplicitDataset(buffer);
  const transactionUid = readDatasetUi(dataset, "00081195");
  const mapRefs = (
    tag: string,
  ): Array<{ sopClassUid: string; sopInstanceUid: string }> =>
    (dataset.sequences.get(tag) ?? []).map((item) => {
      const parsed = parseImplicitDataset(item);
      return {
        sopClassUid: readDatasetUi(parsed, "00081150") ?? "",
        sopInstanceUid: readDatasetUi(parsed, "00081155") ?? "",
      };
    });
  const failed = (dataset.sequences.get("00081198") ?? []).map((item) => {
    const parsed = parseImplicitDataset(item);
    const reason = parsed.elements.get("00081197");
    return {
      sopClassUid: readDatasetUi(parsed, "00081150") ?? "",
      sopInstanceUid: readDatasetUi(parsed, "00081155") ?? "",
      failureReason: reason && reason.length >= 2 ? reason.readUInt16LE(0) : 0,
    };
  });
  return { transactionUid, referenced: mapRefs("00081199"), failed };
}

export function extractDatasetFromPart10(buffer: Buffer): Buffer {
  if (buffer.length < 132 || buffer.toString("ascii", 128, 132) !== "DICM")
    return buffer;
  let offset = 132;
  while (offset + 8 <= buffer.length) {
    const group = buffer.readUInt16LE(offset);
    if (group !== 0x0002) break;
    const vr = buffer.toString("ascii", offset + 4, offset + 6);
    let length: number;
    let headerLength = 8;
    if (LONG_VRS.has(vr)) {
      if (offset + 12 > buffer.length) return buffer.subarray(buffer.length);
      length = buffer.readUInt32LE(offset + 8);
      headerLength = 12;
    } else {
      length = buffer.readUInt16LE(offset + 6);
    }
    offset += headerLength + length;
  }
  if (offset > buffer.length) return buffer.subarray(buffer.length);
  return buffer.subarray(offset);
}

interface PendingPdu {
  resolve: (value: Pdu) => void;
  reject: (error: Error) => void;
  timer: NodeJS.Timeout;
}

export class DimseAssociation {
  private buffer = Buffer.alloc(0);
  private readonly pending: PendingPdu[] = [];
  private closedError: Error | null = null;
  private commandBuffer = Buffer.alloc(0);
  private dataBuffer = Buffer.alloc(0);
  private dataLast = false;
  private contexts = new Map<
    number,
    { result: number; transferSyntax: string }
  >();
  private maxPdu = 16384;
  private readonly abstractToContext = new Map<string, number>();

  private constructor(
    private readonly socket: net.Socket,
    private readonly options: AssociationOptions,
  ) {
    socket.on("data", (chunk: Buffer) => {
      this.buffer = Buffer.concat([this.buffer, chunk]);
      this.drain();
    });
    socket.on("error", (error: Error) => this.fail(error));
    socket.on("close", () => this.fail(new Error("DICOM association closed")));
  }

  static async open(options: AssociationOptions): Promise<DimseAssociation> {
    const timeoutMs = options.timeoutMs ?? 5000;
    const socket = net.connect({ host: options.host, port: options.port });
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        socket.destroy();
        reject(
          new Error(
            `连接 ${options.host}:${options.port} 超时 (${timeoutMs}ms)`,
          ),
        );
      }, timeoutMs);
      socket.once("connect", () => {
        clearTimeout(timer);
        resolve();
      });
      socket.once("error", (error: Error) => {
        clearTimeout(timer);
        reject(error);
      });
    });
    const association = new DimseAssociation(socket, options);
    for (const ctx of options.presentationContexts)
      association.abstractToContext.set(ctx.abstractSyntax, ctx.id);
    socket.write(buildAssociateRq(options));
    let response: Pdu;
    try {
      response = await association.nextPdu(timeoutMs);
    } catch (error) {
      socket.destroy();
      throw error;
    }
    if (response.type === 0x03) {
      const rj = parseAssociateRj(response.body);
      socket.destroy();
      throw new Error(
        `A-ASSOCIATE-RJ (result=${rj.result} source=${rj.source} reason=${rj.reason})`,
      );
    }
    if (response.type === 0x07) {
      socket.destroy();
      throw new Error("A-ABORT: 对端拒绝关联");
    }
    if (response.type !== 0x02) {
      socket.destroy();
      throw new Error(
        `期望 A-ASSOCIATE-AC, 实际 PDU type=0x${response.type.toString(16)}`,
      );
    }
    const parsed = parseAssociateAc(response.body);
    association.contexts = parsed.contexts;
    association.maxPdu = Math.max(4096, parsed.maxPdu);
    return association;
  }

  get acceptedContexts(): Map<
    number,
    { result: number; transferSyntax: string }
  > {
    return new Map(this.contexts);
  }

  acceptedContextId(abstractSyntax: string): number | undefined {
    const proposed = this.abstractToContext.get(abstractSyntax);
    if (proposed === undefined) return undefined;
    const accepted = this.contexts.get(proposed);
    return accepted && accepted.result === 0 ? proposed : undefined;
  }

  acceptedTransferSyntax(contextId: number): string | undefined {
    return this.contexts.get(contextId)?.transferSyntax;
  }

  private fail(error: Error): void {
    if (!this.closedError) this.closedError = error;
    while (this.pending.length > 0) {
      const waiter = this.pending.shift()!;
      clearTimeout(waiter.timer);
      waiter.reject(this.closedError);
    }
  }

  private drain(): void {
    while (this.pending.length > 0) {
      if (this.buffer.length < 6) return;
      const length = this.buffer.readUInt32BE(2);
      if (this.buffer.length < 6 + length) return;
      const value: Pdu = {
        type: this.buffer[0]!,
        body: this.buffer.subarray(6, 6 + length),
      };
      this.buffer = this.buffer.subarray(6 + length);
      const waiter = this.pending.shift()!;
      clearTimeout(waiter.timer);
      waiter.resolve(value);
    }
  }

  private nextPdu(timeoutMs: number): Promise<Pdu> {
    if (this.closedError) return Promise.reject(this.closedError);
    return new Promise<Pdu>((resolve, reject) => {
      const timer = setTimeout(() => {
        const index = this.pending.findIndex((entry) => entry.timer === timer);
        if (index >= 0) this.pending.splice(index, 1);
        reject(new Error(`DIMSE 响应超时 (${timeoutMs}ms)`));
      }, timeoutMs);
      this.pending.push({ resolve, reject, timer });
      this.drain();
    });
  }

  private writePdv(contextId: number, header: number, data: Buffer): void {
    const max = Math.max(1024, this.maxPdu - 12);
    if (data.length <= max) {
      const pdv = Buffer.alloc(6 + data.length);
      pdv.writeUInt32BE(data.length, 0);
      pdv[4] = contextId;
      pdv[5] = header | 0x02;
      data.copy(pdv, 6);
      this.socket.write(pdu(0x04, pdv));
      return;
    }
    let offset = 0;
    while (offset < data.length) {
      const chunk = data.subarray(offset, Math.min(offset + max, data.length));
      const last = offset + chunk.length >= data.length;
      const pdv = Buffer.alloc(6 + chunk.length);
      pdv.writeUInt32BE(chunk.length, 0);
      pdv[4] = contextId;
      pdv[5] = header | (last ? 0x02 : 0x00);
      chunk.copy(pdv, 6);
      this.socket.write(pdu(0x04, pdv));
      offset += chunk.length;
    }
  }

  async send(
    contextId: number,
    command: Buffer,
    dataset?: Buffer,
  ): Promise<void> {
    this.writePdv(contextId, 0x01, command);
    if (dataset && dataset.length > 0) this.writePdv(contextId, 0x00, dataset);
  }

  async readMessage(timeoutMs = 30000): Promise<DimseMessage> {
    this.commandBuffer = Buffer.alloc(0);
    this.dataBuffer = Buffer.alloc(0);
    this.dataLast = false;
    let command: DimseCommand | null = null;
    let contextId = 0;
    for (;;) {
      const incoming = await this.nextPdu(timeoutMs);
      if (incoming.type === 0x04) {
        let offset = 0;
        while (offset + 6 <= incoming.body.length) {
          const length = incoming.body.readUInt32BE(offset);
          contextId = incoming.body[offset + 4]!;
          const header = incoming.body[offset + 5]!;
          const data = incoming.body.subarray(offset + 6, offset + 6 + length);
          if (header & 0x01) {
            this.commandBuffer = Buffer.concat([this.commandBuffer, data]);
          } else {
            this.dataBuffer = Buffer.concat([this.dataBuffer, data]);
            if (header & 0x02) this.dataLast = true;
          }
          offset += 6 + length;
        }
        if (!command && this.commandBuffer.length >= 12) {
          const group = this.commandBuffer.readUInt16LE(0);
          const element = this.commandBuffer.readUInt16LE(2);
          const groupLength = this.commandBuffer.readUInt32LE(8);
          if (
            group === 0 &&
            element === 0 &&
            this.commandBuffer.length >= 12 + groupLength
          ) {
            command = parseCommand(
              this.commandBuffer.subarray(0, 12 + groupLength),
            );
            this.commandBuffer = this.commandBuffer.subarray(12 + groupLength);
            if (!command.hasDataset) return { command, contextId };
          }
        }
        if (command && command.hasDataset && this.dataLast) {
          return { command, dataset: this.dataBuffer, contextId };
        }
      } else if (incoming.type === 0x05) {
        this.socket.write(pdu(0x06, Buffer.alloc(4)));
        throw new Error("对端发起 A-RELEASE");
      } else if (incoming.type === 0x07) {
        throw new Error("对端 A-ABORT");
      }
    }
  }

  async release(timeoutMs = 5000): Promise<void> {
    if (this.socket.destroyed) return;
    this.socket.write(pdu(0x05, Buffer.alloc(4)));
    try {
      await this.nextPdu(timeoutMs);
    } catch {
      /* 对端未回 A-RELEASE-RP: 直接关闭 */
    }
    this.socket.destroy();
  }

  abort(): void {
    if (!this.socket.destroyed) {
      this.socket.write(pdu(0x07, Buffer.from([0x00, 0x00, 0x00, 0x00])));
    }
    this.socket.destroy();
  }
}

/**
 * [v3.0.6.17-3] DIMSE PDU / 命令集 / 数据集编解码 spec
 */
import {
  DatasetBuilder,
  buildAssociateAc,
  buildAssociateRq,
  buildAssociateRj,
  buildCEchoRq,
  buildCFindRq,
  buildCFindRsp,
  buildCMoveRq,
  buildCStoreRq,
  buildMoveIdentifier,
  buildNActionRq,
  buildNCreateRq,
  buildNCreateRsp,
  buildNSetRq,
  buildNSetRsp,
  buildStorageCommitmentDataset,
  extractDatasetFromPart10,
  parseAssociateAc,
  parseAssociateRj,
  parseAssociateRq,
  parseCommand,
  parseDataset,
  parseImplicitDataset,
  parseStorageCommitmentEventReport,
  readDatasetText,
  readDatasetUi,
  readUiField,
} from "./dimse-pdu";

describe("dimse-pdu", () => {
  it("C-ECHO-RQ 命令集可解析 (command field / message id / 无数据集)", () => {
    const cmd = parseCommand(buildCEchoRq(7, "1.2.840.10008.1.1"));
    expect(cmd.commandField).toBe(0x0030);
    expect(cmd.messageId).toBe(7);
    expect(cmd.hasDataset).toBe(false);
    expect(readUiField(cmd, "00000002")).toBe("1.2.840.10008.1.1");
  });

  it("C-STORE-RQ 携带 SOP Class/Instance 且声明数据集", () => {
    const cmd = parseCommand(
      buildCStoreRq({
        messageId: 3,
        sopClassUid: "1.2.3",
        sopInstanceUid: "1.2.3.4",
      }),
    );
    expect(cmd.commandField).toBe(0x0001);
    expect(cmd.hasDataset).toBe(true);
    expect(readUiField(cmd, "00001000")).toBe("1.2.3.4");
  });

  it("C-MOVE-RQ 携带 Move Destination", () => {
    const cmd = parseCommand(
      buildCMoveRq({ messageId: 1, moveDestination: "PACS_ARCHIVE" }),
    );
    expect(cmd.commandField).toBe(0x0016);
    expect(cmd.fields.get("00001030")?.toString("ascii")).toBe("PACS_ARCHIVE");
  });

  it("N-ACTION-RQ 携带 Requested SOP Instance UID (Transaction UID)", () => {
    const cmd = parseCommand(
      buildNActionRq({
        messageId: 1,
        sopClassUid: "1.2.840.10008.1.20.1",
        sopInstanceUid: "2.25.123",
      }),
    );
    expect(cmd.commandField).toBe(0x0130);
    expect(readUiField(cmd, "00001001")).toBe("2.25.123");
    expect(cmd.hasDataset).toBe(true);
  });

  it("C-MOVE identifier 数据集: Query/Retrieve Level + Study UID", () => {
    const ds = parseImplicitDataset(
      buildMoveIdentifier("STUDY", { studyInstanceUid: "1.2.3" }),
    );
    expect(readDatasetUi(ds, "00080052")).toBe("STUDY");
    expect(readDatasetUi(ds, "0020000d")).toBe("1.2.3");
  });

  it("Storage Commitment 数据集: Transaction UID + Referenced SOP Sequence", () => {
    const dataset = buildStorageCommitmentDataset("2.25.999", [
      { sopClassUid: "1.2.840.10008.5.1.4.1.1.2", sopInstanceUid: "1.2.3.4" },
    ]);
    const parsed = parseImplicitDataset(dataset);
    expect(readDatasetUi(parsed, "00081195")).toBe("2.25.999");
    const items = parsed.sequences.get("00081199") ?? [];
    expect(items).toHaveLength(1);
    const item = parseImplicitDataset(items[0]!);
    expect(readDatasetUi(item, "00081155")).toBe("1.2.3.4");
  });

  it("N-EVENT-REPORT 数据集解析 (成功序列)", () => {
    const dataset = buildStorageCommitmentDataset("2.25.555", [
      { sopClassUid: "1.2.3", sopInstanceUid: "1.2.3.9" },
    ]);
    const report = parseStorageCommitmentEventReport(dataset);
    expect(report.transactionUid).toBe("2.25.555");
    expect(report.referenced).toEqual([
      { sopClassUid: "1.2.3", sopInstanceUid: "1.2.3.9" },
    ]);
    expect(report.failed).toEqual([]);
  });

  it("Part 10 → dataset: 去除 preamble 与 File Meta", () => {
    const preamble = Buffer.alloc(128, 0);
    const dicm = Buffer.from("DICM", "ascii");
    const metaTag = Buffer.from([0x02, 0x00, 0x10, 0x00]);
    const metaVr = Buffer.from("UI", "ascii");
    const ts = Buffer.from("1.2.840.10008.1.2.1\0", "ascii");
    const metaLen = Buffer.alloc(2);
    metaLen.writeUInt16LE(ts.length, 0);
    const meta = Buffer.concat([metaTag, metaVr, metaLen, ts]);
    const dataset = Buffer.from([
      0x08, 0x00, 0x18, 0x00, 0x04, 0x00, 0x00, 0x00, 0x31, 0x2e, 0x32, 0x33,
    ]);
    const part10 = Buffer.concat([preamble, dicm, meta, dataset]);
    expect(extractDatasetFromPart10(part10).equals(dataset)).toBe(true);
  });

  it("非 Part 10 buffer 原样返回", () => {
    const raw = Buffer.from([1, 2, 3, 4]);
    expect(extractDatasetFromPart10(raw).equals(raw)).toBe(true);
  });
});

describe("dimse-pdu SCP 侧", () => {
  it("A-ASSOCIATE-RQ 解析: AE Title / 上下文 / max PDU", () => {
    const rq = buildAssociateRq({
      host: "127.0.0.1",
      port: 11112,
      callingAe: "CT_SCANNER_01",
      calledAe: "G005RIS_SCP",
      presentationContexts: [
        {
          id: 1,
          abstractSyntax: "1.2.840.10008.5.1.4.31",
          transferSyntaxes: ["1.2.840.10008.1.2", "1.2.840.10008.1.2.1"],
        },
      ],
    });
    const parsed = parseAssociateRq(rq.subarray(6));
    expect(parsed.calledAe).toBe("G005RIS_SCP");
    expect(parsed.callingAe).toBe("CT_SCANNER_01");
    expect(parsed.presentationContexts).toHaveLength(1);
    expect(parsed.presentationContexts[0]!.abstractSyntax).toBe(
      "1.2.840.10008.5.1.4.31",
    );
    expect(parsed.presentationContexts[0]!.transferSyntaxes).toEqual([
      "1.2.840.10008.1.2",
      "1.2.840.10008.1.2.1",
    ]);
    expect(parsed.maxPdu).toBe(16384 * 16);
  });

  it("A-ASSOCIATE-AC 构建后可解析 (accepted / rejected 上下文)", () => {
    const ac = buildAssociateAc({
      calledAe: "G005RIS_SCP",
      callingAe: "CT_SCANNER_01",
      contexts: [
        { id: 1, result: 0, transferSyntax: "1.2.840.10008.1.2" },
        { id: 3, result: 3 },
        { id: 5, result: 4 },
      ],
      maxPdu: 65536,
    });
    const parsed = parseAssociateAc(ac.subarray(6));
    expect(parsed.maxPdu).toBe(65536);
    expect(parsed.contexts.get(1)).toEqual({
      result: 0,
      transferSyntax: "1.2.840.10008.1.2",
    });
    expect(parsed.contexts.get(3)?.result).toBe(3);
    expect(parsed.contexts.get(5)?.result).toBe(4);
  });

  it("A-ASSOCIATE-RJ 编解码", () => {
    const rj = buildAssociateRj({ result: 1, source: 1, reason: 3 });
    expect(parseAssociateRj(rj.subarray(6))).toEqual({
      result: 1,
      source: 1,
      reason: 3,
    });
  });

  it("C-FIND-RQ/RSP 命令集", () => {
    const rq = parseCommand(
      buildCFindRq({
        messageId: 9,
        sopClassUid: "1.2.840.10008.5.1.4.31",
      }),
    );
    expect(rq.commandField).toBe(0x0020);
    expect(rq.hasDataset).toBe(true);
    const pending = parseCommand(
      buildCFindRsp({
        messageIdRespondedTo: 9,
        sopClassUid: "1.2.840.10008.5.1.4.31",
        status: 0xff00,
        hasDataset: true,
      }),
    );
    expect(pending.commandField).toBe(0x8020);
    expect(pending.status).toBe(0xff00);
    expect(pending.hasDataset).toBe(true);
    expect(pending.messageIdRespondedTo).toBe(9);
    const final = parseCommand(
      buildCFindRsp({
        messageIdRespondedTo: 9,
        sopClassUid: "1.2.840.10008.5.1.4.31",
        status: 0x0000,
      }),
    );
    expect(final.hasDataset).toBe(false);
  });

  it("N-CREATE / N-SET 命令集与响应", () => {
    const create = parseCommand(
      buildNCreateRq({
        messageId: 1,
        sopClassUid: "1.2.840.10008.3.1.2.3.3",
      }),
    );
    expect(create.commandField).toBe(0x0140);
    expect(create.hasDataset).toBe(true);
    const createRsp = parseCommand(
      buildNCreateRsp({
        messageIdRespondedTo: 1,
        sopClassUid: "1.2.840.10008.3.1.2.3.3",
        sopInstanceUid: "2.25.123",
        status: 0,
      }),
    );
    expect(createRsp.commandField).toBe(0x8140);
    expect(readUiField(createRsp, "00001000")).toBe("2.25.123");
    const set = parseCommand(
      buildNSetRq({
        messageId: 2,
        sopClassUid: "1.2.840.10008.3.1.2.3.3",
        sopInstanceUid: "2.25.123",
      }),
    );
    expect(set.commandField).toBe(0x0120);
    expect(readUiField(set, "00001001")).toBe("2.25.123");
    const setRsp = parseCommand(
      buildNSetRsp({
        messageIdRespondedTo: 2,
        sopClassUid: "1.2.840.10008.3.1.2.3.3",
        sopInstanceUid: "2.25.123",
        status: 0,
      }),
    );
    expect(setRsp.commandField).toBe(0x8120);
    expect(setRsp.status).toBe(0);
  });

  it("DatasetBuilder 隐式 VR: 元素 + 序列往返", () => {
    const item = new DatasetBuilder(false)
      .text(0x0040, 0x0001, "AE", "CT_SCANNER_01")
      .text(0x0040, 0x0002, "DA", "20261208")
      .build();
    const dataset = new DatasetBuilder(false)
      .text(0x0010, 0x0010, "PN", "张明远")
      .ui(0x0020, 0x000d, "1.2.3.4.5")
      .sequence(0x0040, 0x0100, [item])
      .build();
    const parsed = parseImplicitDataset(dataset);
    expect(readDatasetText(parsed, "00100010")).toBe("张明远");
    expect(readDatasetUi(parsed, "0020000d")).toBe("1.2.3.4.5");
    const sps = parseImplicitDataset(parsed.sequences.get("00400100")![0]!);
    expect(readDatasetText(sps, "00400001")).toBe("CT_SCANNER_01");
    expect(readDatasetText(sps, "00400002")).toBe("20261208");
  });

  it("DatasetBuilder 显式 VR: 元素 + 序列往返", () => {
    const item = new DatasetBuilder(true)
      .text(0x0008, 0x0060, "CS", "MR")
      .build();
    const dataset = new DatasetBuilder(true)
      .text(0x0010, 0x0020, "LO", "P000002")
      .sequence(0x0040, 0x0100, [item])
      .build();
    const parsed = parseDataset(dataset, "1.2.840.10008.1.2.1");
    expect(readDatasetText(parsed, "00100020")).toBe("P000002");
    const sps = parseDataset(
      parsed.sequences.get("00400100")![0]!,
      "1.2.840.10008.1.2.1",
    );
    expect(readDatasetText(sps, "00080060")).toBe("MR");
  });

  it("未定义长度序列解析后继续读取后续元素", () => {
    const part = (group: number, element: number, value: Buffer): Buffer => {
      const head = Buffer.alloc(8);
      head.writeUInt16LE(group, 0);
      head.writeUInt16LE(element, 2);
      head.writeUInt32LE(value.length, 4);
      return Buffer.concat([head, value]);
    };
    const itemHeader = Buffer.alloc(8);
    itemHeader.writeUInt16LE(0xfffe, 0);
    itemHeader.writeUInt16LE(0xe000, 2);
    itemHeader.writeUInt32LE(0xffffffff, 4);
    const itemDelimiter = Buffer.from([0xfe, 0xff, 0x0d, 0xe0, 0, 0, 0, 0]);
    const seqDelimiter = Buffer.from([0xfe, 0xff, 0xdd, 0xe0, 0, 0, 0, 0]);
    const sequenceHead = Buffer.from([
      0x40, 0x00, 0x00, 0x01, 0xff, 0xff, 0xff, 0xff,
    ]);
    const dataset = Buffer.concat([
      sequenceHead,
      itemHeader,
      part(0x0040, 0x0001, Buffer.from("CT01")),
      itemDelimiter,
      seqDelimiter,
      part(0x0010, 0x0010, Buffer.from("TEST^PATIENT")),
    ]);
    const parsed = parseImplicitDataset(dataset);
    expect(readDatasetText(parsed, "00100010")).toBe("TEST^PATIENT");
    const sps = parseImplicitDataset(parsed.sequences.get("00400100")![0]!);
    expect(readDatasetText(sps, "00400001")).toBe("CT01");
  });
});

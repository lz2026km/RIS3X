/**
 * [v3.0.6.17-3] DIMSE PDU / 命令集 / 数据集编解码 spec
 */
import {
  buildCEchoRq,
  buildCMoveRq,
  buildCStoreRq,
  buildMoveIdentifier,
  buildNActionRq,
  buildStorageCommitmentDataset,
  extractDatasetFromPart10,
  parseCommand,
  parseImplicitDataset,
  parseStorageCommitmentEventReport,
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

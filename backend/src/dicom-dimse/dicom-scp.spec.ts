/**
 * [v3.0.6.21-4] DIMSE SCP 集成 spec: 伪 SCU 直连 socket 验证
 * MWL C-FIND / MPPS N-CREATE + N-SET / C-STORE 入库 / 未知 SOP 拒绝 / AE 拒绝 / 畸形 PDU。
 */
import { ConfigService } from "@nestjs/config";
import * as net from "node:net";
import { DicomDimseService } from "./dicom-dimse.service";
import { DicomScpService } from "./dicom-scp.service";
import { MwlService } from "./mwl.service";
import {
  DatasetBuilder,
  DimseAssociation,
  IMPLICIT_VR_LE,
  MPPS_SOP_CLASS,
  MWL_FIND_SOP_CLASS,
  VERIFICATION_SOP_CLASS,
  buildCEchoRq,
  buildCFindRq,
  buildCStoreRq,
  buildNCreateRq,
  buildNSetRq,
  parseDataset,
  readDatasetText,
  readDatasetUi,
  readUiField,
} from "./dimse-pdu";

const makeConfig = (env: Record<string, string> = {}) =>
  ({
    get: jest.fn((key: string, fallback?: unknown) => env[key] ?? fallback),
  }) as never as ConfigService;

const fakeStorage = () => ({
  name: "fake",
  get: jest.fn().mockResolvedValue(Buffer.alloc(0)),
  put: jest.fn().mockResolvedValue(undefined),
  delete: jest.fn(),
  list: jest.fn(),
  stat: jest.fn(),
  testConnection: jest.fn(),
});

const examRow = () => ({
  id: "EX1",
  tenantId: "default",
  accessionNumber: "ACC-EX1",
  patientId: "P1",
  modality: "CT",
  bodyPart: "CHEST",
  state: "ARRIVED",
  priority: "ROUTINE",
  scheduledAt: new Date("2026-12-08T09:00:00.000Z"),
  deviceId: "DEV1",
  timeoutVerified: true,
  studyInstanceUid: "1.2.3.4.5",
  patient: { name: "张明远" },
  device: { name: "CT-01", aeTitle: "CT_SCANNER_01" },
});

const makePrisma = () => {
  let examState = "ARRIVED";
  const exam = examRow();
  return {
    exam: {
      findMany: jest.fn().mockResolvedValue([exam]),
      findFirst: jest.fn().mockResolvedValue({ id: exam.id }),
      findUnique: jest
        .fn()
        .mockImplementation(async () => ({ ...exam, state: examState })),
      update: jest.fn().mockImplementation(async (args: any) => {
        if (args?.data?.state) examState = args.data.state;
        return {};
      }),
    },
    dicomInstance: {
      create: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    auditLog: { create: jest.fn().mockResolvedValue({}) },
    report: {
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue({ id: "R1" }),
    },
  };
};

interface Harness {
  scp: DicomScpService;
  dimse: DicomDimseService;
  mwl: MwlService;
  prisma: ReturnType<typeof makePrisma>;
  storage: ReturnType<typeof fakeStorage>;
  port: number;
}

async function startScp(env: Record<string, string> = {}): Promise<Harness> {
  const prisma = makePrisma();
  const storage = fakeStorage();
  const config = makeConfig({
    DICOM_SCP_ENABLED: "true",
    DICOM_SCP_PORT: "0",
    DICOM_SCP_HOST: "127.0.0.1",
    DICOM_SCP_AE: "TEST_SCP",
    ...env,
  });
  const dimse = new DicomDimseService(
    prisma as never,
    config,
    storage as never,
  );
  const mwl = new MwlService(prisma as never);
  const scp = new DicomScpService(config, dimse, mwl);
  await scp.start();
  const port = scp.getStatus().port;
  return { scp, dimse, mwl, prisma, storage, port };
}

function openScu(
  port: number,
  contexts: Array<{
    id: number;
    abstractSyntax: string;
    transferSyntaxes: string[];
  }>,
  calledAe = "TEST_SCP",
): Promise<DimseAssociation> {
  return DimseAssociation.open({
    host: "127.0.0.1",
    port,
    callingAe: "TEST_SCU",
    calledAe,
    presentationContexts: contexts,
    timeoutMs: 3000,
  });
}

function readFirstChunk(socket: net.Socket): Promise<Buffer> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(Buffer.alloc(0)), 2000);
    const done = (value: Buffer): void => {
      clearTimeout(timer);
      resolve(value);
    };
    socket.once("data", done);
    socket.once("close", () => done(Buffer.alloc(0)));
  });
}

describe("DicomScpService (DIMSE SCP)", () => {
  let harness: Harness;

  afterEach(async () => {
    if (harness) await harness.scp.stop();
  });

  it("scp-status 返回监听地址/端口/AE/连接数", async () => {
    harness = await startScp();
    const status = harness.scp.getStatus();
    expect(status.listening).toBe(true);
    expect(status.aeTitle).toBe("TEST_SCP");
    expect(status.port).toBeGreaterThan(0);
    expect(status.activeConnections).toBe(0);
    expect(status.supportedSopClasses).toContain(MWL_FIND_SOP_CLASS);
    expect(status.supportedSopClasses).toContain(MPPS_SOP_CLASS);
    await harness.scp.stop();
    expect(harness.scp.getStatus().listening).toBe(false);
    harness = undefined as never;
  });

  it("MWL C-FIND: 返回工作列表数据集 (PENDING) 后 FINAL SUCCESS", async () => {
    harness = await startScp();
    const assoc = await openScu(harness.port, [
      {
        id: 1,
        abstractSyntax: MWL_FIND_SOP_CLASS,
        transferSyntaxes: [IMPLICIT_VR_LE],
      },
    ]);
    expect(assoc.acceptedContextId(MWL_FIND_SOP_CLASS)).toBe(1);
    const query = new DatasetBuilder(false)
      .text(0x0008, 0x0060, "CS", "CT")
      .build();
    await assoc.send(
      1,
      buildCFindRq({ messageId: 1, sopClassUid: MWL_FIND_SOP_CLASS }),
      query,
    );
    const pending = await assoc.readMessage(3000);
    expect(pending.command.status).toBe(0xff00);
    expect(pending.dataset).toBeDefined();
    const ds = parseDataset(pending.dataset!, IMPLICIT_VR_LE);
    expect(readDatasetText(ds, "00100010")).toBe("张明远");
    expect(readDatasetUi(ds, "0020000d")).toBe("1.2.3.4.5");
    expect(readDatasetUi(ds, "00080050")).toBe("ACC-EX1");
    const spsItem = ds.sequences.get("00400100")![0]!;
    const sps = parseDataset(spsItem, IMPLICIT_VR_LE);
    expect(readDatasetText(sps, "00400001")).toBe("CT_SCANNER_01");
    expect(readDatasetText(sps, "00080060")).toBe("CT");
    const final = await assoc.readMessage(3000);
    expect(final.command.status).toBe(0x0000);
    expect(final.dataset).toBeUndefined();
    await assoc.release();
  });

  it("MPPS N-CREATE 更新 Exam 状态, N-SET 完成并创建待分配报告", async () => {
    harness = await startScp();
    const assoc = await openScu(harness.port, [
      {
        id: 1,
        abstractSyntax: MPPS_SOP_CLASS,
        transferSyntaxes: [IMPLICIT_VR_LE],
      },
    ]);
    const createDataset = new DatasetBuilder(false)
      .ui(0x0020, 0x000d, "1.2.3.4.5")
      .text(0x0008, 0x0050, "SH", "ACC-EX1")
      .text(0x0008, 0x0060, "CS", "CT")
      .text(0x0040, 0x1001, "SH", "RP-ACC-EX1")
      .text(0x0040, 0x0252, "CS", "IN PROGRESS")
      .build();
    await assoc.send(
      1,
      buildNCreateRq({ messageId: 1, sopClassUid: MPPS_SOP_CLASS }),
      createDataset,
    );
    const createRsp = await assoc.readMessage(3000);
    expect(createRsp.command.status).toBe(0x0000);
    const mppsInstanceUid = readUiField(createRsp.command, "00001000")!;
    expect(mppsInstanceUid).toMatch(/^2\.25\./);
    expect(
      harness.prisma.exam.update.mock.calls.map(
        (call: any[]) => call[0]?.data?.state,
      ),
    ).toContain("IN_PROGRESS");

    const setDataset = new DatasetBuilder(false)
      .text(0x0040, 0x0252, "CS", "COMPLETED")
      .build();
    await assoc.send(
      1,
      buildNSetRq({
        messageId: 2,
        sopClassUid: MPPS_SOP_CLASS,
        sopInstanceUid: mppsInstanceUid,
      }),
      setDataset,
    );
    const setRsp = await assoc.readMessage(3000);
    expect(setRsp.command.status).toBe(0x0000);
    expect(
      harness.prisma.exam.update.mock.calls.map(
        (call: any[]) => call[0]?.data?.state,
      ),
    ).toContain("COMPLETED");
    expect(harness.prisma.report.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          examId: "EX1",
          state: "PENDING_ASSIGNMENT",
        }),
      }),
    );
    await assoc.release();
  });

  it("C-STORE 接收显式 VR 数据集并入库 (关联 examId)", async () => {
    harness = await startScp();
    const sopClassUid = "1.2.840.10008.5.1.4.1.1.2";
    const sopInstanceUid = "1.2.3.4.5.1.1";
    const assoc = await openScu(harness.port, [
      {
        id: 1,
        abstractSyntax: sopClassUid,
        transferSyntaxes: ["1.2.840.10008.1.2.1"],
      },
    ]);
    const dataset = new DatasetBuilder(true)
      .text(0x0008, 0x0060, "CS", "CT")
      .ui(0x0020, 0x000d, "1.2.3.4.5")
      .ui(0x0020, 0x000e, "1.2.3.4.5.1")
      .ui(0x0008, 0x0018, sopInstanceUid)
      .text(0x0010, 0x0020, "LO", "P1")
      .build();
    await assoc.send(
      1,
      buildCStoreRq({ messageId: 1, sopClassUid, sopInstanceUid }),
      dataset,
    );
    const rsp = await assoc.readMessage(3000);
    expect(rsp.command.status).toBe(0x0000);
    expect(harness.storage.put).toHaveBeenCalledWith(
      "1.2.3.4.5/1.2.3.4.5.1/1.2.3.4.5.1.1.dcm",
      expect.any(Buffer),
      expect.objectContaining({ contentType: "application/dicom" }),
    );
    expect(harness.prisma.dicomInstance.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          studyInstanceUid: "1.2.3.4.5",
          sopInstanceUid,
          examId: "EX1",
        }),
      }),
    );
    await assoc.release();
  });

  it("未知 SOP class: 关联上下文被拒 (result=3), C-STORE 命令返回 0x0122", async () => {
    harness = await startScp();
    const unknown = "9.9.9.9.9";
    const rejected = await openScu(harness.port, [
      { id: 1, abstractSyntax: unknown, transferSyntaxes: [IMPLICIT_VR_LE] },
    ]);
    expect(rejected.acceptedContexts.get(1)?.result).toBe(3);
    expect(rejected.acceptedContextId(unknown)).toBeUndefined();
    await rejected.release();

    const sopClassUid = "1.2.840.10008.5.1.4.1.1.2";
    const assoc = await openScu(harness.port, [
      {
        id: 1,
        abstractSyntax: sopClassUid,
        transferSyntaxes: [IMPLICIT_VR_LE],
      },
    ]);
    await assoc.send(
      1,
      buildCStoreRq({
        messageId: 1,
        sopClassUid: unknown,
        sopInstanceUid: "1.2.3",
      }),
      new DatasetBuilder(false).ui(0x0020, 0x000d, "1.2.3").build(),
    );
    const rsp = await assoc.readMessage(3000);
    expect(rsp.command.status).toBe(0x0122);
    await assoc.release();
  });

  it("C-ECHO SCP 返回 SUCCESS", async () => {
    harness = await startScp();
    const assoc = await openScu(harness.port, [
      {
        id: 1,
        abstractSyntax: VERIFICATION_SOP_CLASS,
        transferSyntaxes: [IMPLICIT_VR_LE],
      },
    ]);
    await assoc.send(1, buildCEchoRq(1));
    const rsp = await assoc.readMessage(3000);
    expect(rsp.command.status).toBe(0x0000);
    await assoc.release();
  });

  it("端口占用只记录错误不崩溃 (listening=false, lastError 有值)", async () => {
    const blocker = net.createServer();
    await new Promise<void>((resolve) =>
      blocker.listen(0, "127.0.0.1", resolve),
    );
    const occupied = (blocker.address() as net.AddressInfo).port;
    harness = await startScp({
      DICOM_SCP_PORT: String(occupied),
      DICOM_SCP_HOST: "127.0.0.1",
    });
    const status = harness.scp.getStatus();
    expect(status.listening).toBe(false);
    expect(status.lastError).toBeTruthy();
    await new Promise<void>((resolve) => blocker.close(() => resolve()));
  });

  it("未知 Called AE Title 返回 A-ASSOCIATE-RJ", async () => {
    harness = await startScp();
    await expect(
      openScu(
        harness.port,
        [
          {
            id: 1,
            abstractSyntax: MWL_FIND_SOP_CLASS,
            transferSyntaxes: [IMPLICIT_VR_LE],
          },
        ],
        "UNKNOWN_AE",
      ),
    ).rejects.toThrow(/A-ASSOCIATE-RJ/);
  });

  it("非法首 PDU 返回 A-ABORT 并关闭连接", async () => {
    harness = await startScp();
    const socket = net.connect(harness.port, "127.0.0.1");
    await new Promise<void>((resolve) => socket.once("connect", resolve));
    const head = Buffer.alloc(6);
    head[0] = 0x04;
    head.writeUInt32BE(0, 2);
    socket.write(head);
    const chunk = await readFirstChunk(socket);
    expect(chunk[0]).toBe(0x07);
    socket.destroy();
  });
});

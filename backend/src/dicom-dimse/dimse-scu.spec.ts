/**
 * [v3.0.6.17-3] DIMSE SCU 真实协议集成 spec:
 * 本地伪 SCP (A-ASSOCIATE-RQ/AC, P-DATA-TF, A-RELEASE) 验证 C-ECHO / C-MOVE / C-STORE / N-ACTION 往返。
 */
import { ConfigService } from "@nestjs/config";
import * as net from "node:net";
import { DicomDimseService } from "./dicom-dimse.service";
import {
  buildCEchoRsp,
  buildCMoveRsp,
  buildCStoreRsp,
  buildNActionRsp,
  parseCommand,
  readUiField,
} from "./dimse-pdu";

const makeConfig = (env: Record<string, string> = {}) =>
  ({
    get: jest.fn((key: string, fallback?: unknown) => env[key] ?? fallback),
  }) as never as ConfigService;

interface FakeScpLog {
  associations: number;
  commands: number[];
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

function pdu(type: number, body: Buffer): Buffer {
  const head = Buffer.alloc(6);
  head[0] = type;
  head.writeUInt32BE(body.length, 2);
  return Buffer.concat([head, body]);
}

function u32(value: number): Buffer {
  const buf = Buffer.alloc(4);
  buf.writeUInt32BE(value, 0);
  return buf;
}

class FakeScp {
  readonly log: FakeScpLog = { associations: 0, commands: [] };
  private server: net.Server | null = null;
  port = 0;

  async start(): Promise<void> {
    this.server = net.createServer((socket) => this.handleSocket(socket));
    await new Promise<void>((resolve) =>
      this.server!.listen(0, "127.0.0.1", resolve),
    );
    this.port = (this.server.address() as net.AddressInfo).port;
  }

  async stop(): Promise<void> {
    await new Promise<void>(
      (resolve) => this.server?.close(() => resolve()) ?? resolve(),
    );
    this.server = null;
  }

  private handleSocket(socket: net.Socket): void {
    let buffer = Buffer.alloc(0);
    socket.on("error", () => undefined);
    socket.on("data", (chunk: Buffer) => {
      buffer = Buffer.concat([buffer, chunk]);
      while (buffer.length >= 6) {
        const length = buffer.readUInt32BE(2);
        if (buffer.length < 6 + length) break;
        const type = buffer[0]!;
        const body = buffer.subarray(6, 6 + length);
        buffer = buffer.subarray(6 + length);
        if (type === 0x01) {
          this.log.associations += 1;
          this.sendAssociateAc(socket, body);
        } else if (type === 0x04) {
          this.commandBufferRef = Buffer.concat([
            this.commandBufferRef,
            this.pdvCommand(body),
          ]);
          const command = this.takeCommand();
          if (command) {
            this.log.commands.push(command.commandField);
            this.respond(socket, command, body);
          }
        } else if (type === 0x05) {
          socket.write(pdu(0x06, Buffer.alloc(4)));
          socket.end();
        } else if (type === 0x07) {
          socket.destroy();
        }
      }
    });
  }

  private pdvCommand(body: Buffer): Buffer {
    let offset = 0;
    const parts: Buffer[] = [];
    while (offset + 6 <= body.length) {
      const length = body.readUInt32BE(offset);
      const header = body[offset + 5]!;
      const data = body.subarray(offset + 6, offset + 6 + length);
      if (header & 0x01) parts.push(data);
      offset += 6 + length;
    }
    return Buffer.concat(parts);
  }

  private takeCommand(): ReturnType<typeof parseCommand> | null {
    if (this.commandBufferRef.length < 12) return null;
    const groupLength = this.commandBufferRef.readUInt32LE(8);
    if (this.commandBufferRef.length < 12 + groupLength) return null;
    const command = parseCommand(
      this.commandBufferRef.subarray(0, 12 + groupLength),
    );
    this.commandBufferRef = this.commandBufferRef.subarray(12 + groupLength);
    return command;
  }

  private commandBufferRef = Buffer.alloc(0);
  private sendAssociateAc(socket: net.Socket, body: Buffer): void {
    const proposed: Array<{ id: number; transferSyntax: string }> = [];
    let offset = 68;
    while (offset + 4 <= body.length) {
      const type = body[offset]!;
      const length = body.readUInt16BE(offset + 2);
      offset += 4;
      const payload = body.subarray(offset, offset + length);
      offset += length;
      if (type !== 0x20 || payload.length < 4) continue;
      const id = payload[0]!;
      let sub = 4;
      let transferSyntax = "1.2.840.10008.1.2";
      while (sub + 4 <= payload.length) {
        const subType = payload[sub]!;
        const subLength = payload.readUInt16BE(sub + 2);
        sub += 4;
        if (subType === 0x40)
          transferSyntax = payload
            .subarray(sub, sub + subLength)
            .toString("ascii")
            .replace(/\0+$/, "");
        sub += subLength;
      }
      proposed.push({ id, transferSyntax });
    }
    const contexts = proposed.map((ctx) =>
      item(
        0x21,
        Buffer.concat([
          Buffer.from([ctx.id, 0x00, 0x00, 0x00]),
          item(0x40, Buffer.from(ctx.transferSyntax, "ascii")),
        ]),
      ),
    );
    const userInfo = item(0x50, item(0x51, u32(16384)));
    const acBody = Buffer.concat([
      Buffer.from([0x00, 0x01, 0x00, 0x00]),
      Buffer.alloc(16, 0x20),
      Buffer.alloc(16, 0x20),
      Buffer.alloc(32, 0),
      item(0x10, Buffer.from("1.2.840.10008.3.1.1.1", "ascii")),
      ...contexts,
      userInfo,
    ]);
    socket.write(pdu(0x02, acBody));
  }

  private respond(
    socket: net.Socket,
    command: ReturnType<typeof parseCommand>,
    body: Buffer,
  ): void {
    const contextId = body[4] ?? 1;
    const send = (payload: Buffer): void => {
      socket.write(
        pdu(
          0x04,
          Buffer.concat([
            u32(payload.length),
            Buffer.from([contextId, 0x03]),
            payload,
          ]),
        ),
      );
    };
    if (command.commandField === 0x0001) {
      send(
        buildCStoreRsp({
          messageIdRespondedTo: command.messageId,
          sopClassUid:
            readUiField(command, "00000002") ?? "1.2.840.10008.5.1.4.1.1.2",
          sopInstanceUid: readUiField(command, "00001000") ?? "1.2.3",
          status: 0x0000,
        }),
      );
    } else if (command.commandField === 0x0030) {
      send(buildCEchoRsp(command.messageId, 0x0000));
    } else if (command.commandField === 0x0016) {
      send(
        buildCMoveRsp({
          messageIdRespondedTo: command.messageId,
          status: 0xff00,
          completed: 1,
          failed: 0,
          remaining: 1,
        }),
      );
      send(
        buildCMoveRsp({
          messageIdRespondedTo: command.messageId,
          status: 0x0000,
          completed: 2,
          failed: 0,
          remaining: 0,
        }),
      );
    } else if (command.commandField === 0x0130) {
      send(
        buildNActionRsp({
          messageIdRespondedTo: command.messageId,
          sopClassUid:
            readUiField(command, "00000003") ?? "1.2.840.10008.1.20.1",
          sopInstanceUid: readUiField(command, "00001001") ?? "2.25.1",
        }),
      );
    }
  }
}

const fakeStorage = (): any => ({
  name: "fake",
  get: jest.fn().mockResolvedValue(Buffer.from("PIXELDATA")),
  put: jest.fn(),
  delete: jest.fn(),
  list: jest.fn(),
  stat: jest.fn(),
  testConnection: jest.fn(),
});

describe("DIMSE SCU 真实协议 (伪 SCP)", () => {
  let scp: FakeScp;

  beforeAll(async () => {
    scp = new FakeScp();
    await scp.start();
  });

  afterAll(async () => {
    await scp.stop();
  });

  const config = (): ConfigService =>
    makeConfig({
      DIMSE_AE_MAPPING: `TEST_SCP,127.0.0.1,${scp.port}`,
      DIMSE_TIMEOUT_MS: "3000",
    });

  it("C-ECHO: 真实 A-ASSOCIATE + C-ECHO-RQ/RSP", async () => {
    const svc = new DicomDimseService({} as never, config(), undefined);
    const r = await svc.cEcho({ calledAeTitle: "TEST_SCP" });
    expect(r.statusCode).toBe(0x0000);
    expect(r.pingMs).toBeGreaterThanOrEqual(0);
    expect(scp.log.commands).toContain(0x0030);
  });

  it("C-ECHO: 对端不可达返回失败状态而非假成功", async () => {
    const svc = new DicomDimseService(
      {} as never,
      makeConfig({
        DIMSE_AE_MAPPING: "DEAD_AE,127.0.0.1,1",
        DIMSE_TIMEOUT_MS: "500",
      }),
      undefined,
    );
    const r = await svc.cEcho({ calledAeTitle: "DEAD_AE" });
    expect(r.statusCode).not.toBe(0x0000);
    expect(r.message).toContain("C-ECHO 失败");
  });

  it("C-MOVE: 解析 PENDING/FINAL C-MOVE-RSP 子操作计数", async () => {
    const svc = new DicomDimseService({} as never, config(), undefined);
    const r = await svc.cMove({
      studyInstanceUid: "1.2.3",
      destinationAe: "TEST_SCP",
    });
    expect(r.statusCode).toBe(0x0000);
    expect(r.numberOfCompletedSubOperations).toBe(2);
    expect(r.numberOfFailedSubOperations).toBe(0);
    expect(r.numberOfRemainingSubOperations).toBe(0);
  });

  it("C-STORE 传输队列: 真实关联成功后才 completed", async () => {
    const prisma = {
      dicomInstance: {
        findMany: jest.fn().mockResolvedValue([
          {
            sopInstanceUid: "1.2.3.4",
            sopClassUid: "1.2.840.10008.5.1.4.1.1.2",
            storagePath: "a/b.dcm",
            transferSyntax: "1.2.840.10008.1.2",
          },
        ]),
      },
    } as never;
    const svc = new DicomDimseService(prisma, config(), fakeStorage());
    const rec = await svc.enqueueTransfer({
      studyUid: "ST1",
      targetAe: "TEST_SCP",
    });
    expect(rec.totalInstances).toBe(1);
    const result = await svc.processTransferQueue();
    expect(result.completed).toBe(1);
    const updated = svc.listTransfers().find((t) => t.id === rec.id)!;
    expect(updated.status).toBe("completed");
    expect(updated.progress).toBe(100);
    expect(scp.log.commands).toContain(0x0001);
  });

  it("Storage Commitment: N-ACTION 成功但无 N-EVENT-REPORT 时仍为 PENDING", async () => {
    const prisma = {
      dicomInstance: { findMany: jest.fn().mockResolvedValue([]) },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    } as never;
    const svc = new DicomDimseService(prisma, config(), undefined);
    const rec = await svc.requestStorageCommitment({
      studyUids: ["ST1"],
      aeTitle: "TEST_SCP",
    });
    expect(rec.status).toBe("PENDING");
    expect(rec.remoteAe).toBe("TEST_SCP");
    expect(rec.failureReason).toBeUndefined();
    expect(scp.log.commands).toContain(0x0130);
  });
});

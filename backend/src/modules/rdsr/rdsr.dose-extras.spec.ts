/**
 * G005 W8-Dose - RDSR 剂量监测扩展端点 spec (真实数据优先, 无数据空态)
 * 覆盖: getStaffDose / getBreastDose / getDeviceHistory / getDoseOverview
 */
import { RdsrService } from "./rdsr.service";

const doseRow = (overrides: Record<string, unknown> = {}): any => ({
  id: "D1",
  patientId: "P1",
  patientName: "张三",
  examId: null,
  studyUid: "1.2.840.1",
  modality: "MG",
  bodyPart: "乳腺 CC",
  ctdiVol: 2.8,
  dlp: 0,
  ssde: null,
  date: new Date("2026-01-01"),
  createdAt: new Date("2026-01-01"),
  ...overrides,
});

const fakePrisma = (
  rows: any[] = [],
  patients: any[] = [],
  devices: any[] = [],
): any => ({
  doseRecord: { findMany: jest.fn().mockResolvedValue(rows) },
  auditLog: { findMany: jest.fn().mockResolvedValue([]) },
  patient: { findMany: jest.fn().mockResolvedValue(patients) },
  device: { findFirst: jest.fn().mockResolvedValue(devices[0] ?? null) },
});

describe("RdsrService dose extras", () => {
  it("getStaffDose 无剂量计数据时返回空态 (不返回演示 seed)", async () => {
    const svc = new RdsrService();
    expect(await svc.getStaffDose()).toEqual([]);
  });

  it("getBreastDose 无 MG 记录时返回空态", async () => {
    const svc = new RdsrService();
    expect(await svc.getBreastDose()).toEqual([]);
  });

  it("getBreastDose 将真实 MG DoseRecord 映射为 AGD 记录", async () => {
    const svc = new RdsrService(
      fakePrisma(
        [doseRow()],
        [
          {
            id: "P1",
            name: "张三",
            gender: "FEMALE",
            birthDate: new Date("1980-05-01"),
          },
        ],
      ),
    );
    const rows = await svc.getBreastDose();
    expect(rows).toHaveLength(1);
    expect(rows[0]!.agd).toBe(2.8);
    expect(rows[0]!.referenceValue).toBeGreaterThan(0);
    expect(rows[0]!.age).toBeGreaterThan(0);
  });

  it("getDeviceHistory 无设备/无记录时返回空态", async () => {
    const svc = new RdsrService();
    expect(await svc.getDeviceHistory("CT-1")).toEqual([]);
  });

  it("getDeviceHistory 按设备模态聚合真实记录", async () => {
    const rows = [
      doseRow({
        id: "D1",
        modality: "CT",
        bodyPart: "胸部",
        ctdiVol: 12,
        dlp: 300,
      }),
      doseRow({
        id: "D2",
        modality: "CT",
        bodyPart: "胸部",
        ctdiVol: 18,
        dlp: 500,
      }),
    ];
    const svc = new RdsrService(
      fakePrisma(rows, [], [{ id: "DEV1", modality: "CT" }]),
    );
    const history = await svc.getDeviceHistory("DEV1");
    expect(history).toHaveLength(1);
    expect(history[0]!.DLP).toBe(800);
    expect(history[0]!.CTDIvol).toBe(15);
    expect(history[0]!.examCount).toBe(2);
  });

  it("getDoseOverview 无记录时返回四组空数组", async () => {
    const svc = new RdsrService();
    const ov = await svc.getDoseOverview();
    expect(ov).toEqual({
      deviceDose: [],
      doseHistory: [],
      ctdivolTrend: [],
      deviceDap: [],
    });
  });

  it("getDoseOverview 有记录时返回真实聚合", async () => {
    const rows = [
      doseRow({
        id: "D1",
        modality: "CT",
        bodyPart: "胸部",
        ctdiVol: 12,
        dlp: 300,
        date: new Date("2026-01-01"),
      }),
      doseRow({
        id: "D2",
        modality: "CT",
        bodyPart: "头部",
        ctdiVol: 20,
        dlp: 500,
        date: new Date("2026-01-02"),
      }),
    ];
    const svc = new RdsrService(fakePrisma(rows));
    const ov = await svc.getDoseOverview();
    expect(ov.deviceDose).toHaveLength(1);
    expect(ov.deviceDose[0]!.device).toBe("CT");
    expect(ov.doseHistory).toHaveLength(2);
    expect(ov.ctdivolTrend).toHaveLength(2);
    expect(ov.deviceDap[0]!.DAP).toBe(0);
  });
});

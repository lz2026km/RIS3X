/**
 * G005 W3-BackendParity - RDSR 儿童剂量记录 spec (真实 DoseRecord + 患者出生日期)
 */
import { RdsrService } from "./rdsr.service";

const childRow: any = {
  id: "D1",
  patientId: "P-CHILD",
  patientName: "小明",
  examId: null,
  studyUid: "1.2.840.1",
  modality: "CT",
  bodyPart: "头部",
  ctdiVol: 30,
  dlp: 500,
  ssde: null,
  date: new Date("2026-01-01"),
  createdAt: new Date("2026-01-01"),
};

const prismaFor = (rows: any[], patients: any[]): any => ({
  doseRecord: { findMany: jest.fn().mockResolvedValue(rows) },
  auditLog: { findMany: jest.fn().mockResolvedValue([]) },
  patient: { findMany: jest.fn().mockResolvedValue(patients) },
});

describe("RdsrService.getPediatric", () => {
  it("无患者数据时返回空态 (不再无条件返回 seed)", async () => {
    const svc = new RdsrService();
    expect(await svc.getPediatric()).toEqual([]);
  });

  it("仅返回出生日期证明为儿童 (<15 岁) 的记录", async () => {
    const tenYearsAgo = new Date();
    tenYearsAgo.setFullYear(tenYearsAgo.getFullYear() - 10);
    tenYearsAgo.setMonth(tenYearsAgo.getMonth() - 6);
    const fortyYearsAgo = new Date();
    fortyYearsAgo.setFullYear(fortyYearsAgo.getFullYear() - 40);
    const svc = new RdsrService(
      prismaFor(
        [childRow],
        [
          {
            id: "P-CHILD",
            name: "小明",
            gender: "MALE",
            birthDate: tenYearsAgo,
          },
        ],
      ),
    );
    const rows = await svc.getPediatric();
    expect(rows).toHaveLength(1);
    expect(rows[0]!.age).toBe(10);
    expect(rows[0]!.ageGroup).toBe("10-15岁");
    expect(rows[0]!.doseUnit).toBe("mGy·cm");

    const adultSvc = new RdsrService(
      prismaFor(
        [childRow],
        [
          {
            id: "P-CHILD",
            name: "小明",
            gender: "MALE",
            birthDate: fortyYearsAgo,
          },
        ],
      ),
    );
    expect(await adultSvc.getPediatric()).toEqual([]);
  });
});

import { BadRequestException } from "@nestjs/common";
import { RdsrService } from "../src/modules/rdsr/rdsr.service";

const ctJson = (
  extra: Record<string, unknown> = {},
): Record<string, unknown> => ({
  BodyPartExamined: "胸部",
  Modality: "CT",
  CTDIvol: 12,
  DLP: 300,
  SSDE: 10,
  StudyInstanceUID: "1.2.840.1",
  ...extra,
});

describe("RdsrService", () => {
  let svc: RdsrService;

  beforeEach(() => {
    svc = new RdsrService();
  });

  describe("parse (patient-safety truthful)", () => {
    it("rejects an empty request body instead of generating a dose record", async () => {
      await expect(svc.parse({})).rejects.toBeInstanceOf(BadRequestException);
    });

    it("rejects non-DICOM JSON that carries no dose values", async () => {
      await expect(
        svc.parse({ dicomJson: { foo: "bar" } }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: "RDSR_NO_DOSE" }),
      });
    });

    it("never fabricates CTDIvol/DLP/SSDE", async () => {
      const a = await svc.parse({ dicomJson: ctJson() });
      const b = await svc.parse({ dicomJson: ctJson() });
      expect(a.ctdivol).toBe(12);
      expect(a.dlp).toBe(300);
      expect(a.ssde).toBe(10);
      expect(b.ctdivol).toBe(12);
      expect(b.dlp).toBe(300);
      expect(b.ssde).toBe(10);
      expect(a.source).toBe("RDSR");
    });

    it("returns null + warnings for missing fields when one key dose value exists", async () => {
      const r = await svc.parse({
        dicomJson: { BodyPartExamined: "胸部", CTDIvol: 9.5 },
      });
      expect(r.ctdivol).toBe(9.5);
      expect(r.dlp).toBeNull();
      expect(r.ssde).toBeNull();
      expect(r.warnings).toEqual(
        expect.arrayContaining(["缺少 DLP", "缺少 SSDE"]),
      );
    });

    it("keeps explicit DICOM values and identifiers", async () => {
      const r = await svc.parse({
        modality: "CT",
        dicomJson: {
          BodyPartExamined: "腹部",
          PatientID: "P900",
          PatientName: "结构化患者",
          StudyInstanceUID: "1.2.840.12345",
          StudyDate: "20260701",
          CTDIvol: "42.5",
          DLP: "1234.5",
          SSDE: "38.2",
        },
      });
      expect(r.bodyPart).toBe("腹部");
      expect(r.patientId).toBe("P900");
      expect(r.ctdivol).toBe(42.5);
      expect(r.dlp).toBe(1234.5);
      expect(r.ssde).toBe(38.2);
      expect(r.examDate).toBe("2026-07-01");
      expect(r.studyInstanceUid).toBe("1.2.840.12345");
    });

    it("extracts dose values from SR ContentSequence items", async () => {
      const r = await svc.parse({
        modality: "CT",
        dicomJson: {
          BodyPartExamined: "头部",
          ContentSequence: [
            {
              ConceptNameCodeSequence: [
                { CodeValue: "113840", CodeMeaning: "CTDIvol" },
              ],
              MeasuredValueSequence: [{ NumericValue: "52.0" }],
            },
            {
              ConceptNameCodeSequence: [
                { CodeValue: "113855", CodeMeaning: "DLP" },
              ],
              NumericValue: "880.5",
            },
            {
              ConceptNameCodeSequence: [
                { CodeValue: "113844", CodeMeaning: "SSDE" },
              ],
              MeasuredValueSequence: [{ NumericValue: "45.1" }],
            },
          ],
        },
      });
      expect(r.ctdivol).toBe(52);
      expect(r.dlp).toBe(880.5);
      expect(r.ssde).toBe(45.1);
      expect(r.alertLevel).toBe("normal");
    });

    it("uses child DRL when DICOM PatientAge is under 15", async () => {
      const child = await svc.parse({
        dicomJson: ctJson({
          BodyPartExamined: "头部",
          CTDIvol: 45,
          DLP: 750,
          PatientAge: "010Y",
        }),
      });
      expect(child.ageGroup).toBe("child");
      expect(child.alertLevel).toBe("warning");

      const adult = await svc.parse({
        dicomJson: ctJson({
          BodyPartExamined: "头部",
          CTDIvol: 45,
          DLP: 750,
          PatientAge: "040Y",
        }),
      });
      expect(adult.ageGroup).toBe("adult");
      expect(adult.alertLevel).toBe("normal");
    });

    it("evaluates MG on AGD instead of CTDIvol/DLP", async () => {
      const r = await svc.parse({
        dicomJson: { Modality: "MG", BodyPartExamined: "乳腺 CC", AGD: 3 },
      });
      expect(r.metric).toBe("AGD");
      expect(r.agd).toBe(3);
      expect(r.alertLevel).toBe("warning");
    });

    it("evaluates DR on DAP instead of CTDIvol/DLP", async () => {
      const r = await svc.parse({
        dicomJson: { Modality: "DR", BodyPartExamined: "胸部正位", DAP: 20 },
      });
      expect(r.metric).toBe("DAP");
      expect(r.dap).toBe(20);
      expect(r.alertLevel).toBe("warning");
    });

    it("does not flag MG when no AGD baseline exists", async () => {
      const r = await svc.parse({
        dicomJson: { Modality: "MG", BodyPartExamined: "未知部位", AGD: 100 },
      });
      expect(r.alertLevel).toBe("normal");
    });

    it("rejects MG/DAP input without the modality-specific dose value", async () => {
      await expect(
        svc.parse({
          dicomJson: {
            Modality: "MG",
            BodyPartExamined: "乳腺 CC",
            CTDIvol: 5,
          },
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: "RDSR_NO_DOSE" }),
      });
    });

    it("auto-evaluates DRL after parse and creates a critical alert", async () => {
      const alertService = {
        create: jest.fn().mockResolvedValue({ id: "CA-PARSE-1" }),
      };
      const withAlerts = new (RdsrService as any)(undefined, alertService);
      const r = await withAlerts.parse({
        dicomJson: ctJson({ CTDIvol: 40, DLP: 2000 }),
      });
      expect(r.alertLevel).toBe("critical");
      expect(alertService.create).toHaveBeenCalledWith(
        expect.objectContaining({ level: "critical", modality: "CT" }),
      );
    });
  });

  describe("getDrls", () => {
    it("returns all national DRLs", async () => {
      const data = await svc.getDrls();
      expect(data.length).toBeGreaterThanOrEqual(5);
    });

    it("filters by modality and body part", async () => {
      const data = await svc.getDrls("CT", "头部");
      expect(data).toHaveLength(1);
      expect(data[0].ctdivolDrl).toBe(60);
    });

    it("returns empty when filter matches nothing", async () => {
      const data = await svc.getDrls("MR");
      expect(data).toHaveLength(0);
    });

    it("exposes AGD for MG and DAP for DR/RF", async () => {
      const mg = await svc.getDrls("MG");
      expect(mg[0].metric).toBe("AGD");
      expect(mg[0].agdDrl).toBeGreaterThan(0);
      const dr = await svc.getDrls("DR");
      expect(dr[0].metric).toBe("DAP");
      expect(dr[0].dapDrl).toBeGreaterThan(0);
    });
  });

  describe("getStats", () => {
    it("returns zeros when nothing parsed", async () => {
      const s = await svc.getStats();
      expect(s).toEqual({
        totalExams: 0,
        avgCtdivol: 0,
        avgDlp: 0,
        maxCtdivol: 0,
        maxDlp: 0,
        warningCount: 0,
        criticalCount: 0,
        trend: [],
      });
    });

    it("computes aggregates, filters and trend from parsed exams", async () => {
      const a = await svc.parse({
        modality: "CT",
        dicomJson: ctJson({ BodyPartExamined: "胸部" }),
      });
      const b = await svc.parse({
        modality: "CT",
        dicomJson: ctJson({ BodyPartExamined: "头部", CTDIvol: 55, DLP: 900 }),
      });
      const all = await svc.getStats();
      expect(all.totalExams).toBe(2);
      expect(all.avgCtdivol).toBeGreaterThan(0);
      expect(all.avgDlp).toBeGreaterThan(0);
      expect(all.maxCtdivol).toBeGreaterThanOrEqual(
        Math.max(a.ctdivol ?? 0, b.ctdivol ?? 0),
      );
      expect(all.trend.length).toBeGreaterThanOrEqual(1);
      expect(all.trend[0]!.date).toBe(a.examDate);
      expect(all.trend[0]!.avgCtdivol).toBeGreaterThan(0);

      const filtered = await svc.getStats(a.examDate, a.examDate, "CT");
      expect(filtered.totalExams).toBe(2);

      const onlyMr = await svc.getStats(undefined, undefined, "MR");
      expect(onlyMr.totalExams).toBe(0);
    });
  });

  describe("setDrl", () => {
    it("updates an existing DRL threshold and merges into the list", async () => {
      const updated = await svc.setDrl({
        bodyPart: "胸部",
        ctdivolDrl: 20,
        dlpDrl: 600,
        source: "custom",
      });
      const chest = updated.filter((d) => d.bodyPart === "胸部");
      expect(chest).toHaveLength(1);
      expect(chest[0]!.ctdivolDrl).toBe(20);
      expect(chest[0]!.dlpDrl).toBe(600);
      expect(chest[0]!.source).toBe("custom");
      expect(updated.length).toBeGreaterThanOrEqual(5);
    });

    it("adds a new custom DRL row for unknown body part", async () => {
      const updated = await svc.setDrl({
        bodyPart: "颈部",
        ctdivolDrl: 30,
        dlpDrl: 900,
      });
      const neck = updated.find((d) => d.bodyPart === "颈部");
      expect(neck).toBeDefined();
      expect(neck!.modality).toBe("CT");
      expect(neck!.dlpDrl).toBe(900);
    });

    it("stores AGD thresholds for MG", async () => {
      const updated = await svc.setDrl({
        modality: "MG",
        bodyPart: "乳腺 CC",
        agdDrl: 2,
      });
      const mg = updated.find(
        (d) => d.modality === "MG" && d.bodyPart === "乳腺 CC",
      );
      expect(mg!.agdDrl).toBe(2);
    });

    it("uses the customized threshold when evaluating parse alerts", async () => {
      await svc.setDrl({ bodyPart: "胸部", ctdivolDrl: 100, dlpDrl: 5000 });
      const r = await svc.parse({
        modality: "CT",
        dicomJson: ctJson({ BodyPartExamined: "胸部", CTDIvol: 18, DLP: 400 }),
      });
      expect(r.alertLevel).toBe("normal");
    });
  });

  describe("getTodayStats", () => {
    it("returns zeros when nothing parsed today", async () => {
      const s = await svc.getTodayStats();
      expect(s.totalExams).toBe(0);
      expect(s.avgDlp).toBe(0);
      expect(s.bodyPartDistribution).toEqual([]);
      expect(s.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });

    it("aggregates today exams and body part distribution", async () => {
      await svc.parse({
        modality: "CT",
        dicomJson: ctJson({ BodyPartExamined: "胸部" }),
      });
      await svc.parse({
        modality: "CT",
        dicomJson: ctJson({ BodyPartExamined: "胸部" }),
      });
      await svc.parse({
        modality: "CT",
        dicomJson: ctJson({ BodyPartExamined: "腹部", CTDIvol: 20, DLP: 500 }),
      });
      const s = await svc.getTodayStats();
      expect(s.totalExams).toBe(3);
      expect(s.avgDlp).toBeGreaterThan(0);
      const chest = s.bodyPartDistribution.find((b) => b.bodyPart === "胸部");
      expect(chest).toBeDefined();
      expect(chest!.examCount).toBe(2);
      expect(chest!.avgDlp).toBeGreaterThan(0);
    });
  });

  describe("patient cumulative dose", () => {
    it("throws when the patient has no records", async () => {
      await expect(svc.getPatientCumulative("P-MISSING")).rejects.toThrow();
    });

    it("aggregates 30d/1y DLP and monthly trend for a patient", async () => {
      const a = await svc.parse({
        patientId: "P001",
        patientName: "张三",
        modality: "CT",
        dicomJson: ctJson({ BodyPartExamined: "胸部" }),
      });
      const b = await svc.parse({
        patientId: "P001",
        patientName: "张三",
        modality: "CT",
        dicomJson: ctJson({ BodyPartExamined: "头部", CTDIvol: 55, DLP: 900 }),
      });
      await svc.parse({
        patientId: "P002",
        patientName: "李四",
        modality: "CT",
        dicomJson: ctJson({ BodyPartExamined: "腹部" }),
      });
      const c = await svc.getPatientCumulative("P001");
      expect(c.patientName).toBe("张三");
      expect(c.totalExams).toBe(2);
      expect(c.totalDlp30d).toBeGreaterThan(0);
      expect(c.totalDlp1y).toBeCloseTo((a.dlp ?? 0) + (b.dlp ?? 0), 1);
      expect(c.annualLimit).toBe(5000);
      expect(c.monthlyTrend.length).toBe(12);
      expect(c.monthlyTrend[11]!.totalDlp).toBeCloseTo(
        (a.dlp ?? 0) + (b.dlp ?? 0),
        1,
      );
      expect(c.exams).toHaveLength(2);
      expect(c.exams[0]!.studyInstanceUid).toMatch(/^1\.2\.840\./);
    });

    it("splits the trend across months when exam date is old", async () => {
      const old = new Date();
      old.setDate(old.getDate() - 150);
      const oldDate = old.toISOString().slice(0, 10);
      await svc.parse({
        patientId: "P003",
        patientName: "王五",
        modality: "CT",
        examDate: oldDate,
        dicomJson: ctJson({ BodyPartExamined: "胸部" }),
      });
      const c = await svc.getPatientCumulative("P003");
      expect(c.totalDlp30d).toBe(0);
      expect(c.totalDlp1y).toBeGreaterThan(0);
      expect(c.monthlyTrend.filter((m) => m.totalDlp > 0)).toHaveLength(1);
    });
  });

  describe("searchPatients", () => {
    it("returns grouped summaries and filters by keyword", async () => {
      await svc.parse({
        patientId: "P001",
        patientName: "张三",
        modality: "CT",
        dicomJson: ctJson({ BodyPartExamined: "胸部" }),
      });
      await svc.parse({
        patientId: "P001",
        patientName: "张三",
        modality: "CT",
        dicomJson: ctJson({ BodyPartExamined: "头部", CTDIvol: 55, DLP: 900 }),
      });
      await svc.parse({
        patientId: "P002",
        patientName: "李四",
        modality: "CT",
        dicomJson: ctJson({ BodyPartExamined: "腹部" }),
      });
      const all = await svc.searchPatients();
      expect(all).toHaveLength(2);
      const zhang = all.find((s) => s.patientId === "P001");
      expect(zhang).toBeDefined();
      expect(zhang!.examCount).toBeGreaterThanOrEqual(2);
      expect(zhang!.totalDlp1y).toBeGreaterThan(0);
      const matched = await svc.searchPatients("张三");
      expect(matched).toHaveLength(1);
      expect(matched[0]!.patientId).toBe("P001");
      const none = await svc.searchPatients("不存在");
      expect(none).toHaveLength(0);
    });
  });

  describe("alerts", () => {
    it("lists only warning/critical records and supports ack", async () => {
      const critical = await svc.parse({
        patientId: "P003",
        patientName: "高剂量",
        modality: "CT",
        dicomJson: ctJson({ BodyPartExamined: "胸部", CTDIvol: 40, DLP: 2000 }),
      });
      const warning = await svc.parse({
        patientId: "P003",
        patientName: "高剂量",
        modality: "CT",
        dicomJson: ctJson({ BodyPartExamined: "胸部", CTDIvol: 18, DLP: 600 }),
      });
      expect(critical.alertLevel).toBe("critical");
      expect(warning.alertLevel).toBe("warning");

      const alerts = await svc.getAlerts();
      expect(alerts.length).toBeGreaterThanOrEqual(2);
      const target = alerts.find((a) => a.id === critical.id);
      expect(target).toBeDefined();
      expect(target!.level).toBe("critical");
      expect(target!.acknowledged).toBe(false);
      expect(target!.ctdivolDrl).toBe(15);
      expect(target!.dlpDrl).toBe(500);

      const acked = await svc.ackAlert(critical.id);
      expect(acked.acknowledged).toBe(true);
      expect(acked.ackedAt).toBeDefined();

      const pending = await svc.getAlerts("pending");
      expect(pending.find((a) => a.id === critical.id)).toBeUndefined();
      const acknowledged = await svc.getAlerts("acknowledged");
      expect(acknowledged.find((a) => a.id === critical.id)).toBeDefined();
    });

    it("ack is idempotent", async () => {
      const r = await svc.parse({
        patientId: "P004",
        patientName: "李四",
        modality: "CT",
        dicomJson: ctJson({ BodyPartExamined: "胸部", CTDIvol: 40, DLP: 2000 }),
      });
      await svc.ackAlert(r.id);
      const again = await svc.ackAlert(r.id);
      expect(again.acknowledged).toBe(true);
    });

    it("throws when acking an unknown alert", async () => {
      await expect(svc.ackAlert("missing-id")).rejects.toThrow();
    });

    it("persists acknowledgements to the database audit trail", async () => {
      const row = {
        id: "D1",
        patientId: "P1",
        patientName: "张三",
        examId: null,
        studyUid: "1.2.840.9",
        modality: "CT",
        bodyPart: "胸部",
        ctdiVol: 40,
        dlp: 2000,
        ssde: null,
        date: new Date("2026-01-01"),
        createdAt: new Date("2026-01-01"),
      };
      const auditRows: any[] = [];
      const prisma: any = {
        doseRecord: { findMany: jest.fn().mockResolvedValue([row]) },
        auditLog: {
          findMany: jest.fn(async ({ where }: any) =>
            where.action === "DOSE_SOURCE" ? [] : auditRows,
          ),
          create: jest.fn(async ({ data }: any) => {
            auditRows.push({ ...data, createdAt: new Date("2026-01-02") });
            return data;
          }),
        },
      };
      const withDb = new RdsrService(prisma);
      const before = await withDb.getAlerts();
      expect(before[0]!.acknowledged).toBe(false);
      await withDb.ackAlert("D1");
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: "DRL_ALERT_ACK",
            resourceId: "D1",
          }),
        }),
      );
      const after = await withDb.getAlerts();
      expect(after[0]!.acknowledged).toBe(true);
    });
  });

  describe("seed endpoints", () => {
    it("returns empty states instead of unconditional demo seeds", async () => {
      expect(await svc.getPediatric()).toEqual([]);
      expect(await svc.getStaffDose()).toEqual([]);
      expect(await svc.getBreastDose()).toEqual([]);
      expect(await svc.getDeviceHistory("CT-1")).toEqual([]);
      expect(await svc.getDoseOverview()).toEqual({
        deviceDose: [],
        doseHistory: [],
        ctdivolTrend: [],
        deviceDap: [],
      });
    });
  });

  describe("check", () => {
    it("returns zeros when no records are provided", async () => {
      const result = await svc.check([]);
      expect(result.checked).toBe(0);
      expect(result.overLimitCount).toBe(0);
      expect(result.overLimit).toEqual([]);
      expect(result.generatedAlertCount).toBe(0);
    });

    it("lists only over-DRL records with exceededBy and reason", async () => {
      const result = await svc.check([
        {
          modality: "CT",
          bodyPart: "胸部",
          ctdivol: 18,
          dlp: 700,
          patientName: "张三",
        },
        {
          modality: "CT",
          bodyPart: "胸部",
          ctdivol: 10,
          dlp: 300,
          patientName: "李四",
        },
      ]);
      expect(result.checked).toBe(2);
      expect(result.overLimitCount).toBe(1);
      expect(result.overLimit[0]!.patientName).toBe("张三");
      expect(result.overLimit[0]!.level).toBe("warning");
      expect(result.overLimit[0]!.ctdivolDrl).toBe(15);
      expect(result.overLimit[0]!.dlpDrl).toBe(500);
      expect(result.overLimit[0]!.exceededBy.dlp).toBeGreaterThan(0);
      expect(result.overLimit[0]!.reason).toContain("DRL");
    });

    it("marks records above 150% of DRL as critical", async () => {
      const result = await svc.check([
        {
          modality: "CT",
          bodyPart: "胸部",
          ctdivol: 40,
          dlp: 2000,
          patientName: "王五",
        },
      ]);
      expect(result.criticalCount).toBe(1);
      expect(result.overLimit[0]!.level).toBe("critical");
      expect(result.overLimit[0]!.reason).toContain("150%");
      expect(result.overLimit[0]!.criticalAlertId).toBeUndefined();
    });

    it("applies child DRL thresholds when age < 15", async () => {
      const child = await svc.check([
        {
          modality: "CT",
          bodyPart: "头部",
          ctdivol: 50,
          dlp: 800,
          age: 8,
          patientName: "儿童患者",
        },
      ]);
      expect(child.overLimit).toHaveLength(1);
      expect(child.overLimit[0]!.ageGroup).toBe("child");
      expect(child.overLimit[0]!.ctdivolDrl).toBe(40);

      const adult = await svc.check([
        {
          modality: "CT",
          bodyPart: "头部",
          ctdivol: 50,
          dlp: 800,
          age: 40,
          patientName: "成人患者",
        },
      ]);
      expect(adult.overLimit).toHaveLength(0);
    });

    it("checks MG against AGD and DR against DAP", async () => {
      const mg = await svc.check([
        { modality: "MG", bodyPart: "乳腺 CC", agd: 4 },
      ]);
      expect(mg.overLimit).toHaveLength(1);
      expect(mg.overLimit[0]!.metric).toBe("AGD");
      const dr = await svc.check([
        { modality: "DR", bodyPart: "胸部正位", dap: 20 },
      ]);
      expect(dr.overLimit).toHaveLength(1);
      expect(dr.overLimit[0]!.metric).toBe("DAP");
      const noBaseline = await svc.check([
        { modality: "MG", bodyPart: "未知部位", agd: 100 },
      ]);
      expect(noBaseline.overLimit).toHaveLength(0);
    });

    it("creates critical alert when CriticalAlertService is injected", async () => {
      const alertService = {
        create: jest.fn().mockResolvedValue({ id: "CA-GEN-1" }),
      };
      const withAlerts = new (RdsrService as any)(undefined, alertService);
      const result = await withAlerts.check([
        {
          modality: "CT",
          bodyPart: "胸部",
          ctdivol: 40,
          dlp: 2000,
          patientName: "赵六",
          patientId: "P-X",
        },
      ]);
      expect(result.generatedAlertCount).toBe(1);
      expect(result.overLimit[0]!.criticalAlertId).toBe("CA-GEN-1");
      expect(alertService.create).toHaveBeenCalledWith(
        expect.objectContaining({ level: "critical", patientName: "赵六" }),
      );
    });

    it("does not fail when critical alert creation throws", async () => {
      const alertService = {
        create: jest.fn().mockRejectedValue(new Error("alert service down")),
      };
      const withAlerts = new (RdsrService as any)(undefined, alertService);
      const result = await withAlerts.check([
        {
          modality: "CT",
          bodyPart: "胸部",
          ctdivol: 40,
          dlp: 2000,
          patientName: "钱七",
        },
      ]);
      expect(result.generatedAlertCount).toBe(0);
      expect(result.overLimit[0]!.level).toBe("critical");
    });
  });
});

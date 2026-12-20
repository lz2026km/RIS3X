/**
 * [v3.0.6.32-1 D] TAT 指标边界: 未签发/已取消不入分母, 跨天按分钟差, 异常时间戳不算达标
 */
import {
  computeQiIndicators,
  resolveQiWindow,
} from "./quality-indicators.engine";
import { QUALITY_INDICATORS } from "./quality-indicators.data";
import type { QiSourceDataset } from "./quality-indicators.types";

type QiReport = QiSourceDataset["reports"][number];

const REPORT_DEFAULTS: Omit<QiReport, "id"> = {
  modality: "CT",
  bodyPart: "胸部",
  isEmergency: false,
  examStartedAt: "2026-08-01T08:00:00.000Z",
  reportIssuedAt: "2026-08-01T09:00:00.000Z",
  hasSignature: true,
  conclusionMatches: true,
  hasError: false,
  radsCategory: "",
  isEnhanced: false,
  extravasation: false,
  isProstateMr: false,
  isMammo: false,
  submittedAt: "2026-08-01T08:50:00.000Z",
  reviewedAt: "2026-08-01T08:55:00.000Z",
  qualityScore: 90,
};

function report(overrides: Partial<QiReport> & Pick<QiReport, "id">): QiReport {
  return { ...REPORT_DEFAULTS, ...overrides };
}

function dataset(reports: QiReport[]): QiSourceDataset {
  return {
    reports,
    exams: [],
    criticals: [],
    devices: [],
    generatedAt: "2026-08-31T00:00:00.000Z",
    source: "seed",
  };
}

const WINDOW = {
  label: "2026-08",
  dateFrom: "2026-08-01",
  dateTo: "2026-08-31",
};

function indicator(ds: QiSourceDataset, code: string) {
  const found = computeQiIndicators(ds, QUALITY_INDICATORS, WINDOW).find(
    (i) => i.code === code,
  );
  if (!found) throw new Error(`indicator ${code} not found`);
  return found;
}

describe("TAT 指标: 未签发/取消排除", () => {
  it("未签发报告不以创建时间冒充签发: 急诊 30 分钟出具率分母只算已签发", () => {
    const ds = dataset([
      report({
        id: "R-SIGNED",
        isEmergency: true,
        examStartedAt: "2026-08-01T08:00:00.000Z",
        reportIssuedAt: "2026-08-01T08:20:00.000Z",
      }),
      // 未签发: createdAt 23:00 若被当作签发时间会得到 900 分钟
      report({
        id: "R-UNSIGNED",
        isEmergency: true,
        issued: false,
        examStartedAt: "2026-08-01T08:00:00.000Z",
        reportIssuedAt: "2026-08-01T23:00:00.000Z",
      }),
    ]);
    const qi = indicator(ds, "QI-P11");
    expect(qi.denominator).toBe(1);
    expect(qi.numerator).toBe(1);
    expect(qi.rate).toBe(100);
  });

  it("已取消/已撤回报告不入分母", () => {
    const ds = dataset([
      report({
        id: "R-OK",
        isEmergency: true,
        examStartedAt: "2026-08-01T08:00:00.000Z",
        reportIssuedAt: "2026-08-01T08:20:00.000Z",
      }),
      report({
        id: "R-CANCELLED",
        isEmergency: true,
        cancelled: true,
        examStartedAt: "2026-08-01T08:00:00.000Z",
        reportIssuedAt: "2026-08-01T08:10:00.000Z",
      }),
    ]);
    const qi = indicator(ds, "QI-P11");
    expect(qi.denominator).toBe(1);
    expect(qi.rate).toBe(100);
  });

  it("窗口锚点忽略未签发报告 (避免被创建时间拉到未来月份)", () => {
    const ds = dataset([
      report({
        id: "R-AUG",
        examStartedAt: "2026-08-01T08:00:00.000Z",
        reportIssuedAt: "2026-08-01T09:00:00.000Z",
      }),
      report({
        id: "R-UNSIGNED",
        issued: false,
        examStartedAt: "2026-09-15T08:00:00.000Z",
        reportIssuedAt: "2026-09-15T09:00:00.000Z",
      }),
    ]);
    expect(resolveQiWindow(ds).label).toBe("2026-08");
  });
});

describe("TAT 指标: 时间差与异常值", () => {
  it("跨天按分钟差计算: 90 分钟达标, 2880 分钟超时", () => {
    const ds = dataset([
      // 23:30 → 次日 01:00 = 90 分钟
      report({
        id: "R-CROSS-DAY",
        examStartedAt: "2026-08-01T23:30:00.000Z",
        reportIssuedAt: "2026-08-02T01:00:00.000Z",
      }),
      // 2 天 = 2880 分钟 > 24h
      report({
        id: "R-TOO-LONG",
        examStartedAt: "2026-08-01T00:00:00.000Z",
        reportIssuedAt: "2026-08-03T00:00:00.000Z",
      }),
    ]);
    const qi = indicator(ds, "QI-P10");
    expect(qi.denominator).toBe(2);
    expect(qi.numerator).toBe(1);
    expect(qi.rate).toBe(50);
  });

  it("异常时间戳/负时长不算达标", () => {
    const ds = dataset([
      // 结束早于开始 → 负值不得因 ≤ 阈值被当成达标
      report({
        id: "R-NEGATIVE",
        examStartedAt: "2026-08-01T10:00:00.000Z",
        reportIssuedAt: "2026-08-01T09:00:00.000Z",
      }),
      // 无法解析
      report({
        id: "R-INVALID",
        examStartedAt: "not-a-date",
        reportIssuedAt: "2026-08-01T09:00:00.000Z",
      }),
    ]);
    const qi = indicator(ds, "QI-P10");
    expect(qi.denominator).toBe(2);
    expect(qi.numerator).toBe(0);
    expect(qi.rate).toBe(0);
  });

  it("缺失检查开始时间不算达标", () => {
    const ds = dataset([
      report({
        id: "R-MISSING-START",
        examStartedAt: "",
        reportIssuedAt: "2026-08-01T09:00:00.000Z",
      }),
    ]);
    const qi = indicator(ds, "QI-P10");
    expect(qi.denominator).toBe(1);
    expect(qi.numerator).toBe(0);
    expect(qi.rate).toBe(0);
  });
});

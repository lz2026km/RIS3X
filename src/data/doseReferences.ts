// ============================================================
// 2. 诊断参考水平（中国与 ICRP/IAEA 对比）
// ============================================================

type DrlStandard = "中国（2020版）" | "ICRP 135" | "IAEA";

interface DrlComparison {
  bodyPart: string;
  examType: string;
  /** 各标准 CTDIvol (mGy) */
  ctdiVol: Record<DrlStandard, number>;
  /** 各标准 DLP (mGy·cm) */
  dlp: Record<DrlStandard, number>;
  /** 中国标准说明 */
  note: string;
}

const DRL_COMPARISONS: DrlComparison[] = [
  {
    bodyPart: "颅脑",
    examType: "CT平扫",
    ctdiVol: { "中国（2020版）": 55, "ICRP 135": 60, IAEA: 60 },
    dlp: { "中国（2020版）": 1050, "ICRP 135": 1000, IAEA: 1000 },
    note: "中国版取自《X射线计算机断层摄影诊断参考水平》（WS/T 637-2018）成人标准",
  },
  {
    bodyPart: "颅脑",
    examType: "CT增强",
    ctdiVol: { "中国（2020版）": 60, "ICRP 135": 65, IAEA: 65 },
    dlp: { "中国（2020版）": 1200, "ICRP 135": 1100, IAEA: 1100 },
    note: "增强每期剂量参考与平扫近似",
  },
  {
    bodyPart: "胸部",
    examType: "CT平扫",
    ctdiVol: { "中国（2020版）": 12, "ICRP 135": 10, IAEA: 12 },
    dlp: { "中国（2020版）": 450, "ICRP 135": 350, IAEA: 400 },
    note: "中国成人胸部常规CT DRL 450 mGy·cm",
  },
  {
    bodyPart: "胸部",
    examType: "低剂量筛查",
    ctdiVol: { "中国（2020版）": 3, "ICRP 135": 2, IAEA: 3 },
    dlp: { "中国（2020版）": 100, "ICRP 135": 70, IAEA: 90 },
    note: "肺癌筛查LDCT：CTDIvol ≤3mGy 为目标",
  },
  {
    bodyPart: "上腹部",
    examType: "CT平扫",
    ctdiVol: { "中国（2020版）": 15, "ICRP 135": 15, IAEA: 15 },
    dlp: { "中国（2020版）": 700, "ICRP 135": 600, IAEA: 650 },
    note: "单期平扫DLP参考",
  },
  {
    bodyPart: "上腹部",
    examType: "CT增强",
    ctdiVol: { "中国（2020版）": 15, "ICRP 135": 15, IAEA: 15 },
    dlp: { "中国（2020版）": 2100, "ICRP 135": 1800, IAEA: 1900 },
    note: "按三期累计；DRL为单期值，需按期相累加评估",
  },
  {
    bodyPart: "腹盆腔",
    examType: "CT平扫",
    ctdiVol: { "中国（2020版）": 15, "ICRP 135": 14, IAEA: 15 },
    dlp: { "中国（2020版）": 900, "ICRP 135": 750, IAEA: 800 },
    note: "腹盆连续扫描DLP明显升高",
  },
  {
    bodyPart: "腰椎",
    examType: "CT平扫",
    ctdiVol: { "中国（2020版）": 25, "ICRP 135": 20, IAEA: 20 },
    dlp: { "中国（2020版）": 700, "ICRP 135": 550, IAEA: 600 },
    note: "腰椎CT成人DLP参考",
  },
  {
    bodyPart: "颈椎",
    examType: "CT平扫",
    ctdiVol: { "中国（2020版）": 35, "ICRP 135": 30, IAEA: 30 },
    dlp: { "中国（2020版）": 500, "ICRP 135": 450, IAEA: 470 },
    note: "颈椎CTDIvol参考值偏高源于骨算法",
  },
  {
    bodyPart: "髋关节",
    examType: "CT平扫",
    ctdiVol: { "中国（2020版）": 20, "ICRP 135": 18, IAEA: 18 },
    dlp: { "中国（2020版）": 800, "ICRP 135": 650, IAEA: 700 },
    note: "双髋或股骨全长扫描范围大",
  },
]; /** 检索诊断参考水平 */
export function findDrl(bodyPart: string, examType?: string): DrlComparison[] {
  return DRL_COMPARISONS.filter(
    (d) =>
      d.bodyPart.includes(bodyPart) &&
      (examType ? d.examType === examType : true),
  );
}

import { RADIOLOGY_TERMINOLOGY_DATA } from "./radiologyTerminology.generated";

/** 生成块载荷形状: 三个词典各自对应下面的导出类型。 */
type RadiologyTerminologyData = {
  IMAGING_SIGNS: RadiologySign[];
  LESION_DESCRIPTORS: LesionDescriptor[];
  REPORT_PHRASES: ReportPhrase[];
};

const data = RADIOLOGY_TERMINOLOGY_DATA as RadiologyTerminologyData;
// ============================================================
// G005 放射科RIS系统 v3.0.6.11-99 Wave 10C - 放射术语词典
// 影像征象 150 条 + 病变描述术语 100 条 + 报告常用短语 100 条
// 供报告书写辅助 / 术语检索
// ============================================================

// ============================================================
// 1. 影像征象术语（150 条）
// ============================================================

export type SignCategory =
  | "肺"
  | "纵隔"
  | "肝脏"
  | "胆系"
  | "胰腺"
  | "胃肠道"
  | "肾脏/泌尿"
  | "颅脑"
  | "脊柱"
  | "骨关节"
  | "乳腺"
  | "心脏大血管"
  | "其他";

export interface RadiologySign {
  name: string;
  english: string;
  definition: string;
  commonSites: string;
  category: SignCategory;
  /** 提示的临床意义 */
  significance: string;
}

export const IMAGING_SIGNS: RadiologySign[] = data.IMAGING_SIGNS;

// ============================================================
// 2. 病变描述术语（100 条）
// ============================================================

export type DescriptorCategory =
  "形态" | "边缘" | "密度/信号" | "增强模式" | "结构/分布" | "生长/变化";

export interface LesionDescriptor {
  term: string;
  english: string;
  category: DescriptorCategory;
  definition: string;
  /** 应用示例 */
  example: string;
}

export const LESION_DESCRIPTORS: LesionDescriptor[] = data.LESION_DESCRIPTORS;

// ============================================================
// 3. 报告常用短语（100 条）
// ============================================================

export type PhraseSection = "所见段" | "印象段" | "技术参数" | "结构套语";

export interface ReportPhrase {
  phrase: string;
  section: PhraseSection;
  /** 用法提示 */
  usage: string;
  /** 使用频率标注 */
  frequency: "高频" | "常用" | "低频";
}

export const REPORT_PHRASES: ReportPhrase[] = data.REPORT_PHRASES;

// ============================================================
// 导出与工具函数
// ============================================================

export const RADIOLOGY_TERMINOLOGY = {
  signs: IMAGING_SIGNS,
  descriptors: LESION_DESCRIPTORS,
  phrases: REPORT_PHRASES,
};

/** 按类别/部位检索征象 */
export function searchSigns(
  query: string,
  category?: SignCategory,
): RadiologySign[] {
  const q = query.trim().toLowerCase();
  return IMAGING_SIGNS.filter((s) => {
    const hit =
      !q ||
      s.name.toLowerCase().includes(q) ||
      s.english.toLowerCase().includes(q) ||
      s.definition.toLowerCase().includes(q) ||
      s.commonSites.toLowerCase().includes(q);
    return hit && (category ? s.category === category : true);
  });
}

/** 按描述类别检索病变描述术语 */
export function searchDescriptors(
  query: string,
  category?: DescriptorCategory,
): LesionDescriptor[] {
  const q = query.trim().toLowerCase();
  return LESION_DESCRIPTORS.filter((d) => {
    const hit =
      !q ||
      d.term.toLowerCase().includes(q) ||
      d.english.toLowerCase().includes(q) ||
      d.definition.toLowerCase().includes(q);
    return hit && (category ? d.category === category : true);
  });
}

/** 按段落获取报告短语 */
export function getPhrasesBySection(section: PhraseSection): ReportPhrase[] {
  return REPORT_PHRASES.filter((p) => p.section === section);
}

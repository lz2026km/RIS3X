/**
 * G005 放射RIS系统 v3.0.5.1 - R3.WRITING 书写模块 Mock 数据
 * 150 升级点 mock:结构化字段 / 富文本 / AI 草稿 / 语音 / 影像锚定 / 短语库 / 模板
 */

import type {
  StructuredTemplate,
  RecistTargetLesion,
  RecistResponse,
  BiradsAssessment,
  BiradsFinding,
  BiradsCategory,
  PiradsAssessment,
  PiradsScore,
  RichEditorDocument,
  RichEditorImage,
  RichEditorStyle,
  AiDraftResult,
  AiDraftRequest,
  VoiceDictationSession,
  ImageAnchor,
  Phrase,
  RadLexTerm,
  PriorReport,
  SimilarCase,
  ReportDraft,
  ReportTemplate,
  TemplateCategory,
  WritingMetrics,
  PreSubmitScore,
  MultiModalityPanel,
  KeywordHighlight,
  ReportWritingContext,
  CriticalPattern,
  VoiceCommand,
  VoiceProfile,
  Collaborator,
  ChargeItem,
} from "../types/R3/R3.WRITING";
// [v3.0.6.21-2] 虚拟报告列表为演示数据, 检查时间抖动由行索引确定性派生。
import { seededUnit } from "@/utils/deterministicSeed";
import { REPORT_WRITING_DATA } from "./reportWritingMock.generated";

/**
 * 生成块载荷形状: 每个键对应同名导出, 类型复用导出声明的类型,
 * 避免重抄 40+ 个内联对象类型。类型空间无 TDZ, 可前向引用下方导出。
 */
type ReportWritingData = {
  RECIST_TEMPLATE: typeof RECIST_TEMPLATE;
  BIRADS_TEMPLATE: typeof BIRADS_TEMPLATE;
  PIRADS_TEMPLATE: typeof PIRADS_TEMPLATE;
  RECIST_LESIONS: typeof RECIST_LESIONS;
  RECIST_RESPONSE: typeof RECIST_RESPONSE;
  BIRADS_CATEGORY_MAP: typeof BIRADS_CATEGORY_MAP;
  BIRADS_FINDINGS: typeof BIRADS_FINDINGS;
  RICH_DEFAULT_STYLE: typeof RICH_DEFAULT_STYLE;
  AI_DRAFT_REQUEST: typeof AI_DRAFT_REQUEST;
  AI_DRAFT_RESULT: typeof AI_DRAFT_RESULT;
  VOICE_DICTATION_MOCK: typeof VOICE_DICTATION_MOCK;
  PHRASES_MOCK: typeof PHRASES_MOCK;
  RADLEX_TERMS_MOCK: typeof RADLEX_TERMS_MOCK;
  PRIOR_REPORTS_MOCK: typeof PRIOR_REPORTS_MOCK;
  SIMILAR_CASES_MOCK: typeof SIMILAR_CASES_MOCK;
  REPORT_TEMPLATES_MOCK: typeof REPORT_TEMPLATES_MOCK;
  TEMPLATE_CATEGORIES_MOCK: typeof TEMPLATE_CATEGORIES_MOCK;
  REPORT_DRAFTS_MOCK: typeof REPORT_DRAFTS_MOCK;
  WRITING_METRICS_MOCK: typeof WRITING_METRICS_MOCK;
  PRE_SUBMIT_SCORE_MOCK: typeof PRE_SUBMIT_SCORE_MOCK;
  MULTI_MODALITY_MOCK: typeof MULTI_MODALITY_MOCK;
  KEYWORD_HIGHLIGHTS_MOCK: typeof KEYWORD_HIGHLIGHTS_MOCK;
  AI_CONFIDENCE_MOCK: typeof AI_CONFIDENCE_MOCK;
  AI_MODELS_MOCK: typeof AI_MODELS_MOCK;
  ANNOTATION_COLORS_MOCK: typeof ANNOTATION_COLORS_MOCK;
  ANNOTATION_TOOLS_MOCK: typeof ANNOTATION_TOOLS_MOCK;
  AUTO_SAVE_HISTORY_MOCK: typeof AUTO_SAVE_HISTORY_MOCK;
  BODY_PARTS_MOCK: typeof BODY_PARTS_MOCK;
  C_RADS_TEMPLATE: typeof C_RADS_TEMPLATE;
  CAD_RADS_TEMPLATE: typeof CAD_RADS_TEMPLATE;
  CHARGE_CODES_MOCK: typeof CHARGE_CODES_MOCK;
  COLLABORATORS_MOCK: typeof COLLABORATORS_MOCK;
  COMPLIANCE_RULES_MOCK: typeof COMPLIANCE_RULES_MOCK;
  CRITICAL_PATTERNS_MOCK: typeof CRITICAL_PATTERNS_MOCK;
  CRITICAL_RULES_MOCK: typeof CRITICAL_RULES_MOCK;
  DIFFERENTIAL_DX_MOCK: typeof DIFFERENTIAL_DX_MOCK;
  LI_RADS_TEMPLATE: typeof LI_RADS_TEMPLATE;
  LUNG_RADS_TEMPLATE: typeof LUNG_RADS_TEMPLATE;
  MULTIMODAL_EMBED_MOCK: typeof MULTIMODAL_EMBED_MOCK;
  O_RADS_TEMPLATE: typeof O_RADS_TEMPLATE;
  PHRASE_CATEGORIES_MOCK: typeof PHRASE_CATEGORIES_MOCK;
  PRINT_LAYOUTS_MOCK: typeof PRINT_LAYOUTS_MOCK;
  SPEAKER_PROFILES_MOCK: typeof SPEAKER_PROFILES_MOCK;
  STYLE_GUIDES_MOCK: typeof STYLE_GUIDES_MOCK;
  TI_RADS_TEMPLATE: typeof TI_RADS_TEMPLATE;
  TNM_STAGING_TEMPLATE: typeof TNM_STAGING_TEMPLATE;
  VOICE_COMMANDS_MOCK: typeof VOICE_COMMANDS_MOCK;
};

const data = REPORT_WRITING_DATA as ReportWritingData;

// ============================================================
// 1. RECIST 1.1 模板(40 fields)
// ============================================================

export const RECIST_TEMPLATE: StructuredTemplate = data.RECIST_TEMPLATE;

// ============================================================
// 2. BI-RADS 模板
// ============================================================

export const BIRADS_TEMPLATE: StructuredTemplate = data.BIRADS_TEMPLATE;

// ============================================================
// 3. PI-RADS 模板
// ============================================================

export const PIRADS_TEMPLATE: StructuredTemplate = data.PIRADS_TEMPLATE;

// getStructuredTemplates() moved to end of file (after all template consts)
// to keep function + dependencies in same module, preventing Vite from
// splitting the function away from its template references (TDZ v3.0.6.8-3).

// ============================================================
// 4. RECIST 实例
// ============================================================
export const RECIST_LESIONS: RecistTargetLesion[] = data.RECIST_LESIONS;

export const RECIST_RESPONSE: RecistResponse = data.RECIST_RESPONSE;

// ============================================================
// 5. BI-RADS 实例
// ============================================================
export const BIRADS_CATEGORY_MAP: Record<BiradsCategory, BiradsAssessment> =
  data.BIRADS_CATEGORY_MAP;

export const BIRADS_FINDINGS: BiradsFinding[] = data.BIRADS_FINDINGS;

// ============================================================
// 6. PI-RADS 实例
// ============================================================
export const PIRADS_ASSESSMENT: PiradsAssessment = {
  peripheralZoneScore: 4 as PiradsScore,
  transitionZoneScore: 3 as PiradsScore,
  overallScore: 4 as PiradsScore,
  overallCategory: "High",
  prostateVolumeCc: 45,
  psad: 0.27,
  findings: [
    {
      lesionId: "lsn1",
      zone: "PZ",
      t2w: 4 as PiradsScore,
      dw: 5 as PiradsScore,
      dwi: 5 as PiradsScore,
      dce: "positive",
      sizeMm: 14,
      location: "右外周带尖部",
    },
    {
      lesionId: "lsn2",
      zone: "TZ",
      t2w: 3 as PiradsScore,
      dw: 3 as PiradsScore,
      dwi: 3 as PiradsScore,
      dce: "negative",
      sizeMm: 8,
      location: "左移行带中段",
    },
  ],
};

// ============================================================
// 7. 富文本编辑器 Mock
// ============================================================
export const RICH_DEFAULT_STYLE: RichEditorStyle = data.RICH_DEFAULT_STYLE;

const BASE = import.meta.env.BASE_URL || "/";
export const RICH_IMAGES_MOCK: RichEditorImage[] = [
  {
    id: "ri-1",
    src: `${BASE}mock-images/ct-001.png`,
    alt: "胸部 CT 肺窗",
    width: 320,
    height: 240,
    keyImage: true,
    dicomRef: "1.2.840.10008.5.1.4.1.1.2.1.1234.5678",
    uploadAt: "2026-09-15T10:30:00Z",
    uploadedBy: "陈医师",
    annotation: [
      {
        type: "arrow",
        x: 120,
        y: 80,
        color: "var(--color-error-600)",
        text: "病灶",
      },
    ],
  },
  {
    id: "ri-2",
    src: `${BASE}mock-images/ct-002.png`,
    alt: "胸部 CT 纵隔窗",
    width: 320,
    height: 240,
    keyImage: false,
    dicomRef: "1.2.840.10008.5.1.4.1.1.2.1.1234.5679",
    uploadAt: "2026-09-15T10:31:00Z",
    uploadedBy: "陈医师",
  },
  {
    id: "ri-3",
    src: `${BASE}mock-images/mr-001.png`,
    alt: "MR T2 横断位",
    width: 320,
    height: 240,
    keyImage: true,
    dicomRef: "1.2.840.10008.5.1.4.1.1.4.1.9876.5432",
    uploadAt: "2026-09-15T10:35:00Z",
    uploadedBy: "陈医师",
    annotation: [
      {
        type: "circle",
        x: 150,
        y: 120,
        width: 60,
        height: 60,
        color: "#10b981",
      },
    ],
  },
];

export const RICH_DOCUMENT_MOCK: RichEditorDocument = {
  id: "doc-rpt-038",
  reportId: "rpt-038",
  content: "胸部 CT 平扫 + 增强所见...",
  html: "<h2>影像所见</h2><p>双肺纹理清晰...</p><h2>诊断意见</h2><p>1. 右肺上叶...</p>",
  plainText: "胸部 CT 平扫 + 增强所见...双肺纹理清晰...",
  images: RICH_IMAGES_MOCK,
  tables: [],
  style: { fontFamily: "SimSun", fontSize: 14, align: "left" },
  wordCount: 248,
  charCount: 1520,
  paragraphCount: 12,
  readingTimeMin: 1.5,
  writingDurationSec: 1845,
  lastEditedAt: "2026-09-15T11:00:00Z",
  lastEditedBy: "陈医师",
  version: 7,
  undoStack: [],
  redoStack: [],
  spellCheck: { enabled: true, language: "zh-CN", errors: [] },
  pagination: { totalPages: 2, currentPage: 1, split: false },
  fullscreen: false,
  splitPreview: false,
  autoSaveAt: "2026-09-15T11:00:00Z",
};

// ============================================================
// 8. AI 草稿 Mock
// ============================================================
export const AI_DRAFT_REQUEST: AiDraftRequest = data.AI_DRAFT_REQUEST;

export const AI_DRAFT_RESULT: AiDraftResult = data.AI_DRAFT_RESULT;

// ============================================================
// 9. 语音听写 Mock
// ============================================================
export const VOICE_DICTATION_MOCK: VoiceDictationSession =
  data.VOICE_DICTATION_MOCK;

// ============================================================
// 10. 影像锚定 Mock
// ============================================================
export const IMAGE_ANCHORS_MOCK: ImageAnchor[] = [
  {
    id: "ia-1",
    reportId: "rpt-038",
    studyInstanceUID: "1.2.840.10008.5.1.4.1.1.2.1.1",
    seriesInstanceUID: "1.2.840.10008.5.1.4.1.1.2.1.1.1",
    sopInstanceUID: "1.2.840.10008.5.1.4.1.1.2.1.1.1.1",
    frameNumber: 87,
    annotation: [
      {
        type: "arrow",
        coords: [{ x: 124, y: 88 }],
        label: "右肺上叶结节",
        labelEn: "RUL Nodule",
        color: "var(--color-error-600)",
      },
    ],
    keyImage: true,
    windowing: { center: -600, width: 1500 },
    thumbnail: `${BASE}mock/thumb-ct-001.png`,
    status: "active",
    createdBy: "陈医师",
    createdAt: "2026-09-15T10:30:00Z",
    pinnedBy: "陈医师",
    pinnedAt: "2026-09-15T10:30:00Z",
    usageCount: 1,
  },
  {
    id: "ia-2",
    reportId: "rpt-038",
    studyInstanceUID: "1.2.840.10008.5.1.4.1.1.2.1.1",
    seriesInstanceUID: "1.2.840.10008.5.1.4.1.1.2.1.1.1",
    sopInstanceUID: "1.2.840.10008.5.1.4.1.1.2.1.1.1.2",
    frameNumber: 88,
    annotation: [
      {
        type: "line",
        coords: [
          { x: 100, y: 80 },
          { x: 150, y: 110 },
        ],
        label: "长径 18mm",
        labelEn: "Long 18mm",
        color: "var(--color-primary-500)",
        measurement: { value: 18, unit: "mm" },
      },
      {
        type: "line",
        coords: [
          { x: 115, y: 95 },
          { x: 130, y: 110 },
        ],
        label: "短径 15mm",
        labelEn: "Short 15mm",
        color: "#10b981",
        measurement: { value: 15, unit: "mm" },
      },
    ],
    keyImage: true,
    windowing: { center: -600, width: 1500 },
    thumbnail: `${BASE}mock/thumb-ct-002.png`,
    status: "active",
    createdBy: "陈医师",
    createdAt: "2026-09-15T10:32:00Z",
    usageCount: 1,
  },
];

// ============================================================
// 11. 短语库 Mock(60+)
// ============================================================
export const PHRASES_MOCK: Phrase[] = data.PHRASES_MOCK;

// ============================================================
// 12. RadLex Mock
// ============================================================
export const RADLEX_TERMS_MOCK: RadLexTerm[] = data.RADLEX_TERMS_MOCK;

// ============================================================
// 13. 历史报告 / 相似病例 Mock
// ============================================================
export const PRIOR_REPORTS_MOCK: PriorReport[] = data.PRIOR_REPORTS_MOCK;

export const SIMILAR_CASES_MOCK: SimilarCase[] = data.SIMILAR_CASES_MOCK;

// ============================================================
// 14. 报告模板
// ============================================================
export const REPORT_TEMPLATES_MOCK: ReportTemplate[] =
  data.REPORT_TEMPLATES_MOCK;

export const TEMPLATE_CATEGORIES_MOCK: TemplateCategory[] =
  data.TEMPLATE_CATEGORIES_MOCK;

// ============================================================
// 15. 草稿
// ============================================================
export const REPORT_DRAFTS_MOCK: ReportDraft[] = data.REPORT_DRAFTS_MOCK;

// ============================================================
// 16. 书写度量 / 预评分
// ============================================================
export const WRITING_METRICS_MOCK: WritingMetrics = data.WRITING_METRICS_MOCK;

export const PRE_SUBMIT_SCORE_MOCK: PreSubmitScore = data.PRE_SUBMIT_SCORE_MOCK;

// ============================================================
// 17. 多模态 / 关键字高亮
// ============================================================
export const MULTI_MODALITY_MOCK: MultiModalityPanel = data.MULTI_MODALITY_MOCK;

export const KEYWORD_HIGHLIGHTS_MOCK: KeywordHighlight[] =
  data.KEYWORD_HIGHLIGHTS_MOCK;

// ============================================================
// 18. 主聚合(报告 ID = rpt-038 示例)
// ============================================================
export const REPORT_WRITING_CONTEXT_MOCK: ReportWritingContext = {
  reportId: "rpt-038",
  patientId: "p-038",
  modality: "CT",
  bodyPart: "胸部",
  template: RECIST_TEMPLATE,
  fields: {
    baselineDate: "2026-06-15",
    lesionCount: 5,
    measurementMethod: "CT",
    lesion1Site: "右肺上叶(尖段)",
    lesion1Long: 18,
    lesion1Baseline: 28,
    lesion2Site: "右肺中叶(外侧段)",
    lesion2Long: 12,
    lesion2Baseline: 18,
    lesion3Site: "左肺下叶(背段)",
    lesion3Long: 9,
    lesion3Baseline: 14,
    lesion4Site: "纵隔淋巴结(2R)",
    lesion4Long: 15,
    lesion4Baseline: 22,
    lesion5Site: "肝右叶(S6)",
    lesion5Long: 22,
    lesion5Baseline: 35,
    nonTargetLesions: true,
    newLesion: false,
    sumOfDiameters: 76,
    baselineSum: 117,
    percentChange: -35.0,
    responseCategory: "PR",
    treatmentLine: "2L",
    assessor: "陈医师",
  },
  recist: RECIST_RESPONSE,
  document: RICH_DOCUMENT_MOCK,
  aiDraft: AI_DRAFT_RESULT,
  voice: VOICE_DICTATION_MOCK,
  anchors: IMAGE_ANCHORS_MOCK,
  phrases: PHRASES_MOCK,
  priorReports: PRIOR_REPORTS_MOCK,
  similarCases: SIMILAR_CASES_MOCK,
  drafts: REPORT_DRAFTS_MOCK,
  metrics: WRITING_METRICS_MOCK,
  preSubmitScore: PRE_SUBMIT_SCORE_MOCK,
  multiModality: MULTI_MODALITY_MOCK,
  keywords: KEYWORD_HIGHLIGHTS_MOCK,
};

// ============================================================
// 20. AI 置信度映射
// ============================================================
export const AI_CONFIDENCE_MOCK: Record<
  string,
  { threshold: number; color: string; label: string }
> = data.AI_CONFIDENCE_MOCK;

// ============================================================
// 21. AI 模型列表
// ============================================================
export const AI_MODELS_MOCK: Array<{
  id: string;
  name: string;
  version: string;
  accuracy: number;
  vendor: string;
}> = data.AI_MODELS_MOCK;

// ============================================================
// 22. 标注颜色映射
// ============================================================
export const ANNOTATION_COLORS_MOCK: Record<string, string> =
  data.ANNOTATION_COLORS_MOCK;

// ============================================================
// 23. 标注工具
// ============================================================
export const ANNOTATION_TOOLS_MOCK: Array<{
  id: string;
  name: string;
  icon: string;
  description: string;
}> = data.ANNOTATION_TOOLS_MOCK;

// ============================================================
// 24. 自动保存历史
// ============================================================
export const AUTO_SAVE_HISTORY_MOCK: Array<{
  timestamp: string;
  version: number;
  wordCount: number;
  changeSummary: string;
}> = data.AUTO_SAVE_HISTORY_MOCK;

// ============================================================
// 25. 身体部位字典
// ============================================================
export const BODY_PARTS_MOCK: Array<{
  id: string;
  name: string;
  english: string;
  system: string;
}> = data.BODY_PARTS_MOCK;

// ============================================================
// 26. C-RADS CT结肠成像模板
// ============================================================

export const C_RADS_TEMPLATE: StructuredTemplate = data.C_RADS_TEMPLATE;

// ============================================================
// 27. CAD-RADS 2.0 模板
// ============================================================

export const CAD_RADS_TEMPLATE: StructuredTemplate = data.CAD_RADS_TEMPLATE;

// ============================================================
// 28. 收费代码(CPT)
// ============================================================
export const CHARGE_CODES_MOCK: ChargeItem[] = data.CHARGE_CODES_MOCK;

// ============================================================
// 29. 协作者
// ============================================================
export const COLLABORATORS_MOCK: Collaborator[] = data.COLLABORATORS_MOCK;

// ============================================================
// 30. 合规规则
// ============================================================
export const COMPLIANCE_RULES_MOCK: Array<{
  id: string;
  category: string;
  description: string;
  severity: string;
}> = data.COMPLIANCE_RULES_MOCK;

// ============================================================
// 31. 危急值内置模式
// ============================================================
export const CRITICAL_PATTERNS_MOCK: CriticalPattern[] =
  data.CRITICAL_PATTERNS_MOCK;

// ============================================================
// 32. 危急值规则触发器
// ============================================================
export const CRITICAL_RULES_MOCK: Array<{
  id: string;
  name: string;
  triggered: boolean;
  severity: string;
}> = data.CRITICAL_RULES_MOCK;

// ============================================================
// 33. 鉴别诊断
// ============================================================
export const DIFFERENTIAL_DX_MOCK: Array<{
  condition: string;
  probability: number;
  supporting: string[];
  icd10: string;
}> = data.DIFFERENTIAL_DX_MOCK;

// ============================================================
// 34. LI-RADS v2024 模板
// ============================================================

export const LI_RADS_TEMPLATE: StructuredTemplate = data.LI_RADS_TEMPLATE;

// ============================================================
// 35. Lung-RADS 2022 模板
// ============================================================

export const LUNG_RADS_TEMPLATE: StructuredTemplate = data.LUNG_RADS_TEMPLATE;

// ============================================================
// 36. 多模态嵌入元素
// ============================================================
export const MULTIMODAL_EMBED_MOCK: Array<{
  id: string;
  type: string;
  label: string;
  description: string;
}> = data.MULTIMODAL_EMBED_MOCK;

// ============================================================
// 37. O-RADS MRI 模板
// ============================================================

export const O_RADS_TEMPLATE: StructuredTemplate = data.O_RADS_TEMPLATE;

// ============================================================
// 38. 短语类别树
// ============================================================
export const PHRASE_CATEGORIES_MOCK: Array<{
  id: string;
  name: string;
  parentId?: string;
  count: number;
}> = data.PHRASE_CATEGORIES_MOCK;

// ============================================================
// 39. 打印布局
// ============================================================
export const PRINT_LAYOUTS_MOCK: Array<{
  id: string;
  name: string;
  description: string;
  columns: 1 | 2;
  pageSize: string;
}> = data.PRINT_LAYOUTS_MOCK;

// ============================================================
// 40. 语音配置文件
// ============================================================
export const SPEAKER_PROFILES_MOCK: VoiceProfile[] = data.SPEAKER_PROFILES_MOCK;

// ============================================================
// 41. 文风指南
// ============================================================
export const STYLE_GUIDES_MOCK: Array<{
  id: string;
  name: string;
  rules: string[];
  isDefault: boolean;
}> = data.STYLE_GUIDES_MOCK;

// ============================================================
// 42. ACR TI-RADS 模板
// ============================================================

export const TI_RADS_TEMPLATE: StructuredTemplate = data.TI_RADS_TEMPLATE;

// ============================================================
// 43. TNM 分期(AJCC 8th)模板
// ============================================================

export const TNM_STAGING_TEMPLATE: StructuredTemplate =
  data.TNM_STAGING_TEMPLATE;

// ============================================================
// 44. 语音命令
// ============================================================
export const VOICE_COMMANDS_MOCK: VoiceCommand[] = data.VOICE_COMMANDS_MOCK;

// ============================================================
// 19. 100+ 报告列表虚拟化
// ============================================================
export interface VirtualReportRow {
  id: string;
  reportId: string;
  patientId: string;
  patientName: string;
  patientGender: "男" | "女";
  patientAge: number;
  modality: string;
  bodyPart: string;
  studyDate: string;
  status: string;
  authorName: string;
  reviewerName?: string;
  priority: "普通" | "紧急" | "危重" | "会诊";
  qualityScore: number;
  wordCount: number;
  writingDurationMin: number;
  hasCritical: boolean;
  templateName: string;
  group: "draft" | "review" | "sign" | "published" | "special";
}

const PATIENT_NAMES = [
  "张敏",
  "李华",
  "王芳",
  "赵建国",
  "刘洋",
  "陈静",
  "杨阳",
  "黄海涛",
  "周琳",
  "吴桐",
  "徐文博",
  "孙文静",
  "马云",
  "朱凤",
  "胡军",
  "林涛",
  "何欣怡",
  "高翔",
  "罗明月",
  "郑伟杰",
];
const MODALITIES = ["CT", "MR", "DR", "US", "MG", "DSA", "PET-CT"];
const BODY_PARTS = [
  "胸部",
  "腹部",
  "头颅",
  "盆腔",
  "脊柱",
  "四肢",
  "心脏",
  "血管",
  "乳腺",
  "前列腺",
];
const AUTHORS = [
  "陈医师",
  "王医师",
  "李医师",
  "赵医师",
  "孙医师",
  "周医师",
  "吴医师",
  "郑医师",
];
const STATUSES = [
  "待分配",
  "已分配",
  "书写中",
  "已提交",
  "初审中",
  "初审通过",
  "终审中",
  "已审核",
  "签发中",
  "已签发",
  "已发布",
  "修订中",
  "已修订",
];
const TEMPLATES = [
  "胸部 CT 标准模板",
  "头颅 MR 标准模板",
  "上腹部 CT 增强模板",
  "乳腺钼靶标准模板",
  "腰椎 MR 平扫模板",
  "心脏 CTA 模板",
  "冠脉 CTA 模板",
  "颅脑 MR 增强模板",
  "前列腺 mpMRI 模板",
  "肺结节低剂量 CT 模板",
];
const GROUPS: VirtualReportRow["group"][] = [
  "draft",
  "review",
  "sign",
  "published",
  "special",
];

export const VIRTUAL_REPORT_LIST: VirtualReportRow[] = Array.from(
  { length: 120 },
  (_, i) => {
    const group = GROUPS[i % 5] ?? "draft";
    const statusIdx = (() => {
      switch (group) {
        case "draft":
          return i % 3;
        case "review":
          return 3 + (i % 6);
        case "sign":
          return 8 + (i % 2);
        case "published":
          return 10;
        case "special":
          return 11 + (i % 3);
      }
    })();
    const status = STATUSES[statusIdx] ?? "书写中";
    const studyDate = new Date(
      Date.now() -
        i * 86400000 -
        seededUnit(`virtual-report:${i}:studyDate`) * 86400000,
    ).toISOString();
    return {
      id: `vr-${i + 1}`,
      reportId: `RP${(2026000 + i).toString()}`,
      patientId: `p-${(1000 + i).toString()}`,
      patientName: PATIENT_NAMES[i % PATIENT_NAMES.length] ?? "匿名",
      patientGender: i % 2 === 0 ? "男" : "女",
      patientAge: 18 + (i % 70),
      modality: MODALITIES[i % MODALITIES.length] ?? "CT",
      bodyPart: BODY_PARTS[i % BODY_PARTS.length] ?? "胸部",
      studyDate,
      status,
      authorName: AUTHORS[i % AUTHORS.length] ?? "陈医师",
      reviewerName:
        group === "review" || group === "sign"
          ? AUTHORS[(i + 1) % AUTHORS.length]
          : undefined,
      priority: (["普通", "紧急", "危重", "会诊"] as const)[i % 4] ?? "普通",
      qualityScore: 60 + (i % 40),
      wordCount: 150 + ((i * 7) % 400),
      writingDurationMin: 8 + (i % 60),
      hasCritical: i % 15 === 0,
      templateName: TEMPLATES[i % TEMPLATES.length] ?? "胸部 CT 标准模板",
      group,
    };
  },
);

export const VIRTUAL_REPORT_TOTAL = VIRTUAL_REPORT_LIST.length;

// ============================================================
// 结构化模板集合(必须在所有模板定义之后,防止 Vite 代码分割把函数与依赖拆分)
// v3.0.6.8-3 TDZ 根因修复
// ============================================================
let _allStructuredTemplatesCache: StructuredTemplate[] | null = null;
export function getStructuredTemplates(): StructuredTemplate[] {
  if (!_allStructuredTemplatesCache) {
    _allStructuredTemplatesCache = [
      RECIST_TEMPLATE,
      BIRADS_TEMPLATE,
      PIRADS_TEMPLATE,
      LUNG_RADS_TEMPLATE,
      CAD_RADS_TEMPLATE,
      LI_RADS_TEMPLATE,
      TI_RADS_TEMPLATE,
      C_RADS_TEMPLATE,
      O_RADS_TEMPLATE,
      TNM_STAGING_TEMPLATE,
    ];
  }
  return _allStructuredTemplatesCache;
}

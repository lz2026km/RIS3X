// [v3.0.6.8-32] In-memory Store + IndexedDB 持久化
// 支持 CRUD 操作, 写入自动持久到 IDB, 启动时从 IDB 恢复
import Dexie, { type EntityTable } from "dexie";
// [v3.0.6.21-2] 兜底 ID 改会话序, 不再用 Math.random
import { sequentialId } from "../../utils/deterministicSeed";
import {
  PATIENT_MASTER,
  DEVICE_MASTER,
  DOCTOR_MASTER,
  EXAM_ITEM_MASTER,
} from "../../data/master";
import { resolvePatientId } from "../../data/master/idAlias";
import {
  EXAM_REPORT_PRE,
  DOCTOR_PERFORMANCE_PRE,
  DAILY_KPI_PRE,
  COSIGN_TASKS_PRE,
  QUALITY_SCORE_PRE,
} from "../../data/_generators";
// [Agent-B.1] Fallback 检查数据 (200 条 RAD-EX001..RAD-EX200)
import { initialRadiologyExams } from "../../data/initialData";
// [v3.0.6.12-A4] 危急值种子数据 (规则/级别/升级/KPI) 由 criticalValueMock 提供,
//   加载进 store 的 criticalRules / criticalLevels / criticalEscalationRules / criticalKpi
//   集合, 让 criticalExtHandlers 路由统一从 store 读取.
import {
  CRITICAL_LEVELS,
  CRITICAL_RULES,
  CRITICAL_ESCALATION_RULES,
  CRITICAL_KPI,
} from "../../data/criticalValueMock";

// [v3.0.6.12-B2] v3ReviewHandlers top-10 路由种子: 从 reportReviewMock 加载
//   reviewReviewers, reviewRejectTemplates, reviewComments, reviewAiHints,
//   reviewWorkloads, reviewKpiPersonal, reviewAssignments
import {
  REVIEWERS as REVIEWERS_SEED,
  SLA_METRICS as SLA_METRICS_SEED,
  WORKLOAD_STATS as WORKLOAD_STATS_SEED,
  REVIEW_KPI as REVIEW_KPI_SEED,
  REJECT_TEMPLATES as REJECT_TEMPLATES_SEED,
  REVIEW_COMMENTS as REVIEW_COMMENTS_SEED,
  AI_PRE_REVIEW_RESULTS as AI_PRE_REVIEW_RESULTS_SEED,
  REVIEWER_ASSIGNMENTS as REVIEWER_ASSIGNMENTS_SEED,
} from "../../data/reportReviewMock";

// ==================== IndexedDB Schema (Dexie) ====================
class RISBackendDB extends Dexie {
  patients!: EntityTable<{ id: string; data: unknown }, "id">;
  devices!: EntityTable<{ id: string; data: unknown }, "id">;
  doctors!: EntityTable<{ id: string; data: unknown }, "id">;
  examItems!: EntityTable<{ id: string; data: unknown }, "id">;
  exams!: EntityTable<{ id: string; data: unknown }, "id">;
  reports!: EntityTable<{ id: string; data: unknown }, "id">;
  criticalEvents!: EntityTable<{ id: string; data: unknown }, "id">;
  cosignTasks!: EntityTable<{ id: string; data: unknown }, "id">;
  qualityScores!: EntityTable<{ id: string; data: unknown }, "id">;
  doctorPerformance!: EntityTable<{ id: string; data: unknown }, "id">;
  dailyKpi!: EntityTable<{ id: string; data: unknown }, "id">;
  // 审计日志
  auditLog!: EntityTable<{ id: string; data: unknown }, "id">;
  // [v3.0.6.8-33] 眼科专科 28 集合 (Dexie 持久化)
  eye_studies!: EntityTable<{ id: string; data: unknown }, "id">;
  eye_series!: EntityTable<{ id: string; data: unknown }, "id">;
  eye_instances!: EntityTable<{ id: string; data: unknown }, "id">;
  eye_patients!: EntityTable<{ id: string; data: unknown }, "id">;
  eye_emrs!: EntityTable<{ id: string; data: unknown }, "id">;
  eye_ophthalmic_exams!: EntityTable<{ id: string; data: unknown }, "id">;
  eye_preop_assessments!: EntityTable<{ id: string; data: unknown }, "id">;
  eye_anes_assessments!: EntityTable<{ id: string; data: unknown }, "id">;
  eye_reports!: EntityTable<{ id: string; data: unknown }, "id">;
  eye_report_templates!: EntityTable<{ id: string; data: unknown }, "id">;
  eye_ai_models!: EntityTable<{ id: string; data: unknown }, "id">;
  eye_ai_diagnoses!: EntityTable<{ id: string; data: unknown }, "id">;
  eye_ai_heatmaps!: EntityTable<{ id: string; data: unknown }, "id">;
  eye_appointments!: EntityTable<{ id: string; data: unknown }, "id">;
  eye_follow_ups!: EntityTable<{ id: string; data: unknown }, "id">;
  eye_referrals!: EntityTable<{ id: string; data: unknown }, "id">;
  eye_surgeries!: EntityTable<{ id: string; data: unknown }, "id">;
  eye_drugs!: EntityTable<{ id: string; data: unknown }, "id">;
  eye_prescriptions!: EntityTable<{ id: string; data: unknown }, "id">;
  eye_journey_events!: EntityTable<{ id: string; data: unknown }, "id">;
  eye_education_materials!: EntityTable<{ id: string; data: unknown }, "id">;
  eye_insurance_claims!: EntityTable<{ id: string; data: unknown }, "id">;
  eye_schedules!: EntityTable<{ id: string; data: unknown }, "id">;
  eye_clinical_subspecialties!: EntityTable<
    { id: string; data: unknown },
    "id"
  >;
  eye_kpis!: EntityTable<{ id: string; data: unknown }, "id">;
  eye_quality_metrics!: EntityTable<{ id: string; data: unknown }, "id">;
  eye_measurements!: EntityTable<{ id: string; data: unknown }, "id">;
  eye_annotations!: EntityTable<{ id: string; data: unknown }, "id">;
  eye_lesion_segmentations!: EntityTable<{ id: string; data: unknown }, "id">;
  // [v3.0.6.12-B3] qualityScoringHandlers top-5 改造集合
  quality_dimensions!: EntityTable<{ id: string; data: unknown }, "id">;
  quality_scores!: EntityTable<{ id: string; data: unknown }, "id">;
  quality_kpi!: EntityTable<{ id: string; data: unknown }, "id">;
  quality_threshold_config!: EntityTable<{ id: string; data: unknown }, "id">;
  // [v3.0.6.12-B2] v3ReviewHandlers top-10 改造集合 (R3.REVIEW.ASSIST)
  review_ai_hints!: EntityTable<{ id: string; data: unknown }, "id">;
  review_history!: EntityTable<{ id: string; data: unknown }, "id">;
  review_comments!: EntityTable<{ id: string; data: unknown }, "id">;
  review_workloads!: EntityTable<{ id: string; data: unknown }, "id">;
  review_kpi_personal!: EntityTable<{ id: string; data: unknown }, "id">;
  review_sla!: EntityTable<{ id: string; data: unknown }, "id">;
  review_sla_config!: EntityTable<{ id: string; data: unknown }, "id">;
  review_reviewers!: EntityTable<{ id: string; data: unknown }, "id">;
  review_reject_templates!: EntityTable<{ id: string; data: unknown }, "id">;
  review_assignments!: EntityTable<{ id: string; data: unknown }, "id">;

  constructor() {
    super("RISBackendDB");
    this.version(1).stores({
      patients: "id",
      devices: "id",
      doctors: "id",
      examItems: "id",
      exams: "id",
      reports: "id",
      criticalEvents: "id",
      cosignTasks: "id",
      qualityScores: "id",
      doctorPerformance: "id",
      dailyKpi: "id",
      auditLog: "id, timestamp",
    });
    this.version(2).stores({
      // v1 集合
      patients: "id",
      devices: "id",
      doctors: "id",
      examItems: "id",
      exams: "id",
      reports: "id",
      criticalEvents: "id",
      cosignTasks: "id",
      qualityScores: "id",
      doctorPerformance: "id",
      dailyKpi: "id",
      auditLog: "id, timestamp",
      // [v3.0.6.8-33] 眼科 28 集合
      eye_studies: "id, patientId, modality, status",
      eye_series: "id, studyId, modality",
      eye_instances: "id, seriesId",
      eye_patients: "id, patientNo",
      eye_emrs: "id, patientId, visitDate",
      eye_ophthalmic_exams: "id, patientId, examType, examDate",
      eye_preop_assessments: "id, patientId, surgeryDate",
      eye_anes_assessments: "id, patientId, surgeryId",
      eye_reports: "id, patientId, reportType, status",
      eye_report_templates: "id, templateType, specialty",
      eye_ai_models: "id, modelName, diseaseCategory",
      eye_ai_diagnoses: "id, patientId, studyId, modelId, status",
      eye_ai_heatmaps: "id, diagnosisId",
      eye_appointments: "id, patientId, doctorId, appointmentDate, status",
      eye_follow_ups: "id, patientId, dueDate, status",
      eye_referrals: "id, patientId, status",
      eye_surgeries: "id, patientId, doctorId, surgeryDate, status",
      eye_drugs: "id, drugName, category",
      eye_prescriptions: "id, patientId, doctorId, prescribedAt",
      eye_journey_events: "id, patientId, eventType, eventDate",
      eye_education_materials: "id, category, language",
      eye_insurance_claims: "id, patientId, claimDate, status",
      eye_schedules: "id, doctorId, scheduleDate",
      eye_notification_templates: "id, templateType",
      eye_clinical_subspecialties: "id, patientId, subspecialtyType",
      eye_kpis: "id, metricName, period",
      eye_quality_metrics: "id, studyId, examType",
      eye_measurements: "id, studyId, measurementType",
      eye_annotations: "id, studyId, annotationType",
      eye_lesion_segmentations: "id, studyId",
      // [v3.0.6.8-53] 口腔专科集合
      dental_studies: "id, patientId, modality, region",
      dental_charts: "id, patientId",
      dental_treatments: "id, patientId, treatmentType, status",
      dental_invoices: "id, patientId, status",
      dental_appointments: "id, patientId, doctorId, date",
    });
    // [v3.0.6.12-B3] qualityScoringHandlers top-5 改造: 增量声明新集合
    //   Dexie 累计保留 v1/v2 旧表, 仅新增 quality_* 4 张表
    this.version(3).stores({
      quality_dimensions: "id",
      quality_scores: "id, reportId",
      quality_kpi: "id",
      quality_threshold_config: "id",
    });
    // [v3.0.6.12-B2] v3ReviewHandlers top-10 改造: 增量声明新集合
    //   Dexie 累计保留 v1/v2/v3 旧表, 仅新增 review_* 10 张表
    this.version(4).stores({
      review_ai_hints: "id, reportId",
      review_history: "id, taskId, timestamp",
      review_comments: "id, taskId, createdAt",
      review_workloads: "id, reviewerId, period",
      review_kpi_personal: "id",
      review_sla: "id",
      review_sla_config: "id",
      review_reviewers: "id",
      review_reject_templates: "id, category",
      review_assignments: "id, taskId, reviewerId",
    });
    // [v3.0.6.33-1] 报告书写数据统一入 canonical store 并持久化 (原先只在模块内 Map,
    //   刷新即丢): 结构化字段 / 报告批注 / 分发渠道配置
    this.version(5).stores({
      report_structured_fields: "id",
      report_comments: "id, reportId",
      dist_channel_configs: "id",
    });
  }
}

// ==================== 检测 IndexedDB 可用性 ====================
function isIndexedDBAvailable(): boolean {
  try {
    return typeof indexedDB !== "undefined" && indexedDB !== null;
  } catch {
    return false;
  }
}

const USE_IDB = isIndexedDBAvailable();

let db: RISBackendDB | null = null;
if (USE_IDB) {
  try {
    db = new RISBackendDB();
  } catch (e) {
    console.warn("[RIS Backend] IndexedDB 初始化失败, 降级到纯内存:", e);
    db = null;
  }
}

// 动态表访问: Dexie 实例按集合名索引 (未在 schema 声明的集合运行时返回 undefined)
type DbTable = EntityTable<{ id: string; data: unknown }, "id">;
type DbWithTables = RISBackendDB & Record<string, DbTable | undefined>;
function dbTable(name: string): DbTable | undefined {
  return db ? (db as DbWithTables)[name] : undefined;
}

// ==================== In-memory 缓存 ====================
const memoryStore: Map<string, Map<string, unknown>> = new Map();

const COLLECTIONS = [
  "patients",
  "devices",
  "doctors",
  "examItems",
  "exams",
  "reports",
  "criticalEvents",
  "cosignTasks",
  "qualityScores",
  "doctorPerformance",
  "dailyKpi",
  // [v3.0.6.8-33] 眼科专科 28 集合 (PACS/EMR/AI/RIS/Report/KPI/Subspecialty/Journey)
  "eye_studies",
  "eye_series",
  "eye_instances",
  "eye_patients",
  "eye_emrs",
  "eye_ophthalmic_exams",
  "eye_preop_assessments",
  "eye_anes_assessments",
  "eye_reports",
  "eye_report_templates",
  "eye_ai_models",
  "eye_ai_diagnoses",
  "eye_ai_heatmaps",
  "eye_appointments",
  "eye_follow_ups",
  "eye_referrals",
  "eye_surgeries",
  "eye_drugs",
  "eye_prescriptions",
  "eye_journey_events",
  "eye_education_materials",
  "eye_insurance_claims",
  "eye_schedules",
  "eye_notification_templates",
  "eye_clinical_subspecialties",
  "eye_kpis",
  "eye_quality_metrics",
  "eye_measurements",
  "eye_annotations",
  "eye_lesion_segmentations",
  // [v3.0.6.8-53] 口腔专科集合
  "dental_studies",
  "dental_charts",
  "dental_treatments",
  "dental_invoices",
  "dental_appointments",
  "cad_designs",
  "implant_plans_3d",
  "surgical_guides",
  "ceph_studies",
  "aligner_plans",
  // [v3.0.6.11-10] 生成的演示数据
  "kpiHistory",
  "invoices",
  "sites",
  // [v3.0.6.12-A4] v3ReportHandlers top-20 路由支持集合
  "writing_templates",
  "writing_drafts",
  "writing_ai_drafts",
  "dist_channels",
  "dist_tasks",
  "dist_receipts",
  "quality_reports",
  "quality_exports",
  // [v3.0.6.12-A4] 危急值元数据集合 (从 criticalValueMock 种子加载)
  "criticalRules",
  "criticalLevels",
  "criticalEscalationRules",
  "criticalKpi",
  // [v3.0.6.12-B3] qualityScoringHandlers top-5 改造集合
  "quality_dimensions",
  "quality_scores",
  "quality_kpi",
  "quality_threshold_config",
  // [v3.0.6.12-B2] v3ReviewHandlers top-10 改造集合 (R3.REVIEW.ASSIST)
  "review_ai_hints",
  "review_history",
  "review_comments",
  "review_workloads",
  "review_kpi_personal",
  "review_sla",
  "review_sla_config",
  "review_reviewers",
  "review_reject_templates",
  "review_assignments",
  // [v3.0.6.11-60] Batch 3 壳页面真实化集合
  "pacs_servers",
  "pacs_storage",
  "term_mappings",
  "consents",
  "dental_ai_findings",
  "value5step",
  // [v3.0.6.11-61] 环境式 AI 报告草稿
  "ai_report_drafts",
  // [v3.0.6.11-88 W2B-2] 会诊评论 (CollaborationPage /consultations/:id/comments)
  "consultation_comments",
  // [W1-5] 导出审批申请 (exportApprovalHandlers 使用)
  "exportApprovals",
  // [W1-5] 收费项目 (financeHandlers 使用)
  "chargeItems",
  // [G005 Wave 2A] 危急值电话/短信网关记录 (CriticalValueCard / AutoCallSmsLog)
  "callLogs",
  "smsLogs",
  // [G005 Wave 2A] 委员会会诊 (多医生合议, CommitteeRoomPage)
  "committee_consultations",
  // [v3.0.6.11-7] 工作流定义/步骤/SLA策略/路由规则 (workflowHandlers)
  "definitions",
  "definition",
  "steps",
  "policies",
  "policy",
  "rules",
  "rule",
  // [v3.0.6.33-1] 报告书写数据 (p0ReportDataConfigHandlers): 原先模块内 Map, 刷新即丢
  "report_structured_fields",
  "report_comments",
  "dist_channel_configs",
] as const;
type Collection = (typeof COLLECTIONS)[number];

// ==================== 种子分组 ====================
// [v3.0.6.25-1] 性能: 首屏只同步种子核心集合 (患者主数据/检查/报告/KPI/危急值元数据/
//   审核/质控评分), 眼科/口腔/大规模演示数据按集合懒加载. 任一集合首次被访问时触发其
//   所属分组; initStore() 仍会等待全部分组, 保证测试与 await initStore() 语义不变.
type SeedGroupKey =
  "eye" | "dental" | "criticalValues" | "kpiHistory" | "finance" | "sites";

interface SeedGroupState {
  promise: Promise<void>;
}

const seedGroups = new Map<SeedGroupKey, SeedGroupState>();

const EYE_COLLECTIONS: readonly Collection[] = [
  "eye_studies",
  "eye_series",
  "eye_instances",
  "eye_patients",
  "eye_emrs",
  "eye_ophthalmic_exams",
  "eye_preop_assessments",
  "eye_anes_assessments",
  "eye_reports",
  "eye_report_templates",
  "eye_ai_models",
  "eye_ai_diagnoses",
  "eye_ai_heatmaps",
  "eye_appointments",
  "eye_follow_ups",
  "eye_referrals",
  "eye_surgeries",
  "eye_drugs",
  "eye_prescriptions",
  "eye_journey_events",
  "eye_education_materials",
  "eye_insurance_claims",
  "eye_schedules",
  "eye_notification_templates",
  "eye_clinical_subspecialties",
  "eye_kpis",
  "eye_quality_metrics",
  "eye_measurements",
  "eye_annotations",
  "eye_lesion_segmentations",
];

const DENTAL_COLLECTIONS: readonly Collection[] = [
  "dental_studies",
  "dental_charts",
  "dental_treatments",
  "dental_invoices",
];

const COLLECTION_SEED_GROUP: Partial<Record<Collection, SeedGroupKey>> = {
  criticalEvents: "criticalValues",
  kpiHistory: "kpiHistory",
  invoices: "finance",
  sites: "sites",
};
for (const name of EYE_COLLECTIONS) COLLECTION_SEED_GROUP[name] = "eye";
for (const name of DENTAL_COLLECTIONS) COLLECTION_SEED_GROUP[name] = "dental";

// 让出主线程: postTask(background) → requestIdleCallback → setTimeout(0)
function yieldToMain(): Promise<void> {
  const sched = (
    globalThis as {
      scheduler?: {
        postTask?: (
          cb: () => void,
          opts?: { priority?: string },
        ) => Promise<unknown>;
      };
    }
  ).scheduler;
  if (sched && typeof sched.postTask === "function") {
    return Promise.resolve(
      sched.postTask(() => undefined, { priority: "background" }),
    ).then(
      () => undefined,
      () => undefined,
    );
  }
  if (typeof requestIdleCallback === "function") {
    return new Promise<void>((resolve) => {
      requestIdleCallback(() => resolve(), { timeout: 200 });
    });
  }
  return new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });
}

function ensureSeedGroup(key: SeedGroupKey): Promise<void> {
  const existing = seedGroups.get(key);
  if (existing) return existing.promise;
  let settle!: () => void;
  const state: SeedGroupState = {
    promise: new Promise<void>((resolve) => {
      settle = resolve;
    }),
  };
  // 先登记再启动, 防止分组内 getCollection() 重入触发自身
  seedGroups.set(key, state);
  void SEED_GROUP_LOADERS[key]().then(
    () => {
      settle();
    },
    (e: Error) => {
      console.warn(
        `[RIS Seed] 演示数据分组 ${key} 加载失败（不影响运行）:`,
        e.message,
      );
      settle();
    },
  );
  return state.promise;
}

const SEED_GROUP_PRELOAD_ORDER: readonly SeedGroupKey[] = [
  "eye",
  "dental",
  "criticalValues",
  "kpiHistory",
  "finance",
  "sites",
];

let preloadStarted = false;
// 首屏渲染让出后再在后台逐个预载分组, 不阻塞首屏; 分组之间再次让出主线程
function preloadSeedGroupsInBackground(): void {
  if (preloadStarted) return;
  preloadStarted = true;
  void (async () => {
    await yieldToMain();
    for (const key of SEED_GROUP_PRELOAD_ORDER) {
      await ensureSeedGroup(key);
      await yieldToMain();
    }
  })();
}

// 后台预载完成所有分组 (initStore / 测试用)
async function seedAllGroups(): Promise<void> {
  for (const key of SEED_GROUP_PRELOAD_ORDER) {
    await ensureSeedGroup(key);
    await yieldToMain();
  }
}

function getCollection(name: Collection): Map<string, unknown> {
  let col = memoryStore.get(name);
  if (!col) {
    col = new Map();
    memoryStore.set(name, col);
  }
  // [v3.0.6.21-2] 首次访问相关集合时才加载对应演示数据块
  triggerHeavyData(name);
  return col;
}

// [v3.0.6.11-10] 异步加载大规模检查/报告数据
async function loadGeneratedExamDataAsync(
  _getCol: (n: string) => Map<string, unknown>,
  examsCol: Map<string, unknown>,
  reportsCol: Map<string, unknown>,
): Promise<void> {
  try {
    const [examsData, reportsData] = await Promise.all([
      fetch("/data/unified-exams.json")
        .then((r) => r.json())
        .catch(() => null),
      fetch("/data/unified-reports.json")
        .then((r) => r.json())
        .catch(() => null),
    ]);
    if (examsData && Array.isArray(examsData)) {
      examsData.forEach((e: Record<string, unknown>) => {
        const key = (e.id || e.reportId) as string;
        // [v3.0.6.35-1] IDB 恢复/已编辑的数据优先, 不被启动快照覆盖
        if (!examsCol.has(key)) examsCol.set(key, e);
      });
      console.info(`[RIS Seed] 加载了 ${examsData.length} 条统一检查数据`);
    }
    if (reportsData && Array.isArray(reportsData)) {
      reportsData.forEach((r: Record<string, unknown>) => {
        const key = (r.id || r.reportId) as string;
        // [v3.0.6.35-1] reports 是 exams 的正文索引: 已恢复/已同步的正文优先,
        //   启动快照只在索引缺该报告时补齐, 避免旧快照覆盖用户编辑。
        if (!reportsCol.has(key)) reportsCol.set(key, r);
      });
      console.info(`[RIS Seed] 加载了 ${reportsData.length} 条统一报告数据`);
    }
  } catch (e) {
    console.info(
      "[RIS Seed] 演示检查/报告数据懒加载跳过（不影响运行）:",
      (e as Error).message,
    );
  }
}

// [W2-4] 危急值患者联动检查: 患者详情(检查历史/影像/时间线/报告)与危急值数据自洽
//   对每个无对应 Exam 的危急值, 派生一条 Exam (patientId/modality/bodyPart/状态), 挂入 exams 集合
function seedCriticalExamLinks(): void {
  const examsCol = getCollection("exams");
  const existing = new Set<string>();
  Array.from(examsCol.values()).forEach((e) =>
    existing.add(String((e as Record<string, unknown>).patientId ?? "")),
  );
  const criticals = Array.from(
    getCollection("criticalEvents").values(),
  ) as Array<Record<string, unknown>>;
  let added = 0;
  criticals.forEach((c, i: number) => {
    const pid = String(c.patientId ?? "");
    if (!pid || existing.has(pid)) return;
    existing.add(pid);
    const examId = (c.examId ||
      `RAD-EX-CRIT-${String(i + 1).padStart(6, "0")}`) as string;
    const reportId = (c.reportId ||
      `RPT-CRIT-${String(i + 1).padStart(6, "0")}`) as string;
    // 以 reportId 为 key (与 EXAM_REPORT_PRE 一致), 保证 /reports/:id 与 /reports 列表可命中
    if (examsCol.has(reportId)) return;
    examsCol.set(reportId, {
      id: reportId,
      reportId,
      examId,
      patientId: pid,
      patientName: c.patientName ?? "未知患者",
      patientAge: c.age,
      patientGender: c.gender,
      modality: c.modality ?? "CT",
      bodyPart: c.bodyPart ?? "未知",
      examItem: `${c.modality ?? "CT"} ${c.bodyPart ?? "检查"}`,
      examItemName: `${c.modality ?? "CT"} ${c.bodyPart ?? "检查"}`,
      status: "已签发",
      priority: "加急",
      examAt: c.reportedAt ?? c.reportedTime ?? new Date().toISOString(),
      hasCriticalValue: true,
      deviceId: "",
      deviceModel: "",
      doctorId: c.reportedById,
      reportDoctorId: c.reportedById,
      clinicalDiagnosis: c.detail ?? c.ruleName ?? "",
      findings: c.detail ?? c.finding ?? "",
      impression: c.detail ?? c.finding ?? "",
      imagesAcquired: 0,
      createdAt: c.reportedAt ?? new Date().toISOString(),
      updatedAt: c.reportedAt ?? new Date().toISOString(),
    });
    added++;
  });
  if (added > 0)
    console.info(`[RIS Seed] [W2-4] 危急值患者联动派生 ${added} 条检查记录`);
}

let initialized = false;
let initPromise: Promise<void> | null = null;

// [G005] 患者 ID 引用完整性: 种子集合里的遗留/专科/预约 patientId 统一改写为主数据
//   P000001-P049700 (resolvePatientId)。先收集差异再落盘; 键本身是旧 patientId 的
//   集合 (如 dental_charts) 同步换键, 保持集合内部自洽。
// [v3.0.6.25-1] 可选 collections 参数: 分组懒加载后只归一该分组的集合, 避免全量重扫。
export function sanitizePatientIds(
  collections?: readonly Collection[],
): number {
  const patches: Array<{
    col: Map<string, unknown>;
    oldKey: string;
    newKey: string;
    rec: Record<string, unknown>;
  }> = [];
  const targets = collections
    ? collections
        .map((name) => memoryStore.get(name))
        .filter((col): col is Map<string, unknown> => !!col)
    : Array.from(memoryStore.values());
  // [v3.0.6.33-1] canonical 患者主数据中真实存在的 id 不参与遗留别名归一:
  //   POST /patients 新建的 id (如 P281561) 超出主数据区间, 会被 resolvePatientId
  //   当成遗留命名空间哈希成另一个患者, 导致刚建的检查/报告挂到错误患者。
  const canonicalPatients = memoryStore.get("patients");
  for (const col of targets) {
    for (const [key, value] of col) {
      if (!value || typeof value !== "object") continue;
      const raw = (value as { patientId?: unknown }).patientId;
      if (typeof raw !== "string" || raw === "") continue;
      if (canonicalPatients?.has(raw)) continue;
      const next = resolvePatientId(raw);
      if (next === raw) continue;
      patches.push({
        col,
        oldKey: key,
        newKey: key === raw ? next : key,
        rec: { ...(value as Record<string, unknown>), patientId: next },
      });
    }
  }
  for (const p of patches) {
    p.col.set(p.newKey, p.rec);
    if (p.newKey !== p.oldKey) p.col.delete(p.oldKey);
  }
  return patches.length;
}

// ==================== 初始化 ====================
// [v3.0.6.12-B3] qualityScoringHandlers top-5: 同步路径使用的种子 (15 维度 + KPI + 阈值)
const QUALITY_DIMENSIONS_SEED: Array<{
  id: string;
  key: string;
  category: string;
  name: string;
  weight: number;
}> = [
  {
    id: "completeness_findings",
    key: "completeness_findings",
    category: "completeness",
    name: "检查所见完整性",
    weight: 0.04,
  },
  {
    id: "completeness_impression",
    key: "completeness_impression",
    category: "completeness",
    name: "诊断印象完整性",
    weight: 0.04,
  },
  {
    id: "completeness_recommendation",
    key: "completeness_recommendation",
    category: "completeness",
    name: "建议完整性",
    weight: 0.03,
  },
  {
    id: "completeness_structured",
    key: "completeness_structured",
    category: "completeness",
    name: "结构化字段完整",
    weight: 0.05,
  },
  {
    id: "completeness_signature",
    key: "completeness_signature",
    category: "completeness",
    name: "签名完整",
    weight: 0.04,
  },
  {
    id: "accuracy_diagnosis_match",
    key: "accuracy_diagnosis_match",
    category: "accuracy",
    name: "所见-诊断一致",
    weight: 0.06,
  },
  {
    id: "accuracy_anatomy_laterality",
    key: "accuracy_anatomy_laterality",
    category: "accuracy",
    name: "解剖方位正确",
    weight: 0.04,
  },
  {
    id: "accuracy_clinical_reference",
    key: "accuracy_clinical_reference",
    category: "accuracy",
    name: "结合临床",
    weight: 0.04,
  },
  {
    id: "accuracy_critical_marking",
    key: "accuracy_critical_marking",
    category: "accuracy",
    name: "危急值标记",
    weight: 0.04,
  },
  {
    id: "accuracy_no_contradiction",
    key: "accuracy_no_contradiction",
    category: "accuracy",
    name: "无逻辑矛盾",
    weight: 0.02,
  },
  {
    id: "timeliness_tat_met",
    key: "timeliness_tat_met",
    category: "timeliness",
    name: "TAT 达标",
    weight: 0.08,
  },
  {
    id: "timeliness_priority_handling",
    key: "timeliness_priority_handling",
    category: "timeliness",
    name: "优先级处理",
    weight: 0.04,
  },
  {
    id: "timeliness_on_time_rate",
    key: "timeliness_on_time_rate",
    category: "timeliness",
    name: "个人按时率",
    weight: 0.04,
  },
  {
    id: "timeliness_submit_within_window",
    key: "timeliness_submit_within_window",
    category: "timeliness",
    name: "提交及时",
    weight: 0.02,
  },
  {
    id: "timeliness_sign_within_window",
    key: "timeliness_sign_within_window",
    category: "timeliness",
    name: "签发及时",
    weight: 0.02,
  },
];

const QUALITY_KPI_SEED = {
  id: "current",
  totalEvaluated: 1248,
  avgTotal: 88.6,
  publishableRate: 81.7,
  bonusEligibleRate: 41.3,
  gradeDistribution: { A: 542, B: 478, C: 168, D: 60 },
  // [G005 demo] 30 天趋势 seed (确定性), 避免评分 KPI 折线为空
  trend30d: Array.from({ length: 30 }, (_, i) => ({
    date: new Date(Date.UTC(2026, 7, 25) + i * 86400000)
      .toISOString()
      .slice(0, 10),
    avgScore: 85 + ((i * 7 + 3) % 8),
    evaluated: 30 + ((i * 5 + 11) % 20),
    gradeA: 12 + ((i * 3 + 2) % 8),
  })),
};

const QUALITY_THRESHOLD_SEED = {
  id: "default",
  criticalMaxMinutes: 30,
  emergencyMaxHours: 2,
  routineMaxHours: 24,
  inpatientMaxHours: 12,
  publishBlockThreshold: 60,
  bonusThreshold: 85,
  hardFailCodes: ["critical-not-marked", "left-right-confusion"],
  version: 5,
  updatedAt: new Date(Date.now() - 72 * 3600 * 1000).toISOString(),
  updatedBy: "D001",
};

function seedQualityScoringCollections(): void {
  QUALITY_DIMENSIONS_SEED.forEach((d) =>
    getCollection("quality_dimensions").set(d.id, d),
  );
  getCollection("quality_kpi").set("current", QUALITY_KPI_SEED);
  getCollection("quality_threshold_config").set(
    "default",
    QUALITY_THRESHOLD_SEED,
  );
}

// [v3.0.6.12-B2] v3ReviewHandlers top-10 路由种子
//   - reviewers / reject-templates / review-comments / ai-hints
//     来源: reportReviewMock.ts
//   - review-history / assignments: 初始为空, 由 POST 写入
//   - workloads / kpi-personal / sla / sla-config: 单条快照 (id='current')
function seedReviewAssistCollections(): void {
  REVIEWERS_SEED.forEach((r) => getCollection("review_reviewers").set(r.id, r));
  REJECT_TEMPLATES_SEED.forEach((t) =>
    getCollection("review_reject_templates").set(t.id, t),
  );
  REVIEW_COMMENTS_SEED.forEach((c) =>
    getCollection("review_comments").set(c.id, c),
  );
  AI_PRE_REVIEW_RESULTS_SEED.forEach((a) =>
    getCollection("review_ai_hints").set(a.id, a),
  );
  REVIEWER_ASSIGNMENTS_SEED.forEach((a) =>
    getCollection("review_assignments").set(a.id, a),
  );
  WORKLOAD_STATS_SEED.forEach((w) =>
    getCollection("review_workloads").set(w.reviewerId, w),
  );
  getCollection("review_kpi_personal").set("current", REVIEW_KPI_SEED);
  getCollection("review_sla").set("current", SLA_METRICS_SEED);
  getCollection("review_sla_config").set("default", {
    id: "default",
    initialReviewSLA: SLA_METRICS_SEED.initialReviewSLA,
    finalReviewSLA: SLA_METRICS_SEED.finalReviewSLA,
    signSLA: SLA_METRICS_SEED.signSLA,
    cosignSLA: SLA_METRICS_SEED.cosignSLA,
    escalateSLA: SLA_METRICS_SEED.escalateSLA,
  });
}

// ==================== 核心同步种子 ====================
// 首屏与常规页面直接依赖的集合: 患者/设备/医生/检查项目主数据, 检查/报告,
// 质控评分, 会诊任务, 医生绩效, 日 KPI, 危急值元数据, 审核辅助, 质控评分维度。
function seedCoreCollections(): void {
  const patients = getCollection("patients");
  PATIENT_MASTER.forEach((p) => patients.set(p.id, p));
  const devices = getCollection("devices");
  DEVICE_MASTER.forEach((d) => devices.set(d.id, d));
  const doctors = getCollection("doctors");
  DOCTOR_MASTER.forEach((d) => doctors.set(d.id, d));
  const examItems = getCollection("examItems");
  EXAM_ITEM_MASTER.forEach((e) => examItems.set(e.code, e));

  const exams = getCollection("exams");
  EXAM_REPORT_PRE.forEach((e) => exams.set(e.reportId, e));
  // [Agent-B.1] 将 initialRadiologyExams (RAD-EX001..RAD-EX200) 也 seed 进 exams,
  //   ID 不与 EXAM_REPORT_PRE (RPT-...) 或 unified-exams.json (RAD-EX-...) 冲突,
  //   确保 store 加载早期/IDB 恢复失败时 fallback 数据可从 store 读取.
  initialRadiologyExams.forEach((e) => exams.set(e.id, e));

  const qualityScores = getCollection("qualityScores");
  QUALITY_SCORE_PRE.forEach((q) => qualityScores.set(q.id, q));
  // [v3.0.6.12-A4] criticalEvents 仅由 GENERATED_CRITICAL_VALUES 提供 (500 条),
  //   原 CRITICAL_EVENTS_PRE (300 条) 已移除以避免同 collection 两种 shape 混存.
  const cosignTasks = getCollection("cosignTasks");
  COSIGN_TASKS_PRE.forEach((c) => cosignTasks.set(c.id, c));
  const doctorPerformance = getCollection("doctorPerformance");
  DOCTOR_PERFORMANCE_PRE.forEach((d) => doctorPerformance.set(d.id, d));
  const dailyKpi = getCollection("dailyKpi");
  DAILY_KPI_PRE.forEach((d) => dailyKpi.set(d.date, d));

  // [v3.0.6.12-A4] 危急值元数据 (规则/级别/升级/KPI) 从 criticalValueMock 种子加载
  const criticalRules = getCollection("criticalRules");
  CRITICAL_RULES.forEach((r) => criticalRules.set(r.id, r));
  const criticalLevels = getCollection("criticalLevels");
  CRITICAL_LEVELS.forEach((l) => criticalLevels.set(l.level, l));
  const criticalEscalationRules = getCollection("criticalEscalationRules");
  CRITICAL_ESCALATION_RULES.forEach((r) =>
    criticalEscalationRules.set(r.id, r),
  );
  getCollection("criticalKpi").set("current", CRITICAL_KPI);

  // [v3.0.6.12-B3] qualityScoringHandlers top-5 路由种子
  //   dimensions: 15 条按 key 作为 id 加载
  //   kpi / threshold_config: 单条当前快照 (id = 'current' / 'default')
  //   scores: 初始为空, 由 POST /evaluate 写入
  seedQualityScoringCollections();

  // [v3.0.6.12-B2] v3ReviewHandlers top-10 路由种子
  //   reviewers (10) / reject-templates (12) / review-comments (5) / ai-hints (2)
  //   assignments (3) / workloads (6) / kpi-personal / sla / sla-config (单条快照)
  seedReviewAssistCollections();
}

// ==================== 专科/重型分组种子 ====================
// 分组加载可能晚于 IDB 恢复: 已恢复的用户数据优先, 不被基线种子覆盖
function setSeedRecord(
  col: Map<string, unknown>,
  key: string,
  value: unknown,
): void {
  if (!col.has(key)) col.set(key, value);
}

// 种子记录: mock 数据为无类型对象字面量, 声明常用集合键字段便于派生 id
type SeedRow = {
  id: string;
  patientId: string;
  studyId: string;
  seriesId: string;
  emrId: string;
  modelId: string;
  diagnosisId: string;
  appointmentId: string;
  followUpId: string;
  referralId: string;
  drugId: string;
  templateId: string;
  reportId: string;
  materialId: string;
  criticalValueId: string;
  [key: string]: unknown;
};

// [v3.0.6.8-33] 眼科专科数据 (21 个数据集)
function seedEyeCollections(m: object): void {
  const {
    MOCK_EYE_PATIENTS = [],
    MOCK_EYE_STUDIES = [],
    MOCK_EYE_SERIES = [],
    MOCK_KEY_IMAGES = [],
    MOCK_OCT_MAPS = [],
    MOCK_VISUAL_FIELDS = [],
    MOCK_EYE_MEASUREMENTS = [],
    MOCK_ANNOTATIONS = [],
    MOCK_LESION_SEGMENTATIONS = [],
    MOCK_AI_MODELS = [],
    MOCK_AI_DIAGNOSES = [],
    MOCK_AI_HEATMAPS = [],
    MOCK_STRABISMUS_EXAMS = [],
    MOCK_NEURO_OPHTHALMIC_EXAMS = [],
    MOCK_ONCOLOGY_RECORDS = [],
    MOCK_CONTACT_LENS_FITTINGS = [],
    MOCK_LOW_VISION_ASSESSMENTS = [],
    MOCK_OPHTHALMIC_DRUGS = [],
    MOCK_PRESCRIPTIONS = [],
    MOCK_EDUCATION_MATERIALS = [],
    MOCK_OPHTHALMOLOGY_EMR_LIST = [],
    MOCK_PRE_OP_ASSESSMENTS = [],
    MOCK_INSURANCE_CLAIMS = [],
    MOCK_FINDINGS_LIBRARY = [],
    MOCK_GRADING_SCALES = [],
    MOCK_IMAGE_QC = [],
    MOCK_REPORTS = [],
    MOCK_IOL_INVENTORY = [],
    MOCK_QUALITY_METRICS = [],
    MOCK_REPORT_TEMPLATES = [],
    MOCK_VISION = [],
    MOCK_APPOINTMENTS = [],
    MOCK_SURGERY_APPOINTMENTS = [],
    MOCK_FOLLOW_UPS = [],
    MOCK_REFERRALS = [],
    MOCK_DOCTOR_SCHEDULES = [],
    MOCK_NOTIFICATION_TEMPLATES = [],
    MOCK_CRITICAL_VALUES = [],
  } = m as Record<string, SeedRow[]>;

  const eyePatients = getCollection("eye_patients");
  MOCK_EYE_PATIENTS.forEach((p) =>
    setSeedRecord(eyePatients, p.id || p.patientId || sequentialId("EP"), p),
  );
  const eyeStudies = getCollection("eye_studies");
  MOCK_EYE_STUDIES.forEach((s) =>
    setSeedRecord(eyeStudies, s.studyId || s.id, s),
  );
  const eyeSeries = getCollection("eye_series");
  MOCK_EYE_SERIES.forEach((s) =>
    setSeedRecord(eyeSeries, s.seriesId || s.id, s),
  );
  const eyeMeasurements = getCollection("eye_measurements");
  MOCK_EYE_MEASUREMENTS.forEach((m, i: number) =>
    setSeedRecord(eyeMeasurements, m.id || `MS${i}`, m),
  );
  const eyeAnnotations = getCollection("eye_annotations");
  MOCK_ANNOTATIONS.forEach((a, i: number) =>
    setSeedRecord(eyeAnnotations, a.id || `AN${i}`, a),
  );
  const eyeLesions = getCollection("eye_lesion_segmentations");
  MOCK_LESION_SEGMENTATIONS.forEach((l, i: number) =>
    setSeedRecord(eyeLesions, l.id || `LS${i}`, l),
  );
  const eyeInstances = getCollection("eye_instances");
  MOCK_KEY_IMAGES.forEach((k, i: number) =>
    setSeedRecord(eyeInstances, k.id || `KI${i}`, k),
  );
  MOCK_OCT_MAPS.forEach((o, i: number) =>
    setSeedRecord(eyeInstances, o.id || `OCT${i}`, o),
  );
  MOCK_VISUAL_FIELDS.forEach((v, i: number) =>
    setSeedRecord(eyeInstances, v.id || `VF${i}`, v),
  );

  const eyeEmrs = getCollection("eye_emrs");
  MOCK_OPHTHALMOLOGY_EMR_LIST.forEach((e) =>
    setSeedRecord(eyeEmrs, e.id || e.emrId, e),
  );
  const eyePreop = getCollection("eye_preop_assessments");
  MOCK_PRE_OP_ASSESSMENTS.forEach((p, i: number) =>
    setSeedRecord(eyePreop, p.id || `POA${i}`, p),
  );

  const eyeAiModels = getCollection("eye_ai_models");
  MOCK_AI_MODELS.forEach((m) =>
    setSeedRecord(eyeAiModels, m.id || m.modelId, m),
  );
  const eyeAiDiagnoses = getCollection("eye_ai_diagnoses");
  MOCK_AI_DIAGNOSES.forEach((d) =>
    setSeedRecord(eyeAiDiagnoses, d.id || d.diagnosisId, d),
  );
  const eyeAiHeatmaps = getCollection("eye_ai_heatmaps");
  MOCK_AI_HEATMAPS.forEach((h, i: number) =>
    setSeedRecord(eyeAiHeatmaps, h.id || `HM${i}`, h),
  );

  const eyeAppointments = getCollection("eye_appointments");
  MOCK_APPOINTMENTS.forEach((a) =>
    setSeedRecord(eyeAppointments, a.id || a.appointmentId, a),
  );
  const eyeFollowUps = getCollection("eye_follow_ups");
  MOCK_FOLLOW_UPS.forEach((f) =>
    setSeedRecord(eyeFollowUps, f.id || f.followUpId, f),
  );
  const eyeReferrals = getCollection("eye_referrals");
  MOCK_REFERRALS.forEach((r) =>
    setSeedRecord(eyeReferrals, r.id || r.referralId, r),
  );
  const eyeSurgeries = getCollection("eye_surgeries");
  MOCK_SURGERY_APPOINTMENTS.forEach((s, i: number) =>
    setSeedRecord(eyeSurgeries, s.id || `SURG${i}`, s),
  );

  const eyeDrugs = getCollection("eye_drugs");
  MOCK_OPHTHALMIC_DRUGS.forEach((d) =>
    setSeedRecord(eyeDrugs, d.id || d.drugId, d),
  );
  const eyePrescriptions = getCollection("eye_prescriptions");
  MOCK_PRESCRIPTIONS.forEach((p, i: number) =>
    setSeedRecord(eyePrescriptions, p.id || `RX${i}`, p),
  );

  const eyeExams = getCollection("eye_ophthalmic_exams");
  MOCK_VISION.forEach((v, i: number) =>
    setSeedRecord(eyeExams, v.id || `VIS${i}`, v),
  );

  const eyeTemplates = getCollection("eye_report_templates");
  MOCK_REPORT_TEMPLATES.forEach((t) =>
    setSeedRecord(eyeTemplates, t.id || t.templateId, t),
  );
  const eyeReports = getCollection("eye_reports");
  MOCK_REPORTS.forEach((r) => setSeedRecord(eyeReports, r.id || r.reportId, r));

  const eyeKpis = getCollection("eye_kpis");
  MOCK_QUALITY_METRICS.forEach((q, i: number) =>
    setSeedRecord(eyeKpis, q.id || `KPI${i}`, q),
  );
  const eyeQualityMetrics = getCollection("eye_quality_metrics");
  MOCK_IMAGE_QC.forEach((q, i: number) =>
    setSeedRecord(eyeQualityMetrics, q.id || `QC${i}`, q),
  );

  const eyeSubspecialties = getCollection("eye_clinical_subspecialties");
  MOCK_STRABISMUS_EXAMS.forEach((s, i: number) =>
    setSeedRecord(eyeSubspecialties, s.id || `STR${i}`, {
      ...s,
      subspecialtyType: "strabismus",
    }),
  );
  MOCK_NEURO_OPHTHALMIC_EXAMS.forEach((n, i: number) =>
    setSeedRecord(eyeSubspecialties, n.id || `NEURO${i}`, {
      ...n,
      subspecialtyType: "neuro_ophthalmology",
    }),
  );
  MOCK_ONCOLOGY_RECORDS.forEach((o, i: number) =>
    setSeedRecord(eyeSubspecialties, o.id || `ONC${i}`, {
      ...o,
      subspecialtyType: "ocular_oncology",
    }),
  );
  MOCK_CONTACT_LENS_FITTINGS.forEach((c, i: number) =>
    setSeedRecord(eyeSubspecialties, c.id || `CL${i}`, {
      ...c,
      subspecialtyType: "contact_lens",
    }),
  );
  MOCK_LOW_VISION_ASSESSMENTS.forEach((l, i: number) =>
    setSeedRecord(eyeSubspecialties, l.id || `LV${i}`, {
      ...l,
      subspecialtyType: "low_vision",
    }),
  );

  const eyeEducation = getCollection("eye_education_materials");
  MOCK_EDUCATION_MATERIALS.forEach((e) =>
    setSeedRecord(eyeEducation, e.id || e.materialId, e),
  );
  const eyeClaims = getCollection("eye_insurance_claims");
  MOCK_INSURANCE_CLAIMS.forEach((c, i: number) =>
    setSeedRecord(eyeClaims, c.id || `IC${i}`, c),
  );
  const eyeSchedules = getCollection("eye_schedules");
  MOCK_DOCTOR_SCHEDULES.forEach((s, i: number) =>
    setSeedRecord(eyeSchedules, s.id || `SCH${i}`, s),
  );
  const eyeNotificationTemplates = getCollection("eye_notification_templates");
  MOCK_NOTIFICATION_TEMPLATES.forEach((n, i: number) =>
    setSeedRecord(eyeNotificationTemplates, n.id || `NT${i}`, n),
  );

  const eyeJourney = getCollection("eye_journey_events");
  MOCK_CRITICAL_VALUES.forEach((c) =>
    setSeedRecord(eyeJourney, c.id || c.criticalValueId, {
      ...c,
      eventType: "critical_value",
    }),
  );
  MOCK_FINDINGS_LIBRARY.forEach((f, i: number) =>
    setSeedRecord(eyeJourney, f.id || `FL${i}`, {
      ...f,
      eventType: "finding",
    }),
  );
  MOCK_GRADING_SCALES.forEach((g, i: number) =>
    setSeedRecord(eyeJourney, g.id || `GS${i}`, {
      ...g,
      eventType: "grading_scale",
    }),
  );
  MOCK_IOL_INVENTORY.forEach((i, idx: number) =>
    setSeedRecord(eyeJourney, i.id || `IOL${idx}`, {
      ...i,
      eventType: "iol_inventory",
    }),
  );
}

async function loadEyeSeedGroup(): Promise<void> {
  const modules = await Promise.all([
    import("../../data/eyePacsMock"),
    import("../../data/eyeAiMock"),
    import("../../data/eyeClinicalSubspecialtyMock"),
    import("../../data/eyeDrugMock"),
    import("../../data/eyeEducationMock"),
    import("../../data/eyeEmrMock"),
    import("../../data/eyeFinancialMock"),
    import("../../data/eyeFindingsLibraryMock"),
    import("../../data/eyeGradingScalesMock"),
    import("../../data/eyeImageQcMock"),
    import("../../data/eyeIolMock"),
    import("../../data/eyeQualityMock"),
    import("../../data/eyeReportTemplatesMock"),
    import("../../data/eyeRisMock"),
    import("../../data/eyeSchedulingMock"),
    import("../../data/eyeCriticalValuesMock"),
  ]);
  const merged = Object.assign({}, ...modules);
  seedEyeCollections(merged);
  sanitizePatientIds(EYE_COLLECTIONS);
}

// [v3.0.6.8-53] 口腔专科数据
function seedDentalCollections(m: object): void {
  const {
    MOCK_DENTAL_STUDIES = [],
    MOCK_DENTAL_CHARTS = [],
    MOCK_DENTAL_TREATMENTS = [],
    MOCK_INVOICES = [],
  } = m as Record<string, SeedRow[]>;

  const dentalStudies = getCollection("dental_studies");
  MOCK_DENTAL_STUDIES.forEach((s) =>
    setSeedRecord(dentalStudies, s.id || s.studyId, s),
  );
  const dentalCharts = getCollection("dental_charts");
  MOCK_DENTAL_CHARTS.forEach((c) =>
    setSeedRecord(dentalCharts, c.patientId as string, c),
  );
  const dentalTreatments = getCollection("dental_treatments");
  MOCK_DENTAL_TREATMENTS.forEach((t) =>
    setSeedRecord(dentalTreatments, t.id, t),
  );
  const dentalInvoices = getCollection("dental_invoices");
  MOCK_INVOICES.forEach((inv, i: number) =>
    setSeedRecord(dentalInvoices, inv.id || `INV${i}`, inv),
  );
}

async function loadDentalSeedGroup(): Promise<void> {
  const modules = await Promise.all([
    import("../../data/dental/dentalChartMock"),
    import("../../data/dental/dentalImagingMock"),
    import("../../data/dental/dentalTreatmentMock"),
    import("../../data/dental/dentalBillingMock"),
  ]);
  const merged = Object.assign({}, ...modules);
  seedDentalCollections(merged);
  sanitizePatientIds(DENTAL_COLLECTIONS);
}

async function loadCriticalValuesSeedGroup(): Promise<void> {
  const { GENERATED_CRITICAL_VALUES: cv } =
    await import("../../data/unifiedCriticalValues");
  const criticalEvents = getCollection("criticalEvents");
  cv.forEach((item) => setSeedRecord(criticalEvents, item.id, item));
  // [W2-4] 危急值患者联动检查: 无检查记录的危急值患者派生一条 Exam
  seedCriticalExamLinks();
}

async function loadKpiHistorySeedGroup(): Promise<void> {
  const { KPI_HISTORY: kpiH } = await import("../../data/kpiHistory");
  const kpiHistory = getCollection("kpiHistory");
  Object.entries(kpiH).forEach(([kpiId, days]) => {
    (days as unknown[]).forEach((d) =>
      setSeedRecord(kpiHistory, `${kpiId}-${(d as { date: string }).date}`, d),
    );
  });
}

async function loadFinanceSeedGroup(): Promise<void> {
  const { GENERATED_INVOICES: inv } =
    await import("../../data/unifiedFinanceMock");
  const invoices = getCollection("invoices");
  inv.forEach((item) => setSeedRecord(invoices, item.invoiceId, item));
}

async function loadSitesSeedGroup(): Promise<void> {
  const { SITE_CONFIG: sc } = await import("../../data/siteMasterMock");
  const sites = getCollection("sites");
  sc.forEach((s) => setSeedRecord(sites, s.siteId, s));
}

const SEED_GROUP_LOADERS: Record<SeedGroupKey, () => Promise<void>> = {
  eye: loadEyeSeedGroup,
  dental: loadDentalSeedGroup,
  criticalValues: loadCriticalValuesSeedGroup,
  kpiHistory: loadKpiHistorySeedGroup,
  finance: loadFinanceSeedGroup,
  sites: loadSitesSeedGroup,
};

// [v3.0.6.21-2] 重演示数据按集合懒加载: 首次访问集合时触发所属分组
function triggerHeavyData(name: Collection): void {
  const group = COLLECTION_SEED_GROUP[name];
  if (group) void ensureSeedGroup(group);
}

// ==================== IndexedDB 恢复 ====================
// [v3.0.6.11-98 Wave 1A P0] 从 IndexedDB 恢复已保存数据 (覆盖基线种子)
//   initStore() 内等待完成; ensureInitialized() 同步路径后台触发,
//   保证浏览器 mock 模式「保存 → 刷新」后报告正文 (findings/htmlContent) 不丢失
// [v3.0.6.25-1] 性能: 全部表放在同一个只读事务内批量读取, 不再逐集合串行往返;
//   只对真正恢复了记录的集合做 patientId 归一。
let hydratePromise: Promise<void> | null = null;

function hydrateFromIdb(): Promise<void> {
  if (hydratePromise) return hydratePromise;
  hydratePromise = (async () => {
    if (!db) return;
    try {
      const tables = COLLECTIONS.map((name) => dbTable(name)).filter(
        (t): t is DbTable => Boolean(t),
      );
      const touched: Collection[] = [];
      await db.transaction("r", tables, async () => {
        for (const name of COLLECTIONS) {
          const tbl = dbTable(name);
          if (!tbl) continue;
          const records = (await tbl.toArray()) as Array<{
            id: string;
            data: unknown;
          }>;
          if (records.length === 0) continue;
          const col = getCollection(name);
          records.forEach((r) => col.set(r.id, r.data));
          touched.push(name);
        }
      });
      if (touched.length > 0) sanitizePatientIds(touched);
    } catch (e) {
      console.warn("[RIS Backend] IDB 读取失败, 用基线数据:", e);
    }
  })();
  return hydratePromise;
}

// ==================== 读路径就绪 ====================
/**
 * [v3.0.6.33-1] 等待 IndexedDB 恢复完成后再读。
 *
 * ensureInitialized() 是同步的: 它只写入基线种子, `hydrateFromIdb()` 在后台异步恢复
 * 上一次会话持久化的数据 (用户新建的报告/检查/患者等)。刷新页面后的第一个读请求
 * 可能早于恢复完成, 于是同一个 id 先 404、几秒后再 GET 却 200。
 * 读 handler 在"内存里没有"时 await 本函数再重试, 即可消除该竞态。
 * 幂等: 恢复完成后立即 resolve; IDB 不可用时也立即 resolve。
 */
export async function ensureHydrated(): Promise<void> {
  ensureInitialized();
  await hydrateFromIdb();
}

// ==================== 初始化 ====================
export async function initStore(): Promise<void> {
  // 同步路径 (ensureInitialized) 已先跑过: 等待其后台上未完成的分组与 IDB 恢复
  if (initialized) {
    await Promise.all([seedAllGroups(), hydrateFromIdb()]);
    return;
  }
  if (initPromise) return initPromise;

  initPromise = (async () => {
    seedCoreCollections();
    // 大规模检查/报告 JSON (懒加载, 不阻塞 initStore 返回)
    loadGeneratedExamDataAsync(
      (n) => getCollection(n as Collection),
      getCollection("exams"),
      getCollection("reports"),
    );
    // [v3.0.6.25-1] IDB 恢复与种子加载并行: 先开始读取, 种子完成后再应用/等待,
    //   保证 IDB 中的用户修改最终覆盖基线数据。
    const hydrate = hydrateFromIdb();
    await seedAllGroups();
    await hydrate;
    sanitizePatientIds();
    console.info("[RIS Backend] IndexedDB 持久化数据已加载");
    initialized = true;
  })();

  return initPromise;
}

// ==================== 同步初始化 (用于同步代码路径) ====================
export function ensureInitialized(): void {
  if (initialized) return;
  seedCoreCollections();
  const sanitized = sanitizePatientIds();
  if (sanitized > 0) {
    console.info(
      `[RIS Seed] patientId 归一到患者主数据 ${sanitized} 条 (legacy/专科/预约命名空间 → P000001-P049700)`,
    );
  }
  initialized = true;
  // [v3.0.6.25-1] 专科/重型分组不阻塞首屏: 让出主线程后在后台预载,
  //   集合被访问时也会按需触发 (getCollection → triggerHeavyData)。
  preloadSeedGroupsInBackground();
  // [v3.0.6.11-98 Wave 1A P0] 浏览器 mock 模式: 触发 IDB 恢复 (异步, 不阻塞同步路径),
  //   使「保存 → 刷新」后 findings/htmlContent 等已持久化数据回填内存
  void hydrateFromIdb();
}

// ==================== 报告正文索引同步 ====================
// [v3.0.6.35-1] `exams` 是报告主行 (canonical), `reports` 只是启动时从
//   unified-reports.json 加载的正文索引快照。书写页编辑正文只写 `exams`,
//   读 `reports` 的端点 (AI 草稿/RAG 上下文/BI/OLAP) 会看到旧正文。
//   下面在 `exams` 每次写入后把正文镜像到 `reports` 中同 id/reportId/examId
//   的索引条目: 只更新已存在的条目 (不扩充集合, 避免与 exams 重复计数),
//   并同步持久化, 保证两类读路径看到同一份正文。
const REPORT_INDEX_BODY_FIELDS = [
  "findings",
  "impression",
  "diagnosis",
  "conclusion",
  "recommendations",
  "htmlContent",
  "structuredFields",
  "reportDoctorName",
] as const;

function reportIndexKeysOf(
  id: string,
  row: Record<string, unknown>,
): Set<string> {
  const keys = new Set<string>();
  for (const value of [id, row.id, row.reportId, row.examId]) {
    if (typeof value === "string" && value !== "") keys.add(value);
  }
  return keys;
}

function reportIndexEntryMatches(
  key: string,
  entry: Record<string, unknown>,
  keys: Set<string>,
): boolean {
  return (
    keys.has(key) ||
    keys.has(String(entry.id ?? "")) ||
    keys.has(String(entry.reportId ?? "")) ||
    keys.has(String(entry.examId ?? ""))
  );
}

function syncReportIndexOnWrite(
  id: string,
  row: Record<string, unknown>,
): void {
  const reportsCol = memoryStore.get("reports");
  if (!reportsCol || reportsCol.size === 0) return;
  const keys = reportIndexKeysOf(id, row);
  if (keys.size === 0) return;
  for (const [key, value] of reportsCol) {
    if (!value || typeof value !== "object") continue;
    const entry = value as Record<string, unknown>;
    if (!reportIndexEntryMatches(key, entry, keys)) continue;
    const patch: Record<string, unknown> = {};
    for (const field of REPORT_INDEX_BODY_FIELDS) {
      if (row[field] !== undefined) patch[field] = row[field];
    }
    if (Object.keys(patch).length === 0) continue;
    const merged = { ...entry, ...patch };
    reportsCol.set(key, merged);
    persistAsync("reports", key, merged);
  }
}

function syncReportIndexOnRemove(
  id: string,
  row: Record<string, unknown> | null,
): void {
  const reportsCol = memoryStore.get("reports");
  if (!reportsCol || reportsCol.size === 0) return;
  const keys = reportIndexKeysOf(id, row ?? {});
  if (keys.size === 0) return;
  const stale: string[] = [];
  for (const [key, value] of reportsCol) {
    if (!value || typeof value !== "object") continue;
    if (reportIndexEntryMatches(key, value as Record<string, unknown>, keys))
      stale.push(key);
  }
  for (const key of stale) {
    reportsCol.delete(key);
    if (!db) continue;
    try {
      const tbl = dbTable("reports");
      void tbl?.delete(key).catch(() => undefined);
    } catch {
      /* 删除失败时保留内存结果, 下次启动可由 exams 重新生成索引 */
    }
  }
}

// ==================== CRUD 操作 ====================

export function list<T = unknown>(collection: Collection): T[] {
  ensureInitialized();
  const col = getCollection(collection);
  return Array.from(col.values()) as T[];
}

export function listPaginated<T = unknown>(
  collection: Collection,
  page: number = 1,
  pageSize: number = 50,
): {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
} {
  ensureInitialized();
  const col = getCollection(collection);
  const all = Array.from(col.values()) as T[];
  const total = all.length;
  const totalPages = Math.ceil(total / pageSize);
  const start = (page - 1) * pageSize;
  const items = all.slice(start, start + pageSize);
  return { items, total, page, pageSize, totalPages };
}

export function get<T = unknown>(
  collection: Collection,
  id: string,
): T | undefined {
  ensureInitialized();
  return getCollection(collection).get(id) as T | undefined;
}

export function findOne<T = unknown>(
  collection: Collection,
  predicate: (item: T) => boolean,
): T | undefined {
  ensureInitialized();
  const col = getCollection(collection);
  for (const item of col.values()) {
    if (predicate(item as T)) return item as T;
  }
  return undefined;
}

export function findMany<T = unknown>(
  collection: Collection,
  predicate: (item: T) => boolean,
): T[] {
  ensureInitialized();
  const col = getCollection(collection);
  const result: T[] = [];
  for (const item of col.values()) {
    if (predicate(item as T)) result.push(item as T);
  }
  return result;
}

export function create<T extends { id: string }>(
  collection: Collection,
  item: T,
): T {
  ensureInitialized();
  getCollection(collection).set(item.id, item);
  persistAsync(collection, item.id, item);
  // [v3.0.6.35-1] 报告主行写入后同步正文索引 (reports 只是 exams 的索引快照)
  if (collection === "exams")
    syncReportIndexOnWrite(item.id, item as unknown as Record<string, unknown>);
  return item;
}

export function update<T extends { id: string }>(
  collection: Collection,
  id: string,
  updates: Partial<T>,
): T | undefined {
  ensureInitialized();
  const col = getCollection(collection);
  const existing = col.get(id) as T | undefined;
  if (!existing) return undefined;
  const updated = { ...existing, ...updates, id } as T;
  col.set(id, updated);
  persistAsync(collection, id, updated);
  // [v3.0.6.35-1] 报告正文 (findings/impression/htmlContent/结构化字段等) 双写索引
  if (collection === "exams")
    syncReportIndexOnWrite(id, updated as unknown as Record<string, unknown>);
  return updated;
}

export function remove(collection: Collection, id: string): boolean {
  ensureInitialized();
  const col = getCollection(collection);
  const existing = col.get(id) as Record<string, unknown> | undefined;
  const existed = col.delete(id);
  if (existed && db) {
    try {
      const tbl = dbTable(collection);
      if (tbl) tbl.delete(id);
    } catch {}
  }
  // [v3.0.6.35-1] 删除报告主行时一并移除正文索引, 避免已删除报告仍被 reports 读路径命中
  if (existed && collection === "exams")
    syncReportIndexOnRemove(id, existing ?? null);
  return existed;
}

export function clear(collection: Collection): void {
  ensureInitialized();
  getCollection(collection).clear();
  if (db) {
    try {
      const tbl = dbTable(collection);
      if (tbl) tbl.clear();
    } catch {}
  }
}

// ==================== 持久化 (异步, 不阻塞返回) ====================
// [v3.0.6.33-1] 记录在途写入: 写响应返回前可 await flushPersistence(),
//   避免「新建 → 立刻跳转/刷新」时 IDB 尚未落盘, 新记录丢失 (假 404)。
const pendingPersists = new Set<Promise<unknown>>();

function persistAsync(collection: Collection, id: string, data: unknown): void {
  if (!db) return;
  const tbl = dbTable(collection);
  if (!tbl) return;
  const task = tbl.put({ id, data }).catch((e: Error) => {
    console.warn(`[RIS Backend] IDB 写入失败 ${collection}/${id}:`, e.message);
  });
  pendingPersists.add(task);
  void task.then(() => pendingPersists.delete(task));
}

/**
 * [v3.0.6.33-1] 等待所有在途 IDB 写入完成。
 * 写 handler 在返回响应前 await, 保证客户端收到 201/200 时数据已可跨刷新恢复。
 */
export async function flushPersistence(): Promise<void> {
  while (pendingPersists.size > 0) {
    await Promise.allSettled([...pendingPersists]);
  }
}

// ==================== 审计日志 ====================
export interface AuditEntry {
  id: string;
  timestamp: string;
  userId: string;
  userName: string;
  action: "create" | "update" | "delete" | "read" | "status_change";
  resource: string;
  resourceId: string;
  before?: unknown;
  after?: unknown;
  ip?: string;
}

export function logAudit(entry: Omit<AuditEntry, "id" | "timestamp">): void {
  const full: AuditEntry = {
    id: sequentialId("audit"),
    timestamp: new Date().toISOString(),
    ...entry,
  };
  if (db) {
    try {
      db.auditLog.put({ id: full.id, data: full });
    } catch {}
  }
  // 内存中也保留最近 1000 条
  if (!memoryStore.has("auditLog")) memoryStore.set("auditLog", new Map());
  const auditMap = memoryStore.get("auditLog")!;
  auditMap.set(full.id, full);
  if (auditMap.size > 1000) {
    const oldest = Array.from(auditMap.keys()).slice(0, auditMap.size - 1000);
    oldest.forEach((k) => auditMap.delete(k));
  }
}

export function listAudit(limit = 100): AuditEntry[] {
  ensureInitialized();
  const col = memoryStore.get("auditLog");
  if (!col) return [];
  const entries = Array.from(col.values()) as AuditEntry[];
  return entries
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .slice(0, limit);
}

// ==================== 状态查询 ====================
export function stats() {
  const result: Record<string, number> = {};
  for (const coll of COLLECTIONS) {
    result[coll] = getCollection(coll).size;
  }
  result["auditLog"] = memoryStore.get("auditLog")?.size || 0;
  return result;
}

export function isUsingIndexedDB(): boolean {
  return USE_IDB && db !== null;
}

// ==================== 重置 (测试用) ====================
export async function resetStore(): Promise<void> {
  if (db) {
    for (const coll of [...COLLECTIONS, "auditLog" as Collection]) {
      const tbl = dbTable(coll);
      if (tbl) await tbl.clear();
    }
  }
  memoryStore.clear();
  initialized = false;
  initPromise = null;
  // [v3.0.6.25-1] 重置分组懒加载/IDB 恢复状态, 保证下一次 initStore 全量重建
  hydratePromise = null;
  seedGroups.clear();
  preloadStarted = false;
  await initStore();
}

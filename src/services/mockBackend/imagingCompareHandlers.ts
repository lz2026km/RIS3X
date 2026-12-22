// [G005 Wave 2A v3.0.6.11-101] /api/v1/imaging-compare MSW handlers
// 对齐后端 imaging-compare.module + imagingCompareApi:
//   GET  /imaging-compare/patients                       患者列表 (支持 keyword)
//   GET  /imaging-compare/patients/:patientId/studies    患者检查/序列
//   GET  /imaging-compare/sessions                       对比会话列表 (支持 patientId)
//   POST /imaging-compare/sessions                       新建会话
//   GET  /imaging-compare/sessions/:id                   会话详情
//   DELETE /imaging-compare/sessions/:id                 删除会话
//   GET  /imaging-compare/sessions/:id/sync              同步状态
//   PATCH /imaging-compare/sessions/:id/sync             更新同步状态
//   POST /imaging-compare/sessions/:id/difference        影像级差异指标 (确定性)
// 响应形状: { success: true, data: <T> }
import { http, HttpResponse, delay } from "msw";
// [v3.0.6.34-1] 患者下拉统一读 canonical 'patients' / 'exams', 本地种子仅兜底
import { get as storeGet, list as storeList } from "./store";
// 动态 API_BASE (与 handlers.ts 一致): vitest 用 localhost:5173, 浏览器用当前 origin
const API_BASE =
  typeof process !== "undefined" && process.env.VITEST
    ? "http://localhost:5173/api/v1"
    : typeof window !== "undefined" && window.location?.origin
      ? window.location.origin + "/api/v1"
      : "http://localhost:5173/api/v1";

const API = `${API_BASE}/imaging-compare`;

interface SeriesInfo {
  seriesInstanceUid: string;
  studyInstanceUid: string;
  modality: string;
  seriesDescription: string;
  instanceCount: number;
  studyDate: string;
}

interface StudyDto {
  studyInstanceUid: string;
  accessionNumber: string;
  studyDate: string;
  modality: string;
  bodyPart: string;
  series: SeriesInfo[];
  /** [v3.0.6.36-1] 序列明细来源: exam-series / dicom-fields / modality-derived / none */
  seriesSource?: SeriesSource;
}

interface PatientDto {
  patientId: string;
  name: string;
  gender: string;
  studyCount: number;
  lastStudyDate: string;
}

interface SyncState {
  panZoom: boolean;
  wwwl: boolean;
  frame: boolean;
}

interface SessionDto {
  id: string;
  patientId: string;
  patientName: string;
  name: string;
  groupType: "multi-timepoint" | "multi-series" | "multi-modality";
  seriesGroups: Array<{
    seriesInstanceUid: string;
    label: string;
    modality: string;
  }>;
  sync: SyncState;
  createdAt: string;
  updatedAt: string;
}

// ── 确定性种子 (与后端 seed 同口径) ─────────────────────────────
const PATIENTS: PatientDto[] = [
  {
    patientId: "P1001",
    name: "张建国",
    gender: "男",
    studyCount: 3,
    lastStudyDate: "2026-07-20",
  },
  {
    patientId: "P1002",
    name: "李秀英",
    gender: "女",
    studyCount: 2,
    lastStudyDate: "2026-07-28",
  },
  {
    patientId: "P1003",
    name: "王德发",
    gender: "男",
    studyCount: 4,
    lastStudyDate: "2026-08-02",
  },
  {
    patientId: "P1004",
    name: "赵丽华",
    gender: "女",
    studyCount: 2,
    lastStudyDate: "2026-08-05",
  },
  {
    patientId: "P1005",
    name: "陈志强",
    gender: "男",
    studyCount: 3,
    lastStudyDate: "2026-08-09",
  },
];

// ── [v3.0.6.34-1] 患者列表统一 ───────────────────────────────────────────────
//   读路径以 canonical 'patients' + 'exams' 为准 (从检查反推患者与检查数),
//   上面的 PATIENTS / STUDIES 仅作缺省兜底 (canonical 无数据时演示仍可用)。
// [v3.0.6.36-1] canonical 检查的序列明细由 deriveSeries 确定性派生 (见下),
//   无依据时 series 为空数组并在 seriesSource 标注 'none', 不伪造序列。
type CanonicalRecord = Record<string, unknown>;

function hashNum(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function canonicalStudyRows(): CanonicalRecord[] {
  try {
    return storeList<CanonicalRecord>("exams");
  } catch {
    return [];
  }
}

function studyDateOf(row: CanonicalRecord): string {
  return String(
    row.examAt ?? row.scheduledAt ?? row.createdAt ?? row.reportAt ?? "",
  ).slice(0, 10);
}

/** canonical 检查按患者聚合 → 患者下拉 (keyword 命中时全量搜索, 否则取 limit 条) */
function canonicalPatientList(keyword = "", limit = 20): PatientDto[] {
  const byPatient = new Map<
    string,
    { name: string; gender: string; count: number; last: string }
  >();
  for (const row of canonicalStudyRows()) {
    const pid = String(row.patientId ?? "");
    if (!pid) continue;
    const entry = byPatient.get(pid) ?? {
      name: "",
      gender: "",
      count: 0,
      last: "",
    };
    entry.count += 1;
    const date = studyDateOf(row);
    if (date > entry.last) entry.last = date;
    if (!entry.name && row.patientName) entry.name = String(row.patientName);
    if (!entry.gender && row.patientGender)
      entry.gender = String(row.patientGender);
    byPatient.set(pid, entry);
  }
  const all = [...byPatient.entries()].sort(
    (a, b) =>
      (b[1].last || "").localeCompare(a[1].last || "") ||
      a[0].localeCompare(b[0]),
  );
  // 关键字检索覆盖全部 canonical 患者; 无关键字时保留演示规模
  const matched = keyword
    ? all.filter(([id, e]) => id.includes(keyword) || e.name.includes(keyword))
    : all;
  const entries = matched.slice(0, keyword ? 50 : limit);
  return entries.map(([patientId, e]) => {
    let name = e.name;
    let gender = e.gender;
    if (!name || !gender) {
      try {
        const p = storeGet<CanonicalRecord>("patients", patientId);
        if (p) {
          name = name || String(p.name ?? "");
          gender = gender || String(p.gender ?? "");
        }
      } catch {
        /* store 未就绪 */
      }
    }
    return {
      patientId,
      name: name || patientId,
      gender: gender || "未知",
      studyCount: e.count,
      lastStudyDate: e.last,
    };
  });
}

function patientPool(keyword = ""): PatientDto[] {
  const canonical = canonicalPatientList(keyword);
  if (canonical.length === 0) {
    return keyword
      ? PATIENTS.filter(
          (p) => p.name.includes(keyword) || p.patientId.includes(keyword),
        )
      : PATIENTS;
  }
  const seen = new Set(canonical.map((p) => p.patientId));
  // canonical 优先; 本地演示患者补充在后, 保留 P1001..P1005 的演示检查序列
  const seed = PATIENTS.filter(
    (p) =>
      !seen.has(p.patientId) &&
      (!keyword || p.name.includes(keyword) || p.patientId.includes(keyword)),
  );
  return [...canonical, ...seed];
}

// ── [v3.0.6.36-1] canonical 检查的序列明细派生 ─────────────────────────────
//   canonical 检查行只有检查级字段, 没有 PACS 序列表。按以下优先级派生:
//     1. 行自带 series 数组 → 字段归一后使用
//     2. 行上的 DICOM 序列元数据 (seriesInstanceUid / seriesDescription / 实例数) → 单序列
//     3. modality + bodyPart → 按模态采集协议确定性派生
//        序列数/描述/实例数由 study UID 哈希决定 (同一检查恒同结果)
//   无 modality/bodyPart/实例数依据时返回空数组 (seriesSource='none'), 不硬编码假序列。
//   全程只使用检查级字段, 不读取/生成患者姓名、ID、生日等隐私信息。
type SeriesSource =
  "exam-series" | "dicom-fields" | "modality-derived" | "none";

interface SeriesContext {
  studyUid: string;
  studyDate: string;
  modality: string;
  bodyPart: string;
}

/** 检查行可能携带实例总数的字段 (DICOM 元数据或检查登记字段) */
const STUDY_INSTANCE_KEYS = [
  "instanceCount",
  "numberOfInstances",
  "numberOfFrames",
  "imagesAcquired",
  "sliceCount",
] as const;

/** 序列级实例数字段: 出现即视为行上有序列元数据 */
const SERIES_INSTANCE_KEYS = [
  "instanceCount",
  "numberOfInstances",
  "numberOfFrames",
] as const;

function positiveInt(value: unknown): number | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return Math.floor(n);
}

function firstPositiveInt(
  row: CanonicalRecord,
  keys: readonly string[],
): number | undefined {
  for (const key of keys) {
    const n = positiveInt(row[key]);
    if (n !== undefined) return n;
  }
  return undefined;
}

/** 检查行自带的序列条目 → SeriesInfo (缺省字段用检查级信息补齐) */
function normalizeSeriesEntry(
  raw: unknown,
  ctx: SeriesContext,
  index: number,
): SeriesInfo | null {
  if (!raw || typeof raw !== "object") return null;
  const e = raw as CanonicalRecord;
  const instanceCount = firstPositiveInt(e, STUDY_INSTANCE_KEYS) ?? 0;
  const description = String(
    e.seriesDescription ?? e.description ?? e.seriesName ?? "",
  );
  const uid = String(e.seriesInstanceUid ?? e.seriesUid ?? e.uid ?? "");
  if (!uid && !description && instanceCount === 0) return null;
  return {
    seriesInstanceUid: uid || `${ctx.studyUid}.${index + 1}`,
    studyInstanceUid: String(e.studyInstanceUid ?? ctx.studyUid),
    modality: String(e.modality ?? ctx.modality),
    seriesDescription: description || `${ctx.modality} ${ctx.bodyPart}`.trim(),
    instanceCount,
    studyDate: String(e.studyDate ?? ctx.studyDate),
  };
}

/** 模态采集协议: 序列后缀 + 权重 (<1 的序列按哈希概率出现, 权重用于分配实例数) */
const SERIES_PROTOCOL: Record<
  string,
  ReadonlyArray<{ label: string; weight: number }>
> = {
  CT: [
    { label: "平扫", weight: 1 },
    { label: "增强", weight: 0.4 },
  ],
  MR: [
    { label: "T1 轴位", weight: 1 },
    { label: "T2 轴位", weight: 1 },
    { label: "FLAIR 轴位", weight: 0.8 },
    { label: "DWI", weight: 0.5 },
  ],
  DR: [
    { label: "正位", weight: 1 },
    { label: "侧位", weight: 0.5 },
  ],
  MG: [
    { label: "CC 位", weight: 1 },
    { label: "MLO 位", weight: 1 },
  ],
  US: [
    { label: "B-mode", weight: 1 },
    { label: "彩色多普勒", weight: 0.4 },
  ],
  DSA: [
    { label: "动脉期", weight: 1 },
    { label: "实质期", weight: 1 },
  ],
  "PET-CT": [
    { label: "PET 全身", weight: 1 },
    { label: "CT 定位", weight: 0.4 },
  ],
};

/** 检查行没有实例数字段时, 按模态给出确定性的实例总数 */
function derivedInstanceTotal(seed: string, modality: string): number {
  const h = hashNum(seed);
  switch (modality) {
    case "DR":
      return 2 + (h % 3);
    case "MG":
      return 4 + (h % 5);
    case "US":
      return 20 + (h % 61);
    case "MR":
      return 40 + (h % 121);
    case "PET-CT":
      return 200 + (h % 201);
    default:
      return 60 + (h % 181);
  }
}

function modalityDerivedSeries(
  row: CanonicalRecord,
  ctx: SeriesContext,
): SeriesInfo[] {
  const protocol = SERIES_PROTOCOL[ctx.modality.toUpperCase()];
  // 未知模态没有采集协议可依据 → 不派生
  if (!protocol) return [];
  const seed = `${ctx.studyUid}#series`;
  const included = protocol.filter(
    (p, i) =>
      p.weight >= 1 ||
      hashNum(`${seed}#${i}`) % 100 < Math.round(p.weight * 100),
  );
  if (included.length === 0) return [];
  const total =
    firstPositiveInt(row, STUDY_INSTANCE_KEYS) ??
    derivedInstanceTotal(seed, ctx.modality);
  const weightSum = included.reduce((s, p) => s + p.weight, 0) || 1;
  const counts = included.map((p) =>
    Math.max(1, Math.round((total * p.weight) / weightSum)),
  );
  // 最后一条吸收取整误差, 保证实例数合计等于检查级总数
  counts[counts.length - 1] = Math.max(
    1,
    total - counts.slice(0, -1).reduce((s, n) => s + n, 0),
  );
  return included.map((p, i) => ({
    seriesInstanceUid: `${ctx.studyUid}.${i + 1}`,
    studyInstanceUid: ctx.studyUid,
    modality: ctx.modality,
    seriesDescription: `${ctx.modality} ${
      ctx.bodyPart ? `${ctx.bodyPart} ` : ""
    }${p.label}`.trim(),
    instanceCount: counts[i]!,
    studyDate: ctx.studyDate,
  }));
}

function deriveSeries(
  row: CanonicalRecord,
  ctx: SeriesContext,
): { series: SeriesInfo[]; source: SeriesSource } {
  // 1) 行自带序列明细
  if (Array.isArray(row.series)) {
    const normalized = row.series
      .map((s, i) => normalizeSeriesEntry(s, ctx, i))
      .filter((s): s is SeriesInfo => s !== null);
    if (normalized.length > 0)
      return { series: normalized, source: "exam-series" };
  }
  // 2) 行上的 DICOM 序列元数据 (序列 uid/描述/序列级实例数)
  const seriesUid = String(row.seriesInstanceUid ?? "");
  const seriesDescription = String(
    row.seriesDescription ?? row.seriesName ?? "",
  );
  const instanceCount = firstPositiveInt(row, SERIES_INSTANCE_KEYS);
  if (seriesUid || seriesDescription || instanceCount !== undefined) {
    return {
      series: [
        {
          seriesInstanceUid: seriesUid || `${ctx.studyUid}.1`,
          studyInstanceUid: ctx.studyUid,
          modality: ctx.modality,
          seriesDescription:
            seriesDescription ||
            `${ctx.modality} ${ctx.bodyPart}`.trim() ||
            ctx.modality,
          instanceCount:
            instanceCount ??
            derivedInstanceTotal(`${ctx.studyUid}#series`, ctx.modality),
          studyDate: ctx.studyDate,
        },
      ],
      source: "dicom-fields",
    };
  }
  // 3) modality + bodyPart 派生 (以检查行自己的 modality 为准, 不用展示默认值)
  if (!row.modality) return { series: [], source: "none" };
  const series = modalityDerivedSeries(row, ctx);
  return {
    series,
    source: series.length > 0 ? "modality-derived" : "none",
  };
}

/** canonical 检查 → 影像对比检查列表 (序列明细由 deriveSeries 派生) */
function canonicalStudies(patientId: string): StudyDto[] {
  return canonicalStudyRows()
    .filter((row) => String(row.patientId ?? "") === patientId)
    .slice(0, 10)
    .map((row, i) => {
      const id = String(row.id ?? row.reportId ?? `STUDY-${i + 1}`);
      const studyUid = `1.2.826.0.1.3680043.8.498.${hashNum(id)}`;
      const studyDate = studyDateOf(row);
      const modality = String(row.modality ?? "CT");
      const bodyPart = String(row.bodyPart ?? "");
      const { series, source } = deriveSeries(row, {
        studyUid,
        studyDate,
        modality,
        bodyPart,
      });
      return {
        studyInstanceUid: studyUid,
        accessionNumber: String(row.accessionNumber ?? row.accessionNo ?? id),
        studyDate,
        modality,
        bodyPart,
        series,
        seriesSource: source,
      };
    });
}

const STUDIES: Record<string, StudyDto[]> = {
  P1001: [
    {
      studyInstanceUid: "1.2.826.0.1.3680043.8.498.20260720001",
      accessionNumber: "ACC0720-001",
      studyDate: "2026-07-20",
      modality: "CT",
      bodyPart: "胸部",
      series: [
        {
          seriesInstanceUid: "1.2.826.0.1.3680043.8.498.20260720001.1",
          studyInstanceUid: "1.2.826.0.1.3680043.8.498.20260720001",
          modality: "CT",
          seriesDescription: "胸部平扫",
          instanceCount: 120,
          studyDate: "2026-07-20",
        },
        {
          seriesInstanceUid: "1.2.826.0.1.3680043.8.498.20260720001.2",
          studyInstanceUid: "1.2.826.0.1.3680043.8.498.20260720001",
          modality: "CT",
          seriesDescription: "胸部增强",
          instanceCount: 120,
          studyDate: "2026-07-20",
        },
      ],
    },
    {
      studyInstanceUid: "1.2.826.0.1.3680043.8.498.20260315001",
      accessionNumber: "ACC0315-011",
      studyDate: "2026-03-15",
      modality: "CT",
      bodyPart: "胸部",
      series: [
        {
          seriesInstanceUid: "1.2.826.0.1.3680043.8.498.20260315001.1",
          studyInstanceUid: "1.2.826.0.1.3680043.8.498.20260315001",
          modality: "CT",
          seriesDescription: "胸部平扫",
          instanceCount: 112,
          studyDate: "2026-03-15",
        },
      ],
    },
    {
      studyInstanceUid: "1.2.826.0.1.3680043.8.498.20251110001",
      accessionNumber: "ACC1110-021",
      studyDate: "2025-11-10",
      modality: "DR",
      bodyPart: "胸部",
      series: [
        {
          seriesInstanceUid: "1.2.826.0.1.3680043.8.498.20251110001.1",
          studyInstanceUid: "1.2.826.0.1.3680043.8.498.20251110001",
          modality: "DR",
          seriesDescription: "胸部正位",
          instanceCount: 2,
          studyDate: "2025-11-10",
        },
      ],
    },
  ],
  P1002: [
    {
      studyInstanceUid: "1.2.826.0.1.3680043.8.498.20260728001",
      accessionNumber: "ACC0728-004",
      studyDate: "2026-07-28",
      modality: "MR",
      bodyPart: "头颅",
      series: [
        {
          seriesInstanceUid: "1.2.826.0.1.3680043.8.498.20260728001.1",
          studyInstanceUid: "1.2.826.0.1.3680043.8.498.20260728001",
          modality: "MR",
          seriesDescription: "T1 轴位",
          instanceCount: 40,
          studyDate: "2026-07-28",
        },
        {
          seriesInstanceUid: "1.2.826.0.1.3680043.8.498.20260728001.2",
          studyInstanceUid: "1.2.826.0.1.3680043.8.498.20260728001",
          modality: "MR",
          seriesDescription: "T2 FLAIR 轴位",
          instanceCount: 40,
          studyDate: "2026-07-28",
        },
      ],
    },
    {
      studyInstanceUid: "1.2.826.0.1.3680043.8.498.20260402001",
      accessionNumber: "ACC0402-019",
      studyDate: "2026-04-02",
      modality: "CT",
      bodyPart: "头颅",
      series: [
        {
          seriesInstanceUid: "1.2.826.0.1.3680043.8.498.20260402001.1",
          studyInstanceUid: "1.2.826.0.1.3680043.8.498.20260402001",
          modality: "CT",
          seriesDescription: "头颅平扫",
          instanceCount: 96,
          studyDate: "2026-04-02",
        },
      ],
    },
  ],
  P1003: [
    {
      studyInstanceUid: "1.2.826.0.1.3680043.8.498.20260802001",
      accessionNumber: "ACC0802-002",
      studyDate: "2026-08-02",
      modality: "CT",
      bodyPart: "腹部",
      series: [
        {
          seriesInstanceUid: "1.2.826.0.1.3680043.8.498.20260802001.1",
          studyInstanceUid: "1.2.826.0.1.3680043.8.498.20260802001",
          modality: "CT",
          seriesDescription: "腹部平扫",
          instanceCount: 132,
          studyDate: "2026-08-02",
        },
        {
          seriesInstanceUid: "1.2.826.0.1.3680043.8.498.20260802001.2",
          studyInstanceUid: "1.2.826.0.1.3680043.8.498.20260802001",
          modality: "CT",
          seriesDescription: "门静脉期",
          instanceCount: 132,
          studyDate: "2026-08-02",
        },
        {
          seriesInstanceUid: "1.2.826.0.1.3680043.8.498.20260802001.3",
          studyInstanceUid: "1.2.826.0.1.3680043.8.498.20260802001",
          modality: "CT",
          seriesDescription: "延迟期",
          instanceCount: 132,
          studyDate: "2026-08-02",
        },
      ],
    },
    {
      studyInstanceUid: "1.2.826.0.1.3680043.8.498.20260518001",
      accessionNumber: "ACC0518-008",
      studyDate: "2026-05-18",
      modality: "US",
      bodyPart: "腹部",
      series: [
        {
          seriesInstanceUid: "1.2.826.0.1.3680043.8.498.20260518001.1",
          studyInstanceUid: "1.2.826.0.1.3680043.8.498.20260518001",
          modality: "US",
          seriesDescription: "肝胆胰脾",
          instanceCount: 60,
          studyDate: "2026-05-18",
        },
      ],
    },
  ],
  P1004: [
    {
      studyInstanceUid: "1.2.826.0.1.3680043.8.498.20260805001",
      accessionNumber: "ACC0805-001",
      studyDate: "2026-08-05",
      modality: "MG",
      bodyPart: "乳腺",
      series: [
        {
          seriesInstanceUid: "1.2.826.0.1.3680043.8.498.20260805001.1",
          studyInstanceUid: "1.2.826.0.1.3680043.8.498.20260805001",
          modality: "MG",
          seriesDescription: "CC 位",
          instanceCount: 4,
          studyDate: "2026-08-05",
        },
        {
          seriesInstanceUid: "1.2.826.0.1.3680043.8.498.20260805001.2",
          studyInstanceUid: "1.2.826.0.1.3680043.8.498.20260805001",
          modality: "MG",
          seriesDescription: "MLO 位",
          instanceCount: 4,
          studyDate: "2026-08-05",
        },
      ],
    },
  ],
  P1005: [
    {
      studyInstanceUid: "1.2.826.0.1.3680043.8.498.20260809001",
      accessionNumber: "ACC0809-003",
      studyDate: "2026-08-09",
      modality: "CT",
      bodyPart: "胸部",
      series: [
        {
          seriesInstanceUid: "1.2.826.0.1.3680043.8.498.20260809001.1",
          studyInstanceUid: "1.2.826.0.1.3680043.8.498.20260809001",
          modality: "CT",
          seriesDescription: "胸部平扫 1mm",
          instanceCount: 240,
          studyDate: "2026-08-09",
        },
      ],
    },
    {
      studyInstanceUid: "1.2.826.0.1.3680043.8.498.20260530001",
      accessionNumber: "ACC0530-012",
      studyDate: "2026-05-30",
      modality: "CT",
      bodyPart: "胸部",
      series: [
        {
          seriesInstanceUid: "1.2.826.0.1.3680043.8.498.20260530001.1",
          studyInstanceUid: "1.2.826.0.1.3680043.8.498.20260530001",
          modality: "CT",
          seriesDescription: "胸部平扫 1mm",
          instanceCount: 236,
          studyDate: "2026-05-30",
        },
      ],
    },
  ],
};

const SESSIONS: SessionDto[] = [
  {
    id: "ic-s-001",
    patientId: "P1001",
    patientName: "张建国",
    name: "胸部结节随访对比",
    groupType: "multi-timepoint",
    seriesGroups: [
      {
        seriesInstanceUid: "1.2.826.0.1.3680043.8.498.20260720001.1",
        label: "2026-07 平扫",
        modality: "CT",
      },
      {
        seriesInstanceUid: "1.2.826.0.1.3680043.8.498.20260315001.1",
        label: "2026-03 平扫",
        modality: "CT",
      },
    ],
    sync: { panZoom: true, wwwl: true, frame: true },
    createdAt: "2026-08-01T09:20:00.000Z",
    updatedAt: "2026-08-01T09:20:00.000Z",
  },
  {
    id: "ic-s-002",
    patientId: "P1003",
    patientName: "王德发",
    name: "肝脏三期动态对比",
    groupType: "multi-series",
    seriesGroups: [
      {
        seriesInstanceUid: "1.2.826.0.1.3680043.8.498.20260802001.2",
        label: "门静脉期",
        modality: "CT",
      },
      {
        seriesInstanceUid: "1.2.826.0.1.3680043.8.498.20260802001.3",
        label: "延迟期",
        modality: "CT",
      },
    ],
    sync: { panZoom: true, wwwl: false, frame: true },
    createdAt: "2026-08-03T14:05:00.000Z",
    updatedAt: "2026-08-03T14:05:00.000Z",
  },
  {
    id: "ic-s-003",
    patientId: "P1004",
    patientName: "赵丽华",
    name: "乳腺 MG/MR 多模态",
    groupType: "multi-modality",
    seriesGroups: [
      {
        seriesInstanceUid: "1.2.826.0.1.3680043.8.498.20260805001.1",
        label: "MG CC 位",
        modality: "MG",
      },
    ],
    sync: { panZoom: false, wwwl: false, frame: false },
    createdAt: "2026-08-06T10:40:00.000Z",
    updatedAt: "2026-08-06T10:40:00.000Z",
  },
];

let sessionSeq = 100;

/** 确定性差异指标: 由 seriesA/B + sliceIndex 派生统计, 同输入恒同输出 */
function diffFor(
  seriesA: string,
  seriesB: string,
  sliceIndex: number,
  _threshold: number,
): {
  width: number;
  height: number;
  pixelCount: number;
  meanA: number;
  meanB: number;
  meanDiff: number;
  varianceA: number;
  varianceB: number;
  varianceDiff: number;
  stdDevA: number;
  stdDevB: number;
  histogramDiff: number;
  hotRegionRatio: number;
  changedPixelCount: number;
  histogram: Array<{
    bin: number;
    value: number;
    countA: number;
    countB: number;
  }>;
} {
  let h = 2166136261;
  const seedStr = `${seriesA}|${seriesB}|${sliceIndex}`;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const u = (n: number) => ((h >>> n) & 0x3ff) / 1023;
  const width = 512;
  const height = 512;
  const pixelCount = width * height;
  const meanA = 48 + Math.round(u(1) * 60);
  const meanB = 48 + Math.round(u(5) * 60);
  const meanDiff = meanB - meanA;
  const varianceA = 220 + Math.round(u(9) * 500);
  const varianceB = 220 + Math.round(u(13) * 500);
  const varianceDiff = varianceB - varianceA;
  const stdDevA = Math.round(Math.sqrt(varianceA) * 10) / 10;
  const stdDevB = Math.round(Math.sqrt(varianceB) * 10) / 10;
  const histogramDiff = Math.round(u(17) * 40);
  const hotRegionRatio = Math.round((0.02 + u(21) * 0.1) * 10000) / 10000;
  const changedPixelCount = Math.round(pixelCount * (0.01 + u(25) * 0.06));
  const bins = 12;
  const histogram: Array<{
    bin: number;
    value: number;
    countA: number;
    countB: number;
  }> = [];
  for (let i = 0; i < bins; i++) {
    const countA = Math.round(2000 - Math.abs(i - 5) * 350 + u(i + 29) * 500);
    const countB = Math.round(2000 - Math.abs(i - 5) * 350 + u(i + 41) * 500);
    histogram.push({ bin: i, value: countB - countA, countA, countB });
  }
  return {
    width,
    height,
    pixelCount,
    meanA,
    meanB,
    meanDiff,
    varianceA,
    varianceB,
    varianceDiff,
    stdDevA,
    stdDevB,
    histogramDiff,
    hotRegionRatio,
    changedPixelCount,
    histogram,
  };
}

export const imagingCompareHandlers = [
  http.get(`${API}/patients`, async ({ request }) => {
    await delay(40);
    const url = new URL(request.url);
    const keyword = url.searchParams.get("keyword") ?? "";
    const items = patientPool(keyword);
    return HttpResponse.json({ success: true, data: items });
  }),

  http.get(`${API}/patients/:patientId/studies`, async ({ params }) => {
    await delay(40);
    const patientId = String(params.patientId);
    // [v3.0.6.34-1] canonical 检查优先, 无则回退演示序列
    const canonical = canonicalStudies(patientId);
    const studies =
      canonical.length > 0 ? canonical : (STUDIES[patientId] ?? []);
    return HttpResponse.json({
      success: true,
      data: {
        patientId,
        studies,
        source: canonical.length > 0 ? ("db" as const) : ("seed" as const),
      },
    });
  }),

  http.get(`${API}/sessions`, async ({ request }) => {
    await delay(40);
    const url = new URL(request.url);
    const patientId = url.searchParams.get("patientId");
    const items = patientId
      ? SESSIONS.filter((s) => s.patientId === patientId)
      : SESSIONS;
    return HttpResponse.json({ success: true, data: items });
  }),

  http.post(`${API}/sessions`, async ({ request }) => {
    await delay(40);
    const body = (await request.json()) as {
      patientId?: string;
      name?: string;
      seriesGroups?: Array<{
        seriesInstanceUid: string;
        label?: string;
        modality?: string;
      }>;
    };
    const pool = patientPool();
    const patient =
      pool.find((p) => p.patientId === body?.patientId) ?? pool[0]!;
    const groups = (body?.seriesGroups ?? []).map((g, i) => ({
      seriesInstanceUid: g.seriesInstanceUid,
      label: g.label ?? `序列 ${i + 1}`,
      modality: g.modality ?? "CT",
    }));
    const now = new Date().toISOString();
    const session: SessionDto = {
      id: `ic-s-${sessionSeq++}`,
      patientId: patient.patientId,
      patientName: patient.name,
      name: body?.name ?? `${patient.name} 对比`,
      groupType:
        groups.length > 2
          ? "multi-modality"
          : groups.length > 1
            ? "multi-series"
            : "multi-timepoint",
      seriesGroups: groups,
      sync: { panZoom: true, wwwl: true, frame: true },
      createdAt: now,
      updatedAt: now,
    };
    SESSIONS.unshift(session);
    return HttpResponse.json({ success: true, data: session });
  }),

  http.get(`${API}/sessions/:id`, async ({ params }) => {
    await delay(40);
    const session = SESSIONS.find((s) => s.id === params.id);
    if (!session)
      return HttpResponse.json(
        {
          success: false,
          error: {
            code: "NOT_FOUND",
            message: `session ${params.id} not found`,
          },
        },
        { status: 404 },
      );
    return HttpResponse.json({ success: true, data: session });
  }),

  http.delete(`${API}/sessions/:id`, async ({ params }) => {
    await delay(40);
    const idx = SESSIONS.findIndex((s) => s.id === params.id);
    if (idx < 0)
      return HttpResponse.json(
        {
          success: false,
          error: {
            code: "NOT_FOUND",
            message: `session ${params.id} not found`,
          },
        },
        { status: 404 },
      );
    SESSIONS.splice(idx, 1);
    return HttpResponse.json({
      success: true,
      data: { id: params.id, deleted: true },
    });
  }),

  http.get(`${API}/sessions/:id/sync`, async ({ params }) => {
    await delay(40);
    const session = SESSIONS.find((s) => s.id === params.id);
    if (!session)
      return HttpResponse.json(
        {
          success: false,
          error: {
            code: "NOT_FOUND",
            message: `session ${params.id} not found`,
          },
        },
        { status: 404 },
      );
    return HttpResponse.json({
      success: true,
      data: { sessionId: session.id, sync: session.sync },
    });
  }),

  http.patch(`${API}/sessions/:id/sync`, async ({ params, request }) => {
    await delay(40);
    const session = SESSIONS.find((s) => s.id === params.id);
    if (!session)
      return HttpResponse.json(
        {
          success: false,
          error: {
            code: "NOT_FOUND",
            message: `session ${params.id} not found`,
          },
        },
        { status: 404 },
      );
    const patch = (await request.json()) as Partial<SyncState>;
    session.sync = { ...session.sync, ...patch };
    session.updatedAt = new Date().toISOString();
    return HttpResponse.json({ success: true, data: session });
  }),

  http.post(`${API}/sessions/:id/difference`, async ({ request }) => {
    await delay(60);
    const body = (await request.json()) as {
      seriesA?: string;
      seriesB?: string;
      sliceIndex?: number;
      threshold?: number;
    };
    const seriesA = body?.seriesA ?? "series-A";
    const seriesB = body?.seriesB ?? "series-B";
    const sliceIndex = body?.sliceIndex ?? 0;
    const threshold = body?.threshold ?? 0.02;
    const m = diffFor(seriesA, seriesB, sliceIndex, threshold);
    return HttpResponse.json({
      success: true,
      data: {
        seriesA,
        seriesB,
        sliceIndex,
        threshold,
        source: "seed" as const,
        ...m,
      },
    });
  }),
];

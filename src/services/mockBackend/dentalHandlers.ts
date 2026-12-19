// [v3.0.6.8-53] PR 口腔: 口腔专科 handlers (82 端点)
// 对标: 3Shape / Sirona / Planmeca / Carestream / 朗呈 (国产)
// Day 1: 影像 PACS (24 端点) | Day 2: 牙位图 (12 端点) + AI (8 端点)
// Day 3: 治疗管理 (20 端点) | Day 4: 管理 + 远程 (18 端点)
import { http, HttpResponse, delay } from "msw";
import { list, get, create, update, remove } from "./store";
import { parseQuery, applyQuery } from "./queryBuilder";
import {
  getDentalChart,
  MOCK_DENTAL_CHARTS,
  getDentalChartById,
  getDentalChartsByPatient,
  type DentalChart,
} from "../../data/dental/dentalChartMock";
import {
  MOCK_DENTAL_STUDIES,
  getDentalStudiesByModality,
  type DentalStudyDto,
} from "../../data/dental/dentalImagingMock";
import {
  MOCK_CAD_DESIGNS,
  MOCK_CAD_MATERIALS,
  MOCK_VITA_SHADES,
  MOCK_MILLING_UNITS,
} from "../../data/dental/dentalCadMock";
import {
  MOCK_IMPLANT_BRANDS,
  MOCK_IMPLANT_PLANS_3D,
  MOCK_NERVE_3D,
  MOCK_BONE_DENSITY_MAP,
  MOCK_NERVE_DISTANCES,
} from "../../data/dental/dentalImplant3dMock";
import {
  MOCK_SURGICAL_GUIDES,
  MOCK_GUIDE_MATERIALS,
} from "../../data/dental/dentalGuideMock";
import {
  MOCK_CEPH_STUDIES,
  MOCK_LANDMARKS,
  MOCK_ANALYSIS_TYPES,
  MOCK_STEINER_ANALYSIS,
  MOCK_ARCH_ANALYSIS,
} from "../../data/dental/dentalCephMock";
import {
  MOCK_ALIGNER_PLANS,
  generateMockStages,
  MOCK_ALIGNER_PROGRESS,
} from "../../data/dental/dentalAlignerMock";
import {
  MOCK_VOLUME_STUDIES,
  MOCK_VOLUME_RENDER_PRESETS,
} from "../../data/dental/dentalVolumeMock";
import {
  MOCK_DENTAL_PATIENTS,
  MOCK_PATIENT_TREATMENT_HISTORY,
  MOCK_PATIENT_APPOINTMENTS,
  MOCK_PATIENT_RECALLS,
  MOCK_PATIENT_CONSENTS,
  MOCK_PATIENT_PRESCRIPTIONS,
  MOCK_PATIENT_BILLING,
} from "../../data/dental/dentalEmrMock";
import {
  MOCK_FEE_CATALOG,
  MOCK_INVOICES,
  MOCK_PAYMENT_METHODS,
} from "../../data/dental/dentalBillingMock";
import {
  generateMockAppointments,
  MOCK_PSR_RECORDS,
} from "../../data/dental/dentalSchedMock";

const DENTAL_API = "/api/v1/dental";

// ── store 集合名/记录类型: store 内部存 unknown, 读取时按真实类型收窄 ──
type StoreRecord = { id: string; [key: string]: unknown };
// 搜索字段兼容: 历史代码按 "indication" 检索 (DTO 实为 indications), 保持行为不变
type DentalStudySearchRow = DentalStudyDto & { indication?: string };
type CadDesign = (typeof MOCK_CAD_DESIGNS)[number];
type ImplantPlan3d = (typeof MOCK_IMPLANT_PLANS_3D)[number];
type AlignerPlan = (typeof MOCK_ALIGNER_PLANS)[number];
type DentalReferral = {
  id: string;
  patientId: string;
  patient: string;
  source: string;
  target: string;
  reason: string;
  doctor: string;
  status: string;
  createdAt: string;
  acceptedAt?: string;
};
type TeleSession = {
  id: string;
  title: string;
  patientId: string;
  patientName: string;
  expert: string;
  reason: string;
  status: string;
  hostDoctor: string;
  participants?: Array<{
    userId: string;
    name: string;
    role: string;
    joinedAt: string;
  }>;
  createdAt: string;
};

// [v3.0.6.16-6] 库存项改为模块级可变数组, 供 GET/POST/PUT/DELETE 共享 (此前仅 GET + 本地假删除)
const DENTAL_INVENTORY: Array<{
  id: string;
  name: string;
  category: string;
  stock: number;
  unit: string;
  minStock: number;
  [k: string]: unknown;
}> = [
  {
    id: "inv-1",
    name: "3M Filtek Z350 树脂 (A2)",
    category: "Filling",
    stock: 45,
    unit: "支",
    minStock: 10,
  },
  {
    id: "inv-2",
    name: "Straumann BLT 种植体 RC 4.1x10mm",
    category: "Implant",
    stock: 12,
    unit: "支",
    minStock: 5,
  },
  {
    id: "inv-3",
    name: "ProTaper Gold 根管锉",
    category: "Endo",
    stock: 8,
    unit: "盒",
    minStock: 3,
  },
  {
    id: "inv-4",
    name: "E-max CAD 瓷块 HT A2",
    category: "Restorative",
    stock: 3,
    unit: "块",
    minStock: 5,
  },
];

// [G005 dental-demo-fill] 列表端点分页: 未显式传 page/pageSize 时返回全量
//   (studies 600 / treatments 100 / charts 60 → 保证 "150+ 影像可列出")
function fullListOpts(url: URL, total: number) {
  const opts = parseQuery(url);
  if (!url.searchParams.has("page") && !url.searchParams.has("pageSize")) {
    opts.page = 1;
    opts.pageSize = Math.max(total, 1);
  }
  return opts;
}

// ============= Day 1: 影像 PACS (24 端点) =============
const dentalImagingModule = [
  // 影像 CRUD
  http.get(`${DENTAL_API}/studies`, async ({ request }) => {
    await delay(80);
    const url = new URL(request.url);
    // [G005-P1] 容错空 studyId: 前端拼出 /studies/ (尾斜杠=空 id) 时返回首个 study 对象而非列表, 避免页面拿到数组
    if (url.pathname.endsWith("/")) {
      let first: DentalStudyDto | null = null;
      try {
        first = list<DentalStudyDto>("dental_studies")[0] ?? null;
      } catch {}
      if (!first) first = MOCK_DENTAL_STUDIES[0] ?? null;
      if (!first)
        return HttpResponse.json(
          { success: false, error: { code: "NOT_FOUND" } },
          { status: 404 },
        );
      return HttpResponse.json({ success: true, data: first });
    }
    const toothNo = url.searchParams.get("toothNo");
    // [v3.0.6.8-81] 优先查 store 中新增的, fallback 到 mock
    let storeItems: DentalStudyDto[] = [];
    try {
      storeItems = list<DentalStudyDto>("dental_studies");
    } catch {}
    const combined = [...storeItems, ...MOCK_DENTAL_STUDIES];
    const dedup = Array.from(new Map(combined.map((s) => [s.id, s])).values());
    let filtered: DentalStudySearchRow[] = dedup;
    if (toothNo) {
      const tn = parseInt(toothNo);
      filtered = dedup.filter((s: DentalStudyDto) =>
        s.toothNumbers?.includes(tn),
      );
    }
    // [G005 dental-demo-fill] 默认返回全量 (600 影像, patientId 均指向真实患者)
    const opts = fullListOpts(url, filtered.length);
    const result = applyQuery(filtered, opts, [
      "patientName",
      "indication",
      "modality",
      "region",
    ]);
    return HttpResponse.json({
      success: true,
      data: result.data,
      meta: { total: result.total, library: "dental_imaging" },
    });
  }),
  http.get(`${DENTAL_API}/studies/:id`, async ({ params }) => {
    await delay(50);
    // [G005-P1] 容错空 id: 返回首个 study (200), 不 500; 非空 id 先查 store, fallback mock
    const id = String(params.id ?? "").trim();
    let s: DentalStudyDto | null = null;
    if (id) {
      try {
        s = get<DentalStudyDto>("dental_studies", id) ?? null;
      } catch {}
      if (!s) s = MOCK_DENTAL_STUDIES.find((x) => x.id === id) ?? null;
      if (!s)
        return HttpResponse.json(
          { success: false, error: { code: "NOT_FOUND" } },
          { status: 404 },
        );
    } else {
      try {
        s = list<DentalStudyDto>("dental_studies")[0] ?? null;
      } catch {}
      if (!s) s = MOCK_DENTAL_STUDIES[0] ?? null;
      if (!s)
        return HttpResponse.json(
          { success: false, error: { code: "NOT_FOUND" } },
          { status: 404 },
        );
    }
    return HttpResponse.json({ success: true, data: s });
  }),
  http.post(`${DENTAL_API}/studies`, async ({ request }) => {
    await delay(100);
    const body = (await request.json()) as Partial<DentalStudyDto>;
    const newItem = {
      ...body,
      id: body.id || `STU${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    try {
      create("dental_studies", newItem);
    } catch {}
    return HttpResponse.json({ success: true, data: newItem }, { status: 201 });
  }),
  http.put(`${DENTAL_API}/studies/:id`, async ({ params, request }) => {
    await delay(80);
    const body = (await request.json()) as Partial<DentalStudyDto>;
    const updated = update<DentalStudyDto>(
      "dental_studies",
      params.id as string,
      {
        ...body,
        updatedAt: new Date().toISOString(),
      },
    );
    return HttpResponse.json({ success: true, data: updated });
  }),
  http.delete(`${DENTAL_API}/studies/:id`, async ({ params }) => {
    await delay(50);
    const ok = remove("dental_studies", params.id as string);
    return new HttpResponse(null, { status: ok ? 204 : 404 });
  }),
  // 影像路径

  // 分割
  http.get(`${DENTAL_API}/studies/:id/segments`, async ({ params }) => {
    await delay(30);
    const s = MOCK_DENTAL_STUDIES.find((x) => x.id === params.id);
    return HttpResponse.json({
      success: true,
      data: { segments: s?.segments || [] },
    });
  }),
  http.post(
    `${DENTAL_API}/studies/:id/segment`,
    async ({ params, request }) => {
      await delay(2000); // 模拟 AI 分割耗时
      const body = (await request.json()) as { model?: string };
      const newSeg = {
        id: `seg-${Date.now()}`,
        type: body.model || "tooth",
        label: "自动分割结果",
        volume: 100,
        color: "#52c41a",
      };
      // [v3.0.6.8-81] 写回 study.segments
      try {
        const existing =
          get<DentalStudyDto>("dental_studies", params.id as string) ||
          MOCK_DENTAL_STUDIES.find((x) => x.id === params.id);
        if (existing) {
          const segs = existing.segments || [];
          update<StoreRecord>("dental_studies", params.id as string, {
            segments: [...segs, newSeg],
          });
        }
      } catch {}
      return HttpResponse.json(
        { success: true, data: newSeg },
        { status: 201 },
      );
    },
  ),
  // MPR
  http.get(`${DENTAL_API}/studies/:id/mpr`, async () => {
    await delay(150);
    return HttpResponse.json({
      success: true,
      data: {
        axes: ["axial", "sagittal", "coronal"],
        sliceCount: 100,
        resolution: "512x512",
        format: "DICOM",
      },
    });
  }),
  // 3D 模型
  http.get(`${DENTAL_API}/studies/:id/3d-model`, async ({ params }) => {
    await delay(200);
    const s = MOCK_DENTAL_STUDIES.find((x) => x.id === params.id);
    return HttpResponse.json({
      success: true,
      data: {
        modelUrl: `/api/v1/dental/studies/${params.id}/3d-model.stl`,
        format: s?.modality === "Scan" ? "STL" : "OBJ",
        triangleCount: 50000,
        size: "2.4 MB",
      },
    });
  }),
  // CBCT 专项
  http.get(`${DENTAL_API}/cbct/list`, async () => {
    await delay(50);
    return HttpResponse.json({
      success: true,
      data: getDentalStudiesByModality("CBCT"),
      meta: { total: getDentalStudiesByModality("CBCT").length },
    });
  }),
  http.get(`${DENTAL_API}/cbct/:id/nerve-canal`, async () => {
    await delay(150);
    return HttpResponse.json({
      success: true,
      data: {
        lowerAlveolarNerve: {
          path: [
            [100, 200, 50],
            [105, 210, 55],
            [110, 220, 60],
          ],
          diameter: 3.2,
          safeDistance: 8.5,
        },
        mentalForamen: {
          left: { x: 45, y: 180, z: 30 },
          right: { x: 155, y: 180, z: 30 },
        },
      },
    });
  }),
  http.get(`${DENTAL_API}/cbct/:id/bone-density`, async () => {
    await delay(100);
    return HttpResponse.json({
      success: true,
      data: {
        regions: [
          { region: "下颌前牙区", density: 850, unit: "HU" },
          { region: "下颌后牙区", density: 1100, unit: "HU" },
          { region: "上颌前牙区", density: 720, unit: "HU" },
          { region: "上颌后牙区", density: 480, unit: "HU" },
          { region: "颏部", density: 1450, unit: "HU" },
        ],
      },
    });
  }),
  http.get(`${DENTAL_API}/cbct/:id/measure`, async () => {
    await delay(100);
    return HttpResponse.json({
      success: true,
      data: {
        measurements: [
          {
            id: "meas-1",
            type: "distance",
            label: "缺牙区骨高度",
            value: 12.5,
            unit: "mm",
          },
          {
            id: "meas-2",
            type: "distance",
            label: "下牙槽神经管距牙槽嵴",
            value: 15.2,
            unit: "mm",
          },
          {
            id: "meas-3",
            type: "angle",
            label: "下颌平面角",
            value: 28.5,
            unit: "°",
          },
        ],
      },
    });
  }),
  // 全景片
  http.get(`${DENTAL_API}/panoramic/list`, async () => {
    await delay(50);
    return HttpResponse.json({
      success: true,
      data: getDentalStudiesByModality("Panoramic"),
      meta: { total: getDentalStudiesByModality("Panoramic").length },
    });
  }),
  http.get(`${DENTAL_API}/panoramic/:id`, async ({ params }) => {
    await delay(30);
    return HttpResponse.json({
      success: true,
      data: MOCK_DENTAL_STUDIES.find((x) => x.id === params.id),
    });
  }),
  // 根尖片
  http.get(`${DENTAL_API}/periapical/list`, async () => {
    await delay(50);
    return HttpResponse.json({
      success: true,
      data: getDentalStudiesByModality("Periapical"),
      meta: { total: getDentalStudiesByModality("Periapical").length },
    });
  }),
  http.get(`${DENTAL_API}/periapical/:id`, async ({ params }) => {
    await delay(30);
    return HttpResponse.json({
      success: true,
      data: MOCK_DENTAL_STUDIES.find((x) => x.id === params.id),
    });
  }),
  // 口扫
  http.get(`${DENTAL_API}/scan/list`, async () => {
    await delay(50);
    return HttpResponse.json({
      success: true,
      data: getDentalStudiesByModality("Scan"),
      meta: { total: getDentalStudiesByModality("Scan").length },
    });
  }),
  http.get(`${DENTAL_API}/scan/:id/model`, async ({ params }) => {
    await delay(100);
    return HttpResponse.json({
      success: true,
      data: {
        modelUrl: `/api/v1/dental/scan/${params.id}/model.stl`,
        format: "STL",
      },
    });
  }),
  http.get(`${DENTAL_API}/scan/:id/compare`, async () => {
    await delay(150);
    return HttpResponse.json({
      success: true,
      data: {
        differences: { volume: 0.12, surfaceArea: 0.05, toothMovement: [] },
      },
    });
  }),
  http.post(`${DENTAL_API}/scan/:id/align`, async ({ request }) => {
    await delay(200);
    const body = (await request.json()) as { targetScanId: string };
    return HttpResponse.json({
      success: true,
      data: { aligned: true, targetScanId: body.targetScanId },
    });
  }),
  // 咬合翼片
  http.get(`${DENTAL_API}/bitewing/list`, async () => {
    await delay(50);
    return HttpResponse.json({
      success: true,
      data: getDentalStudiesByModality("Bitewing"),
      meta: { total: getDentalStudiesByModality("Bitewing").length },
    });
  }),
  // 影像对比
  http.get(`${DENTAL_API}/compare/:idA/:idB`, async ({ params }) => {
    await delay(200);
    return HttpResponse.json({
      success: true,
      data: {
        studyA: MOCK_DENTAL_STUDIES.find((x) => x.id === params.idA),
        studyB: MOCK_DENTAL_STUDIES.find((x) => x.id === params.idB),
        differences: [
          "36 牙位骨密度变化",
          "根尖周透亮影增加",
          "下牙槽神经管位置未变",
        ],
      },
    });
  }),
  // 龋齿 on-image (Day 1 早期 AI)
];

const dentalChartAiModule = [
  // [G005 dental-demo-fill] 牙位图列表: 60 张 (20 患者 × 3 快照), patientId 均指向真实患者
  http.get(`${DENTAL_API}/charts`, async ({ request }) => {
    await delay(50);
    const url = new URL(request.url);
    const pid = url.searchParams.get("patientId");
    let storeItems: DentalChart[] = [];
    try {
      storeItems = list<DentalChart>("dental_charts");
    } catch {}
    const combined = [...storeItems, ...MOCK_DENTAL_CHARTS];
    const dedup = Array.from(
      new Map(combined.map((c) => [c.id ?? c.patientId, c])).values(),
    );
    let filtered = dedup;
    if (pid) filtered = dedup.filter((c: DentalChart) => c.patientId === pid);
    const result = applyQuery(filtered, fullListOpts(url, filtered.length), [
      "patientName",
      "patientId",
    ]);
    return HttpResponse.json({
      success: true,
      data: result.data,
      meta: { total: result.total, library: "dental_charts" },
    });
  }),
  http.get(`${DENTAL_API}/charts/:id`, async ({ params }) => {
    await delay(30);
    const id = String(params.id ?? "").trim();
    let c: DentalChart | undefined = id ? getDentalChartById(id) : undefined;
    if (!c && id) {
      try {
        c = get<DentalChart>("dental_charts", id);
      } catch {}
      if (!c) c = getDentalChartsByPatient(id)[0];
    }
    if (!c)
      return HttpResponse.json(
        { success: false, error: { code: "NOT_FOUND" } },
        { status: 404 },
      );
    return HttpResponse.json({ success: true, data: c });
  }),

  // 获取患者牙位图
  http.get(`${DENTAL_API}/chart/:patientId`, async ({ params }) => {
    await delay(50);
    const chart =
      list<DentalChart>("dental_charts").length > 0
        ? get<DentalChart>("dental_charts", params.patientId as string)
        : null;
    if (chart) return HttpResponse.json({ success: true, data: chart });
    // 从 mock 获取
    const mockChart = getDentalChart(params.patientId as string);
    if (mockChart) return HttpResponse.json({ success: true, data: mockChart });
    return HttpResponse.json(
      { success: false, error: { code: "NOT_FOUND" } },
      { status: 404 },
    );
  }),

  // 更新单牙状态

  // 牙面状态

  // 牙周记录

  // 牙位图历史

  // 牙位图模板

  // 编号系统

  // 导入牙位图

  // 导出牙位图

  // 治疗计划 (牙位图关联)

  // 复诊安排

  // 删除牙记录

  // 龋齿检测 AI
  http.post(`${DENTAL_API}/ai/caries-detection`, async () => {
    await delay(500);

    return HttpResponse.json({
      success: true,
      data: {
        detections: [
          {
            toothNo: "16",
            surface: "O",
            confidence: 0.88,
            severity: "moderate",
            bbox: [100, 80, 180, 150],
          },
          {
            toothNo: "36",
            surface: "M",
            confidence: 0.75,
            severity: "mild",
            bbox: [280, 90, 350, 160],
          },
          {
            toothNo: "24",
            surface: "O",
            confidence: 0.62,
            severity: "incipient",
            bbox: [200, 70, 260, 140],
          },
        ],
        analysisTimeMs: 450,
        model: "dental-yolov8n-v1.3",
        method: "backend-mock",
      },
    });
  }),

  // [G005-P1] 在用孤儿补齐: 片内龋齿检测 (前端 detectCariesOnImage 调用 /ai/caries-onimage)
  http.post(`${DENTAL_API}/ai/caries-onimage`, async ({ request }) => {
    await delay(500);
    const body = (await request.json()) as {
      imageBase64?: string;
      toothArea?: string;
    };
    const toothNo = body.toothArea ?? "36";
    return HttpResponse.json({
      success: true,
      data: {
        detections: [
          {
            id: `CD-${Date.now()}`,
            toothNo,
            surface: "O",
            bbox: [150, 120, 220, 180],
            confidence: 0.84,
            severity: "moderate",
          },
          {
            id: `CD-${Date.now() + 1}`,
            toothNo,
            surface: "M",
            bbox: [230, 130, 280, 175],
            confidence: 0.61,
            severity: "incipient",
          },
        ],
        modelVersion: "dental-yolov8n-v1.3",
        method: "on-image-backend-mock",
      },
    });
  }),

  // 根尖周炎分级 AI
  http.post(`${DENTAL_API}/ai/periapical-grading`, async () => {
    await delay(400);

    return HttpResponse.json({
      success: true,
      data: {
        periapicalIndex: 2.5,
        rcpScore: 7,
        lesions: [
          {
            toothNo: "36",
            region: "mesial-root",
            diameter: 4.2,
            unit: "mm",
            stage: "RCP-stage-2",
          },
        ],
        confidence: 0.82,
      },
    });
  }),

  // 牙周骨丧失测量 AI
  http.post(`${DENTAL_API}/ai/bone-loss`, async () => {
    await delay(350);

    return HttpResponse.json({
      success: true,
      data: {
        boneLoss: { maxilla: 15, mandible: 22, unit: "%" },
        furcationInvolvements: ["36-buccal", "37-mesial"],
        confidence: 0.78,
      },
    });
  }),

  // 根管检测 AI
  http.post(`${DENTAL_API}/ai/root-canal-detection`, async () => {
    await delay(400);

    return HttpResponse.json({
      success: true,
      data: {
        canals: [
          {
            toothNo: "36",
            canalCount: 3,
            filled: 2,
            missed: "mesiolingual",
            difficulty: "moderate",
          },
          {
            toothNo: "46",
            canalCount: 2,
            filled: 2,
            missed: null,
            difficulty: "easy",
          },
        ],
      },
    });
  }),

  // 口腔黏膜筛查 AI
  http.post(`${DENTAL_API}/ai/oral-cavity-screening`, async () => {
    await delay(400);

    return HttpResponse.json({
      success: true,
      data: {
        findings: [
          {
            location: "左侧颊黏膜",
            type: "leukoplakia",
            probability: 0.72,
            risk: "moderate",
          },
          { location: "舌腹", type: "normal", probability: 0.91, risk: "low" },
        ],
      },
    });
  }),

  // AI 模型列表

  // AI 检测历史

  // AI 反馈
];

import {
  MOCK_DENTAL_TREATMENTS,
  type DentalTreatment,
} from "../../data/dental/dentalTreatmentMock";

// ============= Day 3: 治疗管理 (20 端点) =============
const dentalTreatmentModule = [
  // 治疗列表
  http.get(`${DENTAL_API}/treatments`, async ({ request }) => {
    await delay(60);
    const url = new URL(request.url);
    // [G005 dental-demo-fill] 默认返回全量 100 条 (20 患者 × 5, patientId/chartId/studyId 全关联)
    const opts = fullListOpts(url, MOCK_DENTAL_TREATMENTS.length);
    const result = applyQuery(MOCK_DENTAL_TREATMENTS, opts, [
      "patientName",
      "diagnosis",
      "type",
    ]);
    return HttpResponse.json({
      success: true,
      data: result.data,
      meta: { total: result.total },
    });
  }),
  // [G005 Wave1A P1] 治疗类型字典 (必须在 treatments/:id 之前, 避免被 :id 捕获)
  http.get(`${DENTAL_API}/treatments/types`, async () => {
    await delay(20);
    return HttpResponse.json({
      success: true,
      data: [
        "Restorative",
        "Endodontic",
        "Periodontal",
        "Implant",
        "Orthodontic",
        "Extraction",
        "Surgery",
        "Pediatric",
      ],
    });
  }),
  http.get(`${DENTAL_API}/treatments/:id`, async ({ params }) => {
    await delay(40);
    const t =
      MOCK_DENTAL_TREATMENTS.find((x) => x.id === params.id) ||
      get<DentalTreatment>("dental_treatments", params.id as string);
    if (!t) return HttpResponse.json({ success: false }, { status: 404 });
    return HttpResponse.json({ success: true, data: t });
  }),
  http.post(`${DENTAL_API}/treatments`, async ({ request }) => {
    await delay(80);
    const body = (await request.json()) as Partial<DentalTreatment>;
    const newItem = {
      ...body,
      id: body.id || `TREAT${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    try {
      create("dental_treatments", newItem);
    } catch {}
    return HttpResponse.json({ success: true, data: newItem }, { status: 201 });
  }),
  http.put(`${DENTAL_API}/treatments/:id`, async ({ params, request }) => {
    await delay(60);
    const body = (await request.json()) as Partial<DentalTreatment>;
    return HttpResponse.json({
      success: true,
      data: { id: params.id, ...body, updatedAt: new Date().toISOString() },
    });
  }),
  // [v3.0.6.16-6] 删除治疗记录 (前端 5 个口腔页的「删除」此前只删本地 state + 弹绿勾)
  http.delete(`${DENTAL_API}/treatments/:id`, async ({ params }) => {
    await delay(60);
    const id = String(params.id ?? "").trim();
    if (!id)
      return HttpResponse.json(
        {
          success: false,
          error: { code: "BAD_REQUEST", message: "缺少治疗记录 ID" },
        },
        { status: 400 },
      );
    let removed = false;
    try {
      removed = remove("dental_treatments", id);
    } catch {
      removed = false;
    }
    if (!removed) {
      const idx = MOCK_DENTAL_TREATMENTS.findIndex((x) => x.id === id);
      if (idx >= 0) {
        MOCK_DENTAL_TREATMENTS.splice(idx, 1);
        removed = true;
      }
    }
    if (!removed) {
      return HttpResponse.json(
        {
          success: false,
          error: { code: "NOT_FOUND", message: `治疗记录 ${id} 不存在` },
        },
        { status: 404 },
      );
    }
    return HttpResponse.json({ success: true, data: { id, deleted: true } });
  }),
  http.post(`${DENTAL_API}/treatments/:id/start`, async ({ params }) => {
    await delay(40);
    const id = String(params.id ?? "").trim();
    const startedAt = new Date().toISOString();
    // [G005-P1] 同步 store 状态 (dental_treatments), 兼容 mock 数据
    if (id) {
      try {
        const existing =
          get<DentalTreatment>("dental_treatments", id) ??
          MOCK_DENTAL_TREATMENTS.find((x) => x.id === id);
        if (existing)
          update<StoreRecord>("dental_treatments", id, {
            status: "InProgress",
            startedAt,
          });
      } catch {}
    }
    return HttpResponse.json({
      success: true,
      data: { id, status: "InProgress", startedAt },
    });
  }),
  http.post(`${DENTAL_API}/treatments/:id/complete`, async ({ params }) => {
    await delay(40);
    const id = String(params.id ?? "").trim();
    const completedAt = new Date().toISOString();
    // [G005-P1] 同步 store 状态 (dental_treatments), 兼容 mock 数据
    if (id) {
      try {
        const existing =
          get<DentalTreatment>("dental_treatments", id) ??
          MOCK_DENTAL_TREATMENTS.find((x) => x.id === id);
        if (existing)
          update<StoreRecord>("dental_treatments", id, {
            status: "Completed",
            completedAt,
          });
      } catch {}
    }
    return HttpResponse.json({
      success: true,
      data: { id, status: "Completed", completedAt },
    });
  }),

  http.get(`${DENTAL_API}/ortho/plans`, async () => {
    await delay(50);
    // [v3.0.6.11-60] 合并 store 新建病例
    let storeItems: DentalTreatment[] = [];
    try {
      storeItems = list<DentalTreatment>("dental_treatments").filter(
        (t) => t.type === "Orthodontic",
      );
    } catch {}
    return HttpResponse.json({
      success: true,
      data: [
        ...storeItems,
        ...MOCK_DENTAL_TREATMENTS.filter((t) => t.type === "Orthodontic").slice(
          0,
          10,
        ),
      ],
    });
  }),
  http.post(`${DENTAL_API}/ortho/plans`, async ({ request }) => {
    await delay(100);
    const body = (await request.json()) as Record<string, unknown>;
    return HttpResponse.json(
      { success: true, data: { planId: `ORTHO${Date.now()}`, ...body } },
      { status: 201 },
    );
  }),
];

// [v3.0.6.8-87] Phase 1: 修复 CAD/CAM (15 端点) =============
const dentalCadModule = [
  // 材料列表
  http.get(`${DENTAL_API}/cad/materials`, async () => {
    await delay(30);
    return HttpResponse.json({ success: true, data: MOCK_CAD_MATERIALS });
  }),
  // VITA 比色板
  http.get(`${DENTAL_API}/cad/shades`, async () => {
    await delay(20);
    return HttpResponse.json({ success: true, data: MOCK_VITA_SHADES });
  }),
  // 研磨机列表
  http.get(`${DENTAL_API}/cad/milling-units`, async () => {
    await delay(20);
    return HttpResponse.json({ success: true, data: MOCK_MILLING_UNITS });
  }),
  // 开始设计
  http.post(`${DENTAL_API}/cad/design`, async ({ request }) => {
    await delay(100);
    const body = (await request.json()) as Record<string, unknown>;
    const newDesign = {
      id: `CAD-${Date.now()}`,
      ...body,
      marginLine: Array.from({ length: 12 }, (_, i) => [
        200 + Math.sin((i / 12) * Math.PI * 2) * 30,
        200 + Math.cos((i / 12) * Math.PI * 2) * 30,
      ]),
      occlusalAnatomy: "anatomic",
      thickness: 1.5,
      cementGap: 30,
      contactStrength: "normal",
      status: "draft",
      designTime: 0,
      designer: "Dr. CAD",
      createdAt: new Date().toISOString(),
    };
    try {
      create("cad_designs", newDesign);
    } catch {}
    return HttpResponse.json(
      { success: true, data: newDesign },
      { status: 201 },
    );
  }),
  // 获取设计
  http.get(`${DENTAL_API}/cad/design/:id`, async ({ params }) => {
    await delay(40);
    let d: CadDesign | null = null;
    try {
      d = get<CadDesign>("cad_designs", params.id as string) ?? null;
    } catch {}
    if (!d) d = MOCK_CAD_DESIGNS.find((x) => x.id === params.id) ?? null;
    if (!d) return HttpResponse.json({ success: false }, { status: 404 });
    return HttpResponse.json({ success: true, data: d });
  }),
  // 设计列表
  // [G005-P1] 在用孤儿补齐: 设计列表 (前端 listCadDesigns 调用 GET /cad/designs)
  http.get(`${DENTAL_API}/cad/designs`, async ({ request }) => {
    await delay(50);
    const url = new URL(request.url);
    const patientId = url.searchParams.get("patientId");
    let items: CadDesign[] = [];
    try {
      items = list<CadDesign>("cad_designs");
    } catch {}
    if (!items.length) items = MOCK_CAD_DESIGNS;
    if (patientId) items = items.filter((d) => d.patientId === patientId);
    return HttpResponse.json({
      success: true,
      data: items,
      meta: { total: items.length },
    });
  }),
  // 保存边缘线
  http.put(
    `${DENTAL_API}/cad/design/:id/margin-line`,
    async ({ params, request }) => {
      await delay(60);
      const body = (await request.json()) as { marginLine?: number[][] };
      return HttpResponse.json({
        success: true,
        data: {
          id: params.id,
          marginLine: body.marginLine,
          updatedAt: new Date().toISOString(),
        },
      });
    },
  ),
  // 保存解剖形态参数
  http.put(
    `${DENTAL_API}/cad/design/:id/anatomy`,
    async ({ params, request }) => {
      await delay(40);
      const body = (await request.json()) as Record<string, unknown>;
      return HttpResponse.json({
        success: true,
        data: { id: params.id, ...body, updatedAt: new Date().toISOString() },
      });
    },
  ),
  // 生成 3D 预览
  http.post(`${DENTAL_API}/cad/design/:id/preview`, async ({ params }) => {
    await delay(500);
    return HttpResponse.json({
      success: true,
      data: {
        id: params.id,
        previewUrl: `data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==`,
        stlUrl: `/api/v1/dental/cad/design/${params.id}/model.stl`,
        triangleCount: 18500,
        volume: 0.28,
        facets: ["occlusal", "buccal", "lingual", "mesial", "distal"].map(
          (f) => ({ facet: f, quality: "good" }),
        ),
      },
    });
  }),
  // 导出 STL
  http.post(`${DENTAL_API}/cad/design/:id/export-stl`, async ({ params }) => {
    await delay(200);
    return HttpResponse.json({
      success: true,
      data: {
        url: `/api/v1/dental/cad/design/${params.id}/model.stl`,
        format: "STL",
        size: "1.2 MB",
      },
    });
  }),
  // 更新设计状态
  http.put(
    `${DENTAL_API}/cad/design/:id/status`,
    async ({ params, request }) => {
      await delay(40);
      const body = (await request.json()) as { status: string };
      return HttpResponse.json({
        success: true,
        data: {
          id: params.id,
          status: body.status,
          updatedAt: new Date().toISOString(),
        },
      });
    },
  ),
  // 提交研磨
  http.post(
    `${DENTAL_API}/cad/design/:id/submit-mill`,
    async ({ params, request }) => {
      await delay(300);
      const body = (await request.json()) as { millingUnit: string };
      return HttpResponse.json({
        success: true,
        data: {
          id: params.id,
          millingUnit: body.millingUnit,
          submittedAt: new Date().toISOString(),
          estimatedTime: "15min",
          status: "milling",
        },
      });
    },
  ),
  // 研磨状态查询
  http.get(`${DENTAL_API}/cad/milling-status/:id`, async ({ params }) => {
    await delay(20);
    return HttpResponse.json({
      success: true,
      data: {
        id: params.id,
        status: "in-progress",
        progress: 65,
        estimatedRemaining: "5min",
        errors: [],
      },
    });
  }),
  // 设计模板列表
  http.get(`${DENTAL_API}/cad/templates`, async () => {
    await delay(30);
    return HttpResponse.json({
      success: true,
      data: [
        {
          id: "tpl-1",
          name: "标准全冠 (前磨牙)",
          type: "crown",
          anatomy: "anatomic",
          thickness: 1.5,
        },
        {
          id: "tpl-2",
          name: "标准全冠 (磨牙)",
          type: "crown",
          anatomy: "semi-anatomic",
          thickness: 1.5,
        },
        {
          id: "tpl-3",
          name: "嵌体 MOD 预备型",
          type: "inlay",
          anatomy: "semi-anatomic",
          thickness: 2.0,
        },
        {
          id: "tpl-4",
          name: "贴面 (前牙)",
          type: "veneer",
          anatomy: "anatomic",
          thickness: 0.8,
        },
      ],
    });
  }),
];

// [v3.0.6.8-88] Phase 1: 种植 3D 规划 (12 端点)
const dentalImplant3dModule = [
  // 种植体品牌/型号库
  http.get(`${DENTAL_API}/implant/inventory/brands`, async () => {
    await delay(30);
    return HttpResponse.json({
      success: true,
      data: MOCK_IMPLANT_BRANDS.map((b) => ({
        id: b.id,
        name: b.name,
        country: b.country,
        modelCount: b.models.length,
      })),
    });
  }),
  // [G005-P1] 在用孤儿补齐: 型号列表 (前端 getImplantModels 调用)
  http.get(`${DENTAL_API}/implant/inventory/models`, async ({ request }) => {
    await delay(30);
    const url = new URL(request.url);
    const brandId = url.searchParams.get("brandId");
    const toothNo = url.searchParams.get("toothNo");
    const models = brandId
      ? (MOCK_IMPLANT_BRANDS.find((b) => b.id === brandId)?.models ?? [])
      : MOCK_IMPLANT_BRANDS.flatMap((b) => b.models);
    const data = models.map((m) => ({
      ...m,
      brandId,
      toothNo: toothNo ? Number(toothNo) : undefined,
    }));
    return HttpResponse.json({ success: true, data });
  }),
  // [G005-P1] 在用孤儿补齐: 导环套筒 (前端 getGuideSleeves 调用)
  http.get(`${DENTAL_API}/implant/inventory/sleeves`, async ({ request }) => {
    await delay(30);
    const url = new URL(request.url);
    const brand = url.searchParams.get("brand");
    const data = [
      {
        id: "slv-001",
        brand: "Straumann",
        diameter: 4.8,
        height: 5.0,
        type: "closed",
      },
      {
        id: "slv-002",
        brand: "Straumann",
        diameter: 5.2,
        height: 6.0,
        type: "open",
      },
      {
        id: "slv-003",
        brand: "Nobel",
        diameter: 4.3,
        height: 5.0,
        type: "closed",
      },
      {
        id: "slv-004",
        brand: "Dentsply",
        diameter: 4.5,
        height: 4.5,
        type: "open",
      },
    ].filter((s) => !brand || s.brand === brand);
    return HttpResponse.json({ success: true, data });
  }),
  // [G005-P1] 在用孤儿补齐: 基台 (前端 getAbutments 调用)
  http.get(`${DENTAL_API}/implant/abutments`, async ({ request }) => {
    await delay(30);
    const url = new URL(request.url);
    const brand = url.searchParams.get("brand");
    const data = [
      {
        id: "abt-001",
        brand: "Straumann",
        type: "titanium-straight",
        height: 4.0,
        angle: 0,
        price: 1280,
      },
      {
        id: "abt-002",
        brand: "Straumann",
        type: "zirconia",
        height: 5.0,
        angle: 15,
        price: 2350,
      },
      {
        id: "abt-003",
        brand: "Nobel",
        type: "titanium-angulated",
        height: 4.5,
        angle: 17,
        price: 1420,
      },
      {
        id: "abt-004",
        brand: "Dentsply",
        type: "titanium-straight",
        height: 3.5,
        angle: 0,
        price: 1150,
      },
    ].filter((a) => !brand || a.brand === brand);
    return HttpResponse.json({ success: true, data });
  }),

  // 3D 种植规划 CRUD
  http.post(`${DENTAL_API}/implant/plan-3d`, async ({ request }) => {
    await delay(100);
    const body = (await request.json()) as Record<string, unknown>;
    const newPlan = {
      id: `IMP3D-${Date.now()}`,
      ...body,
      entryPoint: { x: 150, y: 120, z: 80 },
      apexPoint: { x: 148, y: 109, z: 30 },
      distanceToNerve: 3.5,
      boneDensityAtApex: 800,
      status: "planning",
      guideDesigned: false,
      createdAt: new Date().toISOString(),
    };
    try {
      create("implant_plans_3d", newPlan);
    } catch {}
    return HttpResponse.json({ success: true, data: newPlan }, { status: 201 });
  }),
  http.get(`${DENTAL_API}/implant/plan-3d/:id`, async ({ params }) => {
    await delay(40);
    let p: ImplantPlan3d | null = null;
    try {
      p = get<ImplantPlan3d>("implant_plans_3d", params.id as string) ?? null;
    } catch {}
    if (!p) p = MOCK_IMPLANT_PLANS_3D.find((x) => x.id === params.id) ?? null;
    if (!p) return HttpResponse.json({ success: false }, { status: 404 });
    return HttpResponse.json({ success: true, data: p });
  }),
  http.get(`${DENTAL_API}/implant/plan-3d`, async () => {
    await delay(50);
    let items: ImplantPlan3d[] = [];
    try {
      items = list<ImplantPlan3d>("implant_plans_3d");
    } catch {}
    return HttpResponse.json({
      success: true,
      data: [...items, ...MOCK_IMPLANT_PLANS_3D],
    });
  }),
  http.put(
    `${DENTAL_API}/implant/plan-3d/:id/placement`,
    async ({ params, request }) => {
      await delay(60);
      const body = (await request.json()) as Record<string, unknown>;
      return HttpResponse.json({
        success: true,
        data: { id: params.id, ...body, updatedAt: new Date().toISOString() },
      });
    },
  ),
  http.put(
    `${DENTAL_API}/implant/plan-3d/:id/implant`,
    async ({ params, request }) => {
      await delay(50);
      const body = (await request.json()) as {
        brand?: string;
        model?: string;
      };
      return HttpResponse.json({
        success: true,
        data: {
          id: params.id,
          brand: body.brand,
          model: body.model,
          updatedAt: new Date().toISOString(),
        },
      });
    },
  ),
  http.get(
    `${DENTAL_API}/implant/plan-3d/:id/nerve-distance`,
    async ({ params }) => {
      await delay(50);
      const plan = MOCK_IMPLANT_PLANS_3D.find((x) => x.id === params.id);
      return HttpResponse.json({
        success: true,
        data: {
          distances: MOCK_NERVE_DISTANCES,
          nervePath: MOCK_NERVE_3D,
          closestNerve: {
            distance: plan?.distanceToNerve || 3.2,
            safe: (plan?.distanceToNerve || 3.2) > 2,
            position: { x: 150, y: 115, z: 35 },
          },
        },
      });
    },
  ),
  http.post(
    `${DENTAL_API}/implant/plan-3d/:id/bone-density-roi`,
    async ({ params, request }) => {
      await delay(100);
      const body = (await request.json()) as { roi?: unknown };
      return HttpResponse.json({
        success: true,
        data: {
          studyId: params.id,
          roi: body.roi || { x: 145, y: 110, z: 30, radius: 3 },
          ...MOCK_BONE_DENSITY_MAP,
        },
      });
    },
  ),
  http.post(
    `${DENTAL_API}/implant/plan-3d/:id/nerve-mark`,
    async ({ params, request }) => {
      await delay(60);
      const body = (await request.json()) as { points?: unknown };
      return HttpResponse.json({
        success: true,
        data: { planId: params.id, markedPoints: body.points },
      });
    },
  ),
  http.post(`${DENTAL_API}/implant/plan-3d/:id/validate`, async () => {
    await delay(150);
    return HttpResponse.json({
      success: true,
      data: {
        valid: true,
        collision: false,
        minDistanceToNerve: 3.2,
        warnings: [],
        decisions: [
          { key: "36 distal bone", action: "注意远中骨量", severity: "info" },
        ],
      },
    });
  }),
  http.post(`${DENTAL_API}/implant/plan-3d/:id/approve`, async ({ params }) => {
    await delay(80);
    return HttpResponse.json({
      success: true,
      data: {
        id: params.id,
        status: "approved",
        approvedAt: new Date().toISOString(),
      },
    });
  }),
];

// [v3.0.6.8-89] Phase 1: 导板 + 上部 + 种植体库 (8 端点)
const dentalGuideModule = [
  http.get(`${DENTAL_API}/guide/materials`, async () => {
    await delay(20);
    return HttpResponse.json({ success: true, data: MOCK_GUIDE_MATERIALS });
  }),
  http.get(`${DENTAL_API}/guide/list`, async () => {
    await delay(50);
    return HttpResponse.json({ success: true, data: MOCK_SURGICAL_GUIDES });
  }),
  http.post(`${DENTAL_API}/guide`, async ({ request }) => {
    await delay(100);
    const body = (await request.json()) as Record<string, unknown>;
    const newGuide = {
      id: `GUIDE-${Date.now()}`,
      ...body,
      status: "designing",
      createdAt: new Date().toISOString(),
    };
    try {
      create("surgical_guides", newGuide);
    } catch {}
    return HttpResponse.json(
      { success: true, data: newGuide },
      { status: 201 },
    );
  }),
  // [v3.0.6.11-92 Wave2A P1] 导板套筒配置: 与后端 PUT /dental/guide/:id/sleeve 对齐 (store 更新 + 404)
  http.put(`${DENTAL_API}/guide/:id/sleeve`, async ({ params, request }) => {
    await delay(40);
    const id = params.id as string;
    const body = (await request.json()) as {
      sleeveType?: string;
      diameter?: number;
      height?: number;
      angle?: number;
    };
    const guide =
      get<StoreRecord>("surgical_guides", id) ??
      MOCK_SURGICAL_GUIDES.find((g) => g.id === id) ??
      null;
    if (!guide) {
      return HttpResponse.json(
        {
          success: false,
          error: {
            code: "NOT_FOUND",
            message: `Surgical guide ${id} not found`,
          },
        },
        { status: 404 },
      );
    }
    const patch: Record<string, unknown> = {
      updatedAt: new Date().toISOString(),
    };
    if (body.sleeveType !== undefined) patch.sleeveType = body.sleeveType;
    if (body.diameter !== undefined) patch.diameter = Number(body.diameter);
    if (body.height !== undefined) patch.height = Number(body.height);
    if (body.angle !== undefined) patch.angle = Number(body.angle);
    const updated =
      update<StoreRecord>("surgical_guides", id, patch) ??
      Object.assign(guide, patch);
    return HttpResponse.json({
      success: true,
      data: {
        id,
        sleeveType: updated.sleeveType,
        updatedAt: updated.updatedAt,
      },
    });
  }),
  http.post(`${DENTAL_API}/guide/:id/export`, async ({ params }) => {
    await delay(300);
    return HttpResponse.json({
      success: true,
      data: {
        url: `/dental/guides/${params.id}.stl`,
        format: "STL",
        size: "3.5 MB",
        estimatedPrintTime: "4h",
      },
    });
  }),
  http.get(
    `${DENTAL_API}/implant/inventory/price-check`,
    async ({ request }) => {
      await delay(50);
      const url = new URL(request.url);
      const brand = url.searchParams.get("brand");
      const models = url.searchParams.get("models")?.split(",") || [];
      return HttpResponse.json({
        success: true,
        data: models.map((m) => {
          const item = MOCK_IMPLANT_BRANDS.flatMap((b) => b.models).find(
            (mo) => mo.id === m,
          );
          return { modelId: m, brand, price: item?.price || 0 };
        }),
      });
    },
  ),
];

// [v3.0.6.8-90] Phase 2: 头影测量分析 (12 端点)
const dentalCephModule = [
  http.get(`${DENTAL_API}/ceph/studies`, async ({ request }) => {
    await delay(50);
    const url = new URL(request.url);
    const pid = url.searchParams.get("patientId");
    let list = MOCK_CEPH_STUDIES;
    if (pid) list = list.filter((s) => s.patientId === pid);
    return HttpResponse.json({ success: true, data: list });
  }),
  http.get(`${DENTAL_API}/ceph/studies/:id`, async ({ params }) => {
    await delay(30);
    const s = MOCK_CEPH_STUDIES.find((x) => x.id === params.id);
    if (!s) return HttpResponse.json({ success: false }, { status: 404 });
    return HttpResponse.json({ success: true, data: s });
  }),
  http.post(`${DENTAL_API}/ceph/studies`, async ({ request }) => {
    await delay(100);
    const body = (await request.json()) as Record<string, unknown>;
    const newStudy = {
      id: `CEPH-${Date.now()}`,
      ...body,
      status: "pending",
      acquisitionDate: new Date().toISOString().slice(0, 10),
    };
    try {
      create("ceph_studies", newStudy);
    } catch {}
    return HttpResponse.json(
      { success: true, data: newStudy },
      { status: 201 },
    );
  }),
  http.get(`${DENTAL_API}/ceph/landmarks`, async () => {
    await delay(30);
    return HttpResponse.json({ success: true, data: MOCK_LANDMARKS });
  }),
  http.put(`${DENTAL_API}/ceph/:id/landmarks`, async ({ params, request }) => {
    await delay(60);
    const body = (await request.json()) as {
      landmarks?: Record<string, { x: number; y: number }>;
    };
    return HttpResponse.json({
      success: true,
      data: {
        studyId: params.id,
        landmarks: body.landmarks,
        updatedAt: new Date().toISOString(),
      },
    });
  }),
  http.get(`${DENTAL_API}/ceph/:id/analysis`, async ({ params }) => {
    await delay(80);
    const study = MOCK_CEPH_STUDIES.find((x) => x.id === params.id);
    if (!study || !study.analysisType)
      return HttpResponse.json({ success: false }, { status: 404 });
    return HttpResponse.json({
      success: true,
      data: {
        ...MOCK_STEINER_ANALYSIS,
        analysisType: study.analysisType,
        studyId: params.id,
      },
    });
  }),
  http.get(`${DENTAL_API}/ceph/analysis-types`, async () => {
    await delay(20);
    return HttpResponse.json({ success: true, data: MOCK_ANALYSIS_TYPES });
  }),
  http.post(`${DENTAL_API}/ceph/:id/analysis`, async ({ params, request }) => {
    await delay(100);
    const body = (await request.json()) as { type: string };
    return HttpResponse.json({
      success: true,
      data: {
        studyId: params.id,
        ...MOCK_STEINER_ANALYSIS,
        analysisType: body.type || "steiner",
        performedAt: new Date().toISOString(),
      },
    });
  }),

  // 牙弓分析
  http.post(`${DENTAL_API}/ortho/arch-analysis`, async () => {
    await delay(80);
    return HttpResponse.json({ success: true, data: MOCK_ARCH_ANALYSIS });
  }),
];

// [v3.0.6.8-92] Phase 2: 隐形矫治 (10 端点)
const dentalAlignerModule = [
  http.get(`${DENTAL_API}/ortho/aligner-plans`, async () => {
    await delay(50);
    return HttpResponse.json({ success: true, data: MOCK_ALIGNER_PLANS });
  }),
  http.post(`${DENTAL_API}/ortho/aligner-plans`, async ({ request }) => {
    await delay(100);
    const body = (await request.json()) as Record<string, unknown>;
    const newPlan = {
      id: `ALIGN-${Date.now()}`,
      ...body,
      currentStage: 0,
      status: "pending",
      createdAt: new Date().toISOString(),
    };
    try {
      create("aligner_plans", newPlan);
    } catch {}
    return HttpResponse.json({ success: true, data: newPlan }, { status: 201 });
  }),
  http.get(`${DENTAL_API}/ortho/aligner-plans/:id`, async ({ params }) => {
    await delay(30);
    let p: AlignerPlan | null = null;
    try {
      p = get<AlignerPlan>("aligner_plans", params.id as string) ?? null;
    } catch {}
    if (!p) p = MOCK_ALIGNER_PLANS.find((x) => x.id === params.id) ?? null;
    if (!p) return HttpResponse.json({ success: false }, { status: 404 });
    return HttpResponse.json({ success: true, data: p });
  }),
  http.get(
    `${DENTAL_API}/ortho/aligner-plans/:id/stages`,
    async ({ params }) => {
      await delay(80);
      const plan = MOCK_ALIGNER_PLANS.find((x) => x.id === params.id);
      const stages = generateMockStages(plan?.totalStages || 24);
      return HttpResponse.json({
        success: true,
        data: Object.entries(stages).map(([k, v]) => ({
          stage: parseInt(k),
          toothMovements: v,
        })),
      });
    },
  ),
  http.put(
    `${DENTAL_API}/ortho/aligner-plans/:id/stage/:stage`,
    async ({ params, request }) => {
      await delay(50);
      const body = (await request.json()) as Record<string, unknown>;
      return HttpResponse.json({
        success: true,
        data: {
          planId: params.id,
          stage: parseInt(params.stage as string),
          ...body,
        },
      });
    },
  ),
  http.post(
    `${DENTAL_API}/ortho/aligner-plans/:id/approve`,
    async ({ params }) => {
      await delay(80);
      return HttpResponse.json({
        success: true,
        data: {
          id: params.id,
          status: "approved",
          approvedAt: new Date().toISOString(),
        },
      });
    },
  ),
  http.get(
    `${DENTAL_API}/ortho/aligner-plans/:id/progress`,
    async ({ params }) => {
      await delay(40);
      return HttpResponse.json({
        success: true,
        data: { ...MOCK_ALIGNER_PROGRESS, planId: params.id },
      });
    },
  ),

  // 头影 + 隐形矫治综合

  // 生产订单
  http.post(
    `${DENTAL_API}/ortho/aligner-plans/:id/order-lab`,
    async ({ params, request }) => {
      await delay(300);
      const body = (await request.json()) as {
        lab: string;
        quantity: number;
        shippingMethod: string;
      };
      return HttpResponse.json({
        success: true,
        data: {
          planId: params.id,
          orderId: `ORD-${Date.now()}`,
          lab: body.lab,
          quantity: body.quantity || 6,
          status: "submitted",
          estimatedDelivery: new Date(Date.now() + 14 * 86400000).toISOString(),
        },
      });
    },
  ),
];

// [v3.0.6.8-93] Phase 3: CBCT 体渲染 + Curve MPR (10 端点)
const dentalVolumeModule = [
  http.get(`${DENTAL_API}/volume/studies`, async () => {
    await delay(50);
    return HttpResponse.json({ success: true, data: MOCK_VOLUME_STUDIES });
  }),
  http.get(`${DENTAL_API}/volume/studies/:id`, async ({ params }) => {
    await delay(30);
    const s = MOCK_VOLUME_STUDIES.find((x) => x.id === params.id);
    if (!s) return HttpResponse.json({ success: false }, { status: 404 });
    return HttpResponse.json({ success: true, data: s });
  }),

  http.get(`${DENTAL_API}/volume/presets`, async () => {
    await delay(20);
    return HttpResponse.json({
      success: true,
      data: MOCK_VOLUME_RENDER_PRESETS,
    });
  }),

  http.get(`${DENTAL_API}/volume/presets/:id/apply`, async ({ params }) => {
    await delay(40);
    const preset = MOCK_VOLUME_RENDER_PRESETS.find((p) => p.id === params.id);
    if (!preset) return HttpResponse.json({ success: false }, { status: 404 });
    return HttpResponse.json({
      success: true,
      data: { preset, applied: true },
    });
  }),
];

// [v3.0.6.8-94] Phase 4: 口腔 360° 患者视图 (8 端点)
// [v3.0.6.11-96 Wave2A P0] 后端 dental 模块已实现同路径 7 端点 (患者汇总/治疗/预约/费用/处方/知情同意/回访), 本模块仅 dev 兜底
const dentalEmrModule = [
  http.get(`${DENTAL_API}/patients/:id/overview`, async ({ params }) => {
    await delay(60);
    const p = MOCK_DENTAL_PATIENTS.find((x) => x.id === params.id);
    if (!p) return HttpResponse.json({ success: false }, { status: 404 });
    // [G005 dental-demo-fill] 汇总按患者过滤 (treatments/appointments/unpaid 均关联 patientId)
    const t = MOCK_PATIENT_TREATMENT_HISTORY.filter(
      (h) => h.patientId === p.id,
    );
    const a = MOCK_PATIENT_APPOINTMENTS.filter(
      (x) => x.patientId === p.id && x.status !== "completed",
    );
    const b = MOCK_PATIENT_BILLING.filter(
      (x) => x.patientId === p.id && x.status !== "paid",
    );
    return HttpResponse.json({
      success: true,
      data: {
        ...p,
        summary: {
          treatments: t.length,
          appointments: a.length,
          unpaid: b.reduce((s, x) => s + x.selfPay, 0),
        },
      },
    });
  }),
  http.get(
    `${DENTAL_API}/patients/:id/overview/treatments`,
    async ({ params }) => {
      await delay(40);
      const filtered = MOCK_PATIENT_TREATMENT_HISTORY.filter(
        (h) => h.patientId === params.id,
      );
      return HttpResponse.json({
        success: true,
        data: filtered.length ? filtered : MOCK_PATIENT_TREATMENT_HISTORY,
      });
    },
  ),
  http.get(
    `${DENTAL_API}/patients/:id/overview/appointments`,
    async ({ params }) => {
      await delay(30);
      const filtered = MOCK_PATIENT_APPOINTMENTS.filter(
        (x) => x.patientId === params.id,
      );
      return HttpResponse.json({
        success: true,
        data: filtered.length ? filtered : MOCK_PATIENT_APPOINTMENTS,
      });
    },
  ),
  http.get(
    `${DENTAL_API}/patients/:id/overview/billing`,
    async ({ params }) => {
      await delay(40);
      const filtered = MOCK_PATIENT_BILLING.filter(
        (x) => x.patientId === params.id,
      );
      return HttpResponse.json({
        success: true,
        data: filtered.length ? filtered : MOCK_PATIENT_BILLING,
      });
    },
  ),
  http.get(
    `${DENTAL_API}/patients/:id/overview/prescriptions`,
    async ({ params }) => {
      await delay(30);
      const filtered = MOCK_PATIENT_PRESCRIPTIONS.filter(
        (x) => x.patientId === params.id,
      );
      return HttpResponse.json({
        success: true,
        data: filtered.length ? filtered : MOCK_PATIENT_PRESCRIPTIONS,
      });
    },
  ),
  http.get(
    `${DENTAL_API}/patients/:id/overview/consents`,
    async ({ params }) => {
      await delay(30);
      const filtered = MOCK_PATIENT_CONSENTS.filter(
        (x) => x.patientId === params.id,
      );
      return HttpResponse.json({
        success: true,
        data: filtered.length ? filtered : MOCK_PATIENT_CONSENTS,
      });
    },
  ),
  http.get(
    `${DENTAL_API}/patients/:id/overview/recalls`,
    async ({ params }) => {
      await delay(30);
      const filtered = MOCK_PATIENT_RECALLS.filter(
        (x) => x.patientId === params.id,
      );
      return HttpResponse.json({
        success: true,
        data: filtered.length ? filtered : MOCK_PATIENT_RECALLS,
      });
    },
  ),
  // 收藏患者标记
];

// [v3.0.6.8-95] Phase 4: 收费/划价/医保 (15 端点)
// [G005 Wave1A P0] 后端 dental 模块已实现同路径, 本模块仅 dev 兜底
const dentalBillingModule = [
  http.get(`${DENTAL_API}/billing/fee-catalog`, async () => {
    await delay(30);
    return HttpResponse.json({ success: true, data: MOCK_FEE_CATALOG });
  }),
  http.get(`${DENTAL_API}/billing/invoices`, async ({ request }) => {
    await delay(50);
    const url = new URL(request.url);
    const pid = url.searchParams.get("patientId");
    let list = MOCK_INVOICES;
    if (pid) list = list.filter((inv) => inv.patientId === pid);
    return HttpResponse.json({ success: true, data: list });
  }),
  http.get(`${DENTAL_API}/billing/invoices/:id`, async ({ params }) => {
    await delay(30);
    const inv = MOCK_INVOICES.find((x) => x.id === params.id);
    if (!inv) return HttpResponse.json({ success: false }, { status: 404 });
    return HttpResponse.json({ success: true, data: inv });
  }),
  http.post(`${DENTAL_API}/billing/invoices`, async ({ request }) => {
    await delay(80);
    const body = (await request.json()) as Record<string, unknown>;
    const invoice = {
      id: `INV-${Date.now()}`,
      ...body,
      status: "pending",
      createdAt: new Date().toISOString(),
    };
    try {
      create("dental_invoices", invoice);
    } catch {}
    return HttpResponse.json({ success: true, data: invoice }, { status: 201 });
  }),
  http.post(
    `${DENTAL_API}/billing/invoices/:id/pay`,
    async ({ params, request }) => {
      await delay(100);
      const body = (await request.json()) as {
        paymentMethod: string;
        amount?: number;
      };
      return HttpResponse.json({
        success: true,
        data: {
          id: params.id,
          status: "paid",
          paidAt: new Date().toISOString(),
          paymentMethod: body.paymentMethod,
        },
      });
    },
  ),

  http.post(`${DENTAL_API}/billing/insurance-verify`, async ({ request }) => {
    await delay(200);
    const body = (await request.json()) as {
      patientId: string;
      insuranceType: string;
      feeTotal: number;
    };
    return HttpResponse.json({
      success: true,
      data: {
        verified: true,
        insuranceCover: Math.round(body.feeTotal * 0.4),
        selfPay: Math.round(body.feeTotal * 0.6),
        recommendation: "建议使用城镇职工医保+补充医疗",
        items: [
          { category: "甲类", total: 120, ratio: 0.8, cover: 96 },
          { category: "乙类", total: 2000, ratio: 0.6, cover: 1200 },
          { category: "丙类", total: 8000, ratio: 0, cover: 0 },
        ],
      },
    });
  }),
  http.get(`${DENTAL_API}/billing/payment-methods`, async () => {
    await delay(20);
    return HttpResponse.json({ success: true, data: MOCK_PAYMENT_METHODS });
  }),

  // 经营报表
];

// [v3.0.6.8-96] Phase 4: 牙椅排班 + PSR 6分位 (12 端点)
const dentalSchedModule = [
  http.get(`${DENTAL_API}/schedule/appointments`, async ({ request }) => {
    await delay(60);
    const url = new URL(request.url);
    const date =
      url.searchParams.get("date") || new Date().toISOString().slice(0, 10);
    const chairId = url.searchParams.get("chairId");
    let data = generateMockAppointments(date);
    if (chairId) data = data.filter((a) => a.chairId === chairId);
    return HttpResponse.json({
      success: true,
      data,
      meta: { date, total: data.length },
    });
  }),
  // [G005 W1-A] 牙椅列表 (DentalSchedulePage 在用)
  http.get(`${DENTAL_API}/schedule/chairs`, async () => {
    await delay(30);
    return HttpResponse.json({
      success: true,
      data: [
        { id: "chair-1", name: "1号椅", status: "online" },
        { id: "chair-2", name: "2号椅", status: "online" },
        { id: "chair-3", name: "3号椅", status: "offline" },
        { id: "chair-4", name: "4号椅", status: "maintenance" },
        { id: "chair-5", name: "5号椅", status: "online" },
      ],
    });
  }),
  // [G005 W1-A] 排班统计 (DentalSchedulePage 在用)
  http.get(`${DENTAL_API}/schedule/stats`, async () => {
    await delay(30);
    return HttpResponse.json({
      success: true,
      data: {
        todayAppointments: 12,
        completed: 4,
        inProgress: 2,
        noShow: 1,
        chairUtilization: 0.68,
        avgWaitTime: 15,
      },
    });
  }),
  http.post(`${DENTAL_API}/schedule/appointments`, async ({ request }) => {
    await delay(80);
    const body = (await request.json()) as Record<string, unknown>;
    const apt = {
      id: `APT-${Date.now()}`,
      ...body,
      status: "scheduled",
      createdAt: new Date().toISOString(),
    };
    try {
      create("dental_appointments", apt);
    } catch {}
    return HttpResponse.json({ success: true, data: apt }, { status: 201 });
  }),
  http.put(
    `${DENTAL_API}/schedule/appointments/:id`,
    async ({ params, request }) => {
      await delay(50);
      const body = (await request.json()) as Record<string, unknown>;
      return HttpResponse.json({
        success: true,
        data: { id: params.id, ...body, updatedAt: new Date().toISOString() },
      });
    },
  ),
  http.delete(`${DENTAL_API}/schedule/appointments/:id`, async () => {
    await delay(40);
    return new HttpResponse(null, { status: 204 });
  }),
  http.post(
    `${DENTAL_API}/schedule/appointments/:id/status`,
    async ({ params, request }) => {
      await delay(40);
      const body = (await request.json()) as { status: string };
      return HttpResponse.json({
        success: true,
        data: {
          id: params.id,
          status: body.status,
          updatedAt: new Date().toISOString(),
        },
      });
    },
  ),

  // PSR 6分位
  http.get(`${DENTAL_API}/chart/:patientId/psr`, async ({ params }) => {
    await delay(40);
    return HttpResponse.json({
      success: true,
      data: MOCK_PSR_RECORDS.filter((r) => r.patientId === params.patientId),
    });
  }),
  http.post(
    `${DENTAL_API}/chart/:patientId/psr`,
    async ({ params, request }) => {
      await delay(60);
      const body = (await request.json()) as Record<string, unknown>;
      return HttpResponse.json(
        {
          success: true,
          data: {
            patientId: params.patientId,
            ...body,
            createdAt: new Date().toISOString(),
          },
        },
        { status: 201 },
      );
    },
  ),
];

// [v3.0.6.8-97] Phase 5: AI 增强 (10 端点)
const dentalAiEnhanceModule = [
  // 患者沟通增强 - 3D 治疗前后对比

  // 口内照片管理
  http.get(`${DENTAL_API}/patient/:pid/photos`, async ({ params }) => {
    await delay(40);
    // [G005-P1] 按患者 id 确定性生成 3-6 张照片 (无 Math.random; store 中有该患者时优先取 store id)
    const rawPid = String(params.pid ?? "").trim();
    let pid = rawPid || "P100001";
    try {
      const fromStore = list<DentalStudyDto>("dental_studies").find(
        (st) => st.patientId === rawPid,
      );
      if (fromStore?.patientId) pid = String(fromStore.patientId);
    } catch {}
    const hash = Array.from(pid).reduce(
      (h, c) => (h * 31 + c.charCodeAt(0)) % 997,
      7,
    );
    const templates = [
      {
        type: "frontal",
        label: "正面微笑像",
        category: "extraoral",
        url: "data:image/png;base64,PHOTO_FRONTAL",
      },
      {
        type: "occlusal-upper",
        label: "上颌合面",
        category: "intraoral",
        url: "data:image/png;base64,PHOTO_OCCLUSAL_U",
      },
      {
        type: "occlusal-lower",
        label: "下颌合面",
        category: "intraoral",
        url: "data:image/png;base64,PHOTO_OCCLUSAL_L",
      },
      {
        type: "buccal-right",
        label: "右侧咬合",
        category: "intraoral",
        url: "data:image/png;base64,PHOTO_BL",
      },
      {
        type: "buccal-left",
        label: "左侧咬合",
        category: "intraoral",
        url: "data:image/png;base64,PHOTO_BR",
      },
      {
        type: "panoramic",
        label: "全景片",
        category: "radiograph",
        url: "data:image/png;base64,PHOTO_PANO",
      },
    ];
    const count = 3 + (hash % 4); // 3..6, 由 patientId 派生
    const day = String(10 + (hash % 18)).padStart(2, "0");
    const data = templates.slice(0, count).map((tpl, i) => ({
      id: `PHOTO-${pid}-${i + 1}`,
      patientId: pid,
      ...tpl,
      takenAt: `2026-06-${day}T10:0${i % 6}:00Z`,
    }));
    return HttpResponse.json({
      success: true,
      data,
      meta: { total: data.length, patientId: pid },
    });
  }),
];

// ============= Day 4: 管理 + 远程 (18 端点) =============
const dentalManagementModule = [
  http.get(`${DENTAL_API}/patients`, async ({ request }) => {
    await delay(50);
    const url = new URL(request.url);
    void url;
    // [G005 dental-demo-fill] 真实患者池 (20 名, P100001-P100020), 与 charts/studies/treatments 关联
    const data = MOCK_DENTAL_PATIENTS.map((p) => ({
      id: p.id,
      name: p.name,
      gender: p.gender,
      age: p.age,
      phone: p.phone,
      dentist: p.dentist,
      tags: p.tags,
    }));
    return HttpResponse.json({
      success: true,
      data,
      meta: { total: data.length },
    });
  }),
  // [G005 W1-A] 医生列表 (DentalSchedulePage 在用)
  http.get(`${DENTAL_API}/dentists`, async () => {
    await delay(30);
    return HttpResponse.json({
      success: true,
      data: [
        { id: "doc-1", name: "周大夫", specialty: "种植" },
        { id: "doc-2", name: "李大夫", specialty: "正畸" },
        { id: "doc-3", name: "王大夫", specialty: "牙体牙髓" },
        { id: "doc-4", name: "赵大夫", specialty: "牙周" },
      ],
    });
  }),
  http.get(`${DENTAL_API}/patients/:id`, async ({ params }) => {
    await delay(30);
    // [G005 dental-demo-fill] 真实患者档案 fallback 占位
    const p = MOCK_DENTAL_PATIENTS.find((x) => x.id === params.id);
    if (p) return HttpResponse.json({ success: true, data: p });
    return HttpResponse.json({
      success: true,
      data: { id: params.id, name: "患者姓名", age: 35, phone: "13800000000" },
    });
  }),
  http.post(`${DENTAL_API}/patients`, async ({ request }) => {
    await delay(50);
    const body = (await request.json()) as Record<string, unknown>;
    return HttpResponse.json(
      { success: true, data: { id: `P${Date.now()}`, ...body } },
      { status: 201 },
    );
  }),
  http.put(`${DENTAL_API}/patients/:id`, async ({ params, request }) => {
    await delay(40);
    const body = (await request.json()) as Record<string, unknown>;
    return HttpResponse.json({
      success: true,
      data: { id: params.id, ...body },
    });
  }),

  http.get(`${DENTAL_API}/inventory`, async () => {
    await delay(30);
    return HttpResponse.json({ success: true, data: DENTAL_INVENTORY });
  }),

  // [v3.0.6.16-6] 库存项增改删 (前端「删除」此前只改本地 state + 弹绿勾)
  http.post(`${DENTAL_API}/inventory`, async ({ request }) => {
    await delay(40);
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const item = {
      id: `inv-${Date.now()}`,
      stock: 0,
      unit: "个",
      minStock: 0,
      ...body,
    };
    DENTAL_INVENTORY.unshift(item as (typeof DENTAL_INVENTORY)[number]);
    return HttpResponse.json({ success: true, data: item }, { status: 201 });
  }),
  http.put(`${DENTAL_API}/inventory/:id`, async ({ params, request }) => {
    await delay(40);
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const idx = DENTAL_INVENTORY.findIndex((i) => i.id === params.id);
    if (idx < 0)
      return HttpResponse.json(
        {
          success: false,
          error: { code: "NOT_FOUND", message: `库存项 ${params.id} 不存在` },
        },
        { status: 404 },
      );
    DENTAL_INVENTORY[idx] = {
      ...DENTAL_INVENTORY[idx],
      ...body,
      id: String(params.id),
    } as (typeof DENTAL_INVENTORY)[number];
    return HttpResponse.json({ success: true, data: DENTAL_INVENTORY[idx] });
  }),
  http.delete(`${DENTAL_API}/inventory/:id`, async ({ params }) => {
    await delay(40);
    const idx = DENTAL_INVENTORY.findIndex((i) => i.id === params.id);
    if (idx < 0)
      return HttpResponse.json(
        {
          success: false,
          error: { code: "NOT_FOUND", message: `库存项 ${params.id} 不存在` },
        },
        { status: 404 },
      );
    DENTAL_INVENTORY.splice(idx, 1);
    return HttpResponse.json({
      success: true,
      data: { id: params.id, deleted: true },
    });
  }),

  http.get(`${DENTAL_API}/stats`, async () => {
    await delay(40);
    return HttpResponse.json({
      success: true,
      data: {
        todayPatients: 12,
        thisWeek: 58,
        avgPerDay: 10,
        revenueToday: 18500,
        topTreatments: {
          Restorative: 25,
          Endodontic: 15,
          Extraction: 10,
          Implant: 5,
        },
      },
    });
  }),
  // [W3-2] 远程口腔会诊 (DentalTelePage): 内存数据源 + 真实 CRUD
  http.get(`${DENTAL_API}/tele/sessions`, async () => {
    await delay(40);
    return HttpResponse.json({
      success: true,
      data: teleSessions,
      meta: { total: teleSessions.length },
    });
  }),
  http.post(`${DENTAL_API}/tele/sessions`, async ({ request }) => {
    await delay(120);
    const body = (await request.json()) as Partial<TeleSession>;
    const now = new Date().toISOString();
    const session = {
      id: `TEL-${Date.now()}`,
      title: body.title || "口腔远程会诊",
      patientId: body.patientId || "P100001",
      patientName: body.patientName || "张伟",
      expert: body.expert || "王专?(种植)",
      reason: body.reason || "",
      status: body.status || "waiting",
      hostDoctor: body.hostDoctor || "当前医生",
      participants: body.participants || [],
      createdAt: now,
    };
    teleSessions.unshift(session);
    return HttpResponse.json({ success: true, data: session }, { status: 201 });
  }),
  http.delete(`${DENTAL_API}/tele/sessions/:id`, async ({ params }) => {
    await delay(50);
    const idx = teleSessions.findIndex((s) => s.id === params.id);
    if (idx < 0)
      return HttpResponse.json(
        { success: false, error: { code: "NOT_FOUND" } },
        { status: 404 },
      );
    teleSessions.splice(idx, 1);
    return new HttpResponse(null, { status: 204 });
  }),
  // [G005 8C] 加入远程会诊 (记录参与者 + in_progress)
  http.post(
    `${DENTAL_API}/tele/sessions/:id/join`,
    async ({ params, request }) => {
      await delay(80);
      const session = teleSessions.find((s) => s.id === params.id);
      if (!session)
        return HttpResponse.json(
          {
            success: false,
            error: { code: "NOT_FOUND", message: `会诊 ${params.id} 不存在` },
          },
          { status: 404 },
        );
      const body = (await request.json().catch(() => ({}))) as {
        name?: string;
        role?: string;
      };
      session.status = "in_progress";
      session.participants = [
        ...(session.participants ?? []),
        {
          userId: "A001",
          name: body.name ?? "当前医生",
          role: body.role ?? "participant",
          joinedAt: new Date().toISOString(),
        },
      ];
      return HttpResponse.json({ success: true, data: session });
    },
  ),
  http.post(
    `${DENTAL_API}/tele-sessions/:id/join`,
    async ({ params, request }) => {
      await delay(80);
      const session = teleSessions.find((s) => s.id === params.id);
      if (!session)
        return HttpResponse.json(
          {
            success: false,
            error: { code: "NOT_FOUND", message: `会诊 ${params.id} 不存在` },
          },
          { status: 404 },
        );
      const body = (await request.json().catch(() => ({}))) as {
        name?: string;
        role?: string;
      };
      session.status = "in_progress";
      session.participants = [
        ...(session.participants ?? []),
        {
          userId: "A001",
          name: body.name ?? "当前医生",
          role: body.role ?? "participant",
          joinedAt: new Date().toISOString(),
        },
      ];
      return HttpResponse.json({ success: true, data: session });
    },
  ),
  // [G005 8C] 照片分享 (内部 token/URL) + 分享内容读取
  http.post(`${DENTAL_API}/photos/:id/share`, async ({ params }) => {
    await delay(60);
    const token = `dent${Date.now().toString(36)}`;
    return HttpResponse.json({
      success: true,
      data: {
        photoId: params.id,
        patientId: "P100001",
        token,
        url: `/api/v1/dental/photos/shared/${token}`,
        sharedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 7 * 86400000).toISOString(),
        sharedBy: "A001",
      },
    });
  }),
  http.get(`${DENTAL_API}/photos/shared/:token`, async ({ params }) => {
    await delay(40);
    return HttpResponse.json({
      success: true,
      data: {
        id: "PH-001",
        patientId: "P100001",
        category: "intraoral",
        label: "分享照片",
        url: "",
        takenAt: new Date().toISOString(),
        sharedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 7 * 86400000).toISOString(),
        token: params.token,
      },
    });
  }),

  // [W3-2] 跨科室转诊 (DentalRadFusionPages): 内存数据源 + 真实 CRUD
  http.get(`${DENTAL_API}/referrals`, async () => {
    await delay(50);
    return HttpResponse.json({
      success: true,
      data: dentalReferrals,
      meta: { total: dentalReferrals.length },
    });
  }),
  http.post(`${DENTAL_API}/referrals`, async ({ request }) => {
    await delay(100);
    const body = (await request.json()) as Partial<DentalReferral>;
    const item = {
      id: `REF-${Date.now()}`,
      patientId: body.patientId || "P100001",
      patient: body.patient || "张伟",
      source: body.source || "口腔科",
      target: body.target || "放射科",
      reason: body.reason || "种植术前 CBCT 检查",
      doctor: body.doctor || "当前医生",
      status: "pending",
      createdAt: new Date().toISOString(),
    };
    dentalReferrals.unshift(item);
    return HttpResponse.json({ success: true, data: item }, { status: 201 });
  }),
  http.post(`${DENTAL_API}/referrals/:id/accept`, async ({ params }) => {
    await delay(80);
    const item = dentalReferrals.find((r) => r.id === params.id);
    if (!item)
      return HttpResponse.json(
        { success: false, error: { code: "NOT_FOUND" } },
        { status: 404 },
      );
    item.status = "accepted";
    item.acceptedAt = new Date().toISOString();
    return HttpResponse.json({ success: true, data: item });
  }),
  // [G005-P1] 转诊详情 (DentalRadFusionPages): GET /dental/referrals/:id (此前 0 handler)
  http.get(`${DENTAL_API}/referrals/:id`, async ({ params }) => {
    await delay(40);
    const id = String(params.id ?? "").trim();
    const item = id
      ? dentalReferrals.find((r) => r.id === id)
      : dentalReferrals[0];
    if (!item)
      return HttpResponse.json(
        { success: false, error: { code: "NOT_FOUND" } },
        { status: 404 },
      );
    return HttpResponse.json({ success: true, data: item });
  }),
  // [G005-P1] 转诊撤销 (DentalRadFusionPages handleRevoke 调用 DELETE /dental/referrals/:id)
  http.delete(`${DENTAL_API}/referrals/:id`, async ({ params }) => {
    await delay(50);
    const idx = dentalReferrals.findIndex((r) => r.id === params.id);
    if (idx < 0)
      return HttpResponse.json(
        { success: false, error: { code: "NOT_FOUND" } },
        { status: 404 },
      );
    dentalReferrals.splice(idx, 1);
    return new HttpResponse(null, { status: 204 });
  }),
];

// [W3-2] 口腔模块内存数据源 (跨页面共享, 页面刷新前持久)
export const dentalReferrals: DentalReferral[] = [
  {
    id: "REF-001",
    patientId: "P100001",
    patient: "张伟",
    source: "口腔科",
    target: "放射科",
    reason: "36 位种植术前 CBCT 三维评估",
    doctor: "王强",
    status: "pending",
    createdAt: "2026-07-02T09:20:00.000Z",
  },
  {
    id: "REF-002",
    patientId: "P100002",
    patient: "李娜",
    source: "口腔科",
    target: "放射科",
    reason: "16 位根管治疗后 CBCT 复查",
    doctor: "王强",
    status: "accepted",
    createdAt: "2026-07-01T14:10:00.000Z",
    acceptedAt: "2026-07-01T15:00:00.000Z",
  },
  {
    id: "REF-003",
    patientId: "P100003",
    patient: "王芳",
    source: "正畸科",
    target: "放射科",
    reason: "正畸-正颌联合治疗头影测量",
    doctor: "刘敏",
    status: "accepted",
    createdAt: "2026-06-28T10:00:00.000Z",
    acceptedAt: "2026-06-28T10:40:00.000Z",
  },
  {
    id: "REF-004",
    patientId: "P100004",
    patient: "赵雪",
    source: "口腔科",
    target: "口腔外科",
    reason: "38 阻生智齿拔除术前评估",
    doctor: "王强",
    status: "completed",
    createdAt: "2026-06-20T08:30:00.000Z",
    acceptedAt: "2026-06-20T09:00:00.000Z",
  },
];

export const teleSessions: TeleSession[] = [
  {
    id: "TEL-001",
    title: "种植复杂病例会诊",
    patientId: "P100001",
    patientName: "张伟",
    expert: "王专?(种植)",
    reason: "36 位骨量不足,需评估骨增量方案",
    status: "in_progress",
    hostDoctor: "刘敏",
    createdAt: "2026-07-02T10:00:00.000Z",
  },
  {
    id: "TEL-002",
    title: "正畸边界病例讨论",
    patientId: "P100003",
    patientName: "王芳",
    expert: "李专?(正畸)",
    reason: "下颌前突手术指征评估",
    status: "waiting",
    hostDoctor: "刘敏",
    createdAt: "2026-07-01T16:30:00.000Z",
  },
  {
    id: "TEL-003",
    title: "牙周-修复联合会诊",
    patientId: "P100005",
    patientName: "刘阳",
    expert: "王专?(种植)",
    reason: "重度牙周炎修复方案",
    status: "completed",
    hostDoctor: "王强",
    createdAt: "2026-06-25T09:00:00.000Z",
  },
];

// 合并所有模块
export const dentalHandlers = [
  ...dentalImagingModule,
  ...dentalChartAiModule,
  ...dentalTreatmentModule,
  ...dentalCadModule, // [v3.0.6.8-87] Phase 1: 修复 CAD/CAM
  ...dentalImplant3dModule, // [v3.0.6.8-88] Phase 1: 种植 3D 规划
  ...dentalGuideModule, // [v3.0.6.8-89] Phase 1: 导板+上部+种植体库
  ...dentalCephModule, // [v3.0.6.8-90] Phase 2: 头影测量分析
  ...dentalAlignerModule, // [v3.0.6.8-92] Phase 2: 隐形矫治
  ...dentalVolumeModule, // [v3.0.6.8-93] Phase 3: CBCT体渲染+CurveMPR
  ...dentalEmrModule, // [v3.0.6.8-94] Phase 4: 360° 患者视图
  ...dentalBillingModule, // [v3.0.6.8-95] Phase 4: 收费/划价/医保
  ...dentalSchedModule, // [v3.0.6.8-96] Phase 4: 排班+PSR
  ...dentalAiEnhanceModule, // [v3.0.6.8-97] Phase 5: AI增强
  ...dentalManagementModule,
];
export default dentalHandlers;

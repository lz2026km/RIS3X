// [v3.0.6.8-53] PR 口腔: 口腔 API client (Day 1: 24 个方法)
// 对标: 3Shape / Sirona / Planmeca / Carestream
import { api } from "./client";
import type { ApiResponse } from "./types";

// 后端 NestJS 路由前缀: @Controller('dental') + globalPrefix 'api' = /api/dental
// API_BASE(client.ts) 已提供 /api/v1(mock) 或 http://host/api(real)
// 所以此处只需写 /dental
const DENTAL_API = "/dental";

export interface DentalStudy {
  id: string;
  patientId: string;
  patientName: string;
  modality: "CBCT" | "Panoramic" | "Periapical" | "Scan" | "Bitewing";
  region: string;
  scanType?: "Upper" | "Lower" | "Bite" | "Pre-Ortho" | "Implant";
  acquisitionDate: string;
  deviceModel: string;
  fieldOfView: string;
  voxelSize: number;
  radiationDose?: number;
  fileSize: number;
  imageCount: number;
  quality: "Diagnostic" | "Acceptable" | "Suboptimal" | "Reject";
  indications: string;
  referringDentist: string;
  status: "acquired" | "reviewed" | "reported" | "archived";
  thumbnail: string;
  dicomPath: string;
  segments?: Array<{
    id: string;
    type: string;
    label: string;
    volume: number;
    color: string;
  }>;
  measurements?: Array<{
    id: string;
    type: string;
    label: string;
    value: number;
    unit: string;
  }>;
  aiAnalysis?: {
    cariesDetected: number;
    boneLossLevel: string;
    periapicalLesions: number;
    confidence: number;
    modelVersion: string;
  };
  notes: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

// ===== 口腔业务实体 (与页面本地类型对齐) =====

/** 口腔治疗记录 (对齐 pages/dental/DentalShared.DentalTreatment) */
export interface DentalTreatmentRow {
  id: string;
  patientName?: string;
  patientId?: string;
  toothNo?: number;
  toothSurface?: string;
  diagnosis?: string;
  plan?: string;
  cost?: number;
  status?: string;
  createdAt?: string;
  type?: string;
  date?: string;
  description?: string;
  dentist?: string;
  patientPaid?: number;
}

/** 正畸病例 (对齐 DentalOrthoPage.OrthoPlan) */
export interface OrthoPlanRow {
  id: string;
  patientName?: string;
  diagnosis?: string;
  plan?: string;
  cost?: number;
  status?: string;
  toothNo?: number;
}

/** 患者照片 (对齐 DentalPhotoPage.Photo) */
export interface DentalPhotoRow {
  id: string;
  type: string;
  label: string;
  url: string;
  takenAt: string;
  category: "intraoral" | "extraoral" | "radiograph" | "model" | "other";
  patientId?: string;
}

/** AI 发现记录 (对齐 DentalAIPage.AiFindingRecord) */
export interface AiFindingRow {
  id: string;
  patientName?: string;
  type?: string;
  toothNo?: string;
  finding?: string;
  confidence?: number;
  status?: string;
  createdAt?: string;
}

/** 工作台统计 (对齐 DentalDashboardPage.DentalStats) */
export interface DentalStatsRow {
  todayPatients?: number;
  thisWeek?: number;
  avgPerDay?: number;
  revenueToday?: number;
  topTreatments?: Record<string, number>;
  examCount?: number;
  deviceCount?: number;
}

/** 预约记录 */
export interface DentalAppointmentRow {
  id: string;
  patientId?: string;
  patientName?: string;
  status?: string;
  date?: string;
  time?: string;
  type?: string;
  description?: string;
  dentist?: string;
  chair?: string;
  doctorName?: string;
  [key: string]: unknown;
}

/** 患者 360° 视图概况 */
export interface DentalPatientOverview {
  id?: string;
  name: string;
  gender?: string;
  age?: number;
  phone?: string;
  insuranceType?: string;
  occupation?: string;
  address?: string;
  allergies?: string[];
  systemicDisease?: string[];
  tags?: string[];
  firstVisit?: string;
  dentist?: string;
  totalVisits?: number;
  totalSpent?: number;
  summary?: { unpaid?: number; appointments?: number };
}

/** 患者费用单行 */
export interface DentalBillingRecord {
  id: string;
  date?: string;
  items?: Array<{
    code?: string;
    name?: string;
    qty?: number;
    unitPrice?: number;
  }>;
  total?: number;
  insurance?: number;
  selfPay?: number;
  status?: string;
}

/** 处方行 */
export interface DentalPrescriptionRow {
  id: string;
  drug?: string;
  dosage?: string;
  date?: string;
  dentist?: string;
  note?: string;
}

/** 知情同意书行 */
export interface DentalConsentRow {
  id: string;
  type?: string;
  signed?: boolean;
  date?: string;
  signedBy?: string;
  witness?: string;
}

/** 复诊提醒行 */
export interface DentalRecallRow {
  id: string;
  type?: string;
  description?: string;
  date?: string;
  method?: string;
  sent?: boolean;
}

/** 患者列表行 */
export interface DentalPatientRow {
  id: string;
  patientId: string;
  name?: string;
  patientName?: string;
}

/** 收费发票 */
export interface DentalInvoiceRow {
  id?: string;
  invoiceNumber?: string;
  [key: string]: unknown;
}

/** 医保核验结果 */
export interface DentalInsuranceResult {
  insuranceCover: number;
  selfPay: number;
  [key: string]: unknown;
}

/** 头影测量标定点 */
export type DentalCephLandmarks = Record<string, { x: number; y: number }>;

/** 种植规划校验结果 */
export interface DentalPlanValidation {
  valid: boolean;
  decisions?: Array<{
    severity?: string;
    action?: string;
    [key: string]: unknown;
  }>;
}

/** 种植体登记行 */
export interface DentalImplantRow {
  id?: string;
  toothNumber?: number;
  toothNo?: number;
  implantBrand?: string;
  implantModel?: string;
  diameter?: number;
  length?: number;
  status?: string;
}

/** 神经距离分析 */
export interface DentalNerveDistance {
  distances?: Array<{ region?: string; distance?: number }>;
  closestNerve?: { safe?: boolean; distance?: number };
}

/** 骨密度 ROI */
export interface DentalBoneDensity {
  overallQuality?: string;
  averageHU?: number;
  measurements?: Array<{ region?: string; hu?: number }>;
}

/** 导板导出结果 */
export interface DentalGuideExport {
  url?: string;
  format?: string;
  size?: number;
  estimatedPrintTime?: string;
}

/** 兼容旧版调用方对响应顶层字段的读取 (历史契约) */
export interface DentalGuideExportResponse
  extends ApiResponse<DentalGuideExport>, DentalGuideExport {}

export interface DentalBoneDensityResponse
  extends ApiResponse<DentalBoneDensity>, DentalBoneDensity {}

/** 兼容旧版调用方对响应顶层字段的读取 (历史契约) */
export interface DentalNerveDistanceResponse
  extends ApiResponse<DentalNerveDistance>, DentalNerveDistance {}

/** 神经标记结果 */
export interface DentalNerveMarkResult {
  markedPoints?: Array<{ x: number; y: number; z?: number; label?: string }>;
}

export const dentalApi = {
  // 影像 CRUD (5 端点)
  listStudies: (params?: {
    modality?: string;
    patientId?: string;
    pageSize?: number;
  }) =>
    api.get<DentalStudy[]>(
      `${DENTAL_API}/studies?${new URLSearchParams((params as Record<string, string>) ?? {}).toString()}`,
    ),
  getStudy: (id: string) => api.get<DentalStudy>(`${DENTAL_API}/studies/${id}`),
  createStudy: (data: Partial<DentalStudy>) =>
    api.post<DentalStudy>(`${DENTAL_API}/studies`, data),
  updateStudy: (id: string, data: Partial<DentalStudy>) =>
    api.put<DentalStudy>(`${DENTAL_API}/studies/${id}`, data),
  deleteStudy: (id: string) => api.delete(`${DENTAL_API}/studies/${id}`),

  // 影像路径 (1)
  /** @deprecated v3.0.6.11-100 unused — 无页面引用，仅供 API 兼容保留 */
  getDicomPaths: (id: string) =>
    api.get<{
      series: Array<{ path: string; modality: string; instanceCount: number }>;
    }>(`${DENTAL_API}/studies/${id}/dicom-paths`),

  // 分割 (2)
  /** @deprecated v3.0.6.11-100 unused — 无页面引用，仅供 API 兼容保留 */
  getSegments: (id: string) =>
    api.get<{ segments: unknown[] }>(`${DENTAL_API}/studies/${id}/segments`),
  /** @deprecated v3.0.6.11-100 unused — 无页面引用，仅供 API 兼容保留 */
  triggerSegment: (id: string, data: { model?: string }) =>
    api.post<unknown>(`${DENTAL_API}/studies/${id}/segment`, data),

  // MPR (1)
  /** @deprecated v3.0.6.11-100 unused — 无页面引用，仅供 API 兼容保留 */
  getMpr: (id: string) =>
    api.get<{ axes: string[]; sliceCount: number; resolution: string }>(
      `${DENTAL_API}/studies/${id}/mpr`,
    ),

  // 3D 模型 (1)
  /** @deprecated v3.0.6.11-100 unused — 无页面引用，仅供 API 兼容保留 */
  get3dModel: (id: string) =>
    api.get<{ modelUrl: string; format: string; triangleCount: number }>(
      `${DENTAL_API}/studies/${id}/3d-model`,
    ),

  // CBCT 专项 (4 端点)
  listCbct: () => api.get<DentalStudy[]>(`${DENTAL_API}/cbct/list`),
  /** @deprecated v3.0.6.11-100 unused — 无页面引用，仅供 API 兼容保留 */
  getNerveCanal: (id: string) =>
    api.get<unknown>(`${DENTAL_API}/cbct/${id}/nerve-canal`),
  /** @deprecated v3.0.6.11-100 unused — 无页面引用，仅供 API 兼容保留 */
  getBoneDensity: (id: string) =>
    api.get<unknown>(`${DENTAL_API}/cbct/${id}/bone-density`),
  /** @deprecated v3.0.6.11-100 unused — 无页面引用，仅供 API 兼容保留 */
  getCbctMeasure: (id: string) =>
    api.get<unknown>(`${DENTAL_API}/cbct/${id}/measure`),

  // 全景片 (2 端点)
  listPanoramic: () => api.get<DentalStudy[]>(`${DENTAL_API}/panoramic/list`),
  getPanoramic: (id: string) =>
    api.get<DentalStudy>(`${DENTAL_API}/panoramic/${id}`),

  // 根尖片 (2 端点)
  listPeriapical: () => api.get<DentalStudy[]>(`${DENTAL_API}/periapical/list`),
  getPeriapical: (id: string) =>
    api.get<DentalStudy>(`${DENTAL_API}/periapical/${id}`),

  // 口扫 (4 端点)
  listScan: () => api.get<DentalStudy[]>(`${DENTAL_API}/scan/list`),
  getScanModel: (id: string) =>
    api.get<{ modelUrl: string; format: string }>(
      `${DENTAL_API}/scan/${id}/model`,
    ),
  /** @deprecated v3.0.6.11-100 unused — 无页面引用，仅供 API 兼容保留 */
  compareScan: (id: string) =>
    api.get<unknown>(`${DENTAL_API}/scan/${id}/compare`),
  /** @deprecated v3.0.6.11-100 unused — 无页面引用，仅供 API 兼容保留 */
  alignScan: (id: string, targetScanId: string) =>
    api.post<{ aligned: boolean }>(`${DENTAL_API}/scan/${id}/align`, {
      targetScanId,
    }),

  // 咬合翼片 (1)
  listBitewing: () => api.get<DentalStudy[]>(`${DENTAL_API}/bitewing/list`),

  // 影像对比 (1)
  compareStudies: (idA: string, idB: string) =>
    api.get<unknown>(`${DENTAL_API}/compare/${idA}/${idB}`),

  // 龋齿 on-image (1) — 后端真实端点 /dental/ai/caries-detection (无 /ai/caries-onimage)
  /** @deprecated v3.0.6.11-100 unused — 无页面引用，仅供 API 兼容保留 */
  detectCariesOnImage: (data: { imageBase64?: string; toothArea?: string }) =>
    api.post<{
      detections: Array<{
        toothNo: string;
        surface: string;
        bbox: number[];
        confidence: number;
        severity: string;
      }>;
      analysisTimeMs?: number;
      model: string;
      method: string;
    }>(`${DENTAL_API}/ai/caries-detection`, data),

  // [v3.0.6.8-87] Phase 1: 修复 CAD/CAM (15 方法)
  getCadMaterials: () => api.get<unknown[]>(`${DENTAL_API}/cad/materials`),
  getCadShades: () => api.get<unknown>(`${DENTAL_API}/cad/shades`),
  getCadMillingUnits: () =>
    api.get<unknown[]>(`${DENTAL_API}/cad/milling-units`),
  createCadDesign: (data: unknown) =>
    api.post<unknown>(`${DENTAL_API}/cad/design`, data),
  getCadDesign: (id: string) =>
    api.get<unknown>(`${DENTAL_API}/cad/design/${id}`),
  listCadDesigns: (patientId?: string) =>
    api.get<unknown[]>(
      `${DENTAL_API}/cad/designs${patientId ? "?patientId=" + patientId : ""}`,
    ),
  saveMarginLine: (id: string, marginLine: number[][]) =>
    api.put<unknown>(`${DENTAL_API}/cad/design/${id}/margin-line`, {
      marginLine,
    }),
  saveAnatomy: (id: string, data: unknown) =>
    api.put<unknown>(`${DENTAL_API}/cad/design/${id}/anatomy`, data),
  previewCadDesign: (id: string) =>
    api.post<unknown>(`${DENTAL_API}/cad/design/${id}/preview`),
  exportCadStl: (id: string) =>
    api.post<unknown>(`${DENTAL_API}/cad/design/${id}/export-stl`),
  updateCadStatus: (id: string, status: string) =>
    api.put<unknown>(`${DENTAL_API}/cad/design/${id}/status`, { status }),
  submitMill: (id: string, millingUnit: string) =>
    api.post<unknown>(`${DENTAL_API}/cad/design/${id}/submit-mill`, {
      millingUnit,
    }),
  /** @deprecated v3.0.6.11-100 unused — 无页面引用，仅供 API 兼容保留 */
  getMillingStatus: (id: string) =>
    api.get<unknown>(`${DENTAL_API}/cad/milling-status/${id}`),
  getCadTemplates: () => api.get<unknown[]>(`${DENTAL_API}/cad/templates`),

  // [v3.0.6.8-88] Phase 1: 种植 3D 规划 (12 方法)
  getImplantBrands: () =>
    api.get<unknown[]>(`${DENTAL_API}/implant/inventory/brands`),
  getImplantModels: (brandId?: string, toothNo?: number) => {
    let q = "";
    if (brandId) q += "?brandId=" + brandId;
    if (toothNo) q += (q ? "&" : "?") + "toothNo=" + toothNo;
    return api.get<unknown[]>(`${DENTAL_API}/implant/inventory/models${q}`);
  },
  createImplantPlan3d: (data: unknown) =>
    api.post<unknown>(`${DENTAL_API}/implant/plan-3d`, data),
  // [G005 W3-B] 种植 3D 规划详情 (GET /dental/implant/plan-3d/:id, DentalImplant3DPage 详情刷新)
  getImplantPlan3d: (id: string) =>
    api.get<unknown>(`${DENTAL_API}/implant/plan-3d/${id}`),
  listImplantPlans3d: () => api.get<unknown[]>(`${DENTAL_API}/implant/plan-3d`),
  updateImplantPlacement: (id: string, placement: unknown) =>
    api.put<unknown>(
      `${DENTAL_API}/implant/plan-3d/${id}/placement`,
      placement,
    ),
  updateImplantModel: (id: string, brand: string, model: string) =>
    api.put<unknown>(`${DENTAL_API}/implant/plan-3d/${id}/implant`, {
      brand,
      model,
    }),
  getImplantNerveDistance: (id: string) =>
    api.get<DentalNerveDistance>(
      `${DENTAL_API}/implant/plan-3d/${id}/nerve-distance`,
    ) as Promise<DentalNerveDistanceResponse>,
  getImplantBoneDensityRoi: (id: string) =>
    api.post<DentalBoneDensity>(
      `${DENTAL_API}/implant/plan-3d/${id}/bone-density-roi`,
      {},
    ) as Promise<DentalBoneDensityResponse>,
  markImplantNerve: (id: string, points: unknown[]) =>
    api.post<DentalNerveMarkResult>(
      `${DENTAL_API}/implant/plan-3d/${id}/nerve-mark`,
      {
        points,
      },
    ),
  validateImplantPlan: (id: string) =>
    api.post<DentalPlanValidation>(
      `${DENTAL_API}/implant/plan-3d/${id}/validate`,
    ),
  approveImplantPlan: (id: string) =>
    api.post<unknown>(`${DENTAL_API}/implant/plan-3d/${id}/approve`),

  // [v3.0.6.8-89] Phase 1: 导板 + 上部 + 种植体库 (8 方法)
  getGuideSleeves: (brand?: string) =>
    api.get<unknown[]>(
      `${DENTAL_API}/implant/inventory/sleeves${brand ? "?brand=" + brand : ""}`,
    ),
  /** @deprecated v3.0.6.11-100 unused — 无页面引用，仅供 API 兼容保留 */
  getAbutments: (brand?: string) =>
    api.get<unknown[]>(
      `${DENTAL_API}/implant/abutments${brand ? "?brand=" + brand : ""}`,
    ),
  getGuideMaterials: () => api.get<unknown[]>(`${DENTAL_API}/guide/materials`),
  listSurgicalGuides: () => api.get<unknown[]>(`${DENTAL_API}/guide/list`),
  createSurgicalGuide: (data: unknown) =>
    api.post<unknown>(`${DENTAL_API}/guide`, data),
  // [v3.0.6.11-92 Wave2A P1] 导板套筒配置: PUT /dental/guide/:id/sleeve (sleeveType/diameter/height/angle, 后端+MSW 均已支持)
  updateGuideSleeve: (
    id: string,
    data: {
      sleeveType?: string;
      diameter?: number;
      height?: number;
      angle?: number;
    },
  ) => api.put<unknown>(`${DENTAL_API}/guide/${id}/sleeve`, data),
  exportSurgicalGuide: (id: string) =>
    api.post<DentalGuideExport>(
      `${DENTAL_API}/guide/${id}/export`,
    ) as Promise<DentalGuideExportResponse>,
  /** @deprecated v3.0.6.11-100 unused — 无页面引用，仅供 API 兼容保留 */
  checkImplantPrices: (brand: string, models: string[]) =>
    api.get<unknown[]>(
      `${DENTAL_API}/implant/inventory/price-check?brand=${brand}&models=${models.join(",")}`,
    ),

  // ===== [v3.0.6.11-20] 后端真实端点 18 个对齐 =====
  // AI 发现 (2) + [W3-C] 复核/确认端点
  listAiFindings: () => api.get<AiFindingRow[]>(`${DENTAL_API}/ai-findings`),
  createAiFinding: (data: unknown) =>
    api.post<AiFindingRow>(`${DENTAL_API}/ai-findings`, data),
  updateAiFinding: (
    id: string,
    data: {
      status: "confirmed" | "rejected" | "pending";
      reviewedBy?: string;
      reviewedAt?: string;
      note?: string;
    },
  ) => api.patch<AiFindingRow>(`${DENTAL_API}/ai-findings/${id}`, data),

  // 种植体 CRUD (3)
  listImplants: () => api.get<DentalImplantRow[]>(`${DENTAL_API}/implants`),
  // [G005 W3-B] 种植体登记 (POST /dental/implants, DentalImplant3DPage 登记)
  createImplant: (data: unknown) =>
    api.post<DentalImplantRow>(`${DENTAL_API}/implants`, data),
  updateImplant: (id: string, data: unknown) =>
    api.put<DentalImplantRow>(`${DENTAL_API}/implants/${id}`, data),

  // 预约 CRUD (3)
  listAppointments: () =>
    api.get<DentalAppointmentRow[]>(`${DENTAL_API}/appointments`),
  // [G005 W3-B] 预约登记 (POST /dental/appointments, DentalEmrPage 新建预约)
  createAppointment: (data: unknown) =>
    api.post<DentalAppointmentRow>(`${DENTAL_API}/appointments`, data),
  // [G005 W3-B] 预约改期/更新 (PUT /dental/appointments/:id, DentalEmrPage 改期)
  updateAppointment: (id: string, data: unknown) =>
    api.put<DentalAppointmentRow>(`${DENTAL_API}/appointments/${id}`, data),

  // 发票 CRUD (2)
  listInvoices: () => api.get<unknown[]>(`${DENTAL_API}/invoices`),
  createInvoice: (data: unknown) =>
    api.post<DentalInvoiceRow[]>(`${DENTAL_API}/invoices`, data),
  // [G005 Wave1A P0] 收费/划价/医保 (DentalBillingPage, 后端 /dental/billing/* 真实实现)
  getFeeCatalog: () => api.get<unknown[]>(`${DENTAL_API}/billing/fee-catalog`),
  getPaymentMethods: () =>
    api.get<unknown[]>(`${DENTAL_API}/billing/payment-methods`),
  listBillingInvoices: (patientId?: string) =>
    api.get<unknown[]>(
      `${DENTAL_API}/billing/invoices${patientId ? "?patientId=" + encodeURIComponent(patientId) : ""}`,
    ),
  createBillingInvoice: (data: unknown) =>
    api.post<DentalInvoiceRow[]>(`${DENTAL_API}/billing/invoices`, data),
  payBillingInvoice: (
    id: string,
    data: {
      paymentMethod: string;
      transactionId?: string;
      outTradeNo?: string;
    },
  ) =>
    api.post<unknown>(
      `${DENTAL_API}/billing/invoices/${encodeURIComponent(id)}/pay`,
      data,
    ),
  verifyInsurance: (data: {
    patientId?: string;
    insuranceType?: string;
    feeTotal?: number;
  }) =>
    api.post<DentalInsuranceResult>(
      `${DENTAL_API}/billing/insurance-verify`,
      data,
    ),

  // 库存 CRUD (3)
  listInventory: () => api.get<unknown[]>(`${DENTAL_API}/inventory`),
  addInventoryItem: (data: unknown) =>
    api.post<unknown>(`${DENTAL_API}/inventory`, data),
  updateInventoryItem: (id: string, data: unknown) =>
    api.put<unknown>(`${DENTAL_API}/inventory/${id}`, data),
  // [v3.0.6.16-6] 删除库存项 (此前 DentalInventoryPage 只改本地 state)
  deleteInventoryItem: (id: string) =>
    api.delete<unknown>(`${DENTAL_API}/inventory/${encodeURIComponent(id)}`),

  // [v3.0.6.11-54] Phase 2: 治疗计划 (dentalHandlers 已有端点)
  // [v3.0.6.11-88 Round10] 参数扩展: type(专科过滤, MSW 支持) + page(分页)
  listTreatments: (params?: {
    status?: string;
    patientId?: string;
    pageSize?: number;
    type?: string;
    page?: number;
  }) =>
    api.get<DentalTreatmentRow[]>(
      `${DENTAL_API}/treatments?${new URLSearchParams((params as Record<string, string>) ?? {}).toString()}`,
    ),
  // [G005 W3-B] 治疗详情 (GET /dental/treatments/:id, DentalTreatmentPage 详情)
  getTreatment: (id: string) =>
    api.get<DentalTreatmentRow>(`${DENTAL_API}/treatments/${id}`),
  createTreatment: (data: unknown) =>
    api.post<DentalTreatmentRow>(`${DENTAL_API}/treatments`, data),
  updateTreatment: (id: string, data: unknown) =>
    api.put<DentalTreatmentRow>(`${DENTAL_API}/treatments/${id}`, data),
  // [v3.0.6.16-6] 删除治疗记录 (此前 5 个口腔页只删本地 state + 弹绿勾)
  deleteTreatment: (id: string) =>
    api.delete<DentalTreatmentRow>(`${DENTAL_API}/treatments/${id}`),
  startTreatment: (id: string) =>
    api.post<DentalTreatmentRow>(`${DENTAL_API}/treatments/${id}/start`, {}),
  completeTreatment: (id: string) =>
    api.post<DentalTreatmentRow>(`${DENTAL_API}/treatments/${id}/complete`, {}),
  listTreatmentTypes: () =>
    api.get<unknown[]>(`${DENTAL_API}/treatments/types`),

  // [v3.0.6.11-54] Phase 2: 工作台统计
  getStats: () => api.get<DentalStatsRow>(`${DENTAL_API}/stats`),
  getTodayAppointments: () =>
    api.get<DentalAppointmentRow[]>(`${DENTAL_API}/appointments?date=today`),

  // [v3.0.6.11-60] Batch 3: 口腔 AI 检测 (dentalHandlers 已支持端点)
  detectCaries: (data: { imageBase64?: string; modality?: string }) =>
    api.post<{
      detections: Array<{
        toothNo: string;
        surface: string;
        confidence: number;
        severity: string;
        bbox: number[];
      }>;
      model: string;
      method: string;
    }>(`${DENTAL_API}/ai/caries-detection`, data),
  gradePeriapical: (data: { imageBase64?: string }) =>
    api.post<{
      periapicalIndex: number;
      rcpScore: number;
      lesions: unknown[];
      confidence: number;
    }>(`${DENTAL_API}/ai/periapical-grading`, data),
  measureBoneLoss: (data: { imageBase64?: string }) =>
    api.post<{
      boneLoss: { maxilla: number; mandible: number; unit: string };
      furcationInvolvements: string[];
      confidence: number;
    }>(`${DENTAL_API}/ai/bone-loss`, data),
  detectRootCanal: (data: { imageBase64?: string }) =>
    api.post<{
      canals: Array<{
        toothNo: string;
        canalCount: number;
        filled: number;
        missed: string | null;
        difficulty: string;
      }>;
    }>(`${DENTAL_API}/ai/root-canal-detection`, data),
  screenOralCavity: (data: { imageBase64?: string }) =>
    api.post<{
      findings: Array<{
        location: string;
        type: string;
        probability: number;
        risk: string;
      }>;
    }>(`${DENTAL_API}/ai/oral-cavity-screening`, data),

  // [W3-2] 跨科室转诊 (DentalRadFusionPages / CrossSpecialtyReferralPage)
  listReferrals: () => api.get<unknown[]>(`${DENTAL_API}/referrals`),
  createReferral: (data: unknown) =>
    api.post<unknown>(`${DENTAL_API}/referrals`, data),
  acceptReferral: (id: string) =>
    api.post<unknown>(`${DENTAL_API}/referrals/${id}/accept`, {}),
  // [v3.0.6.16-7] 撤销/删除转诊 (此前页面裸 fetch 到不存在的端点)
  deleteReferral: (id: string) =>
    api.delete<unknown>(`${DENTAL_API}/referrals/${encodeURIComponent(id)}`),
  // [v3.0.6.16-7] 患者照片 (此前页面裸 fetch 到不存在的端点)
  listPatientPhotos: (patientId: string) =>
    api.get<DentalPhotoRow[]>(
      `${DENTAL_API}/patient/${encodeURIComponent(patientId)}/photos`,
    ),
  addPatientPhoto: (
    patientId: string,
    data: { category?: string; label?: string; url?: string; takenAt?: string },
  ) =>
    api.post<DentalPhotoRow>(
      `${DENTAL_API}/patient/${encodeURIComponent(patientId)}/photos`,
      data,
    ),

  // [W3-2] 远程口腔会诊 (DentalTelePage)
  listTeleSessions: () => api.get<unknown[]>(`${DENTAL_API}/tele/sessions`),
  createTeleSession: (data: unknown) =>
    api.post<unknown>(`${DENTAL_API}/tele/sessions`, data),
  endTeleSession: (id: string) =>
    api.delete<unknown>(`${DENTAL_API}/tele/sessions/${id}`),
  // [G005 8C] 加入会诊 (记录参与者 + in_progress)
  joinTeleSession: (id: string, data?: { name?: string; role?: string }) =>
    api.post<unknown>(
      `${DENTAL_API}/tele/sessions/${encodeURIComponent(id)}/join`,
      data ?? {},
    ),

  // [G005 8C] 照片分享 (内部 token/URL) + 分享内容读取
  sharePhoto: (id: string, data?: { expiresInHours?: number }) =>
    api.post<unknown>(
      `${DENTAL_API}/photos/${encodeURIComponent(id)}/share`,
      data ?? {},
    ),
  getSharedPhoto: (token: string) =>
    api.get<unknown>(
      `${DENTAL_API}/photos/shared/${encodeURIComponent(token)}`,
    ),

  // [G005 W1-A] 牙椅排班 / 患者 / 医生 (DentalSchedulePage 在用, 对齐 dentalHandlers)
  getScheduleChairs: () => api.get<unknown[]>(`${DENTAL_API}/schedule/chairs`),
  getScheduleAppointments: (date?: string) =>
    api.get<DentalAppointmentRow[]>(
      `${DENTAL_API}/schedule/appointments${date ? "?date=" + date : ""}`,
    ),
  // [v3.0.6.11-88 Round10] 排班新建预约 (POST /dental/schedule/appointments, DentalSchedulePage 在用)
  createScheduleAppointment: (data: unknown) =>
    api.post<DentalAppointmentRow>(`${DENTAL_API}/schedule/appointments`, data),
  // [G005 W3-A] 排班端点补齐: 单条预约 / 状态流转 (后端 /dental/schedule/appointments/:id、/:id/status)
  // [G005 W3-B] 排班单条预约详情 (GET /dental/schedule/appointments/:id, DentalSchedulePage 详情)
  getScheduleAppointment: (id: string) =>
    api.get<DentalAppointmentRow>(`${DENTAL_API}/schedule/appointments/${id}`),
  updateScheduleAppointmentStatus: (id: string, status: string) =>
    api.post<DentalAppointmentRow>(
      `${DENTAL_API}/schedule/appointments/${id}/status`,
      {
        status,
      },
    ),
  getScheduleStats: () => api.get<unknown>(`${DENTAL_API}/schedule/stats`),
  listPatients: () =>
    api.get<DentalPatientRow[] & { 0: DentalPatientRow }>(
      `${DENTAL_API}/patients`,
    ),
  listDentists: () => api.get<unknown[]>(`${DENTAL_API}/dentists`),

  // [G005 W3-A] 牙位图 + PSR 牙周记录 (后端 /dental/chart/:patientId、/dental/chart/:patientId/psr)
  getDentalChart: (patientId: string) =>
    api.get<unknown>(`${DENTAL_API}/chart/${patientId}`),
  listPsrRecords: (patientId: string) =>
    api.get<unknown[]>(`${DENTAL_API}/chart/${patientId}/psr`),
  savePsrRecord: (patientId: string, data: unknown) =>
    api.post<unknown>(`${DENTAL_API}/chart/${patientId}/psr`, data),

  // ===== [G005 Wave1B] 正畸 ortho (DentalOrthoPage / DentalAlignerPage, 后端 /dental/ortho/*) =====
  listOrthoPlans: () => api.get<OrthoPlanRow[]>(`${DENTAL_API}/ortho/plans`),
  // [G005 W3-B] 新建正畸病例 (POST /dental/ortho/plans, DentalOrthoPage 新建)
  createOrthoPlan: (data: unknown) =>
    api.post<OrthoPlanRow>(`${DENTAL_API}/ortho/plans`, data),
  // [G005 W3-B] 正畸病例详情 (GET /dental/ortho/plans/:id, DentalOrthoPage 详情)
  getOrthoPlan: (id: string) =>
    api.get<OrthoPlanRow>(
      `${DENTAL_API}/ortho/plans/${encodeURIComponent(id)}`,
    ),
  analyzeDentalArch: (data?: unknown) =>
    api.post<unknown>(`${DENTAL_API}/ortho/arch-analysis`, data ?? {}),
  // [G005 W3-B] 隐形矫治方案 CRUD (DentalAlignerPage: 新建/详情/阶段生成/进度更新)
  listAlignerPlans: () =>
    api.get<unknown[]>(`${DENTAL_API}/ortho/aligner-plans`),
  createAlignerPlan: (data: unknown) =>
    api.post<unknown>(`${DENTAL_API}/ortho/aligner-plans`, data),
  getAlignerPlan: (id: string) =>
    api.get<unknown>(
      `${DENTAL_API}/ortho/aligner-plans/${encodeURIComponent(id)}`,
    ),
  getAlignerStages: (id: string) =>
    api.get<unknown[]>(
      `${DENTAL_API}/ortho/aligner-plans/${encodeURIComponent(id)}/stages`,
    ),
  generateAlignerStages: (id: string) =>
    api.post<unknown>(
      `${DENTAL_API}/ortho/aligner-plans/${encodeURIComponent(id)}/stages`,
    ),
  getAlignerProgress: (id: string) =>
    api.get<unknown>(
      `${DENTAL_API}/ortho/aligner-plans/${encodeURIComponent(id)}/progress`,
    ),
  updateAlignerProgress: (id: string, data: unknown) =>
    api.post<unknown>(
      `${DENTAL_API}/ortho/aligner-plans/${encodeURIComponent(id)}/progress`,
      data,
    ),
  approveAlignerPlan: (id: string) =>
    api.post<unknown>(
      `${DENTAL_API}/ortho/aligner-plans/${encodeURIComponent(id)}/approve`,
      {},
    ),
  orderAlignerLab: (id: string, data: unknown) =>
    api.post<unknown>(
      `${DENTAL_API}/ortho/aligner-plans/${encodeURIComponent(id)}/order-lab`,
      data,
    ),

  // ===== [G005 Wave1B] 头影测量 ceph (DentalCephPage, 后端 /dental/ceph/*) =====
  listCephStudies: (params?: { patientId?: string }) =>
    api.get<unknown[]>(
      `${DENTAL_API}/ceph/studies${params?.patientId ? "?patientId=" + encodeURIComponent(params.patientId) : ""}`,
    ),
  // [G005 W3-B] 头影检查详情 (GET /dental/ceph/studies/:id, DentalCephPage 详情刷新)
  getCephStudy: (id: string) =>
    api.get<unknown>(`${DENTAL_API}/ceph/studies/${encodeURIComponent(id)}`),
  // [G005 W3-B] 新建头影检查 (POST /dental/ceph/studies, DentalCephPage 新建)
  createCephStudy: (data: unknown) =>
    api.post<unknown>(`${DENTAL_API}/ceph/studies`, data),
  getCephAnalysisTypes: () =>
    api.get<unknown[]>(`${DENTAL_API}/ceph/analysis-types`),
  getCephLandmarks: (studyId?: string) =>
    api.get<DentalCephLandmarks>(
      `${DENTAL_API}/ceph/${studyId ? encodeURIComponent(studyId) + "/landmarks" : "landmarks"}`,
    ),
  saveCephLandmarks: (
    studyId: string,
    landmarks: Record<string, { x: number; y: number }>,
  ) =>
    api.put<unknown>(
      `${DENTAL_API}/ceph/${encodeURIComponent(studyId)}/landmarks`,
      { landmarks },
    ),
  getCephAnalysis: (studyId: string) =>
    api.get<unknown>(
      `${DENTAL_API}/ceph/${encodeURIComponent(studyId)}/analysis`,
    ),
  runCephAnalysis: (studyId: string, type: string) =>
    api.post<unknown>(
      `${DENTAL_API}/ceph/${encodeURIComponent(studyId)}/analysis`,
      { type },
    ),

  // ===== [G005 Wave1B] CBCT 体绘制 (DentalVolumeViewerPage, 后端 /dental/volume/*) =====
  listVolumeStudies: () => api.get<unknown[]>(`${DENTAL_API}/volume/studies`),
  // [G005 W3-B] CBCT 体数据详情 (GET /dental/volume/studies/:id, DentalVolumeViewerPage 详情刷新)
  getVolumeStudy: (id: string) =>
    api.get<Record<string, unknown>>(
      `${DENTAL_API}/volume/studies/${encodeURIComponent(id)}`,
    ),
  listVolumePresets: () => api.get<unknown[]>(`${DENTAL_API}/volume/presets`),
  applyVolumePreset: (id: string) =>
    api.post<unknown>(
      `${DENTAL_API}/volume/presets/${encodeURIComponent(id)}/apply`,
      {},
    ),
  // [G005 W3-B] 牙弓曲线路径 (GET /dental/volume/studies/:id/curve-path, DentalVolumeViewerPage 曲断参数)
  getVolumeCurvePath: (id: string) =>
    api.get<unknown>(
      `${DENTAL_API}/volume/studies/${encodeURIComponent(id)}/curve-path`,
    ),

  // [v3.0.6.11-96 Wave2A P0] 患者 360° 视图 7 端点 (DentalEmrPage 在用, 后端 /dental/patients/:id/overview*)
  getPatientOverview: (patientId: string) =>
    api.get<DentalPatientOverview>(
      `${DENTAL_API}/patients/${encodeURIComponent(patientId)}/overview`,
    ),
  getPatientTreatments: (patientId: string) =>
    api.get<DentalTreatmentRow[]>(
      `${DENTAL_API}/patients/${encodeURIComponent(patientId)}/overview/treatments`,
    ),
  getPatientAppointments: (patientId: string) =>
    api.get<DentalAppointmentRow[]>(
      `${DENTAL_API}/patients/${encodeURIComponent(patientId)}/overview/appointments`,
    ),
  getPatientBilling: (patientId: string) =>
    api.get<DentalBillingRecord[]>(
      `${DENTAL_API}/patients/${encodeURIComponent(patientId)}/overview/billing`,
    ),
  getPatientPrescriptions: (patientId: string) =>
    api.get<DentalPrescriptionRow[]>(
      `${DENTAL_API}/patients/${encodeURIComponent(patientId)}/overview/prescriptions`,
    ),
  getPatientConsents: (patientId: string) =>
    api.get<DentalConsentRow[]>(
      `${DENTAL_API}/patients/${encodeURIComponent(patientId)}/overview/consents`,
    ),
  getPatientRecalls: (patientId: string) =>
    api.get<DentalRecallRow[]>(
      `${DENTAL_API}/patients/${encodeURIComponent(patientId)}/overview/recalls`,
    ),
};

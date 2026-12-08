import { api, API_BASE } from "./client";
import { getToken } from "../../utils/auth";
import { fusionApi as canonicalFusionApi } from "./fusionApi";

// ══════════════════════════════════════════════════════════════════════════
// DICOMweb (QIDO-RS / WADO-RS / STOW-RS)
// ══════════════════════════════════════════════════════════════════════════

export interface DicomWebStudy {
  studyInstanceUID: string;
  studyID: string;
  studyDate: string;
  studyTime?: string;
  studyDescription: string;
  patientID: string;
  patientName: string;
  patientSex?: "M" | "F" | "O";
  patientBirthDate?: string;
  accessionNumber: string;
  modalitiesInStudy: string[];
  numberOfStudyRelatedSeries: number;
  numberOfStudyRelatedInstances: number;
  referringPhysicianName?: string;
}

export interface DicomWebSeries {
  seriesInstanceUID: string;
  seriesNumber: number;
  modality: string;
  seriesDescription: string;
  bodyPartExamined?: string;
  sliceThickness?: number;
  numberOfSeriesRelatedInstances: number;
  studyInstanceUID: string;
}

export interface DicomWebInstance {
  sopInstanceUID: string;
  sopClassUID: string;
  instanceNumber: number;
  seriesInstanceUID: string;
  studyInstanceUID: string;
  numberOfFrames?: number;
}

export interface DicomWebCapabilities {
  qidors: boolean;
  wadors: boolean;
  stowrs: boolean;
  upsrs?: boolean;
  version: string;
}

export interface StoreInstancePayload {
  studyInstanceUid: string;
  seriesInstanceUid: string;
  sopInstanceUid: string;
  modality: string;
  sopClassUid: string;
  patientId?: string;
  sizeBytes: number;
  storagePath: string;
}

export interface DicomWebStudySearchParams {
  PatientID?: string;
  Modality?: string;
  StudyInstanceUID?: string;
  limit?: number;
  offset?: number;
}

// ══════════════════════════════════════════════════════════════════════════
// [G005 v3.0.6.11-91 Wave 4A (PACS P0-2)] 影像预取 (工作列表 prefetch)
// ══════════════════════════════════════════════════════════════════════════

export type PrefetchStudyStatus = "queued" | "cached";

export interface PrefetchResult {
  queued: number;
  cached: number;
}

export interface PrefetchStatus {
  total: number;
  cached: number;
  pending: number;
  failed: number;
  studies: Array<{
    studyUid: string;
    status: PrefetchStudyStatus;
    source: "seed" | "queue";
    error?: string;
    instances?: number;
    updatedAt?: string;
  }>;
}

export const dicomWebApi = {
  capabilities: () => api.get<DicomWebCapabilities>("/dicom-web/capabilities"),

  searchStudies: (params?: DicomWebStudySearchParams) => {
    const qs = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined) qs.set(k, String(v));
      });
    }
    return api.get<DicomWebStudy[]>(`/dicom-web/studies?${qs.toString()}`);
  },

  searchSeries: (studyInstanceUid: string) =>
    api.get<DicomWebSeries[]>(
      `/dicom-web/studies/${encodeURIComponent(studyInstanceUid)}/series`,
    ),

  searchInstances: (studyInstanceUid: string, seriesInstanceUid?: string) => {
    const qs = seriesInstanceUid
      ? `?series=${encodeURIComponent(seriesInstanceUid)}`
      : "";
    return api.get<DicomWebInstance[]>(
      `/dicom-web/studies/${encodeURIComponent(studyInstanceUid)}/instances${qs}`,
    );
  },

  retrieveInstanceUrl: (study: string, series: string, sop: string) =>
    `/dicom-web/studies/${study}/series/${series}/instances/${sop}`,

  retrieveInstanceBlob: (study: string, series: string, sop: string) =>
    api.getBlob<Blob>(dicomWebApi.retrieveInstanceUrl(study, series, sop)),

  retrieveMetadata: (study: string, series: string, sop: string) =>
    api.get<Record<string, unknown>>(
      `/dicom-web/studies/${study}/series/${series}/instances/${sop}/metadata`,
    ),

  storeInstance: (studyInstanceUid: string, body: StoreInstancePayload) =>
    api.post<{ id: string }>(
      `/dicom-web/studies/${encodeURIComponent(studyInstanceUid)}`,
      body,
    ),

  // ══════════════════════════════════════════════════════════════════════════
  // [G005 v3.0.6.11-91 Wave 4A (PACS P0-2)] 影像预取 (后端模拟预取队列)
  // ══════════════════════════════════════════════════════════════════════════
  prefetch: (studyUids: string[]) =>
    api.post<PrefetchResult>("/dicom-web/prefetch", { studyUids }),

  prefetchStatus: () => api.get<PrefetchStatus>("/dicom-web/prefetch/status"),

  // ══════════════════════════════════════════════════════════════════════════
  // WADO-RS 完整实现
  // [v3.0.6.11-104 Wave 1A] 后端 dicom-web.controller.ts 真实端点仅:
  //   GET  studies / studies/:study/series / studies/:study/instances
  //   GET  studies/:study/series/:series/instances/:sop
  //   GET  studies/:study/series/:series/instances/:sop/metadata
  //   POST studies/:study (STOW)
  // 无 study 级 / series 级 retrieve, 故下列方法仅实例级可对齐。
  // ══════════════════════════════════════════════════════════════════════════

  // MOCK-ONLY: 后端未实现 study 级 WADO-RS retrieve (GET /studies/:uid); 如需请走后端实例级 retrieve
  wadoRsRetrieveStudy: (studyUID: string) =>
    api.get<ArrayBuffer>(`/dicom-web/studies/${encodeURIComponent(studyUID)}`),

  // MOCK-ONLY: 后端未实现 series 级 WADO-RS retrieve (GET /studies/:study/series/:series); 仅 GET /studies/:study/series 列表
  wadoRsRetrieveSeries: (studyUID: string, seriesUID: string) =>
    api.get<ArrayBuffer>(
      `/dicom-web/studies/${encodeURIComponent(studyUID)}/series/${encodeURIComponent(seriesUID)}`,
    ),

  wadoRsRetrieveInstance: (
    studyUID: string,
    seriesUID: string,
    instanceUID: string,
  ) =>
    api.get<ArrayBuffer>(
      `/dicom-web/studies/${encodeURIComponent(studyUID)}/series/${encodeURIComponent(seriesUID)}/instances/${encodeURIComponent(instanceUID)}`,
    ),

  // [v3.0.6.11-104 Wave 1A] 后端无 study 级 metadata (GET /studies/:uid/metadata);
  // 用实例级替代: 先列 study 实例, 再逐个取 .../instances/:sop/metadata 并合并。
  wadoRsMetadata: async (studyUID: string) => {
    const instRes = await dicomWebApi.searchInstances(studyUID);
    const instances = instRes.data ?? [];
    const results = await Promise.all(
      instances.map((i) =>
        dicomWebApi.retrieveMetadata(
          i.studyInstanceUID,
          i.seriesInstanceUID,
          i.sopInstanceUID,
        ),
      ),
    );
    return {
      success: instRes.success,
      data: results.flatMap((r) => (r.data ? [r.data] : [])),
      error: instRes.error,
    };
  },

  // ══════════════════════════════════════════════════════════════════════════
  // STOW-RS (multipart/related)
  // ══════════════════════════════════════════════════════════════════════════
  stowRsStore: async (
    studyUID: string,
    dicomData: Blob | File,
    onProgress?: (percent: number) => void,
  ): Promise<{ id: string }> => {
    const token = getToken();
    const headers: Record<string, string> = {
      Accept: "application/dicom+json",
    };
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const url = `${API_BASE}/dicom-web/studies/${encodeURIComponent(studyUID)}`;
    if (onProgress && typeof XMLHttpRequest !== "undefined") {
      return await new Promise<{ id: string }>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", url);
        Object.entries(headers).forEach(([k, v]) => xhr.setRequestHeader(k, v));
        xhr.upload.onprogress = (e: ProgressEvent) => {
          if (e.lengthComputable)
            onProgress(Math.min(100, Math.round((e.loaded / e.total) * 100)));
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            try {
              resolve(JSON.parse(xhr.responseText));
            } catch {
              resolve({ id: studyUID });
            }
          } else {
            reject(new Error(`STOW-RS failed: ${xhr.status}`));
          }
        };
        xhr.onerror = () => reject(new Error("STOW-RS network error"));
        xhr.send(dicomData);
      });
    }
    const res = await fetch(url, { method: "POST", headers, body: dicomData });
    if (!res.ok) throw new Error(`STOW-RS failed: ${res.status}`);
    return res.json();
  },
};

// ══════════════════════════════════════════════════════════════════════════
// DICOM DIMSE
// ══════════════════════════════════════════════════════════════════════════

export interface CEchoRequest {
  calledAeTitle?: string;
  callingAeTitle?: string;
  affectedSopClassUid?: string;
}

export interface CStoreRequest {
  sopClassUid: string;
  sopInstanceUid: string;
  studyInstanceUid: string;
  seriesInstanceUid: string;
  modality: string;
  patientId?: string;
  patientName?: string;
  studyDate?: string;
  studyDescription?: string;
  seriesNumber?: number;
  instanceNumber?: number;
  transferSyntax?: string;
  pixelData?: string;
  calledAeTitle?: string;
  callingAeTitle?: string;
}

export interface CFindMwlRequest {
  patientName?: string;
  patientId?: string;
  accessionNumber?: string;
  modality?: string;
  scheduledDate?: string;
  scheduledDateFrom?: string;
  scheduledDateTo?: string;
  studyInstanceUid?: string;
  queryRetrieveLevel?: "PATIENT" | "STUDY" | "SERIES" | "IMAGE";
}

export interface CMoveRequest {
  studyInstanceUid?: string;
  seriesInstanceUid?: string;
  sopInstanceUid?: string;
  destinationAe: string;
  destinationHost?: string;
  destinationPort?: number;
  queryRetrieveLevel?: "STUDY" | "SERIES" | "IMAGE";
}

export interface UploadS3Request {
  sopInstanceUid: string;
  bucketName?: string;
  endpoint?: string;
  accessKey?: string;
  secretKey?: string;
  region?: string;
  // [W3-2] 文件元数据 (DimseUploadPage 真实上传)
  fileName?: string;
  fileSize?: number;
  mimeType?: string;
  payloadBase64?: string;
  destination?: string;
}

export interface DimseResponse {
  status: "SUCCESS" | "WARNING" | "FAILURE";
  message?: string;
  data?: unknown;
}

// ══════════════════════════════════════════════════════════════════════════
// [G005 v3.0.6.11-86 Wave 4B (G-03)] DIMSE TLS 配置
// ══════════════════════════════════════════════════════════════════════════

export interface DicomTlsConfig {
  enabled: boolean;
  certificate?: string;
  caCert?: string;
  port?: number;
  verifyPeer?: boolean;
}

export interface NodeTlsStatus {
  id: string;
  tlsEnabled: boolean;
  supported: boolean;
}

// ══════════════════════════════════════════════════════════════════════════
// [G005 v3.0.6.11-86 Wave 4B (G-05)] MPPS 进度
// ══════════════════════════════════════════════════════════════════════════

export interface MppsPerformedStep {
  code?: string;
  description?: string;
  startTime?: string;
  endTime?: string;
}

export interface MppsRecord {
  studyUid: string;
  status: "IN_PROGRESS" | "COMPLETED" | "DISCONTINUED";
  patientName?: string;
  patientId?: string;
  modality?: string;
  startedAt?: string;
  completedAt?: string;
  performedSteps: MppsPerformedStep[];
  updatedAt: string;
  source: "mpps" | "exam";
}

// ══════════════════════════════════════════════════════════════════════════
// [G005 v3.0.6.11-90 Wave 4A (PACS P0-1)] DICOM C-STORE 传输队列
// ══════════════════════════════════════════════════════════════════════════

export interface TransferRecord {
  id: string;
  studyUid: string;
  targetAe: string;
  status: "queued" | "sending" | "paused" | "failed" | "completed" | "canceled";
  progress: number;
  totalInstances: number;
  completedInstances: number;
  priority: "HIGH" | "NORMAL" | "LOW";
  createdAt: string;
  updatedAt: string;
  error?: string;
  source: "queue" | "seed";
  // [v3.0.6.11-96 Wave 2B (D)] C-STORE worklist 联动: 关联检查
  examId?: string;
  accessionNumber?: string;
}

export interface TransferStats {
  total: number;
  queued: number;
  sending: number;
  paused: number;
  failed: number;
  completed: number;
  canceled: number;
  activeCount: number;
  successRate: number;
  avgProgress: number;
}

export interface EnqueueTransferRequest {
  studyUid: string;
  targetAe: string;
  priority?: "HIGH" | "NORMAL" | "LOW";
  // [v3.0.6.11-96 Wave 2B (D)] C-STORE worklist 联动: 可选关联检查
  examId?: string;
  accessionNumber?: string;
}

// [v3.0.6.16-7] Storage Commitment 事务 (AuditLog 持久化; 无对端时如实为 PENDING/UNKNOWN)
export interface StorageCommitmentRecord {
  transactionUid: string;
  studyUids: string[];
  status: "PENDING" | "COMMITTED" | "FAILED" | "UNKNOWN";
  requestedAt: string;
  updatedAt: string;
  remoteAe?: string;
  source: "n-action" | "manual" | "seed";
  failureReason?: string;
  eventReportReceivedAt?: string;
  referencedCount?: number;
}

export interface StorageCommitmentEventRequest {
  transactionUid: string;
  success: boolean;
  referencedSopSequence?: Array<{
    sopClassUid: string;
    sopInstanceUid: string;
  }>;
  failureReason?: string;
  remoteAe?: string;
  rawDataset?: string;
}

export const dicomDimseApi = {
  cEcho: (body: CEchoRequest) =>
    api.post<DimseResponse>("/dicom-dimse/echo", body),

  // [v3.0.6.11-92] W2-B P2: 支持 FormData 文件上传 (multipart, DicomDimsePage C-STORE 迁移)
  // [v3.0.6.11-96 Wave 3A P2] FormData 走 XHR 上传并回调逐帧进度 (0-100)
  cStore: (
    body: CStoreRequest | FormData,
    onProgress?: (percent: number) => void,
  ) =>
    body instanceof FormData
      ? api.uploadWithProgress<DimseResponse>(
          "/dicom-dimse/store",
          body,
          onProgress,
        )
      : api.post<DimseResponse>("/dicom-dimse/store", body),

  cFind: (body: CFindMwlRequest) =>
    api.post<DimseResponse>("/dicom-dimse/find", body),

  cMove: (body: CMoveRequest) =>
    api.post<DimseResponse>("/dicom-dimse/move", body),

  uploadToS3: (body: UploadS3Request) =>
    api.post<DimseResponse>("/dicom-dimse/upload", body),

  // [G005 v3.0.6.11-86 Wave 4B (G-03)] TLS 配置 (全局 + 节点级)
  getTlsConfig: () => api.get<DicomTlsConfig>("/dicom-dimse/tls-config"),

  updateTlsConfig: (body: Partial<DicomTlsConfig>) =>
    api.put<DicomTlsConfig>("/dicom-dimse/tls-config", body),

  getNodeTls: (id: string) =>
    api.get<NodeTlsStatus>(`/dicom-dimse/nodes/${encodeURIComponent(id)}/tls`),

  setNodeTls: (id: string, enabled: boolean) =>
    api.put<NodeTlsStatus>(`/dicom-dimse/nodes/${encodeURIComponent(id)}/tls`, {
      enabled,
    }),

  // [G005 v3.0.6.11-86 Wave 4B (G-05)] MPPS 进度
  sendMpps: (body: {
    studyUid: string;
    status: "IN_PROGRESS" | "COMPLETED" | "DISCONTINUED";
    performedSteps?: MppsPerformedStep[];
  }) => api.post<MppsRecord>("/dicom-dimse/mpps", body),

  listMpps: () => api.get<MppsRecord[]>("/dicom-dimse/mpps"),

  // [G005 v3.0.6.11-90 Wave 4A (PACS P0-1)] DICOM C-STORE 传输队列
  listTransfers: () => api.get<TransferRecord[]>("/dicom-dimse/transfers"),

  enqueueTransfer: (body: EnqueueTransferRequest) =>
    api.post<TransferRecord>("/dicom-dimse/transfers", body),

  getTransferStats: () =>
    api.get<TransferStats>("/dicom-dimse/transfers/stats"),

  // [G005 W4B] 处理到期传输队列 (持久化 + 指数退避重试, POST /dicom-dimse/transfers/process)
  processTransfers: (now?: string) =>
    api.post<{
      processed: number;
      advanced: number;
      retried: number;
      completed: number;
    }>(
      `/dicom-dimse/transfers/process${now ? `?now=${encodeURIComponent(now)}` : ""}`,
    ),

  retryTransfer: (id: string) =>
    api.post<TransferRecord>(
      `/dicom-dimse/transfers/${encodeURIComponent(id)}/retry`,
    ),

  pauseTransfer: (id: string) =>
    api.post<TransferRecord>(
      `/dicom-dimse/transfers/${encodeURIComponent(id)}/pause`,
    ),

  resumeTransfer: (id: string) =>
    api.post<TransferRecord>(
      `/dicom-dimse/transfers/${encodeURIComponent(id)}/resume`,
    ),

  cancelTransfer: (id: string) =>
    api.post<TransferRecord>(
      `/dicom-dimse/transfers/${encodeURIComponent(id)}/cancel`,
    ),

  // [v3.0.6.16-7] Storage Commitment (N-ACTION / N-EVENT-REPORT)
  listStorageCommitments: () =>
    api.get<StorageCommitmentRecord[]>("/dicom-dimse/storage-commitment"),

  requestStorageCommitment: (body: {
    studyUids: string[];
    aeTitle?: string;
    transactionUid?: string;
  }) =>
    api.post<StorageCommitmentRecord>(
      "/dicom-dimse/storage-commitment/request",
      body,
    ),

  reportStorageCommitmentEvent: (body: StorageCommitmentEventRequest) =>
    api.post<StorageCommitmentRecord>(
      "/dicom-dimse/storage-commitment/event-report",
      body,
    ),
};

// ══════════════════════════════════════════════════════════════════════════
// DICOM 4D
// ══════════════════════════════════════════════════════════════════════════
// [G005 v3.0.6.11-101 Wave 1B (G-07)] 4D 真实帧源: 统一委托到专用模块 dicom4dApi
// (含新端点 phase-info / movie, 避免双实现漂移)

export {
  dicom4dApi,
  type Series4D,
  type FrameData4D,
  type PhaseInfo4D,
  type PhaseInfoDetail4D,
  type PhaseDistribution4D,
  type PhaseBin,
  type MovieData4D,
  type EcgPoint4D,
} from "./dicom4dApi";

// ══════════════════════════════════════════════════════════════════════════
// Volume 3D Rendering
// ══════════════════════════════════════════════════════════════════════════
// [W1-C 去重] 此处原有 volumeApi (reconstruct/status/mpr/mip) 与
//   services/api/volumeApi.ts 重复封装同一批 /volume/* 端点, 且全站无任何
//   调用方 (页面统一从 ./volumeApi 导入) — 已移除, 权威实现保留在 volumeApi.ts。

// ══════════════════════════════════════════════════════════════════════════
// PET-CT / Multi-modal Fusion
// ══════════════════════════════════════════════════════════════════════════

export interface FusionSeriesItem {
  modality: string;
  seriesDescription: string;
  instanceCount: number;
}

export interface FusionSeriesResult {
  patientId: string;
  series: FusionSeriesItem[];
}

export interface FusionRegisterResult {
  registrationId: string;
  fixedSeriesUid: string;
  movingSeriesUid: string;
  transformType: string;
  status: string;
  metrics: { dice: number; hd95: number; rmse: number };
  matrix: number[][];
}

export interface FusionRenderResult {
  frameId: string;
  width: number;
  height: number;
  alpha: number;
  plane: string;
  sliceIndex: number;
  pixelDataBase64: string;
  windowWidth: number;
  windowLevel: number;
  fusionWindowWidth: number;
  fusionWindowLevel: number;
}

export const fusionApi = {
  getSeries: (patientId: string) =>
    api.get<FusionSeriesResult>(
      `/fusion/series/${encodeURIComponent(patientId)}`,
    ),

  register: (
    fixedSeriesUid: string,
    movingSeriesUid: string,
    transformType: "rigid" | "affine" | "deformable" = "rigid",
  ) =>
    api.post<FusionRegisterResult>("/fusion/register", {
      fixedSeriesUid,
      movingSeriesUid,
      transformType,
    }),

  render: (params: {
    fixedSeriesUid: string;
    movingSeriesUid: string;
    plane?: "axial" | "coronal" | "sagittal";
    sliceIndex: number;
    alpha?: number;
    windowWidth?: number;
    windowLevel?: number;
    fusionWindowWidth?: number;
    fusionWindowLevel?: number;
  }) => api.post<FusionRenderResult>("/fusion/render", params),

  // [G005 Wave4A G-06] PET-CT SUV 定量 (fusionApi.getSuv 对齐)
  // [W1-C 去重] GET /fusion/suv/:studyId 权威实现在 ./fusionApi; 此处委托。
  getSuv: (studyId: string) => canonicalFusionApi.getSuv(studyId),
};

// ══════════════════════════════════════════════════════════════════════════
// DICOM Structured Report (SR)
// ══════════════════════════════════════════════════════════════════════════

export interface DicomSrTemplate {
  id: string;
  label: string;
  labelEn: string;
  description: string;
  tid: string;
}

export interface DicomSrDocument {
  id: string;
  reportId: string;
  templateId: string;
  tid: string;
  content: string;
  status: string;
  generatedAt: string;
  sopInstanceUID: string;
}

export interface GenerateSrPayload {
  reportId: string;
  templateId: "tid1500" | "tid2000";
  findings?: string;
  impression?: string;
}

export const dicomSrApi = {
  getTemplates: () => api.post<DicomSrTemplate[]>("/dicom-sr/templates", {}),

  // [v3.0.6.16-6] SR 模板 CRUD (此前页面只改本地 state + 弹绿勾)
  createTemplate: (data: Partial<DicomSrTemplate>) =>
    api.post<DicomSrTemplate>("/dicom-sr/templates/create", data),
  updateTemplate: (id: string, data: Partial<DicomSrTemplate>) =>
    api.put<DicomSrTemplate>(
      `/dicom-sr/templates/${encodeURIComponent(id)}`,
      data,
    ),
  deleteTemplate: (id: string) =>
    api.delete<{ id: string; deleted: boolean }>(
      `/dicom-sr/templates/${encodeURIComponent(id)}`,
    ),

  generate: (payload: GenerateSrPayload) =>
    api.post<DicomSrDocument>("/dicom-sr/generate", payload),

  // [W1-C 去重] GET /dicom-sr/:id 权威实现为 srReportApi.srDocumentApi.getDocument
  //   (本方法零调用方), 已移除避免重复封装。
};

// [G005 Wave4B] G-01 Encapsulated PDF (DICOM PDF 封装, SOP Class 1.2.840.10008.5.1.4.1.1.104.1)
export interface EncapsulatePdfPayload {
  reportId?: string;
  studyId?: string;
  pdfUrl?: string;
  pdfBase64?: string;
}

export interface EncapsulatedPdf {
  id: string;
  reportId: string;
  sopClassUid: string;
  sopInstanceUid: string;
  studyInstanceUid: string;
  pdfEmbedded: string;
  size: number;
  generatedFrom: "input" | "url" | "report-text";
  generatedAt: string;
}

export const encapsulatedPdfApi = {
  encapsulate: (payload: EncapsulatePdfPayload) =>
    api.post<EncapsulatedPdf>("/dicom-sr/encapsulate-pdf", payload),

  findById: (id: string) =>
    api.get<EncapsulatedPdf>(
      `/dicom-sr/encapsulated/${encodeURIComponent(id)}`,
    ),
};

export interface CrossModalSearchResult {
  id: string;
  patientName: string;
  patientId: string;
  modality: string;
  studyDate: string;
  description: string;
  similarity: number;
  thumbnail?: string;
}

// [G005 Wave1B P1] 路径对齐: /dicom/cross-modal-search* → 真实后端 /cross-modal/* (cross-modal.controller)
// 原 GET /dicom/cross-modal-search 仅有 MSW 支撑; 后端真实端点为 POST /cross-modal/search、POST /cross-modal/similar。
export const crossModalSearchApi = {
  search: (params: { query: string; modality?: string; limit?: number }) =>
    api.post<CrossModalSearchResult[]>("/cross-modal/search", {
      query: params.query,
      ...(params.modality ? { modalities: [params.modality] } : {}),
      limit: params.limit,
    }),

  findSimilar: (id: string, limit?: number) =>
    api.post<CrossModalSearchResult[]>("/cross-modal/similar", {
      imageId: id,
      limit,
    }),
};

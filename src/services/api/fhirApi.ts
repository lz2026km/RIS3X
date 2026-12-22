import { api } from "./client";

export interface FhirPatient {
  id?: string;
  resourceType: "Patient";
  identifier?: { system?: string; value: string }[];
  name?: { use?: string; family: string; given: string[] }[];
  gender?: string;
  birthDate?: string;
  telecom?: { system?: string; value: string }[];
  address?: { line?: string[]; city?: string; district?: string }[];
  photo?: { contentType?: string; data?: string }[];
  generalPractitioner?: { reference?: string; display?: string }[];
  managingOrganization?: { reference?: string; display?: string }[];
  extension?: { url: string; valueString?: string; valueCode?: string }[];
}

// [v3.0.6.35-1] Practitioner = 临床人员 (后端 users 表 / 演示端 DOCTOR_MASTER)
export interface FhirPractitioner {
  id?: string;
  resourceType: "Practitioner";
  active?: boolean;
  identifier?: { system?: string; value: string }[];
  name?: {
    use?: string;
    text?: string;
    family: string;
    given: string[];
  }[];
  gender?: string;
  telecom?: { system?: string; value: string }[];
  qualification?: { code?: { text?: string } }[];
}

export interface FhirObservation {
  id?: string;
  resourceType: "Observation";
  status: string;
  category?: { coding: { system?: string; code: string }[] }[];
  code: {
    coding: { system?: string; code: string; display?: string }[];
    text?: string;
  };
  subject?: { reference?: string };
  effectiveDateTime?: string;
  valueQuantity?: {
    value: number;
    unit?: string;
    system?: string;
    code?: string;
  };
  interpretation?: { coding: { system?: string; code: string }[] }[];
  referenceRange?: { low?: { value: number }; high?: { value: number } }[];
}

export interface FhirDiagnosticReport {
  id?: string;
  resourceType: "DiagnosticReport";
  status: string;
  category?: { coding: { system?: string; code: string }[] }[];
  code: {
    coding: { system?: string; code: string; display?: string }[];
    text?: string;
  };
  subject?: { reference?: string };
  effectiveDateTime?: string;
  issued?: string;
  performer?: { reference?: string }[];
  result?: { reference?: string }[];
  presentedForm?: { contentType?: string; data?: string; url?: string }[];
}

export interface FhirImagingStudy {
  id?: string;
  resourceType: "ImagingStudy";
  identifier?: { system?: string; value: string }[];
  status: string;
  subject?: { reference?: string };
  started?: string;
  numberOfSeries?: number;
  numberOfInstances?: number;
  procedureCode?: {
    coding: { system?: string; code: string; display?: string }[];
  }[];
  location?: { reference?: string };
  reasonCode?: {
    coding: { system?: string; code: string; display?: string }[];
  }[];
  series?: {
    uid: string;
    number?: number;
    modality: { coding: { system?: string; code: string }[] };
    description?: string;
    numberOfInstances?: number;
    bodySite?: { coding: { system?: string; code: string }[] };
  }[];
}

export interface FhirSubscription {
  id?: string;
  resourceType: "Subscription";
  status: string;
  end?: string;
  reason: string;
  criteria: string;
  channel: {
    type: "rest-hook" | "websocket" | "email" | "sms" | "message";
    endpoint?: string;
    payload?: string;
    header?: string[];
  };
}

export interface BulkExportParams {
  _outputFormat?: string;
  _since?: string;
  _type?: string;
}

export interface BulkExportJob {
  jobId: string;
  status: "running" | "completed" | "failed";
  output?: { type: string; url: string }[];
  files?: { type: string; url: string }[];
  error?: string;
  transactionTime?: string;
}

export interface SmartConfiguration {
  authorization_endpoint: string;
  token_endpoint: string;
  capabilities: string[];
  response_types_supported?: string[];
  scopes_supported?: string[];
  [key: string]: unknown;
}

export interface FhirSearchResult {
  resourceType: "Bundle";
  type: "searchset";
  total?: number;
  entry?: {
    resource:
      | FhirPatient
      | FhirPractitioner
      | FhirObservation
      | FhirDiagnosticReport
      | FhirImagingStudy;
    search?: { mode?: string };
  }[];
}

/** [v3.0.6.33-1] RFC 6902 JSON Patch 操作 (FHIR PATCH) */
export interface FhirPatchOperation {
  op: "add" | "remove" | "replace" | "move" | "copy" | "test";
  path: string;
  value?: unknown;
  from?: string;
}

export const fhirApi = {
  // ════════════════════════════════════════ Patient ════════════════════════
  readPatient: (id: string) => api.get<FhirPatient>(`/fhir/r4/Patient/${id}`),

  searchPatient: (params?: {
    name?: string;
    identifier?: string;
    birthdate?: string;
    _count?: string;
    page?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined) qs.set(k, v);
      });
    }
    return api.get<FhirSearchResult>(`/fhir/r4/Patient?${qs.toString()}`);
  },

  createPatient: (body: Partial<FhirPatient>) =>
    api.post<FhirPatient>("/fhir/r4/Patient", body),

  updatePatient: (id: string, body: Partial<FhirPatient>) =>
    api.put<FhirPatient>(`/fhir/r4/Patient/${id}`, body),

  // [v3.0.6.33-1] RFC 6902 JSON Patch (PATCH /fhir/r4/Patient/:id)
  patchPatient: (id: string, operations: FhirPatchOperation[]) =>
    api.patch<FhirPatient>(`/fhir/r4/Patient/${id}`, operations),

  deletePatient: (id: string) =>
    api.delete<{ success: boolean }>(`/fhir/r4/Patient/${id}`),

  // [v3.0.6.35-1] FHIR conditional delete: DELETE /fhir/r4/Patient?<search>
  //   命中 1 条删除, 未命中 404, 多条 412, 非法参数 400。
  conditionalDeletePatient: (params?: {
    name?: string;
    identifier?: string;
    birthdate?: string;
    _id?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined) qs.set(k, v);
      });
    }
    return api.delete<{ resourceType: "OperationOutcome" }>(
      `/fhir/r4/Patient?${qs.toString()}`,
    );
  },

  patientEverything: (id: string) =>
    api.get<FhirSearchResult>(`/fhir/r4/Patient/${id}/$everything`),

  // ══════════════════════════════════ Practitioner ═════════════════════════
  // [v3.0.6.35-1] 医生主数据映射 (read / search-type)
  readPractitioner: (id: string) =>
    api.get<FhirPractitioner>(`/fhir/r4/Practitioner/${id}`),

  searchPractitioner: (params?: {
    name?: string;
    identifier?: string;
    _count?: string;
    page?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined) qs.set(k, v);
      });
    }
    return api.get<FhirSearchResult>(`/fhir/r4/Practitioner?${qs.toString()}`);
  },

  // ════════════════════════════════════ Observation ════════════════════════
  readObservation: (id: string) =>
    api.get<FhirObservation>(`/fhir/r4/Observation/${id}`),

  searchObservation: (params?: {
    patient?: string;
    _count?: string;
    page?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined) qs.set(k, v);
      });
    }
    return api.get<FhirSearchResult>(`/fhir/r4/Observation?${qs.toString()}`);
  },

  // ══════════════════════════════════ DiagnosticReport ═════════════════════
  readDiagnosticReport: (id: string) =>
    api.get<FhirDiagnosticReport>(`/fhir/r4/DiagnosticReport/${id}`),

  searchDiagnosticReport: (params?: {
    patient?: string;
    status?: string;
    _count?: string;
    page?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined) qs.set(k, v);
      });
    }
    return api.get<FhirSearchResult>(
      `/fhir/r4/DiagnosticReport?${qs.toString()}`,
    );
  },

  // ══════════════════════════════════ ImagingStudy ═════════════════════════
  readImagingStudy: (id: string) =>
    api.get<FhirImagingStudy>(`/fhir/r4/ImagingStudy/${id}`),

  searchImagingStudy: (params?: {
    patient?: string;
    modality?: string;
    _count?: string;
    page?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined) qs.set(k, v);
      });
    }
    return api.get<FhirSearchResult>(`/fhir/r4/ImagingStudy?${qs.toString()}`);
  },

  // ══════════════════════════════════ Subscription ═════════════════════════
  createSubscription: (body: Partial<FhirSubscription>) =>
    api.post<FhirSubscription>("/fhir/r4/Subscription", body),

  getSubscription: (id: string) =>
    api.get<FhirSubscription>(`/fhir/r4/Subscription/${id}`),

  searchSubscription: () =>
    api.get<FhirSubscription[]>("/fhir/r4/Subscription"),

  deleteSubscription: (id: string) =>
    api.delete<{ success: boolean }>(`/fhir/r4/Subscription/${id}`),

  // ═══════════════════════════════════ Bulk Export ═════════════════════════
  bulkExport: (params?: BulkExportParams) => {
    const qs = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined) qs.set(k, v);
      });
    }
    return api.get<{ jobId: string }>(`/fhir/r4/$export?${qs.toString()}`);
  },

  bulkExportStatus: (jobId: string) =>
    api.get<BulkExportJob>(`/fhir/r4/$export-status/${jobId}`),

  // ═══════════════════════════════════ Smart Auth ══════════════════════════
  // [G005 W2-B] 与 smartAuthApi.getSmartConfiguration/authorize/getToken 端点完全一致,
  // 不冲突: SmartAuthPage (/integration/smart-auth) 已用 smartAuthApi 为主,
  // 此处 smartConfiguration/authorize/token 保留用于 FHIR 资源 API 面一致性/向后兼容。
  smartConfiguration: () =>
    api.get<SmartConfiguration>("/fhir/r4/.well-known/smart-configuration"),

  authorize: (params: {
    client_id: string;
    redirect_uri: string;
    scope: string;
    state: string;
    patient?: string;
    encounter?: string;
    user_id?: string;
  }) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined) qs.set(k, v);
    });
    return api.get<{ redirectUrl: string }>(
      `/fhir/r4/auth/authorize?${qs.toString()}`,
    );
  },

  token: (code: string, clientId: string) =>
    api.post<{
      access_token: string;
      token_type: string;
      expires_in: number;
      scope: string;
    }>("/fhir/r4/auth/token", { code, client_id: clientId }),

  // ═══════════════════════════ Generic resource create ═════════════════════
  // [G005] 通用资源创建 (创建资源弹窗): POST /fhir/r4/{type} — 后端 @Controller('fhir/r4')
  createResource: (type: string, body: Record<string, unknown>) =>
    api.post<Record<string, unknown>>(
      `/fhir/r4/${encodeURIComponent(type)}`,
      body,
    ),
};

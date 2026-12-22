// [G005 P1] /api/v1/fhir/r4 MSW handlers — 与 backend fhir.controller.ts / smart-auth.controller.ts 对齐 (22 端点)
// 页面: /fhir/* (FhirPatientPage / FhirObservationPage / FhirDiagnosticReportPage / FhirImagingStudyPage / FhirSubscriptionPage)
//       /integration/fhir-bulk-export (FhirBulkExportPage)
// [G005 demo-data] 30 例真实演示队列: Patient ← PATIENT_MASTER, examId/reportId ← store.list('exams')
//   (空则回落 EXAM_REPORT_PRE / PATIENT_MASTER); Observation/DiagnosticReport/ImagingStudy
//   subject.reference = Patient/{id} 全部可解析; + 5 条 Subscription (webhook) + $export 任务历史
import { http, HttpResponse, delay } from "msw";
import { list, create, update, remove, clear } from "./store";
import { v4 as uuidv4 } from "uuid";
import {
  PATIENT_MASTER,
  PATIENT_BY_ID,
  DOCTOR_MASTER,
  type PatientMaster,
} from "../../data/master";
import { EXAM_REPORT_PRE } from "../../data/_generators";

// FHIR R4 资源: 只声明本文件读写到的字段, 其余字段保留在宽松索引签名里
interface FhirCoding {
  system?: string;
  code?: string;
  display?: string;
}
interface FhirIdentifier {
  system?: string;
  value?: string;
  use?: string;
  [key: string]: unknown;
}
interface FhirResource {
  id: string;
  resourceType: string;
  identifier?: FhirIdentifier[];
  name?: unknown;
  gender?: string;
  birthDate?: string;
  telecom?: unknown[];
  meta?: { lastUpdated?: string };
  code?: { coding?: FhirCoding[]; text?: string };
  category?: Array<{ coding?: FhirCoding[] }>;
  subject?: { reference?: string; display?: string };
  status?: string;
  series?: Array<{
    modality?: { coding?: FhirCoding[] };
    numberOfInstances?: number;
  }>;
  modality?: { coding?: FhirCoding[] };
  [key: string]: unknown;
}

// store 的集合名字面量联合 (含未内置的 FHIR 动态集合时需断言)
type MockCollection = Parameters<typeof list>[0];

// [v3.0.6.30-1] vitest/jsdom 下相对路径按 localhost:3000 解析, 与测试请求 (5173) 不匹配;
// 与 handlers.ts 的 API_BASE 处理保持一致 (浏览器中仍用相对路径)。
const API =
  typeof process !== "undefined" && process.env["VITEST"]
    ? "http://localhost:5173/api/v1/fhir/r4"
    : "/api/v1/fhir/r4";

let delayTick = 0;
const delayMs = (min = 30, max = 120) =>
  min + ((delayTick++ * 37) % Math.max(1, max - min));

function makeRng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function fnv1a32(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

const COHORT_SIZE = 30;

const toFhirGender = (g: string): string =>
  g === "男" ? "male" : g === "女" ? "female" : "other";

function splitName(name: string): { family: string; given: string[] } {
  const family = name.slice(0, 1);
  const given = name.slice(1);
  return { family, given: given ? [given] : [] };
}

const MODALITY_SNOMED: Record<string, { code: string; display: string }> = {
  CT: { code: "408719007", display: "Computed tomography" },
  MR: { code: "77477000", display: "Magnetic resonance imaging" },
  DR: { code: "30717003", display: "Radiographic examination" },
  US: { code: "333621004", display: "Ultrasonography" },
  MG: { code: "241410002", display: "Mammography" },
  DSA: { code: "77343004", display: "Angiography" },
  "PET-CT": { code: "422035007", display: "PET-CT whole body" },
};

const dicomModality = (modality: string): string =>
  modality === "PET-CT" ? "PT" : modality;

const REPORT_STATUS_MAP: Record<string, string> = {
  draft: "registered",
  submitted: "preliminary",
  reviewed: "final",
  cosigned: "final",
  published: "final",
  已检查: "preliminary",
  报告生成: "preliminary",
  已审核: "final",
  已签发: "final",
  已发布: "final",
  已完成: "final",
};

interface VitalRecipe {
  code: string;
  display: string;
  unit: string;
  ucum: string;
  low: number;
  high: number;
  base: number;
  decimals: number;
  category: "laboratory" | "vital-signs";
}

const VITAL_RECIPES: VitalRecipe[] = [
  {
    code: "8480-6",
    display: "Systolic blood pressure",
    unit: "mmHg",
    ucum: "mm[Hg]",
    low: 90,
    high: 140,
    base: 122,
    decimals: 0,
    category: "vital-signs",
  },
  {
    code: "8867-4",
    display: "Heart rate",
    unit: "beats/min",
    ucum: "/min",
    low: 60,
    high: 100,
    base: 76,
    decimals: 0,
    category: "vital-signs",
  },
  {
    code: "8310-5",
    display: "Body temperature",
    unit: "Cel",
    ucum: "Cel",
    low: 36,
    high: 37.3,
    base: 36.6,
    decimals: 1,
    category: "vital-signs",
  },
  {
    code: "2339-0",
    display: "Glucose [Mass/volume] in Blood",
    unit: "mg/dL",
    ucum: "mg/dL",
    low: 70,
    high: 110,
    base: 93,
    decimals: 0,
    category: "laboratory",
  },
  {
    code: "718-7",
    display: "Hemoglobin [Mass/volume] in Blood",
    unit: "g/dL",
    ucum: "g/dL",
    low: 12,
    high: 16,
    base: 13.8,
    decimals: 1,
    category: "laboratory",
  },
  {
    code: "2160-0",
    display: "Creatinine [Mass/volume] in Serum or Plasma",
    unit: "mg/dL",
    ucum: "mg/dL",
    low: 0.6,
    high: 1.3,
    base: 0.9,
    decimals: 2,
    category: "laboratory",
  },
  {
    code: "29463-7",
    display: "Body weight",
    unit: "kg",
    ucum: "kg",
    low: 45,
    high: 90,
    base: 64,
    decimals: 1,
    category: "vital-signs",
  },
  {
    code: "8302-2",
    display: "Body height",
    unit: "cm",
    ucum: "cm",
    low: 150,
    high: 185,
    base: 168,
    decimals: 0,
    category: "vital-signs",
  },
];

interface SeedExamRef {
  examId: string;
  reportId: string;
  patientId: string;
  patientName: string;
  modality: string;
  bodyPart: string;
  examItem: string;
  examAt: string;
  reportAt: string;
  status: string;
  reportDoctorId: string;
  reviewDoctorId: string | null;
  accessionNumber: string | null;
}

function normalizeSeedExam(row: unknown): SeedExamRef | null {
  if (!row || typeof row !== "object") return null;
  const r = row as Record<string, unknown>;
  const patientId = String(r.patientId ?? "");
  const patient = PATIENT_BY_ID[patientId];
  if (!patient) return null;
  const reportId = String(r.reportId ?? r.id ?? "");
  if (!reportId) return null;
  const modality = String(r.modality ?? "CT");
  return {
    examId: String(r.id ?? reportId),
    reportId,
    patientId,
    patientName: String(r.patientName ?? patient.name),
    modality,
    bodyPart: String(r.bodyPart ?? patient.bodyPart),
    examItem: String(r.examItem ?? r.examItemName ?? patient.examItem),
    examAt: String(r.examAt ?? ""),
    reportAt: String(r.reportAt ?? r.examAt ?? ""),
    status: String(r.status ?? "published"),
    reportDoctorId: String(r.reportDoctorId ?? r.technologistId ?? "D001"),
    reviewDoctorId: r.reviewDoctorId ? String(r.reviewDoctorId) : null,
    accessionNumber: r.accessionNumber ? String(r.accessionNumber) : null,
  };
}

function pickSeedExams(count: number): SeedExamRef[] {
  const out: SeedExamRef[] = [];
  const usedReports = new Set<string>();
  const usedPatients = new Set<string>();
  const push = (row: unknown): void => {
    const n = normalizeSeedExam(row);
    if (!n || usedReports.has(n.reportId) || usedPatients.has(n.patientId))
      return;
    usedReports.add(n.reportId);
    usedPatients.add(n.patientId);
    out.push(n);
  };
  let raw: unknown[] = [];
  try {
    raw = list<unknown>("exams");
  } catch {
    raw = [];
  }
  if (raw.length > 0) {
    const strideCount = Math.min(count, raw.length);
    const step = raw.length / strideCount;
    for (let i = 0; i < strideCount && out.length < count; i++)
      push(raw[Math.floor(i * step)]);
  }
  if (out.length < count) {
    for (const row of EXAM_REPORT_PRE) {
      if (out.length >= count) break;
      push(row);
    }
  }
  if (out.length < count) {
    PATIENT_MASTER.forEach((p, i) => {
      if (out.length >= count) return;
      if (usedPatients.has(p.id)) return;
      usedPatients.add(p.id);
      const seq = String(i + 1).padStart(5, "0");
      out.push({
        examId: `EXAM-FALLBACK-${seq}`,
        reportId: `RPT-FALLBACK-${seq}`,
        patientId: p.id,
        patientName: p.name,
        modality: p.modality,
        bodyPart: p.bodyPart,
        examItem: p.examItem,
        examAt: p.examDate,
        reportAt: p.examDate,
        status: "published",
        reportDoctorId: "D001",
        reviewDoctorId: "D002",
        accessionNumber: `ACC-FALLBACK-${seq}`,
      });
    });
  }
  return out;
}

interface FhirCohort {
  patients: FhirResource[];
  observations: FhirResource[];
  reports: FhirResource[];
  studies: FhirResource[];
}

function buildCohort(): FhirCohort {
  const rng = makeRng(0x46484952);
  const exams = pickSeedExams(COHORT_SIZE);
  const patients: FhirResource[] = [];
  const observations: FhirResource[] = [];
  const reports: FhirResource[] = [];
  const studies: FhirResource[] = [];

  exams.forEach((exam, i) => {
    const fallback: PatientMaster | undefined =
      PATIENT_MASTER[i % PATIENT_MASTER.length];
    const p: PatientMaster = PATIENT_BY_ID[exam.patientId] ?? fallback!;
    const { family, given } = splitName(p.name);
    const ref = `Patient/${p.id}`;

    patients.push({
      resourceType: "Patient",
      id: p.id,
      active: true,
      identifier: [
        {
          use: "usual",
          type: {
            coding: [
              {
                system: "http://terminology.hl7.org/CodeSystem/v2-0203",
                code: "MR",
                display: "Medical record number",
              },
            ],
          },
          system: "http://ris.local/mrn",
          value: p.id,
        },
        {
          use: "official",
          type: {
            coding: [
              {
                system: "http://terminology.hl7.org/CodeSystem/v2-0203",
                code: "SS",
                display: "Social Security Number",
              },
            ],
          },
          system: "urn:oid:1.2.36.146.595.217.0.1",
          value: p.idCard,
        },
      ],
      name: [{ use: "official", family, given }],
      gender: toFhirGender(p.gender),
      birthDate: p.birthDate,
      telecom: p.phone
        ? [{ system: "phone", value: p.phone, use: "mobile" }]
        : [],
      ...(p.deceased ? { deceasedBoolean: true } : {}),
      meta: { lastUpdated: p.registeredAt },
    });

    const recipe = VITAL_RECIPES[i % VITAL_RECIPES.length]!;
    let value = Number(
      (recipe.base * (0.88 + rng() * 0.24)).toFixed(recipe.decimals),
    );
    let interp = "N";
    const roll = rng();
    if (roll < 0.1) {
      value = Number(
        (recipe.high * (1.05 + rng() * 0.15)).toFixed(recipe.decimals),
      );
      interp = "H";
    } else if (roll < 0.18) {
      value = Number(
        (recipe.low * (0.78 + rng() * 0.12)).toFixed(recipe.decimals),
      );
      interp = "L";
    }
    const obsId = `OBS-${exam.reportId}`;
    observations.push({
      resourceType: "Observation",
      id: obsId,
      status: "final",
      category: [
        {
          coding: [
            {
              system:
                "http://terminology.hl7.org/CodeSystem/observation-category",
              code: recipe.category,
              display:
                recipe.category === "laboratory" ? "Laboratory" : "Vital Signs",
            },
          ],
        },
      ],
      code: {
        coding: [
          {
            system: "http://loinc.org",
            code: recipe.code,
            display: recipe.display,
          },
        ],
        text: recipe.display,
      },
      subject: { reference: ref, display: p.name },
      ...(exam.examAt ? { effectiveDateTime: exam.examAt } : {}),
      ...(exam.reportAt ? { issued: exam.reportAt } : {}),
      valueQuantity: {
        value,
        unit: recipe.unit,
        system: "http://unitsofmeasure.org",
        code: recipe.ucum,
      },
      interpretation: [
        {
          coding: [
            {
              system:
                "http://terminology.hl7.org/CodeSystem/v3-ObservationInterpretation",
              code: interp,
              display:
                interp === "N" ? "Normal" : interp === "H" ? "High" : "Low",
            },
          ],
        },
      ],
      referenceRange: [
        {
          low: { value: recipe.low, unit: recipe.unit },
          high: { value: recipe.high, unit: recipe.unit },
          type: { text: "正常参考范围" },
        },
      ],
      performer: [{ reference: `Practitioner/${exam.reportDoctorId}` }],
    });

    const snomed = MODALITY_SNOMED[exam.modality] ?? MODALITY_SNOMED.CT!;
    reports.push({
      resourceType: "DiagnosticReport",
      id: exam.reportId,
      status: REPORT_STATUS_MAP[exam.status] ?? "final",
      category: [
        {
          coding: [
            {
              system: "http://dicom.nema.org/resources/ontology/DCM",
              code: dicomModality(exam.modality),
              display: exam.modality,
            },
          ],
        },
      ],
      code: {
        coding: [
          {
            system: "http://snomed.info/sct",
            code: snomed.code,
            display: snomed.display,
          },
        ],
        text: `${exam.modality} ${exam.bodyPart}`,
      },
      subject: { reference: ref, display: p.name },
      ...(exam.examAt ? { effectiveDateTime: exam.examAt } : {}),
      ...(exam.reportAt ? { issued: exam.reportAt } : {}),
      performer: [{ reference: `Practitioner/${exam.reportDoctorId}` }],
      ...(exam.reviewDoctorId
        ? {
            resultsInterpreter: [
              { reference: `Practitioner/${exam.reviewDoctorId}` },
            ],
          }
        : {}),
      result: [{ reference: `Observation/${obsId}` }],
      imagingStudy: [{ reference: `ImagingStudy/${exam.examId}` }],
    });

    const seriesCount = exam.modality === "PET-CT" ? 2 : 1;
    const series = Array.from({ length: seriesCount }, (_, s) => ({
      uid: `1.2.826.0.1.3680043.8.498.${fnv1a32(`${exam.examId}#${s}`)}.${s + 1}`,
      number: s + 1,
      modality: {
        coding: [
          {
            system: "http://dicom.nema.org/resources/ontology/DCM",
            code: dicomModality(exam.modality),
          },
        ],
      },
      description: `${exam.modality} ${exam.bodyPart}`,
      numberOfInstances: 40 + Math.floor(rng() * 260),
      bodySite: { text: exam.bodyPart },
    }));
    studies.push({
      resourceType: "ImagingStudy",
      id: exam.examId,
      identifier: [
        {
          system: "http://ris.local/accession",
          value: exam.accessionNumber ?? exam.reportId,
        },
        { system: "http://ris.local/report", value: exam.reportId },
      ],
      status: "available",
      subject: { reference: ref, display: p.name },
      ...(exam.examAt ? { started: exam.examAt } : {}),
      numberOfSeries: seriesCount,
      numberOfInstances: series.reduce(
        (sum, ser) => sum + ser.numberOfInstances,
        0,
      ),
      procedureCode: [
        {
          coding: [
            {
              system: "http://snomed.info/sct",
              code: snomed.code,
              display: snomed.display,
            },
          ],
          text: exam.examItem,
        },
      ],
      series,
    });
  });

  return { patients, observations, reports, studies };
}

let cohortSeeded = false;

function seedCollection(key: string, items: FhirResource[]): void {
  try {
    if (list<FhirResource>(key as MockCollection).length === 0) {
      for (const item of items) create(key as MockCollection, { ...item });
    }
  } catch {}
}

function ensureCohortSeeded(): void {
  if (cohortSeeded) return;
  cohortSeeded = true;
  const cohort = buildCohort();
  seedCollection("fhirPatients", cohort.patients);
  seedCollection("fhirObservations", cohort.observations);
  seedCollection("fhirReports", cohort.reports);
  seedCollection("fhirStudies", cohort.studies);
}

// ── Subscription 种子 (5 条: webhook 端点 + 状态配比) ──
const SEED_SUBSCRIPTIONS: FhirResource[] = [
  {
    resourceType: "Subscription",
    id: "SUB-001",
    status: "active",
    reason: "监控新签发报告并推送外部 EMR",
    criteria: "DiagnosticReport?status=final",
    channel: {
      type: "rest-hook",
      endpoint: "https://webhook.example.com/ris/fhir/reports",
      payload: "id-only",
    },
    meta: { lastUpdated: "2026-08-01T08:00:00Z" },
  },
  {
    resourceType: "Subscription",
    id: "SUB-002",
    status: "active",
    reason: "实验室危急值全量资源推送",
    criteria: "Observation?category=laboratory",
    channel: {
      type: "rest-hook",
      endpoint: "https://webhook.example.com/ris/fhir/observations",
      payload: "full-resource",
    },
    meta: { lastUpdated: "2026-08-01T08:05:00Z" },
  },
  {
    resourceType: "Subscription",
    id: "SUB-003",
    status: "inactive",
    reason: "患者主索引变更同步 (停用维护中)",
    criteria: "Patient?identifier=http://ris.local/mrn",
    channel: {
      type: "rest-hook",
      endpoint: "https://webhook.example.com/ris/fhir/patients",
      payload: "id-only",
    },
    meta: { lastUpdated: "2026-07-15T02:00:00Z" },
  },
  {
    resourceType: "Subscription",
    id: "SUB-004",
    status: "error",
    reason: "PACS 影像检查完成通知 (对端 503)",
    criteria: "ImagingStudy?modality=CT",
    channel: {
      type: "rest-hook",
      endpoint: "https://pacs.example.com/fhir/hooks/studies",
      payload: "id-only",
    },
    meta: { lastUpdated: "2026-07-28T11:20:00Z" },
  },
  {
    resourceType: "Subscription",
    id: "SUB-005",
    status: "active",
    reason: "区域平台放射报告上报",
    criteria: "DiagnosticReport?category=RAD",
    channel: {
      type: "rest-hook",
      endpoint: "https://region.example.com/fhir/hooks/reports",
      payload: "full-resource",
    },
    meta: { lastUpdated: "2026-08-02T09:30:00Z" },
  },
];

const SEED_PRACTITIONERS: FhirResource[] = DOCTOR_MASTER.map((d) => {
  const { family, given } = splitName(d.name);
  // doctors 集合里可能带扩展字段 (gender/phone); 没有就不输出, 不编造。
  const row = d as typeof d & { gender?: string; phone?: string };
  return {
    resourceType: "Practitioner",
    id: d.id,
    active: d.active,
    identifier: [
      { system: "http://ris.local/practitioner-id", value: d.id },
      ...(d.certifications ?? []).map((cert) => ({
        system: "urn:ris:ca-certificate",
        value: cert,
      })),
    ],
    name: [{ use: "official", text: d.name, family, given }],
    ...(row.gender
      ? {
          gender:
            row.gender === "男"
              ? "male"
              : row.gender === "女"
                ? "female"
                : "other",
        }
      : {}),
    ...(row.phone ? { telecom: [{ system: "phone", value: row.phone }] } : {}),
    qualification: [{ code: { text: d.title } }],
    meta: { lastUpdated: d.joinedAt },
  };
});

// ── $export 任务历史 (4 条种子: 2 completed / 1 failed / 1 running) ──
interface ExportJobRecord {
  jobId: string;
  status: "running" | "completed" | "failed";
  requestTime: string;
  transactionTime?: string;
  output?: Array<{ type: string; url: string; count: number }>;
  error?: string;
}

const staticExportOutput = (): Array<{
  type: string;
  url: string;
  count: number;
}> => [
  { type: "Patient", url: `${API}/Patient`, count: COHORT_SIZE },
  { type: "Observation", url: `${API}/Observation`, count: COHORT_SIZE },
  {
    type: "DiagnosticReport",
    url: `${API}/DiagnosticReport`,
    count: COHORT_SIZE,
  },
  { type: "ImagingStudy", url: `${API}/ImagingStudy`, count: COHORT_SIZE },
  {
    type: "Subscription",
    url: `${API}/Subscription`,
    count: SEED_SUBSCRIPTIONS.length,
  },
];

const EXPORT_JOBS: ExportJobRecord[] = [
  {
    jobId: "bulk-2026-001",
    status: "completed",
    requestTime: "2026-08-01T10:00:00Z",
    transactionTime: "2026-08-01T10:01:12Z",
    output: staticExportOutput(),
  },
  {
    jobId: "bulk-2026-002",
    status: "completed",
    requestTime: "2026-08-01T14:30:00Z",
    transactionTime: "2026-08-01T14:31:05Z",
    output: staticExportOutput(),
  },
  {
    jobId: "bulk-2026-003",
    status: "failed",
    requestTime: "2026-08-01T18:45:00Z",
    transactionTime: "2026-08-01T18:47:30Z",
    error: "源系统超时 (504), 导出任务终止",
  },
  {
    jobId: "bulk-2026-004",
    status: "running",
    requestTime: "2026-08-02T09:00:00Z",
  },
];
let exportSeq = 5;

function liveExportOutput(): Array<{
  type: string;
  url: string;
  count: number;
}> {
  const countOf = (key: string): number => {
    try {
      return list<FhirResource>(key as MockCollection).length;
    } catch {
      return 0;
    }
  };
  return [
    { type: "Patient", url: `${API}/Patient`, count: countOf("fhirPatients") },
    {
      type: "Observation",
      url: `${API}/Observation`,
      count: countOf("fhirObservations"),
    },
    {
      type: "DiagnosticReport",
      url: `${API}/DiagnosticReport`,
      count: countOf("fhirReports"),
    },
    {
      type: "ImagingStudy",
      url: `${API}/ImagingStudy`,
      count: countOf("fhirStudies"),
    },
    {
      type: "Subscription",
      url: `${API}/Subscription`,
      count: countOf("fhirSubscriptions"),
    },
  ];
}

// [W2-B-3] 兼容 /integration/fhir-server 页面直调 (FhirServerPage 用 raw fetch 调
//   /api/v1/fhir/{Patient|Observation|DiagnosticReport|Practitioner|ImagingStudy|Bundle})
//   后端真实路径为 /fhir/r4/*, 此处为 demo 模式下的无 /r4 前缀兜底。
const API_NO_R4 = "/api/v1/fhir";

function genericResourceItems(type: string): FhirResource[] {
  if (type === "Practitioner") return SEED_PRACTITIONERS;
  if (type === "Bundle") return [];
  ensureCohortSeeded();
  const colMap: Record<string, string> = {
    Patient: "fhirPatients",
    Observation: "fhirObservations",
    DiagnosticReport: "fhirReports",
    ImagingStudy: "fhirStudies",
  };
  const col = colMap[type];
  if (!col) return [];
  try {
    return list<FhirResource>(col as MockCollection);
  } catch {
    return [];
  }
}

const bundle = (entries: FhirResource[]) => ({
  resourceType: "Bundle",
  type: "searchset",
  total: entries.length,
  entry: entries.map((e) => ({
    resource: e,
    fullUrl: `${API}/${e.resourceType}/${e.id}`,
  })),
});

/** [v3.0.6.16-0] 后端 fhir.controller.ts 真实支持的资源类型 (不多报一个) */
// [v3.0.6.35-1] Practitioner 已由后端 User 映射实现 (read / search-type)
const SUPPORTED_TYPES = [
  "Patient",
  "Practitioner",
  "Observation",
  "DiagnosticReport",
  "ImagingStudy",
  "Subscription",
  "Bundle",
];

/** 与后端 fhir-capability.service.ts 同源的演示态 CapabilityStatement (含诚实的能力缺口) */
function capabilityStatement() {
  const resource = [
    {
      type: "Patient",
      interaction: [
        { code: "read" },
        { code: "search-type" },
        { code: "vread" },
        { code: "create" },
        { code: "update" },
        { code: "patch" },
        { code: "delete" },
      ],
      // [v3.0.6.33-1] If-None-Exist 条件创建 / PUT 条件更新已实现
      conditionalCreate: true,
      conditionalUpdate: true,
      // [v3.0.6.35-1] DELETE ?search 已实现, 仅接受单一命中 (多条 412)
      conditionalDelete: "single",
    },
    {
      // [v3.0.6.35-1] Practitioner 演示数据来自 DOCTOR_MASTER, 仅 read / search-type
      type: "Practitioner",
      interaction: [{ code: "read" }, { code: "search-type" }],
    },
    {
      type: "Observation",
      interaction: [
        { code: "read" },
        { code: "search-type" },
        { code: "vread" },
      ],
    },
    {
      type: "DiagnosticReport",
      interaction: [
        { code: "read" },
        { code: "search-type" },
        { code: "vread" },
      ],
    },
    {
      type: "ImagingStudy",
      interaction: [
        { code: "read" },
        { code: "search-type" },
        { code: "vread" },
      ],
    },
    {
      type: "Subscription",
      interaction: [
        { code: "read" },
        { code: "search-type" },
        { code: "vread" },
        { code: "create" },
        { code: "delete" },
      ],
    },
    { type: "Bundle", interaction: [{ code: "read" }] },
  ];
  const interaction = [
    // [v3.0.6.34-1] POST /fhir/r4 同时提供 batch 与 transaction, 据实声明
    { code: "batch" },
    { code: "transaction" },
    ...Array.from(
      new Set(resource.flatMap((r) => r.interaction.map((i) => i.code))),
    ).map((code) => ({ code })),
  ];
  return {
    resourceType: "CapabilityStatement",
    id: "g005-ris-fhir-r4",
    status: "active",
    date: new Date().toISOString(),
    publisher: "G005 Radiology RIS",
    kind: "instance",
    fhirVersion: "4.0.1",
    format: ["application/fhir+json", "json"],
    rest: [
      {
        mode: "server",
        security: {
          cors: true,
          service: [
            {
              coding: [
                {
                  system:
                    "http://terminology.hl7.org/CodeSystem/restful-security-service",
                  code: "SMART on FHIR",
                },
              ],
            },
          ],
        },
        resource,
        interaction,
      },
    ],
    supportedResourceTypes: SUPPORTED_TYPES,
    // [v3.0.6.34-1] transaction 已实现 (演示端为补偿式回滚), 从缺口清单移除;
    // [v3.0.6.35-1] conditional-delete 与 Practitioner 已实现, 缺口清单清空。
    gaps: [],
  };
}

const ensureSeeded = (key: string, seed: FhirResource[]) => {
  try {
    const existing = list<FhirResource>(key as MockCollection);
    if (!existing.length) {
      for (const item of seed) create(key as MockCollection, { ...item });
    }
  } catch {}
};

const urlParams = (request: Request) => new URL(request.url).searchParams;

// ── [v3.0.6.33-1] FHIR conditional create/update + JSON Patch (RFC 6902) ──
// 与后端 backend/src/fhir/fhir-json-patch.ts 同一语义, 供演示态 MSW 使用。
interface JsonPatchEntry {
  op?: unknown;
  path?: unknown;
  value?: unknown;
  from?: unknown;
}

const CONDITIONAL_PARAMS = ["name", "identifier", "birthdate", "_id"];

const operationOutcome = (code: string, diagnostics: string) => ({
  resourceType: "OperationOutcome",
  issue: [{ severity: "error", code, diagnostics }],
});

function validateConditionalParams(sp: URLSearchParams): string | null {
  if ([...sp.keys()].length === 0)
    return "条件查询不能为空 (例如 identifier=xxx)";
  for (const key of sp.keys()) {
    if (!CONDITIONAL_PARAMS.includes(key))
      return `不支持的条件查询参数: ${key}`;
  }
  return null;
}

function matchesPatientQuery(
  patient: FhirResource,
  sp: URLSearchParams,
): boolean {
  const name = sp.get("name")?.toLowerCase();
  if (
    name &&
    !JSON.stringify(patient.name ?? "")
      .toLowerCase()
      .includes(name)
  )
    return false;
  const identifier = sp.get("identifier");
  if (identifier) {
    const sep = identifier.indexOf("|");
    const system = sep >= 0 ? identifier.slice(0, sep) : undefined;
    const value = sep >= 0 ? identifier.slice(sep + 1) : identifier;
    const hit = patient.identifier?.some(
      (i) =>
        (system === undefined || i.system === system) &&
        String(i.value) === value,
    );
    if (!hit) return false;
  }
  const birthdate = sp.get("birthdate");
  if (birthdate && patient.birthDate !== birthdate) return false;
  const byId = sp.get("_id");
  if (byId && patient.id !== byId) return false;
  return true;
}

function cloneJson<T>(value: T): T {
  if (value === undefined) return value;
  return JSON.parse(JSON.stringify(value)) as T;
}

function jsonPointerTokens(pointer: string): string[] {
  if (pointer === "") return [];
  if (!pointer.startsWith("/"))
    throw new Error(`JSON Pointer 必须以 / 开头: ${pointer}`);
  return pointer
    .slice(1)
    .split("/")
    .map((s) => s.replace(/~1/g, "/").replace(/~0/g, "~"));
}

function jsonArrayIndex(
  token: string,
  length: number,
  allowEnd: boolean,
): number {
  if (token === "-") {
    if (allowEnd) return length;
    throw new Error('数组末尾下标 "-" 仅用于 add');
  }
  if (!/^(0|[1-9]\d*)$/.test(token)) throw new Error(`非法数组下标: ${token}`);
  const index = Number(token);
  if (index > (allowEnd ? length : length - 1))
    throw new Error(`数组下标越界: ${index}`);
  return index;
}

function isJsonObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function getJsonAt(document: unknown, tokens: string[]): unknown {
  let node: unknown = document;
  for (const token of tokens) {
    if (Array.isArray(node)) {
      node = node[jsonArrayIndex(token, node.length, false)];
    } else if (isJsonObject(node)) {
      if (!Object.prototype.hasOwnProperty.call(node, token))
        throw new Error(`路径不存在: 缺少 "${token}"`);
      node = node[token];
    } else {
      throw new Error(`路径不存在: 无法在 ${typeof node} 上读取 "${token}"`);
    }
  }
  return node;
}

function addJsonAt(
  document: unknown,
  tokens: string[],
  value: unknown,
): unknown {
  if (tokens.length === 0) return cloneJson(value);
  const parent = getJsonAt(document, tokens.slice(0, -1));
  const key = tokens[tokens.length - 1]!;
  if (Array.isArray(parent)) {
    parent.splice(
      jsonArrayIndex(key, parent.length, true),
      0,
      cloneJson(value),
    );
  } else if (isJsonObject(parent)) {
    parent[key] = cloneJson(value);
  } else {
    throw new Error(`无法在 ${typeof parent} 上添加 "${key}"`);
  }
  return document;
}

function removeJsonAt(
  document: unknown,
  tokens: string[],
): { document: unknown; value: unknown } {
  if (tokens.length === 0) throw new Error("不能删除整个文档");
  const parent = getJsonAt(document, tokens.slice(0, -1));
  const key = tokens[tokens.length - 1]!;
  if (Array.isArray(parent)) {
    const [value] = parent.splice(jsonArrayIndex(key, parent.length, false), 1);
    return { document, value };
  }
  if (isJsonObject(parent)) {
    if (!Object.prototype.hasOwnProperty.call(parent, key))
      throw new Error(`路径不存在: 缺少 "${key}"`);
    const value = parent[key];
    delete parent[key];
    return { document, value };
  }
  throw new Error(`无法在 ${typeof parent} 上删除 "${key}"`);
}

function replaceJsonAt(
  document: unknown,
  tokens: string[],
  value: unknown,
): unknown {
  if (tokens.length === 0) return cloneJson(value);
  const parent = getJsonAt(document, tokens.slice(0, -1));
  const key = tokens[tokens.length - 1]!;
  if (Array.isArray(parent)) {
    parent[jsonArrayIndex(key, parent.length, false)] = cloneJson(value);
  } else if (isJsonObject(parent)) {
    if (!Object.prototype.hasOwnProperty.call(parent, key))
      throw new Error(`路径不存在: 缺少 "${key}"`);
    parent[key] = cloneJson(value);
  } else {
    throw new Error(`无法在 ${typeof parent} 上替换 "${key}"`);
  }
  return document;
}

function jsonDeepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, i) => jsonDeepEqual(v, b[i]));
  }
  if (
    isJsonObject(a) &&
    isJsonObject(b) &&
    !Array.isArray(a) &&
    !Array.isArray(b)
  ) {
    const ka = Object.keys(a);
    const kb = Object.keys(b);
    return (
      ka.length === kb.length &&
      ka.every(
        (k) =>
          Object.prototype.hasOwnProperty.call(b, k) &&
          jsonDeepEqual(a[k], b[k]),
      )
    );
  }
  return false;
}

function applyJsonPatch<T>(target: T, operations: JsonPatchEntry[]): T {
  if (!Array.isArray(operations))
    throw new Error("JSON Patch 必须是操作数组 (RFC 6902)");
  let document: unknown = cloneJson(target);
  operations.forEach((raw, index) => {
    try {
      if (!isJsonObject(raw) || Array.isArray(raw))
        throw new Error("操作必须是 {op,path,...} 对象");
      const op = raw.op;
      const path = raw.path;
      if (typeof op !== "string" || typeof path !== "string")
        throw new Error("操作缺少字符串字段 op/path");
      const tokens = jsonPointerTokens(path);
      switch (op) {
        case "add":
          document = addJsonAt(document, tokens, raw.value);
          break;
        case "remove":
          document = removeJsonAt(document, tokens).document;
          break;
        case "replace":
          document = replaceJsonAt(document, tokens, raw.value);
          break;
        case "move": {
          if (typeof raw.from !== "string") throw new Error("move 缺少 from");
          const removed = removeJsonAt(document, jsonPointerTokens(raw.from));
          document = addJsonAt(removed.document, tokens, removed.value);
          break;
        }
        case "copy": {
          if (typeof raw.from !== "string") throw new Error("copy 缺少 from");
          document = addJsonAt(
            document,
            tokens,
            getJsonAt(document, jsonPointerTokens(raw.from)),
          );
          break;
        }
        case "test":
          if (!jsonDeepEqual(getJsonAt(document, tokens), raw.value))
            throw new Error("test 操作失败: 目标值与 value 不相等");
          break;
        default:
          throw new Error(`不支持的操作 "${op}"`);
      }
    } catch (e) {
      throw new Error(
        `操作 #${index}${typeof raw?.path === "string" ? ` @ ${raw.path}` : ""}: ${
          e instanceof Error ? e.message : String(e)
        }`,
      );
    }
  });
  return document as T;
}

// ── [v3.0.6.34-1] Bundle (batch / transaction) 条目调度 ──
interface MockBundleEntry {
  resource?: FhirResource;
  request?: { method?: string; url?: string };
}

interface MockBundleEntryResult {
  resource: unknown;
  response: { status: string; location?: string };
}

/**
 * 条目 URL 解析 (与后端 FhirService.parseBundleEntryUrl 同规则):
 * 相对路径 (Patient / Patient/1) 直接使用; 绝对 URL 去掉 base path;
 * 查询串不参与写操作路由。
 */
function parseBundleEntryUrl(raw: string): { type: string; id?: string } {
  let url = raw.trim();
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) {
    try {
      const segments = new URL(url).pathname.split("/").filter(Boolean);
      const typeIndex = segments.findIndex((s) => /^[A-Z]/.test(s));
      url = (
        typeIndex >= 0 ? segments.slice(typeIndex) : segments.slice(-2)
      ).join("/");
    } catch {
      /* 保留原值, 下面按相对路径处理 */
    }
  }
  url = url.replace(/^\/+/, "");
  const queryIndex = url.indexOf("?");
  if (queryIndex >= 0) url = url.slice(0, queryIndex);
  const [type, id, ...rest] = url.split("/").filter(Boolean);
  if (!type) throw new Error("Bundle entry request.url 为空");
  if (rest.length > 0) throw new Error(`不支持的条目路径: ${raw}`);
  return { type, id };
}

/** 执行单条 Bundle entry (batch / transaction 共用; 失败抛错由调用方决定语义) */
function dispatchMockBundleEntry(
  entry: MockBundleEntry,
): MockBundleEntryResult {
  const method = String(entry.request?.method ?? "").toUpperCase();
  const { type, id } = parseBundleEntryUrl(String(entry.request?.url ?? ""));
  if (type === "Patient" && method === "POST" && !id) {
    const resource: FhirResource = {
      resourceType: "Patient",
      ...(entry.resource ?? {}),
      id: entry.resource?.id ?? uuidv4(),
    };
    create("fhirPatients" as MockCollection, resource);
    return {
      resource,
      response: { status: "201 Created", location: `Patient/${resource.id}` },
    };
  }
  if (type === "Patient" && method === "PUT" && id) {
    const existing = list<FhirResource>("fhirPatients" as MockCollection).find(
      (p) => p.id === id,
    );
    const updated: FhirResource = {
      ...(existing ?? {}),
      ...(entry.resource ?? {}),
      resourceType: "Patient",
      id,
    };
    if (existing) update("fhirPatients" as MockCollection, id, updated);
    else create("fhirPatients" as MockCollection, updated);
    return {
      resource: updated,
      response: { status: "200 OK", location: `Patient/${id}` },
    };
  }
  if (type === "Patient" && method === "DELETE" && id) {
    remove("fhirPatients" as MockCollection, id);
    return {
      resource: {
        resourceType: "OperationOutcome",
        issue: [{ severity: "information", code: "deleted" }],
      },
      response: { status: "200 OK", location: `Patient/${id}` },
    };
  }
  if (type === "DiagnosticReport" && method === "POST" && !id) {
    const resource: FhirResource = {
      resourceType: "DiagnosticReport",
      ...(entry.resource ?? {}),
      id: entry.resource?.id ?? uuidv4(),
    };
    create("fhirReports" as MockCollection, resource);
    return {
      resource,
      response: {
        status: "201 Created",
        location: `DiagnosticReport/${resource.id}`,
      },
    };
  }
  throw new Error(`不支持 Bundle 条目: ${method} ${type}/${id ?? ""}`);
}

// [v3.0.6.34-1] transaction 的补偿式回滚 (compensating rollback):
//   演示端 store 是内存集合 (可选 IndexedDB 持久化), 没有数据库事务。
//   做法是执行前对可能被写到的集合做深拷贝快照, 任一条失败时先 clear 再逐条
//   恢复快照, 等价于"整体回滚"; 成功后丢弃快照。
//   注意: 这是补偿而非真正的隔离事务, 回滚前中间状态对并发请求可见。
const TRANSACTION_COLLECTIONS = ["fhirPatients", "fhirReports"] as const;

function snapshotFhirCollections(): Map<string, FhirResource[]> {
  const snapshot = new Map<string, FhirResource[]>();
  for (const key of TRANSACTION_COLLECTIONS) {
    try {
      snapshot.set(key, cloneJson(list<FhirResource>(key as MockCollection)));
    } catch {
      snapshot.set(key, []);
    }
  }
  return snapshot;
}

function restoreFhirCollections(snapshot: Map<string, FhirResource[]>): void {
  for (const [key, items] of snapshot) {
    try {
      clear(key as MockCollection);
    } catch {
      continue;
    }
    for (const item of items) {
      try {
        create(key as MockCollection, cloneJson(item));
      } catch {}
    }
  }
}

export const fhirHandlers = [
  // ── Patient ──
  http.get(`${API}/Patient/:id`, async ({ params }) => {
    await delay(delayMs());
    ensureCohortSeeded();
    const found = list<FhirResource>("fhirPatients" as MockCollection).find(
      (p) => p.id === params.id,
    );
    if (!found)
      return HttpResponse.json(
        { success: false, error: { code: "NOT_FOUND" } },
        { status: 404 },
      );
    return HttpResponse.json({ success: true, data: found });
  }),

  http.get(`${API}/Patient`, async ({ request }) => {
    await delay(delayMs());
    ensureCohortSeeded();
    const sp = urlParams(request);
    const name = sp.get("name")?.toLowerCase();
    const identifier = sp.get("identifier");
    let items = list<FhirResource>("fhirPatients" as MockCollection);
    if (name)
      items = items.filter((p) =>
        JSON.stringify(p.name).toLowerCase().includes(name),
      );
    if (identifier)
      items = items.filter((p) =>
        p.identifier?.some((i) => String(i.value).includes(identifier)),
      );
    return HttpResponse.json({ success: true, data: bundle(items) });
  }),

  http.post(`${API}/Patient`, async ({ request }) => {
    await delay(delayMs());
    ensureCohortSeeded();
    const body = (await request
      .json()
      .catch(() => ({}))) as Partial<FhirResource>;
    // [v3.0.6.33-1] FHIR conditional create: If-None-Exist 命中则返回已有资源 (200)
    const ifNoneExist = request.headers.get("if-none-exist");
    if (ifNoneExist !== null) {
      const sp = new URLSearchParams(ifNoneExist.replace(/^\?/, ""));
      const invalid = validateConditionalParams(sp);
      if (invalid) {
        return HttpResponse.json(operationOutcome("invalid", invalid), {
          status: 400,
        });
      }
      const matches = list<FhirResource>(
        "fhirPatients" as MockCollection,
      ).filter((p) => matchesPatientQuery(p, sp));
      if (matches.length > 1) {
        return HttpResponse.json(
          operationOutcome(
            "multiple-matches",
            "If-None-Exist 匹配到多个 Patient",
          ),
          { status: 412 },
        );
      }
      const found = matches[0];
      if (found) {
        return HttpResponse.json({ success: true, data: found });
      }
    }
    const resource = { resourceType: "Patient", id: uuidv4(), ...body };
    try {
      create("fhirPatients" as MockCollection, resource);
    } catch {}
    return HttpResponse.json(
      { success: true, data: resource },
      { status: 201 },
    );
  }),

  http.put(`${API}/Patient/:id`, async ({ params, request }) => {
    await delay(delayMs());
    const body = (await request.json()) as Partial<FhirResource>;
    const existing = list<FhirResource>("fhirPatients" as MockCollection).find(
      (p) => p.id === params.id,
    ) ?? { id: params.id as string, resourceType: "Patient" };
    const updated = { ...existing, ...body, id: params.id as string };
    try {
      update("fhirPatients" as MockCollection, params.id as string, updated);
    } catch {}
    return HttpResponse.json({ success: true, data: updated });
  }),

  // [v3.0.6.33-1] FHIR conditional update: PUT /Patient?identifier=xxx
  //   命中 1 条更新 (200), 未命中且可创建则新建 (201), 多条 412。
  http.put(`${API}/Patient`, async ({ request }) => {
    await delay(delayMs());
    ensureCohortSeeded();
    const sp = urlParams(request);
    const invalid = validateConditionalParams(sp);
    if (invalid) {
      return HttpResponse.json(operationOutcome("invalid", invalid), {
        status: 400,
      });
    }
    const body = (await request
      .json()
      .catch(() => ({}))) as Partial<FhirResource>;
    const matches = list<FhirResource>("fhirPatients" as MockCollection).filter(
      (p) => matchesPatientQuery(p, sp),
    );
    if (matches.length > 1) {
      return HttpResponse.json(
        operationOutcome("multiple-matches", "条件更新匹配到多个 Patient"),
        { status: 412 },
      );
    }
    const existing = matches[0];
    if (existing) {
      const updated: FhirResource = {
        ...existing,
        ...body,
        resourceType: "Patient",
        id: existing.id,
      };
      try {
        update("fhirPatients" as MockCollection, existing.id, updated);
      } catch {}
      return HttpResponse.json({ success: true, data: updated });
    }
    if (!Array.isArray(body.name) || body.name.length === 0) {
      return HttpResponse.json(
        operationOutcome("required", "未命中且缺少 name, 无法创建 Patient"),
        { status: 400 },
      );
    }
    const resource: FhirResource = {
      resourceType: "Patient",
      id: uuidv4(),
      ...body,
    };
    try {
      create("fhirPatients" as MockCollection, resource);
    } catch {}
    return HttpResponse.json(
      { success: true, data: resource },
      { status: 201 },
    );
  }),

  // [v3.0.6.33-1] FHIR JSON Patch (RFC 6902): PATCH /Patient/:id
  http.patch(`${API}/Patient/:id`, async ({ params, request }) => {
    await delay(delayMs());
    ensureCohortSeeded();
    const id = String(params.id ?? "");
    const existing = list<FhirResource>("fhirPatients" as MockCollection).find(
      (p) => p.id === id,
    );
    if (!existing) {
      return HttpResponse.json(
        operationOutcome("not-found", `Patient ${id} not found`),
        { status: 404 },
      );
    }
    const payload = await request.json().catch(() => undefined);
    let patched: FhirResource;
    try {
      patched = applyJsonPatch(existing, payload as JsonPatchEntry[]);
    } catch (e) {
      return HttpResponse.json(
        operationOutcome(
          "invalid",
          `JSON Patch 无效: ${e instanceof Error ? e.message : String(e)}`,
        ),
        { status: 400 },
      );
    }
    if (patched.resourceType !== "Patient" || patched.id !== id) {
      return HttpResponse.json(
        operationOutcome("invalid", "PATCH 不允许修改 resourceType/id"),
        { status: 400 },
      );
    }
    try {
      update("fhirPatients" as MockCollection, id, patched);
    } catch {}
    return HttpResponse.json({ success: true, data: patched });
  }),

  // [v3.0.6.35-1] FHIR conditional delete: DELETE /Patient?<search>
  //   命中 1 条删除 (200), 未命中 404, 多条 412, 非法参数 400。
  http.delete(`${API}/Patient`, async ({ request }) => {
    await delay(delayMs());
    ensureCohortSeeded();
    const sp = urlParams(request);
    const invalid = validateConditionalParams(sp);
    if (invalid) {
      return HttpResponse.json(operationOutcome("invalid", invalid), {
        status: 400,
      });
    }
    const matches = list<FhirResource>("fhirPatients" as MockCollection).filter(
      (p) => matchesPatientQuery(p, sp),
    );
    if (matches.length === 0) {
      return HttpResponse.json(
        operationOutcome("not-found", "条件删除未匹配到 Patient"),
        { status: 404 },
      );
    }
    if (matches.length > 1) {
      return HttpResponse.json(
        operationOutcome(
          "multiple-matches",
          "条件删除匹配到多个 Patient, 拒绝删除",
        ),
        { status: 412 },
      );
    }
    try {
      remove("fhirPatients" as MockCollection, matches[0]!.id);
    } catch {}
    return HttpResponse.json({
      success: true,
      data: {
        resourceType: "OperationOutcome",
        issue: [{ severity: "information", code: "deleted" }],
      },
    });
  }),

  http.delete(`${API}/Patient/:id`, async ({ params }) => {
    await delay(delayMs());
    try {
      remove("fhirPatients" as MockCollection, params.id as string);
    } catch {}
    return HttpResponse.json({
      success: true,
      data: {
        resourceType: "OperationOutcome",
        issue: [{ severity: "information", code: "deleted" }],
      },
    });
  }),

  http.get(`${API}/Patient/:id/$everything`, async ({ params }) => {
    await delay(delayMs());
    ensureCohortSeeded();
    const patient = list<FhirResource>("fhirPatients" as MockCollection).find(
      (p) => p.id === params.id,
    );
    if (!patient)
      return HttpResponse.json(
        { success: false, error: { code: "NOT_FOUND" } },
        { status: 404 },
      );
    const related = [
      ...list<FhirResource>("fhirObservations" as MockCollection).filter(
        (o) => o.subject?.reference === `Patient/${params.id}`,
      ),
      ...list<FhirResource>("fhirReports" as MockCollection).filter(
        (r) => r.subject?.reference === `Patient/${params.id}`,
      ),
      ...list<FhirResource>("fhirStudies" as MockCollection).filter(
        (s) => s.subject?.reference === `Patient/${params.id}`,
      ),
    ];
    return HttpResponse.json({
      success: true,
      data: bundle([patient, ...related]),
    });
  }),

  // ── Practitioner ──
  // [v3.0.6.35-1] 演示数据来自 DOCTOR_MASTER (见文件顶部 SEED_PRACTITIONERS);
  // 与后端一致: 仅 read / search-type。
  http.get(`${API}/Practitioner/:id`, async ({ params }) => {
    await delay(delayMs());
    const found = SEED_PRACTITIONERS.find((p) => p.id === params.id);
    if (!found)
      return HttpResponse.json(
        { success: false, error: { code: "NOT_FOUND" } },
        { status: 404 },
      );
    return HttpResponse.json({ success: true, data: found });
  }),

  http.get(`${API}/Practitioner`, async ({ request }) => {
    await delay(delayMs());
    const sp = urlParams(request);
    const name = sp.get("name")?.toLowerCase();
    const identifier = sp.get("identifier");
    let items = SEED_PRACTITIONERS;
    if (name)
      items = items.filter((p) =>
        JSON.stringify(p.name ?? "")
          .toLowerCase()
          .includes(name),
      );
    if (identifier) {
      const sep = identifier.indexOf("|");
      const system = sep >= 0 ? identifier.slice(0, sep) : undefined;
      const value = sep >= 0 ? identifier.slice(sep + 1) : identifier;
      items = items.filter((p) =>
        p.identifier?.some(
          (i) =>
            (system === undefined || i.system === system) &&
            String(i.value) === value,
        ),
      );
    }
    const count = Number(sp.get("_count"));
    if (Number.isFinite(count) && count > 0) items = items.slice(0, count);
    return HttpResponse.json({ success: true, data: bundle(items) });
  }),

  // ── Observation ──
  http.get(`${API}/Observation/:id`, async ({ params }) => {
    await delay(delayMs());
    ensureCohortSeeded();
    const found = list<FhirResource>("fhirObservations" as MockCollection).find(
      (o) => o.id === params.id,
    );
    if (!found)
      return HttpResponse.json(
        { success: false, error: { code: "NOT_FOUND" } },
        { status: 404 },
      );
    return HttpResponse.json({ success: true, data: found });
  }),

  http.get(`${API}/Observation`, async ({ request }) => {
    await delay(delayMs());
    ensureCohortSeeded();
    const patient = urlParams(request).get("patient");
    let items = list<FhirResource>("fhirObservations" as MockCollection);
    if (patient)
      items = items.filter(
        (o) => o.subject?.reference === `Patient/${patient}`,
      );
    return HttpResponse.json({ success: true, data: bundle(items) });
  }),

  // ── DiagnosticReport ──
  http.get(`${API}/DiagnosticReport/:id`, async ({ params }) => {
    await delay(delayMs());
    ensureCohortSeeded();
    const found = list<FhirResource>("fhirReports" as MockCollection).find(
      (r) => r.id === params.id,
    );
    if (!found)
      return HttpResponse.json(
        { success: false, error: { code: "NOT_FOUND" } },
        { status: 404 },
      );
    return HttpResponse.json({ success: true, data: found });
  }),

  http.get(`${API}/DiagnosticReport`, async ({ request }) => {
    await delay(delayMs());
    ensureCohortSeeded();
    const sp = urlParams(request);
    const patient = sp.get("patient");
    const status = sp.get("status");
    let items = list<FhirResource>("fhirReports" as MockCollection);
    if (patient)
      items = items.filter(
        (r) => r.subject?.reference === `Patient/${patient}`,
      );
    if (status) items = items.filter((r) => r.status === status);
    return HttpResponse.json({ success: true, data: bundle(items) });
  }),

  // ── ImagingStudy ──
  http.get(`${API}/ImagingStudy/:id`, async ({ params }) => {
    await delay(delayMs());
    ensureCohortSeeded();
    const found = list<FhirResource>("fhirStudies" as MockCollection).find(
      (s) => s.id === params.id,
    );
    if (!found)
      return HttpResponse.json(
        { success: false, error: { code: "NOT_FOUND" } },
        { status: 404 },
      );
    return HttpResponse.json({ success: true, data: found });
  }),

  http.get(`${API}/ImagingStudy`, async ({ request }) => {
    await delay(delayMs());
    ensureCohortSeeded();
    const sp = urlParams(request);
    const patient = sp.get("patient");
    const modality = sp.get("modality");
    let items = list<FhirResource>("fhirStudies" as MockCollection);
    if (patient)
      items = items.filter(
        (s) => s.subject?.reference === `Patient/${patient}`,
      );
    if (modality)
      items = items.filter((s) =>
        s.series?.some((ser) => ser.modality?.coding?.[0]?.code === modality),
      );
    return HttpResponse.json({ success: true, data: bundle(items) });
  }),

  // ── Subscription ──
  http.post(`${API}/Subscription`, async ({ request }) => {
    await delay(delayMs());
    const body = (await request.json()) as Partial<FhirResource>;
    const resource = { resourceType: "Subscription", id: uuidv4(), ...body };
    try {
      create("fhirSubscriptions" as MockCollection, resource);
    } catch {}
    return HttpResponse.json(
      { success: true, data: resource },
      { status: 201 },
    );
  }),

  http.get(`${API}/Subscription/:id`, async ({ params }) => {
    await delay(delayMs());
    ensureSeeded("fhirSubscriptions", SEED_SUBSCRIPTIONS);
    const found = list<FhirResource>(
      "fhirSubscriptions" as MockCollection,
    ).find((s) => s.id === params.id);
    if (!found)
      return HttpResponse.json(
        { success: false, error: { code: "NOT_FOUND" } },
        { status: 404 },
      );
    return HttpResponse.json({ success: true, data: found });
  }),

  // 页面期望裸数组 (FhirSubscriptionPage: Array.isArray(res.data))
  http.get(`${API}/Subscription`, async () => {
    await delay(delayMs());
    ensureSeeded("fhirSubscriptions", SEED_SUBSCRIPTIONS);
    return HttpResponse.json({
      success: true,
      data: list<FhirResource>("fhirSubscriptions" as MockCollection),
    });
  }),

  http.delete(`${API}/Subscription/:id`, async ({ params }) => {
    await delay(delayMs());
    try {
      remove("fhirSubscriptions" as MockCollection, params.id as string);
    } catch {}
    return HttpResponse.json({
      success: true,
      data: {
        resourceType: "OperationOutcome",
        issue: [{ severity: "information", code: "deleted" }],
      },
    });
  }),

  // ── [v3.0.6.30-1] FHIR batch Bundle (POST /fhir/r4) ──
  // ── [v3.0.6.34-1] + transaction (原子; 演示端为补偿式回滚) ──
  // 与后端 fhir.controller/fhir.service 对齐:
  //   batch       条目独立执行, 失败只影响该条;
  //   transaction 所有条目要么都生效, 要么全部恢复原状, 失败返回 OperationOutcome (4xx)。
  http.post(API, async ({ request }) => {
    await delay(delayMs());
    const bundle = (await request.json().catch(() => ({}))) as {
      resourceType?: string;
      type?: string;
      entry?: MockBundleEntry[];
    };
    if (bundle.resourceType !== "Bundle") {
      return HttpResponse.json(
        {
          success: false,
          error: { code: "INVALID_BUNDLE", message: "请求体必须是 Bundle" },
        },
        { status: 400 },
      );
    }
    const entries = bundle.entry ?? [];

    if (bundle.type === "batch") {
      // batch: 条目独立执行, 失败只影响该条 (非原子)
      const entry = entries.map((e) => {
        try {
          return dispatchMockBundleEntry(e);
        } catch (err) {
          return {
            resource: {
              resourceType: "OperationOutcome",
              issue: [
                {
                  severity: "error",
                  code: "processing",
                  diagnostics: err instanceof Error ? err.message : String(err),
                },
              ],
            },
            response: { status: "422 Unprocessable Entity" },
          };
        }
      });
      return HttpResponse.json({
        resourceType: "Bundle",
        type: "batch-response",
        entry,
      });
    }

    if (bundle.type === "transaction") {
      // 补偿式回滚: 先快照, 失败恢复 (见 snapshotFhirCollections 注释)
      const snapshot = snapshotFhirCollections();
      const entry: MockBundleEntryResult[] = [];
      try {
        for (let index = 0; index < entries.length; index++) {
          try {
            entry.push(dispatchMockBundleEntry(entries[index]!));
          } catch (err) {
            throw new Error(
              `Bundle.entry[${index}] 执行失败, 事务已回滚: ${
                err instanceof Error ? err.message : String(err)
              }`,
            );
          }
        }
      } catch (err) {
        restoreFhirCollections(snapshot);
        return HttpResponse.json(
          operationOutcome(
            "processing",
            err instanceof Error ? err.message : String(err),
          ),
          { status: 400 },
        );
      }
      return HttpResponse.json({
        resourceType: "Bundle",
        type: "transaction-response",
        entry,
      });
    }

    return HttpResponse.json(
      {
        success: false,
        error: {
          code: "NOT_SUPPORTED",
          message: `Bundle.type=${String(bundle.type)} 不支持: 仅支持 batch / transaction`,
        },
      },
      { status: 400 },
    );
  }),

  // ── 通用资源创建 (POST /fhir/r4/{type}) —— fhirApi.createResource / 报告推送到 FHIR 端点 ──
  // 必须排在 Patient/Subscription 之后, 否则会吞掉既有字面量路由。
  http.post(`${API}/:type`, async ({ params, request }) => {
    await delay(delayMs());
    const type = String(params.type ?? "Patient");
    if (!SUPPORTED_TYPES.includes(type)) {
      return HttpResponse.json(
        {
          success: false,
          error: {
            code: "NOT_SUPPORTED",
            message: `${type} create not supported`,
          },
        },
        { status: 400 },
      );
    }
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const resource = { resourceType: type, id: uuidv4(), ...body };
    return HttpResponse.json(
      { success: true, data: resource },
      { status: 201 },
    );
  }),

  // ── Bulk Export ($export / $export-status / $export-jobs) ──
  http.get(`${API}/$export`, async () => {
    await delay(delayMs(60, 150));
    ensureCohortSeeded();
    const jobId = `bulk-2026-${String(exportSeq++).padStart(3, "0")}`;
    EXPORT_JOBS.push({
      jobId,
      status: "running",
      requestTime: new Date().toISOString(),
    });
    return HttpResponse.json({ success: true, data: { jobId } });
  }),

  http.get(`${API}/$export-status/:jobId`, async ({ params }) => {
    await delay(delayMs(60, 150));
    ensureCohortSeeded();
    const job = EXPORT_JOBS.find((j) => j.jobId === params.jobId);
    if (job) {
      if (job.status === "running") {
        job.status = "completed";
        job.transactionTime = new Date().toISOString();
        job.output = liveExportOutput();
      }
      return HttpResponse.json({ success: true, data: job });
    }
    return HttpResponse.json({
      success: true,
      data: {
        status: "completed",
        transactionTime: new Date().toISOString(),
        output: liveExportOutput(),
      },
    });
  }),

  http.get(`${API}/$export-jobs`, async () => {
    await delay(delayMs());
    return HttpResponse.json({ success: true, data: EXPORT_JOBS });
  }),

  // ── SMART on FHIR ──
  http.get(`${API}/.well-known/smart-configuration`, async () => {
    await delay(delayMs());
    return HttpResponse.json({
      success: true,
      data: {
        authorization_endpoint: `${API}/auth/authorize`,
        token_endpoint: `${API}/auth/token`,
        capabilities: [
          "launch-standalone",
          "client-public",
          "context-standalone-patient",
        ],
      },
    });
  }),

  http.get(`${API}/auth/authorize`, async ({ request }) => {
    await delay(delayMs());
    const sp = urlParams(request);
    return HttpResponse.json({
      success: true,
      data: {
        redirectUrl: `${sp.get("redirect_uri") ?? "https://app.local/callback"}?code=mock-auth-code&state=${sp.get("state") ?? ""}`,
      },
    });
  }),

  http.post(`${API}/auth/token`, async ({ request }) => {
    await delay(delayMs());
    const body = (await request.json()) as { patient?: string };
    return HttpResponse.json({
      success: true,
      data: {
        access_token: `mock-${uuidv4().replace(/-/g, "")}`,
        token_type: "Bearer",
        expires_in: 3600,
        scope: "openid fhirUser patient/*.read",
        patient: body?.patient ?? "P000001",
        need_patient_banner: true,
      },
    });
  }),

  // [G005 W2] SMART 授权流程: introspect 校验 / revoke 吊销
  http.post(`${API}/auth/introspect`, async ({ request }) => {
    await delay(delayMs());
    const body = (await request.json()) as { token?: string };
    const token = String(body?.token ?? "");
    if (!token) {
      return HttpResponse.json({ success: true, data: { active: false } });
    }
    return HttpResponse.json({
      success: true,
      data: {
        active: true,
        scope: "openid fhirUser patient/*.read",
        sub: token.startsWith("mock-") ? "anonymous" : "anonymous",
        exp: Math.floor(Date.now() / 1000) + 3600,
        token_type: "Bearer",
      },
    });
  }),

  http.post(`${API}/auth/revoke`, async () => {
    await delay(delayMs());
    return HttpResponse.json({ success: true, data: { success: true } });
  }),

  // [v3.0.6.16-0] 无 /r4 前缀的 CapabilityStatement —— 必须注册在 `${API_NO_R4}/:type`
  // 之前, 否则会被通配路由当成"名为 metadata 的资源类型"吞掉。
  http.get(`${API_NO_R4}/metadata`, async () => {
    await delay(delayMs());
    return HttpResponse.json(capabilityStatement());
  }),

  // [v3.0.6.18-1] FhirServerPage 请求的是带 /r4 的真实路径; 此前只注册了无前缀版本,
  // 请求穿透到未启动的后端返回 500, 能力声明永远不可用。
  http.get(`${API}/metadata`, async () => {
    await delay(delayMs());
    return HttpResponse.json(capabilityStatement());
  }),

  // [W2-B-3] 无 /r4 前缀的资源浏览 (FhirServerPage raw fetch, 直接返回 Bundle 本体)
  http.get(`${API_NO_R4}/:type`, async ({ params, request }) => {
    await delay(delayMs());
    const type = String(params.type ?? "Patient");
    // 未实现的资源类型返回空 Bundle, 而不是编造数据
    if (!SUPPORTED_TYPES.includes(type)) {
      return HttpResponse.json(bundle([]));
    }
    const items = genericResourceItems(type);
    const sp = urlParams(request);
    const name = sp.get("name")?.toLowerCase();
    let result = items;
    if (name)
      result = items.filter((r) =>
        JSON.stringify(r).toLowerCase().includes(name),
      );
    return HttpResponse.json(bundle(result));
  }),
  http.post(`${API_NO_R4}/:type`, async ({ params, request }) => {
    await delay(delayMs());
    const type = String(params.type ?? "Patient");
    // 仅 Patient 支持创建 (与后端 fhir.controller.ts 一致)
    if (type !== "Patient") {
      return HttpResponse.json(
        {
          resourceType: "OperationOutcome",
          issue: [
            {
              severity: "error",
              code: "not-supported",
              details: { text: `${type} create not supported` },
            },
          ],
        },
        { status: 400 },
      );
    }
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const resource = { resourceType: type, id: uuidv4(), ...body };
    return HttpResponse.json(resource, { status: 201 });
  }),
];

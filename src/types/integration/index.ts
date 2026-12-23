/**
 * G005 放射RIS系统 v3.0.6.0 - 集成模块共享类型
 * 涵盖 HL7 v2.x MLLP / HL7 V2 Parser / FHIR R4-R5 / IHE XDS.b-PIX-PDQ-PAM-ATNA / DICOMweb
 * 15 升级点:统一接口契约 / 类型安全
 */

import type { FhirResourceType } from "../R3/R3.INTEGRATION";

// ============================================================
// 1. HL7 v2.x 通用段 / 字段
// ============================================================
export type Hl7SegmentName =
  | "MSH"
  | "PID"
  | "PV1"
  | "PV2"
  | "OBR"
  | "OBX"
  | "ORC"
  | "AL1"
  | "DG1"
  | "NK1"
  | "EVN"
  | "PD1"
  | "PR1"
  | "IN1"
  | "GT1"
  | "MRG"
  | "NTE"
  | "MSA"
  | "ERR"
  | "QPD"
  | "QAK"
  | "RCP"
  | "RDS"
  | "RXA"
  | "RXE"
  | "RXO"
  | "RXD"
  | "SCH"
  | "TXA"
  | "PID"
  | "PDC"
  | "FT1"
  | "CSP"
  | "CSR"
  | "CSS"
  | "AIS"
  | "AIG"
  | "AIL"
  | "AIP"
  | "APR"
  | "BHS"
  | "FHS"
  | "BTS"
  | "FTS"
  | "DSP";
export type Hl7EncodingCharacters = {
  fieldSeparator: string;
  componentSeparator: string;
  repetitionSeparator: string;
  escapeCharacter: string;
  subcomponentSeparator: string;
};

export type Hl7FieldValue = string | Hl7Component | Hl7Component[];
export type Hl7Component = string | Hl7Subcomponent[];
type Hl7Subcomponent = string;

export interface Hl7Field {
  index: number;
  raw: string;
  value: Hl7FieldValue;
  components: string[];
  repetitions: string[];
}

export interface Hl7Segment {
  name: Hl7SegmentName;
  fields: Hl7Field[];
  raw: string;
  order: number;
}

export interface Hl7ParsedMessage {
  raw: string;
  encoding: Hl7EncodingCharacters;
  msh: Hl7Segment;
  segments: Hl7Segment[];
  messageType: string;
  triggerEvent: string;
  messageControlId: string;
  sendingApplication: string;
  sendingFacility: string;
  receivingApplication: string;
  receivingFacility: string;
  timestamp: string;
  version: string;
  processingId: string;
  patient?: Hl7Segment;
  visit?: Hl7Segment;
  order?: Hl7Segment[];
  observations?: Hl7Segment[];
  notes?: Hl7Segment[];
}

export interface Hl7ValidationIssue {
  level: "error" | "warning" | "info";
  code: string;
  message: string;
  segment?: string;
  field?: number;
  location?: string;
}

export interface Hl7ValidationResult {
  passed: boolean;
  issues: Hl7ValidationIssue[];
  errors: number;
  warnings: number;
}

// ============================================================
// 2. MLLP
// ============================================================
export type MllpEvent =
  | { type: "connect"; peer: string; ts: number }
  | { type: "disconnect"; peer: string; ts: number; reason?: string }
  | {
      type: "message";
      peer: string;
      ts: number;
      message: Hl7ParsedMessage;
      raw: string;
      bytes: number;
    }
  | {
      type: "ack";
      peer: string;
      ts: number;
      ack: string;
      controlId: string;
      ackCode: "AA" | "AE" | "AR";
    }
  | { type: "error"; peer?: string; ts: number; message: string; code?: string }
  | { type: "start"; ts: number; port: number }
  | { type: "stop"; ts: number };

export type MllpHandler = (event: MllpEvent) => void;

export interface MllpServerConfig {
  port: number;
  host?: string;
  encoding: "UTF-8" | "GBK" | "GB18030";
  maxFrameBytes: number;
  keepAliveMs: number;
  autoAck: boolean;
  framingTimeoutMs: number;
}

export interface MllpConnection {
  id: string;
  remote: string;
  connectedAt: number;
  messages: number;
  lastActivity: number;
  status: "connected" | "idle" | "closed";
}

export interface MllpServerStats {
  port: number;
  running: boolean;
  startedAt?: number;
  uptimeMs: number;
  connections: MllpConnection[];
  totalConnections: number;
  totalMessages: number;
  totalAckSent: number;
  totalError: number;
  bytesReceived: number;
  bytesSent: number;
}

// ============================================================
// 3. FHIR
// ============================================================
type FhirVersion = "R4" | "R4B" | "R5";
interface FhirSearchParam {
  name: string;
  type:
    | "number"
    | "date"
    | "string"
    | "token"
    | "reference"
    | "quantity"
    | "uri"
    | "composite";
  documentation: string;
  expression?: string;
}

export interface FhirSearchResult {
  resourceType: "Bundle";
  type: "searchset";
  total: number;
  link: { relation: "self" | "next" | "previous"; url: string }[];
  entry: {
    fullUrl: string;
    resource: Record<string, unknown>;
    search: { mode: "match"; score?: number };
  }[];
}
export interface FhirCapabilityStatement {
  resourceType: "CapabilityStatement";
  status: "active" | "draft" | "retired" | "unknown";
  date: string;
  publisher: string;
  kind: "instance" | "capability" | "requirements";
  software: { name: string; version: string };
  fhirVersion: FhirVersion;
  format: ("json" | "xml")[];
  rest: {
    mode: "server" | "client";
    security?: {
      cors: boolean;
      service: { coding: { system: string; code: string }[] }[];
    };
    resource: {
      type: FhirResourceType;
      interaction: {
        code: "read" | "search-type" | "create" | "update" | "delete";
      }[];
      searchParam?: FhirSearchParam[];
      versioning?: "no-version" | "versioned" | "versioned-update";
    }[];
  }[];
}
// ============================================================
// 4. IHE
// ============================================================
export type IheProfileId =
  | "XDS.b"
  | "PIX"
  | "PDQ"
  | "ATNA"
  | "PAM"
  | "XDR"
  | "XCA"
  | "XDS-I"
  | "BPPC"
  | "XCF"
  | "XCDR"
  | "PDQm"
  | "PIXm";

export interface IheAffinityDomain {
  homeCommunityId: string;
  name: string;
  nameEn: string;
  repositoryUniqueIds: string[];
  registryUniqueId: string;
  assigningAuthorityId: string;
  pixManagerEndpoint?: string;
  pdqSupplierEndpoint?: string;
  registryEndpoint?: string;
  repositoryEndpoint?: string;
  atnaEndpoint?: string;
}

export interface IheXdsDocument {
  entryUUID: string;
  uniqueId: string;
  patientId: string;
  repositoryUniqueId: string;
  classCode: string;
  typeCode: string;
  formatCode: string;
  size: number;
  hash: string;
  mimeType: string;
  title: string;
  creationTime: string;
  status: "approved" | "deprecated";
  availability: "Online" | "Offline" | "Nearline";
}

export interface IheXdsSubmission {
  submissionSetId: string;
  patientId: string;
  sourceId: string;
  submissionTime: string;
  author: {
    person: string;
    institution: string;
    role: string;
    specialty: string;
  };
  contentTypeCode: string;
  documentEntries: IheXdsDocument[];
}

export interface IheXdsQuery {
  patientId: string;
  status?: "approved" | "deprecated";
  classCode?: string;
  typeCode?: string;
  creationTimeFrom?: string;
  creationTimeTo?: string;
  formatCode?: string;
  limit?: number;
}

export interface IheXdsQueryResult {
  total: number;
  documents: IheXdsDocument[];
  registryObjectList: { id: string; status: string }[];
  queryTime: number;
}

export interface IhePixFeed {
  patientId: string;
  assigningAuthority: string;
  identifiers: { domain: string; value: string; assigningAuthority: string }[];
  name: { family: string; given: string[] };
  birthDate: string;
  gender: "M" | "F" | "O" | "U";
  address?: {
    line: string[];
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
  telecom?: {
    system: "phone" | "email" | "sms";
    value: string;
    use?: "home" | "work" | "mobile";
  };
}

export interface IhePdqQuery {
  patientId?: string;
  familyName?: string;
  givenName?: string;
  birthDate?: string;
  gender?: "M" | "F" | "O" | "U";
  addressCity?: string;
  addressState?: string;
  assigningAuthority?: string;
}

export interface IhePdqResult {
  patientId: string;
  assigningAuthority: string;
  identifiers: { domain: string; value: string }[];
  name: { family: string; given: string[] };
  birthDate: string;
  gender: string;
  address?: string;
  phone?: string;
  confidence: number;
}

export interface IhePamMessage {
  messageType:
    | "ADT^A01"
    | "ADT^A03"
    | "ADT^A04"
    | "ADT^A05"
    | "ADT^A08"
    | "ADT^A11"
    | "ADT^A13";
  patientId: string;
  assigningAuthority: string;
  visitNumber?: string;
  accountNumber?: string;
  attendingDoctor?: string;
  classCode?: "I" | "O" | "E" | "P" | "R";
  assignedLocation?: {
    facility: string;
    building?: string;
    floor?: string;
    pointOfCare?: string;
    room?: string;
    bed?: string;
  };
  admitDateTime?: string;
  dischargeDateTime?: string;
} // ============================================================
// 7. IHE Connectathon
// ============================================================
export type IheTestStatus =
  "pass" | "fail" | "skip" | "pending" | "running" | "warning";
export type IheTestCategory =
  | "XDS"
  | "PIX"
  | "PDQ"
  | "ATNA"
  | "PAM"
  | "XCA"
  | "XDR"
  | "IUA"
  | "BPPC"
  | "CSD"
  | "DSUB"
  | "SAML"
  | "CON";

export interface IheTestStep {
  id: string;
  description: string;
  message?: string;
  expected?: string;
  actual?: string;
  status: IheTestStatus;
  durationMs: number;
  assertion?: {
    path: string;
    operator: "eq" | "ne" | "contains" | "exists" | "regex" | "gt" | "lt";
    value?: string;
  };
}

export interface IheTestCase {
  id: string;
  profile: IheProfileId;
  category: IheTestCategory;
  actor: string;
  role:
    | "source"
    | "consumer"
    | "registry"
    | "repository"
    | "manager"
    | "supplier"
    | "consumer-pix"
    | "source-pix";
  title: string;
  titleEn: string;
  description: string;
  precondition: string[];
  postcondition: string[];
  steps: IheTestStep[];
  status: IheTestStatus;
  startedAt?: string;
  finishedAt?: string;
  durationMs: number;
  options?: Record<string, string>;
}

export interface IheConnectathonSession {
  id: string;
  name: string;
  venue: string;
  track: string;
  monitor: string;
  startedAt: string;
  finishedAt?: string;
  status: "planning" | "running" | "completed" | "aborted";
  profiles: IheProfileId[];
  testCases: IheTestCase[];
  passCount: number;
  failCount: number;
  warnCount: number;
  skipCount: number;
  totalCount: number;
  systemUnderTest: {
    id: string;
    name: string;
    vendor: string;
    version: string;
  };
}

export interface PamResult {
  success: boolean;
  ack: "AA" | "AE" | "AR";
  visitNumber?: string;
  message: string;
  timestamp: string;
}

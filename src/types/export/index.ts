export type ExportConfig = { format: string; quality?: number };
export type ExportJob = { id: string; status: string; progress: number };
export type BrandingConfig = {
  siteName: string;
  footerText: string;
  primaryColor: string;
  secondaryColor: string;
  fontFamily: string;
  showWatermark: boolean;
  showQrCode: boolean;
  showSignature: boolean;
  logoDataUrl?: string;
  contactEmail?: string;
  contactPhone?: string;
};
export type DicomDeIdConfig = { removeFields?: string[] };
export type EmailConfig = { host: string; port: number };
export type EmailMessage = {
  to: string[];
  cc?: string[];
  bcc?: string[];
  from?: string;
  subject?: string;
  body?: string;
  html?: string;
  isHtml?: boolean;
  attachments?: EmailAttachment[];
};
export type FtpConfig = { host: string; username: string; password: string };
export type PptxTemplate = { id: string; name: string };
export type QrConfig = { size: number; correction: string };
export type ScheduleConfig = { cron: string; timezone: string };
export type TemplateConfig = { id: string; content: string };
export type WatermarkConfig = { text: string; opacity: number };

// ===== 批量导出 =====
export type ExportFormatV2 =
  "pdf" | "word" | "html" | "txt" | "csv" | "pptx" | "json";

export type ExportStatus =
  | "idle"
  | "queued"
  | "running"
  | "paused"
  | "completed"
  | "failed"
  | "cancelled";

export interface ExportProgressEvent {
  ts: number;
  level: "info" | "warn" | "error";
  message: string;
  reportId?: string;
}

export interface ExportProgressInfo {
  jobId: string;
  status: ExportStatus;
  total: number;
  processed: number;
  failed: number;
  startedAt: number;
  finishedAt?: number;
  bytesProcessed: number;
  estimatedTotalBytes: number;
  currentItem?: string;
  errorMessage?: string;
  history: ExportProgressEvent[];
}

export interface BulkExportItemResult {
  reportId: string;
  success: boolean;
  blob?: Blob;
  fileName?: string;
  error?: string;
  durationMs: number;
}

export interface BulkExportResult {
  jobId: string;
  archiveBlob?: Blob;
  fileName: string;
  items: BulkExportItemResult[];
  successCount: number;
  failureCount: number;
  durationMs: number;
}

export interface BulkExportOptions {
  format: ExportFormatV2;
  stopOnError?: boolean;
  archiveName?: string;
}

// ===== 邮件 =====
export interface EmailAttachment {
  filename: string;
  blob: Blob;
  contentType?: string;
}

// ===== 单份导出 =====
export interface ExportResult {
  success: boolean;
  blob?: Blob;
  fileName?: string;
  error?: string;
}

// ===== PPTX =====
export type PptxSlideLayout = "title" | "content" | "image-full" | "two-column";

export interface PptxSlide {
  title: string;
  subtitle?: string;
  body?: string;
  imageDataUrl?: string;
  layout?: PptxSlideLayout;
}

export interface PptxExportOptions {
  title: string;
  slides: PptxSlide[];
  author?: string;
  company?: string;
  themeColor?: string;
}

// ===== 二维码 / 水印 =====
export interface QrStampOptions {
  content: string;
  size: number;
  margin: number;
  errorCorrectionLevel: "L" | "M" | "Q" | "H";
  position: "top-right" | "bottom-right" | "bottom-center" | "inline";
  caption?: string;
}

export interface WatermarkOptions {
  type: "text" | "image";
  text?: string;
  imageDataUrl?: string;
  opacity: number;
  rotation: number;
  fontSize: number;
  color: string;
  position: "center" | "top-right" | "bottom-left" | "tile";
}

// ===== 加密 PDF =====
export interface EncryptedPdfOptions {
  userPassword: string;
  ownerPassword?: string;
}

// ===== DICOM 去标识 =====
export interface DicomDeIdOptions {
  removeFields?: string[];
  keepFields?: string[];
}

// ===== 计划任务 / 查询 / 打印 =====
export interface ScheduleJob {
  id: string;
  cron: string;
  timezone?: string;
  enabled?: boolean;
  lastRunAt?: string;
  nextRunAt?: string;
}

export type ScheduleFrequency = "daily" | "weekly" | "monthly" | "manual";

export interface ReportQuery {
  keyword?: string;
  modality?: string;
  status?: string;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  pageSize?: number;
}

export interface PrintColumn {
  key: string;
  title: string;
  width?: number;
  align?: "left" | "center" | "right";
}

/**
 * G005 放射RIS系统 v3.0.5.1 - R3.WRITING 书写模块 Service
 * 结构化字段 / 富文本 / AI 草稿 / 语音 / 影像锚定 / 模板 / 短语库 / RadLex / 草稿
 */
// [v3.0.6.21-2] demo 数据确定性化: Math.random 改为 seededUnit
import { seededUnit } from "../../utils/deterministicSeed";

import type {
  RecistResponse,
  RecistTargetLesion,
  BiradsAssessment,
  RichEditorDocument,
  AiDraftRequest,
  AiDraftResult,
  AiDraftStage,
  VoiceDictationSession,
  VoiceDictationState,
  ImageAnchor,
  ReportDraft,
  DraftVersionStrategy,
  ReportTemplate,
  ComplianceCheckResult,
  SignatureRecord,
} from "@/types/R3/R3.WRITING";
import {
  BIRADS_CATEGORY_MAP,
  RICH_DOCUMENT_MOCK,
  AI_DRAFT_RESULT,
  VOICE_DICTATION_MOCK,
  IMAGE_ANCHORS_MOCK,
  REPORT_DRAFTS_MOCK,
  REPORT_TEMPLATES_MOCK,
} from "@data/reportWritingMock";
// [v3.0.6.11-70] P0 报告主流程真实化: 关键方法接入后端 reports 模块
import { reportApi, type ReportDto } from "../api/reportApi";

const SIM_LATENCY_MS = 100;

// ============================================================
// 0. 内容持久化 (报告创建/更新 — POST /reports | PATCH /reports/:id)
// ============================================================
// [v3.0.6.11-98 Wave 1A P0] htmlContent 富文本持久化: findings(plainText 兼容) + htmlContent(所见即所得) 双写
async function persistReportContent(
  reportId: string,
  plainText: string,
  conclusion?: string,
  htmlContent?: string,
) {
  const existing = await reportApi.getById(reportId);
  if (existing.success && existing.data) {
    return reportApi.update(reportId, {
      findings: plainText,
      conclusion:
        conclusion ??
        (existing.data as ReportDto & { conclusion?: string }).conclusion ??
        "",
      ...(htmlContent !== undefined ? { htmlContent } : {}),
    });
  }
  return reportApi.create({
    patientId: reportId,
    examId: reportId,
    findings: plainText,
    conclusion: conclusion ?? "",
    htmlContent: htmlContent ?? "",
  });
}

// 富文本渲染 HTML: 优先 htmlContent, 空时由 findings/impression 派生 (旧数据兼容)
function buildRichHtml(d: {
  htmlContent?: string;
  findings?: string;
  impression?: string;
}): string {
  if (d.htmlContent && String(d.htmlContent).trim().length > 0)
    return d.htmlContent;
  return `<h2>影像所见</h2><p>${d.findings ?? ""}</p><h2>诊断意见</h2><p>${d.impression ?? ""}</p>`;
}
export async function listReportTemplates(
  category?: string,
): Promise<ReportTemplate[]> {
  await new Promise((r) => setTimeout(r, SIM_LATENCY_MS));
  return category
    ? REPORT_TEMPLATES_MOCK.filter((t) => t.category === category)
    : REPORT_TEMPLATES_MOCK;
}
export function calcRecistResponse(
  lesions: RecistTargetLesion[],
): RecistResponse {
  const sumOfDiameters = lesions.reduce((acc, l) => acc + l.longDiameterMm, 0);
  const baselineSum = lesions.reduce(
    (acc, l) => acc + (l.baselineMm ?? l.longDiameterMm),
    0,
  );
  const percentChange = ((sumOfDiameters - baselineSum) / baselineSum) * 100;
  let category: RecistResponse["category"] = "SD";
  if (percentChange <= -30) category = "PR";
  if (percentChange <= -100 && lesions.every((l) => l.longDiameterMm === 0))
    category = "CR";
  if (percentChange >= 20) category = "PD";
  return {
    category,
    categoryLabel: (
      {
        CR: "完全缓解",
        PR: "部分缓解",
        SD: "疾病稳定",
        PD: "疾病进展",
        NE: "无法评估",
      } as Record<string, string>
    )[category],
    categoryLabelEn: (
      {
        CR: "Complete Response",
        PR: "Partial Response",
        SD: "Stable Disease",
        PD: "Progressive Disease",
        NE: "Not Evaluable",
      } as Record<string, string>
    )[category],
    sumOfDiameters,
    baselineSum,
    percentChange,
    confirmedAt: new Date().toISOString(),
    confirmedBy: "陈医师",
    notes: "",
  };
}
export function getBiradsByCategory(
  c: BiradsAssessment["category"],
): BiradsAssessment {
  return BIRADS_CATEGORY_MAP[c];
}
// ============================================================
// 5. 富文本编辑器
// ============================================================
export async function getRichDocument(
  reportId: string,
): Promise<RichEditorDocument> {
  const res = await reportApi.getById(reportId);
  if (res.success && res.data) {
    const d = res.data;
    const plainText = [d.findings, d.impression, d.recommendations]
      .filter(Boolean)
      .join("\n\n");
    return {
      ...RICH_DOCUMENT_MOCK,
      reportId,
      html: buildRichHtml(d),
      plainText,
      wordCount: plainText.length,
      lastEditedAt: d.updatedTime,
    };
  }
  return { ...RICH_DOCUMENT_MOCK, reportId };
}

export async function saveRichDocument(
  doc: RichEditorDocument,
): Promise<RichEditorDocument> {
  await persistReportContent(
    doc.reportId,
    doc.plainText ?? "",
    doc.conclusion ?? "",
    doc.html ?? "",
  );
  return {
    ...doc,
    lastEditedAt: new Date().toISOString(),
    autoSaveAt: new Date().toISOString(),
  };
}

export async function autoSaveDocument(
  reportId: string,
  html: string,
  plainText: string,
): Promise<{ success: boolean; savedAt: string; version: number }> {
  if (!reportId)
    return { success: true, savedAt: new Date().toISOString(), version: 0 };
  const res = await persistReportContent(reportId, plainText, undefined, html);
  return {
    success: res.success,
    savedAt: res.data?.updatedTime ?? new Date().toISOString(),
    version: 1,
  };
} // ============================================================
// 6. AI 草稿
// ============================================================
export async function generateAiDraft(
  req: AiDraftRequest,
): Promise<AiDraftResult> {
  await new Promise((r) => setTimeout(r, 1500));
  return {
    ...AI_DRAFT_RESULT,
    id: `aidraft-${req.reportId}-${Date.now()}`,
    reportId: req.reportId,
    generatedAt: new Date().toISOString(),
  };
}

export async function getAiDraftStatus(
  _reportId: string,
): Promise<{ stage: AiDraftStage; progress: number }> {
  await new Promise((r) => setTimeout(r, SIM_LATENCY_MS));
  return { stage: "ready", progress: 100 };
}

// ============================================================
// 7. 语音听写
// ============================================================
export async function startVoiceDictation(
  reportId: string,
  lang: "zh-CN" | "en-US" = "zh-CN",
): Promise<VoiceDictationSession> {
  await new Promise((r) => setTimeout(r, 200));
  return {
    ...VOICE_DICTATION_MOCK,
    reportId,
    lang,
    state: "listening",
    startedAt: new Date().toISOString(),
  };
}

export async function pauseVoiceDictation(
  _id: string,
): Promise<{ state: VoiceDictationState }> {
  await new Promise((r) => setTimeout(r, 50));
  return { state: "paused" };
}

export async function resumeVoiceDictation(
  _id: string,
): Promise<{ state: VoiceDictationState }> {
  await new Promise((r) => setTimeout(r, 50));
  return { state: "listening" };
}

export async function stopVoiceDictation(_id: string): Promise<{
  state: VoiceDictationState;
  durationSec: number;
  totalWords: number;
}> {
  await new Promise((r) => setTimeout(r, 100));
  return { state: "idle", durationSec: 120, totalWords: 78 };
}

export async function getVoiceDictationHistory(
  _reportId: string,
): Promise<VoiceDictationSession["history"]> {
  await new Promise((r) => setTimeout(r, SIM_LATENCY_MS));
  return VOICE_DICTATION_MOCK.history;
}

// ============================================================
// 8. 影像锚定
// ============================================================
export async function getImageAnchors(
  reportId: string,
): Promise<ImageAnchor[]> {
  await new Promise((r) => setTimeout(r, SIM_LATENCY_MS));
  return IMAGE_ANCHORS_MOCK.filter((a) => a.reportId === reportId);
}

export async function pinImageAnchor(
  id: string,
  userId: string,
): Promise<ImageAnchor | null> {
  await new Promise((r) => setTimeout(r, SIM_LATENCY_MS));
  const anchor = IMAGE_ANCHORS_MOCK.find((a) => a.id === id);
  if (!anchor) return null;
  return { ...anchor, pinnedBy: userId, pinnedAt: new Date().toISOString() };
}

export async function uploadImageToReport(
  reportId: string,
  file: { name: string; size: number; data: string },
): Promise<{ id: string; url: string }> {
  await new Promise((r) => setTimeout(r, 500));
  return { id: `img-${Date.now()}`, url: `/uploads/${reportId}/${file.name}` };
}
// ============================================================
// 11. 草稿
// ============================================================
export async function listDrafts(reportId: string): Promise<ReportDraft[]> {
  const res = await reportApi.list({ take: "20" });
  // [W4] getList 归一化为 { items, total }
  const items = res.data?.items ?? [];
  if (!res.success || items.length === 0) {
    return REPORT_DRAFTS_MOCK.filter((d) => d.reportId === reportId);
  }
  return items.map((r, i) => ({
    id: `draft-${r.reportId}-${i}`,
    reportId: r.reportId || r.id,
    authorId: r.doctorId ?? "",
    authorName: r.patientName ?? "",
    content: r.findings ?? "",
    html: r.htmlContent?.trim() ? r.htmlContent : `<p>${r.findings ?? ""}</p>`,
    structured: {},
    wordCount: (r.findings ?? "").length,
    version: i + 1,
    versionLabel: `v${i + 1}`,
    createdAt: r.createdTime,
    updatedAt: r.updatedTime,
    autoSaved: i > 0,
    conflict: false,
    tags: [r.status ?? ""],
  }));
}

export async function saveDraft(
  draft: Omit<ReportDraft, "id" | "createdAt" | "updatedAt" | "version">,
): Promise<ReportDraft> {
  const res = await persistReportContent(
    draft.reportId,
    draft.content ?? "",
    undefined,
    draft.html ?? undefined,
  );
  return {
    ...draft,
    id: `draft-${Date.now()}`,
    version: 1,
    versionLabel: "v1",
    createdAt: new Date().toISOString(),
    updatedAt: res.data?.updatedTime ?? new Date().toISOString(),
  };
}
export async function resolveConflict(
  localDraftId: string,
  _remoteDraftId: string,
  _strategy: DraftVersionStrategy,
): Promise<{ success: boolean; mergedId?: string }> {
  await new Promise((r) => setTimeout(r, 200));
  return { success: true, mergedId: localDraftId };
}
export async function submitReport(
  reportId: string,
  payload: {
    finalScore: number;
    structured: Record<string, unknown>;
    html: string;
    plainText?: string;
    conclusion?: string;
  },
): Promise<{ success: boolean; submittedAt: string; nextState: string }> {
  // [v3.0.6.11-70] P0 真实化: 1) 内容先落库(POST/PATCH /reports) 2) 状态流转 POST /reports/:id/transition
  // [v3.0.6.11-95 Wave2A P0] 提交→初核口径统一: 走 submitForReview (→ INITIAL_REVIEW, 直接进初核队列);
  //   ASSIGNED/PENDING_ASSIGNMENT 先过渡到 WRITING (避免 INVALID_TRANSITION)
  await persistReportContent(
    reportId,
    payload.plainText ?? "",
    payload.conclusion ?? "",
    payload.html ?? "",
  );
  const cur = await reportApi.getById(reportId);
  const curState = String(
    cur.data?.status ?? cur.data?.state ?? "",
  ).toUpperCase();
  if (curState === "ASSIGNED" || curState === "PENDING_ASSIGNMENT") {
    const start = await reportApi.startWriting(reportId);
    if (!start.success) {
      return {
        success: false,
        submittedAt: "",
        nextState: start.error?.code ?? "ERROR",
      };
    }
  }
  const res = await reportApi.submitForReview(reportId);
  if (!res.success) {
    return {
      success: false,
      submittedAt: "",
      nextState: res.error?.code ?? "ERROR",
    };
  }
  return {
    success: true,
    submittedAt: res.data?.updatedTime ?? new Date().toISOString(),
    nextState: res.data?.status ?? "INITIAL_REVIEW",
  };
}

// ============================================================
// 15. 拼写/语法检查(基础 mock)
// ============================================================
export async function spellCheck(
  text: string,
  lang: "zh-CN" | "en-US",
): Promise<
  {
    start: number;
    end: number;
    suggestion: string;
    type: "spelling" | "grammar" | "punctuation";
  }[]
> {
  await new Promise((r) => setTimeout(r, 100));
  const issues: {
    start: number;
    end: number;
    suggestion: string;
    type: "spelling" | "grammar" | "punctuation";
  }[] = [];
  const t = text;
  if (lang === "en-US") {
    const m = /\b(teh|recieve|seperate|definately)\b/gi;
    let match: RegExpExecArray | null;
    while ((match = m.exec(t)) !== null) {
      issues.push({
        start: match.index,
        end: match.index + match[0].length,
        suggestion: match[0]
          .replace(/^./, (c) => c.toLowerCase())
          .replace("teh", "the")
          .replace("recieve", "receive")
          .replace("seperate", "separate")
          .replace("definately", "definitely"),
        type: "spelling",
      });
    }
  }
  return issues;
}
// ============================================================
// 17. 公式计算
// ============================================================
export function evaluateFormula(
  formula: string,
  values: Record<string, number>,
): number {
  if (formula.startsWith("sum(")) {
    const keys = formula
      .replace(/^sum\((.*)\)$/, "$1")
      .split("+")
      .map((k) => k.trim());
    return keys.reduce((acc, k) => acc + (values[k] ?? 0), 0);
  }
  if (formula.includes("/") && formula.includes("*")) {
    return 0; // simplified mock
  }
  if (formula.includes("/")) {
    const parts = formula.split("/").map((s) => s.trim());
    const a = parts[0]!;
    const b = parts[1]!;
    if (values[b] === 0) return 0;
    return (values[a] ?? 0) / (values[b] ?? 1);
  }
  return 0;
}
// ============================================================
// A. 签名 (Signature)
// ============================================================

/**
 * 签署报告
 * @param reportId 报告 ID
 * @param signatureType 签署方式(ca/pin/biometric)
 * @param userId 用户 ID
 */
export async function signReport(
  reportId: string,
  signatureType: "ca" | "pin" | "biometric",
  userId: string,
): Promise<SignatureRecord> {
  await new Promise((r) => setTimeout(r, 300));
  return {
    id: `sig-${Date.now()}`,
    reportId,
    signerId: userId,
    role: "attending",
    signatureType,
    status: "signed",
    signedAt: new Date().toISOString(),
  };
}

/**
 * 验证报告签名
 * @param reportId 报告 ID
 */
export async function verifySignature(
  _reportId: string,
): Promise<{ valid: boolean; signer: string; timestamp: string }> {
  await new Promise((r) => setTimeout(r, 250));
  return { valid: true, signer: "张医师", timestamp: new Date().toISOString() };
}
// ============================================================
// C. 合规 (Compliance)
// ============================================================

/**
 * 检查报告合规性
 * @param reportId 报告 ID
 * @param reportText 报告文本
 */
export async function checkCompliance(
  _reportId: string,
  reportText: string,
): Promise<ComplianceCheckResult> {
  await new Promise((r) => setTimeout(r, 400));
  const missing: string[] = [];
  if (!reportText.includes("技术")) missing.push("检查技术");
  if (!reportText.includes("所见")) missing.push("影像所见");
  if (!reportText.includes("诊断") && !reportText.includes("意见"))
    missing.push("诊断意见");
  return { passed: missing.length === 0, warnings: [], errors: missing };
}
/**
 * 导出为 Word
 * @param reportId 报告 ID
 * @param preserveTrackChanges 保留修订
 */
export async function exportToWord(
  reportId: string,
  _preserveTrackChanges?: boolean,
): Promise<{ url: string; filename: string }> {
  // [v3.0.6.11-70] P0 真实化: POST /reports/:id/export (后端入队生成)
  const res = await reportApi.exportReport(reportId, "word");
  return {
    url: res.data?.downloadUrl ?? `/reports/${reportId}/export.docx`,
    filename: `report-${reportId}.docx`,
  };
} // ============================================================
// G. 打印 (Print)
// ============================================================

/**
 * 获取可用打印布局
 * [v3.0.6.11-98 Wave2B (报告 P1)] 补「带抬头」布局; 书写页打印按钮经此列表选模板
 */
export async function getPrintLayouts(): Promise<
  Array<{ id: string; name: string; description: string; columns: 1 | 2 }>
> {
  await new Promise((r) => setTimeout(r, 200));
  return [
    {
      id: "layout-1",
      name: "标准单栏",
      description: "单栏标准布局,含报告编号/患者/检查信息",
      columns: 1,
    },
    {
      id: "layout-4",
      name: "带抬头",
      description: "医院抬头 + 单栏标准布局",
      columns: 1,
    },
    {
      id: "layout-2",
      name: "双栏对比",
      description: "双栏左右对比布局,所见/诊断并排",
      columns: 2,
    },
    {
      id: "layout-3",
      name: "精简单栏",
      description: "精简内容单栏,节省纸张",
      columns: 1,
    },
  ];
}

/**
 * 准备打印文档
 * @param reportId 报告 ID
 * @param layoutId 布局 ID
 */
export async function preparePrint(
  reportId: string,
  layoutId: string,
): Promise<{ pdfUrl: string; pageCount: number }> {
  await new Promise((r) => setTimeout(r, 400));
  return {
    pdfUrl: `/exports/${reportId}/print-${layoutId}.pdf`,
    pageCount:
      Math.floor(
        seededUnit("a2:src/services/writing/writingService.ts:1") * 5,
      ) + 1,
  };
}

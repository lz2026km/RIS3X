// [v3.0.6.19-4b] 报告后端错误码 → 明确的中文/英文原因 (职称门禁/双签/锁态/字段)
import { t } from "@i18n/appI18n";

/**
 * 将后端报告错误消息映射为可读原因。
 * 未识别的错误原样返回后端消息 (不隐藏真实失败原因)。
 */
export function describeReportError(message?: string | null): string {
  const msg = String(message ?? "").trim();
  if (!msg) return t("reportIntegrity.cosign.failed");
  if (/ROLE_FORBIDDEN/i.test(msg) && /技师|TECHNICIAN/i.test(msg)) {
    return t("reportIntegrity.gate.technician");
  }
  if (/SENIORITY_REQUIRED/i.test(msg)) {
    return t("reportIntegrity.gate.resident");
  }
  if (/SELF_REVIEW_FORBIDDEN|SELF_COSIGN_FORBIDDEN/i.test(msg)) {
    return t("reportIntegrity.gate.selfReview");
  }
  if (/CO_SIGN_REQUIRED/i.test(msg)) {
    return t("reportIntegrity.gate.cosignRequired");
  }
  if (/SIGNATURE_REQUIRED/i.test(msg)) {
    return t("reportIntegrity.gate.signatureRequired");
  }
  if (/REPORT_LOCKED/i.test(msg)) {
    return t("reportIntegrity.gate.reportLocked");
  }
  if (/PUBLISHED\s*→\s*PUBLISHED|INVALID_TRANSITION.*PUBLISHED/i.test(msg)) {
    return t("reportIntegrity.publish.alreadyPublished");
  }
  return msg;
}

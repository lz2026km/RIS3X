// [W6] 检查前核对 (Time-Out) 通用门禁弹窗
// 用于 WorklistPage / ExamDetailView / ExamDetailPage / 移动端技师站在调用
// POST /worklist/:id/start 之前完成核对 (后端要求 timeoutVerified=true 才放行)。
import { useCallback, useEffect, useState } from "react";
import { Alert, Checkbox, Modal, Spin, Tag, message } from "antd";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import {
  worklistApi,
  type TimeoutChecklistDto,
  type TimeoutVerifyDto,
} from "../../services/api/worklistApi";
import { t } from "../../i18n/appI18n";

const ITEM_LABEL: Record<string, string> = {
  identity: "w6Workflow.timeout.identity",
  bodyPart: "w6Workflow.timeout.bodyPart",
  allergy: "w6Workflow.timeout.allergy",
  pregnancy: "w6Workflow.timeout.pregnancy",
  isolation: "w6Workflow.timeout.isolation",
  consent: "w6Workflow.timeout.consent",
  protocol: "w6Workflow.timeout.protocol",
  implant: "w6Workflow.timeout.implant",
  egfr: "w6Workflow.timeout.egfr",
};

const ITEM_FIX: Record<string, string> = {
  identity: "w6Workflow.timeout.fix.identity",
  bodyPart: "w6Workflow.timeout.fix.bodyPart",
  allergy: "w6Workflow.timeout.fix.allergy",
  pregnancy: "w6Workflow.timeout.fix.pregnancy",
  isolation: "w6Workflow.timeout.fix.isolation",
  consent: "w6Workflow.timeout.fix.consent",
  protocol: "w6Workflow.timeout.fix.protocol",
  implant: "w6Workflow.timeout.fix.implant",
  egfr: "w6Workflow.timeout.fix.egfr",
};

const KNOWN_KEYS = Object.keys(ITEM_LABEL);

function parseBlockedKeys(text: string): string[] {
  return KNOWN_KEYS.filter((key) =>
    new RegExp(`(^|[^A-Za-z])${key}([^A-Za-z]|$)`).test(text),
  );
}

function blockedKeysOf(error?: { code: string; message: string }): string[] {
  if (!error) return [];
  const raw = error as unknown as { blockedKeys?: unknown };
  const fromField = Array.isArray(raw.blockedKeys)
    ? raw.blockedKeys.map((key) => String(key))
    : [];
  return Array.from(
    new Set([...fromField, ...parseBlockedKeys(error.message ?? "")]),
  );
}

function formatTime(value?: string | null): string {
  if (!value) return "--";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString("zh-CN", { hour12: false });
}

function localizeDetail(key: string, detail: string): string {
  if (key === "consent") {
    if (detail === "signed") return t("w6Workflow.timeout.consent_signed");
    if (detail === "pending") return t("w6Workflow.timeout.consent_pending");
    if (detail === "not_required")
      return t("w6Workflow.timeout.consent_not_required");
  }
  if (key === "pregnancy") {
    const known = ["unknown", "negative", "positive", "not_applicable"];
    if (known.includes(detail)) return t(`w6Workflow.timeout.preg_${detail}`);
  }
  if (key === "isolation") {
    if (detail === "isolated") return t("w6Workflow.timeout.isolationYes");
    if (detail === "normal") return t("w6Workflow.timeout.isolationNo");
  }
  return detail;
}

export interface TimeoutVerifyModalProps {
  open: boolean;
  examId: string | null;
  onCancel: () => void;
  /** 核对通过后回调 (调用方此时可安全调用 start) */
  onVerified: () => void;
}

export default function TimeoutVerifyModal({
  open,
  examId,
  onCancel,
  onVerified,
}: TimeoutVerifyModalProps) {
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [data, setData] = useState<TimeoutChecklistDto | null>(null);
  const [checks, setChecks] = useState<Partial<Record<string, boolean>>>({});
  const [blockedKeys, setBlockedKeys] = useState<string[]>([]);

  const load = useCallback(async (id: string) => {
    setLoading(true);
    setBlockedKeys([]);
    try {
      const res = await worklistApi.getTimeoutChecklist(id);
      if (res.success && res.data) {
        setData(res.data);
        const next: Partial<Record<string, boolean>> = {};
        res.data.items.forEach((i) => {
          next[i.key] = i.passed === true && !i.required;
        });
        setChecks(next);
      } else {
        setData(null);
        message.error(res.error?.message ?? t("w6Workflow.timeout.loadFailed"));
      }
    } catch (err) {
      setData(null);
      message.error(
        err instanceof Error ? err.message : t("w6Workflow.timeout.loadFailed"),
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open && examId) {
      setData(null);
      setChecks({});
      setBlockedKeys([]);
      void load(examId);
    }
  }, [open, examId, load]);

  const submit = useCallback(async () => {
    if (!data || !examId) return;
    const missing = data.items.filter(
      (i) => i.required && (i.passed !== true || checks[i.key] !== true),
    );
    if (missing.length > 0) {
      setBlockedKeys(missing.map((i) => i.key));
      message.warning(t("w6Workflow.timeout.confirmAll"));
      return;
    }
    setSubmitting(true);
    try {
      const res = await worklistApi.verifyTimeout(examId, {
        checklist: checks,
      } as TimeoutVerifyDto);
      if (!res.success) {
        const keys = blockedKeysOf(res.error);
        const blocked =
          res.error?.code === "TIMEOUT_BLOCKED" ||
          (res.error?.message ?? "").includes("TIMEOUT_BLOCKED") ||
          keys.length > 0;
        if (blocked) {
          setBlockedKeys(
            keys.length > 0
              ? keys
              : data.items
                  .filter(
                    (i) =>
                      i.required &&
                      (i.passed !== true || checks[i.key] !== true),
                  )
                  .map((i) => i.key),
          );
          return;
        }
        message.error(res.error?.message ?? t("w6Workflow.timeout.failed"));
        return;
      }
      message.success(t("w6Workflow.timeout.success"));
      onVerified();
    } catch (err) {
      message.error(
        err instanceof Error ? err.message : t("w6Workflow.timeout.failed"),
      );
    } finally {
      setSubmitting(false);
    }
  }, [data, examId, checks, onVerified]);

  const itemDetail = (key: string): string => {
    if (!data) return "--";
    switch (key) {
      case "identity":
        return `${data.patient.name} · ${data.patient.identitySecondary ?? "--"}`;
      case "bodyPart":
        return data.exam.bodyPart ?? "--";
      case "allergy":
        return data.patient.allergyHistory ?? t("w6Workflow.timeout.noAllergy");
      case "pregnancy":
        return t(`w6Workflow.timeout.preg_${data.patient.pregnancyStatus}`);
      case "isolation":
        return data.patient.isolationFlag
          ? t("w6Workflow.timeout.isolationYes")
          : t("w6Workflow.timeout.isolationNo");
      case "consent":
        return t(`w6Workflow.timeout.consent_${data.consent.status}`);
      case "protocol":
        return data.exam.bodyPart ?? t("w6Workflow.timeout.notCollected");
      case "implant":
        return (
          data.patient.implantHistory ?? t("w6Workflow.timeout.implantNone")
        );
      case "egfr":
        return data.patient.egfr === null || data.patient.egfr === undefined
          ? t("w6Workflow.timeout.egfrMissing")
          : `eGFR ${data.patient.egfr} mL/min/1.73m²`;
      default:
        return "--";
    }
  };

  const remaining = data
    ? data.items.filter(
        (i) => i.required && (i.passed !== true || checks[i.key] !== true),
      ).length
    : 0;

  return (
    <Modal
      open={open}
      title={t("w6Workflow.timeout.title")}
      onCancel={onCancel}
      onOk={() => void submit()}
      okText={
        remaining > 0
          ? t("w6Workflow.timeout.remaining", { count: remaining })
          : t("w6Workflow.timeout.submit")
      }
      cancelText={t("w6Workflow.timeout.cancel")}
      okButtonProps={{
        disabled: loading || submitting || !data || remaining > 0,
      }}
      confirmLoading={submitting}
    >
      {loading ? (
        <div style={{ textAlign: "center", padding: "var(--space-6, 24px)" }}>
          <Spin />{" "}
          <div style={{ marginTop: "var(--space-2, 8px)" }}>
            {t("w6Workflow.timeout.loading")}
          </div>
        </div>
      ) : data ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <Alert
            type="warning"
            showIcon
            message={t("w6Workflow.timeout.subtitle")}
          />
          {blockedKeys.length > 0 && (
            <Alert
              type="error"
              showIcon
              message={t("w6Workflow.timeout.blockedTitle")}
              description={t("w6Workflow.timeout.blockedHint", {
                items: blockedKeys
                  .map((key) => t(ITEM_LABEL[key] ?? key))
                  .join(" / "),
              })}
            />
          )}
          <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
            <div>
              <b>{t("w6Workflow.timeout.patient")}</b>: {data.patient.name} ·{" "}
              {data.patient.identitySecondary ?? "--"}
            </div>
            <div>
              <b>{t("w6Workflow.timeout.exam")}</b>: {data.exam.modality} ·{" "}
              {data.exam.bodyPart ?? "--"} · {data.exam.accessionNumber ?? "--"}
            </div>
            {data.verified && (
              <div
                style={{
                  marginTop: "var(--space-1, 4px)",
                  color: "var(--color-success-600, #16a34a)",
                }}
              >
                {t("w6Workflow.timeout.statusVerified")} ·{" "}
                {t("w6Workflow.timeout.verifiedBy")}: {data.verifiedBy ?? "--"}{" "}
                · {t("w6Workflow.timeout.verifiedAt")}:{" "}
                {formatTime(data.verifiedAt)}
              </div>
            )}
          </div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "var(--space-2, 8px)",
            }}
          >
            {data.items.map((item) => {
              const passed = item.passed === true;
              const highlighted = !passed || blockedKeys.includes(item.key);
              const serverDetail = item.detail?.trim();
              const detailText = serverDetail
                ? localizeDetail(item.key, serverDetail)
                : itemDetail(item.key);
              const fixKey = ITEM_FIX[item.key];
              return (
                <div
                  key={item.key}
                  data-testid={`timeout-item-${item.key}`}
                  style={{
                    border: `1px solid ${
                      highlighted
                        ? "var(--color-error-500, #ef4444)"
                        : "var(--border-color, #e2e8f0)"
                    }`,
                    background: highlighted
                      ? "var(--color-error-bg, #fef2f2)"
                      : "transparent",
                    borderRadius: 8,
                    padding: "8px 10px",
                  }}
                >
                  <Checkbox
                    checked={passed && checks[item.key] === true}
                    disabled={!passed}
                    onChange={(e) =>
                      setChecks((prev) => ({
                        ...prev,
                        [item.key]: e.target.checked,
                      }))
                    }
                    style={{ alignItems: "flex-start" }}
                  >
                    <span
                      style={{
                        display: "inline-flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        gap: 6,
                      }}
                    >
                      <span style={{ fontWeight: 600 }}>
                        {t(ITEM_LABEL[item.key] ?? item.key)}
                      </span>
                      <Tag
                        color={item.required ? "red" : "default"}
                        style={{ marginInlineEnd: 0 }}
                      >
                        {item.required
                          ? t("w6Workflow.timeout.required")
                          : t("w6Workflow.timeout.optional")}
                      </Tag>
                      {passed ? (
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 2,
                            fontSize: 12,
                            color: "var(--color-success-600, #16a34a)",
                          }}
                        >
                          <CheckCircle2 size={12} />{" "}
                          {t("w6Workflow.timeout.passed")}
                        </span>
                      ) : (
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 2,
                            fontSize: 12,
                            color: "var(--color-error-600, #dc2626)",
                          }}
                        >
                          <AlertTriangle size={12} />{" "}
                          {t("w6Workflow.timeout.notPassed")}
                        </span>
                      )}
                    </span>
                    <div
                      style={{
                        marginTop: "var(--space-1, 4px)",
                        fontSize: 12,
                        color: "var(--text-secondary)",
                      }}
                    >
                      {detailText}
                    </div>
                    {!passed && fixKey && (
                      <div
                        style={{
                          marginTop: 2,
                          fontSize: 12,
                          color: "var(--color-warning-600, #d97706)",
                        }}
                      >
                        {t("w6Workflow.timeout.fixHint")}: {t(fixKey)}
                      </div>
                    )}
                  </Checkbox>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </Modal>
  );
}

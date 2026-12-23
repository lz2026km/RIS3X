// [W6] 检查前核对 (Time-Out) 通用门禁弹窗
// 用于 WorklistPage / ExamDetailView / ExamDetailPage / 移动端技师站在调用
// POST /worklist/:id/start 之前完成核对 (后端要求 timeoutVerified=true 才放行)。
import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Button,
  Checkbox,
  Input,
  Modal,
  Spin,
  Tag,
  message,
} from "antd";
import { AlertTriangle, CheckCircle2, ShieldAlert } from "lucide-react";
import {
  worklistApi,
  type TimeoutChecklistDto,
  type TimeoutCheckItemDto,
  type TimeoutVerifyDto,
} from "../../services/api/worklistApi";
import { useAuth } from "../../hooks/useAuth";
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
  laterality: "检查侧别",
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
  laterality: "在检查详情修正侧别后重新核对",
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

interface TimeoutVerifyModalProps {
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
  const { user } = useAuth();
  const canOverride = ["ADMIN", "DIRECTOR", "DOCTOR"].includes(
    String(user?.role ?? "").toUpperCase(),
  );
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [data, setData] = useState<TimeoutChecklistDto | null>(null);
  const [checks, setChecks] = useState<Partial<Record<string, boolean>>>({});
  const [blockedKeys, setBlockedKeys] = useState<string[]>([]);
  // [v3.0.6.21-3A] MR 安全确认 + 风险获益覆盖
  const [attestation, setAttestation] = useState(false);
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");
  const [overrideItems, setOverrideItems] = useState<string[]>([]);
  const [overrideSubmitting, setOverrideSubmitting] = useState(false);
  // [v3.0.6.23-P0-2] 第二人核对 / 单人紧急例外
  const [cosignNote, setCosignNote] = useState("");
  const [cosignSubmitting, setCosignSubmitting] = useState(false);
  const [singlePersonReason, setSinglePersonReason] = useState("");
  const [singlePersonSubmitting, setSinglePersonSubmitting] = useState(false);
  const roleKey = String(user?.role ?? "").toUpperCase();
  const canSinglePerson = ["ADMIN", "DIRECTOR", "管理员", "主任"].includes(
    roleKey,
  );
  const sameAsPrimary = Boolean(
    data?.verifiedBy &&
    user &&
    (user.id === data.verifiedBy || user.name === data.verifiedBy),
  );
  const witnessDone = Boolean(data?.cosignedBy || data?.singlePersonReason);
  const waitingCosign = Boolean(data?.verified && !witnessDone);

  const canCheck = useCallback(
    (item: TimeoutCheckItemDto): boolean =>
      item.passed === true ||
      item.overridden === true ||
      (item.key === "implant" && attestation),
    [attestation],
  );

  const load = useCallback(async (id: string) => {
    setLoading(true);
    setBlockedKeys([]);
    try {
      const res = await worklistApi.getTimeoutChecklist(id);
      if (res.success && res.data) {
        setData(res.data);
        setAttestation(res.data.attestation?.mrSafety === true);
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
      setAttestation(false);
      setOverrideOpen(false);
      setOverrideReason("");
      setOverrideItems([]);
      setCosignNote("");
      setSinglePersonReason("");
      void load(examId);
    }
  }, [open, examId, load]);

  const submit = useCallback(async () => {
    if (!data || !examId) return;
    const missing = data.items.filter(
      (i) => i.required && (!canCheck(i) || checks[i.key] !== true),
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
        attestations: { mrSafety: attestation },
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
                      i.required && (!canCheck(i) || checks[i.key] !== true),
                  )
                  .map((i) => i.key),
          );
          return;
        }
        message.error(res.error?.message ?? t("w6Workflow.timeout.failed"));
        return;
      }
      message.success(t("w6Workflow.timeout.success"));
      // [v3.0.6.23-P0-2] 主核对提交后不直接开始检查: 留在弹窗等待第二人核对
      await load(examId);
    } catch (err) {
      message.error(
        err instanceof Error ? err.message : t("w6Workflow.timeout.failed"),
      );
    } finally {
      setSubmitting(false);
    }
  }, [data, examId, checks, attestation, canCheck, load]);

  const submitCosign = useCallback(async () => {
    if (!examId) return;
    setCosignSubmitting(true);
    try {
      const res = await worklistApi.cosignTimeout(examId, {
        note: cosignNote.trim() || undefined,
      });
      if (!res.success) {
        message.error(
          res.error?.message ?? t("w6Workflow.timeout.cosignFailed"),
        );
        return;
      }
      message.success(t("w6Workflow.timeout.cosignDone"));
      onVerified();
    } catch (err) {
      message.error(
        err instanceof Error
          ? err.message
          : t("w6Workflow.timeout.cosignFailed"),
      );
    } finally {
      setCosignSubmitting(false);
    }
  }, [examId, cosignNote, onVerified]);

  const submitSinglePerson = useCallback(async () => {
    if (!examId) return;
    if (!singlePersonReason.trim()) {
      message.warning(t("w6Workflow.timeout.singlePersonReason"));
      return;
    }
    setSinglePersonSubmitting(true);
    try {
      const res = await worklistApi.singlePersonTimeout(examId, {
        reason: singlePersonReason.trim(),
      });
      if (!res.success) {
        message.error(
          res.error?.message ?? t("w6Workflow.timeout.singlePersonFailed"),
        );
        return;
      }
      message.success(t("w6Workflow.timeout.singlePersonDone"));
      onVerified();
    } catch (err) {
      message.error(
        err instanceof Error
          ? err.message
          : t("w6Workflow.timeout.singlePersonFailed"),
      );
    } finally {
      setSinglePersonSubmitting(false);
    }
  }, [examId, singlePersonReason, onVerified]);

  const submitOverride = useCallback(async () => {
    if (!examId) return;
    if (!overrideReason.trim()) {
      message.warning("请填写风险获益覆盖原因");
      return;
    }
    if (overrideItems.length === 0) {
      message.warning("请选择需要覆盖的核对项");
      return;
    }
    setOverrideSubmitting(true);
    try {
      const res = await worklistApi.overrideTimeout(examId, {
        reason: overrideReason.trim(),
        items: overrideItems as never,
      });
      if (!res.success) {
        message.error(res.error?.message ?? "风险获益覆盖失败");
        return;
      }
      message.success("风险获益覆盖已记录");
      setOverrideOpen(false);
      setOverrideReason("");
      setOverrideItems([]);
      await load(examId);
    } catch (err) {
      message.error(err instanceof Error ? err.message : "风险获益覆盖失败");
    } finally {
      setOverrideSubmitting(false);
    }
  }, [examId, overrideReason, overrideItems, load]);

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
      case "laterality":
        return "未登记 (可在检查详情修正)";
      default:
        return "--";
    }
  };

  const remaining = data
    ? data.items.filter(
        (i) => i.required && (!canCheck(i) || checks[i.key] !== true),
      ).length
    : 0;
  const overridableItems = data
    ? data.items.filter((i) => i.required && i.passed !== true && !i.overridden)
    : [];
  // [v3.0.6.23-P0-2] 主核对未完成 → 提交核对; 已核对未双人确认 → 等待; 已完成 → 可开始
  const okText = !data
    ? t("w6Workflow.timeout.submit")
    : data.verified
      ? witnessDone
        ? t("w6Workflow.timeout.cosignDone")
        : t("w6Workflow.timeout.cosignTitle")
      : remaining > 0
        ? t("w6Workflow.timeout.remaining", { count: remaining })
        : t("w6Workflow.timeout.submit");
  const okDisabled =
    loading ||
    submitting ||
    !data ||
    (data.verified ? !witnessDone : remaining > 0);
  const handleOk = () => {
    if (!data) return;
    if (data.verified) {
      if (witnessDone) onVerified();
      return;
    }
    void submit();
  };

  return (
    <Modal
      open={open}
      title={t("w6Workflow.timeout.title")}
      onCancel={onCancel}
      onOk={handleOk}
      okText={okText}
      cancelText={t("w6Workflow.timeout.cancel")}
      okButtonProps={{ disabled: okDisabled }}
      confirmLoading={submitting || cosignSubmitting || singlePersonSubmitting}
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
          {canOverride && overridableItems.length > 0 && (
            <div>
              <Button
                size="small"
                danger
                icon={<ShieldAlert size={12} />}
                onClick={() => {
                  setOverrideItems(overridableItems.map((i) => i.key));
                  setOverrideOpen(true);
                }}
                data-testid="timeout-override-entry"
              >
                风险获益覆盖
              </Button>
            </div>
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
          {data.verified && (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "var(--space-2, 8px)",
                border: "1px solid var(--border-color)",
                borderRadius: 8,
                padding: "var(--space-3, 12px)",
              }}
            >
              <Alert
                type={witnessDone ? "success" : "warning"}
                showIcon
                message={
                  witnessDone
                    ? t("w6Workflow.timeout.cosignDone")
                    : t("w6Workflow.timeout.cosignWaitingStart")
                }
                description={
                  witnessDone ? undefined : t("w6Workflow.timeout.cosignHint")
                }
              />
              <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                <div>
                  <b>{t("w6Workflow.timeout.currentIdentity")}</b>:{" "}
                  {user?.name ?? user?.username ?? "--"} (
                  {String(user?.role ?? "--")})
                </div>
                <div>
                  <b>{t("w6Workflow.timeout.primaryVerifier")}</b>:{" "}
                  {data.verifiedBy ?? "--"} ·{" "}
                  {t("w6Workflow.timeout.primaryVerifiedAt")}:{" "}
                  {formatTime(data.verifiedAt)}
                </div>
                {data.cosignedBy && (
                  <div style={{ color: "var(--color-success-600)" }}>
                    <b>{t("w6Workflow.timeout.cosignBy")}</b>: {data.cosignedBy}{" "}
                    · {t("w6Workflow.timeout.cosignAt")}:{" "}
                    {formatTime(data.cosignedAt)}
                    {data.cosignNote
                      ? ` · ${t("w6Workflow.timeout.cosignNoteLabel")}: ${data.cosignNote}`
                      : ""}
                  </div>
                )}
                {data.singlePersonReason && (
                  <div style={{ color: "var(--color-warning-600)" }}>
                    <b>{t("w6Workflow.timeout.singlePersonTitle")}</b>:{" "}
                    {data.singlePersonReason} ·{" "}
                    {t("w6Workflow.timeout.singlePersonBy")}:{" "}
                    {data.singlePersonBy ?? "--"} ·{" "}
                    {t("w6Workflow.timeout.singlePersonAt")}:{" "}
                    {formatTime(data.singlePersonAt)}
                  </div>
                )}
              </div>
              {waitingCosign && (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "var(--space-2, 8px)",
                  }}
                >
                  <Input.TextArea
                    rows={2}
                    value={cosignNote}
                    onChange={(e) => setCosignNote(e.target.value)}
                    placeholder={t("w6Workflow.timeout.cosignNote")}
                    data-testid="timeout-cosign-note"
                  />
                  <div>
                    <Button
                      type="primary"
                      loading={cosignSubmitting}
                      disabled={sameAsPrimary || !user}
                      title={
                        sameAsPrimary
                          ? t("w6Workflow.timeout.cosignSameUser")
                          : !user
                            ? t("w6Workflow.timeout.currentIdentity")
                            : undefined
                      }
                      onClick={() => void submitCosign()}
                      data-testid="timeout-cosign-confirm"
                    >
                      {t("w6Workflow.timeout.cosignConfirm")}
                    </Button>
                    {sameAsPrimary && (
                      <span
                        style={{
                          marginLeft: "var(--space-2, 8px)",
                          fontSize: 12,
                          color: "var(--color-warning-600)",
                        }}
                      >
                        {t("w6Workflow.timeout.cosignSameUser")}
                      </span>
                    )}
                  </div>
                  {canSinglePerson && (
                    <div
                      style={{
                        borderTop: "1px solid var(--border-color)",
                        paddingTop: "var(--space-2, 8px)",
                        display: "flex",
                        flexDirection: "column",
                        gap: "var(--space-2, 8px)",
                      }}
                    >
                      <Alert
                        type="info"
                        showIcon
                        message={t("w6Workflow.timeout.singlePersonTitle")}
                        description={t("w6Workflow.timeout.singlePersonHint")}
                      />
                      <Input.TextArea
                        rows={2}
                        value={singlePersonReason}
                        onChange={(e) => setSinglePersonReason(e.target.value)}
                        placeholder={t("w6Workflow.timeout.singlePersonReason")}
                        data-testid="timeout-single-person-reason"
                      />
                      <div>
                        <Button
                          danger
                          loading={singlePersonSubmitting}
                          onClick={() => void submitSinglePerson()}
                          data-testid="timeout-single-person-confirm"
                        >
                          {t("w6Workflow.timeout.singlePersonConfirm")}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
          {!data.verified && (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "var(--space-2, 8px)",
              }}
            >
              {data.items.map((item) => {
                const passed = item.passed === true;
                const allowed = canCheck(item);
                const highlighted =
                  (!allowed || blockedKeys.includes(item.key)) &&
                  !item.overridden;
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
                      checked={allowed && checks[item.key] === true}
                      disabled={!allowed}
                      title={
                        !allowed
                          ? `${t("w6Workflow.timeout.fixHint")}: ${
                              fixKey
                                ? t(fixKey)
                                : t("w6Workflow.timeout.notPassed")
                            }`
                          : undefined
                      }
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
                        ) : item.overridden ? (
                          <Tag color="orange" style={{ marginInlineEnd: 0 }}>
                            <ShieldAlert size={12} /> 已风险获益覆盖
                          </Tag>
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
                      {item.overridden && item.overrideReason && (
                        <div
                          style={{
                            marginTop: "var(--space-1, 4px)",
                            fontSize: 12,
                            color: "var(--color-warning-600, #d97706)",
                          }}
                        >
                          覆盖原因: {item.overrideReason}
                        </div>
                      )}
                      {item.key === "implant" &&
                        String(data.exam.modality).toUpperCase() === "MR" && (
                          <Checkbox
                            checked={attestation}
                            onChange={(e) => setAttestation(e.target.checked)}
                            onClick={(e) => e.stopPropagation()}
                            style={{
                              marginTop: "var(--space-1, 4px)",
                              fontSize: 12,
                            }}
                            data-testid="timeout-mr-attestation"
                          >
                            MR 安全确认 (植入物/金属已按 MR 安全筛查流程确认)
                          </Checkbox>
                        )}
                      {!allowed && fixKey && (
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
          )}
        </div>
      ) : null}
      <Modal
        open={overrideOpen}
        title="风险获益覆盖"
        onCancel={() => setOverrideOpen(false)}
        onOk={() => void submitOverride()}
        okText="确认覆盖"
        cancelText="取消"
        confirmLoading={overrideSubmitting}
      >
        <Alert
          type="warning"
          showIcon
          message="仅在临床收益大于风险时使用, 操作人与原因将写入审计"
        />
        <div style={{ marginTop: "var(--space-3, 12px)" }}>
          <div style={{ marginBottom: "var(--space-1, 4px)", fontSize: 12 }}>
            覆盖原因
          </div>
          <Input.TextArea
            rows={3}
            value={overrideReason}
            onChange={(e) => setOverrideReason(e.target.value)}
            placeholder="请说明风险获益评估与替代措施"
            data-testid="timeout-override-reason"
          />
        </div>
        <div style={{ marginTop: "var(--space-3, 12px)" }}>
          <div style={{ marginBottom: "var(--space-1, 4px)", fontSize: 12 }}>
            覆盖核对项
          </div>
          <Checkbox.Group
            value={overrideItems}
            onChange={(values) => setOverrideItems(values as string[])}
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "var(--space-1, 4px)",
            }}
          >
            {overridableItems.map((item) => (
              <Checkbox key={item.key} value={item.key}>
                {t(ITEM_LABEL[item.key] ?? item.key)} ·{" "}
                {item.detail ?? "未通过"}
              </Checkbox>
            ))}
          </Checkbox.Group>
        </div>
      </Modal>
    </Modal>
  );
}

// [v3.0.6.16-7] CDS Hooks 反馈: 提交 (POST) + 记录列表 (GET /cds-services/feedback)
import { useCallback, useEffect, useState } from "react";
import { Alert, Button, Input, Select, Space, Tag, message } from "antd";
import { MessageSquareWarning, RefreshCw, Send } from "lucide-react";
import {
  cdsHooksApi,
  type CdsFeedbackRecord,
} from "../../services/api/integrationApi";
import { DataTable } from "../../components/common/DataTable";
import { t } from "../../i18n/appI18n";

const HOOK_OPTIONS = [
  { value: "order-select", label: "order-select" },
  { value: "order-sign", label: "order-sign" },
];

const OUTCOME_COLOR: Record<string, string> = {
  useful: "green",
  "not-useful": "red",
  override: "orange",
};

export default function CdsFeedbackPanel() {
  const [serviceId, setServiceId] = useState("");
  const [hook, setHook] = useState<string | undefined>();
  const [cardUuid, setCardUuid] = useState("");
  const [outcome, setOutcome] = useState<string>("useful");
  const [overrideReason, setOverrideReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [records, setRecords] = useState<CdsFeedbackRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await cdsHooksApi.listFeedback();
      if (!res.success) {
        setLoadError(res.error?.message ?? t("om2.cds.listFailed"));
        return;
      }
      const payload = (res.data as { data?: unknown })?.data ?? res.data;
      const entries = Array.isArray(payload)
        ? (payload as CdsFeedbackRecord[])
        : Array.isArray((payload as { entries?: unknown })?.entries)
          ? ((payload as { entries: CdsFeedbackRecord[] }).entries ?? [])
          : [];
      setRecords(entries);
    } catch (e) {
      setLoadError((e as Error)?.message ?? t("om2.cds.listFailed"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async () => {
    if (!serviceId.trim()) {
      message.warning(t("om2.cds.serviceRequired"));
      return;
    }
    setSubmitting(true);
    try {
      const res = await cdsHooksApi.feedback({
        serviceId: serviceId.trim(),
        hook,
        cardUuid: cardUuid.trim() || undefined,
        outcome,
        overrideReason: overrideReason.trim() || undefined,
      });
      if (res.success) {
        const id =
          (res.data as { data?: { id?: string } })?.data?.id ??
          (res.data as { id?: string })?.id ??
          "-";
        message.success(t("om2.cds.submitted", { id }));
        setCardUuid("");
        setOverrideReason("");
        await load();
      } else {
        message.error(res.error?.message ?? t("om2.cds.submitFailed"));
      }
    } catch (e) {
      message.error((e as Error)?.message ?? t("om2.cds.submitFailed"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      style={{
        marginTop: "var(--space-4, 16px)",
        background: "var(--bg-card, #161b22)",
        border: "1px solid var(--border-default, #30363d)",
        borderRadius: 8,
        padding: "var(--space-4, 16px)",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: "var(--space-3, 12px)",
          gap: "var(--space-2, 8px)",
          flexWrap: "wrap",
        }}
      >
        <span
          style={{
            fontSize: 14,
            fontWeight: 600,
            color: "var(--text-primary, #f0f6fc)",
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <MessageSquareWarning size={15} />
          {t("om2.cds.feedbackTitle")}
        </span>
        <Button
          size="small"
          icon={<RefreshCw size={12} />}
          loading={loading}
          onClick={() => void load()}
        >
          {t("om2.cds.refresh")}
        </Button>
      </div>
      <Alert
        type="info"
        showIcon
        message={t("om2.cds.feedbackHint")}
        style={{ marginBottom: "var(--space-3, 12px)" }}
      />
      <Space wrap size={8} style={{ marginBottom: "var(--space-3, 12px)" }}>
        <Input
          value={serviceId}
          onChange={(e) => setServiceId(e.target.value)}
          placeholder={t("om2.cds.serviceId")}
          size="small"
          style={{ width: 180 }}
        />
        <Select
          value={hook}
          onChange={setHook}
          placeholder={t("om2.cds.hook")}
          size="small"
          allowClear
          options={HOOK_OPTIONS}
          style={{ width: 140 }}
        />
        <Input
          value={cardUuid}
          onChange={(e) => setCardUuid(e.target.value)}
          placeholder={t("om2.cds.cardUuid")}
          size="small"
          style={{ width: 180 }}
        />
        <Select
          value={outcome}
          onChange={setOutcome}
          size="small"
          options={[
            { value: "useful", label: t("om2.cds.outcomeUseful") },
            { value: "not-useful", label: t("om2.cds.outcomeNotUseful") },
            { value: "override", label: t("om2.cds.outcomeOverride") },
          ]}
          style={{ width: 130 }}
        />
        <Input
          value={overrideReason}
          onChange={(e) => setOverrideReason(e.target.value)}
          placeholder={t("om2.cds.overrideReason")}
          size="small"
          style={{ width: 220 }}
        />
        <Button
          size="small"
          type="primary"
          icon={<Send size={12} />}
          loading={submitting}
          onClick={() => void submit()}
        >
          {t("om2.cds.submit")}
        </Button>
      </Space>
      {loadError && (
        <Alert
          type="error"
          showIcon
          message={loadError}
          style={{ marginBottom: "var(--space-2, 8px)" }}
        />
      )}
      <DataTable<CdsFeedbackRecord>
        dataSource={records}
        rowKey="id"
        loading={loading}
        pagination={{ pageSize: 5, showSizeChanger: false }}
        emptyText={t("om2.cds.empty")}
        columns={[
          {
            title: t("om2.cds.colCreatedAt"),
            dataIndex: "createdAt",
            key: "createdAt",
            width: 170,
            render: (v: string) =>
              v ? new Date(v).toLocaleString("zh-CN", { hour12: false }) : "-",
          },
          {
            title: t("om2.cds.serviceId"),
            dataIndex: "serviceId",
            key: "serviceId",
          },
          { title: t("om2.cds.hook"), dataIndex: "hook", key: "hook" },
          {
            title: t("om2.cds.cardUuid"),
            dataIndex: "cardUuid",
            key: "cardUuid",
            ellipsis: true,
          },
          {
            title: t("om2.cds.outcome"),
            dataIndex: "outcome",
            key: "outcome",
            width: 120,
            render: (v: string) => (
              <Tag color={OUTCOME_COLOR[v] ?? "default"}>{v}</Tag>
            ),
          },
          {
            title: t("om2.cds.overrideReason"),
            dataIndex: "overrideReason",
            key: "overrideReason",
            ellipsis: true,
            render: (v: CdsFeedbackRecord["overrideReason"]) =>
              typeof v === "string" ? v : (v?.display ?? v?.code ?? "-"),
          },
        ]}
      />
    </div>
  );
}

/**
 * G005 RIS v3.0.6 - 危急值接收端门户
 * 路由 /critical-value-receiver
 * [W2-A] 接 GET /critical-ext/receiver (后端 criticalext.controller getReceiverPortal):
 * 展示待确认危急值通知, 支持 确认接收 (PATCH /criticals/:id state=ACKNOWLEDGED) 与 临床回执 (POST /criticals/:id/clinical-receipt)
 */
import { useState, useEffect, useCallback } from "react";
import {
  Card,
  Tag,
  Button,
  Modal,
  Input,
  message,
  Spin,
  Alert,
  Empty,
  Typography,
} from "antd";
import {
  DataTable,
  PageContainer,
  StatCard,
  StatCardGrid,
} from "../../components/common";
import {
  ShieldAlert,
  Bell,
  CheckCircle,
  FileCheck,
  RefreshCw,
  Inbox,
} from "lucide-react";
import { criticalExtApi } from "../../services/api/criticalExtApi";
import { criticalApi } from "../../services/api/criticalApi";
import { invalidateApiCache } from "../../services/api/client";
import { usePagination } from "../../hooks/usePagination";
import { t } from "../../i18n/appI18n";
import { displayOrDash } from "./types";

const { Title } = Typography;

const { TextArea } = Input;

interface ReceiverItem {
  id: string;
  patientName?: string;
  patientId?: string;
  finding?: string;
  severity?: string;
  status?: string;
  channel?: string;
  triggeredAt?: string;
  notifiedAt?: string;
  receiverName?: string;
  receiverDept?: string;
  receiverPhone?: string;
  content?: string;
  [key: string]: unknown;
}

export default function ReceiverPortalPage() {
  const [items, setItems] = useState<ReceiverItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [receiptItem, setReceiptItem] = useState<ReceiverItem | null>(null);
  const [receiptReadBack, setReceiptReadBack] = useState("");
  const [receiptComment, setReceiptComment] = useState("");
  const [acting, setActing] = useState(false);

  const loadData = useCallback(() => {
    setLoading(true);
    setLoadError(null);
    return criticalExtApi
      .getReceiverPortal()
      .then((res) => {
        if (res.success) {
          const list = Array.isArray(res.data)
            ? (res.data as unknown[])
            : ((res.data as { items?: unknown[] } | null)?.items ?? []);
          setItems(list as ReceiverItem[]);
          setLoadError(null);
        } else {
          setItems([]);
          setLoadError(res.error?.message ?? t("receiverPortal.loadFailed"));
        }
      })
      .catch((err: Error) => {
        setItems([]);
        setLoadError(err?.message ?? t("receiverPortal.networkError"));
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    criticalExtApi
      .getReceiverPortal()
      .then((res) => {
        if (cancelled) return;
        if (res.success) {
          const list = Array.isArray(res.data)
            ? (res.data as unknown[])
            : ((res.data as { items?: unknown[] } | null)?.items ?? []);
          setItems(list as ReceiverItem[]);
        } else {
          setLoadError(res.error?.message ?? t("receiverPortal.loadFailed"));
        }
      })
      .catch((err: Error) => {
        if (!cancelled)
          setLoadError(err?.message ?? t("receiverPortal.networkError"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const refresh = async () => {
    await invalidateApiCache("/critical-ext/receiver");
    await loadData();
  };

  // 确认接收 → PATCH /criticals/:id state=ACKNOWLEDGED (单步, 操作人取 JWT)
  const handleAcknowledge = async (item: ReceiverItem) => {
    const id = item.id ?? item.criticalId;
    if (!id) return;
    setActing(true);
    try {
      const res = await criticalApi.acknowledge(String(id));
      if (res.success) {
        message.success(
          t("receiverPortal.acknowledged", { name: item.patientName ?? id }),
        );
        await refresh();
      } else {
        message.error(res.error?.message ?? t("receiverPortal.ackFailed"));
      }
    } catch (err) {
      message.error((err as Error)?.message ?? t("receiverPortal.ackFailed"));
    }
    setActing(false);
  };

  // 临床回执 → POST /criticals/:id/clinical-receipt (必须复述原文)
  const openReceipt = (item: ReceiverItem) => {
    setReceiptItem(item);
    setReceiptReadBack("");
    setReceiptComment("");
  };

  const handleConfirmReceipt = async () => {
    const item = receiptItem;
    const id = item?.id ?? item?.criticalId;
    if (!id) return;
    if (receiptReadBack.trim().length < 4) {
      message.warning(t("cvModals.readBackRequired"));
      return;
    }
    setActing(true);
    try {
      const res = await criticalApi.clinicalReceipt(String(id), {
        readBackText: receiptReadBack.trim(),
        comment: receiptComment.trim() || undefined,
      });
      if (res.success) {
        message.success(t("receiverPortal.receiptSubmitted"));
        setReceiptItem(null);
        await refresh();
      } else {
        message.error(res.error?.message ?? t("receiverPortal.receiptFailed"));
      }
    } catch (err) {
      message.error(
        (err as Error)?.message ?? t("receiverPortal.receiptFailed"),
      );
    }
    setActing(false);
  };

  const columns = [
    {
      title: t("receiverPortal.colPatient"),
      dataIndex: "patientName",
      key: "patientName",
      render: (v: string, r: ReceiverItem) => (
        <div>
          <div style={{ fontWeight: 600 }}>{displayOrDash(v)}</div>
          {r.patientId && (
            <div style={{ fontSize: 12, color: "var(--text-muted, #94a3b8)" }}>
              {r.patientId}
            </div>
          )}
        </div>
      ),
    },
    {
      title: t("receiverPortal.colFinding"),
      dataIndex: "finding",
      key: "finding",
      render: (v: string) =>
        v ? (
          <span style={{ fontWeight: 600, color: "var(--color-error-600)" }}>
            {v}
          </span>
        ) : (
          "--"
        ),
    },
    {
      title: t("receiverPortal.colSeverity"),
      dataIndex: "severity",
      key: "severity",
      render: (v: string) => (
        <Tag
          color={
            String(v ?? "").includes("CRITICAL") || v === "危及生命"
              ? "red"
              : String(v ?? "").includes("URGENT") || v === "危急"
                ? "orange"
                : "gold"
          }
        >
          {v ?? "-"}
        </Tag>
      ),
    },
    {
      title: t("receiverPortal.colReceiver"),
      key: "receiver",
      render: (_: unknown, r: ReceiverItem) => (
        <div>
          <div style={{ fontSize: 12 }}>{r.receiverName ?? "-"}</div>
          <div style={{ fontSize: 12, color: "var(--text-muted, #94a3b8)" }}>
            {r.receiverDept ?? ""}
            {r.receiverPhone ? ` · ${r.receiverPhone}` : ""}
          </div>
        </div>
      ),
    },
    {
      title: t("receiverPortal.colTriggeredAt"),
      dataIndex: "triggeredAt",
      key: "triggeredAt",
      render: (v: string, r: ReceiverItem) =>
        String(v ?? r.notifiedAt ?? r.createdAt ?? "-")
          .replace("T", " ")
          .slice(0, 19),
    },
    {
      title: t("receiverPortal.colStatus"),
      dataIndex: "status",
      key: "status",
      render: (v: string) => {
        const st = String(v ?? "PENDING").toUpperCase();
        return (
          <Tag
            color={
              st === "PENDING"
                ? "red"
                : st === "ACKNOWLEDGED"
                  ? "blue"
                  : st === "RECEIPTED"
                    ? "green"
                    : "default"
            }
          >
            {v ?? "PENDING"}
          </Tag>
        );
      },
    },
    {
      title: t("receiverPortal.colActions"),
      key: "actions",
      render: (_: unknown, r: ReceiverItem) => {
        const st = String(r.status ?? r.state ?? "FOUND").toUpperCase();
        const canAck = ["NOTIFIED", "VOICE_CALLED", "ESCALATED"].includes(st);
        const canReceipt = st === "ACKNOWLEDGED";
        return (
          <div style={{ display: "flex", gap: 6 }}>
            {canAck && (
              <Button
                size="small"
                type="primary"
                icon={<CheckCircle size={12} />}
                loading={acting}
                onClick={() => void handleAcknowledge(r)}
              >
                {t("receiverPortal.acknowledge")}
              </Button>
            )}
            {canReceipt && (
              <Button
                size="small"
                type="primary"
                icon={<FileCheck size={12} />}
                loading={acting}
                onClick={() => openReceipt(r)}
              >
                {t("receiverPortal.clinicalReceipt")}
              </Button>
            )}
            {["RESOLVED", "CLOSED_LOOP", "CANCELLED"].includes(st) && (
              <Tag color={st === "CANCELLED" ? "default" : "green"}>
                {st === "CANCELLED"
                  ? t("criticalCompliance.cancelled")
                  : t("receiverPortal.completed")}
              </Tag>
            )}
          </div>
        );
      },
    },
  ];

  const pendingCount = items.filter(
    (i) =>
      ![
        "ACKNOWLEDGED",
        "RECEIPTED",
        "RESOLVED",
        "CLOSED_LOOP",
        "CANCELLED",
      ].includes(String(i.status ?? i.state ?? "").toUpperCase()),
  ).length;
  // [W3-C] 受控分页: 危急值通知列表
  const listPagination = usePagination(items, 10);

  return (
    <PageContainer padding={24}>
      <div
        style={{
          marginBottom: "var(--space-4, 16px)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "var(--space-2, 8px)",
          }}
        >
          <ShieldAlert size={22} style={{ color: "var(--color-error-600)" }} />
          <Title level={4} style={{ margin: 0 }}>
            {t("receiverPortal.title")}
          </Title>
          <Tag color="red">{t("receiverPortal.clinicalReceiptTag")}</Tag>
        </div>
        <Button
          icon={<RefreshCw size={14} />}
          onClick={() => void refresh()}
          loading={loading}
        >
          {t("receiverPortal.refresh")}
        </Button>
      </div>

      <StatCardGrid
        minWidth={200}
        gap={16}
        style={{ marginBottom: "var(--space-4, 16px)" }}
      >
        <StatCard
          title={t("receiverPortal.pendingNotifications")}
          value={pendingCount}
          color="error"
          icon={<Bell size={14} />}
        />
        <StatCard
          title={t("receiverPortal.todayNotifications")}
          value={items.length}
          icon={<ShieldAlert size={14} />}
        />
        <Card size="small">
          <div style={{ fontSize: 12, color: "var(--text-muted, #64748b)" }}>
            {t("receiverPortal.sourceHint")}
          </div>
        </Card>
      </StatCardGrid>

      {loadError && (
        <Alert
          type="error"
          showIcon
          message={loadError}
          style={{ marginBottom: "var(--space-4, 16px)" }}
        />
      )}

      <Card title={t("receiverPortal.listTitle")} size="small">
        {loading ? (
          <div
            style={{ textAlign: "center", padding: "var(--space-10, 40px)" }}
          >
            <Spin />
          </div>
        ) : items.length === 0 ? (
          <Empty
            description={
              loadError
                ? t("receiverPortal.loadFailed")
                : t("receiverPortal.noPending")
            }
            image={<Inbox size={48} color="#94a3b8" />}
          />
        ) : (
          <DataTable
            dataSource={listPagination.pageData}
            columns={columns}
            rowKey={(r) => String(r.id ?? r.criticalId ?? "")}
            pagination={listPagination.pagination}
            scroll={{ x: "max-content" }}
          />
        )}
      </Card>

      {/* 临床回执 Modal */}
      <Modal
        title={t("receiverPortal.clinicalReceipt")}
        open={!!receiptItem}
        onOk={() => void handleConfirmReceipt()}
        onCancel={() => setReceiptItem(null)}
        confirmLoading={acting}
        okText={t("receiverPortal.submitReceipt")}
        cancelText={t("receiverPortal.cancel")}
      >
        {receiptItem && (
          <div>
            <div
              style={{
                marginBottom: "var(--space-3, 12px)",
                padding: "10px 12px",
                background: "var(--color-error-bg)",
                borderRadius: 8,
                border: "1px solid var(--color-error-border)",
              }}
            >
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  color: "var(--color-error-600)",
                }}
              >
                {receiptItem.patientName ?? t("receiverPortal.unknownPatient")}{" "}
                · {receiptItem.finding ?? t("receiverPortal.criticalValue")}
              </div>
              <div
                style={{
                  fontSize: 12,
                  color: "var(--text-muted, #64748b)",
                  marginTop: 2,
                }}
              >
                {receiptItem.id ?? ""}
              </div>
            </div>
            <div style={{ marginBottom: "var(--space-3, 12px)" }}>
              <div
                style={{
                  marginBottom: "var(--space-1, 4px)",
                  fontSize: 12,
                  color: "#666",
                }}
              >
                {t("cvModals.readBackLabel")}
              </div>
              <TextArea
                rows={3}
                value={receiptReadBack}
                onChange={(e) => setReceiptReadBack(e.target.value)}
                placeholder={t("cvModals.readBackPlaceholder")}
              />
              <div
                style={{
                  fontSize: 11,
                  color: "var(--text-muted, #64748b)",
                  marginTop: "var(--space-1, 4px)",
                }}
              >
                {t("cvModals.readBackHint")}
              </div>
            </div>
            <div style={{ marginBottom: "var(--space-3, 12px)" }}>
              <div
                style={{
                  marginBottom: "var(--space-1, 4px)",
                  fontSize: 12,
                  color: "#666",
                }}
              >
                {t("receiverPortal.clinicalComment")}
              </div>
              <TextArea
                rows={3}
                value={receiptComment}
                onChange={(e) => setReceiptComment(e.target.value)}
                placeholder={t("receiverPortal.clinicalCommentPlaceholder")}
              />
            </div>
          </div>
        )}
      </Modal>
    </PageContainer>
  );
}

/**
 * @deprecated [v3.0.6.11-104 Wave 5B] 危急值多入口收敛: 本页面已内嵌为 `/critical-value` 的 "5步闭环" Tab。
 * 旧路由 `/critical-value-5step` 保留 redirect → `/critical-value?tab=5step`。请勿新增直接引用。
 */
/**
 * G005 RIS v3.0.6 - 危急值5步工作流页面
 * 5节点闭环: 发现 → 电话通知 → 临床确认 → 临床回执 → 闭环完成
 * [G005-P0] 各步骤动作接真 API,闭环统一走 PATCH /criticals/:id state=CLOSED_LOOP
 */
import React, { useState, useEffect, useCallback } from "react";
import {
  Card,
  Steps,
  Button,
  Tag,
  Alert,
  Descriptions,
  Modal,
  Input,
  message,
  Spin,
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
  Phone,
  CheckCircle,
  FileCheck,
  Archive,
  AlertTriangle,
  RefreshCw,
  Inbox,
} from "lucide-react";
import { criticalApi } from "../../services/api/criticalApi";
import { t } from "../../i18n/appI18n";

const { Title } = Typography;

const { TextArea } = Input;

interface CriticalValue5Step {
  id: string;
  patientName: string;
  finding: string;
  severity: string;
  currentStep: number;
  cancelled?: boolean;
  statusLabel?: string;
  steps: {
    discovered: { done: boolean; time?: string; user?: string };
    voiceCall: { done: boolean; time?: string; user?: string; phone?: string };
    acknowledged: { done: boolean; time?: string; user?: string };
    receipted: {
      done: boolean;
      time?: string;
      user?: string;
      comment?: string;
      readBackText?: string;
      readBackBy?: string;
    };
    closed: { done: boolean; time?: string; user?: string };
  };
}

const STEP_CONFIG = [
  {
    titleKey: "cv5.stepDiscovered",
    icon: AlertTriangle,
    color: "var(--color-error-600)",
    descKey: "cv5.stepDiscoveredDesc",
  },
  {
    titleKey: "cv5.stepNotified",
    icon: Phone,
    color: "#ea580c",
    descKey: "cv5.stepNotifiedDesc",
  },
  {
    titleKey: "cv5.stepConfirmed",
    icon: CheckCircle,
    color: "var(--color-warning-700)",
    descKey: "cv5.stepConfirmedDesc",
  },
  {
    titleKey: "cv5.stepReceipt",
    icon: FileCheck,
    color: "var(--color-success-800)",
    descKey: "cv5.stepReceiptDesc",
  },
  {
    titleKey: "cv5.stepClosed",
    icon: Archive,
    color: "var(--color-primary-600)",
    descKey: "cv5.stepClosedDesc",
  },
];

export default function CriticalValue5StepPage() {
  const [data, setData] = useState<CriticalValue5Step[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<CriticalValue5Step | null>(null);
  const [showActionModal, setShowActionModal] = useState(false);
  const [actionType, setActionType] = useState<string>("");
  const [actionNote, setActionNote] = useState("");
  const [actionReadBack, setActionReadBack] = useState("");
  const [actionPhone, setActionPhone] = useState("");
  const [actionLoading, setActionLoading] = useState(false);

  const loadData = useCallback(() => {
    setLoading(true);
    return criticalApi
      .getValue5StepList()
      .then((res) => {
        if (res.success && res.data && Array.isArray(res.data.items)) {
          setData(res.data.items as CriticalValue5Step[]);
        }
      })
      .catch((err: Error) => {
        console.error("[F04]", err);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    criticalApi
      .getValue5StepList()
      .then((res) => {
        if (
          !cancelled &&
          res.success &&
          res.data &&
          Array.isArray(res.data.items)
        ) {
          setData(res.data.items as CriticalValue5Step[]);
        }
      })
      .catch((err: Error) => {
        console.error("[F04]", err);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const stats = {
    total: data.length,
    step1: data.filter((d) => d.currentStep === 0).length,
    step2: data.filter((d) => d.currentStep === 1).length,
    step3: data.filter((d) => d.currentStep === 2).length,
    step4: data.filter((d) => d.currentStep === 3).length,
    step5: data.filter((d) => d.currentStep === 4).length,
    // [v3.0.6.32-1] 已完成 = 已走到闭环终点 (currentStep 5), 作废不计; 此前误用 step5 (待闭环)
    done: data.filter((d) => d.currentStep >= 5 && !d.cancelled).length,
  };

  const handleAction = (item: CriticalValue5Step, type: string) => {
    setSelected(item);
    setActionType(type);
    setActionNote("");
    setActionReadBack("");
    setActionPhone("");
    setShowActionModal(true);
  };

  // [v3.0.6.17-4] 单步动作: 每次只推进一个合法状态, 操作人由后端 JWT 决定
  const confirmAction = async () => {
    if (!selected) return;
    setActionLoading(true);
    try {
      let res;
      if (actionType === "voiceCall") {
        res = await criticalApi.voiceCall(selected.id, {
          phoneNumber: actionPhone,
        });
      } else if (actionType === "notify") {
        res = await criticalApi.notify(selected.id);
      } else if (actionType === "acknowledge") {
        res = await criticalApi.acknowledge(selected.id);
      } else if (actionType === "receipt") {
        if (!actionReadBack.trim()) {
          message.warning(t("cvModals.readBackRequired"));
          return;
        }
        res = await criticalApi.clinicalReceipt(selected.id, {
          readBackText: actionReadBack.trim(),
          comment: actionNote || undefined,
        });
      } else if (actionType === "resolving") {
        res = await criticalApi.resolving(selected.id);
      }
      if (res?.success) {
        message.success(t("cv5.actionSuccess"));
        setShowActionModal(false);
        await loadData();
      } else {
        message.error(res?.error?.message ?? t("cv5.actionFailed"));
      }
    } catch (err) {
      message.error((err as Error)?.message ?? t("cv5.actionFailed"));
    } finally {
      setActionLoading(false);
    }
  };

  const columns = [
    {
      title: t("cv5.colId"),
      dataIndex: "id",
      key: "id",
      render: (id: string) => (
        <span style={{ fontFamily: "monospace", fontSize: 12 }}>{id}</span>
      ),
    },
    {
      title: t("cv5.colPatient"),
      dataIndex: "patientName",
      key: "patientName",
    },
    {
      title: t("cv5.colFinding"),
      dataIndex: "finding",
      key: "finding",
      render: (f: string) => (
        <span style={{ fontWeight: 600, color: "var(--color-error-600)" }}>
          {f}
        </span>
      ),
    },
    {
      title: t("cv5.colSeverity"),
      dataIndex: "severity",
      key: "severity",
      render: (s: string) => (
        <Tag
          color={s === "危及生命" ? "red" : s === "危急" ? "orange" : "gold"}
        >
          {s}
        </Tag>
      ),
    },
    {
      title: t("cv5.colStep"),
      key: "step",
      render: (_: unknown, record: CriticalValue5Step) => {
        // [v3.0.6.32-1] currentStep=5 已超出 5 个节点 (STEP_CONFIG 无此项), 此前显示「未知」
        const label = record.cancelled
          ? t("criticalCompliance.cancelled")
          : record.currentStep >= STEP_CONFIG.length
            ? t("cv5.stepClosed")
            : t(STEP_CONFIG[record.currentStep]?.titleKey ?? "cv5.unknown");
        return (
          <Tag
            color={
              record.cancelled
                ? "default"
                : record.currentStep >= STEP_CONFIG.length
                  ? "green"
                  : STEP_CONFIG[record.currentStep]?.color ||
                    "var(--color-gray-600)"
            }
          >
            {label}
          </Tag>
        );
      },
    },
    {
      title: t("cv5.colActions"),
      key: "actions",
      render: (_: unknown, record: CriticalValue5Step) => {
        // [v3.0.6.17-4] 作废≠闭环; 每步只给当前态合法的单步动作
        if (record.cancelled) {
          return <Tag>{t("criticalCompliance.cancelled")}</Tag>;
        }
        if (record.currentStep >= 5) {
          return <Tag color="green">{t("criticalCompliance.closedLoop")}</Tag>;
        }
        if (record.currentStep === 4) {
          return (
            <Button
              size="small"
              type="primary"
              icon={<CheckCircle size={12} />}
              onClick={() => handleAction(record, "resolving")}
            >
              {t("cv5.startProcessing")}
            </Button>
          );
        }
        if (record.currentStep === 3) {
          return (
            <Button
              size="small"
              type="primary"
              icon={<FileCheck size={12} />}
              onClick={() => handleAction(record, "receipt")}
            >
              {t("cv5.receipt")}
            </Button>
          );
        }
        if (record.currentStep === 2) {
          return (
            <Button
              size="small"
              type="primary"
              icon={<CheckCircle size={12} />}
              onClick={() => handleAction(record, "acknowledge")}
            >
              {t("cv5.acknowledge")}
            </Button>
          );
        }
        if (record.currentStep === 1) {
          return (
            <div style={{ display: "flex", gap: "var(--space-1, 4px)" }}>
              <Button
                size="small"
                icon={<Phone size={12} />}
                onClick={() => handleAction(record, "voiceCall")}
              >
                {t("cv5.notify")}
              </Button>
              <Button
                size="small"
                type="primary"
                icon={<CheckCircle size={12} />}
                onClick={() => handleAction(record, "acknowledge")}
              >
                {t("cv5.acknowledge")}
              </Button>
            </div>
          );
        }
        return (
          <div style={{ display: "flex", gap: "var(--space-1, 4px)" }}>
            <Button
              size="small"
              type="primary"
              icon={<Phone size={12} />}
              onClick={() => handleAction(record, "notify")}
            >
              {t("cv5.notify")}
            </Button>
            <Button
              size="small"
              icon={<Phone size={12} />}
              onClick={() => handleAction(record, "voiceCall")}
            >
              {t("cv5.phoneCall")}
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <PageContainer padding={24}>
      <div
        style={{
          marginBottom: "var(--space-4, 16px)",
          display: "flex",
          alignItems: "center",
          gap: "var(--space-2, 8px)",
        }}
      >
        <ShieldAlert size={22} style={{ color: "var(--color-error-600)" }} />
        <Title level={4} style={{ margin: 0 }}>
          {t("cv5.title")}
        </Title>
        <Tag color="red">{t("cv5.loopTag")}</Tag>
      </div>

      {/* 5步流程图 */}
      <Card size="small" style={{ marginBottom: "var(--space-4, 16px)" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "8px 0",
          }}
        >
          {STEP_CONFIG.map((step, idx) => {
            const Icon = step.icon;
            return (
              <React.Fragment key={step.titleKey}>
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <div
                    style={{
                      width: 48,
                      height: 48,
                      borderRadius: "50%",
                      background: `${step.color}15`,
                      border: `2px solid ${step.color}`,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Icon size={20} style={{ color: step.color }} />
                  </div>
                  <div
                    style={{ fontSize: 12, fontWeight: 700, color: step.color }}
                  >
                    {t(step.titleKey)}
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      color: "var(--text-muted, #94a3b8)",
                      textAlign: "center",
                      maxWidth: 80,
                    }}
                  >
                    {t(step.descKey)}
                  </div>
                </div>
                {idx < STEP_CONFIG.length - 1 && (
                  <div
                    style={{
                      flex: 1,
                      height: 2,
                      background: "var(--border-color)",
                      margin: "0 4px",
                      marginBottom: "var(--space-10, 40px)",
                    }}
                  />
                )}
              </React.Fragment>
            );
          })}
        </div>
      </Card>

      {/* 统计 */}
      <StatCardGrid
        minWidth={200}
        gap={16}
        style={{ marginBottom: "var(--space-4, 16px)" }}
      >
        <StatCard title={t("cv5.statTotal")} value={stats.total} />
        <StatCard
          title={t("cv5.statToNotify")}
          value={stats.step2}
          color="error"
          icon={<Phone size={14} />}
        />
        <StatCard
          title={t("cv5.statToConfirm")}
          value={stats.step3}
          color="warning"
          icon={<CheckCircle size={14} />}
        />
        <StatCard
          title={t("cv5.statToReceipt")}
          value={stats.step4}
          color="success"
          icon={<FileCheck size={14} />}
        />
        <StatCard
          title={t("cv5.statToClose")}
          value={stats.step5}
          color="primary"
          icon={<Archive size={14} />}
        />
        <StatCard
          title={t("cv5.statDone")}
          value={stats.done}
          color="success"
          icon={<CheckCircle size={14} />}
        />
      </StatCardGrid>

      {/* 列表 */}
      <Card
        title={t("cv5.listTitle")}
        extra={
          <Button
            icon={<RefreshCw size={14} />}
            onClick={loadData}
            loading={loading}
          >
            {t("cv5.refresh")}
          </Button>
        }
      >
        {loading ? (
          <div
            style={{ textAlign: "center", padding: "var(--space-10, 40px)" }}
          >
            <Spin />
          </div>
        ) : data.length === 0 ? (
          <Empty
            description={t("cv5.empty")}
            image={<Inbox size={48} color="var(--color-gray-600)" />}
          />
        ) : (
          <DataTable
            dataSource={data}
            columns={columns}
            rowKey="id"
            pagination={false}
          />
        )}
      </Card>

      {/* 详情侧边栏 */}
      {selected && (
        <Card
          title={`${t("cv5.detail")} - ${selected.id}`}
          style={{ marginTop: "var(--space-4, 16px)" }}
        >
          <Descriptions bordered column={2} size="small">
            <Descriptions.Item label={t("cv5.colPatient")}>
              {selected.patientName}
            </Descriptions.Item>
            <Descriptions.Item label={t("cv5.colSeverity")}>
              <Tag color={selected.severity === "危及生命" ? "red" : "orange"}>
                {selected.severity}
              </Tag>
            </Descriptions.Item>
            <Descriptions.Item label={t("cv5.colFinding")} span={2}>
              {selected.finding}
            </Descriptions.Item>
          </Descriptions>

          <div style={{ marginTop: "var(--space-4, 16px)" }}>
            <h4>{t("cv5.progress")}</h4>
            <Steps
              current={selected.currentStep}
              orientation="vertical"
              size="small"
              items={STEP_CONFIG.map((step, idx) => {
                const stepData = Object.values(selected.steps)[idx];
                return {
                  title: (
                    <span style={{ fontWeight: 600 }}>
                      {selected.cancelled && idx === 4
                        ? t("criticalCompliance.cancelled")
                        : t(step.titleKey)}
                    </span>
                  ),
                  description: stepData?.done ? (
                    <div style={{ fontSize: 12, color: "#666" }}>
                      {stepData.time && (
                        <div>
                          {t("cv5.time")}: {stepData.time}
                        </div>
                      )}
                      {stepData.user && (
                        <div>
                          {t("cv5.operator")}: {stepData.user}
                        </div>
                      )}
                      {"phone" in stepData && stepData.phone && (
                        <div>
                          {t("cv5.phone")}: {stepData.phone}
                        </div>
                      )}
                      {"comment" in stepData && stepData.comment && (
                        <div>
                          {t("cv5.note")}: {stepData.comment}
                        </div>
                      )}
                      {"readBackText" in stepData && stepData.readBackText && (
                        <div>
                          {t("criticalCompliance.readBack")}:{" "}
                          {stepData.readBackText}
                        </div>
                      )}
                    </div>
                  ) : (
                    <span style={{ color: "#999", fontSize: 12 }}>
                      {t("cv5.pending")}
                    </span>
                  ),
                  status:
                    selected.cancelled && idx === 4
                      ? "error"
                      : stepData?.done
                        ? "finish"
                        : idx === selected.currentStep
                          ? "process"
                          : "wait",
                  icon:
                    selected.cancelled && idx === 4 ? (
                      <AlertTriangle size={14} />
                    ) : stepData?.done ? (
                      <CheckCircle size={14} />
                    ) : undefined,
                };
              })}
            />
          </div>

          <div
            style={{
              marginTop: "var(--space-4, 16px)",
              display: "flex",
              gap: "var(--space-2, 8px)",
              flexWrap: "wrap",
            }}
          >
            {/* [v3.0.6.17-4] 单步动作, 与列表动作列一致; 作废/已闭环不再给动作 */}
            {selected.cancelled ? (
              <Tag>{t("criticalCompliance.cancelled")}</Tag>
            ) : selected.currentStep >= 5 ? (
              <Tag color="green">{t("criticalCompliance.closedLoop")}</Tag>
            ) : selected.currentStep === 4 ? (
              <Button
                type="primary"
                icon={<CheckCircle size={14} />}
                onClick={() => handleAction(selected, "resolving")}
              >
                {t("cv5.startProcessing")}
              </Button>
            ) : selected.currentStep === 3 ? (
              <Button
                type="primary"
                icon={<FileCheck size={14} />}
                onClick={() => handleAction(selected, "receipt")}
              >
                {t("cv5.receipt")}
              </Button>
            ) : selected.currentStep === 2 ? (
              <Button
                type="primary"
                icon={<CheckCircle size={14} />}
                onClick={() => handleAction(selected, "acknowledge")}
              >
                {t("cv5.acknowledge")}
              </Button>
            ) : selected.currentStep === 1 ? (
              <>
                <Button
                  icon={<Phone size={14} />}
                  onClick={() => handleAction(selected, "voiceCall")}
                >
                  {t("cv5.notify")}
                </Button>
                <Button
                  type="primary"
                  icon={<CheckCircle size={14} />}
                  onClick={() => handleAction(selected, "acknowledge")}
                >
                  {t("cv5.acknowledge")}
                </Button>
              </>
            ) : (
              <>
                <Button
                  type="primary"
                  icon={<Phone size={14} />}
                  onClick={() => handleAction(selected, "notify")}
                >
                  {t("cv5.notify")}
                </Button>
                <Button
                  icon={<Phone size={14} />}
                  onClick={() => handleAction(selected, "voiceCall")}
                >
                  {t("cv5.phoneCall")}
                </Button>
              </>
            )}
            <Button onClick={() => setSelected(null)}>{t("cv5.cancel")}</Button>
          </div>
        </Card>
      )}

      {/* 操作模态框 */}
      <Modal
        title={
          actionType === "voiceCall" || actionType === "notify"
            ? t("cv5.notify")
            : actionType === "acknowledge"
              ? t("cv5.confirmClinical")
              : actionType === "receipt"
                ? t("cv5.receipt")
                : t("cv5.startProcessing")
        }
        open={showActionModal}
        onOk={() => void confirmAction()}
        onCancel={() => setShowActionModal(false)}
        confirmLoading={actionLoading}
        okButtonProps={
          actionType === "receipt"
            ? { disabled: actionReadBack.trim().length < 4 }
            : undefined
        }
      >
        {actionType === "voiceCall" && (
          <div>
            <div style={{ marginBottom: "var(--space-3, 12px)" }}>
              <div
                style={{
                  marginBottom: "var(--space-1, 4px)",
                  fontSize: 12,
                  color: "#666",
                }}
              >
                {t("cv5.contactPhone")}
              </div>
              <Input
                value={actionPhone}
                onChange={(e) => setActionPhone(e.target.value)}
                placeholder={t("cv5.contactPhonePlaceholder")}
              />
            </div>
            <Alert title={t("cv5.notifyAlert")} type="info" showIcon />
          </div>
        )}
        {actionType === "notify" && (
          <Alert title={t("cv5.notifyAlert")} type="info" showIcon />
        )}
        {actionType === "acknowledge" && (
          <Alert
            title={t("cv5.confirmClinical")}
            description={t("cvModals.readBackHint")}
            type="info"
            showIcon
          />
        )}
        {actionType === "receipt" && (
          <div>
            <div
              style={{
                marginBottom: "var(--space-3, 12px)",
                padding: "10px 12px",
                background: "var(--color-error-bg)",
                border: "1px solid var(--color-error-border)",
                borderRadius: 8,
                fontSize: 12,
                color: "var(--color-error-600)",
              }}
            >
              {selected?.finding}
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
                value={actionReadBack}
                onChange={(e) => setActionReadBack(e.target.value)}
                placeholder={t("cvModals.readBackPlaceholder")}
              />
            </div>
            <div style={{ marginBottom: "var(--space-3, 12px)" }}>
              <div
                style={{
                  marginBottom: "var(--space-1, 4px)",
                  fontSize: 12,
                  color: "#666",
                }}
              >
                {t("cv5.clinicalNote")}
              </div>
              <TextArea
                rows={2}
                value={actionNote}
                onChange={(e) => setActionNote(e.target.value)}
                placeholder={t("cv5.clinicalNotePlaceholder")}
              />
            </div>
          </div>
        )}
        {actionType === "resolving" && (
          <Alert title={t("cv5.startProcessing")} type="info" showIcon />
        )}
      </Modal>
    </PageContainer>
  );
}

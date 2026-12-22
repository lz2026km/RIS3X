// [v3.0.6.8-53] 口腔 AI 辅助诊断页面
// [v3.0.6.11-60] Batch 3: dentalApi 检测 + AI 检测记录列表 + 结果卡片
import React, { useCallback, useEffect, useState } from "react";
import {
  Card,
  Space,
  Tag,
  Button,
  Row,
  Col,
  message,
  Divider,
  Alert,
  Tabs,
  Empty,
  Modal,
  Spin,
  Progress,
  Badge,
  Descriptions,
} from "antd";
import {
  Brain,
  CheckCircle2,
  Scan,
  Eye,
  RefreshCw,
  History,
  Sparkles,
} from "lucide-react";
import { dentalApi } from "../../services/api/dentalApi";
import { usePagination } from "../../hooks/usePagination";
import { t } from "../../i18n/appI18n";
import { errorMessage } from "../../utils/format";
import {
  DataTable,
  PageContainer,
  StatCard,
  StatCardGrid,
} from "../../components/common";

interface AiFindingRecord {
  id: string;
  patientName?: string;
  type?: string;
  toothNo?: string;
  finding?: string;
  confidence?: number;
  status?: string;
  createdAt?: string;
}

interface DetectionResult {
  type: string;
  label: string;
  tags: React.ReactNode[];
  summary: string;
}

/** 口腔 AI 推理结果 (各检测端点字段不同, 此处取并集的最小公共形状) */
interface DentalAiInferenceData {
  model?: string;
  periapicalIndex?: number;
  rcpScore?: number;
  confidence?: number;
  boneLoss?: { maxilla?: number; mandible?: number };
  detections?: Array<{
    toothNo?: string;
    surface?: string;
    confidence: number;
  }>;
  canals?: Array<{ toothNo?: string; canalCount?: number }>;
  findings?: Array<{ risk?: string; location?: string; type?: string }>;
}

const TYPE_META: Record<string, { color: string }> = {
  caries: { color: "orange" },
  periapical: { color: "gold" },
  boneloss: { color: "lime" },
  rootcanal: { color: "purple" },
  oral: { color: "cyan" },
};

const TYPE_ORDER = ["caries", "periapical", "boneloss", "rootcanal", "oral"];

const typeLabel = (key: string) => t(`w9d.dentalAi.type.${key}`);

export const DentalAIPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState("caries");
  const [loading, setLoading] = useState(false);
  const [findings, setFindings] = useState<AiFindingRecord[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [error, setError] = useState("");
  const [results, setResults] = useState<
    Record<string, DetectionResult | null>
  >({});
  const [detail, setDetail] = useState<AiFindingRecord | null>(null);
  const { pageData: findingPageData, pagination: findingPagination } =
    usePagination(findings, 8);

  const loadFindings = useCallback(async () => {
    setListLoading(true);
    setError("");
    try {
      const res = await dentalApi.listAiFindings();
      if (res.success && Array.isArray(res.data)) setFindings(res.data);
      else setError(res.error?.message ?? t("dentalAi.loadFindingsFailed"));
    } catch (err) {
      console.error("[DentalAI] loadFindings:", err);
      setError(t("dentalAi.loadFindingsFailed"));
    } finally {
      setListLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFindings();
  }, [loadFindings]);

  const buildResult = (
    key: string,
    data: DentalAiInferenceData,
  ): DetectionResult => {
    if (key === "caries") {
      const tags = (data?.detections ?? []).map((d, i: number) => (
        <Tag key={i} color="orange">
          {d.toothNo}-{d.surface} ({(d.confidence * 100).toFixed(0)}%)
        </Tag>
      ));
      return {
        type: key,
        label: typeLabel(key),
        tags,
        summary: t("w9d.dentalAi.cariesSummary", {
          count: tags.length,
          model: data?.model ?? "-",
        }),
      };
    }
    if (key === "periapical") {
      return {
        type: key,
        label: typeLabel(key),
        tags: [
          <Tag key="pi" color="orange">
            PI: {data?.periapicalIndex}
          </Tag>,
          <Tag key="rcp" color="blue">
            RCP: {data?.rcpScore}
          </Tag>,
        ],
        summary: t("w9d.dentalAi.periapicalSummary", {
          index: data?.periapicalIndex ?? "-",
          confidence: ((data?.confidence ?? 0) * 100).toFixed(0),
        }),
      };
    }
    if (key === "boneloss") {
      return {
        type: key,
        label: typeLabel(key),
        tags: [
          <Tag key="mx" color="orange">
            {t("dentalAi.maxilla")}: {data?.boneLoss?.maxilla}%
          </Tag>,
          <Tag key="md" color="blue">
            {t("dentalAi.mandible")}: {data?.boneLoss?.mandible}%
          </Tag>,
        ],
        summary: t("w9d.dentalAi.boneLossSummary", {
          confidence: ((data?.confidence ?? 0) * 100).toFixed(0),
        }),
      };
    }
    if (key === "rootcanal") {
      const tags = (data?.canals ?? []).map((c, i: number) => (
        <Tag key={i} color="purple">
          {c.toothNo} ({c.canalCount}
          {t("dentalAi.canalUnit")})
        </Tag>
      ));
      return {
        type: key,
        label: typeLabel(key),
        tags,
        summary: t("w9d.dentalAi.rootCanalSummary", { count: tags.length }),
      };
    }
    const tags = (data?.findings ?? []).map((f, i: number) => (
      <Tag
        key={i}
        color={
          f.risk === "moderate" ? "orange" : f.risk === "high" ? "red" : "green"
        }
      >
        {f.location}: {f.type}
      </Tag>
    ));
    return {
      type: key,
      label: typeLabel(key),
      tags,
      summary: t("w9d.dentalAi.oralSummary", { count: tags.length }),
    };
  };

  const handleInfer = async (key: string) => {
    setActiveTab(key);
    setLoading(true);
    try {
      let res;
      if (key === "caries") res = await dentalApi.detectCaries({});
      else if (key === "periapical") res = await dentalApi.gradePeriapical({});
      else if (key === "boneloss") res = await dentalApi.measureBoneLoss({});
      else if (key === "rootcanal") res = await dentalApi.detectRootCanal({});
      else res = await dentalApi.screenOralCavity({});
      if (res.success && res.data) {
        setResults((prev) => ({ ...prev, [key]: buildResult(key, res.data) }));
        const finding = await dentalApi.createAiFinding({
          type: key,
          patientName: "当前患者",
          finding: buildResult(key, res.data).summary,
          confidence: 0.85,
          status: "pending",
        });
        if (finding.success) void loadFindings();
        message.success(t("w9d.dentalAi.inferDone", { type: typeLabel(key) }));
      } else {
        message.error(res.error?.message ?? t("dentalAi.detectFailed"));
      }
    } catch (e) {
      message.error(errorMessage(e) ?? t("dentalAi.serviceUnavailable"));
    } finally {
      setLoading(false);
    }
  };

  const confirmedCount = findings.filter(
    (f) => f.status === "confirmed",
  ).length;

  // [W3-C] 复核/确认: 接 dentalApi.updateAiFinding (PATCH /dental/ai-findings/:id)
  const updateFindingStatus = async (
    r: AiFindingRecord,
    status: "confirmed" | "rejected" | "pending",
  ) => {
    try {
      const res = await dentalApi.updateAiFinding(r.id, {
        status,
        reviewedBy: "当前医生",
        note:
          status === "confirmed"
            ? "医生确认 AI 发现"
            : status === "rejected"
              ? "医生驳回 AI 发现"
              : "提交复核",
      });
      if (res.success) {
        setFindings((prev) =>
          prev.map((f) => (f.id === r.id ? { ...f, status } : f)),
        );
        message.success(
          status === "confirmed"
            ? t("dentalAi.confirmedFinding")
            : status === "rejected"
              ? t("dentalAi.rejectedFinding")
              : t("dentalAi.submittedReview"),
        );
        setDetail(null);
      } else {
        message.error(res.error?.message ?? t("dentalAi.operationFailed"));
      }
    } catch (e) {
      message.error(errorMessage(e) ?? t("dentalAi.serviceUnavailable"));
    }
  };

  return (
    <PageContainer padding={24}>
      <Space style={{ marginBottom: "var(--space-4, 16px)" }} wrap>
        <Brain size={20} color="#722ed1" />
        <span style={{ fontSize: 18, fontWeight: 600 }}>
          {t("dentalAi.title")}
        </span>
        <Tag color="cyan">v3.0.6.11-60</Tag>
        <Tag color="magenta">{t("dentalAi.hybridInference")}</Tag>
        <Button
          size="small"
          icon={<RefreshCw size={12} />}
          onClick={() => void loadFindings()}
          loading={listLoading}
        >
          {t("dentalAi.refreshRecords")}
        </Button>
      </Space>

      {error && (
        <Alert
          type="error"
          showIcon
          message={error}
          style={{ marginBottom: "var(--space-4, 16px)" }}
        />
      )}

      <StatCardGrid
        minWidth={200}
        gap={16}
        style={{ marginBottom: "var(--space-4, 16px)" }}
      >
        <StatCard
          title={t("dentalAi.records")}
          value={findings.length}
          icon={<History size={14} />}
        />
        <StatCard
          title={t("dentalAi.confirmed")}
          value={confirmedCount}
          icon={<CheckCircle2 size={14} />}
          color="success"
        />
        <StatCard
          title={t("dentalAi.pendingReview")}
          value={findings.filter((f) => f.status !== "confirmed").length}
          color="warning"
        />
        <StatCard
          title={t("dentalAi.avgConfidence")}
          value={
            findings.length
              ? `${Math.round((findings.reduce((s, f) => s + (f.confidence ?? 0), 0) / findings.length) * 100)}%`
              : "-"
          }
          icon={<Sparkles size={14} />}
        />
      </StatCardGrid>

      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        items={[
          { key: "detect", label: t("dentalAi.detectTab") },
          {
            key: "records",
            label: t("w9d.dentalAi.recordsTab", { count: findings.length }),
          },
        ]}
        style={{ marginBottom: "var(--space-4, 16px)" }}
      />

      {activeTab === "detect" && (
        <Row gutter={16}>
          {TYPE_ORDER.map((key) => {
            const meta = TYPE_META[key] ?? { color: "default" };
            const result = results[key];
            return (
              <Col
                span={8}
                key={key}
                style={{ marginBottom: "var(--space-4, 16px)" }}
              >
                <Card
                  size="small"
                  title={
                    <Space>
                      <Scan size={12} color={meta.color} />
                      {typeLabel(key)}
                    </Space>
                  }
                  extra={
                    <Button
                      size="small"
                      type="primary"
                      loading={loading && activeTab === key}
                      icon={<Scan size={12} />}
                      onClick={() => void handleInfer(key)}
                    >
                      {t("dentalAi.run")}
                    </Button>
                  }
                >
                  {result ? (
                    <>
                      <div style={{ marginBottom: "var(--space-2, 8px)" }}>
                        {result.tags}
                      </div>
                      <Alert
                        type="success"
                        showIcon
                        message={result.summary}
                        style={{ fontSize: 12 }}
                      />
                    </>
                  ) : (
                    <Empty
                      image={Empty.PRESENTED_IMAGE_SIMPLE}
                      description={t("dentalAi.notRun")}
                      style={{ margin: "8px 0" }}
                    />
                  )}
                </Card>
              </Col>
            );
          })}
        </Row>
      )}

      {activeTab === "records" && (
        <Card
          size="small"
          title={
            <Space>
              <History size={14} />
              {t("dentalAi.recordsTitle")}
            </Space>
          }
        >
          <Spin spinning={listLoading}>
            <DataTable
              dataSource={findingPageData}
              rowKey="id"
              pagination={findingPagination}
              columns={[
                {
                  title: "ID",
                  dataIndex: "id",
                  render: (v: string) => (
                    <span style={{ fontFamily: "monospace", fontSize: 12 }}>
                      {v}
                    </span>
                  ),
                },
                {
                  title: t("dentalAi.patient"),
                  dataIndex: "patientName",
                  render: (v?: string) => v ?? "—",
                },
                {
                  title: t("dentalAi.type"),
                  dataIndex: "type",
                  render: (type: string) => (
                    <Tag color={TYPE_META[type]?.color ?? "default"}>
                      {typeLabel(type)}
                    </Tag>
                  ),
                },
                {
                  title: t("dentalAi.toothNo"),
                  dataIndex: "toothNo",
                  render: (v?: string) =>
                    v && v !== "-" ? <Tag color="blue">#{v}</Tag> : "—",
                },
                {
                  title: t("dentalAi.finding"),
                  dataIndex: "finding",
                  ellipsis: true,
                },
                {
                  title: t("dentalAi.confidence"),
                  dataIndex: "confidence",
                  render: (c: number) => (
                    <Progress
                      percent={Math.round((c ?? 0) * 100)}
                      size="small"
                    />
                  ),
                },
                {
                  title: t("dentalAi.status"),
                  dataIndex: "status",
                  render: (s: string) => (
                    <Badge
                      status={s === "confirmed" ? "success" : "processing"}
                      text={
                        s === "confirmed"
                          ? t("dentalAi.confirmed")
                          : t("dentalAi.pendingReview")
                      }
                    />
                  ),
                },
                {
                  title: t("dentalAi.time"),
                  dataIndex: "createdAt",
                  render: (v: string) => (
                    <span
                      style={{ fontSize: 12, color: "var(--text-secondary)" }}
                    >
                      {v ? v.replace("T", " ").slice(0, 19) : "-"}
                    </span>
                  ),
                },
                {
                  title: t("dentalAi.actions"),
                  render: (_, r: AiFindingRecord) => (
                    <Button
                      size="small"
                      icon={<Eye size={12} />}
                      onClick={() => setDetail(r)}
                    >
                      {t("dentalAi.view")}
                    </Button>
                  ),
                },
              ]}
              scroll={{ x: "max-content" }}
            />
          </Spin>
        </Card>
      )}

      <Modal
        title={`${t("w9d.dentalAi.detailTitle")} - ${detail?.id ?? ""}`}
        open={!!detail}
        onCancel={() => setDetail(null)}
        footer={null}
      >
        {detail && (
          <>
            <Descriptions bordered column={2} size="small">
              <Descriptions.Item label={t("dentalAi.type")}>
                <Tag color={TYPE_META[detail.type ?? ""]?.color ?? "default"}>
                  {typeLabel(detail.type ?? "")}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label={t("dentalAi.patient")}>
                {detail.patientName ?? "—"}
              </Descriptions.Item>
              <Descriptions.Item label={t("dentalAi.toothNo")}>
                {detail.toothNo && detail.toothNo !== "-"
                  ? `#${detail.toothNo}`
                  : "—"}
              </Descriptions.Item>
              <Descriptions.Item label={t("dentalAi.confidence")}>
                {(detail.confidence ?? 0) * 100}%
              </Descriptions.Item>
              <Descriptions.Item label={t("dentalAi.finding")} span={2}>
                {detail.finding ?? "—"}
              </Descriptions.Item>
            </Descriptions>
            <Divider style={{ margin: "12px 0" }} />
            <Space>
              <Button
                type="primary"
                size="small"
                onClick={() => void updateFindingStatus(detail, "confirmed")}
              >
                {t("dentalAi.confirm")}
              </Button>
              <Button
                size="small"
                onClick={() => void updateFindingStatus(detail, "pending")}
              >
                {t("dentalAi.review")}
              </Button>
              <Button
                size="small"
                danger
                onClick={() => void updateFindingStatus(detail, "rejected")}
              >
                {t("dentalAi.reject")}
              </Button>
            </Space>
          </>
        )}
      </Modal>
    </PageContainer>
  );
};
export default DentalAIPage;

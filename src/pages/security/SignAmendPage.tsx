// [v3.0.6.8-49] PR5: CA 签名 + 修订综合页面
import React, { useState, useEffect } from "react";
import {
  Card,
  Space,
  Tag,
  Button,
  Select,
  Input,
  Form,
  message,
  Tabs,
  Alert,
  Modal,
  Timeline,
} from "antd";
import {
  Shield,
  FileSignature,
  Link2,
  Edit3,
  History,
  Plus,
  Lock,
  Stamp,
  Send,
} from "lucide-react";
import {
  signApi,
  amendApi,
  type AmendmentDto,
  type CertificateDto,
} from "@/services/api/signAmendApi";
import { reportApi } from "@/services/api/reportApi";
import { sha256 } from "@/services/caService";
import {
  LoadingBanner,
  ErrorBanner,
  AppEmpty,
} from "../../components/feedback";
import {
  DataTable,
  PageContainer,
  StatCard,
  StatCardGrid,
} from "../../components/common";
import { t } from "../../i18n/appI18n";

const { TextArea } = Input;

const AMEND_STATUS_LABEL: Record<string, string> = {
  draft: "草稿",
  in_progress: "进行中",
  completed: "完成",
  rejected: "已驳回",
};

type CertModalType = "apply" | "revoke" | "sign" | "verify" | null;

interface CertModalData {
  id?: string;
  subject?: { commonName?: string; department?: string };
  commonName?: string;
  userId?: string;
  department?: string;
  title?: string;
  algorithm?: string;
  reportId?: string;
  certId?: string;
  signatureHash?: string;
  reason?: string;
}

type AmendModalType =
  "start" | "complete" | "approve" | "reject" | "history" | null;

interface AmendModalData {
  id?: string;
  reportId?: string;
  reason?: string;
  changes?: string;
  comment?: string;
}

type VerifyResult = {
  valid: boolean;
  signer: string;
  signedAt: string;
  reportId?: string;
};

type ChainProof = {
  reportId: string;
  txHash: string;
  blockNumber: number;
  chain: string;
  createdAt: string;
};

type AmendHistory = { reportId: string; history: AmendmentDto[] };

export const SignAmendPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState("cert");
  // CA 证书
  const [certs, setCerts] = useState<CertificateDto[]>([]);
  const [certFilter, setCertFilter] = useState({ status: "" });
  const [certModal, setCertModal] = useState<{
    type: CertModalType;
    data: CertModalData;
  }>({ type: null, data: {} });
  const [verifyResult, setVerifyResult] = useState<VerifyResult | null>(null);
  const [chainProof, setChainProof] = useState<ChainProof | null>(null);

  // 修订
  const [amends, setAmends] = useState<AmendmentDto[]>([]);
  const [amendFilter, setAmendFilter] = useState({ status: "" });
  const [amendModal, setAmendModal] = useState<{
    type: AmendModalType;
    data: AmendModalData;
  }>({ type: null, data: {} });
  const [amendHistory, setAmendHistory] = useState<AmendHistory | null>(null);

  // [G005 W4A] 报告补发 (POST /amend/supplement + GET /amend/supplements/:parentReportId)
  const [supplementModal, setSupplementModal] = useState(false);
  const [supplementForm, setSupplementForm] = useState({
    parentReportId: "",
    reportId: "",
    reason: "",
    changes: "",
  });
  const [supplements, setSupplements] = useState<AmendmentDto[]>([]);
  const [supplementQuery, setSupplementQuery] = useState("");
  const [supplementLoading, setSupplementLoading] = useState(false);

  // 分页
  const PAGE_SIZE = 10;
  const [certPage, setCertPage] = useState(1);
  const [amendPage, setAmendPage] = useState(1);

  // 加载
  const [certsLoading, setCertsLoading] = useState(true);
  const [amendsLoading, setAmendsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadCerts = async () => {
    setCertsLoading(true);
    try {
      const r = await signApi.listCertificates();
      if (r.success) {
        setCerts(r.data);
        setLoadError(null);
      } else setLoadError(t("w9.states.error"));
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : t("w9.states.error"));
    } finally {
      setCertsLoading(false);
    }
  };

  const loadAmends = async () => {
    setAmendsLoading(true);
    try {
      const r = await amendApi.listAmendments();
      if (r.success) {
        setAmends(r.data);
        setLoadError(null);
      } else setLoadError(t("w9.states.error"));
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : t("w9.states.error"));
    } finally {
      setAmendsLoading(false);
    }
  };

  useEffect(() => {
    loadCerts();
    loadAmends();
  }, []);

  // CA 操作
  const handleCertApply = async () => {
    try {
      const r = await signApi.requestCertificate({
        commonName: certModal.data.commonName ?? "",
        userId: certModal.data.userId ?? "",
        department: certModal.data.department ?? "",
        title: certModal.data.title ?? "",
        algorithm: certModal.data.algorithm,
      });
      if (r.success) {
        message.success(t("signAmend.applySuccess"));
        setCertModal({ type: null, data: {} });
        loadCerts();
      }
    } catch (e) {
      message.error(e instanceof Error ? e.message : String(e));
    }
  };

  const handleRevoke = async () => {
    if (!certModal.data.id) return;
    try {
      const r = await signApi.revokeCertificate(certModal.data.id, {
        reason: certModal.data.reason || "管理员吊销",
      });
      if (r.success) {
        message.success(t("signAmend.revokeSuccess"));
        setCertModal({ type: null, data: {} });
        loadCerts();
      }
    } catch (e) {
      message.error(e instanceof Error ? e.message : String(e));
    }
  };

  const handleSign = async () => {
    const reportId = String(certModal.data.reportId ?? "").trim();
    if (!reportId) {
      message.warning(t("signAmend.reportIdRequired"));
      return;
    }
    if (!certModal.data.certId) {
      message.warning(t("signAmend.certRequired"));
      return;
    }
    try {
      const reportRes = await reportApi.getById(reportId);
      if (!reportRes.success || !reportRes.data) {
        message.error(
          reportRes.error?.message ?? t("signAmend.reportLoadFailed"),
        );
        return;
      }
      const d = reportRes.data;
      const content = [
        d.findings,
        d.impression,
        d.recommendations,
        d.htmlContent,
      ]
        .filter(Boolean)
        .join("\n");
      const reportHash = await sha256(content);
      const r = await signApi.signReport(reportId, {
        certificateId: certModal.data.certId,
        reportHash,
      });
      if (r.success) {
        message.success(
          t("signAmend.signSuccess", {
            hash: r.data.signatureHash.slice(0, 12),
          }),
        );
        setCertModal({ type: null, data: {} });
      } else {
        message.error(r.error?.message ?? t("signAmend.signFailed"));
      }
    } catch (e) {
      message.error(e instanceof Error ? e.message : t("signAmend.signFailed"));
    }
  };

  const handleVerify = async () => {
    if (!certModal.data.signatureHash) {
      message.warning(t("signAmend.enterSignatureHash"));
      return;
    }
    try {
      const r = await signApi.verifySignature(certModal.data.signatureHash);
      if (r.success) {
        setVerifyResult(r.data);
        message.success(
          r.data.valid
            ? t("signAmend.signatureValidMsg")
            : t("signAmend.signatureInvalidMsg"),
        );
      }
    } catch (e) {
      message.error(e instanceof Error ? e.message : String(e));
    }
  };

  const handleTimestamp = async () => {
    const reportId = String(certModal.data.reportId ?? "").trim();
    if (!reportId) {
      message.warning(t("signAmend.reportIdRequired"));
      return;
    }
    try {
      const reportRes = await reportApi.getById(reportId);
      if (!reportRes.success || !reportRes.data) {
        message.error(
          reportRes.error?.message ?? t("signAmend.reportLoadFailed"),
        );
        return;
      }
      const d = reportRes.data;
      const dataHash = await sha256(
        [d.findings, d.impression, d.recommendations, d.htmlContent]
          .filter(Boolean)
          .join("\n"),
      );
      const r = await signApi.issueTimestamp({ dataHash, reportId });
      if (r.success) {
        message.success(
          t("signAmend.timestampIssued", { ts: r.data.timestamp }),
        );
      } else message.error(r.error?.message ?? t("signAmend.timestampFailed"));
    } catch (e) {
      message.error(
        e instanceof Error ? e.message : t("signAmend.timestampFailed"),
      );
    }
  };

  const handleChainProof = async () => {
    if (!certModal.data.reportId) return;
    try {
      const r = await signApi.getBlockchainProof(certModal.data.reportId);
      if (r.success) {
        setChainProof(r.data);
        message.success("区块链存证: " + r.data.txHash.slice(0, 12));
      }
    } catch (e) {
      message.error(e instanceof Error ? e.message : String(e));
    }
  };

  // 修订操作
  const handleAmendStart = async () => {
    if (!amendModal.data.reportId || !amendModal.data.reason) {
      message.warning(t("signAmend.requiredReportIdAndReason"));
      return;
    }
    try {
      const r = await amendApi.startAmendment(amendModal.data.reportId, {
        reason: amendModal.data.reason,
      });
      if (r.success) {
        message.success(t("signAmend.amendStarted"));
        setAmendModal({ type: null, data: {} });
        loadAmends();
      }
    } catch (e) {
      message.error(e instanceof Error ? e.message : String(e));
    }
  };

  const handleAmendComplete = async () => {
    if (!amendModal.data.id) return;
    try {
      const r = await amendApi.completeAmendment(amendModal.data.id, {
        finalReason: amendModal.data.reason ?? "",
        changes: amendModal.data.changes || "已修订",
      });
      if (r.success) {
        message.success(t("signAmend.amendCompleted"));
        setAmendModal({ type: null, data: {} });
        loadAmends();
      }
    } catch (e) {
      message.error(e instanceof Error ? e.message : String(e));
    }
  };

  const handleAmendApprove = async () => {
    if (!amendModal.data.id) return;
    try {
      const r = await amendApi.approveAmendment(amendModal.data.id, {
        comment: amendModal.data.comment,
      });
      if (r.success) {
        message.success(t("signAmend.approved"));
        setAmendModal({ type: null, data: {} });
        loadAmends();
      }
    } catch (e) {
      message.error(e instanceof Error ? e.message : String(e));
    }
  };

  const handleAmendReject = async () => {
    if (!amendModal.data.id) return;
    try {
      const r = await amendApi.rejectAmendment(amendModal.data.id, {
        reason: amendModal.data.reason ?? "",
      });
      if (r.success) {
        message.success(t("signAmend.rejected"));
        setAmendModal({ type: null, data: {} });
        loadAmends();
      }
    } catch (e) {
      message.error(e instanceof Error ? e.message : String(e));
    }
  };

  // [G005 W4A] 创建报告补发
  const handleCreateSupplement = async () => {
    if (
      !supplementForm.parentReportId.trim() ||
      !supplementForm.reason.trim()
    ) {
      message.warning(t("signAmend.requiredReportIdAndReason"));
      return;
    }
    try {
      const r = await amendApi.createSupplement({
        parentReportId: supplementForm.parentReportId.trim(),
        reportId: supplementForm.reportId.trim() || undefined,
        reason: supplementForm.reason.trim(),
        changes: supplementForm.changes.trim() || undefined,
      });
      if (r.success) {
        message.success(t("w4a.supplement.created"));
        setSupplementModal(false);
        setSupplementQuery(supplementForm.parentReportId.trim());
        setSupplementForm({
          parentReportId: supplementForm.parentReportId.trim(),
          reportId: "",
          reason: "",
          changes: "",
        });
        void handleQuerySupplements(supplementForm.parentReportId.trim());
      }
    } catch (e) {
      message.error(
        e instanceof Error ? e.message : t("w4a.supplement.createFailed"),
      );
    }
  };

  // [G005 W4A] 查询补发记录
  const handleQuerySupplements = async (pid?: string) => {
    const id = (pid ?? supplementQuery).trim();
    if (!id) return;
    setSupplementLoading(true);
    try {
      const r = await amendApi.listSupplements(id);
      if (r.success) setSupplements(Array.isArray(r.data) ? r.data : []);
    } catch {
      setSupplements([]);
    } finally {
      setSupplementLoading(false);
    }
  };

  const handleAmendHistory = async () => {
    if (!amendModal.data.reportId) return;
    try {
      const r = await amendApi.getAmendmentHistory(amendModal.data.reportId);
      if (r.success) {
        setAmendHistory(r.data);
      }
    } catch (e) {
      message.error(e instanceof Error ? e.message : String(e));
    }
  };

  const filteredCerts = certs.filter(
    (c) => !certFilter.status || c.status === certFilter.status,
  );
  const filteredAmends = amends.filter(
    (a) => !amendFilter.status || a.status === amendFilter.status,
  );

  return (
    <PageContainer padding={24}>
      <Space style={{ marginBottom: "var(--space-4, 16px)" }}>
        <Shield size={20} color="var(--color-primary-600)" />
        <Edit3 size={20} color="#52c41a" />
        <span style={{ fontSize: 18, fontWeight: 600 }}>
          {t("signAmend.title")}
        </span>
        <Tag color="cyan">PR5 (v3.0.6.8-49)</Tag>
        <Tag color="purple">{t("signAmend.benchmark")}</Tag>
        <Tag color="green">{t("signAmend.scaleTag")}</Tag>
      </Space>

      {certsLoading && amendsLoading && (
        <LoadingBanner message={t("w9.states.loading")} />
      )}
      {loadError && !certsLoading && !amendsLoading && (
        <ErrorBanner message={loadError} />
      )}

      <StatCardGrid
        minWidth={200}
        gap={16}
        style={{ marginBottom: "var(--space-4, 16px)" }}
      >
        <StatCard
          title={t("signAmend.statValid")}
          value={certs.filter((c) => c.status === "valid").length}
          color="success"
        />
        <StatCard
          title={t("signAmend.statExpired")}
          value={certs.filter((c) => c.status === "expired").length}
          color="warning"
        />
        <StatCard
          title={t("signAmend.statRevoked")}
          value={certs.filter((c) => c.status === "revoked").length}
          color="error"
        />
        <StatCard
          title={t("signAmend.statAmending")}
          value={amends.filter((a) => a.status === "in_progress").length}
          color="primary"
        />
      </StatCardGrid>

      <Tabs activeKey={activeTab} onChange={setActiveTab} type="card">
        {/* CA 证书管理 */}
        <Tabs.TabPane
          tab={
            <span>
              <Shield size={14} /> {t("signAmend.caCertTab")}
            </span>
          }
          key="cert"
        >
          <Card
            title={`数字证书 (${filteredCerts.length})`}
            size="small"
            extra={
              <Space>
                <Select
                  size="small"
                  value={certFilter.status || undefined}
                  onChange={(v) => setCertFilter({ status: v })}
                  allowClear
                  placeholder={t("signAmend.status")}
                  style={{ width: 120 }}
                  options={[
                    { value: "valid", label: t("signAmend.statusValid") },
                    { value: "expired", label: t("signAmend.statusExpired") },
                    { value: "revoked", label: t("signAmend.statusRevoked") },
                    {
                      value: "suspended",
                      label: t("signAmend.statusSuspended"),
                    },
                  ]}
                />
                <Button
                  type="primary"
                  size="small"
                  icon={<Plus size={12} />}
                  onClick={() =>
                    setCertModal({ type: "apply", data: { algorithm: "SM2" } })
                  }
                >
                  {t("signAmend.applyCert")}
                </Button>
              </Space>
            }
          >
            <DataTable
              dataSource={filteredCerts}
              rowKey="id"
              loading={certsLoading}
              locale={{
                emptyText: <AppEmpty variant="no-data" minHeight={120} />,
              }}
              pagination={{
                current: certPage,
                pageSize: PAGE_SIZE,
                total: filteredCerts.length,
                onChange: setCertPage,
                showSizeChanger: false,
              }}
              columns={[
                {
                  title: t("signAmend.colSerialNumber"),
                  dataIndex: "serialNumber",
                },
                {
                  title: t("signAmend.colHolder"),
                  render: (_, c) => c.subject.commonName,
                },
                {
                  title: t("signAmend.colDepartment"),
                  render: (_, c) => c.subject.department,
                },
                { title: t("signAmend.colAlgorithm"), dataIndex: "algorithm" },
                {
                  title: t("signAmend.colStatus"),
                  dataIndex: "status",
                  render: (s) => (
                    <Tag
                      color={
                        s === "valid"
                          ? "green"
                          : s === "expired"
                            ? "orange"
                            : "red"
                      }
                    >
                      {s}
                    </Tag>
                  ),
                },
                {
                  title: t("signAmend.colValidity"),
                  render: (_, c) =>
                    `${c.validFrom?.slice(0, 10)} ~ ${c.validTo?.slice(0, 10)}`,
                },
                {
                  title: t("signAmend.colActions"),
                  render: (_, c) => (
                    <Space>
                      <Button
                        type="link"
                        size="small"
                        icon={<FileSignature size={12} />}
                        onClick={() =>
                          setCertModal({
                            type: "sign",
                            data: { certId: c.id, reportId: "" },
                          })
                        }
                      >
                        {t("signAmend.sign")}
                      </Button>
                      <Button
                        type="link"
                        size="small"
                        icon={<Link2 size={12} />}
                        onClick={() =>
                          setCertModal({
                            type: "verify",
                            data: { signatureHash: "" },
                          })
                        }
                      >
                        {t("signAmend.verify")}
                      </Button>
                      <Button
                        type="link"
                        size="small"
                        icon={<Lock size={12} />}
                        onClick={() =>
                          setCertModal({ type: "revoke", data: c })
                        }
                        danger
                      >
                        {t("signAmend.revoke")}
                      </Button>
                    </Space>
                  ),
                },
              ]}
              scroll={{ x: "max-content" }}
            />
          </Card>

          {/* 区块链存证演示 */}
          <Card
            title={t("signAmend.blockchainProof")}
            size="small"
            style={{ marginTop: "var(--space-4, 16px)" }}
          >
            <Space>
              <Input
                placeholder={t("signAmend.reportIdPlaceholder")}
                value={certModal.data.reportId || ""}
                onChange={(e) =>
                  setCertModal({
                    ...certModal,
                    data: { ...certModal.data, reportId: e.target.value },
                  })
                }
                style={{ width: 300 }}
              />
              <Button icon={<Link2 size={14} />} onClick={handleChainProof}>
                {t("signAmend.queryProof")}
              </Button>
              <Button icon={<Stamp size={14} />} onClick={handleTimestamp}>
                {t("signAmend.issueTimestamp")}
              </Button>
            </Space>
            {chainProof && (
              <Alert
                style={{ marginTop: "var(--space-3, 12px)" }}
                type="success"
                title={`区块链存证: TxHash ${chainProof.txHash?.slice(0, 16)}...`}
                description={
                  <div>
                    <div>
                      {t("signAmend.reportLabel")} {chainProof.reportId}
                    </div>
                    <div>
                      {t("signAmend.blockLabel")} #{chainProof.blockNumber} on{" "}
                      {chainProof.chain}
                    </div>
                    <div>
                      {t("signAmend.timeLabel")} {chainProof.createdAt}
                    </div>
                  </div>
                }
                showIcon
              />
            )}
          </Card>
        </Tabs.TabPane>

        {/* 报告修订 */}
        <Tabs.TabPane
          tab={
            <span>
              <Edit3 size={14} /> {t("signAmend.amendTab")}
            </span>
          }
          key="amend"
        >
          <Card
            title={`修订记录 (${filteredAmends.length})`}
            size="small"
            extra={
              <Space>
                <Select
                  size="small"
                  value={amendFilter.status || undefined}
                  onChange={(v) => setAmendFilter({ status: v })}
                  allowClear
                  placeholder={t("signAmend.status")}
                  style={{ width: 120 }}
                  options={[
                    { value: "draft", label: t("signAmend.statusDraft") },
                    {
                      value: "in_progress",
                      label: t("signAmend.statusInProgress"),
                    },
                    {
                      value: "completed",
                      label: t("signAmend.statusCompleted"),
                    },
                    { value: "rejected", label: t("signAmend.statusRejected") },
                  ]}
                />
                <Button
                  type="primary"
                  size="small"
                  icon={<Plus size={12} />}
                  onClick={() => setAmendModal({ type: "start", data: {} })}
                >
                  {t("signAmend.startAmend")}
                </Button>
                <Button
                  size="small"
                  icon={<History size={12} />}
                  onClick={() =>
                    setAmendModal({ type: "history", data: { reportId: "" } })
                  }
                >
                  {t("signAmend.history")}
                </Button>
              </Space>
            }
          >
            <DataTable
              dataSource={filteredAmends}
              rowKey="id"
              loading={amendsLoading}
              locale={{
                emptyText: <AppEmpty variant="no-data" minHeight={120} />,
              }}
              pagination={{
                current: amendPage,
                pageSize: PAGE_SIZE,
                total: filteredAmends.length,
                onChange: setAmendPage,
                showSizeChanger: false,
              }}
              columns={[
                { title: t("signAmend.colNumber"), dataIndex: "id" },
                { title: t("signAmend.colReport"), dataIndex: "reportId" },
                { title: t("signAmend.colVersion"), dataIndex: "version" },
                {
                  title: t("signAmend.colStatus"),
                  dataIndex: "status",
                  render: (s) => (
                    <Tag
                      color={
                        s === "completed"
                          ? "green"
                          : s === "in_progress"
                            ? "blue"
                            : s === "rejected"
                              ? "red"
                              : "orange"
                      }
                    >
                      {AMEND_STATUS_LABEL[s] ?? s}
                    </Tag>
                  ),
                },
                {
                  title: t("signAmend.colReason"),
                  dataIndex: "reason",
                  ellipsis: true,
                },
                { title: t("signAmend.colAuthor"), dataIndex: "authorName" },
                {
                  title: t("signAmend.colTime"),
                  render: (_, a) => a.startTime?.slice(0, 16),
                },
                {
                  title: t("signAmend.colActions"),
                  render: (_, a) => (
                    <Space>
                      <Button
                        type="link"
                        size="small"
                        onClick={() =>
                          setAmendModal({ type: "complete", data: a })
                        }
                        disabled={a.status === "completed"}
                      >
                        {t("signAmend.complete")}
                      </Button>
                      <Button
                        type="link"
                        size="small"
                        onClick={() =>
                          setAmendModal({ type: "approve", data: a })
                        }
                        disabled={a.status === "completed"}
                      >
                        {t("signAmend.approve")}
                      </Button>
                      <Button
                        type="link"
                        danger
                        size="small"
                        onClick={() =>
                          setAmendModal({ type: "reject", data: a })
                        }
                      >
                        {t("signAmend.reject")}
                      </Button>
                    </Space>
                  ),
                },
              ]}
              scroll={{ x: "max-content" }}
            />
          </Card>

          {amendHistory && (
            <Card
              title={`修订历史: ${amendHistory.reportId}`}
              size="small"
              style={{ marginTop: "var(--space-4, 16px)" }}
            >
              <Timeline
                items={(amendHistory.history || []).map((a) => ({
                  color:
                    a.status === "completed"
                      ? "green"
                      : a.status === "rejected"
                        ? "red"
                        : "blue",
                  children: (
                    <div>
                      <Tag color="blue">v{a.version}</Tag> {a.authorName} -{" "}
                      {AMEND_STATUS_LABEL[a.status] ?? a.status} - {a.reason}{" "}
                      <span style={{ color: "#999" }}>
                        · {a.startTime?.slice(0, 16)}
                      </span>
                    </div>
                  ),
                }))}
              />
            </Card>
          )}
        </Tabs.TabPane>

        {/* [G005 W4A] 报告补发 */}
        <Tabs.TabPane
          tab={
            <span>
              <Send size={14} /> {t("w4a.supplement.button")}
            </span>
          }
          key="supplement"
        >
          <Card
            title={t("w4a.supplement.listTitle")}
            size="small"
            extra={
              <Space>
                <Input.Search
                  size="small"
                  style={{ width: 240 }}
                  placeholder={t("w4a.supplement.queryPlaceholder")}
                  value={supplementQuery}
                  onChange={(e) => setSupplementQuery(e.target.value)}
                  enterButton={t("signAmend.query")}
                  onSearch={(v) => void handleQuerySupplements(v)}
                />
                <Button
                  type="primary"
                  size="small"
                  icon={<Plus size={12} />}
                  onClick={() => setSupplementModal(true)}
                >
                  {t("w4a.supplement.submit")}
                </Button>
              </Space>
            }
          >
            <DataTable
              rowKey="id"
              loading={supplementLoading}
              dataSource={supplements}
              locale={{
                emptyText: <AppEmpty variant="no-data" minHeight={120} />,
              }}
              pagination={{ pageSize: PAGE_SIZE, showSizeChanger: false }}
              columns={[
                {
                  title: t("w4a.supplement.documentIdCol"),
                  dataIndex: "documentId",
                  render: (v, r) => v ?? r.reportId,
                },
                {
                  title: t("w4a.supplement.reasonCol"),
                  dataIndex: "reason",
                  ellipsis: true,
                },
                {
                  title: t("w4a.supplement.changeCol"),
                  dataIndex: "changes",
                  ellipsis: true,
                },
                {
                  title: t("w4a.supplement.createdAtCol"),
                  dataIndex: "startTime",
                  width: 150,
                  render: (v: string) => v?.slice(0, 16),
                },
                {
                  title: t("w4a.supplement.statusCol"),
                  dataIndex: "status",
                  width: 100,
                  render: (s: string) => (
                    <Tag color={s === "completed" ? "green" : "blue"}>
                      {AMEND_STATUS_LABEL[s] ?? s}
                    </Tag>
                  ),
                },
              ]}
              scroll={{ x: "max-content" }}
            />
          </Card>
        </Tabs.TabPane>
      </Tabs>

      {/* 证书申请/吊销/签名/验证 Modal */}
      <Modal
        title={
          certModal.type === "apply"
            ? t("signAmend.applyCertTitle")
            : certModal.type === "revoke"
              ? t("signAmend.revokeCertTitle")
              : certModal.type === "sign"
                ? t("signAmend.signReportTitle")
                : certModal.type === "verify"
                  ? t("signAmend.verifyTitle")
                  : ""
        }
        open={
          (!!certModal.type && certModal.type !== "verify") ||
          (certModal.type === "verify" && !!verifyResult)
        }
        onCancel={() => {
          setCertModal({ type: null, data: {} });
          setVerifyResult(null);
        }}
        footer={null}
        width={560}
      >
        {certModal.type === "apply" && (
          <Form layout="vertical" size="small">
            <Form.Item label={t("signAmend.holderName")}>
              <Input
                value={certModal.data.commonName}
                onChange={(e) =>
                  setCertModal({
                    ...certModal,
                    data: { ...certModal.data, commonName: e.target.value },
                  })
                }
              />
            </Form.Item>
            <Form.Item label={t("signAmend.userId")}>
              <Input
                value={certModal.data.userId}
                onChange={(e) =>
                  setCertModal({
                    ...certModal,
                    data: { ...certModal.data, userId: e.target.value },
                  })
                }
              />
            </Form.Item>
            <Form.Item label={t("signAmend.department")}>
              <Input
                value={certModal.data.department}
                onChange={(e) =>
                  setCertModal({
                    ...certModal,
                    data: { ...certModal.data, department: e.target.value },
                  })
                }
              />
            </Form.Item>
            <Form.Item label={t("signAmend.jobTitle")}>
              <Input
                value={certModal.data.title}
                onChange={(e) =>
                  setCertModal({
                    ...certModal,
                    data: { ...certModal.data, title: e.target.value },
                  })
                }
              />
            </Form.Item>
            <Form.Item label={t("signAmend.algorithm")}>
              <Select
                value={certModal.data.algorithm}
                onChange={(v) =>
                  setCertModal({
                    ...certModal,
                    data: { ...certModal.data, algorithm: v },
                  })
                }
                options={[
                  { value: "SM2", label: t("signAmend.gmSm2") },
                  { value: "RSA-2048", label: "RSA-2048" },
                  { value: "RSA-4096", label: "RSA-4096" },
                  { value: "ECDSA-P256", label: "ECDSA-P256" },
                ]}
              />
            </Form.Item>
            <Button
              type="primary"
              block
              icon={<Send size={14} />}
              onClick={handleCertApply}
            >
              {t("signAmend.submitApply")}
            </Button>
          </Form>
        )}
        {certModal.type === "revoke" && (
          <div>
            <Alert
              title={`将吊销证书 ${certModal.data.id} (${certModal.data.subject?.commonName})`}
              type="warning"
              showIcon
              style={{ marginBottom: "var(--space-2, 8px)" }}
            />
            <Form.Item label={t("signAmend.revokeReason")}>
              <TextArea
                rows={3}
                value={certModal.data.reason}
                onChange={(e) =>
                  setCertModal({
                    ...certModal,
                    data: { ...certModal.data, reason: e.target.value },
                  })
                }
              />
            </Form.Item>
            <Button type="primary" danger block onClick={handleRevoke}>
              {t("signAmend.confirmRevoke")}
            </Button>
          </div>
        )}
        {certModal.type === "sign" && (
          <div>
            <Alert
              title={t("signAmend.signWithCert", {
                cert: certModal.data.certId,
              })}
              type="info"
              showIcon
              style={{ marginBottom: "var(--space-2, 8px)" }}
            />
            <Form.Item label={t("signAmend.reportId")} required>
              <Input
                value={certModal.data.reportId}
                onChange={(e) =>
                  setCertModal({
                    ...certModal,
                    data: { ...certModal.data, reportId: e.target.value },
                  })
                }
                placeholder={t("signAmend.reportIdPlaceholder")}
              />
            </Form.Item>
            <div
              style={{
                fontSize: 12,
                color: "var(--text-secondary)",
                marginBottom: "var(--space-2, 8px)",
              }}
            >
              {t("signAmend.hashComputedHint")}
            </div>
            <Button type="primary" block onClick={handleSign}>
              {t("signAmend.doSign")}
            </Button>
          </div>
        )}
        {certModal.type === "verify" && (
          <div>
            <Form.Item label={t("signAmend.signatureHash")}>
              <Input.Search
                value={certModal.data.signatureHash}
                onChange={(e) =>
                  setCertModal({
                    ...certModal,
                    data: { ...certModal.data, signatureHash: e.target.value },
                  })
                }
                enterButton={t("signAmend.verify")}
                onSearch={handleVerify}
              />
            </Form.Item>
            {verifyResult && (
              <Alert
                title={
                  verifyResult.valid
                    ? t("signAmend.signatureValid")
                    : t("signAmend.signatureInvalid")
                }
                type={verifyResult.valid ? "success" : "error"}
                showIcon
                style={{ marginTop: "var(--space-3, 12px)" }}
                description={`签署人: ${verifyResult.signer || "未知"} | 时间: ${verifyResult.signedAt || "未知"}`}
              />
            )}
          </div>
        )}
      </Modal>

      {/* 修订 Modal */}
      <Modal
        title={
          amendModal.type === "start"
            ? t("signAmend.startAmendTitle")
            : amendModal.type === "complete"
              ? t("signAmend.completeAmendTitle")
              : amendModal.type === "approve"
                ? t("signAmend.approveAmendTitle")
                : amendModal.type === "reject"
                  ? t("signAmend.rejectAmendTitle")
                  : amendModal.type === "history"
                    ? t("signAmend.amendHistoryTitle")
                    : ""
        }
        open={!!amendModal.type}
        onCancel={() => {
          setAmendModal({ type: null, data: {} });
          setAmendHistory(null);
        }}
        footer={null}
        width={560}
      >
        {amendModal.type === "start" && (
          <Form layout="vertical" size="small">
            <Form.Item label={t("signAmend.reportId")}>
              <Input
                value={amendModal.data.reportId}
                onChange={(e) =>
                  setAmendModal({
                    ...amendModal,
                    data: { ...amendModal.data, reportId: e.target.value },
                  })
                }
              />
            </Form.Item>
            <Form.Item label={t("signAmend.amendReason")}>
              <TextArea
                rows={3}
                value={amendModal.data.reason}
                onChange={(e) =>
                  setAmendModal({
                    ...amendModal,
                    data: { ...amendModal.data, reason: e.target.value },
                  })
                }
              />
            </Form.Item>
            <Button type="primary" block onClick={handleAmendStart}>
              {t("signAmend.startAmend")}
            </Button>
          </Form>
        )}
        {amendModal.type === "complete" && (
          <div>
            <Alert
              title={`完成修订 ${amendModal.data.id} (${amendModal.data.reportId})`}
              type="info"
              showIcon
              style={{ marginBottom: "var(--space-2, 8px)" }}
            />
            <Form.Item label={t("signAmend.finalNote")}>
              <TextArea
                rows={2}
                value={amendModal.data.reason}
                onChange={(e) =>
                  setAmendModal({
                    ...amendModal,
                    data: { ...amendModal.data, reason: e.target.value },
                  })
                }
              />
            </Form.Item>
            <Form.Item label={t("signAmend.amendChanges")}>
              <TextArea
                rows={3}
                value={amendModal.data.changes}
                onChange={(e) =>
                  setAmendModal({
                    ...amendModal,
                    data: { ...amendModal.data, changes: e.target.value },
                  })
                }
              />
            </Form.Item>
            <Button type="primary" block onClick={handleAmendComplete}>
              {t("signAmend.markComplete")}
            </Button>
          </div>
        )}
        {amendModal.type === "approve" && (
          <div>
            <Alert
              title={`批准修订 ${amendModal.data.id}`}
              type="success"
              showIcon
              style={{ marginBottom: "var(--space-2, 8px)" }}
            />
            <Form.Item label={t("signAmend.commentOptional")}>
              <TextArea
                rows={2}
                value={amendModal.data.comment}
                onChange={(e) =>
                  setAmendModal({
                    ...amendModal,
                    data: { ...amendModal.data, comment: e.target.value },
                  })
                }
              />
            </Form.Item>
            <Button type="primary" block onClick={handleAmendApprove}>
              {t("signAmend.confirmApprove")}
            </Button>
          </div>
        )}
        {amendModal.type === "reject" && (
          <div>
            <Alert
              title={`驳回修订 ${amendModal.data.id}`}
              type="warning"
              showIcon
              style={{ marginBottom: "var(--space-2, 8px)" }}
            />
            <Form.Item label={t("signAmend.rejectReason")}>
              <TextArea
                rows={3}
                value={amendModal.data.reason}
                onChange={(e) =>
                  setAmendModal({
                    ...amendModal,
                    data: { ...amendModal.data, reason: e.target.value },
                  })
                }
              />
            </Form.Item>
            <Button type="primary" danger block onClick={handleAmendReject}>
              {t("signAmend.confirmReject")}
            </Button>
          </div>
        )}
        {amendModal.type === "history" && (
          <Form layout="vertical" size="small">
            <Form.Item label={t("signAmend.reportId")}>
              <Input.Search
                value={amendModal.data.reportId}
                onChange={(e) =>
                  setAmendModal({
                    ...amendModal,
                    data: { ...amendModal.data, reportId: e.target.value },
                  })
                }
                enterButton={t("signAmend.query")}
                onSearch={handleAmendHistory}
              />
            </Form.Item>
          </Form>
        )}
      </Modal>

      {/* [G005 W4A] 创建报告补发 Modal */}
      <Modal
        title={t("w4a.supplement.title")}
        open={supplementModal}
        onCancel={() => setSupplementModal(false)}
        footer={null}
        width={560}
      >
        <Form layout="vertical" size="small">
          <Form.Item label={t("w4a.supplement.parentReportId")} required>
            <Input
              value={supplementForm.parentReportId}
              onChange={(e) =>
                setSupplementForm((p) => ({
                  ...p,
                  parentReportId: e.target.value,
                }))
              }
              placeholder="RP20260601001"
            />
          </Form.Item>
          <Form.Item label={t("w4a.supplement.documentId")}>
            <Input
              value={supplementForm.reportId}
              onChange={(e) =>
                setSupplementForm((p) => ({ ...p, reportId: e.target.value }))
              }
              placeholder="DOC-SUP-xxx"
            />
          </Form.Item>
          <Form.Item label={t("w4a.supplement.reason")} required>
            <TextArea
              rows={2}
              value={supplementForm.reason}
              onChange={(e) =>
                setSupplementForm((p) => ({ ...p, reason: e.target.value }))
              }
            />
          </Form.Item>
          <Form.Item label={t("w4a.supplement.changes")}>
            <TextArea
              rows={3}
              value={supplementForm.changes}
              onChange={(e) =>
                setSupplementForm((p) => ({ ...p, changes: e.target.value }))
              }
            />
          </Form.Item>
          <Button
            type="primary"
            block
            icon={<Send size={14} />}
            onClick={() => void handleCreateSupplement()}
          >
            {t("w4a.supplement.submit")}
          </Button>
        </Form>
      </Modal>
    </PageContainer>
  );
};

export default SignAmendPage;

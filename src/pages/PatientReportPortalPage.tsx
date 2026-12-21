// ============================================================
// G005 放射科RIS系统 v1.0.6 - 患者端报告门户 H5
// Phase R6：实名验证 + 二维码 + 报告查看 + 影像浏览 + 下载 + 分享
// ============================================================

import React, { useState, useEffect } from "react";
import { message, Modal, Rate, Input, Typography, Button, Alert } from "antd";
import {
  Smartphone,
  Download,
  Share2,
  Eye,
  ChevronRight,
  FileText,
  Link2,
  MessageSquarePlus,
} from "lucide-react";
import {
  PATIENT_REPORT_ACCESS,
  type PatientReportAccess,
} from "../data/deliveryExportSignatureMock";
import QrShareButton from "../components/portal/QrShareButton";
import { DataTable } from "../components/common/DataTable";
import { StatusTag } from "../components/common/StatusTag";
import { StatCard } from "../components/common";
import type { ColumnsType } from "antd/es/table";
import {
  patientPortalApi,
  type PortalEducationDto,
  type PortalReportDto,
} from "../services/api/patientPortalApi";
import { shareApi } from "../services/api/shareApi";
import { jsPDF } from "jspdf";
import { t } from "../i18n/appI18n";
import { PageContainer } from "../components/common";

// [v3.0.6.34] 宣教/报告详情行: DTO 之外后端还返回的展示字段
interface EducationItem extends PortalEducationDto {
  id?: string;
  title?: string;
  summary?: string;
  content?: string;
  category?: string;
  contentType?: string;
  updatedAt?: string;
}

interface ReportDetailView extends Partial<PortalReportDto> {
  patientName?: string;
  error?: string;
}

// ============================================================
// 主组件
// ============================================================
export default function PatientReportPortalPage() {
  // [G005 W2-B] 写死数据源整改: useState(PATIENT_REPORT_ACCESS) → patientPortalApi.listReports()
  //              (GET /patient-portal/reports + /patient-portal/patients 派生患者可访问报告),
  //              API 失败时回退静态演示数据 (离线预览模式)
  const [access, setAccess] = useState<PatientReportAccess[]>(
    PATIENT_REPORT_ACCESS,
  );
  const [accessSource, setAccessSource] = useState<"api" | "static">("static");
  const [accessLoading, setAccessLoading] = useState(true);
  const [selectedAccessId, setSelectedAccessId] = useState<string | null>(
    "pa-001",
  );
  const [shareOpen, setShareOpen] = useState(false);
  const [shareLink, setShareLink] = useState<{
    url: string;
    password?: string;
  } | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);
  const [shareCreating, setShareCreating] = useState(false);

  // [G005 Wave1B] 宣教材料卡 (listEducation/getEducation) + 报告详情 (getReport)
  const [educationItems, setEducationItems] = useState<EducationItem[]>([]);
  const [educationDetail, setEducationDetail] = useState<EducationItem | null>(
    null,
  );
  const [reportDetail, setReportDetail] = useState<ReportDetailView | null>(
    null,
  );
  const [reportDetailLoading, setReportDetailLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await patientPortalApi.listEducation();
        if (cancelled) return;
        if (res.success && Array.isArray(res.data?.data))
          setEducationItems(res.data.data);
      } catch {
        /* 宣教接口不可用, 保持空 */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleViewEducation = async (item: EducationItem) => {
    setEducationDetail(item);
    try {
      const res = await patientPortalApi.getEducation(item.id ?? item.key);
      if (
        res.success &&
        Array.isArray(res.data?.data) &&
        res.data.data.length > 0
      ) {
        setEducationDetail({ ...item, ...res.data.data[0] });
      }
    } catch {
      /* 详情接口不可用, 使用列表项 */
    }
  };

  const handleViewReportDetail = async () => {
    if (!selectedAccess) return;
    // 静态演示数据的 reportId 来自分发台账, 与患者端报告接口不是同一数据源 -> 不再发出必然 404 的请求
    if (accessSource !== "api") {
      setReportDetail({
        id: selectedAccess.reportId,
        patientName: selectedAccess.patientName,
        error: t("patientPortal.offlinePreview"),
      });
      return;
    }
    setReportDetailLoading(true);
    setReportDetail(null);
    try {
      const res = await patientPortalApi.getReport(selectedAccess.reportId);
      if (res.success && res.data) setReportDetail(res.data);
      else
        setReportDetail({
          id: selectedAccess.reportId,
          patientName: selectedAccess.patientName,
          error: res.error?.message ?? t("patientPortal.reportUnavailable"),
        });
    } catch {
      setReportDetail({
        id: selectedAccess.reportId,
        patientName: selectedAccess.patientName,
        error: t("patientPortal.reportApiUnavailable"),
      });
    }
    setReportDetailLoading(false);
  };

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setAccessLoading(true);
      try {
        const [reportsRes, patientsRes] = await Promise.allSettled([
          patientPortalApi.listReports(),
          patientPortalApi.listPatients(),
        ]);
        if (cancelled) return;
        const reports =
          reportsRes.status === "fulfilled" && reportsRes.value.success
            ? (reportsRes.value.data ?? [])
            : [];
        if (reports.length === 0) {
          setAccess(PATIENT_REPORT_ACCESS);
          setAccessSource("static");
          return;
        }
        const patients =
          patientsRes.status === "fulfilled" &&
          patientsRes.value.success &&
          Array.isArray(patientsRes.value.data?.data)
            ? patientsRes.value.data.data
            : [];
        const nameById = new Map(patients.map((p) => [p.id, p.name]));
        setAccess(
          reports.map((r) => ({
            id: `pa-${r.id}`,
            reportId: r.examId ?? r.id,
            patientName:
              nameById.get(r.patientId) ?? t("patientPortal.patient"),
            accessToken: `PT-${r.id}`,
            qrCodeUrl: `/qrcode/${r.id}.png`,
            expiresAt: r.signedAt ?? r.examDate ?? "",
            viewCount: 0,
            downloadCount: 0,
            shareCount: 0,
            deviceFingerprint: "WEB-REPORT-ACCESS",
            ipHistory: [],
          })),
        );
        setAccessSource("api");
      } catch {
        setAccess(PATIENT_REPORT_ACCESS);
        setAccessSource("static");
      } finally {
        if (!cancelled) setAccessLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // 数据源切换后, 若默认选中项不存在则回落到第一条
  useEffect(() => {
    if (
      !accessLoading &&
      access.length > 0 &&
      !access.some((a) => a.id === selectedAccessId)
    ) {
      setSelectedAccessId(access[0]!.id);
    }
  }, [access, accessLoading, selectedAccessId]);

  // [G005 Wave1A P0] 反馈提交 (POST /patient-portal/feedback) + 患者端 mobile 摘要
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackRating, setFeedbackRating] = useState(5);
  const [feedbackComment, setFeedbackComment] = useState("");
  const [feedbackSubmitting, setFeedbackSubmitting] = useState(false);
  const [mobileSummary, setMobileSummary] = useState<{
    patients: number;
    doctors: number;
    nurses: number;
    techs: number;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [p, d, n, t] = await Promise.allSettled([
          patientPortalApi.getPatientMobile(),
          patientPortalApi.getDoctorMobile(),
          patientPortalApi.getNurseMobile(),
          patientPortalApi.getTechMobile(),
        ]);
        if (cancelled) return;
        const len = (
          r: PromiseSettledResult<{ data?: { data?: unknown[] } }>,
        ) =>
          r.status === "fulfilled" && Array.isArray(r.value.data?.data)
            ? r.value.data.data.length
            : 0;
        setMobileSummary({
          patients: len(p),
          doctors: len(d),
          nurses: len(n),
          techs: len(t),
        });
      } catch {
        /* 静默回退 */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSubmitFeedback = async () => {
    setFeedbackSubmitting(true);
    try {
      const res = await patientPortalApi.submitFeedback({
        patientName: selectedAccess?.patientName,
        rating: feedbackRating,
        category: "report_portal",
        comment: feedbackComment || undefined,
      });
      if (res.success) {
        message.success(t("patientPortal.feedbackSubmitted"));
        setFeedbackOpen(false);
        setFeedbackComment("");
      } else {
        message.error(res.error?.message ?? t("patientPortal.feedbackFailed"));
      }
    } catch {
      message.error(t("patientPortal.feedbackFailed"));
    } finally {
      setFeedbackSubmitting(false);
    }
  };

  const selectedAccess = access.find((a) => a.id === selectedAccessId);

  const handleCreateShare = async () => {
    if (!selectedAccess) return;
    setShareCreating(true);
    setShareError(null);
    setShareLink(null);
    try {
      const res = await shareApi.create({
        studyId: selectedAccess.reportId,
        patientName: selectedAccess.patientName,
        toDept: "patient-portal",
        protocol: "wado",
        expiresAt: selectedAccess.expiresAt || undefined,
      });
      if (!res.success || !res.data) {
        setShareError(
          res.error?.message ?? t("stage8b.portal.shareCreateFailed"),
        );
        return;
      }
      let url = res.data.url;
      let password = res.data.password;
      if (!url) {
        const linkRes = await shareApi.copyLink(res.data.id);
        if (!linkRes.success || !linkRes.data?.url) {
          setShareError(
            linkRes.error?.message ?? t("stage8b.portal.shareNoUrl"),
          );
          return;
        }
        url = linkRes.data.url;
        password = linkRes.data.password;
      }
      setShareLink({
        url: url.startsWith("http") ? url : `${window.location.origin}${url}`,
        password,
      });
    } catch (e) {
      setShareError(
        e instanceof Error ? e.message : t("stage8b.portal.shareCreateFailed"),
      );
    } finally {
      setShareCreating(false);
    }
  };

  const accessColumns: ColumnsType<PatientReportAccess> = [
    {
      title: t("patientPortal.patient"),
      dataIndex: "patientName",
      key: "patientName",
      render: (_: unknown, a) => (
        <div style={{ minWidth: 130 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "var(--space-1, 4px)",
            }}
          >
            <span
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: "var(--text-primary)",
              }}
            >
              {a.patientName}
            </span>
            <span
              style={{
                marginLeft: "auto",
                fontSize: 12,
                color: "var(--text-secondary)",
              }}
            >
              {a.id}
            </span>
          </div>
          <div
            style={{
              fontSize: 12,
              color: "var(--text-secondary)",
              marginTop: 2,
            }}
          >
            {a.accessToken}
          </div>
        </div>
      ),
    },
    {
      title: t("patientPortal.accessList"),
      key: "counts",
      width: 130,
      render: (_: unknown, a) => (
        <div
          style={{
            display: "flex",
            gap: "var(--space-2, 8px)",
            fontSize: 12,
            color: "var(--text-secondary)",
          }}
        >
          <span>{a.viewCount}</span>
          <span>{a.downloadCount}</span>
          <span>{a.shareCount}</span>
        </div>
      ),
    },
  ];

  return (
    <PageContainer maxWidth="standard" padding="var(--space-5, 20px)">
      {/* 顶部 */}
      <div
        style={{
          marginBottom: "var(--space-4, 16px)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div>
          <Typography.Title
            level={4}
            style={{
              margin: 0,
              display: "flex",
              alignItems: "center",
              gap: "var(--space-2, 8px)",
            }}
          >
            <Smartphone size={20} color="#0ea5e9" />{" "}
            {t("patientPortal.pageTitle")}
            <StatusTag status="success" style={{ fontWeight: 700 }}>
              R6
            </StatusTag>
            {accessSource === "api" ? (
              <StatusTag status="info" size="md" style={{ fontWeight: 700 }}>
                {accessLoading
                  ? t("patientPortal.loading")
                  : `${t("patientPortal.apiPrefix")} · ${access.length} ${t("patientPortal.accessibleReports")}`}
              </StatusTag>
            ) : (
              <StatusTag status="warning" size="md" style={{ fontWeight: 700 }}>
                {t("patientPortal.staticData")}
              </StatusTag>
            )}
          </Typography.Title>
          <p
            style={{
              fontSize: 12,
              color: "var(--text-secondary)",
              margin: "4px 0 0",
            }}
          >
            {t("patientPortal.pageSubtitle")}
          </p>
        </div>
        <div style={{ display: "flex", gap: "var(--space-2, 8px)" }}>
          <QrShareButton
            shortUrl={`${window.location.origin}/patient-report-portal`}
            label={t("patientPortal.patientEntry")}
          />
          <button
            onClick={() => setFeedbackOpen(true)}
            style={{
              padding: "6px 12px",
              border: "1px solid #10b981",
              borderRadius: 6,
              background: "var(--color-success-bg)",
              color: "#059669",
              fontSize: 12,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "var(--space-1, 4px)",
            }}
          >
            <MessageSquarePlus size={14} /> {t("patientPortal.serviceFeedback")}
          </button>
          <button
            onClick={() => {
              setShareOpen(true);
              setShareError(null);
              setShareLink(null);
            }}
            disabled={!selectedAccess}
            style={{
              padding: "6px 12px",
              border: "1px solid #7c3aed",
              borderRadius: 6,
              background: "#8b5cf622",
              color: "#6d28d9",
              fontSize: 12,
              cursor: selectedAccess ? "pointer" : "not-allowed",
              opacity: selectedAccess ? 1 : 0.5,
              display: "flex",
              alignItems: "center",
              gap: "var(--space-1, 4px)",
            }}
          >
            <Link2 size={14} /> {t("patientPortal.shareLink")}
          </button>
          <button
            onClick={async () => {
              try {
                const res = await patientPortalApi.listPatients();
                if (res.success) {
                  message.success(
                    t("patientPortal.h5Ready", {
                      count: res.data?.data?.length ?? 0,
                    }),
                  );
                } else {
                  message.warning(t("patientPortal.offlinePreview"));
                }
              } catch (e) {
                message.warning(
                  `${t("patientPortal.offlinePreview")}: ${e instanceof Error ? e.message : String(e)}`,
                );
              }
            }}
            style={{
              padding: "6px 12px",
              border: "1px solid var(--color-primary-500)",
              borderRadius: 6,
              background: "var(--bg-card)",
              color: "var(--color-primary-800)",
              fontSize: 12,
              cursor: "pointer",
            }}
          >
            {t("patientPortal.previewH5")}
          </button>
        </div>
      </div>

      {/* [G005 Wave1A P0] 患者端 mobile 摘要 (GET /patient-portal/mobile/{patients,doctors,nurses,techs}) */}
      {mobileSummary && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(4, 1fr)",
            gap: "var(--space-2, 8px)",
            marginBottom: "var(--space-4, 16px)",
            padding: 10,
            background: "var(--color-info-bg)",
            borderRadius: 8,
            border: "1px solid #bae6fd",
          }}
        >
          <div style={{ fontSize: 12, color: "#0c4a6e" }}>
            {t("patientPortal.patient")}{" "}
            <b style={{ marginLeft: "var(--space-1, 4px)" }}>
              {mobileSummary.patients}
            </b>
          </div>
          <div style={{ fontSize: 12, color: "#0c4a6e" }}>
            {t("patientPortal.doctor")}{" "}
            <b style={{ marginLeft: "var(--space-1, 4px)" }}>
              {mobileSummary.doctors}
            </b>
          </div>
          <div style={{ fontSize: 12, color: "#0c4a6e" }}>
            {t("patientPortal.nurse")}{" "}
            <b style={{ marginLeft: "var(--space-1, 4px)" }}>
              {mobileSummary.nurses}
            </b>
          </div>
          <div style={{ fontSize: 12, color: "#0c4a6e" }}>
            {t("patientPortal.technician")}{" "}
            <b style={{ marginLeft: "var(--space-1, 4px)" }}>
              {mobileSummary.techs}
            </b>
          </div>
        </div>
      )}

      {/* KPI */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
          gap: "var(--space-2, 8px)",
          marginBottom: "var(--space-4, 16px)",
        }}
      >
        <KpiCard
          icon={FileText}
          label={t("patientPortal.statReports")}
          value={access.length}
          color="#0ea5e9"
        />
        <KpiCard
          icon={Eye}
          label={t("patientPortal.statViews")}
          value={access.reduce((s, a) => s + a.viewCount, 0)}
          color="#10b981"
        />
        <KpiCard
          icon={Download}
          label={t("patientPortal.statDownloads")}
          value={access.reduce((s, a) => s + a.downloadCount, 0)}
          color="#7c3aed"
        />
        <KpiCard
          icon={Share2}
          label={t("patientPortal.statShares")}
          value={access.reduce((s, a) => s + a.shareCount, 0)}
          color="var(--color-warning-500)"
        />
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "380px 1fr",
          gap: "var(--space-3, 12px)",
        }}
      >
        {/* 左：访问列表 */}
        <div
          style={{
            background: "var(--bg-card)",
            borderRadius: 8,
            border: "1px solid var(--border-color)",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              padding: "8px 12px",
              borderBottom: "1px solid var(--border-color)",
              fontSize: 12,
              fontWeight: 700,
              color: "var(--color-primary-800)",
            }}
          >
            {t("patientPortal.accessList")}
          </div>
          <DataTable<PatientReportAccess>
            columns={accessColumns}
            dataSource={access}
            rowKey="id"
            loading={accessLoading}
            showPagination={false}
            emptyText={t("w3tables.empty")}
            onRow={(a) => ({
              onClick: () => setSelectedAccessId(a.id),
              style: {
                cursor: "pointer",
                background:
                  selectedAccessId === a.id
                    ? "var(--color-info-bg)"
                    : undefined,
                borderLeft:
                  selectedAccessId === a.id
                    ? "3px solid #0ea5e9"
                    : "3px solid transparent",
              },
            })}
            scroll={{ x: "max-content" }}
          />
        </div>

        {/* 右：详情 + 预览 */}
        {selectedAccess && (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "var(--space-3, 12px)",
            }}
          >
            {/* 详情卡片 */}
            <div
              style={{
                background: "var(--bg-card)",
                borderRadius: 8,
                padding: "var(--space-4, 16px)",
                border: "1px solid var(--border-color)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "var(--space-3, 12px)",
                  marginBottom: "var(--space-3, 12px)",
                }}
              >
                <div
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: "50%",
                    background: "linear-gradient(135deg, #0ea5e9, #0284c7)",
                    color: "#fff",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 18,
                    fontWeight: 700,
                  }}
                >
                  {selectedAccess.patientName[0]}
                </div>
                <div style={{ flex: 1 }}>
                  <div
                    style={{
                      fontSize: 16,
                      fontWeight: 700,
                      color: "var(--text-primary)",
                    }}
                  >
                    {selectedAccess.patientName}
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      color: "var(--text-secondary)",
                      marginTop: 2,
                    }}
                  >
                    {t("patientPortal.token")}:
                    <code
                      style={{
                        background: "var(--bg-card)",
                        padding: "1px 6px",
                        borderRadius: 3,
                      }}
                    >
                      {selectedAccess.accessToken}
                    </code>
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                    {t("patientPortal.expiresAt")}
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 600,
                      color: "var(--text-primary)",
                    }}
                  >
                    {selectedAccess.expiresAt}
                  </div>
                </div>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(4, 1fr)",
                  gap: "var(--space-2, 8px)",
                  marginBottom: "var(--space-3, 12px)",
                }}
              >
                <InfoCell
                  icon={Eye}
                  label={t("patientPortal.view")}
                  value={selectedAccess.viewCount}
                  color="#10b981"
                />
                <InfoCell
                  icon={Download}
                  label={t("patientPortal.download")}
                  value={selectedAccess.downloadCount}
                  color="var(--color-primary-500)"
                />
                <InfoCell
                  icon={Share2}
                  label={t("patientPortal.share")}
                  value={selectedAccess.shareCount}
                  color="#7c3aed"
                />
                <InfoCell
                  icon={Smartphone}
                  label={t("patientPortal.device")}
                  value={selectedAccess.deviceFingerprint.split("-")[0] ?? ""}
                  color="var(--color-warning-500)"
                />
              </div>

              {/* [G005 Wave1B] 报告详情: patientPortalApi.getReport */}
              <button
                onClick={() => void handleViewReportDetail()}
                disabled={reportDetailLoading}
                style={{
                  marginBottom: "var(--space-3, 12px)",
                  padding: "6px 14px",
                  border: "1px solid #0ea5e9",
                  borderRadius: 6,
                  background: "var(--color-info-bg)",
                  color: "#0369a1",
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "var(--space-1, 4px)",
                }}
              >
                <Eye size={13} />{" "}
                {reportDetailLoading
                  ? t("patientPortal.loadingReport")
                  : t("patientPortal.viewReportDetail")}
              </button>

              <div style={{ marginBottom: "var(--space-2, 8px)" }}>
                <div
                  style={{
                    fontSize: 12,
                    color: "var(--text-secondary)",
                    fontWeight: 600,
                    marginBottom: "var(--space-1, 4px)",
                  }}
                >
                  {t("patientPortal.deviceFingerprint")}
                </div>
                <div
                  style={{
                    padding: 6,
                    background: "var(--bg-card)",
                    borderRadius: 4,
                    fontSize: 12,
                    color: "var(--text-secondary)",
                    fontFamily: "monospace",
                  }}
                >
                  {selectedAccess.deviceFingerprint}
                </div>
              </div>

              <div>
                <div
                  style={{
                    fontSize: 12,
                    color: "var(--text-secondary)",
                    fontWeight: 600,
                    marginBottom: "var(--space-1, 4px)",
                  }}
                >
                  {t("patientPortal.ipHistory")}
                </div>
                <div
                  style={{
                    display: "flex",
                    gap: "var(--space-1, 4px)",
                    flexWrap: "wrap",
                  }}
                >
                  {selectedAccess.ipHistory.map((ip, i) => (
                    <span
                      key={i}
                      style={{
                        padding: "2px 8px",
                        background: "var(--color-info-bg)",
                        color: "#0c4a6e",
                        fontSize: 12,
                        borderRadius: 10,
                        fontFamily: "monospace",
                      }}
                    >
                      {ip}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* 模拟 H5 预览 */}
            <div
              style={{
                background: "var(--bg-card)",
                borderRadius: 8,
                padding: "var(--space-4, 16px)",
                border: "1px solid var(--border-color)",
              }}
            >
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  color: "var(--color-primary-800)",
                  marginBottom: "var(--space-3, 12px)",
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <Smartphone size={13} /> {t("patientPortal.h5Preview")}
              </div>
              <div style={{ display: "flex", justifyContent: "center" }}>
                <PhoneMockup
                  access={selectedAccess}
                  fetchReport={accessSource === "api"}
                />
              </div>
            </div>
          </div>
        )}
      </div>
      {/* [G005 Wave1B] 宣教材料卡: patientPortalApi.listEducation / getEducation */}
      {educationItems.length > 0 && (
        <div
          style={{
            background: "var(--bg-card)",
            borderRadius: 8,
            border: "1px solid var(--border-color)",
            padding: "var(--space-3, 12px)",
            marginBottom: "var(--space-4, 16px)",
          }}
        >
          <div
            style={{
              fontSize: 12,
              fontWeight: 700,
              color: "var(--color-primary-800)",
              marginBottom: "var(--space-2, 8px)",
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <FileText size={13} /> {t("patientPortal.educationMaterials")} (
            {educationItems.length}){" "}
            <span
              style={{
                fontSize: 11,
                color: "var(--text-secondary)",
                fontWeight: 400,
              }}
            >
              patient-portal/education
            </span>
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
              gap: "var(--space-2, 8px)",
            }}
          >
            {educationItems.slice(0, 8).map((item) => (
              <button
                key={item.id ?? item.key}
                onClick={() => void handleViewEducation(item)}
                style={{
                  textAlign: "left",
                  padding: 10,
                  borderRadius: 6,
                  border: "1px solid var(--border-color)",
                  background: "var(--bg-card)",
                  cursor: "pointer",
                  display: "flex",
                  flexDirection: "column",
                  gap: "var(--space-1, 4px)",
                }}
              >
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: "var(--text-primary)",
                  }}
                >
                  {item.title ?? item.key ?? item.id}
                </span>
                <span
                  style={{
                    fontSize: 11,
                    color: "var(--text-secondary)",
                    lineHeight: 1.5,
                  }}
                >
                  {item.summary ?? item.content?.slice(0, 60) ?? ""}
                </span>
                <span style={{ fontSize: 11, color: "#0ea5e9" }}>
                  {t("patientPortal.viewFullText")} →
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <Modal
        title={t("patientPortal.shareLink")}
        open={shareOpen}
        onCancel={() => setShareOpen(false)}
        footer={null}
        width={480}
      >
        {!selectedAccess ? (
          <Alert
            type="warning"
            showIcon
            message={t("stage8b.portal.shareSelectReport")}
          />
        ) : (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "var(--space-3, 12px)",
            }}
          >
            <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
              {t("stage8b.portal.shareSummary", {
                name: selectedAccess.patientName,
                id: selectedAccess.reportId,
              })}
            </div>
            {shareLink ? (
              <>
                <div style={{ fontSize: 12, fontWeight: 600 }}>
                  {t("stage8b.portal.shareLinkReady")}
                </div>
                <Typography.Paragraph
                  copyable={{
                    text: shareLink.password
                      ? `${shareLink.url}  ${t("stage8b.portal.password")}: ${shareLink.password}`
                      : shareLink.url,
                  }}
                  style={{ marginBottom: 0, wordBreak: "break-all" }}
                >
                  {shareLink.url}
                </Typography.Paragraph>
                {shareLink.password && (
                  <div style={{ fontSize: 12 }}>
                    {t("stage8b.portal.password")}:{" "}
                    <code>{shareLink.password}</code>
                  </div>
                )}
              </>
            ) : (
              <Button
                type="primary"
                loading={shareCreating}
                onClick={() => void handleCreateShare()}
              >
                {t("stage8b.portal.generateShare")}
              </Button>
            )}
            {shareError && <Alert type="error" showIcon message={shareError} />}
          </div>
        )}
      </Modal>

      {/* [G005 Wave1B] 宣教材料详情 Modal (getEducation) */}
      <Modal
        title={`${t("patientPortal.educationMaterialsTitle")} - ${educationDetail?.title ?? educationDetail?.key ?? ""}`}
        open={!!educationDetail}
        onCancel={() => setEducationDetail(null)}
        footer={
          <button
            onClick={() => setEducationDetail(null)}
            style={{
              padding: "6px 16px",
              border: "1px solid var(--border-color)",
              borderRadius: 6,
              background: "var(--bg-card)",
              color: "var(--text-secondary)",
              fontSize: 12,
              cursor: "pointer",
            }}
          >
            {t("patientPortal.close")}
          </button>
        }
        width={560}
      >
        {educationDetail && (
          <div style={{ marginTop: "var(--space-2, 8px)" }}>
            <div style={{ marginBottom: "var(--space-2, 8px)" }}>
              <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                {(educationDetail.category
                  ? `${t("patientPortal.categoryLabel")}: ${educationDetail.category} · `
                  : "") +
                  (educationDetail.contentType
                    ? `${t("patientPortal.typeLabel")}: ${educationDetail.contentType}`
                    : "")}
              </span>
            </div>
            <div
              style={{
                fontSize: 12,
                color: "var(--text-primary)",
                lineHeight: 1.8,
                whiteSpace: "pre-wrap",
                maxHeight: 360,
                overflowY: "auto",
              }}
            >
              {educationDetail.content ??
                educationDetail.value ??
                t("patientPortal.noContent")}
            </div>
            {educationDetail.updatedAt && (
              <div
                style={{
                  marginTop: "var(--space-2, 8px)",
                  fontSize: 11,
                  color: "var(--text-secondary)",
                }}
              >
                {t("patientPortal.updated")}:{" "}
                {String(educationDetail.updatedAt).slice(0, 10)}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* [G005 Wave1B] 报告详情 Modal (getReport) */}
      <Modal
        title={`${t("patientPortal.reportDetailTitle")} - ${reportDetail?.patientName ?? reportDetail?.id ?? ""}`}
        open={!!reportDetail}
        onCancel={() => setReportDetail(null)}
        footer={
          <button
            onClick={() => setReportDetail(null)}
            style={{
              padding: "6px 16px",
              border: "1px solid var(--border-color)",
              borderRadius: 6,
              background: "var(--bg-card)",
              color: "var(--text-secondary)",
              fontSize: 12,
              cursor: "pointer",
            }}
          >
            {t("patientPortal.close")}
          </button>
        }
        width={560}
      >
        {reportDetail && (
          <div style={{ marginTop: "var(--space-2, 8px)" }}>
            {reportDetail.error ? (
              <div
                style={{
                  padding: "var(--space-4, 16px)",
                  textAlign: "center",
                  color: "var(--text-secondary)",
                  fontSize: 12,
                }}
              >
                {reportDetail.error}
              </div>
            ) : (
              <>
                <div
                  style={{
                    display: "flex",
                    gap: "var(--space-2, 8px)",
                    marginBottom: 10,
                    flexWrap: "wrap",
                  }}
                >
                  {reportDetail.modality && (
                    <StatusTag status="info">{reportDetail.modality}</StatusTag>
                  )}
                  {reportDetail.bodyPart && (
                    <StatusTag status="info">{reportDetail.bodyPart}</StatusTag>
                  )}
                  {reportDetail.examDate && (
                    <StatusTag status="neutral">
                      {String(reportDetail.examDate).slice(0, 10)}
                    </StatusTag>
                  )}
                  <StatusTag
                    status={reportDetail.isCritical ? "critical" : "success"}
                  >
                    {reportDetail.isCritical
                      ? t("patientPortal.critical")
                      : `${t("patientPortal.stateLabel")}: ${reportDetail.state ?? "-"}`}
                  </StatusTag>
                </div>
                {reportDetail.findings && (
                  <DetailBlock
                    label={t("patientPortal.detailFindings")}
                    value={reportDetail.findings}
                  />
                )}
                {reportDetail.impression && (
                  <DetailBlock
                    label={t("patientPortal.detailImpression")}
                    value={reportDetail.impression}
                  />
                )}
                {reportDetail.diagnosis && (
                  <DetailBlock
                    label={t("patientPortal.detailDiagnosis")}
                    value={reportDetail.diagnosis}
                  />
                )}
                {reportDetail.recommendations && (
                  <DetailBlock
                    label={t("patientPortal.detailRecommendation")}
                    value={reportDetail.recommendations}
                  />
                )}
                {reportDetail.conclusion && (
                  <DetailBlock
                    label={t("patientPortal.detailConclusion")}
                    value={reportDetail.conclusion}
                  />
                )}
                {!(
                  reportDetail.findings ||
                  reportDetail.impression ||
                  reportDetail.diagnosis ||
                  reportDetail.recommendations ||
                  reportDetail.conclusion
                ) && (
                  <div
                    style={{
                      padding: "var(--space-4, 16px)",
                      textAlign: "center",
                      color: "var(--text-secondary)",
                      fontSize: 12,
                    }}
                  >
                    {t("patientPortal.noReportText")}
                  </div>
                )}
                {reportDetail.signedAt && (
                  <div
                    style={{
                      marginTop: 10,
                      fontSize: 11,
                      color: "var(--text-secondary)",
                    }}
                  >
                    {t("patientPortal.signedAt")}:{" "}
                    {String(reportDetail.signedAt)
                      .replace("T", " ")
                      .slice(0, 16)}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </Modal>

      {/* [G005 Wave1A P0] 服务反馈 (POST /patient-portal/feedback) */}
      <Modal
        title={
          <span>
            <MessageSquarePlus size={16} style={{ marginRight: 6 }} />
            {t("patientPortal.serviceFeedback")}
          </span>
        }
        open={feedbackOpen}
        onOk={() => void handleSubmitFeedback()}
        onCancel={() => setFeedbackOpen(false)}
        okText={t("patientPortal.submitFeedback")}
        cancelText={t("patientPortal.cancel")}
        confirmLoading={feedbackSubmitting}
        width={420}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-3, 12px)",
          }}
        >
          <div>
            <div
              style={{
                fontSize: 12,
                color: "var(--text-secondary)",
                marginBottom: "var(--space-1, 4px)",
              }}
            >
              {t("patientPortal.satisfaction")}
            </div>
            <Rate value={feedbackRating} onChange={setFeedbackRating} />
          </div>
          <div>
            <div
              style={{
                fontSize: 12,
                color: "var(--text-secondary)",
                marginBottom: "var(--space-1, 4px)",
              }}
            >
              {t("patientPortal.suggestions")}
            </div>
            <Input.TextArea
              rows={3}
              maxLength={500}
              placeholder={t("patientPortal.feedbackPlaceholder")}
              value={feedbackComment}
              onChange={(e) => setFeedbackComment(e.target.value)}
            />
          </div>
        </div>
      </Modal>
    </PageContainer>
  );
}

// ============================================================
// 手机模型组件
// ============================================================
// 由真实报告字段生成 PDF (Canvas 渲染中文 → jsPDF 嵌入), 不含任何硬编码临床文本
const buildReportPdf = (
  report: ReportDetailView | null,
  fallbackName: string,
): Blob | null => {
  const sections = [
    { label: t("patientPortal.detailFindings"), value: report?.findings },
    { label: t("patientPortal.detailImpression"), value: report?.impression },
    { label: t("patientPortal.detailDiagnosis"), value: report?.diagnosis },
    {
      label: t("patientPortal.detailRecommendation"),
      value: report?.recommendations,
    },
    { label: t("patientPortal.detailConclusion"), value: report?.conclusion },
  ].filter(
    (s) =>
      s.value !== undefined &&
      s.value !== null &&
      String(s.value).trim() !== "",
  );
  if (sections.length === 0) return null;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const width = 1240;
  const margin = 72;
  const maxWidth = width - margin * 2;
  const family = '"Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif';
  const titleFont = `bold 38px ${family}`;
  const metaFont = `22px ${family}`;
  const labelFont = `bold 26px ${family}`;
  const bodyFont = `24px ${family}`;
  const metaLines = [
    `${t("patientPortal.patient")}: ${report?.patientName ?? fallbackName}`,
    `${t("patientPortal.reportDetailTitle")}: ${report?.id ?? report?.examId ?? "-"}`,
    ...(report?.examDate
      ? [
          `${t("consultation.examDate")}: ${String(report.examDate).slice(0, 10)}`,
        ]
      : []),
    ...(report?.signedAt
      ? [
          `${t("patientPortal.signedAt")}: ${String(report.signedAt).replace("T", " ").slice(0, 16)}`,
        ]
      : []),
  ];
  const wrap = (value: string): string[] => {
    ctx.font = bodyFont;
    const out: string[] = [];
    for (const paragraph of value.split(/\r?\n/)) {
      if (!paragraph) {
        out.push("");
        continue;
      }
      let line = "";
      for (const ch of paragraph) {
        const candidate = line + ch;
        if (line && ctx.measureText(candidate).width > maxWidth) {
          out.push(line);
          line = ch;
        } else {
          line = candidate;
        }
      }
      out.push(line);
    }
    return out;
  };
  const blocks = sections.map((s) => ({
    label: s.label,
    lines: wrap(String(s.value)),
  }));
  let height = margin + 64 + metaLines.length * 34 + 20;
  for (const b of blocks) height += 44 + b.lines.length * 34 + 16;
  height += margin;
  canvas.width = width;
  canvas.height = Math.max(height, 1000);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textBaseline = "top";
  let y = margin;
  ctx.fillStyle = "#0f172a";
  ctx.font = titleFont;
  const title =
    `${report?.modality ?? ""} ${report?.bodyPart ?? ""}`.trim() ||
    t("patientPortal.reportDetailTitle");
  ctx.fillText(title, margin, y);
  y += 64;
  ctx.font = metaFont;
  ctx.fillStyle = "#475569";
  for (const meta of metaLines) {
    ctx.fillText(meta, margin, y);
    y += 34;
  }
  y += 20;
  for (const block of blocks) {
    ctx.font = labelFont;
    ctx.fillStyle = "#0f172a";
    ctx.fillText(block.label, margin, y);
    y += 44;
    ctx.font = bodyFont;
    ctx.fillStyle = "#1e293b";
    for (const line of block.lines) {
      ctx.fillText(line, margin, y);
      y += 34;
    }
    y += 16;
  }
  const image = canvas.toDataURL("image/png");
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const imgWidth = 210;
  const imgHeight = (canvas.height * imgWidth) / canvas.width;
  const pageHeight = 297;
  let offset = 0;
  doc.addImage(image, "PNG", 0, offset, imgWidth, imgHeight);
  while (imgHeight + offset > pageHeight) {
    offset -= pageHeight;
    doc.addPage();
    doc.addImage(image, "PNG", 0, offset, imgWidth, imgHeight);
  }
  return doc.output("blob") as Blob;
};

const PhoneMockup: React.FC<{
  access: PatientReportAccess;
  fetchReport?: boolean;
}> = ({ access, fetchReport = true }) => {
  const [tab, setTab] = useState<"home" | "report" | "image" | "me">("home");
  const [reportData, setReportData] = useState<PortalReportDto | null>(null);
  const [reportLoading, setReportLoading] = useState(false);

  // 报告内容一律来自真实接口 (GET /patient-portal/reports/:id), 不使用硬编码临床文本
  useEffect(() => {
    let cancelled = false;
    setReportData(null);
    if (!fetchReport) {
      setReportLoading(false);
      return () => {
        cancelled = true;
      };
    }
    setReportLoading(true);
    void (async () => {
      try {
        const res = await patientPortalApi.getReport(access.reportId);
        if (!cancelled && res.success && res.data) setReportData(res.data);
      } catch {
        /* 报告接口不可用 → 保持空态, 不展示任何演示临床文本 */
      }
      if (!cancelled) setReportLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [access.reportId, fetchReport]);

  const loadReport = async (): Promise<PortalReportDto | null> => {
    if (reportData) return reportData;
    try {
      const res = await patientPortalApi.getReport(access.reportId);
      if (res.success && res.data) {
        setReportData(res.data);
        return res.data;
      }
    } catch {
      /* fallthrough */
    }
    return null;
  };

  const handleDownloadPdf = async () => {
    const report = reportData ?? (await loadReport());
    if (!report) {
      message.error(t("patientPortal.pdfReportUnavailable"));
      return;
    }
    const blob = buildReportPdf(report, access.patientName);
    if (!blob) {
      message.warning(t("patientPortal.pdfNoReportText"));
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${access.patientName}-${t("patientPortal.reportFileNameSuffix")}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
    message.success(t("patientPortal.pdfDownloadStarted"));
  };

  const handleShare = async () => {
    try {
      const res = await shareApi.create({
        studyId: access.reportId,
        patientName: access.patientName,
        toDept: "patient-portal",
        protocol: "wado",
        expiresAt: access.expiresAt || undefined,
      });
      if (!res.success || !res.data) {
        message.error(
          res.error?.message ?? t("stage8b.portal.shareCreateFailed"),
        );
        return;
      }
      let url = res.data.url;
      if (!url) {
        const linkRes = await shareApi.copyLink(res.data.id);
        if (!linkRes.success || !linkRes.data?.url) {
          message.error(
            linkRes.error?.message ?? t("stage8b.portal.shareNoUrl"),
          );
          return;
        }
        url = linkRes.data.url;
      }
      const fullUrl = url.startsWith("http")
        ? url
        : `${window.location.origin}${url}`;
      try {
        await navigator.clipboard.writeText(fullUrl);
        message.success(t("patientPortal.shareCopied"));
      } catch {
        message.info(`${t("patientPortal.shareGenerated")}: ${fullUrl}`);
      }
    } catch (e) {
      message.error(
        e instanceof Error ? e.message : t("stage8b.portal.shareCreateFailed"),
      );
    }
  };

  return (
    <div
      style={{
        width: 280,
        height: 560,
        background: "#0f172a",
        borderRadius: 32,
        padding: 10,
        boxShadow: "0 8px 24px rgba(0,0,0,0.3)",
      }}
    >
      <div
        style={{
          width: "100%",
          height: "100%",
          background: "var(--bg-card)",
          borderRadius: 24,
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {/* 状态栏 */}
        <div
          style={{
            background: "linear-gradient(135deg, #0ea5e9, #0284c7)",
            color: "#fff",
            padding: "8px 12px",
            fontSize: 12,
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <span>9:41</span>
            <span></span>
          </div>
        </div>

        {/* 内容区 */}
        <div style={{ flex: 1, overflow: "auto", padding: 10, fontSize: 12 }}>
          {tab === "home" && (
            <div>
              <div
                style={{
                  background: "linear-gradient(135deg, #0ea5e9, #0284c7)",
                  color: "#fff",
                  padding: "var(--space-3, 12px)",
                  borderRadius: 8,
                  marginBottom: "var(--space-2, 8px)",
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 700 }}>
                  {t("patientPortal.hello")}
                  {access.patientName}
                </div>
                <div style={{ fontSize: 12, opacity: 0.9, marginTop: 2 }}>
                  {t("patientPortal.reportReady")}
                </div>
                <button
                  onClick={() => setTab("report")}
                  style={{
                    marginTop: "var(--space-2, 8px)",
                    padding: "4px 12px",
                    background: "var(--bg-card)",
                    color: "#0ea5e9",
                    border: "none",
                    borderRadius: 12,
                    fontSize: 12,
                    fontWeight: 600,
                  }}
                >
                  {t("patientPortal.viewReport")} →
                </button>
              </div>
              <div
                style={{
                  background: "var(--bg-card)",
                  padding: "var(--space-2, 8px)",
                  borderRadius: 6,
                  marginBottom: 6,
                }}
              >
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    marginBottom: "var(--space-1, 4px)",
                  }}
                >
                  {t("patientPortal.myReports")}
                </div>
                <div
                  style={{
                    padding: 6,
                    background: "var(--bg-card)",
                    borderRadius: 4,
                    fontSize: 12,
                  }}
                >
                  <div>胸部 CT 平扫</div>
                  <div style={{ color: "var(--text-secondary)", marginTop: 2 }}>
                    2026-06-04 · 14:30
                  </div>
                </div>
              </div>
              <div
                style={{
                  background: "var(--bg-card)",
                  padding: "var(--space-2, 8px)",
                  borderRadius: 6,
                }}
              >
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    marginBottom: "var(--space-1, 4px)",
                  }}
                >
                  {t("patientPortal.quickEntry")}
                </div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(4, 1fr)",
                    gap: 6,
                    fontSize: 12,
                  }}
                >
                  <div style={{ textAlign: "center" }}>
                    <br />
                    {t("patientPortal.download")}
                  </div>
                  <div style={{ textAlign: "center" }}>
                    <br />
                    {t("patientPortal.share")}
                  </div>
                  <div style={{ textAlign: "center" }}>
                    <br />
                    {t("patientPortal.image")}
                  </div>
                  <div style={{ textAlign: "center" }}>
                    <br />
                    {t("patientPortal.consult")}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === "report" && (
            <div>
              <div
                style={{
                  background: "var(--bg-card)",
                  padding: 10,
                  borderRadius: 6,
                  marginBottom: 6,
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
                  {`${reportData?.modality ?? ""} ${reportData?.bodyPart ?? ""}`.trim() ||
                    t("patientPortal.reportDetailTitle")}
                </div>
                <div
                  style={{
                    padding: 6,
                    background: "var(--color-success-bg)",
                    borderRadius: 4,
                    fontSize: 12,
                    color: "#047857",
                    marginBottom: 6,
                  }}
                >
                  {reportLoading
                    ? t("patientPortal.loadingReport")
                    : (reportData?.state ?? t("patientPortal.reportApproved"))}
                </div>
                <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                  {reportData?.findings && (
                    <div style={{ marginBottom: "var(--space-1, 4px)" }}>
                      <strong>{t("patientPortal.detailFindings")}：</strong>
                      {reportData.findings}
                    </div>
                  )}
                  {reportData?.impression && (
                    <div style={{ marginBottom: "var(--space-1, 4px)" }}>
                      <strong>{t("patientPortal.detailImpression")}：</strong>
                      {reportData.impression}
                    </div>
                  )}
                  {reportData?.diagnosis && (
                    <div style={{ marginBottom: "var(--space-1, 4px)" }}>
                      <strong>{t("patientPortal.detailDiagnosis")}：</strong>
                      {reportData.diagnosis}
                    </div>
                  )}
                  {reportData?.recommendations && (
                    <div>
                      <strong>
                        {t("patientPortal.detailRecommendation")}：
                      </strong>
                      {reportData.recommendations}
                    </div>
                  )}
                  {!reportLoading && !reportData && (
                    <div style={{ color: "var(--text-secondary)" }}>
                      {t("patientPortal.noReportText")}
                    </div>
                  )}
                </div>
                <div
                  style={{
                    display: "flex",
                    gap: "var(--space-1, 4px)",
                    marginTop: "var(--space-2, 8px)",
                  }}
                >
                  <button
                    onClick={() => void handleDownloadPdf()}
                    style={{
                      flex: 1,
                      padding: "4px 8px",
                      background: "#0ea5e9",
                      color: "#fff",
                      border: "none",
                      borderRadius: 4,
                      fontSize: 12,
                    }}
                  >
                    PDF
                  </button>
                  <button
                    onClick={() => setTab("image")}
                    style={{
                      flex: 1,
                      padding: "4px 8px",
                      background: "#10b981",
                      color: "#fff",
                      border: "none",
                      borderRadius: 4,
                      fontSize: 12,
                    }}
                  >
                    {t("patientPortal.image")}
                  </button>
                  <button
                    onClick={() => void handleShare()}
                    style={{
                      flex: 1,
                      padding: "4px 8px",
                      background: "var(--color-warning-500)",
                      color: "#fff",
                      border: "none",
                      borderRadius: 4,
                      fontSize: 12,
                    }}
                  >
                    {t("patientPortal.share")}
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === "image" && (
            <div
              style={{
                background: "#0f172a",
                padding: 6,
                borderRadius: 6,
                color: "#fff",
                textAlign: "center",
              }}
            >
              <div style={{ fontSize: 12, marginBottom: 6 }}>
                {t("patientPortal.imageThumbnails")}
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(2, 1fr)",
                  gap: "var(--space-1, 4px)",
                }}
              >
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <div
                    key={i}
                    style={{
                      aspectRatio: 1,
                      background: "linear-gradient(135deg, #1e293b, #334155)",
                      borderRadius: 4,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 12,
                    }}
                  >
                    {i}
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === "me" && (
            <div
              style={{
                background: "var(--bg-card)",
                padding: 10,
                borderRadius: 6,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "var(--space-2, 8px)",
                  marginBottom: 10,
                }}
              >
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: "50%",
                    background: "#0ea5e9",
                    color: "#fff",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {access.patientName[0]}
                </div>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700 }}>
                    {access.patientName}
                  </div>
                  <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                    {t("patientPortal.realNameVerified")}{" "}
                  </div>
                </div>
              </div>
              {[
                { icon: "", label: t("patientPortal.accountSecurity") },
                { icon: "", label: t("patientPortal.deviceManagement") },
                { icon: "", label: t("patientPortal.loginHistory") },
                { icon: "", label: t("patientPortal.settings") },
                { icon: "", label: t("patientPortal.about") },
              ].map((m, i) => (
                <div
                  key={i}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    padding: "8px 4px",
                    borderBottom: "1px solid var(--border-light)",
                    fontSize: 12,
                  }}
                >
                  <span style={{ marginRight: 6 }}>{m.icon}</span>
                  <span>{m.label}</span>
                  <ChevronRight
                    size={10}
                    style={{ marginLeft: "auto" }}
                    color="var(--text-secondary)"
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 底部 Tab */}
        <div
          style={{
            background: "var(--bg-card)",
            borderTop: "1px solid var(--border-color)",
            display: "flex",
          }}
        >
          {(
            [
              { key: "home", icon: "", label: t("patientPortal.tabHome") },
              { key: "report", icon: "", label: t("patientPortal.tabReport") },
              { key: "image", icon: "", label: t("patientPortal.tabImage") },
              { key: "me", icon: "", label: t("patientPortal.tabMe") },
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              style={{
                flex: 1,
                padding: "6px 4px",
                border: "none",
                background: "transparent",
                color: tab === t.key ? "#0ea5e9" : "#94a3b8",
                fontSize: 12,
                fontWeight: tab === t.key ? 700 : 400,
                cursor: "pointer",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 2,
              }}
            >
              <span style={{ fontSize: 14 }}>{t.icon}</span>
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

// ============================================================
// KPI
// ============================================================
const KpiCard: React.FC<{
  icon: React.ComponentType<{ size?: number }>;
  label: string;
  value: number | string;
  color: string;
}> = ({ icon: Icon, label, value, color }) => {
  const c =
    (
      {
        "var(--color-error-600)": "error",
        "var(--color-error-500)": "error",
        "#ff4d4f": "error",
        "#cf1322": "error",
        "var(--color-warning-500)": "warning",
        "#faad14": "warning",
        "#fa8c16": "warning",
        "#ed8936": "warning",
        "var(--color-success-600)": "success",
        "var(--color-success-500)": "success",
        "#52c41a": "success",
        "#10b981": "success",
        "var(--color-primary-600)": "primary",
        "#1890ff": "primary",
        "var(--color-primary-700)": "primary",
      } as Record<string, string>
    )[color] ?? color;
  return (
    <StatCard title={label} value={value} icon={<Icon size={18} />} color={c} />
  );
};

// ============================================================
// 信息
// ============================================================
const InfoCell: React.FC<{
  icon: React.ComponentType<{ size?: number }>;
  label: string;
  value: number | string;
  color: string;
}> = ({ icon: Icon, label, value, color }) => (
  <div>
    <div
      style={{
        fontSize: 12,
        color: "var(--text-secondary)",
        display: "flex",
        alignItems: "center",
        gap: "var(--space-1, 4px)",
      }}
    >
      <Icon size={10} /> {label}
    </div>
    <div style={{ fontSize: 18, fontWeight: 700, color, marginTop: 2 }}>
      {value}
    </div>
  </div>
);

// [G005 Wave1B] 报告详情文本块
const DetailBlock: React.FC<{ label: string; value: string }> = ({
  label,
  value,
}) => (
  <div style={{ marginBottom: 10 }}>
    <div
      style={{
        fontSize: 12,
        fontWeight: 600,
        color: "var(--color-primary-800)",
        marginBottom: "var(--space-1, 4px)",
      }}
    >
      {label}
    </div>
    <div
      style={{
        fontSize: 12,
        color: "var(--text-primary)",
        lineHeight: 1.7,
        background: "var(--bg-card)",
        padding: "var(--space-2, 8px)",
        borderRadius: 6,
        border: "1px solid var(--border-color)",
        whiteSpace: "pre-wrap",
      }}
    >
      {value}
    </div>
  </div>
);

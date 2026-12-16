/**
 * G005 RIS - 报告发布页面 v3.0.4.0
 * 已签发 → 已发布
 * v3.0.4.0: 强制每条报告单独输入质量分 + 确认弹窗，禁止一键发布全部
 */
import { useState, useEffect } from "react";
import type { HTMLAttributes } from "react";
import type { ColumnsType } from "antd/es/table";
import { Typography } from "antd";
import { useReportStore } from "../store";
import { reportApi } from "../services/api";
import type { ReportDto } from "../services/api";
import { DataTable } from "../components/common/DataTable";

const { Title } = Typography;

const MIN_QUALITY_SCORE = 60;

export default function PublishPage() {
  const [reports, setReports] = useState<ReportDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [publishing, setPublishing] = useState<string | null>(null);
  const [qualityScores, setQualityScores] = useState<Record<string, string>>(
    {},
  );
  const [confirming, setConfirming] = useState<{
    id: string;
    report: ReportDto;
    score: number;
  } | null>(null);

  useEffect(() => {
    void (async () => {
      setLoading(true);
      setError(null);
      try {
        // [v3.0.6.11-95 Wave3B P1] 后端 list 筛选状态走英文枚举 (statusMeta 映射层: 已签发 → SIGNED)
        const res = await reportApi.list({ state: "SIGNED" });
        // [W4] api.getList 已归一化为 { items, total }
        const list = res.data?.items ?? [];
        if (res.success && Array.isArray(list)) {
          setReports(list as ReportDto[]);
        } else {
          setError(res.error?.message ?? "加载已签发报告失败");
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : "网络错误");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handlePublishClick = (report: ReportDto) => {
    const raw = qualityScores[report.id] ?? "";
    const score = Number(raw);
    if (raw.trim() === "" || Number.isNaN(score)) {
      setError(`请先为报告 ${report.reportId} 输入有效的质量分`);
      return;
    }
    if (score < MIN_QUALITY_SCORE) {
      setError(`质量分 ${score} 低于最低阈值 ${MIN_QUALITY_SCORE},无法发布`);
      return;
    }
    setError(null);
    setConfirming({ id: report.id, report, score });
  };

  const handleConfirmPublish = async () => {
    if (!confirming) return;
    const { id, score } = confirming;
    setConfirming(null);
    setPublishing(id);
    try {
      await useReportStore.getState().publish(id, score);
      setReports((prev) => prev.filter((r) => r.id !== id));
      setQualityScores((prev) => {
        const { [id]: _drop, ...rest } = prev;
        void _drop;
        return rest;
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "发布失败");
    } finally {
      setPublishing(null);
    }
  };

  const columns: ColumnsType<ReportDto> = [
    {
      title: "患者 / 检查",
      dataIndex: "patientName",
      key: "patient",
      render: (_: unknown, r) => (
        <div>
          <div style={{ fontWeight: 600, color: "var(--text-primary)" }}>
            {r.patientName}
          </div>
          <div
            style={{
              fontSize: 12,
              color: "var(--text-secondary)",
              marginTop: "var(--space-1, 4px)",
            }}
          >
            {r.modality} · {r.bodyPart} · {r.reportId}
          </div>
        </div>
      ),
    },
    { title: "报告号", dataIndex: "reportId", key: "reportId", width: 160 },
    {
      title: `质量分(≥ ${MIN_QUALITY_SCORE})`,
      key: "qualityScore",
      width: 160,
      render: (_: unknown, r) => {
        const raw = qualityScores[r.id] ?? "";
        return (
          <input
            type="number"
            min={0}
            max={100}
            value={raw}
            // [v3.0.6.25-1] 表格内数字输入无 label, 补可访问名 (列头文字不作为控件名)
            aria-label={`质量分(≥ ${MIN_QUALITY_SCORE})`}
            data-testid={`publish-score-${r.id}`}
            onChange={(e) =>
              setQualityScores((prev) => ({ ...prev, [r.id]: e.target.value }))
            }
            style={{
              width: 96,
              padding: "6px 8px",
              border: "1px solid var(--border-color)",
              borderRadius: 4,
              fontSize: 12,
              color: "var(--text-primary)",
            }}
            placeholder="0-100"
          />
        );
      },
    },
    {
      title: "操作",
      key: "action",
      width: 130,
      render: (_: unknown, r) => {
        const raw = qualityScores[r.id] ?? "";
        const score = Number(raw);
        const scoreValid =
          raw.trim() !== "" &&
          !Number.isNaN(score) &&
          score >= MIN_QUALITY_SCORE;
        return (
          <button
            onClick={() => handlePublishClick(r)}
            disabled={publishing === r.id || !scoreValid}
            title={
              !scoreValid
                ? `请录入 ≥ ${MIN_QUALITY_SCORE} 的质量分`
                : "发布该报告"
            }
            style={{
              padding: "6px 16px",
              background:
                publishing === r.id || !scoreValid
                  ? "var(--color-gray-500)"
                  : "var(--color-success-700)",
              color: "#fff",
              border: "none",
              borderRadius: 4,
              fontSize: 12,
              fontWeight: 600,
              cursor:
                publishing === r.id || !scoreValid ? "not-allowed" : "pointer",
            }}
          >
            {publishing === r.id ? "发布中..." : "发布"}
          </button>
        );
      },
    },
  ];

  return (
    <div
      style={{
        padding: "var(--space-6, 24px)",
        maxWidth: 1200,
        margin: "0 auto",
        background: "var(--bg-card)",
      }}
    >
      <div style={{ marginBottom: "var(--space-5, 20px)" }}>
        <Title level={4} style={{ margin: 0 }}>
          报告发布管理
        </Title>
        <p
          style={{
            fontSize: 12,
            color: "var(--text-secondary)",
            marginTop: "var(--space-1, 4px)",
          }}
        >
          已签发报告需录入质量分(≥ {MIN_QUALITY_SCORE}
          )后逐条确认发布,防止误操作批量上发布队列。
        </p>
      </div>

      {error && (
        <div
          role="alert"
          style={{
            marginBottom: "var(--space-3, 12px)",
            padding: "8px 14px",
            background: "var(--color-error-bg)",
            border: "1px solid #fca5a5",
            color: "#7f1d1d",
            borderRadius: 6,
            fontSize: 12,
          }}
        >
          {error}
        </div>
      )}

      <DataTable<ReportDto>
        columns={columns}
        dataSource={reports}
        rowKey="id"
        loading={loading}
        emptyText={
          <span data-testid="publish-empty">暂无待发布的已签发报告</span>
        }
        onRow={(r) =>
          ({
            "data-testid": `publish-row-${r.id}`,
          }) as HTMLAttributes<HTMLElement>
        }
        scroll={{ x: "max-content" }}
      />

      {confirming && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="publish-confirm-title"
          data-testid="publish-confirm"
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.55)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
          }}
        >
          <div
            style={{
              background: "var(--bg-card)",
              borderRadius: 8,
              padding: "var(--space-6, 24px)",
              width: 420,
              maxWidth: "90%",
            }}
          >
            <Title level={5} id="publish-confirm-title" style={{ margin: 0 }}>
              确认发布报告
            </Title>
            <p
              style={{
                fontSize: 12,
                color: "var(--text-secondary)",
                lineHeight: 1.6,
                marginTop: "var(--space-3, 12px)",
              }}
            >
              报告号 <strong>{confirming.report.reportId}</strong> · 患者{" "}
              <strong>{confirming.report.patientName}</strong>
              <br />
              质量分 <strong>{confirming.score}</strong>{" "}
              已通过阈值校验,确认发布到队列?
            </p>
            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: "var(--space-2, 8px)",
                marginTop: "var(--space-4, 16px)",
              }}
            >
              <button
                onClick={() => setConfirming(null)}
                style={{
                  padding: "6px 14px",
                  background: "#e2e8f0",
                  color: "var(--text-primary)",
                  border: "none",
                  borderRadius: 4,
                  fontSize: 12,
                  cursor: "pointer",
                }}
              >
                取消
              </button>
              <button
                onClick={handleConfirmPublish}
                style={{
                  padding: "6px 14px",
                  background: "var(--color-success-700)",
                  color: "#fff",
                  border: "none",
                  borderRadius: 4,
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                确认发布
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

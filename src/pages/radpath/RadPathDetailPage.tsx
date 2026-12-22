import { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { message, Typography } from "antd";
import {
  ArrowLeft,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  FileText,
  Microscope,
} from "lucide-react";
import { radpathApi, type RadPathRecord } from "../../services/api/radpathApi";

const consistencyColor: Record<string, string> = {
  concordant: "#10b981",
  discordant: "var(--color-error-500)",
  pending: "#94a3b8",
};
const consistencyLabel: Record<string, string> = {
  concordant: "一致",
  discordant: "不一致",
  pending: "待审",
};

function diffFields(rad: string, path: string) {
  if (!rad || !path) return [];
  const radWords = new Set(rad.split(/[,，、\s]+/).filter(Boolean));
  const pathWords = new Set(path.split(/[,，、\s]+/).filter(Boolean));
  const diff: string[] = [];
  for (const w of radWords) {
    if (!pathWords.has(w)) diff.push(w);
  }
  for (const w of pathWords) {
    if (!radWords.has(w) && !diff.includes(w)) diff.push(w);
  }
  return diff;
}

export default function RadPathDetailPage() {
  const { reportId } = useParams<{ reportId: string }>();
  const navigate = useNavigate();
  const [record, setRecord] = useState<RadPathRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!reportId) return;
    setLoading(true);
    radpathApi
      .findByReport(reportId)
      .then((res) => {
        if (res.success && res.data) setRecord(res.data);
        else throw new Error(res.error?.message || "未找到记录");
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [reportId]);

  const handleMark = useCallback(
    async (consistency: "concordant" | "discordant" | "pending") => {
      if (!record) return;
      setSaving(true);
      try {
        const res = await radpathApi.updateConsistency({
          id: record.id,
          consistency,
        });
        if (res.success && res.data) {
          setRecord(res.data);
        } else {
          throw new Error(res.error?.message || "标记失败");
        }
      } catch (e) {
        message.error((e as Error).message || "标记失败");
      } finally {
        setSaving(false);
      }
    },
    [record],
  );

  if (loading)
    return (
      <div
        style={{
          padding: "var(--space-10, 40px)",
          textAlign: "center",
          color: "var(--text-muted, #64748b)",
        }}
      >
        加载中...
      </div>
    );
  if (error)
    return (
      <div
        style={{
          padding: "var(--space-10, 40px)",
          textAlign: "center",
          color: "var(--color-error-600)",
        }}
      >
        {error}
      </div>
    );
  if (!record) return null;

  const diffs = diffFields(record.radFinding, record.pathResult);

  return (
    <div
      style={{
        padding: "var(--space-5, 20px)",
        maxWidth: 1400,
        margin: "0 auto",
      }}
    >
      <div
        style={{
          marginBottom: "var(--space-4, 16px)",
          display: "flex",
          alignItems: "center",
          gap: "var(--space-3, 12px)",
        }}
      >
        <button
          aria-label="返回"
          onClick={() => navigate(-1)}
          style={{
            background: "none",
            border: "1px solid var(--border-color, #cbd5e1)",
            borderRadius: 6,
            padding: "6px 10px",
            cursor: "pointer",
          }}
        >
          <ArrowLeft size={16} />
        </button>
        <div>
          <Typography.Title level={4} style={{ margin: 0 }}>
            Rad-Path 对照详情
          </Typography.Title>
          <p
            style={{
              fontSize: 12,
              color: "var(--text-muted, #64748b)",
              margin: "4px 0 0",
            }}
          >
            {record.report.patient.name} ·{" "}
            {record.report.exam
              ? `${record.report.exam.modality}/${record.report.exam.bodyPart}`
              : ""}{" "}
            · 报告 {record.reportId.slice(0, 8)}
          </p>
        </div>
        <div
          style={{
            marginLeft: "auto",
            display: "flex",
            alignItems: "center",
            gap: "var(--space-2, 8px)",
          }}
        >
          <span style={{ fontSize: 12, color: "var(--text-muted, #64748b)" }}>
            当前状态:
          </span>
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "var(--space-1, 4px)",
              padding: "4px 12px",
              borderRadius: 12,
              fontSize: 12,
              fontWeight: 600,
              background: `${consistencyColor[record.consistency]}20`,
              color: consistencyColor[record.consistency],
            }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: "50%",
                background: consistencyColor[record.consistency],
              }}
            />
            {consistencyLabel[record.consistency]}
          </span>
        </div>
      </div>

      {/* 并排对比 */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: "var(--space-3, 12px)",
          marginBottom: "var(--space-4, 16px)",
        }}
      >
        <div
          style={{
            background: "var(--bg-card)",
            borderRadius: 8,
            border: "1px solid var(--border-color)",
            padding: "var(--space-4, 16px)",
          }}
        >
          <div
            style={{
              fontSize: 14,
              fontWeight: 700,
              color: "var(--color-primary-800)",
              marginBottom: "var(--space-3, 12px)",
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <FileText size={14} /> 影像报告
          </div>
          <div
            style={{
              fontSize: 12,
              color: "var(--text-muted, #64748b)",
              marginBottom: "var(--space-1, 4px)",
            }}
          >
            所见
          </div>
          <div
            style={{
              fontSize: 12,
              color: "var(--text-primary)",
              whiteSpace: "pre-wrap",
              marginBottom: "var(--space-3, 12px)",
              padding: "var(--space-2, 8px)",
              background: "var(--bg-card)",
              borderRadius: 4,
              minHeight: 60,
            }}
          >
            {record.radFinding || record.report.findings}
          </div>
          <div
            style={{
              fontSize: 12,
              color: "var(--text-muted, #64748b)",
              marginBottom: "var(--space-1, 4px)",
            }}
          >
            结论
          </div>
          <div
            style={{
              fontSize: 12,
              color: "var(--text-primary)",
              whiteSpace: "pre-wrap",
              padding: "var(--space-2, 8px)",
              background: "var(--bg-card)",
              borderRadius: 4,
              minHeight: 40,
            }}
          >
            {record.report.conclusion}
          </div>
        </div>

        <div
          style={{
            background: "var(--bg-card)",
            borderRadius: 8,
            border: "1px solid var(--border-color)",
            padding: "var(--space-4, 16px)",
          }}
        >
          <div
            style={{
              fontSize: 14,
              fontWeight: 700,
              color: "#059669",
              marginBottom: "var(--space-3, 12px)",
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <Microscope size={14} /> 病理报告
          </div>
          <div
            style={{
              fontSize: 12,
              color: "var(--text-muted, #64748b)",
              marginBottom: "var(--space-1, 4px)",
            }}
          >
            病理结果
          </div>
          <div
            style={{
              fontSize: 12,
              color: "var(--text-primary)",
              whiteSpace: "pre-wrap",
              padding: "var(--space-2, 8px)",
              background: "var(--color-success-bg)",
              borderRadius: 4,
              minHeight: 100,
            }}
          >
            {record.pathResult}
          </div>
          {record.notes && (
            <>
              <div
                style={{
                  fontSize: 12,
                  color: "var(--text-muted, #64748b)",
                  margin: "12 0 4",
                }}
              >
                备注
              </div>
              <div
                style={{
                  fontSize: 12,
                  color: "var(--text-muted, #64748b)",
                  whiteSpace: "pre-wrap",
                  padding: "var(--space-2, 8px)",
                  background: "var(--color-warning-bg)",
                  borderRadius: 4,
                }}
              >
                {record.notes}
              </div>
            </>
          )}
        </div>
      </div>

      {/* 差异字段高亮 */}
      {diffs.length > 0 && (
        <div
          style={{
            background: "var(--color-warning-bg)",
            borderRadius: 8,
            border: "1px solid var(--color-warning-border)",
            padding: "var(--space-3, 12px)",
            marginBottom: "var(--space-4, 16px)",
          }}
        >
          <div
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: "var(--color-warning)",
              marginBottom: 6,
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <AlertTriangle size={13} /> 差异字段 ({diffs.length})
          </div>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "var(--space-1, 4px)",
            }}
          >
            {diffs.map((d) => (
              <span
                key={d}
                style={{
                  padding: "2px 8px",
                  background: "var(--color-warning-bg)",
                  border: "1px solid #f59e0b40",
                  borderRadius: 4,
                  fontSize: 12,
                  color: "var(--color-warning)",
                }}
              >
                {d}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* 人工标记 */}
      <div
        style={{
          background: "var(--bg-card)",
          borderRadius: 8,
          border: "1px solid var(--border-color)",
          padding: "var(--space-4, 16px)",
        }}
      >
        <div
          style={{
            fontSize: 14,
            fontWeight: 700,
            color: "var(--text-primary)",
            marginBottom: "var(--space-3, 12px)",
          }}
        >
          人工标记一致性
        </div>
        <div style={{ display: "flex", gap: "var(--space-2, 8px)" }}>
          {(["concordant", "discordant", "pending"] as const).map((c) => (
            <button
              key={c}
              onClick={() => handleMark(c)}
              disabled={saving || record.consistency === c}
              style={{
                padding: "10px 20px",
                borderRadius: 8,
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
                border:
                  record.consistency === c
                    ? `2px solid ${consistencyColor[c]}`
                    : "1px solid #cbd5e1",
                background:
                  record.consistency === c
                    ? `${consistencyColor[c]}15`
                    : "var(--bg-card)",
                color:
                  record.consistency === c ? consistencyColor[c] : "#64748b",
                display: "flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              {c === "concordant" && <CheckCircle2 size={16} />}
              {c === "discordant" && <XCircle size={16} />}
              {c === "pending" && <AlertTriangle size={16} />}
              {consistencyLabel[c]}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

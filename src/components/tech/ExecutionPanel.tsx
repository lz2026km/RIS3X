// [G005 W7-Exec] 检查执行只读面板: 扫描协议 / 序列 / 曝光参数 / 序列级 QC / 剂量 + 图像数校验告警
// 供 ExamDetailView (Worklist 详情/独立页) 复用。
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
} from "react";
import { Button, Empty, Input, InputNumber, Spin, Tag, message } from "antd";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Layers,
  Plus,
  ScanLine,
  ShieldCheck,
} from "lucide-react";
import { t } from "../../i18n/appI18n";
import {
  execApi,
  type ExamExecutionSummaryDto,
  type SeriesQcRecordDto,
} from "../../services/api/execApi";

function fmtExposure(params?: Record<string, unknown>): string {
  if (!params) return "--";
  const parts: string[] = [];
  if (params.kVp !== undefined) parts.push(`kVp ${params.kVp}`);
  if (params.mAs !== undefined) parts.push(`mAs ${params.mAs}`);
  if (params.aec !== undefined) parts.push(`AEC ${params.aec ? "on" : "off"}`);
  if (params.rotationTime !== undefined)
    parts.push(`Rota ${params.rotationTime}s`);
  if (params.pitch !== undefined) parts.push(`Pitch ${params.pitch}`);
  if (params.thickness !== undefined) parts.push(`Thk ${params.thickness}`);
  return parts.length > 0 ? parts.join(" · ") : "--";
}

const sectionTitle: CSSProperties = {
  fontSize: 12,
  fontWeight: 600,
  color: "var(--color-primary-800)",
  marginBottom: "var(--space-3, 12px)",
  display: "flex",
  alignItems: "center",
  gap: 6,
};

const panelStyle: CSSProperties = {
  background: "var(--content-bg)",
  borderRadius: 10,
  padding: 14,
};

export interface ExecutionPanelProps {
  examId: string;
  accessionNumber?: string;
  testId?: string;
}

export function ExecutionPanel({
  examId,
  accessionNumber,
  testId = "execution-panel",
}: ExecutionPanelProps) {
  const [data, setData] = useState<ExamExecutionSummaryDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // [v3.0.6.21-3A] 序列登记 (期望/实际图像数) 调真实 API
  const [seriesNumber, setSeriesNumber] = useState<number | null>(null);
  const [imageCount, setImageCount] = useState<number | null>(null);
  const [seriesDesc, setSeriesDesc] = useState("");
  const [registering, setRegistering] = useState(false);

  const loadExecution = useCallback(async () => {
    setLoading(true);
    try {
      const res = await execApi.getExamExecution(examId);
      if (res.success && res.data) {
        setData(res.data);
        setError(null);
      } else {
        setError(res.error?.message ?? t("w7exec.loadFailed"));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t("w7exec.loadFailed"));
    } finally {
      setLoading(false);
    }
  }, [examId]);

  useEffect(() => {
    setSeriesNumber(null);
    setImageCount(null);
    setSeriesDesc("");
    void loadExecution();
  }, [loadExecution]);

  const submitSeries = useCallback(async () => {
    if (seriesNumber === null || imageCount === null) {
      message.warning("请填写序列号与实际图像数");
      return;
    }
    setRegistering(true);
    try {
      const res = await execApi.registerSeries(examId, {
        seriesNumber,
        imageCount,
        description: seriesDesc.trim() || undefined,
      });
      if (!res.success) {
        message.error(res.error?.message ?? "序列登记失败");
        return;
      }
      message.success(`序列 #${seriesNumber} 已登记`);
      setSeriesNumber(null);
      setImageCount(null);
      setSeriesDesc("");
      await loadExecution();
    } catch (err) {
      message.error(err instanceof Error ? err.message : "序列登记失败");
    } finally {
      setRegistering(false);
    }
  }, [examId, seriesNumber, imageCount, seriesDesc, loadExecution]);

  const rejectCount = useMemo(
    () =>
      (data?.seriesQc ?? []).filter(
        (q: SeriesQcRecordDto) => q.quality === "REJECT",
      ).length,
    [data],
  );

  if (loading) {
    return (
      <div
        style={{ padding: "var(--space-6, 24px)", textAlign: "center" }}
        data-testid={`${testId}-loading`}
      >
        <Spin tip={t("w7exec.loading")} />
      </div>
    );
  }
  if (error || !data) {
    return (
      <Empty
        description={error ?? t("w7exec.empty")}
        style={{ padding: "var(--space-6, 24px)" }}
        data-testid={`${testId}-empty`}
      />
    );
  }

  const validation = data.validation;
  return (
    <div data-testid={testId}>
      {validation.expectedImages > 0 && (
        <div
          data-testid={`${testId}-mismatch`}
          style={{
            display: "flex",
            alignItems: "center",
            gap: "var(--space-2, 8px)",
            marginBottom: "var(--space-3, 12px)",
            padding: "8px 12px",
            borderRadius: 8,
            background: validation.imageCountMismatch ? "#fef2f2" : "#f0fdf4",
            border: `1px solid ${validation.imageCountMismatch ? "#fecaca" : "#bbf7d0"}`,
            color: validation.imageCountMismatch
              ? "var(--color-error-600)"
              : "#059669",
            fontSize: 12,
            fontWeight: 600,
          }}
        >
          {validation.imageCountMismatch ? (
            <AlertTriangle size={13} />
          ) : (
            <CheckCircle2 size={13} />
          )}
          {validation.imageCountMismatch
            ? t("w7exec.imageCountMismatch")
            : t("w7exec.imageCountMatch")}
          <span style={{ marginLeft: "auto", fontWeight: 400 }}>
            {t("w7exec.expectedImages")} {validation.expectedImages} /{" "}
            {t("w7exec.capturedImages")} {validation.capturedImages}
            {validation.delta !== 0
              ? ` (Δ${validation.delta > 0 ? "+" : ""}${validation.delta})`
              : ""}
          </span>
        </div>
      )}

      <div
        style={{ marginBottom: "var(--space-5, 20px)" }}
        data-testid={`${testId}-protocol`}
      >
        <div style={sectionTitle}>
          <ScanLine size={14} />
          {t("w7exec.protocol")}
        </div>
        <div style={panelStyle}>
          {data.protocol || data.state.protocolId ? (
            <>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "var(--space-2, 8px)",
                  marginBottom: "var(--space-2, 8px)",
                  flexWrap: "wrap",
                }}
              >
                <span style={{ fontWeight: 700, fontSize: 12 }}>
                  {data.protocol?.name ??
                    data.state.protocolName ??
                    data.state.protocolId}
                </span>
                <Tag color="geekblue">{data.protocol?.modality ?? "--"}</Tag>
                {data.protocol?.code && <Tag>{data.protocol.code}</Tag>}
                <Tag
                  color={
                    (data.protocol?.contrast ?? false) ? "volcano" : "default"
                  }
                >
                  {(data.protocol?.contrast ?? false)
                    ? t("w7exec.contrastYes")
                    : t("w7exec.contrastNo")}
                </Tag>
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: "var(--space-2, 8px)",
                  fontSize: 12,
                }}
              >
                <div>
                  {t("w7exec.exposureParams")}:{" "}
                  <b>
                    {fmtExposure(
                      data.state.exposureParams as
                        Record<string, unknown> | undefined,
                    )}
                  </b>
                </div>
                <div>
                  {t("w7exec.scanRange")}:{" "}
                  <b>{data.state.scanRange?.orientation ?? "--"}</b>
                </div>
                <div>
                  {t("w7exec.expectedSeries")}:{" "}
                  <b>{validation.expectedSeries}</b> ·{" "}
                  {t("w7exec.capturedSeries")}:{" "}
                  <b>{validation.capturedSeries}</b>
                </div>
                <div>
                  {t("w7exec.contrastProtocol")}:{" "}
                  <b>{data.state.contrastProtocolId ?? "--"}</b>
                </div>
              </div>
            </>
          ) : (
            <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
              {t("w7exec.protocolNone")}
            </span>
          )}
        </div>
      </div>

      <div
        style={{ marginBottom: "var(--space-5, 20px)" }}
        data-testid={`${testId}-series`}
      >
        <div style={sectionTitle}>
          <Layers size={14} />
          {t("w7exec.series")} <Tag color="blue">{data.series.length}</Tag>
        </div>
        <div style={panelStyle}>
          {data.series.length === 0 ? (
            <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
              {t("w7exec.empty")}
            </span>
          ) : (
            <table
              style={{
                borderCollapse: "collapse",
                width: "100%",
                fontSize: 12,
              }}
            >
              <thead>
                <tr
                  style={{ color: "var(--text-secondary)", textAlign: "left" }}
                >
                  <th style={{ padding: "4px 8px" }}>
                    {t("w7exec.seriesNumber")}
                  </th>
                  <th style={{ padding: "4px 8px" }}>
                    {t("w7exec.seriesDescription")}
                  </th>
                  <th style={{ padding: "4px 8px" }}>
                    {t("w7exec.imageCount")}
                  </th>
                  <th style={{ padding: "4px 8px" }}>
                    {t("w7exec.exposureParams")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.series.map((s) => (
                  <tr
                    key={s.id}
                    style={{ borderTop: "1px solid var(--border-color)" }}
                  >
                    <td style={{ padding: "6px 8px", fontWeight: 600 }}>
                      #{s.seriesNumber}
                    </td>
                    <td style={{ padding: "6px 8px" }}>{s.description}</td>
                    <td style={{ padding: "6px 8px" }}>{s.imageCount}</td>
                    <td
                      style={{
                        padding: "6px 8px",
                        color: "var(--text-secondary)",
                      }}
                    >
                      {fmtExposure(
                        s.exposureParams as Record<string, unknown> | undefined,
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {/* [v3.0.6.21-3A] 序列登记: 实际图像数 → expectedImages 校验 (POST /exam/:id/series) */}
          <div
            data-testid={`${testId}-series-register`}
            style={{
              marginTop: "var(--space-3, 12px)",
              paddingTop: "var(--space-3, 12px)",
              borderTop: "1px solid var(--border-color)",
              display: "flex",
              flexWrap: "wrap",
              alignItems: "flex-end",
              gap: "var(--space-2, 8px)",
            }}
          >
            <div>
              <div style={{ fontSize: 11, color: "var(--text-secondary)" }}>
                序列号
              </div>
              <InputNumber
                min={1}
                max={9999}
                value={seriesNumber}
                onChange={(v) => setSeriesNumber(v ?? null)}
                style={{ width: 96 }}
                data-testid={`${testId}-series-number`}
              />
            </div>
            <div>
              <div style={{ fontSize: 11, color: "var(--text-secondary)" }}>
                实际图像数
              </div>
              <InputNumber
                min={0}
                max={100000}
                value={imageCount}
                onChange={(v) => setImageCount(v ?? null)}
                style={{ width: 112 }}
                data-testid={`${testId}-series-images`}
              />
            </div>
            <div style={{ flex: 1, minWidth: 160 }}>
              <div style={{ fontSize: 11, color: "var(--text-secondary)" }}>
                描述
              </div>
              <Input
                value={seriesDesc}
                onChange={(e) => setSeriesDesc(e.target.value)}
                placeholder="如: 胸部平扫 1.25mm"
                maxLength={200}
              />
            </div>
            <Button
              type="primary"
              size="small"
              icon={<Plus size={12} />}
              loading={registering}
              disabled={seriesNumber === null || imageCount === null}
              onClick={() => void submitSeries()}
              data-testid={`${testId}-series-submit`}
            >
              登记序列
            </Button>
            {validation.expectedImages > 0 && (
              <span style={{ fontSize: 11, color: "var(--text-secondary)" }}>
                期望图像数 {validation.expectedImages} · 已登记{" "}
                {validation.capturedImages}
              </span>
            )}
          </div>
        </div>
      </div>

      <div
        style={{ marginBottom: "var(--space-5, 20px)" }}
        data-testid={`${testId}-qc`}
      >
        <div style={sectionTitle}>
          <ShieldCheck size={14} />
          {t("w7exec.seriesQc")}{" "}
          <Tag color={rejectCount > 0 ? "red" : "green"}>
            {data.qcSummary.passed}/{data.qcSummary.total}
          </Tag>
        </div>
        <div style={panelStyle}>
          {data.seriesQc.length === 0 ? (
            <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
              {t("w7exec.qcNone")}
            </span>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {data.seriesQc.map((q) => (
                <div
                  key={q.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "var(--space-2, 8px)",
                    fontSize: 12,
                  }}
                  data-testid={`${testId}-qc-${q.seriesNumber}`}
                >
                  <Tag color={q.quality === "PASS" ? "green" : "red"}>
                    #{q.seriesNumber}{" "}
                    {q.quality === "PASS"
                      ? t("w7exec.qcPassed")
                      : t("w7exec.qcRejected")}
                  </Tag>
                  {q.score !== undefined && (
                    <span>
                      {t("w7exec.qcScore")}: {q.score}
                    </span>
                  )}
                  {q.reason && (
                    <span style={{ color: "var(--text-secondary)" }}>
                      {q.reason}
                    </span>
                  )}
                  <span
                    style={{
                      marginLeft: "auto",
                      color: "var(--text-secondary)",
                    }}
                  >
                    {q.scoredBy ?? "--"} ·{" "}
                    {String(q.scoredAt).slice(0, 19).replace("T", " ")}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div
        style={{ marginBottom: "var(--space-5, 20px)" }}
        data-testid={`${testId}-dose`}
      >
        <div style={sectionTitle}>
          <Activity size={14} />
          {t("w7exec.dose")}
        </div>
        <div style={panelStyle}>
          {data.dose ? (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(4, 1fr)",
                gap: "var(--space-2, 8px)",
                fontSize: 12,
              }}
            >
              <div>
                <div style={{ color: "var(--text-secondary)" }}>
                  {t("w7exec.doseDlp")}
                </div>
                <div style={{ fontWeight: 700 }}>{data.dose.dlp} mGy·cm</div>
              </div>
              <div>
                <div style={{ color: "var(--text-secondary)" }}>
                  {t("w7exec.doseCtdiVol")}
                </div>
                <div style={{ fontWeight: 700 }}>{data.dose.ctdiVol} mGy</div>
              </div>
              <div>
                <div style={{ color: "var(--text-secondary)" }}>
                  {t("w7exec.doseSsde")}
                </div>
                <div style={{ fontWeight: 700 }}>{data.dose.ssde ?? "--"}</div>
              </div>
              <div>
                <div style={{ color: "var(--text-secondary)" }}>
                  {t("w7exec.doseSource")}
                </div>
                <div style={{ fontWeight: 700 }}>{data.dose.source}</div>
              </div>
            </div>
          ) : (
            <span
              style={{ fontSize: 12, color: "var(--text-secondary)" }}
              data-testid={`${testId}-dose-none`}
            >
              {t("w7exec.doseNone")}
            </span>
          )}
        </div>
      </div>

      {accessionNumber && (
        <div style={{ fontSize: 11, color: "var(--text-secondary)" }}>
          {t("w7exec.accession")}: {accessionNumber}
        </div>
      )}
    </div>
  );
}

export default ExecutionPanel;

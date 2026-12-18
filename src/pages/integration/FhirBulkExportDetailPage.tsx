import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Card,
  Space,
  Tag,
  Button,
  message,
  Alert,
  Collapse,
  Typography,
  Descriptions,
  Badge,
} from "antd";
import {
  Globe,
  Download,
  Activity,
  Loader2,
  Eye,
  FileText,
  Play,
  RefreshCw,
} from "lucide-react";
import { t } from "../../i18n/appI18n";
import { DataTable } from "../../components/common";
import { FilterBar } from "../../components/common/FilterBar";
import { PageContainer } from "../../components/common";
import { AppEmpty } from "../../components/feedback";
import { fhirApi, type BulkExportJob } from "../../services/api/fhirApi";

interface NdjsonFile {
  type: string;
  url: string;
  size?: number;
}

interface ExportStatus extends BulkExportJob {
  progress?: string;
}

const POLL_INTERVAL_MS = 3000;
const MAX_POLL_FAILURES = 3;
const STATUS_LABEL_KEYS: Record<string, string> = {
  running: "stage8b.fhirExport.status.running",
  completed: "stage8b.fhirExport.status.completed",
  failed: "stage8b.fhirExport.status.failed",
};

export const FhirBulkExportDetailPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const urlJobId = searchParams.get("jobId");
  const [jobId, setJobId] = useState<string | null>(urlJobId);
  const [status, setStatus] = useState<ExportStatus | null>(null);
  const [pollError, setPollError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [loadingPreview, setLoadingPreview] = useState<Record<string, boolean>>(
    {},
  );
  const [activePreviewKeys, setActivePreviewKeys] = useState<string[]>([]);
  // [v3.0.6.16-6] 导出文件筛选 (关键词/资源类型)
  const [keyword, setKeyword] = useState("");
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!urlJobId) return;
    setJobId(urlJobId);
    setStatus(null);
    setPollError(null);
    setPreviews({});
  }, [urlJobId]);

  const startExport = useCallback(async () => {
    setStarting(true);
    setPollError(null);
    setStatus(null);
    setPreviews({});
    try {
      const res = await fhirApi.bulkExport();
      if (res.success && res.data?.jobId) {
        setJobId(res.data.jobId);
        setStatus({ jobId: res.data.jobId, status: "running" });
      } else {
        setPollError(res.error?.message ?? t("stage8b.fhirExport.startFailed"));
      }
    } catch (e) {
      setPollError(
        e instanceof Error ? e.message : t("stage8b.fhirExport.startFailed"),
      );
    } finally {
      setStarting(false);
    }
  }, []);

  useEffect(() => {
    if (!jobId) return;
    let cancelled = false;
    let failures = 0;
    setPollError(null);
    const timer = setInterval(() => void tick(), POLL_INTERVAL_MS);
    const stop = () => clearInterval(timer);
    async function tick() {
      const res = await fhirApi.bulkExportStatus(jobId as string);
      if (cancelled) return;
      if (!res.success) {
        failures += 1;
        if (failures >= MAX_POLL_FAILURES) {
          setPollError(
            res.error?.message ?? t("stage8b.fhirExport.statusFailed"),
          );
          stop();
        }
        return;
      }
      failures = 0;
      const data = res.data as
        (BulkExportJob & { message?: string; progress?: string }) | null;
      if (data == null || typeof data === "string") {
        const currentJobId = jobId as string;
        setStatus((prev) => ({
          jobId: currentJobId,
          status: "completed",
          files: prev?.files,
          output: prev?.output,
          transactionTime: prev?.transactionTime,
        }));
        stop();
        return;
      }
      const next: ExportStatus = {
        jobId: data.jobId ?? jobId,
        status: data.status ?? (data.message ? "failed" : "running"),
        output: data.output,
        files: data.files,
        error: data.error ?? (data.status ? undefined : data.message),
        transactionTime: data.transactionTime,
        progress: data.progress,
      };
      setStatus(next);
      if (next.status === "completed" || next.status === "failed") stop();
    }
    void tick();
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [jobId, retryTick]);

  const exportFiles = useMemo(
    () => status?.files ?? status?.output ?? [],
    [status],
  );

  const filteredFiles = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return exportFiles.filter((f) => {
      const matchKw =
        !kw ||
        [f.type, f.url].some((v) =>
          String(v ?? "")
            .toLowerCase()
            .includes(kw),
        );
      const matchType = !filterValues.type || f.type === filterValues.type;
      return matchKw && matchType;
    });
  }, [exportFiles, keyword, filterValues]);

  const fileTypeOptions = useMemo(
    () =>
      Array.from(new Set(exportFiles.map((f) => f.type)))
        .filter(Boolean)
        .map((v) => ({ value: v, label: v })),
    [exportFiles],
  );

  const handlePreview = async (file: NdjsonFile) => {
    if (previews[file.url] !== undefined) return;
    setLoadingPreview((prev) => ({ ...prev, [file.url]: true }));
    try {
      const res = await fetch(file.url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      setPreviews((prev) => ({ ...prev, [file.url]: text }));
      setActivePreviewKeys((prev) =>
        prev.includes(file.url) ? prev : [...prev, file.url],
      );
    } catch (e) {
      message.error(
        `${t("stage8b.fhirExport.previewFailed")}: ${
          e instanceof Error ? e.message : String(e)
        }`,
      );
    } finally {
      setLoadingPreview((prev) => ({ ...prev, [file.url]: false }));
    }
  };

  const ndjsonColumns = [
    {
      title: t("fhirExport.colResourceType"),
      dataIndex: "type",
      key: "type",
      render: (rt: string) => <Tag color="blue">{rt}</Tag>,
    },
    {
      title: t("fhirExport.colFile"),
      dataIndex: "url",
      key: "url",
      render: (u: string) => (
        <Typography.Text
          copyable
          style={{ fontSize: 12, fontFamily: "monospace" }}
        >
          {u}
        </Typography.Text>
      ),
    },
    {
      title: t("fhirExport.colSize"),
      dataIndex: "size",
      key: "size",
      render: (s: number) => (s ? `${(s / 1024).toFixed(1)} KB` : "-"),
    },
    {
      title: t("fhirExport.colActions"),
      key: "actions",
      render: (_: unknown, r: NdjsonFile) => (
        <Space>
          <Button
            size="small"
            icon={<Eye size={12} />}
            loading={loadingPreview[r.url]}
            onClick={() => void handlePreview(r)}
          >
            {t("fhirExport.preview")}
          </Button>
          <Button
            size="small"
            icon={<Download size={12} />}
            href={r.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("fhirExport.download")}
          </Button>
        </Space>
      ),
    },
  ];

  const statusLabel = status
    ? STATUS_LABEL_KEYS[status.status]
      ? t(STATUS_LABEL_KEYS[status.status]!)
      : status.status
    : jobId
      ? t("stage8b.fhirExport.status.connecting")
      : t("stage8b.fhirExport.status.idle");

  return (
    <PageContainer
      maxWidth="full"
      padding="var(--space-6, 24px)"
      style={{ background: "var(--bg-primary)" }}
    >
      <Space style={{ marginBottom: "var(--space-4, 16px)" }}>
        <Globe size={20} color="var(--color-primary-600)" />
        <span style={{ fontSize: 18, fontWeight: 600 }}>
          {t("fhirExport.title")}
        </span>
        <Tag color="cyan">v3.0.6.8</Tag>
        <Badge
          status={
            status?.status === "completed"
              ? "success"
              : status?.status === "failed" || pollError
                ? "error"
                : status?.status === "running"
                  ? "processing"
                  : "default"
          }
          text={statusLabel}
        />
      </Space>

      {!jobId && (
        <Card size="small">
          <AppEmpty
            variant="no-data"
            minHeight={160}
            description={t("stage8b.fhirExport.noJob")}
          />
          <div style={{ textAlign: "center" }}>
            <Button
              type="primary"
              icon={<Play size={14} />}
              loading={starting}
              onClick={() => void startExport()}
            >
              {t("stage8b.fhirExport.startExport")}
            </Button>
          </div>
          {pollError && (
            <Alert
              type="error"
              showIcon
              message={pollError}
              style={{ marginTop: "var(--space-3, 12px)" }}
            />
          )}
        </Card>
      )}

      {jobId && (
        <Card
          size="small"
          title={
            <Space>
              <Activity size={14} />
              {t("fhirExport.taskStatus")}
            </Space>
          }
          extra={
            <Space>
              {status?.status === "running" && (
                <>
                  <Loader2
                    size={14}
                    style={{ animation: "spin 1s linear infinite" }}
                  />{" "}
                  {t("fhirExport.polling")}
                </>
              )}
              {pollError && (
                <Button
                  size="small"
                  icon={<RefreshCw size={12} />}
                  onClick={() => setRetryTick((n) => n + 1)}
                >
                  {t("stage8b.fhirExport.retry")}
                </Button>
              )}
              {status?.status === "failed" && (
                <Button
                  size="small"
                  icon={<Play size={12} />}
                  loading={starting}
                  onClick={() => void startExport()}
                >
                  {t("stage8b.fhirExport.newExport")}
                </Button>
              )}
            </Space>
          }
        >
          <Descriptions column={2} size="small">
            <Descriptions.Item label={t("fhirExport.jobId")}>
              <Typography.Text copyable>
                {status?.jobId ?? jobId}
              </Typography.Text>
            </Descriptions.Item>
            <Descriptions.Item label={t("fhirExport.status")}>
              <Tag
                color={
                  status?.status === "completed"
                    ? "green"
                    : status?.status === "failed"
                      ? "red"
                      : "blue"
                }
              >
                {statusLabel}
              </Tag>
            </Descriptions.Item>
            {status?.transactionTime && (
              <Descriptions.Item label={t("fhirExport.transactionTime")}>
                {status.transactionTime}
              </Descriptions.Item>
            )}
            {status?.progress && (
              <Descriptions.Item label={t("fhirExport.progress")}>
                {status.progress}
              </Descriptions.Item>
            )}
          </Descriptions>
          {pollError && (
            <Alert
              type="error"
              showIcon
              message={pollError}
              style={{ marginTop: "var(--space-2, 8px)" }}
            />
          )}
          {status?.error && (
            <Alert
              type="error"
              showIcon
              message={status.error}
              style={{ marginTop: "var(--space-2, 8px)" }}
            />
          )}
        </Card>
      )}

      {jobId && status?.status === "completed" && exportFiles.length === 0 && (
        <Card size="small" style={{ marginTop: "var(--space-4, 16px)" }}>
          <AppEmpty
            variant="no-data"
            minHeight={160}
            description={t("stage8b.fhirExport.noFiles")}
          />
        </Card>
      )}

      {exportFiles.length > 0 && (
        <Card
          size="small"
          title={
            <Space>
              <FileText size={14} />
              {t("fhirExport.outputFiles", { count: exportFiles.length })}
            </Space>
          }
          style={{ marginTop: "var(--space-4, 16px)" }}
        >
          <FilterBar
            searchPlaceholder={t("stage8b.fhirExport.filterPlaceholder")}
            searchValue={keyword}
            onSearchChange={setKeyword}
            filters={[
              {
                key: "type",
                label: t("fhirExport.colResourceType"),
                options: fileTypeOptions,
              },
            ]}
            filterValues={filterValues}
            onFilterChange={(k, v) =>
              setFilterValues((prev) => ({ ...prev, [k]: v }))
            }
            onReset={() => {
              setKeyword("");
              setFilterValues({});
            }}
            summary={t("stage8b.fhirExport.filterSummary", {
              count: filteredFiles.length,
            })}
          />
          <DataTable
            dataSource={filteredFiles}
            rowKey="url"
            pagination={false}
            columns={ndjsonColumns}
          />

          <Collapse
            style={{ marginTop: "var(--space-3, 12px)" }}
            activeKey={activePreviewKeys}
            onChange={(keys) =>
              setActivePreviewKeys(Array.isArray(keys) ? keys : [keys])
            }
            items={exportFiles.map((f) => ({
              key: f.url,
              label: (
                <Space>
                  <Tag color="blue">{f.type}</Tag>
                  {t("fhirExport.ndjsonPreview")}
                </Space>
              ),
              children:
                previews[f.url] !== undefined ? (
                  <pre
                    style={{
                      fontSize: 11,
                      maxHeight: 400,
                      overflow: "auto",
                      background: "var(--bg-card)",
                      padding: "var(--space-2, 8px)",
                      borderRadius: 4,
                      margin: 0,
                    }}
                  >
                    {previews[f.url]}
                  </pre>
                ) : (
                  <Button
                    size="small"
                    icon={<Eye size={12} />}
                    loading={loadingPreview[f.url]}
                    onClick={() => void handlePreview(f)}
                  >
                    {t("fhirExport.loadPreview")}
                  </Button>
                ),
            }))}
          />
        </Card>
      )}
    </PageContainer>
  );
};

export default FhirBulkExportDetailPage;

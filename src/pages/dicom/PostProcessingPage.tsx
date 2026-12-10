import React, { useState, useRef, useEffect } from "react";
import { DataSourceBadge } from "../../components/common/DataSourceBadge";
import {
  Card,
  Row,
  Col,
  Slider,
  Tag,
  Button,
  Select,
  Alert,
  message,
} from "antd";
import { DataTable } from "../../components/common/DataTable";
import { Layers, Save, Download } from "lucide-react";
import { seededUnit } from "../../utils/seededRandom";
import { t } from "../../i18n/appI18n";
import {
  dicomCompressApi,
  type CompressInstance,
  type DicomCompressTask,
  type DicomCompressStats,
} from "../../services/api/dicomCompressApi";

const BLUE = "var(--color-primary-500)";
const CARD_BG = "#0f172a";
const PANEL_BG = "#1e293b";

type ProcessingType = "sharpen" | "smooth" | "edge" | "denoise" | "enhance";

const PROCESSING_OPTIONS: Record<
  ProcessingType,
  { labelKey: string; descKey: string }
> = {
  sharpen: {
    labelKey: "w9d.postproc.sharpen",
    descKey: "w9d.postproc.sharpenDesc",
  },
  smooth: {
    labelKey: "w9d.postproc.smooth",
    descKey: "w9d.postproc.smoothDesc",
  },
  edge: { labelKey: "w9d.postproc.edge", descKey: "w9d.postproc.edgeDesc" },
  denoise: {
    labelKey: "w9d.postproc.denoise",
    descKey: "w9d.postproc.denoiseDesc",
  },
  enhance: {
    labelKey: "w9d.postproc.enhance",
    descKey: "w9d.postproc.enhanceDesc",
  },
};
const procLabel = (p: ProcessingType) => t(PROCESSING_OPTIONS[p].labelKey);
const procDesc = (p: ProcessingType) => t(PROCESSING_OPTIONS[p].descKey);

function generateProcessedSlice(type: ProcessingType, size: number): ImageData {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const imgData = ctx.createImageData(size, size);
  let i = 0;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const cx = x - size / 2,
        cy = y - size / 2;
      const d = Math.sqrt(cx * cx + cy * cy);
      const a = Math.atan2(cy, cx);
      let v = 200 + 150 * Math.sin(d * 0.03) + 50 * Math.cos(a * 3);
      switch (type) {
        case "sharpen":
          v += 80 * Math.cos(d * 0.1);
          break;
        case "smooth":
          v = 200 + 150 * Math.sin(d * 0.02);
          break;
        case "edge":
          v = Math.abs(Math.cos(d * 0.05)) * 255;
          break;
        case "denoise":
          v =
            200 +
            150 * Math.sin(d * 0.03) +
            (seededUnit(`dicom-noise-${x}-${y}`) - 0.5) * 20;
          break;
        case "enhance":
          v = 100 + 200 * Math.abs(Math.sin(d * 0.03 + a));
          break;
      }
      v = Math.max(0, Math.min(255, Math.round(v)));
      imgData.data[i++] = v;
      imgData.data[i++] = v;
      imgData.data[i++] = v;
      imgData.data[i++] = 255;
    }
  return imgData;
}

const PostProcessingPage: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [processingType, setProcessingType] =
    useState<ProcessingType>("sharpen");
  const [intensity, setIntensity] = useState(50);
  const [previewAt, setPreviewAt] = useState<string | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const [sliceStats, setSliceStats] = useState<{
    mean: number;
    sigma: number;
  } | null>(null);

  // [v3.0.6.16-5] 真实后端压缩后处理 (dicom/compress): 实例 / 语法 / 任务 / 统计
  const [instances, setInstances] = useState<CompressInstance[]>([]);
  const [syntaxes, setSyntaxes] = useState<
    Array<{ uid: string; name: string; lossy: boolean }>
  >([]);
  const [tasks, setTasks] = useState<DicomCompressTask[]>([]);
  const [compressStats, setCompressStats] = useState<DicomCompressStats | null>(
    null,
  );
  const [selectedInstance, setSelectedInstance] = useState<string | undefined>(
    undefined,
  );
  const [selectedSyntax, setSelectedSyntax] = useState<string | undefined>(
    undefined,
  );
  const [transcoding, setTranscoding] = useState(false);
  const [compressError, setCompressError] = useState<string | null>(null);
  const [compressLoading, setCompressLoading] = useState(false);

  const loadCompressData = React.useCallback(async () => {
    setCompressLoading(true);
    setCompressError(null);
    try {
      const [inst, syn, tsk, st] = await Promise.all([
        dicomCompressApi.listInstances(),
        dicomCompressApi.getSyntaxes(),
        dicomCompressApi.listTasks({ page: 1, pageSize: 10 }),
        dicomCompressApi.getStats(),
      ]);
      setInstances(Array.isArray(inst?.data) ? inst.data : []);
      setSyntaxes(Array.isArray(syn?.data) ? syn.data : []);
      const tskData = tsk?.data as unknown;
      const list = Array.isArray(tskData)
        ? (tskData as DicomCompressTask[])
        : ((tskData as { items?: DicomCompressTask[] })?.items ?? []);
      setTasks(list);
      setCompressStats((st?.data as DicomCompressStats) ?? null);
    } catch (e) {
      setCompressError(
        (e as Error)?.message ?? t("w9d.postproc.compress.loadFailed"),
      );
    } finally {
      setCompressLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCompressData();
  }, [loadCompressData]);

  const handleTranscode = async () => {
    if (!selectedInstance || !selectedSyntax) {
      message.warning(t("w9d.postproc.compress.needSelection"));
      return;
    }
    setTranscoding(true);
    try {
      const res = await dicomCompressApi.transcode({
        fileId: selectedInstance,
        targetSyntax: selectedSyntax,
      });
      if (res.success) {
        message.success(t("w9d.postproc.compress.taskCreated"));
        await loadCompressData();
      } else {
        message.error(
          res.error?.message ?? t("w9d.postproc.compress.taskFailed"),
        );
      }
    } catch (e) {
      message.error(
        (e as Error)?.message ?? t("w9d.postproc.compress.taskFailed"),
      );
    } finally {
      setTranscoding(false);
    }
  };

  const renderFrame = (type: ProcessingType, intensityVal: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const w = rect.width,
      h = rect.height;
    canvas.width = w * devicePixelRatio;
    canvas.height = h * devicePixelRatio;
    ctx.scale(devicePixelRatio, devicePixelRatio);
    const imgData = generateProcessedSlice(type, 256);
    // [W2-C] 数据标注: 统计当前帧像素均值/标准差
    let sum = 0,
      sumSq = 0,
      n = 0;
    for (let i = 0; i < imgData.data.length; i += 4) {
      const v = imgData.data[i] ?? 0;
      sum += v;
      sumSq += v * v;
      n++;
    }
    const mean = sum / n;
    setSliceStats({
      mean: Math.round(mean * 10) / 10,
      sigma: Math.round(Math.sqrt(sumSq / n - mean * mean) * 10) / 10,
    });
    const tmp = document.createElement("canvas");
    tmp.width = 256;
    tmp.height = 256;
    tmp.getContext("2d")!.putImageData(imgData, 0, 0);
    const scale = Math.min(w / 256, h / 256);
    const ox = (w - 256 * scale) / 2,
      oy = (h - 256 * scale) / 2;
    ctx.drawImage(tmp, ox, oy, 256 * scale, 256 * scale);
    ctx.font = "13px ui-monospace, monospace";
    ctx.fillStyle = "rgba(0,0,0,0.7)";
    ctx.fillRect(4, 4, 300, 20);
    ctx.fillStyle = "#facc15";
    ctx.fillText(
      t("w9d.postproc.canvasOverlay", {
        label: procLabel(type),
        intensity: intensityVal,
        applied: t("enhE.previewHistory"),
      }),
      8,
      18,
    );
  };

  useEffect(() => {
    renderFrame(processingType, intensity);
  });

  // [v3.0.6.21-1] 本地预览只刷新画布, 不调用后端也不声称"已应用/已保存"
  const handleApply = () => {
    const at = new Date().toLocaleTimeString("zh-CN", { hour12: false });
    setPreviewAt(at);
    setHistory((prev) =>
      [
        `${t("enhE.previewHistory")}: ${procLabel(processingType)} ${intensity}% @ ${at}`,
        ...prev,
      ].slice(0, 5),
    );
    renderFrame(processingType, intensity);
    message.info(t("enhE.previewOnlyMessage"));
  };

  const handleExport = () => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const url = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = `postprocessed_${processingType}_${intensity}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const btnStyle: React.CSSProperties = {
    background: "transparent",
    border: "1px solid #334155",
    color: "var(--text-muted, #94a3b8)",
    borderRadius: 4,
    padding: "4px 8px",
    fontSize: 11,
    cursor: "pointer",
    display: "inline-flex",
    alignItems: "center",
    gap: 3,
  };
  const activeBtnStyle: React.CSSProperties = {
    ...btnStyle,
    background: BLUE,
    borderColor: BLUE,
    color: "#fff",
  };

  return (
    <div
      style={{
        background: "#020617",
        color: "#cbd5e1",
        padding: "var(--space-3, 12px)",
      }}
    >
      {/* [v3.0.6.16-5] 上方像素滤波为本地计算, 下方压缩任务接真实 dicom/compress 后端 */}
      <div
        style={{
          display: "flex",
          justifyContent: "flex-end",
          marginBottom: "var(--space-2, 8px)",
        }}
      >
        <DataSourceBadge kind="hybrid" />
      </div>
      <Alert
        type="info"
        showIcon
        message={t("enhE.localPreviewOnly")}
        style={{ marginBottom: "var(--space-3, 12px)" }}
      />
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "var(--space-2, 8px)",
          marginBottom: "var(--space-3, 12px)",
        }}
      >
        <Layers size={18} color={BLUE} />
        <span style={{ fontSize: 14, fontWeight: 700 }}>
          {t("w9d.postproc.title")}
        </span>
        <Tag color="cyan">{t("w9d.postproc.tag")}</Tag>
        <Tag color="gold">{t("w9d.postproc.demoTag")}</Tag>
        {/* [G005 W7] 明确的「演示模拟」徽标 (合成影像 + 确定性噪声) */}
        <Tag color="volcano">{t("w7demo.simulatedBadge")}</Tag>
        <span
          style={{
            marginLeft: "auto",
            fontSize: 11,
            color: "var(--text-muted, #64748b)",
          }}
        >
          {t("w9d.postproc.dataNote", {
            mean: sliceStats?.mean ?? "-",
            sigma: sliceStats?.sigma ?? "-",
            count: history.length,
          })}
        </span>
      </div>
      <Row gutter={12}>
        <Col span={18}>
          <div
            style={{
              background: CARD_BG,
              borderRadius: 6,
              border: "1px solid #1e293b",
              overflow: "hidden",
              height: "calc(100vh - 140px)",
            }}
          >
            <canvas
              ref={canvasRef}
              style={{
                width: "100%",
                height: "100%",
                imageRendering: "pixelated",
              }}
            />
          </div>
        </Col>
        <Col span={6}>
          <Card
            size="small"
            title={t("w9d.postproc.params")}
            style={{ background: PANEL_BG, border: "1px solid #334155" }}
          >
            <div style={{ marginBottom: "var(--space-3, 12px)" }}>
              <div
                style={{
                  fontSize: 12,
                  color: "var(--text-muted, #94a3b8)",
                  marginBottom: 6,
                }}
              >
                {t("w9d.postproc.type")}
              </div>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "var(--space-1, 4px)",
                }}
              >
                {(Object.keys(PROCESSING_OPTIONS) as ProcessingType[]).map(
                  (p) => (
                    <button
                      key={p}
                      style={
                        processingType === p
                          ? activeBtnStyle
                          : {
                              ...btnStyle,
                              width: "100%",
                              justifyContent: "flex-start",
                            }
                      }
                      onClick={() => setProcessingType(p)}
                    >
                      {procLabel(p)}
                    </button>
                  ),
                )}
              </div>
            </div>
            <div style={{ marginBottom: "var(--space-3, 12px)" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  fontSize: 12,
                  color: "var(--text-muted, #94a3b8)",
                  marginBottom: "var(--space-1, 4px)",
                }}
              >
                <span>{t("w9d.postproc.intensity")}</span>
                <span style={{ color: "#facc15" }}>{intensity}%</span>
              </div>
              <Slider
                min={0}
                max={100}
                value={intensity}
                onChange={setIntensity}
              />
            </div>
            <div
              style={{
                fontSize: 12,
                color: "var(--text-muted, #64748b)",
                marginBottom: "var(--space-3, 12px)",
              }}
            >
              {procDesc(processingType)}
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              <Button
                type="primary"
                size="small"
                icon={<Save size={12} />}
                style={{ flex: 1 }}
                onClick={handleApply}
              >
                {t("enhE.previewRefresh")}
              </Button>
              <Button
                size="small"
                icon={<Download size={12} />}
                style={{ flex: 1 }}
                onClick={handleExport}
              >
                {t("w9d.postproc.export")}
              </Button>
            </div>
            {previewAt && (
              <div
                style={{
                  marginTop: "var(--space-2, 8px)",
                  fontSize: 11,
                  color: "var(--text-muted, #94a3b8)",
                }}
              >
                {t("enhE.previewHistory")}: {procLabel(processingType)}{" "}
                {intensity}% @ {previewAt}
              </div>
            )}
          </Card>
        </Col>
      </Row>

      {/* [v3.0.6.16-5] 真实后端压缩后处理 (dicom/compress):
          上方为浏览器端像素滤波预览 (本地计算), 下方为真实压缩/转码任务 (后端)。 */}
      <Card
        size="small"
        title={t("w9d.postproc.compress.title")}
        style={{
          marginTop: "var(--space-3, 12px)",
          background: PANEL_BG,
          border: "1px solid #334155",
        }}
        extra={
          <Button
            size="small"
            loading={compressLoading}
            onClick={() => void loadCompressData()}
          >
            {t("w9d.postproc.compress.refresh")}
          </Button>
        }
      >
        {compressError && (
          <Alert
            type="warning"
            showIcon
            style={{ marginBottom: "var(--space-2, 8px)" }}
            message={t("w9d.postproc.compress.loadFailed")}
            description={compressError}
          />
        )}
        {compressStats && (
          <div
            style={{
              marginBottom: "var(--space-2, 8px)",
              fontSize: 12,
              color: "#94a3b8",
            }}
          >
            {t("w9d.postproc.compress.stats", {
              tasks: compressStats.totalTasks ?? 0,
              ratio:
                compressStats.avgRatio != null
                  ? compressStats.avgRatio.toFixed(2)
                  : "-",
              saved: Math.round((compressStats.totalSavedBytes ?? 0) / 1024),
            })}
          </div>
        )}
        <div
          style={{
            display: "flex",
            gap: "var(--space-2, 8px)",
            flexWrap: "wrap",
            alignItems: "center",
            marginBottom: "var(--space-2, 8px)",
          }}
        >
          <Select
            size="small"
            style={{ minWidth: 320 }}
            placeholder={t("w9d.postproc.compress.pickInstance")}
            value={selectedInstance}
            onChange={setSelectedInstance}
            showSearch
            optionFilterProp="label"
            loading={compressLoading}
            options={instances.map((i) => ({
              value: i.fileId,
              label: `${i.fileName} · ${i.modality} · ${i.patientName}`,
            }))}
          />
          <Select
            size="small"
            style={{ minWidth: 280 }}
            placeholder={t("w9d.postproc.compress.pickSyntax")}
            value={selectedSyntax}
            onChange={setSelectedSyntax}
            showSearch
            optionFilterProp="label"
            options={syntaxes.map((s) => ({
              value: s.uid,
              label: `${s.name}${s.lossy ? " (lossy)" : " (lossless)"}`,
            }))}
          />
          <Button
            size="small"
            type="primary"
            loading={transcoding}
            onClick={() => void handleTranscode()}
          >
            {t("w9d.postproc.compress.run")}
          </Button>
        </div>
        <DataTable<DicomCompressTask>
          rowKey="id"
          dataSource={tasks}
          pagination={false}
          locale={{ emptyText: t("w9d.postproc.compress.noTasks") }}
          columns={[
            {
              title: t("w9d.postproc.compress.colId"),
              dataIndex: "id",
              key: "id",
              width: 160,
              ellipsis: true,
            },
            {
              title: t("w9d.postproc.compress.colSyntax"),
              dataIndex: "transferSyntax",
              key: "ts",
              ellipsis: true,
            },
            {
              title: t("w9d.postproc.compress.colStatus"),
              dataIndex: "status",
              key: "status",
              width: 110,
              render: (v: string) => (
                <Tag
                  color={
                    v === "done"
                      ? "green"
                      : v === "failed"
                        ? "red"
                        : v === "processing"
                          ? "blue"
                          : "default"
                  }
                >
                  {v}
                </Tag>
              ),
            },
            {
              title: t("w9d.postproc.compress.colRatio"),
              key: "ratio",
              width: 110,
              align: "right",
              render: (_v, r) => (r.ratio != null ? r.ratio.toFixed(2) : "-"),
            },
            {
              title: t("w9d.postproc.compress.colSize"),
              key: "size",
              width: 150,
              align: "right",
              render: (_v, r) =>
                `${Math.round((r.originalSize ?? 0) / 1024)} KB → ${r.compressedSize != null ? Math.round(r.compressedSize / 1024) + " KB" : "-"}`,
            },
          ]}
        />
      </Card>
    </div>
  );
};

export default PostProcessingPage;

import React, { useState, useRef, useEffect, useCallback } from "react";
import { Slider, Tag, Spin, Empty } from "antd";
import { Inbox, Layers, RotateCcw } from "lucide-react";
import { volumeApi } from "../../services/api/volumeApi";
import { ErrorBanner } from "../../components/feedback";
import { t } from "../../i18n/appI18n";
import {
  setupRealVolume,
  decodeInt16Base64,
  applyWWL,
  drawImageDataCentered,
} from "./volumeReal";

type ViewPlane = "axial" | "coronal" | "sagittal";

const BLUE = "var(--color-primary-500)";
const CARD_BG = "#0f172a";

interface ViewportProps {
  plane: ViewPlane;
  sliceIndex: number;
  ww: number;
  wl: number;
  jobId: string;
  onTotalSlices?: (plane: ViewPlane, total: number) => void;
}

const Viewport: React.FC<ViewportProps> = ({
  plane,
  sliceIndex,
  ww,
  wl,
  jobId,
  onTotalSlices,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [tick, setTick] = useState(0);
  const cacheRef = useRef<
    Map<string, { data: Int16Array; w: number; h: number }>
  >(new Map());

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    canvas.width = w * devicePixelRatio;
    canvas.height = h * devicePixelRatio;
    ctx.scale(devicePixelRatio, devicePixelRatio);

    const key = `${plane}:${sliceIndex}`;
    const cached = cacheRef.current.get(key);
    if (cached) {
      // [v3.0.6.21-1] 仅渲染后端真实体数据切片, 无缓存时不生成任何合成图像
      const imgData = applyWWL(cached.data, cached.w, cached.h, ww, wl);
      drawImageDataCentered(ctx, imgData, w, h);
    } else {
      ctx.clearRect(0, 0, w, h);
      ctx.font = "13px ui-monospace, monospace";
      ctx.fillStyle = "rgba(148,163,184,0.9)";
      ctx.fillText(t("w9d.mpr.loadingSlice"), 8, 18);
      volumeApi.mprSlice(jobId, plane, sliceIndex).then((res) => {
        if (!res.success || !res.data) return;
        const p = res.data.pixelData;
        if (!p || typeof p.dataBase64 !== "string" || !p.dataBase64) return;
        cacheRef.current.set(key, {
          data: decodeInt16Base64(p.dataBase64),
          w: p.width,
          h: p.height,
        });
        onTotalSlices?.(plane, res.data.totalSlices);
        setTick((n) => n + 1);
      });
    }
  }, [sliceIndex, ww, wl, jobId, tick, plane, onTotalSlices]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: "100%", height: "100%", imageRendering: "pixelated" }}
    />
  );
};

const MprPage: React.FC = () => {
  const [mode, setMode] = useState<"loading" | "real" | "unavailable">(
    "loading",
  );
  const [jobId, setJobId] = useState<string | null>(null);
  const [dims, setDims] = useState<{ x: number; y: number; z: number } | null>(
    null,
  );
  const [seriesInfo, setSeriesInfo] = useState<string>("");
  const [sliceIndex, setSliceIndex] = useState(0);
  const [ww, setWw] = useState(400);
  const [wl, setWl] = useState(40);
  const [showCrosshair, setShowCrosshair] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setupRealVolume({ modality: "CT" })
      .then((setup) => {
        if (cancelled) return;
        if (setup.mode === "real" && setup.jobId) {
          setMode("real");
          setJobId(setup.jobId);
          setDims(setup.dims);
          setLoadError(null);
          if (setup.series) {
            setSeriesInfo(
              `${setup.series.modality} #${setup.series.instanceCount} ${t("w9d.volumeSlices.slices")} ${setup.series.rows}x${setup.series.columns}`,
            );
          }
        } else {
          // [v3.0.6.21-1] 没有真实 DICOM 卷时进入 PENDING, 不展示合成 MPR 图像
          setMode("unavailable");
          setJobId(null);
          setLoadError(t("enhE.volumePending"));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoadError(t("enhE.volumePending"));
          setMode("unavailable");
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleTotalSlices = useCallback((plane: ViewPlane, total: number) => {
    setDims((prev) => {
      if (!prev) return prev;
      if (plane === "axial") return { ...prev, z: total };
      if (plane === "sagittal") return { ...prev, x: total };
      return { ...prev, y: total };
    });
  }, []);

  const maxSlice = Math.max(1, (dims?.z ?? 128) - 1);

  const btnStyle: React.CSSProperties = {
    background: "transparent",
    border: "1px solid #334155",
    color: "var(--text-muted, #94a3b8)",
    borderRadius: 4,
    padding: "4px 8px",
    fontSize: 12,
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
      {loadError && <ErrorBanner message={loadError} />}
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
          {t("w9d.mpr.title")}
        </span>
        <Tag color="cyan">{t("w9d.mpr.tag")}</Tag>
        {mode === "real" && <Tag color="green">{t("w9d.realDicom")}</Tag>}
        {mode === "unavailable" && (
          <Tag color="orange">{t("enhE.needRealVolume")}</Tag>
        )}
        {seriesInfo && (
          <span style={{ fontSize: 12, color: "var(--text-muted, #64748b)" }}>
            {seriesInfo}
          </span>
        )}
      </div>
      <div
        style={{
          display: "flex",
          gap: "var(--space-2, 8px)",
          marginBottom: 10,
          alignItems: "center",
        }}
      >
        <span style={{ fontSize: 12, color: "var(--text-muted, #94a3b8)" }}>
          {t("w9d.mpr.sliceLabel")}
        </span>
        <Slider
          min={0}
          max={maxSlice}
          value={sliceIndex}
          onChange={setSliceIndex}
          style={{ width: 200 }}
          disabled={mode !== "real"}
        />
        <span style={{ fontSize: 12, color: "var(--text-muted, #94a3b8)" }}>
          {sliceIndex}/{maxSlice}
        </span>
        <div style={{ width: 1, height: 20, background: "#334155" }} />
        <span style={{ fontSize: 12, color: "var(--text-muted, #94a3b8)" }}>
          WW:
        </span>
        <Slider
          min={1}
          max={4000}
          value={ww}
          onChange={setWw}
          style={{ width: 120 }}
          disabled={mode !== "real"}
        />
        <span style={{ fontSize: 12, color: "var(--text-muted, #94a3b8)" }}>
          {ww}
        </span>
        <span style={{ fontSize: 12, color: "var(--text-muted, #94a3b8)" }}>
          WL:
        </span>
        <Slider
          min={-1000}
          max={3000}
          value={wl}
          onChange={setWl}
          style={{ width: 120 }}
          disabled={mode !== "real"}
        />
        <span style={{ fontSize: 12, color: "var(--text-muted, #94a3b8)" }}>
          {wl}
        </span>
        <div style={{ width: 1, height: 20, background: "#334155" }} />
        <button
          style={showCrosshair ? activeBtnStyle : btnStyle}
          onClick={() => setShowCrosshair((v) => !v)}
          disabled={mode !== "real"}
        >
          {t("w9d.crosshair")}
        </button>
        <button
          style={btnStyle}
          onClick={() => {
            setSliceIndex(0);
            setWw(400);
            setWl(40);
          }}
          disabled={mode !== "real"}
        >
          <RotateCcw size={12} /> {t("w9d.resetView")}
        </button>
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr 1fr",
          gap: "var(--space-2, 8px)",
          height: "calc(100dvh - 140px)",
        }}
      >
        {(["axial", "coronal", "sagittal"] as ViewPlane[]).map((plane) => (
          <div
            key={plane}
            style={{
              background: CARD_BG,
              borderRadius: 6,
              border: "1px solid #1e293b",
              overflow: "hidden",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {mode === "loading" ? (
              <Spin size="large" />
            ) : mode !== "real" || !jobId ? (
              <Empty
                image={<Inbox size={48} style={{ opacity: 0.4 }} />}
                description={t("enhE.mprUnavailable")}
              />
            ) : (
              <Viewport
                plane={plane}
                sliceIndex={sliceIndex}
                ww={ww}
                wl={wl}
                jobId={jobId}
                onTotalSlices={handleTotalSlices}
              />
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export default MprPage;

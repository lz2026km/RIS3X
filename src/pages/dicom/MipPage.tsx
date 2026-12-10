import React, { useState, useRef, useEffect } from "react";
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

const BLUE = "var(--color-primary-500)";
const CARD_BG = "#0f172a";

const MipPage: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [thickness, setThickness] = useState(80);
  const [ww, setWw] = useState(400);
  const [wl, setWl] = useState(40);
  const [mode, setMode] = useState<"loading" | "real" | "unavailable">(
    "loading",
  );
  const [jobId, setJobId] = useState<string | null>(null);
  const [dims, setDims] = useState<{ x: number; y: number; z: number } | null>(
    null,
  );
  const [seriesInfo, setSeriesInfo] = useState("");
  const [tick, setTick] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const cacheRef = useRef<
    Map<string, { data: Int16Array; w: number; h: number }>
  >(new Map());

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
              `${setup.series.modality} #${setup.series.instanceCount} 层 ${setup.series.rows}x${setup.series.columns}`,
            );
          }
        } else {
          // [v3.0.6.21-1] 没有真实 DICOM 卷时进入 PENDING, 不展示合成 MIP 图像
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

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || mode !== "real" || !jobId) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const w = rect.width,
      h = rect.height;
    canvas.width = w * devicePixelRatio;
    canvas.height = h * devicePixelRatio;
    ctx.scale(devicePixelRatio, devicePixelRatio);
    ctx.clearRect(0, 0, w, h);

    const key = `mip:${thickness}`;
    const cached = cacheRef.current.get(key);
    if (cached) {
      // [v3.0.6.21-1] 仅渲染后端投影结果
      const imgData = applyWWL(cached.data, cached.w, cached.h, ww, wl);
      drawImageDataCentered(ctx, imgData, w, h);
    } else {
      ctx.font = "13px ui-monospace, monospace";
      ctx.fillStyle = "rgba(148,163,184,0.9)";
      ctx.fillText(t("w9d.mip.computing"), 8, 18);
      volumeApi.mipProjection(jobId, "axial", thickness).then((res) => {
        if (!res.success) return;
        const p = res.data?.pixelData;
        if (!p?.dataBase64 || !p.width || !p.height) return;
        cacheRef.current.set(key, {
          data: decodeInt16Base64(p.dataBase64),
          w: p.width,
          h: p.height,
        });
        setTick((n) => n + 1);
      });
    }
  }, [mode, jobId, thickness, ww, wl, tick]);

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
          {t("w9d.mip.title")}
        </span>
        <Tag color="cyan">{t("w9d.mip.tag")}</Tag>
        {mode === "real" && <Tag color="green">{t("w9d.realDicom")}</Tag>}
        {mode === "unavailable" && (
          <Tag color="orange">{t("enhE.needRealVolume")}</Tag>
        )}
        {seriesInfo && (
          <span style={{ fontSize: 11, color: "var(--text-muted, #64748b)" }}>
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
          flexWrap: "wrap",
        }}
      >
        <span style={{ fontSize: 12, color: "var(--text-muted, #94a3b8)" }}>
          {t("w9d.mip.thicknessLabel")}
        </span>
        <Slider
          min={1}
          max={mode === "real" ? (dims?.z ?? 20) : 1}
          value={thickness}
          onChange={setThickness}
          style={{ width: 200 }}
          disabled={mode !== "real"}
        />
        <span style={{ fontSize: 11, color: "var(--text-muted, #94a3b8)" }}>
          {thickness}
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
        <span style={{ fontSize: 11, color: "var(--text-muted, #94a3b8)" }}>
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
        <span style={{ fontSize: 11, color: "var(--text-muted, #94a3b8)" }}>
          {wl}
        </span>
        <div style={{ width: 1, height: 20, background: "#334155" }} />
        <button
          style={btnStyle}
          onClick={() => {
            setThickness(80);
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
          background: CARD_BG,
          borderRadius: 6,
          border: "1px solid #1e293b",
          overflow: "hidden",
          height: "calc(100vh - 140px)",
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
            description={t("enhE.mipUnavailable")}
          />
        ) : (
          <canvas
            ref={canvasRef}
            style={{
              width: "100%",
              height: "100%",
              imageRendering: "pixelated",
            }}
          />
        )}
      </div>
    </div>
  );
};

export default MipPage;

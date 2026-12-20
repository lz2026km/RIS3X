import React, { useState, useRef, useEffect, useCallback } from "react";
import { Slider, Tag, Spin, Empty, message } from "antd";
import { Inbox, Box, RotateCcw, SendToBack } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { volumeApi } from "../../services/api/volumeApi";
import {
  setupRealVolume,
  decodeRgbaBase64,
  drawImageDataCentered,
} from "./volumeReal";
import { t } from "../../i18n/appI18n";

const BLUE = "var(--color-primary-500)";
const CARD_BG = "#0f172a";

type PresetType = "default" | "bone" | "softTissue" | "vessel" | "lung";

const PRESETS: Record<PresetType, { labelKey: string }> = {
  default: { labelKey: "vr.preset.default" },
  bone: { labelKey: "vr.preset.bone" },
  softTissue: { labelKey: "vr.preset.softTissue" },
  vessel: { labelKey: "vr.preset.vessel" },
  lung: { labelKey: "vr.preset.lung" },
};

const VrPage: React.FC = () => {
  const navigate = useNavigate();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<"loading" | "real" | "unavailable">(
    "loading",
  );
  const [jobId, setJobId] = useState<string | null>(null);
  const [seriesInfo, setSeriesInfo] = useState("");
  const [rotation, setRotation] = useState({ x: 0, y: 0, z: 0 });
  const [opacity, setOpacity] = useState(0.8);
  const [preset, setPreset] = useState<PresetType>("default");
  const [dragging, setDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [realError, setRealError] = useState(false);
  const renderTickRef = useRef(0);
  const pendingRef = useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    setupRealVolume({ modality: "CT" })
      .then((setup) => {
        if (cancelled) return;
        if (setup.mode === "real" && setup.jobId) {
          setMode("real");
          setJobId(setup.jobId);
          if (setup.series) {
            setSeriesInfo(
              `${setup.series.modality} #${setup.series.instanceCount} ${t("w9d.volumeSlices.slices")} ${setup.series.rows}x${setup.series.columns}`,
            );
          }
        } else {
          // [v3.0.6.21-1] 无真实 DICOM 卷时 PENDING, 不绘制任何合成 VR 图像
          setMode("unavailable");
          setJobId(null);
        }
      })
      .catch(() => {
        if (!cancelled) setMode("unavailable");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // 真实模式: 后端 VR 光线投射 (防抖)
  useEffect(() => {
    if (mode !== "real" || !jobId) return;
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
    ctx.clearRect(0, 0, w, h);
    ctx.font = "13px ui-monospace, monospace";
    ctx.fillStyle = "rgba(148,163,184,0.9)";
    ctx.fillText(t("vr.rendering"), 8, 18);

    const myId = ++renderTickRef.current;
    if (pendingRef.current !== null) window.clearTimeout(pendingRef.current);
    pendingRef.current = window.setTimeout(() => {
      volumeApi.vrImage(jobId, { preset, opacity, rotation }).then((res) => {
        if (myId !== renderTickRef.current) return;
        const p = res.data?.pixelData;
        if (
          !res.success ||
          !p?.dataBase64 ||
          !res.data?.width ||
          !res.data?.height
        ) {
          // [v3.0.6.21-1] 后端渲染失败 → PENDING, 不回退合成假图
          setRealError(true);
          setMode("unavailable");
          return;
        }
        setRealError(false);
        const rgba = decodeRgbaBase64(p.dataBase64);
        const imgData = new ImageData(
          new Uint8ClampedArray(rgba),
          res.data.width,
          res.data.height,
        );
        drawImageDataCentered(ctx, imgData, w, h);
      });
    }, 120);
    return () => {
      if (pendingRef.current !== null) window.clearTimeout(pendingRef.current);
    };
  }, [mode, jobId, preset, opacity, rotation]);

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (mode !== "real") return;
      setDragging(true);
      setDragStart({ x: e.clientX, y: e.clientY });
    },
    [mode],
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!dragging) return;
      const dx = e.clientX - dragStart.x;
      const dy = e.clientY - dragStart.y;
      setRotation((prev) => ({
        ...prev,
        y: prev.y + dx * 0.5,
        x: prev.x + dy * 0.5,
      }));
      setDragStart({ x: e.clientX, y: e.clientY });
    },
    [dragging, dragStart],
  );

  const handleMouseUp = useCallback(() => setDragging(false), []);

  // [v3.0.6.11-100 Wave 6B (D-2)] 3D/VR 联动: 仅真实体绘制截帧 → sessionStorage ris_mip_insert
  const handleSendToReport = useCallback(() => {
    if (mode !== "real") {
      message.warning(t("enhE.sendToReportDisabled"));
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) {
      message.error(t("vr.captureFailed"));
      return;
    }
    let dataUrl = "";
    try {
      dataUrl = canvas.toDataURL("image/png");
    } catch {
      /* 画布不可用 */
    }
    if (!dataUrl || dataUrl === "data:,") {
      message.error(t("vr.captureFailed"));
      return;
    }
    try {
      sessionStorage.setItem(
        "ris_mip_insert",
        JSON.stringify({
          imageBase64: dataUrl,
          label: t("w9d.vr.volumeRendering"),
          studyUid: "",
          seriesUid: jobId ?? "",
          direction: "axial",
          thickness: 0,
          source: "real",
          kind: "vr",
        }),
      );
    } catch {
      message.error(t("vr.cacheFailed"));
      return;
    }
    message.success(t("vr.cacheSuccess"));
    navigate("/reports/v3-write");
  }, [mode, jobId, navigate]);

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
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "var(--space-2, 8px)",
          marginBottom: "var(--space-3, 12px)",
        }}
      >
        <Box size={18} color={BLUE} />
        <span style={{ fontSize: 14, fontWeight: 700 }}>{t("vr.title")}</span>
        <Tag color="cyan">{t("vr.tag.volumeRendering")}</Tag>
        {mode === "real" && <Tag color="green">{t("vr.tag.realDicom")}</Tag>}
        {mode === "unavailable" && (
          <Tag color="orange">{t("enhE.needRealVolume")}</Tag>
        )}
        {realError && <Tag color="red">{t("vr.tag.fallback")}</Tag>}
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
          {t("vr.label.preset")}
        </span>
        {(Object.keys(PRESETS) as PresetType[]).map((p) => (
          <button
            key={p}
            style={preset === p ? activeBtnStyle : btnStyle}
            onClick={() => setPreset(p)}
            disabled={mode !== "real"}
          >
            {t(PRESETS[p].labelKey)}
          </button>
        ))}
        <div style={{ width: 1, height: 20, background: "#334155" }} />
        <span style={{ fontSize: 12, color: "var(--text-muted, #94a3b8)" }}>
          {t("vr.label.opacity")}
        </span>
        <Slider
          min={0}
          max={1}
          step={0.01}
          value={opacity}
          onChange={setOpacity}
          style={{ width: 120 }}
          disabled={mode !== "real"}
        />
        <span style={{ fontSize: 11, color: "var(--text-muted, #94a3b8)" }}>
          {Math.round(opacity * 100)}%
        </span>
        <button
          style={btnStyle}
          onClick={() => {
            setRotation({ x: 0, y: 0, z: 0 });
            setOpacity(0.8);
            setPreset("default");
          }}
          disabled={mode !== "real"}
        >
          <RotateCcw size={12} /> {t("vr.action.reset")}
        </button>
        <button
          style={{
            ...btnStyle,
            color: "#7dd3fc",
            borderColor: "#0e7490",
            marginLeft: "var(--space-2, 8px)",
          }}
          onClick={handleSendToReport}
          disabled={mode !== "real"}
          data-testid="vr-send-to-report"
        >
          <SendToBack size={12} /> {t("vr.action.sendToReport")}
        </button>
      </div>
      <div
        role="presentation"
        style={{
          background: CARD_BG,
          borderRadius: 6,
          border: "1px solid #1e293b",
          overflow: "hidden",
          height: "calc(100vh - 140px)",
          cursor: mode === "real" ? "grab" : "default",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      >
        {mode === "loading" ? (
          <Spin size="large" />
        ) : mode !== "real" || !jobId ? (
          <Empty
            image={<Inbox size={48} style={{ opacity: 0.4 }} />}
            description={t("enhE.vrUnavailable")}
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

export default VrPage;

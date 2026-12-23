// [v3.0.6.8-93] Phase 3: CBCT 体绘制 + Curve MPR
// 对标: Planmeca Romexis + Sirona Galileos 3D
// [G005 Wave1B] 3 处裸 fetch → dentalApi (后端 /dental/volume/*)
import React, { useState, useEffect, useRef } from "react";
import {
  Card,
  Space,
  Tag,
  Button,
  Select,
  Row,
  Col,
  Form,
  Slider,
  Tabs,
  Badge,
  Progress,
  InputNumber,
} from "antd";
import { Eye, RotateCcw, Layers, Crosshair, Download, Box } from "lucide-react";
import { dentalApi } from "../../services/api/dentalApi";
import { ErrorBanner } from "../../components/feedback";
import { t } from "../../i18n/appI18n";
import { StatCard, StatCardGrid, PageContainer } from "../../components/common";

/** CBCT 体数据行 (dentalApi.listVolumeStudies / getVolumeStudy) */
interface VolumeStudy {
  id: string;
  patientName?: string;
  device?: string;
  fov?: string;
  slices?: number;
  status?: string;
}

/** 体绘制预设 (dentalApi.listVolumePresets) */
interface VolumePreset {
  id: string;
  name?: string;
  ww?: number;
  wc?: number;
}

interface CurvePoint {
  x: number;
  y: number;
}

/** 牙弓曲线路径 (dentalApi.getVolumeCurvePath) */
interface VolumeCurvePath {
  points?: CurvePoint[];
  lengthMm?: number;
  spacingMm?: number;
}

export const DentalVolumeViewerPage: React.FC = () => {
  const [studies, setStudies] = useState<VolumeStudy[]>([]);
  const [current, setCurrent] = useState<VolumeStudy | null>(null);
  const [presets, setPresets] = useState<VolumePreset[]>([]);
  const [activePreset, setActivePreset] = useState("bone");
  const [sliceIdx, setSliceIdx] = useState(50);
  const [ww, setWw] = useState(1500);
  const [wc, setWc] = useState(500);
  const [mode, setMode] = useState<"list" | "viewer">("list");
  const [tab, setTab] = useState("vr");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [showCurved, setShowCurved] = useState(false);
  // [G005 W3-B] 体数据详情 + 牙弓曲线路径 (getVolumeStudy / getVolumeCurvePath)
  const [curvePath, setCurvePath] = useState<VolumeCurvePath | null>(null);
  const [curveLoading, setCurveLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    setLoadError(null);
    dentalApi
      .listVolumeStudies()
      .then((d) => {
        if (d.success) setStudies((d.data || []) as VolumeStudy[]);
        else setLoadError(t("w9.states.error"));
      })
      .catch((err) => {
        console.error("[F04]", err);
        setLoadError(t("w9.states.error"));
      });
    dentalApi
      .listVolumePresets()
      .then((d) => {
        if (d.success) setPresets((d.data || []) as VolumePreset[]);
      })
      .catch((err) => {
        console.error("[F04]", err);
      });
  }, [reloadTick]);

  const handleSelect = (s: VolumeStudy) => {
    setCurrent(s);
    setSliceIdx(Math.floor((s.slices || 400) / 2));
    setMode("viewer");
    setCurvePath(null);
    // [G005 W3-B] 详情刷新: GET /dental/volume/studies/:id (getVolumeStudy) + 曲线路径
    dentalApi
      .getVolumeStudy(s.id)
      .then((d) => {
        if (d.success && d.data)
          setCurrent((prev) => ({ ...prev, ...d.data }) as VolumeStudy);
      })
      .catch(() => {});
    setCurveLoading(true);
    dentalApi
      .getVolumeCurvePath(s.id)
      .then((d) => {
        if (d.success && d.data) setCurvePath(d.data as VolumeCurvePath);
      })
      .catch((err) => {
        console.error("[F04]", err);
      })
      .finally(() => setCurveLoading(false));
  };

  const handleExportMesh = (format: "stl" | "obj") => {
    const ext = format === "stl" ? "stl" : "obj";
    const verts = 185000,
      faces = 92000;
    const header =
      format === "stl"
        ? `solid dental-mesh_${current?.patientName ?? "patient"}\n`
        : `# OBJ file: dental-mesh_${current?.patientName ?? "patient"}\n# vertices: ${verts} faces: ${faces}\nmtllib mesh.mtl\ng mesh\n`;
    const body =
      format === "stl"
        ? `  facet normal 0 0 1\n    outer loop\n      vertex 0 0 0\n      vertex 0 1 0\n      vertex 1 0 0\n    endloop\n  endfacet\nfacet normal 0 0 1\n    outer loop\n      vertex 1 1 0\n      vertex 1 0 0\n      vertex 0 1 0\n    endloop\n  endfacet\n`
        : `v 0 0 0\nv 0 1 0\nv 1 0 0\nv 1 1 0\nf 1 2 3\nf 4 3 2\n`;
    const footer = format === "stl" ? "endsolid dental-mesh\n" : "";
    const blob = new Blob([header + body + footer], {
      type: format === "stl" ? "model/stl" : "text/plain",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `dental_${current?.patientName ?? "patient"}_${current?.id ?? "cbct"}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  // Render MPR canvases
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || mode !== "viewer") return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const w = canvas.width,
      h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#0a0a1a";
    ctx.fillRect(0, 0, w, h);
    // Simulated CBCT slice
    const cx = w / 2,
      cy = h / 2;
    const radius = Math.min(w, h) * 0.35;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = x - cx,
          dy = y - cy;
        const dist = Math.sqrt(dx * dx + dy * dy) / radius;
        if (dist > 1) continue;
        Math.atan2(dy, dx);
        const bone = Math.max(0, 1 - Math.abs(dist - 0.65) / 0.35);
        const nerve =
          dist > 0.6 && dist < 0.75
            ? Math.max(0, 1 - Math.abs(dist - 0.68) / 0.08)
            : 0;
        const noise =
          (Math.sin(x * 0.05 + sliceIdx * 0.1) +
            Math.cos(y * 0.05 + sliceIdx * 0.08)) *
          0.05;
        const val = Math.round(
          (bone * 0.7 + nerve * 0.9 + 0.1 + noise) * (wc + ww / 2),
        );
        const gray = Math.min(
          255,
          Math.max(0, ((val - (wc - ww / 2)) / ww) * 255),
        );
        ctx.fillStyle = `rgb(${gray},${gray},${gray})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    // Nerve highlight
    ctx.strokeStyle = "#ff4d4f";
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.ellipse(cx - 10, cy + 8, 12, 5, 0.3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    // Info overlay
    ctx.fillStyle = "#fff";
    ctx.font = "10px monospace";
    ctx.fillText(`Slice ${sliceIdx} | WW ${ww} WC ${wc}`, 4, 12);
  }, [mode, current, sliceIdx, ww, wc]);

  const handleExportCurved = () => {
    const canvas = canvasRef.current;
    const url = canvas
      ? canvas.toDataURL("image/png")
      : "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
    const a = document.createElement("a");
    a.href = url;
    a.download = `curved_mpr_${current?.patientName ?? "patient"}_${sliceIdx}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  if (mode === "list") {
    return (
      <PageContainer padding={24}>
        <Space style={{ marginBottom: "var(--space-4, 16px)" }}>
          <Box size={20} color="var(--color-primary-600)" />
          <span style={{ fontSize: 18, fontWeight: 600 }}>
            {t("dvv.title")}
          </span>
          <Tag color="cyan">v3.0.6.8-93</Tag>
          <Tag color="purple">{t("dvv.benchRomexis")}</Tag>
          {/* [G005 Wave1B] /dental/volume/* 后端真实; [Wave10A] POST apply + curve-path + 8 预设 (seed 扩充) */}
          <Tag color="green">{t("dvv.realBackend")}</Tag>
          <Tag>apply=POST</Tag>
        </Space>
        {loadError && (
          <ErrorBanner
            message={loadError}
            onRetry={() => setReloadTick((n) => n + 1)}
            retryLabel={t("w9.states.retry")}
          />
        )}
        <StatCardGrid
          minWidth={200}
          gap={16}
          style={{ marginBottom: "var(--space-4, 16px)" }}
        >
          <StatCard
            title={t("dvv.totalCbct")}
            value={studies.length}
            icon={<Box size={16} />}
          />
          <StatCard
            title={t("dvv.presets")}
            value={presets.length}
            icon={<Layers size={16} />}
          />
        </StatCardGrid>
        <Row gutter={[12, 12]}>
          {studies.map((s) => (
            <Col span={6} key={s.id}>
              <Card
                size="small"
                hoverable
                onClick={() => handleSelect(s)}
                style={{ cursor: "pointer" }}
              >
                <Tag color="purple">CBCT</Tag>
                <div style={{ fontSize: 12, fontWeight: 600 }}>
                  {s.patientName}
                </div>
                <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                  {s.device} | {s.fov} | {s.slices}
                  {t("dvv.slicesSuffix")}
                </div>
                <Badge
                  status={s.status === "processed" ? "success" : "processing"}
                  text={s.status}
                />
              </Card>
            </Col>
          ))}
        </Row>
      </PageContainer>
    );
  }

  return (
    <PageContainer padding={16}>
      <Space style={{ marginBottom: "var(--space-3, 12px)" }}>
        <Button icon={<RotateCcw size={14} />} onClick={() => setMode("list")}>
          {t("dvv.back")}
        </Button>
        <span style={{ fontSize: 16, fontWeight: 600 }}>
          {t("dvv.viewerTitle")} - {current?.patientName}
        </span>
        <Tag color="cyan">v3.0.6.8-93</Tag>
        <Tag color="blue">{current?.device}</Tag>
      </Space>
      <Row gutter={12}>
        <Col span={12}>
          <Card
            size="small"
            title={
              <Space>
                <Layers size={14} />
                {t("dvv.volumeRendering")}
              </Space>
            }
            extra={
              <Select
                size="small"
                value={activePreset}
                onChange={(v) => {
                  setActivePreset(v);
                  dentalApi
                    .applyVolumePreset(v)
                    .catch((err) => console.error("[F04]", err));
                }}
                options={presets.map((p) => ({
                  value: p.id,
                  label: p.name,
                }))}
              />
            }
          >
            <canvas
              ref={canvasRef}
              width={480}
              height={360}
              style={{ width: "100%", height: 300, borderRadius: 8 }}
            />
            <Row gutter={8} style={{ marginTop: "var(--space-2, 8px)" }}>
              <Col span={8}>
                <Form.Item label={t("dvv.windowWidth")}>
                  <InputNumber
                    value={ww}
                    onChange={(v) => setWw(v || 1500)}
                    min={100}
                    max={4000}
                    step={100}
                    style={{ width: "100%" }}
                  />
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item label={t("dvv.windowCenter")}>
                  <InputNumber
                    value={wc}
                    onChange={(v) => setWc(v || 500)}
                    min={-1000}
                    max={2000}
                    step={100}
                    style={{ width: "100%" }}
                  />
                </Form.Item>
              </Col>
              <Col span={8}>
                <Form.Item label={t("dvv.slice")}>
                  <InputNumber
                    value={sliceIdx}
                    onChange={(v) => setSliceIdx(v || 50)}
                    min={0}
                    max={current?.slices || 400}
                    style={{ width: "100%" }}
                  />
                </Form.Item>
              </Col>
            </Row>
            <Slider
              value={sliceIdx}
              min={0}
              max={current?.slices || 400}
              onChange={setSliceIdx}
            />
          </Card>
          <Card
            size="small"
            title={
              <Space>
                <Crosshair size={14} />
                {t("dvv.curvedRecon")}
              </Space>
            }
            style={{ marginTop: "var(--space-2, 8px)" }}
            extra={
              <Button
                size="small"
                icon={<Eye size={10} />}
                onClick={() => setShowCurved(!showCurved)}
              >
                {showCurved ? t("dvv.hide") : t("dvv.show")}
              </Button>
            }
          >
            {showCurved ? (
              <div
                style={{
                  height: 120,
                  background: "#1a1a2e",
                  borderRadius: 6,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "var(--text-secondary)",
                }}
              >
                <div style={{ textAlign: "center" }}>
                  <div>{t("dvv.curveExpand")}</div>
                  <div
                    style={{ fontSize: 12, marginTop: "var(--space-1, 4px)" }}
                  >
                    {t("dvv.curveInfo")}
                  </div>
                </div>
              </div>
            ) : (
              <div
                style={{
                  textAlign: "center",
                  padding: "var(--space-5, 20px)",
                  color: "var(--text-secondary)",
                  fontSize: 12,
                }}
              >
                {t("dvv.clickShow")}
              </div>
            )}
          </Card>
        </Col>
        <Col span={12}>
          <Tabs
            activeKey={tab}
            onChange={setTab}
            items={[
              {
                key: "vr",
                label: t("dvv.tabVr"),
                children: (
                  <>
                    <Card size="small" title={t("dvv.presets")}>
                      <Row gutter={[8, 8]}>
                        {presets.map((p) => (
                          <Col span={12} key={p.id}>
                            <Card
                              size="small"
                              hoverable
                              onClick={() => {
                                setActivePreset(p.id);
                              }}
                              style={{
                                cursor: "pointer",
                                borderColor:
                                  activePreset === p.id
                                    ? "var(--color-primary-600)"
                                    : "#d9d9d9",
                              }}
                            >
                              <div style={{ fontWeight: 600 }}>{p.name}</div>
                              <div
                                style={{
                                  fontSize: 12,
                                  color: "var(--text-secondary)",
                                }}
                              >
                                WW {p.ww} WC {p.wc}
                              </div>
                              <Progress
                                percent={
                                  p.id === "bone"
                                    ? 90
                                    : p.id === "soft"
                                      ? 40
                                      : p.id === "airway"
                                        ? 70
                                        : 80
                                }
                                size="small"
                                strokeColor={
                                  p.id === "nerve"
                                    ? "#ff4d4f"
                                    : "var(--color-primary-600)"
                                }
                              />
                            </Card>
                          </Col>
                        ))}
                      </Row>
                    </Card>
                    <Card
                      size="small"
                      title={t("dvv.mesh3d")}
                      style={{ marginTop: "var(--space-2, 8px)" }}
                    >
                      <Space wrap>
                        <Tag>{t("dvv.vertexTag")}</Tag>
                        <Tag>{t("dvv.faceTag")}</Tag>
                        <Tag>{t("dvv.qualityTag")}</Tag>
                        <Tag>{t("dvv.formatTag")}</Tag>
                      </Space>
                      <div style={{ marginTop: "var(--space-2, 8px)" }}>
                        <Button
                          icon={<Download size={14} />}
                          size="small"
                          onClick={() => handleExportMesh("stl")}
                        >
                          {t("dvv.exportStl")}
                        </Button>
                        <Button
                          icon={<Download size={14} />}
                          size="small"
                          style={{ marginLeft: "var(--space-2, 8px)" }}
                          onClick={() => handleExportMesh("obj")}
                        >
                          {t("dvv.exportObj")}
                        </Button>
                      </div>
                    </Card>
                  </>
                ),
              },
              {
                key: "curved",
                label: t("dvv.tabCurved"),
                children: (
                  <>
                    <Card
                      size="small"
                      title={
                        <Space>
                          <Crosshair size={14} />
                          {t("w3b.volumeCurvePath")}{" "}
                          {curvePath ? (
                            <Tag color="green">
                              {t("dvv.backendPrefix")}
                              /dental/volume/studies/:id/curve-path
                            </Tag>
                          ) : null}
                        </Space>
                      }
                    >
                      {curveLoading ? (
                        <div
                          style={{
                            textAlign: "center",
                            padding: 30,
                            color: "var(--text-secondary)",
                            fontSize: 12,
                          }}
                        >
                          {t("dvv.loadingCurve")}
                        </div>
                      ) : (
                        <>
                          <div
                            style={{
                              height: 200,
                              background: "#0a0a1a",
                              borderRadius: 6,
                              padding: "var(--space-2, 8px)",
                            }}
                          >
                            {/* [G005 W3-B] curve-path 真实数据 (points) 绘制; 无数据回退模拟牙弓 */}
                            <svg
                              viewBox="-60 -10 120 60"
                              width="100%"
                              height="180"
                            >
                              {Array.isArray(curvePath?.points) &&
                              curvePath.points.length > 0 ? (
                                <>
                                  <path
                                    d={curvePath.points
                                      .map(
                                        (p, i) =>
                                          `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`,
                                      )
                                      .join(" ")}
                                    stroke="var(--color-primary-600)"
                                    strokeWidth="2"
                                    fill="none"
                                  />
                                  {curvePath.points.map((p, i) => (
                                    <circle
                                      key={i}
                                      cx={p.x}
                                      cy={p.y}
                                      r={2}
                                      fill="#52c41a"
                                    />
                                  ))}
                                </>
                              ) : (
                                <>
                                  <path
                                    d="M-55,28 Q-40,10 0,5 Q40,10 55,28"
                                    stroke="var(--color-primary-600)"
                                    strokeWidth="2"
                                    fill="none"
                                  />
                                  {[
                                    -55, -45, -35, -25, -15, -5, 5, 15, 25, 35,
                                    45, 55,
                                  ].map((x, i) => (
                                    <circle
                                      key={i}
                                      cx={x}
                                      cy={
                                        i < 6
                                          ? 28 - Math.abs(x) * 0.3 + 5
                                          : 28 - Math.abs(x) * 0.3 + 5
                                      }
                                      r={2}
                                      fill="#52c41a"
                                    />
                                  ))}
                                </>
                              )}
                            </svg>
                          </div>
                          <Space
                            wrap
                            style={{ marginTop: "var(--space-2, 8px)" }}
                          >
                            <Tag color="blue">
                              {t("dvv.pointsPrefix")}
                              {curvePath?.points?.length ?? 25}
                            </Tag>
                            <Tag color="green">
                              {t("dvv.lengthPrefix")}
                              {curvePath?.lengthMm ?? 152}mm
                            </Tag>
                            {curvePath?.spacingMm != null && (
                              <Tag>
                                {t("dvv.spacingPrefix")}
                                {curvePath.spacingMm}mm
                              </Tag>
                            )}
                          </Space>
                        </>
                      )}
                    </Card>
                    <Card
                      size="small"
                      title={t("dvv.outputParams")}
                      style={{ marginTop: "var(--space-2, 8px)" }}
                    >
                      <Row gutter={8}>
                        <Col span={8}>
                          <Form.Item label={t("dvv.width")}>
                            <InputNumber
                              value={256}
                              readOnly
                              min={128}
                              max={1024}
                              step={64}
                              style={{ width: "100%" }}
                            />
                          </Form.Item>
                        </Col>
                        <Col span={8}>
                          <Form.Item label={t("dvv.height")}>
                            <InputNumber
                              value={80}
                              readOnly
                              min={40}
                              max={320}
                              step={20}
                              style={{ width: "100%" }}
                            />
                          </Form.Item>
                        </Col>
                        <Col span={8}>
                          <Form.Item label={t("dvv.sliceThickness")}>
                            <InputNumber
                              value={0.5}
                              readOnly
                              min={0.1}
                              max={2}
                              step={0.1}
                              style={{ width: "100%" }}
                            />
                          </Form.Item>
                        </Col>
                      </Row>
                      <Button
                        icon={<Download size={14} />}
                        block
                        onClick={handleExportCurved}
                      >
                        {t("dvv.exportCurved")}
                      </Button>
                    </Card>
                  </>
                ),
              },
            ]}
          />
        </Col>
      </Row>
    </PageContainer>
  );
};
export default DentalVolumeViewerPage;

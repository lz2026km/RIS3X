// [v3.0.6.11-17] 检查室占用率 + 排队预测仪表盘
// [G005 W1-1] 接入后端 /occupancy/rooms|queue|trends|room/:id/status (30s 轮询)
import { occupancyApi } from "../../services/api";
import {
  OccupancyQueueEntry,
  OccupancyRoom,
  OccupancyTrendPoint,
  RoomStatusValue,
} from "../../services/api";
import RoomOccupancyExtendedSection from "./RoomOccupancyExtendedSection";
import {
  Card,
  Space,
  Tag,
  Button,
  Row,
  Col,
  Tooltip,
  message,
  Select,
  Alert,
  Spin,
} from "antd";
import {
  LayoutDashboard,
  Users,
  Clock,
  TrendingUp,
  AlertTriangle,
  Circle,
  RefreshCw,
} from "lucide-react";
import React, { useState, useEffect, useCallback } from "react";
import { t } from "../../i18n/appI18n";
import { DataTable, StatCard, StatCardGrid } from "../../components/common";
import { PageContainer } from "../../components/common";

const STATUS_META: Record<string, { color: string; label: string }> = {
  idle: { color: "#52c41a", label: "空闲" },
  occupied: { color: "var(--color-primary-600)", label: "占用中" },
  disinfecting: { color: "#faad14", label: "消毒中" },
  fault: { color: "#ff4d4f", label: "故障" },
};

export const RoomOccupancyPage: React.FC = () => {
  const [rooms, setRooms] = useState<OccupancyRoom[]>([]);
  const [selectedRoom, setSelectedRoom] = useState<string | null>(null);
  const [queue, setQueue] = useState<OccupancyQueueEntry[]>([]);
  const [trends, setTrends] = useState<OccupancyTrendPoint[]>([]);
  // [v3.0.6.17-7B] 后端 7A 可选 source 字段: demo → 演示数据, db → 实时统计
  const [trendSource, setTrendSource] = useState<"demo" | "db" | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);

  const fetchRooms = useCallback(async () => {
    const res = await occupancyApi.getRooms();
    if (res.success) {
      setRooms(res.data ?? []);
      setError(null);
    } else {
      setError(res.error?.message ?? t("roomOccupancy.loadFailed"));
    }
    return res.success;
  }, []);

  const fetchTrends = useCallback(async () => {
    const res = await occupancyApi.getTrends();
    if (!res.success) return;
    const payload: unknown = res.data;
    const rec =
      payload && typeof payload === "object" && !Array.isArray(payload)
        ? (payload as Record<string, unknown>)
        : null;
    const list = Array.isArray(payload)
      ? (payload as OccupancyTrendPoint[])
      : Array.isArray(rec?.data)
        ? (rec.data as OccupancyTrendPoint[])
        : [];
    const src = (rec?.source ??
      (Array.isArray(payload)
        ? (payload as unknown as { source?: string }).source
        : undefined)) as string | undefined;
    setTrends(list);
    setTrendSource(src === "db" || src === "database" ? "db" : "demo");
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    const [okRooms] = await Promise.all([fetchRooms(), fetchTrends()]);
    setLoading(false);
    if (!okRooms) setError(t("roomOccupancy.loadFailed"));
  }, [fetchRooms, fetchTrends]);

  useEffect(() => {
    void refresh();
    const iv = setInterval(() => {
      void fetchRooms();
      void fetchTrends();
    }, 30000);
    return () => clearInterval(iv);
  }, [refresh, fetchRooms, fetchTrends]);

  useEffect(() => {
    if (!selectedRoom) {
      setQueue([]);
      return;
    }
    let cancelled = false;
    void (async () => {
      const res = await occupancyApi.getQueue(selectedRoom);
      if (cancelled) return;
      if (res.success) setQueue(res.data?.queue ?? []);
      else setQueue([]);
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedRoom]);

  const handleStatusUpdate = async (
    roomId: string,
    status: RoomStatusValue,
  ) => {
    setUpdating(true);
    const res = await occupancyApi.updateRoomStatus(roomId, status);
    setUpdating(false);
    if (res.success) {
      message.success(t("roomOccupancy.statusUpdated"));
      void fetchRooms();
    } else {
      message.error(res.error?.message ?? t("roomOccupancy.updateFailed"));
    }
  };

  const occupied = rooms.filter((r) => r.status === "occupied").length;
  const idle = rooms.filter((r) => r.status === "idle").length;
  const fault = rooms.filter((r) => r.status === "fault").length;
  const total = rooms.length;
  const rate = total ? Math.round((occupied / total) * 100) : 0;

  if (loading && rooms.length === 0) {
    return (
      <div
        style={{
          padding: "var(--space-6, 24px)",
          background: "var(--bg-card)",
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <Spin size="large" description={t("roomOccupancy.loading")} />
      </div>
    );
  }

  return (
    <PageContainer
      maxWidth="full"
      padding="var(--space-6, 24px)"
      style={{ background: "var(--bg-card)" }}
    >
      <Space
        style={{
          marginBottom: "var(--space-4, 16px)",
          width: "100%",
          justifyContent: "space-between",
        }}
        wrap
      >
        <Space>
          <LayoutDashboard size={20} color="var(--color-primary-600)" />
          <span style={{ fontSize: 18, fontWeight: 600 }}>
            {t("roomOccupancy.title")}
          </span>
          <Tag color="cyan">{t("roomOccupancy.realtime")}</Tag>
          <Tag color="default">{t("roomOccupancy.autoRefresh30s")}</Tag>
        </Space>
        <Button
          size="small"
          icon={<RefreshCw size={14} />}
          loading={loading}
          onClick={() => void refresh()}
        >
          {t("roomOccupancy.refresh")}
        </Button>
      </Space>

      <RoomOccupancyExtendedSection />

      {error && (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: "var(--space-4, 16px)" }}
          message={t("roomOccupancy.loadFailedTitle")}
          description={error}
          action={
            <Button size="small" onClick={() => void refresh()}>
              <RefreshCw size={14} /> {t("roomOccupancy.retry")}
            </Button>
          }
        />
      )}

      <StatCardGrid
        minWidth={200}
        gap={16}
        style={{ marginBottom: "var(--space-4, 16px)" }}
      >
        <StatCard
          title={t("roomOccupancy.totalRooms")}
          value={total}
          suffix={`间 · 占用率 ${rate}%`}
          icon={<LayoutDashboard size={16} />}
        />
        <StatCard
          title={t("roomOccupancy.occupied")}
          value={occupied}
          color="primary"
          icon={<Users size={16} />}
        />
        <StatCard
          title={t("roomOccupancy.idle")}
          value={idle}
          color="success"
          icon={<Circle size={16} />}
        />
        <StatCard
          title={t("roomOccupancy.fault")}
          value={fault}
          color={fault ? "error" : "primary"}
          icon={<AlertTriangle size={16} />}
        />
      </StatCardGrid>

      <Row gutter={[16, 16]}>
        <Col span={16}>
          <Card
            size="small"
            title={
              <Space>
                <LayoutDashboard size={14} />
                {t("roomOccupancy.layout")}
              </Space>
            }
          >
            {rooms.length === 0 ? (
              <div
                style={{
                  textAlign: "center",
                  padding: "var(--space-10, 40px)",
                  color: "var(--text-secondary)",
                }}
              >
                {t("roomOccupancy.noRoomData")}
              </div>
            ) : (
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: "var(--space-3, 12px)",
                }}
              >
                {rooms.map((r) => {
                  const meta = STATUS_META[r.status] ?? {
                    color: "var(--text-secondary)",
                    label: r.status,
                  };
                  const isOverdue = r.overdue;
                  return (
                    <Tooltip
                      key={r.id}
                      title={
                        <div>
                          <div>
                            {r.roomNo} - {meta.label}
                          </div>
                          {r.currentPatient && (
                            <div>
                              {t("roomOccupancy.patient")}: {r.currentPatient}
                            </div>
                          )}
                          {r.examItem && (
                            <div>
                              {t("roomOccupancy.examItem")}: {r.examItem}
                            </div>
                          )}
                          {r.expectedEnd && (
                            <div>
                              {t("roomOccupancy.expectedEnd")}:{" "}
                              {new Date(r.expectedEnd).toLocaleTimeString()}
                            </div>
                          )}
                          {isOverdue && (
                            <div style={{ color: "#ff4d4f" }}>
                              {t("roomOccupancy.overdue15")}
                            </div>
                          )}
                        </div>
                      }
                    >
                      <div
                        role="button"
                        tabIndex={0}
                        aria-label={`选择检查室 ${r.roomNo} - ${meta.label}${isOverdue ? " (超时)" : ""}`}
                        aria-pressed={selectedRoom === r.id}
                        onClick={() => setSelectedRoom(r.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setSelectedRoom(r.id);
                          }
                        }}
                        style={{
                          width: 140,
                          height: 90,
                          borderRadius: 8,
                          cursor: "pointer",
                          background: isOverdue ? "#ff4d4f" : meta.color,
                          opacity: isOverdue ? undefined : 0.85,
                          color: "#fff",
                          padding: 10,
                          display: "flex",
                          flexDirection: "column",
                          justifyContent: "space-between",
                          animation: isOverdue
                            ? "blink 1s infinite"
                            : undefined,
                          border:
                            selectedRoom === r.id
                              ? "3px solid #000"
                              : "3px solid transparent",
                        }}
                      >
                        <div style={{ fontWeight: 600, fontSize: 12 }}>
                          {r.roomNo}
                        </div>
                        <div style={{ fontSize: 11 }}>
                          {meta.label}
                          {isOverdue && " "}
                        </div>
                      </div>
                    </Tooltip>
                  );
                })}
              </div>
            )}
          </Card>

          <Card
            size="small"
            title={
              <Space>
                <TrendingUp size={14} />
                {t("roomOccupancy.trendTitle")}
                {trendSource && trends.length > 0 && (
                  <Tag color={trendSource === "db" ? "green" : "orange"}>
                    {trendSource === "db"
                      ? t("demoDataUi.liveStats")
                      : t("demoDataUi.demoData")}
                  </Tag>
                )}
              </Space>
            }
            style={{ marginTop: "var(--space-4, 16px)" }}
          >
            {trends.length === 0 ? (
              <div
                style={{
                  textAlign: "center",
                  padding: "var(--space-10, 40px)",
                  color: "var(--text-secondary)",
                }}
              >
                {t("roomOccupancy.noTrendData")}
              </div>
            ) : (
              <div
                style={{
                  height: 200,
                  display: "flex",
                  alignItems: "flex-end",
                  gap: 2,
                  padding: "0 4px",
                }}
              >
                {trends.map((p, i) => (
                  <Tooltip
                    key={i}
                    title={`${p.time} 占用 ${p.occupied}/${p.total} (${p.rate}%)`}
                  >
                    <div
                      style={{
                        flex: 1,
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                      }}
                    >
                      <div
                        style={{
                          width: "100%",
                          height: `${p.rate}%`,
                          background:
                            p.rate > 80
                              ? "#ff4d4f"
                              : p.rate > 50
                                ? "#faad14"
                                : "#52c41a",
                          borderRadius: "4px 4px 0 0",
                          minHeight: 4,
                          transition: "height 0.3s",
                        }}
                      />
                      <div
                        style={{
                          fontSize: 10,
                          color: "var(--text-secondary)",
                          marginTop: 2,
                          transform: "rotate(-45deg)",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {p.time}
                      </div>
                    </div>
                  </Tooltip>
                ))}
              </div>
            )}
          </Card>
        </Col>

        <Col span={8}>
          <Card
            size="small"
            title={
              <Space>
                <Clock size={14} />
                {t("roomOccupancy.queueTitle")}{" "}
                {selectedRoom
                  ? `- ${rooms.find((r) => r.id === selectedRoom)?.roomNo ?? ""}`
                  : ""}
              </Space>
            }
          >
            {!selectedRoom ? (
              <div
                style={{
                  color: "var(--text-secondary)",
                  textAlign: "center",
                  padding: "var(--space-6, 24px)",
                }}
              >
                {t("roomOccupancy.clickRoomHint")}
              </div>
            ) : (
              <>
                <div style={{ marginBottom: "var(--space-2, 8px)" }}>
                  <span style={{ fontSize: 12, fontWeight: 500 }}>
                    {t("roomOccupancy.waitingCount")}: {queue.length}{" "}
                    {t("roomOccupancy.people")}
                  </span>
                  <span
                    style={{ marginLeft: "var(--space-4, 16px)", fontSize: 12 }}
                  >
                    {t("roomOccupancy.estimatedWait")}:{" "}
                    {queue.reduce((s, q) => s + q.estimatedWaitMin, 0)}{" "}
                    {t("roomOccupancy.minutes")}
                  </span>
                </div>
                <DataTable
                  dataSource={queue}
                  rowKey="position"
                  pagination={false}
                  scroll={{ x: "max-content" }}
                  columns={[
                    { title: "#", dataIndex: "position", width: 40 },
                    {
                      title: t("roomOccupancy.patient"),
                      dataIndex: "patientName",
                      ellipsis: true,
                    },
                    {
                      title: t("roomOccupancy.examItem"),
                      dataIndex: "examItem",
                      ellipsis: true,
                    },
                    {
                      title: t("roomOccupancy.estimatedWait"),
                      dataIndex: "estimatedWaitMin",
                      render: (v) => `${v}min`,
                    },
                  ]}
                />
              </>
            )}
          </Card>

          <Card
            size="small"
            title={
              <Space>
                <AlertTriangle size={14} />
                {t("roomOccupancy.overdueTitle")}
              </Space>
            }
            style={{ marginTop: "var(--space-4, 16px)" }}
          >
            {rooms.filter((r) => r.overdue).length === 0 ? (
              <div
                style={{
                  color: "#52c41a",
                  padding: "var(--space-3, 12px)",
                  textAlign: "center",
                }}
              >
                {t("roomOccupancy.noOverdue")}
              </div>
            ) : (
              rooms
                .filter((r) => r.overdue)
                .map((r) => (
                  <Alert
                    key={r.id}
                    type="error"
                    showIcon
                    title={`${r.roomNo} 超时 >15min`}
                    style={{ marginBottom: "var(--space-2, 8px)" }}
                    description={`患者: ${r.currentPatient ?? "--"} | 预计结束: ${r.expectedEnd ? new Date(r.expectedEnd).toLocaleTimeString() : "--"}`}
                  />
                ))
            )}
          </Card>

          <Card
            size="small"
            title={
              <Space>
                <Circle size={14} />
                {t("roomOccupancy.manualStatusTitle")}
              </Space>
            }
            style={{ marginTop: "var(--space-4, 16px)" }}
          >
            <Space orientation="vertical" style={{ width: "100%" }}>
              <Select
                placeholder={t("roomOccupancy.selectRoom")}
                style={{ width: "100%" }}
                options={rooms.map((r) => ({ value: r.id, label: r.roomNo }))}
                onChange={(v) => setSelectedRoom(v)}
              />
              <Select
                placeholder={t("roomOccupancy.targetStatus")}
                style={{ width: "100%" }}
                disabled={updating}
                options={[
                  { value: "idle", label: t("roomOccupancy.idle") },
                  { value: "occupied", label: t("roomOccupancy.occupied") },
                  {
                    value: "disinfecting",
                    label: t("roomOccupancy.disinfecting"),
                  },
                  { value: "fault", label: t("roomOccupancy.fault") },
                ]}
                onChange={async (v) => {
                  if (!selectedRoom) {
                    message.warning(t("roomOccupancy.selectRoomFirst"));
                    return;
                  }
                  await handleStatusUpdate(selectedRoom, v as RoomStatusValue);
                }}
              />
            </Space>
          </Card>
        </Col>
      </Row>

      <style>{`
        @keyframes blink { 0%,100% { opacity: 1; } 50% { opacity: 0.3; } }
      `}</style>
    </PageContainer>
  );
};
export default RoomOccupancyPage;

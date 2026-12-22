/**
 * Business Continuity - 业务连续性 / 灾备
 * 阶段 1.5 修复: 之前是 3 KPI + "DB Primary: failed" + 占位文字
 * [W3-A] 影像设备状态接入 deviceApi 真实数据; 数据库副本 REPLICAS 仍为静态演示 (failover.ts)
 */
import { useEffect, useState } from "react";
import {
  Card,
  Col,
  Row,
  Tag,
  Space,
  Typography,
  Timeline,
  Badge,
  Alert,
} from "antd";
import {
  Shield,
  Database,
  Activity,
  RefreshCw,
  CheckCircle,
  AlertTriangle,
  XCircle,
  Monitor,
} from "lucide-react";
import {
  syncEngine,
  type SyncQueueItem,
  type ConflictResolution,
} from "../services/offline";
import { REPLICAS, type DbReplica } from "../services/failover";
import { deviceApi, type DeviceDto } from "./../services/api/deviceApi";
import { usePagination } from "../hooks/usePagination";
import { LoadingBanner } from "../components/feedback";
import {
  ActionButton,
  DataTable,
  ExportButton,
  StatCard,
  StatCardGrid,
} from "../components/common";
import { t } from "../i18n/appI18n";
import { PageContainer } from "../components/common";

const { Text } = Typography;

const TYPE_MAP: Record<string, { color: string; label: string }> = {
  study: { color: "blue", label: t("businessContinuity.typeStudy") },
  report: { color: "green", label: t("businessContinuity.typeReport") },
  user_action: {
    color: "purple",
    label: t("businessContinuity.typeUserAction"),
  },
  config: { color: "cyan", label: t("businessContinuity.typeConfig") },
  image: { color: "magenta", label: t("businessContinuity.typeImage") },
};

const OP_MAP: Record<string, { label: string; color: string }> = {
  create: { label: t("businessContinuity.opCreate"), color: "green" },
  update: { label: t("businessContinuity.opUpdate"), color: "blue" },
  delete: { label: t("businessContinuity.opDelete"), color: "red" },
};

const PRI_MAP: Record<string, { color: string; n: number }> = {
  critical: { color: "red", n: 5 },
  high: { color: "orange", n: 4 },
  normal: { color: "blue", n: 3 },
  low: { color: "default", n: 1 },
};

const QSTATUS: Record<string, { color: string; label: string }> = {
  pending: { color: "orange", label: t("businessContinuity.qPending") },
  syncing: { color: "blue", label: t("businessContinuity.qSyncing") },
  completed: { color: "green", label: t("businessContinuity.qCompleted") },
  failed: { color: "red", label: t("businessContinuity.qFailed") },
  conflict: { color: "purple", label: t("businessContinuity.qConflict") },
};

const REPL_STATUS: Record<string, { color: string; label: string }> = {
  healthy: { color: "green", label: t("businessContinuity.replHealthy") },
  lagging: { color: "orange", label: t("businessContinuity.replLagging") },
  offline: { color: "red", label: t("businessContinuity.replOffline") },
  failed: { color: "red", label: t("businessContinuity.replFailed") },
};

const ROLE_LABEL: Record<string, string> = {
  primary: t("businessContinuity.rolePrimary"),
  standby: t("businessContinuity.roleStandby"),
  read_replica: t("businessContinuity.roleReadReplica"),
  analytics: t("businessContinuity.roleAnalytics"),
};

const DEV_STATUS: Record<string, { color: string; label: string }> = {
  运行中: { color: "green", label: t("businessContinuity.devRunning") },
  待机: { color: "default", label: t("businessContinuity.devIdle") },
  维护中: { color: "orange", label: t("businessContinuity.devMaintenance") },
  故障: { color: "red", label: t("businessContinuity.devFault") },
};

interface DeviceTodayStats {
  total: number;
  inUse: number;
  idle: number;
  maintenance: number;
  broken?: number;
}

export default function BusinessContinuityPage() {
  const [status, setStatus] = useState<{
    total: number;
    completed: number;
    failed: number;
    pending: number;
    syncing: number;
    conflicts: number;
  } | null>(null);
  const [queue, setQueue] = useState<SyncQueueItem[]>([]);
  const [conflicts, setConflicts] = useState<ConflictResolution[]>([]);
  const [deviceStats, setDeviceStats] = useState<DeviceTodayStats | null>(null);
  const [devices, setDevices] = useState<DeviceDto[]>([]);
  const [deviceError, setDeviceError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    let mounted = true;
    const refresh = async () => {
      const s = await syncEngine.getSyncStatus();
      const q = await syncEngine.getQueue();
      const c = await syncEngine.getConflicts();
      if (!mounted) return;
      setStatus(s);
      setQueue(q);
      setConflicts(c);
    };
    refresh();
    const timer = setInterval(refresh, 3000);
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, [refreshTick]);

  useEffect(() => {
    let mounted = true;
    const refreshDevices = async () => {
      setLoading(true);
      try {
        const [statsRes, listRes] = await Promise.all([
          deviceApi.getTodayStats(),
          deviceApi.list(),
        ]);
        if (!mounted) return;
        if (statsRes.success)
          setDeviceStats(statsRes.data as unknown as DeviceTodayStats);
        if (listRes.success && Array.isArray(listRes.data))
          setDevices(listRes.data);
        if (!statsRes.success || !listRes.success)
          setDeviceError(t("businessContinuity.deviceLoadFailed"));
      } finally {
        if (mounted) setLoading(false);
      }
    };
    refreshDevices();
    return () => {
      mounted = false;
    };
  }, [refreshTick]);

  const replicas: DbReplica[] = REPLICAS;

  // [W3-C] 受控分页: 设备表 + 同步队列表
  const devicePagination = usePagination(devices, 10);
  const queuePagination = usePagination(queue, 10);

  return (
    <PageContainer
      maxWidth="full"
      padding="var(--space-6, 24px)"
      minHeight="100%"
      style={{ background: "var(--bg-card)" }}
    >
      <Card
        style={{
          background:
            "linear-gradient(135deg,var(--color-error-600) 0%,var(--color-warning-500) 100%)",
          color: "#fff",
          border: "none",
          marginBottom: "var(--space-4, 16px)",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <Space size={16}>
            <Shield size={36} color="#fff" />
            <div>
              <div style={{ fontSize: 20, fontWeight: 800 }}>
                {t("businessContinuity.title")}
              </div>
              <div
                style={{
                  fontSize: 12,
                  opacity: 0.9,
                  marginTop: "var(--space-1, 4px)",
                }}
              >
                {t("businessContinuity.subtitle")}
              </div>
            </div>
          </Space>
          <Space>
            <ActionButton
              action="refresh"
              loading={loading}
              onClick={() => setRefreshTick((n) => n + 1)}
            >
              {t("w45.actions.refresh")}
            </ActionButton>
            <ExportButton
              data={() => [...devices, ...queue]}
              filename="business-continuity"
              label={t("w45.actions.export")}
              size="small"
              formats={["csv", "json"]}
            />
          </Space>
        </div>
      </Card>

      {loading && <LoadingBanner message={t("w9.states.loading")} />}

      <StatCardGrid
        minWidth={200}
        gap={16}
        style={{ marginBottom: "var(--space-4, 16px)" }}
      >
        <StatCard
          title={t("businessContinuity.syncQueue")}
          value={status?.total ?? 0}
          icon={<RefreshCw size={18} />}
          color="#0ea5e9"
        />
        <StatCard
          title={t("businessContinuity.qPending")}
          value={status?.pending ?? 0}
          color="var(--color-warning-500)"
        />
        <StatCard
          title={t("businessContinuity.qCompleted")}
          value={status?.completed ?? 0}
          icon={<CheckCircle size={18} />}
          color="#10b981"
        />
        <StatCard
          title={t("businessContinuity.qFailed")}
          value={status?.failed ?? 0}
          icon={<XCircle size={18} />}
          color="error"
        />
        <StatCard
          title={t("businessContinuity.qConflict")}
          value={status?.conflicts ?? 0}
          icon={<AlertTriangle size={18} />}
          color="#7c3aed"
        />
        <StatCard
          title={t("businessContinuity.avgLag")}
          value={(
            replicas.reduce((s, r) => s + r.lagMs, 0) / replicas.length
          ).toFixed(0)}
          suffix="ms"
          color="var(--color-primary-800)"
        />
      </StatCardGrid>

      {deviceError && (
        <Alert
          type="warning"
          showIcon
          message={t("businessContinuity.deviceLoadFailedAlert")}
          description={deviceError}
          style={{ marginBottom: "var(--space-4, 16px)" }}
        />
      )}

      <Row gutter={16} style={{ marginBottom: "var(--space-4, 16px)" }}>
        <Col span={12}>
          <Card
            title={
              <Space size="small">
                <Database size={16} />
                {t("businessContinuity.dbReplicas")} ({replicas.length})
                <Badge
                  count={replicas.filter((r) => r.status === "healthy").length}
                  status="success"
                />
                <Tag color="orange">
                  {t("businessContinuity.staticDemoData")}
                </Tag>
              </Space>
            }
          >
            <DataTable
              scroll={{ x: "max-content" }}
              dataSource={replicas}
              rowKey="id"
              pagination={false}
              columns={[
                {
                  title: t("businessContinuity.replicaId"),
                  dataIndex: "id",
                  key: "id",
                  width: 130,
                },
                {
                  title: t("businessContinuity.hostname"),
                  dataIndex: "hostname",
                  key: "host",
                  width: 220,
                },
                {
                  title: t("businessContinuity.region"),
                  dataIndex: "region",
                  key: "region",
                  width: 130,
                },
                {
                  title: t("businessContinuity.role"),
                  dataIndex: "role",
                  key: "role",
                  width: 100,
                  render: (r: string) => (
                    <Tag color="blue">{ROLE_LABEL[r]}</Tag>
                  ),
                },
                {
                  title: t("businessContinuity.status"),
                  dataIndex: "status",
                  key: "status",
                  width: 90,
                  render: (s: string) => {
                    const m = REPL_STATUS[s] || { color: "default", label: s };
                    return <Tag color={m.color}>{m.label}</Tag>;
                  },
                },
                {
                  title: t("businessContinuity.lag"),
                  dataIndex: "lagMs",
                  key: "lag",
                  width: 100,
                  render: (n: number) => (
                    <Tag
                      color={n < 100 ? "green" : n < 1000 ? "orange" : "red"}
                    >
                      {n} ms
                    </Tag>
                  ),
                },
                {
                  title: t("businessContinuity.heartbeat"),
                  dataIndex: "lastHeartbeat",
                  key: "hb",
                  width: 160,
                  render: (v: string) => new Date(v).toLocaleString("zh-CN"),
                },
                {
                  title: "RPO",
                  dataIndex: "rpo",
                  key: "rpo",
                  width: 80,
                  render: (n: number) => `${n}s`,
                },
                {
                  title: "RTO",
                  dataIndex: "rto",
                  key: "rto",
                  width: 80,
                  render: (n: number) => `${n}s`,
                },
              ]}
            />
          </Card>
        </Col>
        <Col span={12}>
          <Card
            title={
              <Space size="small">
                <AlertTriangle size={16} />
                {t("businessContinuity.conflictResolution")} ({conflicts.length}
                )
              </Space>
            }
          >
            <Timeline
              items={conflicts.map((c) => ({
                color:
                  c.status === "escalated"
                    ? "red"
                    : c.status === "pending"
                      ? "orange"
                      : "green",
                children: (
                  <Space
                    orientation="vertical"
                    size={2}
                    style={{ width: "100%" }}
                  >
                    <Space>
                      <Tag
                        color={
                          c.type === "version_conflict"
                            ? "blue"
                            : c.type === "data_conflict"
                              ? "orange"
                              : "purple"
                        }
                      >
                        {c.type === "version_conflict"
                          ? t("businessContinuity.conflictVersion")
                          : c.type === "data_conflict"
                            ? t("businessContinuity.conflictData")
                            : t("businessContinuity.conflictSchema")}
                      </Tag>
                      <Text strong>{c.id}</Text>
                      <Tag
                        color={
                          c.status === "escalated"
                            ? "red"
                            : c.status === "pending"
                              ? "orange"
                              : "green"
                        }
                      >
                        {c.status === "manual_resolved"
                          ? t("businessContinuity.statusManualResolved")
                          : c.status === "auto_resolved"
                            ? t("businessContinuity.statusAutoResolved")
                            : c.status === "escalated"
                              ? t("businessContinuity.statusEscalated")
                              : t("businessContinuity.statusPending")}
                      </Tag>
                    </Space>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      {c.description}
                    </Text>
                    <Text type="secondary" style={{ fontSize: 11 }}>
                      {t("businessContinuity.local")}
                      {c.localVersion} · {t("businessContinuity.remote")}
                      {c.remoteVersion}
                    </Text>
                    {c.resolvedAt && (
                      <Text type="secondary" style={{ fontSize: 11 }}>
                        {t("businessContinuity.resolvedAt")}
                        {new Date(c.resolvedAt).toLocaleString("zh-CN")}
                      </Text>
                    )}
                  </Space>
                ),
              }))}
            />
          </Card>
        </Col>
      </Row>

      <StatCardGrid
        minWidth={200}
        gap={16}
        style={{ marginBottom: "var(--space-4, 16px)" }}
      >
        <StatCard
          title={t("businessContinuity.deviceTotal")}
          value={deviceStats?.total ?? 0}
          icon={<Monitor size={18} />}
          color="var(--color-primary-800)"
        />
        <StatCard
          title={t("businessContinuity.devRunning")}
          value={deviceStats?.inUse ?? 0}
          icon={<CheckCircle size={18} />}
          color="#10b981"
        />
        <StatCard
          title={t("businessContinuity.devIdle")}
          value={deviceStats?.idle ?? 0}
          color="var(--text-secondary)"
        />
        <StatCard
          title={t("businessContinuity.devMaintenance")}
          value={deviceStats?.maintenance ?? 0}
          icon={<AlertTriangle size={18} />}
          color="var(--color-warning-500)"
        />
        <StatCard
          title={t("businessContinuity.devFault")}
          value={deviceStats?.broken ?? 0}
          icon={<XCircle size={18} />}
          color="error"
        />
      </StatCardGrid>

      <Card
        title={
          <Space size="small">
            <Monitor size={16} />
            {t("businessContinuity.imagingDeviceStatus")} ({devices.length})
            <Tag color="green">{t("businessContinuity.realDataSource")}</Tag>
          </Space>
        }
        style={{ marginBottom: "var(--space-4, 16px)" }}
      >
        <DataTable
          scroll={{ x: "max-content" }}
          dataSource={devicePagination.pageData}
          rowKey="id"
          pagination={devicePagination.pagination}
          columns={[
            {
              title: t("businessContinuity.deviceCode"),
              dataIndex: "code",
              key: "code",
              width: 110,
            },
            {
              title: t("businessContinuity.deviceName"),
              dataIndex: "name",
              key: "name",
            },
            {
              title: t("businessContinuity.modality"),
              dataIndex: "modality",
              key: "modality",
              width: 80,
              render: (m: string) => <Tag>{m}</Tag>,
            },
            {
              title: t("businessContinuity.model"),
              dataIndex: "model",
              key: "model",
              width: 140,
              render: (m?: string) => m || "-",
            },
            {
              title: t("businessContinuity.room"),
              dataIndex: "room",
              key: "room",
              width: 120,
              render: (r?: string) => r || "-",
            },
            {
              title: t("businessContinuity.status"),
              dataIndex: "status",
              key: "status",
              width: 100,
              render: (s: string) => {
                const m = DEV_STATUS[s] || { color: "default", label: s };
                return <Tag color={m.color}>{m.label}</Tag>;
              },
            },
            {
              title: t("businessContinuity.lastMaintenance"),
              dataIndex: "lastMaintenanceAt",
              key: "lm",
              width: 150,
              render: (v?: string) =>
                v ? new Date(v).toLocaleDateString("zh-CN") : "-",
            },
          ]}
        />
      </Card>

      <Card
        title={
          <Space size="small">
            <Activity size={16} />
            {t("businessContinuity.syncQueue")} ({queue.length})
          </Space>
        }
      >
        <DataTable
          scroll={{ x: "max-content" }}
          dataSource={queuePagination.pageData}
          rowKey="id"
          pagination={queuePagination.pagination}
          columns={[
            {
              title: t("businessContinuity.queueId"),
              dataIndex: "id",
              key: "id",
              width: 100,
            },
            {
              title: t("businessContinuity.type"),
              dataIndex: "type",
              key: "t",
              width: 90,
              render: (v: string) => {
                const m = TYPE_MAP[v] || { color: "default", label: v };
                return <Tag color={m.color}>{m.label}</Tag>;
              },
            },
            {
              title: t("businessContinuity.operation"),
              dataIndex: "operation",
              key: "o",
              width: 80,
              render: (o: string) => {
                const m = OP_MAP[o] || { color: "default", label: o };
                return <Tag color={m.color}>{m.label}</Tag>;
              },
            },
            {
              title: t("businessContinuity.payload"),
              dataIndex: "payload",
              key: "p",
              width: 180,
            },
            {
              title: t("businessContinuity.priority"),
              dataIndex: "priority",
              key: "pr",
              width: 80,
              render: (p: string) => {
                const m = PRI_MAP[p] || { color: "default", n: 3 };
                return <Tag color={m.color}>{p.toUpperCase()}</Tag>;
              },
            },
            {
              title: t("businessContinuity.retry"),
              dataIndex: "attempts",
              key: "a",
              width: 80,
              render: (n: number, r: SyncQueueItem) =>
                `${n} / ${r.maxAttempts}`,
            },
            {
              title: t("businessContinuity.status"),
              dataIndex: "status",
              key: "s",
              width: 100,
              render: (s: string) => {
                const m = QSTATUS[s] || { color: "default", label: s };
                return <Tag color={m.color}>{m.label}</Tag>;
              },
            },
            {
              title: t("businessContinuity.created"),
              dataIndex: "createdAt",
              key: "c",
              width: 160,
              render: (v: string) => new Date(v).toLocaleString("zh-CN"),
            },
            {
              title: t("businessContinuity.size"),
              dataIndex: "bytes",
              key: "b",
              width: 90,
              render: (b: number) => `${(b / 1024).toFixed(1)} KB`,
            },
          ]}
        />
      </Card>
    </PageContainer>
  );
}

// @deprecated [v3.0.6.11-103 Wave 10] 重复页面精简合并: 本页已嵌入 DevicePage "设备故障" Tab (src/pages/DevicePage.tsx), 文件保留, 旧路由 /device-fault 已 redirect → /devices。功能未删除, 请勿单独继续扩展本页。
import { Card, Typography, message, Button } from "antd";
// G005 放射科RIS系统 - 设备故障登记页面（故障报修→维修→验收闭环管理）
import { useState, useEffect, useCallback } from "react";
import {
  AlertTriangle,
  Wrench,
  Activity,
  Search,
  CheckCircle,
  Plus,
  BarChart2,
  PieChart as PieChartIcon,
  TrendingUp,
  Timer,
  User,
  X,
  AlertCircle,
  FileText,
  Zap,
  Gauge,
  Send,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart as RePieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
} from "recharts";
import { deviceMgmtApi, type DeviceFault } from "../services/api/deviceMgmtApi";
import { DataTable } from "../components/common";
import { AppSelectField } from "../components/common/AppSelectField";
import { ChartContainer } from "../components/charts";
import { t } from "../i18n/appI18n";
import { severityColor } from "../theme/statusTokens";

const { Title } = Typography;

// ============================================================
// 样式常量
// ============================================================
const C = {
  primary: "var(--color-primary-800)",
  primaryLight: "var(--color-primary-500)",
  primaryLighter: "var(--color-info-bg)",
  accent: "var(--color-primary-600)",
  white: "var(--bg-card)",
  bg: "var(--bg-deep)",
  border: "var(--border-color)",
  textDark: "#1e293b",
  textMid: "#475569",
  textLight: "#94a3b8",
  success: "#059669",
  successLight: "var(--color-success-bg)",
  warning: "var(--color-warning-600)",
  warningLight: "var(--color-warning-bg)",
  danger: "var(--color-error-600)",
  dangerLight: "var(--color-error-bg)",
  info: "#0284c7",
  infoLight: "var(--color-info-bg)",
};

const STATUS_COLORS: Record<string, string> = {
  待处理: severityColor("warning"),
  已受理: severityColor("info"),
  维修中: severityColor("info"),
  待验收: severityColor("info"),
  已完成: severityColor("success"),
  已取消: severityColor("neutral"),
};

const PRIORITY_COLORS: Record<string, string> = {
  紧急: severityColor("critical"),
  高: severityColor("high"),
  中: severityColor("warning"),
  低: severityColor("neutral"),
};

// [v3.0.6.26-1] 状态/优先级/故障类型展示映射: 数据键保持中文, 渲染时再 t() 求值
const FAULT_STATUS_I18N: Record<string, string> = {
  待处理: "deviceFault.statusPending",
  已受理: "secondaryH.deviceFault.statusAccepted",
  维修中: "deviceFault.statusRepairing",
  待验收: "deviceFault.statusAccepting",
  已完成: "deviceFault.statusCompleted",
  已取消: "secondaryH.deviceFault.statusCancelled",
};
const FAULT_PRIORITY_I18N: Record<string, string> = {
  紧急: "deviceFault.priorityUrgent",
  高: "deviceFault.priorityHigh",
  中: "deviceFault.priorityMedium",
  低: "deviceFault.priorityLow",
};
const FAULT_TYPE_I18N: Record<string, string> = {
  硬件故障: "secondaryH.deviceFault.typeHardware",
  软件故障: "secondaryH.deviceFault.typeSoftware",
  机械故障: "secondaryH.deviceFault.typeMechanical",
  电气故障: "secondaryH.deviceFault.typeElectrical",
  系统故障: "secondaryH.deviceFault.typeSystem",
  设备故障: "secondaryH.deviceFault.typeDevice",
};
const FAULT_MONTH_I18N: Record<string, string> = {
  "1月": "secondaryG.common.monthJan",
  "2月": "secondaryG.common.monthFeb",
  "3月": "secondaryG.common.monthMar",
  "4月": "secondaryG.common.monthApr",
  "5月": "secondaryG.common.monthMay",
  "6月": "secondaryG.common.monthJun",
};
const faultStatusLabel = (v: string): string =>
  FAULT_STATUS_I18N[v] ? t(FAULT_STATUS_I18N[v]) : v;
const faultPriorityLabel = (v: string): string =>
  FAULT_PRIORITY_I18N[v] ? t(FAULT_PRIORITY_I18N[v]) : v;
const faultTypeLabel = (v: string): string =>
  FAULT_TYPE_I18N[v] ? t(FAULT_TYPE_I18N[v]) : v;
const faultMonthLabel = (v: string): string =>
  FAULT_MONTH_I18N[v] ? t(FAULT_MONTH_I18N[v]) : v;
const withFaultMonthLabel = <T extends { month: string }>(rows: T[]): T[] =>
  rows.map((r) => ({ ...r, month: faultMonthLabel(r.month) }));

// ============================================================
// 模拟数据
// ============================================================

interface FaultRecord {
  id: string;
  deviceId: string;
  deviceName: string;
  faultTime: string;
  reporter: string;
  faultType: string;
  description: string;
  priority: string;
  status: string;
  // [G005 8C] 后端原始状态 (REPORTED/ACCEPTED/ASSIGNED/RESOLVED), 驱动动作显隐
  rawStatus?: string;
  assignEngineer: string | null;
  repairStartTime?: string;
  repairCompleteTime?: string;
  acceptanceTime?: string | null;
  estimatedCost?: number;
  actualCost?: number;
  faultSymptoms?: string;
}

// 故障登记记录
const INITIAL_FAULT_RECORDS: FaultRecord[] = [
  {
    id: "F001",
    deviceId: "DEV-CT-01",
    deviceName: "CT-1（GE Revolution CT）",
    faultTime: "2026-04-28 09:15",
    reporter: "王医生",
    faultType: "硬件故障",
    description: "球管曝光异常，发出错误代码E-1042",
    priority: "紧急",
    status: "维修中",
    assignEngineer: "张工",
    repairStartTime: "2026-04-28 10:30",
    estimatedCost: 85000,
    faultSymptoms: "曝光时球管发出异常声响，控制台显示E-1042错误",
  },
  {
    id: "F002",
    deviceId: "DEV-MR-01",
    deviceName: "MR-1（西门子MAGNETOM Vida）",
    faultTime: "2026-04-27 14:20",
    reporter: "李技师",
    faultType: "软件故障",
    description: "图像重建失败，提示梯度模块通信异常",
    priority: "高",
    status: "待验收",
    assignEngineer: "李工",
    repairStartTime: "2026-04-27 15:00",
    repairCompleteTime: "2026-04-28 11:00",
    acceptanceTime: null,
    estimatedCost: 12000,
    faultSymptoms: "梯度放大器通信超时，图像重建中断",
  },
  {
    id: "F003",
    deviceId: "DEV-DR-01",
    deviceName: "DR-1（飞利浦DigitalDiagnost）",
    faultTime: "2026-04-26 08:30",
    reporter: "张护士",
    faultType: "机械故障",
    description: "探测器面板无法复位，卡片堵塞",
    priority: "中",
    status: "已完成",
    assignEngineer: "王工",
    repairStartTime: "2026-04-26 09:00",
    repairCompleteTime: "2026-04-26 14:30",
    acceptanceTime: "2026-04-26 16:00",
    actualCost: 1800,
    faultSymptoms: "探测器面板卡住，无法完成复位流程",
  },
  {
    id: "F004",
    deviceId: "DEV-DSA-01",
    deviceName: "DSA-1（飞利浦Azurion 7）",
    faultTime: "2026-04-25 16:45",
    reporter: "赵医生",
    faultType: "电气故障",
    description: "C型臂移动时出现异响，位置传感器漂移",
    priority: "高",
    status: "已完成",
    assignEngineer: "赵工",
    repairStartTime: "2026-04-25 18:00",
    repairCompleteTime: "2026-04-27 10:00",
    acceptanceTime: "2026-04-27 14:00",
    actualCost: 35000,
    faultSymptoms: "C型臂驱动马达磨损，位置传感器精度下降",
  },
  {
    id: "F005",
    deviceId: "DEV-CT-02",
    deviceName: "CT-2（西门子SOMATOM Force）",
    faultTime: "2026-04-24 11:00",
    reporter: "钱医生",
    faultType: "硬件故障",
    description: "滑环接触不良，导致图像伪影",
    priority: "高",
    status: "待验收",
    assignEngineer: "张工",
    repairStartTime: "2026-04-24 13:00",
    repairCompleteTime: "2026-04-25 16:00",
    acceptanceTime: null,
    actualCost: 42000,
    faultSymptoms: "图像出现环状伪影，滑环信号传输不稳定",
  },
  {
    id: "F006",
    deviceId: "DEV-MR-02",
    deviceName: "MR-2（飞利浦Ingenia）",
    faultTime: "2026-04-23 09:30",
    reporter: "孙技师",
    faultType: "系统故障",
    description: "液氦压力异常告警，需要补充液氦",
    priority: "中",
    status: "已完成",
    assignEngineer: "李工",
    repairStartTime: "2026-04-23 10:00",
    repairCompleteTime: "2026-04-23 15:00",
    acceptanceTime: "2026-04-23 17:00",
    actualCost: 5500,
    faultSymptoms: "液氦压力低于警戒线，冷头效率下降",
  },
  {
    id: "F007",
    deviceId: "DEV-DR-02",
    deviceName: "DR-2（GE Optima）",
    faultTime: "2026-04-22 13:20",
    reporter: "周护士",
    faultType: "软件故障",
    description: "工作站软件崩溃，无法调取历史图像",
    priority: "低",
    status: "已完成",
    assignEngineer: "王工",
    repairStartTime: "2026-04-22 14:00",
    repairCompleteTime: "2026-04-22 16:30",
    acceptanceTime: "2026-04-22 17:30",
    actualCost: 500,
    faultSymptoms: "工作站程序无响应，需要重启服务",
  },
  {
    id: "F008",
    deviceId: "DEV-MG-01",
    deviceName: "乳腺钼靶（GE Senographe）",
    faultTime: "2026-04-21 10:10",
    reporter: "吴医生",
    faultType: "机械故障",
    description: "压迫器力度传感器失效",
    priority: "中",
    status: "待处理",
    assignEngineer: null,
    estimatedCost: 3000,
    faultSymptoms: "压迫力度无法精确控制，安全联锁失效",
  },
];

// 维修工程师列表
const ENGINEERS = [
  {
    id: "E001",
    name: "张工",
    specialty: "CT/DR",
    phone: "138-0001-1001",
    completedCount: 156,
  },
  {
    id: "E002",
    name: "李工",
    specialty: "MR/DSA",
    phone: "138-0001-1002",
    completedCount: 134,
  },
  {
    id: "E003",
    name: "王工",
    specialty: "DR/X光",
    phone: "138-0001-1003",
    completedCount: 189,
  },
  {
    id: "E004",
    name: "赵工",
    specialty: "DSA/介入",
    phone: "138-0001-1004",
    completedCount: 98,
  },
  {
    id: "E005",
    name: "陈工",
    specialty: "乳腺/胃肠",
    phone: "138-0001-1005",
    completedCount: 76,
  },
];

// 设备列表（用于下拉选择）
const DEVICES = [
  { id: "DEV-CT-01", name: "CT-1（GE Revolution CT）", modality: "CT" },
  { id: "DEV-CT-02", name: "CT-2（西门子SOMATOM Force）", modality: "CT" },
  { id: "DEV-MR-01", name: "MR-1（西门子MAGNETOM Vida）", modality: "MR" },
  { id: "DEV-MR-02", name: "MR-2（飞利浦Ingenia）", modality: "MR" },
  { id: "DEV-DR-01", name: "DR-1（飞利浦DigitalDiagnost）", modality: "DR" },
  { id: "DEV-DR-02", name: "DR-2（GE Optima）", modality: "DR" },
  { id: "DEV-DSA-01", name: "DSA-1（飞利浦Azurion 7）", modality: "DSA" },
  { id: "DEV-MG-01", name: "MG（GE Senographe）", modality: "MG" },
];

// [v3.0.6.11-96 Wave 3A P1] DeviceFault (API) → 主表记录形状映射
// severity: CRITICAL/HIGH/MEDIUM/LOW → 优先级; status 英文态 → 中文展示态
const mapApiFaultToRecord = (f: DeviceFault): FaultRecord => {
  const device = DEVICES.find((d) => d.id === f.deviceId);
  const priority =
    f.severity === "CRITICAL"
      ? "紧急"
      : f.severity === "HIGH"
        ? "高"
        : f.severity === "MEDIUM"
          ? "中"
          : "低";
  const statusMap: Record<string, string> = {
    REPORTED: "待处理",
    OPEN: "待处理",
    PENDING: "待处理",
    ACCEPTED: "已受理",
    ASSIGNED: "维修中",
    IN_PROGRESS: "维修中",
    REPAIRING: "维修中",
    RESOLVED: "已完成",
    CLOSED: "已完成",
    COMPLETED: "已完成",
    CANCELLED: "已取消",
  };
  const status = statusMap[f.status] || f.status || "待处理";
  return {
    id: f.id,
    deviceId: f.deviceId,
    deviceName: device?.name || f.deviceId,
    faultTime: f.createdAt
      ? new Date(f.createdAt).toLocaleString("zh-CN")
      : "-",
    reporter: f.reportedBy || "-",
    faultType: "设备故障",
    description: f.description || "-",
    priority,
    status,
    rawStatus: f.status,
    assignEngineer: f.assignee || null,
    faultSymptoms: f.description || "",
  };
};

// 故障类型统计
const FAULT_TYPE_STATS = [
  { name: "硬件故障", value: 35, color: C.danger },
  { name: "软件故障", value: 25, color: C.info },
  { name: "机械故障", value: 20, color: C.warning },
  { name: "电气故障", value: 12, color: C.primary },
  { name: "系统故障", value: 8, color: C.success },
];

// 月度故障趋势
const MONTHLY_FAULT_TREND = [
  { month: "1月", faults: 8, repairs: 7, avgRepairHours: 18.5 },
  { month: "2月", faults: 6, repairs: 6, avgRepairHours: 15.2 },
  { month: "3月", faults: 10, repairs: 9, avgRepairHours: 22.3 },
  { month: "4月", faults: 12, repairs: 11, avgRepairHours: 19.8 },
  { month: "5月", faults: 7, repairs: 8, avgRepairHours: 16.5 },
  { month: "6月", faults: 5, repairs: 5, avgRepairHours: 14.0 },
];

// 各设备故障次数
const DEVICE_FAULT_COUNT = [
  { deviceName: "CT-1", faultCount: 8, avgDowntime: 24, cost: 125000 },
  { deviceName: "MR-1", faultCount: 5, avgDowntime: 36, cost: 85000 },
  { deviceName: "DR-1", faultCount: 6, avgDowntime: 8, cost: 18000 },
  { deviceName: "DSA-1", faultCount: 4, avgDowntime: 48, cost: 156000 },
  { deviceName: "CT-2", faultCount: 3, avgDowntime: 20, cost: 68000 },
  { deviceName: "MR-2", faultCount: 2, avgDowntime: 12, cost: 22000 },
  { deviceName: "DR-2", faultCount: 3, avgDowntime: 4, cost: 8500 },
  { deviceName: "MG", faultCount: 2, avgDowntime: 6, cost: 12000 },
];

// 维修费用统计
const REPAIR_COST_STATS = [
  { month: "1月", parts: 45000, labor: 12000, total: 57000 },
  { month: "2月", parts: 32000, labor: 8000, total: 40000 },
  { month: "3月", parts: 68000, labor: 18000, total: 86000 },
  { month: "4月", parts: 78000, labor: 22000, total: 100000 },
  { month: "5月", parts: 38000, labor: 10000, total: 48000 },
  { month: "6月", parts: 25000, labor: 7000, total: 32000 },
];

// ============================================================
// 子组件
// ============================================================

/** 标签页按钮 */
function TabBtn({
  label,
  active,
  onClick,
  icon,
  count,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  count?: number;
}) {
  return (
    <button
      onClick={onClick}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 6,
        padding: "8px 18px",
        borderRadius: 8,
        border: "none",
        cursor: "pointer",
        fontSize: 12,
        fontWeight: active ? 700 : 500,
        background: active ? C.primary : "transparent",
        color: active ? "#fff" : C.textMid,
        transition: "all 0.2s",
        boxShadow: active ? "0 2px 8px rgba(30,64,175,0.3)" : "none",
      }}
    >
      {icon}
      {label}
      {count !== undefined && (
        <span
          style={{
            background: active ? "rgba(255,255,255,0.25)" : C.primary,
            color: active ? "#fff" : C.primary,
            padding: "1px 6px",
            borderRadius: 10,
            fontSize: 12,
            fontWeight: 700,
          }}
        >
          {count}
        </span>
      )}
    </button>
  );
}

/** 统计卡片 */
function StatCard({
  label,
  value,
  icon,
  color,
  subtitle,
  trend,
}: {
  label: string;
  value: string | number;
  icon: React.ReactNode;
  color: string;
  subtitle?: string;
  trend?: "up" | "down" | "stable";
}) {
  return (
    <Card
      bordered={false}
      style={{
        background: C.white,
        borderRadius: 12,
        padding: "16px 18px",
        border: `1px solid ${C.border}`,
        boxShadow: "0 1px 4px rgba(30,64,175,0.06)",
        display: "flex",
        alignItems: "center",
        gap: 14,
      }}
      styles={{ body: { padding: 0 } }}
    >
      <div
        style={{
          width: 42,
          height: 42,
          borderRadius: 10,
          background: `${color}15`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color,
          flexShrink: 0,
        }}
      >
        {icon}
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ fontSize: 24, fontWeight: 800, color: C.textDark }}>
            {value}
          </span>
          {trend && (
            <TrendingUp
              size={14}
              color={
                trend === "up"
                  ? C.success
                  : trend === "down"
                    ? C.danger
                    : C.textLight
              }
              style={{
                transform: trend === "down" ? "rotate(180deg)" : "none",
              }}
            />
          )}
        </div>
        <div style={{ fontSize: 12, color: C.textLight }}>{label}</div>
        {subtitle && (
          <div style={{ fontSize: 12, color: C.textLight, marginTop: 1 }}>
            {subtitle}
          </div>
        )}
      </div>
    </Card>
  );
}

/** 状态徽章 */
function StatusBadge({ status }: { status: string }) {
  const color = STATUS_COLORS[status] || "#94a3b8";
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "var(--space-1, 4px)",
        padding: "3px 10px",
        borderRadius: 20,
        fontSize: 12,
        fontWeight: 700,
        background: `${color}15`,
        color,
      }}
    >
      <span
        style={{ width: 6, height: 6, borderRadius: "50%", background: color }}
      />
      {faultStatusLabel(status)}
    </span>
  );
}

/** 优先级徽章 */
function PriorityBadge({ priority }: { priority: string }) {
  const color = PRIORITY_COLORS[priority] || C.textLight;
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 3,
        padding: "2px 8px",
        borderRadius: 6,
        fontSize: 12,
        fontWeight: 700,
        background: `${color}15`,
        color,
      }}
    >
      {priority === "紧急" && <Zap size={10} />}
      {faultPriorityLabel(priority)}
    </span>
  );
}

/** 进度条 */
function ProgressBar({
  value,
  max = 100,
  color,
}: {
  value: number;
  max?: number;
  color?: string;
}) {
  const pct = Math.min(100, Math.max(0, Math.round((value / max) * 100)));
  const barColor =
    color || (pct > 90 ? C.danger : pct > 70 ? C.warning : C.success);
  return (
    <div
      style={{
        height: 6,
        background: C.border,
        borderRadius: 3,
        overflow: "hidden",
      }}
    >
      <div
        style={{
          height: "100%",
          width: `${pct}%`,
          background: barColor,
          borderRadius: 3,
          transition: "width 0.4s ease",
        }}
      />
    </div>
  );
}

/** 空状态 */
function EmptyState({
  icon,
  message,
}: {
  icon: React.ReactNode;
  message: string;
}) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "48px 24px",
        color: C.textLight,
      }}
    >
      <div style={{ marginBottom: "var(--space-3, 12px)", opacity: 0.5 }}>
        {icon}
      </div>
      <div style={{ fontSize: 14 }}>{message}</div>
    </div>
  );
}

// ============================================================
// 主组件
// ============================================================
export default function DeviceFaultPage() {
  const [activeTab, setActiveTab] = useState<"list" | "progress" | "stats">(
    "list",
  );
  const [faultRecords, setFaultRecords] = useState(INITIAL_FAULT_RECORDS);
  const [searchKeyword, setSearchKeyword] = useState("");
  const [filterStatus, setFilterStatus] = useState("全部");
  const [filterPriority, setFilterPriority] = useState("全部");
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState<
    (typeof INITIAL_FAULT_RECORDS)[0] | null
  >(null);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [, setApiFaults] = useState<DeviceFault[]>([]);
  // [v3.0.6.11-96 Wave 3A P1] 主表数据源: apiFaults 优先; 空/失败回退 INITIAL_FAULT_RECORDS
  const [usingFallback, setUsingFallback] = useState(true);

  const loadFaults = useCallback(async () => {
    try {
      const res = await deviceMgmtApi.listDeviceFaults();
      const raw = res.data as unknown;
      const items: DeviceFault[] = Array.isArray(raw)
        ? (raw as DeviceFault[])
        : (((raw as { items?: DeviceFault[] } | null)?.items ??
            []) as DeviceFault[]);
      if (res.success && items.length > 0) {
        setApiFaults(items);
        setFaultRecords(items.map(mapApiFaultToRecord));
        setUsingFallback(false);
      } else {
        setApiFaults([]);
        setUsingFallback(true);
      }
    } catch (err) {
      console.error("[F04]", err);
      setApiFaults([]);
      setUsingFallback(true);
    }
  }, []);

  useEffect(() => {
    void loadFaults();
  }, [loadFaults]);

  // 新增故障表单状态
  const [newFault, setNewFault] = useState({
    deviceId: "",
    faultType: "硬件故障",
    description: "",
    priority: "中",
    faultSymptoms: "",
    estimatedCost: "",
  });

  // 过滤后的记录
  const filteredRecords = faultRecords.filter((record) => {
    const matchKeyword =
      !searchKeyword ||
      record.deviceName.toLowerCase().includes(searchKeyword.toLowerCase()) ||
      record.description.toLowerCase().includes(searchKeyword.toLowerCase()) ||
      record.reporter.toLowerCase().includes(searchKeyword.toLowerCase());
    const matchStatus =
      filterStatus === "全部" || record.status === filterStatus;
    const matchPriority =
      filterPriority === "全部" || record.priority === filterPriority;
    return matchKeyword && matchStatus && matchPriority;
  });

  // 统计数据
  const totalFaults = faultRecords.length;
  const pendingCount = faultRecords.filter(
    (r) => r.status === "待处理" || r.status === "维修中",
  ).length;
  const completedCount = faultRecords.filter(
    (r) => r.status === "已完成",
  ).length;
  const totalCost = faultRecords.reduce(
    (sum, r) => sum + (r.actualCost || r.estimatedCost || 0),
    0,
  );

  // 维修进度计算
  const getProgressPercent = (record: (typeof INITIAL_FAULT_RECORDS)[0]) => {
    if (record.status === "已完成") return 100;
    if (record.status === "待处理") return 0;
    if (record.status === "维修中") return 60;
    if (record.status === "待验收") return 90;
    return 30;
  };

  // 新增故障记录
  const [faultSubmitting, setFaultSubmitting] = useState(false);
  const handleAddFault = async () => {
    if (!newFault.deviceId || !newFault.description) return;
    setFaultSubmitting(true);
    try {
      const severity =
        newFault.priority === "紧急"
          ? "CRITICAL"
          : newFault.priority === "高"
            ? "HIGH"
            : newFault.priority === "低"
              ? "LOW"
              : "MEDIUM";
      const res = await deviceMgmtApi.reportDeviceFault({
        deviceId: newFault.deviceId,
        description: [
          newFault.description,
          newFault.faultType,
          newFault.faultSymptoms,
        ]
          .map((v) => String(v).trim())
          .filter(Boolean)
          .join("; "),
        severity,
        reportedBy: "当前用户",
      });
      if (!res.success) {
        throw new Error(res.error?.message ?? t("deviceFault.submitFailed"));
      }
      await loadFaults();
      message.success(t("deviceFault.submitSuccess"));
      setShowAddModal(false);
      setNewFault({
        deviceId: "",
        faultType: "硬件故障",
        description: "",
        priority: "中",
        faultSymptoms: "",
        estimatedCost: "",
      });
    } catch (e) {
      message.error((e as Error)?.message ?? t("deviceFault.submitFailed"));
    } finally {
      setFaultSubmitting(false);
    }
  };

  // [G005 8C] 故障状态机真实操作: PATCH /device-mgmt/faults/:id
  const [faultUpdatingId, setFaultUpdatingId] = useState<string | null>(null);

  const applyFaultAction = async (
    record: FaultRecord,
    patch: {
      status?: "ACCEPTED" | "ASSIGNED" | "RESOLVED";
      assignee?: string;
      note?: string;
    },
  ) => {
    setFaultUpdatingId(record.id);
    try {
      const res = await deviceMgmtApi.updateDeviceFault(record.id, patch);
      if (!res.success) {
        message.error(
          res.error?.message ?? t("stage8c.deviceFault.updateFailed"),
        );
        return;
      }
      message.success(t("stage8c.deviceFault.updateSuccess"));
      await loadFaults();
    } catch (e) {
      message.error(
        (e as Error)?.message ?? t("stage8c.deviceFault.updateFailed"),
      );
    } finally {
      setFaultUpdatingId(null);
    }
  };

  // 验收 (受理故障上报) REPORTED -> ACCEPTED
  const handleAccept = (id: string) => {
    const record = faultRecords.find((r) => r.id === id);
    if (record) void applyFaultAction(record, { status: "ACCEPTED" });
  };

  // 分配工程师 ACCEPTED -> ASSIGNED
  const handleAssign = (id: string, engineer: string) => {
    const record = faultRecords.find((r) => r.id === id);
    if (record)
      void applyFaultAction(record, { status: "ASSIGNED", assignee: engineer });
  };

  // 完成维修 ASSIGNED -> RESOLVED
  const handleResolve = (id: string) => {
    const record = faultRecords.find((r) => r.id === id);
    if (record) void applyFaultAction(record, { status: "RESOLVED" });
  };

  const nextFaultAction = (
    record: FaultRecord,
  ): "accept" | "assign" | "resolve" | null => {
    if (record.rawStatus === "REPORTED") return "accept";
    if (record.rawStatus === "ACCEPTED") return "assign";
    if (record.rawStatus === "ASSIGNED") return "resolve";
    if (record.rawStatus === "RESOLVED") return null;
    if (record.status === "待处理") return "accept";
    if (record.status === "维修中") return "resolve";
    if (record.status === "待验收") return "resolve";
    return null;
  };

  // 打开详情
  const handleOpenDetail = (record: (typeof INITIAL_FAULT_RECORDS)[0]) => {
    setSelectedRecord(record);
    setShowDetailModal(true);
  };

  return (
    <div style={{ background: C.bg, padding: "20px 24px" }}>
      {/* 页面标题 */}
      <div style={{ marginBottom: "var(--space-6, 24px)" }}>
        <Title
          level={4}
          style={{ margin: 0, display: "flex", alignItems: "center", gap: 10 }}
        >
          <AlertTriangle size={24} color={C.primary} />
          {t("deviceFault.title")}
          {/* [v3.0.6.11-96 Wave 3A P1] 数据源徽标: 接口回退时提示演示数据 */}
          {usingFallback ? (
            <span
              style={{
                marginLeft: "var(--space-1, 4px)",
                padding: "2px 8px",
                borderRadius: 10,
                fontSize: 12,
                fontWeight: 600,
                background: "#fef3c7",
                color: "#b45309",
                border: "1px solid #fde68a",
              }}
            >
              {t("deviceFault.fallbackBadge")}
            </span>
          ) : (
            <span
              style={{
                marginLeft: "var(--space-1, 4px)",
                padding: "2px 8px",
                borderRadius: 10,
                fontSize: 12,
                fontWeight: 600,
                background: "#d1fae5",
                color: "#047857",
                border: "1px solid #a7f3d0",
              }}
            >
              {t("deviceFault.liveBadge")}
            </span>
          )}
        </Title>
        <p style={{ fontSize: 12, color: C.textMid, margin: "4px 0 0 34px" }}>
          {t("deviceFault.subtitle")}
        </p>
      </div>

      {/* 统计卡片 */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
          gap: "var(--space-4, 16px)",
          marginBottom: "var(--space-6, 24px)",
        }}
      >
        <StatCard
          label={t("deviceFault.statTotal")}
          value={totalFaults}
          icon={<AlertTriangle size={20} />}
          color={C.danger}
          trend="stable"
          subtitle={t("deviceFault.statTotalSub")}
        />
        <StatCard
          label={t("deviceFault.statPending")}
          value={pendingCount}
          icon={<Wrench size={20} />}
          color={C.warning}
          trend="down"
          subtitle={t("deviceFault.statPendingSub")}
        />
        <StatCard
          label={t("deviceFault.statCompleted")}
          value={completedCount}
          icon={<CheckCircle size={20} />}
          color={C.success}
          trend="up"
          subtitle={t("deviceFault.statCompletedSub")}
        />
        <StatCard
          label={t("deviceFault.statCost")}
          value={totalCost.toLocaleString()}
          icon={<Activity size={20} />}
          color={C.primary}
          subtitle={t("deviceFault.statCostSub")}
        />
      </div>

      {/* 标签页 */}
      <Card
        bordered={false}
        style={{
          display: "flex",
          gap: "var(--space-1, 4px)",
          marginBottom: "var(--space-5, 20px)",
          background: C.white,
          padding: "6px 8px",
          borderRadius: 12,
          border: `1px solid ${C.border}`,
        }}
        styles={{ body: { padding: 0 } }}
      >
        <TabBtn
          label={t("deviceFault.tabList")}
          active={activeTab === "list"}
          onClick={() => setActiveTab("list")}
          icon={<AlertCircle size={16} />}
          count={faultRecords.length}
        />
        <TabBtn
          label={t("deviceFault.tabProgress")}
          active={activeTab === "progress"}
          onClick={() => setActiveTab("progress")}
          icon={<Timer size={16} />}
        />
        <TabBtn
          label={t("deviceFault.tabStats")}
          active={activeTab === "stats"}
          onClick={() => setActiveTab("stats")}
          icon={<BarChart2 size={16} />}
        />
      </Card>

      {/* ==================== 故障登记列表 ==================== */}
      {activeTab === "list" && (
        <Card
          bordered={false}
          style={{
            background: C.white,
            borderRadius: 12,
            border: `1px solid ${C.border}`,
            overflow: "hidden",
          }}
          styles={{ body: { padding: 0 } }}
        >
          {/* 工具栏 */}
          <div
            style={{
              padding: "16px 20px",
              borderBottom: `1px solid ${C.border}`,
              display: "flex",
              gap: "var(--space-3, 12px)",
              alignItems: "center",
              flexWrap: "wrap",
            }}
          >
            <div style={{ position: "relative", flex: "1 1 240px" }}>
              <Search
                size={16}
                style={{
                  position: "absolute",
                  left: 10,
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: C.textLight,
                }}
              />
              <input
                type="text"
                placeholder={t("deviceFault.searchPlaceholder")}
                value={searchKeyword}
                onChange={(e) => setSearchKeyword(e.target.value)}
                style={{
                  width: "100%",
                  padding: "8px 12px 8px 34px",
                  borderRadius: 8,
                  border: `1px solid ${C.border}`,
                  fontSize: 12,
                  boxSizing: "border-box",
                }}
              />
            </div>
            <AppSelectField
              value={filterStatus}
              onChange={(v) => setFilterStatus(String(v ?? ""))}
              options={[
                { value: "全部", label: t("deviceFault.filterStatusAll") },
                { value: "待处理", label: t("deviceFault.statusPending") },
                { value: "维修中", label: t("deviceFault.statusRepairing") },
                { value: "待验收", label: t("deviceFault.statusAccepting") },
                { value: "已完成", label: t("deviceFault.statusCompleted") },
              ]}
              style={{
                padding: "8px 12px",
                borderRadius: 8,
                border: `1px solid ${C.border}`,
                fontSize: 12,
                color: C.textMid,
                cursor: "pointer",
                background: C.white,
              }}
            />
            <AppSelectField
              value={filterPriority}
              onChange={(v) => setFilterPriority(String(v ?? ""))}
              options={[
                { value: "全部", label: t("deviceFault.filterPriorityAll") },
                { value: "紧急", label: t("deviceFault.priorityUrgent") },
                { value: "高", label: t("deviceFault.priorityHigh") },
                { value: "中", label: t("deviceFault.priorityMedium") },
                { value: "低", label: t("deviceFault.priorityLow") },
              ]}
              style={{
                padding: "8px 12px",
                borderRadius: 8,
                border: `1px solid ${C.border}`,
                fontSize: 12,
                color: C.textMid,
                cursor: "pointer",
                background: C.white,
              }}
            />
            <button
              onClick={() => setShowAddModal(true)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                padding: "8px 16px",
                borderRadius: 8,
                border: "none",
                background: C.primary,
                color: "#fff",
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              <Plus size={16} />
              {t("deviceFault.addFault")}
            </button>
          </div>

          {/* 表格 */}
          {filteredRecords.length === 0 ? (
            <EmptyState
              icon={<AlertTriangle size={48} />}
              message={t("deviceFault.emptyFaults")}
            />
          ) : (
            <DataTable
              rowKey="id"
              dataSource={filteredRecords}
              showPagination={false}
              columns={[
                {
                  title: t("deviceFault.thDevice"),
                  key: "deviceName",
                  render: (_: unknown, record: FaultRecord) => (
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        color: C.textDark,
                      }}
                    >
                      {record.deviceName.split("（")[0]}
                    </span>
                  ),
                },
                {
                  title: t("deviceFault.thFaultTime"),
                  dataIndex: "faultTime",
                  key: "faultTime",
                  render: (v: string) => (
                    <span style={{ fontSize: 12, color: C.textMid }}>{v}</span>
                  ),
                },
                {
                  title: t("deviceFault.thFaultType"),
                  dataIndex: "faultType",
                  key: "faultType",
                  render: (v: string) => (
                    <span style={{ fontSize: 12, color: C.textMid }}>
                      {faultTypeLabel(v)}
                    </span>
                  ),
                },
                {
                  title: t("deviceFault.thDescription"),
                  dataIndex: "description",
                  key: "description",
                  render: (v: string) => (
                    <span
                      style={{
                        fontSize: 12,
                        color: C.textMid,
                        display: "inline-block",
                        maxWidth: 200,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                        verticalAlign: "bottom",
                      }}
                    >
                      {v}
                    </span>
                  ),
                },
                {
                  title: t("deviceFault.thPriority"),
                  dataIndex: "priority",
                  key: "priority",
                  render: (_: unknown, record: FaultRecord) => (
                    <PriorityBadge priority={record.priority} />
                  ),
                },
                {
                  title: t("deviceFault.thStatus"),
                  dataIndex: "status",
                  key: "status",
                  render: (_: unknown, record: FaultRecord) => (
                    <StatusBadge status={record.status} />
                  ),
                },
                {
                  title: t("deviceFault.thEngineer"),
                  key: "assignEngineer",
                  render: (_: unknown, record: FaultRecord) => (
                    <span style={{ fontSize: 12, color: C.textMid }}>
                      {record.assignEngineer || "-"}
                    </span>
                  ),
                },
                {
                  title: t("deviceFault.thActions"),
                  key: "actions",
                  render: (_: unknown, record: FaultRecord) => (
                    <div
                      style={{ display: "flex", gap: "var(--space-2, 8px)" }}
                    >
                      <button
                        onClick={() => handleOpenDetail(record)}
                        style={{
                          padding: "4px 10px",
                          borderRadius: 6,
                          border: `1px solid ${C.border}`,
                          background: C.white,
                          fontSize: 12,
                          color: C.textMid,
                          cursor: "pointer",
                        }}
                      >
                        {t("deviceFault.detail")}
                      </button>
                      {nextFaultAction(record) === "accept" && (
                        <Button
                          size="small"
                          type="primary"
                          loading={faultUpdatingId === record.id}
                          onClick={() => handleAccept(record.id)}
                          style={{
                            background: C.success,
                            borderColor: C.success,
                          }}
                        >
                          {t("deviceFault.accept")}
                        </Button>
                      )}
                      {nextFaultAction(record) === "assign" && (
                        <AppSelectField
                          value={null}
                          onChange={(v) =>
                            handleAssign(record.id, String(v ?? ""))
                          }
                          placeholder={t("stage8c.deviceFault.assign")}
                          style={{ width: 150 }}
                          options={ENGINEERS.map((eng) => ({
                            value: eng.name,
                            label: eng.name,
                          }))}
                        />
                      )}
                      {nextFaultAction(record) === "resolve" && (
                        <Button
                          size="small"
                          loading={faultUpdatingId === record.id}
                          onClick={() => handleResolve(record.id)}
                        >
                          {t("stage8c.deviceFault.resolve")}
                        </Button>
                      )}
                    </div>
                  ),
                },
              ]}
            />
          )}
        </Card>
      )}

      {/* ==================== 维修进度跟踪 ==================== */}
      {activeTab === "progress" && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "var(--space-5, 20px)",
          }}
        >
          {/* 进度列表 */}
          <Card
            bordered={false}
            style={{
              background: C.white,
              borderRadius: 12,
              border: `1px solid ${C.border}`,
              padding: "var(--space-5, 20px)",
            }}
            styles={{ body: { padding: 0 } }}
          >
            <h3
              style={{
                fontSize: 16,
                fontWeight: 600,
                color: C.textDark,
                margin: "0 0 16px 0",
                display: "flex",
                alignItems: "center",
                gap: "var(--space-2, 8px)",
              }}
            >
              <Timer size={18} color={C.primary} />
              {t("deviceFault.progressTitle")}
            </h3>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "var(--space-4, 16px)",
              }}
            >
              {faultRecords
                .filter((r) => r.status !== "已完成" && r.status !== "已取消")
                .map((record) => (
                  <div
                    key={record.id}
                    style={{
                      border: `1px solid ${C.border}`,
                      borderRadius: 10,
                      padding: 14,
                      background: "var(--bg-card)",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        marginBottom: 10,
                      }}
                    >
                      <div>
                        <div
                          style={{
                            fontSize: 12,
                            fontWeight: 700,
                            color: C.textDark,
                          }}
                        >
                          {record.deviceName.split("（")[0]}
                        </div>
                        <div
                          style={{
                            fontSize: 12,
                            color: C.textLight,
                            marginTop: 2,
                          }}
                        >
                          {record.faultTime}
                        </div>
                      </div>
                      <StatusBadge status={record.status} />
                    </div>
                    <div
                      style={{
                        fontSize: 12,
                        color: C.textMid,
                        marginBottom: 10,
                        lineHeight: 1.5,
                      }}
                    >
                      {record.description}
                    </div>
                    {/* 进度条 */}
                    <div style={{ marginBottom: "var(--space-2, 8px)" }}>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          marginBottom: "var(--space-1, 4px)",
                        }}
                      >
                        <span style={{ fontSize: 12, color: C.textMid }}>
                          {t("deviceFault.progress")}
                        </span>
                        <span
                          style={{
                            fontSize: 12,
                            fontWeight: 700,
                            color: C.primary,
                          }}
                        >
                          {getProgressPercent(record)}%
                        </span>
                      </div>
                      <ProgressBar
                        value={getProgressPercent(record)}
                        color={C.primary}
                      />
                    </div>
                    {/* 工程师选择: 仅在 ACCEPTED (待指派) 状态显示 */}
                    {nextFaultAction(record) === "assign" && (
                      <div style={{ display: "flex", gap: 6, marginTop: 10 }}>
                        <AppSelectField
                          onChange={(v) =>
                            handleAssign(record.id, String(v ?? ""))
                          }
                          placeholder={t(
                            "stage8c.deviceFault.assignPlaceholder",
                          )}
                          style={{
                            flex: 1,
                            padding: "6px 8px",
                            borderRadius: 6,
                            border: `1px solid ${C.border}`,
                            fontSize: 12,
                            color: C.textMid,
                            background: C.white,
                          }}
                          options={ENGINEERS.map((eng) => ({
                            value: eng.name,
                            label: eng.name,
                          }))}
                        />
                      </div>
                    )}
                    {nextFaultAction(record) === "accept" && (
                      <Button
                        size="small"
                        type="primary"
                        loading={faultUpdatingId === record.id}
                        onClick={() => handleAccept(record.id)}
                        style={{
                          marginTop: 10,
                          background: C.success,
                          borderColor: C.success,
                        }}
                      >
                        {t("deviceFault.accept")}
                      </Button>
                    )}
                    {nextFaultAction(record) === "resolve" && (
                      <Button
                        size="small"
                        loading={faultUpdatingId === record.id}
                        onClick={() => handleResolve(record.id)}
                        style={{ marginTop: 10 }}
                      >
                        {t("stage8c.deviceFault.resolve")}
                      </Button>
                    )}
                    {record.assignEngineer && (
                      <div
                        style={{
                          fontSize: 12,
                          color: C.textMid,
                          marginTop: 6,
                          display: "flex",
                          alignItems: "center",
                          gap: "var(--space-1, 4px)",
                        }}
                      >
                        <User size={11} />
                        <span>
                          {t("deviceFault.responsibleEngineer")}
                          <b>{record.assignEngineer}</b>
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              {faultRecords.filter(
                (r) => r.status !== "已完成" && r.status !== "已取消",
              ).length === 0 && (
                <EmptyState
                  icon={<CheckCircle size={40} />}
                  message={t("deviceFault.emptyProgress")}
                />
              )}
            </div>
          </Card>

          {/* 工程师工作状态 */}
          <Card
            bordered={false}
            style={{
              background: C.white,
              borderRadius: 12,
              border: `1px solid ${C.border}`,
              padding: "var(--space-5, 20px)",
            }}
            styles={{ body: { padding: 0 } }}
          >
            <h3
              style={{
                fontSize: 16,
                fontWeight: 600,
                color: C.textDark,
                margin: "0 0 16px 0",
                display: "flex",
                alignItems: "center",
                gap: "var(--space-2, 8px)",
              }}
            >
              <User size={18} color={C.primary} />
              {t("deviceFault.engineerStatus")}
            </h3>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "var(--space-3, 12px)",
              }}
            >
              {ENGINEERS.map((eng) => {
                const assignedCount = faultRecords.filter(
                  (r) =>
                    r.assignEngineer === eng.name &&
                    (r.status === "维修中" || r.status === "待验收"),
                ).length;
                return (
                  <div
                    key={eng.id}
                    style={{
                      border: `1px solid ${C.border}`,
                      borderRadius: 10,
                      padding: "var(--space-3, 12px)",
                      display: "flex",
                      alignItems: "center",
                      gap: "var(--space-3, 12px)",
                    }}
                  >
                    <div
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: "50%",
                        background: `${C.primary}15`,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: C.primary,
                        fontWeight: 800,
                        fontSize: 14,
                      }}
                    >
                      {eng.name[0]}
                    </div>
                    <div style={{ flex: 1 }}>
                      <div
                        style={{
                          fontSize: 12,
                          fontWeight: 700,
                          color: C.textDark,
                        }}
                      >
                        {eng.name}
                      </div>
                      <div
                        style={{
                          fontSize: 12,
                          color: C.textLight,
                          marginTop: 2,
                        }}
                      >
                        {eng.specialty} · {eng.phone}
                      </div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div
                        style={{
                          fontSize: 18,
                          fontWeight: 800,
                          color: assignedCount > 0 ? C.warning : C.success,
                        }}
                      >
                        {assignedCount}
                      </div>
                      <div style={{ fontSize: 12, color: C.textLight }}>
                        {t("deviceFault.inProgress")}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 快速验收列表 */}
            <div style={{ marginTop: "var(--space-6, 24px)" }}>
              <h4
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  color: C.textDark,
                  margin: "0 0 12px 0",
                }}
              >
                {t("deviceFault.pendingAcceptTitle")}
              </h4>
              {faultRecords
                .filter((r) => nextFaultAction(r) !== null)
                .map((record) => (
                  <div
                    key={record.id}
                    style={{
                      border: `1px solid ${C.border}`,
                      borderRadius: 8,
                      padding: 10,
                      marginBottom: "var(--space-2, 8px)",
                      background: `${C.success}05`,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: "var(--space-2, 8px)",
                      }}
                    >
                      <div>
                        <div
                          style={{
                            fontSize: 12,
                            fontWeight: 600,
                            color: C.textDark,
                          }}
                        >
                          {record.deviceName.split("（")[0]}
                        </div>
                        <div
                          style={{
                            fontSize: 12,
                            color: C.textMid,
                            marginTop: 2,
                          }}
                        >
                          {record.description.substring(0, 30)}...
                        </div>
                      </div>
                      {nextFaultAction(record) === "accept" && (
                        <Button
                          size="small"
                          type="primary"
                          loading={faultUpdatingId === record.id}
                          onClick={() => handleAccept(record.id)}
                          style={{
                            background: C.success,
                            borderColor: C.success,
                            whiteSpace: "nowrap",
                          }}
                        >
                          {t("deviceFault.accept")}
                        </Button>
                      )}
                      {nextFaultAction(record) === "assign" && (
                        <AppSelectField
                          onChange={(v) =>
                            handleAssign(record.id, String(v ?? ""))
                          }
                          placeholder={t("stage8c.deviceFault.assign")}
                          style={{ width: 140 }}
                          options={ENGINEERS.map((eng) => ({
                            value: eng.name,
                            label: eng.name,
                          }))}
                        />
                      )}
                      {nextFaultAction(record) === "resolve" && (
                        <Button
                          size="small"
                          loading={faultUpdatingId === record.id}
                          onClick={() => handleResolve(record.id)}
                          style={{ whiteSpace: "nowrap" }}
                        >
                          {t("stage8c.deviceFault.resolve")}
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              {faultRecords.filter((r) => nextFaultAction(r) !== null)
                .length === 0 && (
                <div
                  style={{
                    fontSize: 12,
                    color: C.textLight,
                    textAlign: "center",
                    padding: "20px 0",
                  }}
                >
                  {t("deviceFault.emptyPendingAccept")}
                </div>
              )}
            </div>
          </Card>
        </div>
      )}

      {/* ==================== 统计分析 ==================== */}
      {activeTab === "stats" && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-5, 20px)",
          }}
        >
          {/* 第一行：故障类型分布 + 月度趋势 */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 2fr",
              gap: "var(--space-5, 20px)",
            }}
          >
            {/* 故障类型饼图 */}
            <Card
              bordered={false}
              style={{
                background: C.white,
                borderRadius: 12,
                border: `1px solid ${C.border}`,
                padding: "var(--space-5, 20px)",
              }}
              styles={{ body: { padding: 0 } }}
            >
              <h3
                style={{
                  fontSize: 16,
                  fontWeight: 600,
                  color: C.textDark,
                  margin: "0 0 16px 0",
                  display: "flex",
                  alignItems: "center",
                  gap: "var(--space-2, 8px)",
                }}
              >
                <PieChartIcon size={18} color={C.primary} />
                {t("deviceFault.faultTypeDistribution")}
              </h3>
              <div style={{ height: 220 }}>
                <ChartContainer
                  height={220}
                  state={FAULT_TYPE_STATS.length === 0 ? "empty" : "ready"}
                  emptyDescription={t("deviceFault.emptyFaultTypes")}
                >
                  <RePieChart>
                    <Pie
                      data={FAULT_TYPE_STATS.map((d) => ({
                        ...d,
                        name: faultTypeLabel(d.name),
                      }))}
                      cx="50%"
                      cy="50%"
                      outerRadius={68}
                      dataKey="value"
                      label={({ name, percent }) =>
                        `${name} ${(percent * 100).toFixed(0)}%`
                      }
                      labelLine={false}
                    >
                      {FAULT_TYPE_STATS.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value: number) =>
                        t("secondaryH.deviceFault.tooltipTimes", {
                          count: value,
                        })
                      }
                    />
                  </RePieChart>
                </ChartContainer>
              </div>
            </Card>

            {/* 月度故障趋势 */}
            <Card
              bordered={false}
              style={{
                background: C.white,
                borderRadius: 12,
                border: `1px solid ${C.border}`,
                padding: "var(--space-5, 20px)",
              }}
              styles={{ body: { padding: 0 } }}
            >
              <h3
                style={{
                  fontSize: 16,
                  fontWeight: 600,
                  color: C.textDark,
                  margin: "0 0 16px 0",
                  display: "flex",
                  alignItems: "center",
                  gap: "var(--space-2, 8px)",
                }}
              >
                <TrendingUp size={18} color={C.primary} />
                {t("deviceFault.monthlyTrend")}
              </h3>
              <div style={{ height: 220 }}>
                <ChartContainer
                  height={220}
                  state={MONTHLY_FAULT_TREND.length === 0 ? "empty" : "ready"}
                  emptyDescription={t("deviceFault.emptyTrend")}
                >
                  <AreaChart data={withFaultMonthLabel(MONTHLY_FAULT_TREND)}>
                    <CartesianGrid strokeDasharray="3 3" stroke={C.border} />
                    <XAxis
                      dataKey="month"
                      tick={{ fontSize: 12, fill: C.textMid }}
                    />
                    <YAxis tick={{ fontSize: 12, fill: C.textMid }} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="faults"
                      stroke={C.danger}
                      fill={C.dangerLight}
                      name={t("deviceFault.seriesFaults")}
                    />
                    <Area
                      type="monotone"
                      dataKey="repairs"
                      stroke={C.success}
                      fill={C.successLight}
                      name={t("deviceFault.seriesRepairs")}
                    />
                  </AreaChart>
                </ChartContainer>
              </div>
            </Card>
          </div>

          {/* 第二行：设备故障排行 + 维修费用统计 */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "var(--space-5, 20px)",
            }}
          >
            {/* 设备故障次数排行 */}
            <Card
              bordered={false}
              style={{
                background: C.white,
                borderRadius: 12,
                border: `1px solid ${C.border}`,
                padding: "var(--space-5, 20px)",
              }}
              styles={{ body: { padding: 0 } }}
            >
              <h3
                style={{
                  fontSize: 16,
                  fontWeight: 600,
                  color: C.textDark,
                  margin: "0 0 16px 0",
                  display: "flex",
                  alignItems: "center",
                  gap: "var(--space-2, 8px)",
                }}
              >
                <Gauge size={18} color={C.primary} />
                {t("deviceFault.deviceRanking")}
              </h3>
              <div style={{ height: 220 }}>
                <ChartContainer
                  height={220}
                  state={DEVICE_FAULT_COUNT.length === 0 ? "empty" : "ready"}
                  emptyDescription={t("deviceFault.emptyRanking")}
                >
                  <BarChart data={DEVICE_FAULT_COUNT} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke={C.border} />
                    <XAxis
                      type="number"
                      tick={{ fontSize: 12, fill: C.textMid }}
                    />
                    <YAxis
                      dataKey="deviceName"
                      type="category"
                      tick={{ fontSize: 12, fill: C.textMid }}
                      width={70}
                    />
                    <Tooltip
                      formatter={(value: number) =>
                        t("secondaryH.deviceFault.tooltipTimes", {
                          count: value,
                        })
                      }
                    />
                    <Bar
                      dataKey="faultCount"
                      fill={C.danger}
                      name={t("deviceFault.seriesFaults")}
                      radius={[0, 4, 4, 0]}
                    />
                  </BarChart>
                </ChartContainer>
              </div>
            </Card>

            {/* 维修费用统计 */}
            <Card
              bordered={false}
              style={{
                background: C.white,
                borderRadius: 12,
                border: `1px solid ${C.border}`,
                padding: "var(--space-5, 20px)",
              }}
              styles={{ body: { padding: 0 } }}
            >
              <h3
                style={{
                  fontSize: 16,
                  fontWeight: 600,
                  color: C.textDark,
                  margin: "0 0 16px 0",
                  display: "flex",
                  alignItems: "center",
                  gap: "var(--space-2, 8px)",
                }}
              >
                <Activity size={18} color={C.primary} />
                {t("deviceFault.costStats")}
              </h3>
              <div style={{ height: 220 }}>
                <ChartContainer
                  height={220}
                  state={REPAIR_COST_STATS.length === 0 ? "empty" : "ready"}
                  emptyDescription={t("deviceFault.emptyCost")}
                >
                  <BarChart data={withFaultMonthLabel(REPAIR_COST_STATS)}>
                    <CartesianGrid strokeDasharray="3 3" stroke={C.border} />
                    <XAxis
                      dataKey="month"
                      tick={{ fontSize: 12, fill: C.textMid }}
                    />
                    <YAxis tick={{ fontSize: 12, fill: C.textMid }} />
                    <Tooltip
                      formatter={(value: number) =>
                        t("secondaryH.deviceFault.tooltipWan", {
                          value: (value / 10000).toFixed(1),
                        })
                      }
                    />
                    <Bar
                      dataKey="parts"
                      stackId="a"
                      fill={C.primary}
                      name={t("deviceFault.seriesParts")}
                    />
                    <Bar
                      dataKey="labor"
                      stackId="a"
                      fill={C.info}
                      name={t("deviceFault.seriesLabor")}
                    />
                  </BarChart>
                </ChartContainer>
              </div>
            </Card>
          </div>

          {/* 关键指标 */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(4, 1fr)",
              gap: "var(--space-4, 16px)",
            }}
          >
            <Card
              bordered={false}
              style={{
                background: C.white,
                borderRadius: 12,
                border: `1px solid ${C.border}`,
                padding: "var(--space-4, 16px)",
                textAlign: "center",
              }}
              styles={{ body: { padding: 0 } }}
            >
              <div style={{ fontSize: 30, fontWeight: 800, color: C.primary }}>
                18.5h
              </div>
              <div
                style={{
                  fontSize: 12,
                  color: C.textMid,
                  marginTop: "var(--space-1, 4px)",
                }}
              >
                {t("deviceFault.avgRepairTime")}
              </div>
            </Card>
            <Card
              bordered={false}
              style={{
                background: C.white,
                borderRadius: 12,
                border: `1px solid ${C.border}`,
                padding: "var(--space-4, 16px)",
                textAlign: "center",
              }}
              styles={{ body: { padding: 0 } }}
            >
              <div style={{ fontSize: 30, fontWeight: 800, color: C.success }}>
                94.2%
              </div>
              <div
                style={{
                  fontSize: 12,
                  color: C.textMid,
                  marginTop: "var(--space-1, 4px)",
                }}
              >
                {t("deviceFault.firstFixRate")}
              </div>
            </Card>
            <Card
              bordered={false}
              style={{
                background: C.white,
                borderRadius: 12,
                border: `1px solid ${C.border}`,
                padding: "var(--space-4, 16px)",
                textAlign: "center",
              }}
              styles={{ body: { padding: 0 } }}
            >
              <div style={{ fontSize: 30, fontWeight: 800, color: C.warning }}>
                {t("secondaryH.deviceFault.monthlyAvgValue", { count: "4.2" })}
              </div>
              <div
                style={{
                  fontSize: 12,
                  color: C.textMid,
                  marginTop: "var(--space-1, 4px)",
                }}
              >
                {t("deviceFault.monthlyAvgFaults")}
              </div>
            </Card>
            <Card
              bordered={false}
              style={{
                background: C.white,
                borderRadius: 12,
                border: `1px solid ${C.border}`,
                padding: "var(--space-4, 16px)",
                textAlign: "center",
              }}
              styles={{ body: { padding: 0 } }}
            >
              <div style={{ fontSize: 30, fontWeight: 800, color: C.danger }}>
                {t("secondaryH.deviceFault.annualCostValue")}
              </div>
              <div
                style={{
                  fontSize: 12,
                  color: C.textMid,
                  marginTop: "var(--space-1, 4px)",
                }}
              >
                {t("deviceFault.annualCost")}
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* ==================== 新增故障弹窗 ==================== */}
      {showAddModal && (
        <div
          role="presentation"
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(0,0,0,0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAddModal(false);
          }}
        >
          <div
            style={{
              background: C.white,
              borderRadius: 16,
              padding: "var(--space-6, 24px)",
              width: 520,
              maxHeight: "80vh",
              overflowY: "auto",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "var(--space-5, 20px)",
              }}
            >
              <h3
                style={{
                  fontSize: 16,
                  fontWeight: 700,
                  color: C.textDark,
                  margin: 0,
                  display: "flex",
                  alignItems: "center",
                  gap: "var(--space-2, 8px)",
                }}
              >
                <AlertTriangle size={18} color={C.danger} />
                {t("deviceFault.addFaultTitle")}
              </h3>
              <button
                aria-label={t("secondaryC.common.close")}
                onClick={() => setShowAddModal(false)}
                style={{
                  border: "none",
                  background: "transparent",
                  cursor: "pointer",
                  padding: "var(--space-1, 4px)",
                }}
              >
                <X size={20} color={C.textLight} />
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div>
                <label
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: C.textMid,
                    display: "block",
                    marginBottom: "var(--space-1, 4px)",
                  }}
                >
                  {t("deviceFault.labelDevice")}
                </label>
                <AppSelectField
                  value={newFault.deviceId}
                  onChange={(v) =>
                    setNewFault({ ...newFault, deviceId: String(v ?? "") })
                  }
                  placeholder={t("deviceFault.selectDevice")}
                  options={DEVICES.map((d) => ({ value: d.id, label: d.name }))}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    borderRadius: 8,
                    border: `1px solid ${C.border}`,
                    fontSize: 12,
                    boxSizing: "border-box",
                  }}
                />
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: "var(--space-3, 12px)",
                }}
              >
                <div>
                  <label
                    style={{
                      fontSize: 12,
                      fontWeight: 600,
                      color: C.textMid,
                      display: "block",
                      marginBottom: "var(--space-1, 4px)",
                    }}
                  >
                    {t("deviceFault.labelFaultType")}
                  </label>
                  <AppSelectField
                    value={newFault.faultType}
                    onChange={(v) =>
                      setNewFault({ ...newFault, faultType: String(v ?? "") })
                    }
                    options={[
                      "硬件故障",
                      "软件故障",
                      "机械故障",
                      "电气故障",
                      "系统故障",
                    ].map((ft) => ({ value: ft, label: faultTypeLabel(ft) }))}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: 8,
                      border: `1px solid ${C.border}`,
                      fontSize: 12,
                      boxSizing: "border-box",
                    }}
                  />
                </div>
                <div>
                  <label
                    style={{
                      fontSize: 12,
                      fontWeight: 600,
                      color: C.textMid,
                      display: "block",
                      marginBottom: "var(--space-1, 4px)",
                    }}
                  >
                    {t("deviceFault.labelPriority")}
                  </label>
                  <AppSelectField
                    value={newFault.priority}
                    onChange={(v) =>
                      setNewFault({ ...newFault, priority: String(v ?? "") })
                    }
                    options={["紧急", "高", "中", "低"].map((p) => ({
                      value: p,
                      label: faultPriorityLabel(p),
                    }))}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: 8,
                      border: `1px solid ${C.border}`,
                      fontSize: 12,
                      boxSizing: "border-box",
                    }}
                  />
                </div>
              </div>
              <div>
                <label
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: C.textMid,
                    display: "block",
                    marginBottom: "var(--space-1, 4px)",
                  }}
                >
                  {t("deviceFault.labelDescription")}
                </label>
                <textarea
                  value={newFault.description}
                  onChange={(e) =>
                    setNewFault({ ...newFault, description: e.target.value })
                  }
                  placeholder={t("deviceFault.descriptionPlaceholder")}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    borderRadius: 8,
                    border: `1px solid ${C.border}`,
                    fontSize: 12,
                    resize: "vertical",
                    minHeight: 80,
                    boxSizing: "border-box",
                  }}
                />
              </div>
              <div>
                <label
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: C.textMid,
                    display: "block",
                    marginBottom: "var(--space-1, 4px)",
                  }}
                >
                  {t("deviceFault.labelSymptoms")}
                </label>
                <input
                  type="text"
                  value={newFault.faultSymptoms}
                  onChange={(e) =>
                    setNewFault({ ...newFault, faultSymptoms: e.target.value })
                  }
                  placeholder={t("deviceFault.symptomsPlaceholder")}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    borderRadius: 8,
                    border: `1px solid ${C.border}`,
                    fontSize: 12,
                    boxSizing: "border-box",
                  }}
                />
              </div>
              <div>
                <label
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: C.textMid,
                    display: "block",
                    marginBottom: "var(--space-1, 4px)",
                  }}
                >
                  {t("deviceFault.labelEstimatedCost")}
                </label>
                <input
                  type="number"
                  value={newFault.estimatedCost}
                  onChange={(e) =>
                    setNewFault({ ...newFault, estimatedCost: e.target.value })
                  }
                  placeholder={t("deviceFault.costPlaceholder")}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    borderRadius: 8,
                    border: `1px solid ${C.border}`,
                    fontSize: 12,
                    boxSizing: "border-box",
                  }}
                />
              </div>
            </div>
            <div
              style={{
                display: "flex",
                gap: 10,
                marginTop: "var(--space-6, 24px)",
                justifyContent: "flex-end",
              }}
            >
              <button
                onClick={() => setShowAddModal(false)}
                style={{
                  padding: "8px 20px",
                  borderRadius: 8,
                  border: `1px solid ${C.border}`,
                  background: C.white,
                  fontSize: 12,
                  color: C.textMid,
                  cursor: "pointer",
                }}
              >
                {t("deviceFault.cancel")}
              </button>
              <button
                onClick={() => void handleAddFault()}
                disabled={faultSubmitting}
                style={{
                  padding: "8px 20px",
                  borderRadius: 8,
                  border: "none",
                  background: C.danger,
                  color: "#fff",
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: faultSubmitting ? "wait" : "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "var(--space-1, 4px)",
                }}
              >
                <Send size={13} />
                {t("deviceFault.submitRepair")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== 详情弹窗 ==================== */}
      {showDetailModal && selectedRecord && (
        <div
          role="presentation"
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(0,0,0,0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowDetailModal(false);
          }}
        >
          <div
            style={{
              background: C.white,
              borderRadius: 16,
              padding: "var(--space-6, 24px)",
              width: 600,
              maxHeight: "80vh",
              overflowY: "auto",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "var(--space-5, 20px)",
              }}
            >
              <h3
                style={{
                  fontSize: 16,
                  fontWeight: 700,
                  color: C.textDark,
                  margin: 0,
                  display: "flex",
                  alignItems: "center",
                  gap: "var(--space-2, 8px)",
                }}
              >
                <FileText size={18} color={C.primary} />
                {t("deviceFault.detailTitle")}
                {selectedRecord.id}
              </h3>
              <button
                aria-label={t("secondaryC.common.close")}
                onClick={() => setShowDetailModal(false)}
                style={{
                  border: "none",
                  background: "transparent",
                  cursor: "pointer",
                  padding: "var(--space-1, 4px)",
                }}
              >
                <X size={20} color={C.textLight} />
              </button>
            </div>
            {/* 基本信息 */}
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
                  padding: 10,
                  borderRadius: 8,
                }}
              >
                <div style={{ fontSize: 12, color: C.textLight }}>
                  {t("deviceFault.detailDevice")}
                </div>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: C.textDark,
                    marginTop: 2,
                  }}
                >
                  {selectedRecord.deviceName}
                </div>
              </div>
              <div
                style={{
                  background: "var(--bg-card)",
                  padding: 10,
                  borderRadius: 8,
                }}
              >
                <div style={{ fontSize: 12, color: C.textLight }}>
                  {t("deviceFault.detailFaultType")}
                </div>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: C.textDark,
                    marginTop: 2,
                  }}
                >
                  {faultTypeLabel(selectedRecord.faultType)}
                </div>
              </div>
              <div
                style={{
                  background: "var(--bg-card)",
                  padding: 10,
                  borderRadius: 8,
                }}
              >
                <div style={{ fontSize: 12, color: C.textLight }}>
                  {t("deviceFault.detailFaultTime")}
                </div>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: C.textDark,
                    marginTop: 2,
                  }}
                >
                  {selectedRecord.faultTime}
                </div>
              </div>
              <div
                style={{
                  background: "var(--bg-card)",
                  padding: 10,
                  borderRadius: 8,
                }}
              >
                <div style={{ fontSize: 12, color: C.textLight }}>
                  {t("deviceFault.detailReporter")}
                </div>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: C.textDark,
                    marginTop: 2,
                  }}
                >
                  {selectedRecord.reporter}
                </div>
              </div>
              <div
                style={{
                  background: "var(--bg-card)",
                  padding: 10,
                  borderRadius: 8,
                }}
              >
                <div style={{ fontSize: 12, color: C.textLight }}>
                  {t("deviceFault.detailPriority")}
                </div>
                <div style={{ marginTop: "var(--space-1, 4px)" }}>
                  <PriorityBadge priority={selectedRecord.priority} />
                </div>
              </div>
              <div
                style={{
                  background: "var(--bg-card)",
                  padding: 10,
                  borderRadius: 8,
                }}
              >
                <div style={{ fontSize: 12, color: C.textLight }}>
                  {t("deviceFault.detailStatus")}
                </div>
                <div style={{ marginTop: "var(--space-1, 4px)" }}>
                  <StatusBadge status={selectedRecord.status} />
                </div>
              </div>
            </div>
            {/* 故障描述 */}
            <div style={{ marginBottom: "var(--space-4, 16px)" }}>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: C.textMid,
                  marginBottom: 6,
                }}
              >
                {t("deviceFault.detailDescription")}
              </div>
              <div
                style={{
                  background: "var(--bg-card)",
                  padding: "var(--space-3, 12px)",
                  borderRadius: 8,
                  fontSize: 12,
                  color: C.textDark,
                  lineHeight: 1.6,
                }}
              >
                {selectedRecord.description}
              </div>
            </div>
            {/* 故障症状 */}
            {selectedRecord.faultSymptoms && (
              <div style={{ marginBottom: "var(--space-4, 16px)" }}>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: C.textMid,
                    marginBottom: 6,
                  }}
                >
                  {t("deviceFault.detailSymptoms")}
                </div>
                <div
                  style={{
                    background: `${C.warning}08`,
                    padding: "var(--space-3, 12px)",
                    borderRadius: 8,
                    fontSize: 12,
                    color: C.textDark,
                    lineHeight: 1.6,
                    borderLeft: `3px solid ${C.warning}`,
                  }}
                >
                  {selectedRecord.faultSymptoms}
                </div>
              </div>
            )}
            {/* 维修进度 */}
            <div style={{ marginBottom: "var(--space-4, 16px)" }}>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: C.textMid,
                  marginBottom: "var(--space-2, 8px)",
                }}
              >
                {t("deviceFault.detailProgress")}
              </div>
              <div style={{ marginBottom: "var(--space-2, 8px)" }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    marginBottom: "var(--space-1, 4px)",
                  }}
                >
                  <span style={{ fontSize: 12, color: C.textMid }}>
                    {t("deviceFault.completion")}
                  </span>
                  <span
                    style={{ fontSize: 12, fontWeight: 800, color: C.primary }}
                  >
                    {getProgressPercent(selectedRecord)}%
                  </span>
                </div>
                <ProgressBar
                  value={getProgressPercent(selectedRecord)}
                  color={C.primary}
                />
              </div>
              {/* 时间线 */}
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "var(--space-2, 8px)",
                  marginTop: "var(--space-3, 12px)",
                }}
              >
                {[
                  {
                    label: t("deviceFault.tlFaultTime"),
                    value: selectedRecord.faultTime,
                    color: C.danger,
                  },
                  {
                    label: t("deviceFault.tlRepairStart"),
                    value: selectedRecord.repairStartTime,
                    color: C.warning,
                  },
                  {
                    label: t("deviceFault.tlRepairComplete"),
                    value: selectedRecord.repairCompleteTime,
                    color: C.success,
                  },
                  {
                    label: t("deviceFault.tlAcceptTime"),
                    value: selectedRecord.acceptanceTime,
                    color: C.primary,
                  },
                ].map(
                  (item) =>
                    item.value && (
                      <div
                        key={item.label}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "var(--space-2, 8px)",
                        }}
                      >
                        <div
                          style={{
                            width: 8,
                            height: 8,
                            borderRadius: "50%",
                            background: item.color,
                            flexShrink: 0,
                          }}
                        />
                        <span
                          style={{
                            fontSize: 12,
                            color: C.textLight,
                            width: 60,
                          }}
                        >
                          {item.label}
                        </span>
                        <span
                          style={{
                            fontSize: 12,
                            color: C.textDark,
                            fontWeight: 600,
                          }}
                        >
                          {item.value}
                        </span>
                      </div>
                    ),
                )}
              </div>
            </div>
            {/* 费用信息 */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "var(--space-3, 12px)",
              }}
            >
              <div
                style={{
                  background: "var(--bg-card)",
                  padding: 10,
                  borderRadius: 8,
                }}
              >
                <div style={{ fontSize: 12, color: C.textLight }}>
                  {t("deviceFault.estimatedCost")}
                </div>
                <div
                  style={{
                    fontSize: 14,
                    fontWeight: 800,
                    color: C.warning,
                    marginTop: 2,
                  }}
                >
                  ¥{(selectedRecord.estimatedCost || 0).toLocaleString()}
                </div>
              </div>
              <div
                style={{
                  background: "var(--bg-card)",
                  padding: 10,
                  borderRadius: 8,
                }}
              >
                <div style={{ fontSize: 12, color: C.textLight }}>
                  {t("deviceFault.actualCost")}
                </div>
                <div
                  style={{
                    fontSize: 14,
                    fontWeight: 800,
                    color: C.success,
                    marginTop: 2,
                  }}
                >
                  {selectedRecord.actualCost
                    ? `¥${selectedRecord.actualCost.toLocaleString()}`
                    : "-"}
                </div>
              </div>
            </div>
            {/* 操作按钮: 按后端状态机显示合法动作 */}
            {nextFaultAction(selectedRecord) !== null && (
              <div
                style={{
                  display: "flex",
                  gap: 10,
                  marginTop: "var(--space-5, 20px)",
                  justifyContent: "flex-end",
                }}
              >
                {nextFaultAction(selectedRecord) === "accept" && (
                  <Button
                    type="primary"
                    loading={faultUpdatingId === selectedRecord.id}
                    onClick={() => {
                      handleAccept(selectedRecord.id);
                      setShowDetailModal(false);
                    }}
                    style={{ background: C.success, borderColor: C.success }}
                  >
                    {t("deviceFault.confirmAccept")}
                  </Button>
                )}
                {nextFaultAction(selectedRecord) === "assign" && (
                  <AppSelectField
                    onChange={(v) => {
                      handleAssign(selectedRecord.id, String(v ?? ""));
                      setShowDetailModal(false);
                    }}
                    placeholder={t("stage8c.deviceFault.assignPlaceholder")}
                    style={{ width: 180 }}
                    options={ENGINEERS.map((eng) => ({
                      value: eng.name,
                      label: eng.name,
                    }))}
                  />
                )}
                {nextFaultAction(selectedRecord) === "resolve" && (
                  <Button
                    loading={faultUpdatingId === selectedRecord.id}
                    onClick={() => {
                      handleResolve(selectedRecord.id);
                      setShowDetailModal(false);
                    }}
                  >
                    {t("stage8c.deviceFault.resolve")}
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

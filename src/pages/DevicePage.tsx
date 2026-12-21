// NOTE: 未解决 - 此文件超过 2000 行（2827行），需要拆分为子组件
// v3.0.4 重构目标：
// 1. 提取页面头部 (title + breadcrumb + actions)
// 2. 提取搜索/筛选栏为独立组件
// 3. 提取列表/表格为独立组件
// 4. 提取对话框/编辑面板为独立组件
// G005 放射科RIS系统 - 设备管理页面 v3.0.4-refactored
import { useState, useEffect, useRef } from "react";
import dayjs from "dayjs";
import {
  Monitor,
  Wrench,
  AlertCircle,
  CheckCircle,
  Clock,
  Activity,
  Settings,
  TrendingUp,
  BarChart2,
  Calendar,
  AlertTriangle,
  Timer,
  Plus,
  X,
  Bell,
  Shield,
  Pause,
  Play,
  Download,
  Settings2,
  DollarSign,
  Power,
  Gauge,
  PieChart as PieChartIcon,
  FileText,
  CalendarDays,
} from "lucide-react";
import {
  BarChart as ChartBar,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  LineChart,
  Line,
  PieChart as RePieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
import { initialModalityDevices, initialExamRooms } from "../data/initialData";
import { deviceApi, deviceMgmtApi } from "../services/api";
import type {
  DeviceFault,
  EquipmentLifecycle,
  MaintenancePlan,
} from "../services/api/deviceMgmtApi";
// [fix] C-ECHO 接入真实后端端点 POST /dicom-dimse/echo (backend/src/dicom-dimse/dicom-dimse.controller.ts)
import { dicomDimseApi } from "../services/api/dicomApi";
import { t } from "../i18n/appI18n";
// [v3.0.6.21-4] 二级页面 UI 文案接入 secondaryC 命名空间
import { ChartContainer } from "../components/charts";
import { VirtualTable } from "../components/common/VirtualTable";
import { DataTable } from "../components/common/DataTable";
import { Select, Tag, message, DatePicker } from "antd";
import { PageHeader } from "../components/common/PageHeader";
import { PageTemplate } from "../components/common/PageTemplate";
import { ActionButton } from "../components/common/ActionButton";
import {
  replayDeviceEvent,
  validateDeviceStatus,
} from "../utils/deviceStateAdapter";
import { seededInt } from "../utils/seededRandom";
import {
  C,
  ModalityBadge,
  PIE_COLORS,
  DeviceFilter,
  DeviceList,
  DeviceDetailPanel,
  MaintenanceHistoryTable,
  MaintenancePlanTable,
  DeviceMgmtDashboard,
} from "./device";
import type { DeviceData } from "./device";
// [W14-UX] 批量设备操作栏 + 撤销
import BatchActionBar from "../components/batch/BatchActionBar";
import { useUndoActions } from "../components/UndoToast";
// [v3.0.6.11-103 Wave 10] 重复页合并: DeviceFaultPage (故障登记/维修进度/统计) 嵌入为 DevicePage 新 Tab, 旧路由 /device-fault redirect → /devices
import DeviceFaultPage from "./DeviceFaultPage";

// ==================== 按钮反馈Hook ====================
const useButtonFeedback = () => {
  const [feedback, setFeedback] = useState<{
    visible: boolean;
    type: "loading" | "success" | "error";
    message: string;
  } | null>(null);

  const showFeedback = (
    type: "loading" | "success" | "error",
    message: string,
  ) => {
    setFeedback({ visible: true, type, message });
    if (type !== "loading") {
      setTimeout(() => setFeedback(null), 3000);
    }
  };

  return { feedback, showFeedback };
};

// AE Title 配置数据 - status 通过 deviceMachine 校验,只接受 machine 可达的状态
const AE_TITLE_CONFIGS = [
  {
    id: "AE001",
    deviceName: "CT-1（GE Revolution CT）",
    aeTitle: "CT_SCANNER_01",
    ip: "192.168.1.101",
    port: 104,
    modality: "CT",
    status: validateDeviceStatus("online") ? "online" : "idle",
    lastCecho: "2026-05-02 08:30:00",
  },
  {
    id: "AE002",
    deviceName: "MR-1（西门子MAGNETOM Vida）",
    aeTitle: "MR_SCANNER_01",
    ip: "192.168.1.102",
    port: 104,
    modality: "MR",
    status: validateDeviceStatus("online") ? "online" : "idle",
    lastCecho: "2026-05-02 08:25:00",
  },
  {
    id: "AE003",
    deviceName: "DR-1（飞利浦DigitalDiagnost）",
    aeTitle: "DR_SCANNER_01",
    ip: "192.168.1.103",
    port: 105,
    modality: "DR",
    status: validateDeviceStatus("online") ? "online" : "idle",
    lastCecho: "2026-05-02 08:20:00",
  },
  {
    id: "AE004",
    deviceName: "DSA-1（飞利浦Azurion 7）",
    aeTitle: "DSA_SCANNER_01",
    ip: "192.168.1.104",
    port: 104,
    modality: "DSA",
    status: replayDeviceEvent("idle", {
      type: "GO_OFFLINE",
      reason: "ae-title-unreachable",
      by: "system",
    }),
    lastCecho: "2026-05-01 16:30:00",
  },
  {
    id: "AE005",
    deviceName: "CT-2（西门子SOMATOM Force）",
    aeTitle: "CT_SCANNER_02",
    ip: "192.168.1.105",
    port: 106,
    modality: "CT",
    status: validateDeviceStatus("online") ? "online" : "idle",
    lastCecho: "2026-05-02 07:45:00",
  },
  {
    id: "AE006",
    deviceName: "MR-2（飞利浦Ingenia）",
    aeTitle: "MR_SCANNER_02",
    ip: "192.168.1.106",
    port: 104,
    modality: "MR",
    status: validateDeviceStatus("online") ? "online" : "idle",
    lastCecho: "2026-05-02 08:10:00",
  },
  {
    id: "AE007",
    deviceName: "DR-2（GE Optima）",
    aeTitle: "DR_SCANNER_02",
    ip: "192.168.1.107",
    port: 105,
    modality: "DR",
    status: validateDeviceStatus("online") ? "online" : "idle",
    lastCecho: "2026-05-02 06:50:00",
  },
  {
    id: "AE008",
    deviceName: "乳腺钼靶（GE Senographe）",
    aeTitle: "MG_SCANNER_01",
    ip: "192.168.1.108",
    port: 104,
    modality: "MG",
    status: replayDeviceEvent("idle", {
      type: "GO_OFFLINE",
      reason: "scheduled-maintenance",
      by: "system",
    }),
    lastCecho: "2026-04-30 10:15:00",
  },
];

// QA/QC 测试计划数据
const QA_TEST_PLANS = [
  {
    id: "QA001",
    deviceName: "CT-1",
    testType: "CT值准确性",
    frequency: "每日",
    lastResult: "pass",
    lastDate: "2026-05-02",
    nextDate: "2026-05-03",
    trend: [95, 96, 94, 97, 98, 96, 97],
    compliance: 96,
  },
  {
    id: "QA002",
    deviceName: "CT-1",
    testType: "层厚精度",
    frequency: "每周",
    lastResult: "pass",
    lastDate: "2026-04-28",
    nextDate: "2026-05-05",
    trend: [92, 93, 95, 94, 96, 95, 97],
    compliance: 94,
  },
  {
    id: "QA003",
    deviceName: "CT-1",
    testType: "空间分辨率",
    frequency: "每月",
    lastResult: "pass",
    lastDate: "2026-04-15",
    nextDate: "2026-05-15",
    trend: [88, 90, 89, 91, 93, 92, 94],
    compliance: 91,
  },
  {
    id: "QA004",
    deviceName: "MR-1",
    testType: "SNR信噪比",
    frequency: "每日",
    lastResult: "pass",
    lastDate: "2026-05-02",
    nextDate: "2026-05-03",
    trend: [90, 91, 89, 92, 93, 91, 94],
    compliance: 92,
  },
  {
    id: "QA005",
    deviceName: "MR-1",
    testType: "均匀性",
    frequency: "每周",
    lastResult: "fail",
    lastDate: "2026-04-30",
    nextDate: "2026-05-03",
    trend: [85, 86, 84, 82, 80, 78, 75],
    compliance: 78,
  },
  {
    id: "QA006",
    deviceName: "DR-1",
    testType: "剂量线性",
    frequency: "每日",
    lastResult: "pass",
    lastDate: "2026-05-02",
    nextDate: "2026-05-03",
    trend: [97, 98, 96, 97, 99, 98, 97],
    compliance: 98,
  },
  {
    id: "QA007",
    deviceName: "DR-1",
    testType: "对比度分辨率",
    frequency: "每月",
    lastResult: "pass",
    lastDate: "2026-04-20",
    nextDate: "2026-05-20",
    trend: [90, 91, 92, 90, 93, 91, 94],
    compliance: 93,
  },
  {
    id: "QA008",
    deviceName: "DSA-1",
    testType: "图像均匀性",
    frequency: "每日",
    lastResult: "pass",
    lastDate: "2026-04-29",
    nextDate: "2026-05-03",
    trend: [88, 86, 87, 85, 86, 84, 83],
    compliance: 85,
  },
];

// 故障代码分类数据
const FAULT_CODES = [
  {
    code: "F001",
    category: "X线系统",
    description: "球管灯丝断路",
    severity: "critical",
    mtbf: 180,
    count: 3,
    devices: ["CT-1", "CT-2"],
  },
  {
    code: "F002",
    category: "X线系统",
    description: "高压发生器故障",
    severity: "critical",
    mtbf: 240,
    count: 2,
    devices: ["DR-1", "DR-2"],
  },
  {
    code: "F003",
    category: "探测器",
    description: "平板探测器无响应",
    severity: "major",
    mtbf: 150,
    count: 4,
    devices: ["DR-1"],
  },
  {
    code: "F004",
    category: "探测器",
    description: "闪烁体老化",
    severity: "major",
    mtbf: 200,
    count: 2,
    devices: ["CT-1", "CT-2"],
  },
  {
    code: "F005",
    category: "机械系统",
    description: "C型臂驱动电机故障",
    severity: "critical",
    mtbf: 300,
    count: 1,
    devices: ["DSA-1"],
  },
  {
    code: "F006",
    category: "机械系统",
    description: "检查床升降异常",
    severity: "minor",
    mtbf: 400,
    count: 2,
    devices: ["MR-1", "CT-2"],
  },
  {
    code: "F007",
    category: "冷却系统",
    description: "冷水机组报警",
    severity: "major",
    mtbf: 350,
    count: 2,
    devices: ["MR-1", "MR-2"],
  },
  {
    code: "F008",
    category: "冷却系统",
    description: "液氦压力异常",
    severity: "critical",
    mtbf: 500,
    count: 1,
    devices: ["MR-2"],
  },
  {
    code: "F009",
    category: "电气系统",
    description: "电源模块故障",
    severity: "major",
    mtbf: 280,
    count: 3,
    devices: ["CT-1", "MR-1", "DSA-1"],
  },
  {
    code: "F010",
    category: "网络系统",
    description: "DICOM通信超时",
    severity: "minor",
    mtbf: 600,
    count: 5,
    devices: ["DR-1", "DR-2", "CT-2"],
  },
];

const FAULT_TREND_DATA = [
  { month: "1月", critical: 2, major: 3, minor: 4 },
  { month: "2月", critical: 1, major: 2, minor: 3 },
  { month: "3月", critical: 3, major: 4, minor: 2 },
  { month: "4月", critical: 2, major: 3, minor: 5 },
  { month: "5月", critical: 1, major: 2, minor: 3 },
  { month: "6月", critical: 2, major: 1, minor: 2 },
];

// ROI 计算数据
const ROI_DEVICE_DATA = [
  {
    deviceName: "CT-1",
    purchaseCost: 8000000,
    annualRevenue: 35000000,
    annualMaintCost: 480000,
    annualOtherCost: 1200000,
    usefulLife: 8,
    depreciationMethod: "straight",
    installDate: "2021-03-15",
  },
  {
    deviceName: "MR-1",
    purchaseCost: 12000000,
    annualRevenue: 22000000,
    annualMaintCost: 360000,
    annualOtherCost: 1800000,
    usefulLife: 8,
    depreciationMethod: "straight",
    installDate: "2020-06-01",
  },
  {
    deviceName: "DR-1",
    purchaseCost: 2500000,
    annualRevenue: 15000000,
    annualMaintCost: 180000,
    annualOtherCost: 600000,
    usefulLife: 10,
    depreciationMethod: "accelerated",
    installDate: "2021-01-10",
  },
  {
    deviceName: "DSA-1",
    purchaseCost: 15000000,
    annualRevenue: 42000000,
    annualMaintCost: 600000,
    annualOtherCost: 2500000,
    usefulLife: 8,
    depreciationMethod: "straight",
    installDate: "2022-09-01",
  },
  {
    deviceName: "CT-2",
    purchaseCost: 9000000,
    annualRevenue: 28000000,
    annualMaintCost: 960000,
    annualOtherCost: 1000000,
    usefulLife: 10,
    depreciationMethod: "accelerated",
    installDate: "2023-01-15",
  },
];

const computeRoi = (d: (typeof ROI_DEVICE_DATA)[number]) => {
  const annualDepr =
    d.depreciationMethod === "straight"
      ? d.purchaseCost / d.usefulLife
      : d.purchaseCost * 0.2;
  const annualProfit =
    d.annualRevenue - d.annualMaintCost - d.annualOtherCost - annualDepr;
  const roi = d.purchaseCost > 0 ? (annualProfit / d.purchaseCost) * 100 : 0;
  const payback = annualProfit > 0 ? d.purchaseCost / annualProfit : 99;
  return { annualDepr, annualProfit, roi, payback };
};

// ============================================================
// 模拟扩展数据
// ============================================================
const generateDeviceStats = () => {
  const deviceUsageMap: Record<string, number[]> = {};
  const dates = ["04-25", "04-26", "04-27", "04-28", "04-29", "04-30", "05-01"];
  const devices = initialModalityDevices;

  devices.forEach((d) => {
    const base =
      d.modality === "CT"
        ? 120
        : d.modality === "MR"
          ? 60
          : d.modality === "DR"
            ? 200
            : 15;
    deviceUsageMap[d.id] = dates.map((_, i) =>
      Math.max(
        0,
        base + seededInt(`dev-usage-${d.id}-${dates[i]}`, -9, 21) - i * 2,
      ),
    );
  });
  return { dates, deviceUsageMap };
};

const deviceStatsData = generateDeviceStats();

const MAINTENANCE_RECORDS = [
  {
    id: "M001",
    deviceId: "DEV-CT-01",
    deviceName: "CT-1（GE Revolution CT）",
    date: "2026-04-15",
    type: "定期保养",
    engineer: "张工",
    cost: 2800,
    content: "更换球管滤线栅，清洁滑环，校正成像参数",
    result: "合格",
    nextDate: "2026-07-15",
  },
  {
    id: "M002",
    deviceId: "DEV-MR-02",
    deviceName: "MR-2（飞利浦Ingenia）",
    date: "2026-04-20",
    type: "故障维修",
    engineer: "李工",
    cost: 15000,
    content: "更换梯度放大器模块，补充液氦",
    result: "合格",
    nextDate: "2026-10-20",
  },
  {
    id: "M003",
    deviceId: "DEV-DR-01",
    deviceName: "DR-1（飞利浦DigitalDiagnost）",
    date: "2026-03-28",
    type: "定期保养",
    engineer: "王工",
    cost: 1500,
    content: "探测器校准，X线管训练",
    result: "合格",
    nextDate: "2026-06-28",
  },
  {
    id: "M004",
    deviceId: "DEV-CT-02",
    deviceName: "CT-2（西门子SOMATOM Force）",
    date: "2026-04-10",
    type: "定期保养",
    engineer: "张工",
    cost: 3200,
    content: "更换X线管，探测器校准，系统综合测试",
    result: "合格",
    nextDate: "2026-07-10",
  },
  {
    id: "M005",
    deviceId: "DEV-MR-01",
    deviceName: "MR-1（西门子MAGNETOM Vida）",
    date: "2026-03-15",
    type: "定期保养",
    engineer: "李工",
    cost: 2000,
    content: "磁体冷头维护，梯度线圈检测",
    result: "合格",
    nextDate: "2026-06-15",
  },
  {
    id: "M006",
    deviceId: "DEV-DSA-01",
    deviceName: "DSA-1（飞利浦Azurion 7）",
    date: "2026-04-05",
    type: "故障维修",
    engineer: "赵工",
    cost: 22000,
    content: "更换C型臂驱动马达，校正机械精度",
    result: "合格",
    nextDate: "2026-10-05",
  },
  {
    id: "M007",
    deviceId: "DEV-DR-02",
    deviceName: "DR-2（GE Optima）",
    date: "2026-02-20",
    type: "定期保养",
    engineer: "王工",
    cost: 1800,
    content: "平板探测器检测，X线系统综合校准",
    result: "合格",
    nextDate: "2026-05-20",
  },
  {
    id: "M008",
    deviceId: "DEV-MG-01",
    deviceName: "乳腺钼靶（GE Senographe）",
    date: "2026-03-10",
    type: "定期保养",
    engineer: "陈工",
    cost: 1200,
    content: "压迫器校准，乳腺工作站图像质量检测",
    result: "合格",
    nextDate: "2026-06-10",
  },
];

const MAINTENANCE_PLANS = [
  {
    id: "MP001",
    deviceId: "DEV-CT-01",
    deviceName: "CT-1（GE Revolution CT）",
    planDate: "2026-07-15",
    type: "定期保养",
    content: "球管衰减检测，系统综合保养",
    estimatedCost: 3000,
    assignee: "张工",
  },
  {
    id: "MP002",
    deviceId: "DEV-MR-01",
    deviceName: "MR-1（西门子MAGNETOM Vida）",
    planDate: "2026-06-15",
    type: "定期保养",
    content: "液氦补充，滑环清洁，梯度测试",
    estimatedCost: 2500,
    assignee: "李工",
  },
  {
    id: "MP003",
    deviceId: "DEV-DR-01",
    deviceName: "DR-1（飞利浦DigitalDiagnost）",
    planDate: "2026-06-28",
    type: "定期保养",
    content: "探测器校准，X线管训练",
    estimatedCost: 1800,
    assignee: "王工",
  },
  {
    id: "MP004",
    deviceId: "DEV-DR-02",
    deviceName: "DR-2（GE Optima）",
    planDate: "2026-05-20",
    type: "定期保养",
    content: "系统全面检查，易损件更换",
    estimatedCost: 2000,
    assignee: "王工",
  },
  {
    id: "MP005",
    deviceId: "DEV-MG-01",
    deviceName: "乳腺钼靶（GE Senographe）",
    planDate: "2026-06-10",
    type: "定期保养",
    content: "压迫器校准，图像质量检测",
    estimatedCost: 1500,
    assignee: "陈工",
  },
  {
    id: "MP006",
    deviceId: "DEV-RF-01",
    deviceName: "胃肠造影（岛津Flexavision）",
    planDate: "2026-05-25",
    type: "定期保养",
    content: "X线系统校准，影像增强器维护",
    estimatedCost: 2200,
    assignee: "张工",
  },
  {
    id: "MP007",
    deviceId: "DEV-CT-01",
    deviceName: "CT-1（GE Revolution CT）",
    planDate: "2026-10-15",
    type: "年度保养",
    content: "全面系统检测，球管衰减评估",
    estimatedCost: 8000,
    assignee: "张工",
  },
  {
    id: "MP008",
    deviceId: "DEV-MR-01",
    deviceName: "MR-1（西门子MAGNETOM Vida）",
    planDate: "2026-09-15",
    type: "半年保养",
    content: "磁体冷头维护，氦压机检查",
    estimatedCost: 4500,
    assignee: "李工",
  },
];

// 维保费用年度统计
const MAINTENANCE_COST_DATA = [
  {
    month: "1月",
    ct: 12000,
    mr: 8000,
    dr: 4500,
    dsa: 22000,
    other: 3000,
    total: 49500,
  },
  {
    month: "2月",
    ct: 8000,
    mr: 15000,
    dr: 3000,
    dsa: 5000,
    other: 2500,
    total: 33500,
  },
  {
    month: "3月",
    ct: 15000,
    mr: 6000,
    dr: 1800,
    dsa: 8000,
    other: 4000,
    total: 34800,
  },
  {
    month: "4月",
    ct: 22000,
    mr: 2000,
    dr: 1500,
    dsa: 35000,
    other: 2800,
    total: 63300,
  },
  {
    month: "5月",
    ct: 10000,
    mr: 9000,
    dr: 2200,
    dsa: 6000,
    other: 3200,
    total: 30400,
  },
  {
    month: "6月",
    ct: 6000,
    mr: 7000,
    dr: 1800,
    dsa: 4000,
    other: 2500,
    total: 21300,
  },
];

// 效益分析模拟数据
const REVENUE_DATA = [
  {
    month: "1月",
    ct: 2800000,
    mr: 1800000,
    dr: 1200000,
    dsa: 3500000,
    mg: 450000,
    rf: 380000,
    total: 10110000,
  },
  {
    month: "2月",
    ct: 2400000,
    mr: 1600000,
    dr: 1100000,
    dsa: 3200000,
    mg: 420000,
    rf: 350000,
    total: 9070000,
  },
  {
    month: "3月",
    ct: 3000000,
    mr: 2000000,
    dr: 1300000,
    dsa: 3800000,
    mg: 480000,
    rf: 420000,
    total: 11000000,
  },
  {
    month: "4月",
    ct: 3200000,
    mr: 2200000,
    dr: 1400000,
    dsa: 4000000,
    mg: 500000,
    rf: 440000,
    total: 11740000,
  },
  {
    month: "5月",
    ct: 2900000,
    mr: 1900000,
    dr: 1250000,
    dsa: 3600000,
    mg: 460000,
    rf: 400000,
    total: 10510000,
  },
  {
    month: "6月",
    ct: 3100000,
    mr: 2100000,
    dr: 1350000,
    dsa: 3900000,
    mg: 490000,
    rf: 430000,
    total: 11370000,
  },
];

// 故障停机损失数据
const DOWNTIME_DATA = [
  {
    deviceName: "CT-1",
    faultCount: 2,
    downtimeHours: 16,
    lossAmount: 48000,
    mtbf: 180,
    description: "球管故障",
  },
  {
    deviceName: "MR-1",
    faultCount: 1,
    downtimeHours: 48,
    lossAmount: 72000,
    mtbf: 220,
    description: "梯度放大器故障",
  },
  {
    deviceName: "DR-1",
    faultCount: 3,
    downtimeHours: 8,
    lossAmount: 12000,
    mtbf: 150,
    description: "平板探测器故障",
  },
  {
    deviceName: "DSA-1",
    faultCount: 1,
    downtimeHours: 72,
    lossAmount: 144000,
    mtbf: 200,
    description: "C型臂驱动故障",
  },
  {
    deviceName: "CT-2",
    faultCount: 0,
    downtimeHours: 0,
    lossAmount: 0,
    mtbf: 280,
    description: "无故障",
  },
];

// 今日检查量排名
const TODAY_RANKING = [
  {
    rank: 1,
    deviceName: "DR-2（GE Optima）",
    modality: "DR",
    examCount: 186,
    waitingCount: 12,
    avgWaitTime: 8,
  },
  {
    rank: 2,
    deviceName: "CT-1（GE Revolution）",
    modality: "CT",
    examCount: 142,
    waitingCount: 8,
    avgWaitTime: 15,
  },
  {
    rank: 3,
    deviceName: "DR-1（飞利浦）",
    modality: "DR",
    examCount: 138,
    waitingCount: 6,
    avgWaitTime: 6,
  },
  {
    rank: 4,
    deviceName: "MR-1（西门子）",
    modality: "MR",
    examCount: 58,
    waitingCount: 5,
    avgWaitTime: 22,
  },
  {
    rank: 5,
    deviceName: "CT-2（西门子Force）",
    modality: "CT",
    examCount: 52,
    waitingCount: 3,
    avgWaitTime: 18,
  },
  {
    rank: 6,
    deviceName: "MG",
    modality: "MG",
    examCount: 28,
    waitingCount: 2,
    avgWaitTime: 10,
  },
  {
    rank: 7,
    deviceName: "GI",
    modality: "GI",
    examCount: 15,
    waitingCount: 1,
    avgWaitTime: 25,
  },
  {
    rank: 8,
    deviceName: "DSA-1（飞利浦）",
    modality: "DSA",
    examCount: 8,
    waitingCount: 0,
    avgWaitTime: 0,
  },
];

// 开机率统计数据
const UPTIME_STATS = [
  {
    deviceName: "CT-1",
    uptimeRate: 96.5,
    runtimeHours: 216,
    downtimeHours: 8,
    reason: "保养",
  },
  {
    deviceName: "MR-1",
    uptimeRate: 94.2,
    runtimeHours: 212,
    downtimeHours: 12,
    reason: "故障",
  },
  {
    deviceName: "DR-1",
    uptimeRate: 98.1,
    runtimeHours: 220,
    downtimeHours: 4,
    reason: "保养",
  },
  {
    deviceName: "DR-2",
    uptimeRate: 99.2,
    runtimeHours: 224,
    downtimeHours: 0,
    reason: "-",
  },
  {
    deviceName: "CT-2",
    uptimeRate: 97.8,
    runtimeHours: 221,
    downtimeHours: 3,
    reason: "校准",
  },
  {
    deviceName: "MR-2",
    uptimeRate: 95.5,
    runtimeHours: 216,
    downtimeHours: 8,
    reason: "保养",
  },
  {
    deviceName: "DSA-1",
    uptimeRate: 92.0,
    runtimeHours: 208,
    downtimeHours: 16,
    reason: "故障",
  },
  {
    deviceName: "MG",
    uptimeRate: 98.8,
    runtimeHours: 223,
    downtimeHours: 1,
    reason: "校准",
  },
];

// 设备详细扩展信息（含序列号、购买日期、保修截止等）
const DEVICE_EXTENDED_INFO = initialModalityDevices.map((d) => {
  const purchaseYear =
    ((d as Record<string, unknown>).acquisitionYear as number) || 2020;
  const warrantyYears =
    [3, 5, 5, 3, 3, 5, 5, 3][seededInt(`dev-warr-${d.id}`, 0, 7)] || 3;
  const serialPrefix =
    { CT: "CT", MR: "MR", DR: "DR", DSA: "DS", MG: "MG", RF: "RF" }[
      d.modality
    ] || "DV";
  return {
    ...d,
    serialNumber: `${serialPrefix}-${purchaseYear}-${String(seededInt(`dev-sn-${d.id}`, 1000, 9999))}`,
    purchaseDate: `${purchaseYear}-${String(seededInt(`dev-pm-${d.id}`, 1, 12)).padStart(2, "0")}-${String(seededInt(`dev-pd-${d.id}`, 1, 28)).padStart(2, "0")}`,
    warrantyExpiry: `${purchaseYear + warrantyYears}-${String(seededInt(`dev-wm-${d.id}`, 1, 12)).padStart(2, "0")}-${String(seededInt(`dev-wd-${d.id}`, 1, 28)).padStart(2, "0")}`,
    purchasePrice: seededInt(`dev-price-${d.id}`, 2000000, 9999999),
    installationDate: `${purchaseYear + 1}-01-15`,
    installationLocation: `${d.location || "放射科"}`,
    assetCode: `ZYCZ-${purchaseYear}-${String(seededInt(`dev-asset-${d.id}`, 100, 999))}`,
    contactEngineer: ["张工", "李工", "王工", "赵工", "陈工"][
      seededInt(`dev-eng-${d.id}`, 0, 4)
    ],
    contactTel: `138-${String(seededInt(`dev-tel1-${d.id}`, 1000, 9999)).padStart(4, "0")}-${String(seededInt(`dev-tel2-${d.id}`, 1000, 9999)).padStart(4, "0")}`,
  };
});

// ============================================================
// 模拟扩展数据

export interface DeviceEfficiencyData {
  id: string;
  name: string;
  modality: string;
  manufacturer: string;
  model: string;
  location: string;
  status: string;
  seriesCount: number;
  acquisitionStation: string;
  acquisitionYear?: number;
  todayBookings: number;
  capacity: number;
  utilization: number;
  uptime: number;
  mtbf: number;
  age: number;
  healthScore: number;
  avgExamTime: number;
  maxExamTime: number;
  minExamTime: number;
  totalRuntime: string;
  faultCount: number;
  maintCount: number;
  [key: string]: unknown;
}

const DEVICE_EFFICIENCY: DeviceEfficiencyData[] = initialModalityDevices.map(
  (_d, _i) => {
    const d = _d as Record<string, unknown>;
    const room = initialExamRooms.find((r) => r.deviceId === (d.id as string));
    const todayBookings = (room?.todaysBookings as number) || 0;
    const capacity =
      d.modality === "CT"
        ? 150
        : d.modality === "MR"
          ? 80
          : d.modality === "DR"
            ? 250
            : 20;
    const utilization = Math.round((todayBookings / capacity) * 100);
    const uptime = 95 + seededInt(`dev-up-${d.id}`, 0, 4);
    const mtbf = 180 + seededInt(`dev-mtbf-${d.id}`, 0, 119);
    const age = 2026 - ((d.acquisitionYear as number) || 2020);
    return {
      ...d,
      todayBookings,
      capacity,
      utilization,
      uptime,
      mtbf,
      age,
      healthScore: Math.min(100, Math.max(60, 100 - age * 3 - (100 - uptime))),
      avgExamTime:
        d.modality === "CT"
          ? 18
          : d.modality === "MR"
            ? 35
            : d.modality === "DR"
              ? 6
              : 45,
      maxExamTime:
        d.modality === "CT"
          ? 35
          : d.modality === "MR"
            ? 70
            : d.modality === "DR"
              ? 12
              : 90,
      minExamTime:
        d.modality === "CT"
          ? 8
          : d.modality === "MR"
            ? 15
            : d.modality === "DR"
              ? 3
              : 20,
      totalRuntime:
        (age * 365 * 8).toLocaleString() + " " + t("devicePage.usageHours"),
      faultCount: seededInt(`dev-fault-${d.id}`, 0, 3),
      maintCount: seededInt(`dev-maint-${d.id}`, 1, 6),
    } as DeviceEfficiencyData;
  },
);

// 7天检查量趋势数据
const WEEKLY_TREND_DATA = deviceStatsData.dates.map((date, i) => {
  const entry: Record<string, string | number> = { date };
  initialModalityDevices.forEach((d) => {
    const val = deviceStatsData.deviceUsageMap[d.id]?.[i];
    if (val !== undefined) entry[d.id] = val;
  });
  return entry;
});

// [v3.0.6.24-2] 星期标签映射: 数据键保持中文, 渲染时再 t() 求值
const WEEKDAY_I18N: Record<string, string> = {
  周一: "secondaryE.common.weekdayMon",
  周二: "secondaryE.common.weekdayTue",
  周三: "secondaryE.common.weekdayWed",
  周四: "secondaryE.common.weekdayThu",
  周五: "secondaryE.common.weekdayFri",
  周六: "secondaryE.common.weekdaySat",
  周日: "secondaryE.common.weekdaySun",
};
const weekdayLabel = (day: string): string =>
  WEEKDAY_I18N[day] ? t(WEEKDAY_I18N[day]) : day;

// [v3.0.6.25-1] 月份轴标签映射: 数据键保持中文, 渲染时再 t() 求值
const MONTH_I18N: Record<string, string> = {
  "1月": "secondaryG.common.monthJan",
  "2月": "secondaryG.common.monthFeb",
  "3月": "secondaryG.common.monthMar",
  "4月": "secondaryG.common.monthApr",
  "5月": "secondaryG.common.monthMay",
  "6月": "secondaryG.common.monthJun",
  "7月": "secondaryG.common.monthJul",
  "8月": "secondaryG.common.monthAug",
  "9月": "secondaryG.common.monthSep",
  "10月": "secondaryG.common.monthOct",
  "11月": "secondaryG.common.monthNov",
  "12月": "secondaryG.common.monthDec",
};
const monthLabel = (v: string): string =>
  MONTH_I18N[v] ? t(MONTH_I18N[v]) : v;
const withMonthLabel = <T extends { month: string }>(rows: T[]): T[] =>
  rows.map((r) => ({ ...r, month: monthLabel(r.month) }));

// [v3.0.6.26-1] 质控/故障代码枚举展示映射: 数据键保持中文, 渲染时再 t() 求值
const QA_FREQ_I18N: Record<string, string> = {
  每日: "secondaryH.device.qaFrequencyDaily",
  每周: "secondaryH.device.qaFrequencyWeekly",
  每月: "secondaryH.device.qaFrequencyMonthly",
};
const QA_TEST_I18N: Record<string, string> = {
  CT值准确性: "secondaryH.device.qaTestCtValue",
  层厚精度: "secondaryH.device.qaTestSliceThickness",
  空间分辨率: "secondaryH.device.qaTestSpatialResolution",
  SNR信噪比: "secondaryH.device.qaTestSnr",
  均匀性: "secondaryH.device.qaTestUniformity",
  剂量线性: "secondaryH.device.qaTestDoseLinearity",
  对比度分辨率: "secondaryH.device.qaTestContrastResolution",
  图像均匀性: "secondaryH.device.qaTestImageUniformity",
};
const QA_TEST_SHORT_I18N: Record<string, string> = {
  CT值准确性: "secondaryH.device.qaShortCtValue",
  层厚精度: "secondaryH.device.qaShortSliceThickness",
  空间分辨率: "secondaryH.device.qaShortSpatialResolution",
  SNR信噪比: "secondaryH.device.qaShortSnr",
  均匀性: "secondaryH.device.qaShortUniformity",
  剂量线性: "secondaryH.device.qaShortDoseLinearity",
  对比度分辨率: "secondaryH.device.qaShortContrastResolution",
  图像均匀性: "secondaryH.device.qaShortImageUniformity",
};
const FAULT_CAT_I18N: Record<string, string> = {
  X线系统: "secondaryH.device.faultCatXray",
  探测器: "secondaryH.device.faultCatDetector",
  机械系统: "secondaryH.device.faultCatMechanical",
  冷却系统: "secondaryH.device.faultCatCooling",
  电气系统: "secondaryH.device.faultCatElectrical",
  网络系统: "secondaryH.device.faultCatNetwork",
};
const FAULT_DESC_I18N: Record<string, string> = {
  球管灯丝断路: "secondaryH.device.faultDescTubeFilament",
  高压发生器故障: "secondaryH.device.faultDescHighVoltage",
  平板探测器无响应: "secondaryH.device.faultDescFlatPanelNoResponse",
  闪烁体老化: "secondaryH.device.faultDescScintillatorAging",
  C型臂驱动电机故障: "secondaryH.device.faultDescCArmMotor",
  检查床升降异常: "secondaryH.device.faultDescTableLift",
  冷水机组报警: "secondaryH.device.faultDescChillerAlarm",
  液氦压力异常: "secondaryH.device.faultDescHeliumPressure",
  电源模块故障: "secondaryH.device.faultDescPowerModule",
  DICOM通信超时: "secondaryH.device.faultDescDicomTimeout",
  // [v3.0.6.28-1] 停机统计故障描述
  球管故障: "secondaryJ.device.downtimeTubeFault",
  梯度放大器故障: "secondaryJ.device.downtimeGradientAmpFault",
  平板探测器故障: "secondaryJ.device.downtimeFlatPanelFault",
  C型臂驱动故障: "secondaryJ.device.downtimeCArmDriveFault",
  无故障: "secondaryJ.device.downtimeNoFault",
};
const i18nByMap = (map: Record<string, string>, value: string): string =>
  map[value] ? t(map[value]) : value;

// [v3.0.6.34] API 边界归一: 兼容后端返回裸数组或 { items: [...] } 包壳
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const unwrapItems = <T,>(raw: unknown): T[] => {
  if (Array.isArray(raw)) return raw as T[];
  if (isRecord(raw) && Array.isArray(raw.items)) return raw.items as T[];
  return [];
};

// 使用时段热力图数据
const HEATMAP_DATA = Array.from({ length: 7 }, (_, dayIdx) => {
  const dayNames = [
    "周一",
    "周二",
    "周三",
    "周四",
    "周五",
    "周六",
    "周日",
  ] as const;
  const entry: Record<string, string | number> = {
    day: dayNames[dayIdx] ?? "",
  };
  for (let h = 8; h <= 18; h++) {
    entry[`h${h}`] = seededInt(`dev-heat-${dayIdx}-${h}`, 0, 99);
  }
  return entry;
});

// ============================================================

/** 维保合同管理面板 */
// ============================================================
// AE Title 配置面板
// ============================================================
type AeConfig = (typeof AE_TITLE_CONFIGS)[number];

function AETitleConfigPanel() {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ aeTitle: "", ip: "", port: 104 });
  const [cechoResults, setCechoResults] = useState<
    Record<string, "idle" | "testing" | "success" | "fail">
  >({});
  // [G005 Wave2A P1] AE 配置受控保存 → 本地 state + localStorage (无后端端点, 标注"本地")
  const [aeConfigs, setAeConfigs] = useState<AeConfig[]>(() => {
    try {
      const raw = localStorage.getItem("g005_ae_title_configs");
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0)
          return parsed as AeConfig[];
      }
    } catch {
      /* ignore */
    }
    return AE_TITLE_CONFIGS;
  });

  const handleEdit = (ae: (typeof AE_TITLE_CONFIGS)[0]) => {
    setEditingId(ae.id);
    setEditForm({ aeTitle: ae.aeTitle, ip: ae.ip, port: ae.port });
  };

  // [G005 Wave2A P1] 保存 → 更新本地列表 + localStorage 持久化
  const handleSave = (id: string) => {
    const updated = aeConfigs.map((ae) =>
      ae.id === id ? { ...ae, ...editForm } : ae,
    );
    setAeConfigs(updated);
    try {
      localStorage.setItem("g005_ae_title_configs", JSON.stringify(updated));
    } catch {
      /* ignore */
    }
    setEditingId(null);
  };

  // [fix] C-ECHO 接入真实后端端点 POST /dicom-dimse/echo (dicomDimseApi.cEcho),
  // 结果按后端响应真实呈现; 端点不可达时如实提示"需要真实 PACS 环境", 不再伪造成成功
  const handleCecho = async (ae: (typeof AE_TITLE_CONFIGS)[0]) => {
    setCechoResults((prev) => ({ ...prev, [ae.id]: "testing" }));
    try {
      const res = await dicomDimseApi.cEcho({
        calledAeTitle: ae.aeTitle,
        callingAeTitle: "RIS_WS",
      });
      // 响应形状兼容: 后端直接返回 C-ECHO 对象 / MSW 可能双包裹 data
      const payload =
        (res.data as { data?: unknown } | undefined)?.data ?? res.data;
      const statusCode = (payload as { statusCode?: number } | undefined)
        ?.statusCode;
      const ok = res.success && (statusCode === undefined || statusCode === 0);
      setCechoResults((prev) => ({
        ...prev,
        [ae.id]: ok ? "success" : "fail",
      }));
      if (ok) {
        const d = new Date();
        const pad = (n: number) => String(n).padStart(2, "0");
        const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
        setAeConfigs((prev) => {
          const next = prev.map((a) =>
            a.id === ae.id ? { ...a, lastCecho: stamp } : a,
          );
          try {
            localStorage.setItem("g005_ae_title_configs", JSON.stringify(next));
          } catch {
            /* ignore */
          }
          return next;
        });
        message.success(
          t("secondaryC.device.cechoSuccess", {
            ae: ae.aeTitle,
            ip: ae.ip,
            port: ae.port,
          }),
        );
      } else {
        message.error(
          t("secondaryC.device.cechoFail", {
            ae: ae.aeTitle,
            ip: ae.ip,
            port: ae.port,
          }),
        );
      }
    } catch {
      setCechoResults((prev) => ({ ...prev, [ae.id]: "fail" }));
      message.info(
        t("secondaryC.device.cechoDemo", {
          ae: ae.aeTitle,
          ip: ae.ip,
          port: ae.port,
        }),
      );
    }
    setTimeout(
      () => setCechoResults((prev) => ({ ...prev, [ae.id]: "idle" })),
      3000,
    );
  };

  return (
    <div style={{ marginTop: "var(--space-5, 20px)" }}>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
          gap: "var(--space-4, 16px)",
        }}
      >
        {/* AE 列表 */}
        <div
          style={{
            background: C.white,
            borderRadius: 12,
            padding: "var(--space-4, 16px)",
            border: `1px solid ${C.border}`,
            maxHeight: 520,
            overflowY: "auto",
          }}
        >
          <div
            style={{
              fontSize: 16,
              fontWeight: 600,
              color: C.primary,
              marginBottom: 14,
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <Shield size={14} style={{ color: C.accent }} />{" "}
            {t("devicePage.aeListTitle", { count: aeConfigs.length })}
          </div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "var(--space-2, 8px)",
            }}
          >
            {aeConfigs.map((ae) => (
              <div
                key={ae.id}
                style={{
                  background: "var(--bg-card)",
                  borderRadius: 8,
                  padding: "10px 12px",
                  border: `1px solid ${C.border}`,
                  cursor: "pointer",
                  transition: "all 0.15s",
                }}
              >
                {editingId === ae.id ? (
                  <div
                    style={{ display: "flex", flexDirection: "column", gap: 6 }}
                  >
                    <input
                      value={editForm.aeTitle}
                      onChange={(e) =>
                        setEditForm((f) => ({ ...f, aeTitle: e.target.value }))
                      }
                      style={{
                        padding: "4px 8px",
                        borderRadius: 6,
                        border: `1px solid ${C.accent}`,
                        fontSize: 12,
                      }}
                    />
                    <div
                      style={{ display: "flex", gap: "var(--space-1, 4px)" }}
                    >
                      <input
                        value={editForm.ip}
                        onChange={(e) =>
                          setEditForm((f) => ({ ...f, ip: e.target.value }))
                        }
                        style={{
                          flex: 1,
                          padding: "4px 8px",
                          borderRadius: 6,
                          border: `1px solid ${C.border}`,
                          fontSize: 12,
                        }}
                      />
                      <input
                        type="number"
                        value={editForm.port}
                        onChange={(e) =>
                          setEditForm((f) => ({
                            ...f,
                            port: Number(e.target.value),
                          }))
                        }
                        style={{
                          width: 60,
                          padding: "4px 8px",
                          borderRadius: 6,
                          border: `1px solid ${C.border}`,
                          fontSize: 12,
                        }}
                      />
                    </div>
                    <div
                      style={{ display: "flex", gap: "var(--space-1, 4px)" }}
                    >
                      <ActionButton
                        action="save"
                        size="compact"
                        onClick={() => handleSave(ae.id)}
                      >
                        {t("devicePage.save")}
                      </ActionButton>
                      <ActionButton
                        action="cancel"
                        size="compact"
                        onClick={() => setEditingId(null)}
                      >
                        {t("devicePage.cancel")}
                      </ActionButton>
                    </div>
                  </div>
                ) : (
                  <>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginBottom: "var(--space-1, 4px)",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                        }}
                      >
                        <span
                          style={{
                            fontSize: 12,
                            fontWeight: 700,
                            color: C.textDark,
                          }}
                        >
                          {ae.deviceName.split("（")[0]}
                        </span>
                        <span
                          style={{
                            padding: "1px 6px",
                            borderRadius: 6,
                            fontSize: 12,
                            fontWeight: 700,
                            background:
                              ae.status === "online"
                                ? `${C.success}15`
                                : `${C.danger}15`,
                            color:
                              ae.status === "online" ? C.success : C.danger,
                          }}
                        >
                          {ae.status === "online"
                            ? t("devicePage.online")
                            : t("devicePage.offline")}
                        </span>
                      </div>
                      <ActionButton
                        action="edit"
                        variant="text"
                        size="compact"
                        onClick={() => handleEdit(ae)}
                      >
                        {t("devicePage.edit")}
                      </ActionButton>
                    </div>
                    <div
                      style={{
                        fontSize: 12,
                        color: C.textMid,
                        fontFamily: "monospace",
                      }}
                    >
                      {ae.aeTitle}
                    </div>
                    <div
                      style={{ fontSize: 12, color: C.textLight, marginTop: 2 }}
                    >
                      {ae.ip}:{ae.port}{" "}
                      {t("devicePage.lastCecho", { time: ae.lastCecho })}
                    </div>
                    <div style={{ marginTop: 6 }}>
                      {cechoResults[ae.id] === "idle" ||
                      !cechoResults[ae.id] ? (
                        <ActionButton
                          action="refresh"
                          size="compact"
                          onClick={() => void handleCecho(ae)}
                        >
                          {t("devicePage.cechoTest")}
                        </ActionButton>
                      ) : cechoResults[ae.id] === "testing" ? (
                        <span style={{ fontSize: 12, color: C.warning }}>
                          {t("devicePage.testing")}
                        </span>
                      ) : cechoResults[ae.id] === "success" ? (
                        <span
                          style={{
                            fontSize: 12,
                            color: C.success,
                            fontWeight: 700,
                          }}
                        >
                          {t("devicePage.cechoSuccess")}
                        </span>
                      ) : (
                        <span
                          style={{
                            fontSize: 12,
                            color: C.danger,
                            fontWeight: 700,
                          }}
                        >
                          {t("secondaryC.device.cechoFailShort")}
                        </span>
                      )}
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* 配置概览 */}
        <div
          style={{
            background: C.white,
            borderRadius: 12,
            padding: "var(--space-4, 16px)",
            border: `1px solid ${C.border}`,
          }}
        >
          <div
            style={{
              fontSize: 16,
              fontWeight: 600,
              color: C.primary,
              marginBottom: 14,
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <Settings2 size={14} style={{ color: C.accent }} />{" "}
            {t("devicePage.aeOverview")}
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
              gap: 10,
              marginBottom: "var(--space-4, 16px)",
            }}
          >
            {[
              {
                label: t("devicePage.aeOnline"),
                value: aeConfigs.filter((a) => a.status === "online").length,
                color: C.success,
              },
              {
                label: t("devicePage.aeOffline"),
                value: aeConfigs.filter((a) => a.status === "offline").length,
                color: C.danger,
              },
              {
                label: t("devicePage.aeDefaultPort"),
                value: "104",
                color: C.info,
              },
              {
                label: t("devicePage.aeProtocol"),
                value: "SCU/SCP",
                color: C.accent,
              },
            ].map((item) => (
              <div
                key={item.label}
                style={{
                  background: `${item.color}0d`,
                  borderRadius: 8,
                  padding: "10px 12px",
                  border: `1px solid ${item.color}25`,
                  textAlign: "center",
                }}
              >
                <div
                  style={{ fontSize: 24, fontWeight: 700, color: item.color }}
                >
                  {item.value}
                </div>
                <div style={{ fontSize: 12, color: C.textLight, marginTop: 2 }}>
                  {item.label}
                </div>
              </div>
            ))}
          </div>
          <div
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: C.textDark,
              marginBottom: "var(--space-2, 8px)",
            }}
          >
            {t("devicePage.commonTroubleshoot")}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {[
              t("devicePage.hintCecho"),
              t("devicePage.hintAssoc"),
              t("devicePage.hintTimeout"),
              t("devicePage.hintReject"),
            ].map((hint, i) => (
              <div
                key={i}
                style={{
                  fontSize: 12,
                  color: C.textMid,
                  padding: "6px 8px",
                  background: "var(--bg-card)",
                  borderRadius: 6,
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <AlertCircle size={10} color={C.warning} /> {hint}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// QA/QC 质控计划面板
// ============================================================
function QATestPlannerPanel() {
  const [activeQATab, setActiveQATab] = useState<
    "plans" | "calendar" | "compliance"
  >("plans");

  const complianceData = [
    { name: "CT-1", value: 94, color: "#7c3aed" },
    { name: "MR-1", value: 85, color: "var(--color-primary-600)" },
    { name: "DR-1", value: 96, color: "#059669" },
    { name: "DSA-1", value: 83, color: "var(--color-error-600)" },
  ];

  return (
    <div style={{ marginTop: "var(--space-5, 20px)" }}>
      {/* Sub tabs */}
      <div
        style={{
          display: "flex",
          gap: "var(--space-1, 4px)",
          marginBottom: 14,
        }}
      >
        {[
          {
            id: "plans",
            label: t("devicePage.qaTabPlans"),
            icon: <FileText size={14} />,
          },
          {
            id: "calendar",
            label: t("devicePage.qaTabCalendar"),
            icon: <CalendarDays size={14} />,
          },
          {
            id: "compliance",
            label: t("devicePage.qaTabCompliance"),
            icon: <Activity size={14} />,
          },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() =>
              setActiveQATab(tab.id as "plans" | "calendar" | "compliance")
            }
            style={{
              display: "flex",
              alignItems: "center",
              gap: "var(--space-1, 4px)",
              padding: "6px 14px",
              borderRadius: 8,
              border: "none",
              cursor: "pointer",
              fontSize: 12,
              fontWeight: activeQATab === tab.id ? 700 : 500,
              background:
                activeQATab === tab.id ? C.primary : "var(--bg-primary)",
              color: activeQATab === tab.id ? "#fff" : C.textMid,
              transition: "all 0.2s",
            }}
          >
            {tab.icon} {tab.label}
          </button>
        ))}
      </div>

      {activeQATab === "plans" && (
        <div
          style={{
            background: C.white,
            borderRadius: 12,
            padding: "var(--space-4, 16px)",
            border: `1px solid ${C.border}`,
          }}
        >
          <div
            style={{
              fontSize: 16,
              fontWeight: 600,
              color: C.primary,
              marginBottom: 14,
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <Activity size={14} style={{ color: C.accent }} />{" "}
            {t("devicePage.qaPlansTitle")}
          </div>
          <DataTable<(typeof QA_TEST_PLANS)[number]>
            rowKey="id"
            showPagination={false}
            columns={[
              {
                title: t("devicePage.qaThDevice"),
                dataIndex: "deviceName",
                key: "deviceName",
                width: 110,
                sorter: (a, b) => a.deviceName.localeCompare(b.deviceName),
                render: (v: string) => (
                  <span style={{ fontWeight: 600, color: C.textDark }}>
                    {v}
                  </span>
                ),
              },
              {
                title: t("devicePage.qaThTest"),
                dataIndex: "testType",
                key: "testType",
                width: 120,
                render: (v: string) => (
                  <span style={{ color: C.textMid }}>
                    {i18nByMap(QA_TEST_I18N, v)}
                  </span>
                ),
              },
              {
                title: t("devicePage.qaThFreq"),
                dataIndex: "frequency",
                key: "frequency",
                width: 90,
                align: "center",
                render: (v: string) => (
                  <span style={{ color: C.textLight }}>
                    {i18nByMap(QA_FREQ_I18N, v)}
                  </span>
                ),
              },
              {
                title: t("devicePage.qaThLastResult"),
                dataIndex: "lastResult",
                key: "lastResult",
                width: 100,
                align: "center",
                render: (v: string) => (
                  <span
                    style={{
                      padding: "2px 8px",
                      borderRadius: 8,
                      fontSize: 12,
                      fontWeight: 700,
                      background:
                        v === "pass" ? `${C.success}15` : `${C.danger}15`,
                      color: v === "pass" ? C.success : C.danger,
                    }}
                  >
                    {v === "pass" ? "PASS" : "FAIL"}
                  </span>
                ),
              },
              {
                title: t("devicePage.qaThLastDate"),
                dataIndex: "lastDate",
                key: "lastDate",
                width: 110,
                align: "center",
                render: (v: string) => (
                  <span style={{ color: C.textMid }}>{v}</span>
                ),
              },
              {
                title: t("devicePage.qaThNextDate"),
                dataIndex: "nextDate",
                key: "nextDate",
                width: 110,
                align: "center",
                sorter: (a, b) => a.nextDate.localeCompare(b.nextDate),
                render: (v: string) => (
                  <span style={{ color: C.textMid }}>{v}</span>
                ),
              },
              {
                title: t("devicePage.qaThTrend"),
                key: "trend",
                width: 150,
                render: (_: unknown, p: (typeof QA_TEST_PLANS)[number]) => (
                  <div
                    style={{
                      display: "flex",
                      gap: 2,
                      alignItems: "flex-end",
                      height: 24,
                    }}
                  >
                    {p.trend.map((v, j) => (
                      <div
                        key={j}
                        style={{
                          flex: 1,
                          height: `${v}%`,
                          minHeight: 4,
                          background:
                            v >= 90
                              ? C.success
                              : v >= 80
                                ? C.warning
                                : C.danger,
                          borderRadius: "2px 2px 0 0",
                          opacity: 0.8,
                        }}
                      />
                    ))}
                  </div>
                ),
              },
            ]}
            dataSource={QA_TEST_PLANS}
          />
        </div>
      )}

      {activeQATab === "calendar" && (
        <div
          style={{
            background: C.white,
            borderRadius: 12,
            padding: "var(--space-4, 16px)",
            border: `1px solid ${C.border}`,
          }}
        >
          <div
            style={{
              fontSize: 16,
              fontWeight: 600,
              color: C.primary,
              marginBottom: 14,
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <CalendarDays size={14} style={{ color: C.warning }} />{" "}
            {t("devicePage.qaCalendarTitle")}
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(7, 1fr)",
              gap: 6,
            }}
          >
            {[
              t("devicePage.qaDayMon"),
              t("devicePage.qaDayTue"),
              t("devicePage.qaDayWed"),
              t("devicePage.qaDayThu"),
              t("devicePage.qaDayFri"),
              t("devicePage.qaDaySat"),
              t("devicePage.qaDaySun"),
            ].map((d) => (
              <div
                key={d}
                style={{
                  textAlign: "center",
                  fontSize: 12,
                  fontWeight: 700,
                  color: C.textLight,
                  padding: "var(--space-1, 4px)",
                }}
              >
                {d}
              </div>
            ))}
            {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => {
              const dayTests = QA_TEST_PLANS.filter((p) => {
                const d = parseInt(p.nextDate.split("-")[2] ?? "");
                return d === day;
              });
              return (
                <div
                  key={day}
                  style={{
                    minHeight: 44,
                    borderRadius: 8,
                    padding: "var(--space-1, 4px)",
                    background:
                      dayTests.length > 0 ? `${C.warning}10` : "var(--bg-card)",
                    border: `1px solid ${dayTests.length > 0 ? `${C.warning}30` : C.border}`,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 1,
                  }}
                >
                  <span
                    style={{
                      fontSize: 12,
                      fontWeight: day === 2 ? 700 : 400,
                      color: C.textDark,
                    }}
                  >
                    {day}
                  </span>
                  {dayTests.slice(0, 2).map((t) => (
                    <span
                      key={t.id}
                      style={{
                        fontSize: 10,
                        fontWeight: 700,
                        padding: "0 3px",
                        borderRadius: 3,
                        background:
                          t.lastResult === "pass"
                            ? `${C.success}20`
                            : `${C.danger}20`,
                        color: t.lastResult === "pass" ? C.success : C.danger,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        maxWidth: "100%",
                      }}
                    >
                      {i18nByMap(QA_TEST_SHORT_I18N, t.testType)}
                    </span>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activeQATab === "compliance" && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
            gap: "var(--space-4, 16px)",
          }}
        >
          <div
            style={{
              background: C.white,
              borderRadius: 12,
              padding: "var(--space-4, 16px)",
              border: `1px solid ${C.border}`,
            }}
          >
            <div
              style={{
                fontSize: 16,
                fontWeight: 600,
                color: C.primary,
                marginBottom: 14,
                display: "flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              <Activity size={14} style={{ color: C.accent }} />{" "}
              {t("devicePage.qaDeviceRate")}
            </div>
            <ChartContainer
              height={200}
              state={complianceData.length === 0 ? "empty" : "ready"}
              emptyDescription={t("devicePage.qaNoData")}
            >
              <RePieChart>
                <Pie
                  data={complianceData}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={80}
                  paddingAngle={3}
                  dataKey="value"
                  label={({ name, value }) => `${name} ${value}%`}
                >
                  {complianceData.map((_, i) => (
                    <Cell key={i} fill={complianceData[i]?.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    borderRadius: 8,
                    border: `1px solid ${C.border}`,
                    fontSize: 12,
                  }}
                />
              </RePieChart>
            </ChartContainer>
          </div>
          <div
            style={{
              background: C.white,
              borderRadius: 12,
              padding: "var(--space-4, 16px)",
              border: `1px solid ${C.border}`,
            }}
          >
            <div
              style={{
                fontSize: 16,
                fontWeight: 600,
                color: C.primary,
                marginBottom: 14,
                display: "flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              <Activity size={14} style={{ color: C.accent }} />{" "}
              {t("devicePage.qaRateDetail")}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {complianceData.map((d) => (
                <div key={d.name}>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      marginBottom: 3,
                    }}
                  >
                    <span style={{ fontSize: 12, color: C.textDark }}>
                      {d.name}
                    </span>
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 700,
                        color:
                          d.value >= 90
                            ? C.success
                            : d.value >= 80
                              ? C.warning
                              : C.danger,
                      }}
                    >
                      {d.value}%
                    </span>
                  </div>
                  <div
                    style={{ height: 6, background: C.border, borderRadius: 3 }}
                  >
                    <div
                      style={{
                        height: "100%",
                        width: `${d.value}%`,
                        borderRadius: 3,
                        background: d.color,
                        transition: "width 0.4s",
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <div
              style={{
                marginTop: "var(--space-3, 12px)",
                padding: "8px 12px",
                background: "var(--bg-card)",
                borderRadius: 8,
              }}
            >
              <span style={{ fontSize: 12, color: C.textMid }}>
                {t("devicePage.qaOverallRate")}
                <strong style={{ color: C.success }}>
                  {(
                    complianceData.reduce((s, d) => s + d.value, 0) /
                    complianceData.length
                  ).toFixed(1)}
                  %
                </strong>
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================
// 主组件
// ============================================================
export default function DevicePage() {
  const [activeTab, setActiveTab] = useState(0);
  const [selectedDevice, setSelectedDevice] =
    useState<DeviceEfficiencyData | null>(null);
  const [showDetail, setShowDetail] = useState(false);
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState("全部");
  const [filterStatus, setFilterStatus] = useState("全部");
  const [filterMfg, setFilterMfg] = useState("全部");
  const [sortKey, _setSortKey] = useState("id");
  const [sortDir, _setSortDir] = useState<"asc" | "desc">("asc");

  // 维保管理 state
  const [showMaintForm, setShowMaintForm] = useState(false);
  const [maintForm, setMaintForm] = useState({
    deviceId: "",
    planDate: "",
    type: "定期保养",
    content: "",
    estimatedCost: "",
    assignee: "",
  });

  // [G005 Wave1A P1-2] 设备新增/删除 + 详情统计 (deviceApi.create/delete/getStats 真实端点)
  const [showDeviceModal, setShowDeviceModal] = useState(false);
  const [deviceForm, setDeviceForm] = useState({
    name: "",
    model: "",
    dept: "",
    modality: "CT",
  });
  const [apiDevices, setApiDevices] = useState<DeviceEfficiencyData[]>([]);
  const [deletedIds, setDeletedIds] = useState<Set<string>>(new Set());
  const [apiStats, setApiStats] = useState<{
    todayExams: number;
    totalExams: number;
    usageMinutes: number;
  } | null>(null);
  // [W14-UX] 批量设备选择 + 状态覆盖
  const [selectedDeviceIds, setSelectedDeviceIds] = useState<Set<string>>(
    new Set(),
  );
  const [deviceStatusOverride, setDeviceStatusOverride] = useState<
    Record<string, string>
  >({});
  const { showUndo } = useUndoActions();

  const { showFeedback } = useButtonFeedback();

  // [G005 Wave2A P1] 检查流程本地状态机 (开始→进行中→完成, 标注"演示")
  const [examFlow, setExamFlow] = useState<
    Record<string, "idle" | "running" | "done">
  >({});

  // API 加载设备今日统计
  const [, setDeviceStats] = useState<{
    totalDevices: number;
    inUse: number;
    idle: number;
    maintenance: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  // [v3.0.6.34] device-mgmt 表格行: 实体字段 + 后端附带的兼容字段
  interface DeviceFaultRow extends DeviceFault {
    faultType?: string;
    occurredAt?: string;
  }
  interface LifecycleRow extends EquipmentLifecycle {
    department?: string;
  }
  const [deviceFaults, setDeviceFaults] = useState<DeviceFaultRow[]>([]);
  const [equipmentLifecycle, setEquipmentLifecycle] = useState<LifecycleRow[]>(
    [],
  );

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      const res = await deviceApi.getTodayStats();
      if (cancelled) return;
      if (res.success && res.data) {
        setDeviceStats(res.data);
        setLoadError(null);
      } else {
        setLoadError(res.error?.message ?? t("devicePage.apiUnavailable"));
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  // 加载 device-mgmt 模块数据
  useEffect(() => {
    deviceMgmtApi
      .listDeviceFaults()
      .then((res) => {
        if (res.success && res.data)
          setDeviceFaults(unwrapItems<DeviceFaultRow>(res.data));
      })
      .catch((err) => {
        console.error("[F04]", err);
      });
    deviceMgmtApi
      .listEquipmentLifecycle()
      .then((res) => {
        if (res.success && res.data)
          setEquipmentLifecycle(res.data.items ?? []);
      })
      .catch((err) => {
        console.error("[F04]", err);
      });
  }, []);

  // [W4-B] 保养计划接真 API (GET /device-mgmt/maintenance-plans + maintenance-due)
  interface MaintPlanRow {
    id: string;
    deviceId: string;
    deviceName: string;
    planDate: string;
    type: string;
    content: string;
    estimatedCost: number | string;
    assignee: string;
  }
  // [W4-B] 保养计划 API 行的兼容字段 (后端在实体上附带返回)
  interface MaintenancePlanRow extends MaintenancePlan {
    performedBy?: string;
    actualCost?: number;
    summary?: string;
    result?: string;
    nextMaintenanceDate?: string;
  }
  const [maintenancePlans, setMaintenancePlans] =
    useState<MaintPlanRow[]>(MAINTENANCE_PLANS);
  const [duePlans, setDuePlans] = useState<MaintPlanRow[]>([]);
  const [maintPlansLoading, setMaintPlansLoading] = useState(false);
  // [W2-C] 维保历史记录: 由 API 已完成计划派生 + 静态记录兜底
  const [maintHistory, setMaintHistory] = useState(MAINTENANCE_RECORDS);

  const mapMaintenancePlan = (p: MaintenancePlan): MaintPlanRow => ({
    id: p.id,
    deviceId: p.deviceId,
    deviceName: p.deviceName || p.deviceId,
    planDate: (p.maintenanceDate ?? "").slice(0, 10),
    type: p.type ?? t("devicePage.maintPeriodic"),
    content: p.content ?? "",
    estimatedCost: p.estimatedCost ?? 0,
    assignee: p.assignee ?? "",
  });

  const loadMaintenancePlans = async () => {
    setMaintPlansLoading(true);
    try {
      const [listRes, dueRes] = await Promise.all([
        deviceMgmtApi.listMaintenancePlans(),
        deviceMgmtApi.maintenanceDue(30),
      ]);
      if (listRes.success) {
        setMaintenancePlans(listRes.data.items.map(mapMaintenancePlan));
        const completed = (listRes.data.items as MaintenancePlanRow[]).filter(
          (p) => p.status === "COMPLETED" || p.completedAt,
        );
        if (completed.length > 0) {
          setMaintHistory(
            completed.map((p) => ({
              id: p.id,
              deviceId: p.deviceId,
              deviceName: p.deviceName || p.deviceId,
              date: (p.completedAt ?? p.maintenanceDate ?? "").slice(0, 10),
              type: p.type ?? t("devicePage.maintPeriodic"),
              engineer:
                p.assignee ?? p.performedBy ?? t("devicePage.systemRecord"),
              cost: Number(p.actualCost ?? p.estimatedCost ?? 0) || 0,
              content: p.content ?? p.summary ?? "",
              result: p.result ?? t("devicePage.completed"),
              nextDate: (p.nextMaintenanceDate ?? "").slice(0, 10) || "-",
            })),
          );
        }
      }
      if (dueRes.success)
        setDuePlans((dueRes.data?.items ?? []).map(mapMaintenancePlan));
    } catch (err) {
      console.error("[W4-B] maintenance plans load failed:", err);
    } finally {
      setMaintPlansLoading(false);
    }
  };

  // [v3.0.6.29-1] 挂载时仅加载一次; 用 latest-ref 避免把每次渲染重建的函数塞进依赖
  const loadMaintenancePlansRef = useRef(loadMaintenancePlans);
  loadMaintenancePlansRef.current = loadMaintenancePlans;
  useEffect(() => {
    void loadMaintenancePlansRef.current();
  }, []);

  const TABS = [
    { label: t("devicePage.tabOverview"), icon: <Monitor size={14} /> },
    { label: t("devicePage.tabList"), icon: <BarChart2 size={14} /> },
    { label: t("devicePage.tabDetail"), icon: <Activity size={14} /> },
    { label: t("devicePage.tabMaint"), icon: <Wrench size={14} /> },
    { label: t("devicePage.tabEfficiency"), icon: <TrendingUp size={14} /> },
    { label: t("devicePage.tabBenefit"), icon: <DollarSign size={14} /> },
    { label: t("devicePage.tabAeConfig"), icon: <Shield size={14} /> },
    { label: t("devicePage.tabQa"), icon: <Activity size={14} /> },
    // [v3.0.6.11-103 Wave 10] 重复页合并: 吸收 DeviceFaultPage (故障登记/维修进度/统计)
    { label: t("devicePage.tabFault"), icon: <AlertCircle size={14} /> },
  ];

  // 统计数据
  const stats = {
    total: DEVICE_EFFICIENCY.length,
    inUse: DEVICE_EFFICIENCY.filter((d) => d.status === "使用中").length,
    idle: DEVICE_EFFICIENCY.filter((d) => d.status === "空闲").length,
    maint: DEVICE_EFFICIENCY.filter((d) =>
      ["维护中", "维修中"].includes(d.status),
    ).length,
    fault: DEVICE_EFFICIENCY.filter((d) => d.status === "维修中").length,
    avgUtil: Math.round(
      DEVICE_EFFICIENCY.reduce((s, d) => s + d.utilization, 0) /
        DEVICE_EFFICIENCY.length,
    ),
    totalTodayExams: DEVICE_EFFICIENCY.reduce((s, d) => s + d.todayBookings, 0),
    pendingMaint: maintenancePlans.length,
    alertDevices: DEVICE_EFFICIENCY.filter((d) => d.age > 6).length,
  };

  // 设备列表筛选 + 排序
  const manufacturers = [
    "全部",
    ...Array.from(new Set(DEVICE_EFFICIENCY.map((d) => d.manufacturer))),
  ];
  const filteredDevices = DEVICE_EFFICIENCY.filter((d) => !deletedIds.has(d.id))
    .filter((d) => {
      const matchSearch =
        !search ||
        d.name.includes(search) ||
        d.model.includes(search) ||
        d.manufacturer.includes(search);
      const matchType = filterType === "全部" || d.modality === filterType;
      const matchStatus = filterStatus === "全部" || d.status === filterStatus;
      const matchMfg = filterMfg === "全部" || d.manufacturer === filterMfg;
      return matchSearch && matchType && matchStatus && matchMfg;
    })
    .sort((a, b) => {
      let av: number | string = 0,
        bv: number | string = 0;
      switch (sortKey) {
        case "id":
          av = a.id;
          bv = b.id;
          break;
        case "name":
          av = a.name;
          bv = b.name;
          break;
        case "modality":
          av = a.modality;
          bv = b.modality;
          break;
        case "status":
          av = a.status;
          bv = b.status;
          break;
        case "utilization":
          av = a.utilization;
          bv = b.utilization;
          break;
        case "todayBookings":
          av = a.todayBookings;
          bv = b.todayBookings;
          break;
        case "capacity":
          av = a.capacity;
          bv = b.capacity;
          break;
        default:
          av = a.id;
          bv = b.id;
      }
      if (typeof av === "string")
        return sortDir === "asc"
          ? av.localeCompare(bv as string)
          : (bv as string).localeCompare(av);
      return sortDir === "asc"
        ? (av as number) - (bv as number)
        : (bv as number) - (av as number);
    });

  const handleDetail = (device: DeviceData) => {
    setSelectedDevice(device as DeviceEfficiencyData);
    setShowDetail(true);
    setApiStats(null);
    void deviceApi
      .getStats(device.id)
      .then((res) => {
        if (res.success && res.data)
          setApiStats(
            res.data as {
              todayExams: number;
              totalExams: number;
              usageMinutes: number;
            },
          );
      })
      .catch(() => {
        /* noop */
      });
  };

  // [G005 Wave2A P1] 开始检查流程 → 后端无设备级"开始检查"端点
  // (exam.controller 仅 exam CRUD; worklist/:id/start 需具体检查 ID, 此处仅有设备) →
  // 保留本地状态流转 开始→进行中→完成 (i18n 文案已标注"演示"), 并在设备列表上方加"演示"徽标如实告知
  const handleExam = (device: DeviceData) => {
    const cur = examFlow[device.id] ?? "idle";
    if (cur === "idle") {
      setExamFlow((f) => ({ ...f, [device.id]: "running" }));
      setTimeout(
        () => setExamFlow((f) => ({ ...f, [device.id]: "done" })),
        1500,
      );
      showFeedback(
        "success",
        t("devicePage.examStarted", { name: device.name }),
      );
    } else if (cur === "running") {
      showFeedback(
        "success",
        t("devicePage.examRunning", { name: device.name }),
      );
    } else {
      showFeedback("success", t("devicePage.examDone", { name: device.name }));
    }
  };

  const handleMaintenance = (device: DeviceData) => {
    setActiveTab(3);
    setMaintForm((f) => ({ ...f, deviceId: device.id }));
  };

  // ====== [W14-UX] 批量设备操作 (状态/维保/导出) ======
  const toggleDeviceSelect = (device: DeviceData) => {
    setSelectedDeviceIds((prev) => {
      const next = new Set(prev);
      if (next.has(device.id)) next.delete(device.id);
      else next.add(device.id);
      return next;
    });
  };

  const handleDeviceBatch = (action: string) => {
    const ids = Array.from(selectedDeviceIds);
    if (ids.length === 0) return;
    if (action === "status") {
      const snapshot = deviceStatusOverride;
      setDeviceStatusOverride((prev) => {
        const next = { ...prev };
        ids.forEach((id) => {
          next[id] = "维护中";
        });
        return next;
      });
      showUndo(
        t("w14Ux.batch.done", {
          count: ids.length,
          action: t("w14Ux.batch.status"),
        }),
        () => setDeviceStatusOverride(snapshot),
      );
    } else if (action === "maintenance") {
      setActiveTab(3);
      setMaintForm((f) => ({ ...f, deviceId: ids[0] ?? "" }));
      showFeedback(
        "success",
        t("devicePage.maintCreated", { deviceId: `${ids.length}`, date: "-" }),
      );
    } else if (action === "export") {
      const rows = [...apiDevices, ...filteredDevices].filter((d) =>
        ids.includes(d.id),
      );
      const csv = [
        t("secondaryE.device.csvHeader"),
        ...rows.map((d) =>
          [d.id, d.name, d.modality, d.status, d.utilization].join(","),
        ),
      ].join("\n");
      const blob = new Blob(["\ufeff" + csv], {
        type: "text/csv;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${t("secondaryE.device.exportFileName", {
        count: ids.length,
      })}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    }
    setSelectedDeviceIds(new Set());
  };

  // [W4-B] 创建保养计划 → POST /device-mgmt/maintenance-plans (替换原 mock)
  const handleMaintSubmit = async () => {
    if (!maintForm.deviceId || !maintForm.planDate) {
      showFeedback("error", t("devicePage.requiredFields"));
      return;
    }
    showFeedback("loading", t("devicePage.processing"));
    const device = DEVICE_EFFICIENCY.find((d) => d.id === maintForm.deviceId);
    const res = await deviceMgmtApi
      .createMaintenancePlan({
        deviceId: maintForm.deviceId,
        deviceName: device?.name ?? maintForm.deviceId,
        maintenanceDate: maintForm.planDate,
        intervalDays:
          maintForm.type === "年度保养"
            ? 365
            : maintForm.type === "半年保养"
              ? 180
              : maintForm.type === "季度保养"
                ? 90
                : 90,
        type: maintForm.type,
        content: maintForm.content,
        estimatedCost: maintForm.estimatedCost
          ? Number(maintForm.estimatedCost)
          : undefined,
        assignee: maintForm.assignee,
      })
      .catch(() => ({
        success: false,
        error: { message: t("devicePage.createFailed") },
      }));
    if (res.success) {
      setShowMaintForm(false);
      setMaintForm({
        deviceId: "",
        planDate: "",
        type: "定期保养",
        content: "",
        estimatedCost: "",
        assignee: "",
      });
      showFeedback(
        "success",
        t("devicePage.maintCreated", {
          deviceId: maintForm.deviceId,
          date: maintForm.planDate,
        }),
      );
      await loadMaintenancePlans();
    } else {
      showFeedback(
        "error",
        res.error?.message ?? t("devicePage.maintCreateFail"),
      );
    }
  };

  // [W4-B] 删除保养计划 → DELETE /device-mgmt/maintenance-plans/:id
  const handleMaintDelete = async (plan: MaintPlanRow) => {
    if (
      !window.confirm(
        t("devicePage.confirmDeletePlan", { name: plan.deviceName }),
      )
    )
      return;
    const res = await deviceMgmtApi
      .deleteMaintenancePlan(plan.id)
      .catch(() => ({ success: false }));
    if (res.success) {
      setMaintenancePlans((list) => list.filter((p) => p.id !== plan.id));
      showFeedback("success", t("devicePage.planDeleted"));
    } else {
      showFeedback("error", t("devicePage.deleteFailed"));
    }
  };

  // [W4-B] 完成保养计划 → PUT /device-mgmt/maintenance-plans/:id
  const handleMaintComplete = async (plan: MaintPlanRow) => {
    const res = await deviceMgmtApi
      .updateMaintenancePlan(plan.id, { status: "COMPLETED" })
      .catch(() => ({ success: false }));
    if (res.success) {
      setMaintenancePlans((list) => list.filter((p) => p.id !== plan.id));
      showFeedback("success", t("devicePage.planCompleted"));
      await loadMaintenancePlans();
    } else {
      showFeedback("error", t("devicePage.opFailed"));
    }
  };

  // [G005 Wave1A P1-2] 新增设备 → POST /devices (deviceApi.create 真实)
  const handleCreateDevice = async () => {
    if (!deviceForm.name.trim()) {
      showFeedback("error", t("devicePage.warnDeviceName"));
      return;
    }
    showFeedback("loading", t("devicePage.processing"));
    const res = await deviceApi.create({
      code: `DV-${Date.now().toString(36).toUpperCase()}`,
      name: deviceForm.name.trim(),
      modality: deviceForm.modality,
      manufacturer: deviceForm.model.trim() || undefined,
      location: deviceForm.dept.trim() || undefined,
    });
    if (!res.success) {
      showFeedback(
        "error",
        res.error?.message ?? t("devicePage.maintCreateFail"),
      );
      return;
    }
    if (res.data) {
      const row: DeviceEfficiencyData = {
        id: res.data.id,
        name: res.data.name,
        modality: res.data.modality,
        manufacturer:
          (res.data.manufacturer ?? deviceForm.model) ||
          t("devicePage.newManufacturer"),
        model: deviceForm.model || "—",
        location:
          (res.data.room ?? deviceForm.dept) || t("devicePage.radiologyDept"),
        status: "空闲",
        seriesCount: 0,
        acquisitionStation: "",
        todayBookings: 0,
        capacity: 100,
        utilization: 0,
        uptime: 100,
        mtbf: 365,
        age: 0,
        healthScore: 95,
        avgExamTime: 20,
        maxExamTime: 40,
        minExamTime: 5,
        totalRuntime: `0 ${t("devicePage.usageHours")}`,
        faultCount: 0,
        maintCount: 0,
      };
      setApiDevices((prev) => [row, ...prev]);
      setShowDeviceModal(false);
      setDeviceForm({ name: "", model: "", dept: "", modality: "CT" });
      showFeedback(
        "success",
        t("devicePage.deviceCreated", { name: res.data.name }),
      );
    }
  };

  // [G005 Wave1A P1-2] 删除设备 → DELETE /devices/:id (deviceApi.delete 真实, 确认由 DeviceList Popconfirm)
  const handleDeleteDevice = async (device: DeviceData) => {
    const res = await deviceApi
      .delete(device.id)
      .catch(() => ({ success: false }));
    if (res.success) {
      setDeletedIds((prev) => new Set(prev).add(device.id));
      setApiDevices((prev) => prev.filter((d) => d.id !== device.id));
      if (selectedDevice?.id === device.id) setShowDetail(false);
      showFeedback(
        "success",
        t("devicePage.deviceDeleted", { name: device.name }),
      );
    } else {
      showFeedback("error", t("devicePage.deleteFailed"));
    }
  };

  // ============================================================
  // 效益分析数据准备
  // ============================================================

  // 设备利用率饼图数据（按设备类型汇总）
  const utilizationPieData = [
    {
      name: "CT",
      value: DEVICE_EFFICIENCY.filter((d) => d.modality === "CT").reduce(
        (s, d) => s + d.utilization,
        0,
      ),
    },
    {
      name: "MR",
      value: DEVICE_EFFICIENCY.filter((d) => d.modality === "MR").reduce(
        (s, d) => s + d.utilization,
        0,
      ),
    },
    {
      name: "DR",
      value: DEVICE_EFFICIENCY.filter((d) => d.modality === "DR").reduce(
        (s, d) => s + d.utilization,
        0,
      ),
    },
    {
      name: "DSA",
      value: DEVICE_EFFICIENCY.filter((d) => d.modality === "DSA").reduce(
        (s, d) => s + d.utilization,
        0,
      ),
    },
    {
      name: "其他",
      value: DEVICE_EFFICIENCY.filter(
        (d) => !["CT", "MR", "DR", "DSA"].includes(d.modality),
      ).reduce((s, d) => s + d.utilization, 0),
    },
  ];

  // 检查量趋势数据（按月份汇总）
  const examTrendData = [
    { month: "1月", ct: 280, mr: 120, dr: 850, dsa: 28 },
    { month: "2月", ct: 245, mr: 105, dr: 780, dsa: 22 },
    { month: "3月", ct: 310, mr: 140, dr: 920, dsa: 32 },
    { month: "4月", ct: 330, mr: 155, dr: 980, dsa: 35 },
    { month: "5月", ct: 295, mr: 130, dr: 890, dsa: 29 },
    { month: "6月", ct: 318, mr: 148, dr: 950, dsa: 33 },
  ];

  // 故障停机统计汇总
  const totalDowntimeLoss = DOWNTIME_DATA.reduce((s, d) => s + d.lossAmount, 0);
  const totalDowntimeHours = DOWNTIME_DATA.reduce(
    (s, d) => s + d.downtimeHours,
    0,
  );
  const totalFaultCount = DOWNTIME_DATA.reduce((s, d) => s + d.faultCount, 0);

  // ============================================================
  // Tab 0: 设备状态实时监控
  // ============================================================
  const renderDeviceStatusOverview = () => (
    <div>
      {/* 顶部4个统计卡片 */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
          gap: 14,
          marginBottom: 18,
        }}
      >
        <div
          style={{
            background: C.white,
            borderRadius: 12,
            padding: "16px 18px",
            border: `1px solid ${C.border}`,
            boxShadow: "0 1px 4px rgba(30,58,95,0.06)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 10,
                background: `${C.success}18`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <CheckCircle size={22} color={C.success} />
            </div>
            <div>
              <div style={{ fontSize: 30, fontWeight: 700, color: C.textDark }}>
                {stats.inUse}
              </div>
              <div style={{ fontSize: 12, color: C.textLight }}>
                {t("devicePage.statInUse")}
              </div>
            </div>
          </div>
        </div>
        <div
          style={{
            background: C.white,
            borderRadius: 12,
            padding: "16px 18px",
            border: `1px solid ${C.border}`,
            boxShadow: "0 1px 4px rgba(30,58,95,0.06)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 10,
                background: `${C.accent}18`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Clock size={22} color={C.accent} />
            </div>
            <div>
              <div style={{ fontSize: 30, fontWeight: 700, color: C.textDark }}>
                {stats.idle}
              </div>
              <div style={{ fontSize: 12, color: C.textLight }}>
                {t("devicePage.statIdle")}
              </div>
            </div>
          </div>
        </div>
        <div
          style={{
            background: C.white,
            borderRadius: 12,
            padding: "16px 18px",
            border: `1px solid ${C.border}`,
            boxShadow: "0 1px 4px rgba(30,58,95,0.06)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 10,
                background: `${C.warning}18`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <AlertTriangle size={22} color={C.warning} />
            </div>
            <div>
              <div style={{ fontSize: 30, fontWeight: 700, color: C.textDark }}>
                {stats.maint + stats.fault}
              </div>
              <div style={{ fontSize: 12, color: C.textLight }}>
                {t("devicePage.statMaintFault")}
              </div>
            </div>
          </div>
        </div>
        <div
          style={{
            background: C.white,
            borderRadius: 12,
            padding: "16px 18px",
            border: `1px solid ${C.border}`,
            boxShadow: "0 1px 4px rgba(30,58,95,0.06)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 10,
                background: `${C.info}18`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Activity size={22} color={C.info} />
            </div>
            <div>
              <div style={{ fontSize: 30, fontWeight: 700, color: C.textDark }}>
                {stats.totalTodayExams}
              </div>
              <div style={{ fontSize: 12, color: C.textLight }}>
                {t("devicePage.statTodayExams")}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 实时状态概览 + 使用时长 + 故障率 + 开机率 */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
          gap: "var(--space-4, 16px)",
          marginBottom: "var(--space-4, 16px)",
        }}
      >
        {/* 实时状态看板 */}
        <div
          style={{
            background: C.white,
            borderRadius: 12,
            padding: "var(--space-4, 16px)",
            border: `1px solid ${C.border}`,
          }}
        >
          <div
            style={{
              fontSize: 16,
              fontWeight: 600,
              color: C.primary,
              marginBottom: 14,
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <Monitor size={14} style={{ color: C.accent }} />{" "}
            {t("devicePage.statusBoard")}
          </div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "var(--space-2, 8px)",
            }}
          >
            {[
              {
                label: t("devicePage.stInUse"),
                count: stats.inUse,
                color: C.success,
                icon: <Play size={14} />,
              },
              {
                label: t("devicePage.stIdle"),
                count: stats.idle,
                color: C.accent,
                icon: <Pause size={14} />,
              },
              {
                label: t("devicePage.stMaint"),
                count: stats.maint,
                color: C.warning,
                icon: <Settings size={14} />,
              },
              {
                label: t("devicePage.stFault"),
                count: stats.fault,
                color: C.danger,
                icon: <AlertCircle size={14} />,
              },
            ].map((item) => (
              <div
                key={item.label}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  background: `${item.color}0d`,
                  borderRadius: 8,
                  padding: "10px 14px",
                  border: `1px solid ${item.color}20`,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "var(--space-2, 8px)",
                  }}
                >
                  <div style={{ color: item.color }}>{item.icon}</div>
                  <span
                    style={{ fontSize: 12, fontWeight: 600, color: C.textDark }}
                  >
                    {item.label}
                  </span>
                </div>
                <span
                  style={{ fontSize: 24, fontWeight: 700, color: item.color }}
                >
                  {item.count}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* 使用时长统计 */}
        <div
          style={{
            background: C.white,
            borderRadius: 12,
            padding: "var(--space-4, 16px)",
            border: `1px solid ${C.border}`,
          }}
        >
          <div
            style={{
              fontSize: 16,
              fontWeight: 600,
              color: C.primary,
              marginBottom: 14,
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <Timer size={14} style={{ color: C.info }} />{" "}
            {t("devicePage.usageHours")}
          </div>
          <ChartContainer height={140}>
            <ChartBar
              data={[
                { device: "CT-1", hours: 216 },
                { device: "MR-1", hours: 212 },
                { device: "DR-1", hours: 220 },
                { device: "DR-2", hours: 224 },
                { device: "CT-2", hours: 221 },
                { device: "MR-2", hours: 216 },
              ]}
            >
              <CartesianGrid strokeDasharray="3 3" stroke={C.border} />
              <XAxis
                dataKey="device"
                tick={{ fontSize: 12, fill: C.textLight }}
              />
              <YAxis tick={{ fontSize: 12, fill: C.textLight }} />
              <Tooltip
                contentStyle={{
                  borderRadius: 8,
                  border: `1px solid ${C.border}`,
                  fontSize: 12,
                }}
              />
              <Bar dataKey="hours" fill={C.accent} radius={[4, 4, 0, 0]} />
            </ChartBar>
          </ChartContainer>
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
          gap: "var(--space-4, 16px)",
          marginBottom: "var(--space-4, 16px)",
        }}
      >
        {/* 故障率统计 */}
        <div
          style={{
            background: C.white,
            borderRadius: 12,
            padding: "var(--space-4, 16px)",
            border: `1px solid ${C.border}`,
          }}
        >
          <div
            style={{
              fontSize: 16,
              fontWeight: 600,
              color: C.primary,
              marginBottom: 14,
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <AlertTriangle size={14} style={{ color: C.danger }} />{" "}
            {t("devicePage.faultRate")}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {DOWNTIME_DATA.slice(0, 5).map((item) => (
              <div
                key={item.deviceName}
                style={{ display: "flex", alignItems: "center", gap: 10 }}
              >
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: C.textDark,
                    width: 50,
                  }}
                >
                  {item.deviceName}
                </span>
                <div
                  style={{
                    flex: 1,
                    height: 8,
                    background: C.border,
                    borderRadius: 4,
                  }}
                >
                  <div
                    style={{
                      height: "100%",
                      borderRadius: 4,
                      width: `${Math.min(100, (item.faultCount / 4) * 100)}%`,
                      background:
                        item.faultCount >= 3
                          ? C.danger
                          : item.faultCount >= 2
                            ? C.warning
                            : C.success,
                    }}
                  />
                </div>
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    color:
                      item.faultCount >= 3
                        ? C.danger
                        : item.faultCount >= 2
                          ? C.warning
                          : C.success,
                    width: 40,
                    textAlign: "right",
                  }}
                >
                  {t("devicePage.faultCountSuffix", { count: item.faultCount })}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* 开机率统计 */}
        <div
          style={{
            background: C.white,
            borderRadius: 12,
            padding: "var(--space-4, 16px)",
            border: `1px solid ${C.border}`,
          }}
        >
          <div
            style={{
              fontSize: 16,
              fontWeight: 600,
              color: C.primary,
              marginBottom: 14,
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <Power size={14} style={{ color: C.success }} />{" "}
            {t("devicePage.uptimeRate")}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {UPTIME_STATS.slice(0, 5).map((item) => (
              <div
                key={item.deviceName}
                style={{ display: "flex", alignItems: "center", gap: 10 }}
              >
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: C.textDark,
                    width: 50,
                  }}
                >
                  {item.deviceName}
                </span>
                <div
                  style={{
                    flex: 1,
                    height: 8,
                    background: C.border,
                    borderRadius: 4,
                  }}
                >
                  <div
                    style={{
                      height: "100%",
                      borderRadius: 4,
                      width: `${item.uptimeRate}%`,
                      background:
                        item.uptimeRate >= 98
                          ? C.success
                          : item.uptimeRate >= 95
                            ? C.warning
                            : C.danger,
                    }}
                  />
                </div>
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    color:
                      item.uptimeRate >= 98
                        ? C.success
                        : item.uptimeRate >= 95
                          ? C.warning
                          : C.danger,
                    width: 40,
                    textAlign: "right",
                  }}
                >
                  {item.uptimeRate}%
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 今日检查量排名 */}
      <div
        style={{
          background: C.white,
          borderRadius: 12,
          padding: "var(--space-4, 16px)",
          border: `1px solid ${C.border}`,
        }}
      >
        <div
          style={{
            fontSize: 16,
            fontWeight: 600,
            color: C.primary,
            marginBottom: 14,
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <TrendingUp size={14} style={{ color: C.accent }} />{" "}
          {t("devicePage.todayRanking")}
        </div>
        <DataTable<(typeof TODAY_RANKING)[number]>
          rowKey="rank"
          showPagination={false}
          columns={[
            {
              title: t("devicePage.thRank"),
              dataIndex: "rank",
              key: "rank",
              width: 70,
              align: "center",
              sorter: (a, b) => (a.rank ?? 0) - (b.rank ?? 0),
              render: (_: unknown, item: (typeof TODAY_RANKING)[number]) => (
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    width: 22,
                    height: 22,
                    borderRadius: "50%",
                    background:
                      item.rank === 1
                        ? C.warning
                        : item.rank === 2
                          ? C.accent
                          : item.rank === 3
                            ? C.info
                            : C.textLight,
                    color: "#fff",
                    fontWeight: 800,
                    fontSize: 12,
                  }}
                >
                  {item.rank}
                </span>
              ),
            },
            {
              title: t("devicePage.thDeviceName"),
              dataIndex: "deviceName",
              key: "deviceName",
              sorter: (a, b) => a.deviceName.localeCompare(b.deviceName),
              render: (v: string) => (
                <span style={{ fontWeight: 600, color: C.textDark }}>
                  {v.split("（")[0]}
                </span>
              ),
            },
            {
              title: t("devicePage.thType"),
              dataIndex: "modality",
              key: "modality",
              width: 90,
              align: "center",
              render: (v: string) => <ModalityBadge modality={v} />,
            },
            {
              title: t("devicePage.thTodayExams"),
              dataIndex: "examCount",
              key: "examCount",
              width: 110,
              align: "center",
              sorter: (a, b) => (a.examCount ?? 0) - (b.examCount ?? 0),
              render: (v: number) => (
                <span style={{ fontWeight: 700, color: C.accent }}>{v}</span>
              ),
            },
            {
              title: t("devicePage.thWaiting"),
              dataIndex: "waitingCount",
              key: "waitingCount",
              width: 90,
              align: "center",
              sorter: (a, b) => (a.waitingCount ?? 0) - (b.waitingCount ?? 0),
              render: (v: number) => (
                <span style={{ color: v > 8 ? C.warning : C.textMid }}>
                  {v}
                </span>
              ),
            },
            {
              title: t("devicePage.thAvgWait"),
              dataIndex: "avgWaitTime",
              key: "avgWaitTime",
              width: 110,
              align: "center",
              sorter: (a, b) => (a.avgWaitTime ?? 0) - (b.avgWaitTime ?? 0),
              render: (v: number) => (
                <span
                  style={{
                    color: v > 20 ? C.danger : v > 10 ? C.warning : C.success,
                  }}
                >
                  {t("devicePage.minutesSuffix", { count: v })}
                </span>
              ),
            },
          ]}
          dataSource={TODAY_RANKING}
        />
      </div>
      {/* [v3.0.6.11-104 Wave 2A] 设备管理看板: overview / usage-trend / by-room / maintenance-calendar / lifecycle */}
      <DeviceMgmtDashboard />
    </div>
  );

  // ============================================================
  // Tab 1: 设备列表
  // ============================================================
  const renderDeviceList = () => (
    <div>
      {/* [fix] 「开始检查」为演示流程: 后端无设备级检查执行端点 → 如实标注"演示"徽标 */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "var(--space-2, 8px)",
          marginBottom: "var(--space-3, 12px)",
          padding: "6px 12px",
          background: "var(--color-warning-bg)",
          border: "1px solid var(--color-warning-300, #fcd34d)",
          borderRadius: 6,
        }}
      >
        <Tag color="warning" style={{ margin: 0 }}>
          {t("secondaryC.device.demoBadge")}
        </Tag>
        <span
          style={{ fontSize: 12, color: "var(--color-warning-800, #92400e)" }}
        >
          {t("secondaryC.device.demoHint")}
        </span>
      </div>
      <DeviceFilter
        search={search}
        onSearchChange={setSearch}
        filterType={filterType}
        onFilterTypeChange={setFilterType}
        filterStatus={filterStatus}
        onFilterStatusChange={setFilterStatus}
        filterMfg={filterMfg}
        onFilterMfgChange={setFilterMfg}
        manufacturers={manufacturers}
        deviceCount={filteredDevices.length}
      />
      <DeviceList
        devices={[...apiDevices, ...filteredDevices].map((d) =>
          deviceStatusOverride[d.id]
            ? { ...d, status: deviceStatusOverride[d.id] as string }
            : d,
        )}
        examRooms={initialExamRooms}
        onDetail={handleDetail}
        onExam={handleExam}
        onMaintenance={handleMaintenance}
        onDelete={handleDeleteDevice}
        selectedIds={selectedDeviceIds}
        onToggleSelect={toggleDeviceSelect}
      />
      {/* [W14-UX] 批量设备操作栏 */}
      {selectedDeviceIds.size > 0 && (
        <BatchActionBar
          selectedCount={selectedDeviceIds.size}
          onAction={handleDeviceBatch}
          onClear={() => setSelectedDeviceIds(new Set())}
          actions={[
            {
              key: "status",
              label: t("w14Ux.batch.status"),
              icon: <Settings size={13} />,
            },
            {
              key: "maintenance",
              label: t("w14Ux.batch.maintenance"),
              icon: <Wrench size={13} />,
              confirm: t("w14Ux.batch.confirm"),
            },
            {
              key: "export",
              label: t("w14Ux.batch.export"),
              icon: <Download size={13} />,
            },
          ]}
        />
      )}
    </div>
  );

  // ============================================================
  // Tab 3: 维保管理（完整版）
  // ============================================================
  const renderMaintenanceTab = () => (
    <div>
      {/* 顶部4个统计卡片 */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
          gap: 14,
          marginBottom: 18,
        }}
      >
        <div
          style={{
            background: C.white,
            borderRadius: 12,
            padding: "14px 18px",
            border: `1px solid ${C.border}`,
            boxShadow: "0 1px 4px rgba(30,58,95,0.06)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                background: `${C.warning}18`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Calendar size={20} color={C.warning} />
            </div>
            <div>
              <div style={{ fontSize: 30, fontWeight: 700, color: C.textDark }}>
                {maintenancePlans.length}
              </div>
              <div style={{ fontSize: 12, color: C.textLight }}>
                {t("devicePage.maintPending")}
              </div>
            </div>
          </div>
        </div>
        <div
          style={{
            background: C.white,
            borderRadius: 12,
            padding: "14px 18px",
            border: `1px solid ${C.border}`,
            boxShadow: "0 1px 4px rgba(30,58,95,0.06)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                background: `${C.danger}18`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Bell size={20} color={C.danger} />
            </div>
            <div>
              <div style={{ fontSize: 30, fontWeight: 700, color: C.textDark }}>
                {duePlans.length}
              </div>
              <div style={{ fontSize: 12, color: C.textLight }}>
                {t("devicePage.due30")}
              </div>
            </div>
          </div>
        </div>
        <div
          style={{
            background: C.white,
            borderRadius: 12,
            padding: "14px 18px",
            border: `1px solid ${C.border}`,
            boxShadow: "0 1px 4px rgba(30,58,95,0.06)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                background: `${C.accent}18`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Wrench size={20} color={C.accent} />
            </div>
            <div>
              <div style={{ fontSize: 30, fontWeight: 700, color: C.textDark }}>
                {MAINTENANCE_RECORDS.length}
              </div>
              <div style={{ fontSize: 12, color: C.textLight }}>
                {t("devicePage.maintRecords")}
              </div>
            </div>
          </div>
        </div>
        <div
          style={{
            background: C.white,
            borderRadius: 12,
            padding: "14px 18px",
            border: `1px solid ${C.border}`,
            boxShadow: "0 1px 4px rgba(30,58,95,0.06)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                background: `${C.success}18`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <DollarSign size={20} color={C.success} />
            </div>
            <div>
              <div style={{ fontSize: 30, fontWeight: 700, color: C.textDark }}>
                ¥
                {(
                  MAINTENANCE_RECORDS.reduce((s, r) => s + r.cost, 0) / 10000
                ).toFixed(1)}
                {t("devicePage.unitWan")}
              </div>
              <div style={{ fontSize: 12, color: C.textLight }}>
                {t("devicePage.totalMaintCost")}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 维保到期提醒卡片 */}
      <div
        style={{
          background: `${C.danger}08`,
          borderRadius: 12,
          padding: "var(--space-4, 16px)",
          border: `1px solid ${C.danger}25`,
          marginBottom: 18,
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "var(--space-3, 12px)",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "var(--space-2, 8px)",
            }}
          >
            <Bell size={16} color={C.danger} />
            <span style={{ fontSize: 12, fontWeight: 700, color: C.danger }}>
              {t("devicePage.maintDueReminder")}
            </span>
          </div>
          <span style={{ fontSize: 12, color: C.danger }}>
            {t("devicePage.dueCount", { count: duePlans.length })}
          </span>
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
            gap: 10,
          }}
        >
          {duePlans.map((plan) => {
            const daysLeft = Math.floor(
              (new Date(plan.planDate).getTime() - Date.now()) / 86400000,
            );
            return (
              <div
                key={plan.id}
                style={{
                  background: C.white,
                  borderRadius: 8,
                  padding: "10px 12px",
                  border: `1px solid ${daysLeft <= 7 ? `${C.danger}40` : `${C.warning}40`}`,
                }}
              >
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: C.textDark,
                    marginBottom: 2,
                  }}
                >
                  {plan.deviceName.split("（")[0]}
                </div>
                <div
                  style={{ fontSize: 12, color: C.textMid, marginBottom: 3 }}
                >
                  {plan.content}
                </div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <span style={{ fontSize: 12, color: C.textLight }}>
                    {plan.planDate}
                  </span>
                  <span
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      color: daysLeft <= 7 ? C.danger : C.warning,
                      background: `${daysLeft <= 7 ? C.danger : C.warning}15`,
                      padding: "2px 6px",
                      borderRadius: 8,
                    }}
                  >
                    {daysLeft <= 0
                      ? t("devicePage.daysLeftToday")
                      : t("devicePage.daysLeftSuffix", { count: daysLeft })}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <MaintenanceHistoryTable records={maintHistory} />
      {maintPlansLoading && (
        <div
          style={{
            padding: "8px 12px",
            marginBottom: "var(--space-3, 12px)",
            background: "var(--color-info-bg)",
            color: "var(--color-primary-800)",
            borderRadius: 6,
            fontSize: 12,
          }}
        >
          {t("devicePage.loadingPlans")}
        </div>
      )}
      <MaintenancePlanTable
        plans={maintenancePlans}
        onAddPlan={() => setShowMaintForm(true)}
        onDeletePlan={handleMaintDelete}
        onCompletePlan={handleMaintComplete}
      />

      {/* 维保费用统计 */}
      <div
        style={{
          background: C.white,
          borderRadius: 12,
          padding: "var(--space-4, 16px)",
          border: `1px solid ${C.border}`,
        }}
      >
        <div
          style={{
            fontSize: 16,
            fontWeight: 600,
            color: C.primary,
            marginBottom: 14,
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <DollarSign size={14} style={{ color: C.success }} />{" "}
          {t("devicePage.maintCostMonthly")}
        </div>
        <ChartContainer
          height={200}
          state={MAINTENANCE_COST_DATA.length === 0 ? "empty" : "ready"}
          emptyDescription={t("devicePage.noMaintCostData")}
        >
          <ChartBar data={withMonthLabel(MAINTENANCE_COST_DATA)}>
            <CartesianGrid strokeDasharray="3 3" stroke={C.border} />
            <XAxis dataKey="month" tick={{ fontSize: 12, fill: C.textLight }} />
            <YAxis tick={{ fontSize: 12, fill: C.textLight }} />
            <Tooltip
              contentStyle={{
                borderRadius: 8,
                border: `1px solid ${C.border}`,
                fontSize: 12,
              }}
            />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="ct" name="CT" fill="#7c3aed" radius={[4, 4, 0, 0]} />
            <Bar
              dataKey="mr"
              name="MR"
              fill="var(--color-primary-600)"
              radius={[4, 4, 0, 0]}
            />
            <Bar dataKey="dr" name="DR" fill="#059669" radius={[4, 4, 0, 0]} />
            <Bar
              dataKey="dsa"
              name="DSA"
              fill="var(--color-error-600)"
              radius={[4, 4, 0, 0]}
            />
          </ChartBar>
        </ChartContainer>
      </div>
    </div>
  );

  // ============================================================
  // Tab 4: 效能分析
  // ============================================================
  const renderEfficiencyTab = () => (
    <div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(3, 1fr)",
          gap: 14,
          marginBottom: 18,
        }}
      >
        <div
          style={{
            background: C.white,
            borderRadius: 12,
            padding: "14px 18px",
            border: `1px solid ${C.border}`,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                background: `${C.accent}18`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Gauge size={20} color={C.accent} />
            </div>
            <div>
              <div style={{ fontSize: 30, fontWeight: 700, color: C.textDark }}>
                {stats.avgUtil}%
              </div>
              <div style={{ fontSize: 12, color: C.textLight }}>
                {t("devicePage.avgUtilization")}
              </div>
            </div>
          </div>
        </div>
        <div
          style={{
            background: C.white,
            borderRadius: 12,
            padding: "14px 18px",
            border: `1px solid ${C.border}`,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                background: `${C.success}18`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Power size={20} color={C.success} />
            </div>
            <div>
              <div style={{ fontSize: 30, fontWeight: 700, color: C.textDark }}>
                96.1%
              </div>
              <div style={{ fontSize: 12, color: C.textLight }}>
                {t("devicePage.avgUptime")}
              </div>
            </div>
          </div>
        </div>
        <div
          style={{
            background: C.white,
            borderRadius: 12,
            padding: "14px 18px",
            border: `1px solid ${C.border}`,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                background: `${C.warning}18`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <AlertTriangle size={20} color={C.warning} />
            </div>
            <div>
              <div style={{ fontSize: 30, fontWeight: 700, color: C.textDark }}>
                {stats.fault}
              </div>
              <div style={{ fontSize: 12, color: C.textLight }}>
                {t("devicePage.faultDevices")}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 7天检查量趋势 LineChart */}
      <div
        style={{
          background: C.white,
          borderRadius: 12,
          padding: "var(--space-4, 16px)",
          border: `1px solid ${C.border}`,
          marginBottom: "var(--space-4, 16px)",
        }}
      >
        <div
          style={{
            fontSize: 16,
            fontWeight: 600,
            color: C.primary,
            marginBottom: 14,
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <TrendingUp size={14} style={{ color: C.accent }} />{" "}
          {t("devicePage.weeklyTrend")}
        </div>
        <ChartContainer
          height={220}
          state={WEEKLY_TREND_DATA.length === 0 ? "empty" : "ready"}
          emptyDescription={t("devicePage.noWeeklyData")}
        >
          <LineChart data={WEEKLY_TREND_DATA}>
            <CartesianGrid strokeDasharray="3 3" stroke={C.border} />
            <XAxis dataKey="date" tick={{ fontSize: 12, fill: C.textLight }} />
            <YAxis tick={{ fontSize: 12, fill: C.textLight }} />
            <Tooltip
              contentStyle={{
                borderRadius: 8,
                border: `1px solid ${C.border}`,
                fontSize: 12,
              }}
            />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            {initialModalityDevices.slice(0, 4).map((d, i) => (
              <Line
                key={d.id}
                type="monotone"
                dataKey={d.id}
                name={d.name.split("（")[0]}
                stroke={PIE_COLORS[i]}
                strokeWidth={2}
                dot={{ r: 3 }}
              />
            ))}
          </LineChart>
        </ChartContainer>
      </div>

      {/* 使用时段热力图 */}
      <div
        style={{
          background: C.white,
          borderRadius: 12,
          padding: "var(--space-4, 16px)",
          border: `1px solid ${C.border}`,
        }}
      >
        <div
          style={{
            fontSize: 16,
            fontWeight: 600,
            color: C.primary,
            marginBottom: 14,
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <BarChart2 size={14} style={{ color: C.info }} />{" "}
          {t("devicePage.heatmapTitle")}
        </div>
        <div style={{ overflowX: "auto" }}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "60px repeat(11, 1fr)",
              gap: 3,
              minWidth: 500,
            }}
          >
            {/* 表头 */}
            <div />
            {Array.from({ length: 11 }, (_, i) => (
              <div
                key={i}
                style={{
                  textAlign: "center",
                  fontSize: 12,
                  color: C.textLight,
                  padding: "2px 0",
                }}
              >
                {8 + i}:00
              </div>
            ))}
            {/* 数据行 */}
            {HEATMAP_DATA.map((row) => (
              <div key={row.day} style={{ display: "contents" }}>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: C.textDark,
                    display: "flex",
                    alignItems: "center",
                  }}
                >
                  {weekdayLabel(String(row.day ?? ""))}
                </div>
                {Array.from({ length: 11 }, (_, i) => {
                  const hourKey = "h" + (8 + i);
                  const val = Number(row[hourKey]);
                  const intensity = Math.floor((val / 100) * 5);
                  const bgAlpha = (0.1 + intensity * 0.18).toFixed(2);
                  return (
                    <div
                      key={i}
                      style={{
                        height: 28,
                        borderRadius: 4,
                        background: "rgba(59, 130, 246, " + bgAlpha + ")",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 12,
                        fontWeight: 700,
                        color: intensity >= 3 ? "#fff" : C.textDark,
                      }}
                    >
                      {val}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 故障代码分类 */}
      <div
        style={{
          background: C.white,
          borderRadius: 12,
          padding: "var(--space-4, 16px)",
          border: `1px solid ${C.border}`,
          marginTop: "var(--space-4, 16px)",
        }}
      >
        <div
          style={{
            fontSize: 16,
            fontWeight: 600,
            color: C.primary,
            marginBottom: 14,
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <AlertCircle size={14} style={{ color: C.danger }} />{" "}
          {t("devicePage.faultCodeAnalysis")}
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
            gap: "var(--space-4, 16px)",
            marginBottom: "var(--space-4, 16px)",
          }}
        >
          {/* 故障趋势图 */}
          <div>
            <div
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: C.textDark,
                marginBottom: "var(--space-2, 8px)",
              }}
            >
              {t("devicePage.faultTrend")}
            </div>
            <ChartContainer
              height={160}
              state={FAULT_TREND_DATA.length === 0 ? "empty" : "ready"}
              emptyDescription={t("devicePage.noFaultTrendData")}
            >
              <LineChart data={withMonthLabel(FAULT_TREND_DATA)}>
                <CartesianGrid strokeDasharray="3 3" stroke={C.border} />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 12, fill: C.textLight }}
                />
                <YAxis tick={{ fontSize: 12, fill: C.textLight }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 8,
                    border: `1px solid ${C.border}`,
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line
                  type="monotone"
                  dataKey="critical"
                  name={t("devicePage.sevCritical")}
                  stroke={C.danger}
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="major"
                  name={t("devicePage.sevMajor")}
                  stroke={C.warning}
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="minor"
                  name={t("devicePage.sevMinor")}
                  stroke={C.info}
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ChartContainer>
          </div>
          {/* Top5 故障柱状图 */}
          <div>
            <div
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: C.textDark,
                marginBottom: "var(--space-2, 8px)",
              }}
            >
              {t("devicePage.top5Faults")}
            </div>
            <ChartContainer
              height={160}
              state={FAULT_CODES.length === 0 ? "empty" : "ready"}
              emptyDescription={t("devicePage.noFaultTypeData")}
            >
              <ChartBar
                data={FAULT_CODES.sort((a, b) => b.count - a.count)
                  .slice(0, 5)
                  .map((f) => {
                    const desc = i18nByMap(FAULT_DESC_I18N, f.description);
                    return {
                      name: desc.length > 8 ? desc.slice(0, 8) + "..." : desc,
                      count: f.count,
                    };
                  })}
                layout="vertical"
              >
                <CartesianGrid strokeDasharray="3 3" stroke={C.border} />
                <XAxis
                  type="number"
                  tick={{ fontSize: 12, fill: C.textLight }}
                />
                <YAxis
                  dataKey="name"
                  type="category"
                  tick={{ fontSize: 12, fill: C.textLight }}
                  width={80}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 8,
                    border: `1px solid ${C.border}`,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="count" fill={C.danger} radius={[0, 4, 4, 0]} />
              </ChartBar>
            </ChartContainer>
          </div>
        </div>
        {/* 故障代码树表格 */}
        <DataTable<(typeof FAULT_CODES)[number]>
          rowKey="code"
          showPagination={false}
          columns={[
            {
              title: t("devicePage.thFaultCode"),
              dataIndex: "code",
              key: "code",
              width: 90,
              sorter: (a, b) => a.code.localeCompare(b.code),
              render: (v: string) => (
                <span
                  style={{
                    fontFamily: "monospace",
                    fontSize: 12,
                    color: C.textMid,
                  }}
                >
                  {v}
                </span>
              ),
            },
            {
              title: t("devicePage.thCategory"),
              dataIndex: "category",
              key: "category",
              width: 110,
              align: "center",
              render: (v: string) => (
                <span
                  style={{
                    padding: "2px 6px",
                    borderRadius: 6,
                    fontSize: 12,
                    fontWeight: 600,
                    background: `${C.primary}10`,
                    color: C.primary,
                  }}
                >
                  {i18nByMap(FAULT_CAT_I18N, v)}
                </span>
              ),
            },
            {
              title: t("devicePage.thDesc"),
              dataIndex: "description",
              key: "description",
              render: (v: string) => (
                <span
                  style={{ color: C.textDark, fontWeight: 600, fontSize: 12 }}
                >
                  {i18nByMap(FAULT_DESC_I18N, v)}
                </span>
              ),
            },
            {
              title: t("devicePage.thSeverity"),
              dataIndex: "severity",
              key: "severity",
              width: 100,
              align: "center",
              sorter: (a, b) => a.severity.localeCompare(b.severity),
              render: (v: string) => (
                <span
                  style={{
                    padding: "2px 8px",
                    borderRadius: 8,
                    fontSize: 12,
                    fontWeight: 700,
                    background:
                      v === "critical"
                        ? `${C.danger}15`
                        : v === "major"
                          ? `${C.warning}15`
                          : `${C.info}15`,
                    color:
                      v === "critical"
                        ? C.danger
                        : v === "major"
                          ? C.warning
                          : C.info,
                  }}
                >
                  {v === "critical"
                    ? t("devicePage.sevCritical")
                    : v === "major"
                      ? t("devicePage.sevMajor")
                      : t("devicePage.sevMinor")}
                </span>
              ),
            },
            {
              title: t("devicePage.thMtbf"),
              dataIndex: "mtbf",
              key: "mtbf",
              width: 90,
              align: "center",
              sorter: (a, b) => (a.mtbf ?? 0) - (b.mtbf ?? 0),
              render: (v: number) => (
                <span style={{ color: C.textMid }}>{v}</span>
              ),
            },
            {
              title: t("devicePage.thCount"),
              dataIndex: "count",
              key: "count",
              width: 90,
              align: "center",
              sorter: (a, b) => (a.count ?? 0) - (b.count ?? 0),
              render: (v: number) => (
                <span
                  style={{
                    fontWeight: 700,
                    color: v >= 4 ? C.danger : v >= 2 ? C.warning : C.success,
                  }}
                >
                  {v}
                </span>
              ),
            },
            {
              title: t("devicePage.thDevices"),
              dataIndex: "devices",
              key: "devices",
              width: 160,
              align: "center",
              render: (v: string[]) => (
                <span style={{ color: C.textMid }}>{v.join(", ")}</span>
              ),
            },
          ]}
          dataSource={FAULT_CODES}
        />
        <div
          style={{
            display: "flex",
            gap: "var(--space-4, 16px)",
            marginTop: 10,
            padding: "8px 12px",
            background: "var(--bg-card)",
            borderRadius: 8,
          }}
        >
          <span style={{ fontSize: 12, color: C.textMid }}>
            {t("devicePage.avgMtbf")}
            <strong style={{ color: C.info }}>
              {t("devicePage.daysSuffix", {
                count: Math.round(
                  FAULT_CODES.reduce((s, f) => s + f.mtbf, 0) /
                    FAULT_CODES.length,
                ),
              })}
            </strong>
          </span>
          <span style={{ fontSize: 12, color: C.textMid }}>
            {t("devicePage.totalFaults")}
            <strong style={{ color: C.danger }}>
              {t("devicePage.faultCountSuffix", {
                count: FAULT_CODES.reduce((s, f) => s + f.count, 0),
              })}
            </strong>
          </span>
          <span style={{ fontSize: 12, color: C.textMid }}>
            {t("devicePage.criticalShare")}
            <strong style={{ color: C.danger }}>
              {(
                (FAULT_CODES.filter((f) => f.severity === "critical").reduce(
                  (s, f) => s + f.count,
                  0,
                ) /
                  FAULT_CODES.reduce((s, f) => s + f.count, 0)) *
                100
              ).toFixed(0)}
              %
            </strong>
          </span>
        </div>
      </div>
    </div>
  );

  // ============================================================
  // Tab 5: 效益分析（新增完整版）
  // ============================================================
  const renderBenefitAnalysisTab = () => (
    <div>
      {/* 顶部4个统计卡片 */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
          gap: 14,
          marginBottom: 18,
        }}
      >
        <div
          style={{
            background: C.white,
            borderRadius: 12,
            padding: "14px 18px",
            border: `1px solid ${C.border}`,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                background: `${C.success}18`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <TrendingUp size={20} color={C.success} />
            </div>
            <div>
              <div style={{ fontSize: 30, fontWeight: 700, color: C.textDark }}>
                ¥
                {(
                  REVENUE_DATA.reduce((s, d) => s + d.total, 0) / 100000000
                ).toFixed(2)}
                {t("devicePage.unitYi")}
              </div>
              <div style={{ fontSize: 12, color: C.textLight }}>
                {t("devicePage.halfYearRevenue")}
              </div>
            </div>
          </div>
        </div>
        <div
          style={{
            background: C.white,
            borderRadius: 12,
            padding: "14px 18px",
            border: `1px solid ${C.border}`,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                background: `${C.accent}18`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Activity size={20} color={C.accent} />
            </div>
            <div>
              <div style={{ fontSize: 30, fontWeight: 700, color: C.textDark }}>
                {examTrendData.reduce(
                  (s, d) => s + d.ct + d.mr + d.dr + d.dsa,
                  0,
                )}
              </div>
              <div style={{ fontSize: 12, color: C.textLight }}>
                {t("devicePage.halfYearExams")}
              </div>
            </div>
          </div>
        </div>
        <div
          style={{
            background: C.white,
            borderRadius: 12,
            padding: "14px 18px",
            border: `1px solid ${C.border}`,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                background: `${C.danger}18`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <AlertCircle size={20} color={C.danger} />
            </div>
            <div>
              <div style={{ fontSize: 30, fontWeight: 700, color: C.textDark }}>
                {totalFaultCount}
                {t("devicePage.unitTimes")}
              </div>
              <div style={{ fontSize: 12, color: C.textLight }}>
                {t("devicePage.faultTimes")}
              </div>
            </div>
          </div>
        </div>
        <div
          style={{
            background: C.white,
            borderRadius: 12,
            padding: "14px 18px",
            border: `1px solid ${C.border}`,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                background: `${C.warning}18`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <DollarSign size={20} color={C.warning} />
            </div>
            <div>
              <div style={{ fontSize: 30, fontWeight: 700, color: C.textDark }}>
                ¥{(totalDowntimeLoss / 10000).toFixed(0)}
                {t("devicePage.unitWan")}
              </div>
              <div style={{ fontSize: 12, color: C.textLight }}>
                {t("devicePage.downtimeLoss")}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
          gap: "var(--space-4, 16px)",
          marginBottom: "var(--space-4, 16px)",
        }}
      >
        {/* 检查量趋势图 LineChart */}
        <div
          style={{
            background: C.white,
            borderRadius: 12,
            padding: "var(--space-4, 16px)",
            border: `1px solid ${C.border}`,
          }}
        >
          <div
            style={{
              fontSize: 16,
              fontWeight: 600,
              color: C.primary,
              marginBottom: 14,
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <TrendingUp size={14} style={{ color: C.accent }} />{" "}
            {t("devicePage.examTrendTitle")}
          </div>
          <ChartContainer
            height={200}
            state={examTrendData.length === 0 ? "empty" : "ready"}
            emptyDescription={t("devicePage.noExamTrendData")}
          >
            <LineChart data={withMonthLabel(examTrendData)}>
              <CartesianGrid strokeDasharray="3 3" stroke={C.border} />
              <XAxis
                dataKey="month"
                tick={{ fontSize: 12, fill: C.textLight }}
              />
              <YAxis tick={{ fontSize: 12, fill: C.textLight }} />
              <Tooltip
                contentStyle={{
                  borderRadius: 8,
                  border: `1px solid ${C.border}`,
                  fontSize: 12,
                }}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Line
                type="monotone"
                dataKey="ct"
                name="CT"
                stroke="#7c3aed"
                strokeWidth={2}
                dot={{ r: 3 }}
              />
              <Line
                type="monotone"
                dataKey="mr"
                name="MR"
                stroke="var(--color-primary-600)"
                strokeWidth={2}
                dot={{ r: 3 }}
              />
              <Line
                type="monotone"
                dataKey="dr"
                name="DR"
                stroke="#059669"
                strokeWidth={2}
                dot={{ r: 3 }}
              />
              <Line
                type="monotone"
                dataKey="dsa"
                name="DSA"
                stroke="var(--color-error-600)"
                strokeWidth={2}
                dot={{ r: 3 }}
              />
            </LineChart>
          </ChartContainer>
        </div>

        {/* 设备利用率饼图 PieChart */}
        <div
          style={{
            background: C.white,
            borderRadius: 12,
            padding: "var(--space-4, 16px)",
            border: `1px solid ${C.border}`,
          }}
        >
          <div
            style={{
              fontSize: 16,
              fontWeight: 600,
              color: C.primary,
              marginBottom: 14,
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <PieChartIcon size={14} style={{ color: C.warning }} />{" "}
            {t("devicePage.utilizationDist")}
          </div>
          <ChartContainer
            height={200}
            state={utilizationPieData.length === 0 ? "empty" : "ready"}
            emptyDescription={t("devicePage.noUtilData")}
          >
            <RePieChart>
              <Pie
                data={utilizationPieData.map((d) => ({
                  ...d,
                  name:
                    d.name === "其他" ? t("secondaryG.device.other") : d.name,
                }))}
                cx="50%"
                cy="45%"
                innerRadius={45}
                outerRadius={70}
                paddingAngle={3}
                dataKey="value"
              >
                {utilizationPieData.map((_, i) => (
                  <Cell key={i} fill={PIE_COLORS[i]} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{
                  borderRadius: 8,
                  border: `1px solid ${C.border}`,
                  fontSize: 12,
                }}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
            </RePieChart>
          </ChartContainer>
        </div>
      </div>

      {/* 故障停机损失统计 */}
      <div
        style={{
          background: C.white,
          borderRadius: 12,
          padding: "var(--space-4, 16px)",
          border: `1px solid ${C.border}`,
        }}
      >
        <div
          style={{
            fontSize: 16,
            fontWeight: 600,
            color: C.primary,
            marginBottom: 14,
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <AlertCircle size={14} style={{ color: C.danger }} />{" "}
          {t("devicePage.downtimeLossStats")}
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(4, 1fr)",
            gap: "var(--space-3, 12px)",
            marginBottom: "var(--space-4, 16px)",
          }}
        >
          {[
            {
              label: t("devicePage.downtimeDevices"),
              value: t("secondaryE.device.unitDevices", {
                count: DOWNTIME_DATA.filter((d) => d.faultCount > 0).length,
              }),
              color: C.danger,
            },
            {
              label: t("devicePage.totalDowntime"),
              value: t("secondaryE.device.unitHours", {
                count: totalDowntimeHours,
              }),
              color: C.warning,
            },
            {
              label: t("devicePage.totalLoss"),
              value: t("secondaryE.device.unitWan", {
                value: (totalDowntimeLoss / 10000).toFixed(1),
                amount: totalDowntimeLoss.toLocaleString(),
              }),
              color: C.danger,
            },
            {
              label: t("devicePage.avgMtbfShort"),
              value: t("secondaryE.device.unitDays", {
                count: Math.round(
                  DOWNTIME_DATA.reduce((s, d) => s + d.mtbf, 0) /
                    DOWNTIME_DATA.length,
                ),
              }),
              color: C.info,
            },
          ].map((item) => (
            <div
              key={item.label}
              style={{
                background: `${item.color}0d`,
                borderRadius: 10,
                padding: "12px 14px",
                border: `1px solid ${item.color}25`,
                textAlign: "center",
              }}
            >
              <div style={{ fontSize: 24, fontWeight: 700, color: item.color }}>
                {item.value}
              </div>
              <div style={{ fontSize: 12, color: C.textLight, marginTop: 3 }}>
                {item.label}
              </div>
            </div>
          ))}
        </div>
        <div style={{ overflowX: "auto" }}>
          <VirtualTable
            columns={[
              {
                title: t("devicePage.colDevice"),
                dataIndex: "deviceName",
                key: "deviceName",
                render: (v: string) => (
                  <span style={{ fontWeight: 600, color: C.textDark }}>
                    {v}
                  </span>
                ),
              },
              {
                title: t("devicePage.colFaultCount"),
                dataIndex: "faultCount",
                key: "faultCount",
                width: 100,
                render: (v: number) => (
                  <span style={{ color: v >= 3 ? C.danger : C.textMid }}>
                    {v}
                  </span>
                ),
              },
              {
                title: t("devicePage.colDowntime"),
                dataIndex: "downtimeHours",
                key: "downtimeHours",
                width: 110,
                render: (v: number) => (
                  <span style={{ color: v > 24 ? C.danger : C.textMid }}>
                    {v}h
                  </span>
                ),
              },
              {
                title: t("devicePage.colLoss"),
                dataIndex: "lossAmount",
                key: "lossAmount",
                width: 120,
                render: (v: number) => (
                  <span style={{ fontWeight: 700, color: C.warning }}>
                    ¥{v.toLocaleString()}
                  </span>
                ),
              },
              {
                title: t("devicePage.colMtbf"),
                dataIndex: "mtbf",
                key: "mtbf",
                width: 90,
                render: (v: number) => (
                  <span style={{ color: C.textMid }}>
                    {t("devicePage.daysSuffix", { count: v })}
                  </span>
                ),
              },
              {
                title: t("devicePage.colDesc"),
                dataIndex: "description",
                key: "description",
                render: (v: string) => (
                  <span style={{ color: C.textMid }}>
                    {i18nByMap(FAULT_DESC_I18N, v)}
                  </span>
                ),
              },
            ]}
            dataSource={DOWNTIME_DATA}
            rowKey={(item) => `${item.deviceName}-${item.faultCount}`}
            height={320}
            pageSize={10}
          />
        </div>
      </div>

      {/* ROI 投资回报率计算器 */}
      <div
        style={{
          background: C.white,
          borderRadius: 12,
          padding: "var(--space-4, 16px)",
          border: `1px solid ${C.border}`,
          marginTop: "var(--space-4, 16px)",
        }}
      >
        <div
          style={{
            fontSize: 16,
            fontWeight: 600,
            color: C.primary,
            marginBottom: 14,
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <DollarSign size={14} style={{ color: C.success }} />{" "}
          {t("devicePage.roiTitle")}
        </div>
        <DataTable<(typeof ROI_DEVICE_DATA)[number]>
          rowKey="deviceName"
          showPagination={false}
          columns={[
            {
              title: t("devicePage.roiThDevice"),
              dataIndex: "deviceName",
              key: "deviceName",
              width: 100,
              sorter: (a, b) => a.deviceName.localeCompare(b.deviceName),
              render: (v: string) => (
                <span style={{ fontWeight: 600, color: C.textDark }}>{v}</span>
              ),
            },
            {
              title: t("devicePage.roiThCost"),
              dataIndex: "purchaseCost",
              key: "purchaseCost",
              width: 110,
              align: "right",
              sorter: (a, b) => (a.purchaseCost ?? 0) - (b.purchaseCost ?? 0),
              render: (v: number) => (
                <span style={{ color: C.textMid }}>
                  ¥{(v / 10000).toFixed(0)}
                  {t("devicePage.unitWan")}
                </span>
              ),
            },
            {
              title: t("devicePage.roiThRevenue"),
              dataIndex: "annualRevenue",
              key: "annualRevenue",
              width: 110,
              align: "right",
              sorter: (a, b) => (a.annualRevenue ?? 0) - (b.annualRevenue ?? 0),
              render: (v: number) => (
                <span style={{ color: C.success }}>
                  ¥{(v / 10000).toFixed(0)}
                  {t("devicePage.unitWan")}
                </span>
              ),
            },
            {
              title: t("devicePage.roiThMaint"),
              dataIndex: "annualMaintCost",
              key: "annualMaintCost",
              width: 110,
              align: "right",
              sorter: (a, b) =>
                (a.annualMaintCost ?? 0) - (b.annualMaintCost ?? 0),
              render: (v: number) => (
                <span style={{ color: C.warning }}>
                  ¥{(v / 10000).toFixed(0)}
                  {t("devicePage.unitWan")}
                </span>
              ),
            },
            {
              title: t("devicePage.roiThOther"),
              dataIndex: "annualOtherCost",
              key: "annualOtherCost",
              width: 110,
              align: "right",
              render: (v: number) => (
                <span style={{ color: C.textMid }}>
                  ¥{(v / 10000).toFixed(0)}
                  {t("devicePage.unitWan")}
                </span>
              ),
            },
            {
              title: t("devicePage.roiThProfit"),
              key: "profit",
              width: 120,
              align: "right",
              sorter: (a, b) =>
                computeRoi(a).annualProfit - computeRoi(b).annualProfit,
              render: (_: unknown, d: (typeof ROI_DEVICE_DATA)[number]) => {
                const { annualProfit } = computeRoi(d);
                return (
                  <span
                    style={{
                      fontWeight: 700,
                      color: annualProfit > 0 ? C.success : C.danger,
                    }}
                  >
                    ¥{(annualProfit / 10000).toFixed(0)}
                    {t("devicePage.unitWan")}
                  </span>
                );
              },
            },
            {
              title: t("devicePage.roiThDeprMethod"),
              dataIndex: "depreciationMethod",
              key: "depreciationMethod",
              width: 100,
              align: "center",
              render: (v: string) => (
                <span style={{ color: C.textMid }}>
                  {v === "straight"
                    ? t("devicePage.deprStraight")
                    : t("devicePage.deprAccelerated")}
                </span>
              ),
            },
            {
              title: t("devicePage.roiThDepr"),
              key: "depr",
              width: 110,
              align: "right",
              render: (_: unknown, d: (typeof ROI_DEVICE_DATA)[number]) => {
                const { annualDepr } = computeRoi(d);
                return (
                  <span style={{ color: C.textMid }}>
                    ¥{(annualDepr / 10000).toFixed(0)}
                    {t("devicePage.unitWan")}
                  </span>
                );
              },
            },
            {
              title: t("devicePage.roiThRoi"),
              key: "roi",
              width: 90,
              align: "center",
              sorter: (a, b) => computeRoi(a).roi - computeRoi(b).roi,
              render: (_: unknown, d: (typeof ROI_DEVICE_DATA)[number]) => {
                const { roi } = computeRoi(d);
                return (
                  <span
                    style={{
                      padding: "2px 8px",
                      borderRadius: 8,
                      fontSize: 12,
                      fontWeight: 700,
                      background:
                        roi > 50
                          ? `${C.success}15`
                          : roi > 20
                            ? `${C.warning}15`
                            : `${C.danger}15`,
                      color:
                        roi > 50 ? C.success : roi > 20 ? C.warning : C.danger,
                    }}
                  >
                    {roi.toFixed(1)}%
                  </span>
                );
              },
            },
            {
              title: t("devicePage.roiThPayback"),
              key: "payback",
              width: 100,
              align: "center",
              sorter: (a, b) => computeRoi(a).payback - computeRoi(b).payback,
              render: (_: unknown, d: (typeof ROI_DEVICE_DATA)[number]) => {
                const { payback } = computeRoi(d);
                return (
                  <span style={{ color: C.textMid }}>
                    {payback < 1
                      ? t("devicePage.under1Year")
                      : t("devicePage.yearsSuffix", {
                          count: payback.toFixed(1),
                        })}
                  </span>
                );
              },
            },
          ]}
          dataSource={ROI_DEVICE_DATA}
        />
        <div
          style={{
            display: "flex",
            gap: "var(--space-4, 16px)",
            marginTop: "var(--space-3, 12px)",
            padding: "10px 14px",
            background: "var(--bg-card)",
            borderRadius: 8,
          }}
        >
          <span style={{ fontSize: 12, color: C.textMid }}>
            {t("devicePage.avgRoi")}
            <strong style={{ color: C.success }}>
              {ROI_DEVICE_DATA.reduce(
                (s, d) =>
                  s +
                  ((d.annualRevenue -
                    d.annualMaintCost -
                    d.annualOtherCost -
                    (d.depreciationMethod === "straight"
                      ? d.purchaseCost / d.usefulLife
                      : d.purchaseCost * 0.2)) /
                    d.purchaseCost) *
                    100,
                0,
              ) / ROI_DEVICE_DATA.length}
              %
            </strong>
          </span>
          <span style={{ fontSize: 12, color: C.textMid }}>
            {t("devicePage.shortestPayback")}
            <strong style={{ color: C.info }}>
              {t("devicePage.yearsSuffix", {
                count: Math.min(
                  ...ROI_DEVICE_DATA.filter(
                    (d) =>
                      d.annualRevenue -
                        d.annualMaintCost -
                        d.annualOtherCost -
                        (d.depreciationMethod === "straight"
                          ? d.purchaseCost / d.usefulLife
                          : d.purchaseCost * 0.2) >
                      0,
                  ).map(
                    (d) =>
                      d.purchaseCost /
                      (d.annualRevenue -
                        d.annualMaintCost -
                        d.annualOtherCost -
                        (d.depreciationMethod === "straight"
                          ? d.purchaseCost / d.usefulLife
                          : d.purchaseCost * 0.2)),
                  ),
                ).toFixed(1),
              })}
            </strong>
          </span>
          <span style={{ fontSize: 12, color: C.textMid }}>
            {t("devicePage.totalInvestment")}
            <strong style={{ color: C.textDark }}>
              ¥
              {(
                ROI_DEVICE_DATA.reduce((s, d) => s + d.purchaseCost, 0) /
                100000000
              ).toFixed(2)}
              {t("devicePage.unitYi")}
            </strong>
          </span>
        </div>
      </div>
    </div>
  );

  // ============================================================
  // Tab 6: AE Title 配置
  // ============================================================
  const renderAETitleConfig = () => <AETitleConfigPanel />;

  // ============================================================
  // Tab 7: QA/QC 质控计划
  // ============================================================
  const renderQATestPlanner = () => <QATestPlannerPanel />;

  // ============================================================
  // Tab 2: 设备详情
  // ============================================================
  const renderDeviceDetailTab = () => (
    <div
      style={{ textAlign: "center", padding: "60px 20px", color: C.textLight }}
    >
      <Activity
        size={40}
        style={{ marginBottom: "var(--space-3, 12px)", opacity: 0.4 }}
      />
      <div style={{ fontSize: 14 }}>{t("devicePage.detailHint")}</div>
    </div>
  );

  // ============================================================
  // 添加维保记录表单弹窗
  // ============================================================
  const renderMaintenanceFormModal = () => {
    if (!showMaintForm) return null;
    return (
      <div
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: "rgba(0,0,0,0.5)",
          zIndex: 1000,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "var(--space-5, 20px)",
        }}
      >
        <div
          style={{
            background: C.white,
            borderRadius: 16,
            width: "100%",
            maxWidth: 500,
            boxShadow: "0 20px 60px rgba(30,58,95,0.25)",
          }}
        >
          <div
            style={{
              padding: "16px 20px",
              background: C.primary,
              color: "#fff",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              borderRadius: "16px 16px 0 0",
            }}
          >
            <div
              style={{
                fontSize: 16,
                fontWeight: 600,
                display: "flex",
                alignItems: "center",
                gap: "var(--space-2, 8px)",
              }}
            >
              <Plus size={16} /> {t("devicePage.addMaintPlan")}
            </div>
            <button
              aria-label={t("secondaryC.common.close")}
              onClick={() => setShowMaintForm(false)}
              style={{
                background: "rgba(255,255,255,0.15)",
                border: "none",
                borderRadius: 8,
                padding: 6,
                cursor: "pointer",
                color: "#fff",
                display: "flex",
              }}
            >
              <X size={16} />
            </button>
          </div>
          <div style={{ padding: "var(--space-5, 20px)" }}>
            <div style={{ display: "grid", gap: "var(--space-3, 12px)" }}>
              <div>
                <label
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: C.textDark,
                    display: "block",
                    marginBottom: "var(--space-1, 4px)",
                  }}
                >
                  {t("devicePage.deviceRequired")}
                </label>
                <Select
                  value={maintForm.deviceId}
                  onChange={(value) =>
                    setMaintForm((f) => ({ ...f, deviceId: value }))
                  }
                  style={{ width: "100%" }}
                  placeholder={t("devicePage.selectDevice")}
                  options={DEVICE_EFFICIENCY.map((d) => ({
                    value: d.id,
                    label: d.name,
                  }))}
                />
              </div>
              <div>
                <label
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: C.textDark,
                    display: "block",
                    marginBottom: "var(--space-1, 4px)",
                  }}
                >
                  {t("devicePage.planDateRequired")}
                </label>
                <DatePicker
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    borderRadius: 8,
                    border: `1px solid ${C.border}`,
                    fontSize: 12,
                    color: C.textDark,
                    boxSizing: "border-box",
                  }}
                  value={maintForm.planDate ? dayjs(maintForm.planDate) : null}
                  onChange={(d) =>
                    setMaintForm((f) => ({
                      ...f,
                      planDate: d ? d.format("YYYY-MM-DD") : "",
                    }))
                  }
                />
              </div>
              <div>
                <label
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: C.textDark,
                    display: "block",
                    marginBottom: "var(--space-1, 4px)",
                  }}
                >
                  {t("devicePage.maintType")}
                </label>
                <Select
                  value={maintForm.type}
                  onChange={(value) =>
                    setMaintForm((f) => ({ ...f, type: value }))
                  }
                  style={{ width: "100%" }}
                  options={[
                    { value: "定期保养", label: t("devicePage.maintPeriodic") },
                    {
                      value: "季度保养",
                      label: t("devicePage.maintType.quarterly"),
                    },
                    {
                      value: "半年保养",
                      label: t("devicePage.maintType.halfYear"),
                    },
                    {
                      value: "年度保养",
                      label: t("devicePage.maintType.annual"),
                    },
                    {
                      value: "故障维修",
                      label: t("devicePage.maintType.repair"),
                    },
                  ]}
                />
              </div>
              <div>
                <label
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: C.textDark,
                    display: "block",
                    marginBottom: "var(--space-1, 4px)",
                  }}
                >
                  {t("devicePage.maintContent")}
                </label>
                <textarea
                  value={maintForm.content}
                  onChange={(e) =>
                    setMaintForm((f) => ({ ...f, content: e.target.value }))
                  }
                  placeholder={t("devicePage.placeholderContent")}
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    borderRadius: 8,
                    border: `1px solid ${C.border}`,
                    fontSize: 12,
                    color: C.textDark,
                    minHeight: 60,
                    resize: "vertical",
                    boxSizing: "border-box",
                  }}
                />
              </div>
              <div>
                <label
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: C.textDark,
                    display: "block",
                    marginBottom: "var(--space-1, 4px)",
                  }}
                >
                  {t("devicePage.estCost")}
                </label>
                <input
                  type="number"
                  value={maintForm.estimatedCost}
                  onChange={(e) =>
                    setMaintForm((f) => ({
                      ...f,
                      estimatedCost: e.target.value,
                    }))
                  }
                  placeholder={t("devicePage.placeholderCost")}
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    borderRadius: 8,
                    border: `1px solid ${C.border}`,
                    fontSize: 12,
                    color: C.textDark,
                    boxSizing: "border-box",
                  }}
                />
              </div>
              <div>
                <label
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: C.textDark,
                    display: "block",
                    marginBottom: "var(--space-1, 4px)",
                  }}
                >
                  {t("devicePage.assignee")}
                </label>
                <input
                  value={maintForm.assignee}
                  onChange={(e) =>
                    setMaintForm((f) => ({ ...f, assignee: e.target.value }))
                  }
                  placeholder={t("devicePage.placeholderAssignee")}
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    borderRadius: 8,
                    border: `1px solid ${C.border}`,
                    fontSize: 12,
                    color: C.textDark,
                    boxSizing: "border-box",
                  }}
                />
              </div>
            </div>
            <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
              <ActionButton
                action="cancel"
                block
                size="default"
                onClick={() => setShowMaintForm(false)}
              >
                {t("devicePage.cancel")}
              </ActionButton>
              <ActionButton
                action="submit"
                block
                size="default"
                onClick={handleMaintSubmit}
              >
                {t("devicePage.confirmAdd")}
              </ActionButton>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // ============================================================
  // 添加设备表单弹窗 [G005 Wave1A P1-2]
  // ============================================================
  const renderDeviceModal = () => {
    if (!showDeviceModal) return null;
    return (
      <div
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: "rgba(0,0,0,0.5)",
          zIndex: 1000,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "var(--space-5, 20px)",
        }}
      >
        <div
          style={{
            background: C.white,
            borderRadius: 16,
            width: "100%",
            maxWidth: 500,
            boxShadow: "0 20px 60px rgba(30,58,95,0.25)",
          }}
        >
          <div
            style={{
              padding: "16px 20px",
              background: C.accent,
              color: "#fff",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              borderRadius: "16px 16px 0 0",
            }}
          >
            <div
              style={{
                fontSize: 16,
                fontWeight: 600,
                display: "flex",
                alignItems: "center",
                gap: "var(--space-2, 8px)",
              }}
            >
              <Plus size={16} /> {t("devicePage.addDevice")}
            </div>
            <button
              aria-label={t("secondaryC.common.close")}
              onClick={() => setShowDeviceModal(false)}
              style={{
                background: "rgba(255,255,255,0.15)",
                border: "none",
                borderRadius: 8,
                padding: 6,
                cursor: "pointer",
                color: "#fff",
                display: "flex",
              }}
            >
              <X size={16} />
            </button>
          </div>
          <div style={{ padding: "var(--space-5, 20px)" }}>
            <div style={{ display: "grid", gap: "var(--space-3, 12px)" }}>
              <div>
                <label
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: C.textDark,
                    display: "block",
                    marginBottom: "var(--space-1, 4px)",
                  }}
                >
                  {t("devicePage.deviceNameRequired")}
                </label>
                <input
                  value={deviceForm.name}
                  onChange={(e) =>
                    setDeviceForm((f) => ({ ...f, name: e.target.value }))
                  }
                  placeholder={t("devicePage.placeholderDeviceName")}
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    borderRadius: 8,
                    border: `1px solid ${C.border}`,
                    fontSize: 12,
                    color: C.textDark,
                    boxSizing: "border-box",
                  }}
                />
              </div>
              <div>
                <label
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: C.textDark,
                    display: "block",
                    marginBottom: "var(--space-1, 4px)",
                  }}
                >
                  {t("devicePage.modelMfg")}
                </label>
                <input
                  value={deviceForm.model}
                  onChange={(e) =>
                    setDeviceForm((f) => ({ ...f, model: e.target.value }))
                  }
                  placeholder={t("devicePage.placeholderModel")}
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    borderRadius: 8,
                    border: `1px solid ${C.border}`,
                    fontSize: 12,
                    color: C.textDark,
                    boxSizing: "border-box",
                  }}
                />
              </div>
              <div>
                <label
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: C.textDark,
                    display: "block",
                    marginBottom: "var(--space-1, 4px)",
                  }}
                >
                  {t("devicePage.deptLocation")}
                </label>
                <input
                  value={deviceForm.dept}
                  onChange={(e) =>
                    setDeviceForm((f) => ({ ...f, dept: e.target.value }))
                  }
                  placeholder={t("devicePage.placeholderDept")}
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    borderRadius: 8,
                    border: `1px solid ${C.border}`,
                    fontSize: 12,
                    color: C.textDark,
                    boxSizing: "border-box",
                  }}
                />
              </div>
              <div>
                <label
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: C.textDark,
                    display: "block",
                    marginBottom: "var(--space-1, 4px)",
                  }}
                >
                  {t("devicePage.modalityRequired")}
                </label>
                <Select
                  value={deviceForm.modality}
                  onChange={(value) =>
                    setDeviceForm((f) => ({ ...f, modality: value }))
                  }
                  style={{ width: "100%" }}
                  options={["CT", "MR", "DR", "US", "DSA", "MG", "RF"].map(
                    (m) => ({ value: m, label: m }),
                  )}
                />
              </div>
              <div>
                <label
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: C.textDark,
                    display: "block",
                    marginBottom: "var(--space-1, 4px)",
                  }}
                >
                  {t("devicePage.status")}
                </label>
                <input
                  value={t("devicePage.idleDefault")}
                  disabled
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    borderRadius: 8,
                    border: `1px solid ${C.border}`,
                    fontSize: 12,
                    color: C.textLight,
                    boxSizing: "border-box",
                    background: "var(--bg-primary)",
                  }}
                />
              </div>
            </div>
            <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
              <ActionButton
                action="cancel"
                block
                size="default"
                onClick={() => setShowDeviceModal(false)}
              >
                {t("devicePage.cancel")}
              </ActionButton>
              <ActionButton
                action="submit"
                block
                size="default"
                onClick={handleCreateDevice}
              >
                {t("devicePage.confirmCreate")}
              </ActionButton>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // ============================================================
  // 渲染入口
  // ============================================================
  return (
    <PageTemplate
      container={false}
      showHeader={false}
      testId="device-page"
      style={{ padding: "0 24px 24px", background: C.bg }}
    >
      {loading && (
        <div
          style={{
            padding: "var(--space-2, 8px)",
            margin: "var(--space-3, 12px)",
            background: "var(--color-info-bg)",
            color: "var(--color-primary-800)",
            borderRadius: 6,
            fontSize: 12,
          }}
        >
          {t("devicePage.loadingStats")}
        </div>
      )}
      {loadError && !loading && (
        <div
          style={{
            padding: "var(--space-2, 8px)",
            margin: "var(--space-3, 12px)",
            background: "var(--color-warning-bg)",
            color: "#92400e",
            borderRadius: 6,
            fontSize: 12,
            display: "flex",
            alignItems: "center",
            gap: "var(--space-2, 8px)",
          }}
        >
          {loadError}
          <button
            onClick={() => setReloadTick((n) => n + 1)}
            style={{
              marginLeft: "auto",
              padding: "2px 10px",
              borderRadius: 6,
              border: "1px solid #fde68a",
              background: "#fff",
              color: "#92400e",
              fontSize: 12,
              cursor: "pointer",
            }}
          >
            {t("w9.states.retry")}
          </button>
        </div>
      )}
      {/* 页面标题 */}
      <div
        style={{
          padding: "20px 0 16px",
          borderBottom: `2px solid ${C.border}`,
          marginBottom: "var(--space-5, 20px)",
        }}
      >
        <PageHeader
          as="h1"
          size="md"
          icon={<Monitor size={22} style={{ color: C.primary }} />}
          title={
            <>
              {t("devicePage.title")}
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  padding: "2px 10px",
                  borderRadius: 10,
                  background: "var(--color-warning-bg)",
                  color: "#92400e",
                  marginLeft: "var(--space-1, 4px)",
                }}
              >
                {t("devicePage.demoBadge")}
              </span>
            </>
          }
          subtitle={t("devicePage.subtitle", {
            total: stats.total,
            inUse: stats.inUse,
            idle: stats.idle,
            maint: stats.maint,
          })}
          actions={
            <>
              <button
                style={{
                  padding: "7px 14px",
                  borderRadius: 8,
                  border: `1px solid ${C.border}`,
                  background: C.white,
                  color: C.textMid,
                  fontSize: 12,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "var(--space-1, 4px)",
                }}
                onClick={async (evt) => {
                  const btn = (evt?.target ||
                    evt?.currentTarget) as HTMLButtonElement;
                  btn.disabled = true;
                  const orig = btn.innerHTML;
                  btn.innerHTML = t("devicePage.exporting");
                  await new Promise((r) => setTimeout(r, 1500));
                  localStorage.setItem(
                    "g005_device_export",
                    JSON.stringify({
                      timestamp: new Date().toISOString(),
                      deviceCount: 8,
                    }),
                  );
                  btn.innerHTML = t("devicePage.exported");
                  btn.style.color = C.success;
                  setTimeout(() => {
                    btn.innerHTML = orig;
                    btn.disabled = false;
                    btn.style.color = "";
                  }, 2000);
                }}
              >
                <Download size={13} /> {t("devicePage.exportReport")}
              </button>
              <ActionButton
                action="create"
                size="compact"
                onClick={() => setShowDeviceModal(true)}
              >
                {t("devicePage.addDevice")}
              </ActionButton>
              <ActionButton
                action="create"
                size="compact"
                onClick={() => {
                  setActiveTab(3);
                  setShowMaintForm(true);
                }}
              >
                {t("devicePage.addMaint")}
              </ActionButton>
            </>
          }
          style={{ marginBottom: 0 }}
        />
      </div>

      {/* 标签页切换 */}
      <div
        style={{
          display: "flex",
          gap: "var(--space-1, 4px)",
          marginBottom: 18,
          borderBottom: `2px solid ${C.border}`,
          paddingBottom: 0,
        }}
      >
        {TABS.map((tab, i) => (
          <button
            key={i}
            onClick={() => setActiveTab(i)}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              padding: "10px 18px",
              border: "none",
              cursor: "pointer",
              fontSize: 12,
              fontWeight: activeTab === i ? 700 : 500,
              background: "transparent",
              color: activeTab === i ? C.primary : C.textMid,
              borderBottom: `3px solid ${activeTab === i ? C.primary : "transparent"}`,
              marginBottom: -2,
              transition: "all 0.2s",
            }}
          >
            {tab.icon}
            {tab.label}
            {i === 3 && (
              <span
                style={{
                  background: C.warning,
                  color: "#fff",
                  fontSize: 12,
                  fontWeight: 800,
                  padding: "1px 5px",
                  borderRadius: 10,
                  marginLeft: 2,
                }}
              >
                {maintenancePlans.length}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Tab 内容 */}
      <div>
        {activeTab === 0 && renderDeviceStatusOverview()}
        {activeTab === 1 && renderDeviceList()}
        {activeTab === 2 && renderDeviceDetailTab()}
        {activeTab === 3 && renderMaintenanceTab()}
        {activeTab === 4 && renderEfficiencyTab()}
        {activeTab === 5 && renderBenefitAnalysisTab()}
        {activeTab === 6 && renderAETitleConfig()}
        {activeTab === 7 && renderQATestPlanner()}
        {/* [v3.0.6.11-103 Wave 10] 重复页合并: 嵌入 DeviceFaultPage */}
        {activeTab === 8 && (
          <>
            {/* [G005 W1-Controls P1-7] 设备故障记录 + 生命周期 (deviceMgmtApi 真实数据) */}
            <div
              style={{
                fontSize: 12,
                fontWeight: 700,
                color: C.textDark,
                margin: "12px 0 8px",
              }}
            >
              {t("w1Controls.device.faultsTitle")}
            </div>
            <DataTable<DeviceFaultRow>
              rowKey="id"
              dataSource={deviceFaults}
              emptyText={t("w1Controls.device.faultsEmpty")}
              columns={[
                {
                  title: t("w1Controls.device.colDevice"),
                  dataIndex: "deviceId",
                  key: "deviceId",
                },
                {
                  title: t("w1Controls.device.colFaultType"),
                  key: "description",
                  render: (_: unknown, r: DeviceFaultRow) =>
                    r.faultType ?? r.description ?? "-",
                },
                {
                  title: t("w1Controls.device.colSeverity"),
                  dataIndex: "severity",
                  key: "severity",
                  render: (v: string) => (
                    <span
                      style={{
                        fontWeight: 600,
                        color:
                          v === "CRITICAL" || v === "HIGH"
                            ? C.danger
                            : C.warning,
                      }}
                    >
                      {v ?? "-"}
                    </span>
                  ),
                },
                {
                  title: t("w1Controls.device.colStatus"),
                  dataIndex: "status",
                  key: "status",
                },
                {
                  title: t("w1Controls.device.colOccurredAt"),
                  key: "occurredAt",
                  render: (_: unknown, r: DeviceFaultRow) =>
                    (r.occurredAt ?? r.createdAt ?? "")
                      .toString()
                      .slice(0, 19)
                      .replace("T", " ") || "-",
                },
              ]}
              scroll={{ x: "max-content" }}
            />
            <div style={{ height: 16 }} />
            <div
              style={{
                fontSize: 12,
                fontWeight: 700,
                color: C.textDark,
                margin: "12px 0 8px",
              }}
            >
              {t("w1Controls.device.lifecycleTitle")}
            </div>
            <DataTable<LifecycleRow>
              rowKey="id"
              dataSource={equipmentLifecycle}
              emptyText={t("w1Controls.device.lifecycleEmpty")}
              columns={[
                {
                  title: t("w1Controls.device.colDevice"),
                  key: "name",
                  render: (_: unknown, r: LifecycleRow) => (
                    <div>
                      <div style={{ fontWeight: 600 }}>
                        {r.name ?? r.code ?? r.id}
                      </div>
                      <div style={{ fontSize: 11, color: C.textLight }}>
                        {r.department ?? r.location ?? ""}
                      </div>
                    </div>
                  ),
                },
                {
                  title: t("w1Controls.device.colModel"),
                  key: "model",
                  render: (_: unknown, r: LifecycleRow) =>
                    r.model ?? r.modality ?? "-",
                },
                {
                  title: t("w1Controls.device.colStage"),
                  dataIndex: "status",
                  key: "status",
                  render: (v: string) => v ?? "-",
                },
                {
                  title: t("w1Controls.device.colInstallDate"),
                  dataIndex: "installationDate",
                  key: "installationDate",
                  render: (v: string) => (v ?? "-").toString().slice(0, 10),
                },
                {
                  title: t("w1Controls.device.colWarranty"),
                  dataIndex: "warrantyExpiry",
                  key: "warrantyExpiry",
                  render: (v: string) => (v ?? "-").toString().slice(0, 10),
                },
              ]}
              scroll={{ x: "max-content" }}
            />
            <div style={{ height: 16 }} />
            <DeviceFaultPage />
          </>
        )}
      </div>

      {/* 设备详情弹窗 */}
      {showDetail && selectedDevice && (
        <DeviceDetailPanel
          device={selectedDevice}
          onClose={() => setShowDetail(false)}
          maintRecords={MAINTENANCE_RECORDS.filter(
            (m) => m.deviceId === selectedDevice.id,
          )}
          deviceStatsData={deviceStatsData}
          examRooms={initialExamRooms}
          extInfo={
            (DEVICE_EXTENDED_INFO.find((e) => e.id === selectedDevice.id) ||
              selectedDevice) as DeviceEfficiencyData
          }
          apiStats={apiStats}
        />
      )}

      {/* 维保记录表单弹窗 */}
      {renderMaintenanceFormModal()}
      {/* 新增设备弹窗 */}
      {renderDeviceModal()}
    </PageTemplate>
  );
}

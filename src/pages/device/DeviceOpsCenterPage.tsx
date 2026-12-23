/**
 * [G005 W11-DeviceOps] 设备运维中心
 * Tabs: 工单 / 校准认证 / 资产折旧 / OEE停机 / 成本;DRG
 * 数据源: /device-ops/* (后端内存模块; MSW 确定性兜底)
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import dayjs from "dayjs";
import {
  Alert,
  Button,
  Card,
  Col,
  DatePicker,
  Descriptions,
  Drawer,
  Form,
  Input,
  InputNumber,
  message,
  Modal,
  Progress,
  Row,
  Select,
  Space,
  Statistic,
  Tabs,
  Tag,
  Typography,
} from "antd";
import {
  Activity,
  AlertTriangle,
  CheckCircle,
  ClipboardList,
  Cpu,
  DollarSign,
  Gauge,
  Package,
  RefreshCw,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  Tooltip as RTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartContainer, chartDefaults } from "../../components/charts";
import {
  DataTable,
  ExportButton,
  StatCard,
  StatCardGrid,
} from "../../components/common";
import { deviceOpsApi } from "../../services/api/deviceOpsApi";
import { deviceApi, type DeviceDto } from "../../services/api/deviceApi";
import { listItems } from "../../services/api/client";
import type {
  Asset,
  CalibrationRecord,
  CalibrationStats,
  CostSummary,
  DepreciationResult,
  DrgGroups,
  DowntimeLossRow,
  OeeDeviceLoss,
  OeeOverview,
  OeeTrendPoint,
  WorkOrder,
  WorkOrderStats,
} from "../../services/api/deviceOpsApi";
import { t } from "../../i18n/appI18n";
import { severityToAntd, toneToAntd } from "../../theme/statusTokens";
import { PageContainer } from "../../components/common";
// [v3.0.6.16] v3 设备管理组件挂载 (此前仅被测试引用)
import { DeviceManagement } from "../../components/v3/admin/DeviceManagement";
import type {
  DeviceAccount,
  DeviceModality,
  DeviceState,
} from "../../components/v3/admin/DeviceManagement";

const { Text } = Typography;

// [v3.0.6.16] deviceApi DeviceDto → DeviceAccount 状态/模态归一 (支持中英文状态)
const mapDeviceModality = (modality: string): DeviceModality => {
  const m = String(modality ?? "")
    .toUpperCase()
    .replace("-", "");
  return (
    ["CT", "MR", "DR", "US", "MG", "DSA", "PETCT"].includes(m) ? m : "CT"
  ) as DeviceModality;
};
const mapDeviceState = (status: string): DeviceState => {
  const s = String(status ?? "").toUpperCase();
  if (/(SCRAPPED|RETIRED|BROKEN|FAULT|损坏|报废|离线)/.test(s))
    return "OFFLINE";
  if (/(MAINTENANCE|REPAIR|维护|维修)/.test(s)) return "MAINTENANCE";
  if (/(IN_USE|BUSY|IN_PROGRESS|运行|检查中|使用中)/.test(s)) return "BUSY";
  if (/(IDLE|STANDBY|空闲)/.test(s)) return "IDLE";
  if (/(ONLINE|ACTIVE|正常|在线)/.test(s)) return "ONLINE";
  return "IDLE";
};

const WO_STATUS_COLOR: Record<string, string> = {
  new: toneToAntd("new"),
  open: toneToAntd("open"),
  assigned: toneToAntd("assigned"),
  in_progress: toneToAntd("in_progress"),
  waiting_parts: toneToAntd("on_hold"),
  completed: toneToAntd("completed"),
  closed: toneToAntd("closed"),
};
const WO_STATUS_LABEL: Record<string, string> = {
  new: "w11Device.wo.statusNew",
  open: "w11Device.wo.statusOpen",
  assigned: "w11Device.wo.statusAssigned",
  in_progress: "w11Device.wo.statusInProgress",
  waiting_parts: "w11Device.wo.statusWaitingParts",
  completed: "w11Device.wo.statusCompleted",
  closed: "w11Device.wo.statusClosed",
};
const WO_PRI_COLOR: Record<string, string> = {
  critical: severityToAntd("critical"),
  high: severityToAntd("high"),
  medium: severityToAntd("warning"),
  low: severityToAntd("low"),
};
const WO_PRI_LABEL: Record<string, string> = {
  critical: "w11Device.wo.priCritical",
  high: "w11Device.wo.priHigh",
  medium: "w11Device.wo.priMedium",
  low: "w11Device.wo.priLow",
};
const SLA_COLOR: Record<string, string> = {
  on_track: severityToAntd("success"),
  at_risk: severityToAntd("warning"),
  breached: severityToAntd("critical"),
  met: severityToAntd("success"),
};
const SLA_LABEL: Record<string, string> = {
  on_track: "w11Device.wo.slaOnTrack",
  at_risk: "w11Device.wo.slaAtRisk",
  breached: "w11Device.wo.slaBreached",
  met: "w11Device.wo.slaMet",
};
const CAL_DUE_COLOR: Record<string, string> = {
  overdue: severityToAntd("critical"),
  due_soon: severityToAntd("warning"),
  valid: severityToAntd("success"),
  none: severityToAntd("neutral"),
};
const CAL_DUE_LABEL: Record<string, string> = {
  overdue: "w11Device.cal.dueOverdue",
  due_soon: "w11Device.cal.dueSoonState",
  valid: "w11Device.cal.dueValid",
  none: "w11Device.dash",
};
const ASSET_STATUS_COLOR: Record<string, string> = {
  in_use: severityToAntd("success"),
  maintenance: severityToAntd("warning"),
  retired: severityToAntd("neutral"),
  scrapped: severityToAntd("critical"),
};
const ASSET_STATUS_LABEL: Record<string, string> = {
  in_use: "w11Device.asset.statusInUse",
  maintenance: "w11Device.asset.statusMaintenance",
  retired: "w11Device.asset.statusRetired",
  scrapped: "w11Device.asset.statusScrapped",
};

const fmtDate = (v?: string) =>
  v ? String(v).replace("T", " ").slice(0, 16) : t("w11Device.dash");
const fmtMoney = (v?: number) =>
  typeof v === "number" ? `¥${v.toLocaleString()}` : t("w11Device.dash");

export default function DeviceOpsCenterPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [source, setSource] = useState<"api" | "demo">("api");

  // [v3.0.6.16-2] 工单设备选择改接真实设备清单 (原写死 CT-01/MR-01/... 8 台,
  // 机构新增或报废设备后工单选不到, 提交的 deviceId 也可能不存在)
  const [deviceOptions, setDeviceOptions] = useState<
    Array<{ value: string; label: string }>
  >([]);
  // [v3.0.6.16] v3 设备管理 (DeviceManagement) 数据源: 同一 deviceApi.list 结果适配为 DeviceAccount
  const [deviceAccounts, setDeviceAccounts] = useState<DeviceAccount[]>([]);
  // [v3.0.6.16-9] 设备台账筛选: 后端 GET /devices 支持 modality/state, 此前前端从不发送
  const [deviceModalityFilter, setDeviceModalityFilter] =
    useState<string>("ALL");
  const [deviceStateFilter, setDeviceStateFilter] = useState<string>("ALL");
  const [deviceListError, setDeviceListError] = useState("");
  const [deviceReloadTick, setDeviceReloadTick] = useState(0);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const params: {
          take: number;
          skip?: number;
          modality?: string;
          state?: string;
        } = { take: 200 };
        if (deviceModalityFilter !== "ALL")
          params.modality = deviceModalityFilter;
        if (deviceStateFilter !== "ALL") params.state = deviceStateFilter;
        const res = await deviceApi.list(params);
        if (cancelled) return;
        if (!res.success) {
          setDeviceListError(res.error?.message ?? t("w11Device.loadFailed"));
          return;
        }
        const list = listItems<DeviceDto>(res);
        setDeviceListError("");
        if (deviceModalityFilter === "ALL" && deviceStateFilter === "ALL") {
          setDeviceOptions(
            list
              .filter((d) => d.status !== "SCRAPPED")
              .map((d) => ({
                value: d.id,
                label: `${d.code ?? d.id}${d.name ? ` · ${d.name}` : ""}${d.modality ? ` (${d.modality})` : ""}`,
              })),
          );
        }
        setDeviceAccounts(
          list.map((d) => ({
            id: d.id,
            name: d.name ?? d.code ?? d.id,
            modality: mapDeviceModality(d.modality),
            manufacturer: d.manufacturer ?? "-",
            model: d.model ?? "-",
            serial: d.code ?? d.id,
            aeTitle: String(d.code ?? d.id)
              .slice(0, 16)
              .toUpperCase(),
            ip: "-",
            port: 104,
            room: d.room,
            state: mapDeviceState(d.status),
            totalExams: d.totalMonthlyScans ?? 0,
            todayExams: 0,
            lastMaintenance: d.lastMaintenanceAt
              ? String(d.lastMaintenanceAt).slice(0, 10)
              : "-",
            enabled: d.status !== "SCRAPPED",
          })),
        );
      } catch (e) {
        if (!cancelled) {
          setDeviceListError(
            (e as Error)?.message ?? t("w11Device.loadFailed"),
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [deviceModalityFilter, deviceStateFilter, deviceReloadTick]);

  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [woStats, setWoStats] = useState<WorkOrderStats | null>(null);
  const [calibrations, setCalibrations] = useState<CalibrationRecord[]>([]);
  const [calStats, setCalStats] = useState<CalibrationStats | null>(null);
  const [calDue, setCalDue] = useState<CalibrationRecord[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [oeeOverview, setOeeOverview] = useState<OeeOverview | null>(null);
  const [oeeList, setOeeList] = useState<OeeDeviceLoss[]>([]);
  const [oeeTrend, setOeeTrend] = useState<OeeTrendPoint[]>([]);
  const [downtimeLoss, setDowntimeLoss] = useState<DowntimeLossRow[]>([]);
  const [costSummary, setCostSummary] = useState<CostSummary | null>(null);
  const [drg, setDrg] = useState<DrgGroups | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm] = Form.useForm();
  const [calCreateOpen, setCalCreateOpen] = useState(false);
  const [calForm] = Form.useForm();
  const [calSaving, setCalSaving] = useState(false);
  const [calViewTarget, setCalViewTarget] = useState<CalibrationRecord | null>(
    null,
  );
  const [advanceWo, setAdvanceWo] = useState<WorkOrder | null>(null);
  const [advanceTo, setAdvanceTo] = useState<string>("");
  const [scheduleAsset, setScheduleAsset] = useState<Asset | null>(null);
  const [schedule, setSchedule] = useState<DepreciationResult | null>(null);
  const [retireAsset, setRetireAsset] = useState<Asset | null>(null);
  const [retireForm] = Form.useForm();
  const [editWo, setEditWo] = useState<WorkOrder | null>(null);
  const [woForm] = Form.useForm();
  const [woSaving, setWoSaving] = useState(false);
  const [editAsset, setEditAsset] = useState<Asset | null>(null);
  const [assetForm] = Form.useForm();
  const [assetSaving, setAssetSaving] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    const [
      wo,
      wos,
      cal,
      cals,
      cald,
      ast,
      oeeOv,
      oeeL,
      oeeT,
      dtl,
      cost,
      drgRes,
    ] = await Promise.allSettled([
      deviceOpsApi.listWorkOrders(),
      deviceOpsApi.getWorkOrderStats(),
      deviceOpsApi.listCalibrations(),
      deviceOpsApi.getCalibrationStats(),
      deviceOpsApi.calibrationDue(30),
      deviceOpsApi.listAssets(),
      deviceOpsApi.getOeeOverview(),
      deviceOpsApi.listOee(),
      deviceOpsApi.getOeeTrend(7),
      deviceOpsApi.getDowntimeLoss(),
      deviceOpsApi.getCostSummary(),
      deviceOpsApi.listDrg(),
    ]);
    const anyReal = [wo, wos, cal, ast, oeeOv, cost, drgRes].some(
      (r) => r.status === "fulfilled" && r.value.success,
    );
    setSource(anyReal ? "api" : "demo");
    if (wo.status === "fulfilled" && wo.value.success)
      setWorkOrders(wo.value.data?.items ?? []);
    if (wos.status === "fulfilled" && wos.value.success)
      setWoStats(wos.value.data ?? null);
    if (cal.status === "fulfilled" && cal.value.success)
      setCalibrations(cal.value.data?.items ?? []);
    if (cals.status === "fulfilled" && cals.value.success)
      setCalStats(cals.value.data ?? null);
    if (cald.status === "fulfilled" && cald.value.success)
      setCalDue(cald.value.data?.items ?? []);
    if (ast.status === "fulfilled" && ast.value.success)
      setAssets(ast.value.data?.items ?? []);
    if (oeeOv.status === "fulfilled" && oeeOv.value.success)
      setOeeOverview(oeeOv.value.data ?? null);
    if (oeeL.status === "fulfilled" && oeeL.value.success)
      setOeeList(oeeL.value.data?.items ?? []);
    if (oeeT.status === "fulfilled" && oeeT.value.success)
      setOeeTrend(oeeT.value.data?.items ?? []);
    if (dtl.status === "fulfilled" && dtl.value.success)
      setDowntimeLoss(dtl.value.data?.items ?? []);
    if (cost.status === "fulfilled" && cost.value.success)
      setCostSummary(cost.value.data ?? null);
    if (drgRes.status === "fulfilled" && drgRes.value.success)
      setDrg(drgRes.value.data ?? null);
    if (!anyReal) setError(t("w11Device.loadFailed"));
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreate = async () => {
    try {
      const values = await createForm.validateFields();
      const res = await deviceOpsApi.createWorkOrder(values);
      if (res.success) {
        message.success(t("w11Device.wo.created"));
        setCreateOpen(false);
        createForm.resetFields();
        void loadAll();
      } else {
        message.error(res.error?.message ?? t("w11Device.wo.createFailed"));
      }
    } catch {
      /* validation */
    }
  };

  const handleAdvance = async () => {
    if (!advanceWo || !advanceTo) return;
    const res = await deviceOpsApi.advanceWorkOrder(advanceWo.id, {
      to: advanceTo as WorkOrder["status"],
    });
    if (res.success) {
      message.success(t("w11Device.wo.advanced"));
      setAdvanceWo(null);
      setAdvanceTo("");
      void loadAll();
    } else {
      message.error(res.error?.message ?? t("w11Device.wo.advanceFailed"));
    }
  };

  const handleCreateCalibration = async () => {
    let values: {
      deviceId: string;
      kind: "calibration" | "certification";
      standard: string;
      lastDate?: dayjs.Dayjs;
      nextDue?: dayjs.Dayjs;
      result?: "pass" | "fail" | "pending";
      certNo?: string;
      lab?: string;
      operator?: string;
      notes?: string;
    };
    try {
      values = await calForm.validateFields();
    } catch {
      return;
    }
    const device = deviceOptions.find((d) => d.value === values.deviceId);
    setCalSaving(true);
    try {
      const res = await deviceOpsApi.createCalibration({
        deviceId: values.deviceId,
        deviceName: device?.label,
        kind: values.kind,
        standard: values.standard,
        lastDate: values.lastDate?.format("YYYY-MM-DD"),
        nextDue: values.nextDue?.format("YYYY-MM-DD"),
        result: values.result,
        certNo: values.certNo,
        lab: values.lab,
        operator: values.operator,
        notes: values.notes,
      });
      if (res.success) {
        message.success(t("tableActions.cal.createSuccess"));
        setCalCreateOpen(false);
        calForm.resetFields();
        void loadAll();
      } else {
        message.error(res.error?.message ?? t("tableActions.cal.createFailed"));
      }
    } catch (e) {
      message.error(
        e instanceof Error ? e.message : t("tableActions.cal.createFailed"),
      );
    } finally {
      setCalSaving(false);
    }
  };

  const openSchedule = async (asset: Asset) => {
    setScheduleAsset(asset);
    setSchedule(null);
    const res = await deviceOpsApi.getDepreciation(asset.id);
    if (res.success) setSchedule(res.data ?? null);
  };

  const handleRetire = async () => {
    if (!retireAsset) return;
    try {
      const values = await retireForm.validateFields();
      const res = await deviceOpsApi.requestRetirement(retireAsset.id, {
        type: values.type,
        reason: values.reason,
      });
      if (res.success) {
        message.success(t("w11Device.asset.retireSubmitted"));
        setRetireAsset(null);
        retireForm.resetFields();
        void loadAll();
      } else {
        message.error(res.error?.message ?? t("w11Device.loadFailed"));
      }
    } catch {
      /* validation */
    }
  };

  const openEditWo = (r: WorkOrder) => {
    setEditWo(r);
    woForm.setFieldsValue({
      title: r.title,
      description: r.description,
      priority: r.priority,
      assignee: r.assignee,
    });
  };

  const handleUpdateWo = async () => {
    if (!editWo) return;
    const values = await woForm.validateFields().catch(() => null);
    if (!values) return;
    setWoSaving(true);
    try {
      const res = await deviceOpsApi.updateWorkOrder(editWo.id, values);
      if (res.success) {
        message.success(t("orphanEp.device.woUpdated"));
        setEditWo(null);
        void loadAll();
      } else {
        message.error(
          res.error?.message ?? t("orphanEp.device.woUpdateFailed"),
        );
      }
    } catch (e) {
      message.error(
        e instanceof Error ? e.message : t("orphanEp.device.woUpdateFailed"),
      );
    } finally {
      setWoSaving(false);
    }
  };

  const openEditAsset = (r: Asset) => {
    setEditAsset(r);
    assetForm.setFieldsValue({
      category: r.category,
      vendor: r.vendor,
      procurementCost: r.procurementCost,
      warrantyEnd: r.warrantyEnd ? dayjs(r.warrantyEnd) : undefined,
      method: r.method,
      salvageRate: r.salvageRate,
      usefulLifeMonths: r.usefulLifeMonths,
      status: r.status,
    });
  };

  const handleUpdateAsset = async () => {
    if (!editAsset) return;
    const values = await assetForm.validateFields().catch(() => null);
    if (!values) return;
    setAssetSaving(true);
    try {
      const res = await deviceOpsApi.updateAsset(editAsset.id, {
        ...values,
        warrantyEnd: values.warrantyEnd
          ? values.warrantyEnd.format("YYYY-MM-DD")
          : undefined,
      });
      if (res.success) {
        message.success(t("orphanEp.device.assetUpdated"));
        setEditAsset(null);
        void loadAll();
      } else {
        message.error(
          res.error?.message ?? t("orphanEp.device.assetUpdateFailed"),
        );
      }
    } catch (e) {
      message.error(
        e instanceof Error ? e.message : t("orphanEp.device.assetUpdateFailed"),
      );
    } finally {
      setAssetSaving(false);
    }
  };

  // [v3.0.6.16-7] 设备台账写操作改走 deviceApi; 失败时抛错且不修改本地行
  const handleDeviceCreate = async (
    d: Omit<DeviceAccount, "id" | "totalExams" | "todayExams">,
  ) => {
    const res = await deviceApi.create({
      code: d.serial,
      name: d.name,
      modality: d.modality,
      manufacturer: d.manufacturer,
      location: d.room,
    });
    if (!res.success || !res.data) {
      throw new Error(
        res.error?.message ?? t("w9e.deviceManagement.saveFailed"),
      );
    }
    setDeviceAccounts((prev) => [
      { ...d, id: res.data!.id, totalExams: 0, todayExams: 0 },
      ...prev,
    ]);
  };
  const handleDeviceUpdate = async (
    id: string,
    patch: Partial<DeviceAccount>,
  ) => {
    const res = await deviceApi.update(id, {
      name: patch.name,
      modality: patch.modality,
      manufacturer: patch.manufacturer,
      location: patch.room,
    });
    if (!res.success) {
      throw new Error(
        res.error?.message ?? t("w9e.deviceManagement.saveFailed"),
      );
    }
    setDeviceAccounts((prev) =>
      prev.map((d) => (d.id === id ? { ...d, ...patch } : d)),
    );
  };
  const handleDeviceDelete = async (id: string) => {
    const res = await deviceApi.delete(id);
    if (!res.success) {
      message.error(res.error?.message ?? t("w9e.deviceManagement.saveFailed"));
      return;
    }
    setDeviceAccounts((prev) => prev.filter((d) => d.id !== id));
  };
  const handleDeviceToggle = (id: string, enabled: boolean) => {
    setDeviceAccounts((prev) =>
      prev.map((d) => (d.id === id ? { ...d, enabled } : d)),
    );
  };

  const woColumns = [
    { title: t("w11Device.wo.id"), dataIndex: "id", key: "id", width: 100 },
    {
      title: t("w11Device.wo.titleCol"),
      dataIndex: "title",
      key: "title",
      ellipsis: true,
    },
    {
      title: t("w11Device.wo.device"),
      dataIndex: "deviceName",
      key: "device",
      width: 200,
      ellipsis: true,
    },
    {
      title: t("w11Device.wo.kind"),
      dataIndex: "kind",
      key: "kind",
      width: 90,
      render: (v: string) => (
        <Tag>
          {t(
            v === "fault"
              ? "w11Device.wo.kindFault"
              : "w11Device.wo.kindMaintenance",
          )}
        </Tag>
      ),
    },
    {
      title: t("w11Device.wo.priority"),
      dataIndex: "priority",
      key: "priority",
      width: 80,
      render: (v: string) => (
        <Tag color={WO_PRI_COLOR[v] ?? "default"}>
          {t(WO_PRI_LABEL[v] ?? v)}
        </Tag>
      ),
    },
    {
      title: t("w11Device.wo.status"),
      dataIndex: "status",
      key: "status",
      width: 100,
      render: (v: string) => (
        <Tag color={WO_STATUS_COLOR[v] ?? "default"}>
          {t(WO_STATUS_LABEL[v] ?? v)}
        </Tag>
      ),
    },
    {
      title: t("w11Device.wo.assignee"),
      dataIndex: "assignee",
      key: "assignee",
      width: 90,
      render: (v: string) => v || t("w11Device.dash"),
    },
    {
      title: t("w11Device.wo.sla"),
      dataIndex: "slaState",
      key: "sla",
      width: 100,
      render: (v: string) => (
        <Tag color={SLA_COLOR[v] ?? "default"}>{t(SLA_LABEL[v] ?? v)}</Tag>
      ),
    },
    {
      title: t("w11Device.wo.dueAt"),
      dataIndex: "dueAt",
      key: "dueAt",
      width: 140,
      render: fmtDate,
    },
    {
      title: t("w11Device.wo.actions"),
      key: "actions",
      width: 160,
      render: (_: unknown, r: WorkOrder) => (
        <Space size={4}>
          <Button size="small" type="link" onClick={() => openEditWo(r)}>
            {t("orphanEp.device.editWo")}
          </Button>
          <Button
            size="small"
            type="link"
            disabled={r.nextStatuses.length === 0}
            onClick={() => {
              setAdvanceWo(r);
              setAdvanceTo(r.nextStatuses[0] ?? "");
            }}
          >
            {t("w11Device.wo.advance")}
          </Button>
        </Space>
      ),
    },
  ];

  const calColumns = [
    {
      title: t("w11Device.cal.device"),
      dataIndex: "deviceName",
      key: "device",
      ellipsis: true,
    },
    {
      title: t("w11Device.cal.kind"),
      dataIndex: "kind",
      key: "kind",
      width: 100,
      render: (v: string) => (
        <Tag color={v === "certification" ? "purple" : "blue"}>
          {t(
            v === "certification"
              ? "w11Device.cal.kindCertification"
              : "w11Device.cal.kindCalibration",
          )}
        </Tag>
      ),
    },
    {
      title: t("w11Device.cal.standard"),
      dataIndex: "standard",
      key: "standard",
      ellipsis: true,
    },
    {
      title: t("w11Device.cal.nextDue"),
      dataIndex: "nextDue",
      key: "nextDue",
      width: 120,
      render: (v: string) => String(v).slice(0, 10),
    },
    {
      title: t("w11Device.cal.result"),
      dataIndex: "result",
      key: "result",
      width: 100,
      render: (v: string) => {
        const color = v === "fail" ? "red" : v === "pass" ? "green" : "orange";
        const label =
          v === "fail"
            ? "w11Device.cal.resultFail"
            : v === "pass"
              ? "w11Device.cal.resultPass"
              : "w11Device.cal.resultPending";
        return <Tag color={color}>{t(label)}</Tag>;
      },
    },
    {
      title: t("w11Device.cal.dueState"),
      dataIndex: "dueState",
      key: "dueState",
      width: 110,
      render: (v: string) => (
        <Tag color={CAL_DUE_COLOR[v] ?? "default"}>
          {t(CAL_DUE_LABEL[v] ?? v)}
        </Tag>
      ),
    },
    {
      title: t("w11Device.cal.daysRemaining"),
      dataIndex: "daysRemaining",
      key: "days",
      width: 90,
      render: (v: number) => (
        <span
          style={{
            color:
              v < 0
                ? "var(--color-error-600)"
                : v <= 30
                  ? "var(--color-warning-600)"
                  : undefined,
          }}
        >
          {v}
        </span>
      ),
    },
    {
      title: t("w11Device.cal.certNo"),
      dataIndex: "certNo",
      key: "certNo",
      width: 150,
    },
    { title: t("w11Device.cal.lab"), dataIndex: "lab", key: "lab", width: 120 },
    {
      title: t("w11Device.wo.actions"),
      key: "actions",
      width: 90,
      render: (_: unknown, r: CalibrationRecord) => (
        <Button size="small" type="link" onClick={() => setCalViewTarget(r)}>
          {t("tableActions.cal.detail")}
        </Button>
      ),
    },
  ];

  const assetColumns = [
    {
      title: t("w11Device.asset.device"),
      dataIndex: "deviceName",
      key: "device",
      ellipsis: true,
    },
    {
      title: t("w11Device.asset.vendor"),
      dataIndex: "vendor",
      key: "vendor",
      width: 150,
    },
    {
      title: t("w11Device.asset.cost"),
      dataIndex: "procurementCost",
      key: "cost",
      width: 130,
      render: fmtMoney,
      sorter: (a: Asset, b: Asset) =>
        (a.procurementCost ?? 0) - (b.procurementCost ?? 0),
    },
    {
      title: t("w11Device.asset.bookValue"),
      dataIndex: "bookValue",
      key: "bookValue",
      width: 130,
      render: fmtMoney,
    },
    {
      title: t("w11Device.asset.accumulated"),
      dataIndex: "accumulatedDepreciation",
      key: "accumulated",
      width: 130,
      render: fmtMoney,
    },
    {
      title: t("w11Device.asset.method"),
      dataIndex: "method",
      key: "method",
      width: 130,
      render: (v: string) => (
        <Tag>
          {t(
            v === "declining"
              ? "w11Device.asset.declining"
              : "w11Device.asset.straightLine",
          )}
        </Tag>
      ),
    },
    {
      title: t("w11Device.asset.warrantyEnd"),
      dataIndex: "warrantyEnd",
      key: "warrantyEnd",
      width: 120,
      render: (v: string, r: Asset) => (
        <span
          style={{
            color:
              r.warrantyDaysRemaining < 0
                ? "var(--color-error-600)"
                : r.warrantyDaysRemaining <= 90
                  ? "var(--color-warning-600)"
                  : undefined,
          }}
        >
          {String(v).slice(0, 10)}
        </span>
      ),
    },
    {
      title: t("w11Device.asset.status"),
      dataIndex: "status",
      key: "status",
      width: 100,
      render: (v: string) => (
        <Tag color={ASSET_STATUS_COLOR[v] ?? "default"}>
          {t(ASSET_STATUS_LABEL[v] ?? v)}
        </Tag>
      ),
    },
    {
      title: t("w11Device.asset.actions"),
      key: "actions",
      width: 220,
      render: (_: unknown, r: Asset) => (
        <Space size={4}>
          <Button size="small" type="link" onClick={() => openEditAsset(r)}>
            {t("orphanEp.device.editAsset")}
          </Button>
          <Button size="small" type="link" onClick={() => void openSchedule(r)}>
            {t("w11Device.asset.viewSchedule")}
          </Button>
          <Button
            size="small"
            type="link"
            danger
            disabled={
              r.status === "scrapped" || r.retirementStatus === "pending"
            }
            onClick={() => {
              setRetireAsset(r);
              retireForm.setFieldsValue({ type: "retire", reason: "" });
            }}
          >
            {t("w11Device.asset.requestRetire")}
          </Button>
        </Space>
      ),
    },
  ];

  const oeeColumns = [
    {
      title: t("w11Device.oee.device"),
      dataIndex: "deviceName",
      key: "device",
      ellipsis: true,
    },
    { title: "Modality", dataIndex: "modality", key: "modality", width: 90 },
    {
      title: t("w11Device.oee.availability"),
      dataIndex: "availability",
      key: "availability",
      width: 120,
      render: (v: number) => (
        <Progress
          percent={v}
          size="small"
          strokeColor={
            v < 70 ? "var(--color-error-600)" : "var(--color-primary-600)"
          }
        />
      ),
    },
    {
      title: t("w11Device.oee.performance"),
      dataIndex: "performance",
      key: "performance",
      width: 120,
      render: (v: number) => (
        <Progress
          percent={v}
          size="small"
          strokeColor="var(--color-info-600)"
        />
      ),
    },
    {
      title: t("w11Device.oee.quality"),
      dataIndex: "quality",
      key: "quality",
      width: 120,
      render: (v: number) => (
        <Progress
          percent={v}
          size="small"
          strokeColor="var(--color-success-600)"
        />
      ),
    },
    {
      title: t("w11Device.oee.oee"),
      dataIndex: "oee",
      key: "oee",
      width: 90,
      sorter: (a: OeeDeviceLoss, b: OeeDeviceLoss) =>
        (a.oee ?? 0) - (b.oee ?? 0),
      render: (v: number) => (
        <span
          style={{
            fontWeight: 700,
            color:
              v >= 70
                ? "var(--color-success-600)"
                : v >= 50
                  ? "var(--color-warning-600)"
                  : "var(--color-error-600)",
          }}
        >
          {v}%
        </span>
      ),
    },
    {
      title: t("w11Device.oee.loss"),
      dataIndex: "downtimeMinutes",
      key: "downtime",
      width: 110,
      render: (v: number) => `${v} min`,
    },
  ];

  const trendData = useMemo(
    () => oeeTrend.map((p) => ({ ...p, label: p.date.slice(5) })),
    [oeeTrend],
  );
  const lossData = useMemo(
    () =>
      downtimeLoss.map((d) => ({
        name: (d.deviceName.split("(")[0] ?? d.deviceName).trim(),
        planned: d.loss.planned,
        unplanned: d.loss.unplanned,
        changeover: d.loss.changeover,
        idle: d.loss.idle,
        smallStop: d.loss.smallStop,
      })),
    [downtimeLoss],
  );

  const costColumns = [
    {
      title: t("w11Device.cost.modality"),
      dataIndex: "modality",
      key: "modality",
      width: 100,
    },
    {
      title: t("w11Device.cost.volume"),
      dataIndex: "volume",
      key: "volume",
      width: 100,
      render: (v: number) => v.toLocaleString(),
    },
    {
      title: t("w11Device.cost.revenue"),
      dataIndex: "revenue",
      key: "revenue",
      width: 130,
      render: fmtMoney,
    },
    {
      title: t("w11Device.cost.cost"),
      dataIndex: "cost",
      key: "cost",
      width: 130,
      render: fmtMoney,
    },
    {
      title: t("w11Device.cost.margin"),
      dataIndex: "margin",
      key: "margin",
      width: 130,
      render: (v: number) => (
        <span
          style={{
            color:
              v >= 0 ? "var(--color-success-600)" : "var(--color-error-600)",
          }}
        >
          {fmtMoney(v)}
        </span>
      ),
    },
    {
      title: t("w11Device.cost.marginPct"),
      dataIndex: "marginPct",
      key: "marginPct",
      width: 100,
      render: (v: number) => `${v}%`,
    },
    {
      title: t("w11Device.cost.unitCost"),
      dataIndex: "unitCost",
      key: "unitCost",
      width: 110,
      render: fmtMoney,
    },
  ];

  const drgColumns = [
    {
      title: t("w11Device.drg.code"),
      dataIndex: "drgCode",
      key: "code",
      width: 90,
    },
    {
      title: t("w11Device.drg.name"),
      dataIndex: "name",
      key: "name",
      ellipsis: true,
    },
    { title: t("w11Device.drg.mdc"), dataIndex: "mdc", key: "mdc", width: 100 },
    {
      title: t("w11Device.drg.weight"),
      dataIndex: "weight",
      key: "weight",
      width: 80,
    },
    {
      title: t("w11Device.drg.cases"),
      dataIndex: "cases",
      key: "cases",
      width: 80,
    },
    {
      title: t("w11Device.drg.totalWeight"),
      dataIndex: "totalWeight",
      key: "tw",
      width: 100,
      render: (v: number) => v.toLocaleString(),
    },
    {
      title: t("w11Device.drg.payment"),
      dataIndex: "payment",
      key: "payment",
      width: 130,
      render: fmtMoney,
    },
    {
      title: t("w11Device.cost.margin"),
      dataIndex: "margin",
      key: "margin",
      width: 130,
      render: (v: number) => (
        <span
          style={{
            color:
              v >= 0 ? "var(--color-success-600)" : "var(--color-error-600)",
          }}
        >
          {fmtMoney(v)}
        </span>
      ),
    },
    {
      title: t("w11Device.cost.marginPct"),
      dataIndex: "marginPct",
      key: "marginPct",
      width: 100,
      render: (v: number) => `${v}%`,
    },
  ];

  const workOrderTab = (
    <>
      <StatCardGrid
        minWidth={200}
        gap={16}
        style={{ marginBottom: "var(--space-4, 16px)" }}
      >
        <StatCard
          title={t("w11Device.wo.total")}
          value={woStats?.total ?? 0}
          loading={loading}
          color="primary"
          icon={<ClipboardList size={18} />}
        />
        <StatCard
          title={t("w11Device.wo.active")}
          value={woStats?.active ?? 0}
          loading={loading}
          color="primary"
          icon={<Activity size={18} />}
        />
        <StatCard
          title={t("w11Device.wo.overdue")}
          value={woStats?.overdue ?? 0}
          loading={loading}
          color="error"
          icon={<AlertTriangle size={18} />}
        />
        <StatCard
          title={t("w11Device.wo.slaCompliance")}
          value={woStats?.slaCompliancePct ?? 0}
          suffix="%"
          loading={loading}
          color="success"
          icon={<CheckCircle size={18} />}
        />
        <StatCard
          title={t("w11Device.wo.avgResolution")}
          value={woStats?.avgResolutionHours ?? 0}
          suffix="h"
          loading={loading}
          color="primary"
        />
        <StatCard
          title={t("w11Device.wo.partsCost")}
          value={woStats?.partsCost ?? 0}
          prefix="¥"
          loading={loading}
          color="warning"
          icon={<DollarSign size={18} />}
        />
      </StatCardGrid>
      <div style={{ marginBottom: "var(--space-3, 12px)" }}>
        <Button
          type="primary"
          icon={<ClipboardList size={14} />}
          onClick={() => setCreateOpen(true)}
        >
          {t("w11Device.wo.newWorkOrder")}
        </Button>
      </div>
      <DataTable
        rowKey="id"
        loading={loading}
        dataSource={workOrders}
        columns={woColumns}
        scroll={{ x: "max-content" }}
        pagination={{ pageSize: 10, showSizeChanger: false }}
        expandable={{
          expandedRowRender: (r: WorkOrder) => (
            <Space orientation="vertical" size={2} style={{ fontSize: 12 }}>
              <Text type="secondary">{r.description}</Text>
              <Text type="secondary">
                {t("w11Device.wo.timeline")}:{" "}
                {r.timeline
                  .map(
                    (e) =>
                      `${String(e.at).slice(5, 16)} ${t(WO_STATUS_LABEL[e.status] ?? "") || e.status}`,
                  )
                  .join(" → ")}
              </Text>
            </Space>
          ),
        }}
      />
    </>
  );

  const calibrationTab = (
    <>
      <StatCardGrid
        minWidth={200}
        gap={16}
        style={{ marginBottom: "var(--space-4, 16px)" }}
      >
        <StatCard
          title={t("w11Device.cal.total")}
          value={calStats?.total ?? 0}
          loading={loading}
          color="primary"
          icon={<ShieldCheck size={18} />}
        />
        <StatCard
          title={t("w11Device.cal.overdue")}
          value={calStats?.overdue ?? 0}
          loading={loading}
          color="error"
          icon={<AlertTriangle size={18} />}
        />
        <StatCard
          title={t("w11Device.cal.dueSoon")}
          value={calStats?.dueSoon ?? 0}
          loading={loading}
          color="warning"
        />
        <StatCard
          title={t("w11Device.cal.failureRate")}
          value={calStats?.failureRatePct ?? 0}
          suffix="%"
          loading={loading}
          color="primary"
          icon={<Gauge size={18} />}
        />
        <StatCard
          title={t("w11Device.cal.due")}
          value={calDue.length}
          loading={loading}
          color="primary"
        />
      </StatCardGrid>
      {calDue.length > 0 && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: "var(--space-3, 12px)" }}
          message={`${t("w11Device.cal.due")}: ${calDue.length}`}
          description={calDue
            .slice(0, 4)
            .map((c) => `${c.deviceName} · ${c.standard}`)
            .join("；")}
        />
      )}
      <div
        style={{
          display: "flex",
          justifyContent: "flex-end",
          marginBottom: "var(--space-3, 12px)",
        }}
      >
        <Button
          type="primary"
          size="small"
          icon={<ShieldCheck size={12} />}
          onClick={() => {
            calForm.resetFields();
            calForm.setFieldsValue({
              kind: "calibration",
              result: "pending",
              lastDate: dayjs(),
            });
            setCalCreateOpen(true);
          }}
        >
          {t("tableActions.cal.register")}
        </Button>
      </div>
      <DataTable
        rowKey="id"
        loading={loading}
        dataSource={calibrations}
        columns={calColumns}
        scroll={{ x: "max-content" }}
        pagination={{ pageSize: 10, showSizeChanger: false }}
      />
    </>
  );

  const assetTab = (
    <>
      <StatCardGrid
        minWidth={200}
        gap={16}
        style={{ marginBottom: "var(--space-4, 16px)" }}
      >
        <StatCard
          title={t("w11Device.asset.total")}
          value={assets.length}
          loading={loading}
          color="primary"
          icon={<Package size={18} />}
        />
        <StatCard
          title={t("w11Device.asset.procurement")}
          value={assets.reduce((s, a) => s + a.procurementCost, 0)}
          prefix="¥"
          loading={loading}
          color="primary"
          icon={<DollarSign size={18} />}
        />
        <StatCard
          title={t("w11Device.asset.bookValue")}
          value={assets.reduce((s, a) => s + a.bookValue, 0)}
          prefix="¥"
          loading={loading}
          color="success"
          icon={<DollarSign size={18} />}
        />
        <StatCard
          title={t("w11Device.asset.accumulated")}
          value={assets.reduce((s, a) => s + a.accumulatedDepreciation, 0)}
          prefix="¥"
          loading={loading}
          color="warning"
          icon={<DollarSign size={18} />}
        />
        <StatCard
          title={t("w11Device.asset.warrantyExpiring")}
          value={
            assets.filter(
              (a) =>
                a.warrantyDaysRemaining >= 0 && a.warrantyDaysRemaining <= 90,
            ).length
          }
          loading={loading}
          color="error"
          icon={<AlertTriangle size={18} />}
        />
      </StatCardGrid>
      <DataTable
        rowKey="id"
        loading={loading}
        dataSource={assets}
        columns={assetColumns}
        scroll={{ x: "max-content" }}
        pagination={{ pageSize: 10, showSizeChanger: false }}
      />
    </>
  );

  const oeeTab = (
    <>
      <StatCardGrid
        minWidth={200}
        gap={16}
        style={{ marginBottom: "var(--space-4, 16px)" }}
      >
        <StatCard
          title={t("w11Device.oee.avgOee")}
          value={oeeOverview?.avgOee ?? 0}
          suffix="%"
          loading={loading}
          color="primary"
          icon={<Gauge size={18} />}
        />
        <StatCard
          title={t("w11Device.oee.availability")}
          value={oeeOverview?.avgAvailability ?? 0}
          suffix="%"
          loading={loading}
          color="primary"
          icon={<Activity size={18} />}
        />
        <StatCard
          title={t("w11Device.oee.performance")}
          value={oeeOverview?.avgPerformance ?? 0}
          suffix="%"
          loading={loading}
          color="primary"
          icon={<Gauge size={18} />}
        />
        <StatCard
          title={t("w11Device.oee.quality")}
          value={oeeOverview?.avgQuality ?? 0}
          suffix="%"
          loading={loading}
          color="success"
          icon={<CheckCircle size={18} />}
        />
        <StatCard
          title={t("w11Device.oee.downtimeHours")}
          value={oeeOverview?.totalDowntimeHours ?? 0}
          suffix="h"
          loading={loading}
          color="error"
          icon={<AlertTriangle size={18} />}
        />
        <StatCard
          title={t("w11Device.oee.best")}
          value={oeeOverview?.bestDevice?.name ?? t("w11Device.dash")}
          loading={loading}
          color="success"
        />
      </StatCardGrid>
      <Row gutter={16} style={{ marginBottom: "var(--space-4, 16px)" }}>
        <Col span={12}>
          <Card size="small" title={t("w11Device.oee.trend")}>
            {trendData.length > 0 ? (
              <ChartContainer type="line" height={240}>
                <LineChart data={trendData} margin={chartDefaults.margin}>
                  <CartesianGrid {...chartDefaults.grid} />
                  <XAxis dataKey="label" {...chartDefaults.axis} />
                  <YAxis domain={[0, 100]} {...chartDefaults.axis} />
                  <RTooltip {...chartDefaults.tooltip} />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="oee"
                    name="OEE"
                    stroke="var(--color-primary-600)"
                    strokeWidth={2}
                  />
                  <Line
                    type="monotone"
                    dataKey="availability"
                    name={t("w11Device.oee.availability")}
                    stroke="var(--color-success-600)"
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="performance"
                    name={t("w11Device.oee.performance")}
                    stroke="var(--color-info-600)"
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="quality"
                    name={t("w11Device.oee.quality")}
                    stroke="var(--color-warning-600)"
                    dot={false}
                  />
                </LineChart>
              </ChartContainer>
            ) : (
              <Text type="secondary">{t("w11Device.noData")}</Text>
            )}
          </Card>
        </Col>
        <Col span={12}>
          <Card size="small" title={t("w11Device.oee.lossBreakdown")}>
            {lossData.length > 0 ? (
              <ChartContainer type="bar" height={240}>
                <BarChart data={lossData} margin={chartDefaults.margin}>
                  <CartesianGrid {...chartDefaults.grid} />
                  <XAxis dataKey="name" {...chartDefaults.axis} />
                  <YAxis {...chartDefaults.axis} />
                  <RTooltip {...chartDefaults.tooltip} />
                  <Legend />
                  <Bar
                    dataKey="planned"
                    stackId="a"
                    name={t("w11Device.oee.planned")}
                    fill="#93c5fd"
                  />
                  <Bar
                    dataKey="unplanned"
                    stackId="a"
                    name={t("w11Device.oee.unplanned")}
                    fill="var(--color-error-500)"
                  />
                  <Bar
                    dataKey="changeover"
                    stackId="a"
                    name={t("w11Device.oee.changeover")}
                    fill="var(--color-warning-500)"
                  />
                  <Bar
                    dataKey="idle"
                    stackId="a"
                    name={t("w11Device.oee.idle")}
                    fill="#a3a3a3"
                  />
                  <Bar
                    dataKey="smallStop"
                    stackId="a"
                    name={t("w11Device.oee.smallStop")}
                    fill="#8b5cf6"
                  />
                </BarChart>
              </ChartContainer>
            ) : (
              <Text type="secondary">{t("w11Device.noData")}</Text>
            )}
          </Card>
        </Col>
      </Row>
      <DataTable
        rowKey="deviceId"
        loading={loading}
        dataSource={oeeList}
        columns={oeeColumns}
        scroll={{ x: "max-content" }}
        pagination={false}
      />
    </>
  );

  const costTab = (
    <>
      <StatCardGrid
        minWidth={200}
        gap={16}
        style={{ marginBottom: "var(--space-4, 16px)" }}
      >
        <StatCard
          title={t("w11Device.cost.totalRevenue")}
          value={costSummary?.totalRevenue ?? 0}
          prefix="¥"
          loading={loading}
          color="primary"
          icon={<DollarSign size={18} />}
        />
        <StatCard
          title={t("w11Device.cost.totalCost")}
          value={costSummary?.totalCost ?? 0}
          prefix="¥"
          loading={loading}
          color="warning"
          icon={<DollarSign size={18} />}
        />
        <StatCard
          title={t("w11Device.cost.totalMargin")}
          value={costSummary?.margin.margin ?? 0}
          prefix="¥"
          loading={loading}
          color="success"
          icon={<DollarSign size={18} />}
        />
        <StatCard
          title={t("w11Device.cost.marginPct")}
          value={costSummary?.margin.marginPct ?? 0}
          suffix="%"
          loading={loading}
          color="primary"
          icon={<Gauge size={18} />}
        />
      </StatCardGrid>
      <Card
        size="small"
        title={t("w11Device.cost.byModality")}
        style={{ marginBottom: "var(--space-4, 16px)" }}
      >
        <DataTable
          rowKey="modality"
          loading={loading}
          dataSource={costSummary?.byModality ?? []}
          columns={costColumns}
          pagination={false}
          scroll={{ x: "max-content" }}
        />
      </Card>
      <Card
        size="small"
        title={t("w11Device.drg.title")}
        extra={
          <Text type="secondary">
            {t("w11Device.drg.baseRate")}: ¥{drg?.baseRate ?? 0}
          </Text>
        }
      >
        <DataTable
          rowKey="drgCode"
          loading={loading}
          dataSource={drg?.items ?? []}
          columns={drgColumns}
          pagination={false}
          scroll={{ x: "max-content" }}
        />
      </Card>
    </>
  );

  // [v3.0.6.16] v3 设备管理 Tab 内容 (DeviceAccount 台账 / 在线状态 / AE Title)
  const deviceManagementTab = (
    <div>
      <Space wrap size={8} style={{ marginBottom: "var(--space-3, 12px)" }}>
        <Select
          size="small"
          style={{ minWidth: 130 }}
          value={deviceModalityFilter}
          onChange={(v) => setDeviceModalityFilter(String(v))}
          options={[
            { value: "ALL", label: t("w11Device.filterAll") },
            { value: "CT", label: "CT" },
            { value: "MR", label: "MR" },
            { value: "DR", label: "DR" },
            { value: "US", label: "US" },
            { value: "MG", label: "MG" },
            { value: "DSA", label: "DSA" },
            { value: "NM", label: "NM" },
            { value: "PET", label: "PET" },
          ]}
        />
        <Select
          size="small"
          style={{ minWidth: 130 }}
          value={deviceStateFilter}
          onChange={(v) => setDeviceStateFilter(String(v))}
          options={[
            { value: "ALL", label: t("w11Device.filterAll") },
            { value: "IDLE", label: t("w9e.deviceManagement.stateIdle") },
            { value: "IN_USE", label: t("w9e.deviceManagement.stateBusy") },
            {
              value: "MAINTENANCE",
              label: t("w9e.deviceManagement.stateMaintenance"),
            },
            { value: "BROKEN", label: t("w9e.deviceManagement.stateBroken") },
            { value: "OFFLINE", label: t("w9e.deviceManagement.stateOffline") },
          ]}
        />
        {(deviceModalityFilter !== "ALL" || deviceStateFilter !== "ALL") && (
          <Button
            size="small"
            onClick={() => {
              setDeviceModalityFilter("ALL");
              setDeviceStateFilter("ALL");
            }}
          >
            {t("w11Device.filterReset")}
          </Button>
        )}
      </Space>
      {deviceListError && (
        <Alert
          type="warning"
          showIcon
          message={deviceListError}
          style={{ marginBottom: "var(--space-3, 12px)" }}
          action={
            <Button
              size="small"
              onClick={() => setDeviceReloadTick((n) => n + 1)}
            >
              {t("w11Device.retry")}
            </Button>
          }
        />
      )}
      <DeviceManagement
        devices={deviceAccounts}
        onCreate={handleDeviceCreate}
        onUpdate={handleDeviceUpdate}
        onDelete={handleDeviceDelete}
        onToggle={handleDeviceToggle}
      />
    </div>
  );

  return (
    <PageContainer
      maxWidth="full"
      padding="var(--space-6, 24px)"
      minHeight="calc(100dvh - 56px)"
      style={{ background: "var(--bg-card)" }}
    >
      <Card
        style={{
          background:
            "linear-gradient(135deg,#0f766e 0%,var(--color-primary-600) 100%)",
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
            <Wrench size={34} color="#fff" />
            <div>
              <div style={{ fontSize: 20, fontWeight: 800 }}>
                {t("w11Device.title")}
              </div>
              <div
                style={{
                  fontSize: 12,
                  opacity: 0.9,
                  marginTop: "var(--space-1, 4px)",
                }}
              >
                {t("w11Device.subtitle")}
              </div>
            </div>
          </Space>
          <Space>
            <Tag color={source === "api" ? "green" : "orange"}>
              {source === "api"
                ? t("w11Device.sourceApi")
                : t("w11Device.sourceDemo")}
            </Tag>
            <Button
              icon={<RefreshCw size={14} />}
              loading={loading}
              onClick={() => void loadAll()}
            >
              {t("w11Device.refresh")}
            </Button>
            <ExportButton
              data={() => workOrders}
              filename="device-ops-work-orders"
              label={t("w11Device.export")}
              size="small"
              formats={["csv", "json"]}
            />
          </Space>
        </div>
      </Card>

      {error && (
        <Alert
          type="warning"
          showIcon
          message={error}
          style={{ marginBottom: "var(--space-3, 12px)" }}
          action={
            <Button size="small" onClick={() => void loadAll()}>
              {t("w11Device.retry")}
            </Button>
          }
        />
      )}

      <Card>
        <Tabs
          items={[
            {
              key: "workOrders",
              label: (
                <>
                  <ClipboardList size={14} /> {t("w11Device.tabWorkOrders")}
                </>
              ),
              children: workOrderTab,
            },
            {
              key: "calibration",
              label: (
                <>
                  <ShieldCheck size={14} /> {t("w11Device.tabCalibration")}
                </>
              ),
              children: calibrationTab,
            },
            {
              key: "assets",
              label: (
                <>
                  <Package size={14} /> {t("w11Device.tabAssets")}
                </>
              ),
              children: assetTab,
            },
            {
              key: "oee",
              label: (
                <>
                  <Gauge size={14} /> {t("w11Device.tabOee")}
                </>
              ),
              children: oeeTab,
            },
            {
              key: "cost",
              label: (
                <>
                  <DollarSign size={14} /> {t("w11Device.tabCost")}
                </>
              ),
              children: costTab,
            },
            {
              key: "deviceAccounts",
              label: (
                <>
                  <Cpu size={14} /> {t("w11Device.tabDeviceMgmt")}
                </>
              ),
              children: deviceManagementTab,
            },
          ]}
        />
      </Card>

      <Modal
        title={t("w11Device.wo.newWorkOrder")}
        open={createOpen}
        onOk={() => void handleCreate()}
        onCancel={() => setCreateOpen(false)}
        okText={t("w11Device.wo.submit")}
        cancelText={t("w11Device.wo.cancel")}
        destroyOnHidden
      >
        <Form
          form={createForm}
          layout="vertical"
          initialValues={{
            kind: "fault",
            priority: "medium",
            deviceId: "CT-01",
          }}
        >
          <Form.Item
            name="kind"
            label={t("w11Device.wo.kind")}
            rules={[{ required: true }]}
          >
            <Select
              options={[
                { value: "fault", label: t("w11Device.wo.kindFault") },
                {
                  value: "maintenance",
                  label: t("w11Device.wo.kindMaintenance"),
                },
              ]}
            />
          </Form.Item>
          <Form.Item
            name="title"
            label={t("w11Device.wo.titleCol")}
            rules={[{ required: true, message: t("w11Device.wo.titleCol") }]}
          >
            <Input />
          </Form.Item>
          <Form.Item
            name="deviceId"
            label={t("w11Device.wo.device")}
            rules={[{ required: true }]}
          >
            <Select
              showSearch
              optionFilterProp="label"
              loading={deviceOptions.length === 0}
              options={deviceOptions}
            />
          </Form.Item>
          <Form.Item name="priority" label={t("w11Device.wo.priority")}>
            <Select
              options={["critical", "high", "medium", "low"].map((v) => ({
                value: v,
                label: t(WO_PRI_LABEL[v] ?? v),
              }))}
            />
          </Form.Item>
          <Form.Item name="assignee" label={t("w11Device.wo.assignee")}>
            <Input placeholder={t("w11Device.wo.assigneePlaceholder")} />
          </Form.Item>
          <Form.Item name="description" label={t("w11Device.wo.titleCol")}>
            <Input.TextArea
              rows={3}
              placeholder={t("w11Device.wo.descPlaceholder")}
            />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={`${t("w11Device.wo.advance")} · ${advanceWo?.id ?? ""}`}
        open={!!advanceWo}
        onOk={() => void handleAdvance()}
        onCancel={() => {
          setAdvanceWo(null);
          setAdvanceTo("");
        }}
        okText={t("w11Device.wo.advance")}
        cancelText={t("w11Device.wo.cancel")}
      >
        <Descriptions
          column={1}
          size="small"
          style={{ marginBottom: "var(--space-3, 12px)" }}
        >
          <Descriptions.Item label={t("w11Device.wo.titleCol")}>
            {advanceWo?.title}
          </Descriptions.Item>
          <Descriptions.Item label={t("w11Device.wo.status")}>
            {advanceWo
              ? t(WO_STATUS_LABEL[advanceWo.status] ?? advanceWo.status)
              : ""}
          </Descriptions.Item>
        </Descriptions>
        <Select
          style={{ width: "100%" }}
          value={advanceTo || undefined}
          onChange={setAdvanceTo}
          placeholder={t("w11Device.wo.advanceTo")}
          options={(advanceWo?.nextStatuses ?? []).map((s) => ({
            value: s,
            label: t(WO_STATUS_LABEL[s] ?? s),
          }))}
        />
      </Modal>

      <Drawer
        title={t("w11Device.asset.scheduleTitle", {
          name: scheduleAsset?.deviceName ?? "",
        })}
        open={!!scheduleAsset}
        onClose={() => {
          setScheduleAsset(null);
          setSchedule(null);
        }}
        width={720}
      >
        {schedule && (
          <>
            <Row gutter={16} style={{ marginBottom: "var(--space-3, 12px)" }}>
              <Col span={8}>
                <Statistic
                  title={t("w11Device.asset.cost")}
                  value={schedule.cost}
                  prefix="¥"
                />
              </Col>
              <Col span={8}>
                <Statistic
                  title={t("w11Device.asset.currentBookValue")}
                  value={schedule.currentBookValue}
                  prefix="¥"
                  styles={{ content: { color: "var(--color-success-600)" } }}
                />
              </Col>
              <Col span={8}>
                <Statistic
                  title={t("w11Device.asset.residual")}
                  value={schedule.residualValue}
                  prefix="¥"
                />
              </Col>
            </Row>
            <Text type="secondary">
              {t("w11Device.asset.method")}:{" "}
              {t(
                schedule.method === "declining"
                  ? "w11Device.asset.declining"
                  : "w11Device.asset.straightLine",
              )}{" "}
              · {schedule.usefulLifeMonths}
              {t("secondaryC.devComp.monthUnit")} ·{" "}
              {t("secondaryC.devComp.firstMonth")}{" "}
              {fmtMoney(schedule.firstMonthDepreciation)}
            </Text>
            <DataTable
              rowKey="month"
              style={{ marginTop: "var(--space-3, 12px)" }}
              pagination={{ pageSize: 12, showSizeChanger: false }}
              dataSource={schedule.schedule}
              columns={[
                {
                  title: t("w11Device.asset.month"),
                  dataIndex: "month",
                  key: "month",
                  width: 90,
                },
                {
                  title: t("w11Device.asset.opening"),
                  dataIndex: "openingValue",
                  key: "opening",
                  render: fmtMoney,
                },
                {
                  title: t("w11Device.asset.depreciation"),
                  dataIndex: "depreciation",
                  key: "depreciation",
                  render: fmtMoney,
                },
                {
                  title: t("w11Device.asset.accumulatedCol"),
                  dataIndex: "accumulated",
                  key: "accumulated",
                  render: fmtMoney,
                },
                {
                  title: t("w11Device.asset.closing"),
                  dataIndex: "closingValue",
                  key: "closing",
                  render: fmtMoney,
                },
              ]}
            />
          </>
        )}
        {!schedule && (
          <div style={{ textAlign: "center", padding: "var(--space-6, 24px)" }}>
            <Activity className="spin" />
            <Text type="secondary"> {t("w11Device.loading")}</Text>
          </div>
        )}
      </Drawer>

      <Modal
        title={`${t("w11Device.asset.requestRetire")} · ${retireAsset?.deviceName ?? ""}`}
        open={!!retireAsset}
        onOk={() => void handleRetire()}
        onCancel={() => setRetireAsset(null)}
        okText={t("w11Device.asset.submitRetire")}
        cancelText={t("w11Device.wo.cancel")}
        destroyOnHidden
      >
        <Form
          form={retireForm}
          layout="vertical"
          initialValues={{ type: "retire" }}
        >
          <Form.Item name="type" label={t("w11Device.wo.kind")}>
            <Select
              options={[
                { value: "retire", label: t("w11Device.asset.statusRetired") },
                { value: "scrap", label: t("w11Device.asset.statusScrapped") },
              ]}
            />
          </Form.Item>
          <Form.Item
            name="reason"
            label={t("w11Device.asset.retireReason")}
            rules={[
              { required: true, message: t("w11Device.asset.retireReason") },
            ]}
          >
            <Input.TextArea rows={3} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={t("tableActions.cal.registerTitle")}
        open={calCreateOpen}
        onOk={() => void handleCreateCalibration()}
        onCancel={() => setCalCreateOpen(false)}
        okText={t("tableActions.common.save")}
        cancelText={t("tableActions.common.cancel")}
        confirmLoading={calSaving}
        forceRender
        width={560}
      >
        <Form
          form={calForm}
          layout="vertical"
          initialValues={{ kind: "calibration", result: "pending" }}
        >
          <Form.Item
            name="deviceId"
            label={t("tableActions.cal.device")}
            rules={[
              { required: true, message: t("tableActions.cal.deviceRequired") },
            ]}
          >
            <Select
              showSearch
              optionFilterProp="label"
              loading={deviceOptions.length === 0}
              options={deviceOptions}
            />
          </Form.Item>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="kind" label={t("tableActions.cal.kind")}>
                <Select
                  options={[
                    {
                      value: "calibration",
                      label: t("tableActions.cal.kindCalibration"),
                    },
                    {
                      value: "certification",
                      label: t("tableActions.cal.kindCertification"),
                    },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="result" label={t("tableActions.cal.result")}>
                <Select
                  options={[
                    { value: "pass", label: t("tableActions.cal.pass") },
                    { value: "fail", label: t("tableActions.cal.fail") },
                    { value: "pending", label: t("tableActions.cal.pending") },
                  ]}
                />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item
            name="standard"
            label={t("tableActions.cal.standard")}
            rules={[
              {
                required: true,
                message: t("tableActions.cal.standardRequired"),
              },
            ]}
          >
            <Input />
          </Form.Item>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="lastDate" label={t("tableActions.cal.lastDate")}>
                <DatePicker style={{ width: "100%" }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="nextDue" label={t("tableActions.cal.nextDue")}>
                <DatePicker style={{ width: "100%" }} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="certNo" label={t("tableActions.cal.certNo")}>
                <Input />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="lab" label={t("tableActions.cal.lab")}>
                <Input />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="operator" label={t("tableActions.cal.operator")}>
            <Input />
          </Form.Item>
          <Form.Item name="notes" label={t("tableActions.cal.notes")}>
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>

      <Drawer
        title={t("tableActions.cal.viewTitle")}
        open={!!calViewTarget}
        onClose={() => setCalViewTarget(null)}
        width={560}
      >
        {calViewTarget && (
          <Descriptions column={1} size="small" bordered>
            <Descriptions.Item label={t("tableActions.cal.device")}>
              {calViewTarget.deviceName} ({calViewTarget.deviceId})
            </Descriptions.Item>
            <Descriptions.Item label={t("tableActions.cal.kind")}>
              {calViewTarget.kind === "certification"
                ? t("tableActions.cal.kindCertification")
                : t("tableActions.cal.kindCalibration")}
            </Descriptions.Item>
            <Descriptions.Item label={t("tableActions.cal.standard")}>
              {calViewTarget.standard}
            </Descriptions.Item>
            <Descriptions.Item label={t("tableActions.cal.lastDate")}>
              {calViewTarget.lastDate}
            </Descriptions.Item>
            <Descriptions.Item label={t("tableActions.cal.nextDue")}>
              {calViewTarget.nextDue}
            </Descriptions.Item>
            <Descriptions.Item label={t("tableActions.cal.result")}>
              <Tag
                color={
                  calViewTarget.result === "fail"
                    ? "red"
                    : calViewTarget.result === "pass"
                      ? "green"
                      : "orange"
                }
              >
                {calViewTarget.result === "fail"
                  ? t("tableActions.cal.fail")
                  : calViewTarget.result === "pass"
                    ? t("tableActions.cal.pass")
                    : t("tableActions.cal.pending")}
              </Tag>
            </Descriptions.Item>
            <Descriptions.Item label={t("tableActions.cal.dueState")}>
              {t(CAL_DUE_LABEL[calViewTarget.dueState] ?? "w11Device.dash")}
            </Descriptions.Item>
            <Descriptions.Item label={t("tableActions.cal.daysRemaining")}>
              {calViewTarget.daysRemaining}
            </Descriptions.Item>
            <Descriptions.Item label={t("tableActions.cal.certNo")}>
              {calViewTarget.certNo}
            </Descriptions.Item>
            <Descriptions.Item label={t("tableActions.cal.lab")}>
              {calViewTarget.lab}
            </Descriptions.Item>
            <Descriptions.Item label={t("tableActions.cal.operator")}>
              {calViewTarget.operator}
            </Descriptions.Item>
            <Descriptions.Item label={t("tableActions.cal.notes")}>
              {calViewTarget.notes || t("tableActions.common.notRecorded")}
            </Descriptions.Item>
          </Descriptions>
        )}
      </Drawer>

      <Modal
        title={`${t("orphanEp.device.editWoTitle")} · ${editWo?.id ?? ""}`}
        open={!!editWo}
        onOk={() => void handleUpdateWo()}
        onCancel={() => setEditWo(null)}
        okText={t("tableActions.common.save")}
        cancelText={t("tableActions.common.cancel")}
        confirmLoading={woSaving}
        destroyOnHidden
      >
        <Form form={woForm} layout="vertical">
          <Form.Item
            name="title"
            label={t("orphanEp.device.title")}
            rules={[
              { required: true, message: t("orphanEp.device.titleRequired") },
            ]}
          >
            <Input />
          </Form.Item>
          <Form.Item name="priority" label={t("orphanEp.device.priority")}>
            <Select
              options={["critical", "high", "medium", "low"].map((v) => ({
                value: v,
                label: t(WO_PRI_LABEL[v] ?? v),
              }))}
            />
          </Form.Item>
          <Form.Item name="assignee" label={t("orphanEp.device.assignee")}>
            <Input placeholder={t("w11Device.wo.assigneePlaceholder")} />
          </Form.Item>
          <Form.Item
            name="description"
            label={t("orphanEp.device.description")}
          >
            <Input.TextArea
              rows={3}
              placeholder={t("w11Device.wo.descPlaceholder")}
            />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={`${t("orphanEp.device.editAssetTitle")} · ${editAsset?.deviceName ?? ""}`}
        open={!!editAsset}
        onOk={() => void handleUpdateAsset()}
        onCancel={() => setEditAsset(null)}
        okText={t("tableActions.common.save")}
        cancelText={t("tableActions.common.cancel")}
        confirmLoading={assetSaving}
        destroyOnHidden
        width={560}
      >
        <Form form={assetForm} layout="vertical">
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="category" label={t("orphanEp.device.category")}>
                <Input />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="vendor" label={t("orphanEp.device.vendor")}>
                <Input />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="procurementCost"
                label={t("orphanEp.device.procurementCost")}
              >
                <InputNumber min={0} style={{ width: "100%" }} prefix="¥" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="warrantyEnd"
                label={t("orphanEp.device.warrantyEnd")}
              >
                <DatePicker style={{ width: "100%" }} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="method" label={t("orphanEp.device.method")}>
                <Select
                  options={[
                    {
                      value: "straight-line",
                      label: t("w11Device.asset.straightLine"),
                    },
                    {
                      value: "declining",
                      label: t("w11Device.asset.declining"),
                    },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="status" label={t("orphanEp.device.status")}>
                <Select
                  options={["in_use", "maintenance", "retired", "scrapped"].map(
                    (v) => ({
                      value: v,
                      label: t(ASSET_STATUS_LABEL[v] ?? v),
                    }),
                  )}
                />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="salvageRate"
                label={t("orphanEp.device.salvageRate")}
              >
                <InputNumber
                  min={0}
                  max={1}
                  step={0.01}
                  style={{ width: "100%" }}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="usefulLifeMonths"
                label={t("orphanEp.device.usefulLifeMonths")}
              >
                <InputNumber min={1} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>

      <div
        style={{
          marginTop: "var(--space-4, 16px)",
          fontSize: 12,
          color: "var(--text-muted, #94a3b8)",
        }}
      >
        <Space>
          <CheckCircle size={12} />
          {t("w11Device.subtitle")}
        </Space>
        <span style={{ marginLeft: "var(--space-4, 16px)" }}>
          <AlertTriangle size={12} /> {t("w11Device.wo.slaBreached")}:{" "}
          {workOrders.filter((w) => w.slaState === "breached").length}
        </span>
      </div>
    </PageContainer>
  );
}

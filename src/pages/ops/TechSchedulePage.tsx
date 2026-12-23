// @deprecated [v3.0.6.11-103 Wave 10] 重复页面精简合并: 本页已嵌入 SchedulePage "技师排班" Tab (src/pages/SchedulePage.tsx), 文件保留, 旧路由 /ops/tech-schedule 已 redirect → /schedule。功能未删除, 请勿单独继续扩展本页。
// G005 放射RIS系统 v3.0.6.11-99 Wave 6B (tech-schedule) - 技师排班管理
// 功能: 月历矩阵(日期×技师) + 统计卡 + 新建/批量生成/筛选 + 单元格操作(确认/换班/请假/编辑/删除)
import { useCallback, useEffect, useMemo, useState } from "react";
import dayjs from "dayjs";
import {
  Button,
  Empty,
  message,
  Modal,
  Select,
  Spin,
  Tag,
  Tooltip,
  DatePicker,
} from "antd";
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Coffee,
  Moon,
  Pencil,
  Plus,
  RefreshCw,
  Sun,
  UserPlus,
  Users,
  CalendarPlus,
  X,
  ArrowRightLeft,
  Play,
  Scale,
  TrendingUp,
} from "lucide-react";
import { techScheduleApi } from "../../services/api/techScheduleApi";
import type {
  TechCalendar,
  TechRoom,
  TechScheduleItem,
  TechShift,
  TechScheduleStatus,
  TechStats,
  TechTechnician,
} from "../../services/api/techScheduleApi";
// [W-D8] 技师排班规则: 轮转规则 / 计划生成与执行 / 工作量预测 / 均衡 (tech-v2.controller)
import {
  techV2Api,
  type RotationRule,
  type RotationPlan,
  type RotationAssignment,
  type WorkloadBalance,
  type WorkloadForecast,
} from "../../services/api/techV2Api";
import { invalidateApiCacheByPrefix } from "../../services/api/client";
import { DataTable, StatCard } from "../../components/common";
import { toneToAntd, statusColor } from "../../theme/statusTokens";
import { t } from "../../i18n/appI18n";

// ============================================================
// 样式常量 (ops 深色主题)
// ============================================================
const C = {
  bg: "var(--bg-primary, #0d1117)",
  panel: "var(--bg-card, #161b22)",
  border: "var(--border-default, #30363d)",
  text: "var(--text-primary, #f0f6fc)",
  textMid: "var(--text-muted, #8b949e)",
  textLight: "#6e7681",
  blue: "var(--color-primary-500)",
  green: "#4ade80",
  orange: "var(--color-warning-400)",
  red: "#f87171",
  purple: "#a78bfa",
  teal: "#2dd4bf",
};

const SHIFT_CONFIG: Record<
  TechShift,
  { label: string; color: string; icon: React.ReactNode }
> = {
  DAY: {
    label: "w9e.techSchedule.shiftDay",
    color: C.blue,
    icon: <Sun size={12} />,
  },
  NIGHT: {
    label: "w9e.techSchedule.shiftNight",
    color: C.purple,
    icon: <Moon size={12} />,
  },
  WEEKEND: {
    label: "w9e.techSchedule.shiftWeekend",
    color: C.orange,
    icon: <CalendarDays size={12} />,
  },
  BACKUP: {
    label: "w9e.techSchedule.shiftBackup",
    color: C.teal,
    icon: <Coffee size={12} />,
  },
};

const STATUS_CONFIG: Record<
  TechScheduleStatus,
  { label: string; color: string }
> = {
  SCHEDULED: { label: "w9e.techSchedule.statusScheduled", color: C.textMid },
  CONFIRMED: { label: "w9e.techSchedule.statusConfirmed", color: C.green },
  SWAPPED: { label: "w9e.techSchedule.statusSwapped", color: C.orange },
  ON_LEAVE: { label: "w9e.techSchedule.statusOnLeave", color: C.red },
};

const SHIFT_LIST: TechShift[] = ["DAY", "NIGHT", "WEEKEND", "BACKUP"];
const STATUS_LIST: TechScheduleStatus[] = [
  "SCHEDULED",
  "CONFIRMED",
  "SWAPPED",
  "ON_LEAVE",
];

const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const monthStr = (offsetMonth = 0) => {
  const d = new Date();
  d.setMonth(d.getMonth() + offsetMonth);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

const WEEKDAYS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

const EMPTY_STATS: TechStats = {
  month: monthStr(),
  totalShifts: 0,
  technicianCount: 0,
  leaveCount: 0,
  nightShiftCount: 0,
  weekendShiftCount: 0,
  backupShiftCount: 0,
  confirmedCount: 0,
  swappedCount: 0,
  byTechnician: [],
  byShift: [],
};

interface CreateForm {
  date: string;
  shift: TechShift;
  technicianId: string;
  roomId: string | null;
  notes: string;
}

const EMPTY_FORM: CreateForm = {
  date: todayStr(),
  shift: "DAY",
  technicianId: "",
  roomId: null,
  notes: "",
};

export default function TechSchedulePage() {
  const [loading, setLoading] = useState(true);
  const [dataSource, setDataSource] = useState<"api" | "demo">("demo");
  const [calendar, setCalendar] = useState<TechCalendar | null>(null);
  const [stats, setStats] = useState<TechStats>(EMPTY_STATS);
  const [technicians, setTechnicians] = useState<TechTechnician[]>([]);
  const [rooms, setRooms] = useState<TechRoom[]>([]);
  const [schedules, setSchedules] = useState<TechScheduleItem[]>([]);
  const [month, setMonth] = useState(monthStr());

  // 筛选
  const [filterDate, setFilterDate] = useState("");
  const [filterTech, setFilterTech] = useState("");
  const [filterStatus, setFilterStatus] = useState("");

  // 弹窗
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState<CreateForm>(EMPTY_FORM);
  const [batchOpen, setBatchOpen] = useState(false);
  const [batchForm, setBatchForm] = useState({
    startDate: todayStr(),
    endDate: todayStr(),
    pattern: ["DAY", "NIGHT", "BACKUP"] as TechShift[],
  });
  const [detail, setDetail] = useState<TechScheduleItem | null>(null);
  const [swapOpen, setSwapOpen] = useState(false);
  const [swapForm, setSwapForm] = useState({ targetTechId: "", reason: "" });
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaveReason, setLeaveReason] = useState("");
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState<CreateForm>(EMPTY_FORM);

  // [W-D8] 技师排班规则 (tech-v2): 轮转规则 / 计划 / 预测 / 均衡
  const [rotRules, setRotRules] = useState<RotationRule[]>([]);
  const [rotPlan, setRotPlan] = useState<RotationPlan | null>(null);
  const [rotForecast, setRotForecast] = useState<WorkloadForecast | null>(null);
  const [rotBalance, setRotBalance] = useState<WorkloadBalance | null>(null);
  const [rotLoading, setRotLoading] = useState(false);
  const [rotBusy, setRotBusy] = useState(false);
  const [rotStartDate, setRotStartDate] = useState(todayStr());
  const [rotDays, setRotDays] = useState(7);
  const [executedIds, setExecutedIds] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [calRes, statsRes, metaRes, listRes] = await Promise.all([
        techScheduleApi.calendar(month),
        techScheduleApi.stats(month),
        techScheduleApi.meta(),
        techScheduleApi.list({ month }),
      ]);
      if (
        !calRes.success ||
        !statsRes.success ||
        !metaRes.success ||
        !listRes.success
      )
        throw new Error("tech-schedule api failed");
      setCalendar(calRes.data);
      setStats(statsRes.data ?? EMPTY_STATS);
      setTechnicians(metaRes.data?.technicians ?? []);
      setRooms(metaRes.data?.rooms ?? []);
      setSchedules(listRes.data?.items ?? []);
      setDataSource("api");
    } catch {
      // 回退本地演示数据
      const demo = buildDemoData(month);
      setCalendar(demo.calendar);
      setStats(demo.stats);
      setTechnicians(demo.technicians);
      setRooms(demo.rooms);
      setSchedules(demo.schedules);
      setDataSource("demo");
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    void load();
  }, [load]);

  const afterMutate = () => {
    void invalidateApiCacheByPrefix("/tech-schedules");
    void load();
  };

  // ================= [W-D8] 轮转规则 / 计划 / 预测 / 均衡 =================
  const loadRotation = useCallback(async () => {
    setRotLoading(true);
    try {
      const [ruleRes, planRes, fcRes, balRes] = await Promise.all([
        techV2Api.rotationRules(),
        techV2Api.rotationPlan(),
        techV2Api.forecast({ days: 7 }),
        techV2Api.workloadBalance(),
      ]);
      if (ruleRes.success && Array.isArray(ruleRes.data))
        setRotRules(ruleRes.data);
      if (planRes.success && planRes.data) setRotPlan(planRes.data);
      if (fcRes.success && fcRes.data) setRotForecast(fcRes.data);
      if (balRes.success && balRes.data) setRotBalance(balRes.data);
    } catch {
      // 孤儿模块 (tech-v2) 不可用: 维持空态, 不打断排班日历
    }
    setRotLoading(false);
  }, []);

  useEffect(() => {
    void loadRotation();
  }, [loadRotation]);

  const handleGeneratePlan = async () => {
    if (!rotStartDate) {
      message.warning("请选择计划起始日期");
      return;
    }
    setRotBusy(true);
    try {
      const res = await techV2Api.generatePlan({
        startDate: rotStartDate,
        days: rotDays,
      });
      if (res.success && res.data) {
        setRotPlan(res.data);
        message.success(
          `轮转计划已生成: ${res.data.assignments.length} 条排班`,
        );
        const bal = await techV2Api.workloadBalance();
        if (bal.success && bal.data) setRotBalance(bal.data);
      } else {
        message.error(res.error?.message ?? "生成轮转计划失败");
      }
    } catch {
      message.error("生成轮转计划失败");
    } finally {
      setRotBusy(false);
    }
  };

  const handleExecuteAssignment = async (assignment: RotationAssignment) => {
    setRotBusy(true);
    try {
      const res = await techV2Api.executeAssignment(assignment.id);
      if (res.success && res.data) {
        setExecutedIds((prev) => new Set(prev).add(assignment.id));
        message.success(
          `已执行: ${assignment.technicianName} · ${assignment.date} ${t(SHIFT_CONFIG[assignment.shift]?.label ?? assignment.shift)}`,
        );
        const [planRes, balRes] = await Promise.all([
          techV2Api.rotationPlan(),
          techV2Api.workloadBalance(),
        ]);
        if (planRes.success && planRes.data) setRotPlan(planRes.data);
        if (balRes.success && balRes.data) setRotBalance(balRes.data);
      } else {
        message.error(res.error?.message ?? "执行轮转排班失败");
      }
    } catch {
      message.error("执行轮转排班失败");
    } finally {
      setRotBusy(false);
    }
  };

  const handleBalance = async () => {
    setRotBusy(true);
    try {
      const res = await techV2Api.workloadBalance();
      if (res.success && res.data) {
        setRotBalance(res.data);
        message.success(
          res.data.balanced
            ? `工作量已均衡 (极差 ${res.data.maxMinDiff})`
            : `仍存在差距 (极差 ${res.data.maxMinDiff}, 阈值 ${res.data.threshold})`,
        );
      } else {
        message.error(res.error?.message ?? "工作量均衡分析失败");
      }
    } catch {
      message.error("工作量均衡分析失败");
    } finally {
      setRotBusy(false);
    }
  };

  // ================= 新建 =================
  const handleCreate = async () => {
    if (!createForm.date || !createForm.technicianId) {
      message.warning(t("techSchedule.requiredDateTech"));
      return;
    }
    const res = await techScheduleApi.create({
      date: createForm.date,
      shift: createForm.shift,
      technicianId: createForm.technicianId,
      roomId: createForm.roomId,
      notes: createForm.notes || null,
    });
    if (res.success) {
      message.success(
        t("w9e.techSchedule.createdMsg", {
          name: res.data.technicianName,
          shift: t(SHIFT_CONFIG[res.data.shift].label),
        }),
      );
      setCreateOpen(false);
      setCreateForm(EMPTY_FORM);
      afterMutate();
    } else {
      message.error(res.error?.message ?? t("techSchedule.createFailed"));
    }
  };

  // ================= 批量生成 =================
  const handleBatch = async () => {
    if (
      !batchForm.startDate ||
      !batchForm.endDate ||
      batchForm.pattern.length === 0
    ) {
      message.warning(t("techSchedule.requiredBatch"));
      return;
    }
    const res = await techScheduleApi.batchCreate({
      startDate: batchForm.startDate,
      endDate: batchForm.endDate,
      shiftPattern: batchForm.pattern,
    });
    if (res.success) {
      message.success(
        t("w9e.techSchedule.batchDoneMsg", { count: res.data.count }),
      );
      setBatchOpen(false);
      afterMutate();
    } else {
      message.error(res.error?.message ?? t("techSchedule.batchFailed"));
    }
  };

  // ================= 确认 =================
  const handleConfirm = async (id: string) => {
    const res = await techScheduleApi.confirm(id);
    if (res.success) {
      message.success(t("techSchedule.confirmed"));
      setDetail(null);
      afterMutate();
    } else {
      message.error(res.error?.message ?? t("techSchedule.confirmFailed"));
    }
  };

  // ================= 换班 =================
  const handleSwap = async () => {
    if (!detail) return;
    if (!swapForm.targetTechId) {
      message.warning(t("techSchedule.requiredTargetTech"));
      return;
    }
    const res = await techScheduleApi.swap(detail.id, {
      targetTechId: swapForm.targetTechId,
      reason: swapForm.reason,
    });
    if (res.success) {
      message.success(
        t("w9e.techSchedule.swapDoneMsg", {
          source: res.data.source.technicianName,
          target: res.data.target.technicianName,
        }),
      );
      setSwapOpen(false);
      setDetail(null);
      setSwapForm({ targetTechId: "", reason: "" });
      afterMutate();
    } else {
      message.error(res.error?.message ?? t("techSchedule.swapFailed"));
    }
  };

  // ================= 请假 =================
  const handleLeave = async () => {
    if (!detail) return;
    if (!leaveReason.trim()) {
      message.warning(t("techSchedule.requiredLeaveReason"));
      return;
    }
    const res = await techScheduleApi.leave(detail.id, { reason: leaveReason });
    if (res.success) {
      message.warning(
        t("w9e.techSchedule.leaveNeedsCoverMsg", {
          name: res.data.technicianName,
        }),
      );
      setLeaveOpen(false);
      setDetail(null);
      setLeaveReason("");
      afterMutate();
    } else {
      message.error(res.error?.message ?? t("techSchedule.leaveFailed"));
    }
  };

  // ================= 编辑 =================
  const handleEdit = async () => {
    if (!detail) return;
    const res = await techScheduleApi.update(detail.id, {
      date: editForm.date,
      shift: editForm.shift,
      technicianId: editForm.technicianId,
      roomId: editForm.roomId,
      notes: editForm.notes || null,
    });
    if (res.success) {
      message.success(t("techSchedule.scheduleUpdated"));
      setEditOpen(false);
      setDetail(null);
      afterMutate();
    } else {
      message.error(res.error?.message ?? t("techSchedule.updateFailed"));
    }
  };

  // ================= 删除 =================
  const handleDelete = async (id: string) => {
    const res = await techScheduleApi.remove(id);
    if (res.success) {
      message.success(t("techSchedule.scheduleDeleted"));
      setDetail(null);
      afterMutate();
    } else {
      message.error(res.error?.message ?? t("techSchedule.deleteFailed"));
    }
  };

  // ================= 派生数据 =================
  const visibleTechs = useMemo(() => {
    const techs = filterTech
      ? technicians.filter((t) => t.id === filterTech)
      : technicians;
    return techs.length > 0 ? techs : technicians;
  }, [technicians, filterTech]);

  const cellFor = (
    date: string,
    techId: string,
  ): TechScheduleItem | undefined =>
    schedules.find((s) => s.date === date && s.technicianId === techId);

  const monthLabel = calendar?.month ?? month;

  const swapCandidates = useMemo(() => {
    if (!detail) return [];
    const sameDay = new Set(
      schedules
        .filter((s) => s.date === detail.date)
        .map((s) => s.technicianId),
    );
    return technicians.filter(
      (t) => t.id !== detail.technicianId && sameDay.has(t.id),
    );
  }, [detail, technicians, schedules]);

  const openCreateOn = (date: string) => {
    setCreateForm({ ...EMPTY_FORM, date });
    setCreateOpen(true);
  };

  return (
    <div
      data-testid="tech-schedule-page"
      style={{
        background: C.bg,
        color: C.text,
        fontSize: 14,
        fontFamily: '"Segoe UI",sans-serif',
      }}
    >
      {/* ================= 头部 ================= */}
      <div
        style={{
          background:
            "linear-gradient(135deg,var(--color-primary-800),#1e3a8a)",
          padding: "16px 24px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "var(--space-3, 12px)",
          }}
        >
          <CalendarDays size={24} />
          <span style={{ fontSize: 20, fontWeight: 600 }}>
            {t("techSchedule.title")}
          </span>
          <span
            style={{
              fontSize: 12,
              fontWeight: 600,
              padding: "2px 10px",
              borderRadius: 10,
              background:
                dataSource === "api"
                  ? "rgba(34,197,94,0.2)"
                  : "rgba(245,158,11,0.25)",
              color: dataSource === "api" ? C.green : C.orange,
              border: `1px solid ${dataSource === "api" ? "var(--color-success-500)" : "var(--color-warning-500)"}`,
            }}
          >
            {dataSource === "api"
              ? t("techSchedule.apiLive")
              : t("techSchedule.demoData")}
          </span>
        </div>
        <div
          style={{
            display: "flex",
            gap: "var(--space-2, 8px)",
            alignItems: "center",
          }}
        >
          <span style={{ fontSize: 12, color: "rgba(255,255,255,0.7)" }}>
            {t("techSchedule.headerHint")}
          </span>
          <span
            role="button"
            tabIndex={0}
            title={t("techSchedule.refreshData")}
            style={{ cursor: "pointer", display: "inline-flex" }}
            onClick={() => void load()}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                void load();
              }
            }}
          >
            <RefreshCw size={16} />
          </span>
        </div>
      </div>

      {/* ================= 统计卡 ================= */}
      <div style={{ padding: "20px 24px 0" }}>
        <div
          style={{
            display: "flex",
            gap: "var(--space-4, 16px)",
            flexWrap: "wrap",
          }}
        >
          {[
            {
              title: t("techSchedule.kpiMonthShifts"),
              value: stats.totalShifts,
              icon: <ClipboardList size={20} />,
              color: C.blue,
            },
            {
              title: t("techSchedule.kpiTechnicians"),
              value: stats.technicianCount,
              icon: <Users size={20} />,
              color: C.teal,
            },
            {
              title: t("techSchedule.kpiLeave"),
              value: stats.leaveCount,
              icon: <UserPlus size={20} />,
              color: C.red,
            },
            {
              title: t("techSchedule.kpiNight"),
              value: stats.nightShiftCount,
              icon: <Moon size={20} />,
              color: C.purple,
            },
          ].map((kpi) => (
            <div
              key={kpi.title}
              style={{
                flex: 1,
                minWidth: 180,
                background: C.panel,
                border: `1px solid ${C.border}`,
                borderRadius: 8,
                padding: "14px 18px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  marginBottom: "var(--space-2, 8px)",
                }}
              >
                <span style={{ fontSize: 12, color: C.textMid }}>
                  {kpi.title}
                </span>
                <span style={{ color: kpi.color }}>{kpi.icon}</span>
              </div>
              <div style={{ fontSize: 30, fontWeight: 700 }}>{kpi.value}</div>
            </div>
          ))}
        </div>
      </div>

      {/* ================= [W-D8] 技师排班规则 ================= */}
      <div style={{ padding: "20px 24px 0" }}>
        <div
          style={{
            background: C.panel,
            border: `1px solid ${C.border}`,
            borderRadius: 8,
            padding: "var(--space-4, 16px)",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "var(--space-3, 12px)",
              flexWrap: "wrap",
              marginBottom: "var(--space-3, 12px)",
            }}
          >
            <span
              style={{
                fontSize: 14,
                fontWeight: 600,
                display: "inline-flex",
                alignItems: "center",
                gap: "var(--space-2, 8px)",
              }}
            >
              <ClipboardList size={16} color={C.blue} /> 技师排班规则
            </span>
            <DatePicker
              size="small"
              value={rotStartDate ? dayjs(rotStartDate) : null}
              onChange={(d) => setRotStartDate(d ? d.format("YYYY-MM-DD") : "")}
              style={inputStyle}
              data-testid="rot-start-date"
            />
            <Select
              aria-label="轮转天数"
              size="small"
              value={rotDays}
              onChange={(v) => setRotDays(v)}
              style={{ width: 110 }}
              options={[3, 5, 7, 14].map((d) => ({
                value: d,
                label: `${d} 天`,
              }))}
            />
            <Button
              size="small"
              type="primary"
              icon={<Play size={14} />}
              loading={rotBusy}
              onClick={() => void handleGeneratePlan()}
            >
              生成计划
            </Button>
            <Button
              size="small"
              icon={<Scale size={14} />}
              loading={rotBusy}
              onClick={() => void handleBalance()}
            >
              工作量均衡
            </Button>
            <Button
              size="small"
              icon={<RefreshCw size={14} />}
              loading={rotLoading}
              onClick={() => void loadRotation()}
            >
              刷新
            </Button>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
              gap: "var(--space-3, 12px)",
              marginBottom: "var(--space-3, 12px)",
            }}
          >
            <StatCard
              title="轮转规则"
              value={rotRules.length}
              color="primary"
              icon={<ClipboardList size={18} />}
            />
            <StatCard
              title="计划排班"
              value={rotPlan?.assignments.length ?? 0}
              color="info"
              icon={<CalendarDays size={18} />}
            />
            <StatCard
              title="7 日预测总量"
              value={rotForecast ? Math.round(rotForecast.totals.value) : "-"}
              color="warning"
              icon={<TrendingUp size={18} />}
            />
            <StatCard
              title="工作量极差"
              value={rotBalance ? rotBalance.maxMinDiff : "-"}
              color={rotBalance?.balanced ? "success" : "error"}
              icon={<Scale size={18} />}
              sub={
                rotBalance
                  ? rotBalance.balanced
                    ? "已均衡"
                    : `阈值 ${rotBalance.threshold}`
                  : "未分析"
              }
            />
          </div>

          {/* ---- [W-D8] 工作量预测 ---- */}
          <div style={{ marginBottom: "var(--space-4, 16px)" }}>
            <div
              style={{
                fontSize: 14,
                fontWeight: 600,
                marginBottom: "var(--space-2, 8px)",
                display: "flex",
                alignItems: "center",
                gap: "var(--space-2, 8px)",
              }}
            >
              <TrendingUp size={16} color={C.teal} /> 工作量预测
              {rotForecast && (
                <span
                  style={{ fontSize: 12, color: C.textMid, fontWeight: 400 }}
                >
                  ({rotForecast.startDate} 起 {rotForecast.days} 天 ·{" "}
                  {rotForecast.model})
                </span>
              )}
            </div>
            {!rotForecast ? (
              <div
                style={{
                  fontSize: 12,
                  color: C.textMid,
                  padding: "var(--space-4, 16px)",
                }}
              >
                暂无预测数据
              </div>
            ) : (
              <div
                style={{
                  display: "flex",
                  gap: "var(--space-2, 8px)",
                  flexWrap: "wrap",
                }}
              >
                {rotForecast.daily.slice(0, 14).map((day) => {
                  const peak = Math.max(
                    rotForecast.totals.value,
                    ...rotForecast.daily.map((x) => x.value),
                    1,
                  );
                  return (
                    <div
                      key={day.date}
                      style={{
                        flex: "1 1 64px",
                        minWidth: 64,
                        textAlign: "center",
                      }}
                    >
                      <div style={{ fontSize: 12, color: C.textMid }}>
                        {day.weekday}
                      </div>
                      <div
                        style={{
                          height: 64,
                          display: "flex",
                          alignItems: "flex-end",
                          justifyContent: "center",
                        }}
                      >
                        <div
                          style={{
                            width: 14,
                            borderRadius: 3,
                            background: C.blue,
                            height: `${Math.max((day.value / peak) * 100, 4)}%`,
                            minHeight: 4,
                          }}
                          title={`${day.date}: ${day.value} (${day.lower}~${day.upper})`}
                        />
                      </div>
                      <div style={{ fontSize: 12, color: C.textMid }}>
                        {Math.round(day.value)}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* ---- [W-D8] 轮转规则表 ---- */}
          <div style={{ marginBottom: "var(--space-4, 16px)" }}>
            <div
              style={{
                fontSize: 14,
                fontWeight: 600,
                marginBottom: "var(--space-2, 8px)",
                display: "flex",
                alignItems: "center",
                gap: "var(--space-2, 8px)",
              }}
            >
              <ClipboardList size={16} color={C.purple} /> 轮转规则
            </div>
            <DataTable<RotationRule>
              dataSource={rotRules}
              rowKey="id"
              loading={rotLoading}
              exportFileName="tech-rotation-rules"
              emptyText="暂无轮转规则"
              columns={[
                { title: "规则", dataIndex: "name", key: "name" },
                {
                  title: "班次",
                  dataIndex: "shift",
                  key: "shift",
                  width: 110,
                  render: (v: RotationRule["shift"]) => (
                    <Tag color={SHIFT_CONFIG[v]?.color} style={{ margin: 0 }}>
                      {SHIFT_CONFIG[v]?.icon} {t(SHIFT_CONFIG[v]?.label ?? v)}
                    </Tag>
                  ),
                },
                {
                  title: "检查室",
                  key: "rooms",
                  width: 140,
                  render: (_v: unknown, r: RotationRule) =>
                    r.roomIds.join("、") || "-",
                },
                {
                  title: "最大连班",
                  dataIndex: "maxConsecutiveDays",
                  key: "maxConsecutiveDays",
                  width: 90,
                },
                {
                  title: "均衡权重",
                  dataIndex: "balanceWeight",
                  key: "balanceWeight",
                  width: 90,
                },
                {
                  title: "可排技师",
                  key: "techs",
                  width: 90,
                  render: (_v: unknown, r: RotationRule) =>
                    r.eligibleTechIds.length,
                },
                {
                  title: "技能矩阵",
                  key: "skills",
                  render: (_v: unknown, r: RotationRule) =>
                    Object.keys(r.skillMatrix).join("、") || "-",
                },
                {
                  title: "状态",
                  dataIndex: "enabled",
                  key: "enabled",
                  width: 80,
                  render: (v: boolean) => (
                    <Tag color={toneToAntd(v ? "active" : "disabled")}>
                      {v ? "启用" : "停用"}
                    </Tag>
                  ),
                },
              ]}
            />
          </div>

          {/* ---- [W-D8] 轮转计划 + 执行 ---- */}
          <div style={{ marginBottom: "var(--space-4, 16px)" }}>
            <div
              style={{
                fontSize: 14,
                fontWeight: 600,
                marginBottom: "var(--space-2, 8px)",
                display: "flex",
                alignItems: "center",
                gap: "var(--space-2, 8px)",
              }}
            >
              <CalendarDays size={16} color={C.orange} /> 轮转计划
              {rotPlan && (
                <span
                  style={{ fontSize: 12, color: C.textMid, fontWeight: 400 }}
                >
                  ({rotPlan.startDate} ~ {rotPlan.endDate} ·{" "}
                  {rotPlan.assignments.length} 条 · 跳过{" "}
                  {rotPlan.skipped.length})
                </span>
              )}
            </div>
            <DataTable<RotationAssignment>
              dataSource={rotPlan?.assignments ?? []}
              rowKey="id"
              loading={rotLoading}
              exportFileName="tech-rotation-plan"
              emptyText="点击「生成计划」产出轮转排班"
              columns={[
                { title: "日期", dataIndex: "date", key: "date", width: 110 },
                {
                  title: "班次",
                  dataIndex: "shift",
                  key: "shift",
                  width: 100,
                  render: (v: RotationAssignment["shift"]) => (
                    <Tag color={SHIFT_CONFIG[v]?.color} style={{ margin: 0 }}>
                      {SHIFT_CONFIG[v]?.icon} {t(SHIFT_CONFIG[v]?.label ?? v)}
                    </Tag>
                  ),
                },
                {
                  title: "检查室",
                  key: "room",
                  width: 130,
                  render: (_v: unknown, r: RotationAssignment) =>
                    r.roomName ?? r.roomId ?? "-",
                },
                {
                  title: "技师",
                  dataIndex: "technicianName",
                  key: "technicianName",
                  width: 100,
                },
                {
                  title: "预测负荷",
                  dataIndex: "predictedLoad",
                  key: "predictedLoad",
                  width: 90,
                },
                {
                  title: "累计前",
                  dataIndex: "accumulatedBefore",
                  key: "accumulatedBefore",
                  width: 80,
                },
                {
                  title: "依据",
                  dataIndex: "reason",
                  key: "reason",
                  ellipsis: true,
                },
                {
                  title: "操作",
                  key: "action",
                  width: 90,
                  render: (_v: unknown, r: RotationAssignment) =>
                    executedIds.has(r.id) ? (
                      <Tag color={toneToAntd("success")}>已执行</Tag>
                    ) : (
                      <Button
                        size="small"
                        type="link"
                        icon={<CheckCircle2 size={12} />}
                        loading={rotBusy}
                        onClick={() => void handleExecuteAssignment(r)}
                      >
                        执行
                      </Button>
                    ),
                },
              ]}
            />
          </div>

          {/* ---- [W-D8] 工作量均衡 ---- */}
          {rotBalance && (
            <div
              style={{
                padding: "var(--space-3, 12px)",
                border: `1px solid ${rotBalance.balanced ? "var(--color-success-500)" : "var(--color-warning-500)"}`,
                borderRadius: 8,
              }}
            >
              <div
                style={{
                  fontSize: 14,
                  fontWeight: 600,
                  marginBottom: "var(--space-2, 8px)",
                  display: "flex",
                  alignItems: "center",
                  gap: "var(--space-2, 8px)",
                }}
              >
                <Scale size={16} color={C.blue} /> 工作量均衡
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: statusColor(
                      rotBalance.balanced ? "success" : "warning",
                    ),
                  }}
                >
                  极差 {rotBalance.maxMinDiff} / 阈值 {rotBalance.threshold} ·{" "}
                  {rotBalance.balanced ? "已均衡" : "待调整"}
                </span>
              </div>
              <div
                style={{
                  display: "flex",
                  gap: "var(--space-2, 8px)",
                  flexWrap: "wrap",
                }}
              >
                {rotBalance.perTechnician.map((p) => (
                  <span
                    key={p.technicianId}
                    style={{
                      fontSize: 12,
                      color: C.text,
                      background: "var(--bg-deep)",
                      border: `1px solid ${C.border}`,
                      borderRadius: 6,
                      padding: "3px 8px",
                    }}
                  >
                    {p.technicianName} · 累计 {p.cumulativeLoad} · 夜班{" "}
                    {p.nights} · 排班 {p.assignmentCount}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ================= 工具栏 ================= */}
      <div
        style={{
          padding: "var(--space-4, 16px)",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "var(--space-4, 16px)",
          flexWrap: "wrap",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "var(--space-3, 12px)",
          }}
        >
          <Button
            aria-label="上一页"
            size="small"
            icon={<ChevronLeft size={14} />}
            onClick={() => setMonth(shiftMonth(month, -1))}
          />
          <span
            style={{
              fontSize: 14,
              fontWeight: 600,
              minWidth: 90,
              textAlign: "center",
            }}
          >
            {monthLabel}
          </span>
          <Button
            aria-label="下一页"
            size="small"
            icon={<ChevronRight size={14} />}
            onClick={() => setMonth(shiftMonth(month, 1))}
          />
          <Button size="small" onClick={() => setMonth(monthStr())}>
            {t("techSchedule.thisMonth")}
          </Button>
        </div>
        <div
          style={{
            display: "flex",
            gap: "var(--space-3, 12px)",
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          <DatePicker
            size="small"
            value={filterDate ? dayjs(filterDate) : null}
            onChange={(d) => setFilterDate(d ? d.format("YYYY-MM-DD") : "")}
            style={inputStyle}
            data-testid="ts-filter-date"
          />
          <Select
            aria-label={t("techSchedule.allTechnicians")}
            size="small"
            placeholder={t("techSchedule.allTechnicians")}
            value={filterTech || undefined}
            onChange={(v) => setFilterTech(v ?? "")}
            allowClear
            style={{ width: 140 }}
            options={technicians.map((t) => ({ value: t.id, label: t.name }))}
          />
          <Select
            aria-label={t("techSchedule.allStatus")}
            size="small"
            placeholder={t("techSchedule.allStatus")}
            value={filterStatus || undefined}
            onChange={(v) => setFilterStatus(v ?? "")}
            allowClear
            style={{ width: 130 }}
            options={STATUS_LIST.map((s) => ({
              value: s,
              label: t(STATUS_CONFIG[s].label),
            }))}
          />
          <Button
            size="small"
            type="primary"
            icon={<Plus size={14} />}
            onClick={() => {
              setCreateForm({ ...EMPTY_FORM });
              setCreateOpen(true);
            }}
          >
            {t("techSchedule.createSchedule")}
          </Button>
          <Button
            size="small"
            icon={<CalendarPlus size={14} />}
            onClick={() => setBatchOpen(true)}
          >
            {t("techSchedule.batchGenerate")}
          </Button>
        </div>
      </div>

      {/* ================= 月历矩阵 ================= */}
      <div style={{ padding: "0 24px 24px" }}>
        <div
          style={{
            background: C.panel,
            border: `1px solid ${C.border}`,
            borderRadius: 8,
            overflow: "hidden",
          }}
        >
          <Spin spinning={loading}>
            {calendar && (
              <div style={{ overflowX: "auto" }}>
                <table
                  style={{
                    borderCollapse: "collapse",
                    width: "100%",
                    minWidth: 1200,
                    fontSize: 12,
                  }}
                >
                  <thead>
                    <tr style={{ background: "#0f141b" }}>
                      <th style={thStyle}>{t("techSchedule.technician")}</th>
                      {calendar.days.map((d) => {
                        const weekend =
                          d.weekday === "周日" || d.weekday === "周六";
                        const isFiltered = filterDate && d.date !== filterDate;
                        return (
                          <th
                            key={d.date}
                            style={{
                              ...thStyle,
                              minWidth: 64,
                              background: isFiltered
                                ? "#1a1f27"
                                : d.isToday
                                  ? "rgba(59,130,246,0.18)"
                                  : weekend
                                    ? "#1c2129"
                                    : "#0f141b",
                            }}
                          >
                            <div
                              style={{
                                fontWeight: 600,
                                color: d.isToday
                                  ? C.blue
                                  : weekend
                                    ? C.orange
                                    : C.text,
                              }}
                            >
                              {d.date.slice(8)}
                            </div>
                            <div
                              style={{
                                fontSize: 12,
                                fontWeight: 400,
                                color: d.isToday ? C.blue : C.textMid,
                              }}
                            >
                              {d.weekday}
                            </div>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {visibleTechs.map((tech, rowIdx) => (
                      <tr
                        key={tech.id}
                        style={{
                          background: rowIdx % 2 === 0 ? C.panel : "#12171f",
                        }}
                      >
                        <td
                          style={{
                            ...tdStyle,
                            background: "#0f141b",
                            position: "sticky",
                            left: 0,
                            minWidth: 110,
                          }}
                        >
                          <div style={{ fontWeight: 500, color: C.text }}>
                            {tech.name}
                          </div>
                          <div style={{ fontSize: 12, color: C.textLight }}>
                            {tech.group}
                          </div>
                        </td>
                        {calendar.days.map((d) => {
                          const isFiltered =
                            filterDate && d.date !== filterDate;
                          const item = cellFor(d.date, tech.id);
                          const statusOk = filterStatus
                            ? item?.status === filterStatus
                            : true;
                          const dim = isFiltered || (filterStatus && !statusOk);
                          const weekend =
                            d.weekday === "周日" || d.weekday === "周六";
                          return (
                            <td
                              key={d.date}
                              style={{
                                ...tdStyle,
                                textAlign: "center",
                                background: dim
                                  ? "#1a1f27"
                                  : weekend
                                    ? "#1c2129"
                                    : "transparent",
                                cursor: "pointer",
                              }}
                              onClick={() => {
                                if (item) setDetail(item);
                                else if (!isFiltered) openCreateOn(d.date);
                              }}
                              title={
                                item
                                  ? `${tech.name} ${t(SHIFT_CONFIG[item.shift].label)} (${t(STATUS_CONFIG[item.status].label)})`
                                  : t("w9e.techSchedule.addScheduleTitle", {
                                      name: tech.name,
                                      date: d.date,
                                    })
                              }
                            >
                              {item ? (
                                <div
                                  style={{
                                    display: "flex",
                                    flexDirection: "column",
                                    alignItems: "center",
                                    gap: 3,
                                    opacity: statusOk ? 1 : 0.35,
                                  }}
                                >
                                  <Tag
                                    color={SHIFT_CONFIG[item.shift].color}
                                    style={{
                                      margin: 0,
                                      fontSize: 12,
                                      borderRadius: 4,
                                    }}
                                  >
                                    {SHIFT_CONFIG[item.shift].icon}{" "}
                                    {t(SHIFT_CONFIG[item.shift].label)}
                                  </Tag>
                                  <span
                                    style={{
                                      fontSize: 12,
                                      color: STATUS_CONFIG[item.status].color,
                                      fontWeight: 500,
                                    }}
                                  >
                                    {t(STATUS_CONFIG[item.status].label)}
                                  </span>
                                  {item.roomName && (
                                    <span
                                      style={{
                                        fontSize: 12,
                                        color: C.textLight,
                                      }}
                                    >
                                      {item.roomName}
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span
                                  style={{ color: C.textLight, fontSize: 12 }}
                                >
                                  -
                                </span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                    {visibleTechs.length === 0 && (
                      <tr>
                        <td
                          colSpan={calendar.days.length + 1}
                          style={{
                            ...tdStyle,
                            textAlign: "center",
                            color: C.textMid,
                            padding: "var(--space-6, 24px)",
                          }}
                        >
                          {t("techSchedule.noTechnicianData")}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
            {!calendar && !loading && (
              <Empty
                description={t("techSchedule.noCalendarData")}
                style={{ padding: "var(--space-10, 40px)" }}
              />
            )}
          </Spin>
        </div>

        {/* 图例 */}
        <div
          style={{
            marginTop: "var(--space-3, 12px)",
            padding: "10px 16px",
            background: C.panel,
            border: `1px solid ${C.border}`,
            borderRadius: 8,
            display: "flex",
            gap: 18,
            flexWrap: "wrap",
            alignItems: "center",
          }}
        >
          <span style={{ fontSize: 12, color: C.textMid, fontWeight: 500 }}>
            {t("techSchedule.shiftLegend")}
          </span>
          {SHIFT_LIST.map((s) => (
            <span
              key={s}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
                fontSize: 12,
                color: SHIFT_CONFIG[s].color,
              }}
            >
              {SHIFT_CONFIG[s].icon}
              {t(SHIFT_CONFIG[s].label)}
            </span>
          ))}
          <span style={{ borderLeft: `1px solid ${C.border}`, height: 16 }} />
          {STATUS_LIST.map((s) => (
            <span
              key={s}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
                fontSize: 12,
                color: STATUS_CONFIG[s].color,
              }}
            >
              {t(STATUS_CONFIG[s].label)}
            </span>
          ))}
          <span
            style={{ marginLeft: "auto", fontSize: 12, color: C.textLight }}
          >
            {t("techSchedule.cellHint")}
          </span>
        </div>
      </div>

      {/* ================= 技师班次分布 ================= */}
      <div style={{ padding: "0 24px 24px" }}>
        <div
          style={{
            background: C.panel,
            border: `1px solid ${C.border}`,
            borderRadius: 8,
            padding: "var(--space-4, 16px)",
          }}
        >
          <div
            style={{
              fontSize: 14,
              fontWeight: 600,
              marginBottom: "var(--space-3, 12px)",
              display: "flex",
              alignItems: "center",
              gap: "var(--space-2, 8px)",
            }}
          >
            <Users size={16} color={C.teal} />{" "}
            {t("techSchedule.techShiftDistribution")} ({monthLabel})
          </div>
          {stats.byTechnician.length === 0 ? (
            <Empty
              description={t("techSchedule.noMonthlySchedule")}
              image={Empty.PRESENTED_IMAGE_SIMPLE}
            />
          ) : (
            <DataTable
              dataSource={stats.byTechnician}
              rowKey="technicianId"
              pagination={false}
              columns={[
                {
                  title: t("techSchedule.technician"),
                  dataIndex: "technicianName",
                  render: (v: string) => (
                    <span style={{ color: C.text }}>{v}</span>
                  ),
                },
                {
                  title: t("techSchedule.shiftCount"),
                  dataIndex: "count",
                  align: "center",
                  render: (v: number) => (
                    <span style={{ color: C.text }}>{v}</span>
                  ),
                },
                {
                  title: t("techSchedule.kpiNight"),
                  dataIndex: "nights",
                  align: "center",
                  render: (v: number) => (
                    <span style={{ color: C.purple }}>{v}</span>
                  ),
                },
                {
                  title: t("techSchedule.kpiLeave"),
                  dataIndex: "leaves",
                  align: "center",
                  render: (v: number) => (
                    <span style={{ color: C.red }}>{v}</span>
                  ),
                },
                {
                  title: t("techSchedule.share"),
                  key: "share",
                  render: (
                    _: unknown,
                    row: TechStats["byTechnician"][number],
                  ) => {
                    const pct =
                      stats.totalShifts > 0
                        ? Math.round((row.count / stats.totalShifts) * 100)
                        : 0;
                    return (
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "var(--space-2, 8px)",
                        }}
                      >
                        <div
                          style={{
                            flex: 1,
                            maxWidth: 240,
                            height: 6,
                            borderRadius: 3,
                            background: "#1c2129",
                          }}
                        >
                          <div
                            style={{
                              width: `${pct}%`,
                              height: 6,
                              borderRadius: 3,
                              background: C.blue,
                            }}
                          />
                        </div>
                        <span style={{ color: C.textMid, width: 36 }}>
                          {pct}%
                        </span>
                      </div>
                    );
                  },
                },
              ]}
            />
          )}
        </div>
      </div>

      {/* ================= 排班详情/操作弹窗 ================= */}
      <Modal
        title={
          detail
            ? t("w9e.techSchedule.detailTitle", {
                date: detail.date,
                shift: t(SHIFT_CONFIG[detail.shift]?.label ?? detail.shift),
              })
            : ""
        }
        open={!!detail}
        onCancel={() => setDetail(null)}
        footer={null}
        width={420}
        destroyOnClose
      >
        {detail && (
          <div>
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: "var(--space-3, 12px)",
                marginBottom: "var(--space-4, 16px)",
              }}
            >
              {[
                {
                  label: t("techSchedule.technician"),
                  value: detail.technicianName,
                },
                {
                  label: t("techSchedule.examRoom"),
                  value: detail.roomName ?? t("techSchedule.unassigned"),
                },
                {
                  label: t("techSchedule.status"),
                  value: t(
                    STATUS_CONFIG[detail.status]?.label ?? detail.status,
                  ),
                },
                { label: t("techSchedule.notes"), value: detail.notes ?? "-" },
              ].map((f) => (
                <div key={f.label} style={{ minWidth: 140 }}>
                  <div style={{ fontSize: 12, color: C.textMid }}>
                    {f.label}
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 500 }}>{f.value}</div>
                </div>
              ))}
              {detail.swapReason && (
                <div style={{ minWidth: 200 }}>
                  <div style={{ fontSize: 12, color: C.textMid }}>
                    {t("techSchedule.swapReason")}
                  </div>
                  <div style={{ fontSize: 12, color: C.orange }}>
                    {detail.swapReason}
                  </div>
                </div>
              )}
              {detail.leaveReason && (
                <div style={{ minWidth: 200 }}>
                  <div style={{ fontSize: 12, color: C.textMid }}>
                    {t("techSchedule.leaveReason")}
                  </div>
                  <div style={{ fontSize: 12, color: C.red }}>
                    {detail.leaveReason}
                  </div>
                </div>
              )}
            </div>
            <div
              style={{
                display: "flex",
                gap: "var(--space-2, 8px)",
                flexWrap: "wrap",
              }}
            >
              {detail.status !== "CONFIRMED" &&
                detail.status !== "ON_LEAVE" && (
                  <Tooltip title={t("techSchedule.confirmThis")}>
                    <Button
                      size="small"
                      type="primary"
                      icon={<CheckCircle2 size={14} />}
                      onClick={() => void handleConfirm(detail.id)}
                    >
                      {t("techSchedule.confirm")}
                    </Button>
                  </Tooltip>
                )}
              <Tooltip title={t("techSchedule.swapWithTarget")}>
                <Button
                  size="small"
                  icon={<ArrowRightLeft size={14} />}
                  onClick={() => {
                    setSwapForm({ targetTechId: "", reason: "" });
                    setSwapOpen(true);
                  }}
                >
                  {t("techSchedule.swap")}
                </Button>
              </Tooltip>
              <Tooltip title={t("techSchedule.registerLeave")}>
                <Button
                  size="small"
                  icon={<UserPlus size={14} />}
                  onClick={() => {
                    setLeaveReason("");
                    setLeaveOpen(true);
                  }}
                >
                  {t("techSchedule.leave")}
                </Button>
              </Tooltip>
              <Button
                size="small"
                icon={<Pencil size={14} />}
                onClick={() => {
                  setEditForm({
                    date: detail.date,
                    shift: detail.shift,
                    technicianId: detail.technicianId,
                    roomId: detail.roomId,
                    notes: detail.notes ?? "",
                  });
                  setEditOpen(true);
                }}
              >
                {t("techSchedule.edit")}
              </Button>
              <Button
                size="small"
                danger
                icon={<X size={14} />}
                onClick={() => void handleDelete(detail.id)}
              >
                {t("techSchedule.delete")}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* ================= 新建排班弹窗 ================= */}
      <Modal
        title={t("techSchedule.createScheduleTitle")}
        open={createOpen}
        onCancel={() => setCreateOpen(false)}
        onOk={() => void handleCreate()}
        width={420}
        destroyOnClose
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-3, 12px)",
            paddingTop: "var(--space-2, 8px)",
          }}
        >
          <label style={labelStyle}>{t("techSchedule.date")}</label>
          <DatePicker
            size="small"
            value={createForm.date ? dayjs(createForm.date) : null}
            onChange={(d) =>
              setCreateForm({
                ...createForm,
                date: d ? d.format("YYYY-MM-DD") : "",
              })
            }
            style={inputStyle}
            data-testid="ts-create-date"
          />
          <label style={labelStyle}>{t("techSchedule.shift")}</label>
          <Select
            aria-label={t("techSchedule.shift")}
            size="small"
            value={createForm.shift}
            onChange={(v) => setCreateForm({ ...createForm, shift: v })}
            style={{ width: "100%" }}
            options={SHIFT_LIST.map((s) => ({
              value: s,
              label: `${t(SHIFT_CONFIG[s].label)} (${s})`,
            }))}
          />
          <label style={labelStyle}>{t("techSchedule.technician")}</label>
          <Select
            aria-label={t("techSchedule.technician")}
            size="small"
            placeholder={t("techSchedule.selectTechnician")}
            value={createForm.technicianId || undefined}
            onChange={(v) => setCreateForm({ ...createForm, technicianId: v })}
            style={{ width: "100%" }}
            options={technicians.map((tech) => ({
              value: tech.id,
              label: t("w9e.techSchedule.techOption", {
                name: tech.name,
                group: tech.group,
              }),
            }))}
          />
          <label style={labelStyle}>{t("techSchedule.examRoom")}</label>
          <Select
            aria-label={t("techSchedule.examRoom")}
            size="small"
            placeholder={t("techSchedule.optional")}
            value={createForm.roomId ?? undefined}
            onChange={(v) =>
              setCreateForm({ ...createForm, roomId: v ?? null })
            }
            allowClear
            style={{ width: "100%" }}
            options={rooms.map((r) => ({ value: r.id, label: r.name }))}
          />
          <label style={labelStyle}>{t("techSchedule.notes")}</label>
          <input
            type="text"
            value={createForm.notes}
            onChange={(e) =>
              setCreateForm({ ...createForm, notes: e.target.value })
            }
            placeholder={t("techSchedule.optionalNote")}
            style={inputStyle}
          />
        </div>
      </Modal>

      {/* ================= 批量生成弹窗 ================= */}
      <Modal
        title={t("techSchedule.batchGenerateTitle")}
        open={batchOpen}
        onCancel={() => setBatchOpen(false)}
        onOk={() => void handleBatch()}
        width={420}
        destroyOnClose
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-3, 12px)",
            paddingTop: "var(--space-2, 8px)",
          }}
        >
          <label style={labelStyle}>{t("techSchedule.startDate")}</label>
          <DatePicker
            size="small"
            value={batchForm.startDate ? dayjs(batchForm.startDate) : null}
            onChange={(d) =>
              setBatchForm({
                ...batchForm,
                startDate: d ? d.format("YYYY-MM-DD") : "",
              })
            }
            style={inputStyle}
          />
          <label style={labelStyle}>{t("techSchedule.endDate")}</label>
          <DatePicker
            size="small"
            value={batchForm.endDate ? dayjs(batchForm.endDate) : null}
            onChange={(d) =>
              setBatchForm({
                ...batchForm,
                endDate: d ? d.format("YYYY-MM-DD") : "",
              })
            }
            style={inputStyle}
          />
          <label style={labelStyle}>{t("techSchedule.shiftPattern")}</label>
          <div
            style={{
              display: "flex",
              gap: "var(--space-2, 8px)",
              flexWrap: "wrap",
            }}
          >
            {SHIFT_LIST.map((s) => {
              const on = batchForm.pattern.includes(s);
              return (
                <Button
                  key={s}
                  size="small"
                  style={{
                    borderColor: on ? SHIFT_CONFIG[s].color : C.border,
                    color: on ? SHIFT_CONFIG[s].color : C.textMid,
                  }}
                  onClick={() =>
                    setBatchForm({
                      ...batchForm,
                      pattern: on
                        ? batchForm.pattern.filter((x) => x !== s)
                        : [...batchForm.pattern, s],
                    })
                  }
                >
                  {SHIFT_CONFIG[s].icon} {t(SHIFT_CONFIG[s].label)}
                </Button>
              );
            })}
          </div>
          <div style={{ fontSize: 12, color: C.textLight }}>
            {t("techSchedule.batchHint")}
          </div>
        </div>
      </Modal>

      {/* ================= 换班弹窗 ================= */}
      <Modal
        title={
          detail
            ? t("w9e.techSchedule.swapModalTitle", {
                name: detail.technicianName,
                shift: t(SHIFT_CONFIG[detail.shift]?.label ?? detail.shift),
              })
            : t("techSchedule.swap")
        }
        open={swapOpen}
        onCancel={() => setSwapOpen(false)}
        onOk={() => void handleSwap()}
        width={420}
        destroyOnClose
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-3, 12px)",
            paddingTop: "var(--space-2, 8px)",
          }}
        >
          <label style={labelStyle}>{t("techSchedule.targetTechLabel")}</label>
          <Select
            aria-label={t("techSchedule.targetTechLabel")}
            size="small"
            placeholder={t("techSchedule.selectTargetTech")}
            value={swapForm.targetTechId || undefined}
            onChange={(v) => setSwapForm({ ...swapForm, targetTechId: v })}
            style={{ width: "100%" }}
            options={swapCandidates.map((t) => ({
              value: t.id,
              label: t.name,
            }))}
          />
          <label style={labelStyle}>{t("techSchedule.swapReason")}</label>
          <input
            type="text"
            value={swapForm.reason}
            onChange={(e) =>
              setSwapForm({ ...swapForm, reason: e.target.value })
            }
            placeholder={t("techSchedule.placeholderSwapReason")}
            style={inputStyle}
          />
        </div>
      </Modal>

      {/* ================= 请假弹窗 ================= */}
      <Modal
        title={t("techSchedule.leaveRegister")}
        open={leaveOpen}
        onCancel={() => setLeaveOpen(false)}
        onOk={() => void handleLeave()}
        width={420}
        destroyOnClose
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-3, 12px)",
            paddingTop: "var(--space-2, 8px)",
          }}
        >
          <label style={labelStyle}>{t("techSchedule.leaveReasonLabel")}</label>
          <input
            type="text"
            value={leaveReason}
            onChange={(e) => setLeaveReason(e.target.value)}
            placeholder={t("techSchedule.placeholderLeaveReason")}
            style={inputStyle}
          />
        </div>
      </Modal>

      {/* ================= 编辑弹窗 ================= */}
      <Modal
        title={t("techSchedule.editScheduleTitle")}
        open={editOpen}
        onCancel={() => setEditOpen(false)}
        onOk={() => void handleEdit()}
        width={420}
        destroyOnClose
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-3, 12px)",
            paddingTop: "var(--space-2, 8px)",
          }}
        >
          <label style={labelStyle}>{t("techSchedule.date")}</label>
          <DatePicker
            size="small"
            value={editForm.date ? dayjs(editForm.date) : null}
            onChange={(d) =>
              setEditForm({
                ...editForm,
                date: d ? d.format("YYYY-MM-DD") : "",
              })
            }
            style={inputStyle}
          />
          <label style={labelStyle}>{t("techSchedule.shift")}</label>
          <Select
            aria-label={t("techSchedule.shift")}
            size="small"
            value={editForm.shift}
            onChange={(v) => setEditForm({ ...editForm, shift: v })}
            style={{ width: "100%" }}
            options={SHIFT_LIST.map((s) => ({
              value: s,
              label: `${t(SHIFT_CONFIG[s].label)} (${s})`,
            }))}
          />
          <label style={labelStyle}>{t("techSchedule.technician")}</label>
          <Select
            aria-label={t("techSchedule.technician")}
            size="small"
            placeholder={t("techSchedule.selectTechnician")}
            value={editForm.technicianId || undefined}
            onChange={(v) => setEditForm({ ...editForm, technicianId: v })}
            style={{ width: "100%" }}
            options={technicians.map((tech) => ({
              value: tech.id,
              label: t("w9e.techSchedule.techOption", {
                name: tech.name,
                group: tech.group,
              }),
            }))}
          />
          <label style={labelStyle}>{t("techSchedule.examRoom")}</label>
          <Select
            aria-label={t("techSchedule.examRoom")}
            size="small"
            placeholder={t("techSchedule.optional")}
            value={editForm.roomId ?? undefined}
            onChange={(v) => setEditForm({ ...editForm, roomId: v ?? null })}
            allowClear
            style={{ width: "100%" }}
            options={rooms.map((r) => ({ value: r.id, label: r.name }))}
          />
          <label style={labelStyle}>{t("techSchedule.notes")}</label>
          <input
            type="text"
            value={editForm.notes}
            onChange={(e) =>
              setEditForm({ ...editForm, notes: e.target.value })
            }
            placeholder={t("techSchedule.optionalNote")}
            style={inputStyle}
          />
        </div>
      </Modal>
    </div>
  );
}

const shiftMonth = (month: string, offset: number) => {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y ?? 2026, (m ?? 1) - 1 + offset, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "6px 10px",
  background: "#0f141b",
  color: C.text,
  border: `1px solid ${C.border}`,
  borderRadius: 4,
  fontSize: 12,
  colorScheme: "dark",
};

const labelStyle: React.CSSProperties = { fontSize: 12, color: C.textMid };

const thStyle: React.CSSProperties = {
  padding: "8px 6px",
  borderBottom: `1px solid ${C.border}`,
  textAlign: "center",
  fontSize: 12,
};

const tdStyle: React.CSSProperties = {
  padding: "8px 6px",
  borderBottom: `1px solid ${C.border}`,
  fontSize: 12,
};

function buildDemoData(month: string): {
  calendar: TechCalendar;
  stats: TechStats;
  technicians: TechTechnician[];
  rooms: TechRoom[];
  schedules: TechScheduleItem[];
} {
  const technicians: TechTechnician[] = [
    { id: "T-001", name: "刘洋", group: "CT 室" },
    { id: "T-002", name: "赵志刚", group: "CT 组" },
    { id: "T-003", name: "孙伟", group: "MR 组" },
    { id: "T-004", name: "王磊", group: "DR 组" },
    { id: "T-005", name: "陈静", group: "DSA 组" },
    { id: "T-006", name: "周婷", group: "MG 组" },
  ];
  const rooms: TechRoom[] = [
    { id: "R-CT1", name: "CT-1 检查室" },
    { id: "R-CT2", name: "CT-2 检查室" },
    { id: "R-MR1", name: "MR-1 检查室" },
    { id: "R-DR1", name: "DR-1 检查室" },
    { id: "R-DSA1", name: "DSA-1 检查室" },
    { id: "R-MG1", name: "MG-1 检查室" },
  ];
  const year = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  const daysInMonth = new Date(year, m, 0).getDate();
  const today = todayStr();
  const now = new Date().toISOString();
  const schedules: TechScheduleItem[] = [];
  const shifts: TechShift[] = ["DAY", "NIGHT", "BACKUP"];
  const statuses: TechScheduleStatus[] = [
    "CONFIRMED",
    "SCHEDULED",
    "SCHEDULED",
  ];
  for (let d = 1; d <= daysInMonth; d++) {
    const date = `${month}-${String(d).padStart(2, "0")}`;
    if (d % 4 === 0) continue;
    shifts.forEach((shift, p) => {
      const tech = technicians[(d + p * 2) % technicians.length]!;
      schedules.push({
        id: `TS-DEMO-${date}-${p}`,
        date,
        shift,
        technicianId: tech.id,
        technicianName: tech.name,
        roomId: rooms[(d + p) % rooms.length]!.id,
        roomName: rooms[(d + p) % rooms.length]!.name,
        status: statuses[(d + p) % statuses.length]!,
        notes: null,
        swapReason: null,
        leaveReason: null,
        createdAt: now,
        updatedAt: now,
      });
    });
  }
  const days: TechCalendar["days"] = [];
  const WEEKDAYS_LOCAL = WEEKDAYS;
  for (let d = 1; d <= daysInMonth; d++) {
    const date = `${month}-${String(d).padStart(2, "0")}`;
    days.push({
      date,
      weekday: WEEKDAYS_LOCAL[new Date(year, m - 1, d).getDay()] ?? "",
      isToday: date === today,
      schedules: schedules.filter((s) => s.date === date),
    });
  }
  const stats: TechStats = {
    month,
    totalShifts: schedules.length,
    technicianCount: new Set(schedules.map((s) => s.technicianId)).size,
    leaveCount: schedules.filter((s) => s.status === "ON_LEAVE").length,
    nightShiftCount: schedules.filter((s) => s.shift === "NIGHT").length,
    weekendShiftCount: schedules.filter((s) => s.shift === "WEEKEND").length,
    backupShiftCount: schedules.filter((s) => s.shift === "BACKUP").length,
    confirmedCount: schedules.filter((s) => s.status === "CONFIRMED").length,
    swappedCount: schedules.filter((s) => s.status === "SWAPPED").length,
    byTechnician: technicians
      .map((t) => {
        const list = schedules.filter((s) => s.technicianId === t.id);
        return {
          technicianId: t.id,
          technicianName: t.name,
          count: list.length,
          nights: list.filter((s) => s.shift === "NIGHT").length,
          leaves: list.filter((s) => s.status === "ON_LEAVE").length,
        };
      })
      .filter((x) => x.count > 0),
    byShift: (["DAY", "NIGHT", "WEEKEND", "BACKUP"] as TechShift[]).map(
      (shift) => ({
        shift,
        label: t(SHIFT_CONFIG[shift].label),
        count: schedules.filter((s) => s.shift === shift).length,
      }),
    ),
  };
  return {
    calendar: { month, year, days, technicians },
    stats,
    technicians,
    rooms,
    schedules,
  };
}

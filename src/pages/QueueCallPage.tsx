// G005 放射科RIS - 叫号管理页面
// 检查室状态面板 + 叫号队列列表 + 呼叫/重呼/完成按钮 + 统计面板
// 深蓝主色 var(--color-primary-800)

import { Card, Button, Tag, message } from "antd";
import { useState, useEffect, useCallback } from "react";
import {
  Monitor,
  Users,
  Volume2,
  VolumeX,
  RefreshCw,
  Phone,
  Activity,
  CheckCircle,
  User,
  BarChart3,
  PieChart,
} from "lucide-react";
import {
  queueApi,
  type QueueCallDto,
  type ExamRoomStatus as ApiExamRoomStatus,
} from "../services/api";
import { listItems } from "../services/api/client";
import { LoadingBanner, ErrorBanner } from "../components/feedback";
import { AppSelectField } from "../components/common/AppSelectField";
import { t } from "../i18n/appI18n";

// ============================================================
// 类型定义
// ============================================================

interface QueueCallItem {
  id: string;
  examId?: string;
  queueNum: string;
  patientId: string;
  patientName: string;
  gender: string;
  age: number;
  modality: string;
  examItemName: string;
  examRoom: string;
  roomId: string;
  status: "等待中" | "已呼叫" | "检查中" | "已完成" | "跳过";
  registerTime: string;
  waitMinutes: number;
  priority: "普通" | "紧急" | "危重";
  patientType: "急诊" | "住院" | "门诊" | "体检";
  calledCount: number;
  lastCalledTime?: string;
}

interface ExamRoomStatus {
  id: string;
  name: string;
  roomNumber: string;
  modality: string[];
  status: "空闲" | "使用中" | "暂停" | "维护中";
  currentPatient: string | null;
  currentQueueNum: string | null;
  completedToday: number;
  waitCount: number;
  doctorName: string;
}

// [v3.0.6.22-2C] 后端 QueueCallDto → 页面模型: 队列号使用后端稳定 queueNumber, 状态兼容中英文
const mapQueueDto = (q: QueueCallDto): QueueCallItem => {
  const raw = q as QueueCallDto & {
    patientId?: string;
    gender?: string;
    age?: number;
    modality?: string;
    priority?: string;
    patientType?: string;
    registerTime?: string;
  };
  const statusMap: Record<string, QueueCallItem["status"]> = {
    waiting: "等待中",
    等待中: "等待中",
    called: "已呼叫",
    已呼叫: "已呼叫",
    in_service: "检查中",
    检查中: "检查中",
    completed: "已完成",
    已完成: "已完成",
  };
  const priorityMap: Record<string, QueueCallItem["priority"]> = {
    STAT: "危重",
    危重: "危重",
    URGENT: "紧急",
    紧急: "紧急",
    ROUTINE: "普通",
    普通: "普通",
  };
  const typeMap: Record<string, QueueCallItem["patientType"]> = {
    EMERGENCY: "急诊",
    急诊: "急诊",
    INPATIENT: "住院",
    住院: "住院",
    OUTPATIENT: "门诊",
    门诊: "门诊",
    CHECKUP: "体检",
    体检: "体检",
  };
  return {
    id: q.id,
    examId: q.examId,
    queueNum: q.queueNumber || q.queueNum || "",
    patientId: raw.patientId ?? "",
    patientName: q.patientName,
    gender: raw.gender ?? "",
    age: Number(raw.age ?? 0),
    modality: raw.modality ?? "",
    examItemName: q.examItem ?? "",
    examRoom: q.examRoom ?? q.roomName ?? "",
    roomId: q.roomId ?? "",
    status: statusMap[String(q.status)] ?? "等待中",
    registerTime: raw.registerTime ?? "",
    waitMinutes: Number(q.waitMinutes ?? 0),
    priority: priorityMap[String(raw.priority ?? "普通")] ?? "普通",
    patientType: typeMap[String(raw.patientType ?? "门诊")] ?? "门诊",
    calledCount: Number(q.calledCount ?? 0),
    lastCalledTime: q.lastCalledTime ?? q.calledAt,
  };
};

// ============================================================
// 样式常量
// ============================================================
const PRIMARY = "var(--color-primary-800)";
const PRIMARY_LIGHT = "var(--color-primary-500)";
const PRIMARY_DARK = "#1e3a8a";
const ACCENT_GREEN = "var(--color-success-500)";
const ACCENT_YELLOW = "var(--color-warning-500)";
const ACCENT_RED = "var(--color-error-500)";
const ACCENT_ORANGE = "#f97316";
const BG_LIGHT = "var(--bg-card)";
const BG_CARD = "#ffffff";
const TEXT_DARK = "#1e293b";
const TEXT_MUTED = "#64748b";

// ============================================================
// 内联样式对象
// ============================================================
const styles: Record<string, React.CSSProperties> = {
  // 根容器
  root: {
    background: `linear-gradient(135deg, ${BG_LIGHT} 0%, #e2e8f0 100%)`,
    fontFamily:
      '"PingFang SC", "Microsoft YaHei", "Helvetica Neue", sans-serif',
  },

  // 顶部导航
  header: {
    background: `linear-gradient(135deg, ${PRIMARY} 0%, ${PRIMARY_DARK} 100%)`,
    padding: "0 24px",
    height: 64,
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    boxShadow: "0 4px 20px rgba(30, 64, 175, 0.3)",
    position: "sticky",
    top: 0,
    zIndex: 100,
  },
  headerLeft: {
    display: "flex",
    alignItems: "center",
    gap: "var(--space-4, 16px)",
  },
  headerLogo: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    color: "#fff",
  },
  headerLogoIcon: {
    width: 40,
    height: 40,
    background: "rgba(255,255,255,0.15)",
    borderRadius: 10,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 700,
    letterSpacing: 1,
  },
  headerSubtitle: {
    fontSize: 12,
    opacity: 0.7,
  },
  headerRight: {
    display: "flex",
    alignItems: "center",
    gap: "var(--space-5, 20px)",
  },
  headerTime: {
    color: "#fff",
    textAlign: "right" as const,
  },
  headerTimeValue: {
    fontSize: 20,
    fontWeight: 700,
    fontFamily: '"Roboto Mono", monospace',
  },
  headerDateValue: {
    fontSize: 12,
    opacity: 0.7,
  },
  headerBtn: {
    background: "rgba(255,255,255,0.1)",
    border: "1px solid rgba(255,255,255,0.2)",
    borderRadius: 8,
    padding: "8px 16px",
    color: "#fff",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    gap: 6,
    fontSize: 12,
    fontWeight: 500,
  },

  // 主内容区
  mainContent: {
    display: "flex",
    gap: "var(--space-5, 20px)",
    padding: "var(--space-5, 20px)",
    maxWidth: 1600,
    margin: "0 auto",
  },

  // 左侧面板 (65%)
  leftPanel: {
    flex: "0 0 65%",
    display: "flex",
    flexDirection: "column" as const,
    gap: "var(--space-5, 20px)",
  },

  // 右侧面板 (35%)
  rightPanel: {
    flex: "0 0 35%",
    display: "flex",
    flexDirection: "column" as const,
    gap: "var(--space-5, 20px)",
  },

  // 卡片通用样式
  card: {
    background: BG_CARD,
    borderRadius: 16,
    boxShadow: "0 4px 20px rgba(0,0,0,0.08)",
    border: "1px solid var(--border-color)",
    overflow: "hidden",
  },
  cardHeader: {
    padding: "16px 20px",
    borderBottom: "1px solid var(--border-light)",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: 700,
    color: PRIMARY,
    display: "flex",
    alignItems: "center",
    gap: "var(--space-2, 8px)",
  },
  cardBody: {
    padding: "var(--space-4, 16px)",
  },

  // 检查室状态面板
  roomGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(2, 1fr)",
    gap: "var(--space-3, 12px)",
  },
  roomCard: {
    background: BG_LIGHT,
    borderRadius: 12,
    padding: "var(--space-4, 16px)",
    border: "2px solid transparent",
    transition: "all 0.2s ease",
  },
  roomCardActive: {
    border: `2px solid ${PRIMARY}`,
    background: "var(--color-info-bg)",
  },
  roomCardHeader: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: "var(--space-3, 12px)",
  },
  roomName: {
    fontSize: 14,
    fontWeight: 700,
    color: TEXT_DARK,
  },
  roomStatus: {
    padding: "4px 10px",
    borderRadius: 20,
    fontSize: 12,
    fontWeight: 600,
  },
  roomStatusIdle: {
    background: "var(--color-success-bg)",
    color: "#166534",
  },
  roomStatusBusy: {
    background: "var(--color-warning-bg)",
    color: "#92400e",
  },
  roomStatusPause: {
    background: "var(--color-error-bg)",
    color: "#991b1b",
  },
  roomInfo: {
    fontSize: 12,
    color: TEXT_MUTED,
    marginBottom: "var(--space-1, 4px)",
  },
  roomPatient: {
    fontSize: 12,
    fontWeight: 600,
    color: TEXT_DARK,
    marginTop: "var(--space-2, 8px)",
  },
  roomStats: {
    display: "flex",
    gap: "var(--space-4, 16px)",
    marginTop: "var(--space-3, 12px)",
    paddingTop: "var(--space-3, 12px)",
    borderTop: "1px solid var(--border-color)",
  },
  roomStat: {
    textAlign: "center" as const,
    flex: 1,
  },
  roomStatValue: {
    fontSize: 18,
    fontWeight: 700,
    color: PRIMARY,
  },
  roomStatLabel: {
    fontSize: 12,
    color: TEXT_MUTED,
    marginTop: 2,
  },

  // 当前叫号大屏
  callBanner: {
    background: `linear-gradient(135deg, ${PRIMARY} 0%, ${PRIMARY_DARK} 100%)`,
    borderRadius: 20,
    padding: "32px 40px",
    color: "#fff",
    position: "relative",
    overflow: "hidden",
    textAlign: "center" as const,
  },
  callBannerBg: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 0.1,
    backgroundImage: `radial-gradient(circle at 30% 50%, ${PRIMARY_LIGHT} 0%, transparent 50%), radial-gradient(circle at 70% 50%, #8b5cf6 0%, transparent 50%)`,
  },
  callLabel: {
    fontSize: 14,
    opacity: 0.8,
    letterSpacing: 4,
    marginBottom: "var(--space-2, 8px)",
  },
  callNumber: {
    fontSize: 100,
    fontWeight: 900,
    lineHeight: 1,
    textShadow: "0 4px 30px rgba(0,0,0,0.3)",
    letterSpacing: -2,
  },
  callPatientName: {
    fontSize: 36,
    fontWeight: 700,
    marginTop: "var(--space-2, 8px)",
    letterSpacing: 6,
  },
  callInfo: {
    fontSize: 18,
    opacity: 0.9,
    marginTop: "var(--space-3, 12px)",
  },
  callRoom: {
    fontSize: 16,
    opacity: 0.7,
    marginTop: "var(--space-2, 8px)",
  },
  callEmpty: {
    textAlign: "center" as const,
    padding: "48px 24px",
  },
  callEmptyIcon: {
    width: 80,
    height: 80,
    background: "rgba(255,255,255,0.1)",
    borderRadius: "50%",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    margin: "0 auto 16px",
  },
  callEmptyText: {
    fontSize: 20,
    // [v3.0.6.28-1] 原 opacity 0.6 使文字实际对比度不足; 用次级文字色代替透明度
    color: "var(--text-secondary)",
  },
  callEmptySubtext: {
    fontSize: 14,
    color: "var(--text-muted)",
    marginTop: "var(--space-1, 4px)",
  },

  // 候诊队列列表
  queueList: {
    maxHeight: 400,
    overflowY: "auto" as const,
  },
  queueItem: {
    display: "flex",
    alignItems: "center",
    padding: "12px 16px",
    borderBottom: "1px solid var(--border-light)",
    gap: "var(--space-3, 12px)",
    transition: "background 0.15s ease",
  },
  queueItemHover: {
    background: "var(--bg-card)",
  },
  queueNum: {
    fontSize: 16,
    fontWeight: 800,
    color: PRIMARY,
    width: 60,
  },
  queueInfo: {
    flex: 1,
  },
  queuePatientName: {
    fontSize: 14,
    fontWeight: 600,
    color: TEXT_DARK,
  },
  queueExam: {
    fontSize: 12,
    color: TEXT_MUTED,
    marginTop: 2,
  },
  queueMeta: {
    display: "flex",
    gap: "var(--space-2, 8px)",
    alignItems: "center",
  },
  queueTag: {
    padding: "2px 8px",
    borderRadius: 4,
    fontSize: 12,
    fontWeight: 600,
  },
  queueTagEmergency: {
    background: "var(--color-error-bg)",
    color: "#991b1b",
  },
  queueTagUrgent: {
    background: "var(--color-warning-bg)",
    color: "#92400e",
  },
  queueTagNormal: {
    background: "var(--border-color)",
    color: "var(--text-secondary)",
  },
  queueWait: {
    fontSize: 12,
    color: TEXT_MUTED,
  },
  queueActions: {
    display: "flex",
    gap: 6,
  },

  // 操作按钮
  btnCall: {
    background: PRIMARY,
    color: "#fff",
    border: "none",
    borderRadius: 8,
    padding: "6px 12px",
    fontSize: 12,
    fontWeight: 600,
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    gap: "var(--space-1, 4px)",
  },
  btnRecall: {
    background: ACCENT_ORANGE,
    color: "#fff",
    border: "none",
    borderRadius: 8,
    padding: "6px 12px",
    fontSize: 12,
    fontWeight: 600,
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    gap: "var(--space-1, 4px)",
  },
  btnComplete: {
    background: ACCENT_GREEN,
    color: "#fff",
    border: "none",
    borderRadius: 8,
    padding: "6px 12px",
    fontSize: 12,
    fontWeight: 600,
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    gap: "var(--space-1, 4px)",
  },

  // 统计面板
  statsGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(2, 1fr)",
    gap: "var(--space-3, 12px)",
  },
  statCard: {
    background: BG_LIGHT,
    borderRadius: 12,
    padding: "var(--space-4, 16px)",
    textAlign: "center" as const,
  },
  statValue: {
    fontSize: 24,
    fontWeight: 700,
    color: PRIMARY,
  },
  statLabel: {
    fontSize: 12,
    color: TEXT_MUTED,
    marginTop: "var(--space-1, 4px)",
  },
  statChange: {
    fontSize: 12,
    marginTop: "var(--space-1, 4px)",
  },
  statChangeUp: {
    color: ACCENT_GREEN,
  },
  statChangeDown: {
    color: ACCENT_RED,
  },

  // 优先级徽章
  priorityBadge: {
    padding: "4px 8px",
    borderRadius: 6,
    fontSize: 12,
    fontWeight: 700,
  },
  priorityCritical: {
    background: "var(--color-error-bg)",
    color: "#991b1b",
  },
  priorityUrgent: {
    background: "var(--color-warning-bg)",
    color: "#92400e",
  },
  priorityNormal: {
    background: "var(--border-color)",
    color: "var(--text-secondary)",
  },

  // 患者类型标签
  typeBadge: {
    padding: "2px 6px",
    borderRadius: 4,
    fontSize: 12,
    fontWeight: 600,
  },
  typeEmergency: {
    background: "var(--color-error-bg)",
    color: "var(--color-error-600)",
  },
  typeInpatient: {
    background: "var(--color-info-bg)",
    color: "var(--color-primary-600)",
  },
  typeOutpatient: {
    background: "var(--color-success-bg)",
    color: "var(--color-success-600)",
  },
  typeCheckup: {
    background: "var(--color-warning-bg)",
    color: "var(--color-warning-600)",
  },

  // 状态标签
  statusBadge: {
    padding: "4px 10px",
    borderRadius: 20,
    fontSize: 12,
    fontWeight: 600,
  },
  statusWaiting: {
    background: "var(--border-color)",
    color: "var(--text-secondary)",
  },
  statusCalled: {
    background: "var(--color-info-bg)",
    color: "var(--color-primary-600)",
  },
  statusExamining: {
    background: "var(--color-warning-bg)",
    color: "var(--color-warning-600)",
  },
  statusDone: {
    background: "var(--color-success-bg)",
    color: "var(--color-success-600)",
  },
  statusSkipped: { background: "#8b5cf622", color: "#7c3aed" },

  // 工具栏
  toolbar: {
    display: "flex",
    gap: "var(--space-2, 8px)",
    padding: "12px 16px",
    borderBottom: "1px solid var(--border-light)",
    background: "var(--bg-card)",
  },
  searchInput: {
    flex: 1,
    padding: "8px 12px",
    border: "1px solid var(--border-color)",
    borderRadius: 8,
    fontSize: 12,
  },
  filterSelect: {
    padding: "8px 12px",
    border: "1px solid var(--border-color)",
    borderRadius: 8,
    fontSize: 12,
    background: "var(--bg-card)",
  },
};

// ============================================================
// 辅助函数
// ============================================================
const getPriorityStyle = (priority: string) => {
  switch (priority) {
    case "危重":
      return styles.priorityCritical;
    case "紧急":
      return styles.priorityUrgent;
    default:
      return styles.priorityNormal;
  }
};

const getTypeStyle = (type: string) => {
  switch (type) {
    case "急诊":
      return styles.typeEmergency;
    case "住院":
      return styles.typeInpatient;
    case "门诊":
      return styles.typeOutpatient;
    case "体检":
      return styles.typeCheckup;
    default:
      return styles.priorityNormal;
  }
};

const getStatusStyle = (status: string) => {
  switch (status) {
    case "等待中":
      return styles.statusWaiting;
    case "已呼叫":
      return styles.statusCalled;
    case "检查中":
      return styles.statusExamining;
    case "已完成":
      return styles.statusDone;
    case "跳过":
      return styles.statusSkipped;
    default:
      return styles.statusWaiting;
  }
};

const getRoomStatusStyle = (status: string) => {
  switch (status) {
    case "空闲":
      return styles.roomStatusIdle;
    case "使用中":
      return styles.roomStatusBusy;
    case "暂停":
      return styles.roomStatusPause;
    default:
      return styles.roomStatusIdle;
  }
};

const formatTime = (date: Date) => {
  return date.toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
};

const formatDate = (date: Date) => {
  return date.toLocaleDateString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
  });
};

// ============================================================
// 组件定义
// ============================================================
/** 房间队列条目 (后端字段 + 旧版 examItemName 兼容) */
type RoomQueueItem = QueueCallDto & { examItemName?: string };

/** 房间实时状态 (后端字段 + waitCount 兼容) */
type RoomDetailStatus = ApiExamRoomStatus & { waitCount?: number };

export default function QueueCallPage() {
  const [queueCalls, setQueueCalls] = useState<QueueCallItem[]>([]);
  const [currentTime, setCurrentTime] = useState(() => new Date());
  const [searchTerm, setSearchTerm] = useState("");
  const [filterModality, setFilterModality] = useState("全部");
  const [filterStatus, setFilterStatus] = useState("全部");
  const [selectedRoom, setSelectedRoom] = useState<string | null>(null);
  const [isVoiceEnabled, setIsVoiceEnabled] = useState(true);

  // API 加载排队数据
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // [G005 W1-C] 检查室状态: 接入 queueApi.getRoomStatus (GET /queue/rooms, 后端 queue.controller)
  const [examRooms, setExamRooms] = useState<ExamRoomStatus[]>([]);

  // [G005 Wave1A P0] 房间明细: GET /queue/:roomId + GET /queue/:roomId/status (点击检查室卡片加载)
  const [roomDetail, setRoomDetail] = useState<{
    roomId: string;
    roomName: string;
    queue: RoomQueueItem[];
  } | null>(null);
  const [roomDetailStatus, setRoomDetailStatus] =
    useState<RoomDetailStatus | null>(null);
  const [roomDetailLoading, setRoomDetailLoading] = useState(false);

  // [G005 Wave1A P0] 选中房间 → 拉取房间队列与实时状态
  useEffect(() => {
    if (!selectedRoom) {
      setRoomDetail(null);
      setRoomDetailStatus(null);
      return;
    }
    let cancelled = false;
    setRoomDetailLoading(true);
    setRoomDetail(null);
    void (async () => {
      try {
        const [q, s] = await Promise.all([
          queueApi.getRoomQueue(selectedRoom),
          queueApi.getRoomStatusDetail(selectedRoom),
        ]);
        if (cancelled) return;
        if (q.success && q.data) setRoomDetail(q.data);
        if (s.success && s.data) setRoomDetailStatus(s.data);
      } catch {
        /* 静默 */
      }
      if (!cancelled) setRoomDetailLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedRoom]);

  // [G005 W1-C] 加载房间状态 (后端 /queue/rooms), 失败显示错误, 不再回退本地演示数据
  const loadRooms = useCallback(async () => {
    try {
      const res = await queueApi.getRoomStatus();
      if (res.success && Array.isArray(res.data)) {
        const mapped = (res.data as unknown as Array<Record<string, unknown>>)
          .map((r) => ({
            id: String(r.id ?? ""),
            name: String(r.name ?? r.roomNumber ?? "检查室"),
            roomNumber: String(r.roomNumber ?? r.id ?? ""),
            modality: Array.isArray(r.modality)
              ? (r.modality as string[])
              : [String(r.modality ?? "")],
            status: (["空闲", "使用中", "暂停", "维护中"].includes(
              String(r.status),
            )
              ? String(r.status)
              : String(r.status)) as ExamRoomStatus["status"],
            currentPatient: (r.currentPatient as string | null) ?? null,
            currentQueueNum: (r.currentQueueNum as string | null) ?? null,
            completedToday: Number(r.completedToday ?? 0),
            waitCount: Number(r.waitCount ?? r.queueCount ?? 0),
            doctorName: "--",
          }))
          .filter((r) => r.id);
        setExamRooms(mapped);
        return;
      }
      setExamRooms([]);
      setLoadError(res.error?.message || t("stage2Frontend.queue.roomEmpty"));
    } catch (e) {
      setExamRooms([]);
      setLoadError(
        (e as Error)?.message || t("stage2Frontend.queue.roomEmpty"),
      );
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const res = await queueApi.list();
      if (cancelled) return;
      const rows = listItems<QueueCallDto>(res);
      if (res.success) {
        setQueueCalls(rows.map(mapQueueDto));
        setLoadError(null);
      } else {
        setQueueCalls([]);
        setLoadError(
          res.error?.message || t("stage2Frontend.queue.loadFailed"),
        );
      }
      setLoading(false);
    })();
    void loadRooms();
    return () => {
      cancelled = true;
    };
  }, [loadRooms]);

  // 实时轮询更新队列
  useEffect(() => {
    const interval = setInterval(async () => {
      const res = await queueApi.list();
      const rows = listItems<QueueCallDto>(res);
      if (res.success) {
        setQueueCalls(rows.map(mapQueueDto));
      }
      void loadRooms();
    }, 15000);
    return () => clearInterval(interval);
  }, [loadRooms]);

  // 定时更新时钟(后台标签暂停刷新,1 分钟粒度)
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") setCurrentTime(new Date());
    }, 60000);
    return () => clearInterval(timer);
  }, []);

  // 统计数据
  const stats = {
    totalWaiting: queueCalls.filter((q) => q.status === "等待中").length,
    totalCalled: queueCalls.filter((q) => q.status === "已呼叫").length,
    totalCompleted: queueCalls.filter((q) => q.status === "已完成").length,
    avgWaitMinutes: Math.round(
      queueCalls
        .filter((q) => q.status !== "已完成")
        .reduce((sum, q) => sum + q.waitMinutes, 0) /
        (queueCalls.filter((q) => q.status !== "已完成").length || 1),
    ),
  };

  // [G005 W1-C] 检查室数据来源: queueApi.getRoomStatus() 后端 /queue/rooms, 失败回退本地演示数据
  // (examRooms 由 state + loadRooms 提供, 见上方)

  // 当前呼叫的患者（已呼叫状态中等待最久的）
  const currentCalled = queueCalls
    .filter((q) => q.status === "已呼叫")
    .sort((a, b) => a.waitMinutes - b.waitMinutes)[0];

  // 筛选后的队列
  const filteredQueue = queueCalls.filter((q) => {
    const matchesSearch =
      q.patientName.includes(searchTerm) || q.queueNum.includes(searchTerm);
    const matchesModality =
      filterModality === "全部" || q.modality === filterModality;
    const matchesStatus = filterStatus === "全部" || q.status === filterStatus;
    return matchesSearch && matchesModality && matchesStatus;
  });

  // 叫号操作 ([v3.0.6.22-2C] 后端成功后才刷新列表)
  const reloadQueue = useCallback(async () => {
    const res = await queueApi.list();
    const rows = listItems<QueueCallDto>(res);
    if (res.success) {
      setQueueCalls(rows.map(mapQueueDto));
      setLoadError(null);
    } else {
      setLoadError(res.error?.message || t("stage2Frontend.queue.loadFailed"));
    }
  }, []);

  const handleCall = async (item: QueueCallItem) => {
    const res = await queueApi.call(
      item.roomId,
      item.examId
        ? { examId: item.examId }
        : item.patientId
          ? { patientId: item.patientId }
          : undefined,
    );
    if (!res.success) {
      message.error(res.error?.message || t("stage2Frontend.queue.callFailed"));
      return;
    }
    message.success(t("queueCall.call"));
    await reloadQueue();
  };

  // 重呼操作
  const handleRecall = async (item: QueueCallItem) => {
    const res = await queueApi.recall(item.id);
    if (!res.success) {
      message.error(
        res.error?.message || t("stage2Frontend.queue.recallFailed"),
      );
      return;
    }
    message.success(t("queueCall.recall"));
    await reloadQueue();
  };

  // 完成操作
  const handleComplete = async (item: QueueCallItem) => {
    const res = await queueApi.complete(item.id);
    if (!res.success) {
      message.error(
        res.error?.message || t("stage2Frontend.queue.completeFailed"),
      );
      return;
    }
    message.success(t("queueCall.complete"));
    await reloadQueue();
  };

  // 过号: 释放当前叫号条目 (后端 complete), 成功后刷新队列
  const handleSkip = async (item: QueueCallItem) => {
    const res = await queueApi.complete(item.id);
    if (!res.success) {
      message.error(
        res.error?.message || t("stage2Frontend.queue.completeFailed"),
      );
      return;
    }
    message.success(t("stage2Frontend.queue.skipped"));
    await reloadQueue();
  };

  // [v3.0.6.11-104 Wave 2D] 调整排队优先级 (POST /queue/:id/priority)
  const handleSetPriority = async (
    item: QueueCallItem,
    priority: QueueCallItem["priority"],
  ) => {
    const res = await queueApi.setPriority(item.id, priority);
    if (res.success) {
      setQueueCalls((prev) =>
        prev.map((q) => (q.id === item.id ? { ...q, priority } : q)),
      );
    } else {
      setLoadError(res.error?.message ?? t("queueCall.priorityUpdateFailed"));
    }
  };

  return (
    <div data-testid="queue-call-page" style={styles.root}>
      {loading && <LoadingBanner message={t("queueCall.loading")} />}
      {loadError && !loading && <ErrorBanner message={loadError} />}
      {/* 顶部导航 */}
      <header style={styles.header}>
        <div style={styles.headerLeft}>
          <div style={styles.headerLogo}>
            <div style={styles.headerLogoIcon}>
              <Phone size={22} color="#fff" />
            </div>
            <div>
              <div style={styles.headerTitle}>{t("queueCall.title")}</div>
              <div style={styles.headerSubtitle}>{t("queueCall.subtitle")}</div>
            </div>
          </div>
        </div>
        <div style={styles.headerRight}>
          <div style={styles.headerTime}>
            <div style={styles.headerTimeValue}>{formatTime(currentTime)}</div>
            <div style={styles.headerDateValue}>{formatDate(currentTime)}</div>
          </div>
          <button
            style={styles.headerBtn}
            onClick={() => {
              setQueueCalls([...queueCalls]);
            }}
          >
            <RefreshCw size={14} />
            {t("queueCall.refresh")}
          </button>
          <button
            style={styles.headerBtn}
            onClick={() => {
              setIsVoiceEnabled(!isVoiceEnabled);
            }}
          >
            <Volume2 size={14} />
            {t("queueCall.voice")}
          </button>
        </div>
      </header>

      {/* 主内容区 */}
      <main style={styles.mainContent}>
        {/* 左侧面板 */}
        <div style={styles.leftPanel}>
          {/* 当前叫号大屏 */}
          <div style={styles.card}>
            {currentCalled ? (
              <div style={styles.callBanner}>
                <div style={styles.callBannerBg} />
                <div style={styles.callLabel}>{t("queueCall.goToRoom")}</div>
                <div style={styles.callNumber}>{currentCalled.queueNum}</div>
                <div style={styles.callPatientName}>
                  {currentCalled.patientName}
                </div>
                <div style={styles.callInfo}>
                  {currentCalled.examItemName} · {currentCalled.modality}
                </div>
                <div style={styles.callRoom}>{currentCalled.examRoom}</div>
              </div>
            ) : (
              <div style={styles.callBanner}>
                <div style={styles.callBannerBg} />
                <div style={styles.callEmpty}>
                  <div style={styles.callEmptyIcon}>
                    <VolumeX size={36} color="rgba(255,255,255,0.5)" />
                  </div>
                  <div style={styles.callEmptyText}>
                    {t("queueCall.noWaiting")}
                  </div>
                  <div style={styles.callEmptySubtext}>
                    {t("queueCall.selectHint")}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 叫号队列列表 */}
          <div style={styles.card}>
            <div style={styles.cardHeader}>
              <div style={styles.cardTitle}>
                <Users size={18} />
                {t("queueCall.queueTitle", { count: filteredQueue.length })}
              </div>
            </div>

            {/* 工具栏 */}
            <div style={styles.toolbar}>
              <input
                style={styles.searchInput}
                placeholder={t("queueCall.searchPlaceholder")}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
              <AppSelectField
                aria-label="设备筛选"
                style={styles.filterSelect}
                value={filterModality}
                onChange={(v) => setFilterModality(String(v ?? ""))}
                options={[
                  { value: "全部", label: t("queueCall.allTypes") },
                  { value: "CT", label: "CT" },
                  { value: "MR", label: "MR" },
                  { value: "DR", label: "DR" },
                  { value: "DSA", label: "DSA" },
                  { value: "乳腺钼靶", label: "乳腺钼靶" },
                ]}
              />
              <AppSelectField
                aria-label="状态筛选"
                style={styles.filterSelect}
                value={filterStatus}
                onChange={(v) => setFilterStatus(String(v ?? ""))}
                options={[
                  { value: "全部", label: t("queueCall.allStatus") },
                  { value: "等待中", label: "等待中" },
                  { value: "已呼叫", label: "已呼叫" },
                  { value: "检查中", label: "检查中" },
                ]}
              />
            </div>

            {/* 队列列表 */}
            <div style={styles.queueList}>
              {filteredQueue.slice(0, 20).map((item) => (
                <div
                  key={item.id}
                  role="presentation"
                  style={styles.queueItem}
                  onMouseEnter={(e) =>
                    (e.currentTarget.style.background = "var(--bg-hover)")
                  }
                  onMouseLeave={(e) =>
                    (e.currentTarget.style.background = "transparent")
                  }
                >
                  <div style={styles.queueNum}>{item.queueNum}</div>
                  <div style={styles.queueInfo}>
                    <div style={styles.queuePatientName}>
                      {item.patientName}
                    </div>
                    <div style={styles.queueExam}>
                      {item.examItemName} · {item.modality}
                    </div>
                    <div style={styles.queueMeta}>
                      <span
                        style={{
                          ...styles.typeBadge,
                          ...getTypeStyle(item.patientType),
                        }}
                      >
                        {item.patientType}
                      </span>
                      <span
                        style={{
                          ...styles.priorityBadge,
                          ...getPriorityStyle(item.priority),
                        }}
                      >
                        {item.priority}
                      </span>
                      {/* [v3.0.6.11-104 Wave 2D] 优先级调整 (POST /queue/:id/priority) */}
                      <AppSelectField
                        value={item.priority}
                        onChange={(v) =>
                          void handleSetPriority(
                            item,
                            String(v ?? "") as QueueCallItem["priority"],
                          )
                        }
                        title={t("queueCall.priorityTitle")}
                        style={{
                          fontSize: 12,
                          borderRadius: 4,
                          padding: "1px 4px",
                          border: "1px solid var(--border-color)",
                          background: "var(--bg-card)",
                          color: "var(--text-primary)",
                          cursor: "pointer",
                        }}
                        options={[
                          { value: "普通", label: "普通" },
                          { value: "紧急", label: "紧急" },
                          { value: "危重", label: "危重" },
                        ]}
                      />
                    </div>
                  </div>
                  <div style={{ textAlign: "right" as const, minWidth: 80 }}>
                    <div
                      style={{
                        ...styles.statusBadge,
                        ...getStatusStyle(item.status),
                      }}
                    >
                      {item.status}
                    </div>
                    {item.status === "等待中" && (
                      <Tag
                        color="blue"
                        style={{ marginTop: "var(--space-1, 4px)" }}
                      >
                        {t("stage2Frontend.queue.checkedIn")}
                      </Tag>
                    )}
                    <div style={styles.queueWait}>
                      {t("queueCall.waitMinutes", { n: item.waitMinutes })}
                    </div>
                  </div>
                  <div style={styles.queueActions}>
                    {item.status === "等待中" && (
                      <Button
                        size="small"
                        type="primary"
                        icon={<Phone size={12} />}
                        onClick={() => void handleCall(item)}
                      >
                        {t("stage2Frontend.queue.call")}
                      </Button>
                    )}
                    {item.status === "已呼叫" && (
                      <>
                        <Button
                          size="small"
                          icon={<RefreshCw size={12} />}
                          onClick={() => void handleRecall(item)}
                        >
                          {t("stage2Frontend.queue.recall")}
                        </Button>
                        <Button
                          size="small"
                          onClick={() => void handleSkip(item)}
                        >
                          {t("stage2Frontend.queue.skip")}
                        </Button>
                        <Button
                          size="small"
                          type="primary"
                          icon={<CheckCircle size={12} />}
                          onClick={() => void handleComplete(item)}
                        >
                          {t("stage2Frontend.queue.complete")}
                        </Button>
                      </>
                    )}
                    {item.status === "检查中" && (
                      <Button
                        size="small"
                        type="primary"
                        icon={<CheckCircle size={12} />}
                        onClick={() => void handleComplete(item)}
                      >
                        {t("stage2Frontend.queue.complete")}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
              {filteredQueue.length === 0 && (
                <div
                  style={{
                    ...styles.callEmpty,
                    padding: "var(--space-8, 32px)",
                  }}
                >
                  <div style={styles.callEmptyText}>
                    {t("queueCall.noMatch")}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 右侧面板 */}
        <div style={styles.rightPanel}>
          {/* 检查室状态面板 */}
          <div style={styles.card}>
            <div style={styles.cardHeader}>
              <div style={styles.cardTitle}>
                <Monitor size={18} />
                {t("queueCall.roomStatus")}
              </div>
              <span style={{ fontSize: 12, color: TEXT_MUTED }}>
                {t("queueCall.roomCount", { count: examRooms.length })}{" "}
                {t("queueCall.realtime")}
              </span>
            </div>
            <div
              style={{ ...styles.cardBody, padding: "var(--space-3, 12px)" }}
            >
              <div style={styles.roomGrid}>
                {examRooms.length === 0 && !loading && (
                  <div style={{ fontSize: 12, color: TEXT_MUTED }}>
                    {t("stage2Frontend.queue.roomEmpty")}
                  </div>
                )}
                {examRooms.map((room) => (
                  <Card
                    key={room.id}
                    bordered={false}
                    style={{
                      ...styles.roomCard,
                      ...(selectedRoom === room.id
                        ? styles.roomCardActive
                        : {}),
                    }}
                    styles={{ body: { padding: 0 } }}
                    onClick={() =>
                      setSelectedRoom(selectedRoom === room.id ? null : room.id)
                    }
                  >
                    <div style={styles.roomCardHeader}>
                      <div style={styles.roomName}>{room.name}</div>
                      <div
                        style={{
                          ...styles.roomStatus,
                          ...getRoomStatusStyle(room.status),
                        }}
                      >
                        {room.status}
                      </div>
                    </div>
                    <div style={styles.roomInfo}>{room.modality.join("/")}</div>
                    {room.currentPatient && (
                      <div style={styles.roomPatient}>
                        <User
                          size={12}
                          style={{
                            marginRight: "var(--space-1, 4px)",
                            verticalAlign: "middle",
                          }}
                        />
                        {room.currentPatient} ({room.currentQueueNum})
                      </div>
                    )}
                    <div style={styles.roomStats}>
                      <div style={styles.roomStat}>
                        <div style={styles.roomStatValue}>
                          {room.completedToday}
                        </div>
                        <div style={styles.roomStatLabel}>
                          {t("queueCall.todayCompleted")}
                        </div>
                      </div>
                      <div style={styles.roomStat}>
                        <div style={styles.roomStatValue}>{room.waitCount}</div>
                        <div style={styles.roomStatLabel}>
                          {t("queueCall.waitingCount")}
                        </div>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
              {/* [G005 Wave1A P0] 房间明细: 房间队列 (GET /queue/:roomId) + 实时状态 (GET /queue/:roomId/status) */}
              {selectedRoom && (
                <div
                  style={{
                    marginTop: "var(--space-3, 12px)",
                    padding: "var(--space-3, 12px)",
                    background: "var(--color-info-bg)",
                    borderRadius: 10,
                    border: `1px solid ${PRIMARY_LIGHT}40`,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: "var(--space-2, 8px)",
                    }}
                  >
                    <span
                      style={{ fontSize: 12, fontWeight: 700, color: PRIMARY }}
                    >
                      {roomDetail?.roomName ?? selectedRoom}{" "}
                      {t("queueCall.roomDetail")}
                    </span>
                    <button
                      style={{
                        background: "none",
                        border: "none",
                        color: TEXT_MUTED,
                        fontSize: 12,
                        cursor: "pointer",
                      }}
                      onClick={() => setSelectedRoom(null)}
                    >
                      {t("queueCall.close")}
                    </button>
                  </div>
                  {roomDetailLoading ? (
                    <div style={{ fontSize: 12, color: TEXT_MUTED }}>
                      {t("queueCall.loadingRoomQueue")}
                    </div>
                  ) : (
                    <>
                      {roomDetailStatus && (
                        <div
                          style={{
                            display: "flex",
                            gap: "var(--space-4, 16px)",
                            fontSize: 12,
                            color: TEXT_MUTED,
                            marginBottom: "var(--space-2, 8px)",
                          }}
                        >
                          <span>
                            {t("queueCall.statusLabel")}{" "}
                            <b
                              style={{
                                color:
                                  getRoomStatusStyle(
                                    roomDetailStatus.status,
                                  ) === styles.roomStatusBusy
                                    ? ACCENT_YELLOW
                                    : ACCENT_GREEN,
                              }}
                            >
                              {roomDetailStatus.status ?? "-"}
                            </b>
                          </span>
                          <span>
                            {t("queueCall.currentPatient")}{" "}
                            <b style={{ color: TEXT_DARK }}>
                              {roomDetailStatus.currentPatient ??
                                t("queueCall.none")}
                            </b>
                          </span>
                          <span>
                            {t("queueCall.waitLabel")}{" "}
                            <b style={{ color: TEXT_DARK }}>
                              {roomDetailStatus.waitCount ?? 0}
                            </b>
                          </span>
                        </div>
                      )}
                      <div
                        style={{ maxHeight: 220, overflowY: "auto" as const }}
                      >
                        {(roomDetail?.queue ?? []).length === 0 ? (
                          <div style={{ fontSize: 12, color: TEXT_MUTED }}>
                            {t("queueCall.emptyRoomQueue")}
                          </div>
                        ) : (
                          (roomDetail?.queue ?? []).map(
                            (q: RoomQueueItem, idx: number) => (
                              <div
                                key={q.id ?? idx}
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "var(--space-2, 8px)",
                                  padding: "6px 0",
                                  borderBottom: "1px solid var(--border-color)",
                                }}
                              >
                                <span
                                  style={{
                                    fontSize: 12,
                                    fontWeight: 800,
                                    color: PRIMARY,
                                    width: 50,
                                  }}
                                >
                                  {q.queueNum ?? "-"}
                                </span>
                                <span
                                  style={{
                                    flex: 1,
                                    fontSize: 12,
                                    fontWeight: 600,
                                  }}
                                >
                                  {q.patientName ?? "-"}
                                </span>
                                <span
                                  style={{ fontSize: 12, color: TEXT_MUTED }}
                                >
                                  {q.examItemName ?? q.examItem ?? ""}
                                </span>
                                <span
                                  style={{
                                    ...styles.statusBadge,
                                    ...getStatusStyle(q.status),
                                  }}
                                >
                                  {q.status ?? "-"}
                                </span>
                              </div>
                            ),
                          )
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* 统计面板 */}
          <div style={styles.card}>
            <div style={styles.cardHeader}>
              <div style={styles.cardTitle}>
                <BarChart3 size={18} />
                {t("queueCall.todayStats")}
              </div>
            </div>
            <div style={styles.cardBody}>
              <div style={styles.statsGrid}>
                <Card
                  bordered={false}
                  style={styles.statCard}
                  styles={{ body: { padding: 0 } }}
                >
                  <div style={{ ...styles.statValue, color: ACCENT_ORANGE }}>
                    {stats.totalWaiting}
                  </div>
                  <div style={styles.statLabel}>
                    {t("queueCall.stat.waiting")}
                  </div>
                </Card>
                <Card
                  bordered={false}
                  style={styles.statCard}
                  styles={{ body: { padding: 0 } }}
                >
                  <div style={{ ...styles.statValue, color: PRIMARY_LIGHT }}>
                    {stats.totalCalled}
                  </div>
                  <div style={styles.statLabel}>
                    {t("queueCall.stat.called")}
                  </div>
                </Card>
                <Card
                  bordered={false}
                  style={styles.statCard}
                  styles={{ body: { padding: 0 } }}
                >
                  <div style={{ ...styles.statValue, color: ACCENT_GREEN }}>
                    {stats.totalCompleted}
                  </div>
                  <div style={styles.statLabel}>
                    {t("queueCall.stat.completed")}
                  </div>
                </Card>
                <Card
                  bordered={false}
                  style={styles.statCard}
                  styles={{ body: { padding: 0 } }}
                >
                  <div style={styles.statValue}>{stats.avgWaitMinutes}</div>
                  <div style={styles.statLabel}>
                    {t("queueCall.stat.avgWait")}
                  </div>
                </Card>
              </div>
            </div>
          </div>

          {/* 类型分布 */}
          <div style={styles.card}>
            <div style={styles.cardHeader}>
              <div style={styles.cardTitle}>
                <PieChart size={18} />
                {t("queueCall.typeDistribution")}
              </div>
            </div>
            <div style={styles.cardBody}>
              {["急诊", "住院", "门诊", "体检"].map((type) => {
                const count = queueCalls.filter(
                  (q) => q.patientType === type && q.status !== "已完成",
                ).length;
                const total = queueCalls.filter(
                  (q) => q.status !== "已完成",
                ).length;
                const percent =
                  total > 0 ? Math.round((count / total) * 100) : 0;
                return (
                  <div
                    key={type}
                    style={{ marginBottom: "var(--space-3, 12px)" }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        marginBottom: "var(--space-1, 4px)",
                      }}
                    >
                      <span
                        style={{ ...styles.typeBadge, ...getTypeStyle(type) }}
                      >
                        {type}
                      </span>
                      <span
                        style={{
                          fontSize: 12,
                          fontWeight: 600,
                          color: TEXT_DARK,
                        }}
                      >
                        {count}
                        {t("queueCall.personSuffix")}
                      </span>
                    </div>
                    <div
                      style={{
                        background: "var(--border-color)",
                        borderRadius: 4,
                        height: 8,
                        overflow: "hidden",
                      }}
                    >
                      <div
                        style={{
                          width: `${percent}%`,
                          height: "100%",
                          background: PRIMARY,
                          borderRadius: 4,
                          transition: "width 0.3s ease",
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 优先级分布 */}
          <div style={styles.card}>
            <div style={styles.cardHeader}>
              <div style={styles.cardTitle}>
                <Activity size={18} />
                {t("queueCall.priorityDistribution")}
              </div>
            </div>
            <div style={styles.cardBody}>
              {["危重", "紧急", "普通"].map((priority) => {
                const count = queueCalls.filter(
                  (q) => q.priority === priority && q.status !== "已完成",
                ).length;
                const total = queueCalls.filter(
                  (q) => q.status !== "已完成",
                ).length;
                const percent =
                  total > 0 ? Math.round((count / total) * 100) : 0;
                const color =
                  priority === "危重"
                    ? ACCENT_RED
                    : priority === "紧急"
                      ? ACCENT_YELLOW
                      : PRIMARY;
                return (
                  <div
                    key={priority}
                    style={{ marginBottom: "var(--space-3, 12px)" }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        marginBottom: "var(--space-1, 4px)",
                      }}
                    >
                      <span
                        style={{
                          ...styles.priorityBadge,
                          ...getPriorityStyle(priority),
                        }}
                      >
                        {priority}
                      </span>
                      <span
                        style={{
                          fontSize: 12,
                          fontWeight: 600,
                          color: TEXT_DARK,
                        }}
                      >
                        {count}
                        {t("queueCall.personSuffix")}
                      </span>
                    </div>
                    <div
                      style={{
                        background: "var(--border-color)",
                        borderRadius: 4,
                        height: 8,
                        overflow: "hidden",
                      }}
                    >
                      <div
                        style={{
                          width: `${percent}%`,
                          height: "100%",
                          background: color,
                          borderRadius: 4,
                          transition: "width 0.3s ease",
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

import { useState, useEffect } from "react";
import { seededUnit } from "../../utils/deterministicSeed";
import dayjs from "dayjs";
import { Printer, Download } from "lucide-react";
import {
  Spin,
  Alert,
  message,
  Tabs,
  Tag,
  Rate,
  Select,
  Input,
  Empty,
  Descriptions,
  Statistic,
  Drawer,
  Card,
  Typography,
  DatePicker,
} from "antd";
import type { TableColumnsType } from "antd";

const { Title } = Typography;
import {
  patientPortalApi,
  type PortalPatientDto,
  type PortalClinicalDataDto,
  type PortalMobileUserDto,
  type ExamHistoryItemDto,
  type ImagePreviewDto,
  type PortalAppointmentDto,
  type PortalReportDto,
  type PortalImageStudyDto,
} from "../../services/api";
import { followupApi, type FollowUpPlan } from "../../services/api/followupApi";
import {
  selfRegistrationApi,
  type SelfIdentifyResultDto,
  type SelfPatientDto,
  type SelfCheckInResultDto,
  type SelfQueueNumberDto,
  type SelfVoucherDto,
} from "../../services/api/w12PatientApi";
import { t } from "../../i18n/appI18n";
import {
  escapeHtml,
  printHtml,
  printKeyValueHtml,
} from "../../utils/printDocument";
import { StatCard, StatCardGrid, DataTable } from "../../components/common";
import { PageContainer } from "../../components/common";

// ===== Types =====
export type {
  PortalPatientDto as PatientPortalUser,
  ExamHistoryItemDto as ExamHistoryItem,
  ImagePreviewDto as ImagePreview,
};

// [W2-B] 临床数据详情附加字段 (后端可返回, 基础 DTO 未声明)
interface PortalClinicalDataWithLabs extends PortalClinicalDataDto {
  labValues?: string;
}

// 宣教资料条目: 兼容 key/value/label 旧字段与 id/title/content 新字段
interface PortalEducationEntry {
  key?: string;
  id?: string;
  title?: string;
  label?: string;
  value?: string;
  content?: string;
  summary?: string;
  contentType?: string;
  category?: string;
  duration?: number;
}

// ===== Constants =====
const MODALITIES: Array<{ value: string; label: string; parts: string[] }> = [
  {
    value: "CT",
    label: t("selfService.modality.ct"),
    parts: [
      t("selfService.part.head"),
      t("selfService.part.chest"),
      t("selfService.part.abdomen"),
      t("selfService.part.lumbar"),
    ],
  },
  {
    value: "MR",
    label: t("selfService.modality.mr"),
    parts: [
      t("selfService.part.brain"),
      t("selfService.part.cervical"),
      t("selfService.part.lumbar"),
      t("selfService.part.knee"),
    ],
  },
  {
    value: "DR",
    label: t("selfService.modality.dr"),
    parts: [
      t("selfService.part.chest"),
      t("selfService.part.lumbar"),
      t("selfService.part.limbs"),
      t("selfService.part.abdomen"),
    ],
  },
  {
    value: "US",
    label: t("selfService.modality.us"),
    parts: [
      t("selfService.part.abdomen"),
      t("selfService.part.thyroid"),
      t("selfService.part.breast"),
      t("selfService.part.heart"),
    ],
  },
];

// [v3.0.6.11-96 Wave3B G-30 P2] 随访类型选项
const FOLLOWUP_TYPES = [
  {
    value: "复查",
    label: t("selfService.followupType.routine"),
    intervalDays: 30,
  },
  {
    value: "增强随访",
    label: t("selfService.followupType.enhanced"),
    intervalDays: 90,
  },
  {
    value: "结节随访",
    label: t("selfService.followupType.nodule"),
    intervalDays: 180,
  },
  {
    value: "术后随访",
    label: t("selfService.followupType.postop"),
    intervalDays: 90,
  },
];

// [v3.0.6.11-96 Wave3B G-30 P2] 随访计划演示回退数据 (followupApi 不可用时)
const MOCK_FOLLOWUPS = [
  {
    id: "FU-DEMO-1",
    patientId: "P001",
    patientName: "演示患者",
    planDate: "2026-07-01",
    intervalDays: 30,
    nextDate: "2026-08-01",
    status: "IN_PROGRESS" as const,
    note: "肺结节 6 个月随访",
    reminderEnabled: true,
    completedAt: null,
  },
  {
    id: "FU-DEMO-2",
    patientId: "P001",
    patientName: "演示患者",
    planDate: "2026-07-15",
    intervalDays: 90,
    nextDate: "2026-10-15",
    status: "PENDING" as const,
    note: "乳腺 BI-RADS 3 定期复查",
    reminderEnabled: true,
    completedAt: null,
  },
];

const FOLLOWUP_STATE_LABEL: Record<string, string> = {
  PENDING: t("ssp.state.pending"),
  IN_PROGRESS: t("ssp.state.inProgress"),
  COMPLETED: t("ssp.state.completed"),
  OVERDUE: t("ssp.state.overdue"),
};

const TIME_SLOTS = [
  "08:00",
  "08:30",
  "09:00",
  "09:30",
  "10:00",
  "10:30",
  "11:00",
  "11:30",
  "14:00",
  "14:30",
  "15:00",
  "15:30",
  "16:00",
  "16:30",
  "17:00",
];

const FEEDBACK_CATEGORIES = [
  t("selfService.feedbackCategory.experience"),
  t("selfService.feedbackCategory.process"),
  t("selfService.feedbackCategory.report"),
  t("selfService.feedbackCategory.imaging"),
  t("selfService.feedbackCategory.other"),
];

const APPOINTMENT_STATE_LABEL: Record<string, string> = {
  SCHEDULED: t("ssp.apptState.scheduled"),
  CONFIRMED: t("ssp.apptState.confirmed"),
  REGISTERED: t("ssp.apptState.registered"),
  CHECKED_IN: t("ssp.apptState.checkedIn"),
  IN_PROGRESS: t("ssp.apptState.inProgress"),
  COMPLETED: t("ssp.apptState.completed"),
  CANCELLED: t("ssp.apptState.cancelled"),
  NO_SHOW: t("ssp.apptState.noShow"),
};

const REPORT_STATE_LABEL: Record<string, string> = {
  PUBLISHED: t("ssp.reportState.published"),
  AMENDED: t("ssp.reportState.amended"),
  SIGNED: t("ssp.reportState.signed"),
  SUBMITTED: t("ssp.reportState.submitted"),
};

// ===== Styles =====
const styles = {
  container: {
    maxWidth: 1000,
    margin: "0 auto",
    padding: "var(--space-6, 24px)",
    fontFamily: "-apple-system, sans-serif",
  },
  card: {
    background: "var(--bg-card)",
    borderRadius: 12,
    padding: "var(--space-6, 24px)",
    marginBottom: "var(--space-5, 20px)",
    boxShadow: "0 1px 4px rgba(0,0,0,0.08)",
    border: "1px solid var(--border-color)",
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: "var(--space-5, 20px)",
  },
  title: { margin: 0 },
  subTitle: { margin: 0, marginBottom: "var(--space-4, 16px)" },
  grid2: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: "var(--space-4, 16px)",
  },
  label: {
    fontSize: 12,
    color: "var(--text-muted, #64748b)",
    fontWeight: 600,
    marginBottom: "var(--space-1, 4px)",
  },
  value: { fontSize: 14, color: "var(--text-primary)" },
  table: { width: "100%", borderCollapse: "collapse" as const },
  th: {
    padding: "10px 12px",
    fontSize: 12,
    fontWeight: 600,
    color: "var(--text-muted, #64748b)",
    textAlign: "left" as const,
    borderBottom: "2px solid var(--border-color)",
  },
  td: {
    padding: "10px 12px",
    fontSize: 12,
    color: "var(--text-secondary)",
    borderBottom: "1px solid var(--border-color)",
  },
  badge: (status: string) => ({
    padding: "3px 10px",
    borderRadius: 6,
    fontSize: 12,
    fontWeight: 600,
    background:
      status === "已出报告" || status === "已发布"
        ? "var(--color-success-bg)"
        : status === "审核中"
          ? "var(--color-warning-bg)"
          : "var(--bg-card)",
    color:
      status === "已出报告" || status === "已发布"
        ? "var(--color-success)"
        : status === "审核中"
          ? "var(--color-warning)"
          : "var(--text-secondary)",
  }),
  btn: {
    padding: "6px 14px",
    borderRadius: 6,
    border: "none",
    fontSize: 12,
    fontWeight: 600,
    cursor: "pointer",
    background: "var(--color-primary-800)",
    color: "#fff",
  },
  btnGreen: {
    padding: "6px 14px",
    borderRadius: 6,
    border: "none",
    fontSize: 12,
    fontWeight: 600,
    cursor: "pointer",
    background: "#0d9488",
    color: "#fff",
  },
  imageGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(2, 1fr)",
    gap: "var(--space-3, 12px)",
  },
  imageCard: {
    background: "var(--bg-card)",
    borderRadius: 8,
    padding: "var(--space-3, 12px)",
    border: "1px solid var(--border-color)",
  },
  imagePlaceholder: {
    width: "100%",
    aspectRatio: "1",
    background: "var(--bg-elevated)",
    borderRadius: 6,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    color: "var(--text-muted, #94a3b8)",
    fontSize: 12,
    marginBottom: "var(--space-2, 8px)",
  },
  slider: { width: "100%", margin: "4px 0" },
  voucherBtn: {
    padding: "12px 24px",
    borderRadius: 8,
    border: "none",
    fontSize: 14,
    fontWeight: 600,
    cursor: "pointer",
    background: "#059669",
    color: "#fff",
  },
  voucherCode: {
    marginTop: "var(--space-3, 12px)",
    padding: "var(--space-3, 12px)",
    background: "var(--color-success-bg)",
    borderRadius: 8,
    fontSize: 16,
    fontWeight: 600,
    color: "var(--color-success)",
    fontFamily: "monospace",
    textAlign: "center" as const,
    letterSpacing: 2,
  },
  statRow: {
    display: "grid",
    gridTemplateColumns: "repeat(3, 1fr)",
    gap: "var(--space-4, 16px)",
    marginBottom: "var(--space-5, 20px)",
  },
  todoItem: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "12px 0",
    borderBottom: "1px solid var(--border-color)",
  },
};

// ===== Helpers =====
const fmtDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const fmtDateTime = (iso?: string) => {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${fmtDate(d)} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

const stateColor = (state: string): string => {
  if (
    state === "CANCELLED" ||
    state === "NO_SHOW" ||
    state === "REJECTED" ||
    state === "WITHDRAWN"
  )
    return "error";
  if (
    state === "COMPLETED" ||
    state === "PUBLISHED" ||
    state === "SIGNED" ||
    state === "CHECKED_IN" ||
    state === "CONFIRMED"
  )
    return "success";
  if (state === "IN_PROGRESS") return "processing";
  return "default";
};

// ===== MiniCalendar: 月份网格选日期 (周一起始, 禁选过去日期) =====
function MiniCalendar(props: {
  month: Date;
  selected?: string;
  onSelect: (dateStr: string) => void;
  onMonthChange: (month: Date) => void;
}) {
  const { month, selected, onSelect, onMonthChange } = props;
  const todayStr = fmtDate(new Date());
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const startDow = (new Date(year, monthIndex, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells: Array<string | null> = [];
  for (let i = 0; i < startDow; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++)
    cells.push(fmtDate(new Date(year, monthIndex, d)));
  const weekdayHeaders = [
    t("selfService.weekday.mon"),
    t("selfService.weekday.tue"),
    t("selfService.weekday.wed"),
    t("selfService.weekday.thu"),
    t("selfService.weekday.fri"),
    t("selfService.weekday.sat"),
    t("selfService.weekday.sun"),
  ];
  return (
    <div style={{ userSelect: "none" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 10,
        }}
      >
        <button
          type="button"
          onClick={() => onMonthChange(new Date(year, monthIndex - 1, 1))}
          style={{
            ...styles.btn,
            background: "var(--bg-card)",
            color: "var(--text-secondary)",
          }}
        >
          {t("selfService.booking.prevMonth")}
        </button>
        <div
          style={{
            fontSize: 14,
            fontWeight: 600,
            color: "var(--text-primary)",
          }}
        >
          {t("selfService.calendar.yearMonth", { year, month: monthIndex + 1 })}
        </div>
        <button
          type="button"
          onClick={() => onMonthChange(new Date(year, monthIndex + 1, 1))}
          style={{
            ...styles.btn,
            background: "var(--bg-card)",
            color: "var(--text-secondary)",
          }}
        >
          {t("selfService.booking.nextMonth")}
        </button>
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(7, 1fr)",
          gap: "var(--space-1, 4px)",
          marginBottom: "var(--space-1, 4px)",
        }}
      >
        {weekdayHeaders.map((w) => (
          <div
            key={w}
            style={{
              textAlign: "center",
              fontSize: 12,
              color: "var(--text-muted, #94a3b8)",
              fontWeight: 600,
            }}
          >
            {w}
          </div>
        ))}
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(7, 1fr)",
          gap: "var(--space-1, 4px)",
        }}
      >
        {cells.map((cell, i) => {
          if (!cell) return <div key={`e-${i}`} />;
          const disabled = cell < todayStr;
          const isSelected = cell === selected;
          const isToday = cell === todayStr;
          return (
            <button
              key={cell}
              type="button"
              disabled={disabled}
              onClick={() => onSelect(cell)}
              style={{
                padding: "8px 0",
                borderRadius: 8,
                fontSize: 12,
                cursor: disabled ? "not-allowed" : "pointer",
                border: isSelected
                  ? "2px solid var(--color-primary-800)"
                  : isToday
                    ? "2px solid #93c5fd"
                    : "1px solid var(--border-color)",
                background: isSelected
                  ? "var(--color-primary-800)"
                  : isToday
                    ? "var(--color-info-bg)"
                    : "var(--bg-card)",
                color: isSelected
                  ? "#fff"
                  : disabled
                    ? "#cbd5e1"
                    : "var(--text-secondary)",
                fontWeight: isToday || isSelected ? 700 : 400,
              }}
            >
              {Number(cell.slice(8))}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ===== Component =====
export default function SelfServicePortal() {
  const [loggedIn, setLoggedIn] = useState(false);
  const [loginId, setLoginId] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const [user, setUser] = useState<PortalPatientDto | null>(null);
  const [exams, setExams] = useState<ExamHistoryItemDto[]>([]);
  const [appointments, setAppointments] = useState<PortalAppointmentDto[]>([]);
  const [reports, setReports] = useState<PortalReportDto[]>([]);
  const [educations, setEducations] = useState<PortalEducationEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState("home");

  // 预约
  const [booking, setBooking] = useState<{
    modality?: string;
    bodyPart?: string;
    date?: string;
    slot?: string;
  }>({});
  const [calendarMonth, setCalendarMonth] = useState(() => new Date());
  const [bookingLoading, setBookingLoading] = useState(false);
  const [bookingDone, setBookingDone] = useState<PortalAppointmentDto | null>(
    null,
  );

  // 报告
  const [expandedReport, setExpandedReport] = useState<string | null>(null);

  // 影像
  const [selectedExam, setSelectedExam] = useState<ExamHistoryItemDto | null>(
    null,
  );
  const [images, setImages] = useState<ImagePreviewDto[]>([]);
  const [study, setStudy] = useState<PortalImageStudyDto | null>(null);
  const [voucherCode, setVoucherCode] = useState<string | null>(null);
  const [verifyCode, setVerifyCode] = useState("");
  const [verifyVoucher, setVerifyVoucher] = useState<
    (SelfVoucherDto & { found?: boolean }) | null
  >(null);
  const [verifyLoading, setVerifyLoading] = useState(false);

  // 反馈
  const [rating, setRating] = useState(0);
  const [feedbackCategory, setFeedbackCategory] = useState<string | undefined>(
    undefined,
  );
  const [feedbackComment, setFeedbackComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // 宣教
  const [expandedEdu, setExpandedEdu] = useState<string | null>(null);

  // [G005 W12-PatientService] 自助登记 (身份识别 / 签到 / 排队取号)
  const [srQuery, setSrQuery] = useState("");
  const [srIdentify, setSrIdentify] = useState<SelfIdentifyResultDto | null>(
    null,
  );
  const [srPatient, setSrPatient] = useState<SelfPatientDto | null>(null);
  const [srCheckIn, setSrCheckIn] = useState<SelfCheckInResultDto | null>(null);
  const [srQueue, setSrQueue] = useState<SelfQueueNumberDto | null>(null);
  const [srBusy, setSrBusy] = useState(false);

  // [W2-B] 临床数据 (列表 + 详情 Drawer)
  const [clinicalData, setClinicalData] = useState<PortalClinicalDataDto[]>([]);
  const [clinicalDetail, setClinicalDetail] =
    useState<PortalClinicalDataDto | null>(null);
  const [clinicalDrawerOpen, setClinicalDrawerOpen] = useState(false);
  const [clinicalDetailLoading, setClinicalDetailLoading] = useState(false);

  // [W2-B] 医护联系方式
  const [doctorContacts, setDoctorContacts] = useState<PortalMobileUserDto[]>(
    [],
  );
  const [nurseContacts, setNurseContacts] = useState<PortalMobileUserDto[]>([]);
  const [techContacts, setTechContacts] = useState<PortalMobileUserDto[]>([]);
  const [contactsLoading, setContactsLoading] = useState(false);

  // [v3.0.6.11-96 Wave3B G-30 P2] 随访管理: followupApi (list/create/complete 真实), 失败回退演示 + 标注
  const [followups, setFollowups] = useState<FollowUpPlan[]>([]);
  const [followupSource, setFollowupSource] = useState<"api" | "fallback">(
    "api",
  );
  const [followupLoading, setFollowupLoading] = useState(false);
  const [followupForm, setFollowupForm] = useState<{
    date: string;
    type: string;
    note: string;
  }>({
    date: fmtDate(new Date(new Date().getTime() + 7 * 86400000)),
    type: "复查",
    note: "",
  });
  const [followupCreating, setFollowupCreating] = useState(false);
  const [followupCompletingId, setFollowupCompletingId] = useState<
    string | null
  >(null);

  const openClinicalDetail = async (id: string) => {
    setClinicalDrawerOpen(true);
    setClinicalDetailLoading(true);
    try {
      const res = await patientPortalApi.getClinicalData(id);
      if (res.success) {
        const item = Array.isArray(res.data) ? res.data[0] : res.data;
        setClinicalDetail(item ?? null);
      } else {
        message.error(
          res.error?.message ?? t("selfService.clinicalDrawer.loadFailed"),
        );
      }
    } catch {
      message.error(t("selfService.clinicalDrawer.loadRetry"));
    } finally {
      setClinicalDetailLoading(false);
    }
  };

  const openContacts = async () => {
    setContactsLoading(true);
    try {
      const [docRes, nurseRes, techRes] = await Promise.all([
        patientPortalApi.getDoctorMobile(),
        patientPortalApi.getNurseMobile(),
        patientPortalApi.getTechMobile(),
      ]);
      if (docRes.success && Array.isArray(docRes.data))
        setDoctorContacts(docRes.data);
      if (nurseRes.success && Array.isArray(nurseRes.data))
        setNurseContacts(nurseRes.data);
      if (techRes.success && Array.isArray(techRes.data))
        setTechContacts(techRes.data);
    } catch {
      message.error(t("selfService.contacts.loadFailed"));
    } finally {
      setContactsLoading(false);
    }
  };

  const downloadReportText = (report: PortalReportDto) => {
    const lines = [
      t("ssp.text.examReportHeader"),
      `检查项目：${report.modality ?? "-"}（${report.bodyPart ?? t("ssp.unspecifiedPart")}）`,
      `检查日期：${fmtDateTime(report.examDate)}`,
      `报告状态：${REPORT_STATE_LABEL[report.state] ?? report.state}`,
      `签发时间：${fmtDateTime(report.signedAt)}`,
      "",
      t("ssp.text.findings"),
      report.findings || "-",
      "",
      t("ssp.text.diagnosis"),
      report.diagnosis || "-",
      "",
      t("ssp.text.impression"),
      report.impression || "-",
      "",
      t("ssp.text.conclusion"),
      report.conclusion || "-",
      "",
      t("ssp.text.recommendations"),
      report.recommendations || "-",
      "",
      t("ssp.text.legalFull"),
    ].join("\n");
    const blob = new Blob(["\ufeff" + lines], {
      type: "text/plain;charset=utf-8;",
    });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `报告_${report.id}.txt`;
    link.click();
    URL.revokeObjectURL(link.href);
    message.success(t("selfService.reports.downloaded"));
  };

  const printSelectedReport = (report: PortalReportDto) => {
    const rows: Array<readonly [string, unknown]> = [
      [
        t("ssp.reports.reportState"),
        REPORT_STATE_LABEL[report.state] ?? report.state,
      ],
      [t("ssp.reports.examDate"), fmtDateTime(report.examDate)],
      [t("ssp.reports.signedAt"), fmtDateTime(report.signedAt)],
      [t("apptPage.labelModality"), report.modality ?? "-"],
      [
        t("apptPage.labelBodyPart"),
        report.bodyPart ?? t("ssp.reports.unspecified"),
      ],
    ];
    const sections: Array<[string, string | undefined]> = [
      [t("ssp.reports.findings"), report.findings],
      [t("ssp.reports.diagnosis"), report.diagnosis],
      [t("ssp.reports.impression"), report.impression],
      [t("ssp.reports.conclusion"), report.conclusion],
      [t("ssp.reports.recommendations"), report.recommendations],
    ];
    const html = `<div class="print-sub">${escapeHtml(t("app.hospital"))}</div>
<div class="print-title">${escapeHtml(t("ssp.reports.detailTitle"))}</div>
${printKeyValueHtml(rows)}
${sections
  .map(
    ([label, value]) =>
      `<div class="print-sec">${escapeHtml(label)}</div><div class="print-body">${escapeHtml(value || "-")}</div>`,
  )
  .join("")}
<div class="print-footer"><span>${escapeHtml(t("exportPrint.printedAt"))}: ${escapeHtml(new Date().toLocaleString())}</span><span>${escapeHtml(t("ssp.text.legalFull"))}</span></div>`;
    const ok = printHtml(t("ssp.reports.print"), html);
    if (!ok) message.error(t("printExport.printFailed"));
  };

  const downloadExamReport = async (examId: string) => {
    try {
      const res = await patientPortalApi.getExamReport(examId);
      if (res.success && res.data) {
        const report = res.data;
        const lines = [
          t("ssp.text.historyReportHeader"),
          `检查项目：${report.modality ?? "影像检查"}（${report.bodyPart ?? t("ssp.unspecifiedPart")}）`,
          `检查日期：${report.examDate ? fmtDateTime(report.examDate) : "-"} · 状态：${REPORT_STATE_LABEL[report.state] ?? report.state}`,
          "",
          t("ssp.text.findings"),
          report.findings ?? "-",
          "",
          t("ssp.text.diagnosis"),
          report.diagnosis ?? "-",
          "",
          t("ssp.text.impression"),
          report.impression ?? "-",
          "",
          t("ssp.text.conclusion"),
          report.conclusion ?? "-",
          "",
          t("ssp.text.recommendations"),
          report.recommendations ?? "-",
        ].join("\n");
        const blob = new Blob(["\ufeff" + lines], {
          type: "text/plain;charset=utf-8;",
        });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = `检查报告_${report.id}.txt`;
        link.click();
        URL.revokeObjectURL(link.href);
        message.success(t("selfService.reports.downloaded"));
      } else {
        message.error(
          res.error?.message ?? t("selfService.reports.downloadFailed"),
        );
      }
    } catch {
      message.error(t("selfService.reports.downloadRetry"));
    }
  };

  const handleLogin = async () => {
    const keyword = loginId.trim();
    if (!keyword) {
      message.warning(t("selfService.login.inputRequired"));
      return;
    }
    setLoginLoading(true);
    setLoginError(null);
    try {
      const res = await patientPortalApi.listPatients();
      const list = res.success && Array.isArray(res.data) ? res.data : [];
      const match = list.find(
        (p) =>
          (p.phone && p.phone.includes(keyword)) ||
          (p.idNumber && p.idNumber.includes(keyword)) ||
          (p.id && p.id.includes(keyword)),
      );
      if (match) {
        setUser(match);
        setLoggedIn(true);
      } else {
        setLoginError(t("selfService.login.notFound"));
      }
    } catch {
      setLoginError(t("selfService.login.serviceUnavailable"));
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = () => {
    setLoggedIn(false);
    setUser(null);
    setExams([]);
    setAppointments([]);
    setReports([]);
    setEducations([]);
    setSelectedExam(null);
    setImages([]);
    setStudy(null);
    setVoucherCode(null);
    setBooking({});
    setBookingDone(null);
    setExpandedReport(null);
    setActiveTab("home");
    setClinicalData([]);
    setClinicalDetail(null);
    setClinicalDrawerOpen(false);
    setDoctorContacts([]);
    setNurseContacts([]);
    setTechContacts([]);
    setFollowups([]);
  };

  useEffect(() => {
    if (!loggedIn) return;
    let cancelled = false;
    void (async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const [userRes, examsRes, apptRes, reportRes, eduRes, clinicalRes] =
          await Promise.all([
            patientPortalApi.getPortalUser(user?.id || "current"),
            patientPortalApi.listExamHistory(user?.id || "current"),
            patientPortalApi.listAppointments(user?.id || "current"),
            patientPortalApi.listReports(user?.id || "current"),
            patientPortalApi.listEducation(),
            patientPortalApi.listClinicalData(),
          ]);
        if (cancelled) return;
        if (userRes.success && userRes.data) setUser(userRes.data);
        if (examsRes.success && Array.isArray(examsRes.data))
          setExams(examsRes.data);
        if (apptRes.success && apptRes.data && Array.isArray(apptRes.data))
          setAppointments(apptRes.data);
        if (
          reportRes.success &&
          reportRes.data &&
          Array.isArray(reportRes.data)
        )
          setReports(reportRes.data);
        if (eduRes.success && Array.isArray(eduRes.data))
          setEducations(eduRes.data);
        if (clinicalRes.success && Array.isArray(clinicalRes.data))
          setClinicalData(clinicalRes.data);
        if (!userRes.success && !examsRes.success)
          setLoadError(t("selfService.clinicalDrawer.loadRetry"));
      } catch {
        setLoadError(t("selfService.clinicalDrawer.loadRetry"));
      }
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loggedIn]);

  // [v3.0.6.11-96 Wave3B G-30 P2] 加载当前患者随访计划
  // [v3.0.6.11-99 Wave7B] 移动 H5: 优先 patient-portal 随访端点, 失败回退 followupApi → 演示数据 + 标注
  useEffect(() => {
    if (!loggedIn || !user?.id) return;
    let cancelled = false;
    void (async () => {
      setFollowupLoading(true);
      try {
        const portalRes = await patientPortalApi.listFollowups(user.id);
        if (cancelled) return;
        if (
          portalRes.success &&
          Array.isArray(portalRes.data) &&
          portalRes.data.length > 0
        ) {
          setFollowups(portalRes.data as unknown as FollowUpPlan[]);
          setFollowupSource("api");
        } else {
          const res = await followupApi.list({ patientId: user.id });
          if (cancelled) return;
          const items = res.success ? (res.data?.items ?? []) : [];
          if (res.success && items.length > 0) {
            setFollowups(items);
            setFollowupSource("api");
          } else {
            setFollowups(
              MOCK_FOLLOWUPS.map((f, i) => ({
                ...f,
                id: `FU-DEMO-${i + 1}`,
                createdAt: "",
                updatedAt: "",
              })) as FollowUpPlan[],
            );
            setFollowupSource("fallback");
          }
        }
      } catch {
        if (cancelled) return;
        setFollowups(
          MOCK_FOLLOWUPS.map((f, i) => ({
            ...f,
            id: `FU-DEMO-${i + 1}`,
            createdAt: "",
            updatedAt: "",
          })) as FollowUpPlan[],
        );
        setFollowupSource("fallback");
      } finally {
        if (!cancelled) setFollowupLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loggedIn]);

  // [v3.0.6.11-96 Wave3B G-30 P2] 自助预约随访 (followupApi.create), 失败回退本地新增 + 标注
  const submitFollowup = async () => {
    if (!user) return;
    if (!followupForm.date) {
      message.warning(t("selfService.followup.dateRequired"));
      return;
    }
    setFollowupCreating(true);
    try {
      const res = await followupApi.create({
        patientId: user.id,
        patientName: user.name ?? "",
        planDate: `${followupForm.date}T00:00:00+08:00`,
        intervalDays:
          FOLLOWUP_TYPES.find((t) => t.value === followupForm.type)
            ?.intervalDays ?? 30,
        note: followupForm.note || `${followupForm.type}随访`,
        reminderEnabled: true,
      });
      if (res.success && res.data) {
        setFollowups((prev) => [res.data as FollowUpPlan, ...prev]);
        setFollowupSource("api");
        message.success(t("selfService.followup.bookSuccess"));
        setFollowupForm({ ...followupForm, note: "" });
      } else {
        message.error(
          res.error?.message ?? t("selfService.booking.bookFailed"),
        );
      }
    } catch {
      // 失败回退: 本地新增并标注
      const local: FollowUpPlan = {
        id: `FU-LOCAL-${Date.now()}`,
        patientId: user.id,
        patientName: user.name ?? "",
        planDate: `${followupForm.date}T00:00:00+08:00`,
        intervalDays:
          FOLLOWUP_TYPES.find((t) => t.value === followupForm.type)
            ?.intervalDays ?? 30,
        nextDate: "",
        status: "PENDING",
        note: followupForm.note || `${followupForm.type}随访`,
        reminderEnabled: true,
        completedAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setFollowups((prev) => [local, ...prev]);
      if (followupSource !== "fallback") setFollowupSource("fallback");
      message.warning(t("selfService.followup.serviceUnavailable"));
    } finally {
      setFollowupCreating(false);
    }
  };

  // [v3.0.6.11-96 Wave3B G-30 P2] 完成登记
  // [v3.0.6.11-99 Wave7B] 移动 H5: 优先 patient-portal 完成端点, 失败回退 followupApi → 本地标注
  const completeFollowup = async (plan: FollowUpPlan) => {
    setFollowupCompletingId(plan.id);
    try {
      let res = await patientPortalApi.completeFollowup(plan.id);
      if (!res.success || !res.data)
        res = (await followupApi.complete(plan.id)) as unknown as typeof res;
      if (res.success && res.data) {
        const data =
          (res.data as { data?: FollowUpPlan } | null)?.data ?? res.data;
        setFollowups((prev) =>
          prev.map((p) => (p.id === plan.id ? (data as FollowUpPlan) : p)),
        );
        setFollowupSource("api");
        message.success(t("selfService.followup.completeSuccess"));
      } else {
        message.error(
          res.error?.message ?? t("selfService.followup.completeFailed"),
        );
      }
    } catch {
      setFollowups((prev) =>
        prev.map((p) =>
          p.id === plan.id
            ? ({
                ...p,
                status: "COMPLETED",
                completedAt: new Date().toISOString(),
                note: `${p.note}（本地完成登记，同步失败待重试）`,
              } as FollowUpPlan)
            : p,
        ),
      );
      message.warning(t("selfService.followup.completeLocal"));
    } finally {
      setFollowupCompletingId(null);
    }
  };

  useEffect(() => {
    if (!selectedExam) {
      setImages([]);
      setStudy(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        // [G005 W1-C] exam-history/:id/images 后端无此端点, 统一走 /patient-portal/images/:studyUid,
        // 电子胶片预览由 study.series 派生
        const studyRes = await patientPortalApi.listImages(selectedExam.id);
        if (cancelled) return;
        if (studyRes.success && studyRes.data) {
          setStudy(studyRes.data);
          setImages(
            (studyRes.data.series ?? []).map((s, i) => ({
              id: s.seriesInstanceUid || `series-${i}`,
              label: `序列 ${s.seriesNumber ?? i + 1}（${s.modality ?? "OT"}）· ${s.instanceCount ?? 0} 帧`,
              windowWidth: 1200,
              windowCenter: 40,
              invert: false,
            })),
          );
        }
      } catch {
        /* keep empty images */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedExam]);

  // ===== 预约流程 =====
  const modalityParts =
    MODALITIES.find((m) => m.value === booking.modality)?.parts ?? [];

  const submitBooking = async () => {
    if (
      !booking.modality ||
      !booking.bodyPart ||
      !booking.date ||
      !booking.slot
    ) {
      message.warning(t("selfService.booking.fillAll"));
      return;
    }
    if (!user) return;
    setBookingLoading(true);
    setBookingDone(null);
    try {
      const res = await patientPortalApi.createAppointment({
        patientId: user.id,
        modality: booking.modality,
        bodyPart: booking.bodyPart,
        scheduledAt: `${booking.date}T${booking.slot}:00+08:00`,
      });
      if (res.success && res.data) {
        message.success(t("selfService.booking.booked"));
        setBookingDone(res.data);
        setAppointments((prev) => [res.data!, ...prev]);
        setBooking({});
      } else {
        message.error(
          res.error?.message ?? t("selfService.booking.bookFailed"),
        );
      }
    } catch {
      message.error(t("selfService.booking.serviceUnavailable"));
    } finally {
      setBookingLoading(false);
    }
  };

  // ===== 报告 / 影像 =====
  const selectedReport = reports.find((r) => r.id === expandedReport) ?? null;

  const openViewer = (exam: ExamHistoryItemDto) => {
    window.open(
      `/dicom-viewer?studyUid=${encodeURIComponent(exam.id)}`,
      "_blank",
    );
  };

  const generateVoucher = async () => {
    if (!user) return;
    // [G005 W1-Controls P0-5] 凭证生成 → selfRegistrationApi.issueVoucher (MSW /self-registration/voucher 确定性)
    try {
      const res = await selfRegistrationApi.issueVoucher({
        patientId: user.id,
        patientName: user.name,
      });
      if (res.success && res.data) {
        setVoucherCode(res.data.code);
        message.success(
          t("w1Controls.selfService.voucherSuccess", { code: res.data.code }),
        );
      } else {
        message.error(
          res.error?.message ?? t("w1Controls.selfService.voucherFailed"),
        );
      }
    } catch {
      message.error(t("w1Controls.selfService.voucherFailed"));
    }
  };

  const verifyVoucherCode = async (code: string) => {
    const value = code.trim().toUpperCase();
    if (!value) return;
    setVerifyLoading(true);
    try {
      const res = await selfRegistrationApi.getVoucher(value);
      if (res.success && res.data) {
        setVerifyVoucher(res.data);
      } else {
        setVerifyVoucher({ found: false } as SelfVoucherDto & {
          found?: boolean;
        });
      }
    } catch {
      message.error(t("selfService.voucher.verifyFailed"));
      setVerifyVoucher(null);
    } finally {
      setVerifyLoading(false);
    }
  };

  const handleWindowChange = (
    id: string,
    type: "width" | "center",
    value: number,
  ) => {
    setImages((prev) =>
      prev.map((img) =>
        img.id === id
          ? {
              ...img,
              [type === "width" ? "windowWidth" : "windowCenter"]: value,
            }
          : img,
      ),
    );
  };

  const handleInvertToggle = (id: string) => {
    setImages((prev) =>
      prev.map((img) =>
        img.id === id ? { ...img, invert: !img.invert } : img,
      ),
    );
  };

  const getImageFilter = (img: ImagePreviewDto) => {
    const brightness = img.windowCenter / 40;
    const contrast = img.windowWidth / 400;
    return `brightness(${brightness}) contrast(${contrast})${img.invert ? " invert(1)" : ""}`;
  };

  const submitFeedback = async () => {
    if (!rating || rating < 1) {
      message.warning(t("selfService.feedback.ratingRequired"));
      return;
    }
    setSubmitting(true);
    try {
      const res = await patientPortalApi.submitFeedback({
        patientId: user?.id,
        patientName: user?.name,
        rating,
        category: feedbackCategory,
        comment: feedbackComment,
      });
      if (res.success && res.data) {
        message.success(t("selfService.feedback.thanks"));
        setRating(0);
        setFeedbackCategory(undefined);
        setFeedbackComment("");
      } else {
        message.error(
          res.error?.message ?? t("selfService.feedback.submitFailed"),
        );
      }
    } catch {
      message.error(t("selfService.feedback.serviceUnavailable"));
    } finally {
      setSubmitting(false);
    }
  };

  // ===== 首页待办 =====
  const upcomingAppointments = appointments
    .filter(
      (a) =>
        a.state !== "CANCELLED" &&
        a.state !== "NO_SHOW" &&
        new Date(a.scheduledAt).getTime() >= Date.now(),
    )
    .sort(
      (a, b) =>
        new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime(),
    );
  const latestReport = [...reports].sort((a, b) =>
    String(b.signedAt ?? b.examDate ?? "").localeCompare(
      String(a.signedAt ?? a.examDate ?? ""),
    ),
  )[0];
  const viewableExams = exams.filter((e) => e.hasImages);

  if (!loggedIn) {
    return (
      <div style={styles.container}>
        <Card
          bordered={false}
          style={{
            ...styles.card,
            maxWidth: 400,
            margin: "80px auto",
            textAlign: "center",
          }}
          styles={{ body: { padding: 0 } }}
        >
          <Title level={5} style={{ marginBottom: "var(--space-2, 8px)" }}>
            {t("selfService.login.title")}
          </Title>
          <p
            style={{
              fontSize: 12,
              color: "var(--text-muted, #64748b)",
              marginBottom: "var(--space-6, 24px)",
            }}
          >
            {t("selfService.login.hint")}
          </p>
          <input
            placeholder={t("selfService.login.placeholder")}
            value={loginId}
            onChange={(e) => setLoginId(e.target.value)}
            onKeyDown={(e) =>
              e.key === "Enter" && !loginLoading && void handleLogin()
            }
            style={{
              width: "100%",
              padding: "10px 14px",
              borderRadius: 8,
              border: "1px solid var(--border-color, #e2e8f0)",
              fontSize: 14,
              marginBottom: "var(--space-4, 16px)",
              boxSizing: "border-box" as const,
            }}
          />
          <button
            style={{
              ...styles.btn,
              width: "100%",
              padding: "12px",
              fontSize: 14,
            }}
            onClick={() => void handleLogin()}
            disabled={loginLoading}
          >
            {loginLoading
              ? t("selfService.login.searching")
              : t("selfService.login.search")}
          </button>
          {loginError && (
            <Alert
              type="error"
              showIcon
              message={loginError}
              style={{ marginTop: "var(--space-4, 16px)", textAlign: "left" }}
            />
          )}
          <div
            style={{
              marginTop: "var(--space-4, 16px)",
              fontSize: 12,
              color: "var(--text-muted, #94a3b8)",
            }}
          >
            {t("selfService.login.demo")}
          </div>
        </Card>
      </div>
    );
  }

  if (loading) {
    return (
      <div style={styles.container}>
        <div style={{ padding: "var(--space-20, 80px)", textAlign: "center" }}>
          <Spin size="large" tip={t("selfService.loading")}>
            <div style={{ height: 60 }} />
          </Spin>
        </div>
      </div>
    );
  }

  // [G005 W12-PatientService] 自助登记动作
  const doIdentify = async () => {
    const q = srQuery.trim();
    if (!q) {
      message.warning(t("w12Patient.sr.identify"));
      return;
    }
    setSrBusy(true);
    try {
      const body = /^\d{11}$/.test(q)
        ? { phone: q }
        : /^\d{17}[\dxX]$/.test(q)
          ? { idCard: q }
          : { empiId: q };
      const res = await selfRegistrationApi.identify(body);
      if (res.success && res.data) {
        setSrIdentify(res.data);
        const hit = res.data.matched ?? res.data.candidates[0] ?? null;
        setSrPatient(hit);
        if (!hit) message.warning(t("w12Patient.sr.identifyFailed"));
      } else {
        message.warning(t("w12Patient.sr.identifyFailed"));
      }
    } catch {
      message.error(t("w12Patient.loadFailed"));
    } finally {
      setSrBusy(false);
    }
  };

  const doCheckIn = async () => {
    if (!srPatient) return;
    setSrBusy(true);
    try {
      const res = await selfRegistrationApi.checkIn({
        patientId: srPatient.patientId,
      });
      if (res.success && res.data) {
        setSrCheckIn(res.data);
        if (res.data.status === "BLOCKED")
          message.warning(t("w12Patient.sr.checkIn.BLOCKED"));
        else message.success(t("w12Patient.sr.checkInBtn"));
      } else {
        message.error(
          res.error?.message || t("stage2Frontend.portal.checkInFailed"),
        );
      }
    } catch (e) {
      message.error(
        (e as Error)?.message || t("stage2Frontend.portal.checkInFailed"),
      );
    } finally {
      setSrBusy(false);
    }
  };

  const doQueueNumber = async () => {
    if (!srPatient) return;
    setSrBusy(true);
    try {
      const res = await selfRegistrationApi.issueQueueNumber({
        patientId: srPatient.patientId,
      });
      if (res.success && res.data) {
        setSrQueue(res.data);
        message.success(t("w12Patient.sr.issued"));
      } else {
        message.error(res.error?.message || t("w12Patient.loadFailed"));
      }
    } catch (e) {
      message.error((e as Error)?.message || t("w12Patient.loadFailed"));
    } finally {
      setSrBusy(false);
    }
  };

  const portalReportColumns: TableColumnsType<PortalReportDto> = [
    {
      title: t("selfService.reports.col.examItem"),
      dataIndex: "modality",
      key: "modality",
      render: (v: string) => v ?? "-",
    },
    {
      title: t("selfService.reports.col.bodyPart"),
      dataIndex: "bodyPart",
      key: "bodyPart",
      render: (v: string) => v ?? "-",
    },
    {
      title: t("selfService.reports.col.examDate"),
      dataIndex: "examDate",
      key: "examDate",
      render: (v: string) => fmtDateTime(v),
    },
    {
      title: t("selfService.reports.col.status"),
      dataIndex: "state",
      key: "state",
      render: (v: string) => (
        <span style={styles.badge(REPORT_STATE_LABEL[v] ?? v)}>
          {REPORT_STATE_LABEL[v] ?? v}
        </span>
      ),
    },
    {
      title: t("selfService.reports.col.signedAt"),
      dataIndex: "signedAt",
      key: "signedAt",
      render: (v: string) => fmtDateTime(v),
    },
    {
      title: t("selfService.reports.col.actions"),
      key: "actions",
      render: (_v: unknown, r: PortalReportDto) => (
        <button
          style={{ ...styles.btn, background: "#0d9488" }}
          onClick={() =>
            setExpandedReport(expandedReport === r.id ? null : r.id)
          }
        >
          {expandedReport === r.id
            ? t("selfService.reports.collapse")
            : t("selfService.reports.viewReport")}
        </button>
      ),
    },
  ];

  const portalImageColumns: TableColumnsType<ExamHistoryItemDto> = [
    {
      title: t("selfService.reports.col.examItem"),
      dataIndex: "examItem",
      key: "examItem",
      render: (v: string) => v,
    },
    {
      title: t("ssp.images.date"),
      dataIndex: "examDate",
      key: "examDate",
      render: (v: string) => v,
    },
    {
      title: t("selfService.reports.col.bodyPart"),
      dataIndex: "bodyPart",
      key: "bodyPart",
      render: (v: string) => v,
    },
    {
      title: t("selfService.reports.col.status"),
      dataIndex: "reportStatus",
      key: "reportStatus",
      render: (v: string) => <span style={styles.badge(v)}>{v}</span>,
    },
    {
      title: t("selfService.reports.col.actions"),
      key: "actions",
      render: (_v: unknown, exam: ExamHistoryItemDto) => (
        <>
          <button
            style={styles.btn}
            onClick={() =>
              setSelectedExam(selectedExam?.id === exam.id ? null : exam)
            }
          >
            {selectedExam?.id === exam.id
              ? t("selfService.images.collapse")
              : t("selfService.images.viewImage")}
          </button>
          <button
            style={{ ...styles.btnGreen, marginLeft: "var(--space-2, 8px)" }}
            onClick={() => openViewer(exam)}
          >
            {t("selfService.images.openViewer")}
          </button>
        </>
      ),
    },
  ];

  const portalClinicalColumns: TableColumnsType<PortalClinicalDataDto> = [
    {
      title: t("selfService.reports.col.examItem"),
      dataIndex: "examType",
      key: "examType",
      render: (v: string) => v ?? "-",
    },
    {
      title: t("selfService.reports.col.bodyPart"),
      dataIndex: "bodyPart",
      key: "bodyPart",
      render: (v: string) => v ?? "-",
    },
    {
      title: t("ssp.images.date"),
      dataIndex: "examDate",
      key: "examDate",
      render: (v: string) => v ?? "-",
    },
    {
      title: t("selfService.reports.col.status"),
      dataIndex: "reportStatus",
      key: "reportStatus",
      render: (v: string) => (
        <span style={styles.badge(v ?? "")}>{v ?? "-"}</span>
      ),
    },
    {
      title: t("selfService.reports.col.actions"),
      key: "actions",
      render: (_v: unknown, d: PortalClinicalDataDto) => (
        <button
          style={{ ...styles.btn, background: "#0d9488" }}
          onClick={() => void openClinicalDetail(d.id)}
        >
          {t("ssp.clinical.viewDetail")}
        </button>
      ),
    },
  ];

  const tabItems = [
    {
      key: "home",
      label: t("selfService.tab.home"),
      children: (
        <div>
          <StatCardGrid
            minWidth={200}
            gap={16}
            style={{ marginBottom: "var(--space-5, 20px)" }}
          >
            <StatCard
              title={t("selfService.home.examRecords")}
              value={exams.length}
              suffix={t("selfService.home.examRecordsSuffix")}
            />
            <StatCard
              title={t("selfService.home.pendingAppointments")}
              value={upcomingAppointments.length}
              suffix={t("selfService.home.pendingAppointmentsSuffix")}
            />
            <StatCard
              title={t("selfService.home.reports")}
              value={reports.length}
              suffix={t("selfService.home.reportsSuffix")}
            />
          </StatCardGrid>
          <Card
            bordered={false}
            style={styles.card}
            styles={{ body: { padding: 0 } }}
            size="small"
          >
            <Title level={4} style={styles.subTitle}>
              {t("selfService.home.todayTodo")}
            </Title>
            {upcomingAppointments.length === 0 && reports.length === 0 ? (
              <Empty
                description={t("selfService.home.noTodo")}
                image={Empty.PRESENTED_IMAGE_SIMPLE}
              />
            ) : (
              <div>
                {upcomingAppointments.slice(0, 3).map((a) => (
                  <div key={a.id} style={styles.todoItem}>
                    <div>
                      <div
                        style={{
                          fontSize: 14,
                          fontWeight: 600,
                          color: "var(--text-primary)",
                        }}
                      >
                        {a.modality} · {a.bodyPart ?? t("ssp.unspecifiedPart")}
                      </div>
                      <div
                        style={{
                          fontSize: 12,
                          color: "var(--text-muted, #64748b)",
                        }}
                      >
                        {fmtDateTime(a.scheduledAt)}
                        {t("ssp.home.examSuffix")}
                      </div>
                    </div>
                    <Tag color="processing">
                      {t("selfService.home.appointmentReminder")}
                    </Tag>
                  </div>
                ))}
                {reports.length > 0 && (
                  <div style={styles.todoItem}>
                    <div>
                      <div
                        style={{
                          fontSize: 14,
                          fontWeight: 600,
                          color: "var(--text-primary)",
                        }}
                      >
                        {latestReport?.modality ?? ""} ·{" "}
                        {latestReport?.bodyPart ?? t("ssp.home.imageFallback")}
                        {t("ssp.home.reportPublished")}
                      </div>
                      <div
                        style={{
                          fontSize: 12,
                          color: "var(--text-muted, #64748b)",
                        }}
                      >
                        {t("selfService.home.signedTime")}{" "}
                        {fmtDateTime(latestReport?.signedAt)}
                      </div>
                    </div>
                    <div>
                      <Tag color="success">
                        {t("selfService.home.reportNotice")}
                      </Tag>
                      <button
                        style={{
                          ...styles.btn,
                          marginLeft: "var(--space-2, 8px)",
                        }}
                        onClick={() => {
                          setActiveTab("reports");
                        }}
                      >
                        {t("selfService.home.viewReport")}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </Card>
          {upcomingAppointments.length > 0 && (
            <Card
              bordered={false}
              style={styles.card}
              styles={{ body: { padding: 0 } }}
              size="small"
            >
              <Title level={4} style={styles.subTitle}>
                {t("selfService.home.recentAppointments")}
              </Title>
              {upcomingAppointments.slice(0, 3).map((a) => (
                <div key={a.id} style={styles.todoItem}>
                  <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                    {a.modality} · {a.bodyPart ?? "-"}
                  </div>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "var(--space-2, 8px)",
                    }}
                  >
                    <span
                      style={{
                        fontSize: 12,
                        color: "var(--text-muted, #64748b)",
                      }}
                    >
                      {fmtDateTime(a.scheduledAt)}
                    </span>
                    <Tag color={stateColor(a.state)}>
                      {APPOINTMENT_STATE_LABEL[a.state] ?? a.state}
                    </Tag>
                  </div>
                </div>
              ))}
            </Card>
          )}
        </div>
      ),
    },
    {
      key: "booking",
      label: t("selfService.tab.booking"),
      children: (
        <div>
          {bookingDone && (
            <Card
              bordered={false}
              style={{
                ...styles.card,
                border: "1px solid var(--color-success-border)",
                background: "var(--color-success-bg)",
              }}
              styles={{ body: { padding: 0 } }}
            >
              <Title level={4} style={{ ...styles.subTitle }}>
                {t("selfService.booking.success")}
              </Title>
              <div style={styles.grid2}>
                <div>
                  <div style={styles.label}>
                    {t("selfService.booking.examType")}
                  </div>
                  <div style={styles.value}>
                    {bookingDone.modality}（
                    {bookingDone.bodyPart ?? t("ssp.unspecifiedPart")}）
                  </div>
                </div>
                <div>
                  <div style={styles.label}>
                    {t("selfService.booking.appointmentTime")}
                  </div>
                  <div style={styles.value}>
                    {fmtDateTime(bookingDone.scheduledAt)}
                  </div>
                </div>
                <div>
                  <div style={styles.label}>
                    {t("selfService.booking.appointmentId")}
                  </div>
                  <div style={styles.value}>{bookingDone.id}</div>
                </div>
                <div>
                  <div style={styles.label}>
                    {t("selfService.booking.status")}
                  </div>
                  <div style={styles.value}>
                    {APPOINTMENT_STATE_LABEL[bookingDone.state] ??
                      bookingDone.state}
                  </div>
                </div>
              </div>
              <p
                style={{
                  fontSize: 12,
                  color: "#059669",
                  marginTop: "var(--space-3, 12px)",
                }}
              >
                {t("ssp.booking.arrivalNotice")}
              </p>
            </Card>
          )}
          <Card
            bordered={false}
            style={styles.card}
            styles={{ body: { padding: 0 } }}
            size="small"
          >
            <Title level={4} style={styles.subTitle}>
              {t("selfService.booking.selectType")}
            </Title>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(4, 1fr)",
                gap: "var(--space-3, 12px)",
              }}
            >
              {MODALITIES.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  onClick={() =>
                    setBooking({
                      ...booking,
                      modality: m.value,
                      bodyPart: undefined,
                    })
                  }
                  style={{
                    padding: "16px 8px",
                    borderRadius: 10,
                    cursor: "pointer",
                    fontSize: 12,
                    border:
                      booking.modality === m.value
                        ? "2px solid var(--color-primary-800)"
                        : "1px solid var(--border-color)",
                    background:
                      booking.modality === m.value
                        ? "var(--color-info-bg)"
                        : "var(--bg-card)",
                    color:
                      booking.modality === m.value
                        ? "var(--color-primary-800)"
                        : "#475569",
                    fontWeight: booking.modality === m.value ? 700 : 500,
                  }}
                >
                  <div style={{ fontSize: 16, fontWeight: 600 }}>{m.value}</div>
                  <div
                    style={{
                      fontSize: 11,
                      marginTop: "var(--space-1, 4px)",
                      color: "var(--text-muted, #94a3b8)",
                    }}
                  >
                    {m.label}
                  </div>
                </button>
              ))}
            </div>
          </Card>
          {booking.modality && (
            <Card
              bordered={false}
              style={styles.card}
              styles={{ body: { padding: 0 } }}
              size="small"
            >
              <Title level={4} style={styles.subTitle}>
                {t("selfService.booking.selectPart")}
              </Title>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                {modalityParts.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setBooking({ ...booking, bodyPart: p })}
                    style={{
                      padding: "8px 18px",
                      borderRadius: 8,
                      cursor: "pointer",
                      fontSize: 12,
                      border:
                        booking.bodyPart === p
                          ? "2px solid #0d9488"
                          : "1px solid var(--border-color)",
                      background:
                        booking.bodyPart === p
                          ? "rgba(13,148,136,0.12)"
                          : "var(--bg-card)",
                      color: booking.bodyPart === p ? "#0f766e" : "#475569",
                      fontWeight: booking.bodyPart === p ? 700 : 500,
                    }}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </Card>
          )}
          {booking.modality && (
            <Card
              bordered={false}
              style={styles.card}
              styles={{ body: { padding: 0 } }}
              size="small"
            >
              <Title level={4} style={styles.subTitle}>
                {t("selfService.booking.selectDate")}
              </Title>
              <MiniCalendar
                month={calendarMonth}
                selected={booking.date}
                onSelect={(d) => setBooking({ ...booking, date: d })}
                onMonthChange={setCalendarMonth}
              />
            </Card>
          )}
          {booking.modality && booking.date && (
            <Card
              bordered={false}
              style={styles.card}
              styles={{ body: { padding: 0 } }}
              size="small"
            >
              <Title level={4} style={styles.subTitle}>
                {t("selfService.booking.selectSlot")} — {booking.date}
              </Title>
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: "var(--space-2, 8px)",
                }}
              >
                {TIME_SLOTS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setBooking({ ...booking, slot: s })}
                    style={{
                      padding: "7px 14px",
                      borderRadius: 8,
                      cursor: "pointer",
                      fontSize: 12,
                      border:
                        booking.slot === s
                          ? "2px solid var(--color-primary-800)"
                          : "1px solid var(--border-color)",
                      background:
                        booking.slot === s
                          ? "var(--color-info-bg)"
                          : "var(--bg-card)",
                      color:
                        booking.slot === s
                          ? "var(--color-primary-800)"
                          : "#475569",
                      fontWeight: booking.slot === s ? 700 : 500,
                    }}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </Card>
          )}
          {booking.modality &&
            booking.bodyPart &&
            booking.date &&
            booking.slot && (
              <Card
                bordered={false}
                style={{
                  ...styles.card,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
                styles={{ body: { padding: 0 } }}
              >
                <div>
                  <div
                    style={{
                      fontSize: 14,
                      fontWeight: 600,
                      color: "var(--text-primary)",
                    }}
                  >
                    {booking.modality} · {booking.bodyPart} · {booking.date}{" "}
                    {booking.slot}
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      color: "var(--text-muted, #64748b)",
                      marginTop: "var(--space-1, 4px)",
                    }}
                  >
                    {t("selfService.booking.confirmHint")}
                  </div>
                </div>
                <button
                  style={{ ...styles.btn, padding: "12px 28px", fontSize: 14 }}
                  onClick={() => void submitBooking()}
                  disabled={bookingLoading}
                >
                  {bookingLoading
                    ? t("selfService.booking.submitting")
                    : t("selfService.booking.confirm")}
                </button>
              </Card>
            )}
        </div>
      ),
    },
    {
      key: "reports",
      label: t("selfService.tab.reports"),
      children: (
        <div>
          <Card
            bordered={false}
            style={styles.card}
            styles={{ body: { padding: 0 } }}
            size="small"
          >
            <Title level={4} style={styles.subTitle}>
              {t("selfService.reports.title")}（{reports.length}）
            </Title>
            {reports.length === 0 ? (
              <Empty
                description={t("selfService.reports.noReports")}
                image={Empty.PRESENTED_IMAGE_SIMPLE}
              />
            ) : (
              <DataTable<PortalReportDto>
                columns={portalReportColumns}
                dataSource={reports}
                rowKey="id"
              />
            )}
          </Card>
          {selectedReport && (
            <Card
              bordered={false}
              style={styles.card}
              styles={{ body: { padding: 0 } }}
              size="small"
            >
              <Title
                level={4}
                style={{
                  ...styles.subTitle,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <span>
                  {t("ssp.reports.detailTitle")} —{" "}
                  {selectedReport.modality ?? t("ssp.home.imageFallback")}（
                  {selectedReport.bodyPart ?? t("ssp.reports.unspecified")}）
                </span>
                {selectedReport.isCritical && (
                  <Tag color="error">{t("ssp.reports.critical")}</Tag>
                )}
              </Title>
              <Descriptions
                column={1}
                size="small"
                bordered
                items={[
                  {
                    key: "state",
                    label: t("ssp.reports.reportState"),
                    children: (
                      <Tag color={stateColor(selectedReport.state)}>
                        {REPORT_STATE_LABEL[selectedReport.state] ??
                          selectedReport.state}
                      </Tag>
                    ),
                  },
                  {
                    key: "examDate",
                    label: t("ssp.reports.examDate"),
                    children: fmtDateTime(selectedReport.examDate),
                  },
                  {
                    key: "signedAt",
                    label: t("ssp.reports.signedAt"),
                    children: fmtDateTime(selectedReport.signedAt),
                  },
                  {
                    key: "findings",
                    label: t("ssp.reports.findings"),
                    children: selectedReport.findings || "-",
                  },
                  {
                    key: "diagnosis",
                    label: t("ssp.reports.diagnosis"),
                    children: selectedReport.diagnosis || "-",
                  },
                  {
                    key: "impression",
                    label: t("ssp.reports.impression"),
                    children: selectedReport.impression || "-",
                  },
                  {
                    key: "recommendations",
                    label: t("ssp.reports.recommendations"),
                    children: selectedReport.recommendations || "-",
                  },
                  {
                    key: "conclusion",
                    label: t("ssp.reports.conclusion"),
                    children: selectedReport.conclusion || "-",
                  },
                ]}
              />
              <div
                style={{
                  marginTop: "var(--space-3, 12px)",
                  display: "flex",
                  gap: "var(--space-2, 8px)",
                }}
              >
                <button
                  style={{
                    ...styles.btn,
                    background: "#059669",
                    display: "flex",
                    alignItems: "center",
                    gap: "var(--space-1, 4px)",
                  }}
                  onClick={() => downloadReportText(selectedReport)}
                >
                  <Download size={13} />
                  {t("ssp.reports.download")}
                </button>
                <button
                  style={{
                    ...styles.btnGreen,
                    background: "var(--color-primary-800)",
                    display: "flex",
                    alignItems: "center",
                    gap: "var(--space-1, 4px)",
                  }}
                  onClick={() => printSelectedReport(selectedReport)}
                >
                  <Printer size={13} />
                  {t("ssp.reports.print")}
                </button>
              </div>
              <p
                style={{
                  fontSize: 12,
                  color: "var(--text-muted, #94a3b8)",
                  marginTop: "var(--space-4, 16px)",
                }}
              >
                {t("ssp.reports.legalNote")}
              </p>
            </Card>
          )}
          {!selectedReport &&
            exams.filter((e) => e.reportContent).length > 0 && (
              <Card
                bordered={false}
                style={styles.card}
                styles={{ body: { padding: 0 } }}
                size="small"
              >
                <Title level={4} style={styles.subTitle}>
                  {t("selfService.reports.historyTitle")}
                </Title>
                {exams
                  .filter((e) => e.reportContent)
                  .map((exam) => (
                    <div key={exam.id} style={styles.todoItem}>
                      <div>
                        <div
                          style={{
                            fontSize: 14,
                            fontWeight: 600,
                            color: "var(--text-primary)",
                          }}
                        >
                          {exam.examItem}
                        </div>
                        <div
                          style={{
                            fontSize: 12,
                            color: "var(--text-muted, #64748b)",
                          }}
                        >
                          {exam.examDate} · {exam.bodyPart}
                        </div>
                      </div>
                      <div
                        style={{ display: "flex", gap: "var(--space-2, 8px)" }}
                      >
                        <button
                          style={{ ...styles.btnGreen }}
                          onClick={() =>
                            setExpandedReport(
                              expandedReport === exam.id ? null : exam.id,
                            )
                          }
                        >
                          {expandedReport === exam.id
                            ? t("selfService.reports.collapse")
                            : t("selfService.reports.view")}
                        </button>
                        <button
                          style={{ ...styles.btnGreen, background: "#059669" }}
                          onClick={() => void downloadExamReport(exam.id)}
                        >
                          {t("ssp.reports.downloadShort")}
                        </button>
                      </div>
                    </div>
                  ))}
                {expandedReport &&
                  (() => {
                    const exam = exams.find((e) => e.id === expandedReport);
                    if (!exam?.reportContent) return null;
                    return (
                      <div
                        style={{
                          marginTop: "var(--space-4, 16px)",
                          padding: "var(--space-4, 16px)",
                          background: "var(--bg-card)",
                          borderRadius: 8,
                          border: "1px solid var(--border-color)",
                          whiteSpace: "pre-wrap",
                          fontSize: 12,
                          lineHeight: 1.7,
                          color: "var(--text-secondary)",
                        }}
                      >
                        {exam.reportContent}
                        {exam.diagnosis && (
                          <div style={{ marginTop: "var(--space-3, 12px)" }}>
                            <div style={styles.label}>
                              {t("selfService.reports.diagnosisLabel")}
                            </div>
                            <div style={styles.value}>{exam.diagnosis}</div>
                          </div>
                        )}
                        {exam.recommendations && (
                          <div style={{ marginTop: "var(--space-2, 8px)" }}>
                            <div style={styles.label}>
                              {t("selfService.reports.recommendationsLabel")}
                            </div>
                            <div style={styles.value}>
                              {exam.recommendations}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}
              </Card>
            )}
        </div>
      ),
    },
    {
      key: "images",
      label: t("selfService.tab.images"),
      children: (
        <div>
          <Card
            bordered={false}
            style={styles.card}
            styles={{ body: { padding: 0 } }}
            size="small"
          >
            <Title level={4} style={styles.subTitle}>
              {t("selfService.images.viewableTitle")}
            </Title>
            {viewableExams.length === 0 ? (
              <Empty
                description={t("selfService.images.noImages")}
                image={Empty.PRESENTED_IMAGE_SIMPLE}
              />
            ) : (
              <DataTable<ExamHistoryItemDto>
                columns={portalImageColumns}
                dataSource={viewableExams}
                rowKey="id"
              />
            )}
          </Card>
          {selectedExam && (
            <Card
              bordered={false}
              style={styles.card}
              styles={{ body: { padding: 0 } }}
              size="small"
            >
              <Title level={4} style={styles.subTitle}>
                {t("selfService.images.electronicFilm")} —{" "}
                {selectedExam.examItem}
              </Title>
              {study && study.series.length > 0 && (
                <div
                  style={{
                    marginBottom: "var(--space-4, 16px)",
                    padding: "var(--space-3, 12px)",
                    background: "var(--bg-card)",
                    borderRadius: 8,
                    border: "1px solid var(--border-color)",
                  }}
                >
                  <div
                    style={{
                      fontSize: 12,
                      color: "var(--text-muted, #64748b)",
                      marginBottom: "var(--space-2, 8px)",
                    }}
                  >
                    {t("ssp.images.dicomExamNo")}
                    {study.studyInstanceUid} · WADO-RS：
                    <code style={{ fontSize: 11 }}>{study.wadoRs.study}</code>
                  </div>
                  {study.series.map((s) => (
                    <div
                      key={s.seriesInstanceUid}
                      style={{
                        fontSize: 12,
                        color: "var(--text-secondary)",
                        marginBottom: "var(--space-1, 4px)",
                      }}
                    >
                      {t("ssp.images.seriesPrefix")}
                      {s.seriesNumber ?? "-"}（{s.modality}）：{s.instanceCount}
                      {t("ssp.images.framesSuffix")}
                      <span
                        style={{
                          color: "var(--text-muted, #94a3b8)",
                          marginLeft: "var(--space-2, 8px)",
                        }}
                      >
                        {s.wadoRs.instances}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              <div style={styles.imageGrid}>
                {images.map((img) => (
                  <div key={img.id} style={styles.imageCard}>
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        color: "var(--text-primary)",
                        marginBottom: "var(--space-2, 8px)",
                      }}
                    >
                      {img.label}
                    </div>
                    <div
                      style={{
                        ...styles.imagePlaceholder,
                        filter: getImageFilter(img),
                        background: "#1e293b",
                      }}
                    >
                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "repeat(8,1fr)",
                          gap: 1,
                          padding: "var(--space-2, 8px)",
                          width: "100%",
                          height: "100%",
                          boxSizing: "border-box" as const,
                        }}
                      >
                        {Array.from({ length: 64 }).map((_, i) => (
                          <div
                            key={i}
                            style={{
                              // [v3.0.6.21-2] 占位格亮度按格索引确定性派生
                              background: `hsl(200,10%,${20 + seededUnit(`portal:placeholderCell:${i}`) * 20}%)`,
                              borderRadius: 1,
                            }}
                          />
                        ))}
                      </div>
                    </div>
                    <div style={{ marginTop: "var(--space-2, 8px)" }}>
                      <div>
                        <label style={styles.label}>
                          {t("ssp.images.windowWidth")}
                        </label>
                        <input
                          type="range"
                          min={100}
                          max={2000}
                          value={img.windowWidth}
                          onChange={(e) =>
                            handleWindowChange(img.id, "width", +e.target.value)
                          }
                          style={styles.slider}
                        />
                      </div>
                      <div>
                        <label style={styles.label}>
                          {t("ssp.images.windowCenter")}
                        </label>
                        <input
                          type="range"
                          min={-100}
                          max={500}
                          value={img.windowCenter}
                          onChange={(e) =>
                            handleWindowChange(
                              img.id,
                              "center",
                              +e.target.value,
                            )
                          }
                          style={styles.slider}
                        />
                      </div>
                      <button
                        onClick={() => handleInvertToggle(img.id)}
                        style={{
                          padding: "4px 10px",
                          borderRadius: 4,
                          border: "1px solid var(--border-color)",
                          fontSize: 12,
                          cursor: "pointer",
                          background: img.invert
                            ? "var(--color-primary-500)"
                            : "var(--bg-card)",
                          color: img.invert ? "#fff" : "#64748b",
                        }}
                      >
                        {img.invert
                          ? t("selfService.images.cancelInvert")
                          : t("selfService.images.invert")}
                      </button>
                      <button
                        style={{
                          ...styles.btnGreen,
                          marginLeft: "var(--space-2, 8px)",
                        }}
                        onClick={() => openViewer(selectedExam)}
                      >
                        {t("selfService.images.fullView")}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}
          <Card
            bordered={false}
            style={{ ...styles.card, textAlign: "center" }}
            styles={{ body: { padding: 0 } }}
          >
            <Title level={4} style={{ ...styles.subTitle, textAlign: "left" }}>
              {t("selfService.voucher.title")}
            </Title>
            <p
              style={{
                fontSize: 12,
                color: "var(--text-muted, #64748b)",
                marginBottom: "var(--space-4, 16px)",
              }}
            >
              {t("selfService.voucher.hint")}
            </p>
            {!voucherCode ? (
              <button style={styles.voucherBtn} onClick={generateVoucher}>
                {t("selfService.voucher.generate")}
              </button>
            ) : (
              <div>
                <div
                  style={{
                    fontSize: 12,
                    color: "var(--text-muted, #64748b)",
                    marginBottom: "var(--space-2, 8px)",
                  }}
                >
                  {t("selfService.voucher.yourVoucher")}：
                </div>
                <div style={styles.voucherCode}>{voucherCode}</div>
                <div
                  style={{
                    fontSize: 12,
                    color: "var(--text-muted, #94a3b8)",
                    marginTop: "var(--space-2, 8px)",
                  }}
                >
                  {t("selfService.voucher.validity")}
                </div>
              </div>
            )}
          </Card>
          <Card
            bordered={false}
            style={{ ...styles.card, textAlign: "left" }}
            styles={{ body: { padding: 0 } }}
          >
            <Title level={4} style={{ ...styles.subTitle }}>
              {t("selfService.voucher.verifyTitle")}
            </Title>
            <p
              style={{
                fontSize: 12,
                color: "var(--text-muted, #64748b)",
                marginBottom: "var(--space-4, 16px)",
              }}
            >
              {t("selfService.voucher.verifyHint")}
            </p>
            <Input.Search
              value={verifyCode}
              onChange={(e) => setVerifyCode(e.target.value)}
              onSearch={(v) => void verifyVoucherCode(v)}
              placeholder={t("selfService.voucher.verifyPlaceholder")}
              enterButton={t("selfService.voucher.verify")}
              loading={verifyLoading}
              allowClear
            />
            {verifyVoucher &&
              ((verifyVoucher as { found?: boolean }).found === false ? (
                <Alert
                  style={{ marginTop: "var(--space-3, 12px)" }}
                  type="error"
                  showIcon
                  message={t("selfService.voucher.notFound")}
                />
              ) : (
                <div style={{ marginTop: "var(--space-3, 12px)" }}>
                  <Alert
                    type={
                      new Date(verifyVoucher.expiresAt).getTime() > Date.now()
                        ? "success"
                        : "warning"
                    }
                    showIcon
                    message={
                      new Date(verifyVoucher.expiresAt).getTime() > Date.now()
                        ? t("selfService.voucher.valid")
                        : t("selfService.voucher.expired")
                    }
                  />
                  <Descriptions
                    size="small"
                    column={1}
                    bordered
                    style={{ marginTop: "var(--space-3, 12px)" }}
                  >
                    <Descriptions.Item label={t("selfService.voucher.code")}>
                      <span style={{ fontFamily: "monospace" }}>
                        {verifyVoucher.code}
                      </span>
                    </Descriptions.Item>
                    <Descriptions.Item label={t("selfService.voucher.type")}>
                      {verifyVoucher.typeLabel}
                    </Descriptions.Item>
                    <Descriptions.Item label={t("selfService.voucher.status")}>
                      <Tag
                        color={
                          verifyVoucher.status === "ACTIVE"
                            ? "green"
                            : "default"
                        }
                      >
                        {verifyVoucher.status}
                      </Tag>
                    </Descriptions.Item>
                    <Descriptions.Item label={t("selfService.voucher.patient")}>
                      {verifyVoucher.patientName ?? "-"}
                      {verifyVoucher.patientId
                        ? ` (${verifyVoucher.patientId})`
                        : ""}
                    </Descriptions.Item>
                    <Descriptions.Item
                      label={t("selfService.voucher.issuedAt")}
                    >
                      {fmtDateTime(verifyVoucher.issuedAt)}
                    </Descriptions.Item>
                    <Descriptions.Item
                      label={t("selfService.voucher.expiresAt")}
                    >
                      {fmtDateTime(verifyVoucher.expiresAt)}
                    </Descriptions.Item>
                    <Descriptions.Item label={t("selfService.voucher.booth")}>
                      {verifyVoucher.booth ?? "-"}
                    </Descriptions.Item>
                  </Descriptions>
                </div>
              ))}
          </Card>
        </div>
      ),
    },
    {
      key: "education",
      label: t("selfService.tab.education"),
      children: (
        <div>
          <Card
            bordered={false}
            style={styles.card}
            styles={{ body: { padding: 0 } }}
            size="small"
          >
            <Title level={4} style={styles.subTitle}>
              {t("selfService.education.title")}（{educations.length}）
            </Title>
            {educations.length === 0 ? (
              <Empty
                description={t("selfService.education.noData")}
                image={Empty.PRESENTED_IMAGE_SIMPLE}
              />
            ) : (
              educations.map((edu, idx) => {
                const id = edu.id ?? edu.key ?? `edu-${idx}`;
                const title = edu.title ?? edu.label ?? `宣教资料 ${idx + 1}`;
                const body =
                  edu.content ??
                  (typeof edu.value === "string" ? edu.value : "");
                const summary = edu.summary;
                const contentType = edu.contentType;
                const isOpen = expandedEdu === id;
                return (
                  <div
                    key={id}
                    style={{
                      padding: "14px 0",
                      borderBottom: "1px solid var(--border-color)",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <div>
                        <div
                          style={{
                            fontSize: 14,
                            fontWeight: 600,
                            color: "var(--text-primary)",
                            display: "flex",
                            alignItems: "center",
                            gap: "var(--space-2, 8px)",
                          }}
                        >
                          {title}
                          {contentType === "video" && (
                            <Tag color="blue">
                              {t("selfService.education.video")}
                            </Tag>
                          )}
                          {contentType === "audio" && (
                            <Tag color="purple">
                              {t("selfService.education.audio")}
                            </Tag>
                          )}
                          {contentType === "text" && (
                            <Tag>{t("ssp.education.text")}</Tag>
                          )}
                          {edu.category === "pre_exam" && (
                            <Tag color="orange">
                              {t("ssp.education.preExam")}
                            </Tag>
                          )}
                          {edu.category === "post_exam" && (
                            <Tag color="cyan">
                              {t("ssp.education.postExam")}
                            </Tag>
                          )}
                        </div>
                        {summary && (
                          <div
                            style={{
                              fontSize: 12,
                              color: "var(--text-muted, #94a3b8)",
                              marginTop: 2,
                            }}
                          >
                            {summary}
                          </div>
                        )}
                      </div>
                      {body && (
                        <button
                          style={{ ...styles.btn, background: "#475569" }}
                          onClick={() => setExpandedEdu(isOpen ? null : id)}
                        >
                          {isOpen
                            ? t("selfService.education.collapse")
                            : t("selfService.education.viewDetail")}
                        </button>
                      )}
                    </div>
                    {isOpen && body && (
                      <div
                        style={{
                          marginTop: "var(--space-3, 12px)",
                          padding: "var(--space-4, 16px)",
                          background: "var(--bg-card)",
                          borderRadius: 8,
                          border: "1px solid var(--border-color)",
                          whiteSpace: "pre-wrap",
                          fontSize: 12,
                          lineHeight: 1.7,
                          color: "var(--text-secondary)",
                        }}
                      >
                        {body}
                        {edu.duration && (
                          <div
                            style={{
                              marginTop: "var(--space-2, 8px)",
                              fontSize: 12,
                              color: "var(--text-muted, #94a3b8)",
                            }}
                          >
                            {t("ssp.education.readTimePrefix")}
                            {edu.duration}
                            {t("ssp.education.readTimeSuffix")}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </Card>
        </div>
      ),
    },
    {
      key: "clinical",
      label: t("selfService.tab.clinical"),
      children: (
        <div>
          <Card
            bordered={false}
            style={styles.card}
            styles={{ body: { padding: 0 } }}
            size="small"
          >
            <Title level={4} style={styles.subTitle}>
              {t("selfService.clinical.title")}（{clinicalData.length}）
            </Title>
            {clinicalData.length === 0 ? (
              <Empty
                description={t("selfService.clinical.noData")}
                image={Empty.PRESENTED_IMAGE_SIMPLE}
              />
            ) : (
              <DataTable<PortalClinicalDataDto>
                columns={portalClinicalColumns}
                dataSource={clinicalData}
                rowKey="id"
              />
            )}
          </Card>
        </div>
      ),
    },
    {
      key: "contacts",
      label: t("selfService.tab.contacts"),
      children: (
        <div>
          <Card
            bordered={false}
            style={styles.card}
            styles={{ body: { padding: 0 } }}
          >
            <Title
              level={4}
              style={{
                ...styles.subTitle,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <span>{t("selfService.contacts.title")}</span>
              <button
                style={{ ...styles.btn, background: "#475569" }}
                onClick={() => void openContacts()}
                disabled={contactsLoading}
              >
                {contactsLoading
                  ? t("selfService.contacts.loading")
                  : t("selfService.contacts.refresh")}
              </button>
            </Title>
            {contactsLoading ? (
              <div
                style={{
                  textAlign: "center",
                  padding: "var(--space-10, 40px)",
                }}
              >
                <Spin
                  size="small"
                  tip={t("selfService.contacts.loadContacts")}
                />
              </div>
            ) : doctorContacts.length === 0 &&
              nurseContacts.length === 0 &&
              techContacts.length === 0 ? (
              <Empty
                description={t("selfService.contacts.emptyHint")}
                image={Empty.PRESENTED_IMAGE_SIMPLE}
              />
            ) : (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(3, 1fr)",
                  gap: "var(--space-3, 12px)",
                }}
              >
                {[
                  {
                    title: t("selfService.contacts.doctor"),
                    color: "var(--color-primary-800)",
                    users: doctorContacts,
                  },
                  {
                    title: t("selfService.contacts.nurse"),
                    color: "#0d9488",
                    users: nurseContacts,
                  },
                  {
                    title: t("selfService.contacts.tech"),
                    color: "#7c3aed",
                    users: techContacts,
                  },
                ].map((group) => (
                  <div
                    key={group.title}
                    style={{
                      background: "var(--bg-card)",
                      borderRadius: 10,
                      border: "1px solid var(--border-color)",
                      padding: 14,
                    }}
                  >
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 700,
                        color: group.color,
                        marginBottom: 10,
                      }}
                    >
                      {group.title}（{group.users.length}）
                    </div>
                    {group.users.length === 0 ? (
                      <div
                        style={{
                          fontSize: 12,
                          color: "var(--text-muted, #94a3b8)",
                        }}
                      >
                        {t("selfService.contacts.noContacts")}
                      </div>
                    ) : (
                      group.users.map((u) => (
                        <div
                          key={u.id}
                          style={{
                            padding: "8px 0",
                            borderBottom: "1px solid var(--border-color)",
                          }}
                        >
                          <div
                            style={{
                              fontSize: 12,
                              fontWeight: 600,
                              color: "var(--text-primary)",
                            }}
                          >
                            {u.name}
                          </div>
                          <div
                            style={{
                              fontSize: 12,
                              color: "var(--text-muted, #64748b)",
                            }}
                          >
                            {u.title ?? u.role} · {u.department ?? "-"}
                          </div>
                          <div
                            style={{
                              fontSize: 12,
                              color: "#0d9488",
                              fontFamily: "monospace",
                            }}
                          >
                            {u.phone ?? "-"}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                ))}
              </div>
            )}
            <p
              style={{
                fontSize: 12,
                color: "var(--text-muted, #94a3b8)",
                marginTop: "var(--space-3, 12px)",
              }}
            >
              {t("ssp.contacts.notice")}
            </p>
          </Card>
        </div>
      ),
    },
    {
      key: "followup",
      label: t("selfService.tab.followup"),
      children: (
        <div>
          <Card
            bordered={false}
            style={styles.card}
            styles={{ body: { padding: 0 } }}
          >
            <Title
              level={4}
              style={{
                ...styles.subTitle,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <span>
                {t("selfService.followup.title")}（{followups.length}）
              </span>
              {followupSource === "api" ? (
                <span
                  style={{
                    fontSize: 11,
                    padding: "2px 8px",
                    borderRadius: 10,
                    background: "var(--color-success-bg)",
                    color: "var(--color-success-600)",
                    border: "1px solid #bbf7d0",
                  }}
                >
                  {t("ssp.followup.apiRealtime")}
                </span>
              ) : (
                <span
                  style={{
                    fontSize: 11,
                    padding: "2px 8px",
                    borderRadius: 10,
                    background: "#f59e0b22",
                    color: "#b45309",
                    border: "1px solid var(--color-warning-300, #fcd34d)",
                  }}
                >
                  {t("ssp.followup.demoFallback")}
                </span>
              )}
            </Title>
            {followupLoading ? (
              <div
                style={{
                  textAlign: "center",
                  padding: "var(--space-10, 40px)",
                }}
              >
                <Spin tip={t("ssp.followup.loading")} />
              </div>
            ) : followups.length === 0 ? (
              <Empty
                description={t("ssp.followup.empty")}
                image={Empty.PRESENTED_IMAGE_SIMPLE}
              />
            ) : (
              // [v3.0.6.11-99 Wave7B] 移动卡片化: 响应式 grid (桌面 2 列 / 手机 1 列) + 提醒展示
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
                  gap: "var(--space-3, 12px)",
                }}
              >
                {followups.map((p) => (
                  <div
                    key={p.id}
                    style={{
                      background: "var(--bg-card)",
                      borderRadius: 10,
                      border: "1px solid var(--border-color)",
                      padding: 14,
                      borderLeft: `4px solid ${p.status === "COMPLETED" ? "#059669" : p.status === "OVERDUE" ? "var(--color-error-600)" : p.status === "IN_PROGRESS" ? "#0d9488" : "var(--color-warning-600)"}`,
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
                      <div
                        style={{
                          fontSize: 12,
                          fontWeight: 700,
                          color: "var(--text-primary)",
                        }}
                      >
                        {p.note || t("ssp.followup.defaultPlan")}
                      </div>
                      <Tag
                        color={
                          p.status === "COMPLETED"
                            ? "success"
                            : p.status === "OVERDUE"
                              ? "error"
                              : p.status === "IN_PROGRESS"
                                ? "processing"
                                : "warning"
                        }
                      >
                        {FOLLOWUP_STATE_LABEL[p.status] ?? p.status}
                      </Tag>
                    </div>
                    <div
                      style={{
                        fontSize: 12,
                        color: "var(--text-muted, #64748b)",
                        display: "flex",
                        gap: "var(--space-3, 12px)",
                        flexWrap: "wrap",
                        marginBottom: "var(--space-1, 4px)",
                      }}
                    >
                      <span>
                        {t("ssp.followup.planPrefix")}
                        {p.planDate ? fmtDateTime(p.planDate) : "-"}
                      </span>
                      <span>
                        {t("ssp.followup.nextPrefix")}
                        {p.nextDate ? fmtDateTime(p.nextDate) : "-"}
                      </span>
                      {p.intervalDays ? (
                        <span>
                          {t("ssp.followup.everyPrefix")}
                          {p.intervalDays}
                          {t("ssp.followup.daySuffix")}
                        </span>
                      ) : null}
                    </div>
                    {/* 提醒展示 */}
                    <div
                      style={{
                        display: "flex",
                        gap: 6,
                        flexWrap: "wrap",
                        marginBottom: "var(--space-2, 8px)",
                      }}
                    >
                      <Tag
                        color={p.reminderEnabled ? "green" : "default"}
                        style={{ margin: 0 }}
                      >
                        {p.reminderEnabled
                          ? t("ssp.followup.reminderOn")
                          : t("ssp.followup.reminderOff")}
                      </Tag>
                      {p.status === "OVERDUE" && (
                        <Tag color="error" style={{ margin: 0 }}>
                          {t("selfService.followup.overdue")}
                        </Tag>
                      )}
                      {p.status === "COMPLETED" && p.completedAt && (
                        <Tag color="success" style={{ margin: 0 }}>
                          {t("ssp.followup.completedAt")}
                          {fmtDateTime(p.completedAt)}
                        </Tag>
                      )}
                    </div>
                    {p.status !== "COMPLETED" && (
                      <button
                        style={{
                          width: "100%",
                          padding: "8px 0",
                          borderRadius: 8,
                          border: "none",
                          background: "#0d9488",
                          color: "#fff",
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: "pointer",
                        }}
                        onClick={() => void completeFollowup(p)}
                        disabled={followupCompletingId === p.id}
                      >
                        {followupCompletingId === p.id
                          ? t("selfService.followup.registering")
                          : t("selfService.followup.completeReg")}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
          <Card
            bordered={false}
            style={styles.card}
            styles={{ body: { padding: 0 } }}
          >
            <Title level={4} style={styles.subTitle}>
              {t("selfService.followup.bookTitle")}
            </Title>
            <div style={styles.grid2}>
              <div>
                <div style={styles.label}>
                  {t("selfService.followup.dateLabel")}
                </div>
                <DatePicker
                  style={{ width: "100%" }}
                  value={followupForm.date ? dayjs(followupForm.date) : null}
                  onChange={(d) =>
                    setFollowupForm({
                      ...followupForm,
                      date: d ? d.format("YYYY-MM-DD") : "",
                    })
                  }
                />
              </div>
              <div>
                <div style={styles.label}>
                  {t("selfService.followup.typeLabel")}
                </div>
                <Select
                  value={followupForm.type}
                  onChange={(v) =>
                    setFollowupForm({ ...followupForm, type: v })
                  }
                  style={{ width: "100%" }}
                  options={FOLLOWUP_TYPES.map((t) => ({
                    value: t.value,
                    label: `${t.label}（${t.intervalDays} 天）`,
                  }))}
                />
              </div>
            </div>
            <div style={{ marginTop: 14 }}>
              <div style={styles.label}>
                {t("selfService.followup.noteLabel")}
              </div>
              <Input.TextArea
                rows={2}
                maxLength={200}
                showCount
                value={followupForm.note}
                onChange={(e) =>
                  setFollowupForm({ ...followupForm, note: e.target.value })
                }
                placeholder={t("selfService.followup.notePlaceholder")}
              />
            </div>
            <div style={{ marginTop: "var(--space-4, 16px)" }}>
              <button
                style={{ ...styles.btn, padding: "10px 28px", fontSize: 12 }}
                onClick={() => void submitFollowup()}
                disabled={followupCreating}
              >
                {followupCreating
                  ? t("selfService.followup.submitting")
                  : t("selfService.followup.submit")}
              </button>
            </div>
            <p
              style={{
                fontSize: 12,
                color: "var(--text-muted, #94a3b8)",
                marginTop: "var(--space-3, 12px)",
              }}
            >
              {t("ssp.followup.submitNotice")}
            </p>
          </Card>
        </div>
      ),
    },
    {
      key: "feedback",
      label: t("selfService.tab.feedback"),
      children: (
        <Card
          bordered={false}
          style={styles.card}
          styles={{ body: { padding: 0 } }}
        >
          <Title level={4} style={styles.subTitle}>
            {t("selfService.feedback.title")}
          </Title>
          <p
            style={{
              fontSize: 12,
              color: "var(--text-muted, #64748b)",
              marginBottom: "var(--space-5, 20px)",
            }}
          >
            {t("ssp.feedback.intro")}
          </p>
          <div style={{ marginBottom: "var(--space-6, 24px)" }}>
            <div style={styles.label}>
              {t("selfService.feedback.overallSatisfaction")}
            </div>
            <Rate
              value={rating}
              onChange={setRating}
              style={{ fontSize: 30 }}
            />
            {rating > 0 && (
              <div
                style={{
                  marginTop: 6,
                  fontSize: 12,
                  color: "var(--color-primary-800)",
                }}
              >
                {rating === 5
                  ? t("selfService.rating.verySatisfied")
                  : rating === 4
                    ? t("selfService.rating.satisfied")
                    : rating === 3
                      ? t("selfService.rating.average")
                      : rating === 2
                        ? t("selfService.rating.dissatisfied")
                        : t("selfService.rating.veryDissatisfied")}
              </div>
            )}
          </div>
          <div style={{ marginBottom: "var(--space-6, 24px)", maxWidth: 360 }}>
            <div style={styles.label}>{t("selfService.feedback.category")}</div>
            <Select
              placeholder={t("selfService.feedback.selectCategory")}
              style={{ width: "100%" }}
              value={feedbackCategory}
              onChange={setFeedbackCategory}
              options={FEEDBACK_CATEGORIES.map((c) => ({ value: c, label: c }))}
            />
          </div>
          <div style={{ marginBottom: "var(--space-6, 24px)" }}>
            <div style={styles.label}>
              {t("selfService.feedback.suggestion")}
            </div>
            <Input.TextArea
              rows={4}
              maxLength={500}
              showCount
              placeholder={t("selfService.feedback.placeholder")}
              value={feedbackComment}
              onChange={(e) => setFeedbackComment(e.target.value)}
            />
          </div>
          <button
            style={{ ...styles.btn, padding: "10px 32px", fontSize: 14 }}
            onClick={() => void submitFeedback()}
            disabled={submitting}
          >
            {submitting
              ? t("selfService.feedback.submitting")
              : t("selfService.feedback.submit")}
          </button>
        </Card>
      ),
    },
    // [G005 W12-PatientService] 自助登记 (身份识别 / 签到 / 排队取号)
    {
      key: "checkin",
      label: t("w12Patient.tab.selfReg"),
      children: (
        <div>
          <Card
            bordered={false}
            style={styles.card}
            styles={{ body: { padding: 0 } }}
          >
            <Title level={4} style={styles.subTitle}>
              {t("w12Patient.sr.identify")}
            </Title>
            <div
              style={{
                display: "flex",
                gap: "var(--space-2, 8px)",
                marginBottom: "var(--space-3, 12px)",
                maxWidth: 480,
              }}
            >
              <Input
                value={srQuery}
                onChange={(e) => setSrQuery(e.target.value)}
                placeholder={t("w12Patient.sr.phone")}
                onPressEnter={() => void doIdentify()}
              />
              <button
                style={{ ...styles.btn, padding: "6px 24px" }}
                disabled={srBusy}
                onClick={() => void doIdentify()}
              >
                {t("w12Patient.sr.identifyBtn")}
              </button>
            </div>
            {srPatient && (
              <Descriptions
                column={2}
                size="small"
                bordered
                items={[
                  {
                    key: "name",
                    label: t("w12Patient.sr.matched"),
                    children: srPatient.name,
                  },
                  {
                    key: "pid",
                    label: t("w12Patient.patientId"),
                    children: srPatient.patientId,
                  },
                  {
                    key: "phone",
                    label: t("w12Patient.sr.phone"),
                    children: srPatient.phone,
                  },
                  {
                    key: "empi",
                    label: t("w12Patient.sr.empi"),
                    children: srPatient.empiId,
                  },
                ]}
              />
            )}
            {srIdentify && srIdentify.candidates.length > 1 && (
              <div
                style={{
                  marginTop: "var(--space-2, 8px)",
                  fontSize: 12,
                  color: "var(--text-muted, #64748b)",
                }}
              >
                {t("w12Patient.sr.candidates")}:{" "}
                {srIdentify.candidates.map((c) => c.name).join("、")}
              </div>
            )}
          </Card>
          {srPatient && (
            <Card
              bordered={false}
              style={styles.card}
              styles={{ body: { padding: 0 } }}
            >
              <div
                style={{
                  display: "flex",
                  gap: "var(--space-2, 8px)",
                  alignItems: "center",
                  flexWrap: "wrap",
                }}
              >
                <button
                  style={{ ...styles.btnGreen, padding: "6px 24px" }}
                  disabled={srBusy}
                  onClick={() => void doCheckIn()}
                >
                  {t("w12Patient.sr.checkInBtn")}
                </button>
                <button
                  style={{ ...styles.btn, padding: "6px 24px" }}
                  disabled={srBusy || !srCheckIn}
                  onClick={() => void doQueueNumber()}
                >
                  {t("w12Patient.sr.queueBtn")}
                </button>
                {srCheckIn && (
                  <Tag
                    color={
                      srCheckIn.status === "BLOCKED"
                        ? "red"
                        : srCheckIn.status === "ALREADY_CHECKED_IN"
                          ? "blue"
                          : "green"
                    }
                  >
                    {t(`w12Patient.sr.checkIn.${srCheckIn.status}`)}
                  </Tag>
                )}
              </div>
              {srCheckIn && srCheckIn.blockers.length > 0 && (
                <div
                  style={{
                    marginTop: "var(--space-3, 12px)",
                    color: "var(--color-error-600)",
                    fontSize: 12,
                  }}
                >
                  {t("w12Patient.sr.blockers")}: {srCheckIn.blockers.join("、")}
                </div>
              )}
              {srQueue && (
                <div
                  style={{
                    marginTop: "var(--space-4, 16px)",
                    display: "flex",
                    gap: "var(--space-8, 32px)",
                    alignItems: "center",
                  }}
                >
                  <Statistic
                    title={t("w12Patient.sr.ticket")}
                    value={srQueue.ticket}
                  />
                  <Statistic
                    title={t("w12Patient.sr.position")}
                    value={srQueue.position}
                  />
                  <Statistic
                    title={t("w12Patient.sr.waitMinutes")}
                    value={srQueue.estimatedWaitMinutes}
                  />
                  <Statistic
                    title={t("w12Patient.sr.room")}
                    value={srQueue.room}
                  />
                </div>
              )}
            </Card>
          )}
        </div>
      ),
    },
  ];

  return (
    <PageContainer maxWidth="fluid" minHeight="auto" style={styles.container}>
      {loadError && (
        <Alert
          type="error"
          showIcon
          message={loadError}
          style={{ marginBottom: "var(--space-4, 16px)" }}
        />
      )}
      {/* 患者身份卡 */}
      <Card
        bordered={false}
        style={styles.card}
        styles={{ body: { padding: 0 } }}
      >
        <div style={styles.header}>
          <Title level={5} style={styles.title}>
            {t("selfService.login.title")}
          </Title>
          <button
            style={{ ...styles.btn, background: "#64748b" }}
            onClick={handleLogout}
          >
            {t("selfService.patientCard.logout")}
          </button>
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "var(--space-4, 16px)",
            marginBottom: "var(--space-4, 16px)",
          }}
        >
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: "50%",
              background: "var(--color-primary-800)",
              color: "#fff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 20,
              fontWeight: 700,
            }}
          >
            {(user?.name ?? t("ssp.patientCard.patientFallback")).slice(0, 1)}
          </div>
          <div>
            <div
              style={{
                fontSize: 16,
                fontWeight: 600,
                color: "var(--text-primary)",
              }}
            >
              {user?.name ?? "-"}
            </div>
            <div style={{ fontSize: 12, color: "var(--text-muted, #64748b)" }}>
              {t("selfService.patientCard.patientId")}：{user?.id ?? "-"}
            </div>
          </div>
        </div>
        <div style={styles.grid2}>
          <div>
            <div style={styles.label}>
              {t("selfService.patientCard.genderAge")}
            </div>
            <div style={styles.value}>
              {user?.gender ?? "-"} / {user?.age ?? "-"}
              {t("ssp.patientCard.ageSuffix")}
            </div>
          </div>
          <div>
            <div style={styles.label}>
              {t("selfService.patientCard.idNumber")}
            </div>
            <div style={styles.value}>{user?.idNumber ?? "-"}</div>
          </div>
          <div>
            <div style={styles.label}>{t("selfService.patientCard.phone")}</div>
            <div style={styles.value}>{user?.phone ?? "-"}</div>
          </div>
          <div>
            <div style={styles.label}>
              {t("selfService.patientCard.registerDate")}
            </div>
            <div style={styles.value}>
              {user?.createdAt ? fmtDate(new Date(user.createdAt)) : "-"}
            </div>
          </div>
        </div>
      </Card>

      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        items={tabItems}
        tabBarStyle={{ marginBottom: "var(--space-5, 20px)" }}
      />

      {/* [W2-B] 临床数据详情 Drawer */}
      <Drawer
        title={
          clinicalDetail
            ? `${t("ssp.clinicalDrawer.title")} — ${clinicalDetail.examType ?? clinicalDetail.id}`
            : t("ssp.clinicalDrawer.title")
        }
        open={clinicalDrawerOpen}
        onClose={() => setClinicalDrawerOpen(false)}
        width={560}
        loading={clinicalDetailLoading}
      >
        {clinicalDetail && (
          <div>
            <Descriptions
              column={1}
              size="small"
              bordered
              items={[
                {
                  key: "patient",
                  label: t("ssp.clinicalDrawer.patient"),
                  children: `${clinicalDetail.patientName ?? "-"}（${clinicalDetail.patientId ?? "-"}）`,
                },
                {
                  key: "examType",
                  label: t("ssp.clinicalDrawer.examType"),
                  children: clinicalDetail.examType ?? "-",
                },
                {
                  key: "bodyPart",
                  label: t("ssp.clinicalDrawer.bodyPart"),
                  children: clinicalDetail.bodyPart ?? "-",
                },
                {
                  key: "modality",
                  label: t("ssp.clinicalDrawer.modality"),
                  children: clinicalDetail.modality ?? "-",
                },
                {
                  key: "examDate",
                  label: t("ssp.clinicalDrawer.examDate"),
                  children: clinicalDetail.examDate ?? "-",
                },
                {
                  key: "status",
                  label: t("ssp.clinicalDrawer.reportStatus"),
                  children: (
                    <Tag color={stateColor(clinicalDetail.reportStatus ?? "")}>
                      {clinicalDetail.reportStatus ?? "-"}
                    </Tag>
                  ),
                },
                {
                  key: "findings",
                  label: t("ssp.clinicalDrawer.findings"),
                  children: clinicalDetail.findings || "-",
                },
                {
                  key: "diagnosis",
                  label: t("ssp.clinicalDrawer.diagnosis"),
                  children: clinicalDetail.diagnosis || "-",
                },
              ]}
            />
            {(clinicalDetail as PortalClinicalDataWithLabs).labValues && (
              <div
                style={{
                  marginTop: "var(--space-4, 16px)",
                  padding: "var(--space-3, 12px)",
                  background: "var(--color-success-bg)",
                  borderRadius: 8,
                  border: "1px solid var(--color-success-border)",
                }}
              >
                <div style={styles.label}>
                  {t("selfService.clinicalDrawer.labValues")}
                </div>
                <div style={{ ...styles.value, fontSize: 12, lineHeight: 1.7 }}>
                  {(clinicalDetail as PortalClinicalDataWithLabs).labValues}
                </div>
              </div>
            )}
          </div>
        )}
      </Drawer>
    </PageContainer>
  );
}

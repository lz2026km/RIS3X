import { useMemo } from "react";
import dayjs from "dayjs";
import { DatePicker } from "antd";
import type { OperationLog, HipaaStats } from "./types";
import {
  PRIMARY,
  PRIMARY_LIGHT,
  ACCENT,
  SUCCESS,
  WARNING,
  DANGER,
  GRAY,
  WHITE,
  ACTION_COLORS,
  ACTION_ICONS,
  HIPAA_ACTION_TYPES,
} from "./constants";
import { formatDate, formatTime } from "./utils";
import {
  Activity,
  TrendingUp,
  TrendingDown,
  Flame,
  Users,
  Clock,
  User,
  Shield,
  AlertTriangle,
  AlertCircle,
  CheckCircle,
  Download,
  FileText,
  FileCheck,
  FileSpreadsheet,
  Eye,
  Timer,
  BarChart3,
  PieChart as PieChartIcon,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  Area,
  AreaChart,
  Legend,
} from "recharts";
import ChartContainer from "../../components/charts/ChartContainer";
import { AppSelectField } from "../../components/common/AppSelectField";
import { t } from "../../i18n/appI18n";

// ============================================================
// TodayTrendCard
// ============================================================
function TodayTrendCard({
  todayCount,
  yesterdayCount,
  todayTrend,
  peakHour,
  topUser,
}: {
  todayCount: number;
  yesterdayCount: number;
  todayTrend: number[];
  peakHour: string;
  topUser: string;
}) {
  const trendPercent =
    yesterdayCount > 0
      ? (((todayCount - yesterdayCount) / yesterdayCount) * 100).toFixed(1)
      : "0";
  const isPositive = todayCount >= yesterdayCount;

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(4, 1fr)",
        gap: "var(--space-4, 16px)",
      }}
    >
      <div
        style={{
          background: "var(--bg-card)",
          borderRadius: 10,
          padding: "var(--space-4, 16px)",
          border: "1px solid var(--border-color)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: "var(--space-2, 8px)",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "var(--space-2, 8px)",
            }}
          >
            <div
              style={{
                background: `${ACCENT}20`,
                padding: "var(--space-2, 8px)",
                borderRadius: 8,
              }}
            >
              <Activity size={18} color={ACCENT} />
            </div>
            <span style={{ fontSize: 12, color: GRAY }}>
              {t("logStats.todayOps")}
            </span>
          </div>
          <span
            style={{
              fontSize: 12,
              padding: "2px 6px",
              borderRadius: 4,
              background: isPositive ? `${SUCCESS}20` : `${DANGER}20`,
              color: isPositive ? SUCCESS : DANGER,
            }}
          >
            {isPositive ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
          </span>
        </div>
        <div style={{ fontSize: 30, fontWeight: 700, color: PRIMARY }}>
          {todayCount}
        </div>
        <div
          style={{
            fontSize: 12,
            color: GRAY,
            marginTop: "var(--space-1, 4px)",
          }}
        >
          {t("logStats.yesterday")} {yesterdayCount}，{isPositive ? "↑" : "↓"}
          {Math.abs(parseFloat(trendPercent))}%
        </div>
      </div>

      <div
        style={{
          background: "var(--bg-card)",
          borderRadius: 10,
          padding: "var(--space-4, 16px)",
          border: "1px solid var(--border-color)",
          gridColumn: "span 2",
        }}
      >
        <div
          style={{
            fontWeight: 600,
            color: PRIMARY,
            marginBottom: "var(--space-2, 8px)",
            fontSize: 16,
          }}
        >
          {t("logStats.trend24h")}
        </div>
        <ChartContainer
          type="area"
          height={140}
          state={todayTrend.length > 0 ? "ready" : "empty"}
          emptyDescription={t("logStats.noData")}
        >
          <AreaChart
            data={todayTrend.map((v, i) => ({
              hour: `${String(i).padStart(2, "0")}:00`,
              value: v,
            }))}
          >
            <defs>
              <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={ACCENT} stopOpacity={0.3} />
                <stop offset="95%" stopColor={ACCENT} stopOpacity={0} />
              </linearGradient>
            </defs>
            <XAxis dataKey="hour" tick={{ fontSize: 12 }} interval={3} />
            <YAxis hide />
            <Tooltip
              formatter={(value: number) => [
                `${value}次`,
                t("logStats.opCount"),
              ]}
              contentStyle={{
                borderRadius: 6,
                border: "1px solid var(--border-color)",
                fontSize: 12,
              }}
            />
            <Area
              type="monotone"
              dataKey="value"
              stroke={ACCENT}
              fill="url(#colorValue)"
              strokeWidth={2}
            />
          </AreaChart>
        </ChartContainer>
      </div>

      <div
        style={{
          background: "var(--bg-card)",
          borderRadius: 10,
          padding: "var(--space-4, 16px)",
          border: "1px solid var(--border-color)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "var(--space-2, 8px)",
            marginBottom: "var(--space-2, 8px)",
          }}
        >
          <div
            style={{
              background: `${WARNING}20`,
              padding: "var(--space-2, 8px)",
              borderRadius: 8,
            }}
          >
            <Flame size={18} color={WARNING} />
          </div>
          <span style={{ fontSize: 12, color: GRAY }}>
            {t("logStats.peakHour")}
          </span>
        </div>
        <div style={{ fontSize: 30, fontWeight: 700, color: PRIMARY }}>
          {peakHour}
        </div>
        <div
          style={{
            fontSize: 12,
            color: GRAY,
            marginTop: "var(--space-1, 4px)",
          }}
        >
          <Users size={10} style={{ verticalAlign: "middle" }} />{" "}
          {t("logStats.mostActiveUser")}: {topUser}
        </div>
      </div>
    </div>
  );
}

// ============================================================
// HipaaStatsCards
// ============================================================
function HipaaStatsCards({ stats }: { stats: HipaaStats }) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(4, 1fr)",
        gap: "var(--space-4, 16px)",
        marginBottom: "var(--space-4, 16px)",
      }}
    >
      <div
        style={{
          background: "var(--bg-card)",
          borderRadius: 10,
          padding: "var(--space-4, 16px)",
          border: "1px solid var(--border-color)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "var(--space-2, 8px)",
            marginBottom: "var(--space-2, 8px)",
          }}
        >
          <div
            style={{
              background: `${PRIMARY}20`,
              padding: "var(--space-2, 8px)",
              borderRadius: 8,
            }}
          >
            <Activity size={18} color={PRIMARY} />
          </div>
          <span style={{ fontSize: 12, color: GRAY }}>
            {t("logStats.todayTotal")}
          </span>
        </div>
        <div style={{ fontSize: 30, fontWeight: 700, color: PRIMARY }}>
          {stats.todayTotal}
        </div>
      </div>

      <div
        style={{
          background: "var(--bg-card)",
          borderRadius: 10,
          padding: "var(--space-4, 16px)",
          border: `1px solid ${stats.abnormalCount > 0 ? DANGER : "var(--border-color)"}`,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "var(--space-2, 8px)",
            marginBottom: "var(--space-2, 8px)",
          }}
        >
          <div
            style={{
              background: `${DANGER}20`,
              padding: "var(--space-2, 8px)",
              borderRadius: 8,
            }}
          >
            <AlertTriangle size={18} color={DANGER} />
          </div>
          <span style={{ fontSize: 12, color: GRAY }}>
            {t("logStats.abnormalCount")}
          </span>
        </div>
        <div
          style={{
            fontSize: 30,
            fontWeight: 700,
            color: stats.abnormalCount > 0 ? DANGER : SUCCESS,
          }}
        >
          {stats.abnormalCount}
        </div>
      </div>

      <div
        style={{
          background: "var(--bg-card)",
          borderRadius: 10,
          padding: "var(--space-4, 16px)",
          border: "1px solid var(--border-color)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "var(--space-2, 8px)",
            marginBottom: "var(--space-2, 8px)",
          }}
        >
          <div
            style={{
              background: `${SUCCESS}20`,
              padding: "var(--space-2, 8px)",
              borderRadius: 8,
            }}
          >
            <User size={18} color={SUCCESS} />
          </div>
          <span style={{ fontSize: 12, color: GRAY }}>
            {t("logStats.mostActiveUser")}
          </span>
        </div>
        <div style={{ fontSize: 30, fontWeight: 700, color: PRIMARY }}>
          {stats.mostActiveUser}
        </div>
      </div>

      <div
        style={{
          background: "var(--bg-card)",
          borderRadius: 10,
          padding: "var(--space-4, 16px)",
          border: "1px solid var(--border-color)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "var(--space-2, 8px)",
            marginBottom: "var(--space-2, 8px)",
          }}
        >
          <div
            style={{
              background: `${WARNING}20`,
              padding: "var(--space-2, 8px)",
              borderRadius: 8,
            }}
          >
            <Shield size={18} color={WARNING} />
          </div>
          <span style={{ fontSize: 12, color: GRAY }}>
            {t("logStats.highestRisk")}
          </span>
        </div>
        <div style={{ fontSize: 14, fontWeight: 700, color: WARNING }}>
          {stats.highestRiskOperation}
        </div>
      </div>
    </div>
  );
}

// ============================================================
// HipaaLogTable
// ============================================================
function HipaaLogTable({
  logs,
  onViewDetail,
}: {
  logs: OperationLog[];
  onViewDetail: (log: OperationLog) => void;
}) {
  const getComplianceBadge = (log: OperationLog) => {
    if (log.complianceLevel === "critical") {
      return (
        <span
          style={{
            background: `${DANGER}20`,
            color: DANGER,
            padding: "2px 8px",
            borderRadius: 4,
            fontSize: 12,
            fontWeight: 600,
            display: "inline-flex",
            alignItems: "center",
            gap: "var(--space-1, 4px)",
          }}
        >
          <AlertTriangle size={12} /> {t("logStats.violation")}
        </span>
      );
    }
    if (log.complianceLevel === "warning") {
      return (
        <span
          style={{
            background: `${WARNING}20`,
            color: WARNING,
            padding: "2px 8px",
            borderRadius: 4,
            fontSize: 12,
            fontWeight: 600,
            display: "inline-flex",
            alignItems: "center",
            gap: "var(--space-1, 4px)",
          }}
        >
          <AlertCircle size={12} /> {t("logStats.warning")}
        </span>
      );
    }
    return (
      <span
        style={{
          background: `${SUCCESS}20`,
          color: SUCCESS,
          padding: "2px 8px",
          borderRadius: 4,
          fontSize: 12,
          fontWeight: 600,
          display: "inline-flex",
          alignItems: "center",
          gap: "var(--space-1, 4px)",
        }}
      >
        <CheckCircle size={12} /> {t("logStats.compliant")}
      </span>
    );
  };

  return (
    <div
      style={{
        background: "var(--bg-card)",
        borderRadius: 10,
        border: "1px solid var(--border-color)",
        overflowX: "auto",
      }}
    >
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "140px 80px 100px 120px 100px 1fr 100px",
          padding: "12px 16px",
          background: PRIMARY,
          fontSize: 12,
          fontWeight: 600,
          color: WHITE,
        }}
      >
        <div>{t("logStats.colTime")}</div>
        <div>{t("logStats.colUser")}</div>
        <div>{t("logStats.colActionType")}</div>
        <div>{t("logStats.colTarget")}</div>
        <div>{t("logStats.colIp")}</div>
        <div>{t("logStats.colDetail")}</div>
        <div>{t("logStats.colCompliance")}</div>
      </div>

      {logs.map((log, index) => (
        <div
          key={log.id}
          role="presentation"
          style={{
            display: "grid",
            gridTemplateColumns: "140px 80px 100px 120px 100px 1fr 100px",
            padding: "12px 16px",
            borderBottom: "1px solid var(--border-light)",
            fontSize: 12,
            alignItems: "center",
            background:
              index % 2 === 0 ? "var(--bg-card)" : "var(--content-bg)",
            borderLeft:
              log.complianceLevel === "critical"
                ? `3px solid ${DANGER}`
                : log.complianceLevel === "warning"
                  ? `3px solid ${WARNING}`
                  : "3px solid transparent",
          }}
          onMouseEnter={(e) =>
            (e.currentTarget.style.background = "var(--bg-hover)")
          }
          onMouseLeave={(e) =>
            (e.currentTarget.style.background =
              index % 2 === 0 ? "var(--bg-card)" : "var(--content-bg)")
          }
        >
          <div style={{ color: PRIMARY, fontWeight: 500 }}>
            <div>{formatDate(log.timestamp)}</div>
            <div style={{ color: GRAY, fontSize: 12 }}>
              {formatTime(log.timestamp)}
            </div>
          </div>
          <div>
            <div style={{ color: PRIMARY, fontWeight: 500 }}>
              {log.userName}
            </div>
            {log.department && (
              <div style={{ fontSize: 12, color: GRAY }}>{log.department}</div>
            )}
          </div>
          <div>
            <span
              style={{
                background: `${ACTION_COLORS[log.action] || ACCENT}20`,
                color: ACTION_COLORS[log.action] || ACCENT,
                padding: "2px 6px",
                borderRadius: 4,
                fontSize: 12,
                fontWeight: 600,
                display: "inline-flex",
                alignItems: "center",
                gap: 3,
              }}
            >
              {ACTION_ICONS[log.action]}
              {log.action}
            </span>
          </div>
          <div style={{ color: "var(--text-secondary, #475569)" }}>
            {log.patientId && (
              <div style={{ fontSize: 12 }}>
                {t("logStats.patient")}: {log.patientId}
              </div>
            )}
            {log.reportId && (
              <div style={{ fontSize: 12 }}>
                {t("logStats.report")}: {log.reportId}
              </div>
            )}
            {!log.patientId && !log.reportId && (
              <div style={{ fontSize: 12, color: GRAY }}>{log.targetId}</div>
            )}
          </div>
          <div style={{ color: GRAY }}>{log.ipAddress}</div>
          <div
            style={{
              color: "var(--text-secondary, #475569)",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
            title={log.targetDesc}
          >
            {log.targetDesc}
          </div>
          <div>
            {getComplianceBadge(log)}
            {log.complianceAlerts && log.complianceAlerts.length > 0 && (
              <button
                onClick={() => onViewDetail(log)}
                style={{
                  marginTop: "var(--space-1, 4px)",
                  padding: "2px 6px",
                  borderRadius: 4,
                  border: "1px solid var(--border-color)",
                  background: "var(--bg-card)",
                  color: ACCENT,
                  fontSize: 12,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: 2,
                }}
              >
                <Eye size={10} /> {t("logStats.detailBtn")}
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

// ============================================================
// HipaaAlertSummary
// ============================================================
function HipaaAlertSummary({ logs }: { logs: OperationLog[] }) {
  const alertStats = useMemo(() => {
    const stats = {
      nonWorkHours: 0,
      crossDepartment: 0,
      batchExport: 0,
      highFrequency: 0,
    };
    logs.forEach((log) => {
      if (log.complianceAlerts) {
        log.complianceAlerts.forEach((alert) => {
          if (alert.type === "non_work_hours") stats.nonWorkHours++;
          if (alert.type === "cross_department") stats.crossDepartment++;
          if (alert.type === "batch_export") stats.batchExport++;
          if (alert.type === "high_frequency") stats.highFrequency++;
        });
      }
    });
    return stats;
  }, [logs]);

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(4, 1fr)",
        gap: "var(--space-4, 16px)",
        marginBottom: "var(--space-4, 16px)",
      }}
    >
      <div
        style={{
          background: "var(--bg-card)",
          borderRadius: 10,
          padding: "var(--space-4, 16px)",
          border: "1px solid var(--color-error-border)",
          borderLeft: `4px solid ${DANGER}`,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "var(--space-2, 8px)",
            marginBottom: "var(--space-2, 8px)",
          }}
        >
          <div
            style={{
              background: `${DANGER}20`,
              padding: "var(--space-2, 8px)",
              borderRadius: 8,
            }}
          >
            <Clock size={18} color={DANGER} />
          </div>
          <span style={{ fontSize: 12, color: GRAY }}>
            {t("logStats.nonWorkHours")}
          </span>
        </div>
        <div style={{ fontSize: 30, fontWeight: 700, color: DANGER }}>
          {alertStats.nonWorkHours}
        </div>
        <div
          style={{
            fontSize: 12,
            color: GRAY,
            marginTop: "var(--space-1, 4px)",
          }}
        >
          22:00 - 06:00
        </div>
      </div>

      <div
        style={{
          background: "var(--bg-card)",
          borderRadius: 10,
          padding: "var(--space-4, 16px)",
          border: "1px solid var(--color-error-border)",
          borderLeft: `4px solid ${DANGER}`,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "var(--space-2, 8px)",
            marginBottom: "var(--space-2, 8px)",
          }}
        >
          <div
            style={{
              background: `${DANGER}20`,
              padding: "var(--space-2, 8px)",
              borderRadius: 8,
            }}
          >
            <Users size={18} color={DANGER} />
          </div>
          <span style={{ fontSize: 12, color: GRAY }}>
            {t("logStats.crossDepartment")}
          </span>
        </div>
        <div style={{ fontSize: 30, fontWeight: 700, color: DANGER }}>
          {alertStats.crossDepartment}
        </div>
        <div
          style={{
            fontSize: 12,
            color: GRAY,
            marginTop: "var(--space-1, 4px)",
          }}
        >
          {t("logStats.outOfScope")}
        </div>
      </div>

      <div
        style={{
          background: "var(--bg-card)",
          borderRadius: 10,
          padding: "var(--space-4, 16px)",
          border: "1px solid var(--color-warning-border)",
          borderLeft: `4px solid ${WARNING}`,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "var(--space-2, 8px)",
            marginBottom: "var(--space-2, 8px)",
          }}
        >
          <div
            style={{
              background: `${WARNING}20`,
              padding: "var(--space-2, 8px)",
              borderRadius: 8,
            }}
          >
            <Download size={18} color={WARNING} />
          </div>
          <span style={{ fontSize: 12, color: GRAY }}>
            {t("logStats.batchExport")}
          </span>
        </div>
        <div style={{ fontSize: 30, fontWeight: 700, color: WARNING }}>
          {alertStats.batchExport}
        </div>
        <div
          style={{
            fontSize: 12,
            color: GRAY,
            marginTop: "var(--space-1, 4px)",
          }}
        >
          {t("logStats.overFrequency")}
        </div>
      </div>

      <div
        style={{
          background: "var(--bg-card)",
          borderRadius: 10,
          padding: "var(--space-4, 16px)",
          border: "1px solid var(--color-warning-border)",
          borderLeft: `4px solid ${WARNING}`,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "var(--space-2, 8px)",
            marginBottom: "var(--space-2, 8px)",
          }}
        >
          <div
            style={{
              background: `${WARNING}20`,
              padding: "var(--space-2, 8px)",
              borderRadius: 8,
            }}
          >
            <Activity size={18} color={WARNING} />
          </div>
          <span style={{ fontSize: 12, color: GRAY }}>
            {t("logStats.highFrequency")}
          </span>
        </div>
        <div style={{ fontSize: 30, fontWeight: 700, color: WARNING }}>
          {alertStats.highFrequency}
        </div>
        <div
          style={{
            fontSize: 12,
            color: GRAY,
            marginTop: "var(--space-1, 4px)",
          }}
        >
          {t("logStats.samePatientMulti")}
        </div>
      </div>
    </div>
  );
}

// ============================================================
// HipaaExportPanel
// ============================================================
function HipaaExportPanel({
  onExportCSV,
  onExportPDF,
  onGenerateReport,
  dateFrom,
  setDateFrom,
  dateTo,
  setDateTo,
  actionFilter,
  setActionFilter,
  userFilter,
  setUserFilter,
  allUserNames,
}: {
  hipaaLogs: OperationLog[];
  onExportCSV: () => void;
  onExportPDF: () => void;
  onGenerateReport: () => void;
  dateFrom: string;
  setDateFrom: (v: string) => void;
  dateTo: string;
  setDateTo: (v: string) => void;
  actionFilter: string;
  setActionFilter: (v: string) => void;
  userFilter: string;
  setUserFilter: (v: string) => void;
  allUserNames: string[];
}) {
  const inputStyle = {
    padding: "6px 10px",
    borderRadius: 6,
    border: "1px solid var(--border-color)",
    background: "var(--bg-card)",
    color: PRIMARY,
    fontSize: 12,
  };
  const selectStyle = {
    padding: "6px 10px",
    borderRadius: 6,
    border: "1px solid var(--border-color)",
    background: "var(--bg-card)",
    color: PRIMARY,
    fontSize: 12,
    cursor: "pointer" as const,
  };

  return (
    <div
      style={{
        background: "var(--bg-card)",
        borderRadius: 10,
        padding: "var(--space-4, 16px)",
        border: "1px solid var(--border-color)",
        marginBottom: "var(--space-4, 16px)",
        display: "flex",
        gap: "var(--space-4, 16px)",
        alignItems: "flex-end",
        flexWrap: "wrap",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "var(--space-2, 8px)",
          marginRight: "var(--space-2, 8px)",
        }}
      >
        <FileCheck size={18} color={PRIMARY} />
        <span style={{ fontSize: 16, fontWeight: 600, color: PRIMARY }}>
          {t("logStats.exportPanel")}
        </span>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <span style={{ fontSize: 12, color: GRAY, whiteSpace: "nowrap" }}>
          {t("logStats.dateRange")}
        </span>
        <DatePicker
          size="small"
          value={dateFrom ? dayjs(dateFrom) : null}
          onChange={(d) => setDateFrom(d ? d.format("YYYY-MM-DD") : "")}
          style={inputStyle}
        />
        <span style={{ color: GRAY }}>-</span>
        <DatePicker
          size="small"
          value={dateTo ? dayjs(dateTo) : null}
          onChange={(d) => setDateTo(d ? d.format("YYYY-MM-DD") : "")}
          style={inputStyle}
        />
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <span style={{ fontSize: 12, color: GRAY, whiteSpace: "nowrap" }}>
          {t("logStats.actionType")}
        </span>
        <AppSelectField
          aria-label={t("logStats.actionType")}
          value={actionFilter}
          onChange={(v) => setActionFilter(String(v ?? ""))}
          style={selectStyle}
          options={HIPAA_ACTION_TYPES.map((type) => ({
            value: type,
            label: type,
          }))}
        />
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <span style={{ fontSize: 12, color: GRAY, whiteSpace: "nowrap" }}>
          {t("logStats.user")}
        </span>
        <AppSelectField
          aria-label={t("logStats.user")}
          value={userFilter}
          onChange={(v) => setUserFilter(String(v ?? ""))}
          style={selectStyle}
          options={allUserNames.map((name) => ({ value: name, label: name }))}
        />
      </div>

      <div
        style={{
          display: "flex",
          gap: "var(--space-2, 8px)",
          marginLeft: "auto",
        }}
      >
        <button
          onClick={onExportCSV}
          style={{
            padding: "6px 14px",
            borderRadius: 6,
            border: `1px solid ${SUCCESS}`,
            background: `${SUCCESS}10`,
            color: SUCCESS,
            fontSize: 12,
            fontWeight: 600,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <FileSpreadsheet size={14} />
          {t("logStats.exportCsv")}
        </button>
        <button
          onClick={onExportPDF}
          style={{
            padding: "6px 14px",
            borderRadius: 6,
            border: `1px solid ${DANGER}`,
            background: `${DANGER}10`,
            color: DANGER,
            fontSize: 12,
            fontWeight: 600,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <FileText size={14} />
          {t("logStats.exportPdf")}
        </button>
        <button
          onClick={onGenerateReport}
          style={{
            padding: "6px 14px",
            borderRadius: 6,
            border: `1px solid ${PRIMARY}`,
            background: `${PRIMARY}10`,
            color: PRIMARY,
            fontSize: 12,
            fontWeight: 600,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <Shield size={14} />
          {t("logStats.generateReport")}
        </button>
      </div>
    </div>
  );
}

// ============================================================
// DurationAnalysisView
// ============================================================
function DurationAnalysisView({ logs }: { logs: OperationLog[] }) {
  const durationByAction = useMemo(() => {
    const stats: Record<
      string,
      { total: number; count: number; durations: number[] }
    > = {};
    logs.forEach((log) => {
      if (log.duration !== undefined) {
        if (!stats[log.action]) {
          stats[log.action] = { total: 0, count: 0, durations: [] };
        }
        stats[log.action]!.total += log.duration;
        stats[log.action]!.count++;
        stats[log.action]!.durations.push(log.duration);
      }
    });
    return Object.entries(stats)
      .map(([action, data]) => ({
        action,
        avgDuration: Math.round(data.total / data.count),
        maxDuration: Math.max(...data.durations),
        minDuration: Math.min(...data.durations),
        count: data.count,
        color: ACTION_COLORS[action] || ACCENT,
      }))
      .sort((a, b) => b.avgDuration - a.avgDuration);
  }, [logs]);

  const durationDistribution = useMemo(() => {
    const ranges = [
      { label: "<1分钟", min: 0, max: 60, color: "#10b981" },
      {
        label: "1-5分钟",
        min: 60,
        max: 300,
        color: "var(--color-primary-500)",
      },
      {
        label: "5-15分钟",
        min: 300,
        max: 900,
        color: "var(--color-warning-500)",
      },
      {
        label: "15-60分钟",
        min: 900,
        max: 3600,
        color: "var(--color-error-500)",
      },
      { label: ">1小时", min: 3600, max: Infinity, color: "#7c3aed" },
    ];
    return ranges.map((range) => {
      const count = logs.filter(
        (l) =>
          l.duration !== undefined &&
          l.duration >= range.min &&
          l.duration < range.max,
      ).length;
      const percent =
        logs.length > 0 ? ((count / logs.length) * 100).toFixed(1) : "0";
      return { ...range, count, percent };
    });
  }, [logs]);

  const durationTrend = useMemo(() => {
    const hourly: Record<number, { total: number; count: number }> = {};
    logs.forEach((log) => {
      if (log.duration !== undefined) {
        const hour = new Date(log.timestamp).getHours();
        if (!hourly[hour]) hourly[hour] = { total: 0, count: 0 };
        hourly[hour].total += log.duration;
        hourly[hour].count++;
      }
    });
    return Array.from({ length: 24 }, (_, hour) => ({
      hour: `${String(hour).padStart(2, "0")}:00`,
      avgDuration: hourly[hour]
        ? Math.round(hourly[hour].total / hourly[hour].count)
        : 0,
    }));
  }, [logs]);

  const formatDuration = (seconds: number) => {
    if (seconds < 60) return `${seconds}秒`;
    if (seconds < 3600) return `${Math.floor(seconds / 60)}分${seconds % 60}秒`;
    return `${Math.floor(seconds / 3600)}时${Math.floor((seconds % 3600) / 60)}分`;
  };

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "1fr 1fr",
        gap: "var(--space-4, 16px)",
      }}
    >
      <div
        style={{
          background: "var(--bg-card)",
          borderRadius: 10,
          padding: "var(--space-4, 16px)",
          border: "1px solid var(--border-color)",
        }}
      >
        <div
          style={{
            fontWeight: 600,
            color: PRIMARY,
            marginBottom: "var(--space-3, 12px)",
            fontSize: 16,
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <Timer size={16} />
          {t("logStats.durationRanking")}
        </div>
        <div style={{ maxHeight: 300, overflow: "auto" }}>
          {durationByAction.map((item, index) => (
            <div
              key={item.action}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "var(--space-3, 12px)",
                padding: "10px 0",
                borderBottom:
                  index < durationByAction.length - 1
                    ? "1px solid var(--border-light)"
                    : "none",
              }}
            >
              <div
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: "50%",
                  background: `${item.color}20`,
                  color: item.color,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 12,
                  fontWeight: 700,
                }}
              >
                {index + 1}
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 12, color: PRIMARY, fontWeight: 500 }}>
                  {item.action}
                </div>
                <div style={{ fontSize: 12, color: GRAY }}>
                  {t("logStats.totalOps", { count: item.count })}
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontSize: 14, fontWeight: 600, color: PRIMARY }}>
                  {formatDuration(item.avgDuration)}
                </div>
                <div style={{ fontSize: 12, color: GRAY }}>
                  {t("logStats.avgDuration")}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div
        style={{
          background: "var(--bg-card)",
          borderRadius: 10,
          padding: "var(--space-4, 16px)",
          border: "1px solid var(--border-color)",
        }}
      >
        <div
          style={{
            fontWeight: 600,
            color: PRIMARY,
            marginBottom: "var(--space-3, 12px)",
            fontSize: 16,
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <PieChartIcon size={16} />
          {t("logStats.durationDistribution")}
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "var(--space-3, 12px)",
          }}
        >
          <div>
            <ChartContainer
              height={180}
              state={durationDistribution.length > 0 ? "ready" : "empty"}
              emptyDescription={t("logStats.noData")}
            >
              <PieChart>
                <Pie
                  data={durationDistribution}
                  cx="50%"
                  cy="50%"
                  innerRadius={40}
                  outerRadius={70}
                  paddingAngle={2}
                  dataKey="count"
                  nameKey="label"
                >
                  {durationDistribution.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value: number, name: string) => [
                    `${value}次 (${durationDistribution.find((d) => d.label === name)?.percent}%)`,
                    name,
                  ]}
                  contentStyle={{
                    borderRadius: 8,
                    border: "1px solid var(--border-color)",
                    fontSize: 12,
                  }}
                />
              </PieChart>
            </ChartContainer>
          </div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              gap: "var(--space-2, 8px)",
            }}
          >
            {durationDistribution.map((item) => (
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
                    width: 10,
                    height: 10,
                    borderRadius: 2,
                    background: item.color,
                  }}
                />
                <span style={{ fontSize: 12, color: GRAY, flex: 1 }}>
                  {item.label}
                </span>
                <span style={{ fontSize: 12, fontWeight: 600, color: PRIMARY }}>
                  {item.count}
                  {t("logStats.timesUnit")}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div
        style={{
          background: "var(--bg-card)",
          borderRadius: 10,
          padding: "var(--space-4, 16px)",
          border: "1px solid var(--border-color)",
          gridColumn: "span 2",
        }}
      >
        <div
          style={{
            fontWeight: 600,
            color: PRIMARY,
            marginBottom: "var(--space-3, 12px)",
            fontSize: 16,
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <Activity size={16} />
          {t("logStats.durationTrend24h")}
        </div>
        <ChartContainer
          height={200}
          state={durationTrend.length > 0 ? "ready" : "empty"}
          emptyDescription={t("logStats.noData")}
        >
          <LineChart data={durationTrend}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
            <XAxis dataKey="hour" tick={{ fontSize: 12 }} interval={2} />
            <YAxis
              tick={{ fontSize: 12 }}
              tickFormatter={(v) => `${Math.round(v / 60)}分`}
            />
            <Tooltip
              formatter={(value: number) => [
                formatDuration(value),
                t("logStats.avgDuration"),
              ]}
              contentStyle={{
                borderRadius: 8,
                border: "1px solid var(--border-color)",
                fontSize: 12,
              }}
            />
            <Line
              type="monotone"
              dataKey="avgDuration"
              stroke={PRIMARY}
              strokeWidth={2}
              dot={{ fill: PRIMARY, r: 3 }}
            />
          </LineChart>
        </ChartContainer>
      </div>
    </div>
  );
}

// ============================================================
// UserActivityHeatmap
// ============================================================
function UserActivityHeatmap({ logs }: { logs: OperationLog[] }) {
  // [v3.0.6.21-2] 修复: 此前用随机值生成 7x24 热力值 —— 每次渲染都变,
  // 且与真实操作日志毫无关系 (客户看到的是一张随机的图)。改为按 logs[].timestamp
  // 的「星期 × 小时」真实计数; 无数据时全 0 并在标题旁说明。
  const heatmapData = useMemo(() => {
    const days = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];
    const grid = new Map<string, number>();
    for (const log of logs) {
      const ts = new Date(log.timestamp);
      if (Number.isNaN(ts.getTime())) continue;
      // getDay(): 0=周日 … 6=周六 → 转成以周一为首
      const dayIndex = (ts.getDay() + 6) % 7;
      const key = `${dayIndex}-${ts.getHours()}`;
      grid.set(key, (grid.get(key) ?? 0) + 1);
    }
    const data: { day: string; hour: number; value: number }[] = [];
    days.forEach((day, dayIndex) => {
      for (let hour = 0; hour < 24; hour++) {
        data.push({ day, hour, value: grid.get(`${dayIndex}-${hour}`) ?? 0 });
      }
    });
    return data;
  }, [logs]);

  const maxValue = useMemo(
    () => heatmapData.reduce((m, d) => Math.max(m, d.value), 0),
    [heatmapData],
  );

  const getHeatColor = (value: number) => {
    if (value <= 0) return "var(--color-gray-100, #f1f5f9)";
    if (maxValue <= 0) return "var(--color-gray-100, #f1f5f9)";
    const ratio = value / maxValue;
    if (ratio < 0.2) return "#bae6fd";
    if (ratio < 0.4) return "#38bdf8";
    if (ratio < 0.6) return "#0ea5e9";
    if (ratio < 0.8) return "#0284c7";
    return "#0369a1";
  };

  return (
    <div>
      <div style={{ overflow: "auto" }}>
        <div
          style={{
            display: "flex",
            marginLeft: 50,
            marginBottom: "var(--space-1, 4px)",
          }}
        >
          {Array.from({ length: 24 }, (_, i) => (
            <div
              key={i}
              style={{
                width: 20,
                fontSize: 12,
                color: GRAY,
                textAlign: "center",
              }}
            >
              {i % 4 === 0 ? `${i}` : ""}
            </div>
          ))}
        </div>
        {["周一", "周二", "周三", "周四", "周五", "周六", "周日"].map(
          (day, _dayIndex) => (
            <div
              key={day}
              style={{ display: "flex", alignItems: "center", marginBottom: 2 }}
            >
              <div style={{ width: 45, fontSize: 12, color: GRAY }}>{day}</div>
              <div style={{ display: "flex", gap: 1 }}>
                {heatmapData
                  .filter((d) => d.day === day)
                  .map((item) => (
                    <div
                      key={item.hour}
                      style={{
                        width: 18,
                        height: 14,
                        background: getHeatColor(item.value),
                        borderRadius: 2,
                      }}
                      title={`${day} ${item.hour}:00 - ${item.value}次操作`}
                    />
                  ))}
              </div>
            </div>
          ),
        )}
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "flex-end",
          gap: "var(--space-1, 4px)",
          marginTop: "var(--space-2, 8px)",
          alignItems: "center",
        }}
      >
        <span style={{ fontSize: 12, color: GRAY }}>{t("logStats.low")}</span>
        {[5, 15, 25, 35, 45, 55].map((val) => (
          <div
            key={val}
            style={{
              width: 14,
              height: 14,
              background: getHeatColor(val),
              borderRadius: 2,
            }}
          />
        ))}
        <span style={{ fontSize: 12, color: GRAY }}>{t("logStats.high")}</span>
      </div>
    </div>
  );
}

// ============================================================
// StatisticsCharts
// ============================================================
function StatisticsCharts({ logs }: { logs: OperationLog[] }) {
  const actionStats = useMemo(() => {
    const counts: Record<string, number> = {};
    logs.forEach((log) => {
      counts[log.action] = (counts[log.action] || 0) + 1;
    });
    return Object.entries(counts).map(([name, value]) => ({
      name,
      value,
      color: ACTION_COLORS[name] || ACCENT,
    }));
  }, [logs]);

  const userStats = useMemo(() => {
    const counts: Record<string, number> = {};
    logs.forEach((log) => {
      counts[log.userName] = (counts[log.userName] || 0) + 1;
    });
    return Object.entries(counts)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 10);
  }, [logs]);

  const hourStats = useMemo(() => {
    const counts: number[] = new Array(24).fill(0);
    logs.forEach((log) => {
      counts[new Date(log.timestamp).getHours()]!++;
    });
    return counts.map((value, hour) => ({
      hour: `${String(hour).padStart(2, "0")}:00`,
      value,
    }));
  }, [logs]);

  // [v3.0.6.21-2] 与 UserActivityHeatmap 一致: 按 logs 的「星期 × 小时」真实计数, 无数据全 0
  const heatmapData = useMemo(() => {
    const days = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];
    const grid = new Map<string, number>();
    for (const log of logs) {
      const ts = new Date(log.timestamp);
      if (Number.isNaN(ts.getTime())) continue;
      const dayIndex = (ts.getDay() + 6) % 7;
      const key = `${dayIndex}-${ts.getHours()}`;
      grid.set(key, (grid.get(key) ?? 0) + 1);
    }
    const data: { day: string; hour: number; value: number }[] = [];
    days.forEach((day, dayIndex) => {
      for (let hour = 0; hour < 24; hour++) {
        data.push({ day, hour, value: grid.get(`${dayIndex}-${hour}`) ?? 0 });
      }
    });
    return data;
  }, [logs]);

  const getHeatColor = (value: number) => {
    if (value < 10) return "#f0f9ff";
    if (value < 20) return "#bae6fd";
    if (value < 30) return "#38bdf8";
    if (value < 40) return "#0ea5e9";
    if (value < 50) return "#0284c7";
    return "#0369a1";
  };

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "1fr 1fr",
        gap: "var(--space-4, 16px)",
      }}
    >
      <div
        style={{
          background: "var(--bg-card)",
          borderRadius: 10,
          padding: "var(--space-4, 16px)",
          border: "1px solid var(--border-color)",
        }}
      >
        <div
          style={{
            fontWeight: 600,
            color: PRIMARY,
            marginBottom: "var(--space-3, 12px)",
            fontSize: 16,
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <PieChartIcon size={16} />
          {t("logStats.actionDistribution")}
        </div>
        <ChartContainer
          height={220}
          state={actionStats.length > 0 ? "ready" : "empty"}
          emptyDescription={t("logStats.noData")}
        >
          <PieChart>
            <Pie
              data={actionStats}
              cx="50%"
              cy="45%"
              innerRadius={45}
              outerRadius={72}
              paddingAngle={2}
              dataKey="value"
            >
              {actionStats.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.color} />
              ))}
            </Pie>
            <Legend
              verticalAlign="bottom"
              align="center"
              wrapperStyle={{ fontSize: 11 }}
            />
            <Tooltip
              formatter={(value: number) => [
                `${value}次`,
                t("logStats.opCount"),
              ]}
              contentStyle={{
                borderRadius: 8,
                border: "1px solid var(--border-color)",
                fontSize: 12,
              }}
            />
          </PieChart>
        </ChartContainer>
      </div>

      <div
        style={{
          background: "var(--bg-card)",
          borderRadius: 10,
          padding: "var(--space-4, 16px)",
          border: "1px solid var(--border-color)",
        }}
      >
        <div
          style={{
            fontWeight: 600,
            color: PRIMARY,
            marginBottom: "var(--space-3, 12px)",
            fontSize: 16,
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <BarChart3 size={16} />
          {t("logStats.userTop10")}
        </div>
        <ChartContainer
          height={220}
          state={userStats.length > 0 ? "ready" : "empty"}
          emptyDescription={t("logStats.noData")}
        >
          <BarChart data={userStats} layout="vertical">
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
            <XAxis type="number" tick={{ fontSize: 12 }} />
            <YAxis
              type="category"
              dataKey="name"
              tick={{ fontSize: 12 }}
              width={60}
            />
            <Tooltip
              formatter={(value: number) => [
                `${value}次`,
                t("logStats.opCount"),
              ]}
              contentStyle={{
                borderRadius: 8,
                border: "1px solid var(--border-color)",
                fontSize: 12,
              }}
            />
            <Bar dataKey="value" fill={ACCENT} radius={[0, 4, 4, 0]} />
          </BarChart>
        </ChartContainer>
      </div>

      <div
        style={{
          background: "var(--bg-card)",
          borderRadius: 10,
          padding: "var(--space-4, 16px)",
          border: "1px solid var(--border-color)",
        }}
      >
        <div
          style={{
            fontWeight: 600,
            color: PRIMARY,
            marginBottom: "var(--space-3, 12px)",
            fontSize: 16,
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <Activity size={16} />
          {t("logStats.opTrend24h")}
        </div>
        <ChartContainer
          height={180}
          state={hourStats.length > 0 ? "ready" : "empty"}
          emptyDescription={t("logStats.noData")}
        >
          <BarChart data={hourStats}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
            <XAxis dataKey="hour" tick={{ fontSize: 12 }} interval={2} />
            <YAxis tick={{ fontSize: 12 }} />
            <Tooltip
              formatter={(value: number) => [
                `${value}次`,
                t("logStats.opCount"),
              ]}
              contentStyle={{
                borderRadius: 8,
                border: "1px solid var(--border-color)",
                fontSize: 12,
              }}
            />
            <Bar dataKey="value" fill={PRIMARY_LIGHT} radius={[2, 2, 0, 0]} />
          </BarChart>
        </ChartContainer>
      </div>

      <div
        style={{
          background: "var(--bg-card)",
          borderRadius: 10,
          padding: "var(--space-4, 16px)",
          border: "1px solid var(--border-color)",
        }}
      >
        <div
          style={{
            fontWeight: 600,
            color: PRIMARY,
            marginBottom: "var(--space-3, 12px)",
            fontSize: 16,
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <Clock size={16} />
          {t("logStats.peakHeatmap")}
        </div>
        <div style={{ overflow: "auto" }}>
          <div
            style={{
              display: "flex",
              marginLeft: 50,
              marginBottom: "var(--space-1, 4px)",
            }}
          >
            {Array.from({ length: 24 }, (_, i) => (
              <div
                key={i}
                style={{
                  width: 20,
                  fontSize: 12,
                  color: GRAY,
                  textAlign: "center",
                }}
              >
                {i % 4 === 0 ? `${i}` : ""}
              </div>
            ))}
          </div>
          {["周一", "周二", "周三", "周四", "周五", "周六", "周日"].map(
            (day) => (
              <div
                key={day}
                style={{
                  display: "flex",
                  alignItems: "center",
                  marginBottom: 2,
                }}
              >
                <div style={{ width: 45, fontSize: 12, color: GRAY }}>
                  {day}
                </div>
                <div style={{ display: "flex", gap: 1 }}>
                  {heatmapData
                    .filter((d) => d.day === day)
                    .map((item) => (
                      <div
                        key={item.hour}
                        style={{
                          width: 18,
                          height: 14,
                          background: getHeatColor(item.value),
                          borderRadius: 2,
                        }}
                        title={`${day} ${item.hour}:00 - ${item.value}次操作`}
                      />
                    ))}
                </div>
              </div>
            ),
          )}
        </div>
        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: "var(--space-1, 4px)",
            marginTop: "var(--space-2, 8px)",
            alignItems: "center",
          }}
        >
          <span style={{ fontSize: 12, color: GRAY }}>{t("logStats.low")}</span>
          {[5, 15, 25, 35, 45, 55].map((val) => (
            <div
              key={val}
              style={{
                width: 14,
                height: 14,
                background: getHeatColor(val),
                borderRadius: 2,
              }}
            />
          ))}
          <span style={{ fontSize: 12, color: GRAY }}>
            {t("logStats.high")}
          </span>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// Exports
// ============================================================
export {
  TodayTrendCard,
  HipaaStatsCards,
  HipaaLogTable,
  HipaaAlertSummary,
  HipaaExportPanel,
  DurationAnalysisView,
  UserActivityHeatmap,
  StatisticsCharts,
};

import { Activity, CheckCircle, AlertTriangle } from "lucide-react";
import type { CriticalValue, ClosedLoopStage5 } from "./types";
import { t } from "../../i18n/appI18n";
const stageColors: Record<
  string,
  { bg: string; color: string; borderColor: string; glowColor: string }
> = {
  发现: {
    bg: "var(--color-error-bg)",
    color: "var(--color-error-600)",
    borderColor: "var(--color-error-600)",
    glowColor: "rgba(220,38,38,0.4)",
  },
  电话通知: {
    bg: "var(--color-warning-bg)",
    color: "#ea580c",
    borderColor: "#ea580c",
    glowColor: "rgba(234,88,12,0.4)",
  },
  临床确认: {
    bg: "var(--color-warning-bg)",
    color: "var(--color-warning-700)",
    borderColor: "var(--color-warning-700)",
    glowColor: "rgba(202,138,4,0.4)",
  },
  临床回执: {
    bg: "var(--color-success-bg)",
    color: "var(--color-success-600)",
    borderColor: "var(--color-success-600)",
    glowColor: "rgba(22,163,74,0.4)",
  },
  闭环完成: {
    bg: "var(--color-info-bg)",
    color: "var(--color-primary-600)",
    borderColor: "var(--color-primary-600)",
    glowColor: "rgba(37,99,235,0.4)",
  },
  已作废: {
    bg: "var(--bg-secondary, #f1f5f9)",
    color: "var(--text-muted, #64748b)",
    borderColor: "var(--border-color)",
    glowColor: "rgba(100,116,139,0.25)",
  },
};
export const ClosedLoopTracker5Nodes = ({ cv }: { cv: CriticalValue }) => {
  // [v3.0.6.17-4] 真实字段驱动: createdAt/notifiedAt/ackedAt/readBackAt/confirmedAt/resolvedAt/closedAt
  const state = String(cv.state ?? cv.status ?? "").toUpperCase();
  const status = String(cv.status ?? "").toLowerCase();
  const isCancelled = state === "CANCELLED" || status === "cancelled";
  const isClosed =
    Boolean(cv.closedAt) || state === "CLOSED_LOOP" || status === "closed_loop";
  const isEscalated = state === "ESCALATED" || status === "escalated";
  const notifiedTime = cv.notifiedAt || cv.voiceCalledAt;
  const ackTime = cv.ackedAt || cv.acknowledgedAt;
  const receiptTime = cv.readBackAt || cv.confirmedAt;
  const finalTime = isClosed ? cv.closedAt || cv.resolvedAt : undefined;

  const stages: ClosedLoopStage5[] = [
    {
      key: "发现",
      label: t("coreWorkflowC.critTimeline.stageFound"),
      time: cv.createdAt || cv.reportedTime,
      user: cv.reportedByName || cv.notifiedBy,
      measure: cv.findingDetails?.substring(0, 20),
      done: Boolean(cv.createdAt || cv.reportedTime),
      active: false,
    },
    {
      key: "电话通知",
      label: t("coreWorkflowC.critTimeline.stageNotified"),
      time: notifiedTime,
      user: cv.notifiedBy || cv.voiceCalledBy,
      measure: cv.voiceCalledAt
        ? t("coreWorkflowC.critTimeline.phoneNotified")
        : t("coreWorkflowC.critTimeline.systemNotify"),
      done: Boolean(notifiedTime),
      active: false,
    },
    {
      key: "临床确认",
      label: t("coreWorkflowC.critTimeline.stageConfirmed"),
      time: ackTime,
      user: cv.ackedBy || cv.acknowledgedBy,
      measure: t("coreWorkflowC.critTimeline.clinicallyConfirmed"),
      done: Boolean(ackTime),
      active: false,
    },
    {
      key: "临床回执",
      label: t("coreWorkflowC.critTimeline.stageReadBack"),
      time: receiptTime,
      user: cv.readBackBy || cv.confirmedBy,
      measure:
        cv.readBackText?.substring(0, 20) ||
        t("coreWorkflowC.critTimeline.signedBack"),
      done: Boolean(receiptTime),
      active: false,
    },
    {
      key: isCancelled ? "已作废" : "闭环完成",
      label: isCancelled
        ? t("coreWorkflowC.critTimeline.stageVoided")
        : t("coreWorkflowC.critTimeline.stageClosed"),
      time: isCancelled ? finalTime : isClosed ? finalTime : cv.resolvedAt,
      user: isCancelled ? cv.closedBy : cv.closedBy || cv.resolvedBy,
      measure: isCancelled
        ? t("coreWorkflowC.critTimeline.voidedAudit")
        : isClosed
          ? t("coreWorkflowC.critTimeline.closedLoop")
          : cv.resolvedAt
            ? t("coreWorkflowC.critTimeline.processedPendingClose")
            : t("coreWorkflowC.critTimeline.inProgress"),
      done: isCancelled || isClosed,
      active: false,
    },
  ];

  const lastDone = stages.reduce((acc, s, idx) => (s.done ? idx : acc), -1);
  const currentStageIndex = isCancelled || isClosed ? 4 : lastDone;

  return (
    <div
      style={{
        background: "var(--bg-card)",
        borderRadius: 12,
        padding: "var(--space-4, 16px)",
        border: "1px solid var(--border-color)",
        boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
        marginBottom: "var(--space-4, 16px)",
      }}
    >
      <div
        style={{
          fontSize: 12,
          fontWeight: 700,
          color: "var(--color-primary-800)",
          marginBottom: "var(--space-4, 16px)",
        }}
      >
        {t("coreWorkflowC.critTimeline.tracking5Title")}
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "flex-start",
          gap: 0,
          marginBottom: "var(--space-4, 16px)",
        }}
      >
        {stages.map((stage, idx) => {
          const cfg = stageColors[stage.key] ?? stageColors["闭环完成"]!;
          const isLast = idx === stages.length - 1;
          const isDone = stage.done;
          const isActive =
            idx === currentStageIndex && !isCancelled && !isClosed;
          return (
            <div
              key={stage.key}
              style={{ display: "flex", flex: 1, alignItems: "center" }}
            >
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  flex: 1,
                }}
              >
                <div
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: "50%",
                    background: isDone ? cfg.bg : "var(--bg-card)",
                    border: `3px solid ${isDone ? cfg.borderColor : "var(--border-color)"}`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    position: "relative",
                    boxShadow: isActive
                      ? `0 0 0 4px ${cfg.glowColor}, 0 0 20px ${cfg.glowColor}`
                      : isDone
                        ? `0 0 10px ${cfg.glowColor}`
                        : "none",
                    transition: "all 0.3s ease",
                  }}
                >
                  {isDone && !isActive && (
                    <div
                      style={{
                        position: "absolute",
                        top: -4,
                        right: -4,
                        width: 20,
                        height: 20,
                        borderRadius: "50%",
                        background: "var(--a11y-success-fg)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        border: "2px solid #fff",
                      }}
                    >
                      <CheckCircle size={12} style={{ color: "#fff" }} />
                    </div>
                  )}
                  {isActive && (
                    <div
                      style={{
                        position: "absolute",
                        top: -2,
                        right: -2,
                        width: 16,
                        height: 16,
                        borderRadius: "50%",
                        background: "var(--color-warning-500)",
                        border: "3px solid #fff",
                        animation: "pulse 1.5s infinite",
                      }}
                    />
                  )}
                  <span
                    style={{
                      width: 18,
                      height: 18,
                      borderRadius: "50%",
                      background: isDone ? cfg.color : "var(--color-gray-600)",
                      boxShadow: isDone ? `0 0 8px ${cfg.glowColor}` : "none",
                    }}
                  />
                </div>
                <div
                  style={{
                    marginTop: "var(--space-2, 8px)",
                    fontSize: 12,
                    fontWeight: 700,
                    color: isDone ? cfg.color : "var(--color-gray-600)",
                    textAlign: "center",
                    whiteSpace: "nowrap",
                  }}
                >
                  {stage.key}
                </div>
                {stage.time && (
                  <div
                    style={{
                      fontSize: 12,
                      color: "var(--text-muted, #94a3b8)",
                      marginTop: 2,
                      textAlign: "center",
                    }}
                  >
                    {String(stage.time).replace("T", " ").slice(0, 16)}
                  </div>
                )}
                {stage.user && (
                  <div
                    style={{
                      fontSize: 12,
                      color: "var(--text-muted, #64748b)",
                      marginTop: 1,
                      textAlign: "center",
                    }}
                  >
                    {stage.user}
                  </div>
                )}
                {stage.measure && (
                  <div
                    style={{
                      fontSize: 12,
                      color: isDone
                        ? "var(--color-gray-600)"
                        : "var(--color-gray-600)",
                      marginTop: "var(--space-1, 4px)",
                      textAlign: "center",
                      maxWidth: 80,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                    title={stage.measure}
                  >
                    {stage.measure}
                  </div>
                )}
              </div>
              {!isLast && (
                <div
                  style={{
                    flex: "0 0 24px",
                    height: 3,
                    background: stages[idx + 1]!.done
                      ? cfg.borderColor
                      : "var(--border-color)",
                    marginTop: -20,
                    transition: "background 0.3s",
                    marginLeft: -4,
                    marginRight: -4,
                  }}
                />
              )}
            </div>
          );
        })}
      </div>
      <div
        style={{
          background: isCancelled
            ? "var(--bg-secondary, #f1f5f9)"
            : isClosed
              ? "var(--color-success-bg)"
              : currentStageIndex >= 0
                ? "var(--color-info-bg)"
                : "var(--color-error-bg)",
          borderRadius: 8,
          padding: 10,
          border: `1px solid ${isCancelled ? "var(--border-color)" : isClosed ? "var(--color-success-border)" : currentStageIndex >= 0 ? "var(--color-info-border)" : "var(--color-error-border)"}`,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "var(--space-2, 8px)",
          }}
        >
          {isCancelled ? (
            <AlertTriangle
              size={16}
              style={{ color: "var(--text-muted, #64748b)" }}
            />
          ) : isClosed ? (
            <CheckCircle
              size={16}
              style={{ color: "var(--a11y-success-fg)" }}
            />
          ) : currentStageIndex >= 0 ? (
            <Activity size={16} style={{ color: "var(--color-primary-600)" }} />
          ) : (
            <AlertTriangle
              size={16}
              style={{ color: "var(--color-error-600)" }}
            />
          )}
          <span
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: isCancelled
                ? "var(--text-muted, #64748b)"
                : isClosed
                  ? "var(--a11y-success-fg)"
                  : currentStageIndex >= 0
                    ? "var(--color-primary-600)"
                    : "var(--color-error-600)",
            }}
          >
            {isCancelled
              ? t("coreWorkflowC.critTimeline.voidedFinal")
              : isClosed
                ? t("coreWorkflowC.critTimeline.closedLoop")
                : isEscalated
                  ? t("coreWorkflowC.critTimeline.escalated")
                  : cv.resolvedAt
                    ? t("coreWorkflowC.critTimeline.processedPendingClose")
                    : currentStageIndex >= 0
                      ? t("coreWorkflowC.critTimeline.currentStage", {
                          stage: stages[currentStageIndex]!.label,
                        })
                      : t("coreWorkflowC.critTimeline.notStarted")}
          </span>
        </div>
        <div style={{ fontSize: 12, color: "var(--text-muted, #94a3b8)" }}>
          {isCancelled || isClosed
            ? t("coreWorkflowC.critTimeline.closedTime", {
                label: isCancelled
                  ? t("coreWorkflowC.critTimeline.voidedShort")
                  : t("coreWorkflowC.critTimeline.closedShort"),
                time: String(finalTime ?? cv.resolvedAt ?? "-")
                  .replace("T", " ")
                  .slice(0, 16),
              })
            : t("coreWorkflowC.critTimeline.elapsedSummary", {
                value:
                  cv.elapsedMin !== undefined
                    ? t("coreWorkflowC.critTimeline.minutes", {
                        n: cv.elapsedMin,
                      })
                    : cv.processingDuration ||
                      t("coreWorkflowC.critTimeline.inProgress"),
              })}
        </div>
      </div>
    </div>
  );
};

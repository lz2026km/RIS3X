// [G005 Wave1A P1-1] 接入 kioskApi settings/messages/stats (kiosk.controller 真实端点)
import { useState, useEffect } from "react";
import { message, Card } from "antd";
import {
  kioskApi,
  type KioskPatientDto,
  type KioskCheckInResultDto,
  type KioskTodayStatsDto,
  type KioskSetting,
  type KioskMessage,
} from "../../services/api/kioskApi";
import { queueApi, type QueueCallDto } from "../../services/api/queueApi";
import { appointmentApi, worklistApi } from "../../services/api";
// [v3.0.6.11-104 Wave 3D] 登记流程模板 (登记核对/妊娠询问)
import WorkflowTemplatePanel from "../../components/common/WorkflowTemplatePanel";
import { t } from "../../i18n/appI18n";

// ===== Types =====
export interface KioskState {
  step: "idle" | "idInput" | "confirm" | "result";
  idCardLast4: string;
  patientName: string;
  examItem: string;
  result: KioskCheckInResultDto | null;
}

// ===== Styles =====
const s = {
  container: {
    background: "#0f172a",
    color: "#e2e8f0",
    display: "flex",
    flexDirection: "column" as const,
    alignItems: "center",
    justifyContent: "center",
    padding: "24px",
    fontFamily: "-apple-system, sans-serif",
  },
  card: {
    background: "#1e293b",
    borderRadius: 16,
    padding: "var(--space-10, 40px)",
    maxWidth: 520,
    width: "100%",
    boxShadow: "0 8px 32px rgba(0,0,0,0.4)",
  },
  title: {
    fontSize: 30,
    fontWeight: 700,
    textAlign: "center" as const,
    marginBottom: "var(--space-2, 8px)",
  },
  subtitle: {
    fontSize: 14,
    color: "var(--text-muted, #94a3b8)",
    textAlign: "center" as const,
    marginBottom: "var(--space-8, 32px)",
  },
  input: {
    width: "100%",
    padding: "14px 16px",
    fontSize: 18,
    background: "#0f172a",
    border: "1px solid #334155",
    borderRadius: 10,
    color: "#f8fafc",
    textAlign: "center" as const,
    letterSpacing: 4,
    boxSizing: "border-box" as const,
  },
  btn: {
    width: "100%",
    padding: "14px",
    fontSize: 16,
    fontWeight: 600,
    border: "none",
    borderRadius: 10,
    cursor: "pointer",
    transition: "all 0.2s",
  },
  label: {
    fontSize: 12,
    color: "var(--text-muted, #94a3b8)",
    marginBottom: "var(--space-2, 8px)",
    display: "block",
  },
  value: { fontSize: 16, color: "#f8fafc", fontWeight: 500 },
  row: {
    display: "flex",
    justifyContent: "space-between",
    padding: "10px 0",
    borderBottom: "1px solid #334155",
  },
  badge: (isPrimary: boolean) => ({
    background: isPrimary ? "var(--color-primary-800)" : "#334155",
    color: "#fff",
    padding: "4px 12px",
    borderRadius: 6,
    fontSize: 12,
    fontWeight: 600,
  }),
  queueNumber: {
    fontSize: 48,
    fontWeight: 800,
    textAlign: "center" as const,
    color: "var(--color-primary-500)",
    fontFamily: "monospace",
    margin: "20px 0",
  },
};

// ===== Component =====
const marqueeStyle = `@keyframes kioskScroll { 0% { transform: translateX(100%); } 100% { transform: translateX(-100%); } }
    .kiosk-marquee { display: flex; white-space: nowrap; animation: kioskScroll 22s linear infinite; }
    .kiosk-marquee:hover { animation-play-state: paused; }`;

export default function KioskCheckIn() {
  const [step, setStep] = useState<KioskState["step"]>("idle");
  const [idInput, setIdInput] = useState("");
  const [selectedPatient, setSelectedPatient] =
    useState<KioskPatientDto | null>(null);
  const [confirmAt, setConfirmAt] = useState("");
  const [examAt, setExamAt] = useState("");
  const [result, setResult] = useState<KioskCheckInResultDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState<KioskTodayStatsDto | null>(null);
  const [settings, setSettings] = useState<KioskSetting[]>([]);
  const [messages, setMessages] = useState<KioskMessage[]>([]);
  const [queue, setQueue] = useState<QueueCallDto[]>([]);
  const [queueLoading, setQueueLoading] = useState(true);

  useEffect(() => {
    void (async () => {
      const [statsRes, queueRes, settingsRes, messagesRes] = await Promise.all([
        kioskApi.getStats(),
        queueApi.list(),
        kioskApi.getSettings(),
        kioskApi.getMessages(),
      ]);
      if (statsRes.success && statsRes.data) setStats(statsRes.data);
      if (queueRes.success && Array.isArray(queueRes.data))
        setQueue(queueRes.data);
      if (settingsRes.success && Array.isArray(settingsRes.data))
        setSettings(settingsRes.data);
      if (messagesRes.success && Array.isArray(messagesRes.data))
        setMessages(messagesRes.data);
      setQueueLoading(false);
    })();
  }, []);

  const announcement = settings.find((s) => s.key === "announcement")?.value;
  const activeMessages = messages.filter((m) => m.active);

  const resolveExamAt = async (examId: string) => {
    setExamAt("");
    try {
      const wl = await worklistApi.getById(examId);
      if (wl.success && wl.data?.scheduledAt) {
        setExamAt(wl.data.scheduledAt);
        return;
      }
    } catch {
      /* 非工作列表 ID, 继续尝试预约 */
    }
    try {
      const ap = await appointmentApi.getById(examId);
      if (ap.success && ap.data?.startAt) setExamAt(ap.data.startAt);
    } catch {
      /* 无法解析检查时间时保持为空 */
    }
  };

  const handleIdSubmit = async () => {
    setLoading(true);
    try {
      const res = await kioskApi.lookup(idInput);
      if (res.success && Array.isArray(res.data) && res.data.length > 0) {
        const first = res.data[0];
        if (first) setSelectedPatient(first);
        setConfirmAt(new Date().toLocaleString());
        const examId = first?.exams[0]?.id;
        if (examId) void resolveExamAt(examId);
        setStep("confirm");
      } else {
        message.warning(t("kiosk.notFound"));
      }
    } catch {
      message.error(t("kiosk.lookupUnavailable"));
    } finally {
      setLoading(false);
    }
  };

  const handleConfirm = async () => {
    if (!selectedPatient) return;
    setLoading(true);
    try {
      const res = await kioskApi.checkinById(selectedPatient.patientId, {
        patientName: selectedPatient.patientName,
        examItemId: selectedPatient.exams[0]?.id || "",
        idCardLast4: idInput,
      });
      if (res.success && res.data) {
        setResult(res.data);
        setStep("result");
      } else {
        message.error(res.error?.message || t("kiosk.checkInFailed"));
      }
    } catch {
      message.error(t("kiosk.checkInUnavailable"));
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setStep("idle");
    setIdInput("");
    setSelectedPatient(null);
    setResult(null);
  };

  const waitingQueue = queue.filter((q) => q.status === "waiting").slice(0, 6);

  return (
    <div style={s.container}>
      <Card bordered={false} style={s.card} styles={{ body: { padding: 0 } }}>
        {step === "idle" && (
          <>
            <div style={s.title}>{t("kiosk.title")}</div>
            <div style={s.subtitle}>{t("kiosk.subtitle")}</div>
            {stats && (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(4, 1fr)",
                  gap: "var(--space-2, 8px)",
                  marginBottom: "var(--space-5, 20px)",
                }}
              >
                {[
                  { label: t("kiosk.todayCount"), value: stats.todayCount },
                  { label: t("kiosk.waitingCount"), value: stats.waitingCount },
                  {
                    label: t("kiosk.avgWait"),
                    value: t("kiosk.minutes", { count: stats.avgWaitMinutes }),
                  },
                  { label: t("kiosk.activeRooms"), value: stats.activeRooms },
                ].map((it) => (
                  <div
                    key={it.label}
                    style={{
                      background: "#0f172a",
                      borderRadius: 10,
                      padding: "10px 8px",
                      textAlign: "center",
                      border: "1px solid #334155",
                    }}
                  >
                    <div
                      style={{
                        fontSize: 20,
                        fontWeight: 800,
                        color: "var(--color-primary-500)",
                      }}
                    >
                      {it.value}
                    </div>
                    <div
                      style={{
                        fontSize: 11,
                        color: "var(--text-muted, #64748b)",
                        marginTop: 2,
                      }}
                    >
                      {it.label}
                    </div>
                  </div>
                ))}
              </div>
            )}
            {activeMessages.length > 0 && (
              <div
                style={{
                  marginBottom: "var(--space-4, 16px)",
                  overflow: "hidden",
                  borderRadius: 10,
                  background: "#0f172a",
                  border: "1px solid #334155",
                }}
              >
                <style>{marqueeStyle}</style>
                <div className="kiosk-marquee" style={{ padding: "10px 0" }}>
                  {activeMessages.map((m) => (
                    <div
                      key={m.id}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "var(--space-2, 8px)",
                        paddingRight: "var(--space-12, 48px)",
                        fontSize: 12,
                      }}
                    >
                      <span
                        style={{
                          fontWeight: 700,
                          color:
                            m.level === "urgent"
                              ? "#f87171"
                              : m.level === "warning"
                                ? "var(--color-warning-400)"
                                : "#60a5fa",
                        }}
                      >
                        {m.title}
                      </span>
                      <span style={{ color: "#cbd5e1" }}>{m.content}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {announcement && (
              <div
                style={{
                  background: "#0f172a",
                  borderRadius: 10,
                  padding: "10px 14px",
                  marginBottom: "var(--space-4, 16px)",
                  border: "1px solid #334155",
                }}
              >
                <div
                  style={{
                    fontSize: 11,
                    color: "var(--text-muted, #94a3b8)",
                    marginBottom: 2,
                  }}
                >
                  {t("kiosk.announcementLabel")}
                </div>
                <div
                  style={{ fontSize: 12, color: "#cbd5e1", lineHeight: 1.6 }}
                >
                  {announcement}
                </div>
              </div>
            )}
            <div
              style={{
                background: "#0f172a",
                borderRadius: 10,
                padding: "var(--space-3, 12px)",
                marginBottom: "var(--space-5, 20px)",
                border: "1px solid #334155",
              }}
            >
              <div
                style={{
                  fontSize: 12,
                  color: "var(--text-muted, #94a3b8)",
                  marginBottom: 6,
                }}
              >
                {t("kiosk.processLabel")}
              </div>
              <div style={{ fontSize: 12, color: "#cbd5e1", lineHeight: 1.7 }}>
                {t("kiosk.processSteps")}
              </div>
            </div>
            {/* [v3.0.6.11-104 Wave 3D] 登记流程模板 (登记核对/妊娠询问) */}
            <div style={{ marginBottom: "var(--space-5, 20px)" }}>
              <WorkflowTemplatePanel compact />
            </div>
            <input
              style={s.input}
              placeholder={t("kiosk.idPlaceholder")}
              maxLength={4}
              value={idInput}
              onChange={(e) =>
                /^\d{0,4}$/.test(e.target.value) && setIdInput(e.target.value)
              }
              onKeyDown={(e) =>
                e.key === "Enter" &&
                idInput.length === 4 &&
                void handleIdSubmit()
              }
            />
            <button
              style={{
                ...s.btn,
                background: "var(--color-primary-500)",
                color: "#fff",
                marginTop: "var(--space-6, 24px)",
                opacity: idInput.length === 4 && !loading ? 1 : 0.5,
              }}
              disabled={idInput.length !== 4 || loading}
              onClick={() => void handleIdSubmit()}
            >
              {loading ? t("kiosk.querying") : t("kiosk.confirmCheckIn")}
            </button>
            <div
              style={{
                marginTop: "var(--space-4, 16px)",
                fontSize: 12,
                color: "var(--text-muted, #64748b)",
                textAlign: "center",
              }}
            >
              {t("kiosk.helpHint")}
            </div>
          </>
        )}

        {step === "confirm" && selectedPatient && (
          <>
            <div style={s.title}>{t("kiosk.confirmTitle")}</div>
            <div style={s.subtitle}>{t("kiosk.confirmSubtitle")}</div>
            <div style={{ margin: "24px 0" }}>
              <div style={s.row}>
                <span style={s.label}>{t("kiosk.name")}</span>
                <span style={s.value}>{selectedPatient.patientName}</span>
              </div>
              <div style={s.row}>
                <span style={s.label}>{t("kiosk.idCard")}</span>
                <span style={s.value}>****{idInput}</span>
              </div>
              <div style={s.row}>
                <span style={s.label}>
                  {t("stage2Frontend.kiosk.confirmExam")}
                </span>
                <span style={s.value}>
                  {selectedPatient.exams[0]?.name || t("kiosk.imagingExam")}
                </span>
              </div>
              <div style={s.row}>
                <span style={s.label}>{t("stage2Frontend.kiosk.examAt")}</span>
                <span style={s.value}>
                  {examAt
                    ? new Date(examAt).toLocaleString()
                    : t("stage2Frontend.kiosk.examAtUnknown")}
                </span>
              </div>
              <div style={s.row}>
                <span style={s.label}>
                  {t("stage2Frontend.kiosk.confirmTime")}
                </span>
                <span style={s.value}>{confirmAt || "-"}</span>
              </div>
            </div>
            <div style={{ display: "flex", gap: "var(--space-3, 12px)" }}>
              <button
                style={{
                  ...s.btn,
                  flex: 1,
                  background: "#334155",
                  color: "var(--text-muted, #94a3b8)",
                }}
                onClick={handleReset}
              >
                {t("kiosk.back")}
              </button>
              <button
                style={{
                  ...s.btn,
                  flex: 2,
                  background: "var(--color-primary-500)",
                  color: "#fff",
                  opacity: loading ? 0.7 : 1,
                }}
                disabled={loading}
                onClick={() => void handleConfirm()}
              >
                {loading ? t("kiosk.processing") : t("kiosk.confirmCheckIn")}
              </button>
            </div>
          </>
        )}

        {step === "result" && result && (
          <>
            <div style={{ textAlign: "center" }}>
              <div
                style={{ fontSize: 60, marginBottom: "var(--space-2, 8px)" }}
              ></div>
              <div style={s.title}>{t("kiosk.successTitle")}</div>
              <div
                style={{
                  fontSize: 14,
                  color: "var(--text-muted, #94a3b8)",
                  marginTop: "var(--space-1, 4px)",
                }}
              >
                {result.patientName} · {t("kiosk.keepQueueNumber")}
              </div>
            </div>
            <div style={s.queueNumber}>{result.queueNumber}</div>
            <div
              style={{
                textAlign: "center",
                marginBottom: "var(--space-5, 20px)",
              }}
            >
              <div
                style={{ color: "var(--text-muted, #94a3b8)", fontSize: 12 }}
              >
                {t("kiosk.estimatedWait")}
              </div>
              <div style={{ fontSize: 24, fontWeight: 700, color: "#f8fafc" }}>
                {t("kiosk.minutes", { count: result.estimatedWaitMinutes })}
              </div>
            </div>
            <div
              style={{
                textAlign: "center",
                padding: "var(--space-3, 12px)",
                background: "#0f172a",
                borderRadius: 8,
                marginBottom: "var(--space-5, 20px)",
              }}
            >
              <span
                style={{ color: "var(--text-muted, #94a3b8)", fontSize: 12 }}
              >
                {t("kiosk.goTo")}
              </span>
              <span
                style={{ color: "var(--color-primary-500)", fontWeight: 700 }}
              >
                {result.roomName}
              </span>
              <span
                style={{ color: "var(--text-muted, #94a3b8)", fontSize: 12 }}
              >
                {t("kiosk.waitForCall")}
              </span>
            </div>
            <button
              style={{
                ...s.btn,
                background: "var(--color-primary-500)",
                color: "#fff",
              }}
              onClick={handleReset}
            >
              {t("kiosk.done")}
            </button>
          </>
        )}
      </Card>

      {(step === "idle" || step === "result") && (
        <Card
          bordered={false}
          style={{
            maxWidth: 520,
            width: "100%",
            marginTop: "var(--space-4, 16px)",
            background: "#1e293b",
            borderRadius: 12,
            padding: "var(--space-4, 16px)",
            border: "1px solid #334155",
          }}
          styles={{ body: { padding: 0 } }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 10,
            }}
          >
            <span style={{ fontSize: 12, fontWeight: 700, color: "#e2e8f0" }}>
              {t("kiosk.queueTitle")}
            </span>
            {queueLoading && (
              <span
                style={{ fontSize: 11, color: "var(--text-muted, #64748b)" }}
              >
                {t("kiosk.loading")}
              </span>
            )}
          </div>
          {waitingQueue.length === 0 && !queueLoading ? (
            <div
              style={{
                fontSize: 12,
                color: "var(--text-muted, #64748b)",
                textAlign: "center",
                padding: "var(--space-2, 8px)",
              }}
            >
              {t("kiosk.noWaiting")}
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {waitingQueue.map((q) => (
                <div
                  key={q.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    background: "#0f172a",
                    borderRadius: 8,
                    padding: "8px 12px",
                  }}
                >
                  <span style={{ fontSize: 12, color: "#e2e8f0" }}>
                    {q.queueNumber} · {q.patientName}
                  </span>
                  <span style={s.badge(true)}>{q.examItem}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

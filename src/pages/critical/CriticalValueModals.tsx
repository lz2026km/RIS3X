import { useState, useEffect } from "react";

import {
  AlertTriangle,
  X,
  Phone,
  MessageSquare,
  Bell,
  Mail,
  Smartphone,
  MessageCircle,
  CheckCircle,
  Timer,
  ArrowUp,
  Settings,
  Plus,
  Edit3,
  type LucideIcon,
} from "lucide-react";
import { Button, Spin, Switch } from "antd";
import type { CriticalValue } from "./types";
import { PRIMARY_COLOR, PRIMARY_LIGHT } from "./types";
import type { NotificationMethod } from "../../services/api/criticalApi";
import { criticalExtApi } from "../../services/api";
import { TransferToFollowUpModal } from "./CriticalValueFollowUp";
import { LoadingBanner } from "../../components/feedback";
import { DataTable } from "../../components/common";
import { AppSelectField } from "../../components/common/AppSelectField";
import { t } from "../../i18n/appI18n";

// ---------- shared modal parts ----------
const overlayStyle: React.CSSProperties = {
  position: "fixed",
  inset: 0,
  background: "rgba(0,0,0,0.5)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  zIndex: "var(--z-modal, 500)",
};
const panelStyle: React.CSSProperties = {
  background: "var(--bg-card)",
  borderRadius: 16,
  boxShadow: "0 20px 60px rgba(0,0,0,0.3)",
  overflow: "hidden",
};
const headerBtnStyle: React.CSSProperties = {
  width: 36,
  height: 36,
  borderRadius: 8,
  border: "1px solid rgba(255,255,255,0.3)",
  background: "rgba(255,255,255,0.1)",
  cursor: "pointer",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
};
const footerBtn = (primary?: boolean): React.CSSProperties => ({
  flex: 1,
  padding: "10px 20px",
  borderRadius: 8,
  fontSize: 13,
  fontWeight: 600,
  cursor: "pointer",
  border: primary
    ? `1px solid ${PRIMARY_COLOR}`
    : "1px solid var(--border-color)",
  background: primary ? PRIMARY_COLOR : "var(--bg-card)",
  color: primary ? "#fff" : "var(--text-muted)",
});

// -------------- Toast --------------
export const Toast = ({
  toast,
}: {
  toast: { show: boolean; message: string; type: "success" | "error" };
}) => {
  if (!toast.show) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: "fixed",
        top: 24,
        left: "50%",
        transform: "translateX(-50%)",
        background:
          toast.type === "success"
            ? "var(--a11y-success-fg)"
            : "var(--color-error-600)",
        color: "#fff",
        padding: "12px 24px",
        borderRadius: 8,
        fontSize: 14,
        fontWeight: 600,
        boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
        zIndex: "var(--z-toast, 800)",
      }}
    >
      {toast.message}
    </div>
  );
};

// -------------- ProcessModal --------------
export const ProcessModal = ({
  cv,
  onConfirm,
  onCancel,
  confirmBusy,
}: {
  cv: CriticalValue | null;
  onConfirm: () => void;
  onCancel: () => void;
  confirmBusy?: boolean;
}) => {
  useEffect(() => {
    if (!cv) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [cv, onCancel]);
  if (!cv) return null;
  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
      role="presentation"
      style={overlayStyle}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("cvModals.processTitle")}
        style={{ ...panelStyle, width: 500 }}
      >
        <div
          style={{
            padding: "20px 24px",
            borderBottom: "1px solid var(--border-color)",
            background: "var(--color-success-bg)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <CheckCircle
              size={20}
              style={{ color: "var(--a11y-success-fg)" }}
            />
            <div>
              <div
                style={{
                  fontSize: 15,
                  fontWeight: 800,
                  color: "var(--a11y-success-fg)",
                }}
              >
                {t("cvModals.processTitle")}
              </div>
              <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                {cv.id} · {cv.patientName}
              </div>
            </div>
          </div>
          <button
            onClick={onCancel}
            aria-label={t("cvModals.closeModal")}
            style={{
              width: 32,
              height: 32,
              borderRadius: 8,
              border: "1px solid var(--border-color)",
              background: "var(--bg-card)",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <X size={16} style={{ color: "var(--text-muted)" }} />
          </button>
        </div>
        <div style={{ padding: "var(--space-6, 24px)" }}>
          <div style={{ marginBottom: "var(--space-4, 16px)" }}>
            <div
              style={{
                fontSize: 12,
                color: "var(--text-muted)",
                marginBottom: "var(--space-1, 4px)",
              }}
            >
              {t("cvModals.summary")}
            </div>
            <div
              style={{
                background: "var(--color-error-bg)",
                borderRadius: 8,
                padding: "var(--space-3, 12px)",
                border: "1px solid var(--color-error-border)",
                fontSize: 13,
                color: "var(--text-primary)",
              }}
            >
              {cv.findingDetails.substring(0, 100)}...
            </div>
          </div>
          <div style={{ marginBottom: "var(--space-4, 16px)" }}>
            <label
              htmlFor="cv-process-dept"
              style={{
                display: "block",
                fontSize: 12,
                color: "var(--text-muted)",
                marginBottom: "var(--space-1, 4px)",
              }}
            >
              {t("cvModals.processDept")}
            </label>
            <input
              id="cv-process-dept"
              type="text"
              value={cv.receivingDepartment ?? ""}
              readOnly
              placeholder={t("cvModals.inputProcessDept")}
              aria-label={t("cvModals.processDept")}
              style={{
                width: "100%",
                padding: "10px 14px",
                borderRadius: 8,
                border: "1px solid var(--border-color)",
                fontSize: 13,
                boxSizing: "border-box",
              }}
            />
          </div>
          <div style={{ marginBottom: "var(--space-4, 16px)" }}>
            <label
              htmlFor="cv-process-action"
              style={{
                display: "block",
                fontSize: 12,
                color: "var(--text-muted)",
                marginBottom: "var(--space-1, 4px)",
              }}
            >
              {t("cvModals.processAction")}
            </label>
            <textarea
              id="cv-process-action"
              placeholder={t("cvModals.inputProcessAction")}
              aria-label={t("cvModals.processAction")}
              rows={3}
              style={{
                width: "100%",
                padding: "10px 14px",
                borderRadius: 8,
                border: "1px solid var(--border-color)",
                fontSize: 13,
                resize: "vertical",
                fontFamily: "inherit",
                boxSizing: "border-box",
              }}
            />
          </div>
          <div style={{ marginBottom: "var(--space-4, 16px)" }}>
            <label
              htmlFor="cv-process-result"
              style={{
                display: "block",
                fontSize: 12,
                color: "var(--text-muted)",
                marginBottom: "var(--space-1, 4px)",
              }}
            >
              {t("cvModals.processResult")}
            </label>
            <textarea
              id="cv-process-result"
              placeholder={t("cvModals.inputProcessResult")}
              aria-label={t("cvModals.processResult")}
              rows={2}
              style={{
                width: "100%",
                padding: "10px 14px",
                borderRadius: 8,
                border: "1px solid var(--border-color)",
                fontSize: 13,
                resize: "vertical",
                fontFamily: "inherit",
                boxSizing: "border-box",
              }}
            />
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            <button onClick={onCancel} style={footerBtn()}>
              {t("cvModals.cancel")}
            </button>
            <button
              onClick={onConfirm}
              disabled={confirmBusy}
              style={{
                ...footerBtn(true),
                opacity: confirmBusy ? 0.6 : 1,
                cursor: confirmBusy ? "wait" : "pointer",
              }}
            >
              {confirmBusy ? (
                <Spin size="small" style={{ marginRight: 6 }} />
              ) : null}
              {t("cvModals.confirmProcessDone")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// -------------- NotifyModal --------------
export const NotifyModal = ({
  cv,
  phone,
  notes,
  method,
  onSetPhone,
  onSetNotes,
  onSetMethod,
  onConfirm,
  onCancel,
  confirmBusy,
}: {
  cv: CriticalValue | null;
  phone: string;
  notes: string;
  method: string;
  onSetPhone: (v: string) => void;
  onSetNotes: (v: string) => void;
  onSetMethod: (v: string) => void;
  onConfirm: () => void;
  onCancel: () => void;
  confirmBusy?: boolean;
}) => {
  useEffect(() => {
    if (!cv) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [cv, onCancel]);
  if (!cv) return null;
  const options: {
    value: NotificationMethod;
    label: string;
    icon: LucideIcon;
  }[] = [
    { value: "PHONE", label: t("cvModals.methodPhone"), icon: Phone },
    { value: "SMS", label: t("cvModals.methodSms"), icon: MessageSquare },
    { value: "SYSTEM", label: t("cvModals.methodSystem"), icon: Bell },
    { value: "EMAIL", label: t("cvModals.methodEmail"), icon: Mail },
    { value: "WECHAT", label: t("cvModals.methodWechat"), icon: Smartphone },
    {
      value: "DINGTALK",
      label: t("cvModals.methodDingtalk"),
      icon: MessageCircle,
    },
  ];
  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
      role="presentation"
      style={overlayStyle}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("cvModals.notifyClinical")}
        style={{ ...panelStyle, width: 420 }}
      >
        <div
          style={{
            padding: "20px 24px",
            borderBottom: "1px solid var(--border-color)",
            background: `linear-gradient(135deg, ${PRIMARY_COLOR} 0%, ${PRIMARY_LIGHT} 100%)`,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Phone size={20} style={{ color: "#fff" }} />
            <div>
              <div style={{ fontSize: 15, fontWeight: 800, color: "#fff" }}>
                {t("cvModals.notifyClinical")}
              </div>
              <div style={{ fontSize: 12, color: "rgba(255,255,255,0.8)" }}>
                {cv.patientName} ·{" "}
                {cv.receivingDoctorName || t("cvModals.pendingNotify")}
              </div>
            </div>
          </div>
          <button
            onClick={onCancel}
            aria-label={t("cvModals.closeModal")}
            style={headerBtnStyle}
          >
            <X size={16} style={{ color: "#fff" }} />
          </button>
        </div>
        <div style={{ padding: "var(--space-6, 24px)" }}>
          <div style={{ marginBottom: "var(--space-4, 16px)" }}>
            <div
              id="cv-notify-method-label"
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: "var(--text-primary)",
                marginBottom: 6,
              }}
            >
              {t("cvModals.notifyMethod")}
            </div>
            <div
              role="radiogroup"
              aria-labelledby="cv-notify-method-label"
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(3, 1fr)",
                gap: "var(--space-2, 8px)",
              }}
            >
              {options.map((opt) => {
                const active = method === opt.value;
                const Icon = opt.icon;
                return (
                  <button
                    key={opt.value}
                    onClick={() => onSetMethod(opt.value)}
                    role="radio"
                    aria-checked={active}
                    aria-label={`${t("cvModals.notifyMethod")}-${opt.label}`}
                    style={{
                      padding: "10px 8px",
                      borderRadius: 8,
                      border:
                        "1px solid " +
                        (active ? PRIMARY_COLOR : "var(--border-color)"),
                      background: active
                        ? "var(--color-info-bg)"
                        : "var(--bg-card)",
                      color: active ? PRIMARY_COLOR : "var(--text-muted)",
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 6,
                    }}
                  >
                    <Icon size={14} /> {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
          <div style={{ marginBottom: "var(--space-4, 16px)" }}>
            <label
              htmlFor="cv-notify-phone"
              style={{
                display: "block",
                fontSize: 12,
                fontWeight: 600,
                color: "var(--text-primary)",
                marginBottom: 6,
              }}
            >
              {t("cvModals.contactPhone")}
            </label>
            <input
              id="cv-notify-phone"
              type="text"
              value={phone}
              onChange={(e) => onSetPhone(e.target.value)}
              placeholder={t("cvModals.inputContactPhone")}
              aria-label={t("cvModals.contactPhone")}
              style={{
                width: "100%",
                padding: "10px 14px",
                borderRadius: 8,
                border: "1px solid var(--border-color)",
                fontSize: 14,
                boxSizing: "border-box",
              }}
            />
          </div>
          <div style={{ marginBottom: "var(--space-5, 20px)" }}>
            <label
              htmlFor="cv-notify-notes"
              style={{
                display: "block",
                fontSize: 12,
                fontWeight: 600,
                color: "var(--text-primary)",
                marginBottom: 6,
              }}
            >
              {t("cvModals.notifyNotes")}
            </label>
            <textarea
              id="cv-notify-notes"
              value={notes}
              onChange={(e) => onSetNotes(e.target.value)}
              placeholder={t("cvModals.inputNotifyNotes")}
              aria-label={t("cvModals.notifyNotes")}
              rows={3}
              style={{
                width: "100%",
                padding: "10px 14px",
                borderRadius: 8,
                border: "1px solid var(--border-color)",
                fontSize: 14,
                resize: "none",
                boxSizing: "border-box",
              }}
            />
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            <button onClick={onCancel} style={footerBtn()}>
              {t("cvModals.cancel")}
            </button>
            <button
              onClick={onConfirm}
              disabled={confirmBusy}
              style={{
                ...footerBtn(true),
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
                opacity: confirmBusy ? 0.6 : 1,
                cursor: confirmBusy ? "wait" : "pointer",
              }}
            >
              {confirmBusy ? <Spin size="small" /> : <Phone size={14} />}{" "}
              {t("cvModals.confirmNotify")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// -------------- VoiceCallModal --------------
export const VoiceCallModal = ({
  cv,
  phone,
  onSetPhone,
  onConfirm,
  onCancel,
  confirmBusy,
}: {
  cv: CriticalValue | null;
  phone: string;
  onSetPhone: (v: string) => void;
  onConfirm: () => void;
  onCancel: () => void;
  confirmBusy?: boolean;
}) => {
  useEffect(() => {
    if (!cv) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [cv, onCancel]);
  if (!cv) return null;
  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
      role="presentation"
      style={overlayStyle}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("cvModals.phoneNotify")}
        style={{ ...panelStyle, width: 420 }}
      >
        <div
          style={{
            padding: "20px 24px",
            borderBottom: "1px solid var(--border-color)",
            background: "linear-gradient(135deg, #ea580c 0%, #f97316 100%)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Phone size={20} style={{ color: "#fff" }} />
            <div>
              <div style={{ fontSize: 15, fontWeight: 800, color: "#fff" }}>
                {t("cvModals.phoneNotifyClinical")}
              </div>
              <div style={{ fontSize: 12, color: "rgba(255,255,255,0.8)" }}>
                {cv.patientName} · {t("cvModals.phoneNotifyRecord")}
              </div>
            </div>
          </div>
          <button
            onClick={onCancel}
            aria-label={t("cvModals.closeModal")}
            style={headerBtnStyle}
          >
            <X size={16} style={{ color: "#fff" }} />
          </button>
        </div>
        <div style={{ padding: "var(--space-6, 24px)" }}>
          <div style={{ marginBottom: "var(--space-5, 20px)" }}>
            <label
              htmlFor="cv-voicecall-phone"
              style={{
                display: "block",
                fontSize: 12,
                fontWeight: 600,
                color: "var(--text-primary)",
                marginBottom: 6,
              }}
            >
              {t("cvModals.contactPhone")}
            </label>
            <input
              id="cv-voicecall-phone"
              type="text"
              value={phone}
              onChange={(e) => onSetPhone(e.target.value)}
              placeholder={t("cvModals.inputClinicalPhone")}
              aria-label={t("cvModals.contactPhone")}
              style={{
                width: "100%",
                padding: "10px 14px",
                borderRadius: 8,
                border: "1px solid var(--border-color)",
                fontSize: 14,
                boxSizing: "border-box",
              }}
            />
          </div>
          <div
            style={{
              background: "var(--color-warning-bg)",
              borderRadius: 8,
              padding: "10px 14px",
              border: "1px solid var(--color-warning-border)",
              marginBottom: "var(--space-5, 20px)",
            }}
          >
            <div
              style={{
                fontSize: 12,
                color: "var(--color-warning)",
                lineHeight: 1.6,
              }}
            >
              {t("cvModals.phoneNotifyHint")}
            </div>
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            <button onClick={onCancel} style={footerBtn()}>
              {t("cvModals.cancel")}
            </button>
            <button
              onClick={onConfirm}
              disabled={!phone || confirmBusy}
              style={{
                ...footerBtn(true),
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
                opacity: phone && !confirmBusy ? 1 : 0.5,
                cursor: phone && !confirmBusy ? "pointer" : "not-allowed",
              }}
            >
              {confirmBusy ? <Spin size="small" /> : <Phone size={14} />}{" "}
              {t("cvModals.confirmPhoneNotify")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// -------------- ClinicalReceiptModal --------------
export const ClinicalReceiptModal = ({
  cv,
  doctor,
  comment,
  signature,
  readBack,
  onSetDoctor,
  onSetComment,
  onSetSignature,
  onSetReadBack,
  onConfirm,
  onCancel,
  confirmBusy,
}: {
  cv: CriticalValue | null;
  doctor: string;
  comment: string;
  signature: string;
  readBack: string;
  onSetDoctor: (v: string) => void;
  onSetComment: (v: string) => void;
  onSetSignature: (v: string) => void;
  onSetReadBack: (v: string) => void;
  onConfirm: () => void;
  onCancel: () => void;
  confirmBusy?: boolean;
}) => {
  useEffect(() => {
    if (!cv) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [cv, onCancel]);
  if (!cv) return null;
  const canConfirm = readBack.trim().length >= 4 && !confirmBusy;
  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
      role="presentation"
      style={overlayStyle}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("cvModals.clinicalReceipt")}
        style={{ ...panelStyle, width: 480 }}
      >
        <div
          style={{
            padding: "20px 24px",
            borderBottom: "1px solid var(--border-color)",
            background:
              "linear-gradient(135deg, var(--color-success-600) 0%, var(--color-success-500) 100%)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Edit3 size={20} style={{ color: "#fff" }} />
            <div>
              <div style={{ fontSize: 15, fontWeight: 800, color: "#fff" }}>
                {t("cvModals.clinicalReceipt")}
              </div>
              <div style={{ fontSize: 12, color: "rgba(255,255,255,0.8)" }}>
                {cv.patientName} · {t("cvModals.receiptSubtitle")}
              </div>
            </div>
          </div>
          <button
            onClick={onCancel}
            aria-label={t("cvModals.closeModal")}
            style={headerBtnStyle}
          >
            <X size={16} style={{ color: "#fff" }} />
          </button>
        </div>
        <div style={{ padding: "var(--space-6, 24px)" }}>
          <div style={{ marginBottom: "var(--space-4, 16px)" }}>
            <label
              htmlFor="cv-receipt-doctor"
              style={{
                display: "block",
                fontSize: 12,
                fontWeight: 600,
                color: "var(--text-primary)",
                marginBottom: 6,
              }}
            >
              {t("cvModals.confirmDoctor")}
            </label>
            <input
              id="cv-receipt-doctor"
              type="text"
              value={doctor}
              onChange={(e) => onSetDoctor(e.target.value)}
              placeholder={t("cvModals.inputConfirmDoctor")}
              aria-label={t("cvModals.confirmDoctorAria")}
              style={{
                width: "100%",
                padding: "10px 14px",
                borderRadius: 8,
                border: "1px solid var(--border-color)",
                fontSize: 14,
                boxSizing: "border-box",
              }}
            />
          </div>
          <div style={{ marginBottom: "var(--space-4, 16px)" }}>
            <div
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: "var(--text-primary)",
                marginBottom: 6,
              }}
            >
              {t("cvModals.readBackLabel")}
            </div>
            <div
              style={{
                background: "var(--color-error-bg)",
                border: "1px solid var(--color-error-border)",
                borderRadius: 8,
                padding: "10px 12px",
                fontSize: 12,
                color: "var(--color-error-600)",
                marginBottom: "var(--space-2, 8px)",
              }}
            >
              {cv.criticalFinding || cv.findingDetails || "--"}
            </div>
            <textarea
              id="cv-receipt-readback"
              value={readBack}
              onChange={(e) => onSetReadBack(e.target.value)}
              placeholder={t("cvModals.readBackPlaceholder")}
              aria-label={t("cvModals.readBackLabel")}
              rows={3}
              style={{
                width: "100%",
                padding: "10px 14px",
                borderRadius: 8,
                border: "1px solid var(--border-color)",
                fontSize: 14,
                resize: "none",
                boxSizing: "border-box",
              }}
            />
            <div
              style={{
                fontSize: 12,
                color: "var(--text-muted, #64748b)",
                marginTop: "var(--space-1, 4px)",
              }}
            >
              {t("cvModals.readBackHint")}
            </div>
          </div>
          <div style={{ marginBottom: "var(--space-4, 16px)" }}>
            <label
              htmlFor="cv-receipt-comment"
              style={{
                display: "block",
                fontSize: 12,
                fontWeight: 600,
                color: "var(--text-primary)",
                marginBottom: 6,
              }}
            >
              {t("cvModals.clinicalComment")}
            </label>
            <textarea
              id="cv-receipt-comment"
              value={comment}
              onChange={(e) => onSetComment(e.target.value)}
              placeholder={t("cvModals.inputClinicalComment")}
              aria-label={t("cvModals.clinicalOpinion")}
              rows={3}
              style={{
                width: "100%",
                padding: "10px 14px",
                borderRadius: 8,
                border: "1px solid var(--border-color)",
                fontSize: 14,
                resize: "none",
                boxSizing: "border-box",
              }}
            />
          </div>
          <div style={{ marginBottom: "var(--space-4, 16px)" }}>
            <div
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: "var(--text-primary)",
                marginBottom: 6,
              }}
            >
              {t("cvModals.signatureConfirm")}
            </div>
            <div
              style={{
                background: "var(--color-success-bg)",
                borderRadius: 8,
                padding: "12px 16px",
                border: "2px dashed var(--color-success-border)",
              }}
            >
              <input
                id="cv-receipt-signature"
                type="text"
                value={signature}
                onChange={(e) => onSetSignature(e.target.value)}
                aria-label={t("cvModals.signatureConfirm")}
                style={{
                  width: "100%",
                  padding: "10px 14px",
                  borderRadius: 8,
                  border: "1px solid var(--border-color)",
                  fontSize: 14,
                  boxSizing: "border-box",
                }}
              />
              <Button
                type="dashed"
                block
                size="small"
                disabled={!doctor}
                onClick={() => onSetSignature(doctor)}
                style={{ marginTop: "var(--space-2, 8px)" }}
              >
                {t("cvModals.clickToSign")}
              </Button>
            </div>
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            <button onClick={onCancel} style={footerBtn()}>
              {t("cvModals.cancel")}
            </button>
            <button
              onClick={onConfirm}
              disabled={!canConfirm}
              style={{
                ...footerBtn(true),
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
                opacity: canConfirm ? 1 : 0.5,
                cursor: canConfirm ? "pointer" : "not-allowed",
              }}
            >
              {confirmBusy ? <Spin size="small" /> : <Edit3 size={14} />}{" "}
              {t("cvModals.confirmReceipt")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// -------------- EscalateModal [W2-A] 升级操作: POST /criticals/escalate --------------
export const EscalateModal = ({
  cv,
  to,
  dept,
  reason,
  onSetTo,
  onSetDept,
  onSetReason,
  onConfirm,
  onCancel,
  confirmBusy,
}: {
  cv: CriticalValue | null;
  to: string;
  dept: string;
  reason: string;
  onSetTo: (v: string) => void;
  onSetDept: (v: string) => void;
  onSetReason: (v: string) => void;
  onConfirm: () => void;
  onCancel: () => void;
  confirmBusy?: boolean;
}) => {
  useEffect(() => {
    if (!cv) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [cv, onCancel]);
  if (!cv) return null;
  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
      role="presentation"
      style={overlayStyle}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("cvModals.escalateCV")}
        style={{ ...panelStyle, width: 440 }}
      >
        <div
          style={{
            padding: "20px 24px",
            borderBottom: "1px solid var(--border-color)",
            background:
              "linear-gradient(135deg, #7f1d1d 0%, var(--color-error-600) 100%)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <ArrowUp size={20} style={{ color: "#fff" }} />
            <div>
              <div style={{ fontSize: 15, fontWeight: 800, color: "#fff" }}>
                {t("cvModals.escalateCV")}
              </div>
              <div style={{ fontSize: 12, color: "rgba(255,255,255,0.8)" }}>
                {cv.id} · {cv.patientName} · {t("cvModals.escalateSubtitle")}
              </div>
            </div>
          </div>
          <button
            onClick={onCancel}
            aria-label={t("cvModals.closeModal")}
            style={headerBtnStyle}
          >
            <X size={16} style={{ color: "#fff" }} />
          </button>
        </div>
        <div style={{ padding: "var(--space-6, 24px)" }}>
          <div style={{ marginBottom: "var(--space-4, 16px)" }}>
            <label
              htmlFor="cv-escalate-to"
              style={{
                display: "block",
                fontSize: 12,
                fontWeight: 600,
                color: "var(--text-primary)",
                marginBottom: 6,
              }}
            >
              {t("cvModals.escalateTarget")}
            </label>
            <input
              id="cv-escalate-to"
              type="text"
              value={to}
              onChange={(e) => onSetTo(e.target.value)}
              placeholder={t("cvModals.inputEscalateTarget")}
              aria-label={t("cvModals.escalateTargetAria")}
              style={{
                width: "100%",
                padding: "10px 14px",
                borderRadius: 8,
                border: "1px solid var(--border-color)",
                fontSize: 14,
                boxSizing: "border-box",
              }}
            />
          </div>
          <div style={{ marginBottom: "var(--space-4, 16px)" }}>
            <label
              htmlFor="cv-escalate-dept"
              style={{
                display: "block",
                fontSize: 12,
                fontWeight: 600,
                color: "var(--text-primary)",
                marginBottom: 6,
              }}
            >
              {t("cvModals.escalateDept")}
            </label>
            <input
              id="cv-escalate-dept"
              type="text"
              value={dept}
              onChange={(e) => onSetDept(e.target.value)}
              placeholder={t("cvModals.inputEscalateDept")}
              aria-label={t("cvModals.escalateDept")}
              style={{
                width: "100%",
                padding: "10px 14px",
                borderRadius: 8,
                border: "1px solid var(--border-color)",
                fontSize: 14,
                boxSizing: "border-box",
              }}
            />
          </div>
          <div style={{ marginBottom: "var(--space-4, 16px)" }}>
            <label
              htmlFor="cv-escalate-reason"
              style={{
                display: "block",
                fontSize: 12,
                fontWeight: 600,
                color: "var(--text-primary)",
                marginBottom: 6,
              }}
            >
              {t("cvModals.escalateReason")}
            </label>
            <textarea
              id="cv-escalate-reason"
              value={reason}
              onChange={(e) => onSetReason(e.target.value)}
              placeholder={t("cvModals.inputEscalateReason")}
              aria-label={t("cvModals.escalateReason")}
              rows={3}
              style={{
                width: "100%",
                padding: "10px 14px",
                borderRadius: 8,
                border: "1px solid var(--border-color)",
                fontSize: 14,
                resize: "none",
                boxSizing: "border-box",
              }}
            />
          </div>
          <div
            style={{
              background: "var(--color-error-bg)",
              borderRadius: 8,
              padding: "10px 14px",
              border: "1px solid var(--color-error-border)",
              marginBottom: "var(--space-5, 20px)",
            }}
          >
            <div
              style={{
                fontSize: 12,
                color: "var(--color-error)",
                lineHeight: 1.6,
              }}
            >
              {t("cvModals.escalateHint")}
            </div>
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            <button onClick={onCancel} style={footerBtn()}>
              {t("cvModals.cancel")}
            </button>
            <button
              onClick={onConfirm}
              disabled={!to || confirmBusy}
              style={{
                ...footerBtn(true),
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
                opacity: to && !confirmBusy ? 1 : 0.5,
                cursor: to && !confirmBusy ? "pointer" : "not-allowed",
              }}
            >
              {confirmBusy ? <Spin size="small" /> : <ArrowUp size={14} />}{" "}
              {t("cvModals.confirmEscalate")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// -------------- ConfirmModal --------------
export const ConfirmModal = ({
  message,
  onConfirm,
  onCancel,
  confirmBusy,
}: {
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
  confirmBusy?: boolean;
}) => {
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onCancel]);
  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
      role="presentation"
      style={overlayStyle}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("cvModals.confirmOperation")}
        style={{ ...panelStyle, width: 400 }}
      >
        <div
          style={{
            padding: "20px 24px",
            borderBottom: "1px solid var(--border-color)",
            background: "var(--color-warning-bg)",
            display: "flex",
            alignItems: "center",
            gap: "var(--space-3, 12px)",
          }}
        >
          <AlertTriangle
            size={22}
            style={{ color: "var(--color-warning-600)" }}
          />
          <div>
            <div
              style={{
                fontSize: 15,
                fontWeight: 800,
                color: "var(--color-warning)",
              }}
            >
              {t("cvModals.confirmOperation")}
            </div>
            <div
              style={{
                fontSize: 12,
                color: "var(--color-warning)",
                marginTop: 2,
              }}
            >
              {message}
            </div>
          </div>
        </div>
        <div
          style={{ padding: "var(--space-5, 20px)", display: "flex", gap: 10 }}
        >
          <button onClick={onCancel} style={footerBtn()}>
            {t("cvModals.cancel")}
          </button>
          <button
            onClick={onConfirm}
            disabled={confirmBusy}
            style={{
              ...footerBtn(true),
              opacity: confirmBusy ? 0.6 : 1,
              cursor: confirmBusy ? "wait" : "pointer",
            }}
          >
            {confirmBusy ? (
              <Spin size="small" style={{ marginRight: 6 }} />
            ) : null}
            {t("cvModals.confirm")}
          </button>
        </div>
      </div>
    </div>
  );
};

// -------------- RulesSettingsModal --------------
interface CriticalValueRule {
  id: string;
  modality: string;
  examItem: string;
  resultName: string;
  normalMin: string;
  normalMax: string;
  criticalMin: string;
  criticalMax: string;
  unit: string;
  notifyTimeout: number;
  notifyMethods: string[];
  enabled: boolean;
}

interface EscalationRule {
  id: string;
  level: number;
  triggerCondition: string;
  escalateTo: string;
  escalateMethod: string[];
  timeoutMinutes: number;
  enabled: boolean;
}

// [v3.0.6.37] /critical-values/rules 原始行 (新旧字段名并存)
interface RawEscalationRule {
  id?: string;
  level?: number;
  triggerCondition?: string;
  trigger?: string;
  escalateTo?: string;
  role?: string;
  escalateMethod?: string[];
  methods?: string[];
  timeoutMinutes?: number;
  timeout?: number;
  enabled?: boolean;
}

export const RulesSettingsModal = ({
  onClose,
  showToast,
}: {
  onClose: () => void;
  showToast: (msg: string, type?: "success" | "error") => void;
}) => {
  const [activeSection, setActiveSection] = useState<
    "range" | "timeout" | "notify" | "escalation"
  >("range");
  const [rules, setRules] = useState<CriticalValueRule[]>([]);
  const [escalationRules, setEscalationRules] = useState<EscalationRule[]>([]);
  const [showRuleForm, setShowRuleForm] = useState(false);
  const [editingRule, setEditingRule] = useState<CriticalValueRule | null>(
    null,
  );
  const [ruleForm, setRuleForm] = useState({
    modality: "",
    examItem: "",
    resultName: "",
    normalMin: "",
    normalMax: "",
    criticalMin: "",
    criticalMax: "",
    unit: "",
  });
  const [showEscForm, setShowEscForm] = useState(false);
  const [editingEsc, setEditingEsc] = useState<EscalationRule | null>(null);
  const [escForm, setEscForm] = useState({
    level: 1,
    triggerCondition: "",
    escalateTo: "",
    escalateMethod: "系统通知",
    timeoutMinutes: 30,
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [loadingRules, setLoadingRules] = useState(true);
  const [notifyChannels, setNotifyChannels] = useState<Record<string, boolean>>(
    { SYSTEM: true, SMS: true, PHONE: false, WECHAT: false, EMAIL: false },
  );

  // [Wave2A] 保存设置: 升级规则 → criticalExtApi.createRule/updateRule 真实同步; 通知通道 → criticalExtApi.saveChannels
  const handleSaveSettings = async () => {
    setSavingSettings(true);
    let synced = 0;
    const failed: string[] = [];
    try {
      for (const rule of escalationRules) {
        try {
          const payload = {
            name: `升级-${rule.escalateTo}`,
            condition: rule.triggerCondition || "超时未确认",
            action: `ESCALATE_${rule.level}`,
            severity: "CRITICAL" as const,
            enabled: rule.enabled,
          };
          const res = await criticalExtApi.createRule(payload);
          if (res.success) synced += 1;
          else failed.push(rule.escalateTo);
        } catch {
          failed.push(rule.escalateTo);
        }
      }
      try {
        const channels = (
          Object.entries(notifyChannels) as Array<[string, boolean]>
        ).map(([channel, enabled]) => ({
          channel: channel as "SYSTEM" | "SMS" | "PHONE" | "WECHAT" | "EMAIL",
          label: channel,
          enabled,
        }));
        const chRes = await criticalExtApi.saveChannels(channels);
        if (chRes.success) synced += 1;
      } catch {
        /* 通道保存失败不阻塞 */
      }
    } finally {
      setSavingSettings(false);
    }
    const summary =
      failed.length > 0
        ? t("coreWorkflowC.critModals.rulesSavedWithFailures", {
            synced,
            failed: failed.length,
            names: failed.join(", "),
          })
        : t("coreWorkflowC.critModals.rulesSaved", { synced });
    showToast(summary, failed.length > 0 ? "error" : "success");
    if (failed.length === 0) onClose();
  };

  const openRuleForm = (rule: CriticalValueRule | null) => {
    setEditingRule(rule);
    setRuleForm(
      rule
        ? {
            modality: rule.modality,
            examItem: rule.examItem,
            resultName: rule.resultName,
            normalMin: rule.normalMin,
            normalMax: rule.normalMax,
            criticalMin: rule.criticalMin,
            criticalMax: rule.criticalMax,
            unit: rule.unit,
          }
        : {
            modality: "",
            examItem: "",
            resultName: "",
            normalMin: "",
            normalMax: "",
            criticalMin: "",
            criticalMax: "",
            unit: "",
          },
    );
    setShowRuleForm(true);
  };

  const openEscForm = (rule: EscalationRule | null) => {
    setEditingEsc(rule);
    setEscForm(
      rule
        ? {
            level: rule.level,
            triggerCondition: rule.triggerCondition,
            escalateTo: rule.escalateTo,
            escalateMethod: rule.escalateMethod.join("、"),
            timeoutMinutes: rule.timeoutMinutes,
          }
        : {
            level: escalationRules.length + 1,
            triggerCondition: "",
            escalateTo: "",
            escalateMethod: "系统通知",
            timeoutMinutes: 30,
          },
    );
    setShowEscForm(true);
  };

  const handleSaveRule = async () => {
    if (
      !ruleForm.modality.trim() ||
      !ruleForm.examItem.trim() ||
      !ruleForm.resultName.trim()
    ) {
      showToast(t("cvModals.fillDeviceItemIndicator"), "error");
      return;
    }
    const payload: CriticalValueRule = {
      id: editingRule?.id ?? `R${Date.now()}`,
      modality: ruleForm.modality,
      examItem: ruleForm.examItem,
      resultName: ruleForm.resultName,
      normalMin: ruleForm.normalMin,
      normalMax: ruleForm.normalMax,
      criticalMin: ruleForm.criticalMin,
      criticalMax: ruleForm.criticalMax,
      unit: ruleForm.unit,
      notifyTimeout: editingRule?.notifyTimeout ?? 30,
      notifyMethods: editingRule?.notifyMethods ?? ["系统通知"],
      enabled: true,
    };
    try {
      const res = editingRule
        ? await criticalExtApi.updateRule(editingRule.id, {
            name: `${ruleForm.examItem}-${ruleForm.resultName}`,
            condition: `${ruleForm.criticalMin}~${ruleForm.criticalMax}${ruleForm.unit}`,
            action: "NOTIFY",
            severity: "CRITICAL",
            enabled: true,
          })
        : await criticalExtApi.createRule({
            name: `${ruleForm.examItem}-${ruleForm.resultName}`,
            condition: `${ruleForm.criticalMin}~${ruleForm.criticalMax}${ruleForm.unit}`,
            action: "NOTIFY",
            severity: "CRITICAL",
            enabled: true,
          });
      if (res.success) {
        setRules((prev) =>
          editingRule
            ? prev.map((r) => (r.id === editingRule.id ? payload : r))
            : [...prev, payload],
        );
        showToast(
          editingRule ? t("cvModals.ruleUpdated") : t("cvModals.ruleAdded"),
          "success",
        );
        setShowRuleForm(false);
      } else {
        showToast(res.error?.message ?? t("cvModals.saveFailedLocal"), "error");
      }
    } catch {
      setRules((prev) =>
        editingRule
          ? prev.map((r) => (r.id === editingRule.id ? payload : r))
          : [...prev, payload],
      );
      showToast(
        editingRule
          ? t("cvModals.ruleUpdatedLocal")
          : t("cvModals.ruleAddedLocal"),
        "success",
      );
      setShowRuleForm(false);
    }
  };

  const handleSaveEsc = async () => {
    if (!escForm.escalateTo.trim()) {
      showToast(t("cvModals.fillEscalateTarget"), "error");
      return;
    }
    const payload: EscalationRule = {
      id:
        editingEsc?.id ??
        `ES${String(escalationRules.length + 1).padStart(3, "0")}`,
      level: escForm.level,
      triggerCondition: escForm.triggerCondition || "超时未确认",
      escalateTo: escForm.escalateTo,
      escalateMethod: escForm.escalateMethod.split(/[、,，]/).filter(Boolean),
      timeoutMinutes: escForm.timeoutMinutes,
      enabled: true,
    };
    try {
      const res = await criticalExtApi.createRule({
        name: `升级-${escForm.escalateTo}`,
        condition: escForm.triggerCondition,
        action: `ESCALATE_${escForm.level}`,
        severity: "CRITICAL",
        enabled: true,
      });
      if (!res.success) throw new Error(res.error?.message);
      setEscalationRules((prev) =>
        editingEsc
          ? prev.map((r) => (r.id === editingEsc.id ? payload : r))
          : [...prev, payload],
      );
      showToast(
        editingEsc ? t("cvModals.escRuleUpdated") : t("cvModals.escRuleAdded"),
        "success",
      );
      setShowEscForm(false);
    } catch {
      setEscalationRules((prev) =>
        editingEsc
          ? prev.map((r) => (r.id === editingEsc.id ? payload : r))
          : [...prev, payload],
      );
      showToast(
        editingEsc
          ? t("cvModals.escRuleUpdatedLocal")
          : t("cvModals.escRuleAddedLocal"),
        "success",
      );
      setShowEscForm(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoadingRules(true);
      try {
        const res = await criticalExtApi.listRules();
        const ruleList = Array.isArray(res.data)
          ? res.data
          : (res.data?.items ?? []);
        if (!cancelled && res.success) {
          setRules(ruleList as unknown as CriticalValueRule[]);
        }
      } catch {
        /* API not available */
      }
      try {
        const res = await criticalExtApi.listRules();
        const ruleList = Array.isArray(res.data)
          ? res.data
          : (res.data?.items ?? []);
        if (!cancelled && res.success) {
          const mapped = (ruleList as RawEscalationRule[]).map(
            (r, i: number) => ({
              id: r.id || `ES${String(i + 1).padStart(3, "0")}`,
              level: r.level || i + 1,
              triggerCondition: r.triggerCondition || r.trigger || "",
              escalateTo: r.escalateTo || r.role || "",
              escalateMethod: r.escalateMethod || r.methods || ["系统通知"],
              timeoutMinutes: r.timeoutMinutes || r.timeout || 30,
              enabled: r.enabled ?? true,
            }),
          );
          setEscalationRules(mapped);
        }
      } catch {
        /* API not available */
      }
      if (!cancelled) setLoadingRules(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const sections = [
    { key: "range", label: t("cvModals.rangeTab"), icon: AlertTriangle },
    { key: "timeout", label: t("cvModals.timeoutTab"), icon: Timer },
    { key: "notify", label: t("cvModals.notifyTab"), icon: Bell },
    { key: "escalation", label: t("cvModals.escalationTab"), icon: ArrowUp },
  ];

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="presentation"
      style={overlayStyle}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("cvModals.ruleSettings")}
        style={{
          ...panelStyle,
          width: 800,
          maxHeight: "80vh",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div
          style={{
            padding: "20px 24px",
            borderBottom: "1px solid var(--border-color)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            background: "var(--color-primary-800)",
            borderRadius: "16px 16px 0 0",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "var(--space-3, 12px)",
            }}
          >
            <Settings size={20} style={{ color: "#fff" }} />
            <div>
              <div style={{ fontSize: 16, fontWeight: 800, color: "#fff" }}>
                {t("cvModals.ruleSettings")}
              </div>
              <div style={{ fontSize: 12, color: "rgba(255,255,255,0.7)" }}>
                {t("cvModals.ruleSettingsSubtitle")}
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label={t("cvModals.closeModal")}
            style={headerBtnStyle}
          >
            <X size={18} style={{ color: "#fff" }} />
          </button>
        </div>

        <div
          role="tablist"
          aria-label={t("cvModals.ruleCategories")}
          style={{
            display: "flex",
            borderBottom: "1px solid var(--border-color)",
            background: "var(--bg-card)",
          }}
        >
          {sections.map((sec) => {
            const Icon = sec.icon;
            const active = activeSection === sec.key;
            return (
              <button
                key={sec.key}
                role="tab"
                aria-selected={active}
                tabIndex={active ? 0 : -1}
                onClick={() =>
                  setActiveSection(sec.key as typeof activeSection)
                }
                style={{
                  flex: 1,
                  padding: "12px 16px",
                  textAlign: "center",
                  cursor: "pointer",
                  background: active ? "var(--bg-card)" : "transparent",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "var(--space-2, 8px)",
                  border: "none",
                  borderBottom: active
                    ? "2px solid var(--color-primary-800)"
                    : "2px solid transparent",
                }}
              >
                <Icon
                  size={16}
                  style={{
                    color: active ? PRIMARY_COLOR : "var(--text-muted)",
                  }}
                />
                <span
                  style={{
                    fontSize: 13,
                    fontWeight: active ? 700 : 500,
                    color: active ? PRIMARY_COLOR : "var(--text-muted)",
                  }}
                >
                  {sec.label}
                </span>
              </button>
            );
          })}
        </div>

        <div
          style={{ flex: 1, overflow: "auto", padding: "var(--space-5, 20px)" }}
        >
          {loadingRules && <LoadingBanner message={t("w9.states.loading")} />}
          {activeSection === "range" && (
            <div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  marginBottom: "var(--space-3, 12px)",
                }}
              >
                <button
                  onClick={() => openRuleForm(null)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "8px 16px",
                    borderRadius: 8,
                    border: "1px solid " + PRIMARY_COLOR,
                    background: PRIMARY_COLOR,
                    color: "#fff",
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  <Plus size={14} />
                  {t("cvModals.addRule")}
                </button>
              </div>
              <DataTable
                rowKey="id"
                dataSource={rules}
                showPagination={false}
                columns={[
                  {
                    title: t("cvModals.thDevice"),
                    dataIndex: "modality",
                    key: "modality",
                    render: (v: string) => (
                      <span style={{ color: "var(--text-primary)" }}>{v}</span>
                    ),
                  },
                  {
                    title: t("cvModals.thExamItem"),
                    dataIndex: "examItem",
                    key: "examItem",
                    render: (v: string) => (
                      <span style={{ color: "var(--text-primary)" }}>{v}</span>
                    ),
                  },
                  {
                    title: t("cvModals.thIndicator"),
                    dataIndex: "resultName",
                    key: "resultName",
                    render: (v: string) => (
                      <span style={{ color: "var(--text-primary)" }}>{v}</span>
                    ),
                  },
                  {
                    title: t("cvModals.thNormalRange"),
                    key: "normalRange",
                    render: (_: unknown, rule: CriticalValueRule) => (
                      <span style={{ color: "var(--a11y-success-fg)" }}>
                        {rule.normalMin}~{rule.normalMax}
                      </span>
                    ),
                  },
                  {
                    title: t("cvModals.thCriticalRange"),
                    key: "criticalRange",
                    render: (_: unknown, rule: CriticalValueRule) => (
                      <span
                        style={{
                          color: "var(--color-error-600)",
                          fontWeight: 600,
                        }}
                      >
                        {rule.criticalMin}~{rule.criticalMax}
                      </span>
                    ),
                  },
                  {
                    title: t("cvModals.thUnit"),
                    dataIndex: "unit",
                    key: "unit",
                    render: (v: string) => (
                      <span style={{ color: "var(--text-muted)" }}>{v}</span>
                    ),
                  },
                  {
                    title: t("cvModals.thStatus"),
                    dataIndex: "enabled",
                    key: "enabled",
                    render: (v: boolean) => (
                      <span
                        style={{
                          padding: "2px 8px",
                          borderRadius: 10,
                          fontSize: 12,
                          fontWeight: 600,
                          background: v
                            ? "var(--color-success-bg)"
                            : "var(--color-error-bg)",
                          color: v
                            ? "var(--a11y-success-fg)"
                            : "var(--color-error-600)",
                        }}
                      >
                        {v ? t("cvModals.enabled") : t("cvModals.disabled")}
                      </span>
                    ),
                  },
                  {
                    title: t("cvModals.thAction"),
                    key: "actions",
                    render: (_: unknown, rule: CriticalValueRule) => (
                      <button
                        onClick={() => openRuleForm(rule)}
                        style={{
                          padding: "4px 8px",
                          borderRadius: 4,
                          border: "1px solid var(--border-color)",
                          background: "var(--bg-card)",
                          color: PRIMARY_COLOR,
                          fontSize: 12,
                          cursor: "pointer",
                        }}
                      >
                        {t("cvModals.edit")}
                      </button>
                    ),
                  },
                ]}
              />
            </div>
          )}

          {activeSection === "timeout" && (
            <div
              style={{
                background: "var(--color-info-bg)",
                borderRadius: 10,
                padding: "var(--space-4, 16px)",
                border: "1px solid var(--color-info-border)",
              }}
            >
              <div
                style={{
                  fontSize: 13,
                  fontWeight: 700,
                  color: "var(--color-primary-800)",
                  marginBottom: "var(--space-3, 12px)",
                }}
              >
                {t("cvModals.timeoutTitle")}
              </div>
              <div style={{ display: "flex", gap: "var(--space-4, 16px)" }}>
                {[
                  {
                    label: t("cvModals.urgentReminder"),
                    minutes: 15,
                    color: "var(--color-error-600)",
                  },
                  {
                    label: t("cvModals.criticalReminder"),
                    minutes: 30,
                    color: "var(--color-warning-600)",
                  },
                  {
                    label: t("cvModals.timeoutReminder"),
                    minutes: 60,
                    color: "var(--color-primary-600)",
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    style={{
                      flex: 1,
                      padding: 14,
                      background: "var(--bg-card)",
                      borderRadius: 8,
                      border: `1px solid ${item.color}`,
                    }}
                  >
                    <div
                      style={{
                        fontSize: 12,
                        color: "var(--text-muted)",
                        marginBottom: 6,
                      }}
                    >
                      {item.label}
                    </div>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "var(--space-2, 8px)",
                      }}
                    >
                      <input
                        type="number"
                        value={item.minutes}
                        readOnly
                        aria-label={`${item.label}-${t("cvModals.minutes")}`}
                        style={{
                          width: 60,
                          padding: "6px 10px",
                          borderRadius: 6,
                          border: "1px solid var(--border-color)",
                          fontSize: 14,
                          fontWeight: 700,
                          color: "var(--color-primary-800)",
                          textAlign: "center",
                        }}
                      />
                      <span
                        style={{ fontSize: 12, color: "var(--text-muted)" }}
                      >
                        {t("cvModals.minutes")}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeSection === "notify" && (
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
                  fontSize: 13,
                  fontWeight: 700,
                  color: "var(--color-primary-800)",
                  marginBottom: "var(--space-4, 16px)",
                }}
              >
                {t("cvModals.notifyConfig")}
              </div>
              {[
                {
                  name: t("cvModals.notifySystemName"),
                  desc: t("cvModals.notifySystemDesc"),
                  icon: Bell,
                  color: "var(--color-primary-800)",
                  key: "SYSTEM",
                },
                {
                  name: t("cvModals.notifySmsName"),
                  desc: t("cvModals.notifySmsDesc"),
                  icon: MessageSquare,
                  color: "var(--color-primary-600)",
                  key: "SMS",
                },
                {
                  name: t("cvModals.notifyPhoneName"),
                  desc: t("cvModals.notifyPhoneDesc"),
                  icon: Phone,
                  color: "var(--color-warning-600)",
                  key: "PHONE",
                },
              ].map((method) => {
                const Icon = method.icon;
                const enabled = notifyChannels[method.key] ?? false;
                return (
                  <div
                    key={method.name}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 14,
                      padding: 14,
                      background: "var(--bg-card)",
                      borderRadius: 8,
                      border: "1px solid var(--border-color)",
                      marginBottom: 10,
                    }}
                  >
                    <div
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: 10,
                        background: method.color + "15",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Icon size={20} style={{ color: method.color }} />
                    </div>
                    <div style={{ flex: 1 }}>
                      <div
                        style={{
                          fontSize: 13,
                          fontWeight: 700,
                          color: "var(--color-primary-800)",
                        }}
                      >
                        {method.name}
                      </div>
                      <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                        {method.desc}
                      </div>
                    </div>
                    <Switch
                      checked={enabled}
                      aria-label={t("coreWorkflowC.critModals.channelToggle", {
                        name: method.name,
                      })}
                      onChange={() =>
                        setNotifyChannels((prev) => ({
                          ...prev,
                          [method.key]: !enabled,
                        }))
                      }
                    />
                  </div>
                );
              })}
            </div>
          )}

          {activeSection === "escalation" && (
            <div>
              <div
                style={{
                  background: "var(--color-warning-bg)",
                  borderRadius: 10,
                  padding: "var(--space-4, 16px)",
                  border: "1px solid var(--color-warning-border)",
                  marginBottom: "var(--space-4, 16px)",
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
                  <ArrowUp
                    size={16}
                    style={{ color: "var(--color-warning-600)" }}
                  />
                  <span
                    style={{
                      fontSize: 13,
                      fontWeight: 700,
                      color: "var(--color-primary-800)",
                    }}
                  >
                    {t("cvModals.escalationInfo")}
                  </span>
                </div>
                <div
                  style={{
                    fontSize: 12,
                    color: "var(--text-muted)",
                    lineHeight: 1.7,
                  }}
                >
                  {t("cvModals.escalationInfoDesc")}
                </div>
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  marginBottom: "var(--space-3, 12px)",
                }}
              >
                <button
                  onClick={() => openEscForm(null)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "8px 16px",
                    borderRadius: 8,
                    border: "1px solid var(--color-warning-600)",
                    background: "var(--color-warning-600)",
                    color: "#fff",
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  <Plus size={14} />
                  {t("cvModals.addRule")}
                </button>
              </div>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "var(--space-3, 12px)",
                }}
              >
                {escalationRules.map((rule) => {
                  const levelColors = [
                    "var(--color-error-600)",
                    "var(--color-warning-600)",
                    "var(--color-primary-600)",
                    "var(--color-gray-600)",
                  ];
                  return (
                    <div
                      key={rule.id}
                      style={{
                        background: "var(--bg-card)",
                        borderRadius: 10,
                        padding: "var(--space-4, 16px)",
                        border: `1px solid ${rule.enabled ? "var(--color-success-border)" : "var(--border-color)"}`,
                        position: "relative",
                        overflow: "hidden",
                      }}
                    >
                      <div
                        style={{
                          position: "absolute",
                          top: 0,
                          left: 0,
                          width: 4,
                          height: "100%",
                          background: levelColors[rule.level - 1],
                        }}
                      />
                      <div
                        style={{
                          display: "flex",
                          alignItems: "flex-start",
                          gap: "var(--space-3, 12px)",
                        }}
                      >
                        <div
                          style={{
                            width: 36,
                            height: 36,
                            borderRadius: 8,
                            background: levelColors[rule.level - 1],
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            flexShrink: 0,
                          }}
                        >
                          <span
                            style={{
                              fontSize: 14,
                              fontWeight: 800,
                              color: "#fff",
                            }}
                          >
                            {rule.level}
                          </span>
                        </div>
                        <div style={{ flex: 1 }}>
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "var(--space-2, 8px)",
                              marginBottom: 6,
                            }}
                          >
                            <span
                              style={{
                                fontSize: 13,
                                fontWeight: 700,
                                color: "var(--color-primary-800)",
                              }}
                            >
                              {t("cvModals.escalateTo")}
                              {rule.escalateTo}
                            </span>
                            <span
                              style={{
                                padding: "2px 8px",
                                borderRadius: 10,
                                fontSize: 12,
                                fontWeight: 600,
                                background: rule.enabled
                                  ? "var(--color-success-bg)"
                                  : "var(--border-light)",
                                color: rule.enabled
                                  ? "var(--a11y-success-fg)"
                                  : "var(--text-muted)",
                              }}
                            >
                              {rule.enabled
                                ? t("cvModals.enabled")
                                : t("cvModals.disabled")}
                            </span>
                          </div>
                          <div
                            style={{
                              fontSize: 12,
                              color: "var(--text-muted)",
                              marginBottom: "var(--space-2, 8px)",
                            }}
                          >
                            {t("cvModals.triggerCondition")}
                            <span
                              style={{
                                color: "var(--text-primary)",
                                fontWeight: 600,
                              }}
                            >
                              {rule.triggerCondition}
                            </span>
                          </div>
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "var(--space-4, 16px)",
                            }}
                          >
                            <div
                              style={{
                                display: "flex",
                                gap: 6,
                                flexWrap: "wrap",
                              }}
                            >
                              {rule.escalateMethod.map((m) => (
                                <span
                                  key={m}
                                  style={{
                                    padding: "2px 8px",
                                    background: "var(--border-color)",
                                    borderRadius: 4,
                                    fontSize: 12,
                                    color: "var(--text-muted)",
                                  }}
                                >
                                  {m}
                                </span>
                              ))}
                            </div>
                            <div
                              style={{
                                marginLeft: "auto",
                                fontSize: 12,
                                color: "var(--text-muted)",
                              }}
                            >
                              {t("cvModals.timeoutBefore")}{" "}
                              <span
                                style={{
                                  fontWeight: 700,
                                  color: "var(--color-primary-800)",
                                }}
                              >
                                {rule.timeoutMinutes}
                              </span>{" "}
                              {t("cvModals.timeoutAfter")}
                            </div>
                          </div>
                        </div>
                        <button
                          onClick={() => openEscForm(rule)}
                          style={{
                            padding: "4px 8px",
                            borderRadius: 4,
                            border: "1px solid var(--border-color)",
                            background: "var(--bg-card)",
                            color: "var(--color-warning-600)",
                            fontSize: 12,
                            cursor: "pointer",
                          }}
                        >
                          {t("cvModals.edit")}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div
          style={{
            padding: "16px 24px",
            borderTop: "1px solid var(--border-color)",
            display: "flex",
            justifyContent: "flex-end",
            gap: 10,
          }}
        >
          <button
            onClick={onClose}
            style={{
              padding: "10px 24px",
              borderRadius: 8,
              border: "1px solid var(--border-color)",
              background: "var(--bg-card)",
              color: "var(--text-muted)",
              fontSize: 13,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {t("cvModals.cancel")}
          </button>
          <button
            onClick={() => void handleSaveSettings()}
            disabled={savingSettings}
            style={{
              padding: "10px 24px",
              borderRadius: 8,
              border: "1px solid var(--color-primary-800)",
              background: "var(--color-primary-800)",
              color: "#fff",
              fontSize: 13,
              fontWeight: 600,
              cursor: "pointer",
              opacity: savingSettings ? 0.6 : 1,
            }}
          >
            {savingSettings ? t("cvModals.saving") : t("cvModals.saveSettings")}
          </button>
        </div>
      </div>

      {showRuleForm && (
        <div
          role="presentation"
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.45)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: "var(--z-modal, 600)",
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowRuleForm(false);
          }}
        >
          <div
            style={{
              background: "var(--bg-card)",
              borderRadius: 12,
              padding: "var(--space-5, 20px)",
              width: 520,
            }}
          >
            <div
              style={{
                fontSize: 15,
                fontWeight: 800,
                color: "var(--color-primary-800)",
                marginBottom: "var(--space-4, 16px)",
              }}
            >
              {editingRule ? t("cvModals.editCV") : t("cvModals.addCV")}
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "var(--space-3, 12px)",
              }}
            >
              {(
                [
                  ["modality", "cvModals.thDevice"],
                  ["examItem", "cvModals.thExamItem"],
                  ["resultName", "cvModals.thIndicator"],
                  ["unit", "cvModals.thUnit"],
                ] as const
              ).map(([key, labelKey]) => (
                <div key={key}>
                  <label
                    style={{
                      display: "block",
                      fontSize: 12,
                      color: "var(--text-muted)",
                      marginBottom: "var(--space-1, 4px)",
                    }}
                  >
                    {t(labelKey)}
                  </label>
                  <input
                    value={ruleForm[key]}
                    onChange={(e) =>
                      setRuleForm({ ...ruleForm, [key]: e.target.value })
                    }
                    placeholder={`${t("cvModals.inputPrefix")}${t(labelKey)}`}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: 6,
                      border: "1px solid var(--border-color)",
                      fontSize: 13,
                      boxSizing: "border-box",
                    }}
                  />
                </div>
              ))}
              {(
                [
                  ["normalMin", "cvModals.normalMin"],
                  ["normalMax", "cvModals.normalMax"],
                  ["criticalMin", "cvModals.criticalMin"],
                  ["criticalMax", "cvModals.criticalMax"],
                ] as const
              ).map(([key, labelKey]) => (
                <div key={key}>
                  <label
                    style={{
                      display: "block",
                      fontSize: 12,
                      color: "var(--text-muted)",
                      marginBottom: "var(--space-1, 4px)",
                    }}
                  >
                    {t(labelKey)}
                  </label>
                  <input
                    value={ruleForm[key]}
                    onChange={(e) =>
                      setRuleForm({ ...ruleForm, [key]: e.target.value })
                    }
                    placeholder={t(labelKey)}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: 6,
                      border: "1px solid var(--border-color)",
                      fontSize: 13,
                      boxSizing: "border-box",
                    }}
                  />
                </div>
              ))}
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: 10,
                marginTop: "var(--space-5, 20px)",
              }}
            >
              <button
                onClick={() => setShowRuleForm(false)}
                style={footerBtn()}
              >
                {t("cvModals.cancel")}
              </button>
              <button
                onClick={() => void handleSaveRule()}
                style={footerBtn(true)}
              >
                {t("cvModals.save")}
              </button>
            </div>
          </div>
        </div>
      )}

      {showEscForm && (
        <div
          role="presentation"
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.45)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: "var(--z-modal, 600)",
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowEscForm(false);
          }}
        >
          <div
            style={{
              background: "var(--bg-card)",
              borderRadius: 12,
              padding: "var(--space-5, 20px)",
              width: 520,
            }}
          >
            <div
              style={{
                fontSize: 15,
                fontWeight: 800,
                color: "var(--color-primary-800)",
                marginBottom: "var(--space-4, 16px)",
              }}
            >
              {editingEsc ? t("cvModals.editEsc") : t("cvModals.addEsc")}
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
                    display: "block",
                    fontSize: 12,
                    color: "var(--text-muted)",
                    marginBottom: "var(--space-1, 4px)",
                  }}
                >
                  {t("cvModals.escalateLevel")}
                </label>
                <AppSelectField
                  value={String(escForm.level)}
                  onChange={(v) => setEscForm({ ...escForm, level: Number(v) })}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    borderRadius: 6,
                    border: "1px solid var(--border-color)",
                    fontSize: 13,
                  }}
                  options={[1, 2, 3, 4].map((n) => ({
                    value: String(n),
                    label: t("cvModals.levelN", { n }),
                  }))}
                />
              </div>
              <div>
                <label
                  style={{
                    display: "block",
                    fontSize: 12,
                    color: "var(--text-muted)",
                    marginBottom: "var(--space-1, 4px)",
                  }}
                >
                  {t("cvModals.timeoutTriggerMinutes")}
                </label>
                <input
                  type="number"
                  value={escForm.timeoutMinutes}
                  onChange={(e) =>
                    setEscForm({
                      ...escForm,
                      timeoutMinutes: Number(e.target.value),
                    })
                  }
                  min={5}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    borderRadius: 6,
                    border: "1px solid var(--border-color)",
                    fontSize: 13,
                    boxSizing: "border-box",
                  }}
                />
              </div>
              <div>
                <label
                  style={{
                    display: "block",
                    fontSize: 12,
                    color: "var(--text-muted, #64748b)",
                    marginBottom: "var(--space-1, 4px)",
                  }}
                >
                  {t("cvModals.escalateTarget")}
                </label>
                <input
                  value={escForm.escalateTo}
                  onChange={(e) =>
                    setEscForm({ ...escForm, escalateTo: e.target.value })
                  }
                  placeholder={t("cvModals.inputEscalateTargetPlain")}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    borderRadius: 6,
                    border: "1px solid var(--border-color)",
                    fontSize: 13,
                    boxSizing: "border-box",
                  }}
                />
              </div>
              <div>
                <label
                  style={{
                    display: "block",
                    fontSize: 12,
                    color: "var(--text-muted)",
                    marginBottom: "var(--space-1, 4px)",
                  }}
                >
                  {t("cvModals.notifyMethod")}
                </label>
                <input
                  value={escForm.escalateMethod}
                  onChange={(e) =>
                    setEscForm({ ...escForm, escalateMethod: e.target.value })
                  }
                  placeholder={t("cvModals.notifyMethodPlaceholder")}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    borderRadius: 6,
                    border: "1px solid var(--border-color)",
                    fontSize: 13,
                    boxSizing: "border-box",
                  }}
                />
              </div>
              <div style={{ gridColumn: "1 / -1" }}>
                <label
                  style={{
                    display: "block",
                    fontSize: 12,
                    color: "var(--text-muted)",
                    marginBottom: "var(--space-1, 4px)",
                  }}
                >
                  {t("cvModals.triggerConditionLabel")}
                </label>
                <input
                  value={escForm.triggerCondition}
                  onChange={(e) =>
                    setEscForm({ ...escForm, triggerCondition: e.target.value })
                  }
                  placeholder={t("cvModals.triggerPlaceholder")}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    borderRadius: 6,
                    border: "1px solid var(--border-color)",
                    fontSize: 13,
                    boxSizing: "border-box",
                  }}
                />
              </div>
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: 10,
                marginTop: "var(--space-5, 20px)",
              }}
            >
              <button onClick={() => setShowEscForm(false)} style={footerBtn()}>
                {t("cvModals.cancel")}
              </button>
              <button
                onClick={() => void handleSaveEsc()}
                style={footerBtn(true)}
              >
                {t("cvModals.save")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// -------------- Combined Modals --------------
export interface CriticalValueModalsProps {
  toast: { show: boolean; message: string; type: "success" | "error" };
  showProcessModal: boolean;
  processCV: CriticalValue | null;
  onConfirmProcess: () => void;
  onCancelProcess: () => void;
  showNotifyModal: boolean;
  notifyCV: CriticalValue | null;
  notifyPhone: string;
  notifyNotes: string;
  notifyMethod: string;
  onSetNotifyPhone: (v: string) => void;
  onSetNotifyNotes: (v: string) => void;
  onSetNotifyMethod: (v: string) => void;
  onConfirmNotify: () => void;
  onCancelNotify: () => void;
  showVoiceCallModal: boolean;
  voiceCallCV: CriticalValue | null;
  voiceCallPhone: string;
  onSetVoiceCallPhone: (v: string) => void;
  onConfirmVoiceCall: () => void;
  onCancelVoiceCall: () => void;
  showReceiptModal: boolean;
  receiptCV: CriticalValue | null;
  receiptDoctor: string;
  receiptComment: string;
  receiptSignature: string;
  receiptReadBack: string;
  onSetReceiptDoctor: (v: string) => void;
  onSetReceiptComment: (v: string) => void;
  onSetReceiptSignature: (v: string) => void;
  onSetReceiptReadBack: (v: string) => void;
  onConfirmReceipt: () => void;
  onCancelReceipt: () => void;
  showConfirmModal: boolean;
  confirmMessage: string;
  onConfirm: () => void;
  onCancelConfirm: () => void;
  showSettings: boolean;
  onCloseSettings: () => void;
  showToastFn: (msg: string, type?: "success" | "error") => void;
  showTransferModal: boolean;
  transferCV: CriticalValue | null;
  onCloseTransfer: () => void;
  onConfirmTransfer: (date: string) => void;
  // [W2-A] 升级操作
  showEscalateModal: boolean;
  escalateCV: CriticalValue | null;
  escalateTo: string;
  escalateDept: string;
  escalateReason: string;
  onSetEscalateTo: (v: string) => void;
  onSetEscalateDept: (v: string) => void;
  onSetEscalateReason: (v: string) => void;
  onConfirmEscalate: () => void;
  onCancelEscalate: () => void;
  confirmBusy?: boolean;
}

export const CriticalValueModals = (p: CriticalValueModalsProps) => (
  <>
    <Toast toast={p.toast} />
    <ProcessModal
      cv={p.processCV}
      onConfirm={p.onConfirmProcess}
      onCancel={p.onCancelProcess}
      confirmBusy={p.confirmBusy}
    />
    <NotifyModal
      cv={p.notifyCV}
      phone={p.notifyPhone}
      notes={p.notifyNotes}
      method={p.notifyMethod}
      onSetPhone={p.onSetNotifyPhone}
      onSetNotes={p.onSetNotifyNotes}
      onSetMethod={p.onSetNotifyMethod}
      onConfirm={p.onConfirmNotify}
      onCancel={p.onCancelNotify}
      confirmBusy={p.confirmBusy}
    />
    {p.showVoiceCallModal && p.voiceCallCV && (
      <VoiceCallModal
        cv={p.voiceCallCV}
        phone={p.voiceCallPhone}
        onSetPhone={p.onSetVoiceCallPhone}
        onConfirm={p.onConfirmVoiceCall}
        onCancel={p.onCancelVoiceCall}
        confirmBusy={p.confirmBusy}
      />
    )}
    {p.showReceiptModal && p.receiptCV && (
      <ClinicalReceiptModal
        cv={p.receiptCV}
        doctor={p.receiptDoctor}
        comment={p.receiptComment}
        signature={p.receiptSignature}
        readBack={p.receiptReadBack}
        onSetDoctor={p.onSetReceiptDoctor}
        onSetComment={p.onSetReceiptComment}
        onSetSignature={p.onSetReceiptSignature}
        onSetReadBack={p.onSetReceiptReadBack}
        onConfirm={p.onConfirmReceipt}
        onCancel={p.onCancelReceipt}
        confirmBusy={p.confirmBusy}
      />
    )}
    {p.showConfirmModal && (
      <ConfirmModal
        message={p.confirmMessage}
        onConfirm={p.onConfirm}
        onCancel={p.onCancelConfirm}
        confirmBusy={p.confirmBusy}
      />
    )}
    {p.showEscalateModal && p.escalateCV && (
      <EscalateModal
        cv={p.escalateCV}
        to={p.escalateTo}
        dept={p.escalateDept}
        reason={p.escalateReason}
        onSetTo={p.onSetEscalateTo}
        onSetDept={p.onSetEscalateDept}
        onSetReason={p.onSetEscalateReason}
        onConfirm={p.onConfirmEscalate}
        onCancel={p.onCancelEscalate}
        confirmBusy={p.confirmBusy}
      />
    )}
    {p.showSettings && (
      <RulesSettingsModal
        onClose={p.onCloseSettings}
        showToast={p.showToastFn}
      />
    )}
    {p.showTransferModal && p.transferCV && (
      <TransferToFollowUpModal
        cv={p.transferCV}
        onClose={p.onCloseTransfer}
        onConfirm={p.onConfirmTransfer}
      />
    )}
  </>
);

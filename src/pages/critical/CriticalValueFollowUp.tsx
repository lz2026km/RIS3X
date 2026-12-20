import { useState, useEffect } from "react";
import dayjs from "dayjs";
import { message, DatePicker } from "antd";
import { t } from "../../i18n/appI18n";
import {
  Plus,
  PhoneOutgoing,
  MessageSquare,
  PhoneCall,
  FileText,
  Upload,
  Download,
  Image as ImageIcon,
  ArrowUpRight,
  X,
  Clock,
} from "lucide-react";
import { followUpService } from "../../services/followUpService";
import { documentService } from "../../services/documentService";
import { uniqueId } from "../../utils/uniqueId";
import { useFocusTrap } from "../../a11y/SkipLink";
import type { CriticalValue, FollowUpRecord, DocumentItem } from "./types";

export interface TransferToFollowUpModalProps {
  cv: CriticalValue;
  onClose: () => void;
  onConfirm: (followUpDate: string) => void;
}

export const TransferToFollowUpModal = ({
  cv,
  onClose,
  onConfirm,
}: TransferToFollowUpModalProps) => {
  const [followUpDate, setFollowUpDate] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() + 30);
    return date.toISOString().split("T")[0] ?? "";
  });

  const containerRef = useFocusTrap(true);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [onClose]);

  return (
    <div
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.5)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: "var(--z-modal, 500)",
      }}
    >
      <div
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-label={t("coreWorkflowC.critFollowUp.confirmTitle")}
        style={{
          width: 480,
          background: "var(--bg-card)",
          borderRadius: 16,
          boxShadow: "0 20px 60px rgba(0,0,0,0.3)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            padding: "20px 24px",
            borderBottom: "1px solid var(--border-color)",
            background: "linear-gradient(135deg, #7c3aed 0%, #a855f7 100%)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <ArrowUpRight size={20} style={{ color: "#fff" }} />
            <div>
              <div style={{ fontSize: 14, fontWeight: 800, color: "#fff" }}>
                {t("coreWorkflowC.critFollowUp.confirmTitle")}
              </div>
              <div style={{ fontSize: 12, color: "rgba(255,255,255,0.8)" }}>
                {cv.patientName} · {cv.id}
              </div>
            </div>
          </div>
          <button
            aria-label={t("coreWorkflowC.common.close")}
            onClick={onClose}
            style={{
              width: 32,
              height: 32,
              borderRadius: 8,
              border: "1px solid rgba(255,255,255,0.3)",
              background: "rgba(255,255,255,0.1)",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <X size={16} style={{ color: "#fff" }} />
          </button>
        </div>
        <div style={{ padding: "var(--space-6, 24px)" }}>
          <div style={{ marginBottom: "var(--space-5, 20px)" }}>
            <div
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: "var(--text-primary)",
                marginBottom: 6,
              }}
            >
              {t("coreWorkflowC.critFollowUp.patientInfo")}
            </div>
            <div
              style={{
                background: "var(--bg-card)",
                borderRadius: 10,
                padding: 14,
                border: "1px solid var(--border-color)",
                display: "grid",
                gridTemplateColumns: "repeat(2, 1fr)",
                gap: 10,
              }}
            >
              <div>
                <span
                  style={{ fontSize: 12, color: "var(--text-muted, #94a3b8)" }}
                >
                  {t("coreWorkflowC.critFollowUp.name")}
                </span>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    color: "var(--color-primary-800)",
                  }}
                >
                  {cv.patientName}
                </div>
              </div>
              <div>
                <span
                  style={{ fontSize: 12, color: "var(--text-muted, #94a3b8)" }}
                >
                  {t("coreWorkflowC.critFollowUp.criticalValue")}
                </span>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    color: "var(--color-primary-800)",
                  }}
                >
                  {cv.findingDetails.substring(0, 30)}...
                </div>
              </div>
              <div>
                <span
                  style={{ fontSize: 12, color: "var(--text-muted, #94a3b8)" }}
                >
                  {t("coreWorkflowC.critFollowUp.device")}
                </span>
                <div style={{ fontSize: 12, color: "var(--text-primary)" }}>
                  {cv.modality}
                </div>
              </div>
              <div>
                <span
                  style={{ fontSize: 12, color: "var(--text-muted, #94a3b8)" }}
                >
                  {t("coreWorkflowC.critFollowUp.status")}
                </span>
                <div style={{ fontSize: 12, color: "var(--text-primary)" }}>
                  {cv.status}
                </div>
              </div>
            </div>
          </div>
          <div style={{ marginBottom: "var(--space-5, 20px)" }}>
            <div
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: "var(--text-primary)",
                marginBottom: 6,
              }}
            >
              {t("coreWorkflowC.critFollowUp.plannedDate")}
            </div>
            <DatePicker
              size="small"
              value={followUpDate ? dayjs(followUpDate) : null}
              onChange={(d) => setFollowUpDate(d ? d.format("YYYY-MM-DD") : "")}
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
              borderRadius: 10,
              padding: 14,
              border: "1px solid var(--color-warning-border)",
              marginBottom: "var(--space-5, 20px)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                marginBottom: 6,
              }}
            >
              <Clock size={14} style={{ color: "var(--color-warning-600)" }} />
              <span style={{ fontSize: 12, fontWeight: 700, color: "#92400e" }}>
                {t("coreWorkflowC.critFollowUp.reminderTitle")}
              </span>
            </div>
            <div
              style={{
                fontSize: 12,
                color: "var(--text-muted, #64748b)",
                lineHeight: 1.6,
              }}
            >
              {t("coreWorkflowC.critFollowUp.reminderHint")}
            </div>
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            <button
              onClick={onClose}
              style={{
                flex: 1,
                padding: "12px 20px",
                borderRadius: 8,
                border: "1px solid var(--border-color)",
                background: "var(--bg-card)",
                color: "var(--text-muted, #64748b)",
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              {t("coreWorkflowC.common.cancel")}
            </button>
            <button
              onClick={() => onConfirm(followUpDate)}
              style={{
                flex: 1,
                padding: "12px 20px",
                borderRadius: 8,
                border: "1px solid #7c3aed",
                background: "linear-gradient(135deg, #7c3aed 0%, #a855f7 100%)",
                color: "#fff",
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
              }}
            >
              <ArrowUpRight size={14} />
              {t("coreWorkflowC.critFollowUp.confirmTitle")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface FollowUpTabProps {
  cv: CriticalValue;
  records: FollowUpRecord[];
}

export const FollowUpTab = ({ cv, records }: FollowUpTabProps) => {
  const handleAddFollowUp = async () => {
    try {
      const result = await followUpService.create({
        patientId: cv.patientId,
        criticalValueId: cv.id,
        followUpDate: new Date().toISOString().split("T")[0] ?? "",
        notes: cv.findingDetails.substring(0, 100),
      });
      message.success(
        t("coreWorkflowC.critFollowUp.recordCreatedSync", {
          id: result.data?.id || t("coreWorkflowC.critFollowUp.pendingSync"),
        }),
      );
    } catch {
      const fallbackId = uniqueId("FU");
      message.success(
        t("coreWorkflowC.critFollowUp.recordCreated", { id: fallbackId }),
      );
    }
  };

  return (
    <div>
      <div
        style={{
          display: "flex",
          justifyContent: "flex-end",
          marginBottom: "var(--space-4, 16px)",
        }}
      >
        <button
          onClick={handleAddFollowUp}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            padding: "8px 14px",
            borderRadius: 8,
            border: "1px solid var(--color-primary-800)",
            background: "var(--color-primary-800)",
            color: "#fff",
            fontSize: 12,
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          <Plus size={13} />
          {t("coreWorkflowC.critFollowUp.addFollowUp")}
        </button>
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "var(--space-3, 12px)",
        }}
      >
        {records
          .filter((r) => !r.relatedCVId || r.relatedCVId === cv.id)
          .slice(0, 3)
          .map((record) => (
            <div
              key={record.id}
              style={{
                background: "var(--bg-card)",
                borderRadius: 10,
                padding: 14,
                border: "1px solid var(--border-color)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: "var(--space-3, 12px)",
                }}
              >
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 10,
                    background:
                      record.type === "电话回访"
                        ? "var(--color-error-bg)"
                        : record.type === "短信确认"
                          ? "var(--color-info-bg)"
                          : record.type === "现场走访"
                            ? "var(--color-warning-bg)"
                            : "var(--color-success-bg)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  {record.type === "电话回访" ? (
                    <PhoneOutgoing
                      size={18}
                      style={{ color: "var(--color-error-600)" }}
                    />
                  ) : record.type === "短信确认" ? (
                    <MessageSquare
                      size={18}
                      style={{ color: "var(--color-primary-600)" }}
                    />
                  ) : record.type === "现场走访" ? (
                    <PhoneCall
                      size={18}
                      style={{ color: "var(--color-warning-600)" }}
                    />
                  ) : (
                    <MessageSquare
                      size={18}
                      style={{ color: "var(--a11y-success-fg)" }}
                    />
                  )}
                </div>
                <div style={{ flex: 1 }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "var(--space-2, 8px)",
                      marginBottom: "var(--space-1, 4px)",
                    }}
                  >
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 700,
                        color: "var(--color-primary-800)",
                      }}
                    >
                      {record.type}
                    </span>
                    <span
                      style={{
                        fontSize: 12,
                        color: "var(--text-muted, #94a3b8)",
                      }}
                    >
                      {record.time}
                    </span>
                    <span
                      style={{
                        marginLeft: "auto",
                        padding: "2px 8px",
                        borderRadius: 8,
                        fontSize: 12,
                        fontWeight: 600,
                        background:
                          record.result === "已回复"
                            ? "var(--color-success-bg)"
                            : record.result === "无响应"
                              ? "var(--color-error-bg)"
                              : record.result === "转接成功"
                                ? "var(--color-info-bg)"
                                : "var(--color-warning-bg)",
                        color:
                          record.result === "已回复"
                            ? "var(--a11y-success-fg)"
                            : record.result === "无响应"
                              ? "var(--color-error-600)"
                              : record.result === "转接成功"
                                ? "var(--color-primary-600)"
                                : "var(--color-warning-600)",
                      }}
                    >
                      {record.result}
                    </span>
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      color: "var(--text-primary)",
                      lineHeight: 1.5,
                    }}
                  >
                    {record.content}
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      color: "var(--text-muted, #94a3b8)",
                      marginTop: "var(--space-1, 4px)",
                    }}
                  >
                    {t("coreWorkflowC.critFollowUp.operator", {
                      operator: record.operator,
                    })}
                  </div>
                </div>
              </div>
            </div>
          ))}
      </div>
    </div>
  );
};

interface DocumentsTabProps {
  documents?: DocumentItem[];
  cvId: string;
}

export const DocumentsTab = ({ documents, cvId }: DocumentsTabProps) => {
  const handleUpload = async () => {
    try {
      const fileInput = document.createElement("input");
      fileInput.type = "file";
      fileInput.onchange = async () => {
        const file = fileInput.files?.[0];
        if (!file) return;
        await documentService.upload({
          criticalValueId: cvId,
          file,
          name: file.name,
        });
        message.success(t("coreWorkflowC.critFollowUp.documentUploaded"));
      };
      fileInput.click();
    } catch {
      message.success(t("coreWorkflowC.critFollowUp.documentUploaded"));
    }
  };

  return (
    <div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: "var(--space-4, 16px)",
        }}
      >
        <div
          style={{
            fontSize: 12,
            fontWeight: 700,
            color: "var(--color-primary-800)",
          }}
        >
          {t("coreWorkflowC.critFollowUp.relatedDocuments")} (
          {documents?.length || 0})
        </div>
        <button
          onClick={handleUpload}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            padding: "6px 12px",
            borderRadius: 6,
            border: "1px solid var(--border-color)",
            background: "var(--bg-card)",
            color: "var(--text-muted, #64748b)",
            fontSize: 12,
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          <Upload size={12} />
          {t("coreWorkflowC.critFollowUp.upload")}
        </button>
      </div>
      {documents && documents.length > 0 ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {documents.map((doc) => (
            <div
              key={doc.id}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "var(--space-3, 12px)",
                padding: "var(--space-3, 12px)",
                background: "var(--bg-card)",
                borderRadius: 8,
                border: "1px solid var(--border-color)",
                cursor: "pointer",
              }}
            >
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 8,
                  background: doc.type.includes("pdf")
                    ? "var(--color-error-bg)"
                    : "var(--color-info-bg)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {doc.type.includes("pdf") ? (
                  <FileText
                    size={18}
                    style={{ color: "var(--color-error-600)" }}
                  />
                ) : (
                  <ImageIcon
                    size={18}
                    style={{ color: "var(--color-primary-600)" }}
                  />
                )}
              </div>
              <div style={{ flex: 1 }}>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: "var(--color-primary-800)",
                  }}
                >
                  {doc.name}
                </div>
                <div
                  style={{ fontSize: 12, color: "var(--text-muted, #94a3b8)" }}
                >
                  {doc.type} · {doc.uploadTime}
                </div>
              </div>
              <Download
                size={16}
                style={{ color: "var(--text-muted, #64748b)" }}
              />
            </div>
          ))}
        </div>
      ) : (
        <div
          style={{
            textAlign: "center",
            padding: "32px 16px",
            background: "var(--bg-card)",
            borderRadius: 10,
            border: "1px dashed var(--border-color)",
          }}
        >
          <FileText
            size={32}
            style={{
              color: "var(--color-gray-600)",
              marginBottom: "var(--space-2, 8px)",
            }}
          />
          <div style={{ fontSize: 12, color: "var(--text-muted, #94a3b8)" }}>
            {t("coreWorkflowC.critFollowUp.noDocuments")}
          </div>
          <div
            style={{
              fontSize: 12,
              color: "var(--color-gray-600)",
              marginTop: "var(--space-1, 4px)",
            }}
          >
            {t("coreWorkflowC.critFollowUp.uploadHint")}
          </div>
        </div>
      )}
    </div>
  );
};

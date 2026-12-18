import {
  X,
  CheckCircle,
  AlertTriangle,
  RefreshCw,
  Printer,
} from "lucide-react";
import { Typography } from "antd";
import { PRIMARY, GRAY, DANGER, SUCCESS, WHITE, BG } from "./reportUtils";
import { t } from "../../i18n/appI18n";

const { Title } = Typography;

export interface ReviewResultModalProps {
  show: boolean;
  reportId: string;
  result: string;
  suggestion: string;
  onClose: () => void;
}

export function ReviewResultModal({
  show,
  reportId,
  result,
  suggestion,
  onClose,
}: ReviewResultModalProps) {
  if (!show) return null;
  const isApproved = result === "已审核";
  return (
    <div
      role="presentation"
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: "rgba(0,0,0,0.5)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 1000,
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          background: WHITE,
          borderRadius: 16,
          padding: 28,
          width: 420,
          maxWidth: "90vw",
          boxShadow: "0 20px 60px rgba(0,0,0,0.3)",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "var(--space-4, 16px)",
          }}
        >
          <Title level={5} style={{ margin: 0 }}>
            {t("reportResult.reviewResult")}
          </Title>
          <button
            aria-label="关闭"
            onClick={onClose}
            style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              padding: "var(--space-1, 4px)",
            }}
          >
            <X size={20} color={GRAY} />
          </button>
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "var(--space-3, 12px)",
            marginBottom: "var(--space-4, 16px)",
          }}
        >
          <CheckCircle size={32} color={isApproved ? SUCCESS : DANGER} />
          <div>
            <div
              style={{
                fontSize: 14,
                fontWeight: 700,
                color: isApproved ? SUCCESS : DANGER,
              }}
            >
              {isApproved
                ? t("reportResult.approved")
                : t("reportResult.returned")}
            </div>
            <div style={{ fontSize: 12, color: GRAY }}>
              {t("reportResult.reportId")}: {reportId}
            </div>
          </div>
        </div>
        <div
          style={{
            background: BG,
            borderRadius: 8,
            padding: "12px 16px",
            marginBottom: "var(--space-4, 16px)",
          }}
        >
          <div
            style={{
              fontSize: 12,
              color: GRAY,
              marginBottom: "var(--space-1, 4px)",
            }}
          >
            {t("reportResult.reviewComment")}
          </div>
          <div style={{ fontSize: 12, color: "var(--text-primary, #334155)" }}>
            {suggestion}
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button
            onClick={onClose}
            style={{
              padding: "8px 24px",
              background: PRIMARY,
              color: WHITE,
              border: "none",
              borderRadius: 8,
              fontSize: 12,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            {t("common.action.close")}
          </button>
        </div>
      </div>
    </div>
  );
}

export interface BatchResultModalProps {
  show: boolean;
  title: string;
  message: string;
  type: "success" | "error";
  onClose: () => void;
}

export function BatchResultModal({
  show,
  title,
  message,
  type,
  onClose,
}: BatchResultModalProps) {
  if (!show) return null;
  return (
    <div
      role="presentation"
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: "rgba(0,0,0,0.5)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 1000,
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          background: WHITE,
          borderRadius: 16,
          padding: 28,
          width: 400,
          maxWidth: "90vw",
          boxShadow: "0 20px 60px rgba(0,0,0,0.3)",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "var(--space-4, 16px)",
          }}
        >
          <Title level={5} style={{ margin: 0 }}>
            {title}
          </Title>
          <button
            aria-label="关闭"
            onClick={onClose}
            style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              padding: "var(--space-1, 4px)",
            }}
          >
            <X size={20} color={GRAY} />
          </button>
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "var(--space-3, 12px)",
            marginBottom: "var(--space-4, 16px)",
          }}
        >
          {type === "success" ? (
            <CheckCircle size={32} color={SUCCESS} />
          ) : (
            <AlertTriangle size={32} color={DANGER} />
          )}
          <div
            style={{
              fontSize: 12,
              color: "var(--text-primary, #334155)",
              lineHeight: 1.5,
            }}
          >
            {message}
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button
            onClick={onClose}
            style={{
              padding: "8px 24px",
              background: PRIMARY,
              color: WHITE,
              border: "none",
              borderRadius: 8,
              fontSize: 12,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            {t("common.action.close")}
          </button>
        </div>
      </div>
    </div>
  );
}

export interface PrintModalProps {
  show: boolean;
  title: string;
  message: string;
  onClose: () => void;
  onPrint: () => void;
}

export function PrintModal({
  show,
  title,
  message,
  onClose,
  onPrint,
}: PrintModalProps) {
  if (!show) return null;
  return (
    <div
      role="presentation"
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: "rgba(0,0,0,0.5)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 1000,
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          background: WHITE,
          borderRadius: 16,
          padding: 28,
          width: 400,
          maxWidth: "90vw",
          boxShadow: "0 20px 60px rgba(0,0,0,0.3)",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "var(--space-4, 16px)",
          }}
        >
          <Title level={5} style={{ margin: 0 }}>
            {title}
          </Title>
          <button
            aria-label="关闭"
            onClick={onClose}
            style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              padding: "var(--space-1, 4px)",
            }}
          >
            <X size={20} color={GRAY} />
          </button>
        </div>
        <div
          style={{
            fontSize: 12,
            color: "var(--text-primary, #334155)",
            lineHeight: 1.5,
            marginBottom: "var(--space-4, 16px)",
          }}
        >
          {message}
        </div>
        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: "var(--space-2, 8px)",
          }}
        >
          <button
            onClick={onClose}
            style={{
              padding: "8px 20px",
              border: "1px solid var(--border-color, #e2e8f0)",
              background: WHITE,
              color: GRAY,
              borderRadius: 8,
              fontSize: 12,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {t("common.action.cancel")}
          </button>
          <button
            onClick={onPrint}
            style={{
              padding: "8px 20px",
              background: PRIMARY,
              color: WHITE,
              border: "none",
              borderRadius: 8,
              fontSize: 12,
              fontWeight: 600,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "var(--space-1, 4px)",
            }}
          >
            <Printer size={13} />
            {t("reportResult.print")}
          </button>
        </div>
      </div>
    </div>
  );
}

export interface BulkActionModalProps {
  show: boolean;
  action: string;
  count: number;
  loading: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export function BulkActionModal({
  show,
  action,
  count,
  loading,
  onClose,
  onConfirm,
}: BulkActionModalProps) {
  if (!show) return null;
  const isDelete = action === "delete";
  const isPublish = action === "publish";
  const isReview = action === "review";
  const isSign = action === "sign";
  const isArchive = action === "archive";
  const TITLE = isDelete
    ? t("reportResult.bulkDelete")
    : isPublish
      ? t("reportResult.bulkPublish")
      : isReview
        ? t("reportResult.bulkReview")
        : isSign
          ? t("reportResult.bulkSign")
          : isArchive
            ? t("reportResult.bulkArchive")
            : t("reportResult.bulkAction");
  const VERB = isDelete
    ? t("reportResult.verbDelete")
    : isPublish
      ? t("reportResult.verbPublish")
      : isReview
        ? t("reportResult.verbReview")
        : isSign
          ? t("reportResult.verbSign")
          : isArchive
            ? t("reportResult.verbArchive")
            : t("reportResult.verbExecute");
  return (
    <div
      role="presentation"
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: "rgba(0,0,0,0.5)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 1000,
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          background: WHITE,
          borderRadius: 16,
          padding: 28,
          width: 440,
          maxWidth: "90vw",
          boxShadow: "0 20px 60px rgba(0,0,0,0.3)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "var(--space-3, 12px)",
            marginBottom: "var(--space-4, 16px)",
          }}
        >
          {isDelete ? (
            <AlertTriangle size={28} color={DANGER} />
          ) : (
            <CheckCircle size={28} color={SUCCESS} />
          )}
          <div>
            <Title level={5} style={{ margin: 0 }}>
              {TITLE}
            </Title>
            <div style={{ fontSize: 12, color: GRAY, marginTop: 2 }}>
              {VERB} {t("reportResult.bulkCount", { count })}
            </div>
          </div>
        </div>
        {isDelete && (
          <div
            style={{
              background: "#fff5f5",
              borderRadius: 8,
              padding: "12px 16px",
              marginBottom: "var(--space-4, 16px)",
              border: "1px solid #fed7d7",
            }}
          >
            <div
              style={{
                fontSize: 12,
                color: DANGER,
                fontWeight: 600,
                marginBottom: "var(--space-1, 4px)",
              }}
            >
              {t("reportResult.dangerTitle")}
            </div>
            <div style={{ fontSize: 12, color: "#7f1d1d" }}>
              {t("reportResult.dangerDesc")}
            </div>
          </div>
        )}
        {isPublish && (
          <div
            style={{
              background: "var(--color-success-bg, #f0fdf4)",
              borderRadius: 8,
              padding: "12px 16px",
              marginBottom: "var(--space-4, 16px)",
              border: "1px solid #bbf7d0",
            }}
          >
            <div
              style={{
                fontSize: 12,
                color: SUCCESS,
                fontWeight: 600,
                marginBottom: "var(--space-1, 4px)",
              }}
            >
              {t("reportResult.confirmPublish")}
            </div>
            <div style={{ fontSize: 12, color: "#14532d" }}>
              {t("reportResult.confirmPublishDesc")}
            </div>
          </div>
        )}
        {isReview && (
          <div
            style={{
              background: "#eff6ff",
              borderRadius: 8,
              padding: "12px 16px",
              marginBottom: "var(--space-4, 16px)",
              border: "1px solid #bfdbfe",
            }}
          >
            <div
              style={{
                fontSize: 12,
                color: "var(--color-primary-700)",
                fontWeight: 600,
                marginBottom: "var(--space-1, 4px)",
              }}
            >
              {t("reportResult.confirmReview")}
            </div>
            <div style={{ fontSize: 12, color: "#1e3a8a" }}>
              {t("reportResult.confirmReviewDesc")}
            </div>
          </div>
        )}
        {isSign && (
          <div
            style={{
              background: "#f5f3ff",
              borderRadius: 8,
              padding: "12px 16px",
              marginBottom: "var(--space-4, 16px)",
              border: "1px solid #ddd6fe",
            }}
          >
            <div
              style={{
                fontSize: 12,
                color: "#6d28d9",
                fontWeight: 600,
                marginBottom: "var(--space-1, 4px)",
              }}
            >
              {t("reportResult.confirmSign")}
            </div>
            <div style={{ fontSize: 12, color: "#4c1d95" }}>
              {t("reportResult.confirmSignDesc")}
            </div>
          </div>
        )}
        {/* [G005 Wave 8] 报告冷归档: 批量归档确认 */}
        {isArchive && (
          <div
            style={{
              background: "var(--bg-primary, #f8fafc)",
              borderRadius: 8,
              padding: "12px 16px",
              marginBottom: "var(--space-4, 16px)",
              border: "1px solid var(--border-color, #cbd5e1)",
            }}
          >
            <div
              style={{
                fontSize: 12,
                color: "var(--text-secondary, #475569)",
                fontWeight: 600,
                marginBottom: "var(--space-1, 4px)",
              }}
            >
              {t("reportResult.confirmArchive")}
            </div>
            <div
              style={{ fontSize: 12, color: "var(--text-primary, #334155)" }}
            >
              {t("reportResult.confirmArchiveDesc")}
            </div>
          </div>
        )}
        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: "var(--space-2, 8px)",
          }}
        >
          <button
            onClick={onClose}
            style={{
              padding: "8px 20px",
              border: "1px solid var(--border-color, #e2e8f0)",
              background: WHITE,
              color: GRAY,
              borderRadius: 8,
              fontSize: 12,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {t("common.action.cancel")}
          </button>
          <button
            onClick={onConfirm}
            disabled={loading}
            style={{
              padding: "8px 20px",
              border: "none",
              background: isDelete ? DANGER : SUCCESS,
              color: WHITE,
              borderRadius: 8,
              fontSize: 12,
              fontWeight: 600,
              cursor: loading ? "not-allowed" : "pointer",
              display: "flex",
              alignItems: "center",
              gap: 5,
              opacity: loading ? 0.6 : 1,
            }}
          >
            {loading ? (
              <>
                <RefreshCw
                  size={13}
                  style={{ animation: "spin 1s linear infinite" }}
                />{" "}
                {t("reportResult.processing")}
              </>
            ) : (
              <>{t("reportResult.confirmVerb", { verb: VERB })}</>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

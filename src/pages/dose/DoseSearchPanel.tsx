import { t } from "../../i18n/appI18n";
import { Search } from "lucide-react";
// [v3.0.6.16-0] 原生 select 改用设计系统 AppSelectField
import { AppSelectField } from "../../components/common/AppSelectField";

interface DoseSearchPanelProps {
  view: string;
  setView: (view: string) => void;
  searchText: string;
  setSearchText: (text: string) => void;
  modalityFilter: string;
  setModalityFilter: (modality: string) => void;
  alertFilter: string;
  setAlertFilter: (alert: string) => void;
  modalities: string[];
}

export default function DoseSearchPanel({
  view,
  setView,
  searchText,
  setSearchText,
  modalityFilter,
  setModalityFilter,
  alertFilter,
  setAlertFilter,
  modalities,
}: DoseSearchPanelProps) {
  // [v3.0.6.8-31] t() 来自 appI18n (内联 dict 含 doseTrack.* 翻译)
  const tabs = [
    { key: "overview", label: t("doseTrack.tabs.overview") },
    { key: "live", label: "实时监测" },
    { key: "patient", label: t("doseTrack.tabs.patient") },
    { key: "device", label: t("doseTrack.tabs.device") },
    { key: "alert", label: t("doseTrack.tabs.alert") },
    { key: "aapm", label: t("doseTrack.tabs.aapm") },
    { key: "trend", label: t("doseTrack.tabs.trend") },
    { key: "breast", label: t("doseTrack.tabs.breast") },
    { key: "pediatric", label: t("doseTrack.tabs.pediatric") },
    { key: "dicom", label: t("doseTrack.tabs.dicom") },
    { key: "cumulative", label: t("doseTrack.tabs.cumulative") },
    { key: "drl", label: t("doseTrack.tabs.drl") },
    { key: "pediatricopt", label: t("doseTrack.tabs.pediatricopt") },
    { key: "staff", label: t("doseTrack.tabs.staff") },
    { key: "spc", label: t("doseTrack.tabs.spc") },
    // [G005 v3.0.6.11-99 Wave 10E-1] 深度分析 (剂量排行/趋势/DRL超标/类型对比)
    { key: "analytics", label: "深度分析" },
  ] as const;

  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        marginBottom: "var(--space-4, 16px)",
      }}
    >
      <div
        style={{
          display: "flex",
          gap: "var(--space-1, 4px)",
          background: "var(--bg-primary)",
          padding: "var(--space-1, 4px)",
          borderRadius: 8,
          flexWrap: "wrap",
        }}
      >
        {tabs.map((v) => (
          <button
            key={v.key}
            onClick={() => setView(v.key)}
            style={{
              padding: "6px 16px",
              borderRadius: 6,
              border: "none",
              fontSize: 12,
              fontWeight: 600,
              cursor: "pointer",
              background: view === v.key ? "var(--bg-card)" : "transparent",
              color: view === v.key ? "var(--color-primary-800)" : "#64748b",
              boxShadow: view === v.key ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
            }}
          >
            {v.label}
          </button>
        ))}
      </div>
      <div
        style={{
          display: "flex",
          gap: "var(--space-2, 8px)",
          alignItems: "center",
        }}
      >
        <div style={{ position: "relative" }}>
          <Search
            size={14}
            style={{
              position: "absolute",
              left: 10,
              top: "50%",
              transform: "translateY(-50%)",
              color: "var(--text-muted, #94a3b8)",
            }}
          />
          <input
            type="text"
            placeholder={t("doseTrack.searchPlaceholder")}
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            style={{
              padding: "6px 10px 6px 30px",
              borderRadius: 6,
              border: "1px solid var(--border-color, #e2e8f0)",
              fontSize: 12,
              width: 180,
            }}
          />
        </div>
        {view !== "alert" &&
          view !== "aapm" &&
          view !== "trend" &&
          view !== "breast" &&
          view !== "pediatric" && (
            <AppSelectField
              aria-label="设备筛选"
              value={modalityFilter}
              onChange={(v) => setModalityFilter(String(v ?? ""))}
              options={modalities.map((m) => ({ value: m, label: m }))}
              style={{
                padding: "6px 10px",
                borderRadius: 6,
                border: "1px solid var(--border-color, #e2e8f0)",
                fontSize: 12,
                color: "var(--text-primary, #334155)",
              }}
            />
          )}
        {view === "alert" && (
          <AppSelectField
            aria-label="状态筛选"
            value={alertFilter}
            onChange={(v) => setAlertFilter(String(v ?? ""))}
            options={[
              { value: "全部", label: t("doseTrack.allStatus") },
              { value: "pending", label: t("doseTrack.statusPending") },
              {
                value: "acknowledged",
                label: t("doseTrack.statusAcknowledged"),
              },
            ]}
            style={{
              padding: "6px 10px",
              borderRadius: 6,
              border: "1px solid var(--border-color, #e2e8f0)",
              fontSize: 12,
              color: "var(--text-primary, #334155)",
            }}
          />
        )}
      </div>
    </div>
  );
}

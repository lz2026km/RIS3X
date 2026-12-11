import { C, DEVICE_CATEGORIES, DEVICE_STATUSES } from "./DeviceStatusBadge";
// [v3.0.6.21-4] 二级页面 UI 文案接入 secondaryC 命名空间
import { t } from "../../i18n/appI18n";
import { AppSelectField } from "../../components/common/AppSelectField";

interface DeviceFilterProps {
  search: string;
  onSearchChange: (value: string) => void;
  filterType: string;
  onFilterTypeChange: (value: string) => void;
  filterStatus: string;
  onFilterStatusChange: (value: string) => void;
  filterMfg: string;
  onFilterMfgChange: (value: string) => void;
  manufacturers: string[];
  deviceCount: number;
}

export function DeviceFilter({
  search,
  onSearchChange,
  filterType,
  onFilterTypeChange,
  filterStatus,
  onFilterStatusChange,
  filterMfg,
  onFilterMfgChange,
  manufacturers,
  deviceCount,
}: DeviceFilterProps) {
  return (
    <div
      style={{
        background: C.white,
        borderRadius: 12,
        padding: "12px 16px",
        border: `1px solid ${C.border}`,
        marginBottom: "var(--space-4, 16px)",
        display: "flex",
        gap: 10,
        flexWrap: "wrap",
        alignItems: "center",
      }}
    >
      <div style={{ position: "relative", flex: "0 0 200px" }}>
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{
            width: 13,
            height: 13,
            position: "absolute",
            left: 10,
            top: "50%",
            transform: "translateY(-50%)",
            color: C.textLight,
          }}
        >
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.35-4.35" />
        </svg>
        <input
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={t("secondaryC.devComp.searchPlaceholder")}
          style={{
            width: "100%",
            padding: "7px 10px 7px 32px",
            borderRadius: 8,
            border: `1px solid ${C.border}`,
            fontSize: 12,
            boxSizing: "border-box",
          }}
        />
      </div>
      <div style={{ display: "flex", gap: 6 }}>
        {DEVICE_CATEGORIES.map((cat) => (
          <button
            key={cat}
            onClick={() => onFilterTypeChange(cat)}
            style={{
              padding: "5px 12px",
              borderRadius: 20,
              border: `1px solid ${filterType === cat ? C.accent : C.border}`,
              background: filterType === cat ? `${C.accent}10` : "transparent",
              color: filterType === cat ? C.accent : C.textMid,
              fontSize: 12,
              fontWeight: filterType === cat ? 700 : 500,
              cursor: "pointer",
              transition: "all 0.15s",
            }}
          >
            {cat === "全部"
              ? t("secondaryC.devComp.statusAll")
              : cat === "骨密度"
                ? t("secondaryC.devComp.boneDensity")
                : cat}
          </button>
        ))}
      </div>
      <AppSelectField
        value={filterStatus}
        onChange={(v) => onFilterStatusChange(String(v ?? ""))}
        options={DEVICE_STATUSES.map((s) => ({
          value: s,
          label:
            s === "全部"
              ? t("secondaryC.devComp.statusAll")
              : s === "空闲"
                ? t("secondaryC.devComp.statusIdle")
                : s === "使用中"
                  ? t("secondaryC.devComp.statusInUse")
                  : s === "维护中"
                    ? t("secondaryC.devComp.statusMaintenance")
                    : s === "故障"
                      ? t("secondaryC.devComp.statusFault")
                      : t("secondaryC.devComp.statusDisabled"),
        }))}
        style={{
          padding: "7px 10px",
          borderRadius: 8,
          border: `1px solid ${C.border}`,
          fontSize: 12,
          color: C.textMid,
          cursor: "pointer",
        }}
      />
      <AppSelectField
        value={filterMfg}
        onChange={(v) => onFilterMfgChange(String(v ?? ""))}
        options={manufacturers.map((m) => ({ value: m, label: m }))}
        style={{
          padding: "7px 10px",
          borderRadius: 8,
          border: `1px solid ${C.border}`,
          fontSize: 12,
          color: C.textMid,
          cursor: "pointer",
        }}
      />
      <span style={{ fontSize: 12, color: C.textLight, marginLeft: "auto" }}>
        {t("secondaryC.devComp.deviceCount", { count: deviceCount })}
      </span>
    </div>
  );
}

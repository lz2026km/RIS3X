import { useState } from "react";
import {
  ShieldAlert,
  AlertTriangle,
  X,
  ChevronRight,
  FileText,
  Activity,
  Workflow,
  Eye,
  Download,
  Heart,
  Wind,
  Siren,
  Brain,
  Bone,
  AlertOctagon,
  type LucideIcon,
} from "lucide-react";
import type { CriticalValue } from "./types";
import { PRIMARY_COLOR, PRIMARY_LIGHT } from "./types";
import { FilterBar, CriticalValueList } from "./CriticalValueList";
import { t } from "../../i18n/appI18n";

const NATIONAL_CRITICAL_ITEMS: Record<
  string,
  {
    code: string;
    name: string;
    icon: LucideIcon;
    color: string;
    description: string;
  }[]
> = {
  "CT/MR": [
    {
      code: "CV-RAD-001",
      name: "主动脉夹层",
      icon: Heart,
      color: "var(--color-error-600)",
      description: "主动脉内膜片影，真假腔形成",
    },
    {
      code: "CV-RAD-002",
      name: "肺栓塞",
      icon: Wind,
      color: "var(--color-error-600)",
      description: "肺动脉内血栓或脂肪栓塞",
    },
    {
      code: "CV-RAD-003",
      name: "张力性气胸",
      icon: Siren,
      color: "var(--color-error-600)",
      description: "患侧肺完全受压，纵隔移位",
    },
    {
      code: "CV-RAD-004",
      name: "急性脑疝",
      icon: Brain,
      color: "var(--color-error-600)",
      description: "中线偏移>5mm，脑室受压",
    },
    {
      code: "CV-RAD-005",
      name: "脑血管栓塞/梗死",
      icon: Brain,
      color: "var(--color-warning-600)",
      description: "大血管闭塞或大面积梗死",
    },
    {
      code: "CV-RAD-006",
      name: "消化道穿孔",
      icon: AlertTriangle,
      color: "var(--color-error-600)",
      description: "腹腔游离气体",
    },
    {
      code: "CV-RAD-007",
      name: "肠系膜栓塞",
      icon: AlertTriangle,
      color: "var(--color-warning-600)",
      description: "肠系膜血管栓塞伴肠管扩张",
    },
    {
      code: "CV-RAD-008",
      name: "腹部脏器急性出血",
      icon: AlertOctagon,
      color: "var(--color-error-600)",
      description: "腹腔或腹膜后血肿",
    },
  ],
  "DR/CR": [
    {
      code: "CV-RAD-009",
      name: "气胸(≥30%)",
      icon: Siren,
      color: "var(--color-error-600)",
      description: "肺压缩≥30%",
    },
    {
      code: "CV-RAD-010",
      name: "骨折急性并发症",
      icon: Bone,
      color: "var(--color-warning-600)",
      description: "长骨干骨折伴血管神经损伤",
    },
    {
      code: "CV-RAD-011",
      name: "心影增大伴心衰",
      icon: Heart,
      color: "var(--color-warning-600)",
      description: "心胸比>0.6伴肺水肿",
    },
  ],
  "DSA/介入": [
    {
      code: "CV-RAD-012",
      name: "介入术后血管急性闭塞",
      icon: AlertOctagon,
      color: "var(--color-error-600)",
      description: "支架内急性血栓形成",
    },
    {
      code: "CV-RAD-013",
      name: "对比剂严重过敏反应",
      icon: AlertTriangle,
      color: "var(--color-error-600)",
      description: "喉头水肿或过敏性休克",
    },
  ],
  超声: [
    {
      code: "CV-RAD-014",
      name: "急性心包填塞",
      icon: Heart,
      color: "var(--color-error-600)",
      description: "心包积液伴右心受压",
    },
    {
      code: "CV-RAD-015",
      name: "宫外孕破裂",
      icon: AlertOctagon,
      color: "var(--color-error-600)",
      description: "腹腔积血",
    },
  ],
};

const CATEGORY_LABELS: Record<string, string> = {
  "CT/MR": "CT/MR",
  "DR/CR": "DR/CR",
  "DSA/介入": t("cvSection.category.dsa"),
  超声: t("cvSection.category.us"),
};

const CriticalItemsDirectory = () => {
  const [expandedCategory, setExpandedCategory] = useState<string | null>(
    "CT/MR",
  );
  const [showModal, setShowModal] = useState(false);

  const categoryIcons: Record<string, LucideIcon> = {
    "CT/MR": Activity,
    "DR/CR": FileText,
    "DSA/介入": Workflow,
    超声: Activity,
  };

  return (
    <>
      <div
        style={{
          background: "var(--bg-card)",
          borderRadius: 12,
          border: "1px solid var(--border-color)",
          boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
          marginBottom: "var(--space-4, 16px)",
        }}
      >
        <div
          style={{
            padding: "14px 16px",
            borderBottom: "1px solid var(--border-color)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            background: `linear-gradient(135deg, ${PRIMARY_COLOR} 0%, ${PRIMARY_LIGHT} 100%)`,
            borderRadius: "12px 12px 0 0",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <ShieldAlert size={18} style={{ color: "#fff" }} />
            <span style={{ fontSize: 14, fontWeight: 700, color: "#fff" }}>
              {t("cvSection.catalogTitle")}
            </span>
          </div>
          <button
            onClick={() => setShowModal(true)}
            style={{
              padding: "6px 12px",
              borderRadius: 6,
              border: "1px solid rgba(255,255,255,0.3)",
              background: "rgba(255,255,255,0.15)",
              color: "#fff",
              fontSize: 12,
              fontWeight: 600,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "var(--space-1, 4px)",
            }}
          >
            <Eye size={12} />
            {t("cvSection.fullCatalog")}
          </button>
        </div>
        <div style={{ padding: "var(--space-3, 12px)" }}>
          {Object.entries(NATIONAL_CRITICAL_ITEMS).map(([category, items]) => {
            const CategoryIcon = categoryIcons[category] || AlertTriangle;
            const isExpanded = expandedCategory === category;
            return (
              <div
                key={category}
                style={{ marginBottom: "var(--space-2, 8px)" }}
              >
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() =>
                    setExpandedCategory(isExpanded ? null : category)
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setExpandedCategory(isExpanded ? null : category);
                    }
                  }}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "var(--space-2, 8px)",
                    padding: "8px 12px",
                    background: isExpanded
                      ? "var(--color-info-bg)"
                      : "var(--bg-card)",
                    borderRadius: 8,
                    cursor: "pointer",
                    border: `1px solid ${isExpanded ? "var(--color-info-border)" : "var(--border-color)"}`,
                  }}
                >
                  <CategoryIcon size={14} style={{ color: PRIMARY_COLOR }} />
                  <span
                    style={{
                      flex: 1,
                      fontSize: 12,
                      fontWeight: 700,
                      color: "var(--color-primary-800)",
                    }}
                  >
                    {CATEGORY_LABELS[category] ?? category}
                  </span>
                  <span
                    style={{
                      fontSize: 12,
                      color: "var(--text-muted, #64748b)",
                      background: "var(--border-light)",
                      padding: "2px 8px",
                      borderRadius: 10,
                    }}
                  >
                    {t("cvSection.itemCount", { count: items.length })}
                  </span>
                  <ChevronRight
                    size={14}
                    style={{
                      color: "var(--text-muted, #64748b)",
                      transform: isExpanded ? "rotate(90deg)" : "rotate(0deg)",
                      transition: "transform 0.2s",
                    }}
                  />
                </div>
                {isExpanded && (
                  <div
                    style={{
                      padding: "8px 12px",
                      display: "grid",
                      gridTemplateColumns: "repeat(2, 1fr)",
                      gap: "var(--space-2, 8px)",
                      background: "var(--bg-card)",
                      borderRadius: "0 0 8px 8px",
                      border: "1px solid var(--border-color)",
                      borderTop: "none",
                    }}
                  >
                    {items.map((item) => {
                      const ItemIcon = item.icon;
                      return (
                        <div
                          key={item.code}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "var(--space-2, 8px)",
                            padding: "6px 8px",
                            background: "var(--bg-card)",
                            borderRadius: 6,
                            border: "1px solid var(--border-light)",
                          }}
                        >
                          <div
                            style={{
                              width: 28,
                              height: 28,
                              borderRadius: 6,
                              background: item.color + "15",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                            }}
                          >
                            <ItemIcon size={14} style={{ color: item.color }} />
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div
                              style={{
                                fontSize: 12,
                                fontWeight: 700,
                                color: "var(--text-primary)",
                                whiteSpace: "nowrap",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                              }}
                            >
                              {item.name}
                            </div>
                            <div
                              style={{
                                fontSize: 12,
                                color: "var(--text-muted, #94a3b8)",
                                whiteSpace: "nowrap",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                              }}
                            >
                              {item.code}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {showModal && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowModal(false);
          }}
          role="presentation"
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
            role="dialog"
            aria-modal="true"
            aria-label={t("cvSection.modalAria")}
            style={{
              width: 700,
              maxHeight: "80vh",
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
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                background: `linear-gradient(135deg, ${PRIMARY_COLOR} 0%, ${PRIMARY_LIGHT} 100%)`,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "var(--space-3, 12px)",
                }}
              >
                <ShieldAlert size={20} style={{ color: "#fff" }} />
                <div>
                  <div style={{ fontSize: 16, fontWeight: 800, color: "#fff" }}>
                    {t("cvSection.modalTitle")}
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      color: "rgba(255,255,255,0.8)",
                      marginTop: 2,
                    }}
                  >
                    {t("cvSection.modalSubtitle", {
                      count: Object.values(NATIONAL_CRITICAL_ITEMS).flat()
                        .length,
                    })}
                  </div>
                </div>
              </div>
              <button
                aria-label={t("coreWorkflowC.common.close")}
                onClick={() => setShowModal(false)}
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 8,
                  border: "1px solid rgba(255,255,255,0.3)",
                  background: "rgba(255,255,255,0.1)",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <X size={18} style={{ color: "#fff" }} />
              </button>
            </div>
            <div
              style={{
                flex: 1,
                overflow: "auto",
                padding: "var(--space-5, 20px)",
              }}
            >
              {Object.entries(NATIONAL_CRITICAL_ITEMS).map(
                ([category, items]) => {
                  const CategoryIcon = categoryIcons[category] || AlertTriangle;
                  return (
                    <div
                      key={category}
                      style={{ marginBottom: "var(--space-5, 20px)" }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "var(--space-2, 8px)",
                          marginBottom: "var(--space-3, 12px)",
                          paddingBottom: "var(--space-2, 8px)",
                          borderBottom: "2px solid " + PRIMARY_COLOR,
                        }}
                      >
                        <CategoryIcon
                          size={16}
                          style={{ color: PRIMARY_COLOR }}
                        />
                        <span
                          style={{
                            fontSize: 14,
                            fontWeight: 700,
                            color: PRIMARY_COLOR,
                          }}
                        >
                          {CATEGORY_LABELS[category] ?? category}
                        </span>
                        <span
                          style={{
                            fontSize: 12,
                            color: "#fff",
                            background: PRIMARY_COLOR,
                            padding: "2px 8px",
                            borderRadius: 10,
                          }}
                        >
                          {t("cvSection.itemCount", { count: items.length })}
                        </span>
                      </div>
                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: "var(--space-2, 8px)",
                        }}
                      >
                        {items.map((item) => {
                          const ItemIcon = item.icon;
                          return (
                            <div
                              key={item.code}
                              style={{
                                display: "flex",
                                alignItems: "flex-start",
                                gap: "var(--space-3, 12px)",
                                padding: "var(--space-3, 12px)",
                                background: "var(--bg-card)",
                                borderRadius: 8,
                                border: "1px solid var(--border-color)",
                              }}
                            >
                              <div
                                style={{
                                  width: 36,
                                  height: 36,
                                  borderRadius: 8,
                                  background: item.color + "15",
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  flexShrink: 0,
                                }}
                              >
                                <ItemIcon
                                  size={18}
                                  style={{ color: item.color }}
                                />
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
                                    {item.name}
                                  </span>
                                  <span
                                    style={{
                                      fontSize: 12,
                                      color: "#fff",
                                      background: item.color,
                                      padding: "1px 6px",
                                      borderRadius: 4,
                                    }}
                                  >
                                    {item.code}
                                  </span>
                                </div>
                                <div
                                  style={{
                                    fontSize: 12,
                                    color: "var(--text-muted, #64748b)",
                                    lineHeight: 1.5,
                                  }}
                                >
                                  {item.description}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                },
              )}
            </div>
            <div
              style={{
                padding: "16px 24px",
                borderTop: "1px solid var(--border-color)",
                display: "flex",
                justifyContent: "center",
                gap: "var(--space-3, 12px)",
              }}
            >
              <button
                onClick={() => setShowModal(false)}
                style={{
                  padding: "10px 24px",
                  borderRadius: 8,
                  border: "1px solid var(--border-color)",
                  background: "var(--bg-card)",
                  color: "var(--text-muted, #64748b)",
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {t("cvSection.close")}
              </button>
              <button
                onClick={() => {
                  const blob = new Blob(
                    [JSON.stringify(NATIONAL_CRITICAL_ITEMS, null, 2)],
                    { type: "application/json" },
                  );
                  const url = URL.createObjectURL(blob);
                  const link = document.createElement("a");
                  link.href = url;
                  link.download =
                    t("coreWorkflowC.critListSection.catalogDownload") +
                    ".json";
                  link.click();
                  URL.revokeObjectURL(url);
                }}
                style={{
                  padding: "10px 24px",
                  borderRadius: 8,
                  border: "1px solid " + PRIMARY_COLOR,
                  background: PRIMARY_COLOR,
                  color: "#fff",
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <Download size={14} />
                {t("cvSection.exportCatalog")}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export interface CriticalValueListSectionProps {
  search: string;
  setSearch: (v: string) => void;
  statusFilter: string;
  setStatusFilter: (v: string) => void;
  modalityFilter: string;
  setModalityFilter: (v: string) => void;
  severityFilter: string;
  setSeverityFilter: (v: string) => void;
  timeRangeFilter: string;
  setTimeRangeFilter: (v: string) => void;
  dateRange: string;
  setDateRange: (v: string) => void;
  onBatchNotify: () => void;
  onBatchProcess: () => void;
  selectedCount: number;
  onOpenSettings: () => void;
  onExportRegister?: () => void;
  exportingRegister?: boolean;
  filtered: CriticalValue[];
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  onToggleSelectAll: () => void;
  onProcess: (cv: CriticalValue) => void;
  onViewDetail: (cv: CriticalValue) => void;
  onContactClinical: (cv: CriticalValue) => void;
  onVoiceCall: (cv: CriticalValue) => void;
  onClinicalReceipt: (cv: CriticalValue) => void;
  onAcknowledge: (cv: CriticalValue) => void;
  onTransferToFollowUp: (cv: CriticalValue) => void;
  onEscalate: (cv: CriticalValue) => void;
  onCloseLoop: (cv: CriticalValue) => void;
  onResolving: (cv: CriticalValue) => void;
  onCancel: (cv: CriticalValue) => void;
  onDelete: (cv: CriticalValue) => void;
  onGo5Step: (cv: CriticalValue) => void;
  actionBusy?: boolean;
  criticalValues: CriticalValue[];
}

export const CriticalValueListSection = (
  props: CriticalValueListSectionProps,
) => {
  const {
    filtered,
    selectedIds,
    onToggleSelect,
    onToggleSelectAll,
    onProcess,
    onViewDetail,
    onContactClinical,
    onVoiceCall,
    onClinicalReceipt,
    onAcknowledge,
    onTransferToFollowUp,
    onEscalate,
    onCloseLoop,
    onResolving,
    onCancel,
    onDelete,
    onGo5Step,
    actionBusy = false,
    criticalValues,
    ...filterProps
  } = props;

  return (
    <div
      style={{
        display: "flex",
        gap: "var(--space-4, 16px)",
        alignItems: "flex-start",
        flex: 1,
        minWidth: 0,
      }}
    >
      <div style={{ width: 280, flexShrink: 0 }}>
        <CriticalItemsDirectory />
      </div>
      <div
        style={{
          flex: 1,
          minWidth: 0,
          display: "flex",
          flexDirection: "column",
          gap: "var(--space-4, 16px)",
        }}
      >
        <FilterBar {...filterProps} />
        <CriticalValueList
          filtered={filtered}
          selectedIds={selectedIds}
          onToggleSelect={onToggleSelect}
          onToggleSelectAll={onToggleSelectAll}
          onProcess={onProcess}
          onViewDetail={onViewDetail}
          onContactClinical={onContactClinical}
          onVoiceCall={onVoiceCall}
          onClinicalReceipt={onClinicalReceipt}
          onAcknowledge={onAcknowledge}
          onTransferToFollowUp={onTransferToFollowUp}
          onEscalate={onEscalate}
          onCloseLoop={onCloseLoop}
          onResolving={onResolving}
          onCancel={onCancel}
          onDelete={onDelete}
          onGo5Step={onGo5Step}
          actionBusy={actionBusy}
          criticalValues={criticalValues}
        />
      </div>
    </div>
  );
};

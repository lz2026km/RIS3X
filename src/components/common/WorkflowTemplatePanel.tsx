/**
 * [v3.0.6.11-104 Wave 3D] 检查流程模板面板 (EXAM_WORKFLOW_TEMPLATES)
 * 供登记/预约/技师工作台复用: 登记核对、妊娠询问、摆位/扫描、质控等流程指引。
 */
import { useMemo, useState, type CSSProperties } from "react";
import { ListChecks, AlertTriangle, Timer } from "lucide-react";
import { EXAM_WORKFLOW_TEMPLATES } from "../../data/workflowTemplates";
import { t } from "../../i18n/appI18n";
// [v3.0.6.16-0] 原生 select 改用设计系统 AppSelectField
import { AppSelectField } from "./AppSelectField";

export interface WorkflowTemplatePanelProps {
  /** 过滤模态 (CT/MR/超声/MG/PET-CT 等), 缺省显示全部 */
  modality?: string;
  /** 紧凑模式 (仅步骤, 隐藏质控/错误) */
  compact?: boolean;
  style?: CSSProperties;
}

const panel: CSSProperties = {
  background: "var(--bg-card)",
  border: "1px solid var(--border-color)",
  borderRadius: 12,
  padding: "var(--space-4, 16px)",
};

export default function WorkflowTemplatePanel({
  modality,
  compact,
  style,
}: WorkflowTemplatePanelProps) {
  const list = useMemo(() => {
    if (!modality) return EXAM_WORKFLOW_TEMPLATES;
    const hit = EXAM_WORKFLOW_TEMPLATES.filter(
      (w) => w.modality === modality || w.modality.includes(modality),
    );
    return hit.length > 0 ? hit : EXAM_WORKFLOW_TEMPLATES;
  }, [modality]);
  const [selected, setSelected] = useState(0);
  const current = list[Math.min(selected, list.length - 1)];
  if (!current) return null;

  return (
    <div style={{ ...panel, ...style }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "var(--space-2, 8px)",
          marginBottom: 10,
        }}
      >
        <ListChecks size={16} color="var(--color-primary-800)" />
        <span
          style={{
            fontSize: 14,
            fontWeight: 600,
            color: "var(--text-primary)",
          }}
        >
          {t("w3d.workflow.title")}
        </span>
        <span
          style={{
            marginLeft: "auto",
            fontSize: 12,
            color: "#94a3b8",
            display: "flex",
            alignItems: "center",
            gap: "var(--space-1, 4px)",
          }}
        >
          <Timer size={12} />
          {t("w3d.workflow.estimated", { min: current.estimatedTotalMin })}
        </span>
      </div>

      <AppSelectField
        aria-label={t("w3d.workflow.title")}
        value={String(selected)}
        onChange={(v) => setSelected(Number(v))}
        options={list.map((w, i) => ({
          value: String(i),
          label: `${w.code} · ${w.name} (${w.modality})`,
        }))}
        style={{
          width: "100%",
          padding: "7px 10px",
          borderRadius: 6,
          border: "1px solid var(--border-color)",
          background: "var(--bg-primary)",
          color: "var(--text-primary)",
          fontSize: 12,
          marginBottom: "var(--space-3, 12px)",
        }}
      />

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "var(--space-2, 8px)",
        }}
      >
        {current.phases.map((phase) => (
          <div
            key={phase.name}
            style={{
              background: "var(--bg-primary)",
              borderRadius: 8,
              padding: 10,
            }}
          >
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
                  fontSize: 12,
                  fontWeight: 600,
                  color: "var(--color-primary-800)",
                }}
              >
                {phase.name}
              </span>
              <span style={{ fontSize: 11, color: "#94a3b8" }}>
                {phase.responsible} · {phase.durationMin}min
              </span>
            </div>
            <ul
              style={{
                margin: 0,
                paddingLeft: 18,
                display: "flex",
                flexDirection: "column",
                gap: 2,
              }}
            >
              {phase.steps.map((s, i) => (
                <li
                  key={i}
                  style={{ fontSize: 12, color: "var(--text-secondary)" }}
                >
                  {s}
                </li>
              ))}
            </ul>
            {phase.checkpoints && phase.checkpoints.length > 0 && (
              <div
                style={{
                  marginTop: 6,
                  display: "flex",
                  flexWrap: "wrap",
                  gap: "var(--space-1, 4px)",
                }}
              >
                {phase.checkpoints.map((c, i) => (
                  <span
                    key={i}
                    style={{
                      fontSize: 11,
                      padding: "1px 6px",
                      borderRadius: 8,
                      background: "rgba(30,64,175,0.1)",
                      color: "var(--color-primary-800)",
                    }}
                  >
                    {t("w3d.workflow.checkpoints")}: {c}
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {!compact && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 10,
            marginTop: "var(--space-3, 12px)",
          }}
        >
          <div>
            <div
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: "var(--color-success-600)",
                marginBottom: "var(--space-1, 4px)",
              }}
            >
              {t("w3d.workflow.qualityChecks")}
            </div>
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {current.qualityChecks.map((q, i) => (
                <li
                  key={i}
                  style={{ fontSize: 12, color: "var(--text-secondary)" }}
                >
                  {q}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <div
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: "var(--color-error-600)",
                marginBottom: "var(--space-1, 4px)",
                display: "flex",
                alignItems: "center",
                gap: "var(--space-1, 4px)",
              }}
            >
              <AlertTriangle size={12} />
              {t("w3d.workflow.commonErrors")}
            </div>
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {current.commonErrors.map((q, i) => (
                <li
                  key={i}
                  style={{ fontSize: 12, color: "var(--text-secondary)" }}
                >
                  {q}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}

import { useNavigate } from "react-router-dom";
import { Plus, CheckCircle2 } from "lucide-react";
import { Button, Typography } from "antd";
import { PermissionGate } from "../../components/common/PermissionGate";
import { toEnState } from "../../components/report/statusMeta";
import { PRIMARY, WHITE } from "./reportUtils";
import { t } from "../../i18n/appI18n";
import type { RadiologyReport } from "../../types";

export interface ReportPageHeaderProps {
  selectedIds: Set<string>;
  allReports: RadiologyReport[];
  setReviewReport: (r: RadiologyReport | null) => void;
  showToast: (msg: string, type: "success" | "error" | "info") => void;
}

export default function ReportPageHeader({
  selectedIds,
  allReports,
  setReviewReport,
  showToast,
}: ReportPageHeaderProps) {
  const navigate = useNavigate();

  // [阶段 4C] 新建报告不再用假患者 (新患者/CT/胸部) 直接建单:
  //   跳转工作列表, 由真实检查 (患者+检查项目) 生成报告。
  const handleCreateReport = () => {
    showToast(t("reportHeader.pickExamHint"), "info");
    navigate("/worklist");
  };

  const handleBatchReview = () => {
    if (selectedIds.size > 0) {
      const sel = allReports.find(
        (r) =>
          selectedIds.has(r.id) &&
          ["SUBMITTED", "INITIAL_REVIEW"].includes(toEnState(r.status)),
      );
      if (sel) setReviewReport(sel);
      else showToast(t("reportHeader.selectReviewable"), "error");
    } else {
      showToast(t("reportHeader.selectFirst"), "error");
    }
  };

  return (
    <div
      className="no-print"
      style={{
        background: PRIMARY,
        padding: "20px 28px",
        marginBottom: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
      }}
    >
      <div>
        <Typography.Title
          level={4}
          style={{ margin: "0 0 3px", color: "#fff" }}
        >
          放射报告管理
        </Typography.Title>
        <p style={{ fontSize: 12, color: "rgba(255,255,255,0.7)", margin: 0 }}>
          报告书写 · 审核发布 · 危急值通知 · 历史追溯
        </p>
      </div>
      <div style={{ display: "flex", gap: 10 }}>
        <PermissionGate permission="report.approve">
          <Button
            onClick={handleBatchReview}
            icon={<CheckCircle2 size={14} />}
            style={{
              borderRadius: 8,
              border: "1px solid rgba(255,255,255,0.3)",
              background: "rgba(255,255,255,0.1)",
              color: WHITE,
              fontSize: 12,
              fontWeight: 600,
            }}
          >
            批量审核
          </Button>
        </PermissionGate>
        <Button
          onClick={handleCreateReport}
          icon={<Plus size={14} />}
          style={{
            borderRadius: 8,
            border: "none",
            background: "rgba(255,255,255,0.15)",
            color: WHITE,
            fontSize: 12,
            fontWeight: 600,
          }}
        >
          新建报告
        </Button>
      </div>
    </div>
  );
}

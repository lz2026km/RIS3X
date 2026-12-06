// [v3.0.6.19-4b] 双签 Modal 包装 (报告流程条使用)
import { Modal } from "antd";
import { t } from "@i18n/appI18n";
import CosignApproveForm from "./CosignApproveForm";

export interface CosignApproveModalProps {
  open: boolean;
  reportId: string | null;
  onCancel: () => void;
  onDone?: (approved: boolean) => void;
}

export default function CosignApproveModal({
  open,
  reportId,
  onCancel,
  onDone,
}: CosignApproveModalProps) {
  return (
    <Modal
      title={t("reportIntegrity.cosign.title")}
      open={open}
      onCancel={onCancel}
      footer={null}
      destroyOnHidden
      width={520}
    >
      {reportId ? (
        <CosignApproveForm
          reportId={reportId}
          onDone={(approved) => {
            onDone?.(approved);
            onCancel();
          }}
        />
      ) : null}
    </Modal>
  );
}

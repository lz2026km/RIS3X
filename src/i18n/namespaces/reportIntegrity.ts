// [v3.0.6.19-4b] 报告完整性前端对齐: 双签/签名状态/必填校验/职称门禁/发布与分发真实化
// 由 appI18n.ts 通过 import.meta.glob 自动合并。
export default {
  zh: {
    "reportIntegrity.cosign.title": "双签确认",
    "reportIntegrity.cosign.waiting": "等待双签",
    "reportIntegrity.cosign.author": "报告人",
    "reportIntegrity.cosign.cosigner": "双签医师",
    "reportIntegrity.cosign.cosignerPlaceholder": "请选择双签医师",
    "reportIntegrity.cosign.note": "双签备注",
    "reportIntegrity.cosign.notePlaceholder": "填写双签意见（驳回时必填）",
    "reportIntegrity.cosign.approve": "提交双签",
    "reportIntegrity.cosign.reject": "双签驳回",
    "reportIntegrity.cosign.submitting": "提交中...",
    "reportIntegrity.cosign.success": "双签完成，报告已进入已审核",
    "reportIntegrity.cosign.rejected": "双签已驳回",
    "reportIntegrity.cosign.failed": "双签失败",
    "reportIntegrity.cosign.selectRequired": "请选择双签医师",
    "reportIntegrity.cosign.selfForbidden": "双签人不得为报告人",
    "reportIntegrity.cosign.identityMismatch":
      "当前登录用户不是所选双签医师，请由该医师本人登录后完成双签",
    "reportIntegrity.cosign.noCosigner": "未获取到可双签的医师",
    "reportIntegrity.cosign.loadFailed": "双签信息加载失败",
    "reportIntegrity.cosign.rejectReasonRequired": "驳回必须填写原因",
    "reportIntegrity.sig.title": "签名状态",
    "reportIntegrity.sig.signed": "已签",
    "reportIntegrity.sig.unsigned": "未签名",
    "reportIntegrity.sig.superseded": "已作废",
    "reportIntegrity.sig.revoked": "已撤销",
    "reportIntegrity.sig.pendingResign": "待重签",
    "reportIntegrity.sig.signer": "签名人",
    "reportIntegrity.sig.signedAt": "签名时间",
    "reportIntegrity.sig.cosign": "双签",
    "reportIntegrity.sig.cosignDone": "已双签",
    "reportIntegrity.sig.cosignPending": "待双签",
    "reportIntegrity.sig.cosignNone": "未双签",
    "reportIntegrity.sig.cosigner": "双签人",
    "reportIntegrity.sig.cosignedAt": "双签时间",
    "reportIntegrity.sig.loadFailed": "签名状态加载失败",
    "reportIntegrity.fields.title": "必填字段校验未通过",
    "reportIntegrity.fields.fixHint": "请补全以下字段后再提交/签发",
    "reportIntegrity.fields.validateFailed": "字段校验请求失败",
    "reportIntegrity.gate.technician": "技师不能签发报告，请由医师完成",
    "reportIntegrity.gate.resident": "住院医师不能终审/签发，需上级医师终审",
    "reportIntegrity.gate.selfReview": "报告人不得审核或双签自己的报告",
    "reportIntegrity.gate.cosignRequired":
      "危急或需双签的报告，必须先完成双签才能审核/签发",
    "reportIntegrity.gate.signatureRequired": "报告发布前必须完成有效电子签名",
    "reportIntegrity.gate.reportLocked":
      "报告已发布/已签发，内容锁定；如需修改请进入修订流程并重新签名",
    "reportIntegrity.publish.alreadyPublished":
      "已发布报告请走修订流程（修订 → 重新签名 → 再发布）",
    "reportIntegrity.publish.failed": "补发失败",
    "reportIntegrity.publish.success": "补发成功，已刷新报告状态",
    "reportIntegrity.delivery.sourceApi": "后端分发记录",
    "reportIntegrity.delivery.sourceSeed": "演示数据",
    "reportIntegrity.delivery.empty": "暂无分发记录",
    "reportIntegrity.delivery.resendSuccess": "已重新入队分发",
    "reportIntegrity.delivery.resendFailed": "重发失败",
    "reportIntegrity.delivery.batchResult":
      "批量推送完成：成功 {{ok}} 条，失败 {{fail}} 条",
    "reportIntegrity.delivery.batchFailed": "批量推送失败",
    "reportIntegrity.revision.notifyTarget": "通知对象",
    "reportIntegrity.revision.noPatient": "报告缺少患者 ID，无法通知患者",
    "reportIntegrity.revision.notifySuccess": "已通知患者",
    "reportIntegrity.revision.notifyFailed": "患者通知失败",
  },
  en: {
    "reportIntegrity.cosign.title": "Co-sign confirmation",
    "reportIntegrity.cosign.waiting": "Waiting for co-sign",
    "reportIntegrity.cosign.author": "Report author",
    "reportIntegrity.cosign.cosigner": "Co-signing physician",
    "reportIntegrity.cosign.cosignerPlaceholder":
      "Select a co-signing physician",
    "reportIntegrity.cosign.note": "Co-sign note",
    "reportIntegrity.cosign.notePlaceholder":
      "Enter co-sign opinion (required when rejecting)",
    "reportIntegrity.cosign.approve": "Submit co-sign",
    "reportIntegrity.cosign.reject": "Reject co-sign",
    "reportIntegrity.cosign.submitting": "Submitting...",
    "reportIntegrity.cosign.success":
      "Co-sign completed. Report moved to reviewed.",
    "reportIntegrity.cosign.rejected": "Co-sign rejected",
    "reportIntegrity.cosign.failed": "Co-sign failed",
    "reportIntegrity.cosign.selectRequired":
      "Please select a co-signing physician",
    "reportIntegrity.cosign.selfForbidden":
      "The co-signer must not be the report author",
    "reportIntegrity.cosign.identityMismatch":
      "The selected physician is not the logged-in user. The co-sign must be performed in that physician's own session.",
    "reportIntegrity.cosign.noCosigner":
      "No eligible co-signing physician found",
    "reportIntegrity.cosign.loadFailed": "Failed to load co-sign info",
    "reportIntegrity.cosign.rejectReasonRequired":
      "A reason is required to reject",
    "reportIntegrity.sig.title": "Signature status",
    "reportIntegrity.sig.signed": "Signed",
    "reportIntegrity.sig.unsigned": "Unsigned",
    "reportIntegrity.sig.superseded": "Superseded",
    "reportIntegrity.sig.revoked": "Revoked",
    "reportIntegrity.sig.pendingResign": "Re-sign required",
    "reportIntegrity.sig.signer": "Signer",
    "reportIntegrity.sig.signedAt": "Signed at",
    "reportIntegrity.sig.cosign": "Co-sign",
    "reportIntegrity.sig.cosignDone": "Co-signed",
    "reportIntegrity.sig.cosignPending": "Co-sign pending",
    "reportIntegrity.sig.cosignNone": "Not co-signed",
    "reportIntegrity.sig.cosigner": "Co-signer",
    "reportIntegrity.sig.cosignedAt": "Co-signed at",
    "reportIntegrity.sig.loadFailed": "Failed to load signature status",
    "reportIntegrity.fields.title": "Required field validation failed",
    "reportIntegrity.fields.fixHint":
      "Please complete the following fields before submitting/signing",
    "reportIntegrity.fields.validateFailed": "Field validation request failed",
    "reportIntegrity.gate.technician":
      "Technicians cannot sign reports. A physician must complete signing.",
    "reportIntegrity.gate.resident":
      "Residents cannot perform final review/signing. A supervising physician must do it.",
    "reportIntegrity.gate.selfReview":
      "The report author cannot review or co-sign their own report",
    "reportIntegrity.gate.cosignRequired":
      "Critical or dual-sign reports must complete co-sign before review/signing",
    "reportIntegrity.gate.signatureRequired":
      "A valid electronic signature is required before publishing",
    "reportIntegrity.gate.reportLocked":
      "The report is published/signed and locked. To edit, enter the amendment flow and re-sign.",
    "reportIntegrity.publish.alreadyPublished":
      "This report is already published. Use the amendment flow (amend → re-sign → publish).",
    "reportIntegrity.publish.failed": "Re-publish failed",
    "reportIntegrity.publish.success":
      "Re-publish succeeded. Report state refreshed.",
    "reportIntegrity.delivery.sourceApi": "Backend delivery records",
    "reportIntegrity.delivery.sourceSeed": "Demo data",
    "reportIntegrity.delivery.empty": "No delivery records",
    "reportIntegrity.delivery.resendSuccess": "Delivery re-queued",
    "reportIntegrity.delivery.resendFailed": "Resend failed",
    "reportIntegrity.delivery.batchResult":
      "Batch delivery finished: {{ok}} succeeded, {{fail}} failed",
    "reportIntegrity.delivery.batchFailed": "Batch delivery failed",
    "reportIntegrity.revision.notifyTarget": "Notify target",
    "reportIntegrity.revision.noPatient":
      "Report has no patient ID; cannot notify the patient",
    "reportIntegrity.revision.notifySuccess": "Patient notified",
    "reportIntegrity.revision.notifyFailed": "Patient notification failed",
  },
};

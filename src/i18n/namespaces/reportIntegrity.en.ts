// [v3.0.6.27-1] 由 reportIntegrity.ts 拆分: en 命名空间字典, 仅在切换 en-US 时懒加载。
export default {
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

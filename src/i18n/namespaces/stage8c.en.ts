// [v3.0.6.27-1] 由 stage8c.ts 拆分: en 命名空间字典, 仅在切换 en-US 时懒加载。
export default {
  en: {
    "stage8c.export.download": "Download",
    "stage8c.export.downloadStarted": "Downloading {{filename}}",
    "stage8c.export.downloadFailed": "Download failed",

    "stage8c.aiQc.confirmHint":
      "Confirm the QC result (pass/reject) and add a note",
    "stage8c.aiQc.confirmFailed": "Failed to confirm QC result",
    "stage8c.aiQc.confirmSuccess": "QC result confirmed",
    "stage8c.aiQc.submit": "Submit",
    "stage8c.aiQc.cancel": "Cancel",
    "stage8c.aiQc.conclusion": "QC conclusion",
    "stage8c.aiQc.pass": "Pass",
    "stage8c.aiQc.reject": "Reject",
    "stage8c.aiQc.note": "Note",
    "stage8c.aiQc.notePlaceholder":
      "Optional: reason for rejection or extra remarks",
    "stage8c.aiQc.target": "QC target",

    "stage8c.deviceFault.updateFailed": "Failed to update fault status",
    "stage8c.deviceFault.updateSuccess": "Fault status updated",
    "stage8c.deviceFault.assign": "Assign",
    "stage8c.deviceFault.assignPlaceholder": "Select engineer",
    "stage8c.deviceFault.resolve": "Finish Repair",

    "stage8c.consent.noGateway": "No send gateway configured",
    "stage8c.consent.noRecipient": "No recipient (e.g. patient phone number)",
    "stage8c.consent.selectConsent": "Select a consent record",
    "stage8c.consent.sendFailed": "Send failed",
    "stage8c.consent.sendSuccess": "Sent to {{patient}}",
    "stage8c.consent.consentRecord": "Consent record",
    "stage8c.consent.channel": "Channel",
    "stage8c.consent.status": "Status",
    "stage8c.consent.reason": "Reason",
    "stage8c.consent.recipient": "Recipient",
    "stage8c.consent.noConsentRecord":
      "No consent record available - create one first",

    "stage8c.voice.insertSuccess":
      "Transcript inserted into report {{reportId}} ({{mode}})",
    "stage8c.voice.insertFailed": "Failed to insert into report",
    "stage8c.voice.insertAgain": "Insert Again",
    "stage8c.voice.mode": "Insert mode",
    "stage8c.voice.modeAppend": "Append",
    "stage8c.voice.modeReplace": "Replace",

    "stage8c.dental.shareExpires": "Valid until {{time}}",
    "stage8c.dental.shareFailed": "Failed to create share link",
    "stage8c.dental.joinFailed": "Failed to join consultation",
    "stage8c.dental.followUpNeedPatient":
      "Treatment record has no patient ID - cannot create follow-up",
    "stage8c.dental.followUpFailed": "Failed to create follow-up plan",
    "stage8c.dental.actionFailed": "Treatment action failed",

    "stage8c.alliance.loadFailed": "Failed to load referrals",
    "stage8c.alliance.patientRequired":
      "Patient name and patient ID are required",
    "stage8c.alliance.createFailed": "Failed to create referral",
    "stage8c.alliance.createSuccess": "Referral created",
    "stage8c.alliance.actionFailed": "Failed to update referral",
    "stage8c.alliance.acceptSuccess": "Referral accepted",
    "stage8c.alliance.completeSuccess": "Referral completed",
    "stage8c.alliance.cancelSuccess": "Referral cancelled",
    "stage8c.alliance.demoBadge": "Demo data",
    "stage8c.alliance.createTitle": "New Alliance Referral",
    "stage8c.alliance.cancel": "Cancel",
    "stage8c.alliance.patientId": "Patient ID",
    "stage8c.alliance.patientNamePlaceholder": "Patient name",
    "stage8c.alliance.selectMember": "Select member institution",
    "stage8c.alliance.modality": "Modality",
    "stage8c.alliance.examItem": "Exam item",
    "stage8c.alliance.examItemPlaceholder": "e.g. Chest HRCT",
    "stage8c.alliance.reasonPlaceholder":
      "Referral reason / clinical diagnosis",

    "stage8c.template.shareFailed": "Failed to share template",
    "stage8c.template.sharing": "Sharing...",
  },
};

// [v3.0.6.27-1] 由 w9cPages.ts 拆分: en 命名空间字典, 仅在切换 en-US 时懒加载。
export default {
  en: {
    // ---- RegionalReportPage / CriticalValuePage ----
    "w9c.regional.settingsSaved":
      "Settings saved (institution: {{institution}})",
    "w9c.regional.notFilled": "Not provided",
    "w9c.regional.avgResponse18": "18 min",
    "w9c.regional.avgResponse15": "15 min",
    "w9c.critical.transferredFollowUp":
      "Critical value {{id}} transferred to follow-up, planned date: {{date}}",
    "w9c.critical.transferFollowUpSuccess":
      "Transferred to follow-up successfully! Follow-up No.: {{id}}, planned date: {{date}}",
    "w9c.critical.confirmBatchNotify":
      "Send notifications to {{count}} critical value(s) in batch?",
    "w9c.critical.confirmBatchProcess":
      "Mark {{count}} critical value(s) as processed in batch?",
    "w9c.critical.batchNotifySuccess":
      "Successfully sent {{count}} notification(s)",
    "w9c.critical.batchProcessSuccess":
      "Successfully marked {{count}} record(s) as processed",
    "w9c.critical.confirmBatchAck":
      "Acknowledge {{count}} critical value(s) in batch?",
    "w9c.critical.confirmBatchResolve":
      "Process {{count}} critical value(s) in batch?",

    // ---- ReportRevisionsPage ----
    "w9c.reportRev.notifyTitle": "Report updated (revised)",
    "w9c.reportRev.notifyContent":
      "A revised version of {{patient}}'s report {{reportId}} has been published ({{version}} · {{action}}). Please log in to the patient portal to view it.",
    "w9c.reportRev.notifySentTo": "Notification sent to {{name}}",
    "w9c.reportRev.withdrawConfirm":
      'After withdrawal, report {{reportId}} will be set to "Withdrawn (WITHDRAWN)" and hidden from the patient portal. Continue?',
    "w9c.reportRev.withdrawReason":
      "Manually withdrawn from the report revision page",
    "w9c.reportRev.withdrawSuccess":
      "Report {{reportId}} withdrawn (WITHDRAWN)",
    "w9c.reportRev.addendumSuccess":
      "Report {{reportId}} set to AMENDING; addendum note recorded",
    "w9c.reportRev.finalPreviewTitle":
      "Final preview · {{reportId}} {{version}} ({{action}})",
    "w9c.reportRev.createAddendumTitle":
      "Create Revision/Addendum · {{reportId}}",
    "w9c.reportRev.createAddendumBody":
      "Set report {{reportId}} to AMENDING; it must be re-signed and published after revision. Currently {{count}} version(s).",

    // ---- ReportReviewPage ----
    "w9c.reportReview.unknownPatient": "Unknown patient",
    "w9c.reportReview.defaultBodyPart": "Chest",
    "w9c.reportReview.defaultDoctorName": "Reporting physician",
    "w9c.reportReview.defaultDoctorTitle": "Physician",
    "w9c.reportReview.minutesAgo": "{{count}} min ago",
    "w9c.reportReview.hoursAgo": "{{count}} h ago",
    "w9c.reportReview.daysAgo": "{{count}} d ago",
    "w9c.reportReview.overdueH": "Overdue {{hours}}h",
    "w9c.reportReview.hoursWithin": "within {{hours}}h",
    "w9c.reportReview.hoursAfter": "in {{hours}}h",
    "w9c.reportReview.approvedWithStage": "Approved ({{stage}})",
    "w9c.reportReview.criticalNotifyTitle": "Post-review detection: {{hits}}",
    "w9c.reportReview.criticalNotifyDesc":
      "Report {{reportId}} matched critical-value keywords after review: {{hits}}",
    "w9c.reportReview.fullPreviewTitle":
      "Full-screen report preview · {{patient}} {{bodyPart}}",
    "w9c.reportReview.submitLabel": "Submit {{stage}} ({{name}})",

    // ---- ReportPage ----
    "w9c.reportPage.presetLoaded": 'Filter preset "{{name}}" loaded',
    "w9c.reportPage.presetSaved": 'Current filter saved as "{{name}}"',
    "w9c.reportPage.presetDeleted": 'Preset "{{name}}" deleted',
    "w9c.reportPage.exportQueued": "Queued on backend ({{count}})...",
    "w9c.reportPage.exportInProgress":
      "Exporting... {{done}} succeeded / {{failed}} failed",
    "w9c.reportPage.exportComplete":
      "Export complete: {{done}} succeeded{{failSuffix}}",
    "w9c.reportPage.exportFailSuffix": ", {{failed}} failed",
    "w9c.reportPage.exportReport": "Export Report",
    "w9c.reportPage.exportPdf": "Export PDF",
    "w9c.reportPage.bulkExport": "Bulk Export",
    "w9c.reportPage.reviseStarted": "Report {{id}} entered the revision flow",
    "w9c.reportPage.reviseFailed": "Revision failed: {{msg}}",
    "w9c.reportPage.unknownError": "Unknown error",
    "w9c.reportPage.republishSuccess": "Report {{id}} republished successfully",
    "w9c.reportPage.republishFailed": "Republish failed: {{msg}}",
    "w9c.reportPage.approvalReason":
      "Report export approval request: {{id}} ({{patient}} · {{exam}})",
    "w9c.reportPage.approvalFailed": "Approval request failed: {{msg}}",
    "w9c.reportPage.criticalTransferred":
      "Report {{id}} transferred to the critical value flow",
    "w9c.reportPage.criticalTransferFailed": "Transfer failed: {{msg}}",
    "w9c.reportPage.deleteReason": "User {{name}} deleted the report",
    "w9c.reportPage.deleteSuccess": "Report {{id}} deleted",
    "w9c.reportPage.deleteFailed": "Delete failed: {{msg}}",
    "w9c.reportPage.lesionCreated":
      "Extracted and created {{count}} lesion tracking record(s) from the report",
    "w9c.reportPage.offlineTitle": "Offline Report",
    "w9c.reportPage.offlineHeading": "Imaging Examination Report",
    "w9c.reportPage.offlinePatientMeta":
      "Patient: {{patient}} · {{modality}} {{bodyPart}} · Report No.: {{reportId}} · Accession No.: {{accession}}",
    "w9c.reportPage.offlineSavedAt": "Offline save time: {{time}}",
    "w9c.reportPage.offlineFindings": "Findings",
    "w9c.reportPage.offlineDiagnosis": "Diagnosis",
    "w9c.reportPage.offlineImpression": "Impression",
    "w9c.reportPage.offlineDisclaimer":
      "Electronic reports have the same legal effect as paper reports.",
    "w9c.reportPage.offlineSaved": "Report {{id}} saved to the offline package",
    "w9c.reportPage.specialSupplementStarted": "entered the supplement flow",
    "w9c.reportPage.specialRectifyStarted": "entered rectification",
    "w9c.reportPage.specialRedistributeStarted":
      "cross-site redistribution initiated",
    "w9c.reportPage.specialEscalated": "escalated",
    "w9c.reportPage.specialActionDone": "Report {{id}} {{result}}",
    "w9c.reportPage.actionFailed": "{{action}} failed: {{msg}}",
    "w9c.reportPage.networkError": "Network error",
    "w9c.reportPage.actionSupplement": "Supplement Report",
    "w9c.reportPage.actionRectify": "Rectification",
    "w9c.reportPage.actionRedistribute": "Cross-site Redistribution",
    "w9c.reportPage.actionEscalate": "Escalate",
    "w9c.reportPage.weekTotalSub": "{{count}} this week",
    "w9c.reportPage.pendingShareSub": "{{pct}}% of total",
    "w9c.reportPage.criticalPositiveSub": "{{count}} positive",
    "w9c.reportPage.positiveRateSub": "Positive rate {{pct}}%",
    "w9c.reportPage.presetTagTooltip":
      'Load preset "{{name}}" (click to load, close to delete)',
    "w9c.reportPage.bulkPublishComplete":
      "Bulk publish complete: {{done}} succeeded{{failSuffix}}",
    "w9c.reportPage.bulkDeleteReason": "Bulk delete",
    "w9c.reportPage.bulkDeleteComplete":
      "Bulk delete complete: {{done}} succeeded{{failSuffix}}",
    "w9c.reportPage.bulkSubmitComplete":
      "Bulk submit for review complete: {{done}} succeeded{{failSuffix}}",
    "w9c.reportPage.bulkReviewComplete":
      "Bulk review complete: {{done}} succeeded{{failSuffix}}",
    "w9c.reportPage.bulkSignComplete":
      "Bulk sign complete: {{done}} succeeded{{failSuffix}}",
    "w9c.reportPage.bulkArchiveComplete":
      "Bulk archive complete: {{done}} succeeded{{failSuffix}}",
    "w9c.reportPage.actionSuccessGeneric": "{{action}} succeeded",
    "w9c.reportPage.actionNamePublish": "Publish",
    "w9c.reportPage.actionNameDelete": "Delete",
    "w9c.reportPage.currentUser": "Current User",

    // ---- PatientPage ----
    "w9c.patient.typeOutpatient": "Outpatient",
    "w9c.patient.typeInpatient": "Inpatient",
    "w9c.patient.typePhysical": "Physical Exam",
    "w9c.patient.typeEmergency": "Emergency",
    "w9c.patient.genderMale": "Male",
    "w9c.patient.genderFemale": "Female",
    "w9c.patient.examTimesLabel": "{{count}}×",
  },
};

// [v3.0.6.27-1] 由 w6Workflow.ts 拆分: en 命名空间字典, 仅在切换 en-US 时懒加载。
export default {
  en: {
    // Pre-exam Time-Out modal
    "w6Workflow.timeout.title": "Pre-exam Time-Out",
    "w6Workflow.timeout.subtitle":
      "Verify identity / body part / allergy / pregnancy / isolation / consent before starting",
    "w6Workflow.timeout.patient": "Patient",
    "w6Workflow.timeout.exam": "Exam",
    "w6Workflow.timeout.loading": "Loading checklist...",
    "w6Workflow.timeout.loadFailed": "Failed to load the checklist",
    "w6Workflow.timeout.confirmAll": "Please check all required items",
    "w6Workflow.timeout.submit": "Confirm & Start",
    "w6Workflow.timeout.cancel": "Cancel",
    "w6Workflow.timeout.success": "Pre-exam Time-Out completed",
    "w6Workflow.timeout.failed": "Failed to submit the Time-Out",
    "w6Workflow.timeout.required": "Required",
    "w6Workflow.timeout.optional": "Optional",
    "w6Workflow.timeout.requiredHint":
      "Pre-exam Time-Out is incomplete; complete it before starting",
    "w6Workflow.timeout.identity": "Patient dual identity",
    "w6Workflow.timeout.bodyPart": "Body part",
    "w6Workflow.timeout.allergy": "Allergy history",
    "w6Workflow.timeout.pregnancy": "Pregnancy status",
    "w6Workflow.timeout.isolation": "Isolation",
    "w6Workflow.timeout.consent": "Informed consent",
    "w6Workflow.timeout.protocol": "Scan protocol",
    "w6Workflow.timeout.implant": "Metal implant",
    "w6Workflow.timeout.egfr": "Renal function (eGFR)",
    "w6Workflow.timeout.implantNone": "No known metal implant",
    "w6Workflow.timeout.egfrMissing":
      "eGFR missing; manual verification required",
    "w6Workflow.timeout.notCollected": "Not collected",
    "w6Workflow.timeout.noAllergy": "No known allergy",
    "w6Workflow.timeout.preg_unknown": "Unknown",
    "w6Workflow.timeout.preg_negative": "Negative",
    "w6Workflow.timeout.preg_positive": "Positive",
    "w6Workflow.timeout.preg_not_applicable": "N/A",
    "w6Workflow.timeout.isolationYes": "Isolation required",
    "w6Workflow.timeout.isolationNo": "Routine",
    "w6Workflow.timeout.consent_signed": "Signed",
    "w6Workflow.timeout.consent_pending": "Pending",
    "w6Workflow.timeout.consent_not_required": "Not required",
    "w6Workflow.timeout.passed": "Passed",
    "w6Workflow.timeout.notPassed": "Not passed",
    "w6Workflow.timeout.remaining": "{{count}} item(s) still failing",
    "w6Workflow.timeout.blockedTitle": "Time-Out blocked; cannot start",
    "w6Workflow.timeout.blockedHint": "Blocked items: {{items}}",
    "w6Workflow.timeout.fixHint": "Suggested action",
    "w6Workflow.timeout.statusPending": "Verification required",
    "w6Workflow.timeout.statusVerified": "Verified",
    "w6Workflow.timeout.entry": "Start verification",
    "w6Workflow.timeout.recheck": "Re-verify",
    "w6Workflow.timeout.verifiedBy": "Verified by",
    "w6Workflow.timeout.verifiedAt": "Verified at",
    "w6Workflow.timeout.pendingHint":
      "Complete the pre-exam Time-Out before starting",
    "w6Workflow.timeout.fix.identity":
      "Check the patient name against the dual identifier",
    "w6Workflow.timeout.fix.bodyPart":
      "Check the body part against the requisition",
    "w6Workflow.timeout.fix.allergy":
      "Review the allergy history and take precautions if needed",
    "w6Workflow.timeout.fix.pregnancy":
      "Confirm pregnancy status and apply shielding",
    "w6Workflow.timeout.fix.isolation":
      "Confirm isolation requirements and prepare protection",
    "w6Workflow.timeout.fix.consent":
      "Sign the informed consent at registration first",
    "w6Workflow.timeout.fix.protocol":
      "Check the contrast protocol and agent plan",
    "w6Workflow.timeout.fix.implant": "Evaluate the MR implant",
    "w6Workflow.timeout.fix.egfr": "Record the eGFR first",
    // [v3.0.6.23-P0-2] two-person verification / witness
    "w6Workflow.timeout.currentIdentity": "Signed-in identity",
    "w6Workflow.timeout.primaryVerifier": "Primary verifier",
    "w6Workflow.timeout.primaryVerifiedAt": "Primary verified at",
    "w6Workflow.timeout.cosignTitle": "Waiting for second verifier",
    "w6Workflow.timeout.cosignHint":
      "The primary verifier has submitted. Log in as the second verifier and confirm; the exam cannot start until both have signed.",
    "w6Workflow.timeout.cosignConfirm": "Confirm verification",
    "w6Workflow.timeout.cosignNote": "Second verifier note (optional)",
    "w6Workflow.timeout.cosignBy": "Second verifier",
    "w6Workflow.timeout.cosignAt": "Second verified at",
    "w6Workflow.timeout.cosignNoteLabel": "Second verifier note",
    "w6Workflow.timeout.cosignDone": "Two-person verification complete",
    "w6Workflow.timeout.cosignSameUser":
      "The second verifier must differ from the primary verifier",
    "w6Workflow.timeout.cosignFailed": "Second verifier confirmation failed",
    "w6Workflow.timeout.cosignWaitingStart":
      "Second verifier has not confirmed; the exam cannot start yet",
    "w6Workflow.timeout.singlePersonTitle": "Single-person emergency exception",
    "w6Workflow.timeout.singlePersonHint":
      "ADMIN/DIRECTOR only; a reason is required and will be audited.",
    "w6Workflow.timeout.singlePersonReason": "Exception reason",
    "w6Workflow.timeout.singlePersonConfirm": "Record exception & continue",
    "w6Workflow.timeout.singlePersonDone":
      "Single-person emergency exception recorded",
    "w6Workflow.timeout.singlePersonFailed":
      "Failed to record the single-person exception",
    "w6Workflow.timeout.singlePersonBy": "Exception approved by",
    "w6Workflow.timeout.singlePersonAt": "Exception at",

    // Retake approval
    "w6Workflow.retake.requested":
      "Retake request submitted; awaiting approval before retake",
    "w6Workflow.retake.approved": "Retake approved; you may proceed",

    // Archived reports list (read-only)
    "w6Workflow.archive.title": "Archived Reports",
    "w6Workflow.archive.nav": "Report Archive",
    "w6Workflow.archive.subtitle":
      "Cold-archived reports (read-only) — GET /reports?state=ARCHIVED",
    "w6Workflow.archive.refresh": "Refresh",
    "w6Workflow.archive.query": "Search",
    "w6Workflow.archive.searchPlaceholder":
      "Search report ID / patient / accession",
    "w6Workflow.archive.loadFailed": "Failed to load archived reports",
    "w6Workflow.archive.empty": "No archived reports",
    "w6Workflow.archive.total": "Total",
    "w6Workflow.archive.items": "items",
    "w6Workflow.archive.colReportId": "Report ID",
    "w6Workflow.archive.colPatient": "Patient",
    "w6Workflow.archive.colModality": "Modality",
    "w6Workflow.archive.colBodyPart": "Body part",
    "w6Workflow.archive.colState": "State",
    "w6Workflow.archive.colArchivedAt": "Archived at",
    "w6Workflow.archive.stateArchived": "Archived",
  },
};

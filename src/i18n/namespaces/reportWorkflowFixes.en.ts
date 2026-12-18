// [v3.0.6.27-1] 由 reportWorkflowFixes.ts 拆分: en 命名空间字典, 仅在切换 en-US 时懒加载。
export default {
  en: {
    "reviewCenter.openImages": "View Images",
    "reviewCenter.reportLoadFailed": "Failed to load report content",
    "reviewCenter.emptySection": "(section not written)",
    "reviewCenter.conclusionLabel": "Recommendations: ",
    "reviewCenter.loginRequired":
      "No signed-in user found. Please sign in first.",
    "signAmend.signWithCert": "Sign report with certificate {{cert}}",
    "signAmend.hashComputedHint":
      "The report hash is computed from the report body (SHA-256); simulated hashes are no longer used",
    "signAmend.signSuccess": "Signed successfully: {{hash}}",
    "signAmend.signFailed": "Signing failed",
    "signAmend.reportIdRequired": "Report ID is required",
    "signAmend.certRequired": "Certificate is required",
    "signAmend.reportLoadFailed": "Failed to load report",
    "signAmend.timestampIssued": "Timestamp issued: {{ts}}",
    "signAmend.timestampFailed": "Failed to issue timestamp",
    "reportWf.cosignerRequired": "Please select the co-signing doctor",
    "reportWf.cosignerIdentityMismatch":
      "The co-signing doctor must match the signed-in user (the backend verifies against the login identity)",
    "reportWf.cosignerPlaceholder": "Select co-signing doctor (real users)",
    "reportWf.currentLoginUser": "Signed-in user",
    "reportWf.cosignMustBeSelf":
      "Not the signed-in user; the backend will reject co-signing",
    "reportKanban.empty": "No reports",
    "reportHeader.pickExamHint":
      "Select a patient and exam in the worklist to create a report",
    "reportHeader.selectReviewable":
      "Select a report that is pending review first",
    "reportHeader.selectFirst": "Select a report in the list first",
    "reportPage.reviewPassedInitial": "Initial review passed",
    "reportPage.reviewPassedFinal": "Final review passed",
    "reportPage.cosignRequiredHint":
      "This report requires co-signing. Complete the second signature in the co-sign queue before signing.",
    "reportPage.reviewPasswordDisabled":
      "Signature password is not collected at review",
    "reportPage.reviewPasswordNote":
      "Review only records the review opinion and decision; the electronic signature is completed via MFA at signing. No password is verified here.",
    "reportPage.printFailed":
      "Print failed: the browser blocked the print window",
    "reportPage.printHospital": "Hospital Name",
    "reportPage.printSubtitle": "Radiology Examination Report",
    "reportPage.printTitle": "Imaging Diagnosis Report",
    "reportPage.print.patient": "Patient",
    "reportPage.print.reportId": "Report No.",
    "reportPage.print.exam": "Exam",
    "reportPage.print.examItem": "Exam Item",
    "reportPage.print.reportDoctor": "Reporting Doctor",
    "reportPage.print.createdAt": "Report Time",
    "reportPage.print.findings": "Findings",
    "reportPage.print.impression": "Impression",
    "reportPage.print.recommendations": "Recommendations",
    "reportPage.print.empty": "(not written)",
    "reportPage.print.printedAt": "Printed at",
    "reportPage.print.disclaimer":
      "For clinical reference only; interpret together with clinical data.",
    "reportRev.recallReasonRequired": "Please enter a recall reason",
    "reportRev.recallTitle": "Recall report {{reportId}}",
    "reportRev.recallOk": "Confirm recall",
    "reportRev.recallIrreversible":
      "Recalling notifies clinicians and starts the correction flow; it cannot be silently undone.",
    "reportRev.recallReasonPlaceholder":
      "Enter the recall reason (required; sent with the HL7 ORU(C) notice)",
    "reportRev.recallDoneTitle": "Report recalled",
    "reportRev.recallDoneContent": "Open the correction/re-sign flow now?",
    "reportRev.goCorrect": "Correct now",
    "reportRev.later": "Later",
    "reportRev.viewChain": "Revision chain",
    "reportRev.correctResign": "Correct / re-sign",
    "reportRev.recallReport": "Recall report",
    "reportRev.recalling": "Recalling...",
    "reportDist.pollingStatus": "Polling downstream task status...",
    "reportDist.pollTimeout":
      "Status polling timed out. Check the task list later for delivery results.",
    "reportDist.channelConfigReadOnly":
      "The backend exposes no channel-config save endpoint; channel configuration is read-only.",
    "reportReviewPage.assignNotSupported":
      "The backend exposes no review-assignment endpoint; assignment is unavailable.",
    "reportPage.batchSignDisabled":
      "Batch signing is disabled: each report must be signed individually through MFA.",
    "reviewCenter.commentsSessionOnly": "This session",
    "reviewCenter.commentsSessionOnlyHint":
      "Review comments are not persisted to the backend yet; they live only in this session.",
    "reportWrite.applyConfirmTitle": 'Apply "{{label}}"',
    "reportWrite.applyConfirmHint":
      "The whole document will change. Overwrite it or append to the current content; a snapshot is kept before overwriting so you can undo.",
    "reportWrite.aiDraftMarkerNote":
      "AI-generated content is prefixed with [AI draft]. Verify each section before accepting.",
    "reportWrite.appendToReport": "Append",
    "reportWrite.overwriteReport": "Overwrite all",
    "reportWrite.appliedOverwrite": "Report content overwritten",
    "reportWrite.appliedAppend": "Appended to report",
    "reportWrite.applyUndone":
      "Undone; restored the content before the overwrite",
    "reportWrite.undoApply": "Undo overwrite",
    "reportWrite.undoApplyHint":
      "Restore the content from before the last whole-text overwrite",
    "reportWrite.aiDraftMarker": "AI draft",
    "reportWrite.noVersions": "No content version snapshots yet",
    "reportWrite.openRevisionsPage": "Open revisions page",
    "reportWrite.versionCount": "{{count}} content versions",
  },
};

// [v3.0.6.27-1] 由 w9aPages.ts 拆分: en 命名空间字典, 仅在切换 en-US 时懒加载。
export default {
  en: {
    "w9a.dictionary.itemDeleted": 'Dictionary item "{{name}}" deleted',
    "w9a.dictionary.deleteFailedPrefix": "Delete failed: ",
    "w9a.dictionary.saveFailedPrefix": "Save failed: ",
    "w9a.dictionary.conceptApplied":
      "Concept {{display}} ({{code}}) applied to dictionary",
    "w9a.dictionary.applyFailedPrefix": "Apply failed: ",
    "w9a.dictionary.versionSubmittedReview":
      "Version {{version}} submitted for review",
    "w9a.dictionary.submitReviewFailedPrefix": "Submit for review failed: ",
    "w9a.dictionary.versionApprovedPublished":
      "Version {{version}} approved and published",
    "w9a.dictionary.publishFailedPrefix": "Approve & publish failed: ",
    "w9a.dictionary.rollbackFailedPrefix": "Rollback failed: ",
    "w9a.dictionary.fileReadFailed": "File read failed: ",
    "w9a.dictionary.importSkipMissing":
      "Skipped: missing category/code/name ({{code}})",
    "w9a.dictionary.importFailed": "Import failed",
    "w9a.dictionary.termDeactivateSuggested":
      'Suggested deactivating term "{{name}}"',
    "w9a.dictionary.operationFailedPrefix": "Operation failed: ",
    "w9a.examPage.batchSuccess":
      "Batch operation succeeded for {{count}} item(s)",
    "w9a.examPage.batchPartial": "Succeeded {{ok}}, failed {{fail}}",
    "w9a.examPage.batchAllFailed":
      "Batch operation failed for {{fail}} item(s)",
    "w9a.examPage.batchAssignSuccess": "Assigned device to {{count}} item(s)",
    "w9a.examPage.examCreated": "Exam created: {{id}}",
    "w9a.examPage.examDeleted": "Exam deleted: {{no}}",
    "w9a.examPage.avgMinutesTip": "{{modality}}: average {{min}} min",
    "w9a.examPage.dayCountTip": "{{day}}: {{count}} cases",
    "w9a.examPage.batchAssignTitle": "Assign Device ({{count}} item(s))",
    "w9a.examPage.qcRejectedRating": "Exam returned by QC (rating {{rating}})",
    "w9a.examPage.imageReadyRating": "Exam images ready (rating {{rating}})",
    "w9a.examPage.mergeSuccess":
      "Merge succeeded: {{moved}} report(s) moved to target exam, {{sources}} source(s) merged",
    "w9a.examPage.mergeRetained":
      " ({{count}} source exam(s) retained due to linked data)",
    "w9a.examPage.splitSuccess":
      "Split succeeded: {{count}} new exam(s) created",
    "w9a.examPage.deleteConfirmDesc": 'Delete exam "{{no}}"?',
    "w9a.examPage.modalityCountTip": "{{modality}}: {{count}} cases",
    "w9a.examPage.imagesSuffix": " · {{count}} images",
    "w9a.examPage.batchExportFile": "exam_batch_export_{{date}}.csv",
    "w9a.examPage.examListFile": "exam_list_{{date}}.csv",
    "w9a.statsPage.maintenance": "Maintenance",
    "w9a.statsPage.currencyWan": "¥{{value}}×10⁴",
    "w9a.statsPage.scoreSuffix": "{{score}} pts",
    "w9a.statsPage.daysSuffix": "{{count}} day(s)",
    "w9a.statsPage.yearsSuffix": "{{count}} yr",
    "w9a.statsPage.examsSuffix": "{{count}} exam(s) total",
    "w9a.statsPage.overtimeRate": "Overtime rate {{rate}}%",
    "w9a.statsPage.profitMargin": "Profit margin {{rate}}%",
    "w9a.statsPage.initialReviewTooltip": "Initial review {{pct}}",
    "w9a.statsPage.finalReviewTooltip": "Final review {{pct}}",
    "w9a.statsPage.cosignTooltip": "Co-sign {{pct}}",
    "w9a.statsPage.deviceFallback": "Device {{index}}",
    "w9a.statsPage.bucketFallback": "Bin {{index}}",
    "w9a.homePage.userFallback": "User",
    "w9a.homePage.listSuffix": "{{title}} list",
    "w9a.homePage.valueFallback": "V",
    "w9a.homePage.unitReports": " copies",
    "w9a.homePage.unitPoints": " pts",
    "w9a.homePage.unitMinutes": " min",
    "w9a.homePage.demoData": "Demo data",
    "w9a.clinicalData.diagnosisDoctor": "Diagnosing physician: {{doctor}}",
    "w9a.clinicalData.resultRef": "Result: {{value}} (Reference: {{ref}})",
    "w9a.clinicalData.vitalSigns": "Vital Signs",
    "w9a.clinicalData.weight": "Weight: {{weight}}kg",
    "w9a.clinicalData.unknown": "Unknown",
    "w9a.reportWrite.basedOnDraft":
      "Based on current draft · top {{count}} by relevance",
    "w9a.reportWrite.similarCaseTitle":
      "Similar case {{id}} (similarity {{sim}}%)",
    "w9a.reportWrite.printTitle": "Radiology Diagnostic Report",
    "w9a.reportWrite.printTime": "Printed at: {{time}}",
    "w9a.reportWrite.layout": "Layout: {{name}}",
    "w9a.reportWrite.footerDisclaimer":
      "Radiology Dept · This report is for clinical reference only",
    "w9a.reportWrite.watermark": "Watermark: {{label}}",
    "w9a.reportWrite.sourceExam": "Source exam {{info}}",
    "w9a.reportWrite.figureCaption": "Fig. {{no}}: {{label}}",
    "w9a.reportWrite.importedMeasurements":
      "Imported {{count}} measurement(s) from the image viewer",
    "w9a.reportWrite.thMeasureType": "Measurement Type",
    "w9a.reportWrite.thLocation": "Location",
    "w9a.reportWrite.thDescription": "Description",
    "w9a.reportWrite.thValue": "Value",
    "w9a.reportWrite.thUnit": "Unit",
    "w9a.reportWrite.insertedMeasurement":
      "Inserted measurement: {{type}} {{value}}{{unit}}",
    "w9a.reportWrite.savedTip": "Saved",
    "w9a.reportWrite.aiFindingLine":
      "**AI Findings**: {{label}} {{detail}} (confidence {{confidence}}%)",
    "w9a.reportWrite.insertedAiFindings": "Inserted {{count}} AI finding(s)",
    "w9a.reportWrite.autoInsertedFromViewer":
      "{{label}} was auto-inserted into the report body (from viewer)",
    "w9a.reportWrite.autoSavedAt": "Auto-saved at {{time}}",
    "w9a.reportWrite.varFillPrefix": "Auto variable fill: ",
    "w9a.reportWrite.varFilled": "filled {{keys}}",
    "w9a.reportWrite.varUnresolvedSuffix":
      " has no context value; left as-is for manual edit",
    "w9a.reportWrite.appliedTemplate": 'Applied template "{{name}}" to editor',
    "w9a.reportWrite.insertedTemplate":
      'Inserted template "{{name}}" at cursor',
    "w9a.reportWrite.copiedPrev":
      "Copied findings/impression from previous case ({{modality}} · {{date}}) to editor",
    "w9a.reportWrite.lockedMessage":
      "Report status is {{status}}; content is locked and view-only (use the revision flow to modify)",
    "w9a.reportWrite.rejectedMessage": "Report was rejected ({{status}})",
    "w9a.reportWrite.rejectedReason": ", rejection reason: {{reason}}",
    "w9a.reportWrite.staleDraft":
      "This draft has not been updated for {{hours}} hour(s); please finish and submit promptly (Ctrl+Enter)",
    "w9a.reportWrite.currentExamImages":
      "Current exam images ({{modality}} · {{bodyPart}}{{examId}})",
    "w9a.reportWrite.draftsCount": "{{count}} draft(s)",
    "w9a.reportWrite.someChecksFailed":
      "Some checks failed ({{passed}}/{{total}})",
    "w9a.reportWrite.templateAppliedToReport":
      'Template "{{name}}" {{modeText}} to report ({{modeKey}})',
    "w9a.reportWrite.copyPrevTitle":
      "Copy Previous — {{id}} ({{modality}} {{bodyPart}})",
    "w9a.reportWrite.findingsSection": "Findings",
    "w9a.reportWrite.impressionSection": "Impression",
    "w9a.reportWrite.anchorPlaceholder":
      '[Image anchor {{label}}] thumbnail pending; take a screenshot in the image viewer and upload via "Insert Image"',
    "w9a.insuranceAudit.currencyWan": "¥{{value}}×10⁴",
    "w9a.insuranceAudit.pageAria": "Page {{page}}",
    "w9a.cancerScreen.exportFileName": "cancer_screening_report_{{date}}.csv",
    "w9a.cancerScreen.dimAge": "Age",
    "w9a.cancerScreen.dimGender": "Gender",
    "w9a.cancerScreen.dimSmoking": "Smoking History",
    "w9a.cancerScreen.dimFamily": "Family Tumor History",
    "w9a.cancerScreen.dimExposure": "Occupational Exposure",
    "w9a.cancerScreen.dimSymptoms": "Respiratory Symptoms",
    "w9a.cancerScreen.dimHistory": "Prior Lung Disease",
    "w9a.cancerScreen.dimRegion": "Regional Risk",
  },
};

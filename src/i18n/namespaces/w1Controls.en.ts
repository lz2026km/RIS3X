// [v3.0.6.27-1] 由 w1Controls.ts 拆分: en 命名空间字典, 仅在切换 en-US 时懒加载。
export default {
  en: {
    // ── 1. Eye EMR create ──
    "w1Controls.emr.title": "New Ophthalmology EMR",
    "w1Controls.emr.patientName": "Patient Name",
    "w1Controls.emr.patientNamePlaceholder": "Enter patient name",
    "w1Controls.emr.patientId": "Patient ID",
    "w1Controls.emr.patientIdPlaceholder": "e.g. P100006 (optional)",
    "w1Controls.emr.chiefComplaint": "Chief Complaint",
    "w1Controls.emr.chiefComplaintPlaceholder":
      "e.g. blurred vision OD for 3 days",
    "w1Controls.emr.diagnosis": "Provisional Diagnosis",
    "w1Controls.emr.diagnosisPlaceholder": "e.g. senile cataract (OD)",
    "w1Controls.emr.plan": "Treatment Plan",
    "w1Controls.emr.planPlaceholder":
      "e.g. complete pre-op workup, elective surgery",
    "w1Controls.emr.doctor": "Doctor",
    "w1Controls.emr.cancel": "Cancel",
    "w1Controls.emr.create": "Create EMR",
    "w1Controls.emr.creating": "Creating...",
    "w1Controls.emr.required": "Patient name is required",
    "w1Controls.emr.created": "EMR created: {{id}}",
    "w1Controls.emr.failed": "Failed to create EMR, please retry",

    // ── 2. IHE XDS-I retrieve ──
    "w1Controls.regional.retrieveTitle": "Document Retrieve (XDS-I Retrieve)",
    "w1Controls.regional.retrieving": "Retrieving document...",
    "w1Controls.regional.retrieved": "Document retrieved: {{title}}",
    "w1Controls.regional.retrieveFailed":
      "Document retrieve failed, please retry",
    "w1Controls.regional.close": "Close",
    "w1Controls.regional.download": "Download",
    "w1Controls.regional.downloaded": "Document downloaded: {{name}}",
    "w1Controls.regional.institution": "Source Institution",
    "w1Controls.regional.reportDate": "Report Date",
    "w1Controls.regional.size": "Size",
    "w1Controls.regional.content": "Document Content",
    "w1Controls.regional.patient": "Patient",
    "w1Controls.regional.studyUid": "Study UID",

    // ── 3. Cine play ──
    "w1Controls.imageAnchor.play": "Play cine",
    "w1Controls.imageAnchor.pause": "Pause cine",
    "w1Controls.imageAnchor.playing": "Playing",
    "w1Controls.imageAnchor.paused": "Paused",
    "w1Controls.imageAnchor.playTip": "Play / pause cine frame sequence",

    // ── 4. Structured signature ──
    "w1Controls.structured.signTitle": "Report Electronic Signature",
    "w1Controls.structured.signerLabel": "Signer",
    "w1Controls.structured.signerPlaceholder": "Enter signer name",
    "w1Controls.structured.algorithm": "Algorithm",
    "w1Controls.structured.algorithmSha": "SHA-256",
    "w1Controls.structured.algorithmSm3": "SM3 (GM)",
    "w1Controls.structured.reasonLabel": "Reason (optional)",
    "w1Controls.structured.reasonPlaceholder":
      "e.g. chief physician final sign",
    "w1Controls.structured.cancel": "Cancel",
    "w1Controls.structured.confirm": "Confirm Sign",
    "w1Controls.structured.signing": "Signing...",
    "w1Controls.structured.signerRequired": "Signer name is required",
    "w1Controls.structured.signSuccess":
      "Report signed electronically ({{algorithm}})",
    "w1Controls.structured.signFailed": "Sign failed, please retry",
    "w1Controls.structured.signedBy": "Signed by: {{name}}",
    "w1Controls.structured.signFieldLabel": "Signature",

    // ── 5. Self-service voucher ──
    "w1Controls.selfService.voucherSuccess": "Voucher generated: {{code}}",
    "w1Controls.selfService.voucherFailed":
      "Voucher generation failed, please retry",
    "w1Controls.selfService.voucherBooth": "Pickup Booth",
    "w1Controls.selfService.voucherType": "Voucher Type",

    // ── 6. Department finance live data ──
    "w1Controls.deptFinance.apiSource":
      "Source: /finance/revenue-analysis + /finance/cost-accounting (live API)",
    "w1Controls.deptFinance.revenueProfit": "Revenue & Profit (API)",
    "w1Controls.deptFinance.costByItem": "Cost Breakdown (API)",
    "w1Controls.deptFinance.periodLabel": "Period",
    "w1Controls.deptFinance.labor": "Labor Cost",
    "w1Controls.deptFinance.equipment": "Equipment Depreciation",
    "w1Controls.deptFinance.material": "Materials",
    "w1Controls.deptFinance.maintenance": "Maintenance",
    "w1Controls.deptFinance.other": "Other",
    "w1Controls.deptFinance.costTotal": "Total Cost",
    "w1Controls.deptFinance.revenue": "Revenue",
    "w1Controls.deptFinance.cost": "Cost",
    "w1Controls.deptFinance.profit": "Profit",
    "w1Controls.deptFinance.noApiData": "No API data",

    // ── 7. Device faults / lifecycle ──
    "w1Controls.device.faultsTitle": "Device Fault Records (API)",
    "w1Controls.device.faultsEmpty": "No fault records",
    "w1Controls.device.lifecycleTitle": "Equipment Lifecycle (API)",
    "w1Controls.device.lifecycleEmpty": "No lifecycle data",
    "w1Controls.device.colDevice": "Device",
    "w1Controls.device.colFaultType": "Fault Type",
    "w1Controls.device.colSeverity": "Severity",
    "w1Controls.device.colStatus": "Status",
    "w1Controls.device.colOccurredAt": "Occurred At",
    "w1Controls.device.colModel": "Model",
    "w1Controls.device.colInstallDate": "Install Date",
    "w1Controls.device.colWarranty": "Warranty Until",
    "w1Controls.device.colStage": "Lifecycle Stage",
    "w1Controls.device.colDepartment": "Department",

    // ── 8. Patient finance payments/invoices ──
    "w1Controls.patientFinance.invoicesTitle": "Invoice Records",
    "w1Controls.patientFinance.colInvoice": "Invoice No.",
    "w1Controls.patientFinance.colPatient": "Patient",
    "w1Controls.patientFinance.colAmount": "Amount",
    "w1Controls.patientFinance.colBalance": "Balance",
    "w1Controls.patientFinance.colStatus": "Status",
    "w1Controls.patientFinance.colIssuedAt": "Issued At",
    "w1Controls.patientFinance.noInvoices": "No invoice records",
    "w1Controls.patientFinance.paymentsMadeTitle": "Payment Records",

    // ── 9. AI review findings/conclusion ──
    "w1Controls.aiReview.findings": "Findings",
    "w1Controls.aiReview.findingsPlaceholder":
      "Enter or paste findings text...",
    "w1Controls.aiReview.conclusion": "Impression",
    "w1Controls.aiReview.conclusionPlaceholder":
      "Enter or paste impression text...",

    // ── 10. Report detail history toggle ──
    "w1Controls.reportDetail.historyShow": "Show history versions",
    "w1Controls.reportDetail.historyHide": "Hide history versions",
  },
};

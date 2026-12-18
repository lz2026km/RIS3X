// [v3.0.6.27-1] 由 secondaryI18nH.ts 拆分: en 命名空间字典, 仅在切换 en-US 时懒加载。
export default {
  en: {
    // ---- 通用 ----
    "secondaryH.common.male": "Male",
    "secondaryH.common.female": "Female",

    // ---- DevicePage ----
    "secondaryH.device.qaFrequencyDaily": "Daily",
    "secondaryH.device.qaFrequencyWeekly": "Weekly",
    "secondaryH.device.qaFrequencyMonthly": "Monthly",
    "secondaryH.device.qaTestCtValue": "CT number accuracy",
    "secondaryH.device.qaTestSliceThickness": "Slice thickness accuracy",
    "secondaryH.device.qaTestSpatialResolution": "Spatial resolution",
    "secondaryH.device.qaTestSnr": "SNR",
    "secondaryH.device.qaTestUniformity": "Uniformity",
    "secondaryH.device.qaTestDoseLinearity": "Dose linearity",
    "secondaryH.device.qaTestContrastResolution": "Contrast resolution",
    "secondaryH.device.qaTestImageUniformity": "Image uniformity",
    "secondaryH.device.qaShortCtValue": "CT val",
    "secondaryH.device.qaShortSliceThickness": "Slice",
    "secondaryH.device.qaShortSpatialResolution": "Spatial",
    "secondaryH.device.qaShortSnr": "SNR",
    "secondaryH.device.qaShortUniformity": "Uniform",
    "secondaryH.device.qaShortDoseLinearity": "Dose lin",
    "secondaryH.device.qaShortContrastResolution": "Contrast",
    "secondaryH.device.qaShortImageUniformity": "Image",
    "secondaryH.device.faultCatXray": "X-ray system",
    "secondaryH.device.faultCatDetector": "Detector",
    "secondaryH.device.faultCatMechanical": "Mechanical system",
    "secondaryH.device.faultCatCooling": "Cooling system",
    "secondaryH.device.faultCatElectrical": "Electrical system",
    "secondaryH.device.faultCatNetwork": "Network system",
    "secondaryH.device.faultDescTubeFilament":
      "X-ray tube filament open circuit",
    "secondaryH.device.faultDescHighVoltage": "High-voltage generator fault",
    "secondaryH.device.faultDescFlatPanelNoResponse":
      "Flat-panel detector not responding",
    "secondaryH.device.faultDescScintillatorAging": "Scintillator aging",
    "secondaryH.device.faultDescCArmMotor": "C-arm drive motor fault",
    "secondaryH.device.faultDescTableLift": "Exam table lift fault",
    "secondaryH.device.faultDescChillerAlarm": "Chiller alarm",
    "secondaryH.device.faultDescHeliumPressure":
      "Liquid helium pressure abnormal",
    "secondaryH.device.faultDescPowerModule": "Power module fault",
    "secondaryH.device.faultDescDicomTimeout": "DICOM communication timeout",

    // ---- DeviceFaultPage ----
    "secondaryH.deviceFault.statusAccepted": "Accepted",
    "secondaryH.deviceFault.statusCancelled": "Cancelled",
    "secondaryH.deviceFault.typeHardware": "Hardware fault",
    "secondaryH.deviceFault.typeSoftware": "Software fault",
    "secondaryH.deviceFault.typeMechanical": "Mechanical fault",
    "secondaryH.deviceFault.typeElectrical": "Electrical fault",
    "secondaryH.deviceFault.typeSystem": "System fault",
    "secondaryH.deviceFault.typeDevice": "Device fault",
    "secondaryH.deviceFault.tooltipTimes": "{{count}} times",
    "secondaryH.deviceFault.tooltipWan": "{{value}} ×10k",
    "secondaryH.deviceFault.monthlyAvgValue": "{{count}} times",
    "secondaryH.deviceFault.annualCostValue": "¥462k",

    // ---- TermLibraryPage ----
    "secondaryH.term.categoryCtDesc": "CT description",
    "secondaryH.term.categoryMrDesc": "MR description",
    "secondaryH.term.categoryDrDesc": "DR description",
    "secondaryH.term.categoryConclusion": "Conclusion terms",
    "secondaryH.term.categoryEmergency": "Emergency templates",
    "secondaryH.term.categoryOncology": "Oncology assessment",
    "secondaryH.term.categoryCtHead": "CT-Head",
    "secondaryH.term.categoryCtChest": "CT-Chest",
    "secondaryH.term.categoryCtAbdomen": "CT-Abdomen",
    "secondaryH.term.categoryMrHead": "MR-Head",
    "secondaryH.term.categoryMrSpine": "MR-Spine",
    "secondaryH.term.categoryDrChest": "DR-Chest",
    "secondaryH.term.categoryDrExtremity": "DR-Limbs",
    "secondaryH.term.deptUltrasound": "Ultrasound",
    "secondaryH.term.deptBreast": "Breast",
    "secondaryH.term.deptRadiology": "Radiology",

    // ---- ClinicalDataPage ----
    "secondaryH.clinical.recordTypePatient": "Patient info",
    "secondaryH.clinical.recordTypeOrder": "Exam order",
    "secondaryH.clinical.recordTypeReport": "Report result",
    "secondaryH.clinical.recordTypeAdvice": "Medical orders",
    "secondaryH.clinical.recordTypeDiagnosis": "Diagnosis info",
    "secondaryH.clinical.dimDescCompleteness":
      "Degree of data field completeness",
    "secondaryH.clinical.dimDescTimeliness": "Timeliness of data updates",
    "secondaryH.clinical.dimDescAccuracy": "Accuracy and reliability of data",
    "secondaryH.clinical.dimDescConsistency": "Cross-system data consistency",
    "secondaryH.clinical.metricPatientInfoCompleteness":
      "Patient info completeness",
    "secondaryH.clinical.metricExamReportCompleteness":
      "Exam report completeness",
    "secondaryH.clinical.metricDiagnosisCompleteness":
      "Diagnosis info completeness",
    "secondaryH.clinical.metricIdentityAccuracy": "Identity info accuracy",
    "secondaryH.clinical.metricExamDataAccuracy": "Exam data accuracy",
    "secondaryH.clinical.metricReportDataAccuracy": "Report data accuracy",
    "secondaryH.clinical.metricRealtimeSyncTimeliness":
      "Real-time sync timeliness",
    "secondaryH.clinical.metricReportIssueTimeliness":
      "Report turnaround timeliness",
    "secondaryH.clinical.metricCriticalNotifyTimeliness":
      "Critical value notification timeliness",
    "secondaryH.clinical.metricCrossSystemConsistency":
      "Cross-system data consistency rate",
    "secondaryH.clinical.metricHistoryConsistency":
      "Historical data consistency rate",
    "secondaryH.clinical.metricDiagnosisCodingStandard":
      "Diagnosis coding standardization rate",
    "secondaryH.clinical.metricExamItemStandard":
      "Exam item standardization rate",

    // ---- NationalReportPage ----
    "secondaryH.national.fieldExamCount": "Exam count",
    "secondaryH.national.fieldPositiveRate": "Positive rate",
    "secondaryH.national.fieldQualifiedRate": "Qualification rate",
    "secondaryH.national.fieldTotalDlp": "Total DLP",
    "secondaryH.national.fieldAlertCount": "Alert count",
    "secondaryH.national.fieldHighDoseCount": "High-dose count",
    "secondaryH.national.fieldReportMonth": "Report month",
    "secondaryH.national.fieldSignatureIntegrity": "Signature integrity",
    "secondaryH.national.msgFieldsComplete": "All required fields are complete",
    "secondaryH.national.msgPositiveRange":
      "Positive rate is within the expected range (20–60%)",
    "secondaryH.national.msgAllRatesFilled":
      "Qualification rates are filled for all modalities",
    "secondaryH.national.msgDlpGrowth":
      "CT total DLP increased 15% from last month; please confirm",
    "secondaryH.national.msgAlertNormal":
      "Alert count is within the normal range",
    "secondaryH.national.msgHighDoseRatio": "DSA high-dose share exceeds 30%",
    "secondaryH.national.msgMonthConsistent":
      "Report month matches the data period",
    "secondaryH.national.msgSignatureGenerated": "Digital signature generated",
    "secondaryH.national.issueInaccurateDesc": "Inaccurate description",
    "secondaryH.national.issueMissingMeasure": "Missing measurement data",
    "secondaryH.national.issueUnclearConclusion": "Unclear conclusion",
    "secondaryH.national.issueInsufficientImageQualityDesc":
      "Insufficient image quality description",
    "secondaryH.national.issueIncompleteHistory":
      "Incomplete history collection",
    "secondaryH.national.measureStrengthenTraining": "Strengthen training",
    "secondaryH.national.measureImproveTemplate": "Improve templates",
    "secondaryH.national.measureAddReview": "Add review steps",
    "secondaryH.national.measureOptimizeWorkflow": "Optimize exam workflow",
    "secondaryH.national.measureHistoryTraining":
      "Strengthen history-taking training",
    "secondaryH.national.noteConfirmedByNhc":
      "Confirmed by the National Radiation Protection Center",
    "secondaryH.national.noteSubmitSuccess": "Submitted successfully",
    "secondaryH.national.noteQualitySubmitSuccess":
      "Quality data submitted successfully",

    // ---- AIStructuredReportPage ----
    "secondaryH.aiStructured.tplCtBrain": "CT head non-contrast",
    "secondaryH.aiStructured.tplCtChest": "CT chest contrast",
    "secondaryH.aiStructured.tplCtAbdomen": "CT abdomen",
    "secondaryH.aiStructured.tplMrBrain": "MR brain",
    "secondaryH.aiStructured.tplMrSpine": "MR spine",
    "secondaryH.aiStructured.tplMrJoint": "MR joint",
    "secondaryH.aiStructured.tplDxrChest": "X-ray chest PA/lateral",
    "secondaryH.aiStructured.tplDxrSpine": "X-ray spine",
    "secondaryH.aiStructured.tplDxrLimb": "X-ray limbs",
    "secondaryH.aiStructured.tplBreastMmg": "Mammography",
    "secondaryH.aiStructured.tplBreastUs": "Breast ultrasound",
    "secondaryH.aiStructured.tplBreastMri": "Breast MRI",

    // ---- SchedulePage ----
    "secondaryH.schedule.shiftNightTime": "18:00–08:00 next day",
    "secondaryH.schedule.costWanValue": "¥{{k}}k",
    "secondaryH.schedule.costMonths": "{{count}} months",
    "secondaryH.schedule.holidayLaborDay": "Labor Day",
    "secondaryH.schedule.holidayAdjustmentWorkday": "Adjusted workday",
  },
};

// [v3.0.6.27-1] 由 stage4aFixes.ts 拆分: en 命名空间字典, 仅在切换 en-US 时懒加载。
const en: Record<string, string> = {
  "advR.loadFailed": "Failed to load adverse reactions",
  "advR.editUnsupported":
    "The backend does not support editing adverse reactions; please add a new record",

  "deviceFault.submitFailed": "Failed to submit device fault",
  "deviceFault.submitSuccess": "Device fault reported",
  "deviceFault.statusUpdateUnsupported":
    "The backend has no fault status/assignee update endpoint; this action is disabled",

  "qcPage.apiUnavailable": "API unavailable",
  "qcPage.derivedStats":
    "Derived stats (from recent scores returned by the API)",
  "qcPage.apiDataSource": "API data",

  "cqc.derivedStats": "Derived stats",

  "opsCenter.materialAdd": "Add material",
  "opsCenter.materialName": "Material name",
  "opsCenter.materialCategory": "Category",
  "opsCenter.materialQuantity": "Quantity",
  "opsCenter.materialUnit": "Unit",
  "opsCenter.materialMinStock": "Minimum stock",
  "opsCenter.materialNameRequired": "Please enter a material name",
  "opsCenter.materialCategoryRequired": "Please enter a category",
  "opsCenter.materialUnitRequired": "Please enter a unit",
  "opsCenter.materialAddSuccess": "Material added",
  "opsCenter.materialAddFailed": "Failed to add material",

  // [v3.0.6.16-4b] Stage 4b/5 method-level wiring
  "stage4b.patient.saveFailed": "Failed to save patient",
  "stage4b.patient.registerFailed": "Failed to register patient",

  "stage4b.delivery.ackInfo": "Clinical acknowledgement",
  "stage4b.delivery.ackSource": "Source",
  "stage4b.delivery.ackNote": "Note",
  "stage4b.delivery.ackAt": "Acknowledged at",
  "stage4b.delivery.ackLoadFailed": "Failed to load acknowledgement",

  "w8Report.fieldSpecs.loadFailed": "Failed to load field specifications",
  "w8Report.fieldSpecs.required": "Required",
  "w8Report.fieldSpecs.reference": "Reference range",
  "w8Report.fieldSpecs.noReference": "No reference range",
  "w8Report.fieldSpecs.unit": "Unit",
  "w8Report.fieldSpecs.allowed": "Allowed values",
  "w8Report.fieldSpecs.empty": "No field specifications yet",

  "stage4b.revision.compareVersion": "Compare",
  "stage4b.revision.compareTitle": "Version diff · {{version}}",
  "stage4b.revision.compareFailed": "Version comparison failed",
  "stage4b.revision.fromVersion": "From v{{version}}",
  "stage4b.revision.toVersion": "To v{{version}}",
  "stage4b.revision.changedFields": "{{count}} fields changed",
  "stage4b.revision.noChange": "No field changes",
  "stage4b.revision.changed": "Changed",
  "stage4b.revision.before": "Before",
  "stage4b.revision.after": "After",

  "stage4b.critical.nationalDict": "National 13-category dictionary",
  "stage4b.critical.dictLoadFailed": "Failed to load national dictionary",
  "stage4b.critical.dictEmpty": "No national dictionary data",

  "contrastObservation.refreshDetail": "Refresh detail",
  "contrastObservation.detailLoadFailed": "Failed to load observation detail",
  "contrastObservation.detailTitle": "Observation detail",
  "contrastObservation.records": "Observation records",

  "stage4b.equip.updateSuccess": "Device ledger updated",
  "stage4b.equip.updateFailed": "Failed to update device ledger",
  "stage4b.equip.editTitle": "Edit device ledger · {{name}}",
  "stage4b.equip.save": "Save",
  "stage4b.equip.nextMaintenance": "Next maintenance date",

  "stage4b.appt.avgWaitLoadFailed": "Failed to load technician dashboard",
  "stage4b.appt.capacityLoadFailed": "Failed to load slot capacity",
  "stage4b.appt.kpiLoadFailed": "Failed to load KPI data",
  "stage4b.appt.editRoom": "Edit",
  "stage4b.appt.editRoomTitle": "Edit room",
  "stage4b.appt.saveRoom": "Save",
  "stage4b.appt.roomUpdated": "Room updated",
  "stage4b.appt.roomUpdateFailed": "Failed to update room",
  "stage4b.appt.template": "Reminder template",
  "stage4b.appt.templatePlaceholder": "Select a template",
  "stage4b.appt.templateLoadFailed": "Failed to load reminder templates",
  "stage4b.appt.audit": "Operation audit",
  "stage4b.appt.auditLoadFailed": "Failed to load appointment audit",
  "stage4b.appt.auditEmpty": "No appointment audit records",
  "stage4b.appt.colAction": "Action",
  "stage4b.appt.colAppointment": "Appointment ID",
  "stage4b.appt.colActor": "Actor",
  "stage4b.appt.colAt": "Time",
};

export default { en };

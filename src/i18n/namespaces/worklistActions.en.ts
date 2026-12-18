// [v3.0.6.27-1] 由 worklistActions.ts 拆分: en 命名空间字典, 仅在切换 en-US 时懒加载。
export default {
  en: {
    "worklistActions.checkin": "Check in",
    "worklistActions.start": "Start exam",
    "worklistActions.pause": "Pause exam",
    "worklistActions.resume": "Resume exam",
    "worklistActions.complete": "Complete exam",
    "worklistActions.cancel": "Cancel exam",
    "worklistActions.retakeRequest": "Request retake",
    "worklistActions.retakeApprove": "Approve retake",
    "worklistActions.retakeRegister": "Register retake",
    "worklistActions.detail": "View details",
    "worklistActions.export": "Export CSV",
    "worklistActions.success": "{{action}} succeeded",
    "worklistActions.failed": "{{action}} failed: {{message}}",
    "worklistActions.noActions": "No actions available for this status",
    "worklistActions.batch.noEligible":
      'None of the selected exams can perform "{{action}}"',
    "worklistActions.batch.skipped":
      "Skipped {{count}} exams whose status does not allow it",
    "worklistActions.batch.pickOperation":
      "Choose a batch operation first (priority / room / print / export)",

    "worklistActions.retake.requestTitle": "Request retake",
    "worklistActions.retake.requestConfirm":
      "Request a retake for {{patient}}? It must be approved before the exam can restart.",
    "worklistActions.retake.requested": "Retake requested",
    "worklistActions.retake.approveTitle": "Approve retake",
    "worklistActions.retake.approveConfirm":
      "Approve the retake request for {{patient}}? The technologist can then restart the exam.",
    "worklistActions.retake.approved": "Retake approved",
    "worklistActions.retake.registerConfirm":
      "Register the retake for {{patient}}? The exam returns to in progress.",
    "worklistActions.retake.registered":
      "Retake registered; the exam is back in progress",

    "worklistActions.cancel.title": "Cancel exam",
    "worklistActions.cancel.message":
      "Cancel the exam for {{patient}}. This cannot be undone. Enter a reason:",
    "worklistActions.cancel.reasonLabel": "Cancellation reason",
    "worklistActions.cancel.reasonPlaceholder":
      "e.g. patient left / duplicate order",
    "worklistActions.cancel.reasonRequired":
      "A cancellation reason is required",
    "worklistActions.cancel.confirm": "Confirm cancellation",
    "worklistActions.cancel.cancelled": "Exam cancelled",

    "worklistActions.reschedule.title": "Reschedule exam",
    "worklistActions.reschedule.message":
      "Adjust the appointment time, device and room for {{patient}}",
    "worklistActions.reschedule.date": "Date",
    "worklistActions.reschedule.time": "Time",
    "worklistActions.reschedule.device": "Device",
    "worklistActions.reschedule.room": "Room",
    "worklistActions.reschedule.unassigned": "Unassigned",
    "worklistActions.reschedule.save": "Save reschedule",
    "worklistActions.reschedule.saved": "Rescheduled",
    "worklistActions.reschedule.failed": "Reschedule failed",
    "worklistActions.reschedule.dateRequired": "Pick a reschedule date",

    "worklistActions.export.fileName": "worklist",
    "worklistActions.export.empty": "No exams to export",
    "worklistActions.export.done": "Exported {{count}} exams",
    "worklistActions.export.col.patientName": "Patient",
    "worklistActions.export.col.patientId": "Patient ID",
    "worklistActions.export.col.accessionNumber": "Accession No.",
    "worklistActions.export.col.modality": "Modality",
    "worklistActions.export.col.bodyPart": "Body Part",
    "worklistActions.export.col.status": "Status",
    "worklistActions.export.col.priority": "Priority",
    "worklistActions.export.col.device": "Device",
    "worklistActions.export.col.room": "Room",
    "worklistActions.export.col.examDate": "Exam Date",
    "worklistActions.export.col.examTime": "Exam Time",
    "worklistActions.export.col.patientType": "Patient Type",
    "worklistActions.export.col.gender": "Gender",
    "worklistActions.export.col.age": "Age",
    "worklistActions.export.col.radiologist": "Radiologist",
    "worklistActions.export.col.referringDoctor": "Referring Doctor",
    "worklistActions.export.col.images": "Images",
    "worklistActions.export.col.createdAt": "Registered At",
  },
};

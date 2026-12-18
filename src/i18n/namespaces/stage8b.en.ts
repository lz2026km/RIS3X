// [v3.0.6.27-1] 由 stage8b.ts 拆分: en 命名空间字典, 仅在切换 en-US 时懒加载。
export default {
  en: {
    "stage8b.fhirExport.startExport": "Start Export",
    "stage8b.fhirExport.startFailed": "Failed to start export",
    "stage8b.fhirExport.statusFailed": "Failed to fetch export status",
    "stage8b.fhirExport.noJob": "No export job yet - start a bulk export",
    "stage8b.fhirExport.retry": "Retry",
    "stage8b.fhirExport.newExport": "Export Again",
    "stage8b.fhirExport.previewFailed": "Failed to preview file",
    "stage8b.fhirExport.noFiles":
      "Export completed but the backend returned no output files",
    "stage8b.fhirExport.filterPlaceholder": "Search resource type / file...",
    "stage8b.fhirExport.filterSummary": "{{count}} items",
    "stage8b.fhirExport.status.idle": "Not started",
    "stage8b.fhirExport.status.connecting": "Connecting",
    "stage8b.fhirExport.status.running": "Running",
    "stage8b.fhirExport.status.completed": "Completed",
    "stage8b.fhirExport.status.failed": "Failed",

    "stage8b.ortho.creating": "Creating...",
    "stage8b.ortho.createSuccess": "Orthopedic study created: {{name}}",
    "stage8b.ortho.createFailed": "Failed to create orthopedic study",

    "stage8b.tinh.cloneRequiresApi":
      "Template API is unavailable - cannot clone",
    "stage8b.tinh.cloneFailed": "Failed to clone template",
    "stage8b.tinh.cloneSuccess": "Cloned as a new template: {{name}}",
    "stage8b.tinh.cloneOnlyHint":
      "The backend only supports clone (copy as a new template); inheritance links are not created",

    "stage8b.portal.shareCreateFailed": "Failed to create share link",
    "stage8b.portal.shareNoUrl": "The backend returned no usable share link",
    "stage8b.portal.shareSelectReport":
      "Select a report from the list on the left first",
    "stage8b.portal.shareSummary": "{{name}} · Report {{id}}",
    "stage8b.portal.shareLinkReady": "Share link generated (click to copy)",
    "stage8b.portal.password": "Access password",
    "stage8b.portal.generateShare": "Generate Share Link",
  },
};

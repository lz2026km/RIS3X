// [v3.0.6.27-1] 由 reportEntry.ts 拆分: en 命名空间字典, 仅在切换 en-US 时懒加载。
export default {
  en: {
    "reportEntry.title": "Report Writing",
    "reportEntry.loading": "Loading report…",
    "reportEntry.selectReport": "Select a report",
    "reportEntry.emptyHint":
      "No report specified. Choose a recent report below, or search by report number / patient name.",
    "reportEntry.reselectHint":
      "No report is open. Select the target report again; no other report will be opened automatically.",
    "reportEntry.searchPlaceholder": "Search report number / patient name",
    "reportEntry.searchEmpty": "No matching report",
    "reportEntry.backToList": "Back to report list",
    "reportEntry.notFoundTitle": "Report not found or access denied",
    "reportEntry.notFoundDesc":
      "Report {{id}} does not exist, was deleted, or belongs to another tenant. Return to the list and select again.",
    "reportEntry.loadFailedTitle": "Failed to load report",
    "reportEntry.loadFailedDesc":
      "Could not load report {{id}}: {{message}}. Retry or return to the list.",
    "reportEntry.retry": "Retry",
    "reportEntry.loadedBanner":
      "Current report {{reportNo}} · Patient {{patient}}",
    "reportEntry.loadedBannerDesc":
      "Verify the patient and report number before writing. If this is not the intended report, return to the list and select again.",
    "reportEntry.patientLabel": "Patient",
    "reportEntry.reportNoLabel": "Report No.",
    "reportEntry.statusLabel": "Status",
    "reportEntry.conflictTitle": "Concurrent edit detected — save blocked",
    "reportEntry.conflictDesc":
      "This report was updated elsewhere ({{updatedAt}}). Your local changes were not saved. Reload the server version or compare first.",
    "reportEntry.concurrentBlocked":
      "This report was modified by someone else; save blocked. Reload or compare before continuing.",
    "reportEntry.reloadServer": "Discard local changes and reload",
    "reportEntry.compareServer": "Compare with server version",
    "reportEntry.serverVersionLabel": "Server version",
    "reportEntry.reloaded": "Loaded the latest server version",
    "reportEntry.reloadFailed": "Reload failed, please retry",
    "reportEntry.lockedBlocked":
      "The report is signed/published and locked; it cannot be saved",
    "reportEntry.openReport": "Open report",
    "reportEntry.lockedHint":
      "Report status is {{status}}; content is locked and view-only",
  },
};

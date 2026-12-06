// [v3.0.6.18-8B] 阶段 8B 前端真实化文案 (FHIR 批量导出 / 骨科 / 模板继承 / 患者门户分享)
// 由 appI18n.ts 通过 import.meta.glob('./namespaces/*.ts') 自动合并, 扁平键。
export default {
  zh: {
    "stage8b.fhirExport.startExport": "启动导出",
    "stage8b.fhirExport.startFailed": "启动导出失败",
    "stage8b.fhirExport.statusFailed": "获取导出状态失败",
    "stage8b.fhirExport.noJob": "尚无导出任务, 请启动一次批量导出",
    "stage8b.fhirExport.retry": "重试",
    "stage8b.fhirExport.newExport": "重新导出",
    "stage8b.fhirExport.previewFailed": "文件预览失败",
    "stage8b.fhirExport.noFiles": "导出已完成, 但后端未返回任何输出文件",
    "stage8b.fhirExport.filterPlaceholder": "搜索资源类型/文件...",
    "stage8b.fhirExport.filterSummary": "共 {{count}} 条",
    "stage8b.fhirExport.status.idle": "未开始",
    "stage8b.fhirExport.status.connecting": "连接中",
    "stage8b.fhirExport.status.running": "进行中",
    "stage8b.fhirExport.status.completed": "已完成",
    "stage8b.fhirExport.status.failed": "失败",

    "stage8b.ortho.creating": "创建中...",
    "stage8b.ortho.createSuccess": "已创建骨科检查: {{name}}",
    "stage8b.ortho.createFailed": "创建骨科检查失败",

    "stage8b.tinh.cloneRequiresApi": "模板接口不可用, 无法克隆",
    "stage8b.tinh.cloneFailed": "克隆模板失败",
    "stage8b.tinh.cloneSuccess": "已克隆为新模板: {{name}}",
    "stage8b.tinh.cloneOnlyHint":
      "后端仅提供克隆 (复制为新模板), 不建立继承关系",

    "stage8b.portal.shareCreateFailed": "创建分享链接失败",
    "stage8b.portal.shareNoUrl": "后端未返回可用的分享链接",
    "stage8b.portal.shareSelectReport": "请先在左侧选择一份报告",
    "stage8b.portal.shareSummary": "{{name}} · 报告 {{id}}",
    "stage8b.portal.shareLinkReady": "分享链接已生成 (点击复制)",
    "stage8b.portal.password": "访问密码",
    "stage8b.portal.generateShare": "生成分享链接",
  },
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

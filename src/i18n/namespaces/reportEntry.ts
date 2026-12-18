// [v3.0.6.20-1D] 报告书写入口: 无参数空态 / 报告不存在 / 并发冲突阻止保存

export default {
  zh: {
    "reportEntry.title": "报告书写",
    "reportEntry.loading": "正在加载报告…",
    "reportEntry.selectReport": "请选择报告",
    "reportEntry.emptyHint":
      "尚未指定报告。请从下方最近报告中选择, 或搜索报告号 / 患者姓名。",
    "reportEntry.reselectHint":
      "未打开任何报告。请重新选择目标报告, 不会自动打开其它报告。",
    "reportEntry.searchPlaceholder": "搜索报告号 / 患者姓名",
    "reportEntry.searchEmpty": "未找到匹配的报告",
    "reportEntry.backToList": "返回报告列表",
    "reportEntry.notFoundTitle": "报告不存在或无权访问",
    "reportEntry.notFoundDesc":
      "报告 {{id}} 不存在、已被删除或不属于当前租户。请返回列表重新选择。",
    "reportEntry.loadFailedTitle": "报告加载失败",
    "reportEntry.loadFailedDesc":
      "无法加载报告 {{id}}: {{message}}。请重试或返回列表。",
    "reportEntry.retry": "重试",
    "reportEntry.loadedBanner": "当前报告 {{reportNo}} · 患者 {{patient}}",
    "reportEntry.loadedBannerDesc":
      "请先核对患者与报告号, 确认无误后再书写; 如非目标报告请返回列表重新选择。",
    "reportEntry.patientLabel": "患者",
    "reportEntry.reportNoLabel": "报告号",
    "reportEntry.statusLabel": "状态",
    "reportEntry.conflictTitle": "检测到并发修改, 已阻止保存",
    "reportEntry.conflictDesc":
      "服务器上的报告已被他人更新 ({{updatedAt}})。本地修改未保存。请刷新服务器版本或先对比差异。",
    "reportEntry.concurrentBlocked":
      "该报告已被他人修改, 已阻止保存。请刷新或对比后再操作。",
    "reportEntry.reloadServer": "放弃本地修改并刷新",
    "reportEntry.compareServer": "对比服务器版本",
    "reportEntry.serverVersionLabel": "服务器版本",
    "reportEntry.reloaded": "已加载服务器最新版本",
    "reportEntry.reloadFailed": "刷新失败, 请重试",
    "reportEntry.lockedBlocked": "报告已签发/发布, 内容已锁定, 不能保存",
    "reportEntry.openReport": "打开报告",
    "reportEntry.lockedHint": "报告状态为 {{status}}, 内容已锁定, 仅供查看",
  },
};

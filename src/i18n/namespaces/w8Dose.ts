// [G005 W8-Dose] 剂量监测页面真实化新增文案
// 由 appI18n.ts 通过 import.meta.glob 自动合并。

export default {
  zh: {
    "w8Dose.demoBadge": "演示数据",
    "w8Dose.sourceApi": "数据来源：接口",
    "w8Dose.sourceDemo": "数据来源：演示数据",
    "w8Dose.staffDemo":
      "演示数据：rdsrApi /rdsr/staff 不可用或返回空，工作人员剂量为本地模拟",
    "w8Dose.controlDemo":
      "演示数据：控制图基于 /rdsr/stats 趋势派生；端点不可用时回退本地模拟",
    "w8Dose.breastDemo":
      "演示数据：rdsrApi /rdsr/breast 不可用或返回空，AGD 记录为本地模拟",
    "w8Dose.pediatricProtocolDemo":
      "演示数据：由 /rdsr/pediatric 记录派生；端点不可用时回退本地模拟",
    "w8Dose.deviceHistoryDemo": "演示数据（模拟 7 日历史）",
    "w8Dose.doseTrackDemo":
      "演示数据：/rdsr/overview 不可用或返回空，趋势为本地模拟",
    "w8Dose.benchmarkDemo":
      "演示数据：benchmarkApi 不可用或返回空，图表为本地模拟",
    "w8Dose.dicomLocalParse":
      "接口不可用，已回退本地 DICOM 解析（仅读取文件内 CTDIvol/DLP 字段）",
  },
};

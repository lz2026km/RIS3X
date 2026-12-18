// 患者自助服务 (SelfServicePortal) 命名空间字典
// 格式: export default { zh: { 'key': '中文' }, en: { 'key': 'English' } }
// 说明: 分命名空间字典, 由 appI18n.ts 通过 import.meta.glob 自动合并。
// 嵌套键使用完整点分键名, 不使用嵌套对象。

export default {
  zh: {
    "selfService.booking.booked": "预约成功",
    "selfService.home.examRecordsSuffix": "条",
    "selfService.home.pendingAppointmentsSuffix": "项",
    "selfService.home.reportsSuffix": "份",
    "selfService.reports.col.examItem": "检查项目",
    "selfService.reports.col.bodyPart": "检查部位",
    "selfService.reports.col.examDate": "检查日期",
    "selfService.reports.col.status": "状态",
    "selfService.reports.col.signedAt": "签发时间",
    "selfService.reports.col.actions": "操作",
    "selfService.voucher.verifyTitle": "凭证核验",
    "selfService.voucher.verifyHint":
      "输入或扫描凭证码, 核验凭证有效性、绑定信息与有效期。",
    "selfService.voucher.verifyPlaceholder": "请输入凭证码, 如 IMGDEMO20260001",
    "selfService.voucher.verify": "核验",
    "selfService.voucher.verifyFailed": "凭证核验失败",
    "selfService.voucher.notFound": "凭证不存在或已失效",
    "selfService.voucher.valid": "凭证有效",
    "selfService.voucher.expired": "凭证已过期",
    "selfService.voucher.code": "凭证码",
    "selfService.voucher.type": "凭证类型",
    "selfService.voucher.status": "状态",
    "selfService.voucher.patient": "绑定患者",
    "selfService.voucher.issuedAt": "签发时间",
    "selfService.voucher.expiresAt": "有效期至",
    "selfService.voucher.booth": "领取位置",
  },
};

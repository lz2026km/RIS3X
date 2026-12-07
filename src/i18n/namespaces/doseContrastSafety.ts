// [v3.0.6.22-3B] 剂量/对比剂安全: RDSR 检查关联 + 注射前服务端权威核查文案
export default {
  zh: {
    "doseSafety.examSelect": "关联检查",
    "doseSafety.examSearchPlaceholder": "搜索患者姓名 / 检查号 / 检查 ID",
    "doseSafety.examUnlinked": "未关联检查: 本次剂量记录不会写入检查汇总",
    "doseSafety.examLinked": "已关联检查 {{examId}}",
    "doseSafety.examLoadFailed": "检查列表加载失败",
    "doseSafety.examOptional": "可选: 关联检查后 DLP/CTDIvol 将写入该检查",
    "contrastSafety.examRequired":
      "未关联检查: 请从检查列表进入后再执行对比剂注射",
    "contrastSafety.overrideReason": "授权覆盖原因 (仅缺失项可覆盖)",
    "contrastSafety.overridePlaceholder": "填写授权覆盖原因并留痕",
    "contrastSafety.checkFailed": "注射前核查失败, 禁止注射",
    "contrastSafety.source.db": "服务端",
    "contrastSafety.source.client": "客户端自述",
    "contrastSafety.source.missing": "缺失",
    "contrastSafety.blocker.ALLERGY_HISTORY_UNVERIFIED":
      "过敏史未核实, 需确认是否碘对比剂过敏",
    "contrastSafety.blocker.PREGNANCY_UNKNOWN": "妊娠状态未知, 需核实",
    "contrastSafety.blocker.CHECK_REQUIRED": "尚未完成服务端注射前核查",
  },
  en: {
    "doseSafety.examSelect": "Linked exam",
    "doseSafety.examSearchPlaceholder":
      "Search patient name / accession / exam ID",
    "doseSafety.examUnlinked":
      "No exam linked: this dose record will not update exam totals",
    "doseSafety.examLinked": "Linked exam {{examId}}",
    "doseSafety.examLoadFailed": "Failed to load exams",
    "doseSafety.examOptional":
      "Optional: linking an exam writes DLP/CTDIvol back to it",
    "contrastSafety.examRequired":
      "No exam linked: open this page from an exam before injecting contrast",
    "contrastSafety.overrideReason":
      "Authorized override reason (missing items only)",
    "contrastSafety.overridePlaceholder":
      "Enter an override reason for the audit trail",
    "contrastSafety.checkFailed":
      "Pre-injection check failed; injection is blocked",
    "contrastSafety.source.db": "server",
    "contrastSafety.source.client": "client claim",
    "contrastSafety.source.missing": "missing",
    "contrastSafety.blocker.ALLERGY_HISTORY_UNVERIFIED":
      "Allergy history unverified; confirm iodinated contrast allergy",
    "contrastSafety.blocker.PREGNANCY_UNKNOWN":
      "Pregnancy status unknown; verify",
    "contrastSafety.blocker.CHECK_REQUIRED":
      "Server-side pre-injection check not completed",
  },
};

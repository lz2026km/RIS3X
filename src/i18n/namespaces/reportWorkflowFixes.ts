// [阶段 4C] 报告闭环剩余前端修复文案 (审核中心/书写/修订/签名/看板/分发/审核页)
// 由 appI18n.ts 通过 import.meta.glob 自动合并。
export default {
  zh: {
    "reviewCenter.openImages": "查看影像",
    "reviewCenter.reportLoadFailed": "报告内容加载失败",
    "reviewCenter.emptySection": "（报告未填写该段）",
    "reviewCenter.conclusionLabel": "建议：",
    "reviewCenter.loginRequired": "未获取到当前登录用户，请先登录",
    "signAmend.signWithCert": "使用证书 {{cert}} 签名报告",
    "signAmend.hashComputedHint":
      "报告哈希由报告正文内容实时计算 (SHA-256)，不再使用模拟哈希",
    "signAmend.signSuccess": "签名成功: {{hash}}",
    "signAmend.signFailed": "签名失败",
    "signAmend.reportIdRequired": "请填写报告 ID",
    "signAmend.certRequired": "请选择证书",
    "signAmend.reportLoadFailed": "报告加载失败",
    "signAmend.timestampIssued": "时间戳已签发: {{ts}}",
    "signAmend.timestampFailed": "时间戳签发失败",
    "reportWf.cosignerRequired": "请选择双签医生",
    "reportWf.cosignerIdentityMismatch":
      "双签医生必须与当前登录用户一致 (后端按登录身份校验)",
    "reportWf.cosignerPlaceholder": "选择双签医生 (真实用户)",
    "reportWf.currentLoginUser": "当前登录用户",
    "reportWf.cosignMustBeSelf": "非当前登录用户，后端将拒绝双签",
    "reportKanban.empty": "暂无报告",
    "reportHeader.pickExamHint":
      "请在检查工作列表中选择患者与检查项目后生成报告",
    "reportHeader.selectReviewable": "请先选择待审核状态的报告",
    "reportHeader.selectFirst": "请先在列表中选择报告",
    "reportPage.reviewPassedInitial": "初审通过",
    "reportPage.reviewPassedFinal": "终审通过",
    "reportPage.cosignRequiredHint":
      "该报告需要双签，请在双签待办中完成第二签名后再签发",
    "reportPage.reviewPasswordDisabled": "审核阶段不采集签名密码",
    "reportPage.reviewPasswordNote":
      "审核仅记录审核意见与结论；电子签名在签发阶段通过 MFA 验证完成，此处不校验密码。",
    "reportPage.printFailed": "打印失败: 浏览器不支持打印窗口",
    "reportPage.printHospital": "医院名称",
    "reportPage.printSubtitle": "放射影像学检查报告",
    "reportPage.printTitle": "影像诊断报告书",
    "reportPage.print.patient": "患者姓名",
    "reportPage.print.reportId": "报告号",
    "reportPage.print.exam": "检查",
    "reportPage.print.examItem": "检查项目",
    "reportPage.print.reportDoctor": "报告医生",
    "reportPage.print.createdAt": "报告时间",
    "reportPage.print.findings": "检查所见",
    "reportPage.print.impression": "诊断意见",
    "reportPage.print.recommendations": "建议",
    "reportPage.print.empty": "（未填写）",
    "reportPage.print.printedAt": "打印时间",
    "reportPage.print.disclaimer":
      "本报告仅供临床参考，请结合临床资料综合判断。",
    "reportRev.recallReasonRequired": "请填写召回原因",
    "reportRev.recallTitle": "召回报告 {{reportId}}",
    "reportRev.recallOk": "确认召回",
    "reportRev.recallIrreversible":
      "召回后报告将通知临床并进入更正流程，请确认影响范围（不可静默撤销）。",
    "reportRev.recallReasonPlaceholder":
      "请输入召回原因（必填，将随 HL7 ORU(C) 通知临床）",
    "reportRev.recallDoneTitle": "报告已召回",
    "reportRev.recallDoneContent": "是否立即进入更正/再签发？",
    "reportRev.goCorrect": "去更正",
    "reportRev.later": "稍后",
    "reportRev.viewChain": "修订链",
    "reportRev.correctResign": "更正/再签发",
    "reportRev.recallReport": "召回报告",
    "reportRev.recalling": "召回中...",
    "reportDist.pollingStatus": "正在轮询下游任务状态...",
    "reportDist.pollTimeout": "状态轮询超时，请在任务列表稍后查看送达结果",
    "reportDist.channelConfigReadOnly":
      "后端未提供通道配置保存接口，当前通道配置为只读",
    "reportReviewPage.assignNotSupported": "后端未提供审核指派接口，无法指派",
    "reportPage.batchSignDisabled": "批量签发已禁用：签发必须逐份通过 MFA 验证",
    "reviewCenter.commentsSessionOnly": "本次会话",
    "reviewCenter.commentsSessionOnlyHint":
      "审核批注暂未持久化到后端，仅保留在当前会话内",
    "reportWrite.applyConfirmTitle": "应用「{{label}}」",
    "reportWrite.applyConfirmHint":
      "整篇内容将被修改。可选择覆盖全文或追加到当前内容；覆盖前已保存快照，可撤销。",
    "reportWrite.aiDraftMarkerNote":
      "AI 生成内容将带 [AI 初稿] 标记，请医师逐段核对后采纳。",
    "reportWrite.appendToReport": "追加",
    "reportWrite.overwriteReport": "覆盖全文",
    "reportWrite.appliedOverwrite": "已覆盖报告内容",
    "reportWrite.appliedAppend": "已追加到报告",
    "reportWrite.applyUndone": "已撤销，恢复到覆盖前内容",
    "reportWrite.undoApply": "撤销覆盖",
    "reportWrite.undoApplyHint": "恢复到最近一次整篇覆盖前的内容",
    "reportWrite.aiDraftMarker": "AI 初稿",
    "reportWrite.noVersions": "暂无内容版本快照",
    "reportWrite.openRevisionsPage": "打开修订页",
    "reportWrite.versionCount": "内容版本 {{count}} 个",
  },
  en: {
    "reviewCenter.openImages": "View Images",
    "reviewCenter.reportLoadFailed": "Failed to load report content",
    "reviewCenter.emptySection": "(section not written)",
    "reviewCenter.conclusionLabel": "Recommendations: ",
    "reviewCenter.loginRequired":
      "No signed-in user found. Please sign in first.",
    "signAmend.signWithCert": "Sign report with certificate {{cert}}",
    "signAmend.hashComputedHint":
      "The report hash is computed from the report body (SHA-256); simulated hashes are no longer used",
    "signAmend.signSuccess": "Signed successfully: {{hash}}",
    "signAmend.signFailed": "Signing failed",
    "signAmend.reportIdRequired": "Report ID is required",
    "signAmend.certRequired": "Certificate is required",
    "signAmend.reportLoadFailed": "Failed to load report",
    "signAmend.timestampIssued": "Timestamp issued: {{ts}}",
    "signAmend.timestampFailed": "Failed to issue timestamp",
    "reportWf.cosignerRequired": "Please select the co-signing doctor",
    "reportWf.cosignerIdentityMismatch":
      "The co-signing doctor must match the signed-in user (the backend verifies against the login identity)",
    "reportWf.cosignerPlaceholder": "Select co-signing doctor (real users)",
    "reportWf.currentLoginUser": "Signed-in user",
    "reportWf.cosignMustBeSelf":
      "Not the signed-in user; the backend will reject co-signing",
    "reportKanban.empty": "No reports",
    "reportHeader.pickExamHint":
      "Select a patient and exam in the worklist to create a report",
    "reportHeader.selectReviewable":
      "Select a report that is pending review first",
    "reportHeader.selectFirst": "Select a report in the list first",
    "reportPage.reviewPassedInitial": "Initial review passed",
    "reportPage.reviewPassedFinal": "Final review passed",
    "reportPage.cosignRequiredHint":
      "This report requires co-signing. Complete the second signature in the co-sign queue before signing.",
    "reportPage.reviewPasswordDisabled":
      "Signature password is not collected at review",
    "reportPage.reviewPasswordNote":
      "Review only records the review opinion and decision; the electronic signature is completed via MFA at signing. No password is verified here.",
    "reportPage.printFailed":
      "Print failed: the browser blocked the print window",
    "reportPage.printHospital": "Hospital Name",
    "reportPage.printSubtitle": "Radiology Examination Report",
    "reportPage.printTitle": "Imaging Diagnosis Report",
    "reportPage.print.patient": "Patient",
    "reportPage.print.reportId": "Report No.",
    "reportPage.print.exam": "Exam",
    "reportPage.print.examItem": "Exam Item",
    "reportPage.print.reportDoctor": "Reporting Doctor",
    "reportPage.print.createdAt": "Report Time",
    "reportPage.print.findings": "Findings",
    "reportPage.print.impression": "Impression",
    "reportPage.print.recommendations": "Recommendations",
    "reportPage.print.empty": "(not written)",
    "reportPage.print.printedAt": "Printed at",
    "reportPage.print.disclaimer":
      "For clinical reference only; interpret together with clinical data.",
    "reportRev.recallReasonRequired": "Please enter a recall reason",
    "reportRev.recallTitle": "Recall report {{reportId}}",
    "reportRev.recallOk": "Confirm recall",
    "reportRev.recallIrreversible":
      "Recalling notifies clinicians and starts the correction flow; it cannot be silently undone.",
    "reportRev.recallReasonPlaceholder":
      "Enter the recall reason (required; sent with the HL7 ORU(C) notice)",
    "reportRev.recallDoneTitle": "Report recalled",
    "reportRev.recallDoneContent": "Open the correction/re-sign flow now?",
    "reportRev.goCorrect": "Correct now",
    "reportRev.later": "Later",
    "reportRev.viewChain": "Revision chain",
    "reportRev.correctResign": "Correct / re-sign",
    "reportRev.recallReport": "Recall report",
    "reportRev.recalling": "Recalling...",
    "reportDist.pollingStatus": "Polling downstream task status...",
    "reportDist.pollTimeout":
      "Status polling timed out. Check the task list later for delivery results.",
    "reportDist.channelConfigReadOnly":
      "The backend exposes no channel-config save endpoint; channel configuration is read-only.",
    "reportReviewPage.assignNotSupported":
      "The backend exposes no review-assignment endpoint; assignment is unavailable.",
    "reportPage.batchSignDisabled":
      "Batch signing is disabled: each report must be signed individually through MFA.",
    "reviewCenter.commentsSessionOnly": "This session",
    "reviewCenter.commentsSessionOnlyHint":
      "Review comments are not persisted to the backend yet; they live only in this session.",
    "reportWrite.applyConfirmTitle": 'Apply "{{label}}"',
    "reportWrite.applyConfirmHint":
      "The whole document will change. Overwrite it or append to the current content; a snapshot is kept before overwriting so you can undo.",
    "reportWrite.aiDraftMarkerNote":
      "AI-generated content is prefixed with [AI draft]. Verify each section before accepting.",
    "reportWrite.appendToReport": "Append",
    "reportWrite.overwriteReport": "Overwrite all",
    "reportWrite.appliedOverwrite": "Report content overwritten",
    "reportWrite.appliedAppend": "Appended to report",
    "reportWrite.applyUndone":
      "Undone; restored the content before the overwrite",
    "reportWrite.undoApply": "Undo overwrite",
    "reportWrite.undoApplyHint":
      "Restore the content from before the last whole-text overwrite",
    "reportWrite.aiDraftMarker": "AI draft",
    "reportWrite.noVersions": "No content version snapshots yet",
    "reportWrite.openRevisionsPage": "Open revisions page",
    "reportWrite.versionCount": "{{count}} content versions",
  },
};

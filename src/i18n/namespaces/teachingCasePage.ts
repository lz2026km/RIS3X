// 教学病例 (TeachingCaseLibraryPage / TeachLecturePage / Screencast) 扁平键字典
// 注意: 键名不带命名空间前缀; zh 与 en 一一对应
// 格式: export default { zh: { 'key': '中文' }, en: { 'key': 'English' } }

export default {
  zh: {
    // ---- 通用操作 / 提示 ----
    exitFullscreen: "退出全屏",
    fullscreen: "全屏",
    favoriteSuccess: "已收藏为教学病例",
    favoriteFailed: "收藏失败",
    shareFailed: "分享失败",
    commentSuccess: "评论已发布",
    commentFailed: "评论失败",
    examGenerateFailed: "抽题失败",
    examSubmitFailed: "提交失败",
    wrongBookCleared: "错题本已清空",
    favoriteCase: "收藏教学病例",
    // ---- 统计 ----
    statShared: "已分享",
    statFavorites: "累计收藏",
    statComments: "评论数",
    // ---- 标签页 ----
    tabLibrary: "病例库",
    tabExam: "考试模式",
    tabWrongBook: "错题本",
    // ---- 筛选 ----
    categories: "分类",
    difficulty: "难度",
    sharedOnly: "仅看已分享",
    resetFilter: "重置筛选",
    sharedBadge: "已分享",
    // ---- 病例操作 ----
    share: "分享",
    comment: "评论",
    deleteConfirm: "确定删除该教学病例？",
    // ---- 考试模式 ----
    examCount: "抽题数量",
    examDifficulty: "难度",
    examStart: "随机抽题",
    examSubmit: "提交评分",
    examRestart: "重新抽题",
    examEmpty: "配置抽题数量与难度后开始考试 (病例→诊断选项→评分→错题本)",
    examCorrect: "答对题数",
    examPassed: "通过 (≥60分)",
    examFailed: "未通过 (≥60分)",
    // ---- 错题本 ----
    wrongSaved: "以下错题已记入错题本",
    wrongCount: "错题数量",
    wrongClearConfirm: "确定清空错题本？",
    wrongClear: "清空错题本",
    wrongEmpty: "暂无错题, 考试中答错的题目会自动收录",
    wrongTimes: "错 {{count}} 次",
    wrongAnswer: "正确答案",
    // ---- 收藏教学病例表单 ----
    caseTitle: "病例标题",
    titlePlaceholder: "如: 右肺上叶磨玻璃结节",
    examId: "检查 ID (可选)",
    reportId: "报告 ID (可选)",
    bodyPartPlaceholder: "如: 胸部",
    keyPoints: "教学要点 (逗号分隔)",
    tags: "标签 (逗号分隔)",
    // ---- 分享 / 评论 ----
    shareLink: "分享链接",
    shareHint: "扫码或复制链接即可查看病例详情 (教学共享)",
    noComment: "暂无评论",
    commentPlaceholder: "写下你的教学见解...",
    commentSubmit: "发布",
    // ---- 示教录制 ----
    recording: "录制中",
    lecture: "示教录制",
    newLecture: "新建示教",
    search: "搜索示教录制...",
    retry: "重试",
    duration: "时长",
  },
};

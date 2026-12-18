// [v3.0.6.27-1] 由 teachingCasePage.ts 拆分: en 命名空间字典, 仅在切换 en-US 时懒加载。
export default {
  en: {
    // ---- Common actions / messages ----
    exitFullscreen: "Exit Fullscreen",
    fullscreen: "Fullscreen",
    favoriteSuccess: "Saved as a teaching case",
    favoriteFailed: "Failed to save",
    shareFailed: "Share failed",
    commentSuccess: "Comment posted",
    commentFailed: "Failed to post comment",
    examGenerateFailed: "Failed to generate exam",
    examSubmitFailed: "Submission failed",
    wrongBookCleared: "Wrong-answer book cleared",
    favoriteCase: "Save Teaching Case",
    // ---- Statistics ----
    statShared: "Shared",
    statFavorites: "Total Favorites",
    statComments: "Comments",
    // ---- Tabs ----
    tabLibrary: "Case Library",
    tabExam: "Exam Mode",
    tabWrongBook: "Wrong Book",
    // ---- Filters ----
    categories: "Categories",
    difficulty: "Difficulty",
    sharedOnly: "Shared Only",
    resetFilter: "Reset Filters",
    sharedBadge: "Shared",
    // ---- Case actions ----
    share: "Share",
    comment: "Comment",
    deleteConfirm: "Delete this teaching case?",
    // ---- Exam mode ----
    examCount: "Question Count",
    examDifficulty: "Difficulty",
    examStart: "Generate Exam",
    examSubmit: "Submit Answers",
    examRestart: "Restart Exam",
    examEmpty:
      "Configure the number of questions and difficulty to start (case → diagnosis options → scoring → wrong-answer book)",
    examCorrect: "Correct Answers",
    examPassed: "Passed (≥60)",
    examFailed: "Not Passed (≥60)",
    // ---- Wrong-answer book ----
    wrongSaved:
      "The following wrong answers were saved to your wrong-answer book",
    wrongCount: "Wrong Answers",
    wrongClearConfirm: "Clear the wrong-answer book?",
    wrongClear: "Clear Wrong Book",
    wrongEmpty:
      "No wrong answers yet; questions missed in exams are saved automatically",
    wrongTimes: "Wrong {{count}} time(s)",
    wrongAnswer: "Correct Answer",
    // ---- Save teaching case form ----
    caseTitle: "Case Title",
    titlePlaceholder: "e.g. Ground-glass nodule in the right upper lobe",
    examId: "Exam ID (optional)",
    reportId: "Report ID (optional)",
    bodyPartPlaceholder: "e.g. Chest",
    keyPoints: "Key Points (comma-separated)",
    tags: "Tags (comma-separated)",
    // ---- Share / Comment ----
    shareLink: "Share Link",
    shareHint:
      "Scan the QR code or copy the link to view the case details (teaching sharing)",
    noComment: "No comments yet",
    commentPlaceholder: "Share your teaching insights...",
    commentSubmit: "Post",
    // ---- Screencast / lecture ----
    recording: "Recording",
    lecture: "Teaching Recordings",
    newLecture: "New Recording",
    search: "Search recordings...",
    retry: "Retry",
    duration: "Duration",
  },
};

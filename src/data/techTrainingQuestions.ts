/**
 * 影像技师培训题库（Radiographer Training Questions）
 * 供技师培训考试、上岗考核参考
 */
// [v3.0.6.21-2] 演示组卷为确定性排序, 不使用随机数。
import { seededUnit } from "@/utils/deterministicSeed";

export interface TechTrainingQuestion {
  code: string;
  category:
    "影像技术" | "辐射防护" | "解剖基础" | "设备操作" | "患者安全" | "质控规范";
  type: "单选" | "多选" | "判断";
  question: string;
  options: string[];
  answer: number | number[];
  explanation: string;
  difficulty: 1 | 2 | 3;
}

export const TECH_TRAINING_QUESTIONS: TechTrainingQuestion[] = [
  {
    code: "TTQ-001",
    category: "辐射防护",
    type: "单选",
    question: "放射工作人员个人剂量限值（年有效剂量）为多少？",
    options: ["10 mSv", "20 mSv", "50 mSv", "100 mSv"],
    answer: 1,
    explanation:
      "职业照射年有效剂量限值为 20 mSv（5 年平均，任何单年不超过 50 mSv）。",
    difficulty: 1,
  },
  {
    code: "TTQ-002",
    category: "辐射防护",
    type: "单选",
    question: "公众成员年有效剂量限值为多少？",
    options: ["0.5 mSv", "1 mSv", "5 mSv", "10 mSv"],
    answer: 1,
    explanation:
      "公众成员年有效剂量限值为 1 mSv（特殊情况下可达 5 mSv，但 5 年平均不超过 1 mSv）。",
    difficulty: 1,
  },
  {
    code: "TTQ-003",
    category: "辐射防护",
    type: "单选",
    question: "放射防护三原则不包括以下哪项？",
    options: ["正当性", "防护最优化", "剂量限值", "定期体检"],
    answer: 3,
    explanation:
      "放射防护三原则：正当性、防护最优化（ALARA）、剂量限值。定期体检是职业健康监护措施。",
    difficulty: 1,
  },
  {
    code: "TTQ-004",
    category: "辐射防护",
    type: "单选",
    question: "CT 检查的辐射防护中，最有效的患者防护措施是？",
    options: ["增加管电流", "缩小扫描范围", "提高管电压", "减少图像层厚"],
    answer: 1,
    explanation:
      "遵循 ALARA 原则，在满足诊断需求前提下缩小扫描范围是降低患者剂量的最有效措施之一。",
    difficulty: 1,
  },
  {
    code: "TTQ-005",
    category: "辐射防护",
    type: "单选",
    question: "铅围裙的铅当量一般为多少？",
    options: ["0.25 mmPb", "0.35-0.5 mmPb", "1.0 mmPb", "2.0 mmPb"],
    answer: 1,
    explanation:
      "常用铅围裙铅当量为 0.35-0.5 mmPb（0.25 mmPb 用于低剂量区域）。",
    difficulty: 1,
  },
  {
    code: "TTQ-006",
    category: "辐射防护",
    type: "判断",
    question: "妊娠期女性接受腹部 CT 检查时，胎儿辐射剂量主要来源于直接照射。",
    options: ["正确", "错误"],
    answer: 0,
    explanation:
      "胎儿剂量主要来自腹部直接照射区内的散射和直接照射，应尽量避免或采取防护。",
    difficulty: 2,
  },
  {
    code: "TTQ-007",
    category: "辐射防护",
    type: "单选",
    question: "DR（数字 X 线）相对 CR 的主要优势是？",
    options: ["分辨率更高", "成像速度快（即时预览）", "成本更低", "可移动使用"],
    answer: 1,
    explanation:
      "DR 采用直接数字化探测，可即时预览图像，检查效率高于 CR（需 IP 板读取）。",
    difficulty: 1,
  },
  {
    code: "TTQ-008",
    category: "影像技术",
    type: "单选",
    question: "CT 扫描中，减少运动伪影最有效的方法是？",
    options: [
      "增加层厚",
      "屏气配合/缩短扫描时间",
      "降低管电压",
      "使用更大 FOV",
    ],
    answer: 1,
    explanation:
      "患者屏气配合和采用更快的扫描技术（如双源、高螺距）可有效减少运动伪影。",
    difficulty: 1,
  },
  {
    code: "TTQ-009",
    category: "影像技术",
    type: "单选",
    question: "MRI 检查前必须排除的绝对禁忌是？",
    options: ["金属牙冠", "心脏起搏器", "钛合金内固定", "纹身"],
    answer: 1,
    explanation:
      "心脏起搏器是 MRI 绝对禁忌（部分新型兼容起搏器除外），金属牙冠/钛合金通常安全。",
    difficulty: 1,
  },
  {
    code: "TTQ-010",
    category: "设备操作",
    type: "单选",
    question: "CT 球管预热（warm-up）的主要目的是？",
    options: [
      "提高图像分辨率",
      "保护球管，防止热冲击损坏",
      "降低辐射剂量",
      "加快扫描速度",
    ],
    answer: 1,
    explanation: "球管预热使阳极均匀受热，防止突然大电流扫描造成热冲击损坏。",
    difficulty: 2,
  },
  {
    code: "TTQ-011",
    category: "影像技术",
    type: "单选",
    question: "胸部正位片的标准投照体位是？",
    options: ["仰卧位前后位（AP）", "立位后前位（PA）", "侧卧位", "俯卧位"],
    answer: 1,
    explanation: "标准胸片采用立位后前位（PA），心脏放大率小，肺野显示好。",
    difficulty: 1,
  },
  {
    code: "TTQ-012",
    category: "影像技术",
    type: "单选",
    question: "腰椎正位片的中心线应对准？",
    options: ["脐上 2cm", "剑突与脐连线中点", "髂前上棘", "耻骨联合"],
    answer: 1,
    explanation:
      "腰椎正位中心线对准剑突与脐连线中点（约 L3），可较好显示腰椎。",
    difficulty: 2,
  },
  {
    code: "TTQ-013",
    category: "解剖基础",
    type: "单选",
    question: "脑干不包括以下哪个结构？",
    options: ["中脑", "脑桥", "延髓", "小脑"],
    answer: 3,
    explanation: "脑干包括中脑、脑桥、延髓；小脑属于后脑但独立于脑干。",
    difficulty: 1,
  },
  {
    code: "TTQ-014",
    category: "解剖基础",
    type: "单选",
    question: "肝脏的主要供血来源是？",
    options: ["肝动脉（70%）", "门静脉（70-75%）", "肝静脉", "腹腔干（30%）"],
    answer: 1,
    explanation:
      "肝脏血供 70-75% 来自门静脉，25-30% 来自肝动脉（功能性供氧约 50%）。",
    difficulty: 2,
  },
  {
    code: "TTQ-015",
    category: "解剖基础",
    type: "单选",
    question: "肾脏的解剖位置位于？",
    options: ["腹腔前部", "腹膜后间隙", "盆腔", "胸腹腔交界"],
    answer: 1,
    explanation: "肾脏位于腹膜后间隙（T12-L3 水平），右肾略低于左肾。",
    difficulty: 1,
  },
  {
    code: "TTQ-016",
    category: "影像技术",
    type: "单选",
    question: "乳腺钼靶 MLO 位（内外斜位）投照时，X 线束方向为？",
    options: ["头尾向", "内上至外下（45° 斜位）", "外上至内下", "水平侧位"],
    answer: 1,
    explanation:
      "MLO 位为内外斜位，X 线从内上向外下（约 45°），最大化显示乳腺组织和腋尾。",
    difficulty: 2,
  },
  {
    code: "TTQ-017",
    category: "患者安全",
    type: "多选",
    question: "CT 增强检查前需评估的内容包括？",
    options: ["肾功能", "对比剂过敏史", "甲状腺功能亢进（碘剂）", "身高体重"],
    answer: [0, 1, 2],
    explanation:
      "CT 增强前需评估肾功能（造影剂肾病风险）、过敏史、甲亢（碘剂禁忌）；身高体重影响剂量但不是必须评估项。",
    difficulty: 2,
  },
  {
    code: "TTQ-018",
    category: "患者安全",
    type: "单选",
    question: "对比剂过敏性休克的首选处理是？",
    options: ["静脉注射肾上腺素", "口服抗组胺药", "大量补液", "等待自行缓解"],
    answer: 0,
    explanation:
      "过敏性休克首选肌注/静脉肾上腺素（0.3-0.5mg，可重复），同时吸氧、补液、糖皮质激素辅助。",
    difficulty: 2,
  },
  {
    code: "TTQ-019",
    category: "质控规范",
    type: "单选",
    question: "DR 设备日常质控中，应多久进行一次暗电流/一致性检测？",
    options: ["每日", "每周", "每月", "每季度"],
    answer: 0,
    explanation: "DR 探测器应每日进行暗电流和均匀性检测，确保探测器性能稳定。",
    difficulty: 2,
  },
  {
    code: "TTQ-020",
    category: "质控规范",
    type: "单选",
    question: "CT 值（HU）校准中，水的 CT 值应为？",
    options: ["-1000", "0", "+1000", "+40"],
    answer: 1,
    explanation: "水的 CT 值为 0 HU（空气 -1000 HU，致密骨约 +1000 HU）。",
    difficulty: 1,
  },
  {
    code: "TTQ-021",
    category: "影像技术",
    type: "单选",
    question: "MR 扫描中，T1 加权像的主要特点是？",
    options: ["脂肪呈低信号", "脂肪呈高信号", "水呈高信号", "组织间对比差"],
    answer: 1,
    explanation: "T1WI 中脂肪呈高信号（亮），水呈低信号（暗），适合解剖显示。",
    difficulty: 1,
  },
  {
    code: "TTQ-022",
    category: "影像技术",
    type: "单选",
    question: "MR 检查中，幽闭恐惧症患者的处理不包括？",
    options: [
      "心理疏导",
      "镇静药物（医嘱）",
      "改用开放型设备",
      "强制固定患者继续扫描",
    ],
    answer: 3,
    explanation: "应尊重患者感受，采取疏导、镇静或开放设备方案，不能强制扫描。",
    difficulty: 1,
  },
  {
    code: "TTQ-023",
    category: "设备操作",
    type: "单选",
    question: "超声探头使用后的标准消毒方式是？",
    options: [
      "高压蒸汽灭菌",
      "中低水平消毒湿巾擦拭",
      "浸泡福尔马林",
      "紫外线照射",
    ],
    answer: 1,
    explanation:
      "探头按厂家要求使用中低水平消毒（如专用消毒湿巾），避免高压蒸汽损伤。",
    difficulty: 1,
  },
  {
    code: "TTQ-024",
    category: "辐射防护",
    type: "单选",
    question: "儿童 CT 检查的剂量调整原则是？",
    options: [
      "与成人相同",
      "按体重/年龄降低参数",
      "增加扫描次数",
      "使用成人协议即可",
    ],
    answer: 1,
    explanation:
      "儿童应使用专用低剂量协议（按体重调整 kV/mAs），遵循 ALARA 和 Image Gently 原则。",
    difficulty: 1,
  },
  {
    code: "TTQ-025",
    category: "影像技术",
    type: "判断",
    question: "钡剂灌肠检查后，患者应多饮水促进钡剂排出。",
    options: ["正确", "错误"],
    answer: 0,
    explanation: "钡剂不被吸收，多饮水可促进排出，预防便秘和肠梗阻。",
    difficulty: 1,
  },
  {
    code: "TTQ-026",
    category: "解剖基础",
    type: "单选",
    question: "肺门的主要结构排列（前后）为？",
    options: [
      "肺动脉-支气管-肺静脉",
      "支气管-肺动脉-肺静脉",
      "肺静脉-肺动脉-支气管",
      "肺动脉-肺静脉-支气管",
    ],
    answer: 1,
    explanation:
      "肺门前后排列：支气管、肺动脉、肺静脉（B-A-V）；上下排列：肺动脉、支气管、肺静脉。",
    difficulty: 3,
  },
  {
    code: "TTQ-027",
    category: "患者安全",
    type: "判断",
    question: "MR 增强检查前，应询问患者肾功能情况（钆剂）。",
    options: ["正确", "错误"],
    answer: 0,
    explanation:
      "钆对比剂（尤其线性钆）与肾源性系统性纤维化（NSF）相关，重度肾病患者需评估。",
    difficulty: 2,
  },
  {
    code: "TTQ-028",
    category: "设备操作",
    type: "单选",
    question: "DR 探测器表面应避免接触？",
    options: ["无菌巾", "含酒精湿巾", "尖锐物品/重物", "患者皮肤"],
    answer: 2,
    explanation: "探测器表面敏感，尖锐物品和重压会造成损坏。",
    difficulty: 1,
  },
  {
    code: "TTQ-029",
    category: "影像技术",
    type: "单选",
    question: "头颅 CT 扫描基线（OML）是指？",
    options: [
      "眶下缘-外耳道连线",
      "眶外眦-外耳道连线",
      "眉弓-枕骨粗隆连线",
      "鼻根-枕骨连线",
    ],
    answer: 1,
    explanation:
      "OML（眶耳线）：眶外眦至外耳道口连线，为标准扫描基线（改良基线与 OML 平行）。",
    difficulty: 2,
  },
  {
    code: "TTQ-030",
    category: "质控规范",
    type: "单选",
    question: "放射设备验收检测应由谁执行？",
    options: [
      "科室技师自行检测",
      "有资质的第三方检测机构",
      "设备厂家口头确认",
      "不需检测",
    ],
    answer: 1,
    explanation:
      "新设备验收检测必须由有资质的第三方检测机构执行，符合国家标准。",
    difficulty: 1,
  },
  {
    code: "TTQ-031",
    category: "辐射防护",
    type: "单选",
    question: "放射工作人员的职业健康检查频率为？",
    options: ["每半年", "每年", "每两年", "每五年"],
    answer: 1,
    explanation:
      "在岗放射工作人员每年进行职业健康检查（上岗前、在岗期间每年、离岗时）。",
    difficulty: 1,
  },
  {
    code: "TTQ-032",
    category: "影像技术",
    type: "多选",
    question: "乳腺钼靶标准投照位包括？",
    options: ["头尾位（CC）", "内外斜位（MLO）", "侧位（ML/LM）", "腋尾位"],
    answer: [0, 1],
    explanation: "标准筛查投照为 CC + MLO 两个体位；侧位和腋尾位为补充投照。",
    difficulty: 1,
  },
  {
    code: "TTQ-033",
    category: "设备操作",
    type: "单选",
    question: "CT 碘对比剂注射外渗的首发处理是？",
    options: [
      "立即拔针按压",
      "停止注射，抬高患肢，冷敷",
      "继续注射观察",
      "热敷",
    ],
    answer: 1,
    explanation:
      "外渗后应立即停止注射、拔针、抬高患肢、冷敷（24 小时内），严重者外科评估。",
    difficulty: 2,
  },
  {
    code: "TTQ-034",
    category: "解剖基础",
    type: "判断",
    question: "胃的贲门位于十二指肠侧。",
    options: ["正确", "错误"],
    answer: 1,
    explanation: "贲门位于食管与胃交界处（左侧），幽门位于十二指肠侧。",
    difficulty: 1,
  },
  {
    code: "TTQ-035",
    category: "质控规范",
    type: "单选",
    question: "X 线摄影中，SID（源像距）标准为？",
    options: ["90cm", "100cm（标准）", "150cm", "180cm"],
    answer: 1,
    explanation: "常规 X 线摄影 SID 为 100cm（胸部 180cm，乳腺 65cm 特殊）。",
    difficulty: 1,
  },
  {
    code: "TTQ-036",
    category: "影像技术",
    type: "单选",
    question: "胸部侧位片主要观察？",
    options: ["心脏前缘", "气管分叉", "肺门", "肺尖"],
    answer: 0,
    explanation:
      "侧位片主要观察心脏前缘、胸骨后区、后肋膈角、气管分叉等正位片显示欠佳的结构。",
    difficulty: 2,
  },
  {
    code: "TTQ-037",
    category: "患者安全",
    type: "判断",
    question: "孕妇接受腹部超声检查是安全的。",
    options: ["正确", "错误"],
    answer: 0,
    explanation:
      "超声无电离辐射，产科超声是安全的，但需遵循 ALARA 原则控制输出功率。",
    difficulty: 1,
  },
  {
    code: "TTQ-038",
    category: "设备操作",
    type: "单选",
    question: "MRI 机房失超（quench）时，应首先？",
    options: [
      "进入机房处理",
      "立即撤离并通风，禁止点火源",
      "关闭电源",
      "等待自动恢复",
    ],
    answer: 1,
    explanation:
      "失超会释放大量氦气，应撤离人员、通风、禁明火，防止窒息和火灾。",
    difficulty: 2,
  },
  {
    code: "TTQ-039",
    category: "质控规范",
    type: "判断",
    question: "CT 设备应每月进行水模 CT 值准确性测试。",
    options: ["正确", "错误"],
    answer: 0,
    explanation:
      "水模 CT 值校准为常规质控项目（每日空气校准 + 定期水模测试）。",
    difficulty: 2,
  },
  {
    code: "TTQ-040",
    category: "影像技术",
    type: "单选",
    question: "DR 摄影中，滤线栅的作用是？",
    options: ["提高分辨率", "减少散射线", "降低曝光时间", "增强对比剂"],
    answer: 1,
    explanation:
      "滤线栅吸收散射线，提高图像对比度（同时增加剂量，厚部位使用）。",
    difficulty: 1,
  },
  {
    code: "TTQ-041",
    category: "辐射防护",
    type: "单选",
    question: "对于辐射防护，铅橡胶手套的铅当量一般为？",
    options: ["0.1-0.25 mmPb", "0.5 mmPb", "1 mmPb", "2 mmPb"],
    answer: 0,
    explanation: "防护手套铅当量较低（0.1-0.25 mmPb），用于手部低剂量防护。",
    difficulty: 2,
  },
  {
    code: "TTQ-042",
    category: "解剖基础",
    type: "单选",
    question: "四腔心切面（超声）主要显示？",
    options: ["左右心房心室", "主动脉根部", "肺动脉", "下腔静脉"],
    answer: 0,
    explanation:
      "四腔心切面显示左右心房、左右心室四个心腔，用于评估心脏结构和功能。",
    difficulty: 2,
  },
  {
    code: "TTQ-043",
    category: "影像技术",
    type: "单选",
    question: "静脉肾盂造影（IVP）检查前需？",
    options: ["禁食 6-8 小时 + 肠道准备", "大量饮水", "服用对比剂", "无需准备"],
    answer: 0,
    explanation:
      "IVP 前需禁食 6-8 小时和轻度肠道准备（减少肠气干扰），并评估肾功能。",
    difficulty: 2,
  },
  {
    code: "TTQ-044",
    category: "设备操作",
    type: "单选",
    question: "超声仪器调节中，增益（Gain）的作用是？",
    options: [
      "调节探头频率",
      "调节回声信号放大",
      "调节聚焦深度",
      "调节血流速度",
    ],
    answer: 1,
    explanation: "增益控制回声信号的放大程度，影响图像亮度。",
    difficulty: 1,
  },
  {
    code: "TTQ-045",
    category: "患者安全",
    type: "多选",
    question: "放射检查前患者身份核对应包含？",
    options: ["姓名", "出生日期", "住院号/病历号", "检查部位"],
    answer: [0, 1, 2, 3],
    explanation:
      "检查前必须核对患者身份（至少两种标识）和检查部位，防止张冠李戴。",
    difficulty: 1,
  },
  {
    code: "TTQ-046",
    category: "辐射防护",
    type: "判断",
    question: "照射野应尽量扩大以包含更多解剖结构。",
    options: ["正确", "错误"],
    answer: 1,
    explanation:
      "照射野应在满足诊断需求前提下尽量缩小（准直），遵循 ALARA 原则。",
    difficulty: 1,
  },
  {
    code: "TTQ-047",
    category: "影像技术",
    type: "单选",
    question: "CT 薄层扫描（1mm）相比厚层（5mm）的优势是？",
    options: [
      "辐射剂量更低",
      "空间分辨率更高（利于小病灶/MPR）",
      "扫描时间更短",
      "噪声更低",
    ],
    answer: 1,
    explanation: "薄层扫描空间分辨率高，利于小病灶检出和多平面重建（MPR/3D）。",
    difficulty: 1,
  },
  {
    code: "TTQ-048",
    category: "质控规范",
    type: "单选",
    question: "放射科质控中，废片率应控制在？",
    options: ["<2%", "<5%", "<10%", "<15%"],
    answer: 0,
    explanation: "数字化时代废片率应低于 2%（传统胶片时代 ≤5%）。",
    difficulty: 2,
  },
  {
    code: "TTQ-049",
    category: "解剖基础",
    type: "判断",
    question: "脾脏是腹膜内位器官。",
    options: ["正确", "错误"],
    answer: 0,
    explanation: "脾脏为腹膜内位器官（被腹膜覆盖），位于左上腹。",
    difficulty: 2,
  },
  {
    code: "TTQ-050",
    category: "设备操作",
    type: "单选",
    question: "CT 扫描床的承重限制约为？",
    options: ["100kg", "150-200kg", "250-300kg", "500kg"],
    answer: 1,
    explanation: "CT 床承重一般 150-200kg（不同厂家不同），超重患者需评估。",
    difficulty: 2,
  },
];

export function getQuestionsByCategory(
  category: TechTrainingQuestion["category"],
): TechTrainingQuestion[] {
  return TECH_TRAINING_QUESTIONS.filter((q) => q.category === category);
}

export function getQuestionsByDifficulty(
  difficulty: 1 | 2 | 3,
): TechTrainingQuestion[] {
  return TECH_TRAINING_QUESTIONS.filter((q) => q.difficulty === difficulty);
}

export function generateExamPaper(
  count: number,
  categories?: TechTrainingQuestion["category"][],
): TechTrainingQuestion[] {
  let pool = TECH_TRAINING_QUESTIONS;
  if (categories && categories.length > 0) {
    pool = pool.filter((q) => categories.includes(q.category));
  }
  const shuffled = [...pool].sort(
    (a, b) =>
      seededUnit(`tech-exam:${a.code}`) - seededUnit(`tech-exam:${b.code}`),
  );
  return shuffled.slice(0, Math.min(count, shuffled.length));
}

export function checkAnswer(
  question: TechTrainingQuestion,
  selected: number | number[],
): boolean {
  if (question.type === "多选") {
    const a = Array.isArray(question.answer)
      ? question.answer.sort().join(",")
      : String(question.answer);
    const s = Array.isArray(selected)
      ? selected.sort().join(",")
      : String(selected);
    return a === s;
  }
  return question.answer === selected;
}

export const TECH_TRAINING_STATS: {
  category: TechTrainingQuestion["category"];
  count: number;
}[] = [
  "影像技术",
  "辐射防护",
  "解剖基础",
  "设备操作",
  "患者安全",
  "质控规范",
].map((c) => ({
  category: c as TechTrainingQuestion["category"],
  count: TECH_TRAINING_QUESTIONS.filter((q) => q.category === c).length,
}));

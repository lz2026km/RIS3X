// ============================================================
// G005 放射科RIS系统 v3.0.6.11-99 Wave 10C - 对比剂方案库
// 碘对比剂 12 方案 / 钆对比剂 8 方案 / 过敏反应分级处理
// ============================================================

type ContrastType = "碘" | "钆" | "钡" | "超声微泡";

interface ContrastAgent {
  id: string;
  name: string;
  type: ContrastType;
  /** 商品名/通用名 */
  genericName: string;
  /** 浓度 */
  concentration: string;
  /** 渗透压类型 */
  osmolality: "高渗" | "低渗" | "等渗" | "—";
  /** 适应证 */
  indications: string;
  /** 注意事项 */
  precautions: string;
}

export const CONTRAST_AGENTS: ContrastAgent[] = [
  {
    id: "CA-01",
    name: "碘海醇（欧乃派克）",
    genericName: "Iohexol",
    type: "碘",
    concentration: "300/350mgI/mL",
    osmolality: "低渗",
    indications: "CT增强、血管造影、尿路造影",
    precautions: "肾功能不全（eGFR<30）禁用；甲亢危象禁用",
  },
  {
    id: "CA-02",
    name: "碘帕醇（碘必乐）",
    genericName: "Iopamidol",
    type: "碘",
    concentration: "300/370mgI/mL",
    osmolality: "低渗",
    indications: "CT增强、冠脉造影、椎管造影",
    precautions: "肝肾功能不全者慎用",
  },
  {
    id: "CA-03",
    name: "碘普罗胺（优维显）",
    genericName: "Iopromide",
    type: "碘",
    concentration: "300/370mgI/mL",
    osmolality: "低渗",
    indications: "CT增强（含冠脉CTA）、DSA",
    precautions: "嗜铬细胞瘤患者注意血压波动",
  },
  {
    id: "CA-04",
    name: "碘佛醇（安射力）",
    genericName: "Ioversol",
    type: "碘",
    concentration: "320/350mgI/mL",
    osmolality: "低渗",
    indications: "CT增强、血管造影",
    precautions: "心衰患者限制容量",
  },
  {
    id: "CA-05",
    name: "碘克沙醇（威视派克）",
    genericName: "Iodixanol",
    type: "碘",
    concentration: "270/320mgI/mL",
    osmolality: "等渗",
    indications: "高危患者（肾功能不全、糖尿病肾病）CT增强",
    precautions: "等渗对肾损伤较小，费用较高",
  },
  {
    id: "CA-06",
    name: "钆喷酸葡胺（马根维显）",
    genericName: "Gadopentetate Dimeglumine",
    type: "钆",
    concentration: "0.5mmol/mL",
    osmolality: "高渗",
    indications: "颅脑、脊柱、全身MR增强",
    precautions: "线性钆剂：严重肾功能不全禁用（NSF风险）",
  },
  {
    id: "CA-07",
    name: "钆特酸葡胺（多它灵）",
    genericName: "Gadoterate Meglumine",
    type: "钆",
    concentration: "0.5mmol/mL",
    osmolality: "等渗",
    indications: "MR增强各部位（大环类，稳定性好）",
    precautions: "NSF风险低；仍按肾功能评估",
  },
  {
    id: "CA-08",
    name: "钆布醇（加乐显）",
    genericName: "Gadobutrol",
    type: "钆",
    concentration: "1.0mmol/mL",
    osmolality: "等渗",
    indications: "中枢神经、血管MRA（高浓度）",
    precautions: "高浓度可减半注射量",
  },
  {
    id: "CA-09",
    name: "钆塞酸二钠（普美显）",
    genericName: "Gadoxetic Acid",
    type: "钆",
    concentration: "0.25mmol/mL",
    osmolality: "高渗",
    indications: "肝脏MR（动脉期+20分钟肝胆期）",
    precautions: "肝胆期延迟20分钟扫描",
  },
  {
    id: "CA-10",
    name: "硫酸钡混悬液",
    genericName: "Barium Sulfate",
    type: "钡",
    concentration: "100-250%W/V",
    osmolality: "—",
    indications: "消化道造影（食管、胃、小肠、结肠）",
    precautions: "消化道穿孔禁用（改用碘水）；肠梗阻慎用",
  },
  {
    id: "CA-11",
    name: "碘水对比剂（口服）",
    genericName: "Water-soluble (Oral)",
    type: "碘",
    concentration: "稀释至1-2%",
    osmolality: "低渗",
    indications: "腹部CT胃肠道充盈、消化道穿孔者替代钡剂",
    precautions: "口服总量500-1000mL，分次服入",
  },
  {
    id: "CA-12",
    name: "六氟化硫微泡（声诺维）",
    genericName: "Sulfur Hexafluoride",
    type: "超声微泡",
    concentration: "8μL/mL混悬",
    osmolality: "—",
    indications: "超声造影（肝脏、心腔、血管）",
    precautions: "右向左分流严重者禁用",
  },
]; // ============================================================
// 3. 对比剂过敏反应分级处理流程（4 级）
// ============================================================

type AllergyGrade = 1 | 2 | 3 | 4;

interface AllergyTreatment {
  grade: AllergyGrade;
  name: string;
  /** 发生时间 */
  onset: string;
  /** 临床表现 */
  symptoms: string[];
  /** 处理措施 */
  treatment: string[];
  /** 用药方案 */
  medication: string;
  /** 是否需住院 */
  hospitalization: string;
}

export const CONTRAST_ALLERGY_TREATMENT: AllergyTreatment[] = [
  {
    grade: 1,
    name: "轻度反应",
    onset: "注药后5-30分钟（多为即刻）",
    symptoms: ["轻度荨麻疹/瘙痒", "局限性红斑", "恶心呕吐", "打喷嚏/鼻塞"],
    treatment: [
      "立即停止注射（如仍在注射）",
      "保持静脉通路通畅",
      "观察生命体征30分钟",
      "症状缓解后记录并报告",
    ],
    medication: "苯海拉明25-50mg口服或肌注（必要时）；观察为主",
    hospitalization: "一般无需住院，观察至症状缓解",
  },
  {
    grade: 2,
    name: "中度反应",
    onset: "注药后数分钟内",
    symptoms: [
      "弥漫性荨麻疹",
      "面部/喉头轻度水肿",
      "支气管痉挛（喘鸣）",
      "心动过速或过缓",
      "血压轻度下降",
    ],
    treatment: [
      "停止注射，保持呼吸道通畅",
      "高流量吸氧（6-10L/min）",
      "面罩通气必要时",
      "建立第二条静脉通路",
      "持续监护（血压/心率/血氧）",
    ],
    medication:
      "肾上腺素0.3-0.5mg（1:1000）肌注，可重复；异丙嗪25mg肌注；β2激动剂吸入（沙丁胺醇）",
    hospitalization: "观察6-12小时，症状缓解后可离院；有喉头水肿倾向者收入院",
  },
  {
    grade: 3,
    name: "重度反应",
    onset: "注药后即刻至数分钟",
    symptoms: [
      "严重喉头水肿",
      "严重支气管痉挛/呼吸窘迫",
      "低血压（收缩压<80mmHg）",
      "意识模糊",
      "严重心动过缓/心动过速",
    ],
    treatment: [
      "立即呼叫急救团队（999/急诊）",
      "头低脚高位（Trendelenburg位）",
      "高流量吸氧+必要时气管插管",
      "快速补液（晶体液1000-2000mL）",
      "转运至抢救室",
    ],
    medication:
      "肾上腺素0.5mg（1:1000）肌注即刻；必要时静脉泵入；激素甲泼尼龙125-250mg iv；氨茶碱必要时",
    hospitalization: "必须住院观察治疗",
  },
  {
    grade: 4,
    name: "过敏性休克/心跳呼吸骤停",
    onset: "注药后即刻",
    symptoms: ["血压测不出", "意识丧失", "呼吸停止", "心跳骤停", "紫绀"],
    treatment: [
      "启动心肺复苏（CPR）流程",
      "立即呼叫急诊抢救",
      "肾上腺素1mg（1:10000）静推，每3-5分钟重复",
      "气管插管/机械通气",
      "持续心肺复苏直至抢救团队到达",
    ],
    medication:
      "肾上腺素为一线药物；抗组胺药和激素为二线；大剂量晶体液快速补液",
    hospitalization: "收入ICU监护治疗",
  },
];

// ============================================================
// 4. 注射前筛查与风险告知
// ============================================================

interface ContrastScreeningItem {
  id: string;
  item: string;
  type: "询问" | "检查" | "告知";
  detail: string;
  action: string;
}

export const CONTRAST_SCREENING_ITEMS: ContrastScreeningItem[] = [
  {
    id: "CS-01",
    item: "过敏史询问",
    type: "询问",
    detail: "既往碘/钆对比剂过敏史、药物/食物过敏史（海鲜、乳胶）",
    action: "有中重度过敏史者预防用药或选择替代检查",
  },
  {
    id: "CS-02",
    item: "肾功能评估",
    type: "检查",
    detail: "eGFR：碘剂<30禁用；30-45慎用；钆剂大环类<30慎用、线性禁用",
    action: "高危者48小时内检测血肌酐",
  },
  {
    id: "CS-03",
    item: "甲状腺功能",
    type: "询问",
    detail: "甲亢病史、Graves病、甲状腺结节",
    action: "活动性甲亢禁用碘对比剂",
  },
  {
    id: "CS-04",
    item: "哮喘史",
    type: "询问",
    detail: "严重支气管哮喘者反应风险增高",
    action: "预防用药：泼尼松+苯海拉明",
  },
  {
    id: "CS-05",
    item: "妊娠哺乳状态",
    type: "询问",
    detail: "孕妇权衡获益；哺乳期24-48小时暂停哺乳（碘剂）",
    action: "记录知情同意；与产科共同决策",
  },
  {
    id: "CS-06",
    item: "二甲双胍使用",
    type: "询问",
    detail: "糖尿病服用二甲双胍者",
    action: "eGFR<30时停药48小时；常规者扫描后48小时再服",
  },
  {
    id: "CS-07",
    item: "多发性骨髓瘤",
    type: "询问",
    detail: "免疫球蛋白异常者（含万珂治疗）",
    action: "充分水化；必要时等渗剂",
  },
  {
    id: "CS-08",
    item: "心衰/容量负荷",
    type: "询问",
    detail: "NYHA III-IV级心衰、肺水肿史",
    action: "控制总量，减慢流速，监护",
  },
  {
    id: "CS-09",
    item: "知情同意签署",
    type: "告知",
    detail: "对比剂种类、剂量、风险（过敏/肾损伤）及替代方案",
    action: "签署《对比剂使用知情同意书》",
  },
  {
    id: "CS-10",
    item: "注射前准备",
    type: "检查",
    detail: "空腹4小时（防呕吐误吸）、预留静脉通路（20G以上）、排空膀胱",
    action: "备齐急救药品及设备（肾上腺素、氧气、除颤仪）",
  },
];

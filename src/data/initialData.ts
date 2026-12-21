// G005 放射科RIS系统 - 模拟数据 v3.0.3.31
// 包含：预约记录、医保审核、患者随访、设备维保合同、临床数据同步、影像会诊

import { formatDate } from "./simulationStore";
import { resolvePatientId } from "./master/idAlias";
import { makeRng } from "./_generators/deterministicSeed";
import { INITIAL_DATA } from "./initialData.generated";
import type { RadiologyExam as CanonicalRadiologyExam } from "../types";
const data = INITIAL_DATA as Record<string, unknown>;

const rng = makeRng("initialData");

// ==================== 类型定义 ====================

/**
 * 预约记录
 *
 * 表示一次放射检查预约的完整生命周期数据,涵盖登记 → 报到 → 检查 → 取消/旷到
 * 全流程的状态变迁。预约由临床科室发起,经放射科审核后分配到具体设备/检查室。
 *
 * 典型字段语义:
 * - `modality` / `bodyPart` 决定检查室排程与设备资源占用
 * - `priority` 影响排程算法权重(危重 > 紧急 > 普通)
 * - `registrationType` 用于医保/费用结算分流
 */
export interface AppointmentRecord {
  id: string;
  patientId: string;
  patientName: string;
  gender: "男" | "女";
  age: number;
  phone: string;
  idCard: string;
  examItemId: string;
  examItemName: string;
  modality: "CT" | "MR" | "DR" | "DSA" | "MG" | "PET-CT" | "SPECT-CT" | "US";
  bodyPart: string;
  examDate: string;
  examTime: string;
  deviceId: string;
  deviceName: string;
  roomId: string;
  roomName: string;
  referringDoctorId: string;
  referringDoctorName: string;
  clinicalDiagnosis: string;
  notes: string;
  status: "待确认" | "已确认" | "已报到" | "已检查" | "已取消" | "旷到";
  priority: "普通" | "紧急" | "危重";
  registrationType: "门诊" | "住院" | "体检" | "急诊";
  createdAt: string;
}

/**
 * 医保审核记录
 *
 * 描述一次医保用药/检查项目的审核流:医生开具 → 提交医保办 → 审核员给出结论。
 * 主要用于增强 CT/MRI 对比剂、抗凝药物等高费用项目的合理性审查,
 * 避免超适应症用药与医保拒付风险。
 */
export interface InsuranceAuditRecord {
  id: string;
  patientName: string;
  patientId: string;
  examType: "CT增强" | "MRI增强" | "DSA手术";
  examItem: string;
  drugName: string;
  drugCategory: "CT对比剂" | "MRI对比剂" | "抗凝药物";
  drugSpec: string;
  restriction: string;
  reason: string;
  submitTime: string;
  submitDept: string;
  urgency: "高" | "中" | "低";
  result?: "通过" | "拒绝" | "补充资料";
  auditor?: string;
  auditTime?: string;
  auditNotes?: string;
}

/**
 * 患者随访记录
 *
 * 描述放射检查后的随访预约与执行情况,常用于:
 * - 早期肺癌筛查低剂量 CT 复查
 * - 肿瘤治疗评估(RECIST)
 * - 对比剂不良反应追踪
 *
 * 通过 `nextFollowUpDate` + `status` 字段驱动提醒工作流。
 */
export interface FollowUpRecord {
  id: string;
  patientId: string;
  patientName: string;
  gender: "男" | "女";
  age: number;
  phone: string;
  examType: string;
  examItemName: string;
  examDate: string;
  followUpType:
    | "对比剂反应"
    | "肿瘤复查"
    | "早期肺癌跟踪"
    | "治疗评估"
    | "术后复查"
    | "介入治疗后评估";
  nextFollowUpDate: string;
  status: "待随访" | "进行中" | "已完成" | "逾期";
  reaction?: "无反应" | "轻度" | "中度" | "重度";
  notes: string;
  referringDoctor: string;
  department: string;
  createdAt: string;
}

/**
 * 设备维保合同
 *
 * 描述影像设备(CT/MR/DR/DSA 等)与第三方维保公司之间的服务合同,
 * 包含合同周期、保修金额、付款状态、服务等级(SLA)、续约历史。
 *
 * `serviceLevel` 影响响应时效:
 * - 标准:48h
 * - 高级:24h
 * - 白金:4h(7×24)
 */
export interface DeviceMaintenanceContract {
  id: string;
  contractNo: string;
  deviceId: string;
  deviceName: string;
  deviceModel: string;
  serialNumber: string;
  company: string;
  contactPerson: string;
  contactTel: string;
  startDate: string;
  endDate: string;
  amount: number;
  paymentStatus: "已付款" | "待付款" | "已逾期";
  coverage: string;
  serviceLevel: "标准" | "高级" | "白金";
  renewHistory: { year: number; amount: number; status: string }[];
  createdAt: string;
}

export interface ClinicalSyncRecord {
  id: string;
  systemName: string;
  systemCode: "HIS" | "EMR" | "LIS" | "PACS" | "RIS";
  recordType: string;
  patientId: string;
  patientName: string;
  dataContent: string;
  syncTime: string;
  status: "同步中" | "已同步" | "失败" | "待同步";
  errorMessage?: string;
  retryCount: number;
  lastRetryTime?: string;
  dataVolume: string;
  sourceDept: string;
}

/**
 * 影像会诊记录
 *
 * 描述一次放射科会诊流:申请科室 → 放射科接诊 → 院内 MDT 或跨院远程会诊。
 * `consultationType` 决定流转路径:
 * - `MDT`:多学科联合诊疗,通常需要提前 24h 召集
 * - `疑难病例`:科内专家会诊
 * - `远程会诊`:通过 DICOM 跨院调阅 + 视频会议
 * - `二次意见`:患者主动申请的院外专家评审
 */
export interface ConsultationRecord {
  id: string;
  consultationNo: string;
  patientName: string;
  patientId: string;
  gender: "男" | "女";
  age: number;
  examType: string;
  examItemName: string;
  requestDept: string;
  requestDoctor: string;
  targetHospital?: string;
  targetDoctor?: string;
  consultationType: "MDT" | "疑难病例" | "远程会诊" | "二次意见";
  urgency: "紧急" | "普通";
  status: "待回复" | "已回复" | "已拒绝" | "进行中" | "已完成";
  requestTime: string;
  completedTime?: string;
  diagnosis?: string;
  opinion?: string;
  remarks?: string;
}

// ==================== 扩展数据类型（本文件数据常量使用） ====================

export interface RadiologyExam {
  id: string;
  patientId: string;
  patientName: string;
  gender: "男" | "女";
  age: number;
  patientType: string;
  examItemId: string;
  examItemName: string;
  modality: string;
  bodyPart: string;
  examDate: string;
  examTime: string;
  priority: string;
  clinicalDiagnosis: string;
  clinicalHistory: string;
  examIndications: string;
  relevantLabResults: string;
  technologistId: string;
  technologistName: string;
  deviceId: string;
  deviceName: string;
  roomId: string;
  roomName: string;
  status: string;
  accessionNumber: string;
  imagesAcquired: number;
  createdTime: string;
  updatedTime: string;
}

export interface ExamExecution {
  id: string;
  examId: string;
  technologistId: string;
  technologistName: string;
  startTime: string;
  endTime: string;
  duration: number;
  dose: number;
  imagesAcquired: number;
  quality: string;
  notes: string;
  deviceId: string;
  deviceName: string;
}

export interface QueueCallItem {
  id: string;
  queueNum: string;
  patientId: string;
  patientName: string;
  gender: string;
  age: number;
  modality: string;
  examItemName: string;
  examRoom: string;
  roomId: string;
  status: "等待中" | "已呼叫" | "检查中" | "已完成" | "跳过";
  registerTime: string;
  waitMinutes: number;
  priority: "普通" | "紧急" | "危重";
  patientType: "急诊" | "住院" | "门诊" | "体检";
  calledCount: number;
  lastCalledTime: string;
}

export interface CriticalValue {
  id: string;
  reportId: string;
  examId: string;
  patientId: string;
  patientName: string;
  modality: string;
  examItemName: string;
  criticalFinding: string;
  findingDetails: string;
  severity: "高危" | "危急";
  reportedBy: string;
  reportedByName: string;
  reportedTime: string;
  receivingDoctorId: string;
  receivingDoctorName: string;
  receivingTime: string;
  acknowledged: boolean;
  status: string;
}

export interface Consultation {
  id: string;
  reportId: string;
  examId: string;
  patientId: string;
  patientName: string;
  modality: string;
  examItemName: string;
  requestingDoctorId: string;
  requestingDoctorName: string;
  requestingDepartment: string;
  consultedDoctorId: string;
  consultedDoctorName: string;
  consultedDepartment: string;
  consultationType: string; // 疑难病例 | MDT | 远程会诊 | 二次意见 (后端返回字符串)
  status: string;
  requestTime: string;
  responseTime: string;
  requestReason: string;
  responseContent: string;
  isRemote: boolean;
  // 列表/编辑弹窗读取的扩展字段 (后端详情可能附带)
  bodyPart?: string;
  priority?: string;
  type: string;
}

export interface ReportTemplate {
  id: string;
  name: string;
  category: string;
  modality: string;
  bodyPart: string;
  level: "default" | "dept" | "personal";
  content: string;
  createdBy: string;
  updatedAt: string;
}

export interface TermLibrary {
  id: string;
  category: string;
  term: string;
  count: number;
  standardReport: string;
}

export interface DailyStatistics {
  date: string;
  modality: string;
  totalExams: number;
  completedReports: number;
  pendingReports: number;
  criticalValues: number;
  avgReportTime: number;
}

export interface ExamRoom {
  id: string;
  name: string;
  roomNumber: string;
  modality: string[];
  deviceId: string;
  deviceName: string;
  status: "空闲" | "使用中" | "维护中";
  currentPatient?: string;
  todaysBookings: number;
}

// ==================== 辅助函数：生成相对日期 ====================
function getRelativeDate(daysAgo: number): Date {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  return date;
}

function getRelativeDateStr(daysAgo: number): string {
  return formatDate(getRelativeDate(daysAgo));
}

function randomElement<T>(arr: T[]): T {
  return arr[Math.floor(rng() * arr.length)] as T;
}

function randomInt(min: number, max: number): number {
  return Math.floor(rng() * (max - min + 1)) + min;
}

// ==================== 数据池 ====================
const FIRST_NAMES = [
  "张",
  "王",
  "李",
  "刘",
  "陈",
  "杨",
  "黄",
  "赵",
  "周",
  "吴",
  "徐",
  "孙",
  "马",
  "朱",
  "胡",
  "郭",
  "林",
  "何",
  "高",
  "许",
  "徐",
  "罗",
  "郑",
  "梁",
  "谢",
  "韩",
  "唐",
  "冯",
  "于",
  "董",
  "潘",
  "袁",
  "蔡",
  "余",
  "叶",
  "苏",
  "魏",
  "吕",
  "丁",
  "邓",
  "沈",
  "彭",
  "萧",
  "尹",
  "姚",
  "邹",
  "童",
  "陆",
  "冉",
  "钱",
  "伍",
];
const LAST_NAMES = [
  "伟",
  "芳",
  "明",
  "洋",
  "静",
  "勇",
  "磊",
  "丽",
  "强",
  "敏",
  "涛",
  "燕",
  "超",
  "琳",
  "鹏",
  "芳",
  "峰",
  "婷",
  "建",
  "刚",
  "辉",
  "华",
  "红",
  "超",
  "婷",
  "龙",
  "云",
  "梅",
  "勇",
  "洁",
  "芬",
  "芝",
  "丹",
  "萍",
  "红",
  "娟",
  "军",
  "杰",
  "波",
  "涛",
  "玲",
  "秀",
  "英",
  "兰",
  "桂",
  "英",
  "敏",
  "杰",
  "鑫",
  "宇",
  "怡",
  "嘉",
  "欣",
  "琪",
  "萱",
];

const DOCTORS = [
  "李建国",
  "赵红",
  "孙强",
  "周婷",
  "吴磊",
  "郑浩",
  "王芳",
  "刘海",
  "高峰",
  "林梅",
  "崔勇",
  "彭磊",
  "龙云",
  "徐静",
  "肖强",
  "白霞",
  "谭伟",
  "蒋丽",
  "汤敏",
  "贺勇",
  "马骏",
  "杨帆",
  "杨志远",
  "杨晓燕",
  "徐志明",
  "徐建国",
  "徐秀英",
  "徐涛",
  "徐勇",
  "徐磊",
];

const CLINICAL_DIAGNOSES = [
  "咳嗽待查",
  "头痛头晕",
  "肝占位待查",
  "乳腺结节复查",
  "腰痛待查",
  "冠心病待排",
  "胸痛待查",
  "膝关节损伤",
  "前列腺癌筛查",
  "乳腺癌筛查",
  "颈椎病",
  "骨折复查",
  "肝血管瘤",
  "脑动脉瘤待排",
  "甲状腺结节",
  "肿瘤分期",
  "骨转移筛查",
  "心肌病",
  "结肠息肉随访",
  "肺炎",
  "肺结节",
  "脑梗死",
  "胆结石",
  "肾结石",
  "胰腺炎",
  "阑尾炎",
  "肠梗阻",
  "消化道穿孔",
  "腹膜炎",
  "胸腔积液",
  "气胸",
  "肺不张",
  "支气管扩张",
  "肺气肿",
  "肝硬化",
  "脂肪肝",
  "胆囊炎",
  "肾囊肿",
  "膀胱癌",
  "前列腺增生",
  "子宫肌瘤",
  "卵巢囊肿",
  "脑血管畸形",
  "脑出血",
  "蛛网膜下腔出血",
  "颈动脉狭窄",
  "主动脉夹层",
  "深静脉血栓",
  "肺栓塞",
];

const STATUSES = ["待确认", "已确认", "已报到", "已检查", "已取消", "旷到"];
const PRIORITIES = ["普通", "普通", "普通", "紧急", "危重"]; // 加权概率
const REGISTRATION_TYPES = ["门诊", "门诊", "门诊", "住院", "体检", "急诊"];

// ==================== 检查项目字典（50+项） ====================

/**
 * 检查项目字典(50+ 项,涵盖 CT/MR/DR/DSA/超声/乳腺/核医学等)
 *
 * 用于:
 * - 工作列表开单下拉
 * - 费用/医保计费基础
 * - 检查室资源匹配(`modality` 字段)
 * - 预约时长预估(`duration` 字段,单位:分钟)
 */
export const EXAM_ITEMS_DICT = data.EXAM_ITEMS_DICT as {
  id: string;
  name: string;
  modality: string;
  bodyPart: string;
  price: number;
  duration: number;
}[];

// ==================== 设备数据（10台） ====================
export const DEVICE_DATA = data.DEVICE_DATA as {
  id: string;
  name: string;
  modality: string;
  manufacturer: string;
  model: string;
  location: string;
  status: string;
}[];

// ==================== 检查室数据 ====================
export const EXAM_ROOMS_DATA = data.EXAM_ROOMS_DATA as {
  id: string;
  name: string;
  modality: string[];
  deviceId: string;
}[];

// ==================== 用户角色权限矩阵（5种角色） ====================
export const ROLE_PERMISSIONS = data.ROLE_PERMISSIONS as {
  医生: {
    menus: string[];
    buttons: string[];
    examActions: string[];
    reportActions: string[];
    canAudit: boolean;
    canManageTemplates: boolean;
  };
  技师: {
    menus: string[];
    buttons: string[];
    examActions: string[];
    reportActions: string[];
    canAudit: boolean;
    canManageTemplates: boolean;
  };
  护士: {
    menus: string[];
    buttons: string[];
    examActions: string[];
    reportActions: string[];
    canAudit: boolean;
    canManageTemplates: boolean;
  };
  管理员: {
    menus: string[];
    buttons: string[];
    examActions: string[];
    reportActions: string[];
    canAudit: boolean;
    canManageTemplates: boolean;
  };
  主任: {
    menus: string[];
    buttons: string[];
    examActions: string[];
    reportActions: string[];
    canAudit: boolean;
    canManageTemplates: boolean;
  };
};

// ==================== 200+条预约记录生成 ====================
function generateAppointmentRecords(): AppointmentRecord[] {
  const records: AppointmentRecord[] = [];

  for (let i = 1; i <= 220; i++) {
    const firstName = randomElement(FIRST_NAMES);
    const lastName = randomElement(LAST_NAMES);
    const name = firstName + lastName;
    const gender = rng() > 0.5 ? "男" : "女";
    const age = randomInt(18, 85);
    const phone = `1${randomInt(3, 9)}${String(randomInt(1000, 9999))}${String(randomInt(1000, 9999))}`;
    const idCard = `${randomInt(110000, 659999)}${randomInt(1950, 2005)}${String(randomInt(1, 12)).padStart(2, "0")}${String(randomInt(1, 28)).padStart(2, "0")}${randomInt(1000, 9999)}`;

    const examItem = randomElement(EXAM_ITEMS_DICT);
    const device = randomElement(DEVICE_DATA);
    const room =
      EXAM_ROOMS_DATA.find((r) => r.deviceId === device.id) ||
      EXAM_ROOMS_DATA[0]!;
    const doctor = randomElement(DOCTORS);

    const daysAgo = randomInt(-7, 30); // 过去7天到未来30天
    const examDate = getRelativeDateStr(daysAgo);
    const hour = randomInt(7, 18);
    const minute = randomInt(0, 5) * 10;
    const examTime = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;

    const status = randomElement(STATUSES);
    const priority = randomElement(PRIORITIES);
    const regType = randomElement(REGISTRATION_TYPES);

    const createdDaysAgo = randomInt(1, 60);
    const createdDate = getRelativeDate(createdDaysAgo);
    const createdAt = `${formatDate(createdDate)} ${String(randomInt(8, 18)).padStart(2, "0")}:${String(randomInt(0, 5) * 10).padStart(2, "0")}:${String(randomInt(0, 5) * 10).padStart(2, "0")}`;

    records.push({
      id: `APT-${String(i).padStart(4, "0")}`,
      patientId: resolvePatientId(`P2026${String(i).padStart(5, "0")}`),
      patientName: name,
      gender: gender as "男" | "女",
      age,
      phone,
      idCard,
      examItemId: examItem.id,
      examItemName: examItem.name,
      modality: examItem.modality as AppointmentRecord["modality"],
      bodyPart: examItem.bodyPart,
      examDate,
      examTime,
      deviceId: device.id,
      deviceName: device.name,
      roomId: room.id,
      roomName: room.name,
      referringDoctorId: `D${String(randomInt(1, 30)).padStart(3, "0")}`,
      referringDoctorName: doctor,
      clinicalDiagnosis: randomElement(CLINICAL_DIAGNOSES),
      notes: rng() > 0.7 ? "需空腹" : rng() > 0.5 ? "需家属陪同" : "",
      status: status as AppointmentRecord["status"],
      priority: priority as AppointmentRecord["priority"],
      registrationType: regType as AppointmentRecord["registrationType"],
      createdAt,
    });
  }

  return records;
}

export const APPOINTMENT_RECORDS = generateAppointmentRecords();

// ==================== 100条患者数据 ====================
/** 患者基础档案 (演示数据 PatientRecord) */
interface PatientRecord {
  id: string;
  name: string;
  gender: "男" | "女";
  age: number;
  phone: string;
  idCard: string;
  address: string;
  patientType: string;
  primaryDiagnosis: string;
  allergyHistory: string;
}

function generatePatientRecords() {
  const patients: PatientRecord[] = [];

  for (let i = 1; i <= 100; i++) {
    const firstName = randomElement(FIRST_NAMES);
    const lastName = randomElement(LAST_NAMES);
    const name = firstName + lastName;
    const gender = rng() > 0.5 ? "男" : "女";
    const age = randomInt(18, 90);
    const phone = `1${randomInt(3, 9)}${String(randomInt(1000, 9999))}${String(randomInt(1000, 9999))}`;
    const idCard = `${randomInt(110000, 659999)}${randomInt(1950, 2005)}${String(randomInt(1, 12)).padStart(2, "0")}${String(randomInt(1, 28)).padStart(2, "0")}${randomInt(1000, 9999)}`;

    const allergies = ["无", "青霉素", "碘对比剂", "海鲜", "花粉", "尘螨"];
    const patientType = randomElement(["门诊", "住院", "体检", "急诊"]);
    const primaryDiagnosis = randomElement(CLINICAL_DIAGNOSES);
    const address = `${randomElement(["上海市", "北京市", "广州市", "深圳市"])}${randomElement(["浦东新区", "徐汇区", "海淀区", "天河区", "朝阳区"])}`;

    patients.push({
      id: `P2026${String(i).padStart(5, "0")}`,
      name,
      gender,
      age,
      phone,
      idCard,
      address,
      patientType,
      primaryDiagnosis,
      allergyHistory: randomElement(allergies),
    });
  }

  return patients;
}

/** @deprecated 原用 P2026xxxxx 格式与 master Pxxxxx 不互通；现在 APPOINTMENT_RECORDS.patientId 已统一经 resolvePatientId() 映射进 master P000001-P049700（见 src/data/master/idAlias.ts），本集合仅作 fallback */
export const PATIENT_RECORDS = generatePatientRecords();

// ==================== 15条医保审核记录 ====================
export const INSURANCE_AUDIT_RECORDS: InsuranceAuditRecord[] = [
  {
    id: "INS-001",
    patientName: "张伟",
    patientId: "P202600001",
    examType: "CT增强",
    examItem: "胸部CT增强",
    drugName: "碘海醇注射液",
    drugCategory: "CT对比剂",
    drugSpec: "50ml:15g",
    restriction: "限CT增强检查使用",
    reason: "申请使用碘海醇注射液行胸部CT增强检查",
    submitTime: getRelativeDateStr(5) + " 08:30",
    submitDept: "呼吸内科",
    urgency: "高",
    result: "通过",
    auditor: "医保办-李审核",
    auditTime: getRelativeDateStr(5) + " 09:15",
    auditNotes: "符合医保限定支付条件",
  },
  {
    id: "INS-002",
    patientName: "王芳",
    patientId: "P202600002",
    examType: "MRI增强",
    examItem: "头颅MRI增强",
    drugName: "钆喷酸葡胺注射液",
    drugCategory: "MRI对比剂",
    drugSpec: "15ml:7.5mmol",
    restriction: "限MRI增强检查使用",
    reason: "申请使用钆喷酸葡胺注射液行头颅MRI增强检查",
    submitTime: getRelativeDateStr(5) + " 09:15",
    submitDept: "神经内科",
    urgency: "中",
    result: "通过",
    auditor: "医保办-王审核",
    auditTime: getRelativeDateStr(5) + " 10:00",
    auditNotes: "影像学评估需要",
  },
  {
    id: "INS-003",
    patientName: "李明",
    patientId: "P202600003",
    examType: "CT增强",
    examItem: "腹部CT增强",
    drugName: "碘克沙醇注射液",
    drugCategory: "CT对比剂",
    drugSpec: "100ml:32g",
    restriction: "限CT增强检查使用",
    reason: "申请使用碘克沙醇注射液行腹部CT增强检查",
    submitTime: getRelativeDateStr(4) + " 10:20",
    submitDept: "消化内科",
    urgency: "高",
    result: "通过",
    auditor: "医保办-张审核",
    auditTime: getRelativeDateStr(4) + " 11:00",
    auditNotes: "肝占位评估需要",
  },
  {
    id: "INS-004",
    patientName: "刘洋",
    patientId: "P202600004",
    examType: "MRI增强",
    examItem: "乳腺MRI增强",
    drugName: "钆布醇注射液",
    drugCategory: "MRI对比剂",
    drugSpec: "10ml:2.5mmol",
    restriction: "限MRI增强检查使用",
    reason: "申请使用钆布醇注射液行乳腺MRI增强检查",
    submitTime: getRelativeDateStr(4) + " 11:45",
    submitDept: "乳腺外科",
    urgency: "中",
    result: "补充资料",
    auditor: "医保办-刘审核",
    auditTime: getRelativeDateStr(4) + " 14:00",
    auditNotes: "需补充病理报告",
  },
  {
    id: "INS-005",
    patientName: "陈静",
    patientId: "P202600005",
    examType: "DSA手术",
    examItem: "冠脉造影",
    drugName: "比伐卢定注射液",
    drugCategory: "抗凝药物",
    drugSpec: "0.6ml:5000IU",
    restriction: "限DSA手术使用",
    reason: "申请使用比伐卢定注射液行冠脉造影检查",
    submitTime: getRelativeDateStr(4) + " 13:00",
    submitDept: "心内科",
    urgency: "高",
    result: "通过",
    auditor: "医保办-陈审核",
    auditTime: getRelativeDateStr(4) + " 13:30",
    auditNotes: "冠心病诊断明确",
  },
  {
    id: "INS-006",
    patientName: "杨勇",
    patientId: "P202600006",
    examType: "CT增强",
    examItem: "肺动脉CTA",
    drugName: "碘普罗胺注射液",
    drugCategory: "CT对比剂",
    drugSpec: "100ml:61.2g",
    restriction: "限CT增强检查使用",
    reason: "申请使用碘普罗胺注射液行肺动脉CTA检查",
    submitTime: getRelativeDateStr(3) + " 14:30",
    submitDept: "呼吸内科",
    urgency: "高",
    result: "通过",
    auditor: "医保办-李审核",
    auditTime: getRelativeDateStr(3) + " 15:00",
    auditNotes: "疑似肺栓塞，紧急",
  },
  {
    id: "INS-007",
    patientName: "赵磊",
    patientId: "P202600007",
    examType: "MRI增强",
    examItem: "前列腺MRI增强",
    drugName: "钆贝葡胺注射液",
    drugCategory: "MRI对比剂",
    drugSpec: "15ml:4.305g",
    restriction: "限MRI增强检查使用",
    reason: "申请使用钆贝葡胺注射液行前列腺MRI增强检查",
    submitTime: getRelativeDateStr(3) + " 15:45",
    submitDept: "泌尿外科",
    urgency: "中",
    result: "通过",
    auditor: "医保办-王审核",
    auditTime: getRelativeDateStr(3) + " 16:30",
    auditNotes: "前列腺癌筛查需要",
  },
  {
    id: "INS-008",
    patientName: "黄丽",
    patientId: "P202600008",
    examType: "DSA手术",
    examItem: "脑血管DSA",
    drugName: "肝素钠注射液",
    drugCategory: "抗凝药物",
    drugSpec: "12500U/支",
    restriction: "限DSA手术使用",
    reason: "申请使用肝素钠注射液行脑血管DSA检查",
    submitTime: getRelativeDateStr(2) + " 08:00",
    submitDept: "神经内科",
    urgency: "低",
    result: "拒绝",
    auditor: "医保办-张审核",
    auditTime: getRelativeDateStr(2) + " 09:00",
    auditNotes: "MRA未见明确异常，暂不需要DSA",
  },
  {
    id: "INS-009",
    patientName: "周强",
    patientId: "P202600009",
    examType: "CT增强",
    examItem: "冠脉CTA",
    drugName: "碘佛醇注射液",
    drugCategory: "CT对比剂",
    drugSpec: "100ml:35g",
    restriction: "限CT增强检查使用",
    reason: "申请使用碘佛醇注射液行冠脉CTA检查",
    submitTime: getRelativeDateStr(2) + " 09:30",
    submitDept: "心内科",
    urgency: "高",
    result: "通过",
    auditor: "医保办-刘审核",
    auditTime: getRelativeDateStr(2) + " 10:15",
    auditNotes: "冠心病筛查需要",
  },
  {
    id: "INS-010",
    patientName: "吴敏",
    patientId: "P202600010",
    examType: "MRI增强",
    examItem: "心脏MR",
    drugName: "钆双胺注射液",
    drugCategory: "MRI对比剂",
    drugSpec: "15ml:4.305g",
    restriction: "限MRI增强检查使用",
    reason: "申请使用钆双胺注射液行心脏MR检查",
    submitTime: getRelativeDateStr(2) + " 10:45",
    submitDept: "心内科",
    urgency: "中",
    result: "通过",
    auditor: "医保办-陈审核",
    auditTime: getRelativeDateStr(2) + " 11:30",
    auditNotes: "心肌病评估需要",
  },
  {
    id: "INS-011",
    patientName: "徐涛",
    patientId: "P202600011",
    examType: "CT增强",
    examItem: "头颅CT增强",
    drugName: "碘帕醇注射液",
    drugCategory: "CT对比剂",
    drugSpec: "100ml:37g",
    restriction: "限CT增强检查使用",
    reason: "申请使用碘帕醇注射液行头颅CT增强检查",
    submitTime: getRelativeDateStr(1) + " 11:30",
    submitDept: "神经内科",
    urgency: "高",
    result: "通过",
    auditor: "医保办-李审核",
    auditTime: getRelativeDateStr(1) + " 12:00",
    auditNotes: "脑血管病评估",
  },
  {
    id: "INS-012",
    patientName: "孙燕",
    patientId: "P202600012",
    examType: "DSA手术",
    examItem: "肾动脉DSA",
    drugName: "磺达肝癸钠注射液",
    drugCategory: "抗凝药物",
    drugSpec: "2.5mg/支",
    restriction: "限DSA手术使用",
    reason: "申请使用磺达肝癸钠注射液行肾动脉DSA检查",
    submitTime: getRelativeDateStr(1) + " 13:00",
    submitDept: "肾内科",
    urgency: "低",
    result: "补充资料",
    auditor: "医保办-王审核",
    auditTime: getRelativeDateStr(1) + " 14:00",
    auditNotes: "需补充肾功能报告",
  },
  {
    id: "INS-013",
    patientName: "马超",
    patientId: "P202600013",
    examType: "CT增强",
    examItem: "腹部CT增强",
    drugName: "碘海醇注射液",
    drugCategory: "CT对比剂",
    drugSpec: "50ml:15g",
    restriction: "限CT增强检查使用",
    reason: "申请使用碘海醇注射液行腹部CT增强检查",
    submitTime: getRelativeDateStr(1) + " 14:15",
    submitDept: "肿瘤科",
    urgency: "中",
    result: "通过",
    auditor: "医保办-张审核",
    auditTime: getRelativeDateStr(1) + " 15:00",
    auditNotes: "肿瘤复查需要",
  },
  {
    id: "INS-014",
    patientName: "朱琳",
    patientId: "P202600014",
    examType: "MRI增强",
    examItem: "颅底MRI增强",
    drugName: "钆特醇注射液",
    drugCategory: "MRI对比剂",
    drugSpec: "10ml:3.0mmol",
    restriction: "限MRI增强检查使用",
    reason: "申请使用钆特醇注射液行颅底MRI增强检查",
    submitTime: getRelativeDateStr(0) + " 15:30",
    submitDept: "神经外科",
    urgency: "中",
    result: "通过",
    auditor: "医保办-刘审核",
    auditTime: getRelativeDateStr(0) + " 16:00",
    auditNotes: "颅底病变评估",
  },
  {
    id: "INS-015",
    patientName: "胡鹏",
    patientId: "P202600015",
    examType: "DSA手术",
    examItem: "外周血管DSA",
    drugName: "阿加曲班注射液",
    drugCategory: "抗凝药物",
    drugSpec: "20mg/支",
    restriction: "限DSA手术使用",
    reason: "申请使用阿加曲班注射液行外周血管DSA检查",
    submitTime: getRelativeDateStr(0) + " 16:45",
    submitDept: "血管外科",
    urgency: "低",
    result: "拒绝",
    auditor: "医保办-陈审核",
    auditTime: getRelativeDateStr(0) + " 17:30",
    auditNotes: "抗凝药物选择不符合指南",
  },
];

// ==================== 10条患者随访记录 ====================
export const FOLLOW_UP_RECORDS: FollowUpRecord[] = [
  {
    id: "FU-001",
    patientId: "P202500001",
    patientName: "李四",
    gender: "男",
    age: 58,
    phone: "138****1111",
    examType: "MRI增强",
    examItemName: "头颅MRI增强",
    examDate: getRelativeDateStr(130),
    followUpType: "肿瘤复查",
    nextFollowUpDate: getRelativeDateStr(-60),
    status: "进行中",
    reaction: "轻度",
    notes: "肺癌术后3个月复查，影像学评估显示稳定",
    referringDoctor: "肿瘤科-张主任",
    department: "肿瘤科",
    createdAt: getRelativeDateStr(130) + " 10:00:00",
  },
  {
    id: "FU-002",
    patientId: "P202500002",
    patientName: "王五",
    gender: "女",
    age: 45,
    phone: "139****2222",
    examType: "CT平扫",
    examItemName: "胸部CT平扫",
    examDate: getRelativeDateStr(30),
    followUpType: "早期肺癌跟踪",
    nextFollowUpDate: getRelativeDateStr(-30),
    status: "已完成",
    reaction: "中度",
    notes: "肺结节6个月随访，大小稳定，继续观察",
    referringDoctor: "呼吸科-李医生",
    department: "呼吸内科",
    createdAt: getRelativeDateStr(30) + " 14:00:00",
  },
  {
    id: "FU-003",
    patientId: "P202500003",
    patientName: "赵六",
    gender: "男",
    age: 62,
    phone: "137****3333",
    examType: "MRI平扫",
    examItemName: "腹部MRI平扫",
    examDate: getRelativeDateStr(60),
    followUpType: "治疗评估",
    nextFollowUpDate: getRelativeDateStr(7),
    status: "逾期",
    reaction: "重度",
    notes: "肝癌介入治疗后影像学评估，肿瘤标记物升高",
    referringDoctor: "消化科-王主任",
    department: "消化内科",
    createdAt: getRelativeDateStr(60) + " 09:00:00",
  },
  {
    id: "FU-004",
    patientId: "P202500004",
    patientName: "钱七",
    gender: "女",
    age: 52,
    phone: "136****4444",
    examType: "PET-CT",
    examItemName: "全身PET-CT",
    examDate: getRelativeDateStr(15),
    followUpType: "术后复查",
    nextFollowUpDate: getRelativeDateStr(-75),
    status: "待随访",
    reaction: "无反应",
    notes: "乳腺癌术后全身评估，未见转移征象",
    referringDoctor: "乳腺科-赵医生",
    department: "乳腺外科",
    createdAt: getRelativeDateStr(15) + " 11:00:00",
  },
  {
    id: "FU-005",
    patientId: "P202500005",
    patientName: "孙八",
    gender: "男",
    age: 68,
    phone: "135****5555",
    examType: "SPECT-CT",
    examItemName: "骨扫描",
    examDate: getRelativeDateStr(25),
    followUpType: "介入治疗后评估",
    nextFollowUpDate: getRelativeDateStr(-190),
    status: "进行中",
    reaction: "轻度",
    notes: "前列腺癌骨转移治疗后疗效评估",
    referringDoctor: "泌尿科-刘主任",
    department: "泌尿外科",
    createdAt: getRelativeDateStr(25) + " 08:30:00",
  },
  {
    id: "FU-006",
    patientId: "P202500006",
    patientName: "周九",
    gender: "女",
    age: 41,
    phone: "134****6666",
    examType: "CT增强",
    examItemName: "腹部CT增强",
    examDate: getRelativeDateStr(120),
    followUpType: "对比剂反应",
    nextFollowUpDate: getRelativeDateStr(-240),
    status: "已完成",
    reaction: "中度",
    notes: "常规增强检查后出现轻微恶心，休息后缓解，已恢复",
    referringDoctor: "体检科-陈医生",
    department: "体检科",
    createdAt: getRelativeDateStr(120) + " 10:30:00",
  },
  {
    id: "FU-007",
    patientId: "P202500007",
    patientName: "吴十",
    gender: "男",
    age: 55,
    phone: "133****7777",
    examType: "MRI增强",
    examItemName: "前列腺MRI增强",
    examDate: getRelativeDateStr(40),
    followUpType: "肿瘤复查",
    nextFollowUpDate: getRelativeDateStr(20),
    status: "逾期",
    reaction: "重度",
    notes: "前列腺癌根治术后生化复发，需进一步评估",
    referringDoctor: "泌尿科-孙主任",
    department: "泌尿外科",
    createdAt: getRelativeDateStr(40) + " 14:00:00",
  },
  {
    id: "FU-008",
    patientId: "P202500008",
    patientName: "郑一",
    gender: "女",
    age: 38,
    phone: "132****8888",
    examType: "CT平扫",
    examItemName: "胸部CT平扫",
    examDate: getRelativeDateStr(125),
    followUpType: "早期肺癌跟踪",
    nextFollowUpDate: getRelativeDateStr(-15),
    status: "待随访",
    reaction: "无反应",
    notes: "肺结节随访中，CT增强后皮疹，给予抗过敏处理后好转",
    referringDoctor: "呼吸科-周医生",
    department: "呼吸内科",
    createdAt: getRelativeDateStr(125) + " 09:00:00",
  },
  {
    id: "FU-009",
    patientId: "P202500009",
    patientName: "冯二",
    gender: "男",
    age: 48,
    phone: "131****9999",
    examType: "MRI平扫",
    examItemName: "腹部MRI平扫",
    examDate: getRelativeDateStr(65),
    followUpType: "治疗评估",
    nextFollowUpDate: getRelativeDateStr(-150),
    status: "进行中",
    reaction: "轻度",
    notes: "肝癌介入治疗后复查，MRI增强后肝功能异常，保肝治疗中",
    referringDoctor: "消化科-吴主任",
    department: "消化内科",
    createdAt: getRelativeDateStr(65) + " 11:30:00",
  },
  {
    id: "FU-010",
    patientId: "P202500010",
    patientName: "陈三",
    gender: "女",
    age: 35,
    phone: "130****0000",
    examType: "PET-CT",
    examItemName: "全身PET-CT",
    examDate: getRelativeDateStr(115),
    followUpType: "术后复查",
    nextFollowUpDate: getRelativeDateStr(-90),
    status: "已完成",
    reaction: "中度",
    notes: "淋巴瘤治疗后评估，注射碘对比剂后出现轻微恶心，休息后缓解",
    referringDoctor: "血液科-杨主任",
    department: "血液科",
    createdAt: getRelativeDateStr(115) + " 08:00:00",
  },
];

// ==================== 10条设备维保合同 ====================
export const DEVICE_MAINTENANCE_CONTRACTS: DeviceMaintenanceContract[] = [
  {
    id: "MC-001",
    contractNo: "HT-2026-CT-001",
    deviceId: "DEV-CT-01",
    deviceName: "CT-1（GE Revolution CT）",
    deviceModel: "GE Revolution CT",
    serialNumber: "CT2020GE001",
    company: "GE医疗中国",
    contactPerson: "张工",
    contactTel: "400-880-1001",
    startDate: getRelativeDateStr(150),
    endDate: getRelativeDateStr(-15),
    amount: 850000,
    paymentStatus: "已付款",
    coverage: "全保（含CT球管、探测器、软件升级）",
    serviceLevel: "白金",
    renewHistory: [
      { year: 2025, amount: 820000, status: "已到期" },
      { year: 2024, amount: 780000, status: "已到期" },
    ],
    createdAt: getRelativeDateStr(180) + " 10:00:00",
  },
  {
    id: "MC-002",
    contractNo: "HT-2026-CT-002",
    deviceId: "DEV-CT-02",
    deviceName: "CT-2（西门子SOMATOM Force）",
    deviceModel: "SOMATOM Force",
    serialNumber: "CT2021SI002",
    company: "西门子医疗",
    contactPerson: "李工",
    contactTel: "400-880-2002",
    startDate: getRelativeDateStr(150),
    endDate: getRelativeDateStr(-15),
    amount: 920000,
    paymentStatus: "已付款",
    coverage: "全保（含球管、探测器）",
    serviceLevel: "白金",
    renewHistory: [
      { year: 2025, amount: 880000, status: "已到期" },
      { year: 2024, amount: 850000, status: "已到期" },
    ],
    createdAt: getRelativeDateStr(180) + " 11:00:00",
  },
  {
    id: "MC-003",
    contractNo: "HT-2026-MR-001",
    deviceId: "DEV-MR-01",
    deviceName: "MR-1（西门子MAGNETOM Vida）",
    deviceModel: "MAGNETOM Vida",
    serialNumber: "MR2020SI001",
    company: "西门子医疗",
    contactPerson: "王工",
    contactTel: "400-880-2003",
    startDate: getRelativeDateStr(150),
    endDate: getRelativeDateStr(-15),
    amount: 1200000,
    paymentStatus: "已付款",
    coverage: "全保（含磁体、梯度放大器、谱仪）",
    serviceLevel: "白金",
    renewHistory: [
      { year: 2025, amount: 1150000, status: "已到期" },
      { year: 2024, amount: 1100000, status: "已到期" },
    ],
    createdAt: getRelativeDateStr(180) + " 09:00:00",
  },
  {
    id: "MC-004",
    contractNo: "HT-2026-MR-002",
    deviceId: "DEV-MR-02",
    deviceName: "MR-2（飞利浦Ingenia）",
    deviceModel: "Ingenia",
    serialNumber: "MR2021PH002",
    company: "飞利浦医疗",
    contactPerson: "赵工",
    contactTel: "400-880-3001",
    startDate: getRelativeDateStr(150),
    endDate: getRelativeDateStr(-15),
    amount: 1150000,
    paymentStatus: "已付款",
    coverage: "全保",
    serviceLevel: "白金",
    renewHistory: [
      { year: 2025, amount: 1100000, status: "已到期" },
      { year: 2024, amount: 1050000, status: "已到期" },
    ],
    createdAt: getRelativeDateStr(180) + " 10:30:00",
  },
  {
    id: "MC-005",
    contractNo: "HT-2026-DR-001",
    deviceId: "DEV-DR-01",
    deviceName: "DR-1（飞利浦DigitalDiagnost）",
    deviceModel: "DigitalDiagnost",
    serialNumber: "DR2019PH001",
    company: "飞利浦医疗",
    contactPerson: "刘工",
    contactTel: "400-880-3002",
    startDate: getRelativeDateStr(150),
    endDate: getRelativeDateStr(-15),
    amount: 350000,
    paymentStatus: "待付款",
    coverage: "标准保养（不含探测器）",
    serviceLevel: "标准",
    renewHistory: [
      { year: 2025, amount: 330000, status: "已到期" },
      { year: 2024, amount: 320000, status: "已到期" },
    ],
    createdAt: getRelativeDateStr(180) + " 14:00:00",
  },
  {
    id: "MC-006",
    contractNo: "HT-2026-DSA-001",
    deviceId: "DEV-DSA-01",
    deviceName: "DSA-1（飞利浦Azurion 7）",
    deviceModel: "Azurion 7",
    serialNumber: "DSA2020PH001",
    company: "飞利浦医疗",
    contactPerson: "陈工",
    contactTel: "400-880-3003",
    startDate: getRelativeDateStr(150),
    endDate: getRelativeDateStr(-15),
    amount: 1500000,
    paymentStatus: "已付款",
    coverage: "全保（含球管、平板探测器）",
    serviceLevel: "高级",
    renewHistory: [
      { year: 2025, amount: 1420000, status: "已到期" },
      { year: 2024, amount: 1380000, status: "已到期" },
    ],
    createdAt: getRelativeDateStr(180) + " 15:00:00",
  },
  {
    id: "MC-007",
    contractNo: "HT-2026-MG-001",
    deviceId: "DEV-MG-01",
    deviceName: "乳腺钼靶（GE Senographe）",
    deviceModel: "Senographe",
    serialNumber: "MG2019GE001",
    company: "GE医疗中国",
    contactPerson: "周工",
    contactTel: "400-880-1002",
    startDate: getRelativeDateStr(150),
    endDate: getRelativeDateStr(-15),
    amount: 280000,
    paymentStatus: "已付款",
    coverage: "标准保养",
    serviceLevel: "标准",
    renewHistory: [
      { year: 2025, amount: 265000, status: "已到期" },
      { year: 2024, amount: 250000, status: "已到期" },
    ],
    createdAt: getRelativeDateStr(180) + " 16:00:00",
  },
  {
    id: "MC-008",
    contractNo: "HT-2026-PET-001",
    deviceId: "DEV-PET-01",
    deviceName: "PET-CT（西门子Biograph）",
    deviceModel: "Biograph",
    serialNumber: "PET2020SI001",
    company: "西门子医疗",
    contactPerson: "吴工",
    contactTel: "400-880-2004",
    startDate: getRelativeDateStr(150),
    endDate: getRelativeDateStr(-15),
    amount: 2800000,
    paymentStatus: "已付款",
    coverage: "全保（含晶体、探测器、软件）",
    serviceLevel: "白金",
    renewHistory: [
      { year: 2025, amount: 2650000, status: "已到期" },
      { year: 2024, amount: 2500000, status: "已到期" },
    ],
    createdAt: getRelativeDateStr(180) + " 08:00:00",
  },
  {
    id: "MC-009",
    contractNo: "HT-2026-SPECT-001",
    deviceId: "DEV-SPECT-01",
    deviceName: "SPECT-CT（GE Discovery）",
    deviceModel: "Discovery",
    serialNumber: "SPECT2019GE001",
    company: "GE医疗中国",
    contactPerson: "郑工",
    contactTel: "400-880-1003",
    startDate: getRelativeDateStr(150),
    endDate: getRelativeDateStr(-15),
    amount: 680000,
    paymentStatus: "已付款",
    coverage: "全保",
    serviceLevel: "高级",
    renewHistory: [
      { year: 2025, amount: 650000, status: "已到期" },
      { year: 2024, amount: 620000, status: "已到期" },
    ],
    createdAt: getRelativeDateStr(180) + " 09:30:00",
  },
  {
    id: "MC-010",
    contractNo: "HT-2026-CT-003",
    deviceId: "DEV-CT-03",
    deviceName: "CT-3（飞利浦Access CT）",
    deviceModel: "Access CT",
    serialNumber: "CT2018PH003",
    company: "飞利浦医疗",
    contactPerson: "冯工",
    contactTel: "400-880-3004",
    startDate: getRelativeDateStr(150),
    endDate: getRelativeDateStr(-15),
    amount: 420000,
    paymentStatus: "已逾期",
    coverage: "标准保养",
    serviceLevel: "标准",
    renewHistory: [{ year: 2025, amount: 400000, status: "已到期" }],
    createdAt: getRelativeDateStr(180) + " 10:00:00",
  },
];

// ==================== v0.17 恢复数据 (v0.23.1修复) ====================

// 对外保持宽松类型以兼容既有调用方:
// - 同时兼容 src/types 的 RadiologyExam 实体与本文件 RadiologyExam 基线
// - 未知扩展字段按 unknown 处理
export type InitialRadiologyExam = RadiologyExam &
  CanonicalRadiologyExam &
  Record<string, unknown>;

export const initialRadiologyExams: InitialRadiologyExam[] =
  data.initialRadiologyExams as InitialRadiologyExam[];

// ---------- 检查执行记录 ----------

export const initialExamExecutions: ExamExecution[] =
  data.initialExamExecutions as ExamExecution[];

// ---------- 叫号队列 ----------

export const initialQueueCalls: QueueCallItem[] =
  data.initialQueueCalls as QueueCallItem[];

// ---------- 危急值 ----------

export const initialCriticalValues: CriticalValue[] =
  data.initialCriticalValues as CriticalValue[];

// ---------- 会诊 ----------

// 对外保持宽松类型以兼容既有调用方, 内部数据按 Consultation 校验
export const initialConsultations: Consultation[] =
  data.initialConsultations as Consultation[];

// ---------- 报告模板 ----------

export const initialReportTemplates: ReportTemplate[] =
  data.initialReportTemplates as ReportTemplate[];

// ---------- 报告词库 ----------

export const initialTermLibrary: TermLibrary[] =
  data.initialTermLibrary as TermLibrary[];

// ---------- 用户数据 ----------

export const initialUsers = data.initialUsers as {
  id: string;
  name: string;
  role: string;
  department: string;
  title: string;
  password: string;
}[];

// ---------- 检查设备 ----------

export const initialModalityDevices = data.initialModalityDevices as {
  id: string;
  name: string;
  modality: string;
  manufacturer: string;
  model: string;
  location: string;
  status: string;
  seriesCount: number;
  acquisitionStation: string;
}[];

export const initialDeviceMaintenance = initialModalityDevices;

export const initialExamItems = data.initialExamItems as {
  id: string;
  name: string;
  modality: string;
  bodyPart: string;
  description: string;
  preparationNotes: string;
  avgDuration: number;
}[];

export const initialPatients = data.initialPatients as {
  id: string;
  name: string;
  gender: string;
  age: number;
  patientType: string;
  idCard: string;
  phone: string;
  address: string;
  primaryDiagnosis: string;
  allergyHistory: string;
}[];

// ---------- 日统计数据 ----------

export const initialDailyStats: DailyStatistics[] =
  data.initialDailyStats as DailyStatistics[];

export const initialStatisticsData = data.initialStatisticsData as {
  today: {
    exams: number;
    reports: number;
    pending: number;
    critical: number;
  };
  week: {
    exams: number;
    reports: number;
    pending: number;
  };
  month: {
    exams: number;
    reports: number;
    pending: number;
    revenue: number;
  };
  byModality: {
    CT: number;
    MR: number;
    DR: number;
    DSA: number;
    乳腺钼靶: number;
  };
  avgReportTime: number;
  criticalPending: number;
  worklist: {
    id: string;
    patientName: string;
    modality: string;
    examItem: string;
    priority: string;
    status: string;
    examTime: string;
    room: string;
  }[];
};

export const initialWorkloadStats = initialDailyStats;

export const initialRadiologyReports = initialRadiologyExams;

export const initialDoctorSchedules = data.initialDoctorSchedules as {
  id: string;
  doctorId: string;
  doctorName: string;
  department: string;
  date: string;
  timeSlot: string;
  modality: string;
  room: string;
  status: string;
}[];

// ==================== 电子凭证记录 ====================
interface ElectronicVoucherRecord {
  id: string;
  relatedAuditId: string;
  patientName: string;
  patientId: string;
  voucherType: "检查费" | "药品费" | "材料费";
  amount: number;
  invoiceTime: string;
  status: "已开票" | "待开票" | "已作废";
}

// 生成55条电子凭证数据
function generateVoucherData(): ElectronicVoucherRecord[] {
  const records: ElectronicVoucherRecord[] = [];
  const types: ("检查费" | "药品费" | "材料费")[] = [
    "检查费",
    "药品费",
    "材料费",
  ];
  const statuses: ("已开票" | "待开票" | "已作废")[] = [
    "已开票",
    "待开票",
    "已作废",
  ];

  const names = [
    "张伟",
    "李娜",
    "王磊",
    "赵敏",
    "周涛",
    "吴静",
    "郑强",
    "钱琳",
    "孙鹏",
    "马超",
    "胡霞",
    "林峰",
    "董洁",
    "杨帆",
    "蒋伟",
    "刘洋",
    "陈静",
    "黄志明",
    "徐敏",
    "高建",
    "何婷",
    "许刚",
    "曹娟",
    "冯强",
    "贺磊",
    "贺娟",
    "贺志强",
    "贺梅",
    "贺勇",
    "贺丽",
    "贺鹏",
    "贺洁",
    "贺刚",
    "贺霞",
    "贺峰",
    "贺敏",
    "贺伟",
    "贺娜",
    "贺玲",
    "贺浩",
    "贺燕",
    "贺超",
    "贺涛",
    "贺蓉",
    "贺龙",
    "陈建国",
    "李秀英",
    "王志明",
    "赵红",
    "周磊",
  ];

  for (let i = 1; i <= 55; i++) {
    const daysAgo = randomInt(0, 30);
    const hour = randomInt(8, 17);
    const minute = randomInt(0, 5) * 10;
    const invoiceDate = getRelativeDateStr(daysAgo);

    const status = statuses[Math.floor(rng() * statuses.length)]!;
    let amount = 0;
    if (types[i % 3] === "检查费") {
      amount = randomInt(200, 1500);
    } else if (types[i % 3] === "药品费") {
      amount = randomInt(50, 800);
    } else {
      amount = randomInt(100, 600);
    }

    records.push({
      id: `EV${String(i).padStart(5, "0")}`,
      relatedAuditId: `AUD${String((i % 50) + 1).padStart(3, "0")}`,
      patientName: names[i % names.length]!,
      patientId: `P2026${String(i).padStart(5, "0")}`,
      voucherType: types[i % 3]!,
      amount,
      invoiceTime: `${invoiceDate} ${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
      status,
    });
  }
  return records;
}

export const VOUCHER_DATA = generateVoucherData();

// ---------- 检查室 ----------

export const initialExamRooms: ExamRoom[] = data.initialExamRooms as ExamRoom[];
// ==================== PIX/eMPI 患者主索引数据 ====================

/**
 * 患者主索引记录 (PIX / EMPI)
 *
 * 跨院区、跨系统的患者唯一身份映射主记录,遵循 IHE PIX 规范。
 * - `empiId`:Enterprise Master Patient Index 全局唯一 ID
 * - `linkedFacilities`:该患者关联的医疗机构列表(用于跨院调阅)
 * - `mergeStatus`:标识当前是否处于身份合并流程(待合并 / 已合并 / 已拆分 / 已驳回)
 * - `confidenceScore`:自动合并算法的置信度(0-100),< 80 需人工复核
 */
export interface PatientMasterRecord {
  id: string;
  empiId: string;
  name: string;
  gender: "男" | "女";
  age: number;
  idCard: string;
  phone: string;
  address: string;
  patientType: "门诊" | "住院" | "体检" | "急诊";
  primaryDiagnosis: string;
  allergyHistory: string;
  registrationDate: string;
  linkedFacilities: string[];
  mergeStatus: "待合并" | "已合并" | "已拆分" | "已驳回";
  mergedWith?: string;
  confidenceScore: number;
  lastUpdated: string;
}

// 生成500+条患者主索引数据
const chineseSurnames = [
  "张",
  "王",
  "李",
  "刘",
  "陈",
  "杨",
  "赵",
  "黄",
  "周",
  "吴",
  "徐",
  "孙",
  "胡",
  "朱",
  "高",
  "林",
  "何",
  "郭",
  "马",
  "罗",
  "梁",
  "宋",
  "郑",
  "谢",
  "韩",
  "唐",
  "冯",
  "于",
  "董",
  "萧",
  "程",
  "曹",
  "袁",
  "邓",
  "许",
  "傅",
  "沈",
  "曾",
  "彭",
  "吕",
  "苏",
  "卢",
  "蒋",
  "蔡",
  "贾",
  "丁",
  "魏",
  "薛",
  "叶",
  "阎",
  "余",
  "潘",
  "杜",
  "戴",
  "夏",
  "钟",
  "汪",
  "田",
  "任",
  "姜",
  "范",
  "方",
  "石",
  "姚",
  "谭",
  "廖",
  "邹",
  "熊",
  "金",
  "陆",
  "郝",
  "孔",
  "白",
  "崔",
  "康",
  "毛",
  "邱",
  "秦",
  "江",
  "史",
  "顾",
  "侯",
  "邵",
  "孟",
  "龙",
  "万",
  "段",
  "漕",
  "钱",
  "汤",
  "尹",
  "黎",
  "易",
  "常",
  "武",
  "乔",
  "贺",
  "赖",
  "龚",
  "文",
];
const chineseNames = [
  "伟",
  "芳",
  "娜",
  "秀英",
  "敏",
  "静",
  "丽",
  "强",
  "磊",
  "军",
  "洋",
  "勇",
  "艳",
  "杰",
  "涛",
  "明",
  "超",
  "秀兰",
  "霞",
  "平",
  "刚",
  "桂英",
  "建华",
  "志伟",
  "建国",
  "秀珍",
  "志明",
  "志强",
  "俊杰",
  "思远",
  "宇航",
  "子轩",
  "浩然",
  "子涵",
  "梓涵",
  "一诺",
  "欣怡",
  "子萱",
  "雨萱",
  "欣悦",
  "思琪",
  "思雨",
  "雅琪",
  "雅静",
  "诗涵",
  "嘉怡",
  "嘉欣",
  "嘉琪",
  "诗琪",
  "紫萱",
  "子瑶",
  "子悦",
  "梦琪",
  "梦瑶",
];
const cities = [
  "上海市",
  "北京市",
  "广州市",
  "深圳市",
  "杭州市",
  "南京市",
  "武汉市",
  "成都市",
  "西安市",
  "重庆市",
];
const districts = [
  "黄浦区",
  "徐汇区",
  "长宁区",
  "静安区",
  "普陀区",
  "虹口区",
  "杨浦区",
  "浦东新区",
  "闵行区",
  "宝山区",
  "嘉定区",
  "海淀区",
  "朝阳区",
  "丰台区",
  "西城区",
  "天河区",
  "越秀区",
  "海珠区",
  "白云区",
  "福田区",
  "南山区",
];
const streets = [
  "中山路",
  "人民路",
  "建设路",
  "解放路",
  "和平路",
  "文化路",
  "光明路",
  "友谊路",
  "健康路",
  "幸福路",
  "胜利路",
  "复兴路",
  "自由路",
  "民主路",
  "革新路",
];
const diagnoses = [
  "冠心病",
  "高血压",
  "糖尿病",
  "肺炎",
  "支气管炎",
  "胃炎",
  "肠炎",
  "肝炎",
  "胆囊炎",
  "胰腺炎",
  "肾炎",
  "脑梗塞",
  "脑出血",
  "骨折",
  "腰椎间盘突出",
  "颈椎病",
  "膝关节退行性病变",
  "乳腺增生",
  "子宫肌瘤",
  "卵巢囊肿",
  "前列腺增生",
  "肾结石",
  "胆结石",
  "肺癌",
  "肝癌",
  "胃癌",
  "结直肠癌",
  "乳腺癌",
  "食管癌",
  "胰腺癌",
  "健康体检",
  "头痛待查",
  "胸痛待查",
  "腹痛待查",
  "发热待查",
  "眩晕待查",
  "外伤后头晕",
  "肝占位待查",
  "肺占位待查",
];
const allergies = [
  "无",
  "无",
  "无",
  "青霉素",
  "头孢菌素",
  "碘对比剂",
  "普鲁卡因",
  "阿司匹林",
  "海鲜",
  "花粉",
  "尘螨",
];
const facilities = [
  "上海市第一人民医院",
  "上海市华东医院",
  "上海市中山医院",
  "上海市仁济医院",
  "上海市瑞金医院",
  "上海市长征医院",
  "北京市协和医院",
  "北京市阜外医院",
  "广州市第一人民医院",
  "深圳市人民医院",
];
const patientTypes: ("门诊" | "住院" | "体检" | "急诊")[] = [
  "门诊",
  "住院",
  "体检",
  "急诊",
];
const mergeStatuses: ("待合并" | "已合并" | "已拆分" | "已驳回")[] = [
  "待合并",
  "已合并",
  "已拆分",
  "已驳回",
];

function generatePhone(): string {
  const prefixes = [
    "138",
    "139",
    "136",
    "137",
    "135",
    "158",
    "159",
    "188",
    "187",
    "186",
    "182",
    "183",
    "152",
    "151",
    "150",
    "147",
  ];
  return (
    prefixes[Math.floor(rng() * prefixes.length)] +
    Math.floor(rng() * 100000000)
      .toString()
      .padStart(8, "0")
  );
}

function generateIdCard(gender: "男" | "女"): string {
  const provinces = [
    "310101",
    "310102",
    "310103",
    "310104",
    "310105",
    "310106",
    "310107",
    "310108",
    "310109",
    "310110",
    "110101",
    "110102",
    "440103",
    "440104",
    "330102",
  ];
  const province = provinces[Math.floor(rng() * provinces.length)];
  const year = 1950 + Math.floor(rng() * 55);
  const month = Math.floor(rng() * 12) + 1;
  const day = Math.floor(rng() * 28) + 1;
  const seq = Math.floor(rng() * 900 + 100).toString();
  const genderCode =
    gender === "男"
      ? Math.floor(rng() * 500) % 2 === 0
        ? "1"
        : "3"
      : Math.floor(rng() * 500) % 2 === 0
        ? "2"
        : "4";
  return `${province}${year}${month.toString().padStart(2, "0")}${day.toString().padStart(2, "0")}${seq}${genderCode}`;
}

/** @deprecated 使用 RAD-Pxxx 格式，与 master Pxxxxx 不互通，仅用于 fallback */
export const PATIENT_MASTER_INDEX: PatientMasterRecord[] = Array.from(
  { length: 520 },
  (_, i) => {
    const surname =
      chineseSurnames[Math.floor(rng() * chineseSurnames.length)]!;
    const name1 = chineseNames[Math.floor(rng() * chineseNames.length)]!;
    const name2 =
      rng() > 0.3 ? chineseNames[Math.floor(rng() * chineseNames.length)]! : "";
    const name = surname + name1 + name2;
    const gender: "男" | "女" = rng() > 0.48 ? "男" : "女";
    const age = Math.floor(rng() * 60) + 18;
    const idCard = generateIdCard(gender);
    const phone = generatePhone();
    const city = cities[Math.floor(rng() * cities.length)];
    const district = districts[Math.floor(rng() * districts.length)];
    const street = streets[Math.floor(rng() * streets.length)];
    const addressNum = Math.floor(rng() * 500) + 1;
    const address = `${city}${district}${street}${addressNum}号`;
    const patientType = patientTypes[Math.floor(rng() * patientTypes.length)]!;
    const primaryDiagnosis = diagnoses[Math.floor(rng() * diagnoses.length)]!;
    const allergyHistory = allergies[Math.floor(rng() * allergies.length)]!;
    const registrationYear = 2020 + Math.floor(rng() * 6);
    const registrationMonth = Math.floor(rng() * 12) + 1;
    const registrationDay = Math.floor(rng() * 28) + 1;
    const registrationDate = `${registrationYear}-${registrationMonth.toString().padStart(2, "0")}-${registrationDay.toString().padStart(2, "0")}`;
    const linkedFacilitiesCount = Math.floor(rng() * 4);
    const linkedFacilities: string[] = [];
    for (let j = 0; j < linkedFacilitiesCount; j++) {
      const fac = facilities[Math.floor(rng() * facilities.length)]!;
      if (!linkedFacilities.includes(fac)) linkedFacilities.push(fac);
    }
    const mergeStatus =
      mergeStatuses[Math.floor(rng() * mergeStatuses.length)]!;
    const confidenceScore = Math.floor(rng() * 20) + 80;
    const updateYear = 2024 + Math.floor(rng() * 2);
    const updateMonth = Math.floor(rng() * 12) + 1;
    const updateDay = Math.floor(rng() * 28) + 1;
    const lastUpdated = `${updateYear}-${updateMonth.toString().padStart(2, "0")}-${updateDay.toString().padStart(2, "0")}`;

    return {
      id: `RAD-P${(i + 1).toString().padStart(4, "0")}`,
      empiId: `EMPI-${Date.now().toString(36).toUpperCase()}-${(i + 1000).toString(36).toUpperCase()}`,
      name,
      gender,
      age,
      idCard,
      phone,
      address,
      patientType,
      primaryDiagnosis,
      allergyHistory,
      registrationDate,
      linkedFacilities,
      mergeStatus,
      confidenceScore,
      lastUpdated,
    };
  },
);

// ==================== CDR 临床数据仓库同步记录（50+条）====================
export interface ClinicalSyncRecord {
  id: string;
  systemName: string;
  systemCode: "HIS" | "EMR" | "LIS" | "PACS" | "RIS";
  recordType: string;
  patientId: string;
  patientName: string;
  dataContent: string;
  syncTime: string;
  status: "同步中" | "已同步" | "失败" | "待同步";
  errorMessage?: string;
  retryCount: number;
  dataVolume: string;
  sourceDept: string;
}

export interface ClinicalDataRecord {
  id: string;
  patientId: string;
  patientName: string;
  gender: "男" | "女";
  age: number;
  visitDate: string;
  visitType: "门诊" | "住院" | "急诊" | "体检";
  department: string;
  chiefComplaint: string;
  diagnosis: string;
  examItems: string[];
  labResults: { item: string; value: string; ref: string }[];
  medications: { name: string; dosage: string; frequency: string }[];
  vitals: { date: string; bp: string; hr: number; temp: number };
  notes: string;
}

// 生成50+条临床数据同步记录
function generateClinicalSyncRecords(): ClinicalSyncRecord[] {
  const systems: {
    name: string;
    code: "HIS" | "EMR" | "LIS" | "PACS" | "RIS";
  }[] = [
    { name: "医院信息系统", code: "HIS" },
    { name: "电子病历系统", code: "EMR" },
    { name: "检验信息系统", code: "LIS" },
    { name: "影像归档系统", code: "PACS" },
    { name: "放射信息系统", code: "RIS" },
  ];
  const recordTypes = [
    "患者信息",
    "检查申请",
    "报告结果",
    "医嘱信息",
    "诊断信息",
    "处方信息",
    "检验结果",
    "影像数据",
  ];
  const statuses: ("同步中" | "已同步" | "失败" | "待同步")[] = [
    "同步中",
    "已同步",
    "已同步",
    "已同步",
    "已同步",
    "失败",
    "待同步",
  ];
  const depts = [
    "心内科",
    "呼吸内科",
    "消化内科",
    "神经内科",
    "骨科",
    "普外科",
    "肿瘤科",
    "急诊科",
  ];
  const surnames = ["张", "王", "李", "刘", "陈", "杨", "黄", "赵", "周", "吴"];
  const names = ["志", "明", "强", "丽", "静", "勇", "磊", "燕", "超", "婷"];

  return Array.from({ length: 60 }, (_, i) => {
    const sys = systems[i % systems.length]!;
    const status = statuses[Math.floor(rng() * statuses.length)]!;
    const daysAgo = Math.floor(rng() * 7);
    const hoursAgo = Math.floor(rng() * 24);
    const syncDate = new Date();
    syncDate.setDate(syncDate.getDate() - daysAgo);
    syncDate.setHours(syncDate.getHours() - hoursAgo);
    const surname = surnames[Math.floor(rng() * surnames.length)]!;
    const name = surname + names[Math.floor(rng() * names.length)]!;

    return {
      id: `CDR-SYNC-${String(i + 1).padStart(4, "0")}`,
      systemName: sys.name,
      systemCode: sys.code,
      recordType: recordTypes[Math.floor(rng() * recordTypes.length)]!,
      patientId: `P2026${String(Math.floor(rng() * 500) + 1).padStart(5, "0")}`,
      patientName: name,
      dataContent: `患者临床数据记录 #${i + 1}`,
      syncTime: syncDate.toLocaleString("zh-CN"),
      status,
      errorMessage: status === "失败" ? "连接超时，数据未返回" : undefined,
      retryCount: status === "失败" ? Math.floor(rng() * 3) + 1 : 0,
      dataVolume: `${Math.floor(rng() * 500 + 10)}KB`,
      sourceDept: depts[Math.floor(rng() * depts.length)]!,
    };
  });
}

// 生成临床数据记录（患者就诊记录）
function generateClinicalDataRecords(): ClinicalDataRecord[] {
  const depts = [
    "心内科",
    "呼吸内科",
    "消化内科",
    "神经内科",
    "骨科",
    "普外科",
    "肿瘤科",
    "急诊科",
    "泌尿外科",
    "妇科",
  ];
  const visitTypes: ("门诊" | "住院" | "急诊" | "体检")[] = [
    "门诊",
    "住院",
    "急诊",
    "体检",
  ];
  const complaints = [
    "胸痛待查",
    "咳嗽发热",
    "腹痛腹胀",
    "头晕头痛",
    "腰痛待查",
    "外伤后疼痛",
    "体检复查",
    "血糖控制不佳",
    "血压升高",
    "肺部阴影复查",
  ];
  const diagnoses = [
    "冠心病",
    "肺炎",
    "胃炎",
    "脑梗塞",
    "腰椎间盘突出",
    "骨折",
    "健康体检",
    "糖尿病",
    "高血压",
    "肺结节",
  ];
  const examItemsList = [
    ["胸部CT平扫", "心电图", "血常规"],
    ["头颅CT平扫", "血脂检查"],
    ["腹部B超", "肝功能", "肾功能"],
    ["腰椎MR", "X线"],
    ["乳腺钼靶", "乳腺超声"],
  ];
  const labItems = [
    { item: "血红蛋白", value: "142 g/L", ref: "120-160 g/L" },
    { item: "白细胞计数", value: "6.8×10⁹/L", ref: "4-10×10⁹/L" },
    { item: "血小板计数", value: "215×10⁹/L", ref: "100-300×10⁹/L" },
    { item: "谷丙转氨酶", value: "25 U/L", ref: "5-40 U/L" },
    { item: "谷草转氨酶", value: "22 U/L", ref: "8-40 U/L" },
    { item: "尿素氮", value: "5.2 mmol/L", ref: "2.6-7.5 mmol/L" },
    { item: "肌酐", value: "78 μmol/L", ref: "44-97 μmol/L" },
    { item: "空腹血糖", value: "5.6 mmol/L", ref: "3.9-6.1 mmol/L" },
  ];
  const medicationsList = [
    [{ name: "氨氯地平", dosage: "5mg", frequency: "每日一次" }],
    [{ name: "阿司匹林", dosage: "100mg", frequency: "每日一次" }],
    [{ name: "二甲双胍", dosage: "500mg", frequency: "每日两次" }],
    [{ name: "阿托伐他汀", dosage: "20mg", frequency: "每晚一次" }],
    [{ name: "奥美拉唑", dosage: "20mg", frequency: "每日一次" }],
  ];
  const surnames = ["张", "王", "李", "刘", "陈", "杨", "黄", "赵", "周", "吴"];
  const names = ["志", "明", "强", "丽", "静", "勇", "磊", "燕", "超", "婷"];

  return Array.from({ length: 80 }, (_, i) => {
    const visitType = visitTypes[Math.floor(rng() * visitTypes.length)]!;
    const daysAgo = Math.floor(rng() * 60);
    const visitDate = new Date();
    visitDate.setDate(visitDate.getDate() - daysAgo);
    const gender: "男" | "女" = rng() > 0.5 ? "男" : "女";
    const surname = surnames[Math.floor(rng() * surnames.length)]!;
    const name = surname + names[Math.floor(rng() * names.length)]!;

    return {
      id: `CDR-REC-${String(i + 1).padStart(4, "0")}`,
      patientId: `P2026${String(Math.floor(rng() * 500) + 1).padStart(5, "0")}`,
      patientName: name,
      gender,
      age: Math.floor(rng() * 50) + 20,
      visitDate: visitDate.toISOString().split("T")[0]!,
      visitType,
      department: depts[Math.floor(rng() * depts.length)]!,
      chiefComplaint: complaints[Math.floor(rng() * complaints.length)]!,
      diagnosis: diagnoses[Math.floor(rng() * diagnoses.length)]!,
      examItems: examItemsList[Math.floor(rng() * examItemsList.length)]!,
      labResults: labItems.slice(0, Math.floor(rng() * 4) + 2),
      medications: medicationsList[Math.floor(rng() * medicationsList.length)]!,
      vitals: {
        date: visitDate.toISOString().split("T")[0]!,
        bp: `${110 + Math.floor(rng() * 40)}/${70 + Math.floor(rng() * 20)}`,
        hr: 60 + Math.floor(rng() * 40),
        temp: 36.2 + rng() * 1.5,
      },
      notes: rng() > 0.5 ? "需随访" : "",
    };
  });
}

export const CLINICAL_SYNC_RECORDS = generateClinicalSyncRecords();
export const CLINICAL_DATA_RECORDS = generateClinicalDataRecords();

// ==================== DRG/DIP分组数据 ====================

// DRG记录类型
export interface DRGRecord {
  id: string;
  patientId: string;
  patientName: string;
  gender: "男" | "女";
  age: number;
  admissionDate: string;
  dischargeDate: string;
  mainDiagnosis: string;
  secondaryDiagnoses: string[];
  procedures: string[];
  totalCost: number;
  standardCost: number;
  drgCode: string;
  drgName: string;
  adrgCode: string;
  adrgName: string;
  mdcCode: string;
  mdcName: string;
  weight: number;
  price: number;
  status: "已分组" | "待审核" | "已完成";
  stayDays: number;
  cmi: number;
}

// DRG规则类型
export interface DRGRule {
  id: number;
  code: string;
  name: string;
  type: "MDC" | "ADRG" | "DRG";
  parentCode?: string;
  mdcCode?: string;
  mdcName?: string;
  adrgCode?: string;
  adrgName?: string;
  conditions: string[];
  icdCodes: string[];
  procedureCodes?: string[];
  weight: number;
  price: number;
  description: string;
  priority?: number;
  exclusiveGroup?: string;
}

// DRG记录数据 (50条病例)
export const DRG_RECORDS: DRGRecord[] = data.DRG_RECORDS as DRGRecord[];

// DRG规则数据 (100+条规则)
export const DRG_RULES: DRGRule[] = data.DRG_RULES as DRGRule[];

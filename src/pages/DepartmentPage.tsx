import { useState, useEffect, useCallback } from "react";
import dayjs from "dayjs";
import {
  Users,
  BarChart3,
  Calendar,
  Settings,
  AlertTriangle,
  X,
  Plus,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Award,
  Edit3,
  Save,
  UserPlus,
  Eye,
  Megaphone,
  CalendarClock,
  Pin,
  PinOff,
  Trash2,
} from "lucide-react";
import { PageContainer, DataTable } from "../components/common";
import { AppSelectField } from "../components/common/AppSelectField";
import { message, DatePicker } from "antd";
// [W2-A] 真实 API: userApi(员工/资质) + deviceApi(设备) + criticalExtApi(危急值规则) + statsApi(质控)
import { userApi } from "../services/api/userApi";
import { deviceApi } from "../services/api/deviceApi";
import { criticalExtApi } from "../services/api/criticalExtApi";
import { statsApi } from "../services/api/statsApi";
// [G005 Wave3A P2] 科室公告 + 值班管理 (dept-announcement module)
import {
  deptApi,
  type AnnouncementCategory,
  type DeptAnnouncement,
  type OnCallCalendar,
  type OnCallCalendarDay,
  type OnCallSchedule,
  type OnCallShiftType,
} from "../services/api/deptApi";
import type { UserDto } from "../services/api/userApi";
import type { DeviceDto } from "../services/api/deviceApi";
import type { CriticalExtRuleDto } from "../services/api/criticalExtApi";
import type { QualityDto } from "../services/api/statsApi";
import { t } from "../i18n/appI18n";
import { seededUnit } from "../utils/deterministicSeed";
import { uniqueId } from "../utils/uniqueId";

import DepartmentHeader from "./department/DepartmentHeader";
import DepartmentStats from "./department/DepartmentStats";
import DepartmentStaffList, {
  DEPT_STAFF,
  type StaffMember,
} from "./department/DepartmentStaffList";
import DepartmentSchedule from "./department/DepartmentSchedule";
import DepartmentFinanceSummary from "./department/DepartmentFinanceSummary";

type ApiRole = "DOCTOR" | "TECHNICIAN" | "NURSE" | "ADMIN" | "DIRECTOR";

interface StaffRef {
  id: string;
  name: string;
  title?: string;
}

interface OrgNode {
  id: string;
  name: string;
  type: string;
  headName?: string;
  staffCount?: number;
  children?: OrgNode[];
}

/** 部门页使用的用户视图: 后端 User 之外的展示字段 */
interface DeptUser extends UserDto {
  name: string;
  title?: string;
  phone?: string;
  email?: string;
  subspecialty?: string;
  joinedAt?: string;
  certifications?: string[];
}

/** 质控统计: QualityDto + 后端可能附加的及时率/总评分字段 */
type DeptQuality = Omit<QualityDto, "defectRate" | "totalReports"> & {
  timelyRate?: number | string;
  totalScored?: number;
  defectRate?: number | string;
  totalReports?: number;
};

interface StaffCredential {
  id: string;
  staffId: string;
  type: string;
  name: string;
  issuingAuthority: string;
  issueDate: string;
  expiryDate: string;
  status: string;
  credits?: number;
}

const C = {
  primary: "var(--color-primary-800)",
  primaryLight: "var(--color-primary-500)",
  primaryLighter: "var(--color-info-bg)",
  accent: "var(--color-info-600)",
  white: "var(--bg-card)",
  bg: "var(--bg-deep)",
  bgLight: "var(--bg-primary)",
  border: "var(--border-color)",
  borderLight: "var(--border-light)",
  textDark: "#1f2937",
  textMid: "#4b5563",
  textLight: "#9ca3af",
  success: "#059669",
  successBg: "var(--color-success-bg)",
  warning: "var(--color-warning-600)",
  warningBg: "var(--color-warning-bg)",
  danger: "var(--color-error-600)",
  dangerBg: "var(--color-error-bg)",
  info: "var(--color-primary-600)",
  infoBg: "var(--color-info-bg)",
};

const SHIFTS = [
  {
    id: "morning",
    name: t("secondaryI.department.shiftMorning"),
    time: "08:00-12:00",
    color: "var(--color-primary-500)",
  },
  {
    id: "afternoon",
    name: t("secondaryI.department.shiftAfternoon"),
    time: "12:00-18:00",
    color: "var(--color-warning-500)",
  },
  {
    id: "night",
    name: t("secondaryI.department.shiftNight"),
    time: "18:00-08:00",
    color: "#7c3aed",
  },
  {
    id: "day",
    name: t("secondaryI.department.shiftDay"),
    time: "08:00-18:00",
    color: "#059669",
  },
];

// ===== Config data =====
const DEPT_CONFIG = {
  name: "放射科",
  code: "RAD",
  director: "张伟明",
  phone: "0571-8888****",
  location: "门诊楼2楼",
  established: "2015年",
};
const QC_STANDARDS = [
  {
    id: "QC001",
    item: "报告书写完整率",
    target: "≥98%",
    current: "98.5%",
    status: "pass",
  },
  {
    id: "QC002",
    item: "报告及时率",
    target: "≥95%",
    current: "96.2%",
    status: "pass",
  },
  {
    id: "QC003",
    item: "危急值报告率",
    target: "100%",
    current: "100%",
    status: "pass",
  },
  {
    id: "QC004",
    item: "阳性率符合率",
    target: "≥85%",
    current: "88.3%",
    status: "pass",
  },
  {
    id: "QC005",
    item: "报告修改率",
    target: "≤5%",
    current: "3.2%",
    status: "pass",
  },
  {
    id: "QC006",
    item: "患者满意度",
    target: "≥90%",
    current: "92.5%",
    status: "pass",
  },
];
const CRITICAL_VALUES = [
  {
    id: "CV001",
    type: "气胸",
    modality: "DR",
    threshold: ">20%",
    alertLevel: "urgent",
    description: "气胸肺组织压缩超过20%",
  },
  {
    id: "CV002",
    type: "脑出血",
    modality: "CT",
    threshold: "any",
    alertLevel: "critical",
    description: "任何程度的脑出血",
  },
  {
    id: "CV003",
    type: "主动脉夹层",
    modality: "CT",
    threshold: "any",
    alertLevel: "critical",
    description: "主动脉CTA发现夹层",
  },
  {
    id: "CV004",
    type: "肺栓塞",
    modality: "CT",
    threshold: "any",
    alertLevel: "critical",
    description: "CT肺动脉造影发现栓子",
  },
  {
    id: "CV005",
    type: "骨折（开放性）",
    modality: "DR",
    threshold: "any",
    alertLevel: "urgent",
    description: "开放性骨折",
  },
];

// ===== Org data =====
const ORG_TREE: OrgNode = {
  id: "H001",
  name: "仁爱医院",
  type: "hospital",
  headName: "张伟明",
  children: [
    {
      id: "D001",
      name: "放射科",
      type: "department",
      headName: "张伟明",
      staffCount: 15,
      children: [
        {
          id: "S001",
          name: "CT检查组",
          type: "section",
          headName: "赵志刚",
          staffCount: 4,
          children: [
            {
              id: "G001",
              name: "CT平扫组",
              type: "group",
              headName: "赵志刚",
              staffCount: 2,
            },
            {
              id: "G002",
              name: "CT增强组",
              type: "group",
              headName: "王建国",
              staffCount: 2,
            },
          ],
        },
        {
          id: "S002",
          name: "MR检查组",
          type: "section",
          headName: "刘芳",
          staffCount: 3,
          children: [
            {
              id: "G003",
              name: "MR平扫组",
              type: "group",
              headName: "刘芳",
              staffCount: 2,
            },
            {
              id: "G004",
              name: "MR增强组",
              type: "group",
              headName: "孙伟",
              staffCount: 1,
            },
          ],
        },
        {
          id: "S003",
          name: "DR检查组",
          type: "section",
          headName: "陈海涛",
          staffCount: 2,
          children: [
            {
              id: "G005",
              name: "DR胸片组",
              type: "group",
              headName: "陈海涛",
              staffCount: 1,
            },
            {
              id: "G006",
              name: "DR四肢组",
              type: "group",
              headName: "周婷",
              staffCount: 1,
            },
          ],
        },
        {
          id: "S004",
          name: "DSA介入组",
          type: "section",
          headName: "黄志强",
          staffCount: 2,
          children: [
            {
              id: "G007",
              name: "介入治疗组",
              type: "group",
              headName: "黄志强",
              staffCount: 2,
            },
          ],
        },
      ],
    },
  ],
};

// ===== Credentials data =====
const STAFF_CREDENTIALS: StaffCredential[] = [
  {
    id: "CR001",
    staffId: "S001",
    type: "license",
    name: "放射医师执业证",
    issuingAuthority: "国家卫健委",
    issueDate: "2020-06-01",
    expiryDate: "2026-12-31",
    status: "active",
  },
  {
    id: "CR002",
    staffId: "S003",
    type: "certification",
    name: "CT上岗证",
    issuingAuthority: "中华医学会",
    issueDate: "2021-03-15",
    expiryDate: "2026-03-14",
    status: "expiring_soon",
  },
  {
    id: "CR003",
    staffId: "S003",
    type: "cme",
    name: "放射医学继续教育",
    issuingAuthority: "省医学会",
    issueDate: "2025-01-01",
    expiryDate: "2025-12-31",
    status: "expired",
    credits: 12,
  },
  {
    id: "CR004",
    staffId: "S004",
    type: "certification",
    name: "MR上岗证",
    issuingAuthority: "中华医学会",
    issueDate: "2022-07-01",
    expiryDate: "2027-06-30",
    status: "active",
  },
  {
    id: "CR005",
    staffId: "S006",
    type: "license",
    name: "大型设备上岗证",
    issuingAuthority: "国家卫健委",
    issueDate: "2021-01-10",
    expiryDate: "2026-05-15",
    status: "expiring_soon",
  },
  {
    id: "CR006",
    staffId: "S008",
    type: "cme",
    name: "放射防护培训",
    issuingAuthority: "省疾控中心",
    issueDate: "2024-08-01",
    expiryDate: "2027-07-31",
    status: "active",
    credits: 8,
  },
  {
    id: "CR007",
    staffId: "S011",
    type: "certification",
    name: "DSA上岗证",
    issuingAuthority: "中华医学会",
    issueDate: "2023-04-01",
    expiryDate: "2028-03-31",
    status: "active",
  },
];

// ===== Review data =====
const PEER_REVIEWS = [
  {
    id: "PR001",
    reviewerId: "S003",
    reviewerName: "王建国",
    targetId: "S004",
    targetName: "刘芳",
    caseId: "CASE-2026-0428-001",
    caseType: "CT",
    score: 4,
    comment: "书写规范，诊断准确",
    reviewDate: "2026-04-28",
    status: "completed",
  },
  {
    id: "PR002",
    reviewerId: "S004",
    reviewerName: "刘芳",
    targetId: "S005",
    targetName: "陈海涛",
    caseId: "CASE-2026-0428-015",
    caseType: "MR",
    score: 5,
    comment: "阅片仔细，描述完整",
    reviewDate: "2026-04-28",
    status: "completed",
  },
  {
    id: "PR003",
    reviewerId: "S005",
    reviewerName: "陈海涛",
    targetId: "S011",
    targetName: "黄志强",
    caseId: "CASE-2026-0429-008",
    caseType: "DR",
    score: 3,
    comment: "建议补充鉴别诊断",
    reviewDate: "2026-04-29",
    status: "completed",
  },
  {
    id: "PR004",
    reviewerId: "S003",
    reviewerName: "王建国",
    targetId: "S015",
    targetName: "高峰",
    caseId: "CASE-2026-0430-012",
    caseType: "CT",
    score: 0,
    comment: "待评审",
    reviewDate: "",
    status: "pending",
  },
  {
    id: "PR005",
    reviewerId: "S015",
    reviewerName: "高峰",
    targetId: "S003",
    targetName: "王建国",
    caseId: "CASE-2026-0430-022",
    caseType: "MR",
    score: 0,
    comment: "待评审",
    reviewDate: "",
    status: "pending",
  },
];
const REVIEWER_METRICS = [
  {
    name: "王建国",
    completed: 24,
    avgScore: 4.2,
    totalCases: 26,
    acceptance: 92.3,
  },
  {
    name: "刘芳",
    completed: 18,
    avgScore: 4.5,
    totalCases: 20,
    acceptance: 90.0,
  },
  {
    name: "陈海涛",
    completed: 15,
    avgScore: 4.0,
    totalCases: 18,
    acceptance: 83.3,
  },
  {
    name: "黄志强",
    completed: 12,
    avgScore: 4.3,
    totalCases: 14,
    acceptance: 85.7,
  },
  {
    name: "高峰",
    completed: 8,
    avgScore: 4.1,
    totalCases: 10,
    acceptance: 80.0,
  },
];
const DEPT_STAFF_FOR_REVIEW = [
  { id: "S003", name: "王建国", role: "physician", title: "主治医师" },
  { id: "S004", name: "刘芳", role: "physician", title: "副主任医师" },
  { id: "S005", name: "陈海涛", role: "physician", title: "主治医师" },
  { id: "S011", name: "黄志强", role: "physician", title: "住院医师" },
  { id: "S015", name: "高峰", role: "physician", title: "主治医师" },
];

export default function DepartmentPage() {
  const [activeTab, setActiveTab] = useState("staff");
  const [selectedStaff, setSelectedStaff] = useState<StaffMember | null>(null);
  const [roleFilter, setRoleFilter] = useState("all");
  const [searchKeyword, setSearchKeyword] = useState("");
  const [showAddModal, setShowAddModal] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  // Config state
  const [editingConfig, setEditingConfig] = useState(false);
  const [deptConfig] = useState(DEPT_CONFIG);
  // Org state
  const [expandedOrgs, setExpandedOrgs] = useState(["H001", "D001"]);
  const [selectedOrg, setSelectedOrg] = useState<OrgNode | null>(
    ORG_TREE.children?.[0] || null,
  );
  const [orderedChildren, setOrderedChildren] = useState<OrgNode[]>(() =>
    ORG_TREE.children?.[0]?.children
      ? [...(ORG_TREE.children[0]?.children ?? [])]
      : [],
  );
  // Credentials state
  const [selectedCredStaff, setSelectedCredStaff] = useState<StaffRef | null>(
    null,
  );
  // Review state
  const [reviews, setReviews] = useState(PEER_REVIEWS);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [reviewForm, setReviewForm] = useState({
    targetId: "",
    caseType: "CT",
    comment: "",
  });
  const [reviewScore, setReviewScore] = useState(0);
  // [W2-A] API 实时数据状态 (加载失败回退静态演示数据)
  const [loading, setLoading] = useState(true);
  const [dataSource, setDataSource] = useState<"api" | "demo">("demo");
  const [apiError, setApiError] = useState("");
  const [qcStandards, setQcStandards] = useState(QC_STANDARDS);
  const [criticalValues, setCriticalValues] = useState(CRITICAL_VALUES);
  const [orgTree, setOrgTree] = useState<OrgNode>(ORG_TREE);
  const [deptStaff, setDeptStaff] = useState<StaffMember[]>([]);
  const [credentials, setCredentials] = useState(STAFF_CREDENTIALS);
  const [staffForReview, setStaffForReview] = useState(DEPT_STAFF_FOR_REVIEW);
  // [G005 Wave2A P1] 添加/编辑人员表单 (受控) + 本地新增人员
  const [localStaff, setLocalStaff] = useState<StaffMember[]>([]);
  const [addForm, setAddForm] = useState({
    name: "",
    role: "physician",
    title: "",
    dept: "放射科",
  });
  const [addError, setAddError] = useState("");
  const [editForm, setEditForm] = useState({
    name: "",
    role: "physician",
    title: "",
    dept: "放射科",
  });
  const [exportDone, setExportDone] = useState(false);
  // [G005 Wave3A P2] 公告管理
  const [announcements, setAnnouncements] = useState<DeptAnnouncement[]>([]);
  const [activeAnnouncements, setActiveAnnouncements] = useState<
    DeptAnnouncement[]
  >([]);
  const [showAnnounceModal, setShowAnnounceModal] = useState(false);
  const [announceEditId, setAnnounceEditId] = useState<string | null>(null);
  const [announceForm, setAnnounceForm] = useState<{
    title: string;
    content: string;
    category: AnnouncementCategory;
    pinned: boolean;
    expiresAt: string;
  }>({
    title: "",
    content: "",
    category: "notice",
    pinned: false,
    expiresAt: "",
  });
  const [announceError, setAnnounceError] = useState("");
  // [G005 Wave3A P2] 值班管理
  const [onCallMonth, setOnCallMonth] = useState(() =>
    new Date().toISOString().slice(0, 7),
  );
  const [onCallCalendar, setOnCallCalendar] = useState<OnCallCalendar>({
    month: "",
    days: [],
  });
  const [showOnCallModal, setShowOnCallModal] = useState(false);
  const [onCallEditId, setOnCallEditId] = useState<string | null>(null);
  const [onCallForm, setOnCallForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    doctorId: "",
    doctorName: "",
    shift: "DAY" as OnCallShiftType,
    role: "",
  });
  const [onCallError, setOnCallError] = useState("");

  // [W2-A] userApi(员工/资质) + deviceApi(设备) + criticalExtApi(危急值规则) + statsApi(质控)
  const loadDeptData = useCallback(async () => {
    setLoading(true);
    setApiError("");
    try {
      const [usersR, rulesR, devicesR, qualityR] = await Promise.allSettled([
        userApi.list(0, 100),
        criticalExtApi.listRules(),
        deviceApi.list({ take: 50 }),
        statsApi.getQuality(),
      ]);
      const users: DeptUser[] =
        usersR.status === "fulfilled" && usersR.value.success
          ? ((usersR.value.data as DeptUser[] | undefined) ?? [])
          : [];
      const rulesRaw =
        rulesR.status === "fulfilled" && rulesR.value.success
          ? rulesR.value.data
          : null;
      const rules: CriticalExtRuleDto[] = Array.isArray(rulesRaw)
        ? rulesRaw
        : (rulesRaw?.items ?? []);
      const devices: DeviceDto[] =
        devicesR.status === "fulfilled" && devicesR.value.success
          ? (devicesR.value.data ?? [])
          : [];
      const quality: DeptQuality | null =
        qualityR.status === "fulfilled" && qualityR.value.success
          ? qualityR.value.data
          : null;

      const anyReal =
        users.length > 0 || rules.length > 0 || devices.length > 0 || !!quality;
      if (!anyReal) {
        setDataSource("demo");
        setApiError(t("deptPage.apiUnavailable"));
        return;
      }
      setDataSource("api");

      if (users.length > 0) {
        const staff: StaffMember[] = users.map((u) => ({
          id: u.id,
          name: u.name,
          role: "physician",
          title: u.title || u.role || t("secondaryI.department.titleFallback"),
          dept: u.department || "",
          phone: u.phone || "-",
          email: u.email || "-",
          status: "online",
          joinDate: String(u.joinedAt || "").slice(0, 10) || "-",
        }));
        setDeptStaff(staff);
        setStaffForReview(staff.slice(0, 6));
        const sections: Record<string, DeptUser[]> = {};
        users.forEach((u) => {
          const key =
            u.subspecialty ||
            u.department ||
            u.role ||
            t("secondaryI.department.sectionOther");
          (sections[key] = sections[key] || []).push(u);
        });
        const sectionNodes = Object.entries(sections).map(
          ([name, list], i: number) => ({
            id: `SEC-${i + 1}`,
            name,
            type: "section",
            headName: list[0]?.name,
            staffCount: list.length,
            children: list.map((u) => ({
              id: u.id,
              name: `${u.name} · ${u.title || u.role || ""}`,
              type: "group",
              headName: u.name,
              staffCount: 1,
            })),
          }),
        );
        const deviceChildren = devices.map((d) => ({
          id: d.id || d.code,
          name: d.name || d.code,
          type: "group",
          headName: d.modality || t("secondaryI.department.deviceFallback"),
          staffCount: 0,
        }));
        const deviceSection = deviceChildren.length
          ? [
              {
                id: "SEC-DEV",
                name: t("secondaryI.department.examEquipmentSection"),
                type: "section",
                headName: "-",
                staffCount: deviceChildren.length,
                children: deviceChildren,
              },
            ]
          : [];
        const newTree = {
          id: "H001",
          name: "仁爱医院",
          type: "hospital",
          headName: "张伟明",
          children: [
            {
              id: "D001",
              name: "放射科",
              type: "department",
              headName: "张伟明",
              staffCount: users.length,
              children: [...sectionNodes, ...deviceSection],
            },
          ],
        };
        setOrgTree(newTree);
        setSelectedOrg(newTree.children?.[0] || null);
        setOrderedChildren(
          newTree.children?.[0]?.children
            ? [...newTree.children[0].children]
            : [],
        );
        const creds: StaffCredential[] = [];
        users.forEach((u, idx: number) => {
          const certs: string[] = Array.isArray(u.certifications)
            ? u.certifications
            : [];
          certs.slice(0, 3).forEach((c: string, j: number) => {
            creds.push({
              id: `CR-${idx}-${j}`,
              staffId: u.id,
              type: "certification",
              name: c,
              issuingAuthority: t("secondaryI.department.systemRegistered"),
              issueDate: String(u.joinedAt || "").slice(0, 10) || "2024-01-01",
              expiryDate: "2026-12-31",
              status: "active",
            });
          });
        });
        if (creds.length > 0) setCredentials(creds);
      }

      if (rules.length > 0) {
        setCriticalValues(
          rules.map((r, i: number) => ({
            id: r.id || `CV-API-${i + 1}`,
            type: r.name || r.condition || `规则${i + 1}`,
            modality: "",
            threshold: r.condition || "auto",
            alertLevel: String(r.severity || "")
              .toLowerCase()
              .includes("urgent")
              ? "urgent"
              : "critical",
            description:
              r.action || (r.enabled === false ? "已停用" : "自动检测触发"),
          })),
        );
      }

      if (quality) {
        const avg = Number(quality.averageScore) || 0;
        const gradeDist = quality.gradeDistribution || {};
        const aCount = Number(gradeDist["A"] ?? gradeDist["甲"] ?? 0);
        const total = Number(quality.totalReports ?? quality.totalScored ?? 0);
        const timelyRate =
          quality.timelyRate != null && quality.timelyRate !== ""
            ? Number(quality.timelyRate)
            : null;
        const defectRate =
          quality.defectRate != null && quality.defectRate !== ""
            ? Number(quality.defectRate)
            : null;
        const gradeRate = total > 0 ? (aCount / total) * 100 : null;
        const fmtPct = (v: number | null, digits = 1) =>
          v == null || !Number.isFinite(v) ? "-" : `${v.toFixed(digits)}%`;
        const judge = (v: number | null, min?: number, max?: number): string =>
          v == null || !Number.isFinite(v)
            ? "unknown"
            : (min !== undefined && v < min) || (max !== undefined && v > max)
              ? "fail"
              : "pass";
        const completeness = avg > 0 ? avg : null;
        setQcStandards([
          {
            id: "QC001",
            item: "报告书写完整率",
            target: "≥98%",
            current: fmtPct(completeness),
            status: judge(completeness, 98),
          },
          {
            id: "QC002",
            item: "报告及时率",
            target: "≥95%",
            current: timelyRate != null ? `${timelyRate}%` : "-",
            status: judge(timelyRate, 95),
          },
          {
            id: "QC003",
            item: "危急值报告率",
            target: "100%",
            current: "-",
            status: "unknown",
          },
          {
            id: "QC004",
            item: "甲级片率",
            target: "≥85%",
            current: fmtPct(gradeRate),
            status: judge(gradeRate, 85),
          },
          {
            id: "QC005",
            item: "报告缺陷率",
            target: "≤5%",
            current: defectRate != null ? `${defectRate.toFixed(1)}%` : "-",
            status: judge(defectRate, undefined, 5),
          },
          {
            id: "QC006",
            item: "患者满意度",
            target: "≥90%",
            current: "-",
            status: "unknown",
          },
        ]);
      }
    } catch (e) {
      setApiError(
        e instanceof Error ? e.message : t("deptPage.loadFailedFallback"),
      );
      setDataSource("demo");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDeptData();
  }, [loadDeptData]);

  // [G005 Wave3A P2] 公告 + 值班 API 加载 (dept-announcement module)
  const asArray = <T,>(v: unknown): T[] => {
    if (Array.isArray(v)) return v as T[];
    if (v && typeof v === "object") {
      const obj = v as { data?: unknown; items?: unknown };
      if (Array.isArray(obj.data)) return obj.data as T[];
      if (Array.isArray(obj.items)) return obj.items as T[];
    }
    return [];
  };
  const loadDeptMeta = useCallback(async () => {
    const [annR, activeR] = await Promise.allSettled([
      deptApi.listAnnouncements(),
      deptApi.listActiveAnnouncements(),
    ]);
    if (annR.status === "fulfilled" && annR.value.success)
      setAnnouncements(asArray<DeptAnnouncement>(annR.value.data));
    if (activeR.status === "fulfilled" && activeR.value.success)
      setActiveAnnouncements(asArray<DeptAnnouncement>(activeR.value.data));
  }, []);

  const loadOnCallCalendar = useCallback(async (month: string) => {
    const [calR, listR] = await Promise.allSettled([
      deptApi.getCalendar(month),
      deptApi.listSchedules(month),
    ]);
    if (calR.status === "fulfilled" && calR.value.success)
      setOnCallCalendar(calR.value.data);
    const list: OnCallSchedule[] =
      listR.status === "fulfilled" && listR.value.success
        ? asArray<OnCallSchedule>(listR.value.data)
        : [];
    setOnCallCalendar((prev) => ({
      ...prev,
      days: prev.days.map((d: OnCallCalendarDay) => ({
        ...d,
        schedules: list.filter((s) => s.date === d.date),
      })),
    }));
  }, []);

  useEffect(() => {
    void loadDeptMeta();
  }, [loadDeptMeta]);
  useEffect(() => {
    void loadOnCallCalendar(onCallMonth);
  }, [onCallMonth, loadOnCallCalendar]);

  // [G005 Wave3A P2] 公告 CRUD
  const handleAnnounceSave = async () => {
    if (!announceForm.title.trim()) {
      setAnnounceError(t("deptPage.announceTitleRequired"));
      return;
    }
    if (announceForm.content.trim().length < 5) {
      setAnnounceError(t("deptPage.announceContentTooShort"));
      return;
    }
    const payload: Partial<DeptAnnouncement> = {
      title: announceForm.title.trim(),
      content: announceForm.content.trim(),
      category: announceForm.category,
      pinned: announceForm.pinned,
      expiresAt: announceForm.expiresAt || undefined,
      author: t("secondaryI.department.currentUser"),
    };
    try {
      const res = announceEditId
        ? await deptApi.updateAnnouncement(announceEditId, payload)
        : await deptApi.createAnnouncement(payload);
      if (!res.success) {
        setAnnounceError(res.error?.message || t("deptPage.saveFailed"));
        return;
      }
      setShowAnnounceModal(false);
      setAnnounceEditId(null);
      setAnnounceForm({
        title: "",
        content: "",
        category: "notice",
        pinned: false,
        expiresAt: "",
      });
      setAnnounceError("");
      message.success(
        announceEditId
          ? t("deptPage.announceUpdated")
          : t("deptPage.announcePublished"),
      );
      void loadDeptMeta();
    } catch (e) {
      setAnnounceError(
        e instanceof Error ? e.message : t("deptPage.saveFailed"),
      );
    }
  };

  const handleAnnounceTogglePin = async (item: DeptAnnouncement) => {
    try {
      const res = await deptApi.updateAnnouncement(item.id, {
        pinned: !item.pinned,
      });
      if (res.success) {
        setAnnouncements((prev) =>
          prev.map((a) =>
            a.id === item.id ? { ...a, pinned: res.data.pinned } : a,
          ),
        );
        message.success(
          res.data.pinned ? t("deptPage.pinned") : t("deptPage.unpinned"),
        );
        void loadDeptMeta();
      }
    } catch {
      /* 忽略 */
    }
  };

  const handleAnnounceDelete = async (id: string) => {
    try {
      const res = await deptApi.deleteAnnouncement(id);
      if (res.success) {
        setAnnouncements((prev) => prev.filter((a) => a.id !== id));
        message.success(t("deptPage.announceDeleted"));
        void loadDeptMeta();
      }
    } catch {
      /* 忽略 */
    }
  };

  const openAnnounceEdit = (item: DeptAnnouncement) => {
    setAnnounceEditId(item.id);
    setAnnounceForm({
      title: item.title,
      content: item.content,
      category: item.category,
      pinned: item.pinned,
      expiresAt: item.expiresAt || "",
    });
    setAnnounceError("");
    setShowAnnounceModal(true);
  };

  // [G005 Wave3A P2] 值班 CRUD
  const handleOnCallSave = async () => {
    if (!onCallForm.date) {
      setOnCallError(t("deptPage.selectDate"));
      return;
    }
    if (!onCallForm.doctorId.trim() || !onCallForm.doctorName.trim()) {
      setOnCallError(t("deptPage.doctorIdNameRequired"));
      return;
    }
    const payload = {
      date: onCallForm.date,
      doctorId: onCallForm.doctorId.trim(),
      doctorName: onCallForm.doctorName.trim(),
      shift: onCallForm.shift,
      role: onCallForm.role || undefined,
    };
    try {
      const res = onCallEditId
        ? await deptApi.updateSchedule(onCallEditId, payload)
        : await deptApi.createSchedule(payload);
      if (!res.success) {
        setOnCallError(res.error?.message || t("deptPage.saveFailed"));
        return;
      }
      setShowOnCallModal(false);
      setOnCallEditId(null);
      setOnCallError("");
      message.success(
        onCallEditId ? t("deptPage.onCallUpdated") : t("deptPage.onCallAdded"),
      );
      void loadOnCallCalendar(onCallMonth);
    } catch (e) {
      setOnCallError(e instanceof Error ? e.message : t("deptPage.saveFailed"));
    }
  };

  const handleOnCallDelete = async (id: string) => {
    try {
      const res = await deptApi.deleteSchedule(id);
      if (res.success) {
        message.success(t("deptPage.onCallDeleted"));
        void loadOnCallCalendar(onCallMonth);
      }
    } catch {
      /* 忽略 */
    }
  };

  const openOnCallEdit = (item: OnCallSchedule) => {
    setOnCallEditId(item.id);
    setOnCallForm({
      date: item.date,
      doctorId: item.doctorId,
      doctorName: item.doctorName,
      shift: item.shift,
      role: item.role || "",
    });
    setOnCallError("");
    setShowOnCallModal(true);
  };

  const openOnCallAdd = (date?: string, shift?: string) => {
    setOnCallEditId(null);
    setOnCallForm({
      date: date || new Date().toISOString().slice(0, 10),
      doctorId: "",
      doctorName: "",
      shift: (shift || "DAY") as OnCallShiftType,
      role: "",
    });
    setOnCallError("");
    setShowOnCallModal(true);
  };

  const panel = {
    background: C.white,
    borderRadius: 8,
    boxShadow: "0 1px 3px rgba(0,0,0,0.1)",
    border: `1px solid ${C.borderLight}`,
    overflow: "hidden",
  };
  const pH = {
    padding: "12px 16px",
    borderBottom: `1px solid ${C.borderLight}`,
    fontSize: 14,
    fontWeight: 600,
    color: C.textDark,
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    background: "var(--bg-card)",
  };
  const pB = { padding: "var(--space-4, 16px)" };
  const tb = (a: boolean) => ({
    padding: "10px 16px",
    border: "none",
    background: "none",
    cursor: "pointer",
    fontSize: 12,
    fontWeight: a ? 600 : 400,
    color: a ? C.primary : C.textMid,
    borderBottom: a ? `2px solid ${C.primary}` : "2px solid transparent",
    marginBottom: -1,
  });
  // [G005 Wave3A P2] 公告/值班 tab 内嵌小按钮与表头样式
  const miniBtn = (color: string) => ({
    padding: "3px 10px",
    borderRadius: 4,
    border: `1px solid ${color}55`,
    background: `${color}14`,
    color,
    cursor: "pointer",
    fontSize: 12,
    display: "flex",
    alignItems: "center",
    gap: "var(--space-1, 4px)",
  });
  const thStyle = {
    padding: "8px 10px",
    borderBottom: `1px solid ${C.border}`,
    color: C.textMid,
    fontWeight: 500,
  };

  const toggleOrg = (id: string) =>
    setExpandedOrgs((p) =>
      p.includes(id) ? p.filter((x) => x !== id) : [...p, id],
    );

  const renderOrgNode = (node: OrgNode, depth = 0) => {
    const isExp = expandedOrgs.includes(node.id);
    const hasChildren = node.children && node.children.length > 0;
    const tColors: Record<string, string> = {
      hospital: C.danger,
      department: C.primary,
      section: C.accent,
      group: C.success,
    };
    return (
      <div key={node.id}>
        <div
          role="button"
          tabIndex={0}
          aria-label={node.name}
          onClick={() => {
            setSelectedOrg(node);
            if (hasChildren) toggleOrg(node.id);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              if (e.repeat) return;
              setSelectedOrg(node);
              if (hasChildren) toggleOrg(node.id);
            }
          }}
          style={{
            display: "flex",
            alignItems: "center",
            gap: "var(--space-2, 8px)",
            padding: "8px 12px",
            marginLeft: depth * 20,
            cursor: "pointer",
            borderRadius: 6,
            background:
              selectedOrg?.id === node.id ? C.primaryLighter : "transparent",
            border: `1px solid ${selectedOrg?.id === node.id ? C.primary : "transparent"}`,
            transition: "all 0.15s",
          }}
        >
          {hasChildren ? (
            isExp ? (
              <ChevronDown size={14} color={C.textMid} />
            ) : (
              <ChevronRight size={14} color={C.textMid} />
            )
          ) : (
            <div style={{ width: 14 }} />
          )}
          <div
            style={{
              width: 8,
              height: 8,
              borderRadius: 2,
              background: tColors[node.type],
            }}
          />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 12, fontWeight: 500, color: C.textDark }}>
              {node.name}
            </div>
            <div style={{ fontSize: 12, color: C.textLight }}>
              {node.type === "hospital"
                ? t("deptPage.hospital")
                : node.type === "department"
                  ? t("deptPage.department")
                  : node.type === "section"
                    ? t("deptPage.section")
                    : t("deptPage.group")}
              {node.headName && ` · ${node.headName}`}
              {node.staffCount &&
                ` · ${t("secondaryI.department.staffCountUnit", { count: node.staffCount })}`}
            </div>
          </div>
        </div>
        {hasChildren &&
          isExp &&
          node.children?.map((child) => renderOrgNode(child, depth + 1))}
      </div>
    );
  };

  const moveChild = (idx: number, dir: number) =>
    setOrderedChildren((prev) => {
      const next = [...prev];
      const j = idx + dir;
      if (j < 0 || j >= next.length) return prev;
      [next[idx], next[j]] = [next[j]!, next[idx]!];
      return next;
    });

  const getExpiryStatus = (expiryDate: string) => {
    const now = new Date("2026-05-01");
    const exp = new Date(expiryDate);
    const diff = Math.ceil((exp.getTime() - now.getTime()) / 86400000);
    if (diff < 0)
      return { label: t("deptPage.expired"), color: C.danger, bg: C.dangerBg };
    if (diff <= 30)
      return {
        label: t("deptPage.expiringSoon"),
        color: C.warning,
        bg: C.warningBg,
      };
    return { label: t("deptPage.valid"), color: C.success, bg: C.successBg };
  };

  const handleAssignReview = () => {
    const target = staffForReview.find((s) => s.id === reviewForm.targetId);
    if (!target) return;
    setReviews([
      ...reviews,
      {
        id: `PR-${String(reviews.length + 1).padStart(3, "0")}`,
        reviewerId: "S003",
        reviewerName: "王建国",
        targetId: target.id,
        targetName: target.name,
        // [v3.0.6.21-2] 演示病例号按评审序号确定性派生
        caseId: `CASE-2026-${String(Math.floor(seededUnit(`dept:case:${reviews.length + 1}`) * 1000)).padStart(4, "0")}`,
        caseType: reviewForm.caseType,
        score: 0,
        comment: t("secondaryI.department.reviewPending"),
        reviewDate: "",
        status: "pending",
      },
    ]);
    setShowReviewModal(false);
    setReviewForm({ targetId: "", caseType: "CT", comment: "" });
  };

  const handleSubmitReview = (id: string) => {
    setReviews((prev) =>
      prev.map((r) =>
        r.id === id
          ? {
              ...r,
              score: reviewScore,
              comment:
                reviewForm.comment || t("secondaryI.department.reviewDone"),
              reviewDate: "2026-05-01",
              status: "completed",
            }
          : r,
      ),
    );
    setReviewScore(0);
  };

  // [G005 Wave2A P1] 角色 → 后端枚举 (userApi)
  const ROLE_TO_API: Record<string, ApiRole> = {
    director: "DIRECTOR",
    vice_director: "DIRECTOR",
    physician: "DOCTOR",
    technician: "TECHNICIAN",
    nurse: "NURSE",
    intern: "TECHNICIAN",
  };

  // [G005 Wave2A P1] 添加人员: userApi.create 真实创建 (后端 users 有 POST), 失败回退本地列表
  const handleAddStaff = async () => {
    if (!addForm.name.trim()) {
      setAddError(t("deptPage.nameRequired"));
      return;
    }
    const newStaff: StaffMember = {
      id: uniqueId("S"),
      name: addForm.name.trim(),
      role: addForm.role as StaffMember["role"],
      title: addForm.title.trim() || "医师",
      dept: addForm.dept.trim() || "放射科",
      phone: "-",
      email: "-",
      status: "online",
      joinDate: new Date().toISOString().slice(0, 10),
    };
    const applyLocal = (suffix: string) => {
      setLocalStaff((prev) => [newStaff, ...prev]);
      setDeptStaff((prev) => [newStaff, ...prev]);
      message.success(
        t("secondaryI.department.addStaffSuccess", {
          name: newStaff.name,
          suffix,
        }),
      );
      setShowAddModal(false);
      setAddForm({ name: "", role: "physician", title: "", dept: "放射科" });
      setAddError("");
    };
    try {
      const res = await userApi.create({
        username: uniqueId("user"),
        password: `Ris@${uniqueId("").replace(/-/g, "")}`,
        fullName: newStaff.name,
        role: ROLE_TO_API[addForm.role] || "DOCTOR",
        department: newStaff.dept,
      });
      if (res.success) {
        applyLocal(t("deptPage.addedViaApi"));
        return;
      }
    } catch {
      /* 后端不可用 → 本地记录 */
    }
    applyLocal(t("deptPage.addedLocally"));
  };

  // [G005 Wave2A P1] 编辑人员: 预填表单 → userApi.update → 失败回退本地
  const handleEditStaff = () => {
    if (!selectedStaff) return;
    const updated: StaffMember = {
      ...selectedStaff,
      name: editForm.name.trim(),
      role: editForm.role as StaffMember["role"],
      title: editForm.title.trim(),
      dept: editForm.dept.trim(),
    };
    const applyLocal = (suffix: string) => {
      setSelectedStaff(updated);
      setLocalStaff((prev) =>
        prev.map((s) => (s.id === updated.id ? updated : s)),
      );
      message.success(
        t("secondaryI.department.updateStaffSuccess", {
          name: updated.name,
          suffix,
        }),
      );
      setShowEditModal(false);
    };
    void (async () => {
      try {
        const res = await userApi.update(selectedStaff.id, {
          fullName: updated.name,
          role: ROLE_TO_API[editForm.role] || "DOCTOR",
          department: updated.dept,
        });
        if (res.success) {
          applyLocal(t("deptPage.updatedViaApi"));
          return;
        }
      } catch {
        /* 后端不可用 → 本地记录 */
      }
      applyLocal(t("deptPage.updatedLocally"));
    })();
  };

  // [G005 Wave2A P1] 导出报表: 使用页面已加载数据生成真实 CSV 并下载
  const handleExportReport = () => {
    setShowExportModal(true);
    setExportDone(false);
    setTimeout(() => {
      const staffSource = deptStaff.length > 0 ? deptStaff : DEPT_STAFF;
      const csvLines = [
        [t("secondaryI.department.exportReportTitle")],
        [
          t("secondaryI.department.exportTime"),
          new Date().toLocaleString("zh-CN", { hour12: false }),
        ],
        [
          t("secondaryI.department.exportStaffList"),
          t("secondaryI.department.exportStaffCount", {
            count: staffSource.length,
          }),
        ],
        [
          t("secondaryI.department.exportColName"),
          t("secondaryI.department.exportColTitle"),
          t("secondaryI.department.exportColRole"),
          t("secondaryI.department.exportColDept"),
        ],
        ...staffSource.map((s) => [
          s.name,
          s.title || s.role,
          s.role,
          s.dept || "-",
        ]),
        [],
        [t("secondaryI.department.exportQcStandards")],
        [
          t("secondaryI.department.exportColMetric"),
          t("secondaryI.department.exportColTarget"),
          t("secondaryI.department.exportColCurrent"),
          t("secondaryI.department.exportColStatus"),
        ],
        ...qcStandards.map((q) => [
          q.item,
          q.target,
          q.current,
          q.status === "pass"
            ? t("secondaryI.department.exportPass")
            : q.status === "fail"
              ? t("secondaryI.department.qcFail")
              : "-",
        ]),
        [],
        [t("secondaryI.department.exportCriticalRules")],
        [
          t("secondaryI.department.exportColRuleName"),
          t("secondaryI.department.exportColExamType"),
          t("secondaryI.department.exportColThreshold"),
          t("secondaryI.department.exportColLevel"),
          t("secondaryI.department.exportColDesc"),
        ],
        ...criticalValues.map((c) => [
          c.type,
          c.modality || "-",
          c.threshold,
          c.alertLevel === "critical"
            ? t("secondaryI.department.exportLevelCritical")
            : t("secondaryI.department.exportLevelUrgent"),
          c.description,
        ]),
      ];
      const csv = csvLines
        .map((row) =>
          row
            .map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`)
            .join(","),
        )
        .join("\r\n");
      const blob = new Blob(["\ufeff" + csv], {
        type: "text/csv;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = t("secondaryI.department.exportFileName", {
        date: new Date().toISOString().slice(0, 10),
      });
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setExportDone(true);
    }, 400);
  };

  return (
    <PageContainer
      background="gray"
      maxWidth="full"
      padding={16}
      testId="department-page"
    >
      <DepartmentHeader
        onExport={() => handleExportReport()}
        onAdd={() => setShowAddModal(true)}
      />
      {/* [G005 Wave3A P2] 活动公告条 (dept-announcements/active) */}
      {activeAnnouncements.length > 0 && (
        <div
          data-testid="dept-active-announcements"
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 6,
            margin: "0 16px 12px",
            padding: "10px 14px",
            background: "var(--color-warning-bg)",
            border: "1px solid var(--color-warning-border)",
            borderRadius: 8,
          }}
        >
          {activeAnnouncements.slice(0, 3).map((a) => (
            <div
              key={a.id}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "var(--space-2, 8px)",
                fontSize: 12,
              }}
            >
              {a.pinned ? (
                <Pin size={13} color={C.warning} />
              ) : (
                <Megaphone size={13} color={C.info} />
              )}
              <strong style={{ color: C.textDark, whiteSpace: "nowrap" }}>
                {a.title}
              </strong>
              <span
                style={{
                  color: C.textMid,
                  flex: 1,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {a.content}
              </span>
              <span
                style={{
                  color: C.textLight,
                  fontSize: 12,
                  whiteSpace: "nowrap",
                }}
              >
                {a.author} · {t("deptPage.until")} {a.expiresAt}
              </span>
            </div>
          ))}
        </div>
      )}
      <DepartmentStats />
      {/* [W2-A] 数据源状态条 */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          marginBottom: "var(--space-3, 12px)",
          fontSize: 12,
          flexWrap: "wrap",
          padding: "0 16px",
        }}
      >
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            padding: "3px 12px",
            borderRadius: 999,
            background:
              dataSource === "api"
                ? "var(--color-success-bg)"
                : "var(--color-warning-bg)",
            color:
              dataSource === "api" ? "#059669" : "var(--color-warning-600)",
            fontWeight: 600,
          }}
        >
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: "50%",
              background:
                dataSource === "api" ? "#059669" : "var(--color-warning-600)",
            }}
          />
          {loading
            ? t("deptPage.syncing")
            : dataSource === "api"
              ? t("deptPage.dataSourceApi")
              : t("deptPage.dataSourceDemo")}
        </span>
        {apiError && (
          <span style={{ color: "var(--color-error-600)" }}>
            {apiError}
            <button
              onClick={() => void loadDeptData()}
              style={{
                marginLeft: "var(--space-2, 8px)",
                padding: "2px 10px",
                borderRadius: 4,
                border: "1px solid var(--color-error-600)",
                background: "transparent",
                color: "var(--color-error-600)",
                cursor: "pointer",
                fontSize: 12,
              }}
            >
              {t("deptPage.retry")}
            </button>
          </span>
        )}
        <span style={{ color: "#9ca3af" }}>
          {t("deptPage.reviewBlockNote")}
        </span>
      </div>
      <div
        style={{
          display: "flex",
          gap: "var(--space-1, 4px)",
          padding: "0 16px",
          borderBottom: `1px solid ${C.borderLight}`,
          background: "var(--bg-card)",
          overflowX: "auto",
          whiteSpace: "nowrap",
        }}
      >
        {(
          [
            ["staff", t("deptPage.tabStaff"), Users],
            ["performance", t("deptPage.tabPerformance"), BarChart3],
            ["attendance", t("deptPage.tabAttendance"), Calendar],
            ["config", t("deptPage.tabConfig"), Settings],
            ["org", t("deptPage.tabOrg"), Users],
            ["credentials", t("deptPage.tabCredentials"), Award],
            ["kpi", t("deptPage.tabKpi"), BarChart3],
            ["review", t("deptPage.tabReview"), Eye],
            ["announce", t("deptPage.tabAnnounce"), Megaphone],
            ["oncall", t("deptPage.tabOnCall"), CalendarClock],
          ] as [string, string, typeof Users][]
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            style={tb(activeTab === id)}
            onClick={() => setActiveTab(id)}
          >
            <Icon
              style={{
                width: 14,
                height: 14,
                marginRight: "var(--space-1, 4px)",
              }}
            />
            {label}
          </button>
        ))}
      </div>
      {activeTab === "staff" && (
        <DepartmentStaffList
          selectedStaff={selectedStaff}
          setSelectedStaff={setSelectedStaff}
          roleFilter={roleFilter}
          setRoleFilter={setRoleFilter}
          searchKeyword={searchKeyword}
          setSearchKeyword={setSearchKeyword}
          onEdit={() => {
            if (selectedStaff) {
              setEditForm({
                name: selectedStaff.name,
                role: selectedStaff.role,
                title: selectedStaff.title,
                dept: selectedStaff.dept,
              });
              setShowEditModal(true);
            }
          }}
          extraStaff={localStaff}
        />
      )}
      {activeTab === "performance" && (
        <DepartmentFinanceSummary activeTab="performance" />
      )}
      {activeTab === "attendance" && <DepartmentSchedule />}
      {activeTab === "kpi" && <DepartmentFinanceSummary activeTab="kpi" />}

      {/* Config tab */}
      {activeTab === "config" && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "var(--space-4, 16px)",
            marginBottom: "var(--space-4, 16px)",
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "var(--space-4, 16px)",
            }}
          >
            <div style={panel}>
              <div style={pH}>
                <span>{t("deptPage.deptInfo")}</span>
                <button
                  onClick={() => setEditingConfig(!editingConfig)}
                  style={{
                    padding: "4px 12px",
                    background: editingConfig ? C.success : C.primary,
                    color: C.white,
                    border: "none",
                    borderRadius: 4,
                    cursor: "pointer",
                    fontSize: 12,
                    display: "flex",
                    alignItems: "center",
                    gap: "var(--space-1, 4px)",
                  }}
                >
                  {editingConfig ? (
                    <>
                      <Save style={{ width: 12, height: 12 }} />{" "}
                      {t("deptPage.save")}
                    </>
                  ) : (
                    <>
                      <Edit3 style={{ width: 12, height: 12 }} />{" "}
                      {t("deptPage.edit")}
                    </>
                  )}
                </button>
              </div>
              <div style={pB}>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: "var(--space-4, 16px)",
                  }}
                >
                  {[
                    [t("deptPage.deptName"), deptConfig.name],
                    [t("deptPage.deptCode"), deptConfig.code],
                    [t("deptPage.deptDirector"), deptConfig.director],
                    [t("deptPage.deptPhone"), deptConfig.phone],
                    [t("deptPage.deptLocation"), deptConfig.location],
                    [t("deptPage.deptEstablished"), deptConfig.established],
                  ].map(([l, v]) => (
                    <div key={l}>
                      <div
                        style={{
                          fontSize: 12,
                          color: C.textMid,
                          marginBottom: "var(--space-1, 4px)",
                        }}
                      >
                        {l}
                      </div>
                      <div
                        style={{
                          fontSize: 14,
                          fontWeight: 500,
                          color: C.textDark,
                        }}
                      >
                        {v}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div style={panel}>
              <div style={pH}>
                <span>{t("deptPage.shiftConfig")}</span>
              </div>
              <div style={pB}>
                {SHIFTS.map((s) => (
                  <div
                    key={s.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "var(--space-3, 12px)",
                      padding: "10px 12px",
                      background: "var(--bg-card)",
                      borderRadius: 6,
                      marginBottom: "var(--space-2, 8px)",
                    }}
                  >
                    <div
                      style={{
                        width: 12,
                        height: 12,
                        borderRadius: 3,
                        background: s.color,
                      }}
                    />
                    <div style={{ flex: 1 }}>
                      <div
                        style={{
                          fontSize: 14,
                          fontWeight: 500,
                          color: C.textDark,
                        }}
                      >
                        {s.name}
                      </div>
                      <div style={{ fontSize: 12, color: C.textMid }}>
                        {s.time}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "var(--space-4, 16px)",
            }}
          >
            <div style={panel}>
              <div style={pH}>
                <span>{t("deptPage.qcConfig")}</span>
                <span style={{ fontSize: 12, color: C.success }}>
                  {dataSource === "api"
                    ? t("deptPage.apiLive")
                    : t("deptPage.demoData")}
                  {qcStandards.length > 0 &&
                  qcStandards.every((q) => q.status === "pass")
                    ? ` · ${t("deptPage.allPass")}`
                    : ""}
                </span>
              </div>
              <div style={pB}>
                <DataTable
                  dataSource={qcStandards}
                  rowKey="id"
                  pagination={false}
                  columns={[
                    {
                      title: t("deptPage.metric"),
                      dataIndex: "item",
                      render: (v: string) => (
                        <span style={{ color: C.textDark }}>{v}</span>
                      ),
                    },
                    {
                      title: t("deptPage.target"),
                      dataIndex: "target",
                      align: "center",
                      render: (v: string) => (
                        <span style={{ color: C.textMid }}>{v}</span>
                      ),
                    },
                    {
                      title: t("deptPage.current"),
                      dataIndex: "current",
                      align: "center",
                      render: (v: string) => (
                        <span style={{ color: C.textDark, fontWeight: 500 }}>
                          {v}
                        </span>
                      ),
                    },
                    {
                      title: t("deptPage.status"),
                      key: "status",
                      align: "center",
                      render: (_: unknown, q: (typeof qcStandards)[number]) =>
                        q.status === "pass" ? (
                          <span
                            style={{
                              padding: "2px 8px",
                              borderRadius: 4,
                              fontSize: 12,
                              background: C.successBg,
                              color: C.success,
                            }}
                          >
                            {t("deptPage.pass")}
                          </span>
                        ) : q.status === "fail" ? (
                          <span
                            style={{
                              padding: "2px 8px",
                              borderRadius: 4,
                              fontSize: 12,
                              background: C.dangerBg,
                              color: C.danger,
                            }}
                          >
                            {t("secondaryI.department.qcFail")}
                          </span>
                        ) : (
                          <span style={{ color: C.textLight }}>-</span>
                        ),
                    },
                  ]}
                />
              </div>
            </div>
            <div style={panel}>
              <div style={pH}>
                <span>{t("deptPage.criticalValueConfig")}</span>
                <span style={{ fontSize: 12, color: C.textLight }}>
                  {dataSource === "api"
                    ? t("deptPage.criticalApiLive")
                    : t("deptPage.demoData")}
                </span>
              </div>
              <div style={pB}>
                {criticalValues.map((cv) => (
                  <div
                    key={cv.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "var(--space-3, 12px)",
                      padding: "10px 12px",
                      background: "var(--bg-card)",
                      borderRadius: 6,
                      marginBottom: "var(--space-2, 8px)",
                      borderLeft: `3px solid ${cv.alertLevel === "critical" ? C.danger : C.warning}`,
                    }}
                  >
                    <div style={{ flex: 1 }}>
                      <div
                        style={{
                          fontSize: 12,
                          fontWeight: 500,
                          color: C.textDark,
                        }}
                      >
                        {cv.type}
                      </div>
                      <div style={{ fontSize: 12, color: C.textMid }}>
                        {cv.modality ? `${cv.modality} · ` : ""}
                        {t("deptPage.threshold")}: {cv.threshold} ·{" "}
                        {cv.description}
                      </div>
                    </div>
                    <span
                      style={{
                        padding: "2px 8px",
                        borderRadius: 4,
                        fontSize: 12,
                        background:
                          cv.alertLevel === "critical"
                            ? C.dangerBg
                            : C.warningBg,
                        color:
                          cv.alertLevel === "critical" ? C.danger : C.warning,
                      }}
                    >
                      {cv.alertLevel === "critical"
                        ? t("deptPage.criticalShort")
                        : t("deptPage.urgentShort")}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Org tab */}
      {activeTab === "org" && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "280px 1fr",
            gap: "var(--space-4, 16px)",
            marginBottom: "var(--space-4, 16px)",
          }}
        >
          <div style={panel}>
            <div style={pH}>
              <span>{t("deptPage.orgTree")}</span>
              <span style={{ fontSize: 12, color: C.textLight }}>
                {dataSource === "api"
                  ? t("deptPage.orgDeviceLive")
                  : t("deptPage.orgTreeHint")}
              </span>
            </div>
            <div
              style={{
                padding: "var(--space-4, 16px)",
                maxHeight: 500,
                overflow: "auto",
              }}
            >
              {renderOrgNode(orgTree)}
            </div>
          </div>
          <div style={panel}>
            <div style={pH}>
              <span>{selectedOrg?.name || t("deptPage.nodeDetail")}</span>
            </div>
            <div style={pB}>
              {selectedOrg ? (
                <div>
                  <div
                    style={{
                      fontSize: 18,
                      fontWeight: 700,
                      color: C.textDark,
                      marginBottom: "var(--space-2, 8px)",
                    }}
                  >
                    {selectedOrg.name}
                  </div>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr",
                      gap: "var(--space-3, 12px)",
                      marginBottom: "var(--space-4, 16px)",
                    }}
                  >
                    <div>
                      <span style={{ color: C.textMid, fontSize: 12 }}>
                        {t("deptPage.typeLabel")}
                      </span>
                      <span style={{ fontSize: 12, color: C.textDark }}>
                        {selectedOrg.type === "hospital"
                          ? t("deptPage.hospital")
                          : selectedOrg.type === "department"
                            ? t("deptPage.department")
                            : selectedOrg.type === "section"
                              ? t("deptPage.section")
                              : t("deptPage.group")}
                      </span>
                    </div>
                    <div>
                      <span style={{ color: C.textMid, fontSize: 12 }}>
                        {t("deptPage.ownerLabel")}
                      </span>
                      <span style={{ fontSize: 12, color: C.textDark }}>
                        {selectedOrg.headName || "-"}
                      </span>
                    </div>
                    <div>
                      <span style={{ color: C.textMid, fontSize: 12 }}>
                        {t("deptPage.staffCountLabel")}
                      </span>
                      <span style={{ fontSize: 12, color: C.textDark }}>
                        {selectedOrg.staffCount || "-"}
                      </span>
                    </div>
                    <div>
                      <span style={{ color: C.textMid, fontSize: 12 }}>
                        {t("deptPage.nodeIdLabel")}
                      </span>
                      <span style={{ fontSize: 12, color: C.textLight }}>
                        {selectedOrg.id}
                      </span>
                    </div>
                  </div>
                  {selectedOrg.children && selectedOrg.children.length > 0 && (
                    <div
                      style={{
                        padding: "var(--space-3, 12px)",
                        background: C.bgLight,
                        borderRadius: 6,
                        border: `1px solid ${C.border}`,
                      }}
                    >
                      <div
                        style={{
                          fontSize: 12,
                          color: C.textMid,
                          marginBottom: "var(--space-2, 8px)",
                        }}
                      >
                        {t("deptPage.childNodes", {
                          count: orderedChildren.length,
                        })}
                      </div>
                      {orderedChildren.map((child, idx) => (
                        <div
                          key={child.id}
                          style={{
                            padding: "6px 4px",
                            borderBottom: `1px solid ${C.borderLight}`,
                            fontSize: 12,
                            color: C.textDark,
                            display: "flex",
                            alignItems: "center",
                            gap: "var(--space-2, 8px)",
                          }}
                        >
                          <span
                            style={{
                              width: 18,
                              color: C.textLight,
                              fontSize: 11,
                            }}
                          >
                            {idx + 1}.
                          </span>
                          <span style={{ flex: 1 }}>{child.name}</span>
                          <button
                            onClick={() => moveChild(idx, -1)}
                            disabled={idx === 0}
                            title={t("deptPage.moveUp")}
                            style={{
                              border: `1px solid ${C.border}`,
                              background: idx === 0 ? C.bgLight : C.white,
                              color: idx === 0 ? C.textLight : C.textDark,
                              cursor: idx === 0 ? "not-allowed" : "pointer",
                              borderRadius: 4,
                              padding: "2px 6px",
                            }}
                          >
                            <ChevronUp size={12} />
                          </button>
                          <button
                            onClick={() => moveChild(idx, 1)}
                            disabled={idx === orderedChildren.length - 1}
                            title={t("deptPage.moveDown")}
                            style={{
                              border: `1px solid ${C.border}`,
                              background:
                                idx === orderedChildren.length - 1
                                  ? C.bgLight
                                  : C.white,
                              color:
                                idx === orderedChildren.length - 1
                                  ? C.textLight
                                  : C.textDark,
                              cursor:
                                idx === orderedChildren.length - 1
                                  ? "not-allowed"
                                  : "pointer",
                              borderRadius: 4,
                              padding: "2px 6px",
                            }}
                          >
                            <ChevronDown size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div
                  style={{
                    color: C.textLight,
                    textAlign: "center",
                    padding: "var(--space-10, 40px)",
                  }}
                >
                  {t("deptPage.selectOrgNode")}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Credentials tab */}
      {activeTab === "credentials" && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "280px 1fr",
            gap: "var(--space-4, 16px)",
            marginBottom: "var(--space-4, 16px)",
          }}
        >
          <div style={panel}>
            <div style={pH}>
              <span>{t("deptPage.staffCredentials")}</span>
              <span style={{ fontSize: 12, color: C.textLight }}>
                {dataSource === "api"
                  ? t("deptPage.userApiLive")
                  : t("deptPage.demoData")}
              </span>
            </div>
            <div style={{ padding: "var(--space-3, 12px)" }}>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "var(--space-2, 8px)",
                  maxHeight: 400,
                  overflow: "auto",
                }}
              >
                {(deptStaff.length > 0
                  ? deptStaff
                  : [
                      selectedStaff || {
                        id: "S001",
                        name: "张伟明",
                        title: "主任医师",
                      },
                    ]
                ).map((s) => (
                  <div
                    key={s.id}
                    role="button"
                    tabIndex={0}
                    aria-label={s.name}
                    onClick={() => setSelectedCredStaff(s)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        if (e.repeat) return;
                        setSelectedCredStaff(s);
                      }
                    }}
                    style={{
                      padding: "10px 12px",
                      borderRadius: 6,
                      cursor: "pointer",
                      background:
                        selectedCredStaff?.id === s.id
                          ? C.primaryLighter
                          : C.white,
                      border: `1px solid ${selectedCredStaff?.id === s.id ? C.primary : C.borderLight}`,
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                    }}
                  >
                    <div
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: "50%",
                        background: C.primaryLight,
                        color: C.white,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 14,
                        fontWeight: 600,
                      }}
                    >
                      {s.name.charAt(0)}
                    </div>
                    <div>
                      <div
                        style={{
                          fontSize: 12,
                          fontWeight: 500,
                          color: C.textDark,
                        }}
                      >
                        {s.name}
                      </div>
                      <div style={{ fontSize: 12, color: C.textMid }}>
                        {s.title}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div style={panel}>
            <div style={pH}>
              <span>
                {selectedCredStaff?.name || t("deptPage.selectStaff")} -{" "}
                {t("deptPage.credentials")}
              </span>
            </div>
            <div style={pB}>
              {credentials.filter((c) => c.staffId === selectedCredStaff?.id)
                .length === 0 ? (
                <div
                  style={{
                    textAlign: "center",
                    padding: "var(--space-10, 40px)",
                    color: C.textLight,
                  }}
                >
                  {t("deptPage.noCredentials")}
                </div>
              ) : (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "var(--space-3, 12px)",
                  }}
                >
                  {credentials
                    .filter((c) => c.staffId === selectedCredStaff?.id)
                    .map((c) => {
                      const expiry = getExpiryStatus(c.expiryDate);
                      return (
                        <div
                          key={c.id}
                          style={{
                            padding: 14,
                            background: C.white,
                            borderRadius: 8,
                            border: `1px solid ${C.borderLight}`,
                            borderLeft: `4px solid ${expiry.color}`,
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                            }}
                          >
                            <div>
                              <div
                                style={{
                                  fontSize: 14,
                                  fontWeight: 600,
                                  color: C.textDark,
                                }}
                              >
                                {c.name}
                              </div>
                              <div
                                style={{
                                  fontSize: 12,
                                  color: C.textMid,
                                  marginTop: "var(--space-1, 4px)",
                                }}
                              >
                                {c.type === "license"
                                  ? t("deptPage.license")
                                  : c.type === "certification"
                                    ? t("deptPage.certification")
                                    : t("deptPage.cme")}{" "}
                                · {c.issuingAuthority}
                              </div>
                            </div>
                            <span
                              style={{
                                padding: "2px 10px",
                                borderRadius: 4,
                                fontSize: 12,
                                fontWeight: 600,
                                background: expiry.bg,
                                color: expiry.color,
                              }}
                            >
                              {expiry.label}
                            </span>
                          </div>
                          <div
                            style={{
                              marginTop: "var(--space-2, 8px)",
                              display: "flex",
                              gap: "var(--space-4, 16px)",
                              fontSize: 12,
                              color: C.textMid,
                            }}
                          >
                            <span>
                              {t("deptPage.issued")}：{c.issueDate}
                            </span>
                            <span>
                              {t("deptPage.expires")}：{c.expiryDate}
                            </span>
                            {c.credits && (
                              <span>
                                {t("deptPage.creditsLabel", {
                                  credits: c.credits,
                                })}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
              {credentials.filter(
                (c) =>
                  getExpiryStatus(c.expiryDate).label !== t("deptPage.valid"),
              ).length > 0 && (
                <div
                  style={{
                    marginTop: "var(--space-4, 16px)",
                    padding: "var(--space-3, 12px)",
                    background: C.dangerBg,
                    borderRadius: 6,
                    border: `1px solid ${C.danger}30`,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      marginBottom: "var(--space-2, 8px)",
                    }}
                  >
                    <AlertTriangle size={14} color={C.danger} />
                    <span
                      style={{ fontSize: 12, fontWeight: 500, color: C.danger }}
                    >
                      {t("deptPage.expiryReminder")}
                    </span>
                  </div>
                  {credentials
                    .filter(
                      (c) =>
                        getExpiryStatus(c.expiryDate).label !==
                        t("deptPage.valid"),
                    )
                    .slice(0, 5)
                    .map((c) => (
                      <div
                        key={c.id}
                        style={{
                          fontSize: 12,
                          color: C.textMid,
                          padding: "4px 0",
                          borderBottom: `1px solid ${C.danger}20`,
                        }}
                      >
                        {c.name}（{c.expiryDate}）
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Review tab */}
      {activeTab === "review" && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 320px",
            gap: "var(--space-4, 16px)",
            marginBottom: "var(--space-4, 16px)",
          }}
        >
          <div style={panel}>
            <div style={pH}>
              <span>{t("deptPage.reviewTasks")}</span>
              <span style={{ fontSize: 12, color: C.textLight }}>
                {t("deptPage.demoData")}
              </span>
              <button
                onClick={() => setShowReviewModal(true)}
                style={{
                  padding: "4px 10px",
                  background: C.primary,
                  color: C.white,
                  border: "none",
                  borderRadius: 4,
                  cursor: "pointer",
                  fontSize: 12,
                  display: "flex",
                  alignItems: "center",
                  gap: "var(--space-1, 4px)",
                }}
              >
                <Plus size={12} /> {t("deptPage.assignReview")}
              </button>
            </div>
            <div style={{ maxHeight: 500, overflow: "auto" }}>
              {reviews.map((r) => (
                <div
                  key={r.id}
                  style={{
                    padding: 14,
                    borderBottom: `1px solid ${C.borderLight}`,
                    borderLeft: `4px solid ${r.status === "completed" ? C.success : C.warning}`,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      marginBottom: "var(--space-1, 4px)",
                    }}
                  >
                    <div>
                      <div
                        style={{
                          fontSize: 12,
                          fontWeight: 600,
                          color: C.textDark,
                        }}
                      >
                        {r.targetName}
                      </div>
                      <div style={{ fontSize: 12, color: C.textMid }}>
                        {r.caseType} · {r.caseId}
                      </div>
                    </div>
                    <span
                      style={{
                        padding: "2px 8px",
                        borderRadius: 4,
                        fontSize: 12,
                        background:
                          r.status === "completed" ? C.successBg : C.warningBg,
                        color: r.status === "completed" ? C.success : C.warning,
                      }}
                    >
                      {r.status === "completed"
                        ? t("secondaryI.department.scoreValue", {
                            score: r.score,
                          })
                        : t("deptPage.pendingReview")}
                    </span>
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      color: C.textLight,
                      marginTop: "var(--space-1, 4px)",
                    }}
                  >
                    {r.reviewerName} ·{" "}
                    {r.status === "completed"
                      ? r.reviewDate
                      : t("deptPage.notCompleted")}
                  </div>
                  {r.status === "pending" && (
                    <div
                      style={{
                        marginTop: "var(--space-2, 8px)",
                        display: "flex",
                        gap: "var(--space-1, 4px)",
                      }}
                    >
                      {[1, 2, 3, 4, 5].map((s) => (
                        <button
                          key={s}
                          onClick={() => {
                            setReviewScore(s);
                            setReviewForm((prev) => ({
                              ...prev,
                              comment: t("secondaryI.department.scoreStars", {
                                count: s,
                              }),
                            }));
                            handleSubmitReview(r.id);
                          }}
                          style={{
                            width: 28,
                            height: 28,
                            borderRadius: "50%",
                            border: `1px solid ${reviewScore === s ? C.warning : C.border}`,
                            background:
                              reviewScore === s ? C.warningBg : C.white,
                            cursor: "pointer",
                            fontSize: 12,
                            color: reviewScore === s ? C.warning : C.textMid,
                          }}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  )}
                  {r.status === "completed" && r.comment && (
                    <div
                      style={{
                        marginTop: 6,
                        fontSize: 12,
                        color: C.textMid,
                        fontStyle: "italic",
                      }}
                    >
                      {t("deptPage.commentLabel")}：{r.comment}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
          <div style={panel}>
            <div style={pH}>
              <span>{t("deptPage.reviewerPerformance")}</span>
            </div>
            <div style={pB}>
              {REVIEWER_METRICS.map((rm, i) => (
                <div
                  key={i}
                  style={{
                    padding: "var(--space-3, 12px)",
                    background: C.bgLight,
                    borderRadius: 6,
                    border: `1px solid ${C.borderLight}`,
                    marginBottom: "var(--space-2, 8px)",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      marginBottom: "var(--space-1, 4px)",
                    }}
                  >
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        color: C.textDark,
                      }}
                    >
                      {rm.name}
                    </span>
                    <span style={{ fontSize: 12, color: C.primary }}>
                      {t("deptPage.avgScore", { score: rm.avgScore })}
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: C.textMid }}>
                    {t("deptPage.completedCount", {
                      completed: rm.completed,
                      total: rm.totalCases,
                    })}{" "}
                    · {t("deptPage.acceptance", { rate: rm.acceptance })}
                  </div>
                  <div
                    style={{
                      marginTop: 6,
                      background: C.white,
                      height: 4,
                      borderRadius: 2,
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        width: `${(rm.completed / rm.totalCases) * 100}%`,
                        height: "100%",
                        background: C.primary,
                        borderRadius: 2,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* [G005 Wave3A P2] 公告管理 tab */}
      {activeTab === "announce" && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-4, 16px)",
            marginBottom: "var(--space-4, 16px)",
          }}
        >
          <div style={panel}>
            <div style={pH}>
              <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <Megaphone size={14} color={C.primary} />
                {t("deptPage.deptAnnouncements")}
              </span>
              <span style={{ fontSize: 12, color: C.textLight }}>
                dept-announcements API ·{" "}
                {t("deptPage.announceCount", { count: announcements.length })}
              </span>
              <button
                onClick={() => {
                  setAnnounceEditId(null);
                  setAnnounceForm({
                    title: "",
                    content: "",
                    category: "notice",
                    pinned: false,
                    expiresAt: "",
                  });
                  setAnnounceError("");
                  setShowAnnounceModal(true);
                }}
                style={{
                  padding: "4px 10px",
                  background: C.primary,
                  color: C.white,
                  border: "none",
                  borderRadius: 4,
                  cursor: "pointer",
                  fontSize: 12,
                  display: "flex",
                  alignItems: "center",
                  gap: "var(--space-1, 4px)",
                }}
              >
                <Plus size={12} /> {t("deptPage.publishAnnouncement")}
              </button>
            </div>
            <div style={pB}>
              {announcements.length === 0 ? (
                <div
                  style={{
                    textAlign: "center",
                    padding: "var(--space-10, 40px)",
                    color: C.textLight,
                  }}
                >
                  {t("deptPage.noAnnouncements")}
                </div>
              ) : (
                <div
                  style={{ display: "flex", flexDirection: "column", gap: 10 }}
                >
                  {announcements.map((a) => (
                    <div
                      key={a.id}
                      style={{
                        padding: "var(--space-3, 12px)",
                        background: a.pinned
                          ? "var(--color-warning-bg)"
                          : C.bgLight,
                        borderRadius: 6,
                        border: `1px solid ${a.pinned ? "var(--color-warning-border)" : C.borderLight}`,
                        borderLeft: `4px solid ${a.pinned ? C.warning : C.primary}`,
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "var(--space-2, 8px)",
                        }}
                      >
                        {a.pinned ? (
                          <Pin size={13} color={C.warning} />
                        ) : (
                          <Megaphone size={13} color={C.primary} />
                        )}
                        <strong style={{ fontSize: 14, color: C.textDark }}>
                          {a.title}
                        </strong>
                        <span
                          style={{
                            padding: "1px 8px",
                            borderRadius: 4,
                            fontSize: 11,
                            background:
                              a.category === "urgent" ? C.dangerBg : C.infoBg,
                            color: a.category === "urgent" ? C.danger : C.info,
                          }}
                        >
                          {(
                            {
                              notice: t("deptPage.announceNotice"),
                              meeting: t("deptPage.announceMeeting"),
                              policy: t("deptPage.announcePolicy"),
                              urgent: t("deptPage.announceUrgent"),
                              other: t("deptPage.announceOther"),
                            } as Record<string, string>
                          )[a.category] || a.category}
                        </span>
                        {a.pinned && (
                          <span
                            style={{
                              padding: "1px 8px",
                              borderRadius: 4,
                              fontSize: 11,
                              background: C.warningBg,
                              color: C.warning,
                            }}
                          >
                            {t("deptPage.pinnedBadge")}
                          </span>
                        )}
                        <span
                          style={{
                            fontSize: 12,
                            color: C.textLight,
                            marginLeft: "auto",
                          }}
                        >
                          {a.author} ·{" "}
                          {String(a.createdAt).slice(0, 16).replace("T", " ")} ·{" "}
                          {t("deptPage.until")} {a.expiresAt}
                        </span>
                      </div>
                      <div
                        style={{ fontSize: 12, color: C.textMid, marginTop: 6 }}
                      >
                        {a.content}
                      </div>
                      <div
                        style={{
                          display: "flex",
                          gap: 6,
                          marginTop: "var(--space-2, 8px)",
                        }}
                      >
                        <button
                          onClick={() => void handleAnnounceTogglePin(a)}
                          style={miniBtn(a.pinned ? C.warning : C.info)}
                        >
                          <PinOff size={11} />{" "}
                          {a.pinned ? t("deptPage.unpin") : t("deptPage.pin")}
                        </button>
                        <button
                          onClick={() => openAnnounceEdit(a)}
                          style={miniBtn(C.primary)}
                        >
                          <Edit3 size={11} /> {t("deptPage.edit")}
                        </button>
                        <button
                          onClick={() => void handleAnnounceDelete(a.id)}
                          style={miniBtn(C.danger)}
                        >
                          <Trash2 size={11} /> {t("deptPage.delete")}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* [G005 Wave3A P2] 值班管理 tab */}
      {activeTab === "oncall" && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-4, 16px)",
            marginBottom: "var(--space-4, 16px)",
          }}
        >
          <div style={panel}>
            <div style={pH}>
              <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <CalendarClock size={14} color={C.primary} />
                {t("deptPage.onCallManagement")} ·{" "}
                {onCallCalendar.month || onCallMonth}
              </span>
              <div
                style={{
                  display: "flex",
                  gap: "var(--space-2, 8px)",
                  alignItems: "center",
                }}
              >
                <input
                  type="month"
                  value={onCallMonth}
                  onChange={(e) =>
                    setOnCallMonth(
                      e.target.value || new Date().toISOString().slice(0, 7),
                    )
                  }
                  style={{
                    padding: "4px 8px",
                    border: `1px solid ${C.border}`,
                    borderRadius: 4,
                    fontSize: 12,
                  }}
                  aria-label={t("deptPage.selectMonth")}
                />
                <button
                  onClick={() => openOnCallAdd()}
                  style={{
                    padding: "4px 10px",
                    background: C.primary,
                    color: C.white,
                    border: "none",
                    borderRadius: 4,
                    cursor: "pointer",
                    fontSize: 12,
                    display: "flex",
                    alignItems: "center",
                    gap: "var(--space-1, 4px)",
                  }}
                >
                  <Plus size={12} /> {t("deptPage.addOnCall")}
                </button>
              </div>
            </div>
            <div style={pB}>
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  fontSize: 12,
                }}
              >
                <thead>
                  <tr style={{ background: "var(--bg-card)" }}>
                    <th style={{ ...thStyle, textAlign: "left" }}>
                      {t("deptPage.date")}
                    </th>
                    <th style={thStyle}>{t("deptPage.dayShift")}</th>
                    <th style={thStyle}>{t("deptPage.nightShift")}</th>
                    <th style={thStyle}>{t("deptPage.weekendShift")}</th>
                    <th style={thStyle}>{t("deptPage.actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {onCallCalendar.days.map((d) => (
                    <tr
                      key={d.date}
                      style={{
                        background: d.isToday
                          ? "var(--color-info-bg)"
                          : "transparent",
                      }}
                    >
                      <td
                        style={{
                          padding: "8px 10px",
                          borderBottom: `1px solid ${C.borderLight}`,
                          color: d.isToday ? C.primary : C.textDark,
                          fontWeight: d.isToday ? 700 : 400,
                          whiteSpace: "nowrap",
                        }}
                      >
                        {d.date} {d.weekday}
                        {d.isToday ? ` (${t("deptPage.today")})` : ""}
                      </td>
                      {["DAY", "NIGHT", "WEEKEND"].map((shift) => {
                        const list = d.schedules.filter(
                          (s) => s.shift === shift,
                        );
                        return (
                          <td
                            key={shift}
                            style={{
                              padding: "6px 10px",
                              borderBottom: `1px solid ${C.borderLight}`,
                              textAlign: "center",
                            }}
                          >
                            {list.length === 0 ? (
                              <button
                                onClick={() => openOnCallAdd(d.date, shift)}
                                title={`${d.date} 添加${shift}`}
                                style={{
                                  ...miniBtn(C.textLight),
                                  fontSize: 11,
                                }}
                              >
                                +
                              </button>
                            ) : (
                              <div
                                style={{
                                  display: "flex",
                                  flexDirection: "column",
                                  gap: "var(--space-1, 4px)",
                                  alignItems: "center",
                                }}
                              >
                                {list.map((s) => (
                                  <span
                                    key={s.id}
                                    style={{
                                      display: "inline-flex",
                                      alignItems: "center",
                                      gap: 6,
                                      padding: "2px 8px",
                                      borderRadius: 4,
                                      background: C.primaryLighter,
                                      fontSize: 12,
                                      color: C.textDark,
                                    }}
                                  >
                                    {s.doctorName} ({s.role})
                                    <button
                                      onClick={() => openOnCallEdit(s)}
                                      title={t("deptPage.edit")}
                                      style={{
                                        border: "none",
                                        background: "none",
                                        cursor: "pointer",
                                        color: C.info,
                                        padding: 0,
                                      }}
                                    >
                                      <Edit3 size={11} />
                                    </button>
                                    <button
                                      onClick={() =>
                                        void handleOnCallDelete(s.id)
                                      }
                                      title={t("deptPage.delete")}
                                      style={{
                                        border: "none",
                                        background: "none",
                                        cursor: "pointer",
                                        color: C.danger,
                                        padding: 0,
                                      }}
                                    >
                                      <Trash2 size={11} />
                                    </button>
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>
                        );
                      })}
                      <td
                        style={{
                          padding: "6px 10px",
                          borderBottom: `1px solid ${C.borderLight}`,
                          textAlign: "center",
                        }}
                      >
                        <button
                          onClick={() => openOnCallAdd(d.date)}
                          style={miniBtn(C.primary)}
                        >
                          <Plus size={11} /> {t("deptPage.add")}
                        </button>
                      </td>
                    </tr>
                  ))}
                  {onCallCalendar.days.length === 0 && (
                    <tr>
                      <td
                        colSpan={5}
                        style={{
                          textAlign: "center",
                          padding: "var(--space-10, 40px)",
                          color: C.textLight,
                        }}
                      >
                        {t("deptPage.noSchedule")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      {showAddModal && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(0,0,0,0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
          }}
        >
          <div
            style={{
              background: C.white,
              borderRadius: 8,
              padding: "var(--space-6, 24px)",
              minWidth: 400,
              boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "var(--space-5, 20px)",
              }}
            >
              <div style={{ fontSize: 16, fontWeight: 600, color: C.textDark }}>
                {t("deptPage.addStaff")}
              </div>
              <button
                aria-label={t("secondaryI.department.closeAria")}
                onClick={() => setShowAddModal(false)}
                style={{
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                }}
              >
                <X size={18} color={C.textMid} />
              </button>
            </div>
            {addError && (
              <div
                style={{
                  padding: "8px 12px",
                  background: C.dangerBg,
                  border: `1px solid ${C.danger}30`,
                  color: C.danger,
                  borderRadius: 6,
                  fontSize: 12,
                  marginBottom: "var(--space-3, 12px)",
                }}
              >
                {addError}
              </div>
            )}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "var(--space-4, 16px)",
              }}
            >
              {[
                {
                  label: t("deptPage.name"),
                  key: "name",
                  placeholder: t("deptPage.namePlaceholder"),
                },
                {
                  label: t("deptPage.title"),
                  key: "title",
                  placeholder: t("deptPage.titlePlaceholder"),
                },
                {
                  label: t("deptPage.dept"),
                  key: "dept",
                  placeholder: t("deptPage.deptPlaceholder"),
                },
              ].map((f) => (
                <div key={f.key}>
                  <label
                    style={{
                      display: "block",
                      fontSize: 12,
                      color: C.textMid,
                      marginBottom: 6,
                    }}
                  >
                    {f.label}
                  </label>
                  <input
                    type="text"
                    value={addForm[f.key as keyof typeof addForm]}
                    onChange={(e) =>
                      setAddForm({
                        ...addForm,
                        [f.key as keyof typeof addForm]: e.target.value,
                      })
                    }
                    placeholder={f.placeholder}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      border: `1px solid ${C.border}`,
                      borderRadius: 6,
                      fontSize: 12,
                    }}
                  />
                </div>
              ))}
              <div>
                <label
                  style={{
                    display: "block",
                    fontSize: 12,
                    color: C.textMid,
                    marginBottom: 6,
                  }}
                >
                  {t("deptPage.role")}
                </label>
                <AppSelectField
                  value={addForm.role}
                  onChange={(v) =>
                    setAddForm({ ...addForm, role: String(v ?? "") })
                  }
                  options={[
                    ["physician", t("deptPage.rolePhysician")],
                    ["technician", t("deptPage.roleTechnician")],
                    ["nurse", t("deptPage.roleNurse")],
                    ["director", t("deptPage.roleDirector")],
                    ["vice_director", t("deptPage.roleViceDirector")],
                    ["intern", t("deptPage.roleIntern")],
                  ].map(([v, l]) => ({ value: String(v), label: String(l) }))}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    border: `1px solid ${C.border}`,
                    borderRadius: 6,
                    fontSize: 12,
                  }}
                />
              </div>
              <div
                style={{
                  fontSize: 12,
                  color: C.textLight,
                  padding: "var(--space-2, 8px)",
                  background: C.bgLight,
                  borderRadius: 6,
                }}
              >
                {t("deptPage.addStaffHint")}
              </div>
              <div
                style={{
                  display: "flex",
                  gap: "var(--space-3, 12px)",
                  justifyContent: "flex-end",
                  marginTop: "var(--space-2, 8px)",
                }}
              >
                <button
                  onClick={() => setShowAddModal(false)}
                  style={{
                    padding: "8px 16px",
                    background: C.bgLight,
                    color: C.textMid,
                    border: "none",
                    borderRadius: 6,
                    cursor: "pointer",
                    fontSize: 12,
                  }}
                >
                  {t("deptPage.cancel")}
                </button>
                <button
                  onClick={() => void handleAddStaff()}
                  style={{
                    padding: "8px 16px",
                    background: C.primary,
                    color: C.white,
                    border: "none",
                    borderRadius: 6,
                    cursor: "pointer",
                    fontSize: 12,
                    display: "flex",
                    alignItems: "center",
                    gap: "var(--space-1, 4px)",
                  }}
                >
                  <UserPlus size={13} /> {t("deptPage.save")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {showExportModal && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(0,0,0,0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
          }}
        >
          <div
            style={{
              background: C.white,
              borderRadius: 8,
              padding: "var(--space-6, 24px)",
              minWidth: 320,
              boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
            }}
          >
            <div
              style={{
                fontSize: 16,
                fontWeight: 600,
                marginBottom: "var(--space-4, 16px)",
                color: C.textDark,
              }}
            >
              {t("deptPage.exportReport")}
            </div>
            <div
              style={{
                fontSize: 14,
                color: C.textMid,
                marginBottom: "var(--space-5, 20px)",
              }}
            >
              {exportDone ? t("deptPage.exportDone") : t("deptPage.exporting")}
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              {exportDone ? (
                <button
                  onClick={() => setShowExportModal(false)}
                  style={{
                    padding: "8px 16px",
                    background: C.primary,
                    color: C.white,
                    border: "none",
                    borderRadius: 6,
                    cursor: "pointer",
                    fontSize: 12,
                  }}
                >
                  {t("deptPage.close")}
                </button>
              ) : (
                <button
                  onClick={() => setShowExportModal(false)}
                  style={{
                    padding: "8px 16px",
                    background: C.bgLight,
                    color: C.textMid,
                    border: "none",
                    borderRadius: 6,
                    cursor: "pointer",
                    fontSize: 12,
                  }}
                >
                  {t("deptPage.cancel")}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
      {showEditModal && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(0,0,0,0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
          }}
        >
          <div
            style={{
              background: C.white,
              borderRadius: 8,
              padding: "var(--space-6, 24px)",
              minWidth: 400,
              boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "var(--space-5, 20px)",
              }}
            >
              <div style={{ fontSize: 16, fontWeight: 600, color: C.textDark }}>
                {t("deptPage.editStaff")} — {selectedStaff?.name}
              </div>
              <button
                aria-label={t("secondaryI.department.closeAria")}
                onClick={() => setShowEditModal(false)}
                style={{
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                }}
              >
                <X size={18} color={C.textMid} />
              </button>
            </div>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "var(--space-4, 16px)",
              }}
            >
              {[
                {
                  label: t("deptPage.name"),
                  key: "name",
                  placeholder: t("deptPage.namePlaceholder"),
                },
                {
                  label: t("deptPage.title"),
                  key: "title",
                  placeholder: t("deptPage.titlePlaceholder"),
                },
                {
                  label: t("deptPage.dept"),
                  key: "dept",
                  placeholder: t("deptPage.deptPlaceholder"),
                },
              ].map((f) => (
                <div key={f.key}>
                  <label
                    style={{
                      display: "block",
                      fontSize: 12,
                      color: C.textMid,
                      marginBottom: 6,
                    }}
                  >
                    {f.label}
                  </label>
                  <input
                    type="text"
                    value={editForm[f.key as keyof typeof editForm]}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        [f.key as keyof typeof editForm]: e.target.value,
                      })
                    }
                    placeholder={f.placeholder}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      border: `1px solid ${C.border}`,
                      borderRadius: 6,
                      fontSize: 12,
                    }}
                  />
                </div>
              ))}
              <div>
                <label
                  style={{
                    display: "block",
                    fontSize: 12,
                    color: C.textMid,
                    marginBottom: 6,
                  }}
                >
                  {t("deptPage.role")}
                </label>
                <AppSelectField
                  value={editForm.role}
                  onChange={(v) =>
                    setEditForm({ ...editForm, role: String(v ?? "") })
                  }
                  options={[
                    ["physician", t("deptPage.rolePhysician")],
                    ["technician", t("deptPage.roleTechnician")],
                    ["nurse", t("deptPage.roleNurse")],
                    ["director", t("deptPage.roleDirector")],
                    ["vice_director", t("deptPage.roleViceDirector")],
                    ["intern", t("deptPage.roleIntern")],
                  ].map(([v, l]) => ({ value: String(v), label: String(l) }))}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    border: `1px solid ${C.border}`,
                    borderRadius: 6,
                    fontSize: 12,
                  }}
                />
              </div>
              <div
                style={{
                  display: "flex",
                  gap: "var(--space-3, 12px)",
                  justifyContent: "flex-end",
                  marginTop: "var(--space-2, 8px)",
                }}
              >
                <button
                  onClick={() => setShowEditModal(false)}
                  style={{
                    padding: "8px 16px",
                    background: C.bgLight,
                    color: C.textMid,
                    border: "none",
                    borderRadius: 6,
                    cursor: "pointer",
                    fontSize: 12,
                  }}
                >
                  {t("deptPage.cancel")}
                </button>
                <button
                  onClick={handleEditStaff}
                  style={{
                    padding: "8px 16px",
                    background: C.primary,
                    color: C.white,
                    border: "none",
                    borderRadius: 6,
                    cursor: "pointer",
                    fontSize: 12,
                    display: "flex",
                    alignItems: "center",
                    gap: "var(--space-1, 4px)",
                  }}
                >
                  <Edit3 size={13} /> {t("deptPage.save")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {showReviewModal && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(0,0,0,0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
          }}
        >
          <div
            style={{
              background: C.white,
              borderRadius: 8,
              padding: "var(--space-6, 24px)",
              minWidth: 400,
              boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "var(--space-5, 20px)",
              }}
            >
              <div style={{ fontSize: 16, fontWeight: 600, color: C.textDark }}>
                {t("deptPage.assignReviewTask")}
              </div>
              <button
                aria-label={t("secondaryI.department.closeAria")}
                onClick={() => setShowReviewModal(false)}
                style={{
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                }}
              >
                <X size={18} color={C.textMid} />
              </button>
            </div>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "var(--space-4, 16px)",
              }}
            >
              <div>
                <label
                  style={{
                    display: "block",
                    fontSize: 12,
                    color: C.textMid,
                    marginBottom: 6,
                  }}
                >
                  {t("deptPage.reviewee")}
                </label>
                <AppSelectField
                  value={reviewForm.targetId}
                  onChange={(v) =>
                    setReviewForm({ ...reviewForm, targetId: String(v ?? "") })
                  }
                  placeholder={t("deptPage.selectStaff")}
                  options={staffForReview
                    .filter((s) => s.role === "physician")
                    .map((s) => ({
                      value: s.id,
                      label: `${s.name}（${s.title}）`,
                    }))}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    border: `1px solid ${C.border}`,
                    borderRadius: 6,
                    fontSize: 12,
                  }}
                />
              </div>
              <div>
                <label
                  style={{
                    display: "block",
                    fontSize: 12,
                    color: C.textMid,
                    marginBottom: 6,
                  }}
                >
                  {t("deptPage.caseType")}
                </label>
                <AppSelectField
                  value={reviewForm.caseType}
                  onChange={(v) =>
                    setReviewForm({ ...reviewForm, caseType: String(v ?? "") })
                  }
                  options={[
                    { value: "CT", label: "CT" },
                    { value: "MR", label: "MR" },
                    { value: "DR", label: "DR" },
                  ]}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    border: `1px solid ${C.border}`,
                    borderRadius: 6,
                    fontSize: 12,
                  }}
                />
              </div>
              <div
                style={{
                  display: "flex",
                  gap: "var(--space-3, 12px)",
                  justifyContent: "flex-end",
                  marginTop: "var(--space-2, 8px)",
                }}
              >
                <button
                  onClick={() => setShowReviewModal(false)}
                  style={{
                    padding: "8px 16px",
                    background: C.bgLight,
                    color: C.textMid,
                    border: "none",
                    borderRadius: 6,
                    cursor: "pointer",
                    fontSize: 12,
                  }}
                >
                  {t("deptPage.cancel")}
                </button>
                <button
                  onClick={handleAssignReview}
                  style={{
                    padding: "8px 16px",
                    background: C.primary,
                    color: C.white,
                    border: "none",
                    borderRadius: 6,
                    cursor: "pointer",
                    fontSize: 12,
                  }}
                >
                  {t("deptPage.assign")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* [G005 Wave3A P2] 发布/编辑公告 Modal */}
      {showAnnounceModal && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(0,0,0,0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
          }}
        >
          <div
            style={{
              background: C.white,
              borderRadius: 8,
              padding: "var(--space-6, 24px)",
              minWidth: 440,
              boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "var(--space-5, 20px)",
              }}
            >
              <div style={{ fontSize: 16, fontWeight: 600, color: C.textDark }}>
                {announceEditId
                  ? t("deptPage.editAnnouncement")
                  : t("deptPage.publishAnnouncement")}
              </div>
              <button
                aria-label={t("secondaryI.department.closeAria")}
                onClick={() => setShowAnnounceModal(false)}
                style={{
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                }}
              >
                <X size={18} color={C.textMid} />
              </button>
            </div>
            {announceError && (
              <div
                style={{
                  padding: "8px 12px",
                  background: C.dangerBg,
                  border: `1px solid ${C.danger}30`,
                  color: C.danger,
                  borderRadius: 6,
                  fontSize: 12,
                  marginBottom: "var(--space-3, 12px)",
                }}
              >
                {announceError}
              </div>
            )}
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div>
                <label
                  style={{
                    display: "block",
                    fontSize: 12,
                    color: C.textMid,
                    marginBottom: 6,
                  }}
                >
                  {t("deptPage.titleRequired")}
                </label>
                <input
                  type="text"
                  value={announceForm.title}
                  onChange={(e) =>
                    setAnnounceForm({ ...announceForm, title: e.target.value })
                  }
                  placeholder={t("deptPage.announceTitlePlaceholder")}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    border: `1px solid ${C.border}`,
                    borderRadius: 6,
                    fontSize: 12,
                  }}
                />
              </div>
              <div>
                <label
                  style={{
                    display: "block",
                    fontSize: 12,
                    color: C.textMid,
                    marginBottom: 6,
                  }}
                >
                  {t("deptPage.contentRequired")}
                </label>
                <textarea
                  rows={4}
                  value={announceForm.content}
                  onChange={(e) =>
                    setAnnounceForm({
                      ...announceForm,
                      content: e.target.value,
                    })
                  }
                  placeholder={t("deptPage.announceContentPlaceholder")}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    border: `1px solid ${C.border}`,
                    borderRadius: 6,
                    fontSize: 12,
                    resize: "vertical",
                  }}
                />
              </div>
              <div style={{ display: "flex", gap: "var(--space-3, 12px)" }}>
                <div style={{ flex: 1 }}>
                  <label
                    style={{
                      display: "block",
                      fontSize: 12,
                      color: C.textMid,
                      marginBottom: 6,
                    }}
                  >
                    {t("deptPage.category")}
                  </label>
                  <AppSelectField
                    value={announceForm.category}
                    onChange={(v) =>
                      setAnnounceForm({
                        ...announceForm,
                        category: String(v ?? "") as AnnouncementCategory,
                      })
                    }
                    options={[
                      ["notice", t("deptPage.announceNotice")],
                      ["meeting", t("deptPage.announceMeeting")],
                      ["policy", t("deptPage.announcePolicy")],
                      ["urgent", t("deptPage.announceUrgent")],
                      ["other", t("deptPage.announceOther")],
                    ].map(([v, l]) => ({ value: String(v), label: String(l) }))}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      border: `1px solid ${C.border}`,
                      borderRadius: 6,
                      fontSize: 12,
                    }}
                  />
                </div>
                <div style={{ flex: 1 }}>
                  <label
                    style={{
                      display: "block",
                      fontSize: 12,
                      color: C.textMid,
                      marginBottom: 6,
                    }}
                  >
                    {t("deptPage.expiresAt")}
                  </label>
                  <DatePicker
                    size="small"
                    value={
                      announceForm.expiresAt
                        ? dayjs(announceForm.expiresAt)
                        : null
                    }
                    onChange={(d) =>
                      setAnnounceForm({
                        ...announceForm,
                        expiresAt: d ? d.format("YYYY-MM-DD") : "",
                      })
                    }
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      border: `1px solid ${C.border}`,
                      borderRadius: 6,
                      fontSize: 12,
                    }}
                  />
                </div>
              </div>
              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "var(--space-2, 8px)",
                  fontSize: 12,
                  color: C.textMid,
                }}
              >
                <input
                  type="checkbox"
                  checked={announceForm.pinned}
                  onChange={(e) =>
                    setAnnounceForm({
                      ...announceForm,
                      pinned: e.target.checked,
                    })
                  }
                  style={{ width: 15, height: 15 }}
                />
                {t("deptPage.pinnedDisplay")}
              </label>
              <div
                style={{
                  display: "flex",
                  gap: "var(--space-3, 12px)",
                  justifyContent: "flex-end",
                  marginTop: "var(--space-2, 8px)",
                }}
              >
                <button
                  onClick={() => setShowAnnounceModal(false)}
                  style={{
                    padding: "8px 16px",
                    background: C.bgLight,
                    color: C.textMid,
                    border: "none",
                    borderRadius: 6,
                    cursor: "pointer",
                    fontSize: 12,
                  }}
                >
                  {t("deptPage.cancel")}
                </button>
                <button
                  onClick={() => void handleAnnounceSave()}
                  style={{
                    padding: "8px 16px",
                    background: C.primary,
                    color: C.white,
                    border: "none",
                    borderRadius: 6,
                    cursor: "pointer",
                    fontSize: 12,
                    display: "flex",
                    alignItems: "center",
                    gap: "var(--space-1, 4px)",
                  }}
                >
                  <Save size={13} /> {t("deptPage.save")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* [G005 Wave3A P2] 新增/编辑值班 Modal */}
      {showOnCallModal && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(0,0,0,0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
          }}
        >
          <div
            style={{
              background: C.white,
              borderRadius: 8,
              padding: "var(--space-6, 24px)",
              minWidth: 420,
              boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "var(--space-5, 20px)",
              }}
            >
              <div style={{ fontSize: 16, fontWeight: 600, color: C.textDark }}>
                {onCallEditId
                  ? t("deptPage.editOnCall")
                  : t("deptPage.addOnCallTitle")}
              </div>
              <button
                aria-label={t("secondaryI.department.closeAria")}
                onClick={() => setShowOnCallModal(false)}
                style={{
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                }}
              >
                <X size={18} color={C.textMid} />
              </button>
            </div>
            {onCallError && (
              <div
                style={{
                  padding: "8px 12px",
                  background: C.dangerBg,
                  border: `1px solid ${C.danger}30`,
                  color: C.danger,
                  borderRadius: 6,
                  fontSize: 12,
                  marginBottom: "var(--space-3, 12px)",
                }}
              >
                {onCallError}
              </div>
            )}
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={{ display: "flex", gap: "var(--space-3, 12px)" }}>
                <div style={{ flex: 1 }}>
                  <label
                    style={{
                      display: "block",
                      fontSize: 12,
                      color: C.textMid,
                      marginBottom: 6,
                    }}
                  >
                    {t("deptPage.dateRequired")}
                  </label>
                  <DatePicker
                    size="small"
                    value={onCallForm.date ? dayjs(onCallForm.date) : null}
                    onChange={(d) =>
                      setOnCallForm({
                        ...onCallForm,
                        date: d ? d.format("YYYY-MM-DD") : "",
                      })
                    }
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      border: `1px solid ${C.border}`,
                      borderRadius: 6,
                      fontSize: 12,
                    }}
                  />
                </div>
                <div style={{ flex: 1 }}>
                  <label
                    style={{
                      display: "block",
                      fontSize: 12,
                      color: C.textMid,
                      marginBottom: 6,
                    }}
                  >
                    {t("deptPage.shiftRequired")}
                  </label>
                  <AppSelectField
                    value={onCallForm.shift}
                    onChange={(v) =>
                      setOnCallForm({
                        ...onCallForm,
                        shift: String(v ?? "") as OnCallShiftType,
                      })
                    }
                    options={[
                      { value: "DAY", label: t("deptPage.dayShift") },
                      { value: "NIGHT", label: t("deptPage.nightShift") },
                      { value: "WEEKEND", label: t("deptPage.weekendShift") },
                    ]}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      border: `1px solid ${C.border}`,
                      borderRadius: 6,
                      fontSize: 12,
                    }}
                  />
                </div>
              </div>
              <div style={{ display: "flex", gap: "var(--space-3, 12px)" }}>
                <div style={{ flex: 1 }}>
                  <label
                    style={{
                      display: "block",
                      fontSize: 12,
                      color: C.textMid,
                      marginBottom: 6,
                    }}
                  >
                    {t("deptPage.doctorIdRequired")}
                  </label>
                  <input
                    type="text"
                    value={onCallForm.doctorId}
                    onChange={(e) =>
                      setOnCallForm({ ...onCallForm, doctorId: e.target.value })
                    }
                    placeholder={t("deptPage.doctorIdPlaceholder")}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      border: `1px solid ${C.border}`,
                      borderRadius: 6,
                      fontSize: 12,
                    }}
                  />
                </div>
                <div style={{ flex: 1 }}>
                  <label
                    style={{
                      display: "block",
                      fontSize: 12,
                      color: C.textMid,
                      marginBottom: 6,
                    }}
                  >
                    {t("deptPage.doctorNameRequired")}
                  </label>
                  <input
                    type="text"
                    value={onCallForm.doctorName}
                    onChange={(e) =>
                      setOnCallForm({
                        ...onCallForm,
                        doctorName: e.target.value,
                      })
                    }
                    placeholder={t("deptPage.doctorNamePlaceholder")}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      border: `1px solid ${C.border}`,
                      borderRadius: 6,
                      fontSize: 12,
                    }}
                  />
                </div>
              </div>
              <div>
                <label
                  style={{
                    display: "block",
                    fontSize: 12,
                    color: C.textMid,
                    marginBottom: 6,
                  }}
                >
                  {t("deptPage.role")}
                </label>
                <input
                  type="text"
                  value={onCallForm.role}
                  onChange={(e) =>
                    setOnCallForm({ ...onCallForm, role: e.target.value })
                  }
                  placeholder={t("deptPage.rolePlaceholder")}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    border: `1px solid ${C.border}`,
                    borderRadius: 6,
                    fontSize: 12,
                  }}
                />
              </div>
              <div
                style={{
                  display: "flex",
                  gap: "var(--space-3, 12px)",
                  justifyContent: "flex-end",
                  marginTop: "var(--space-2, 8px)",
                }}
              >
                <button
                  onClick={() => setShowOnCallModal(false)}
                  style={{
                    padding: "8px 16px",
                    background: C.bgLight,
                    color: C.textMid,
                    border: "none",
                    borderRadius: 6,
                    cursor: "pointer",
                    fontSize: 12,
                  }}
                >
                  {t("deptPage.cancel")}
                </button>
                <button
                  onClick={() => void handleOnCallSave()}
                  style={{
                    padding: "8px 16px",
                    background: C.primary,
                    color: C.white,
                    border: "none",
                    borderRadius: 6,
                    cursor: "pointer",
                    fontSize: 12,
                    display: "flex",
                    alignItems: "center",
                    gap: "var(--space-1, 4px)",
                  }}
                >
                  <Save size={13} /> {t("deptPage.save")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </PageContainer>
  );
}

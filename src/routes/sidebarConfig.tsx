/**
 * G005 放射RIS系统 v3.0.1 - 全局路由表与侧边栏配置
 * 从 v3.0.0 单体 App.tsx (768 行) 拆出,便于按域分文件维护
 */
import React from "react";
import {
  CalendarClock,
  Box,
  FileText,
  Layers,
  ShieldCheck,
  BarChart3,
  ClipboardCheck,
  BookOpen,
  Shield,
  Bell,
  Pen,
  ShieldAlert,
  UserCheck,
  UsersRound,
  Database,
  Monitor,
  Radio,
  Cpu,
  Crosshair,
  Printer,
  ListChecks,
  ClipboardList,
  ListOrdered,
  MessageSquare,
  TrendingUp,
  DollarSign,
  Gauge,
  Wrench,
  Settings,
  Leaf,
  Network,
  History,
  Search,
  Wand2,
  Download,
  Send,
  Smartphone,
  Stamp,
  Clock,
  Target,
  Award,
  Wallet,
  FileSpreadsheet,
  GitBranch,
  Eye,
  Image,
  Sparkles,
  Hammer,
} from "lucide-react";
import type { ReactNode } from "react";
import {
  GitCompare,
  Siren,
  Bone,
  Brain,
  Stethoscope,
  Smile,
  Anchor,
} from "lucide-react";
import { Cable, UserCog, Megaphone } from "lucide-react";
// [v3.0.6.11-100 Wave 4A] 语音工作站图标

import {
  Microscope,
  RefreshCw,
  PlayCircle,
  HeartPulse,
  Radiation,
  Boxes,
  Syringe,
} from "lucide-react";
import {
  PenLine,
  BookMarked,
  FileCheck2,
  KeyRound,
  FileSearch,
  Flame,
  Building2,
  CalendarCheck,
} from "lucide-react";
import { Workflow, Route, Bug, Store, Grid3X3, GitMerge } from "lucide-react";
import { Cog, Ribbon, Map } from "lucide-react";
import { SearchCheck } from "lucide-react";
import {
  ChartLine,
  Command,
  ExternalLink,
  RadioTower,
  LifeBuoy,
  Home,
  Mail,
} from "lucide-react";

export type Role = "医生" | "技师" | "护士" | "管理员" | "主任";

export interface SidebarItem {
  path: string;
  icon: ReactNode;
  labelKey: string;
  roles: ReadonlyArray<Role>;
  /** 导航项角标 (如未读数), 缺省不显示 */
  badgeCount?: number;
}

export interface SidebarSection {
  section: string;
  items: ReadonlyArray<SidebarItem>;
}
export const SIDEBAR_ITEMS: ReadonlyArray<SidebarSection> = [
  {
    section: "nav.workbench",
    items: [
      {
        path: "/",
        icon: <Home size={18} />,
        labelKey: "nav.homeOverview",
        roles: ["医生", "技师", "护士", "管理员", "主任"],
      },
      {
        path: "/worklist",
        icon: <ListChecks size={18} />,
        labelKey: "nav.worklist",
        roles: ["医生", "技师", "护士", "管理员", "主任"],
      },
      {
        // [G005 W6] 登记工作站 (扫码/身份/准备项/知情同意/对比剂安全/缴费/分诊)
        path: "/registration",
        icon: <ClipboardCheck size={18} />,
        labelKey: "nav.registrationWorkstation",
        roles: ["护士", "技师", "医生", "主任", "管理员"],
      },
      {
        path: "/exams",
        icon: <ClipboardList size={18} />,
        labelKey: "nav.examRecords",
        roles: ["医生", "技师", "护士", "管理员", "主任"],
      },
      {
        path: "/triage/worklist",
        icon: <ListOrdered size={18} />,
        labelKey: "nav.triageWorklist",
        roles: ["医生", "主任", "管理员"],
      },
    ],
  },
  {
    section: "nav.patientManagement",
    items: [
      {
        path: "/patients",
        icon: <UsersRound size={18} />,
        labelKey: "nav.patientManage",
        roles: ["医生", "技师", "护士", "主任", "管理员"],
      },
      {
        path: "/appointments",
        icon: <CalendarClock size={18} />,
        labelKey: "nav.appointment",
        roles: ["医生", "技师", "护士", "主任", "管理员"],
      },
      {
        path: "/queue-call",
        icon: <Megaphone size={18} />,
        labelKey: "nav.queueCall",
        roles: ["医生", "技师", "护士", "主任", "管理员"],
      },
      {
        path: "/follow-up",
        icon: <CalendarCheck size={18} />,
        labelKey: "nav.followUp",
        roles: ["医生", "技师", "护士", "主任", "管理员"],
      },
      {
        path: "/patient/service-management",
        icon: <UserCog size={18} />,
        labelKey: "nav.serviceManagement",
        roles: ["医生", "技师", "护士", "主任", "管理员"],
      },
    ],
  },
  {
    section: "nav.reportManagement",
    items: [
      {
        path: "/write-report",
        icon: <PenLine size={18} />,
        labelKey: "nav.writeReport",
        roles: ["医生", "主任", "管理员"],
      },
      {
        path: "/reports",
        icon: <FileText size={18} />,
        labelKey: "nav.reportList",
        roles: ["医生", "主任", "管理员"],
      },
      {
        path: "/critical-value",
        icon: <Siren size={18} />,
        labelKey: "nav.criticalValue",
        roles: ["医生", "主任", "管理员"],
      },
      {
        path: "/consultation",
        icon: <MessageSquare size={18} />,
        labelKey: "nav.consultation",
        roles: ["医生", "主任", "管理员"],
      },
      {
        path: "/tele-sign",
        icon: <PenLine size={18} />,
        labelKey: "nav.teleSign",
        roles: ["医生", "主任", "管理员"],
      },
      {
        path: "/report-review",
        icon: <FileCheck2 size={18} />,
        labelKey: "nav.reportReview",
        roles: ["医生", "主任", "管理员"],
      },
      {
        path: "/report-revisions",
        icon: <History size={18} />,
        labelKey: "nav.reportRevisions",
        roles: ["医生", "主任", "管理员"],
      },
      {
        path: "/publish",
        icon: <Send size={18} />,
        labelKey: "nav.publish",
        roles: ["医生", "主任", "管理员"],
      },
      {
        path: "/report-delivery",
        icon: <Mail size={18} />,
        labelKey: "nav.reportDelivery",
        roles: ["医生", "主任", "管理员"],
      },
      {
        path: "/report-export",
        icon: <Download size={18} />,
        labelKey: "nav.reportExport",
        roles: ["医生", "主任", "管理员"],
      },
      {
        path: "/ca-signature",
        icon: <Stamp size={18} />,
        labelKey: "nav.caSignature",
        roles: ["医生", "主任", "管理员"],
      },
      {
        path: "/report-search-v2",
        icon: <SearchCheck size={18} />,
        labelKey: "nav.reportSearchV2",
        roles: ["医生", "主任", "管理员"],
      },
    ],
  },
  {
    section: "nav.qualityControl",
    items: [
      {
        path: "/qc",
        icon: <ShieldCheck size={18} />,
        labelKey: "nav.imageQc",
        roles: ["主任", "管理员"],
      },
      {
        path: "/review-center",
        icon: <ClipboardCheck size={18} />,
        labelKey: "nav.reviewCenter",
        roles: ["主任", "管理员"],
      },
      {
        path: "/cosign",
        icon: React.createElement(UserCheck, { size: 18 }),
        labelKey: "nav.cosign",
        roles: ["主任", "管理员"],
      },
      {
        path: "/defect-management",
        icon: <ListChecks size={18} />,
        labelKey: "nav.defectManagement",
        roles: ["主任", "管理员"],
      },
      {
        path: "/qc/analytics",
        icon: <TrendingUp size={18} />,
        labelKey: "nav.qcAnalytics",
        roles: ["主任", "管理员"],
      },
      {
        path: "/qc/pdca",
        icon: <RefreshCw size={18} />,
        labelKey: "nav.qcPdca",
        roles: ["主任", "管理员"],
      },
      {
        path: "/qc/rules",
        icon: <ClipboardCheck size={18} />,
        labelKey: "nav.reportRules",
        roles: ["主任", "管理员"],
      },
      {
        path: "/qc/rqi-2024",
        icon: <Gauge size={18} />,
        labelKey: "nav.rqi2024",
        roles: ["主任", "管理员", "医生"],
      },
      {
        path: "/committee-room",
        icon: <UsersRound size={18} />,
        labelKey: "nav.committeeRoom",
        roles: ["主任", "管理员", "医生"],
      },
      {
        path: "/special-assessment",
        icon: <Award size={18} />,
        labelKey: "nav.specialAssessment",
        roles: ["医生", "主任", "管理员"],
      },
      {
        path: "/report-score-rule",
        icon: <Gauge size={18} />,
        labelKey: "nav.scoreRule",
        roles: ["医生", "主任", "管理员"],
      },
      {
        path: "/report-defect-library",
        icon: <Bug size={18} />,
        labelKey: "nav.defectLibrary",
        roles: ["医生", "主任", "管理员"],
      },
    ],
  },
  {
    section: "nav.workflowV3",
    items: [
      {
        path: "/workflow-designer",
        icon: <Workflow size={18} />,
        labelKey: "nav.workflowDesigner",
        roles: ["管理员"],
      },
      {
        path: "/routing-rules",
        icon: <Route size={18} />,
        labelKey: "nav.routingRules",
        roles: ["管理员"],
      },
      {
        path: "/sla-policy",
        icon: <Clock size={18} />,
        labelKey: "nav.slaPolicy",
        roles: ["管理员"],
      },
      {
        path: "/smart-route",
        icon: <GitBranch size={18} />,
        labelKey: "nav.smartRoute",
        roles: ["管理员"],
      },
      {
        path: "/smart-mwl",
        icon: <ListOrdered size={18} />,
        labelKey: "nav.smartMwl",
        roles: ["医生", "技师", "主任", "管理员"],
      },
      {
        path: "/workload-heatmap",
        icon: <Flame size={18} />,
        labelKey: "nav.workloadHeatmap",
        roles: ["管理员"],
      },
      {
        path: "/scheduling-center",
        icon: <CalendarClock size={18} />,
        labelKey: "nav.schedulingCenter",
        roles: ["主任", "管理员", "技师"],
      },
      {
        path: "/clinical-pathways",
        icon: <Map size={18} />,
        labelKey: "nav.clinicalPathways",
        roles: ["医生", "主任", "管理员", "护士"],
      },
    ],
  },
  {
    section: "nav.imagingPrint",
    items: [
      {
        path: "/dicom-viewer",
        icon: <PlayCircle size={18} />,
        labelKey: "nav.dicomBrowser",
        roles: ["医生", "技师", "主任", "管理员"],
      },
      {
        path: "/dicom/workstation",
        icon: <Monitor size={18} />,
        labelKey: "nav.dicomWorkstation",
        roles: ["医生", "技师", "主任", "管理员"],
      },
      {
        path: "/dicom/fusion",
        icon: <GitMerge size={18} />,
        labelKey: "nav.dicomFusion",
        roles: ["医生", "技师", "主任", "管理员"],
      },
      {
        path: "/imaging-compare",
        icon: <GitCompare size={18} />,
        labelKey: "nav.imagingCompare",
        roles: ["医生", "技师", "主任", "管理员"],
      },
      {
        path: "/dicom/segmentation",
        icon: <Layers size={18} />,
        labelKey: "nav.segmentation",
        roles: ["医生", "技师", "主任", "管理员"],
      },
      {
        path: "/dicom/mpr",
        icon: <Box size={18} />,
        labelKey: "nav.mpr",
        roles: ["医生", "技师", "主任", "管理员"],
      },
      {
        path: "/dicom/mip",
        icon: <Grid3X3 size={18} />,
        labelKey: "nav.mip",
        roles: ["医生", "技师", "主任", "管理员"],
      },
      {
        path: "/dicom/lesion-tracking",
        icon: <Target size={18} />,
        labelKey: "nav.lesionTracking",
        roles: ["医生", "技师", "主任", "管理员"],
      },
      {
        path: "/print-management",
        icon: <Printer size={18} />,
        labelKey: "nav.filmPrint",
        roles: ["医生", "技师", "主任", "管理员"],
      },
      {
        path: "/pathology/wsi-viewer",
        icon: <Microscope size={18} />,
        labelKey: "nav.wsiViewer",
        roles: ["医生", "技师", "主任", "管理员"],
      },
    ],
  },
  {
    section: "nav.aiIntelligence",
    items: [
      {
        path: "/ai-structured-report",
        icon: <FileCheck2 size={18} />,
        labelKey: "nav.aiStructuredReport",
        roles: ["医生", "主任", "管理员"],
      },
      {
        path: "/ai-medical-device",
        icon: <Cpu size={18} />,
        labelKey: "nav.aiMedicalDevice",
        roles: ["医生", "主任", "管理员"],
      },
      {
        path: "/ai-cad",
        icon: <Crosshair size={18} />,
        labelKey: "nav.aiCad",
        roles: ["医生", "主任", "技师", "管理员"],
      },
      {
        path: "/ai/rads-scoring",
        icon: <Sparkles size={18} />,
        labelKey: "nav.aiRadsScoring",
        roles: ["医生", "主任", "技师", "管理员"],
      },
      {
        path: "/ai/models",
        icon: <Boxes size={18} />,
        labelKey: "nav.aiModelRegistry",
        roles: ["医生", "主任", "管理员"],
      },
      {
        path: "/ai/workflow",
        icon: <Workflow size={18} />,
        labelKey: "nav.aiWorkflow",
        roles: ["医生", "主任", "管理员"],
      },
      {
        path: "/ai-marketplace",
        icon: <Store size={18} />,
        labelKey: "nav.aiMarketplace",
        roles: ["医生", "主任", "管理员"],
      },
      {
        path: "/ai-report-draft",
        icon: <Wand2 size={18} />,
        labelKey: "nav.aiReportDraft",
        roles: ["医生", "主任", "管理员"],
      },
    ],
  },
  {
    section: "nav.regionalCoordination",
    items: [
      {
        path: "/integration/fhir-server",
        icon: <Network size={18} />,
        labelKey: "nav.fhirServer",
        roles: ["管理员"],
      },
      {
        path: "/integration/ihe-connectathon",
        icon: <Network size={18} />,
        labelKey: "nav.iheConnectathon",
        roles: ["管理员"],
      },
      {
        path: "/integration/mllp-monitor",
        icon: <RadioTower size={18} />,
        labelKey: "nav.mllpMonitor",
        roles: ["管理员", "技师"],
      },
      {
        path: "/integration/hl7-builder",
        icon: <Hammer size={18} />,
        labelKey: "nav.hl7Builder",
        roles: ["管理员"],
      },
      {
        path: "/integration/smart-auth",
        icon: <KeyRound size={18} />,
        labelKey: "nav.smartAuth",
        roles: ["管理员", "主任"],
      },
      {
        path: "/hl7/console",
        icon: <Radio size={18} />,
        labelKey: "nav.hl7Console",
        roles: ["技师", "管理员"],
      },
      {
        path: "/regional-imaging",
        icon: <Map size={18} />,
        labelKey: "nav.regionalImaging",
        roles: ["管理员"],
      },
      {
        path: "/regional/collaboration",
        icon: <Network size={18} />,
        labelKey: "nav.regionalCollaboration",
        roles: ["管理员", "主任"],
      },
      {
        path: "/hie/medical-alliance",
        icon: <Network size={18} />,
        labelKey: "nav.medicalAlliance",
        roles: ["管理员"],
      },
      {
        path: "/ihe/manager",
        icon: <Cable size={18} />,
        labelKey: "nav.iheManager",
        roles: ["主任", "管理员", "技师"],
      },
    ],
  },
  {
    section: "nav.patientService",
    items: [
      {
        path: "/patient-portal",
        icon: <ExternalLink size={18} />,
        labelKey: "nav.patientImageQuery",
        roles: ["护士", "医生", "管理员"],
      },
      {
        path: "/cancer-screen",
        icon: <Shield size={18} />,
        labelKey: "nav.cancerScreen",
        roles: ["护士", "医生", "管理员"],
      },
      {
        path: "/education/patient-education",
        icon: <BookOpen size={18} />,
        labelKey: "nav.patientEducation",
        roles: ["护士", "医生", "管理员"],
      },
      {
        path: "/mobile/patient",
        icon: <Smartphone size={18} />,
        labelKey: "nav.patientMobileApp",
        roles: ["护士", "医生", "管理员"],
      },
      {
        path: "/mobile/doctor",
        icon: <Stethoscope size={18} />,
        labelKey: "nav.doctorMobileWorkstation",
        roles: ["护士", "医生", "管理员"],
      },
      {
        path: "/mobile/nurse",
        icon: <ClipboardCheck size={18} />,
        labelKey: "nav.nurseMobileWorkstation",
        roles: ["护士", "医生", "管理员"],
      },
    ],
  },
  {
    section: "nav.dataAnalysis",
    items: [
      {
        path: "/operations-center",
        icon: <Command size={18} />,
        labelKey: "nav.operationsCenter",
        roles: ["主任", "管理员"],
      },
      {
        path: "/statistics",
        icon: <TrendingUp size={18} />,
        labelKey: "nav.statistics",
        roles: ["主任", "管理员"],
      },
      {
        path: "/analytics/benchmark-v2",
        icon: <ChartLine size={18} />,
        labelKey: "nav.benchmarkCompare",
        roles: ["主任", "管理员"],
      },
      {
        path: "/analytics/tat-dashboard",
        icon: <Clock size={18} />,
        labelKey: "nav.tatDashboard",
        roles: ["主任", "管理员", "医生"],
      },
      {
        path: "/cost-analysis",
        icon: <DollarSign size={18} />,
        labelKey: "nav.costAnalysis",
        roles: ["主任", "管理员"],
      },
      {
        path: "/doctor-workload",
        icon: <BarChart3 size={18} />,
        labelKey: "nav.doctorWorkload",
        roles: ["主任", "管理员"],
      },
      {
        path: "/diagnosis-accuracy",
        icon: <Target size={18} />,
        labelKey: "nav.diagnosisAccuracy",
        roles: ["主任", "管理员"],
      },
      {
        path: "/report-timeliness",
        icon: <Clock size={18} />,
        labelKey: "nav.reportTimeliness",
        roles: ["主任", "管理员"],
      },
      {
        path: "/green-it",
        icon: <Leaf size={18} />,
        labelKey: "nav.greenIt",
        roles: ["主任", "管理员"],
      },
      {
        path: "/ops/kpi-wall",
        icon: <Monitor size={18} />,
        labelKey: "nav.kpiWall",
        roles: ["主任", "管理员"],
      },
      {
        path: "/tech/workbench",
        icon: <ClipboardCheck size={18} />,
        labelKey: "nav.techWorkbench",
        roles: ["技师", "主任", "管理员"],
      },
      {
        path: "/department",
        icon: <UsersRound size={18} />,
        labelKey: "nav.departmentManage",
        roles: ["管理员"],
      },
    ],
  },
  {
    section: "nav.revenue",
    items: [
      {
        path: "/charge-items",
        icon: <DollarSign size={18} />,
        labelKey: "nav.chargeItems",
        roles: ["管理员"],
      },
      {
        path: "/accounts-receivable",
        icon: <Wallet size={18} />,
        labelKey: "nav.accountsReceivable",
        roles: ["管理员"],
      },
      {
        path: "/revenue-analysis",
        icon: <DollarSign size={18} />,
        labelKey: "nav.revenueAnalysis",
        roles: ["管理员"],
      },
      {
        path: "/financial-reports",
        icon: <FileSpreadsheet size={18} />,
        labelKey: "nav.financialReports",
        roles: ["管理员"],
      },
    ],
  },
  {
    section: "nav.dataReport",
    items: [
      {
        path: "/national-report",
        icon: <ShieldAlert size={18} />,
        labelKey: "nav.nationalReport",
        roles: ["管理员"],
      },
      {
        path: "/data-report-center",
        icon: <Database size={18} />,
        labelKey: "nav.dataReportCenter",
        roles: ["管理员"],
      },
      {
        path: "/insurance-audit",
        icon: <FileSearch size={18} />,
        labelKey: "nav.insuranceAudit",
        roles: ["管理员"],
      },
      {
        path: "/enterprise-search",
        icon: <Search size={18} />,
        labelKey: "nav.enterpriseSearch",
        roles: ["管理员"],
      },
    ],
  },
  {
    section: "nav.eyeSpecialty",
    items: [
      {
        path: "/eye",
        icon: <Eye size={18} />,
        labelKey: "nav.eyeWorkspace",
        roles: ["医生", "技师", "主任", "管理员"],
      },
      {
        path: "/eye/pacs",
        icon: <Image size={18} />,
        labelKey: "nav.eyePacs",
        roles: ["医生", "技师", "主任", "管理员"],
      },
      {
        path: "/eye/ris",
        icon: <Eye size={18} />,
        labelKey: "nav.eyeRis",
        roles: ["医生", "技师", "主任", "管理员"],
      },
      {
        path: "/eye/report-write",
        icon: <PenLine size={18} />,
        labelKey: "nav.eyeReportWrite",
        roles: ["医生", "技师", "主任", "管理员"],
      },
      {
        path: "/eye/emr",
        icon: <FileText size={18} />,
        labelKey: "nav.eyeEmr",
        roles: ["医生", "技师", "主任", "管理员"],
      },
      {
        path: "/eye/ai",
        icon: <Brain size={18} />,
        labelKey: "nav.eyeAi",
        roles: ["医生", "技师", "主任", "管理员"],
      },
      {
        path: "/eye/kpi-dashboard",
        icon: <BarChart3 size={18} />,
        labelKey: "nav.eyeKpi",
        roles: ["医生", "技师", "主任", "管理员"],
      },
    ],
  },
  {
    section: "nav.dentalSpecialty",
    items: [
      {
        path: "/dental",
        icon: React.createElement(Smile, { size: 18 }),
        labelKey: "nav.dentalWorkspace",
        roles: ["医生", "技师", "主任", "管理员"],
      },
      {
        path: "/dental/studies",
        icon: React.createElement(Image, { size: 18 }),
        labelKey: "nav.dentalPacs",
        roles: ["医生", "技师", "主任", "管理员"],
      },
      {
        path: "/dental/chart",
        icon: React.createElement(Smile, { size: 18 }),
        labelKey: "nav.dentalChart",
        roles: ["医生", "技师", "主任", "管理员"],
      },
      {
        path: "/dental/treatment",
        icon: React.createElement(Award, { size: 18 }),
        labelKey: "nav.dentalTreatment",
        roles: ["医生", "技师", "主任", "管理员"],
      },
      {
        path: "/dental/implant",
        icon: React.createElement(Anchor, { size: 18 }),
        labelKey: "nav.dentalImplant",
        roles: ["医生", "技师", "主任", "管理员"],
      },
      {
        path: "/dental/cad",
        icon: React.createElement(Pen, { size: 18 }),
        labelKey: "nav.dentalCad",
        roles: ["医生", "技师", "主任", "管理员"],
      },
    ],
  },
  {
    section: "nav.specialtyModules",
    items: [
      {
        path: "/mammo/operations",
        icon: <Layers size={18} />,
        labelKey: "nav.mammoOperations",
        roles: ["主任", "管理员"],
      },
      {
        path: "/mammo/quality",
        icon: <ShieldCheck size={18} />,
        labelKey: "nav.mammoQuality",
        roles: ["主任", "管理员"],
      },
      {
        path: "/mammo/breast-specialty",
        icon: React.createElement(Ribbon, { size: 18 }),
        labelKey: "nav.breastSpecialty",
        roles: ["医生", "主任", "管理员"],
      },
      {
        path: "/cardiac/cardiac-specialty",
        icon: React.createElement(HeartPulse, { size: 18 }),
        labelKey: "nav.cardiacSpecialty",
        roles: ["医生", "主任", "管理员"],
      },
      {
        path: "/cardiac/vessel-analysis",
        icon: React.createElement(HeartPulse, { size: 18 }),
        labelKey: "nav.vesselAnalysis",
        roles: ["医生", "主任", "管理员"],
      },
      {
        path: "/ortho-specialty",
        icon: React.createElement(Bone, { size: 18 }),
        labelKey: "nav.orthoSpecialty",
        roles: ["医生", "主任", "管理员"],
      },
      {
        path: "/neuro-specialty",
        icon: React.createElement(Brain, { size: 18 }),
        labelKey: "nav.neuroSpecialty",
        roles: ["医生", "主任", "管理员"],
      },
    ],
  },
  {
    section: "nav.systemManage",
    items: [
      {
        path: "/system-admin",
        icon: <Settings size={18} />,
        labelKey: "nav.systemAdmin",
        roles: ["管理员"],
      },
      {
        path: "/user-management",
        icon: <UserCog size={18} />,
        labelKey: "nav.userManagement",
        roles: ["管理员"],
      },
      {
        path: "/admin/config",
        icon: <Cog size={18} />,
        labelKey: "nav.clinicalConfig",
        roles: ["管理员"],
      },
      {
        path: "/audit",
        icon: <History size={18} />,
        labelKey: "nav.audit",
        roles: ["管理员"],
      },
      {
        path: "/operation-log",
        icon: <History size={18} />,
        labelKey: "nav.operationLog",
        roles: ["管理员"],
      },
      {
        path: "/dictionary",
        icon: <BookMarked size={18} />,
        labelKey: "nav.dataDictionary",
        roles: ["管理员"],
      },
      {
        path: "/notification-center",
        icon: <Bell size={18} />,
        labelKey: "nav.notification",
        roles: ["管理员"],
      },
      {
        path: "/business-continuity",
        icon: <LifeBuoy size={18} />,
        labelKey: "nav.businessContinuity",
        roles: ["管理员"],
      },
      {
        path: "/multi-site",
        icon: <Building2 size={18} />,
        labelKey: "nav.multiSiteDashboard",
        roles: ["管理员"],
      },
      {
        path: "/cloud-storage",
        icon: <Database size={18} />,
        labelKey: "nav.cloudStorage",
        roles: ["管理员"],
      },
    ],
  },
  {
    section: "nav.equipmentMaterials",
    items: [
      {
        path: "/equipment-lifecycle",
        icon: <Wrench size={18} />,
        labelKey: "nav.equipmentLifecycle",
        roles: ["技师", "管理员"],
      },
      {
        path: "/devices",
        icon: <Cpu size={18} />,
        labelKey: "nav.devices",
        roles: ["技师", "管理员"],
      },
      {
        path: "/materials",
        icon: <Boxes size={18} />,
        labelKey: "nav.materialsManage",
        roles: ["技师", "管理员"],
      },
      {
        path: "/dose-track",
        icon: <Radiation size={18} />,
        labelKey: "nav.doseTrack",
        roles: ["技师", "管理员"],
      },
      {
        path: "/rdsr",
        icon: <Radiation size={18} />,
        labelKey: "nav.rdsr",
        roles: ["技师", "管理员"],
      },
      {
        path: "/contrast/injection-workstation",
        icon: <Syringe size={18} />,
        labelKey: "nav.injectionWorkstation",
        roles: ["技师", "管理员"],
      },
      {
        path: "/contrast/inventory",
        icon: <Syringe size={18} />,
        labelKey: "nav.contrastInventory",
        roles: ["技师", "管理员"],
      },
    ],
  },
];

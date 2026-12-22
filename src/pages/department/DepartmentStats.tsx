import {
  Users,
  FileText,
  AlertCircle,
  Award,
  type LucideIcon,
} from "lucide-react";
import { StatCard as CommonStatCard } from "../../components/common/StatCard";

// [v3.0.6.37] 部门统计卡片参数 (转交公共 StatCard)
interface DepartmentStatCardProps {
  label: string;
  value: string | number;
  subLabel?: string;
  icon?: LucideIcon;
  color?: string;
  bg?: string;
}

// [UI-4] 统一使用公共 StatCard (保留 label/value/subLabel/icon/color/bg 用法)
export const StatCard = ({
  label,
  value,
  subLabel,
  icon: Icon,
  color,
  bg,
}: DepartmentStatCardProps) => (
  <CommonStatCard
    title={label}
    value={value}
    sub={subLabel}
    icon={Icon ? <Icon style={{ width: 24, height: 24 }} /> : undefined}
    color={color}
    iconBg={bg}
    style={{ minWidth: 200 }}
  />
);

export const STAT_CARDS = [
  {
    label: "科室总人数",
    value: "15",
    subLabel: "在线 12 人",
    icon: Users,
    color: "var(--color-primary-800)",
    bg: "#dbeafe",
  },
  {
    label: "本月报告数",
    value: "4,286",
    subLabel: "较上月 +12.5%",
    icon: FileText,
    color: "#059669",
    bg: "#d1fae5",
  },
  {
    label: "平均阳性率",
    value: "32.5%",
    subLabel: "较上月 +2.1%",
    icon: AlertCircle,
    color: "var(--color-warning-600)",
    bg: "#fef3c7",
  },
  {
    label: "质控评分",
    value: "96.8",
    subLabel: "优秀",
    icon: Award,
    color: "#7c3aed",
    bg: "#ede9fe",
  },
];

export default function DepartmentStats() {
  return (
    <div
      style={{
        display: "flex",
        gap: "var(--space-4, 16px)",
        marginBottom: "var(--space-4, 16px)",
        flexWrap: "wrap",
      }}
    >
      {STAT_CARDS.map((card, i) => (
        <StatCard key={i} {...card} />
      ))}
    </div>
  );
}

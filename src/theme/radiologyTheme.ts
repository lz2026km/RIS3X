/** 放射专业 Token: 圆角 / 阴影 / 字号 / 间距 / 密度 */
const RADIOLOGY_TOKENS = {
  /** 卡片圆角 8px (专业工作站规范) */
  radius: {
    sm: 4,
    md: 8,
    lg: 12,
    xl: 16,
  },
  /** 阴影层级 */
  shadow: {
    xs: "0 1px 2px 0 rgb(0 0 0 / 0.05)",
    sm: "0 1px 3px 0 rgb(0 0 0 / 0.08), 0 1px 2px 0 rgb(0 0 0 / 0.04)",
    md: "0 4px 8px 0 rgb(0 0 0 / 0.1), 0 2px 4px 0 rgb(0 0 0 / 0.05)",
    lg: "0 8px 16px 0 rgb(0 0 0 / 0.12), 0 4px 8px 0 rgb(0 0 0 / 0.05)",
    xl: "0 16px 32px 0 rgb(0 0 0 / 0.14), 0 8px 16px 0 rgb(0 0 0 / 0.06)",
  },
  /** 深色模式阴影 (更重, 契合夜间阅片) */
  shadowDark: {
    xs: "0 1px 2px 0 rgb(0 0 0 / 0.3)",
    sm: "0 1px 3px 0 rgb(0 0 0 / 0.3)",
    md: "0 4px 8px 0 rgb(0 0 0 / 0.4)",
    lg: "0 8px 16px 0 rgb(0 0 0 / 0.5)",
    xl: "0 16px 32px 0 rgb(0 0 0 / 0.6)",
  },
  /** 字号规范 (放射工作站密度) */
  fontSize: {
    xs: 12,
    sm: 13,
    base: 14,
    lg: 16,
    xl: 20,
    xxl: 24,
  },
  /** 间距 (4px 网格) */
  spacing: {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 20,
    xxl: 24,
    xxxl: 32,
    huge: 48,
  },
  /** 紧凑密度 */
  density: {
    controlSm: 24,
    controlMd: 32,
    controlLg: 40,
    tableRowSm: 36,
    tableRowMd: 48,
    compactPadding: 12,
  },
  /** 动效 */
  motion: {
    fast: "150ms",
    normal: "200ms",
    slow: "300ms",
  },
} as const;
/** antd 组件级 token (浅色) */
export const RADIOLOGY_COMPONENT_TOKENS = {
  Layout: {
    headerBg: "#ffffff",
    siderBg: "#0f172a",
    bodyBg: "#f1f5f9",
  },
  Menu: {
    darkItemBg: "#0f172a",
    darkSubMenuItemBg: "#0f172a",
    darkItemSelectedBg: "var(--color-primary-800)",
    darkItemColor: "#cbd5e1",
  },
  Card: {
    borderRadiusLG: 8,
    boxShadowTertiary: "0 1px 3px 0 rgb(0 0 0 / 0.08)",
  },
  Table: {
    headerBg: "#f8fafc",
    headerColor: "#334155",
    rowHoverBg: "rgba(37, 99, 235, 0.04)",
    borderRadius: 8,
  },
  Button: {
    borderRadius: 6,
    controlHeight: 32,
  },
  Tag: {
    borderRadiusSM: 4,
  },
  Input: {
    borderRadius: 6,
  },
  Select: {
    borderRadius: 6,
  },
} as const;

/** antd 组件级 token (深色) */
export const RADIOLOGY_COMPONENT_TOKENS_DARK = {
  Layout: {
    headerBg: "#1e293b",
    siderBg: "#0f172a",
    bodyBg: "#0f172a",
  },
  Menu: {
    darkItemBg: "#0f172a",
    darkSubMenuItemBg: "#0f172a",
    darkItemSelectedBg: "var(--color-primary-600)",
    darkItemColor: "#cbd5e1",
  },
  Card: {
    borderRadiusLG: 8,
    boxShadowTertiary: "0 1px 3px 0 rgb(0 0 0 / 0.3)",
  },
  Table: {
    headerBg: "#1e293b",
    headerColor: "#cbd5e1",
    rowHoverBg: "rgba(59, 130, 246, 0.08)",
    borderRadius: 8,
  },
  Button: {
    borderRadius: 6,
    controlHeight: 32,
  },
  Tag: {
    borderRadiusSM: 4,
  },
  Input: {
    borderRadius: 6,
  },
  Select: {
    borderRadius: 6,
  },
} as const;
export default RADIOLOGY_TOKENS;

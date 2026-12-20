/**
 * G005 放射RIS系统 v3.0.6.11-103 Wave 5 - StatCard
 * 放射专业主题升级:
 *   - 渐变背景 (gradient / gradientFrom / gradientTo, 全可选)
 *   - 趋势指示 up/down/flat (trend.direction 扩展 flat)
 *   - 图标 + 点击跳转 (onClick) 保持既有用法
 *
 * 统一规范:
 *   - bg-card + radius 8 + shadow-sm
 *   - 图标圆底 + 大数值 (26/700) + tabular-nums
 *   - color 支持语义预设: primary/success/warning/error/info (或自定义色值)
 *
 * 兼容旧 props: sub / trend.isUp / variant / size / iconBg / onClick
 */
import type {
  ReactNode,
  CSSProperties,
  MouseEvent,
  KeyboardEvent as ReactKeyboardEvent,
} from "react";

export type StatCardVariant = "default" | "compact" | "elevated" | "ghost";
export type StatCardColor =
  "primary" | "success" | "warning" | "error" | "info";

export interface StatCardTrend {
  value: number | string;
  direction?: "up" | "down" | "flat";
  /** 兼容旧字段 */
  isUp?: boolean;
  /** [K-0] 下降为利好 (true 时 down=绿 / up=红), 兼容 dashboard/KpiCard */
  goodWhenDown?: boolean;
}

export interface StatCardProps {
  title?: ReactNode;
  /** 兼容旧字段 (等价 title) */
  label?: ReactNode;
  value: ReactNode;
  /** [K-0] 数值前缀 (如 ¥ / $), 兼容 antd Statistic.prefix */
  prefix?: ReactNode;
  /** [K-0] 数值小数位 (number 时生效), 兼容 antd Statistic.precision */
  precision?: number;
  /** [K-0] 自定义数值格式化, 兼容 antd Statistic.formatter */
  formatter?: (value: ReactNode) => ReactNode;
  /** 数值后缀 (如 % / 例 / 次) */
  suffix?: ReactNode;
  /** [K-0] 迷你趋势图数据点 (>=2 时渲染 sparkline) */
  sparkline?: number[];
  /** 加载中 (骨架占位) */
  loading?: boolean;
  icon?: ReactNode;
  /** 语义色预设 (primary/success/warning/error/info) 或自定义色值 */
  color?: StatCardColor | string;
  /** icon 背景色 (默认 `${color}18`) */
  iconBg?: string;
  /** 副标题 (小字) */
  sub?: ReactNode;
  /** 兼容旧字段 (等价 sub) */
  subValue?: ReactNode;
  /** 趋势 { value, direction: up|down|flat } 或旧写法 "up"|"down"|"flat" */
  trend?: StatCardTrend | "up" | "down" | "flat";
  /** 兼容旧字段: 配合字符串 trend 使用 */
  trendValue?: number | string;
  /** 边框 (默认有) */
  bordered?: boolean;
  /** 变体 */
  variant?: StatCardVariant;
  /** 点击 */
  onClick?: (e: MouseEvent<HTMLDivElement>) => void;
  /** 风格预设 (默认 default) */
  size?: "sm" | "md" | "lg";
  /** [Wave5] 渐变背景 (135deg 从语义色淡化) */
  gradient?: boolean;
  /** [Wave5] 渐变起始色 (默认语义色 12% 透明度) */
  gradientFrom?: string;
  /** [Wave5] 渐变结束色 (默认透明) */
  gradientTo?: string;
  style?: CSSProperties;
  className?: string;
  testId?: string;
  ariaLabel?: string;
}

const SIZE_MAP: Record<
  NonNullable<StatCardProps["size"]>,
  { padding: string; valueFont: number; iconBox: number }
> = {
  sm: { padding: "12px 16px", valueFont: 20, iconBox: 36 },
  md: { padding: "14px 18px", valueFont: 26, iconBox: 40 },
  lg: { padding: "20px", valueFont: 30, iconBox: 52 },
};

/** 语义色 → CSS 变量 (与 design-system.css 对齐) */
const COLOR_PRESET: Record<StatCardColor, { fg: string; bg: string }> = {
  primary: {
    fg: "var(--color-primary-700, var(--color-primary-700))",
    bg: "var(--color-primary-50, #eff6ff)",
  },
  success: {
    fg: "var(--color-success-600, var(--color-success-600))",
    bg: "var(--color-success-50, #f0fdf4)",
  },
  warning: {
    fg: "var(--color-warning-600, var(--color-warning-600))",
    bg: "var(--color-warning-50, #fffbeb)",
  },
  error: {
    fg: "var(--color-error-600, var(--color-error-600))",
    bg: "var(--color-error-50, #fef2f2)",
  },
  info: {
    fg: "var(--color-info-600, var(--color-info-600))",
    bg: "var(--color-info-50, #ecfeff)",
  },
};

/** 渐变底色 (预设对应的实际 hex, 用于生成淡化渐变) */
const PRESET_HEX: Record<StatCardColor, string> = {
  primary: "var(--color-primary-600)",
  success: "var(--color-success-600)",
  warning: "var(--color-warning-600)",
  error: "var(--color-error-600)",
  info: "var(--color-info-600)",
};

/** #rrggbb → 8 位 hex + alpha */
function withAlpha(hex: string, alpha: number): string {
  if (/^#[0-9a-fA-F]{6}$/.test(hex)) {
    return `${hex}${Math.round(alpha * 255)
      .toString(16)
      .padStart(2, "0")}`;
  }
  return hex;
}

/** [K-0] 迷你趋势折线 (统一 KPI 卡视觉) */
function Sparkline({
  data,
  color,
  width = 120,
  height,
  testId,
}: {
  data: number[];
  color: string;
  width?: number;
  height: number;
  testId?: string;
}) {
  if (!data || data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const pts = data
    .map((v, i) => {
      const x = (i / (data.length - 1)) * width;
      const y = height - 4 - ((v - min) / range) * (height - 8);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  const last = pts.split(" ").at(-1)?.split(",") ?? [
    String(width),
    String(height / 2),
  ];
  return (
    <svg
      data-testid={testId}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      style={{ display: "block", overflow: "visible" }}
      aria-hidden
    >
      <polyline
        fill="none"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={0.85}
        points={pts}
      />
      <circle cx={last[0]} cy={last[1]} r={2.4} fill={color} />
    </svg>
  );
}

export function StatCard({
  title,
  label,
  value,
  prefix,
  precision,
  formatter,
  suffix,
  sparkline,
  loading,
  icon,
  color = "primary",
  iconBg,
  sub,
  subValue,
  trend,
  trendValue,
  bordered = true,
  variant = "default",
  onClick,
  size = "md",
  gradient = false,
  gradientFrom,
  gradientTo,
  style,
  className,
  testId,
  ariaLabel,
}: StatCardProps) {
  const sizeCfg = SIZE_MAP[size];
  const preset = (
    COLOR_PRESET as Record<string, { fg: string; bg: string } | undefined>
  )[color];
  const fgColor = preset ? preset.fg : color;
  const fallbackBg = preset ? preset.bg : `${color}1A`;

  const resolvedTitle = title ?? label;
  const resolvedSub = sub ?? subValue;
  const trendCfg: StatCardTrend | undefined =
    typeof trend === "string"
      ? { value: trendValue ?? 0, direction: trend }
      : trend;

  const formattedValue = formatter
    ? formatter(value)
    : precision !== undefined && typeof value === "number"
      ? value.toFixed(precision)
      : value;

  const isFlat = trendCfg?.direction === "flat";
  const isUp = trendCfg
    ? trendCfg.direction === "up" ||
      (trendCfg.direction === undefined && trendCfg.isUp !== false)
    : false;
  const trendColor =
    !trendCfg || isFlat
      ? "var(--text-muted, #94a3b8)"
      : (trendCfg.goodWhenDown ? !isUp : isUp)
        ? "var(--color-success-600, #059669)"
        : "var(--color-error-600, var(--color-error-600))";

  const baseStyle: CSSProperties = {
    background: "var(--bg-card)",
    borderRadius: 8,
    padding: sizeCfg.padding,
    boxSizing: "border-box",
    transition: "box-shadow 0.2s, transform 0.2s",
    cursor: onClick ? "pointer" : "default",
  };

  const variantStyle: CSSProperties = {
    default: {
      border: bordered ? "1px solid var(--color-gray-200, #e2e8f0)" : "none",
      boxShadow: "var(--shadow-sm, 0 1px 3px rgba(0,0,0,0.06))",
    },
    compact: {
      border: bordered ? "1px solid var(--color-gray-200, #e2e8f0)" : "none",
      boxShadow: "none",
    },
    elevated: {
      border: bordered ? "1px solid var(--color-gray-200, #e2e8f0)" : "none",
      boxShadow: "var(--shadow-md, 0 4px 8px rgba(0,0,0,0.08))",
    },
    ghost: {
      border: "1px dashed var(--color-gray-300, #cbd5e1)",
      background: "transparent",
    },
  }[variant];

  // 渐变背景: 135deg 语义色淡化 → 透明, 叠加在卡片底色上
  let background: CSSProperties["background"] = undefined;
  if (gradient && variant !== "ghost") {
    const baseHex = preset ? PRESET_HEX[color as StatCardColor] : color;
    const from = gradientFrom ?? withAlpha(baseHex, 0.12);
    const to = gradientTo ?? "transparent";
    background = `linear-gradient(135deg, ${from} 0%, ${to} 100%), var(--bg-card, #ffffff)`;
  }

  const interactiveProps = onClick
    ? {
        role: "button" as const,
        tabIndex: 0,
        onClick,
        onKeyDown: (e: ReactKeyboardEvent<HTMLDivElement>) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onClick(e as unknown as MouseEvent<HTMLDivElement>);
          }
        },
      }
    : {};

  return (
    <div
      data-testid={testId}
      {...interactiveProps}
      aria-label={ariaLabel}
      className={className}
      style={{
        ...baseStyle,
        ...variantStyle,
        background: background ?? baseStyle.background,
        ...style,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
        }}
      >
        <div style={{ minWidth: 0, flex: 1 }}>
          <div
            style={{
              fontSize: 12,
              color: "var(--text-secondary, #475569)",
              marginBottom: "var(--space-1, 4px)",
              fontWeight: 500,
            }}
          >
            {resolvedTitle}
          </div>
          {loading ? (
            <div
              data-testid={`${testId ?? "stat"}-loading`}
              style={{
                height: sizeCfg.valueFont,
                borderRadius: 6,
                background: "var(--skeleton-bg, #e2e8f0)",
                animation: "pulse 1.5s ease-in-out infinite",
                maxWidth: 120,
              }}
            />
          ) : (
            <div
              style={{
                fontSize: sizeCfg.valueFont,
                fontWeight: 700,
                color: fgColor,
                lineHeight: 1.2,
                letterSpacing: "-0.01em",
                fontVariantNumeric: "tabular-nums",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {prefix !== undefined && (
                <span
                  style={{
                    fontSize: Math.round(sizeCfg.valueFont * 0.6),
                    fontWeight: 600,
                    marginRight: 2,
                    color: fgColor,
                    opacity: 0.75,
                  }}
                >
                  {prefix}
                </span>
              )}
              {formattedValue}
              {suffix !== undefined && (
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    marginLeft: 2,
                    color: "var(--text-secondary)",
                  }}
                >
                  {suffix}
                </span>
              )}
            </div>
          )}
          {resolvedSub && (
            <div
              style={{
                fontSize: 12,
                color: "var(--color-gray-400, #94a3b8)",
                marginTop: "var(--space-1, 4px)",
              }}
            >
              {resolvedSub}
            </div>
          )}
          {trendCfg && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 2,
                marginTop: "var(--space-1, 4px)",
                fontSize: 12,
                fontWeight: 600,
                color: trendColor,
              }}
            >
              <span>{isFlat ? "→" : isUp ? "↑" : "↓"}</span>
              <span>
                {Math.abs(Number(trendCfg.value))}
                {typeof trendCfg.value === "number" ? "%" : ""}
              </span>
            </div>
          )}
          {sparkline && sparkline.length >= 2 && (
            <div style={{ marginTop: "var(--space-2, 8px)" }}>
              <Sparkline
                data={sparkline}
                color={fgColor}
                height={size === "lg" ? 48 : size === "sm" ? 34 : 40}
                testId={testId ? `${testId}-spark` : undefined}
              />
            </div>
          )}
        </div>
        {icon && (
          <div
            style={{
              width: sizeCfg.iconBox,
              height: sizeCfg.iconBox,
              borderRadius: "50%",
              background: iconBg ?? fallbackBg,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: fgColor,
              flexShrink: 0,
            }}
          >
            {icon}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * KPI 网格容器 (auto-fit 自适应列数)
 */
export function StatCardGrid({
  children,
  minWidth = 220,
  columns,
  gap = 16,
  style,
  className,
  testId,
}: {
  children: ReactNode;
  minWidth?: number;
  columns?: number;
  gap?: number;
  style?: CSSProperties;
  className?: string;
  testId?: string;
}) {
  return (
    <div
      data-testid={testId}
      className={className}
      style={{
        display: "grid",
        gridTemplateColumns: columns
          ? `repeat(${columns}, minmax(0, 1fr))`
          : `repeat(auto-fit, minmax(${minWidth}px, 1fr))`,
        gap,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

export default StatCard;

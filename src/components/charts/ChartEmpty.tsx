/**
 * G005 Radiology RIS - ChartEmpty
 * Standard empty-state placeholder for all charts.
 * Replaces ad-hoc Empty components inside Card with a uniform 240px height.
 */
import React from "react";
import { Inbox } from "lucide-react";

export interface ChartEmptyProps {
  description?: string;
  height?: number;
  icon?: React.ReactNode;
  testId?: string;
}

export default function ChartEmpty({
  description = "暂无数据",
  height = 240,
  icon,
  testId = "chart-empty",
}: ChartEmptyProps) {
  return (
    <div
      data-testid={testId}
      role="status"
      aria-live="polite"
      style={{
        width: "100%",
        height,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: "var(--space-2, 8px)",
        // [v0.6.28-1] 原 token 未定义, 始终落到浅灰回退值 (白底 2.56:1)。改用真实存在的设计令牌。
        color: "var(--text-muted, #475569)",
        background: "var(--bg-primary, #f8fafc)",
        borderRadius: 8,
        border: "1px dashed var(--border-color, #e2e8f0)",
      }}
    >
      {icon ?? <Inbox size={32} aria-hidden="true" />}
      <span style={{ fontSize: 12 }}>{description}</span>
    </div>
  );
}

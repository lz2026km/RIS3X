import { AlertTriangle } from "lucide-react";

export function LoadingNotice({ label = "正在加载..." }: { label?: string }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        padding: 24,
        color: "#64748b",
        fontSize: 13,
      }}
    >
      <span
        style={{
          width: 16,
          height: 16,
          borderRadius: "50%",
          border: "2px solid #cbd5e1",
          borderTopColor: "#1e3a5f",
          display: "inline-block",
        }}
      />
      {label}
    </div>
  );
}

export function ErrorNotice({
  message,
  onRetry,
  title = "接口请求失败，已回退演示数据",
  retryLabel = "重试",
}: {
  message: string;
  onRetry?: () => void;
  title?: string;
  retryLabel?: string;
}) {
  return (
    <div
      style={{
        margin: "8px 16px",
        padding: "10px 12px",
        background: "#fef2f2",
        border: "1px solid #fecaca",
        borderRadius: 8,
        display: "flex",
        alignItems: "center",
        gap: 8,
        color: "#b91c1c",
        fontSize: 12,
      }}
    >
      <AlertTriangle size={14} style={{ flexShrink: 0 }} />
      <span style={{ flex: 1, minWidth: 0 }}>
        {title}：{message}
      </span>
      {onRetry && (
        <button
          onClick={onRetry}
          style={{
            border: "none",
            background: "#fee2e2",
            color: "#b91c1c",
            borderRadius: 6,
            padding: "4px 8px",
            fontSize: 11,
            fontWeight: 700,
            cursor: "pointer",
            whiteSpace: "nowrap",
          }}
        >
          {retryLabel}
        </button>
      )}
    </div>
  );
}

export function EmptyNotice({ label }: { label: string }) {
  return (
    <div
      style={{
        textAlign: "center",
        padding: 40,
        color: "#94a3b8",
        fontSize: 14,
      }}
    >
      {label}
    </div>
  );
}

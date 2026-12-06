import type { DataSource } from "../hooks/useApiData";

const STYLES: Record<DataSource, { background: string; color: string }> = {
  backend: { background: "#dcfce7", color: "#166534" },
  demo: { background: "#fef3c7", color: "#92400e" },
};

export default function DataSourceBadge({ source }: { source: DataSource }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: "2px 8px",
        borderRadius: 999,
        fontSize: 11,
        fontWeight: 700,
        whiteSpace: "nowrap",
        ...STYLES[source],
      }}
    >
      {source === "backend" ? "后端" : "演示数据"}
    </span>
  );
}

import React, { useState } from "react";
import { InputNumber, Select, Tag } from "antd";
import { toAllNotations, visionGrade } from "@/services/eye/visionConverter";

interface Props {
  label: string;
  value: number;
  onChange: (value: number) => void;
}

const NOTATION_OPTIONS = [
  { value: "decimal", label: "小数" },
  { value: "snellen", label: "Snellen" },
  { value: "five", label: "5分" },
  { value: "logmar", label: "LogMAR" },
];

const VisionAcuityInput: React.FC<Props> = ({ label, value, onChange }) => {
  const notations = toAllNotations(value);
  const grade = visionGrade(value);
  // [v3.0.6.18-1] 记录法下拉此前无 onChange, 永远锁在 decimal (选了也没反应)。
  // 现在按所选记录法显示/录入, 内部始终存小数视力值。
  const [notation, setNotation] = useState<string>("decimal");
  const displayValue =
    notation === "snellen"
      ? Number(notations.snellen)
      : notation === "five"
        ? Number(notations.five)
        : notation === "logmar"
          ? Number(notations.logmar)
          : value;
  const handleChange = (v: number | null) => {
    const n = v ?? 0;
    if (notation === "decimal") return onChange(n);
    if (notation === "logmar") return onChange(Math.pow(10, -n));
    if (notation === "five") return onChange(Math.pow(10, (5 - n) / 5));
    return onChange(n);
  };
  const step = notation === "logmar" ? 0.1 : notation === "five" ? 0.1 : 0.1;
  const max = notation === "logmar" ? 2 : notation === "five" ? 5.3 : 2;

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: "var(--space-2, 8px)",
        padding: "4px 0",
      }}
    >
      <span style={{ minWidth: 60, fontSize: 12, color: "#475569" }}>
        {label}
      </span>
      <InputNumber
        value={displayValue}
        onChange={handleChange}
        min={0}
        max={max}
        step={step}
        size="small"
        style={{ width: 80 }}
      />
      <Select
        value={notation}
        onChange={(v) => setNotation(String(v))}
        size="small"
        style={{ width: 80 }}
        options={NOTATION_OPTIONS}
      />
      <span style={{ fontSize: 12, color: "#64748b", whiteSpace: "nowrap" }}>
        Snellen: {notations.snellen} / 5分: {notations.five} / LogMAR:{" "}
        {notations.logmar}
      </span>
      <Tag
        color={grade === "正常" ? "success" : "warning"}
        style={{ margin: 0, fontSize: 12 }}
      >
        {grade}
      </Tag>
    </div>
  );
};

export default VisionAcuityInput;

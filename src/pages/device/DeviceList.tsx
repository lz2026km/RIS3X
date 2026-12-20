import { useState } from "react";
import { Eye, Play, User, Wrench, Trash2 } from "lucide-react";
import { Popconfirm } from "antd";
import {
  C,
  StatusBadge,
  ModalityBadge,
  ProgressBar,
} from "./DeviceStatusBadge";
// [v3.0.6.21-4] 二级页面 UI 文案接入 secondaryC 命名空间
import { t } from "../../i18n/appI18n";

interface ExamRoom {
  deviceId?: string;
  name: string;
  todaysBookings: number;
  currentPatient?: string;
}

interface DeviceData {
  id: string;
  name: string;
  status: string;
  manufacturer: string;
  model: string;
  modality: string;
  capacity: number;
  acquisitionYear?: number;
  utilization: number;
  todayBookings: number;
  healthScore?: number;
  [key: string]: unknown;
}

function DeviceCard({
  device,
  examRooms,
  onDetail,
  onExam,
  onMaintenance,
  onDelete,
  selectable,
  selected,
  onToggleSelect,
}: {
  device: DeviceData;
  examRooms: ExamRoom[];
  onDetail: () => void;
  onExam: () => void;
  onMaintenance: () => void;
  onDelete?: () => void;
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  const room = examRooms.find((r) => r.deviceId === device.id);
  const todayExams = room?.todaysBookings || 0;
  const loadPct = Math.round((todayExams / device.capacity) * 100);
  const isInUse = device.status === "使用中";
  const actionLabel = (label: string): string =>
    label === "详情"
      ? t("secondaryC.devComp.detail")
      : label === "检查中"
        ? t("secondaryC.devComp.examInProgress")
        : label === "开始检查"
          ? t("secondaryC.devComp.startExam")
          : label === "维保"
            ? t("secondaryC.devComp.maintenance")
            : label === "删除"
              ? t("secondaryC.common.delete")
              : label;
  // [G005 v3.0.6.16-7] 不再随机编造维保日期: 有真实字段则显示, 否则占位
  const lastMaintenanceRaw = device.lastMaintenanceAt ?? device.lastMaintenance;
  const lastMaintenance =
    typeof lastMaintenanceRaw === "string" && lastMaintenanceRaw
      ? lastMaintenanceRaw.slice(0, 10)
      : "—";

  return (
    <div
      role="presentation"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        background: C.white,
        borderRadius: 12,
        border: `1px solid ${selected ? C.accent : hovered ? C.accent : C.border}`,
        boxShadow: selected
          ? `0 0 0 2px ${C.accent}33`
          : hovered
            ? "0 4px 16px rgba(30,58,95,0.12)"
            : "0 1px 4px rgba(30,58,95,0.05)",
        overflow: "hidden",
        transition: "all 0.2s",
        transform: hovered ? "translateY(-2px)" : "none",
      }}
    >
      <div
        style={{
          padding: "14px 16px",
          background: "var(--bg-primary)",
          borderBottom: `1px solid ${C.border}`,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
        }}
      >
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              marginBottom: 3,
            }}
          >
            {selectable && (
              <input
                type="checkbox"
                aria-label={t("secondaryC.devComp.selectDevice", {
                  name: device.name,
                })}
                checked={Boolean(selected)}
                onChange={() => onToggleSelect?.()}
                style={{ marginRight: 2 }}
              />
            )}
            <span
              style={{
                fontSize: 12,
                fontWeight: 700,
                color: C.textDark,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {device.name.split("（")[0]}
            </span>
            <ModalityBadge modality={device.modality} />
          </div>
          <div style={{ fontSize: 12, color: C.textLight }}>
            {device.manufacturer} · {device.model}
          </div>
        </div>
        <StatusBadge status={device.status} />
      </div>

      <div style={{ padding: 14 }}>
        {isInUse && room?.currentPatient && (
          <div
            style={{
              background: `${C.success}0d`,
              border: `1px solid ${C.success}25`,
              borderRadius: 8,
              padding: "8px 10px",
              marginBottom: "var(--space-3, 12px)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 5,
                marginBottom: 3,
              }}
            >
              <User size={11} color={C.success} />
              <span style={{ fontSize: 12, color: C.success, fontWeight: 700 }}>
                {t("secondaryC.devComp.currentPatient")}
              </span>
            </div>
            <div
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: C.textDark,
                marginBottom: 1,
              }}
            >
              {room.currentPatient}
            </div>
            <div style={{ fontSize: 12, color: C.textMid }}>{room.name}</div>
          </div>
        )}

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 6,
            marginBottom: "var(--space-3, 12px)",
          }}
        >
          {[
            [t("secondaryC.devComp.room"), room?.name || "-"],
            [
              t("secondaryC.devComp.todayExams"),
              `${todayExams} ${t("secondaryC.common.case")}`,
            ],
            [
              t("secondaryC.devComp.totalExams"),
              `${device.capacity * 30} ${t("secondaryC.devComp.casePerMonth")}`,
            ],
            [
              t("secondaryC.devComp.acquisitionYear"),
              device.acquisitionYear
                ? `${device.acquisitionYear}${t("secondaryC.devComp.yearUnit")}`
                : "-",
            ],
          ].map(([label, val]) => (
            <div
              key={label}
              style={{
                background: "var(--bg-primary)",
                borderRadius: 6,
                padding: "5px 8px",
              }}
            >
              <div style={{ fontSize: 12, color: C.textLight }}>{label}</div>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: C.textDark,
                  marginTop: 1,
                }}
              >
                {val}
              </div>
            </div>
          ))}
        </div>

        <div style={{ marginBottom: 10 }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              marginBottom: "var(--space-1, 4px)",
            }}
          >
            <span style={{ fontSize: 12, color: C.textMid }}>
              {t("secondaryC.devComp.todayWorkload")}
            </span>
            <span
              style={{
                fontSize: 12,
                fontWeight: 800,
                color:
                  loadPct > 90
                    ? C.danger
                    : loadPct > 70
                      ? C.warning
                      : C.success,
              }}
            >
              {loadPct}%
            </span>
          </div>
          <ProgressBar value={todayExams} max={device.capacity} />
          <div
            style={{
              fontSize: 12,
              color: C.textLight,
              marginTop: 2,
              textAlign: "right",
            }}
          >
            {todayExams} / {device.capacity} {t("secondaryC.common.case")}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "6px 10px",
            background: `${C.accent}0d`,
            borderRadius: 6,
            marginBottom: 10,
          }}
        >
          <span style={{ fontSize: 12, color: C.textMid }}>
            {t("secondaryC.devComp.utilization")}
          </span>
          <span style={{ fontSize: 12, fontWeight: 800, color: C.accent }}>
            {device.utilization}%
          </span>
        </div>

        <div
          style={{
            fontSize: 12,
            color: C.textLight,
            paddingTop: "var(--space-2, 8px)",
            borderTop: `1px solid ${C.border}`,
          }}
        >
          <span>
            {t("secondaryC.devComp.lastMaintenance")}
            {lastMaintenance}
          </span>
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr 1fr 1fr",
          borderTop: `1px solid ${C.border}`,
        }}
      >
        {[
          {
            label: "详情",
            icon: <Eye size={11} />,
            on: onDetail,
            color: C.accent,
          },
          {
            label: isInUse ? "检查中" : "开始检查",
            icon: <Play size={11} />,
            on: onExam,
            color: C.success,
            disabled: device.status !== "空闲" && device.status !== "使用中",
          },
          {
            label: "维保",
            icon: <Wrench size={11} />,
            on: onMaintenance,
            color: C.warning,
          },
          ...(onDelete
            ? [
                {
                  label: "删除",
                  icon: <Trash2 size={11} />,
                  on: onDelete,
                  color: C.danger,
                },
              ]
            : []),
        ].map((btn) => {
          const actionButton = (
            <button
              key={btn.label}
              onClick={btn.on}
              disabled={btn.disabled}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 2,
                padding: "8px 4px",
                border: "none",
                cursor: "pointer",
                fontSize: 12,
                background: "transparent",
                color: btn.disabled ? C.textLight : btn.color,
                transition: "background 0.15s",
                opacity: btn.disabled ? 0.5 : 1,
              }}
              onMouseEnter={(e) => {
                if (!btn.disabled)
                  (e.target as HTMLElement).style.background = `${btn.color}0f`;
              }}
              onMouseLeave={(e) => {
                (e.target as HTMLElement).style.background = "transparent";
              }}
            >
              {btn.icon}
              {actionLabel(btn.label)}
            </button>
          );
          return btn.label === "删除" && btn.on ? (
            <Popconfirm
              key={btn.label}
              title={t("secondaryC.devComp.confirmDeleteDevice")}
              description={t("secondaryC.devComp.deleteNoRestore")}
              okText={t("secondaryC.common.delete")}
              cancelText={t("secondaryC.common.cancel")}
              okButtonProps={{ danger: true }}
              onConfirm={btn.on}
            >
              {actionButton}
            </Popconfirm>
          ) : (
            actionButton
          );
        })}
      </div>
    </div>
  );
}

export { DeviceCard };
export type { DeviceData, ExamRoom };

export function DeviceList({
  devices,
  examRooms,
  onDetail,
  onExam,
  onMaintenance,
  onDelete,
  selectedIds,
  onToggleSelect,
}: {
  devices: DeviceData[];
  examRooms: ExamRoom[];
  onDetail: (device: DeviceData) => void;
  onExam: (device: DeviceData) => void;
  onMaintenance: (device: DeviceData) => void;
  onDelete?: (device: DeviceData) => void;
  // [W14-UX] 批量选择
  selectedIds?: Set<string>;
  onToggleSelect?: (device: DeviceData) => void;
}) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))",
        gap: 14,
      }}
    >
      {devices.map((device) => (
        <DeviceCard
          key={device.id}
          device={device}
          examRooms={examRooms}
          onDetail={() => onDetail(device)}
          onExam={() => onExam(device)}
          onMaintenance={() => onMaintenance(device)}
          onDelete={onDelete ? () => onDelete(device) : undefined}
          selectable={Boolean(onToggleSelect)}
          selected={Boolean(selectedIds?.has(device.id))}
          onToggleSelect={() => onToggleSelect?.(device)}
        />
      ))}
    </div>
  );
}

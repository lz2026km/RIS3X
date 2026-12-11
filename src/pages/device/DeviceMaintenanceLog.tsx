import { useEffect, useMemo, useState } from "react";
import { FileText, CalendarDays, Download } from "lucide-react";
import dayjs from "dayjs";
import type { Dayjs } from "dayjs";
import {
  Button,
  DatePicker,
  Form,
  Input,
  InputNumber,
  Modal,
  Space,
  message,
} from "antd";
import { DataTable } from "../../components/common";
import { FilterBar } from "../../components/common/FilterBar";
import { C } from "./DeviceStatusBadge";
import {
  deviceMgmtApi,
  type UpdateMaintenancePlanDto,
} from "../../services/api/deviceMgmtApi";
import { exportRowsToCsv } from "../../utils/exportRowsToCsv";
import { t } from "../../i18n/appI18n";

interface MaintRecord {
  id: string;
  deviceId: string;
  deviceName: string;
  date: string;
  type: string;
  engineer: string;
  cost: number;
  content: string;
  result: string;
  nextDate: string;
}

interface MaintPlan {
  id: string;
  deviceId: string;
  deviceName: string;
  planDate: string;
  type: string;
  content: string;
  estimatedCost: number | string;
  assignee: string;
}

export function MaintenanceHistoryTable({
  records,
}: {
  records: MaintRecord[];
}) {
  // [v3.0.6.16-6] 维保历史筛选 (关键词/时间范围/类型/人员)
  const [keyword, setKeyword] = useState("");
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [dateRange, setDateRange] = useState<
    [Dayjs | null, Dayjs | null] | null
  >(null);

  const filteredRecords = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return records.filter((r) => {
      const matchKw =
        !kw ||
        [r.deviceName, r.engineer, r.content].some((v) =>
          String(v ?? "")
            .toLowerCase()
            .includes(kw),
        );
      const matchType = !filterValues.type || r.type === filterValues.type;
      const matchEngineer =
        !filterValues.engineer || r.engineer === filterValues.engineer;
      let matchDate = true;
      if (dateRange && (dateRange[0] || dateRange[1])) {
        const d = dayjs(r.date);
        if (!d.isValid()) matchDate = false;
        else {
          if (dateRange[0] && d.isBefore(dateRange[0].startOf("day")))
            matchDate = false;
          if (dateRange[1] && d.isAfter(dateRange[1].endOf("day")))
            matchDate = false;
        }
      }
      return matchKw && matchType && matchEngineer && matchDate;
    });
  }, [records, keyword, filterValues, dateRange]);

  const historyTypeOptions = useMemo(
    () =>
      Array.from(new Set(records.map((r) => r.type)))
        .filter(Boolean)
        .map((v) => ({ value: v, label: v })),
    [records],
  );
  const engineerOptions = useMemo(
    () =>
      Array.from(new Set(records.map((r) => r.engineer)))
        .filter(Boolean)
        .map((v) => ({ value: v, label: v })),
    [records],
  );

  return (
    <div
      style={{
        background: C.white,
        borderRadius: 12,
        padding: "var(--space-4, 16px)",
        border: `1px solid ${C.border}`,
        marginBottom: 18,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 14,
        }}
      >
        <div
          style={{
            fontSize: 12,
            fontWeight: 700,
            color: C.primary,
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <FileText size={14} style={{ color: C.accent }} />{" "}
          {t("secondaryC.devComp.maintHistory")}
        </div>
        <span style={{ fontSize: 12, color: C.textLight }}>
          {t("secondaryC.devComp.recordCount", {
            count: filteredRecords.length,
          })}
        </span>
      </div>
      <FilterBar
        searchPlaceholder={t("secondaryC.devComp.searchMaint")}
        searchValue={keyword}
        onSearchChange={setKeyword}
        dateRange={{ value: dateRange, onChange: setDateRange }}
        filters={[
          {
            key: "type",
            label: t("secondaryC.devComp.maintType"),
            options: historyTypeOptions,
          },
          {
            key: "engineer",
            label: t("secondaryC.devComp.engineer"),
            options: engineerOptions,
          },
        ]}
        filterValues={filterValues}
        onFilterChange={(k, v) =>
          setFilterValues((prev) => ({ ...prev, [k]: v }))
        }
        onReset={() => {
          setKeyword("");
          setFilterValues({});
          setDateRange(null);
        }}
      />
      <DataTable
        dataSource={filteredRecords}
        rowKey="id"
        pagination={false}
        columns={[
          {
            title: t("secondaryC.devComp.deviceName"),
            dataIndex: "deviceName",
            render: (v: string) => (
              <span style={{ fontWeight: 600, color: C.textDark }}>
                {v.split("（")[0]}
              </span>
            ),
          },
          {
            title: t("secondaryC.devComp.maintDate"),
            dataIndex: "date",
            align: "center",
            render: (v: string) => (
              <span style={{ color: C.textMid }}>{v}</span>
            ),
          },
          {
            title: t("secondaryC.devComp.maintType"),
            dataIndex: "type",
            align: "center",
            render: (v: string) => (
              <span
                style={{
                  padding: "2px 8px",
                  borderRadius: 8,
                  fontSize: 12,
                  fontWeight: 700,
                  background:
                    v === "故障维修" ? `${C.danger}15` : `${C.accent}15`,
                  color: v === "故障维修" ? C.danger : C.accent,
                }}
              >
                {v}
              </span>
            ),
          },
          {
            title: t("secondaryC.devComp.maintContent"),
            dataIndex: "content",
            render: (v: string) => (
              <span style={{ color: C.textDark }}>{v}</span>
            ),
          },
          {
            title: t("secondaryC.devComp.engineer"),
            dataIndex: "engineer",
            align: "center",
            render: (v: string) => (
              <span style={{ color: C.textMid }}>{v}</span>
            ),
          },
          {
            title: t("secondaryC.devComp.cost"),
            dataIndex: "cost",
            align: "center",
            render: (v: number) => (
              <span style={{ fontWeight: 700, color: C.warning }}>
                ¥{v.toLocaleString()}
              </span>
            ),
          },
          {
            title: t("secondaryC.devComp.result"),
            dataIndex: "result",
            align: "center",
            render: (v: string) => (
              <span
                style={{
                  padding: "2px 8px",
                  borderRadius: 8,
                  fontSize: 12,
                  fontWeight: 700,
                  background: `${C.success}15`,
                  color: C.success,
                }}
              >
                {v}
              </span>
            ),
          },
          {
            title: t("secondaryC.devComp.nextDate"),
            dataIndex: "nextDate",
            align: "center",
            render: (v: string) => (
              <span style={{ color: C.textMid }}>{v}</span>
            ),
          },
        ]}
      />
    </div>
  );
}

export function MaintenancePlanTable({
  plans,
  onAddPlan,
  onDeletePlan,
  onCompletePlan,
  onPlanUpdated,
}: {
  plans: MaintPlan[];
  onAddPlan?: () => void;
  onDeletePlan?: (plan: MaintPlan) => void;
  onCompletePlan?: (plan: MaintPlan) => void;
  onPlanUpdated?: () => void;
}) {
  const [rows, setRows] = useState<MaintPlan[]>(plans);
  useEffect(() => setRows(plans), [plans]);
  const [editTarget, setEditTarget] = useState<MaintPlan | null>(null);
  const [editMode, setEditMode] = useState<"edit" | "reschedule" | "assign">(
    "edit",
  );
  const [editForm] = Form.useForm();
  const [saving, setSaving] = useState(false);

  const openPlanModal = (
    plan: MaintPlan,
    mode: "edit" | "reschedule" | "assign",
  ) => {
    setEditTarget(plan);
    setEditMode(mode);
    editForm.setFieldsValue({
      maintenanceDate: plan.planDate ? dayjs(plan.planDate) : null,
      type: plan.type,
      content: plan.content,
      estimatedCost: Number(plan.estimatedCost) || undefined,
      assignee: plan.assignee,
    });
  };

  const handlePlanSave = async () => {
    if (!editTarget) return;
    let values: {
      maintenanceDate?: Dayjs;
      type?: string;
      content?: string;
      estimatedCost?: number;
      assignee?: string;
    };
    try {
      values = await editForm.validateFields();
    } catch {
      return;
    }
    const dto: UpdateMaintenancePlanDto = {};
    if (editMode === "reschedule") {
      dto.maintenanceDate = values.maintenanceDate?.format("YYYY-MM-DD");
    } else if (editMode === "assign") {
      dto.assignee = values.assignee;
    } else {
      dto.maintenanceDate = values.maintenanceDate?.format("YYYY-MM-DD");
      dto.type = values.type;
      dto.content = values.content;
      dto.estimatedCost = values.estimatedCost;
      dto.assignee = values.assignee;
    }
    setSaving(true);
    try {
      const res = await deviceMgmtApi.updateMaintenancePlan(editTarget.id, dto);
      if (res.success && res.data) {
        const saved = res.data;
        setRows((prev) =>
          prev.map((p) =>
            p.id === editTarget.id
              ? {
                  ...p,
                  planDate:
                    (saved.maintenanceDate ?? "").slice(0, 10) || p.planDate,
                  type: saved.type ?? p.type,
                  content: saved.content ?? p.content,
                  estimatedCost: saved.estimatedCost ?? p.estimatedCost,
                  assignee: saved.assignee ?? p.assignee,
                }
              : p,
          ),
        );
        message.success(t("tableActions.maint.saveSuccess"));
        setEditTarget(null);
        onPlanUpdated?.();
      } else {
        message.error(res.error?.message ?? t("tableActions.maint.saveFailed"));
      }
    } catch (e) {
      message.error(
        e instanceof Error ? e.message : t("tableActions.maint.saveFailed"),
      );
    } finally {
      setSaving(false);
    }
  };

  const exportPlans = () => {
    if (filteredPlans.length === 0) {
      message.info(t("tableActions.maint.exportEmpty"));
      return;
    }
    exportRowsToCsv(
      filteredPlans.map((p) => ({
        deviceName: p.deviceName,
        planDate: p.planDate,
        type: p.type,
        content: p.content,
        estimatedCost: p.estimatedCost,
        assignee: p.assignee,
      })),
      "maintenance-plans",
    );
  };

  // [v3.0.6.16-6] 保养计划筛选 (关键词/时间范围/类型/人员)
  const [keyword, setKeyword] = useState("");
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [dateRange, setDateRange] = useState<
    [Dayjs | null, Dayjs | null] | null
  >(null);

  const filteredPlans = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return rows.filter((p) => {
      const matchKw =
        !kw ||
        [p.deviceName, p.assignee, p.content].some((v) =>
          String(v ?? "")
            .toLowerCase()
            .includes(kw),
        );
      const matchType = !filterValues.type || p.type === filterValues.type;
      const matchAssignee =
        !filterValues.assignee || p.assignee === filterValues.assignee;
      let matchDate = true;
      if (dateRange && (dateRange[0] || dateRange[1])) {
        const d = dayjs(p.planDate);
        if (!d.isValid()) matchDate = false;
        else {
          if (dateRange[0] && d.isBefore(dateRange[0].startOf("day")))
            matchDate = false;
          if (dateRange[1] && d.isAfter(dateRange[1].endOf("day")))
            matchDate = false;
        }
      }
      return matchKw && matchType && matchAssignee && matchDate;
    });
  }, [rows, keyword, filterValues, dateRange]);

  const planTypeOptions = useMemo(
    () =>
      Array.from(new Set(rows.map((p) => p.type)))
        .filter(Boolean)
        .map((v) => ({ value: v, label: v })),
    [rows],
  );
  const assigneeOptions = useMemo(
    () =>
      Array.from(new Set(rows.map((p) => p.assignee)))
        .filter(Boolean)
        .map((v) => ({ value: v, label: v })),
    [rows],
  );

  return (
    <div
      style={{
        background: C.white,
        borderRadius: 12,
        padding: "var(--space-4, 16px)",
        border: `1px solid ${C.border}`,
        marginBottom: 18,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 14,
        }}
      >
        <div
          style={{
            fontSize: 12,
            fontWeight: 700,
            color: C.primary,
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <CalendarDays size={14} style={{ color: C.warning }} />{" "}
          {t("secondaryC.devComp.planList")}
        </div>
        <Space>
          <Button
            size="small"
            icon={<Download size={12} />}
            onClick={exportPlans}
          >
            {t("tableActions.maint.export")}
          </Button>
          {onAddPlan && (
            <Button size="small" type="primary" onClick={onAddPlan}>
              + {t("devicePage.addMaintPlan")}
            </Button>
          )}
        </Space>
      </div>
      <FilterBar
        searchPlaceholder={t("secondaryC.devComp.searchPlan")}
        searchValue={keyword}
        onSearchChange={setKeyword}
        dateRange={{ value: dateRange, onChange: setDateRange }}
        filters={[
          {
            key: "type",
            label: t("secondaryC.devComp.planType"),
            options: planTypeOptions,
          },
          {
            key: "assignee",
            label: t("secondaryC.devComp.assignee"),
            options: assigneeOptions,
          },
        ]}
        filterValues={filterValues}
        onFilterChange={(k, v) =>
          setFilterValues((prev) => ({ ...prev, [k]: v }))
        }
        onReset={() => {
          setKeyword("");
          setFilterValues({});
          setDateRange(null);
        }}
        summary={t("secondaryC.devComp.recordCount", {
          count: filteredPlans.length,
        })}
      />
      <DataTable
        dataSource={filteredPlans}
        rowKey="id"
        pagination={false}
        columns={[
          {
            title: t("secondaryC.devComp.deviceName"),
            dataIndex: "deviceName",
            render: (v: string) => (
              <span style={{ fontWeight: 600, color: C.textDark }}>
                {v.split("（")[0]}
              </span>
            ),
          },
          {
            title: t("secondaryC.devComp.planDate"),
            dataIndex: "planDate",
            align: "center",
            render: (v: string) => {
              const daysLeft = Math.floor(
                (new Date(v).getTime() - Date.now()) / 86400000,
              );
              return (
                <span
                  style={{
                    color:
                      daysLeft <= 7
                        ? C.danger
                        : daysLeft <= 30
                          ? C.warning
                          : C.textMid,
                    fontWeight: daysLeft <= 30 ? 700 : 400,
                  }}
                >
                  {v}
                </span>
              );
            },
          },
          {
            title: t("secondaryC.devComp.planType"),
            dataIndex: "type",
            align: "center",
            render: (v: string) => (
              <span
                style={{
                  padding: "2px 8px",
                  borderRadius: 8,
                  fontSize: 12,
                  fontWeight: 700,
                  background:
                    v === "年度保养"
                      ? `${C.danger}15`
                      : v === "半年保养"
                        ? `${C.warning}15`
                        : `${C.accent}15`,
                  color:
                    v === "年度保养"
                      ? C.danger
                      : v === "半年保养"
                        ? C.warning
                        : C.accent,
                }}
              >
                {v}
              </span>
            ),
          },
          {
            title: t("secondaryC.devComp.maintContent"),
            dataIndex: "content",
            render: (v: string) => (
              <span style={{ color: C.textDark }}>{v}</span>
            ),
          },
          {
            title: t("secondaryC.devComp.estimatedCost"),
            dataIndex: "estimatedCost",
            align: "center",
            render: (v: number | string) => (
              <span style={{ fontWeight: 700, color: C.warning }}>
                ¥{Number(v).toLocaleString()}
              </span>
            ),
          },
          {
            title: t("secondaryC.devComp.assignee"),
            dataIndex: "assignee",
            align: "center",
            render: (v: string) => (
              <span style={{ color: C.textMid }}>{v}</span>
            ),
          },
          {
            title: t("secondaryC.devComp.action"),
            key: "actions",
            align: "center" as const,
            render: (_: unknown, plan: MaintPlan) => (
              <Space size={4} wrap>
                <Button
                  size="small"
                  onClick={() => openPlanModal(plan, "edit")}
                >
                  {t("tableActions.maint.edit")}
                </Button>
                <Button
                  size="small"
                  onClick={() => openPlanModal(plan, "reschedule")}
                >
                  {t("tableActions.maint.reschedule")}
                </Button>
                <Button
                  size="small"
                  onClick={() => openPlanModal(plan, "assign")}
                >
                  {t("tableActions.maint.assign")}
                </Button>
                {onCompletePlan && (
                  <Button
                    size="small"
                    type="primary"
                    onClick={() => onCompletePlan(plan)}
                  >
                    {t("secondaryC.devComp.complete")}
                  </Button>
                )}
                {onDeletePlan && (
                  <Button
                    size="small"
                    danger
                    onClick={() => onDeletePlan(plan)}
                  >
                    {t("secondaryC.common.delete")}
                  </Button>
                )}
              </Space>
            ),
          },
        ]}
      />

      <Modal
        title={`${editMode === "reschedule" ? t("tableActions.maint.rescheduleTitle") : editMode === "assign" ? t("tableActions.maint.assignTitle") : t("tableActions.maint.editTitle")} · ${editTarget?.deviceName ?? ""}`}
        open={!!editTarget}
        onCancel={() => setEditTarget(null)}
        onOk={() => void handlePlanSave()}
        confirmLoading={saving}
        okText={t("tableActions.common.save")}
        cancelText={t("tableActions.common.cancel")}
        destroyOnHidden
      >
        <Form form={editForm} layout="vertical" size="small">
          {editMode !== "assign" && (
            <Form.Item
              name="maintenanceDate"
              label={t("tableActions.maint.planDate")}
              rules={[{ required: true }]}
            >
              <DatePicker style={{ width: "100%" }} />
            </Form.Item>
          )}
          {editMode === "edit" && (
            <>
              <Form.Item name="type" label={t("tableActions.maint.type")}>
                <Input />
              </Form.Item>
              <Form.Item name="content" label={t("tableActions.maint.content")}>
                <Input.TextArea rows={2} />
              </Form.Item>
              <Form.Item
                name="estimatedCost"
                label={t("tableActions.maint.estimatedCost")}
              >
                <InputNumber min={0} style={{ width: "100%" }} />
              </Form.Item>
            </>
          )}
          {editMode !== "reschedule" && (
            <Form.Item
              name="assignee"
              label={t("tableActions.maint.assignee")}
              rules={[{ required: editMode === "assign" }]}
            >
              <Input />
            </Form.Item>
          )}
        </Form>
      </Modal>
    </div>
  );
}

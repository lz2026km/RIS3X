import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import dayjs from "dayjs";
import type { Dayjs } from "dayjs";
import { t } from "../../i18n/appI18n";
import { Info, User } from "lucide-react";
import type { PatientDoseRecord } from "./types";
import { getAlertBadge } from "./utils";
import { DataTable } from "../../components/common";
import { FilterBar } from "../../components/common/FilterBar";
import {
  Alert,
  Button,
  DatePicker,
  Descriptions,
  Dropdown,
  Form,
  Input,
  InputNumber,
  Modal,
  Space,
  Spin,
  Switch,
  Tag,
  message,
} from "antd";
import type { MenuProps } from "antd";
import {
  rdsrApi,
  type CumulativeDose,
  type DeviceHistoryPointDto,
  type DoseAlert as RdsrDoseAlert,
} from "../../services/api/rdsrApi";
import { followupApi } from "../../services/api/followupApi";
import { exportRowsToCsv } from "../../utils/exportRowsToCsv";

interface DoseTrackingTableProps {
  filteredPatientRecords: PatientDoseRecord[];
  selectedPatient: PatientDoseRecord | null;
  setSelectedPatient: (patient: PatientDoseRecord | null) => void;
}

export default function DoseTrackingTable({
  filteredPatientRecords,
  selectedPatient,
  setSelectedPatient,
}: DoseTrackingTableProps) {
  // [v3.0.6.8-31] t() from appI18n
  // [v3.0.6.16-6] 剂量跟踪表二次筛选: 关键词/时间范围/预警级别/设备类型 (在父级筛选结果之上)
  const [keyword, setKeyword] = useState("");
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [dateRange, setDateRange] = useState<
    [Dayjs | null, Dayjs | null] | null
  >(null);

  const navigate = useNavigate();
  const [cumulativeTarget, setCumulativeTarget] =
    useState<PatientDoseRecord | null>(null);
  const [cumulative, setCumulative] = useState<CumulativeDose | null>(null);
  const [cumulativeLoading, setCumulativeLoading] = useState(false);
  const [cumulativeError, setCumulativeError] = useState("");

  const [alertsTarget, setAlertsTarget] = useState<PatientDoseRecord | null>(
    null,
  );
  const [patientAlerts, setPatientAlerts] = useState<RdsrDoseAlert[]>([]);
  const [alertsLoading, setAlertsLoading] = useState(false);
  const [alertsError, setAlertsError] = useState("");
  const [ackBusyId, setAckBusyId] = useState<string | null>(null);

  const [historyTarget, setHistoryTarget] = useState<PatientDoseRecord | null>(
    null,
  );
  const [deviceHistory, setDeviceHistory] = useState<DeviceHistoryPointDto[]>(
    [],
  );
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");

  const [followTarget, setFollowTarget] = useState<PatientDoseRecord | null>(
    null,
  );
  const [followForm] = Form.useForm();
  const [followSubmitting, setFollowSubmitting] = useState(false);

  const openCumulative = async (r: PatientDoseRecord) => {
    if (!r.patientId) {
      message.warning(t("tableActions.dose.noPatientId"));
      return;
    }
    setCumulativeTarget(r);
    setCumulative(null);
    setCumulativeError("");
    setCumulativeLoading(true);
    try {
      const res = await rdsrApi.getPatientCumulative(r.patientId);
      if (res.success && res.data) setCumulative(res.data);
      else
        setCumulativeError(
          res.error?.message ?? t("tableActions.common.loadFailed"),
        );
    } catch (e) {
      setCumulativeError(
        e instanceof Error ? e.message : t("tableActions.common.loadFailed"),
      );
    } finally {
      setCumulativeLoading(false);
    }
  };

  const openAlerts = async (r: PatientDoseRecord) => {
    setAlertsTarget(r);
    setPatientAlerts([]);
    setAlertsError("");
    setAlertsLoading(true);
    try {
      const res = await rdsrApi.getAlerts("pending");
      if (res.success && Array.isArray(res.data)) {
        const mine = res.data.filter(
          (a) =>
            (a.patientId && a.patientId === r.patientId) ||
            (!a.patientId && a.patientName === r.patientName),
        );
        setPatientAlerts(mine);
        if (mine.length === 0)
          setAlertsError(t("tableActions.dose.noPendingAlert"));
      } else {
        setAlertsError(
          res.error?.message ?? t("tableActions.common.loadFailed"),
        );
      }
    } catch (e) {
      setAlertsError(
        e instanceof Error ? e.message : t("tableActions.common.loadFailed"),
      );
    } finally {
      setAlertsLoading(false);
    }
  };

  const handleAckAlert = async (alert: RdsrDoseAlert) => {
    setAckBusyId(alert.id);
    try {
      const res = await rdsrApi.ackAlert(alert.id);
      if (res.success) {
        message.success(t("tableActions.dose.ackSuccess"));
        setPatientAlerts((prev) =>
          prev.map((a) =>
            a.id === alert.id
              ? { ...a, acknowledged: true, ackedAt: new Date().toISOString() }
              : a,
          ),
        );
      } else {
        message.error(res.error?.message ?? t("tableActions.dose.ackFailed"));
      }
    } catch (e) {
      message.error(
        e instanceof Error ? e.message : t("tableActions.dose.ackFailed"),
      );
    } finally {
      setAckBusyId(null);
    }
  };

  const openDeviceHistory = async (r: PatientDoseRecord) => {
    if (!r.device || r.device === "-") {
      message.warning(t("tableActions.dose.noDevice"));
      return;
    }
    setHistoryTarget(r);
    setDeviceHistory([]);
    setHistoryError("");
    setHistoryLoading(true);
    try {
      const res = await rdsrApi.getDeviceHistory(r.device);
      if (res.success && Array.isArray(res.data)) setDeviceHistory(res.data);
      else
        setHistoryError(
          res.error?.message ?? t("tableActions.common.loadFailed"),
        );
    } catch (e) {
      setHistoryError(
        e instanceof Error ? e.message : t("tableActions.common.loadFailed"),
      );
    } finally {
      setHistoryLoading(false);
    }
  };

  const openFollowUp = (r: PatientDoseRecord) => {
    setFollowTarget(r);
    followForm.setFieldsValue({
      planDate: dayjs(),
      intervalDays: 30,
      note: "",
      reminderEnabled: true,
    });
  };

  const handleFollowSubmit = async () => {
    if (!followTarget) return;
    let values: {
      planDate: Dayjs;
      intervalDays?: number;
      note?: string;
      reminderEnabled?: boolean;
    };
    try {
      values = await followForm.validateFields();
    } catch {
      return;
    }
    setFollowSubmitting(true);
    try {
      const res = await followupApi.create({
        patientId: followTarget.patientId,
        patientName: followTarget.patientName,
        planDate: values.planDate.format("YYYY-MM-DD"),
        intervalDays: values.intervalDays ?? 30,
        note: values.note?.trim() || undefined,
        reminderEnabled: values.reminderEnabled ?? true,
      });
      if (res.success) {
        message.success(t("tableActions.dose.followUpSuccess"));
        setFollowTarget(null);
        followForm.resetFields();
      } else {
        message.error(
          res.error?.message ?? t("tableActions.dose.followUpFailed"),
        );
      }
    } catch (e) {
      message.error(
        e instanceof Error ? e.message : t("tableActions.dose.followUpFailed"),
      );
    } finally {
      setFollowSubmitting(false);
    }
  };

  const handleRowAction = (key: string, r: PatientDoseRecord) => {
    if (key === "detail") setSelectedPatient(r);
    else if (key === "cumulative") void openCumulative(r);
    else if (key === "alerts") void openAlerts(r);
    else if (key === "history") void openDeviceHistory(r);
    else if (key === "critical") {
      if (!r.patientId) {
        message.warning(t("tableActions.dose.noPatientId"));
        return;
      }
      navigate(
        `/critical-value?patientId=${encodeURIComponent(r.patientId)}${r.examId ? `&examId=${encodeURIComponent(r.examId)}` : ""}&search=${encodeURIComponent(r.patientName)}`,
      );
    } else if (key === "followup") openFollowUp(r);
  };

  const rowActionItems = (r: PatientDoseRecord): MenuProps["items"] => [
    { key: "detail", label: t("tableActions.common.detail") },
    { key: "cumulative", label: t("tableActions.dose.cumulative") },
    { key: "alerts", label: t("tableActions.dose.ackAlert") },
    {
      key: "history",
      label: t("tableActions.dose.deviceHistory"),
      disabled: !r.device || r.device === "-",
    },
    { type: "divider" },
    { key: "critical", label: t("tableActions.dose.reportCritical") },
    { key: "followup", label: t("tableActions.dose.followUp") },
  ];

  const visibleRecords = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return filteredPatientRecords.filter((r: PatientDoseRecord) => {
      const matchKw =
        !kw ||
        r.patientName.toLowerCase().includes(kw) ||
        (r.patientId ?? "").toLowerCase().includes(kw) ||
        (r.examItem ?? "").toLowerCase().includes(kw) ||
        (r.device ?? "").toLowerCase().includes(kw);
      const matchModality =
        !filterValues.modality || r.modality === filterValues.modality;
      const matchAlert =
        !filterValues.alertLevel || r.alertLevel === filterValues.alertLevel;
      let matchDate = true;
      if (dateRange && (dateRange[0] || dateRange[1])) {
        const d = dayjs(r.examDate);
        if (!d.isValid()) matchDate = false;
        else {
          if (dateRange[0] && d.isBefore(dateRange[0].startOf("day")))
            matchDate = false;
          if (dateRange[1] && d.isAfter(dateRange[1].endOf("day")))
            matchDate = false;
        }
      }
      return matchKw && matchModality && matchAlert && matchDate;
    });
  }, [filteredPatientRecords, keyword, filterValues, dateRange]);

  const modalityOptions = useMemo(
    () =>
      Array.from(
        new Set(
          filteredPatientRecords.map((r: PatientDoseRecord) => r.modality),
        ),
      )
        .filter(Boolean)
        .map((v) => ({ value: v, label: v })),
    [filteredPatientRecords],
  );

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "1fr 1fr",
        gap: "var(--space-4, 16px)",
      }}
    >
      <div
        style={{
          background: "var(--bg-card)",
          borderRadius: 12,
          border: "1px solid var(--border-color, #e2e8f0)",
        }}
      >
        <div
          style={{
            padding: "16px 20px",
            borderBottom: "1px solid #f1f5f9",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div
            style={{
              fontSize: 12,
              fontWeight: 700,
              color: "var(--color-primary-800)",
            }}
          >
            {t("doseTrack.table.title")}
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "var(--space-1, 4px)",
              fontSize: 12,
              color: "var(--text-muted, #94a3b8)",
            }}
          >
            <Info size={12} />
            <span>{t("doseTrack.table.info")}</span>
          </div>
        </div>
        <FilterBar
          searchPlaceholder={t("doseTrack.searchPlaceholder")}
          searchValue={keyword}
          onSearchChange={setKeyword}
          dateRange={{ value: dateRange, onChange: setDateRange }}
          filters={[
            { key: "modality", label: "设备类型", options: modalityOptions },
            {
              key: "alertLevel",
              label: "预警级别",
              options: [
                { value: "normal", label: "正常" },
                { value: "warning", label: "预警" },
                { value: "critical", label: "严重" },
              ],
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
          summary={`共 ${visibleRecords.length} 条`}
        />
        <div style={{ overflowX: "auto" }}>
          <DataTable
            rowKey="id"
            dataSource={visibleRecords}
            showPagination={false}
            fixedHeader="min(60vh,500px)"
            selectable
            bulkActions={(_keys, rows) => (
              <Button
                size="small"
                onClick={() =>
                  exportRowsToCsv(
                    rows.map((r) => ({
                      patientId: r.patientId,
                      patientName: r.patientName,
                      gender: r.gender,
                      age: r.age,
                      modality: r.modality,
                      examItem: r.examItem,
                      examDate: r.examDate,
                      doseValue: r.doseValue,
                      doseUnit: r.doseUnit,
                      alertLevel: r.alertLevel,
                      device: r.device,
                      examCount: r.examCount,
                      cumulativeDLP: r.cumulativeDLP,
                    })),
                    "dose-patients",
                  )
                }
              >
                {t("tableActions.common.exportSelected", { n: rows.length })}
              </Button>
            )}
            onRow={(r) => ({
              onClick: () => setSelectedPatient(r),
              style: { cursor: "pointer" },
            })}
            columns={[
              {
                title: t("doseTrack.table.patientName"),
                dataIndex: "patientName",
                key: "patientName",
                render: (v: string) => (
                  <span
                    style={{
                      fontWeight: 600,
                      color: "var(--color-primary-800)",
                    }}
                  >
                    {v}
                  </span>
                ),
              },
              {
                title: t("doseTrack.table.gender"),
                dataIndex: "gender",
                key: "gender",
                render: (v: string) => (
                  <span style={{ color: "var(--text-primary, #334155)" }}>
                    {v}
                  </span>
                ),
              },
              {
                title: t("doseTrack.table.age"),
                dataIndex: "age",
                key: "age",
                render: (v: number) => (
                  <span style={{ color: "var(--text-primary, #334155)" }}>
                    {v}
                  </span>
                ),
              },
              {
                title: t("doseTrack.table.modality"),
                dataIndex: "modality",
                key: "modality",
                render: (v: string) => (
                  <span
                    style={{
                      padding: "2px 8px",
                      background: "#eff6ff",
                      color: "var(--color-primary-600)",
                      borderRadius: 4,
                      fontSize: 12,
                      fontWeight: 600,
                    }}
                  >
                    {v}
                  </span>
                ),
              },
              {
                title: t("doseTrack.table.examItem"),
                dataIndex: "examItem",
                key: "examItem",
                render: (v: string) => (
                  <span style={{ color: "var(--text-primary, #334155)" }}>
                    {v}
                  </span>
                ),
              },
              {
                title: t("doseTrack.table.examDate"),
                dataIndex: "examDate",
                key: "examDate",
                render: (v: string) => (
                  <span style={{ color: "var(--text-muted, #64748b)" }}>
                    {v}
                  </span>
                ),
              },
              {
                title: t("doseTrack.table.doseValue"),
                key: "doseValue",
                render: (_: unknown, r: PatientDoseRecord) => (
                  <span
                    style={{
                      fontWeight: 700,
                      color:
                        r.alertLevel === "critical"
                          ? "var(--color-error-600)"
                          : r.alertLevel === "warning"
                            ? "var(--color-warning-600)"
                            : "var(--color-primary-800)",
                    }}
                  >
                    {r.doseValue}{" "}
                    <span style={{ fontSize: 12, fontWeight: 400 }}>
                      {r.doseUnit}
                    </span>
                  </span>
                ),
              },
              {
                title: t("doseTrack.table.alertLevel"),
                dataIndex: "alertLevel",
                key: "alertLevel",
                render: (v: PatientDoseRecord["alertLevel"]) => {
                  const badge = getAlertBadge(v);
                  return (
                    <span
                      style={{
                        padding: "2px 8px",
                        background: badge.bg,
                        color: badge.color,
                        borderRadius: 4,
                        fontSize: 12,
                        fontWeight: 700,
                      }}
                    >
                      {badge.label}级
                    </span>
                  );
                },
              },
              {
                title: t("doseTrack.table.actions"),
                key: "actions",
                render: (_: unknown, r: PatientDoseRecord) => (
                  <Dropdown
                    trigger={["click"]}
                    menu={{
                      items: rowActionItems(r),
                      onClick: ({ key, domEvent }) => {
                        domEvent.stopPropagation();
                        handleRowAction(key, r);
                      },
                    }}
                  >
                    <Button size="small" onClick={(e) => e.stopPropagation()}>
                      {t("tableActions.common.actions")}
                    </Button>
                  </Dropdown>
                ),
              },
            ]}
          />
        </div>
      </div>

      <div>
        {selectedPatient ? (
          <PatientDetailCard patient={selectedPatient} />
        ) : (
          <div
            style={{
              background: "var(--bg-card)",
              borderRadius: 12,
              border: "1px solid var(--border-color, #e2e8f0)",
              padding: "var(--space-10, 40px)",
              textAlign: "center",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: "var(--space-3, 12px)",
            }}
          >
            <User size={48} color="#e2e8f0" />
            <div style={{ fontSize: 14, color: "var(--text-muted, #94a3b8)" }}>
              {t("doseTrack.table.noSelection")}
            </div>
          </div>
        )}
      </div>

      <Modal
        open={!!cumulativeTarget}
        title={`${t("tableActions.dose.cumulativeTitle")} · ${cumulativeTarget?.patientName ?? ""}`}
        onCancel={() => setCumulativeTarget(null)}
        footer={
          <Button onClick={() => setCumulativeTarget(null)}>
            {t("tableActions.common.close")}
          </Button>
        }
        width={760}
      >
        {cumulativeLoading ? (
          <div style={{ textAlign: "center", padding: "var(--space-6, 24px)" }}>
            <Spin />
          </div>
        ) : cumulativeError ? (
          <Alert type="error" showIcon message={cumulativeError} />
        ) : cumulative ? (
          <>
            <Descriptions size="small" bordered column={2}>
              <Descriptions.Item label={t("tableActions.dose.patientId")}>
                {cumulative.patientId}
              </Descriptions.Item>
              <Descriptions.Item label={t("tableActions.dose.patientName")}>
                {cumulative.patientName}
              </Descriptions.Item>
              <Descriptions.Item label={t("tableActions.dose.totalExams")}>
                {cumulative.totalExams}
              </Descriptions.Item>
              <Descriptions.Item label={t("tableActions.dose.oneYear")}>
                {cumulative.totalDlp1y} mGy·cm
              </Descriptions.Item>
              <Descriptions.Item label={t("tableActions.dose.thirtyDay")}>
                {cumulative.totalDlp30d} mGy·cm
              </Descriptions.Item>
              <Descriptions.Item label={t("tableActions.dose.oneYearCtdi")}>
                {cumulative.totalCtdiVol1y} mGy
              </Descriptions.Item>
              <Descriptions.Item label={t("tableActions.dose.annualLimit")}>
                {cumulative.annualLimit} mGy·cm
              </Descriptions.Item>
              <Descriptions.Item label={t("tableActions.dose.percent1y")}>
                {cumulative.percentOfLimit1y}%
              </Descriptions.Item>
              <Descriptions.Item label={t("tableActions.dose.percent30d")}>
                {cumulative.percentOfLimit30d}%
              </Descriptions.Item>
            </Descriptions>
            {(cumulative.monthlyTrend?.length ?? 0) > 0 && (
              <div style={{ marginTop: "var(--space-4, 16px)" }}>
                <div
                  style={{
                    fontWeight: 600,
                    marginBottom: "var(--space-2, 8px)",
                  }}
                >
                  {t("tableActions.dose.monthlyTrend")}
                </div>
                <Space wrap size={[8, 8]}>
                  {cumulative.monthlyTrend.map((p) => (
                    <Tag key={p.month}>
                      {p.month}: {p.totalDlp} mGy·cm
                    </Tag>
                  ))}
                </Space>
              </div>
            )}
            {(cumulative.exams?.length ?? 0) > 0 && (
              <div style={{ marginTop: "var(--space-4, 16px)" }}>
                <div
                  style={{
                    fontWeight: 600,
                    marginBottom: "var(--space-2, 8px)",
                  }}
                >
                  {t("tableActions.dose.examList")}
                </div>
                <DataTable
                  rowKey="id"
                  dataSource={cumulative.exams}
                  hideToolbar
                  pagination={{ pageSize: 5, showSizeChanger: false }}
                  columns={[
                    {
                      title: t("tableActions.dose.examDate"),
                      dataIndex: "examDate",
                      key: "examDate",
                      width: 120,
                    },
                    {
                      title: t("tableActions.dose.modality"),
                      dataIndex: "modality",
                      key: "modality",
                      width: 80,
                    },
                    {
                      title: t("tableActions.dose.bodyPart"),
                      dataIndex: "bodyPart",
                      key: "bodyPart",
                    },
                    {
                      title: "CTDIvol",
                      dataIndex: "ctdivol",
                      key: "ctdivol",
                      width: 90,
                    },
                    {
                      title: "DLP",
                      dataIndex: "dlp",
                      key: "dlp",
                      width: 90,
                    },
                  ]}
                />
              </div>
            )}
          </>
        ) : null}
      </Modal>

      <Modal
        open={!!alertsTarget}
        title={`${t("tableActions.dose.ackTitle")} · ${alertsTarget?.patientName ?? ""}`}
        onCancel={() => setAlertsTarget(null)}
        footer={
          <Button onClick={() => setAlertsTarget(null)}>
            {t("tableActions.common.close")}
          </Button>
        }
        width={720}
      >
        {alertsLoading ? (
          <div style={{ textAlign: "center", padding: "var(--space-6, 24px)" }}>
            <Spin />
          </div>
        ) : (
          <>
            {alertsError && (
              <Alert
                type={patientAlerts.length === 0 ? "info" : "error"}
                showIcon
                message={alertsError}
                style={{ marginBottom: "var(--space-3, 12px)" }}
              />
            )}
            <Space orientation="vertical" size={8} style={{ width: "100%" }}>
              {patientAlerts.map((a) => (
                <div
                  key={a.id}
                  style={{
                    border: "1px solid var(--border-color)",
                    borderRadius: 8,
                    padding: "var(--space-3, 12px)",
                  }}
                >
                  <Space wrap size={[8, 4]}>
                    <Tag color={a.level === "critical" ? "red" : "orange"}>
                      {a.level}
                    </Tag>
                    <span>{a.bodyPart}</span>
                    <span>CTDIvol {a.ctdivol}</span>
                    <span>DLP {a.dlp}</span>
                    <span>{a.date}</span>
                    {a.acknowledged ? (
                      <Tag color="green">{t("tableActions.dose.acked")}</Tag>
                    ) : (
                      <Button
                        size="small"
                        type="primary"
                        loading={ackBusyId === a.id}
                        onClick={() => void handleAckAlert(a)}
                      >
                        {t("tableActions.dose.ackAlert")}
                      </Button>
                    )}
                  </Space>
                </div>
              ))}
            </Space>
          </>
        )}
      </Modal>

      <Modal
        open={!!historyTarget}
        title={`${t("tableActions.dose.deviceHistoryTitle")} · ${historyTarget?.device ?? ""}`}
        onCancel={() => setHistoryTarget(null)}
        footer={
          <Button onClick={() => setHistoryTarget(null)}>
            {t("tableActions.common.close")}
          </Button>
        }
        width={720}
      >
        {historyLoading ? (
          <div style={{ textAlign: "center", padding: "var(--space-6, 24px)" }}>
            <Spin />
          </div>
        ) : historyError ? (
          <Alert type="error" showIcon message={historyError} />
        ) : deviceHistory.length === 0 ? (
          <Alert
            type="info"
            showIcon
            message={t("tableActions.dose.historyEmpty")}
          />
        ) : (
          <DataTable
            rowKey="date"
            dataSource={deviceHistory}
            hideToolbar
            pagination={false}
            columns={[
              {
                title: t("tableActions.dose.examDate"),
                dataIndex: "date",
                key: "date",
                width: 120,
              },
              { title: "DLP", dataIndex: "DLP", key: "DLP", width: 100 },
              {
                title: "CTDIvol",
                dataIndex: "CTDIvol",
                key: "CTDIvol",
                width: 100,
              },
              { title: "DAP", dataIndex: "DAP", key: "DAP", width: 100 },
              {
                title: t("tableActions.dose.examCount"),
                dataIndex: "examCount",
                key: "examCount",
                width: 100,
              },
            ]}
          />
        )}
      </Modal>

      <Modal
        open={!!followTarget}
        title={`${t("tableActions.dose.followUpTitle")} · ${followTarget?.patientName ?? ""}`}
        onCancel={() => setFollowTarget(null)}
        onOk={() => void handleFollowSubmit()}
        confirmLoading={followSubmitting}
        okText={t("tableActions.dose.followUpSubmit")}
        cancelText={t("tableActions.common.cancel")}
        destroyOnHidden
      >
        <Form form={followForm} layout="vertical">
          <Form.Item
            name="planDate"
            label={t("tableActions.dose.followUpDate")}
            rules={[{ required: true }]}
          >
            <DatePicker style={{ width: "100%" }} />
          </Form.Item>
          <Form.Item
            name="intervalDays"
            label={t("tableActions.dose.followUpInterval")}
          >
            <InputNumber min={1} max={3650} style={{ width: "100%" }} />
          </Form.Item>
          <Form.Item name="note" label={t("tableActions.dose.followUpNote")}>
            <Input.TextArea rows={3} />
          </Form.Item>
          <Form.Item
            name="reminderEnabled"
            label={t("tableActions.dose.followUpReminder")}
            valuePropName="checked"
          >
            <Switch />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}

function PatientDetailCard({ patient }: { patient: PatientDoseRecord }) {
  const badge = getAlertBadge(patient.alertLevel);
  const doseRatio = patient.doseValue / patient.threshold;

  return (
    <div
      style={{
        background: "var(--bg-card)",
        borderRadius: 12,
        border: `1px solid ${badge.border}`,
        overflow: "hidden",
      }}
    >
      <div
        style={{
          padding: "14px 16px",
          background: badge.bg,
          borderBottom: `1px solid ${badge.border}`,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: 8,
              background: "var(--bg-card)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <User size={18} color={badge.color} />
          </div>
          <div>
            <div
              style={{
                fontSize: 14,
                fontWeight: 700,
                color: "var(--color-primary-800)",
              }}
            >
              {patient.patientName}
            </div>
            <div style={{ fontSize: 12, color: "var(--text-muted, #64748b)" }}>
              {patient.gender} · {patient.age}?· ID: {patient.patientId}
            </div>
          </div>
        </div>
        <span
          style={{
            padding: "4px 10px",
            background: badge.bg,
            color: badge.color,
            border: `1px solid ${badge.border}`,
            borderRadius: 6,
            fontSize: 12,
            fontWeight: 700,
          }}
        >
          {badge.label}级预?{" "}
        </span>
      </div>
      <div style={{ padding: "var(--space-4, 16px)" }}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "var(--space-3, 12px)",
            marginBottom: "var(--space-4, 16px)",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "var(--space-2, 8px)",
            }}
          >
            <span style={{ fontSize: 12, color: "var(--text-muted, #64748b)" }}>
              设备:
            </span>
            <span
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: "var(--color-primary-800)",
              }}
            >
              {patient.device}
            </span>
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "var(--space-2, 8px)",
            }}
          >
            <span style={{ fontSize: 12, color: "var(--text-muted, #64748b)" }}>
              日期:
            </span>
            <span
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: "var(--color-primary-800)",
              }}
            >
              {patient.examDate}
            </span>
          </div>
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr 1fr",
            gap: 10,
            marginBottom: "var(--space-4, 16px)",
          }}
        >
          <div
            style={{
              background: "var(--bg-primary)",
              borderRadius: 8,
              padding: "var(--space-3, 12px)",
              textAlign: "center",
            }}
          >
            <div
              style={{
                fontSize: 12,
                color: "var(--text-muted, #64748b)",
                marginBottom: "var(--space-1, 4px)",
              }}
            >
              本次剂量
            </div>
            <div style={{ fontSize: 18, fontWeight: 800, color: badge.color }}>
              {patient.doseValue}
            </div>
            <div style={{ fontSize: 12, color: "var(--text-muted, #94a3b8)" }}>
              {patient.doseUnit}
            </div>
          </div>
          <div
            style={{
              background: "var(--bg-primary)",
              borderRadius: 8,
              padding: "var(--space-3, 12px)",
              textAlign: "center",
            }}
          >
            <div
              style={{
                fontSize: 12,
                color: "var(--text-muted, #64748b)",
                marginBottom: "var(--space-1, 4px)",
              }}
            >
              法规阈值
            </div>
            <div
              style={{
                fontSize: 18,
                fontWeight: 800,
                color: "var(--color-primary-800)",
              }}
            >
              {patient.threshold}
            </div>
            <div style={{ fontSize: 12, color: "var(--text-muted, #94a3b8)" }}>
              {patient.doseUnit}
            </div>
          </div>
          <div
            style={{
              background: "var(--bg-primary)",
              borderRadius: 8,
              padding: "var(--space-3, 12px)",
              textAlign: "center",
            }}
          >
            <div
              style={{
                fontSize: 12,
                color: "var(--text-muted, #64748b)",
                marginBottom: "var(--space-1, 4px)",
              }}
            >
              占比
            </div>
            <div
              style={{
                fontSize: 18,
                fontWeight: 800,
                color:
                  doseRatio > 1
                    ? "var(--color-error-600)"
                    : "var(--color-success-600)",
              }}
            >
              {Math.round(doseRatio * 100)}%
            </div>
            <div style={{ fontSize: 12, color: "var(--text-muted, #94a3b8)" }}>
              阈值比
            </div>
          </div>
        </div>
        <div style={{ marginBottom: "var(--space-4, 16px)" }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              marginBottom: 6,
            }}
          >
            <span style={{ fontSize: 12, color: "var(--text-muted, #64748b)" }}>
              剂量安全指标
            </span>
            <span
              style={{
                fontSize: 12,
                color:
                  doseRatio > 1
                    ? "var(--color-error-600)"
                    : "var(--color-success-600)",
                fontWeight: 600,
              }}
            >
              {doseRatio > 1 ? "超出" : "在控"}
              {Math.round(Math.abs(doseRatio - 1) * 100)}%
            </span>
          </div>
          <div
            style={{
              height: 8,
              background: "#e2e8f0",
              borderRadius: 4,
              overflow: "hidden",
            }}
          >
            <div
              style={{
                height: "100%",
                width: `${Math.min(doseRatio * 100, 100)}%`,
                background:
                  doseRatio > 1
                    ? "var(--color-error-600)"
                    : doseRatio > 0.8
                      ? "var(--color-warning-600)"
                      : "var(--color-success-600)",
                borderRadius: 4,
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

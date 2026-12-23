import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import dayjs, { type Dayjs } from "dayjs";
import {
  Alert,
  Button,
  Card,
  Col,
  DatePicker,
  Descriptions,
  Drawer,
  Form,
  Input,
  InputNumber,
  Modal,
  Row,
  Select,
  Space,
  Spin,
  Switch,
  Tag,
  message,
} from "antd";
import type { TableColumnsType } from "antd";
import {
  CalendarClock,
  Eye,
  FileText,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  XCircle,
} from "lucide-react";
import {
  DataTable,
  PageContainer,
  StatCard,
  StatCardGrid,
} from "../../components/common";
import { usePagination } from "../../hooks/usePagination";
import { listItems } from "../../services/api/client";
import {
  examOrderApi,
  type CreateExamOrderInput,
  type ExamOrderDto,
  type ScheduleExamOrderInput,
  type UpdateExamOrderInput,
} from "../../services/api/examOrderApi";
import { patientApi } from "../../services/api/patientApi";
import { deviceApi, type DeviceDto } from "../../services/api/deviceApi";
import { t } from "../../i18n/appI18n";
import {
  printHtml,
  printKeyValueHtml,
  escapeHtml,
} from "../../utils/printDocument";

const MODALITY_OPTIONS = [
  "CT",
  "MR",
  "DR",
  "US",
  "DSA",
  "MG",
  "XA",
  "RF",
  "NM",
  "PET-CT",
].map((m) => ({ value: m, label: m }));

const STATUS_OPTIONS = ["PENDING", "SCHEDULED", "REGISTERED", "CANCELLED"].map(
  (s) => ({ value: s, label: t(`examOrder.status.${s}`) }),
);

const PRIORITY_OPTIONS = ["ROUTINE", "URGENT", "STAT"].map((p) => ({
  value: p,
  label: t(`examOrder.priority.${p}`),
}));

const LATERALITY_OPTIONS = ["NONE", "LEFT", "RIGHT", "BILATERAL", "NA"].map(
  (v) => ({ value: v, label: t(`examOrder.laterality.${v}`) }),
);

const STATUS_COLOR: Record<string, string> = {
  PENDING: "orange",
  SCHEDULED: "blue",
  REGISTERED: "green",
  CANCELLED: "default",
};

const PRIORITY_COLOR: Record<string, string> = {
  ROUTINE: "default",
  URGENT: "gold",
  STAT: "red",
};

const fmtTime = (v?: string | null) =>
  v ? dayjs(v).format("YYYY-MM-DD HH:mm") : "-";

const statusTag = (status: string) => (
  <Tag color={STATUS_COLOR[status] ?? "default"}>
    {t(`examOrder.status.${status}`)}
  </Tag>
);

const priorityTag = (priority: string) => (
  <Tag color={PRIORITY_COLOR[priority] ?? "default"}>
    {t(`examOrder.priority.${priority}`)}
  </Tag>
);

function buildOrderPrintRows(order: ExamOrderDto): Array<[string, string]> {
  return [
    [
      t("examOrder.colPatient"),
      `${order.patientName ?? order.patient?.name ?? ""} (${order.patientId})`,
    ],
    [t("examOrder.gender"), order.patient?.gender ?? "-"],
    [
      t("examOrder.birthDate"),
      order.patient?.birthDate
        ? dayjs(order.patient.birthDate).format("YYYY-MM-DD")
        : "-",
    ],
    [t("examOrder.phone"), order.patient?.phone ?? "-"],
    [t("examOrder.idCard"), order.patient?.idCard ?? "-"],
    [
      t("examOrder.accession"),
      order.accessionNumber ?? t("examOrder.notScheduled"),
    ],
    [t("examOrder.modality"), order.modality],
    [t("examOrder.bodyPart"), order.bodyPart],
    [
      t("examOrder.laterality"),
      order.laterality ? t(`examOrder.laterality.${order.laterality}`) : "-",
    ],
    [t("examOrder.priority"), t(`examOrder.priority.${order.priority}`)],
    [
      t("examOrder.contrast"),
      order.isContrast ? t("examOrder.contrastYes") : t("examOrder.contrastNo"),
    ],
    [t("examOrder.indication"), order.clinicalIndication],
    [t("examOrder.referringDept"), order.referringDept],
    [t("examOrder.referringDoctor"), order.referringDoctor],
    [t("examOrder.colStatus"), t(`examOrder.status.${order.status}`)],
    [t("examOrder.createdAt"), fmtTime(order.createdAt)],
  ];
}

function PrintSheet({ order }: { order: ExamOrderDto }) {
  const rows = buildOrderPrintRows(order);
  return (
    <div style={{ background: "white", color: "black" }}>
      <div
        style={{
          textAlign: "center",
          fontWeight: 700,
          fontSize: 20,
          marginBottom: "var(--space-3, 12px)",
        }}
      >
        {t("examOrder.printHeading")}
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          marginBottom: "var(--space-3, 12px)",
          fontSize: 12,
        }}
      >
        <span>#{order.id}</span>
        <span>
          {t("examOrder.printedAt")}: {dayjs().format("YYYY-MM-DD HH:mm")}
        </span>
      </div>
      {rows.map(([label, value]) => (
        <div
          key={label}
          style={{
            display: "flex",
            borderBottom: "1px solid var(--border-color)",
            padding: "var(--space-2, 8px) 0",
            fontSize: 14,
          }}
        >
          <div style={{ width: 160, color: "var(--text-secondary)" }}>
            {label}
          </div>
          <div style={{ flex: 1 }}>{value || "-"}</div>
        </div>
      ))}
      <div
        style={{
          marginTop: "var(--space-6, 24px)",
          display: "flex",
          justifyContent: "space-between",
          fontSize: 14,
        }}
      >
        <span>{t("examOrder.printDoctorSign")}: ______________</span>
        <span>{t("examOrder.printPatientSign")}: ______________</span>
      </div>
    </div>
  );
}

export default function ExamOrdersPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [orders, setOrders] = useState<ExamOrderDto[]>([]);
  const [serverTotal, setServerTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusFilter, setStatusFilter] = useState<string | undefined>();
  const [modalityFilter, setModalityFilter] = useState<string | undefined>();
  const [keywordInput, setKeywordInput] = useState("");
  const [keyword, setKeyword] = useState("");
  const [dateRange, setDateRange] = useState<[Dayjs, Dayjs] | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ExamOrderDto | null>(null);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm();

  const [patientOptions, setPatientOptions] = useState<
    { value: string; label: string }[]
  >([]);
  const [patientSearching, setPatientSearching] = useState(false);
  const patientTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [detailOpen, setDetailOpen] = useState(false);
  const [detail, setDetail] = useState<ExamOrderDto | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleOrder, setScheduleOrder] = useState<ExamOrderDto | null>(null);
  const [scheduling, setScheduling] = useState(false);
  const [scheduleForm] = Form.useForm();
  const [devices, setDevices] = useState<DeviceDto[]>([]);
  const [deviceLoading, setDeviceLoading] = useState(false);

  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelOrder, setCancelOrder] = useState<ExamOrderDto | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelling, setCancelling] = useState(false);

  const [printOrder, setPrintOrder] = useState<ExamOrderDto | null>(null);

  const handlePrintOrder = useCallback(() => {
    if (!printOrder) return;
    const body = [
      `<div class="print-title">${escapeHtml(t("examOrder.printHeading"))}</div>`,
      `<div class="print-sub">#${escapeHtml(printOrder.id)} · ${escapeHtml(t("examOrder.printedAt"))}: ${escapeHtml(dayjs().format("YYYY-MM-DD HH:mm"))}</div>`,
      printKeyValueHtml(buildOrderPrintRows(printOrder)),
      `<div class="print-sign"><span>${escapeHtml(t("examOrder.printDoctorSign"))}: ______________</span><span>${escapeHtml(t("examOrder.printPatientSign"))}: ______________</span></div>`,
    ].join("");
    if (!printHtml(t("examOrder.printTitle"), body)) {
      message.error(t("printExport.printFailed"));
    }
  }, [printOrder]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await examOrderApi.list({
        take: 500,
        status: statusFilter,
        modality: modalityFilter,
      });
      if (!res.success) {
        setOrders([]);
        setServerTotal(0);
        setError(res.error?.message ?? t("examOrder.loadFailed"));
        return;
      }
      setOrders(res.data?.items ?? []);
      setServerTotal(res.data?.total ?? 0);
    } catch (e) {
      setOrders([]);
      setServerTotal(0);
      setError((e as Error)?.message ?? t("examOrder.loadFailed"));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, modalityFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    return orders.filter((o) => {
      if (dateRange) {
        const at = dayjs(o.createdAt);
        if (at.isBefore(dateRange[0], "day") || at.isAfter(dateRange[1], "day"))
          return false;
      }
      if (!keyword) return true;
      const kw = keyword.toLowerCase();
      return [
        o.patientName,
        o.patientId,
        o.accessionNumber,
        o.modality,
        o.bodyPart,
        o.clinicalIndication,
        o.referringDept,
        o.referringDoctor,
        o.id,
      ].some((v) =>
        String(v ?? "")
          .toLowerCase()
          .includes(kw),
      );
    });
  }, [orders, dateRange, keyword]);

  const { pageData, pagination } = usePagination(filtered, 10);

  const stats = useMemo(
    () => ({
      total: filtered.length,
      pending: filtered.filter((o) => o.status === "PENDING").length,
      scheduled: filtered.filter((o) => o.status === "SCHEDULED").length,
      cancelled: filtered.filter((o) => o.status === "CANCELLED").length,
      contrast: filtered.filter((o) => o.isContrast).length,
    }),
    [filtered],
  );

  const searchPatients = useCallback((kw: string) => {
    if (patientTimer.current) clearTimeout(patientTimer.current);
    patientTimer.current = setTimeout(() => {
      void (async () => {
        setPatientSearching(true);
        try {
          const res = await patientApi.list({
            search: kw || undefined,
            pageSize: 20,
          });
          const items = listItems<{ id: string; name: string }>(res);
          setPatientOptions(
            items.map((p) => ({ value: p.id, label: `${p.name} (${p.id})` })),
          );
        } catch {
          setPatientOptions([]);
        } finally {
          setPatientSearching(false);
        }
      })();
    }, 300);
  }, []);

  useEffect(
    () => () => {
      if (patientTimer.current) clearTimeout(patientTimer.current);
    },
    [],
  );

  const openCreate = useCallback(() => {
    setEditing(null);
    form.resetFields();
    form.setFieldsValue({
      modality: "CT",
      priority: "ROUTINE",
      laterality: "NONE",
      isContrast: false,
    });
    setFormOpen(true);
    searchPatients("");
  }, [form, searchPatients]);

  useEffect(() => {
    if (searchParams.get("create") !== "1") return;
    openCreate();
    const next = new URLSearchParams(searchParams);
    next.delete("create");
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams, openCreate]);

  const openEdit = (r: ExamOrderDto) => {
    setEditing(r);
    form.resetFields();
    form.setFieldsValue({
      modality: r.modality,
      bodyPart: r.bodyPart,
      laterality: r.laterality ?? "NONE",
      priority: r.priority,
      isContrast: r.isContrast,
      clinicalIndication: r.clinicalIndication,
      referringDept: r.referringDept,
      referringDoctor: r.referringDoctor,
    });
    setFormOpen(true);
  };

  const handleSave = async () => {
    const values = await form.validateFields().catch(() => null);
    if (!values) return;
    setSaving(true);
    try {
      const res = editing
        ? await examOrderApi.update(editing.id, values as UpdateExamOrderInput)
        : await examOrderApi.create(values as CreateExamOrderInput);
      if (!res.success) {
        message.error(res.error?.message ?? t("examOrder.saveFailed"));
        return;
      }
      message.success(
        editing ? t("examOrder.updateSuccess") : t("examOrder.createSuccess"),
      );
      setFormOpen(false);
      await load();
    } catch (e) {
      message.error((e as Error)?.message ?? t("examOrder.saveFailed"));
    } finally {
      setSaving(false);
    }
  };

  const openDetail = async (r: ExamOrderDto) => {
    setDetail(r);
    setDetailOpen(true);
    setDetailLoading(true);
    try {
      const res = await examOrderApi.get(r.id);
      if (res.success && res.data) setDetail(res.data);
      else message.error(res.error?.message ?? t("examOrder.detailLoadFailed"));
    } catch (e) {
      message.error((e as Error)?.message ?? t("examOrder.detailLoadFailed"));
    } finally {
      setDetailLoading(false);
    }
  };

  const openSchedule = async (r: ExamOrderDto) => {
    setScheduleOrder(r);
    scheduleForm.resetFields();
    scheduleForm.setFieldsValue({
      startAt: dayjs().add(1, "hour").minute(0).second(0),
      durationMin: 30,
    });
    setScheduleOpen(true);
    setDeviceLoading(true);
    try {
      const res = await deviceApi.list({ take: 100 });
      if (res.success && Array.isArray(res.data)) setDevices(res.data);
      else {
        setDevices([]);
        message.error(res.error?.message ?? t("examOrder.deviceLoadFailed"));
      }
    } catch (e) {
      setDevices([]);
      message.error((e as Error)?.message ?? t("examOrder.deviceLoadFailed"));
    } finally {
      setDeviceLoading(false);
    }
  };

  const handleSchedule = async () => {
    if (!scheduleOrder) return;
    const values = await scheduleForm.validateFields().catch(() => null);
    if (!values) return;
    setScheduling(true);
    try {
      const device = devices.find((d) => d.id === values.deviceId);
      const payload: ScheduleExamOrderInput = {
        deviceId: values.deviceId,
        deviceName: device?.name,
        roomId: device?.roomId,
        startAt: (values.startAt as Dayjs).toISOString(),
        durationMin: values.durationMin,
        technicianId: values.technicianId || undefined,
      };
      const res = await examOrderApi.schedule(scheduleOrder.id, payload);
      if (!res.success) {
        message.error(res.error?.message ?? t("examOrder.scheduleFailed"));
        return;
      }
      message.success(
        t("examOrder.scheduleSuccess", {
          accession: res.data?.accessionNumber ?? "-",
        }),
      );
      setScheduleOpen(false);
      await load();
    } catch (e) {
      message.error((e as Error)?.message ?? t("examOrder.scheduleFailed"));
    } finally {
      setScheduling(false);
    }
  };

  const openCancel = (r: ExamOrderDto) => {
    setCancelOrder(r);
    setCancelReason("");
    setCancelOpen(true);
  };

  const handleCancel = async () => {
    if (!cancelOrder) return;
    setCancelling(true);
    try {
      const res = await examOrderApi.cancel(
        cancelOrder.id,
        cancelReason.trim() || undefined,
      );
      if (!res.success) {
        message.error(res.error?.message ?? t("examOrder.cancelFailed"));
        return;
      }
      message.success(t("examOrder.cancelSuccess"));
      setCancelOpen(false);
      await load();
    } catch (e) {
      message.error((e as Error)?.message ?? t("examOrder.cancelFailed"));
    } finally {
      setCancelling(false);
    }
  };

  const columns: TableColumnsType<ExamOrderDto> = [
    {
      title: t("examOrder.colPatient"),
      key: "patient",
      width: 150,
      render: (_: unknown, r: ExamOrderDto) => (
        <Space direction="vertical" size={0}>
          <span>{r.patientName || r.patient?.name || "-"}</span>
          <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
            {r.patientId}
          </span>
        </Space>
      ),
    },
    {
      title: t("examOrder.colAccession"),
      dataIndex: "accessionNumber",
      key: "accessionNumber",
      width: 130,
      render: (v?: string | null) => v || "-",
    },
    {
      title: t("examOrder.colExam"),
      key: "exam",
      width: 170,
      render: (_: unknown, r: ExamOrderDto) => (
        <Space size={4} wrap>
          <Tag color="blue">{r.modality}</Tag>
          <span>{r.bodyPart}</span>
          {r.laterality && r.laterality !== "NONE" && (
            <Tag>{t(`examOrder.laterality.${r.laterality}`)}</Tag>
          )}
        </Space>
      ),
    },
    {
      title: t("examOrder.colPriority"),
      dataIndex: "priority",
      key: "priority",
      width: 80,
      render: (v: string) => priorityTag(v),
    },
    {
      title: t("examOrder.colContrast"),
      dataIndex: "isContrast",
      key: "isContrast",
      width: 80,
      render: (v: boolean) =>
        v ? (
          <Tag color="magenta">{t("examOrder.contrastYes")}</Tag>
        ) : (
          <Tag>{t("examOrder.contrastNo")}</Tag>
        ),
    },
    {
      title: t("examOrder.colStatus"),
      dataIndex: "status",
      key: "status",
      width: 90,
      render: (v: string) => statusTag(v),
    },
    {
      title: t("examOrder.colReferring"),
      key: "referring",
      width: 160,
      render: (_: unknown, r: ExamOrderDto) => (
        <Space direction="vertical" size={0}>
          <span>{r.referringDept}</span>
          <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
            {r.referringDoctor}
          </span>
        </Space>
      ),
    },
    {
      title: t("examOrder.colCreatedAt"),
      dataIndex: "createdAt",
      key: "createdAt",
      width: 140,
      render: (v: string) => fmtTime(v),
    },
    {
      title: t("examOrder.colActions"),
      key: "actions",
      width: 290,
      render: (_: unknown, r: ExamOrderDto) => (
        <Space size={4} wrap>
          <Button
            size="small"
            icon={<Eye size={12} />}
            loading={detailLoading && detail?.id === r.id}
            onClick={() => void openDetail(r)}
          >
            {t("examOrder.view")}
          </Button>
          {r.status !== "CANCELLED" && (
            <Button
              size="small"
              icon={<Pencil size={12} />}
              onClick={() => openEdit(r)}
            >
              {t("examOrder.edit")}
            </Button>
          )}
          {r.status === "PENDING" && (
            <Button
              size="small"
              type="primary"
              ghost
              icon={<CalendarClock size={12} />}
              loading={deviceLoading && scheduleOrder?.id === r.id}
              onClick={() => void openSchedule(r)}
            >
              {t("examOrder.schedule")}
            </Button>
          )}
          {(r.status === "PENDING" || r.status === "SCHEDULED") && (
            <Button
              size="small"
              danger
              icon={<XCircle size={12} />}
              onClick={() => openCancel(r)}
            >
              {t("examOrder.cancel")}
            </Button>
          )}
          <Button
            size="small"
            icon={<Printer size={12} />}
            onClick={() => setPrintOrder(r)}
          >
            {t("examOrder.print")}
          </Button>
        </Space>
      ),
    },
  ];

  const detailRows = detail
    ? ([
        [t("examOrder.accession"), detail.accessionNumber ?? "-"],
        [t("examOrder.modality"), detail.modality],
        [t("examOrder.bodyPart"), detail.bodyPart],
        [
          t("examOrder.laterality"),
          detail.laterality
            ? t(`examOrder.laterality.${detail.laterality}`)
            : "-",
        ],
        [
          t("examOrder.contrast"),
          detail.isContrast
            ? t("examOrder.contrastYes")
            : t("examOrder.contrastNo"),
        ],
        [t("examOrder.indication"), detail.clinicalIndication],
        [t("examOrder.referringDept"), detail.referringDept],
        [t("examOrder.referringDoctor"), detail.referringDoctor],
        [t("examOrder.createdBy"), detail.createdBy],
      ] as Array<[string, string]>)
    : [];

  return (
    <PageContainer padding={24}>
      <Space style={{ marginBottom: "var(--space-4, 16px)" }} align="center">
        <FileText size={20} color="var(--color-primary-600)" />
        <span style={{ fontSize: 18, fontWeight: 600 }}>
          {t("examOrder.title")}
        </span>
        <Tag color="blue">{t("examOrder.workflowTag")}</Tag>
      </Space>

      {error && (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: "var(--space-4, 16px)" }}
          message={error}
          action={
            <Button size="small" loading={loading} onClick={() => void load()}>
              <RefreshCw size={14} /> {t("examOrder.refresh")}
            </Button>
          }
        />
      )}

      <StatCardGrid
        minWidth={180}
        gap={16}
        style={{ marginBottom: "var(--space-4, 16px)" }}
      >
        <StatCard title={t("examOrder.statTotal")} value={stats.total} />
        <StatCard
          title={t("examOrder.statPending")}
          value={stats.pending}
          color="warning"
        />
        <StatCard
          title={t("examOrder.statScheduled")}
          value={stats.scheduled}
          color="primary"
        />
        <StatCard
          title={t("examOrder.statCancelled")}
          value={stats.cancelled}
          color="error"
        />
        <StatCard
          title={t("examOrder.statContrast")}
          value={stats.contrast}
          color="info"
        />
      </StatCardGrid>

      <Card size="small" style={{ marginBottom: "var(--space-4, 16px)" }}>
        <Space wrap>
          <Select
            aria-label={t("examOrder.filterStatus")}
            allowClear
            placeholder={t("examOrder.filterStatus")}
            style={{ width: 140 }}
            value={statusFilter}
            onChange={setStatusFilter}
            options={STATUS_OPTIONS}
          />
          <Select
            aria-label={t("examOrder.filterModality")}
            allowClear
            placeholder={t("examOrder.filterModality")}
            style={{ width: 130 }}
            value={modalityFilter}
            onChange={setModalityFilter}
            options={MODALITY_OPTIONS}
          />
          <DatePicker.RangePicker
            aria-label={t("examOrder.filterDate")}
            value={dateRange}
            onChange={(v) =>
              setDateRange(
                v && v[0] && v[1] ? [v[0] as Dayjs, v[1] as Dayjs] : null,
              )
            }
          />
          <Input
            allowClear
            placeholder={t("examOrder.filterKeyword")}
            style={{ width: 280 }}
            prefix={<Search size={14} color="var(--text-tertiary)" />}
            value={keywordInput}
            onChange={(e) => setKeywordInput(e.target.value)}
            onPressEnter={() => setKeyword(keywordInput.trim())}
          />
          <Button
            icon={<Search size={14} />}
            onClick={() => setKeyword(keywordInput.trim())}
          >
            {t("examOrder.search")}
          </Button>
          <Button
            icon={<RotateCcw size={14} />}
            onClick={() => {
              setKeywordInput("");
              setKeyword("");
              setStatusFilter(undefined);
              setModalityFilter(undefined);
              setDateRange(null);
            }}
          >
            {t("examOrder.reset")}
          </Button>
          <Button
            icon={<RefreshCw size={14} />}
            loading={loading}
            onClick={() => void load()}
          >
            {t("examOrder.refresh")}
          </Button>
          <Button type="primary" icon={<Plus size={14} />} onClick={openCreate}>
            {t("examOrder.createTitle")}
          </Button>
          <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
            {t("examOrder.loadedHint", {
              count: filtered.length,
              total: serverTotal,
            })}
          </span>
        </Space>
      </Card>

      <Card size="small">
        <Spin spinning={loading}>
          <DataTable<ExamOrderDto>
            rowKey="id"
            columns={columns}
            dataSource={pageData}
            pagination={pagination}
            emptyText={t("examOrder.empty")}
          />
        </Spin>
      </Card>

      <Modal
        title={editing ? t("examOrder.editTitle") : t("examOrder.createTitle")}
        open={formOpen}
        onOk={() => void handleSave()}
        onCancel={() => setFormOpen(false)}
        confirmLoading={saving}
        okText={t("examOrder.save")}
        cancelText={t("examOrder.cancelBtn")}
        width={760}
        destroyOnHidden
      >
        <Form
          form={form}
          layout="vertical"
          size="small"
          style={{ marginTop: "var(--space-2, 8px)" }}
        >
          {!editing && (
            <Form.Item
              name="patientId"
              label={t("examOrder.patient")}
              rules={[
                { required: true, message: t("examOrder.requiredPatient") },
              ]}
            >
              <Select
                showSearch
                allowClear
                filterOption={false}
                placeholder={t("examOrder.patientPlaceholder")}
                loading={patientSearching}
                onSearch={searchPatients}
                options={patientOptions}
                notFoundContent={
                  patientSearching ? <Spin size="small" /> : undefined
                }
              />
            </Form.Item>
          )}
          <Row gutter={12}>
            <Col span={7}>
              <Form.Item
                name="modality"
                label={t("examOrder.modality")}
                rules={[
                  { required: true, message: t("examOrder.requiredModality") },
                ]}
              >
                <Select options={MODALITY_OPTIONS} />
              </Form.Item>
            </Col>
            <Col span={10}>
              <Form.Item
                name="bodyPart"
                label={t("examOrder.bodyPart")}
                rules={[
                  { required: true, message: t("examOrder.requiredBodyPart") },
                ]}
              >
                <Input placeholder={t("examOrder.bodyPartPlaceholder")} />
              </Form.Item>
            </Col>
            <Col span={7}>
              <Form.Item name="laterality" label={t("examOrder.laterality")}>
                <Select options={LATERALITY_OPTIONS} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item
            name="clinicalIndication"
            label={t("examOrder.indication")}
            rules={[
              { required: true, message: t("examOrder.requiredIndication") },
            ]}
          >
            <Input.TextArea
              rows={2}
              maxLength={500}
              showCount
              placeholder={t("examOrder.indicationPlaceholder")}
            />
          </Form.Item>
          <Row gutter={12}>
            <Col span={10}>
              <Form.Item
                name="referringDept"
                label={t("examOrder.referringDept")}
                rules={[
                  { required: true, message: t("examOrder.requiredDept") },
                ]}
              >
                <Input />
              </Form.Item>
            </Col>
            <Col span={10}>
              <Form.Item
                name="referringDoctor"
                label={t("examOrder.referringDoctor")}
                rules={[
                  { required: true, message: t("examOrder.requiredDoctor") },
                ]}
              >
                <Input />
              </Form.Item>
            </Col>
            <Col span={4}>
              <Form.Item
                name="isContrast"
                label={t("examOrder.contrast")}
                valuePropName="checked"
              >
                <Switch />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="priority" label={t("examOrder.priority")}>
            <Select options={PRIORITY_OPTIONS} style={{ width: 200 }} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={t("examOrder.scheduleTitle")}
        open={scheduleOpen}
        onOk={() => void handleSchedule()}
        onCancel={() => setScheduleOpen(false)}
        confirmLoading={scheduling}
        okText={t("examOrder.confirmSchedule")}
        cancelText={t("examOrder.cancelBtn")}
        width={560}
        destroyOnHidden
      >
        {scheduleOrder && (
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: "var(--space-3, 12px)" }}
            message={t("examOrder.scheduleHint", {
              patient:
                scheduleOrder.patientName || scheduleOrder.patient?.name || "",
              modality: scheduleOrder.modality,
              bodyPart: scheduleOrder.bodyPart,
            })}
          />
        )}
        <Form form={scheduleForm} layout="vertical" size="small">
          <Form.Item
            name="deviceId"
            label={t("examOrder.device")}
            rules={[{ required: true, message: t("examOrder.requiredDevice") }]}
          >
            <Select
              showSearch
              optionFilterProp="label"
              loading={deviceLoading}
              placeholder={t("examOrder.devicePlaceholder")}
              options={devices.map((d) => ({
                value: d.id,
                label: `${d.name} (${d.modality})`,
              }))}
            />
          </Form.Item>
          <Row gutter={12}>
            <Col span={14}>
              <Form.Item
                name="startAt"
                label={t("examOrder.startAt")}
                rules={[
                  { required: true, message: t("examOrder.requiredStartAt") },
                ]}
              >
                <DatePicker
                  showTime
                  style={{ width: "100%" }}
                  format="YYYY-MM-DD HH:mm"
                />
              </Form.Item>
            </Col>
            <Col span={10}>
              <Form.Item name="durationMin" label={t("examOrder.duration")}>
                <InputNumber min={5} max={480} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="technicianId" label={t("examOrder.technician")}>
            <Input placeholder={t("examOrder.technicianPlaceholder")} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={t("examOrder.cancelTitle")}
        open={cancelOpen}
        onOk={() => void handleCancel()}
        onCancel={() => setCancelOpen(false)}
        confirmLoading={cancelling}
        okText={t("examOrder.confirmCancel")}
        okButtonProps={{ danger: true }}
        cancelText={t("examOrder.cancelBtn")}
        width={520}
        destroyOnHidden
      >
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: "var(--space-3, 12px)" }}
          message={t("examOrder.cancelIrreversible")}
        />
        <Input.TextArea
          rows={3}
          maxLength={500}
          showCount
          value={cancelReason}
          onChange={(e) => setCancelReason(e.target.value)}
          placeholder={t("examOrder.cancelReasonPlaceholder")}
        />
      </Modal>

      <Drawer
        title={t("examOrder.detailTitle")}
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        width={640}
      >
        {detailLoading && <Spin />}
        {detail && (
          <Space direction="vertical" size={16} style={{ width: "100%" }}>
            <Descriptions
              column={2}
              size="small"
              bordered
              title={t("examOrder.sectionPatient")}
            >
              <Descriptions.Item label={t("examOrder.patient")} span={2}>
                {detail.patientName || detail.patient?.name || "-"}
              </Descriptions.Item>
              <Descriptions.Item label={t("examOrder.patientId")}>
                {detail.patientId}
              </Descriptions.Item>
              <Descriptions.Item label={t("examOrder.gender")}>
                {detail.patient?.gender ?? "-"}
              </Descriptions.Item>
              <Descriptions.Item label={t("examOrder.birthDate")}>
                {detail.patient?.birthDate
                  ? dayjs(detail.patient.birthDate).format("YYYY-MM-DD")
                  : "-"}
              </Descriptions.Item>
              <Descriptions.Item label={t("examOrder.phone")}>
                {detail.patient?.phone ?? "-"}
              </Descriptions.Item>
              <Descriptions.Item label={t("examOrder.idCard")} span={2}>
                {detail.patient?.idCard ?? "-"}
              </Descriptions.Item>
            </Descriptions>

            <Descriptions
              column={2}
              size="small"
              bordered
              title={t("examOrder.sectionOrder")}
            >
              <Descriptions.Item label={t("examOrder.colStatus")}>
                {statusTag(detail.status)}
              </Descriptions.Item>
              <Descriptions.Item label={t("examOrder.colPriority")}>
                {priorityTag(detail.priority)}
              </Descriptions.Item>
              {detailRows.map(([label, value]) => (
                <Descriptions.Item key={label} label={label}>
                  {value || "-"}
                </Descriptions.Item>
              ))}
            </Descriptions>

            <Descriptions
              column={2}
              size="small"
              bordered
              title={t("examOrder.sectionStatus")}
            >
              <Descriptions.Item label={t("examOrder.orderId")} span={2}>
                {detail.id}
              </Descriptions.Item>
              <Descriptions.Item label={t("examOrder.appointmentId")}>
                {detail.appointmentId ?? t("examOrder.none")}
              </Descriptions.Item>
              <Descriptions.Item label={t("examOrder.examId")}>
                {detail.examId ?? t("examOrder.none")}
              </Descriptions.Item>
              <Descriptions.Item label={t("examOrder.createdAt")}>
                {fmtTime(detail.createdAt)}
              </Descriptions.Item>
              <Descriptions.Item label={t("examOrder.updatedAt")}>
                {fmtTime(detail.updatedAt)}
              </Descriptions.Item>
              {detail.cancelledAt && (
                <Descriptions.Item label={t("examOrder.cancelledAt")}>
                  {fmtTime(detail.cancelledAt)}
                </Descriptions.Item>
              )}
              {detail.cancelReason && (
                <Descriptions.Item label={t("examOrder.cancelReasonLabel")}>
                  {detail.cancelReason}
                </Descriptions.Item>
              )}
            </Descriptions>

            <Space wrap>
              {detail.examId && (
                <Button
                  size="small"
                  onClick={() => navigate(`/exam/${detail.examId}`)}
                >
                  {t("examOrder.openExam")}
                </Button>
              )}
              {detail.appointmentId && (
                <Button size="small" onClick={() => navigate("/appointments")}>
                  {t("examOrder.openAppointment")}
                </Button>
              )}
              <Button
                size="small"
                icon={<Printer size={12} />}
                onClick={() => setPrintOrder(detail)}
              >
                {t("examOrder.print")}
              </Button>
            </Space>
          </Space>
        )}
      </Drawer>

      <Modal
        title={t("examOrder.printTitle")}
        open={!!printOrder}
        onCancel={() => setPrintOrder(null)}
        width={720}
        footer={[
          <Button key="close" onClick={() => setPrintOrder(null)}>
            {t("examOrder.cancelBtn")}
          </Button>,
          <Button
            key="print"
            type="primary"
            icon={<Printer size={14} />}
            onClick={handlePrintOrder}
          >
            {t("examOrder.doPrint")}
          </Button>,
        ]}
      >
        {printOrder && <PrintSheet order={printOrder} />}
      </Modal>
    </PageContainer>
  );
}

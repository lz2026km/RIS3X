import React, { useEffect, useState, useCallback } from "react";
import {
  Button,
  Tag,
  Modal,
  Select,
  message,
  Row,
  Col,
  Space,
  Descriptions,
  InputNumber,
  Alert,
} from "antd";
import { Clock, AlertTriangle, Siren, UserCheck, Plus } from "lucide-react";
import { api } from "../../services/api/client";
import { triageApi } from "../../services/api/triageApi";
import {
  worklistApi,
  type WorklistItemDto,
} from "../../services/api/worklistApi";
import { userApi, type UserDto } from "../../services/api/userApi";
import {
  DataTable,
  PageContainer,
  StatCard,
  StatCardGrid,
} from "../../components/common";
import { t } from "../../i18n/appI18n";
import { usePagination } from "../../hooks/usePagination";

// [G005 W6] ESI 五级标签
const esiLabel = (level?: number): string =>
  level ? t(`w6Reg.triage.esi${level}`) : "-";

interface TriageItem {
  id: string;
  examId: string;
  patientId: string;
  patientName: string;
  examType: string;
  score: number;
  level: string;
  status: "PENDING" | "ASSIGNED" | "COMPLETED";
  assignedDoctor?: string;
  createdAt: string;
  // [G005 W6] ESI 五级 + 队列优先级 + 复评
  esiLevel?: number;
  queuePriority?: string;
  reTriageRecommended?: boolean;
  reTriageAt?: string;
  nurseName?: string;
}

interface VitalInput {
  systolicBp?: number;
  diastolicBp?: number;
  heartRate?: number;
  temperature?: number;
  spo2?: number;
  respiratoryRate?: number;
}

const levelColor: Record<string, string> = {
  CRITICAL: "red",
  URGENT: "orange",
  SEMI_URGENT: "gold",
  ROUTINE: "green",
};

const levelLabel: Record<string, string> = {
  CRITICAL: "triage.levelCritical",
  URGENT: "triage.levelUrgent",
  SEMI_URGENT: "triage.levelSemiUrgent",
  ROUTINE: "triage.levelRoutine",
};

const TriagePage: React.FC = () => {
  const [items, setItems] = useState<TriageItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedItem, setSelectedItem] = useState<TriageItem | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [newDoctor, setNewDoctor] = useState("");
  const [newStatus, setNewStatus] = useState<string>("");
  // [G005 W6] 复评 (vitals + ESI)
  const [reTriageItem, setReTriageItem] = useState<TriageItem | null>(null);
  const [vitals, setVitals] = useState<VitalInput>({});
  const [reTriageInfo, setReTriageInfo] = useState<{
    esiLevel?: number;
    queuePriority?: string;
    breaches: string[];
  } | null>(null);
  const [reTriaging, setReTriaging] = useState(false);
  const [actingId, setActingId] = useState("");
  const [manualSaving, setManualSaving] = useState(false);
  // [W3-C] 受控分页: 待分诊列表
  const listPagination = usePagination(items, 10);

  // [v3.0.6.22-2C] 新增分诊: 从真实 ARRIVED 检查选择 + 真实医生
  const [doctors, setDoctors] = useState<UserDto[]>([]);
  const [newTriageOpen, setNewTriageOpen] = useState(false);
  const [arrived, setArrived] = useState<WorklistItemDto[]>([]);
  const [arrivedLoading, setArrivedLoading] = useState(false);
  const [selectedExamId, setSelectedExamId] = useState("");
  const [newTriageDoctorId, setNewTriageDoctorId] = useState("");
  const [creatingTriage, setCreatingTriage] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const res = await userApi.list(0, 200);
      if (cancelled) return;
      if (res.success && Array.isArray(res.data))
        setDoctors(res.data.filter((u) => u.role === "DOCTOR"));
    })().catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const openNewTriage = () => {
    setNewTriageOpen(true);
    setSelectedExamId("");
    setNewTriageDoctorId("");
    setArrivedLoading(true);
    void worklistApi
      .list({ status: "ARRIVED", pageSize: 100 })
      .then((res) => {
        const rows = Array.isArray(res.data)
          ? res.data
          : (res.data?.items ?? []);
        setArrived(rows);
      })
      .catch(() => setArrived([]))
      .finally(() => setArrivedLoading(false));
  };

  const handleCreateTriage = async () => {
    const exam = arrived.find((e) => e.id === selectedExamId);
    if (!exam) {
      message.warning(t("stage2Frontend.triage.realExamRequired"));
      return;
    }
    if (!newTriageDoctorId) {
      message.warning(t("stage2Frontend.triage.doctorRequired"));
      return;
    }
    setCreatingTriage(true);
    try {
      const res = await triageApi.score({
        examId: exam.id,
        patientId: exam.patientId,
        patientName: exam.patient?.name ?? exam.patientName ?? exam.patientId,
        examType: exam.modality,
        doctorId: newTriageDoctorId,
        patientAge: exam.age ?? undefined,
        gender: exam.gender,
      });
      if (res.success) {
        message.success(t("stage2Frontend.triage.created"));
        setNewTriageOpen(false);
        fetchPending();
      } else {
        message.error(
          res.error?.message ?? t("stage2Frontend.triage.createFailed"),
        );
      }
    } catch (e) {
      message.error(
        (e as Error)?.message || t("stage2Frontend.triage.createFailed"),
      );
    } finally {
      setCreatingTriage(false);
    }
  };

  const fetchPending = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<TriageItem[]>("/triage/pending");
      setItems(res.data ?? []);
    } catch {
      message.error(t("triage.loadError"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    fetchPending();
  }, [fetchPending]);

  const handleAssign = async (item: TriageItem) => {
    setActingId(item.id);
    try {
      const res = await api.post<{ assignedDoctor: string }>("/triage/assign", {
        examId: item.examId,
        patientId: item.patientId,
        patientName: item.patientName,
        examType: item.examType,
      });
      message.success(`${t("triage.assignedTo")} ${res.data.assignedDoctor}`);
      fetchPending();
    } catch {
      message.error(t("triage.assignError"));
    } finally {
      setActingId("");
    }
  };

  const handleConfirm = async (item: TriageItem) => {
    setActingId(item.id);
    try {
      await api.put(`/triage/${item.id}`, { status: "COMPLETED" });
      message.success(t("triage.confirmSuccess"));
      fetchPending();
    } catch {
      message.error(t("triage.confirmError"));
    } finally {
      setActingId("");
    }
  };

  const handleManualUpdate = async () => {
    if (!selectedItem) return;
    setManualSaving(true);
    try {
      await api.put(`/triage/${selectedItem.id}`, {
        assignedDoctor: newDoctor || undefined,
        status: newStatus || undefined,
      });
      message.success(t("triage.updateSuccess"));
      setModalOpen(false);
      fetchPending();
    } catch {
      message.error(t("triage.updateError"));
    } finally {
      setManualSaving(false);
    }
  };

  // [G005 W6] 复评: 采集生命体征 → 重算 ESI / 队列优先级
  const handleReTriage = async () => {
    if (!reTriageItem) return;
    setReTriaging(true);
    try {
      const res = await api.post<{
        esiLevel?: number;
        queuePriority?: string;
        vitalsBreaches?: string[];
        reTriageAt?: string;
        reTriageRecommended?: boolean;
      }>("/triage/re-triage", {
        examId: reTriageItem.examId,
        patientId: reTriageItem.patientId,
        patientName: reTriageItem.patientName,
        examType: reTriageItem.examType,
        vitals,
      });
      const d = res.data;
      setReTriageInfo({
        esiLevel: d.esiLevel,
        queuePriority: d.queuePriority,
        breaches: d.vitalsBreaches ?? [],
      });
      setItems((list) =>
        list.map((i) =>
          i.id === reTriageItem.id
            ? {
                ...i,
                esiLevel: d.esiLevel,
                queuePriority: d.queuePriority,
                reTriageRecommended: !!d.reTriageRecommended,
                reTriageAt: d.reTriageAt,
              }
            : i,
        ),
      );
      message.success(t("w6Reg.triage.success"));
    } catch {
      message.error(t("w6Reg.loadFailed"));
    } finally {
      setReTriaging(false);
    }
  };

  const scoreColor = (score: number) => {
    if (score >= 16) return "red";
    if (score >= 11) return "orange";
    if (score >= 6) return "gold";
    return "green";
  };

  const levelToEsi = (lvl: string) =>
    lvl === "CRITICAL"
      ? 2
      : lvl === "URGENT"
        ? 3
        : lvl === "SEMI_URGENT"
          ? 4
          : 5;
  const esiColor = (esi?: number) =>
    esi === 1
      ? "red"
      : esi === 2
        ? "volcano"
        : esi === 3
          ? "orange"
          : esi === 4
            ? "blue"
            : "green";

  const columns = [
    {
      title: t("triage.patientName"),
      dataIndex: "patientName",
      key: "patientName",
    },
    {
      title: t("triage.examType"),
      dataIndex: "examType",
      key: "examType",
    },
    {
      title: t("triage.score"),
      dataIndex: "score",
      key: "score",
      sorter: (a: TriageItem, b: TriageItem) => (b.score ?? 0) - (a.score ?? 0),
      render: (s: number) => <Tag color={scoreColor(s)}>{s}</Tag>,
    },
    {
      title: t("triage.level"),
      dataIndex: "level",
      key: "level",
      render: (lvl: string) => (
        <Tag color={levelColor[lvl] ?? "default"}>
          {t(levelLabel[lvl] ?? lvl)}
        </Tag>
      ),
    },
    {
      // [G005 W6] ESI 五级 (缺失时由 level 推导)
      title: t("w6Reg.triage.esi"),
      dataIndex: "esiLevel",
      key: "esiLevel",
      render: (_: unknown, r: TriageItem) => {
        const esi = r.esiLevel ?? levelToEsi(r.level);
        return (
          <Space size={4}>
            <Tag color={esiColor(esi)}>{esiLabel(esi)}</Tag>
            {r.reTriageRecommended && (
              <Tag color="red">{t("w6Reg.triage.reTriage")}</Tag>
            )}
          </Space>
        );
      },
    },
    {
      // [G005 W6] 队列优先级
      title: t("w6Reg.triage.queuePriority"),
      dataIndex: "queuePriority",
      key: "queuePriority",
      render: (p: string | undefined) => (
        <Tag color={p === "危重" ? "red" : p === "紧急" ? "orange" : "default"}>
          {p ?? "-"}
        </Tag>
      ),
    },
    {
      title: t("triage.status"),
      dataIndex: "status",
      key: "status",
      render: (s: string) => (
        <Tag>
          {s === "ASSIGNED"
            ? t("triage.assigned")
            : s === "COMPLETED"
              ? t("triage.completed")
              : t("triage.pending")}
        </Tag>
      ),
    },
    {
      title: t("triage.doctor"),
      dataIndex: "assignedDoctor",
      key: "assignedDoctor",
      render: (d: string | undefined) => d ?? "-",
    },
    {
      title: t("triage.actions"),
      key: "actions",
      render: (_: unknown, record: TriageItem) => (
        <Space>
          {record.status === "PENDING" && (
            <Button
              size="small"
              type="primary"
              loading={actingId === record.id}
              disabled={actingId === record.id}
              onClick={() => handleAssign(record)}
            >
              {t("triage.assign")}
            </Button>
          )}
          <Button
            size="small"
            onClick={() => {
              setSelectedItem(record);
              setNewDoctor(record.assignedDoctor ?? "");
              setNewStatus(record.status);
              setModalOpen(true);
            }}
          >
            {t("triage.adjust")}
          </Button>
          <Button
            size="small"
            onClick={() => {
              setReTriageItem(record);
              setVitals({});
              setReTriageInfo(null);
            }}
            data-testid={`re-triage-${record.id}`}
          >
            {t("w6Reg.triage.reTriage")}
          </Button>
          {record.status !== "COMPLETED" && (
            <Button
              size="small"
              type="default"
              loading={actingId === record.id}
              disabled={actingId === record.id}
              onClick={() => handleConfirm(record)}
            >
              {t("triage.confirm")}
            </Button>
          )}
        </Space>
      ),
    },
  ];

  const criticalCount = items.filter((i) => i.level === "CRITICAL").length;
  const urgentCount = items.filter((i) => i.level === "URGENT").length;
  const pendingCount = items.filter((i) => i.status === "PENDING").length;

  return (
    <PageContainer padding={24} data-testid="triage-worklist-page">
      <StatCardGrid
        minWidth={200}
        gap={16}
        style={{ marginBottom: "var(--space-6, 24px)" }}
      >
        <StatCard
          title={t("triage.totalPending")}
          value={items.length}
          icon={<Clock size={18} />}
          color="primary"
        />
        <StatCard
          title={t("triage.critical")}
          value={criticalCount}
          icon={<Siren size={18} />}
          color="error"
        />
        <StatCard
          title={t("triage.urgent")}
          value={urgentCount}
          icon={<AlertTriangle size={18} />}
          color="warning"
        />
        <StatCard
          title={t("triage.unassigned")}
          value={pendingCount}
          icon={<UserCheck size={18} />}
          color="info"
        />
      </StatCardGrid>

      <div style={{ marginBottom: "var(--space-3, 12px)" }}>
        <Button
          type="primary"
          icon={<Plus size={14} />}
          onClick={openNewTriage}
        >
          {t("stage2Frontend.triage.newTriage")}
        </Button>
      </div>

      <DataTable
        dataSource={listPagination.pageData}
        columns={columns}
        rowKey="id"
        loading={loading}
        pagination={listPagination.pagination}
        scroll={{ x: "max-content" }}
      />

      <Modal
        title={t("triage.adjustTitle")}
        open={modalOpen}
        onOk={handleManualUpdate}
        confirmLoading={manualSaving}
        onCancel={() => setModalOpen(false)}
      >
        {selectedItem && (
          <Descriptions
            column={1}
            size="small"
            style={{ marginBottom: "var(--space-4, 16px)" }}
          >
            <Descriptions.Item label={t("triage.patientName")}>
              {selectedItem.patientName}
            </Descriptions.Item>
            <Descriptions.Item label={t("triage.examType")}>
              {selectedItem.examType}
            </Descriptions.Item>
            <Descriptions.Item label={t("triage.score")}>
              <Tag color={scoreColor(selectedItem.score)}>
                {selectedItem.score}
              </Tag>
            </Descriptions.Item>
            <Descriptions.Item label={t("triage.level")}>
              <Tag color={levelColor[selectedItem.level]}>
                {t(levelLabel[selectedItem.level] ?? selectedItem.level)}
              </Tag>
            </Descriptions.Item>
          </Descriptions>
        )}
        <div style={{ marginBottom: "var(--space-3, 12px)" }}>
          <div style={{ marginBottom: "var(--space-1, 4px)" }}>
            {t("triage.doctor")}
          </div>
          <Select
            style={{ width: "100%" }}
            value={newDoctor}
            onChange={setNewDoctor}
            allowClear
            placeholder={t("stage2Frontend.triage.selectDoctor")}
            notFoundContent={t("stage2Frontend.triage.noDoctor")}
            options={doctors.map((d) => ({
              value: d.fullName,
              label: d.department
                ? `${d.fullName} · ${d.department}`
                : d.fullName,
            }))}
          />
        </div>
        <div>
          <div style={{ marginBottom: "var(--space-1, 4px)" }}>
            {t("triage.status")}
          </div>
          <Select
            style={{ width: "100%" }}
            value={newStatus}
            onChange={setNewStatus}
            options={[
              { value: "PENDING", label: t("triage.pending") },
              { value: "ASSIGNED", label: t("triage.assigned") },
              { value: "COMPLETED", label: t("triage.completed") },
            ]}
          />
        </div>
      </Modal>

      {/* [G005 W6] 复评: 生命体征录入 + ESI 自动建议 */}
      <Modal
        title={`${t("w6Reg.triage.reTriage")} · ${reTriageItem?.patientName ?? ""}`}
        open={!!reTriageItem}
        confirmLoading={reTriaging}
        okText={t("w6Reg.triage.reTriage")}
        cancelText={t("w6Reg.cancel")}
        onOk={handleReTriage}
        onCancel={() => setReTriageItem(null)}
        width={560}
      >
        <Row gutter={[8, 8]}>
          {(
            [
              ["systolicBp", t("w6Reg.safety.bp")],
              ["diastolicBp", "舒张压 (mmHg)"],
              ["heartRate", t("w6Reg.safety.hr")],
              ["temperature", t("w6Reg.safety.temp")],
              ["spo2", t("w6Reg.safety.spo2")],
              ["respiratoryRate", t("w6Reg.safety.rr")],
            ] as Array<[keyof VitalInput, string]>
          ).map(([key, label]) => (
            <Col span={8} key={key}>
              <div
                style={{ fontSize: 12, marginBottom: "var(--space-1, 4px)" }}
              >
                {label}
              </div>
              <InputNumber
                style={{ width: "100%" }}
                value={vitals[key]}
                onChange={(v) =>
                  setVitals((prev) => ({ ...prev, [key]: v ?? undefined }))
                }
              />
            </Col>
          ))}
        </Row>
        {reTriageInfo && (
          <div style={{ marginTop: "var(--space-3, 12px)" }}>
            <Space>
              <span>{t("w6Reg.triage.esi")}:</span>
              <Tag color={esiColor(reTriageInfo.esiLevel)}>
                {esiLabel(reTriageInfo.esiLevel)}
              </Tag>
              <span>{t("w6Reg.triage.queuePriority")}:</span>
              <Tag color="volcano">{reTriageInfo.queuePriority ?? "-"}</Tag>
            </Space>
            {reTriageInfo.breaches.length > 0 && (
              <Alert
                style={{ marginTop: "var(--space-2, 8px)" }}
                type="warning"
                showIcon
                message={t("w6Reg.triage.breach")}
                description={reTriageInfo.breaches.join("；")}
              />
            )}
          </div>
        )}
      </Modal>

      {/* [v3.0.6.22-2C] 新增分诊: 从 ARRIVED 检查列表选择真实 examId/patientId */}
      <Modal
        title={t("stage2Frontend.triage.newTriage")}
        open={newTriageOpen}
        confirmLoading={creatingTriage}
        okText={t("stage2Frontend.triage.newTriage")}
        cancelText={t("w6Reg.cancel")}
        onOk={() => void handleCreateTriage()}
        onCancel={() => setNewTriageOpen(false)}
        width={620}
      >
        <div style={{ marginBottom: "var(--space-3, 12px)" }}>
          <div style={{ fontSize: 12, marginBottom: "var(--space-1, 4px)" }}>
            {t("stage2Frontend.triage.selectArrived")}
          </div>
          <Select
            style={{ width: "100%" }}
            showSearch
            optionFilterProp="label"
            loading={arrivedLoading}
            value={selectedExamId || undefined}
            onChange={setSelectedExamId}
            placeholder={t("stage2Frontend.triage.selectArrived")}
            notFoundContent={
              arrivedLoading
                ? undefined
                : t("stage2Frontend.triage.arrivedEmpty")
            }
            options={arrived.map((e) => ({
              value: e.id,
              label: `${e.patient?.name ?? e.patientName ?? e.patientId} · ${e.modality} ${e.bodyPart ?? ""} · ${e.scheduledAt ?? e.arrivedAt ?? ""}`,
            }))}
          />
        </div>
        {(() => {
          const exam = arrived.find((e) => e.id === selectedExamId);
          if (!exam) return null;
          return (
            <Descriptions
              column={1}
              size="small"
              style={{ marginBottom: "var(--space-3, 12px)" }}
            >
              <Descriptions.Item label={t("triage.patientName")}>
                {exam.patient?.name ?? exam.patientName ?? exam.patientId}
              </Descriptions.Item>
              <Descriptions.Item label={t("stage2Frontend.triage.arrivedExam")}>
                {exam.modality} {exam.bodyPart ?? ""}
              </Descriptions.Item>
              <Descriptions.Item label="Exam ID">{exam.id}</Descriptions.Item>
              <Descriptions.Item label="Patient ID">
                {exam.patientId}
              </Descriptions.Item>
            </Descriptions>
          );
        })()}
        <div>
          <div style={{ fontSize: 12, marginBottom: "var(--space-1, 4px)" }}>
            {t("triage.doctor")}
          </div>
          <Select
            style={{ width: "100%" }}
            value={newTriageDoctorId || undefined}
            onChange={setNewTriageDoctorId}
            placeholder={t("stage2Frontend.triage.selectDoctor")}
            notFoundContent={t("stage2Frontend.triage.noDoctor")}
            options={doctors.map((d) => ({
              value: d.id,
              label: d.department
                ? `${d.fullName} · ${d.department}`
                : d.fullName,
            }))}
          />
        </div>
      </Modal>
    </PageContainer>
  );
};

export default TriagePage;

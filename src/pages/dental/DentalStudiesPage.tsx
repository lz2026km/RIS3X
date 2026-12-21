// [v3.0.6.8-54] 口腔影像列表页
// [v3.0.6.8-81] 修复: 复用 shared constants
import React, { useState, useEffect, useRef } from "react";
import dayjs from "dayjs";
import {
  Card,
  Space,
  Tag,
  Button,
  Select,
  Row,
  Col,
  Statistic,
  message,
  List,
  Input,
  Badge,
  Modal,
  Form,
  DatePicker,
  Popconfirm,
} from "antd";
import {
  Activity,
  Eye,
  RefreshCw,
  Plus,
  Edit3,
  Trash2,
  GitCompareArrows,
} from "lucide-react";
import { dentalApi, type DentalStudy } from "../../services/api/dentalApi";
import { ErrorBanner } from "../../components/feedback";
import { MODALITY_LABELS, MODALITY_COLORS } from "../../data/dental/constants";
import { t } from "../../i18n/appI18n";
import {
  DataTable,
  PageContainer,
  StatCard,
  StatCardGrid,
} from "../../components/common";

const QUALITY_LABELS: Record<string, string> = {
  Diagnostic: "dentalStudies.qualityDiagnostic",
  Acceptable: "dentalStudies.qualityAcceptable",
  Suboptimal: "dentalStudies.qualitySuboptimal",
  Reject: "dentalStudies.qualityReject",
};
const STATUS_LABELS: Record<string, string> = {
  acquired: "dentalStudies.statusAcquired",
  reviewed: "dentalStudies.statusReviewed",
  reported: "dentalStudies.statusReported",
  archived: "dentalStudies.statusArchived",
};

/** 影像对比结果 (dentalApi.compareStudies) */
interface StudyCompareResult {
  idA?: string;
  idB?: string;
  modalityA?: string;
  modalityB?: string;
  samePatient?: boolean;
  differenceScore?: number;
  differences?: unknown[];
  diff?: { acquiredA?: string; acquiredB?: string };
}

/** 影像登记/编辑表单值 */
interface StudyFormValues {
  patientId?: string;
  patientName?: string;
  modality?: string;
  region?: string;
  deviceModel?: string;
  studyDate?: dayjs.Dayjs;
  status?: string;
  indications?: string;
}

export const DentalStudiesPage: React.FC = () => {
  const [studies, setStudies] = useState<DentalStudy[]>([]);
  const [filter, setFilter] = useState({ modality: "", patientName: "" });
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  // [G005 Wave1A P1] 影像登记: dentalApi.createStudy / updateStudy / deleteStudy (后端真实)
  const [regOpen, setRegOpen] = useState(false);
  const [editing, setEditing] = useState<DentalStudy | null>(null);
  const [saving, setSaving] = useState(false);
  const [regForm] = Form.useForm();
  // [G005 Wave1A P1] 影像对比: dentalApi.compareStudies (选中 2 个 → 并排表格 Modal)
  const [cmpA, setCmpA] = useState<string | undefined>();
  const [cmpB, setCmpB] = useState<string | undefined>();
  const [cmpOpen, setCmpOpen] = useState(false);
  const [cmpResult, setCmpResult] = useState<StudyCompareResult | null>(null);
  const [cmpLoading, setCmpLoading] = useState(false);

  const handleCompare = async () => {
    if (!cmpA || !cmpB || cmpA === cmpB) {
      message.warning(t("dentalStudies.selectTwo"));
      return;
    }
    setCmpLoading(true);
    try {
      const res = await dentalApi.compareStudies(cmpA, cmpB);
      if (res.success) {
        setCmpResult(res.data as StudyCompareResult);
        setCmpOpen(true);
      } else {
        message.error(res.error?.message ?? t("dentalStudies.compareFailed"));
      }
    } catch (e) {
      message.error((e as Error)?.message ?? t("dentalStudies.compareFailed"));
    } finally {
      setCmpLoading(false);
    }
  };

  const studyOptions = studies.map((s) => ({
    value: s.id,
    label: `${s.patientName} · ${s.modality} · ${s.id}`,
  }));
  const load = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      // [W2-C] 接 dentalApi.getStudies 真实列表 (MSW dentalHandlers 演示数据)
      const params: { pageSize?: number; modality?: string } = {
        pageSize: 50,
      };
      if (filter.modality) params.modality = filter.modality;
      const r = await dentalApi.listStudies(params);
      if (r.success) setStudies(r.data ?? []);
      else setLoadError(t("w9.states.error"));
    } catch {
      setLoadError(t("w9.states.error"));
      message.error(t("dentalStudies.loadFailed"));
    } finally {
      setLoading(false);
    }
  };
  // [v3.0.6.29-1] 仅挂载时加载一次; 用 latest-ref 避免把每次渲染重建的函数塞进依赖。
  const loadRef = useRef(load);
  loadRef.current = load;
  useEffect(() => {
    void loadRef.current();
  }, []);

  const filtered = studies.filter((s) => {
    if (filter.modality && s.modality !== filter.modality) return false;
    if (filter.patientName && !s.patientName?.includes(filter.patientName))
      return false;
    return true;
  });

  const stats = {
    total: studies.length,
    cbct: studies.filter((s) => s.modality === "CBCT").length,
    panoramic: studies.filter((s) => s.modality === "Panoramic").length,
    periapical: studies.filter((s) => s.modality === "Periapical").length,
    scan: studies.filter((s) => s.modality === "Scan").length,
  };

  const openCreate = () => {
    setEditing(null);
    regForm.resetFields();
    setRegOpen(true);
  };

  const openEdit = (s: DentalStudy) => {
    setEditing(s);
    regForm.setFieldsValue({
      patientId: s.patientId,
      patientName: s.patientName,
      modality: s.modality,
      region: s.region,
      deviceModel: s.deviceModel,
      // [G005 Wave2B P2] antd v6 DatePicker 需 dayjs 实例, 字符串会触发 getUDayjs().isValid 崩溃
      studyDate: s.acquisitionDate
        ? dayjs(s.acquisitionDate.slice(0, 10))
        : undefined,
      status: s.status,
    });
    setRegOpen(true);
  };

  const handleSaveStudy = async () => {
    let values: StudyFormValues = {};
    try {
      values = await regForm.validateFields();
    } catch {
      return;
    }
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        patientId: values.patientId,
        patientName: values.patientName ?? "",
        modality: values.modality,
        region: values.region ?? "",
        deviceModel: values.deviceModel ?? "",
        acquisitionDate: values.studyDate,
        studyDate: values.studyDate,
        status: values.status ?? "acquired",
        indications: values.indications ?? "",
      };
      const res = editing
        ? await dentalApi.updateStudy(
            editing.id,
            payload as Partial<DentalStudy>,
          )
        : await dentalApi.createStudy(payload as Partial<DentalStudy>);
      if (res.success) {
        message.success(
          editing ? t("dentalStudies.updated") : t("dentalStudies.registered"),
        );
        setRegOpen(false);
        await load();
      } else {
        message.error(
          res.error?.message ??
            (editing
              ? t("dentalStudies.updateFailed")
              : t("dentalStudies.registerFailed")),
        );
      }
    } catch (e) {
      message.error(
        (e as Error)?.message ??
          (editing
            ? t("dentalStudies.updateFailed")
            : t("dentalStudies.registerFailed")),
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteStudy = async (s: DentalStudy) => {
    try {
      const res = await dentalApi.deleteStudy(s.id);
      if (res.success) {
        message.success(t("w9d.dentalStudies.deleted", { id: s.id }));
        await load();
      } else {
        message.error(res.error?.message ?? t("dentalStudies.deleteFailed"));
      }
    } catch (e) {
      message.error((e as Error)?.message ?? t("dentalStudies.deleteFailed"));
    }
  };

  return (
    <PageContainer padding={24}>
      <Space style={{ marginBottom: "var(--space-4, 16px)" }}>
        <Activity size={20} color="var(--color-primary-600)" />
        <span style={{ fontSize: 18, fontWeight: 600 }}>
          {t("dentalStudies.title")}
        </span>
        <Tag color="cyan">v3.0.6.8-54</Tag>
        <Tag color="purple">{t("dentalStudies.benchmark")}</Tag>
      </Space>
      {loadError && (
        <ErrorBanner
          message={loadError}
          onRetry={() => void load()}
          retryLabel={t("w9.states.retry")}
        />
      )}
      <StatCardGrid
        minWidth={180}
        gap={16}
        style={{ marginBottom: "var(--space-4, 16px)" }}
      >
        <StatCard
          title={t("dentalStudies.statAll")}
          value={stats.total}
          icon={<Activity size={16} />}
        />
        <StatCard title="CBCT" value={stats.cbct} color="#722ed1" />
        <StatCard
          title={t("dentalStudies.statPanoramic")}
          value={stats.panoramic}
          color="primary"
        />
        <StatCard
          title={t("dentalStudies.statPeriapical")}
          value={stats.periapical}
          color="success"
        />
        <StatCard
          title={t("dentalStudies.statScan")}
          value={stats.scan}
          color="info"
        />
        <StatCard
          title={t("dentalStudies.statToday")}
          value={
            studies.filter(
              (s) =>
                s.acquisitionDate === new Date().toISOString().slice(0, 10),
            ).length
          }
        />
      </StatCardGrid>
      <Card
        size="small"
        style={{ marginBottom: "var(--space-3, 12px)" }}
        title={
          <Space size={8}>
            <GitCompareArrows size={14} />
            {t("dentalStudies.compareTitle")}
          </Space>
        }
      >
        <Space wrap>
          <Select
            size="small"
            style={{ width: 220 }}
            placeholder={t("dentalStudies.imageA")}
            value={cmpA}
            onChange={setCmpA}
            options={studyOptions}
            showSearch
            optionFilterProp="label"
          />
          <Select
            size="small"
            style={{ width: 220 }}
            placeholder={t("dentalStudies.imageB")}
            value={cmpB}
            onChange={setCmpB}
            options={studyOptions}
            showSearch
            optionFilterProp="label"
          />
          <Button
            size="small"
            type="primary"
            icon={<GitCompareArrows size={12} />}
            loading={cmpLoading}
            onClick={() => void handleCompare()}
          >
            {t("dentalStudies.compare")}
          </Button>
        </Space>
      </Card>
      <Card
        size="small"
        title={`${t("dentalStudies.listTitle")} (${filtered.length})`}
        extra={
          <Space>
            <Select
              size="small"
              value={filter.modality || undefined}
              onChange={(v) => setFilter({ ...filter, modality: v })}
              allowClear
              placeholder={t("dentalStudies.modality")}
              style={{ width: 120 }}
              options={[
                { value: "CBCT", label: "CBCT" },
                { value: "Panoramic", label: t("dentalStudies.modPanoramic") },
                {
                  value: "Periapical",
                  label: t("dentalStudies.modPeriapical"),
                },
                { value: "Scan", label: t("dentalStudies.modScan") },
                { value: "Bitewing", label: t("dentalStudies.modBitewing") },
              ]}
            />
            <Input.Search
              size="small"
              value={filter.patientName}
              onChange={(e) =>
                setFilter({ ...filter, patientName: e.target.value })
              }
              placeholder={t("dentalStudies.patientName")}
              style={{ width: 160 }}
            />
            <Button
              icon={<Plus size={12} />}
              type="primary"
              onClick={openCreate}
            >
              {t("dentalStudies.register")}
            </Button>
            <Button
              icon={<RefreshCw size={12} />}
              onClick={load}
              loading={loading}
            >
              {t("dentalStudies.refresh")}
            </Button>
          </Space>
        }
      >
        <List
          size="small"
          loading={loading}
          dataSource={filtered}
          renderItem={(s) => (
            <List.Item
              actions={[
                <Button
                  key="v"
                  type="link"
                  size="small"
                  icon={<Eye size={12} />}
                  onClick={() =>
                    window.open(
                      `/dental/viewer?studyId=${s.id}&modality=${s.modality}`,
                      "_blank",
                    )
                  }
                >
                  {t("dentalStudies.view")}
                </Button>,
                <Button
                  key="e"
                  type="link"
                  size="small"
                  icon={<Edit3 size={12} />}
                  onClick={() => openEdit(s)}
                >
                  {t("dentalStudies.edit")}
                </Button>,
                <Popconfirm
                  key="d"
                  title={t("dentalStudies.confirmDelete")}
                  onConfirm={() => void handleDeleteStudy(s)}
                >
                  <Button
                    type="link"
                    size="small"
                    danger
                    icon={<Trash2 size={12} />}
                  >
                    {t("dentalStudies.delete")}
                  </Button>
                </Popconfirm>,
              ]}
            >
              <List.Item.Meta
                avatar={
                  <div
                    style={{
                      width: 60,
                      height: 50,
                      borderRadius: 4,
                      background: s.thumbnail || "var(--bg-primary, #f8fafc)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      color: "var(--text-secondary)",
                      fontSize: 10,
                    }}
                  >
                    {s.modality === "CBCT"
                      ? "3D"
                      : s.modality === "Panoramic"
                        ? t("dentalStudies.modPanoramic")
                        : s.modality === "Scan"
                          ? "3D"
                          : "2D"}
                  </div>
                }
                title={
                  <Space>
                    <Tag color={MODALITY_COLORS[s.modality]}>
                      {MODALITY_LABELS[s.modality] || s.modality}
                    </Tag>
                    <span style={{ fontWeight: 600 }}>{s.patientName}</span>
                    {(s.aiAnalysis?.cariesDetected ?? 0) > 0 && (
                      <Badge count={s.aiAnalysis?.cariesDetected}>
                        <Tag color="red">{t("dentalStudies.caries")}</Tag>
                      </Badge>
                    )}
                  </Space>
                }
                description={
                  <Space
                    style={{ fontSize: 11, color: "var(--text-secondary)" }}
                  >
                    <span>{s.deviceModel}</span>
                    <span>|</span>
                    <span>{s.fieldOfView}</span>
                    <span>|</span>
                    <span>{s.acquisitionDate}</span>
                    <span>
                      {s.segments && (
                        <Tag color="purple" style={{ fontSize: 10 }}>
                          {s.segments.length} {t("dentalStudies.segments")}
                        </Tag>
                      )}
                    </span>
                    <Tag
                      color={
                        s.quality === "Diagnostic"
                          ? "green"
                          : s.quality === "Acceptable"
                            ? "blue"
                            : "orange"
                      }
                      style={{ fontSize: 10 }}
                    >
                      {t(QUALITY_LABELS[s.quality] ?? s.quality)}
                    </Tag>
                  </Space>
                }
              />
            </List.Item>
          )}
        />
      </Card>
      <Modal
        title={
          editing
            ? `${t("dentalStudies.editTitle")} - ${editing.id}`
            : t("dentalStudies.register")
        }
        open={regOpen}
        onCancel={() => setRegOpen(false)}
        onOk={() => void handleSaveStudy()}
        confirmLoading={saving}
        width={420}
      >
        <Form
          form={regForm}
          layout="vertical"
          size="small"
          style={{ marginTop: "var(--space-2, 8px)" }}
        >
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item
                label={t("dentalStudies.patientId")}
                name="patientId"
                rules={[
                  {
                    required: true,
                    message: t("dentalStudies.patientIdRequired"),
                  },
                ]}
              >
                <Input
                  placeholder={t("w9d.dentalStudies.patientIdPlaceholder")}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                label={t("dentalStudies.patientName")}
                name="patientName"
              >
                <Input placeholder={t("dentalStudies.optional")} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                label={t("dentalStudies.modality")}
                name="modality"
                rules={[
                  {
                    required: true,
                    message: t("dentalStudies.modalityRequired"),
                  },
                ]}
              >
                <Select
                  options={[
                    { value: "CBCT", label: "CBCT" },
                    {
                      value: "Panoramic",
                      label: t("dentalStudies.modPanoramic"),
                    },
                    {
                      value: "Periapical",
                      label: t("dentalStudies.modPeriapical"),
                    },
                    { value: "Scan", label: t("dentalStudies.modScan") },
                    {
                      value: "Bitewing",
                      label: t("dentalStudies.modBitewing"),
                    },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                label={t("dentalStudies.studyDate")}
                name="studyDate"
                rules={[
                  { required: true, message: t("dentalStudies.dateRequired") },
                ]}
              >
                <DatePicker style={{ width: "100%" }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label={t("dentalStudies.region")} name="region">
                <Input placeholder={t("dentalStudies.regionPlaceholder")} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                label={t("dentalStudies.deviceModel")}
                name="deviceModel"
              >
                <Input
                  placeholder={t("w9d.dentalStudies.deviceModelPlaceholder")}
                />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item
                label={t("dentalStudies.indications")}
                name="indications"
              >
                <Input
                  placeholder={t("dentalStudies.indicationsPlaceholder")}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label={t("dentalStudies.status")} name="status">
                <Select
                  options={["acquired", "reviewed", "reported", "archived"].map(
                    (v) => ({ value: v, label: t(STATUS_LABELS[v] ?? v) }),
                  )}
                />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>
      <Modal
        title={`${t("dentalStudies.compareTitle")}: ${cmpResult?.idA ?? ""} vs ${cmpResult?.idB ?? ""}`}
        open={cmpOpen}
        onCancel={() => setCmpOpen(false)}
        footer={
          <Button onClick={() => setCmpOpen(false)}>
            {t("dentalStudies.close")}
          </Button>
        }
        width={720}
      >
        {cmpResult && (
          <>
            <Row gutter={12} style={{ marginBottom: "var(--space-3, 12px)" }}>
              <Col span={8}>
                <Card size="small">
                  <Statistic
                    title={t("dentalStudies.imageA")}
                    value={cmpResult.modalityA}
                  />
                </Card>
              </Col>
              <Col span={8}>
                <Card size="small">
                  <Statistic
                    title={t("dentalStudies.imageB")}
                    value={cmpResult.modalityB}
                  />
                </Card>
              </Col>
              {/* [G005 Wave2B P2] MSW compare 返回 {studyA, studyB, differences} 无 differenceScore → 由差异条目数派生兜底 */}
              <Col span={8}>
                <Card size="small">
                  <Statistic
                    title={t("dentalStudies.difference")}
                    value={String(
                      cmpResult.differenceScore ??
                        (Array.isArray(cmpResult.differences)
                          ? cmpResult.differences.length
                          : 0),
                    )}
                  />
                </Card>
              </Col>
            </Row>
            <DataTable
              rowKey="k"
              pagination={false}
              scroll={{ x: "max-content" }}
              dataSource={[
                {
                  k: "1",
                  label: t("dentalStudies.samePatient"),
                  a: String(cmpResult.samePatient ?? "-"),
                  b: String(cmpResult.samePatient ?? "-"),
                },
                {
                  k: "2",
                  label: t("dentalStudies.acquiredAt"),
                  a: cmpResult.diff?.acquiredA?.slice(0, 10) ?? "-",
                  b: cmpResult.diff?.acquiredB?.slice(0, 10) ?? "-",
                },
                // [v3.0.6.11-98 Wave3B P2] 差异数组完整渲染 (后端 compare 返回 differences: string[])
                ...(Array.isArray(cmpResult.differences)
                  ? cmpResult.differences.map((d: unknown, i: number) => ({
                      k: `diff-${i}`,
                      label: `${t("dentalStudies.difference")} ${i + 1}`,
                      a: "—",
                      b: String(d),
                    }))
                  : []),
              ]}
              columns={[
                {
                  title: t("dentalStudies.colItem"),
                  dataIndex: "label",
                  width: 100,
                },
                {
                  title: `${t("dentalStudies.imageA")} (${cmpResult.idA})`,
                  dataIndex: "a",
                },
                {
                  title: `${t("dentalStudies.imageB")} (${cmpResult.idB})`,
                  dataIndex: "b",
                },
              ]}
            />
          </>
        )}
      </Modal>
    </PageContainer>
  );
};
export default DentalStudiesPage;

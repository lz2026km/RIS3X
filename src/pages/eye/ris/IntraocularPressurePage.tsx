// [W3-2] 眼压测量: eyeApi 记录 CRUD + IOP 分类 (正常/偏高/高) + 24h 趋势
import EyeLateralityBadge from "@/components/eye/EyeLateralityBadge";
import IopCurveChart from "@/components/eye/IopCurveChart";
import { usePagination } from "@/hooks/usePagination";
import { eyeApi } from "@/services/api/eyeApi";
import {
  Card,
  Row,
  Col,
  InputNumber,
  Select,
  Tag,
  Button,
  message,
  Alert,
  Popconfirm,
  Empty,
  Spin,
  Space,
  Statistic,
  Progress,
} from "antd";
import {
  Droplets,
  Save,
  Trash2,
  RefreshCw,
  TrendingUp,
  Activity,
} from "lucide-react";
import React, { useState, useEffect, useCallback } from "react";
import { t } from "../../../i18n/appI18n";
import { DataTable } from "../../../components/common";
import { PageContainer } from "../../../components/common";

const DEVICE_OPTIONS = [
  { value: "nct", labelKey: "w9d.iopDevice.nct" },
  { value: "goldmann", labelKey: "w9d.iopDevice.goldmann" },
  { value: "icare", labelKey: "w9d.iopDevice.icare" },
  { value: "tonopen", labelKey: "w9d.iopDevice.tonopen" },
];

const DEVICE_LABEL: Record<string, string> = {
  nct: "w9d.iopDevice.nct",
  goldmann: "w9d.iopDevice.goldmann",
  icare: "w9d.iopDevice.icare",
  tonopen: "w9d.iopDevice.tonopen",
};

const classify = (v: number) => {
  if (v >= 25)
    return { label: t("w9d.iopClass.high"), color: "error" as const, level: 2 };
  if (v > 21)
    return {
      label: t("w9d.iopClass.elevated"),
      color: "warning" as const,
      level: 1,
    };
  return {
    label: t("w9d.iopClass.normal"),
    color: "success" as const,
    level: 0,
  };
};

const PATIENT_OPTIONS = [
  { value: "p-1001", label: "李明" },
  { value: "p-1002", label: "王芳" },
  { value: "p-1003", label: "赵刚" },
];

interface IopRecord {
  id: string;
  patientId: string;
  patientName: string;
  od: number;
  os: number;
  device: string;
  timestamp: string;
}

const IntraocularPressurePage: React.FC = () => {
  const [iop, setIop] = useState({ od: 18, os: 19 });
  const [device, setDevice] = useState("nct");
  const [patient, setPatient] = useState("p-1001");
  const [patientName, setPatientName] = useState("李明");
  const [iopRecords, setIopRecords] = useState<IopRecord[]>([]);
  const { pageData: iopPageData, pagination: iopPagination } = usePagination(
    iopRecords,
    8,
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await eyeApi.listIopRecords({ patientId: patient });
      if (res.success && Array.isArray(res.data)) {
        setIopRecords(res.data as IopRecord[]);
      } else {
        setError(res.error?.message ?? t("iop.loadFailed"));
      }
    } catch (e) {
      console.error("[IOP] load:", e);
      setError(t("iop.loadFailedRetry"));
    } finally {
      setLoading(false);
    }
  }, [patient]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await eyeApi.createIopRecord({
        patientId: patient,
        patientName,
        od: iop.od,
        os: iop.os,
        device,
      });
      if (res.success) {
        message.success(t("iop.saved"));
        void load();
      } else {
        message.error(res.error?.message ?? t("iop.saveFailed"));
      }
    } catch {
      message.error(t("iop.saveFailedRetry"));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await eyeApi.deleteIopRecord(id);
      if (res.success) {
        message.success(t("iop.deleted"));
        setIopRecords((prev) => prev.filter((r) => r.id !== id));
      } else {
        message.error(res.error?.message ?? t("iop.deleteFailed"));
      }
    } catch {
      message.error(t("iop.deleteFailed"));
    }
  };

  const chartRecords = iopRecords.map((r) => ({
    od: r.od,
    os: r.os,
    device: r.device as "nct" | "goldmann" | "icare" | "diaton" | "tonopen",
    timestamp: r.timestamp,
  }));

  const odClass = classify(iop.od);
  const osClass = classify(iop.os);
  const latest = iopRecords[0];
  const avgOd = iopRecords.length
    ? Math.round(iopRecords.reduce((s, r) => s + r.od, 0) / iopRecords.length)
    : 0;
  const avgOs = iopRecords.length
    ? Math.round(iopRecords.reduce((s, r) => s + r.os, 0) / iopRecords.length)
    : 0;

  const columns = [
    {
      title: t("iop.colTime"),
      dataIndex: "timestamp",
      key: "timestamp",
      width: 150,
      render: (v: string) => (
        <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
          {v ? v.replace("T", " ").slice(0, 16) : "-"}
        </span>
      ),
    },
    {
      title: t("iop.colPatient"),
      dataIndex: "patientName",
      key: "patientName",
      width: 80,
    },
    {
      title: t("iop.colOd"),
      dataIndex: "od",
      key: "od",
      width: 90,
      render: (v: number) => {
        const c = classify(v);
        return (
          <Space size={4}>
            <b>{v}</b>
            <Tag color={c.color} style={{ margin: 0, fontSize: 12 }}>
              {c.label}
            </Tag>
          </Space>
        );
      },
    },
    {
      title: t("iop.colOs"),
      dataIndex: "os",
      key: "os",
      width: 90,
      render: (v: number) => {
        const c = classify(v);
        return (
          <Space size={4}>
            <b>{v}</b>
            <Tag color={c.color} style={{ margin: 0, fontSize: 12 }}>
              {c.label}
            </Tag>
          </Space>
        );
      },
    },
    {
      title: t("iop.colDevice"),
      dataIndex: "device",
      key: "device",
      width: 130,
      render: (v: string) => (DEVICE_LABEL[v] ? t(DEVICE_LABEL[v]!) : v),
    },
    {
      title: t("iop.colActions"),
      key: "actions",
      width: 70,
      render: (_: unknown, r: IopRecord) => (
        <Popconfirm
          title={t("iop.deleteConfirm")}
          onConfirm={() => void handleDelete(r.id)}
        >
          <Button
            aria-label="删除"
            size="small"
            danger
            icon={<Trash2 size={12} />}
          />
        </Popconfirm>
      ),
    },
  ];

  return (
    <PageContainer
      maxWidth="full"
      padding="var(--space-4, 16px)"
      minHeight="calc(100dvh - 56px)"
      style={{ background: "var(--bg-card)" }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "var(--space-3, 12px)",
          marginBottom: "var(--space-4, 16px)",
        }}
      >
        <Droplets
          className="v4-icon"
          style={{ width: 24, height: 24, color: "var(--color-info-600)" }}
        />
        <span style={{ fontSize: 18, fontWeight: 600 }}>{t("iop.title")}</span>
        <EyeLateralityBadge eyeSide="OD" />
        <EyeLateralityBadge eyeSide="OS" />
        <Tag color="blue">NCT / Goldmann / iCare</Tag>
        <Tag color="orange">{t("iop.curveTag")}</Tag>
      </div>

      {error && (
        <Alert
          type="error"
          showIcon
          message={error}
          style={{ marginBottom: "var(--space-3, 12px)" }}
          action={
            <Button size="small" onClick={() => void load()}>
              <RefreshCw size={14} /> {t("iop.retry")}
            </Button>
          }
        />
      )}

      <Row gutter={12}>
        <Col span={8}>
          <Card
            size="small"
            title={t("iop.currentMeasurement")}
            extra={
              <Space>
                <Select
                  size="small"
                  value={patient}
                  onChange={(v) => {
                    setPatient(v);
                    const p = PATIENT_OPTIONS.find((o) => o.value === v);
                    if (p) setPatientName(p.label);
                  }}
                  options={PATIENT_OPTIONS}
                  style={{ width: 100 }}
                />
                <Button
                  aria-label="刷新"
                  size="small"
                  icon={<RefreshCw size={11} />}
                  onClick={() => void load()}
                />
              </Space>
            }
          >
            <div style={{ marginBottom: "var(--space-3, 12px)" }}>
              <div
                style={{
                  fontSize: 12,
                  color: "var(--text-secondary)",
                  marginBottom: "var(--space-1, 4px)",
                }}
              >
                {t("iop.odLabel")}
              </div>
              <InputNumber
                value={iop.od}
                onChange={(v) => setIop((s) => ({ ...s, od: v ?? 18 }))}
                min={0}
                max={80}
                style={{ width: 120 }}
              />
              <Tag
                color={odClass.color}
                style={{ marginLeft: "var(--space-2, 8px)", fontSize: 12 }}
              >
                {odClass.label}
              </Tag>
            </div>
            <div style={{ marginBottom: "var(--space-3, 12px)" }}>
              <div
                style={{
                  fontSize: 12,
                  color: "var(--text-secondary)",
                  marginBottom: "var(--space-1, 4px)",
                }}
              >
                {t("iop.osLabel")}
              </div>
              <InputNumber
                value={iop.os}
                onChange={(v) => setIop((s) => ({ ...s, os: v ?? 19 }))}
                min={0}
                max={80}
                style={{ width: 120 }}
              />
              <Tag
                color={osClass.color}
                style={{ marginLeft: "var(--space-2, 8px)", fontSize: 12 }}
              >
                {osClass.label}
              </Tag>
            </div>
            <div style={{ marginBottom: "var(--space-3, 12px)" }}>
              <div
                style={{
                  fontSize: 12,
                  color: "var(--text-secondary)",
                  marginBottom: "var(--space-1, 4px)",
                }}
              >
                {t("iop.colDevice")}
              </div>
              <Select
                value={device}
                onChange={setDevice}
                options={DEVICE_OPTIONS.map((o) => ({
                  value: o.value,
                  label: t(o.labelKey),
                }))}
                style={{ width: 160 }}
              />
            </div>
            <div
              style={{
                marginBottom: "var(--space-3, 12px)",
                fontSize: 12,
                color: "var(--text-secondary)",
              }}
            >
              {t("iop.patient")}: <Tag color="geekblue">{patientName}</Tag>
              {latest && (
                <div style={{ marginTop: "var(--space-1, 4px)" }}>
                  {t("iop.latest")}: OD {latest.od} / OS {latest.os} mmHg
                </div>
              )}
            </div>
            <Button
              type="primary"
              icon={<Save size={12} />}
              loading={saving}
              onClick={() => void handleSave()}
            >
              {t("iop.recordCurrent")}
            </Button>
          </Card>
          <Card
            size="small"
            title={
              <Space>
                <TrendingUp size={14} />
                {t("iop.avgStats")}
              </Space>
            }
            style={{ marginTop: "var(--space-3, 12px)" }}
          >
            <Row gutter={8}>
              <Col span={12}>
                <Statistic
                  title={t("iop.avgOd")}
                  value={avgOd}
                  suffix="mmHg"
                  valueStyle={{ fontSize: 18, color: classify(avgOd).color }}
                />
              </Col>
              <Col span={12}>
                <Statistic
                  title={t("iop.avgOs")}
                  value={avgOs}
                  suffix="mmHg"
                  valueStyle={{ fontSize: 18, color: classify(avgOs).color }}
                />
              </Col>
            </Row>
            <div
              style={{
                marginTop: "var(--space-2, 8px)",
                fontSize: 12,
                color: "var(--text-secondary)",
              }}
            >
              <Progress
                percent={Math.min(100, Math.round((avgOd / 30) * 100))}
                size="small"
                strokeColor={classify(avgOd).color}
                format={() => t("iop.odPeakRatio")}
              />
              <Progress
                percent={Math.min(100, Math.round((avgOs / 30) * 100))}
                size="small"
                strokeColor={classify(avgOs).color}
                format={() => t("iop.osPeakRatio")}
              />
            </div>
          </Card>
        </Col>
        <Col span={16}>
          <Card
            size="small"
            title={
              <Space>
                <Activity size={14} />
                {t("iop.curveTitle")} <Tag>{patientName}</Tag>
              </Space>
            }
            extra={
              <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                {t("iop.referenceLine")}
              </span>
            }
          >
            <IopCurveChart records={chartRecords} patientId={patientName} />
          </Card>
        </Col>
      </Row>

      <Card
        size="small"
        title={t("w9d.iop.recordTitle", { count: iopRecords.length })}
        style={{ marginTop: "var(--space-3, 12px)" }}
      >
        <Spin spinning={loading}>
          <DataTable
            rowKey="id"
            dataSource={iopPageData}
            columns={columns}
            pagination={iopPagination}
            locale={{
              emptyText: (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description={t("iop.emptyRecords")}
                />
              ),
            }}
            scroll={{ x: "max-content" }}
          />
        </Spin>
      </Card>
    </PageContainer>
  );
};

export default IntraocularPressurePage;

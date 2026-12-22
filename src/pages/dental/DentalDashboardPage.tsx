// [v3.0.6.11-60] Batch 3: 口腔运营仪表板 (dentalApi 真实数据 + loading/error)
import { dentalApi } from "../../services/api/dentalApi";
import type {
  DentalAppointmentRow,
  DentalTreatmentRow,
} from "../../services/api/dentalApi";
import { DentalPageLayout, EmptyState } from "./DentalShared";
import { t } from "../../i18n/appI18n";
import {
  Card,
  Button,
  Row,
  Col,
  Statistic,
  Space,
  Alert,
  Tag,
  Spin,
  Empty,
  List,
  message,
} from "antd";
import { DataTable, StatCard, StatCardGrid } from "../../components/common";
import { FilterBar } from "../../components/common/FilterBar";
import {
  RefreshCw,
  Calendar,
  Users,
  Scan,
  TrendingUp,
  Activity,
  Stethoscope,
} from "lucide-react";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import dayjs from "dayjs";
import type { Dayjs } from "dayjs";

interface DentalStats {
  todayPatients?: number;
  thisWeek?: number;
  avgPerDay?: number;
  revenueToday?: number;
  topTreatments?: Record<string, number>;
  examCount?: number;
  deviceCount?: number;
}
export const DentalDashboardPage: React.FC = () => {
  const [stats, setStats] = useState<DentalStats | null>(null);
  const [appointments, setAppointments] = useState<DentalAppointmentRow[]>([]);
  const [treatments, setTreatments] = useState<DentalTreatmentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshAt, setRefreshAt] = useState<Date>(new Date());
  // [v3.0.6.16-6] 治疗计划概览表筛选 (关键词/状态/时间范围)
  const [keyword, setKeyword] = useState("");
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [dateRange, setDateRange] = useState<
    [Dayjs | null, Dayjs | null] | null
  >(null);

  const filteredTreatments = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return treatments.filter((r) => {
      const matchKw =
        !kw ||
        [r.patientName, r.diagnosis, r.plan].some((v) =>
          String(v ?? "")
            .toLowerCase()
            .includes(kw),
        );
      const matchStatus =
        !filterValues.status || r.status === filterValues.status;
      let matchDate = true;
      if (dateRange && (dateRange[0] || dateRange[1])) {
        const d = dayjs(r.createdAt);
        if (!d.isValid()) matchDate = false;
        else {
          if (dateRange[0] && d.isBefore(dateRange[0].startOf("day")))
            matchDate = false;
          if (dateRange[1] && d.isAfter(dateRange[1].endOf("day")))
            matchDate = false;
        }
      }
      return matchKw && matchStatus && matchDate;
    });
  }, [treatments, keyword, filterValues, dateRange]);

  const treatmentStatusOptions = useMemo(
    () =>
      Array.from(new Set(treatments.map((r) => r.status)))
        .filter(Boolean)
        .map((v) => ({ value: String(v), label: String(v) })),
    [treatments],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [statsRes, aptRes, treatRes] = await Promise.all([
        dentalApi.getStats(),
        dentalApi.getTodayAppointments(),
        dentalApi.listTreatments({ pageSize: 50 }),
      ]);
      if (statsRes.success) setStats(statsRes.data);
      else setError(statsRes.error?.message ?? t("dentalDash.statsLoadFailed"));
      if (aptRes.success && Array.isArray(aptRes.data))
        setAppointments(aptRes.data);
      if (treatRes.success && Array.isArray(treatRes.data))
        setTreatments(treatRes.data);
      setRefreshAt(new Date());
    } catch {
      setError(t("dentalDash.networkError"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !stats) {
    return (
      <DentalPageLayout header={{ title: t("dentalDash.title") }}>
        <div
          style={{
            padding: "var(--space-10, 40px)",
            textAlign: "center",
            color: "var(--text-secondary)",
          }}
        >
          <Spin /> {t("dentalDash.loading")}
        </div>
      </DentalPageLayout>
    );
  }
  if (!stats && !loading) {
    return (
      <DentalPageLayout header={{ title: t("dentalDash.title") }}>
        <EmptyState
          tip={t("dentalDash.noStats")}
          onCreate={() => void load()}
          createLabel={t("dentalDash.reload")}
        />
      </DentalPageLayout>
    );
  }
  const topTreat = stats?.topTreatments || {};
  const todayDone = appointments.filter(
    (a) =>
      a.state === "DONE" || a.state === "completed" || a.status === "completed",
  ).length;

  return (
    <DentalPageLayout
      header={{
        title: t("dentalDash.title"),
        extra: (
          <Space>
            <Tag color="cyan">v3.0.6.11-60</Tag>
            <Button
              size="small"
              icon={<RefreshCw size={14} />}
              onClick={() => void load()}
              loading={loading}
            >
              {t("dentalDash.refresh")}
            </Button>
          </Space>
        ),
      }}
    >
      {error && (
        <Alert
          type="error"
          showIcon
          message={error}
          style={{ marginBottom: "var(--space-3, 12px)" }}
          action={
            <Button size="small" onClick={() => void load()}>
              <RefreshCw size={14} /> {t("dentalDash.retry")}
            </Button>
          }
        />
      )}

      <Spin spinning={loading}>
        <StatCardGrid
          minWidth={200}
          gap={12}
          style={{ marginBottom: "var(--space-4, 16px)" }}
        >
          <StatCard
            title={t("dentalDash.todayPatients")}
            value={stats?.todayPatients ?? 0}
            icon={<Users size={14} />}
          />
          <StatCard
            title={t("dentalDash.weekPatients")}
            value={stats?.thisWeek ?? 0}
            icon={<TrendingUp size={14} />}
          />
          <StatCard
            title={t("dentalDash.revenueToday")}
            prefix="¥"
            value={stats?.revenueToday ?? 0}
          />
          <StatCard
            title={t("dentalDash.inTreatment")}
            value={treatments.length}
            icon={<Stethoscope size={14} />}
          />
          <StatCard
            title={t("dentalDash.todayAppointments")}
            value={appointments.length}
            icon={<Calendar size={14} />}
          />
          <StatCard
            title={t("dentalDash.completed")}
            value={todayDone}
            icon={<Activity size={14} />}
            color="success"
          />
          <StatCard
            title={t("dentalDash.todayExams")}
            value={stats?.examCount ?? "-"}
            icon={<Scan size={14} />}
          />
          <StatCard
            title={t("dentalDash.devices")}
            value={stats?.deviceCount ?? "-"}
            icon={<Activity size={14} />}
          />
        </StatCardGrid>
      </Spin>

      <Row gutter={[12, 12]} style={{ marginBottom: "var(--space-4, 16px)" }}>
        <Col xs={24} md={12}>
          <Card
            size="small"
            title={t("dentalDash.topTreatments")}
            extra={
              <Tag>
                {t("dentalDash.caseCount", {
                  count: Object.values(topTreat).reduce(
                    (a, b) => a + (b ?? 0),
                    0,
                  ),
                })}
              </Tag>
            }
          >
            <Row gutter={8}>
              {Object.entries(topTreat).map(([key, value]) => (
                <Col
                  span={8}
                  key={key}
                  style={{ marginBottom: "var(--space-2, 8px)" }}
                >
                  <Statistic title={key} value={value ?? 0} />
                </Col>
              ))}
            </Row>
          </Card>
        </Col>
        <Col xs={24} md={12}>
          <Card
            size="small"
            title={t("dentalDash.todaySchedule")}
            extra={
              <Tag>
                {t("dentalDash.recordCount", { count: appointments.length })}
              </Tag>
            }
          >
            {appointments.length === 0 ? (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={t("dentalDash.noAppointmentsToday")}
              />
            ) : (
              <List
                size="small"
                dataSource={appointments.slice(0, 8)}
                renderItem={(a: DentalAppointmentRow) => (
                  <List.Item>
                    <Space>
                      <Tag color="blue">
                        {String(
                          a.dentistName ?? a.dentist ?? t("dentalDash.doctor"),
                        )}
                      </Tag>
                      <span>
                        {String(
                          a.patientName ?? a.patient ?? t("dentalDash.patient"),
                        )}
                      </span>
                      <span
                        style={{ fontSize: 12, color: "var(--text-secondary)" }}
                      >
                        {String(a.scheduledAt ?? a.time ?? "")}
                      </span>
                    </Space>
                    <Tag
                      color={a.state === "SCHEDULED" ? "processing" : "success"}
                    >
                      {String(a.state ?? a.status ?? "SCHEDULED")}
                    </Tag>
                  </List.Item>
                )}
              />
            )}
          </Card>
        </Col>
      </Row>

      <Card
        size="small"
        title={t("dentalDash.treatmentPlanOverview")}
        extra={
          <Button
            size="small"
            onClick={() => {
              void load();
              message.info(t("dentalDash.treatmentDataRefreshed"));
            }}
          >
            {t("dentalDash.refresh")}
          </Button>
        }
      >
        <FilterBar
          searchPlaceholder="搜索患者/诊断/计划..."
          searchValue={keyword}
          onSearchChange={setKeyword}
          dateRange={{ value: dateRange, onChange: setDateRange }}
          filters={[
            {
              key: "status",
              label: t("dentalShared.status"),
              options: treatmentStatusOptions,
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
          summary={`共 ${filteredTreatments.length} 条`}
        />
        <DataTable
          dataSource={filteredTreatments.slice(0, 8)}
          rowKey="id"
          pagination={false}
          columns={[
            { title: t("dentalShared.patient"), dataIndex: "patientName" },
            { title: t("dentalShared.diagnosis"), dataIndex: "diagnosis" },
            { title: t("dentalShared.plan"), dataIndex: "plan" },
            {
              title: t("dentalShared.cost"),
              dataIndex: "cost",
              render: (v: number) => `¥${v ?? "-"}`,
            },
            {
              title: t("dentalShared.status"),
              dataIndex: "status",
              render: (s: string) => (
                <Tag
                  color={
                    s === "Completed"
                      ? "green"
                      : s === "InProgress"
                        ? "orange"
                        : "default"
                  }
                >
                  {s === "Completed"
                    ? t("dentalShared.statusCompleted")
                    : s === "InProgress"
                      ? t("dentalShared.statusInProgress")
                      : (s ?? "-")}
                </Tag>
              ),
            },
          ]}
          scroll={{ x: "max-content" }}
        />
      </Card>

      <Alert
        title={t("dentalDash.dataUpdatedAt", {
          time: refreshAt.toLocaleTimeString("zh-CN"),
        })}
        type="success"
        showIcon
        style={{ marginTop: "var(--space-4, 16px)" }}
      />
    </DentalPageLayout>
  );
};

export default DentalDashboardPage;

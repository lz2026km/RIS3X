/**
 * G005 RIS v3.0.5.1 - R3.QUALITY.101-135 DefectLibrary 缺陷库
 *
 * 20 点: 缺陷分类 / 缺陷模板 / 缺陷记录 / 缺陷统计 / 严重度分级
 */
import { DEFECT_CATEGORIES } from "../../../../data/defectLibraryMock";
import { defectService } from "../../../../services/quality/defectService";
import { qualityScoringCenterApi } from "../../../../services/api/qualityScoringCenterApi";
import type { DefectCategory } from "../../../../services/api/qualityScoringCenterApi";
import type {
  DefectDetail,
  DefectSeverityLevel,
  DefectStatus,
  DefectFilter,
} from "../../../../types/R3/R3.DEFECT";
import type { DefectCategoryCode } from "../../../../types/R3/R3.QUALITY";
import {
  Card,
  Tag,
  Space,
  Row,
  Col,
  Statistic,
  Input,
  Select,
  List,
  Button,
  Modal,
  message,
  Empty,
  Tabs,
  Drawer,
  Tooltip,
  Badge,
} from "antd";
import {
  AlertOctagon,
  Search,
  Edit,
  Trash2,
  Plus,
  BarChart3,
  BookOpen,
  Tag as TagIcon,
  Filter,
  FileText,
  Star,
  Activity,
} from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import { Inbox, SearchX } from "lucide-react";
import { t } from "../../../../i18n/appI18n";

const SEVERITY_META: Record<
  DefectSeverityLevel,
  { color: string; label: string; rank: number }
> = {
  minor: { color: "gold", label: t("defectLibrary.severity.minor"), rank: 1 },
  major: { color: "orange", label: t("defectLibrary.severity.major"), rank: 2 },
  critical: {
    color: "red",
    label: t("defectLibrary.severity.critical"),
    rank: 3,
  },
};

const STATUS_META: Record<DefectStatus, { color: string; label: string }> = {
  active: { color: "green", label: t("defectLibrary.status.active") },
  deprecated: { color: "default", label: t("defectLibrary.status.deprecated") },
  draft: { color: "blue", label: t("defectLibrary.status.draft") },
  reviewing: { color: "purple", label: t("defectLibrary.status.reviewing") },
};

// [G005] 编辑/新增缺陷弹窗受控表单 (原 9 个 defaultValue 输入的取值会被静默丢弃)
interface DefectDraft {
  code: string;
  name: string;
  category: DefectCategoryCode;
  severity: DefectSeverityLevel;
  sla: number;
  trainingRequired: "yes" | "no";
  description: string;
  solution: string;
  examples: string;
}

// 本地严重度 → 后端 defect-library 严重度 (PATCH /defect-library/items/:id)
const SEVERITY_TO_API: Record<
  DefectSeverityLevel,
  "low" | "medium" | "high" | "critical"
> = {
  minor: "low",
  major: "medium",
  critical: "critical",
};

const createDraft = (): DefectDraft => ({
  code: "",
  name: "",
  category: DEFECT_CATEGORIES[0]?.code ?? "DSC",
  severity: "major",
  sla: 24,
  trainingRequired: "no",
  description: "",
  solution: "",
  examples: "",
});

export const DefectLibrary: React.FC<{ onSelect?: (code: string) => void }> = ({
  onSelect,
}) => {
  const [defects, setDefects] = useState<DefectDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<DefectCategoryCode | "all">("all");
  const [severity, setSeverity] = useState<DefectSeverityLevel | "all">("all");
  const [status, setStatus] = useState<DefectStatus | "all">("all");
  const [customOnly, setCustomOnly] = useState(false);
  const [editModal, setEditModal] = useState(false);
  const [editing, setEditing] = useState<DefectDetail | null>(null);
  const [detailDrawer, setDetailDrawer] = useState<DefectDetail | null>(null);
  const [activeTab, setActiveTab] = useState<"list" | "template" | "stats">(
    "list",
  );
  const [draft, setDraft] = useState<DefectDraft>(createDraft);
  const [saving, setSaving] = useState(false);
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [catLoading, setCatLoading] = useState(false);
  const [catList, setCatList] = useState<DefectCategory[]>([]);
  const [catSaving, setCatSaving] = useState(false);
  const [catDraft, setCatDraft] = useState({
    code: "",
    name: "",
    nameEn: "",
    description: "",
  });

  const load = async () => {
    setLoading(true);
    try {
      const filter: DefectFilter = {
        search: search || undefined,
        category: category === "all" ? undefined : category,
        severity: severity === "all" ? undefined : severity,
        status: status === "all" ? undefined : status,
        customOnly: customOnly || undefined,
      };
      const data = await defectService.listDefects(filter);
      setDefects(data);
    } catch (e) {
      message.error(t("defectLibrary.loadFailed"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, severity, status, customOnly]);

  const stats = useMemo(
    () => ({
      total: defects.length,
      active: defects.filter((d) => d.isActive).length,
      custom: defects.filter((d) => d.customDefect).length,
      critical: defects.filter((d) => d.severity === "critical").length,
      totalHits: defects.reduce((s, d) => s + d.count, 0),
      avgFix:
        defects.length > 0
          ? (defects.reduce((s, d) => s + d.sla, 0) / defects.length).toFixed(1)
          : "0",
    }),
    [defects],
  );

  const byCategory = useMemo(() => {
    const m: Record<string, number> = {};
    defects.forEach((d) => {
      m[d.category] = (m[d.category] ?? 0) + d.count;
    });
    return m;
  }, [defects]);

  const handleDelete = (target: DefectDetail) => {
    Modal.confirm({
      title: t("defectLibrary.deleteConfirmTitle"),
      content: t("w9e.defectLibrary.deleteConfirm", { code: target.code }),
      okText: t("defectLibrary.delete"),
      okType: "danger",
      cancelText: t("defectLibrary.cancel"),
      onOk: async () => {
        const res = await defectService.deleteDefect(target.id);
        if (res.ok) {
          message.success(t("defectLibrary.deleted") + target.code);
          setDefects((prev) => prev.filter((x) => x.id !== target.id));
        } else {
          message.error(res.message ?? t("defectLibrary.deleteFailed"));
        }
      },
    });
  };

  const openCreate = () => {
    setEditing(null);
    setDraft(createDraft());
    setEditModal(true);
  };

  const openEdit = (d: DefectDetail) => {
    setEditing(d);
    setDraft({
      code: d.code,
      name: d.name,
      category: d.category,
      severity: d.severity,
      sla: d.sla,
      trainingRequired: d.trainingRequired ? "yes" : "no",
      description: d.description,
      solution: d.solution,
      examples: d.examples.join("；"),
    });
    setEditModal(true);
  };

  const splitExamples = (value: string) =>
    value
      .split("；")
      .map((s) => s.trim())
      .filter(Boolean);

  const loadCategories = async () => {
    setCatLoading(true);
    try {
      const res = await qualityScoringCenterApi.listDefectCategories();
      if (res.success) {
        setCatList(res.data ?? []);
      } else {
        message.error(res.error?.message ?? t("orphanEp.defectCat.loadFailed"));
      }
    } catch (e) {
      message.error(
        e instanceof Error ? e.message : t("orphanEp.defectCat.loadFailed"),
      );
    } finally {
      setCatLoading(false);
    }
  };

  const openCategoryManager = () => {
    setCatDraft({ code: "", name: "", nameEn: "", description: "" });
    setCatModalOpen(true);
    void loadCategories();
  };

  const handleCreateCategory = async () => {
    if (!catDraft.code.trim()) {
      message.warning(t("orphanEp.defectCat.codeRequired"));
      return;
    }
    if (!catDraft.name.trim()) {
      message.warning(t("orphanEp.defectCat.nameRequired"));
      return;
    }
    setCatSaving(true);
    try {
      const res = await qualityScoringCenterApi.createDefectCategory({
        code: catDraft.code.trim(),
        name: catDraft.name.trim(),
        nameEn: catDraft.nameEn.trim() || undefined,
        description: catDraft.description.trim() || undefined,
      });
      if (res.success) {
        message.success(t("orphanEp.defectCat.created"));
        setCatDraft({ code: "", name: "", nameEn: "", description: "" });
        await loadCategories();
      } else {
        message.error(
          res.error?.message ?? t("orphanEp.defectCat.createFailed"),
        );
      }
    } catch (e) {
      message.error(
        e instanceof Error ? e.message : t("orphanEp.defectCat.createFailed"),
      );
    } finally {
      setCatSaving(false);
    }
  };

  // [G005] 保存缺陷: 编辑走真实接口 PATCH /defect-library/items/:id (后端 defect-library 模块);
  //   接口成功 → 同步本地列表; 接口不可用 → 保留本地修改并如实提示 (不谎称已写入后端)。
  //   新增无对应 wrapper → 仅本地缺陷库生效 (与 defectService 数据源一致)。
  const handleSave = async () => {
    if (saving || !draft.name.trim() || (!editing && !draft.code.trim()))
      return;
    setSaving(true);
    try {
      if (editing) {
        const target = editing;
        const res = await qualityScoringCenterApi.updateDefectItem(target.id, {
          name: draft.name.trim(),
          categoryCode: draft.category,
          severity: SEVERITY_TO_API[draft.severity],
          description: draft.description,
        });
        setDefects((prev) =>
          prev.map((d) =>
            d.id === target.id
              ? {
                  ...d,
                  name: draft.name.trim(),
                  category: draft.category,
                  severity: draft.severity,
                  sla: draft.sla,
                  trainingRequired: draft.trainingRequired === "yes",
                  description: draft.description,
                  solution: draft.solution,
                  examples: splitExamples(draft.examples),
                  updatedAt: new Date().toISOString(),
                }
              : d,
          ),
        );
        if (res.success) {
          message.success(t("defectLibrary.saved"));
        } else {
          message.warning(
            `${res.error?.message ?? "后端更新失败"}, 修改已在本地生效`,
          );
        }
      } else {
        const now = new Date().toISOString();
        const created: DefectDetail = {
          id: `defect-${Date.now()}`,
          code: draft.code.trim().toUpperCase(),
          name: draft.name.trim(),
          nameEn: "",
          category: draft.category,
          severity: draft.severity,
          description: draft.description,
          descriptionEn: "",
          examples: splitExamples(draft.examples),
          solution: draft.solution,
          solutionEn: "",
          references: [],
          count: 0,
          isActive: true,
          customDefect: true,
          level: 2,
          tags: [],
          createdBy: "current-user",
          createdAt: now,
          updatedAt: now,
          sla: draft.sla,
          trainingRequired: draft.trainingRequired === "yes",
        };
        setDefects((prev) => [created, ...prev]);
        message.success(t("defectLibrary.saved"));
      }
      setEditModal(false);
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      data-testid="defect-library"
      role="region"
      aria-label={t("defectLibrary.title")}
    >
      <div
        style={{
          background:
            "linear-gradient(135deg, #7f1d1d 0%, var(--color-error-600) 100%)",
          color: "#fff",
          padding: "12px 16px",
          borderRadius: 8,
          marginBottom: "var(--space-3, 12px)",
        }}
      >
        <Space style={{ width: "100%", justifyContent: "space-between" }}>
          <Space>
            <AlertOctagon size={18} />
            <strong style={{ fontSize: 16 }}>{t("defectLibrary.title")}</strong>
            <Tag color="purple">R3.QUALITY.101-135</Tag>
            <Tag color="cyan">
              {DEFECT_CATEGORIES.length} {t("defectLibrary.categoryUnit")}
            </Tag>
          </Space>
          <Space>
            <Button
              size="small"
              icon={<TagIcon size={12} />}
              onClick={openCategoryManager}
            >
              {t("orphanEp.defectCat.manage")}
            </Button>
            <Button size="small" icon={<Plus size={12} />} onClick={openCreate}>
              {t("defectLibrary.addDefect")}
            </Button>
            <Button
              size="small"
              icon={<BarChart3 size={12} />}
              onClick={() => setActiveTab("stats")}
            >
              {t("defectLibrary.stats")}
            </Button>
          </Space>
        </Space>
        <Row gutter={12} style={{ marginTop: "var(--space-3, 12px)" }}>
          <Col span={4}>
            <Statistic
              title={
                <span style={{ color: "#fff" }}>
                  {t("defectLibrary.totalDefects")}
                </span>
              }
              value={stats.total}
              styles={{ content: { color: "#fff", fontSize: 18 } }}
              prefix={<BookOpen size={14} />}
            />
          </Col>
          <Col span={4}>
            <Statistic
              title={
                <span style={{ color: "#fff" }}>
                  {t("defectLibrary.status.active")}
                </span>
              }
              value={stats.active}
              styles={{ content: { color: "#fff", fontSize: 18 } }}
              prefix={<TagIcon size={14} />}
            />
          </Col>
          <Col span={4}>
            <Statistic
              title={
                <span style={{ color: "#fff" }}>
                  {t("defectLibrary.custom")}
                </span>
              }
              value={stats.custom}
              styles={{ content: { color: "#fff", fontSize: 18 } }}
            />
          </Col>
          <Col span={4}>
            <Statistic
              title={
                <span style={{ color: "#fff" }}>
                  {t("defectLibrary.severity.critical")}
                </span>
              }
              value={stats.critical}
              styles={{ content: { color: "#fca5a5", fontSize: 18 } }}
              prefix={<AlertOctagon size={14} />}
            />
          </Col>
          <Col span={4}>
            <Statistic
              title={
                <span style={{ color: "#fff" }}>
                  {t("defectLibrary.totalHits")}
                </span>
              }
              value={stats.totalHits}
              styles={{ content: { color: "#fff", fontSize: 18 } }}
              prefix={<Activity size={14} />}
            />
          </Col>
          <Col span={4}>
            <Statistic
              title={
                <span style={{ color: "#fff" }}>
                  {t("defectLibrary.avgSla")}
                </span>
              }
              value={stats.avgFix}
              styles={{ content: { color: "#fff", fontSize: 18 } }}
              prefix={<Star size={14} />}
            />
          </Col>
        </Row>
      </div>

      <Tabs
        activeKey={activeTab}
        onChange={(k) => setActiveTab(k as "list" | "template" | "stats")}
        items={[
          {
            key: "list",
            label: (
              <span>
                <FileText size={12} /> {t("defectLibrary.tab.records")}
              </span>
            ),
          },
          {
            key: "template",
            label: (
              <span>
                <BookOpen size={12} /> {t("defectLibrary.tab.template")}
              </span>
            ),
          },
          {
            key: "stats",
            label: (
              <span>
                <BarChart3 size={12} /> {t("defectLibrary.tab.stats")}
              </span>
            ),
          },
        ]}
      />

      <Card size="small" style={{ marginBottom: "var(--space-2, 8px)" }}>
        <Space wrap>
          <Input
            prefix={<Search size={12} />}
            placeholder={t("defectLibrary.searchPlaceholder")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onPressEnter={load}
            style={{ width: 240 }}
            aria-label={t("defectLibrary.searchAria")}
          />
          <Select
            value={category}
            onChange={setCategory}
            style={{ width: 150 }}
            options={[
              { value: "all", label: t("defectLibrary.allCategories") },
              ...DEFECT_CATEGORIES.map((c) => ({
                value: c.code,
                label: c.name,
              })),
            ]}
            aria-label={t("defectLibrary.categoryFilter")}
          />
          <Select
            value={severity}
            onChange={setSeverity}
            style={{ width: 120 }}
            options={[
              { value: "all", label: t("defectLibrary.allSeverities") },
              { value: "minor", label: t("defectLibrary.severity.minor") },
              { value: "major", label: t("defectLibrary.severity.major") },
              {
                value: "critical",
                label: t("defectLibrary.severity.critical"),
              },
            ]}
            aria-label={t("defectLibrary.severityFilter")}
          />
          <Select
            value={status}
            onChange={setStatus}
            style={{ width: 120 }}
            options={[
              { value: "all", label: t("defectLibrary.allStatus") },
              { value: "active", label: t("defectLibrary.status.active") },
              {
                value: "deprecated",
                label: t("defectLibrary.statusDeprecatedShort"),
              },
              { value: "draft", label: t("defectLibrary.status.draft") },
              {
                value: "reviewing",
                label: t("defectLibrary.status.reviewing"),
              },
            ]}
            aria-label={t("defectLibrary.statusFilter")}
          />
          <Button
            size="small"
            type={customOnly ? "primary" : "default"}
            onClick={() => setCustomOnly(!customOnly)}
            icon={<Filter size={12} />}
          >
            {t("defectLibrary.customOnly")}
          </Button>
          <Button size="small" onClick={load} type="primary">
            {t("defectLibrary.query")}
          </Button>
          <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
            {t("defectLibrary.showing")} {defects.length}{" "}
            {t("defectLibrary.itemsUnit")}
          </span>
        </Space>
      </Card>

      {activeTab === "list" && (
        <List
          loading={loading}
          dataSource={defects}
          locale={{
            emptyText: (
              <Empty
                image={<SearchX size={48} style={{ opacity: 0.4 }} />}
                description={t("defectLibrary.noMatch")}
              />
            ),
          }}
          style={{
            background: "var(--bg-card)",
            borderRadius: 8,
            padding: "var(--space-1, 4px)",
            maxHeight: 600,
            overflowY: "auto",
          }}
          renderItem={(d) => {
            const sm = SEVERITY_META[d.severity];
            const cat = DEFECT_CATEGORIES.find((c) => c.code === d.category);
            return (
              <List.Item
                key={d.id}
                data-testid={`defect-${d.code}`}
                style={{
                  padding: 10,
                  marginBottom: "var(--space-1, 4px)",
                  background: d.isActive
                    ? "var(--bg-card)"
                    : "var(--bg-primary)",
                  borderRadius: 6,
                  border: "1px solid var(--border-color)",
                  cursor: "pointer",
                }}
                onClick={() => setDetailDrawer(d)}
              >
                <List.Item.Meta
                  title={
                    <Space wrap>
                      <Badge
                        count={sm.rank}
                        showZero={false}
                        color={sm.color}
                      />
                      <Tag color={sm.color}>{sm.label}</Tag>
                      <strong>{d.name}</strong>
                      <Tag>{d.code}</Tag>
                      {cat && (
                        <Tag color="blue">
                          {cat.icon} {cat.name}
                        </Tag>
                      )}
                      {d.customDefect && (
                        <Tag color="purple">{t("defectLibrary.custom")}</Tag>
                      )}
                      {!d.isActive && (
                        <Tag color="default">
                          {t("defectLibrary.status.deprecated")}
                        </Tag>
                      )}
                      {d.trainingRequired && (
                        <Tag color="orange">
                          {t("defectLibrary.trainingRequired")}
                        </Tag>
                      )}
                    </Space>
                  }
                  description={
                    <div>
                      <div
                        style={{ fontSize: 12, color: "var(--text-secondary)" }}
                      >
                        {d.description}
                      </div>
                      {d.examples.length > 0 && (
                        <div
                          style={{
                            fontSize: 12,
                            color: "var(--text-muted)",
                            marginTop: "var(--space-1, 4px)",
                          }}
                        >
                          {t("defectLibrary.examplesPrefix")}
                          {d.examples.join("；")}
                        </div>
                      )}
                      <div
                        style={{
                          fontSize: 12,
                          color: "var(--color-info-600)",
                          marginTop: "var(--space-1, 4px)",
                        }}
                      >
                        {t("defectLibrary.solutionPrefix")}
                        {d.solution}
                      </div>
                      <div
                        style={{
                          fontSize: 12,
                          color: "var(--text-muted)",
                          marginTop: "var(--space-1, 4px)",
                        }}
                      >
                        {t("defectLibrary.trigger")} {d.count}{" "}
                        {t("defectLibrary.timesUnit")} ·{" "}
                        {t("defectLibrary.remediationSla")} {d.sla}h ·{" "}
                        {t("defectLibrary.updated")}{" "}
                        {new Date(d.updatedAt).toLocaleDateString()}
                        {d.tags.length > 0 &&
                          t("w9e.defectLibrary.tagsPrefix", {
                            tags: d.tags.join(", "),
                          })}
                      </div>
                    </div>
                  }
                />
                <Space onClick={(e) => e.stopPropagation()}>
                  <Tooltip title={t("defectLibrary.detail")}>
                    <Button
                      aria-label="查看详情"
                      size="small"
                      icon={<FileText size={10} />}
                      onClick={() => {
                        setDetailDrawer(d);
                        onSelect?.(d.code);
                      }}
                    />
                  </Tooltip>
                  <Button
                    size="small"
                    icon={<Edit size={10} />}
                    onClick={() => openEdit(d)}
                  >
                    {t("defectLibrary.edit")}
                  </Button>
                  {d.customDefect && (
                    <Button
                      size="small"
                      danger
                      icon={<Trash2 size={10} />}
                      onClick={() => handleDelete(d)}
                    >
                      {t("defectLibrary.delete")}
                    </Button>
                  )}
                </Space>
              </List.Item>
            );
          }}
        />
      )}

      {activeTab === "template" && (
        <Row gutter={[12, 12]}>
          {DEFECT_CATEGORIES.slice(0, 6).map((cat) => {
            const items = defects
              .filter((d) => d.category === cat.code)
              .slice(0, 4);
            return (
              <Col span={8} key={cat.code}>
                <Card
                  size="small"
                  title={
                    <Space>
                      <span style={{ fontSize: 16 }}>{cat.icon}</span>
                      <strong style={{ color: cat.color }}>{cat.name}</strong>
                      <Tag>{cat.code}</Tag>
                    </Space>
                  }
                  extra={
                    <Tag color="cyan">
                      {items.length} {t("defectLibrary.templatesUnit")}
                    </Tag>
                  }
                >
                  {items.length === 0 ? (
                    <Empty
                      image={<Inbox size={48} style={{ opacity: 0.4 }} />}
                      description={t("defectLibrary.noTemplateInCategory")}
                    />
                  ) : (
                    <Space
                      orientation="vertical"
                      style={{ width: "100%" }}
                      size={6}
                    >
                      {items.map((d) => (
                        <div
                          key={d.id}
                          style={{
                            padding: 6,
                            background: "var(--bg-primary)",
                            borderRadius: 4,
                            borderLeft: `3px solid ${cat.color}`,
                          }}
                        >
                          <Space>
                            <Tag color={SEVERITY_META[d.severity].color}>
                              {SEVERITY_META[d.severity].label}
                            </Tag>
                            <span style={{ fontSize: 12, fontWeight: 600 }}>
                              {d.name}
                            </span>
                          </Space>
                          <div
                            style={{
                              fontSize: 12,
                              color: "var(--text-muted)",
                              marginTop: 2,
                            }}
                          >
                            {t("defectLibrary.templatePrefix")}
                            {d.solution}
                          </div>
                        </div>
                      ))}
                    </Space>
                  )}
                </Card>
              </Col>
            );
          })}
        </Row>
      )}

      {activeTab === "stats" && (
        <Row gutter={[12, 12]}>
          <Col span={14}>
            <Card size="small" title={t("defectLibrary.byCategory")}>
              <Space orientation="vertical" style={{ width: "100%" }} size={8}>
                {DEFECT_CATEGORIES.map((cat) => {
                  const c = byCategory[cat.code] ?? 0;
                  const max = Math.max(1, ...Object.values(byCategory));
                  return (
                    <div key={cat.code}>
                      <Space
                        style={{
                          width: "100%",
                          justifyContent: "space-between",
                        }}
                      >
                        <Space>
                          <span>{cat.icon}</span>
                          <span style={{ fontSize: 12 }}>{cat.name}</span>
                          <Tag>{cat.code}</Tag>
                        </Space>
                        <strong>
                          {c} {t("defectLibrary.timesUnit")}
                        </strong>
                      </Space>
                      <div
                        style={{
                          height: 6,
                          background: "var(--border-light)",
                          borderRadius: 3,
                          marginTop: "var(--space-1, 4px)",
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            width: ((c / max) * 100).toFixed(1) + "%",
                            height: "100%",
                            background: cat.color,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </Space>
            </Card>
          </Col>
          <Col span={10}>
            <Card size="small" title={t("defectLibrary.bySeverity")}>
              <Space orientation="vertical" style={{ width: "100%" }}>
                {(["critical", "major", "minor"] as DefectSeverityLevel[]).map(
                  (s) => {
                    const c = defects.filter((d) => d.severity === s).length;
                    return (
                      <Card
                        key={s}
                        size="small"
                        style={{ background: SEVERITY_META[s].color + "10" }}
                      >
                        <Space
                          style={{
                            width: "100%",
                            justifyContent: "space-between",
                          }}
                        >
                          <Tag color={SEVERITY_META[s].color}>
                            {SEVERITY_META[s].label}
                          </Tag>
                          <strong>
                            {c} {t("defectLibrary.entriesUnit")}
                          </strong>
                        </Space>
                      </Card>
                    );
                  },
                )}
              </Space>
            </Card>
            <Card
              size="small"
              title={t("defectLibrary.top5")}
              style={{ marginTop: "var(--space-3, 12px)" }}
            >
              <List
                size="small"
                dataSource={[...defects]
                  .sort((a, b) => b.count - a.count)
                  .slice(0, 5)}
                renderItem={(d, i) => (
                  <List.Item>
                    <Space>
                      <Tag color="red">{i + 1}</Tag>
                      <span style={{ fontSize: 12 }}>{d.name}</span>
                    </Space>
                    <strong>{d.count}</strong>
                  </List.Item>
                )}
              />
            </Card>
          </Col>
        </Row>
      )}

      <Modal
        title={
          editing
            ? `${t("defectLibrary.editDefectTitle")} - ${editing.code}`
            : t("defectLibrary.createDefectTitle")
        }
        open={editModal}
        onCancel={() => {
          setEditModal(false);
          setEditing(null);
        }}
        onOk={() => {
          void handleSave();
        }}
        confirmLoading={saving}
        okButtonProps={{
          disabled:
            saving || !draft.name.trim() || (!editing && !draft.code.trim()),
        }}
        okText={t("defectLibrary.save")}
        cancelText={t("defectLibrary.cancel")}
        width={720}
      >
        <Space orientation="vertical" style={{ width: "100%" }} size={10}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "var(--space-3, 12px)",
            }}
          >
            <div>
              <div
                style={{ marginBottom: "var(--space-1, 4px)", fontSize: 12 }}
              >
                {t("defectLibrary.field.code")}
              </div>
              <Input
                value={draft.code}
                onChange={(e) => setDraft({ ...draft, code: e.target.value })}
                disabled={!!editing}
                placeholder={t("defectLibrary.codePlaceholder")}
              />
            </div>
            <div>
              <div
                style={{ marginBottom: "var(--space-1, 4px)", fontSize: 12 }}
              >
                {t("defectLibrary.field.name")}
              </div>
              <Input
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                placeholder={t("defectLibrary.namePlaceholder")}
              />
            </div>
            <div>
              <div
                style={{ marginBottom: "var(--space-1, 4px)", fontSize: 12 }}
              >
                {t("defectLibrary.field.category")}
              </div>
              <Select
                value={draft.category}
                onChange={(v) =>
                  setDraft({ ...draft, category: v as DefectCategoryCode })
                }
                options={DEFECT_CATEGORIES.map((c) => ({
                  value: c.code,
                  label: c.name,
                }))}
                style={{ width: "100%" }}
              />
            </div>
            <div>
              <div
                style={{ marginBottom: "var(--space-1, 4px)", fontSize: 12 }}
              >
                {t("defectLibrary.field.severity")}
              </div>
              <Select
                value={draft.severity}
                onChange={(v) =>
                  setDraft({ ...draft, severity: v as DefectSeverityLevel })
                }
                options={[
                  { value: "minor", label: t("defectLibrary.severity.minor") },
                  { value: "major", label: t("defectLibrary.severity.major") },
                  {
                    value: "critical",
                    label: t("defectLibrary.severity.critical"),
                  },
                ]}
                style={{ width: "100%" }}
              />
            </div>
            <div>
              <div
                style={{ marginBottom: "var(--space-1, 4px)", fontSize: 12 }}
              >
                {t("defectLibrary.field.slaHours")}
              </div>
              <Input
                type="number"
                value={draft.sla}
                onChange={(e) =>
                  setDraft({ ...draft, sla: Number(e.target.value) || 0 })
                }
              />
            </div>
            <div>
              <div
                style={{ marginBottom: "var(--space-1, 4px)", fontSize: 12 }}
              >
                {t("defectLibrary.field.trainingRequired")}
              </div>
              <Select
                value={draft.trainingRequired}
                onChange={(v) =>
                  setDraft({ ...draft, trainingRequired: v as "yes" | "no" })
                }
                options={[
                  { value: "yes", label: t("defectLibrary.yes") },
                  { value: "no", label: t("defectLibrary.no") },
                ]}
                style={{ width: "100%" }}
              />
            </div>
          </div>
          <div>
            <div style={{ marginBottom: "var(--space-1, 4px)", fontSize: 12 }}>
              {t("defectLibrary.field.description")}
            </div>
            <Input.TextArea
              value={draft.description}
              onChange={(e) =>
                setDraft({ ...draft, description: e.target.value })
              }
              rows={2}
            />
          </div>
          <div>
            <div style={{ marginBottom: "var(--space-1, 4px)", fontSize: 12 }}>
              {t("defectLibrary.field.solution")}
            </div>
            <Input.TextArea
              value={draft.solution}
              onChange={(e) => setDraft({ ...draft, solution: e.target.value })}
              rows={2}
            />
          </div>
          <div>
            <div style={{ marginBottom: "var(--space-1, 4px)", fontSize: 12 }}>
              {t("defectLibrary.field.examples")}
            </div>
            <Input
              value={draft.examples}
              onChange={(e) => setDraft({ ...draft, examples: e.target.value })}
            />
          </div>
        </Space>
      </Modal>

      <Drawer
        title={
          detailDrawer ? `${detailDrawer.name} (${detailDrawer.code})` : ""
        }
        open={!!detailDrawer}
        onClose={() => setDetailDrawer(null)}
        width={420}
      >
        {detailDrawer && (
          <Space orientation="vertical" style={{ width: "100%" }} size={12}>
            <Space>
              <Tag color={SEVERITY_META[detailDrawer.severity].color}>
                {SEVERITY_META[detailDrawer.severity].label}
              </Tag>
              <Tag
                color={
                  STATUS_META[detailDrawer.isActive ? "active" : "deprecated"]
                    .color
                }
              >
                {
                  STATUS_META[detailDrawer.isActive ? "active" : "deprecated"]
                    .label
                }
              </Tag>
              <Tag color="blue">{detailDrawer.category}</Tag>
            </Space>
            <div>
              <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                {t("defectLibrary.description")}
              </div>
              <div style={{ fontSize: 12 }}>{detailDrawer.description}</div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                {t("defectLibrary.solution")}
              </div>
              <div style={{ fontSize: 12, color: "var(--color-info-600)" }}>
                {detailDrawer.solution}
              </div>
            </div>
            {detailDrawer.examples.length > 0 && (
              <div>
                <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                  {t("defectLibrary.examples")}
                </div>
                <ul style={{ paddingLeft: 18, margin: 0 }}>
                  {detailDrawer.examples.map((e, i) => (
                    <li key={i} style={{ fontSize: 12 }}>
                      {e}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "var(--space-2, 8px)",
              }}
            >
              <div>
                <Tag>{t("defectLibrary.triggerCount")}</Tag>{" "}
                <strong>{detailDrawer.count}</strong>
              </div>
              <div>
                <Tag>{t("defectLibrary.remediationSla")}</Tag>{" "}
                <strong>{detailDrawer.sla}h</strong>
              </div>
              <div>
                <Tag>{t("defectLibrary.tags")}</Tag>{" "}
                <strong>{detailDrawer.tags.join(", ") || "-"}</strong>
              </div>
              <div>
                <Tag>{t("defectLibrary.trainingRequired")}</Tag>{" "}
                <strong>
                  {detailDrawer.trainingRequired
                    ? t("defectLibrary.yes")
                    : t("defectLibrary.no")}
                </strong>
              </div>
            </div>
            {detailDrawer.references.length > 0 && (
              <div>
                <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                  {t("defectLibrary.references")}
                </div>
                <Space wrap>
                  {detailDrawer.references.map((r, i) => (
                    <Tag key={i}>{r}</Tag>
                  ))}
                </Space>
              </div>
            )}
          </Space>
        )}
      </Drawer>

      <Modal
        title={t("orphanEp.defectCat.title")}
        open={catModalOpen}
        onCancel={() => setCatModalOpen(false)}
        footer={
          <Button onClick={() => setCatModalOpen(false)}>
            {t("orphanEp.close")}
          </Button>
        }
        width={640}
      >
        <Space orientation="vertical" size={10} style={{ width: "100%" }}>
          <Card
            size="small"
            title={t("orphanEp.defectCat.list")}
            loading={catLoading}
          >
            {catList.length === 0 ? (
              <Empty
                image={<Inbox size={48} style={{ opacity: 0.4 }} />}
                description={t("orphanEp.defectCat.empty")}
              />
            ) : (
              <List
                size="small"
                dataSource={catList}
                renderItem={(c) => (
                  <List.Item>
                    <Space wrap>
                      <Tag color="blue">{c.code}</Tag>
                      <strong>{c.name}</strong>
                      {c.nameEn && (
                        <span
                          style={{ fontSize: 12, color: "var(--text-muted)" }}
                        >
                          {c.nameEn}
                        </span>
                      )}
                      {c.description && (
                        <span
                          style={{
                            fontSize: 12,
                            color: "var(--text-secondary)",
                          }}
                        >
                          {c.description}
                        </span>
                      )}
                    </Space>
                  </List.Item>
                )}
              />
            )}
          </Card>
          <Card size="small" title={t("orphanEp.defectCat.create")}>
            <Space orientation="vertical" size={8} style={{ width: "100%" }}>
              <Input
                value={catDraft.code}
                onChange={(e) =>
                  setCatDraft({ ...catDraft, code: e.target.value })
                }
                placeholder={`${t("orphanEp.defectCat.code")} · ${t("orphanEp.defectCat.codePlaceholder")}`}
                aria-label={t("orphanEp.defectCat.code")}
              />
              <Input
                value={catDraft.name}
                onChange={(e) =>
                  setCatDraft({ ...catDraft, name: e.target.value })
                }
                placeholder={`${t("orphanEp.defectCat.name")} · ${t("orphanEp.defectCat.namePlaceholder")}`}
                aria-label={t("orphanEp.defectCat.name")}
              />
              <Input
                value={catDraft.nameEn}
                onChange={(e) =>
                  setCatDraft({ ...catDraft, nameEn: e.target.value })
                }
                placeholder={t("orphanEp.defectCat.nameEn")}
                aria-label={t("orphanEp.defectCat.nameEn")}
              />
              <Input.TextArea
                value={catDraft.description}
                onChange={(e) =>
                  setCatDraft({ ...catDraft, description: e.target.value })
                }
                rows={2}
                placeholder={t("orphanEp.defectCat.description")}
                aria-label={t("orphanEp.defectCat.description")}
              />
              <Button
                type="primary"
                icon={<Plus size={12} />}
                loading={catSaving}
                onClick={() => void handleCreateCategory()}
              >
                {t("orphanEp.defectCat.create")}
              </Button>
            </Space>
          </Card>
        </Space>
      </Modal>
    </div>
  );
};

export default DefectLibrary;

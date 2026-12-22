/**
 * [ClinicalConfig] 临床配置中心 - 阶段 3 admin UI (W3-B 持久化)
 * - 加载时 GET /system/clinical-config: 有则用, 无则本地默认并 seed 到后端
 * - 每模块 JSON 编辑 + 保存 (PUT /system/clinical-config/:module)
 * - 保留摘要 (summary) 只读展示
 */
import { PageContainer, PageHeader } from "@/components/common";
import {
  listModules,
  getConfig,
  getBootError,
  type ModuleKey,
} from "@/config/clinicalConfig/bootstrap";
import { clinicalConfigApi } from "@/services/api/systemApi";
import {
  Card,
  Tabs,
  Tag,
  Space,
  Typography,
  Empty,
  Statistic,
  Row,
  Col,
  Alert,
  Button,
  Input,
  Spin,
  message,
} from "antd";
import {
  Sliders,
  Database,
  Save,
  RotateCcw,
  CloudDownload,
} from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import { Inbox } from "lucide-react";
import { t } from "../../i18n/appI18n";

const { Text } = Typography;

/** 模块配置 JSON 的形状 (按各模块实际读取的字段声明, 均为可选) */
interface ClinicalModuleConfig {
  scales?: unknown[];
  metadata?: unknown[];
  models?: unknown[];
  diagnoses?: unknown[];
  devices?: Array<{ modality?: unknown }>;
  metrics?: Array<{ category?: unknown }>;
  templates?: Array<{ modality?: unknown; sections: unknown[] }>;
  entries?: Array<{ category?: unknown }>;
  formulas?: unknown[];
  alBands?: unknown[];
  wangKochThreshold?: unknown;
}

/** 模块概览：count + 几个示例 */
function summarize(
  key: ModuleKey,
  data: unknown,
): { count: number; sample: Record<string, unknown> | null } {
  if (!data) return { count: 0, sample: null };
  const cfg = data as ClinicalModuleConfig;
  switch (key) {
    case "gradingScales": {
      const scales = cfg.scales ?? [];
      const meta = cfg.metadata ?? [];
      return {
        count: scales.length + meta.length,
        sample: { scales: scales.length, metadata: meta.length },
      };
    }
    case "aiModels": {
      const models = cfg.models ?? [];
      const diagnoses = cfg.diagnoses ?? [];
      return {
        count: models.length + diagnoses.length,
        sample: { models: models.length, diagnoses: diagnoses.length },
      };
    }
    case "imagingDevices": {
      const devices = cfg.devices ?? [];
      const byModality: Record<string, number> = {};
      devices.forEach((d) => {
        const modality = String(d.modality);
        byModality[modality] = (byModality[modality] || 0) + 1;
      });
      return { count: devices.length, sample: byModality };
    }
    case "kpiThresholds": {
      const metrics = cfg.metrics ?? [];
      return {
        count: metrics.length,
        sample: {
          categories: [...new Set(metrics.map((m) => m.category))],
        },
      };
    }
    case "reportTemplates": {
      const templates = cfg.templates ?? [];
      return {
        count: templates.length,
        sample: {
          by_modality: templates.map(
            (tpl) => `${String(tpl.modality)}:${tpl.sections.length}s`,
          ),
        },
      };
    }
    case "findingsLexicon": {
      const entries = cfg.entries ?? [];
      const byCat: Record<string, number> = {};
      entries.forEach((e) => {
        const category = String(e.category);
        byCat[category] = (byCat[category] || 0) + 1;
      });
      return { count: entries.length, sample: byCat };
    }
    case "iolFormulas": {
      const formulas = cfg.formulas ?? [];
      const bands = cfg.alBands ?? [];
      return {
        count: formulas.length + bands.length,
        sample: {
          formulas: formulas.length,
          alBands: bands.length,
          wangKochThreshold: cfg.wangKochThreshold,
        },
      };
    }
    default: {
      return { count: 0, sample: null };
    }
  }
}

const ClinicalConfigCenter: React.FC = () => {
  const modules = listModules();
  const [activeKey, setActiveKey] = useState<ModuleKey>(
    modules[0]?.id as ModuleKey,
  );
  const bootError = getBootError();
  // undefined = 加载中; null = 后端无配置且 seed 失败
  const [serverConfig, setServerConfig] = useState<
    Record<string, unknown> | null | undefined
  >(undefined);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);

  // [v3.0.6.34-1] antd 在 tab 溢出时把「更多」按钮放进 role=tablist (仅带 aria-controls,
  // 无 tab 角色), 触发 axe aria-required-children。该按钮本质是隐藏 tab 的入口,
  // 补 role=tab 使其成为 tablist 的合法子项 (仍保留 aria-haspopup=listbox)。
  useEffect(() => {
    const fix = () => {
      document
        .querySelectorAll<HTMLElement>(".ant-tabs-nav-more")
        .forEach((btn) => {
          if (!btn.hasAttribute("role")) btn.setAttribute("role", "tab");
        });
    };
    fix();
    const timer = window.setTimeout(fix, 100);
    return () => window.clearTimeout(timer);
  }, [activeKey]);

  // 本地 in-memory cache (启动 bootstrap 已加载)
  const localCache = useMemo(() => {
    try {
      const cfg = getConfig();
      const out: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(cfg)) out[key] = value;
      return out;
    } catch {
      return null;
    }
  }, []);

  const merged = useMemo(
    () => ({ ...(localCache ?? {}), ...(serverConfig ?? {}) }),
    [localCache, serverConfig],
  );
  const serverSynced = serverConfig !== undefined && serverConfig !== null;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await clinicalConfigApi.get();
      if (cancelled) return;
      if (
        res.success &&
        res.data?.modules &&
        typeof res.data.modules === "object"
      ) {
        setServerConfig(res.data.modules);
        return;
      }
      if (res.success && localCache) {
        // [W3-B] 后端无配置: 前端先 POST 本地默认值 seed, 保证后续 GET 有值
        const seed = await clinicalConfigApi.saveAll(localCache);
        if (cancelled) return;
        if (
          seed.success &&
          seed.data?.modules &&
          typeof seed.data.modules === "object"
        ) {
          setServerConfig(seed.data.modules);
        } else {
          setServerConfig(localCache);
          message.warning(
            seed.error?.message ?? t("clinicalConfig.localDefaultWarning"),
          );
        }
        return;
      }
      setServerConfig(null);
      if (!res.success)
        message.error(res.error?.message ?? t("clinicalConfig.loadFailed"));
    })();
    return () => {
      cancelled = true;
    };
  }, [localCache]);

  // 切换 tab 时初始化 draft (仅一次)
  useEffect(() => {
    const data = merged[activeKey];
    if (data === undefined) return;
    setDrafts((prev) =>
      prev[activeKey] === undefined
        ? { ...prev, [activeKey]: JSON.stringify(data, null, 2) }
        : prev,
    );
  }, [activeKey, merged]);

  const handleSave = async (key: ModuleKey) => {
    const draft = drafts[key];
    if (draft === undefined) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(draft);
    } catch (e) {
      message.error(
        "JSON 格式错误, 无法保存: " + ((e as Error)?.message ?? String(e)),
      );
      return;
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      message.error(t("clinicalConfig.invalidJsonObject"));
      return;
    }
    setSavingKey(key);
    const res = await clinicalConfigApi.saveModule(key, parsed);
    setSavingKey(null);
    if (res.success) {
      setServerConfig((prev) => ({ ...(prev ?? {}), [key]: parsed }));
      message.success(`模块 "${key}" 已保存到后端`);
    } else {
      message.error(res.error?.message ?? `保存失败 (${key})`);
    }
  };

  const handleReset = (key: ModuleKey) => {
    const data = merged[key];
    setDrafts((prev) => ({ ...prev, [key]: JSON.stringify(data, null, 2) }));
  };

  if (bootError) {
    return (
      <PageContainer
        background="slate"
        maxWidth="full"
        padding={16}
        testId="clinical-config-center"
      >
        <PageHeader
          title={t("clinicalConfig.title")}
          icon={<Sliders size={24} color="#ff4d4f" />}
          variant="inline"
        />
        <Alert
          type="error"
          showIcon
          title={t("clinicalConfig.bootFailed")}
          description={bootError.message}
        />
      </PageContainer>
    );
  }

  const items = modules.map((m) => {
    const data = merged[m.id as ModuleKey];
    const { count, sample } = summarize(m.id as ModuleKey, data);
    const draft = drafts[m.id as ModuleKey];
    const saving = savingKey === m.id;
    return {
      key: m.id,
      label: (
        <Space>
          <Tag
            color={
              m.category === "clinical"
                ? "blue"
                : m.category === "device"
                  ? "purple"
                  : m.category === "operational"
                    ? "green"
                    : m.category === "reporting"
                      ? "orange"
                      : "default"
            }
          >
            {m.category}
          </Tag>
          {m.label}
        </Space>
      ),
      children: (
        <Card>
          <Space orientation="vertical" size={16} style={{ width: "100%" }}>
            <Row gutter={16}>
              <Col span={8}>
                <Statistic
                  title={t("clinicalConfig.stat.itemCount")}
                  value={count}
                  suffix={t("clinicalConfig.stat.itemSuffix")}
                />
              </Col>
              <Col span={8}>
                <Statistic
                  title={t("clinicalConfig.stat.schemaVersion")}
                  value={m.schemaVersion}
                />
              </Col>
              <Col span={8}>
                <Statistic
                  title={t("clinicalConfig.stat.category")}
                  value={m.category}
                />
              </Col>
            </Row>

            <Alert
              type="info"
              showIcon
              title={m.description}
              description={
                <Text code style={{ fontSize: 12 }}>
                  {m.defaultPath}
                </Text>
              }
            />

            {serverConfig === undefined ? (
              <Spin
                tip={t("clinicalConfig.loadingConfig")}
                style={{ display: "block", padding: "var(--space-6, 24px)" }}
              >
                <Empty
                  image={<Inbox size={48} style={{ opacity: 0.4 }} />}
                  description={t("clinicalConfig.loading")}
                />
              </Spin>
            ) : (
              <>
                {data === null ? (
                  <Empty
                    image={<Inbox size={48} style={{ opacity: 0.4 }} />}
                    description={t("clinicalConfig.moduleNotLoaded")}
                  />
                ) : sample !== null && sample !== undefined ? (
                  <Card
                    type="inner"
                    size="small"
                    title={t("clinicalConfig.summarySample")}
                  >
                    <pre
                      style={{
                        background: "var(--bg-primary, #f8fafc)",
                        padding: "var(--space-3, 12px)",
                        borderRadius: 4,
                        overflow: "auto",
                        maxHeight: 240,
                      }}
                    >
                      {JSON.stringify(sample, null, 2)}
                    </pre>
                  </Card>
                ) : (
                  <Empty
                    image={<Inbox size={48} style={{ opacity: 0.4 }} />}
                    description={t("clinicalConfig.noData")}
                  />
                )}

                <Card
                  type="inner"
                  size="small"
                  title={
                    <Space>
                      <span>{t("clinicalConfig.fullJsonEditable")}</span>
                      {serverSynced ? (
                        <Tag color="green" icon={<CloudDownload size={12} />}>
                          {t("clinicalConfig.savedToBackend")}
                        </Tag>
                      ) : (
                        <Tag color="orange">
                          {t("clinicalConfig.localDefaultUnsaved")}
                        </Tag>
                      )}
                    </Space>
                  }
                  extra={
                    <Space>
                      <Button
                        size="small"
                        icon={<RotateCcw size={12} />}
                        onClick={() => handleReset(m.id as ModuleKey)}
                      >
                        {t("clinicalConfig.reset")}
                      </Button>
                      <Button
                        size="small"
                        type="primary"
                        icon={<Save size={12} />}
                        loading={saving}
                        onClick={() => handleSave(m.id as ModuleKey)}
                      >
                        {t("clinicalConfig.save")}
                      </Button>
                    </Space>
                  }
                >
                  <Input.TextArea
                    value={draft}
                    onChange={(e) =>
                      setDrafts((prev) => ({ ...prev, [m.id]: e.target.value }))
                    }
                    rows={14}
                    style={{ fontFamily: "monospace", fontSize: 12 }}
                    aria-label={`${m.label} JSON 编辑`}
                  />
                </Card>
              </>
            )}
          </Space>
        </Card>
      ),
    };
  });

  return (
    <PageContainer
      background="slate"
      maxWidth="full"
      padding={16}
      testId="clinical-config-center"
    >
      <PageHeader
        title={t("clinicalConfig.title")}
        icon={<Sliders size={24} color="var(--color-primary-600)" />}
        variant="inline"
        actions={
          <Space>
            {serverConfig === undefined ? <Spin size="small" /> : null}
            <Tag color={serverSynced ? "green" : "orange"}>
              <Database
                size={12}
                style={{ marginRight: "var(--space-1, 4px)" }}
              />
              {serverSynced
                ? t("clinicalConfig.backendPersisted")
                : t("clinicalConfig.localDefault")}
            </Tag>
            <Tag color="blue">
              {t("clinicalConfig.moduleCount", { count: modules.length })}
            </Tag>
          </Space>
        }
      />
      <Alert
        type="info"
        showIcon
        title={t("clinicalConfig.stage3Title")}
        description={t("clinicalConfig.stage3Desc")}
        style={{ marginBottom: "var(--space-3, 12px)" }}
      />
      <Tabs
        activeKey={activeKey}
        onChange={(k) => setActiveKey(k as ModuleKey)}
        items={items}
      />
    </PageContainer>
  );
};

export default ClinicalConfigCenter;

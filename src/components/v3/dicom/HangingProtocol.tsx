/**
 * G005 放射RIS系统 v3.0.1 - 摆位协议 (Hanging Protocol)
 * 对标 Siemens syngo.plaza 协议注册表
 */
import React, {
  createContext,
  useContext,
  useMemo,
  useState,
  useCallback,
  useEffect,
} from "react";
import {
  Select,
  Button,
  Tooltip,
  Modal,
  Form,
  Input,
  InputNumber,
  Space,
  Card,
  Popconfirm,
  message,
} from "antd";
import { Settings, Plus, Trash2, Star } from "lucide-react";
import { t } from "../../../i18n/appI18n";
import {
  hangingApi,
  type HangingProtocol as BackendHangingProtocol,
} from "../../../services/api/hangingApi";
import { DataSourceBadge } from "../../common/DataSourceBadge";

export interface HangingProtocolView {
  id: string;
  layout: "1x1" | "2x1" | "1x2" | "2x2" | "3x3";
  seriesMatcher?: { modality?: string; bodyPart?: string };
  initialWw?: number;
  initialWl?: number;
}

export interface HangingProtocol {
  id: string;
  name: string;
  description: string;
  builtin?: boolean;
  views: HangingProtocolView[];
  modality?: string;
  bodyPart?: string;
  priority?: number;
}

const BUILTIN_PROTOCOLS: HangingProtocol[] = [
  {
    id: "ct-default",
    name: "CT 默认",
    description: "CT 常规:1×1 + 纵隔窗",
    builtin: true,
    modality: "CT",
    priority: 100,
    views: [{ id: "v1", layout: "1x1", initialWw: 400, initialWl: 40 }],
  },
  {
    id: "mr-default",
    name: "MR 默认",
    description: "MR 常规:1×1 + 脑窗",
    builtin: true,
    modality: "MR",
    priority: 100,
    views: [{ id: "v1", layout: "1x1", initialWw: 80, initialWl: 40 }],
  },
  {
    id: "cta-emergency",
    name: "急诊 CTA",
    description: "急诊冠脉 CTA:2×1 矢状/冠状 + 血管窗",
    builtin: true,
    modality: "CT",
    bodyPart: "CHEST",
    priority: 200,
    views: [
      {
        id: "v1",
        layout: "2x1",
        initialWw: 300,
        initialWl: 100,
        seriesMatcher: { modality: "CT" },
      },
    ],
  },
  {
    id: "msk-bone",
    name: "骨肌关节",
    description: "骨科:2×1 矢状/冠状 + 骨窗",
    builtin: true,
    modality: "CT",
    bodyPart: "EXTREMITY",
    priority: 150,
    views: [{ id: "v1", layout: "2x1", initialWw: 2000, initialWl: 500 }],
  },
];

// [v3.0.6.21-1] 后端协议 ↔ 阅片侧协议视图映射 (布局行/列来自后端, 不本地臆造)
function fromBackend(p: BackendHangingProtocol): HangingProtocol {
  const rows = p.layout?.rows ?? 1;
  const cols = p.layout?.cols ?? 1;
  return {
    id: p.id,
    name: p.name,
    description: p.description ?? "",
    builtin: false,
    modality: p.modality,
    bodyPart: p.bodyPart,
    priority: p.priority,
    views: [
      {
        id: `${p.id}-v1`,
        layout: `${rows}x${cols}` as HangingProtocolView["layout"],
      },
    ],
  };
}

interface HangingProtocolContextValue {
  protocols: HangingProtocol[];
  active: HangingProtocol | null;
  source: "backend" | "local";
  setActive: (id: string) => void;
  /** 返回错误文案; null 表示后端已确认保存 */
  addProtocol: (p: HangingProtocol) => Promise<string | null>;
  removeProtocol: (id: string) => Promise<string | null>;
  applyProtocol: (id: string) => HangingProtocol | null;
  suggestProtocol: (
    modality?: string,
    bodyPart?: string,
  ) => HangingProtocol | null;
}

const HangingProtocolContext =
  createContext<HangingProtocolContextValue | null>(null);

export const HangingProtocolProvider: React.FC<{
  children: React.ReactNode;
}> = ({ children }) => {
  const [protocols, setProtocols] = useState<HangingProtocol[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [source, setSource] = useState<"backend" | "local">("backend");

  // [v3.0.6.21-1] 协议清单只认后端响应; 失败时退回本地内置模板并明确标注未保存
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await hangingApi.list();
        if (cancelled) return;
        if (res.success && Array.isArray(res.data)) {
          setProtocols(res.data.map(fromBackend));
          setSource("backend");
        } else {
          setProtocols(BUILTIN_PROTOCOLS);
          setSource("local");
        }
      } catch {
        if (cancelled) return;
        setProtocols(BUILTIN_PROTOCOLS);
        setSource("local");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const active = useMemo(
    () => protocols.find((p) => p.id === activeId) ?? null,
    [protocols, activeId],
  );

  const addProtocol = useCallback(async (p: HangingProtocol) => {
    const layout = p.views[0]?.layout ?? "1x1";
    const [rows, cols] = layout.split("x").map((v) => Number(v) || 1);
    try {
      const res = await hangingApi.create({
        name: p.name,
        modality: p.modality ?? "",
        bodyPart: p.bodyPart ?? "",
        layout: { rows: rows ?? 1, cols: cols ?? 1, seriesOrder: [] },
        priority: p.priority ?? 50,
        description: p.description ?? "",
        enabled: true,
      });
      if (!res.success || !res.data)
        return res.error?.message ?? t("hangProto.saveFail");
      setProtocols((prev) => [
        ...prev.filter((x) => x.builtin),
        fromBackend(res.data),
      ]);
      setSource("backend");
      return null;
    } catch (err) {
      // [v3.0.6.21-1] 保存异常如实返回错误, 不在本地插入假协议
      return (err as Error)?.message ?? t("hangProto.saveFail");
    }
  }, []);

  const removeProtocol = useCallback(async (id: string) => {
    try {
      const res = await hangingApi.remove(id);
      if (!res.success) return res.error?.message ?? t("hangProto.deleteFail");
      setProtocols((prev) => prev.filter((p) => p.id !== id));
      return null;
    } catch (err) {
      return (err as Error)?.message ?? t("hangProto.deleteFail");
    }
  }, []);

  const applyProtocol = useCallback(
    (id: string) => {
      const p = protocols.find((x) => x.id === id) ?? null;
      if (p) setActiveId(id);
      return p;
    },
    [protocols],
  );

  const suggestProtocol = useCallback(
    (modality?: string, bodyPart?: string) => {
      const candidates = protocols.filter((p) => {
        const m = !p.modality || p.modality === modality;
        const b = !p.bodyPart || p.bodyPart === bodyPart;
        return m && b;
      });
      if (candidates.length === 0) return null;
      return (
        candidates.sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0))[0] ??
        null
      );
    },
    [protocols],
  );

  const value = useMemo(
    () => ({
      protocols,
      active,
      source,
      setActive: applyProtocol,
      addProtocol,
      removeProtocol,
      applyProtocol,
      suggestProtocol,
    }),
    [
      protocols,
      active,
      source,
      applyProtocol,
      addProtocol,
      removeProtocol,
      suggestProtocol,
    ],
  );

  return (
    <HangingProtocolContext.Provider value={value}>
      {children}
    </HangingProtocolContext.Provider>
  );
};

export const useHangingProtocol = (): HangingProtocolContextValue => {
  const ctx = useContext(HangingProtocolContext);
  if (!ctx)
    throw new Error(
      "useHangingProtocol must be used within HangingProtocolProvider",
    );
  return ctx;
};

export interface HangingProtocolSwitcherProps {
  onApply?: (protocol: HangingProtocol) => void;
  showManager?: boolean;
}

export const HangingProtocolSwitcher: React.FC<
  HangingProtocolSwitcherProps
> = ({ onApply, showManager = false }) => {
  const {
    protocols,
    active,
    source,
    applyProtocol,
    removeProtocol,
    addProtocol,
  } = useHangingProtocol();
  const [open, setOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form] = Form.useForm();

  const handleDeleteProtocol = useCallback(
    async (p: HangingProtocol) => {
      const err = await removeProtocol(p.id);
      if (err) message.error(err);
      else message.success(t("w1Buttons.hanging.deleted", { name: p.name }));
    },
    [removeProtocol],
  );

  const handleApply = useCallback(
    (id: string) => {
      const p = applyProtocol(id);
      if (p) onApply?.(p);
    },
    [applyProtocol, onApply],
  );

  // [v3.0.6.21-1] 新建协议: 表单校验通过后由后端落库, 失败保留弹窗并提示真实错误
  const handleCreateProtocol = useCallback(async () => {
    let values: {
      name?: string;
      description?: string;
      modality?: string;
      priority?: number;
    };
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    setCreating(true);
    try {
      const err = await addProtocol({
        id: `custom-${Date.now()}`,
        name: (values.name ?? "").trim(),
        description: (values.description ?? "").trim(),
        modality: (values.modality ?? "").trim() || undefined,
        priority: values.priority ?? 50,
        views: [{ id: "v1", layout: "1x1" }],
      });
      if (err) {
        message.error(err);
        return;
      }
      message.success(t("hangProto.created"));
      setCreateOpen(false);
      form.resetFields();
    } catch (err) {
      message.error(
        err instanceof Error ? err.message : t("hangProto.saveFail"),
      );
    } finally {
      setCreating(false);
    }
  }, [addProtocol, form]);

  return (
    <>
      <div
        data-testid="hanging-protocol-switcher"
        style={{ display: "inline-flex", gap: "var(--space-1, 4px)" }}
      >
        <Select
          value={active?.id}
          onChange={handleApply}
          size="small"
          style={{ minWidth: 140 }}
          data-testid="hp-select"
          options={protocols.map((p) => ({
            value: p.id,
            label: (
              <span>
                {p.builtin && (
                  <Star
                    size={10}
                    style={{
                      marginRight: "var(--space-1, 4px)",
                      color: "var(--color-warning-500)",
                    }}
                  />
                )}
                {p.name}
              </span>
            ),
          }))}
        />
        {showManager && (
          <Tooltip title={t("w9e.hangingProtocol.managerTip")}>
            <Button
              aria-label="设置"
              size="small"
              icon={<Settings size={12} />}
              onClick={() => setOpen(true)}
              data-testid="hp-manage"
            />
          </Tooltip>
        )}

        <Modal
          title={t("w9e.hangingProtocol.manageTitle")}
          open={open}
          onCancel={() => setOpen(false)}
          onOk={() => setOpen(false)}
          width={720}
          footer={null}
        >
          <Space orientation="vertical" style={{ width: "100%" }}>
            {source === "local" && (
              <DataSourceBadge kind="concept" label={t("enhE.localProtocol")} />
            )}
            {protocols.map((p) => (
              <Card
                key={p.id}
                size="small"
                title={
                  <span>
                    {p.name}
                    {p.builtin && (
                      <Star
                        size={12}
                        style={{
                          marginLeft: "var(--space-1, 4px)",
                          color: "var(--color-warning-500)",
                        }}
                      />
                    )}
                  </span>
                }
                extra={
                  !p.builtin && (
                    <Popconfirm
                      title={t("w1Buttons.hanging.deleteConfirm", {
                        name: p.name,
                      })}
                      okText={t("w1Buttons.hanging.ok")}
                      cancelText={t("w1Buttons.hanging.cancel")}
                      onConfirm={() => handleDeleteProtocol(p)}
                    >
                      <Button danger size="small" icon={<Trash2 size={12} />}>
                        {t("w9e.hangingProtocol.delete")}
                      </Button>
                    </Popconfirm>
                  )
                }
              >
                <div style={{ fontSize: 12, color: "#64748b" }}>
                  {p.description}
                </div>
                <div
                  style={{
                    marginTop: "var(--space-2, 8px)",
                    display: "flex",
                    gap: 6,
                    flexWrap: "wrap",
                  }}
                >
                  {p.views.map((v) => (
                    <span
                      key={v.id}
                      style={{
                        background: "#eef2ff",
                        padding: "2px 6px",
                        borderRadius: 4,
                        fontSize: 12,
                      }}
                    >
                      {v.layout}{" "}
                      {v.initialWw ? `WW=${v.initialWw} WL=${v.initialWl}` : ""}
                    </span>
                  ))}
                </div>
              </Card>
            ))}
            <Button
              type="dashed"
              block
              icon={<Plus size={12} />}
              onClick={() => {
                form.resetFields();
                setCreateOpen(true);
              }}
              data-testid="hp-new-protocol"
            >
              {t("w9e.hangingProtocol.newProtocol")}
            </Button>
          </Space>
        </Modal>
      </div>

      <Modal
        title={t("w9e.hangingProtocol.newProtocol")}
        open={createOpen}
        onCancel={() => {
          setCreateOpen(false);
          form.resetFields();
        }}
        onOk={() => void handleCreateProtocol()}
        confirmLoading={creating}
        destroyOnHidden
        width={480}
      >
        <Form
          form={form}
          layout="vertical"
          preserve={false}
          initialValues={{ priority: 50 }}
        >
          <Form.Item
            label={t("w9e.hangingProtocol.formName")}
            name="name"
            rules={[{ required: true, message: t("hangProto.validate.name") }]}
          >
            <Input />
          </Form.Item>
          <Form.Item
            label={t("w9e.hangingProtocol.formDescription")}
            name="description"
          >
            <Input.TextArea rows={2} />
          </Form.Item>
          <Form.Item
            label={t("w9e.hangingProtocol.formModality")}
            name="modality"
          >
            <Input placeholder="CT / MR / DR" />
          </Form.Item>
          <Form.Item
            label={t("w9e.hangingProtocol.formPriority")}
            name="priority"
            initialValue={50}
          >
            <InputNumber min={0} max={1000} style={{ width: "100%" }} />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
};

export default HangingProtocolSwitcher;

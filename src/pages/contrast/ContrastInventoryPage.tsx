/**
 * G005 v3.0.6.11-75 W3-1 - 造影剂库存管理页
 * deviceMgmtApi.getContrastInventory 真实数据 + 入库/出库 + 低库存/过期告警 + loading/error
 */
import dayjs from "dayjs";
import {
  deviceMgmtApi,
  type ContrastInventory,
} from "../../services/api/deviceMgmtApi";
import { t } from "../../i18n/appI18n";
import {
  Card,
  Tag,
  Space,
  Typography,
  Row,
  Col,
  Button,
  Modal,
  Form,
  Input,
  InputNumber,
  Select,
  DatePicker,
  Alert,
  Spin,
  Empty,
  message,
} from "antd";
import {
  DataTable,
  PageContainer,
  StatCard,
  StatCardGrid,
} from "../../components/common";
import {
  Package,
  Plus,
  MinusCircle,
  Archive,
  Search,
  RefreshCw,
  PackagePlus,
  Printer,
  Pencil,
  ClipboardCheck,
  Trash2,
} from "lucide-react";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Inbox } from "lucide-react";
import { exportRowsToCsv } from "../../utils/exportRowsToCsv";

const { Text } = Typography;

interface StockLog {
  id: string;
  name: string;
  action: "in" | "out";
  quantity: number;
  operator: string;
  at: string;
}

const LOW_THRESHOLD = 10;

const ContrastInventoryPage: React.FC = () => {
  const [inventory, setInventory] = useState<ContrastInventory[]>([]);
  const [logs, setLogs] = useState<StockLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchText, setSearchText] = useState("");
  const [logOpen, setLogOpen] = useState(false);
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [receiveForm] = Form.useForm();
  const [adjustTarget, setAdjustTarget] = useState<ContrastInventory | null>(
    null,
  );
  const [adjustForm] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);
  const [editTarget, setEditTarget] = useState<ContrastInventory | null>(null);
  const [editForm] = Form.useForm();
  const [expireTarget, setExpireTarget] = useState<ContrastInventory | null>(
    null,
  );
  const [expireQty, setExpireQty] = useState(0);
  const [stocktakeOpen, setStocktakeOpen] = useState(false);
  const [stocktakeValues, setStocktakeValues] = useState<
    Record<string, number>
  >({});
  const [stocktakeSaving, setStocktakeSaving] = useState(false);

  const normalize = (data: unknown): ContrastInventory[] => {
    if (Array.isArray(data)) return data;
    if (
      data &&
      typeof data === "object" &&
      Array.isArray((data as { items?: unknown }).items)
    ) {
      return (data as { items: ContrastInventory[] }).items;
    }
    return [];
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await deviceMgmtApi.getContrastInventory();
      if (res.success) setInventory(normalize(res.data));
      else setError(res.error?.message ?? t("contrastInv.loadFailed"));
    } catch (e) {
      setError(e instanceof Error ? e.message : t("contrastInv.loadFailed"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const appendLog = (name: string, action: "in" | "out", quantity: number) => {
    setLogs((prev) =>
      [
        {
          id: `LOG-${Date.now()}`,
          name,
          action,
          quantity,
          operator: "当前用户",
          at: new Date().toLocaleString("zh-CN", { hour12: false }),
        },
        ...prev,
      ].slice(0, 100),
    );
  };

  const handleAdjust = async (action: "in" | "out") => {
    if (!adjustTarget) return;
    let values: { quantity: number };
    try {
      values = await adjustForm.validateFields();
    } catch {
      return;
    }
    const delta = action === "in" ? values.quantity : -values.quantity;
    const next = Math.max(0, (adjustTarget.quantity ?? 0) + delta);
    setSubmitting(true);
    try {
      const res = await deviceMgmtApi.updateContrastInventory(adjustTarget.id, {
        quantity: next,
        batchNo: adjustTarget.batchNo,
        expiryDate: adjustTarget.expiryDate,
        location: adjustTarget.location,
      });
      if (res.success) {
        message.success(
          `${action === "in" ? "入库" : "出库"}成功: ${adjustTarget.name} → 余量 ${next}`,
        );
        appendLog(adjustTarget.name, action, values.quantity);
        setAdjustTarget(null);
        adjustForm.resetFields();
        void load();
      } else {
        message.error(res.error?.message ?? t("contrastInv.opFailed"));
      }
    } catch (e) {
      message.error(e instanceof Error ? e.message : t("contrastInv.opFailed"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleReceive = async () => {
    let values: {
      itemId: string;
      quantity: number;
      batchNo?: string;
      expiryDate?: dayjs.Dayjs;
      location?: string;
    };
    try {
      values = await receiveForm.validateFields();
    } catch {
      return;
    }
    const target = inventory.find((i) => i.id === values.itemId);
    if (!target) {
      message.error(t("contrastInv.batchNotFound"));
      return;
    }
    setSubmitting(true);
    try {
      const res = await deviceMgmtApi.updateContrastInventory(target.id, {
        quantity: (target.quantity ?? 0) + values.quantity,
        batchNo: values.batchNo ?? target.batchNo,
        expiryDate:
          values.expiryDate?.format("YYYY-MM-DD") ?? target.expiryDate,
        location: values.location ?? target.location,
      });
      if (res.success) {
        message.success(`入库登记成功: ${target.name} +${values.quantity}`);
        appendLog(target.name, "in", values.quantity);
        setReceiveOpen(false);
        receiveForm.resetFields();
        void load();
      } else {
        message.error(res.error?.message ?? t("contrastInv.stockInFailed"));
      }
    } catch (e) {
      message.error(
        e instanceof Error ? e.message : t("contrastInv.stockInFailed"),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const isExpired = (item: ContrastInventory) =>
    !!item.expiryDate && new Date(item.expiryDate).getTime() < Date.now();

  const printInventory = () => {
    const win = window.open("", "_blank", "width=900,height=640");
    if (!win) return;
    win.document.title = t("tableActions.contrastInv.printTitle");
    const pre = win.document.createElement("pre");
    pre.style.whiteSpace = "pre-wrap";
    pre.style.fontFamily = "monospace";
    const lines = [
      t("tableActions.contrastInv.printTitle"),
      new Date().toLocaleString("zh-CN", { hour12: false }),
      "",
      [
        t("contrastInv.colName"),
        t("contrastInv.colBatchNo"),
        t("contrastInv.colRemaining"),
        t("contrastInv.colExpiry"),
        t("contrastInv.colLocation"),
      ].join("\t"),
    ];
    for (const item of filtered) {
      lines.push(
        [
          item.name,
          item.batchNo ?? "-",
          `${item.quantity ?? 0} ml`,
          `${item.expiryDate ?? "-"}${isExpired(item) ? ` (${t("contrastInv.expired")})` : ""}`,
          item.location ?? "-",
        ].join("\t"),
      );
    }
    pre.textContent = lines.join("\n");
    win.document.body.appendChild(pre);
    win.document.close();
    win.focus();
    win.print();
  };

  const openEdit = (item: ContrastInventory) => {
    setEditTarget(item);
    editForm.setFieldsValue({
      quantity: item.quantity ?? 0,
      batchNo: item.batchNo,
      expiryDate: item.expiryDate ? dayjs(item.expiryDate) : null,
      location: item.location,
    });
  };

  const handleEdit = async () => {
    if (!editTarget) return;
    let values: {
      quantity: number;
      batchNo?: string;
      expiryDate?: dayjs.Dayjs;
      location?: string;
    };
    try {
      values = await editForm.validateFields();
    } catch {
      return;
    }
    setSubmitting(true);
    try {
      const res = await deviceMgmtApi.updateContrastInventory(editTarget.id, {
        quantity: values.quantity,
        batchNo: values.batchNo?.trim() || undefined,
        expiryDate: values.expiryDate?.format("YYYY-MM-DD"),
        location: values.location?.trim() || undefined,
      });
      if (res.success) {
        message.success(t("tableActions.contrastInv.editSuccess"));
        setEditTarget(null);
        editForm.resetFields();
        void load();
      } else {
        message.error(
          res.error?.message ?? t("tableActions.contrastInv.updateFailed"),
        );
      }
    } catch (e) {
      message.error(
        e instanceof Error
          ? e.message
          : t("tableActions.contrastInv.updateFailed"),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleExpire = async () => {
    if (!expireTarget) return;
    const remaining = Math.max(0, (expireTarget.quantity ?? 0) - expireQty);
    if (expireQty <= 0) {
      message.warning(t("tableActions.contrastInv.disposeQtyRequired"));
      return;
    }
    setSubmitting(true);
    try {
      const res = await deviceMgmtApi.updateContrastInventory(expireTarget.id, {
        quantity: remaining,
        batchNo: expireTarget.batchNo || undefined,
        expiryDate: expireTarget.expiryDate || undefined,
        location: expireTarget.location || undefined,
      });
      if (res.success) {
        message.success(t("tableActions.contrastInv.disposeDone"));
        setExpireTarget(null);
        void load();
      } else {
        message.error(
          res.error?.message ?? t("tableActions.contrastInv.updateFailed"),
        );
      }
    } catch (e) {
      message.error(
        e instanceof Error
          ? e.message
          : t("tableActions.contrastInv.updateFailed"),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const openStocktake = () => {
    const init: Record<string, number> = {};
    inventory.forEach((item) => {
      init[item.id] = item.quantity ?? 0;
    });
    setStocktakeValues(init);
    setStocktakeOpen(true);
  };

  const stocktakeRows = useMemo(
    () =>
      inventory.map((item) => {
        const actual = stocktakeValues[item.id] ?? item.quantity ?? 0;
        return {
          ...item,
          actualQty: actual,
          diff: actual - (item.quantity ?? 0),
        };
      }),
    [inventory, stocktakeValues],
  );

  const changedStocktakeCount = stocktakeRows.filter(
    (r) => r.diff !== 0,
  ).length;

  const handleStocktakeSave = async () => {
    const changed = stocktakeRows.filter((r) => r.diff !== 0);
    if (changed.length === 0) {
      message.info(t("tableActions.contrastInv.stocktakeNoChange"));
      return;
    }
    setStocktakeSaving(true);
    const failures: string[] = [];
    let saved = 0;
    for (const item of changed) {
      try {
        const res = await deviceMgmtApi.updateContrastInventory(item.id, {
          quantity: item.actualQty,
          batchNo: item.batchNo || undefined,
          expiryDate: item.expiryDate || undefined,
          location: item.location || undefined,
        });
        if (res.success) saved += 1;
        else
          failures.push(
            `${item.name}: ${res.error?.message ?? t("tableActions.contrastInv.updateFailed")}`,
          );
      } catch (e) {
        failures.push(
          `${item.name}: ${e instanceof Error ? e.message : t("tableActions.contrastInv.updateFailed")}`,
        );
      }
    }
    setStocktakeSaving(false);
    if (failures.length > 0) {
      message.error(
        `${t("tableActions.contrastInv.stocktakePartial")} ${failures.join("; ")}`,
      );
    } else {
      message.success(
        t("tableActions.contrastInv.stocktakeSaved", { n: saved }),
      );
      setStocktakeOpen(false);
    }
    void load();
  };

  const handleStocktakeExport = () => {
    exportRowsToCsv(
      stocktakeRows.map((r) => ({
        name: r.name,
        batchNo: r.batchNo ?? "",
        systemQty: r.quantity ?? 0,
        actualQty: r.actualQty,
        diff: r.diff,
        expiryDate: r.expiryDate ?? "",
        location: r.location ?? "",
      })),
      "contrast-stocktake",
    );
  };

  const filtered = inventory.filter((i) => {
    if (!searchText) return true;
    const q = searchText.toLowerCase();
    return `${i.name ?? ""} ${i.batchNo ?? ""} ${i.location ?? ""}`
      .toLowerCase()
      .includes(q);
  });

  const lowItems = inventory.filter((i) => (i.quantity ?? 0) <= LOW_THRESHOLD);
  const expiredItems = inventory.filter(
    (i) => i.expiryDate && new Date(i.expiryDate).getTime() < Date.now(),
  );
  const totalQty = inventory.reduce((s, i) => s + (i.quantity ?? 0), 0);

  const columns = [
    {
      title: t("contrastInv.colName"),
      dataIndex: "name",
      key: "name",
      width: 180,
      render: (v: string) => (
        <Space>
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: "50%",
              background: "var(--color-primary-500)",
              display: "inline-block",
            }}
          />
          {v}
        </Space>
      ),
    },
    {
      title: t("contrastInv.colBatchNo"),
      dataIndex: "batchNo",
      key: "batchNo",
      width: 130,
      render: (v?: string) => (v ? <Text code>{v}</Text> : "-"),
    },
    {
      title: t("contrastInv.colRemaining"),
      dataIndex: "quantity",
      key: "quantity",
      width: 120,
      render: (v: number) => (
        <Space size={4}>
          <Tag
            color={v <= LOW_THRESHOLD ? "red" : "green"}
            style={{ fontWeight: 600 }}
          >
            {v} ml
          </Tag>
          {v <= 0 && (
            <Tag color="default">{t("tableActions.contrastInv.exhausted")}</Tag>
          )}
        </Space>
      ),
    },
    {
      title: t("contrastInv.colExpiry"),
      dataIndex: "expiryDate",
      key: "expiryDate",
      width: 110,
      render: (v?: string) => {
        if (!v) return "-";
        const expired = new Date(v).getTime() < Date.now();
        return (
          <span
            style={{ color: expired ? "#ff4d4f" : undefined, fontSize: 12 }}
          >
            {v} {expired && <Tag color="error">{t("contrastInv.expired")}</Tag>}
          </span>
        );
      },
    },
    {
      title: t("contrastInv.colLocation"),
      dataIndex: "location",
      key: "location",
      width: 110,
      render: (v?: string) => v ?? "-",
    },
    {
      title: t("contrastInv.colActions"),
      key: "actions",
      width: 300,
      render: (_: unknown, r: ContrastInventory) => (
        <Space size={4} wrap>
          <Button
            size="small"
            icon={<Plus size={12} />}
            onClick={() => {
              setAdjustTarget(r);
              adjustForm.setFieldsValue({ quantity: 1 });
            }}
          >
            {t("contrastInv.in")}
          </Button>
          <Button
            size="small"
            danger
            icon={<MinusCircle size={12} />}
            onClick={() => {
              setAdjustTarget(r);
              adjustForm.setFieldsValue({ quantity: 1 });
            }}
            disabled={(r.quantity ?? 0) <= 0}
          >
            {t("contrastInv.out")}
          </Button>
          <Button
            size="small"
            icon={<Pencil size={12} />}
            onClick={() => openEdit(r)}
          >
            {t("tableActions.contrastInv.editBatch")}
          </Button>
          {isExpired(r) && (r.quantity ?? 0) > 0 && (
            <Button
              size="small"
              danger
              icon={<Trash2 size={12} />}
              onClick={() => {
                setExpireTarget(r);
                setExpireQty(r.quantity ?? 0);
              }}
            >
              {t("tableActions.contrastInv.disposeExpired")}
            </Button>
          )}
        </Space>
      ),
    },
  ];

  return (
    <PageContainer padding={24}>
      <Card
        size="small"
        style={{
          marginBottom: "var(--space-4, 16px)",
          background:
            "linear-gradient(135deg,var(--color-primary-800),#1e3a8a)",
          border: "none",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "var(--space-2, 8px)",
          }}
        >
          <Space>
            <Package size={20} color="#fff" />
            <div>
              <div style={{ fontSize: 16, fontWeight: 700, color: "#fff" }}>
                {t("contrastInv.title")}
              </div>
              <div style={{ fontSize: 12, color: "#bfdbfe" }}>
                {t("contrastInv.subtitle")}
              </div>
            </div>
          </Space>
          <Space wrap>
            <Button
              size="small"
              icon={<ClipboardCheck size={12} />}
              onClick={openStocktake}
            >
              {t("tableActions.contrastInv.stocktake")}
            </Button>
            <Button
              size="small"
              icon={<Printer size={12} />}
              onClick={printInventory}
            >
              {t("tableActions.contrastInv.print")}
            </Button>
            <Button
              size="small"
              icon={<Archive size={12} />}
              onClick={() => setLogOpen(true)}
            >
              {t("contrastInv.stockLog")}
            </Button>
            <Button
              size="small"
              type="primary"
              ghost
              icon={<PackagePlus size={12} />}
              onClick={() => setReceiveOpen(true)}
              // [v3.0.6.31-1] 深色渐变卡头内固定白字, 避免浅色主题下深色文字叠深底
              style={{ color: "#fff", borderColor: "rgba(255,255,255,0.5)" }}
            >
              {t("contrastInv.receive")}
            </Button>
            <Button
              size="small"
              icon={<RefreshCw size={12} />}
              onClick={() => void load()}
              style={{
                color: "#fff",
                borderColor: "rgba(255,255,255,0.4)",
                background: "rgba(255,255,255,0.12)",
              }}
            >
              {t("contrastInv.refresh")}
            </Button>
          </Space>
        </div>
      </Card>

      {error && (
        <Alert
          type="error"
          showIcon
          message={t("contrastInv.loadFailedTitle")}
          description={error}
          style={{ marginBottom: "var(--space-4, 16px)" }}
          action={
            <Button size="small" onClick={() => void load()}>
              <RefreshCw size={14} /> {t("contrastInv.retry")}
            </Button>
          }
        />
      )}

      {(lowItems.length > 0 || expiredItems.length > 0) && !error && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: "var(--space-4, 16px)" }}
          message={`库存告警: ${lowItems.length} 项库存不足, ${expiredItems.length} 项已过期`}
          description={`低于阈值 (≤${LOW_THRESHOLD}ml) 的批次: ${lowItems.map((i) => i.name).join("、") || "无"}`}
        />
      )}

      <StatCardGrid
        minWidth={200}
        gap={16}
        style={{ marginBottom: "var(--space-4, 16px)" }}
      >
        <StatCard
          title={t("contrastInv.statBatches")}
          value={inventory.length}
          icon={<Package size={14} />}
          loading={loading}
        />
        <StatCard
          title={t("contrastInv.statTotalQty")}
          value={totalQty}
          suffix="ml"
          loading={loading}
        />
        <StatCard
          title={t("contrastInv.statLow")}
          value={lowItems.length}
          loading={loading}
          color="warning"
        />
        <StatCard
          title={t("contrastInv.statExpired")}
          value={expiredItems.length}
          loading={loading}
          color="error"
        />
      </StatCardGrid>

      <Card
        size="small"
        title={t("contrastInv.listTitle")}
        extra={
          <Space>
            <Input
              prefix={<Search size={14} style={{ color: "#999" }} />}
              placeholder={t("contrastInv.searchPlaceholder")}
              style={{ width: 220 }}
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              allowClear
            />
            <Text type="secondary" style={{ fontSize: 12 }}>
              {t("contrastInv.totalBatches", { n: filtered.length })}
            </Text>
          </Space>
        }
      >
        {loading ? (
          <div
            style={{ textAlign: "center", padding: "var(--space-12, 48px)" }}
          >
            <Spin size="large" />
          </div>
        ) : filtered.length === 0 ? (
          <Empty
            image={<AlertTriangle size={48} style={{ opacity: 0.4 }} />}
            description={
              error ? t("contrastInv.loadFailedShort") : t("contrastInv.empty")
            }
          />
        ) : (
          <DataTable
            rowKey="id"
            dataSource={filtered}
            columns={columns}
            pagination={false}
            scroll={{ x: 900 }}
          />
        )}
      </Card>

      <Modal
        title={`${adjustTarget ? adjustTarget.name : ""} - ${t("contrastInv.inOut")}`}
        open={!!adjustTarget}
        onCancel={() => setAdjustTarget(null)}
        footer={null}
        width={420}
      >
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: "var(--space-3, 12px)" }}
          message={`${t("contrastInv.currentRemaining")}: ${adjustTarget?.quantity ?? 0} ml`}
        />
        <Form form={adjustForm} layout="vertical" size="small">
          <Form.Item
            name="quantity"
            label={t("contrastInv.qtyLabel")}
            rules={[{ required: true, message: t("contrastInv.enterQty") }]}
          >
            <InputNumber min={1} max={9999} style={{ width: "100%" }} />
          </Form.Item>
          <Space>
            <Button
              type="primary"
              icon={<Plus size={12} />}
              loading={submitting}
              onClick={() => handleAdjust("in")}
            >
              {t("contrastInv.confirmIn")}
            </Button>
            <Button
              danger
              icon={<MinusCircle size={12} />}
              loading={submitting}
              onClick={() => handleAdjust("out")}
            >
              {t("contrastInv.confirmOut")}
            </Button>
          </Space>
        </Form>
      </Modal>

      <Modal
        title={t("contrastInv.receive")}
        open={receiveOpen}
        onCancel={() => setReceiveOpen(false)}
        onOk={handleReceive}
        okText={t("contrastInv.confirmIn")}
        confirmLoading={submitting}
        width={420}
      >
        <Form
          form={receiveForm}
          layout="vertical"
          size="small"
          style={{ marginTop: "var(--space-3, 12px)" }}
        >
          <Form.Item
            name="itemId"
            label={t("contrastInv.batchLabel")}
            rules={[{ required: true, message: t("contrastInv.selectBatch") }]}
          >
            <Select
              placeholder={t("contrastInv.selectBatchPlaceholder")}
              options={inventory.map((i) => ({
                value: i.id,
                label: `${i.name}${i.batchNo ? ` (${i.batchNo})` : ""} · 余量 ${i.quantity}ml`,
              }))}
            />
          </Form.Item>
          <Form.Item
            name="quantity"
            label={t("contrastInv.inQtyLabel")}
            initialValue={50}
            rules={[{ required: true, message: t("contrastInv.enterQty") }]}
          >
            <InputNumber min={1} style={{ width: "100%" }} />
          </Form.Item>
          <Row gutter={8}>
            <Col span={12}>
              <Form.Item
                name="expiryDate"
                label={t("contrastInv.expiryUpdate")}
              >
                <DatePicker style={{ width: "100%" }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="location"
                label={t("contrastInv.locationUpdate")}
              >
                <Input placeholder={t("contrastInv.locationPlaceholder")} />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>

      <Modal
        title={t("contrastInv.stockLog")}
        open={logOpen}
        onCancel={() => setLogOpen(false)}
        footer={null}
        width={560}
      >
        {logs.length === 0 ? (
          <Empty
            image={<Inbox size={48} style={{ opacity: 0.4 }} />}
            description={t("contrastInv.emptyLog")}
          />
        ) : (
          <DataTable
            scroll={{ x: "max-content" }}
            rowKey="id"
            pagination={false}
            dataSource={logs}
            columns={[
              { title: t("contrastInv.colTime"), dataIndex: "at", width: 160 },
              { title: t("contrastInv.colContrast"), dataIndex: "name" },
              {
                title: t("contrastInv.colDirection"),
                dataIndex: "action",
                width: 80,
                render: (v: string) => (
                  <Tag color={v === "in" ? "green" : "red"}>
                    {v === "in" ? t("contrastInv.in") : t("contrastInv.out")}
                  </Tag>
                ),
              },
              {
                title: t("contrastInv.colQty"),
                dataIndex: "quantity",
                width: 100,
                render: (v: number, r: StockLog) => (
                  <span
                    style={{
                      fontWeight: 600,
                      color:
                        r.action === "in"
                          ? "var(--color-success-600)"
                          : "var(--color-error-600)",
                    }}
                  >
                    {r.action === "in" ? "+" : "-"}
                    {v} ml
                  </span>
                ),
              },
              {
                title: t("contrastInv.colOperator"),
                dataIndex: "operator",
                width: 100,
              },
            ]}
          />
        )}
      </Modal>

      <Modal
        title={`${t("tableActions.contrastInv.editTitle")} · ${editTarget?.name ?? ""}`}
        open={!!editTarget}
        onCancel={() => setEditTarget(null)}
        onOk={handleEdit}
        confirmLoading={submitting}
        okText={t("tableActions.common.save")}
        cancelText={t("tableActions.common.cancel")}
        width={460}
      >
        <Form form={editForm} layout="vertical" size="small">
          <Row gutter={8}>
            <Col span={12}>
              <Form.Item
                name="quantity"
                label={t("contrastInv.colRemaining")}
                rules={[{ required: true }]}
              >
                <InputNumber min={0} max={999999} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="batchNo" label={t("contrastInv.colBatchNo")}>
                <Input />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={8}>
            <Col span={12}>
              <Form.Item name="expiryDate" label={t("contrastInv.colExpiry")}>
                <DatePicker style={{ width: "100%" }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="location" label={t("contrastInv.colLocation")}>
                <Input />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>

      <Modal
        title={`${t("tableActions.contrastInv.disposeTitle")} · ${expireTarget?.name ?? ""}`}
        open={!!expireTarget}
        onCancel={() => setExpireTarget(null)}
        onOk={handleExpire}
        confirmLoading={submitting}
        okText={t("tableActions.contrastInv.disposeExpired")}
        cancelText={t("tableActions.common.cancel")}
        width={460}
      >
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: "var(--space-3, 12px)" }}
          message={`${t("contrastInv.expired")}: ${expireTarget?.expiryDate ?? "-"}`}
          description={t("tableActions.contrastInv.disposeHint")}
        />
        <div style={{ fontSize: 12, marginBottom: "var(--space-2, 8px)" }}>
          {t("contrastInv.currentRemaining")}: {expireTarget?.quantity ?? 0} ml
        </div>
        <InputNumber
          min={1}
          max={expireTarget?.quantity ?? 1}
          value={expireQty}
          onChange={(v) => setExpireQty(Number(v ?? 0))}
          style={{ width: "100%" }}
          addonAfter="ml"
        />
      </Modal>

      <Modal
        title={t("tableActions.contrastInv.stocktakeTitle")}
        open={stocktakeOpen}
        onCancel={() => setStocktakeOpen(false)}
        width={860}
        footer={[
          <Button key="export" onClick={handleStocktakeExport}>
            {t("tableActions.contrastInv.exportStocktake")}
          </Button>,
          <Button key="cancel" onClick={() => setStocktakeOpen(false)}>
            {t("tableActions.common.cancel")}
          </Button>,
          <Button
            key="save"
            type="primary"
            loading={stocktakeSaving}
            onClick={() => void handleStocktakeSave()}
          >
            {t("tableActions.contrastInv.saveStocktake")} (
            {changedStocktakeCount})
          </Button>,
        ]}
      >
        <DataTable
          rowKey="id"
          dataSource={inventory}
          hideToolbar
          pagination={false}
          columns={[
            {
              title: t("contrastInv.colName"),
              dataIndex: "name",
              key: "name",
              width: 160,
            },
            {
              title: t("contrastInv.colBatchNo"),
              dataIndex: "batchNo",
              key: "batchNo",
              width: 120,
              render: (v?: string) => v || "-",
            },
            {
              title: t("contrastInv.colExpiry"),
              dataIndex: "expiryDate",
              key: "expiryDate",
              width: 120,
              render: (v: string, r: ContrastInventory) => (
                <span>
                  {v || "-"}{" "}
                  {isExpired(r) && (
                    <Tag color="error">{t("contrastInv.expired")}</Tag>
                  )}
                </span>
              ),
            },
            {
              title: t("tableActions.contrastInv.systemQty"),
              dataIndex: "quantity",
              key: "quantity",
              width: 120,
              render: (v: number) => `${v ?? 0} ml`,
            },
            {
              title: t("tableActions.contrastInv.actualQty"),
              key: "actualQty",
              width: 160,
              render: (_: unknown, r: ContrastInventory) => (
                <InputNumber
                  min={0}
                  max={999999}
                  value={stocktakeValues[r.id] ?? r.quantity ?? 0}
                  onChange={(v) =>
                    setStocktakeValues((prev) => ({
                      ...prev,
                      [r.id]: Number(v ?? 0),
                    }))
                  }
                  style={{ width: "100%" }}
                  addonAfter="ml"
                />
              ),
            },
            {
              title: t("tableActions.contrastInv.diff"),
              key: "diff",
              width: 100,
              render: (_: unknown, r: ContrastInventory) => {
                const diff =
                  (stocktakeValues[r.id] ?? r.quantity ?? 0) -
                  (r.quantity ?? 0);
                return (
                  <span
                    style={{
                      fontWeight: 600,
                      color:
                        diff === 0
                          ? undefined
                          : diff > 0
                            ? "var(--color-success-600)"
                            : "var(--color-error-600)",
                    }}
                  >
                    {diff > 0 ? `+${diff}` : diff}
                  </span>
                );
              },
            },
          ]}
        />
      </Modal>
    </PageContainer>
  );
};

export default ContrastInventoryPage;

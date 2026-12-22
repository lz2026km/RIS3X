import { usePagination } from "../../hooks/usePagination";
import { dicomSrApi, type DicomSrTemplate } from "../../services/api/dicomApi";
import {
  Card,
  Button,
  Space,
  Tag,
  Modal,
  Form,
  Input,
  message,
  Popconfirm,
  Empty,
  Descriptions,
} from "antd";
import { FileText, Plus, Edit, Trash, RefreshCw, Eye } from "lucide-react";
import { Inbox } from "lucide-react";
import React, { useState, useEffect, useCallback } from "react";
import { t } from "../../i18n/appI18n";

export const DicomSrTemplatePage: React.FC = () => {
  const [templates, setTemplates] = useState<DicomSrTemplate[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] =
    useState<DicomSrTemplate | null>(null);
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [selectedTemplate, setSelectedTemplate] =
    useState<DicomSrTemplate | null>(null);
  // [W3-C] 受控分页: SR 模板列表
  const listPagination = usePagination(templates, 10);

  const fetchTemplates = useCallback(async () => {
    setLoading(true);
    try {
      const res = await dicomSrApi.getTemplates();
      if (res.success && res.data) {
        setTemplates(res.data);
      }
    } catch {
      message.warning(t("srTpl.loadFailed"));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchTemplates();
  }, [fetchTemplates]);

  const handleCreate = () => {
    setEditingTemplate(null);
    form.resetFields();
    setModalOpen(true);
  };

  const handleEdit = (template: DicomSrTemplate) => {
    setEditingTemplate(template);
    form.setFieldsValue({
      label: template.label,
      labelEn: template.labelEn,
      description: template.description,
      tid: template.tid,
    });
    setModalOpen(true);
  };

  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      setSaving(true);
      // [v3.0.6.16-6] 改为调用真实后端 (此前只改本地 state + 弹绿勾, 刷新还原)
      if (editingTemplate) {
        const res = await dicomSrApi.updateTemplate(editingTemplate.id, values);
        if (!res.success) {
          message.error(res.error?.message ?? t("srTpl.updateFailed"));
          return;
        }
        message.success(t("srTpl.updated"));
      } else {
        const res = await dicomSrApi.createTemplate(values);
        if (!res.success) {
          message.error(res.error?.message ?? t("srTpl.createFailed"));
          return;
        }
        message.success(t("srTpl.created"));
      }
      setModalOpen(false);
      await fetchTemplates();
    } catch (err) {
      const e = err as { errorFields?: unknown; message?: string };
      if (e?.errorFields) return;
      message.error(e?.message ?? t("srTpl.saveFailed"));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await dicomSrApi.deleteTemplate(id);
      if (!res.success) {
        message.error(res.error?.message ?? t("srTpl.deleteFailed"));
        return;
      }
      setTemplates((prev) => prev.filter((t) => t.id !== id));
      message.success(t("srTpl.deleted"));
    } catch (e) {
      message.error((e as Error)?.message ?? t("srTpl.deleteFailed"));
    }
  };

  const columns = [
    {
      title: t("srTpl.colId"),
      dataIndex: "id",
      key: "id",
      width: 120,
      render: (id: string) => <code style={{ fontSize: 12 }}>{id}</code>,
    },
    { title: t("srTpl.colLabel"), dataIndex: "label", key: "label" },
    { title: t("srTpl.colLabelEn"), dataIndex: "labelEn", key: "labelEn" },
    {
      title: "TID",
      dataIndex: "tid",
      key: "tid",
      render: (tid: string) => <Tag color="purple">{tid}</Tag>,
    },
    {
      title: t("srTpl.colDescription"),
      dataIndex: "description",
      key: "description",
      ellipsis: true,
    },
    {
      title: t("srTpl.colAction"),
      key: "action",
      width: 180,
      render: (_: unknown, r: DicomSrTemplate) => (
        <Space size="small">
          <Button
            size="small"
            icon={<Eye size={12} />}
            onClick={() => {
              setSelectedTemplate(r);
              setDetailOpen(true);
            }}
          >
            {t("srTpl.detail")}
          </Button>
          <Button
            size="small"
            icon={<Edit size={12} />}
            onClick={() => handleEdit(r)}
          >
            {t("srTpl.edit")}
          </Button>
          <Popconfirm
            title={t("srTpl.deleteConfirm")}
            onConfirm={() => handleDelete(r.id)}
          >
            <Button size="small" danger icon={<Trash size={12} />}>
              {t("srTpl.delete")}
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div
      style={{
        padding: "var(--space-6, 24px)",
        background: "var(--bg-primary)",
      }}
    >
      <Space style={{ marginBottom: "var(--space-4, 16px)" }}>
        <FileText size={20} color="var(--color-primary-600)" />
        <span style={{ fontSize: 18, fontWeight: 600 }}>
          {t("srTpl.title")}
        </span>
        <Tag color="cyan">{t("srTpl.structuredReport")}</Tag>
      </Space>

      <Card
        size="small"
        title={t("w9d.srTpl.listTitle", { count: templates.length })}
        extra={
          <Space>
            <Button icon={<RefreshCw size={14} />} onClick={fetchTemplates}>
              {t("srTpl.refresh")}
            </Button>
            <Button
              type="primary"
              icon={<Plus size={14} />}
              onClick={handleCreate}
            >
              {t("srTpl.newTemplate")}
            </Button>
          </Space>
        }
      >
        <DataTable
          dataSource={listPagination.pageData}
          columns={columns}
          rowKey="id"
          loading={loading}
          pagination={listPagination.pagination}
          scroll={{ x: "max-content" }}
        />
      </Card>

      <Modal
        title={
          editingTemplate ? t("srTpl.editTemplate") : t("srTpl.newTemplate")
        }
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={handleSave}
        confirmLoading={saving}
        width={560}
      >
        <Form form={form} layout="vertical" size="small">
          <Form.Item
            name="label"
            label={t("srTpl.colLabel")}
            rules={[{ required: true }]}
          >
            <Input placeholder={t("srTpl.labelPlaceholder")} />
          </Form.Item>
          <Form.Item
            name="labelEn"
            label={t("srTpl.colLabelEn")}
            rules={[{ required: true }]}
          >
            <Input placeholder={t("srTpl.labelEnPlaceholder")} />
          </Form.Item>
          <Form.Item
            name="tid"
            label={t("srTpl.tidLabel")}
            rules={[{ required: true }]}
          >
            <Input placeholder="TID 1500" />
          </Form.Item>
          <Form.Item name="description" label={t("srTpl.colDescription")}>
            <Input.TextArea
              rows={3}
              placeholder={t("srTpl.descriptionPlaceholder")}
            />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={t("srTpl.detailTitle")}
        open={detailOpen}
        onCancel={() => setDetailOpen(false)}
        footer={
          <Button onClick={() => setDetailOpen(false)}>
            {t("srTpl.close")}
          </Button>
        }
        width={560}
      >
        {selectedTemplate ? (
          <Descriptions column={1} size="small" bordered>
            <Descriptions.Item label={t("srTpl.colId")}>
              {selectedTemplate.id}
            </Descriptions.Item>
            <Descriptions.Item label={t("srTpl.cnName")}>
              {selectedTemplate.label}
            </Descriptions.Item>
            <Descriptions.Item label={t("srTpl.colLabelEn")}>
              {selectedTemplate.labelEn}
            </Descriptions.Item>
            <Descriptions.Item label="TID">
              {selectedTemplate.tid}
            </Descriptions.Item>
            <Descriptions.Item label={t("srTpl.colDescription")}>
              {selectedTemplate.description}
            </Descriptions.Item>
          </Descriptions>
        ) : (
          <Empty
            description={t("srTpl.noData")}
            image={<Inbox size={48} style={{ opacity: 0.4 }} />}
          />
        )}
      </Modal>
    </div>
  );
};

export default DicomSrTemplatePage;

import { DataTable } from "../../components/common";

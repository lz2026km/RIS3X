// ============================================================
// G005 放射科RIS系统 v1.0.2 - 模板设计器
// Phase R2：拖拽式可视化模板设计器
// 左：字段库 / 中：画布 / 右：属性面板 / 顶：元数据
// ============================================================

import React, { useState, useRef, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { message } from "antd";
import { StatCard } from "../components/common/StatCard";
import { AppText } from "../components/common/AppText";
import { DataTable } from "../components/common";
import {
  ChevronLeft,
  Save,
  Eye,
  Plus,
  Trash2,
  GripVertical,
  Type,
  Hash,
  Calendar,
  ToggleLeft,
  ListChecks,
  Sliders,
  Calculator,
  FileText,
  ChevronDown,
  Copy,
  Settings,
  Image as ImageIcon,
  Tag,
  ListOrdered,
  FileSpreadsheet,
  Code,
  Info,
  Check,
  X,
  Sparkles,
  Maximize2,
  Minimize2,
  GitMerge,
  Activity,
  ArrowUp,
  ArrowDown,
  Braces,
  Layers,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import {
  STRUCTURED_FIELD_TEMPLATES,
  type TemplateFieldDefinition,
} from "../data/structuredFieldTemplates";
import { v3WritingApi } from "../services/api/v3Api";
import { api } from "../services/api/client";
import { uniqueId } from "../utils/uniqueId";
// [v3.0.6.11-99 Wave2B P1] 可视化设计器: 变量面板 (templateVariables) + 结构化内容保存 (templatesApi)
import { TEMPLATE_VARIABLES } from "../utils/templateVariables";
import {
  templatesApi,
  type TemplateBlock,
  type TemplateStructure,
} from "../services/api/templatesApi";
import { t } from "../i18n/appI18n";
import { Typography } from "antd";
import { PageContainer } from "../components/common";
// [v3.0.6.16-0] 原生 select 改用设计系统 AppSelectField
import { AppSelectField } from "../components/common/AppSelectField";

const { Title } = Typography;

// ============================================================
// 字段类型配置
// ============================================================
interface FieldTypeMeta {
  type:
    | TemplateFieldDefinition["dataType"]
    | "length"
    | "area"
    | "volume"
    | "image"
    | "annotation"
    | "formula"
    | "snippet";
  label: string;
  icon: LucideIcon;
  color: string;
  description: string;
  category: "basic" | "select" | "measure" | "special";
}

const FIELD_TYPE_META: FieldTypeMeta[] = [
  {
    type: "text",
    label: t("templateDesigner.field.text"),
    icon: Type,
    color: "var(--color-primary-500)",
    description: t("templateDesigner.field.textDesc"),
    category: "basic",
  },
  {
    type: "number",
    label: t("templateDesigner.field.number"),
    icon: Hash,
    color: "var(--color-info-600)",
    description: t("templateDesigner.field.numberDesc"),
    category: "basic",
  },
  {
    type: "date",
    label: t("templateDesigner.field.date"),
    icon: Calendar,
    color: "#7c3aed",
    description: t("templateDesigner.field.dateDesc"),
    category: "basic",
  },
  {
    type: "boolean",
    label: t("templateDesigner.field.boolean"),
    icon: ToggleLeft,
    color: "#10b981",
    description: t("templateDesigner.field.booleanDesc"),
    category: "basic",
  },
  {
    type: "enum",
    label: t("templateDesigner.field.enum"),
    icon: ListChecks,
    color: "var(--color-warning-500)",
    description: t("templateDesigner.field.enumDesc"),
    category: "select",
  },
  {
    type: "multi-enum",
    label: t("templateDesigner.field.multiEnum"),
    icon: ListOrdered,
    color: "#f97316",
    description: t("templateDesigner.field.multiEnumDesc"),
    category: "select",
  },
  {
    type: "scale",
    label: t("templateDesigner.field.scale"),
    icon: Sliders,
    color: "#a855f7",
    description: t("templateDesigner.field.scaleDesc"),
    category: "select",
  },
  {
    type: "length",
    label: t("templateDesigner.field.length"),
    icon: Calculator,
    color: "var(--color-error-600)",
    description: t("templateDesigner.field.lengthDesc"),
    category: "measure",
  },
  {
    type: "area",
    label: t("templateDesigner.field.area"),
    icon: Calculator,
    color: "var(--color-error-600)",
    description: t("templateDesigner.field.areaDesc"),
    category: "measure",
  },
  {
    type: "volume",
    label: t("templateDesigner.field.volume"),
    icon: Calculator,
    color: "var(--color-error-600)",
    description: t("templateDesigner.field.volumeDesc"),
    category: "measure",
  },
  {
    type: "image",
    label: t("templateDesigner.field.image"),
    icon: ImageIcon,
    color: "#0ea5e9",
    description: t("templateDesigner.field.imageDesc"),
    category: "special",
  },
  {
    type: "annotation",
    label: t("templateDesigner.field.annotation"),
    icon: Tag,
    color: "#0ea5e9",
    description: t("templateDesigner.field.annotationDesc"),
    category: "special",
  },
  {
    type: "formula",
    label: t("templateDesigner.field.formula"),
    icon: Code,
    color: "#6366f1",
    description: t("templateDesigner.field.formulaDesc"),
    category: "special",
  },
  {
    type: "snippet",
    label: t("templateDesigner.field.snippet"),
    icon: FileText,
    color: "var(--text-secondary)",
    description: t("templateDesigner.field.snippetDesc"),
    category: "special",
  },
];

const FIELD_LIBRARY_GROUPS: Array<{
  key: string;
  label: string;
  types: string[];
}> = [
  {
    key: "basic",
    label: t("templateDesigner.group.basic"),
    types: ["text", "number", "date", "boolean"],
  },
  {
    key: "select",
    label: t("templateDesigner.group.select"),
    types: ["enum", "multi-enum", "scale"],
  },
  {
    key: "measure",
    label: t("templateDesigner.group.measure"),
    types: ["length", "area", "volume"],
  },
  {
    key: "special",
    label: t("templateDesigner.group.special"),
    types: ["image", "annotation", "formula", "snippet"],
  },
];

const PRESET_SECTIONS = [
  {
    id: "sec-findings",
    name: t("templateDesigner.section.findings"),
    order: 1,
    color: "var(--color-primary-800)",
  },
  {
    id: "sec-impression",
    name: t("templateDesigner.section.impression"),
    order: 2,
    color: "#7c3aed",
  },
  {
    id: "sec-rec",
    name: t("templateDesigner.section.recommendation"),
    order: 3,
    color: "var(--color-info-600)",
  },
  {
    id: "sec-comp",
    name: t("templateDesigner.section.comparison"),
    order: 4,
    color: "var(--color-warning-500)",
  },
  {
    id: "sec-tech",
    name: t("templateDesigner.section.technique"),
    order: 5,
    color: "var(--text-secondary)",
  },
];

const PRESET_CATEGORIES = [
  "BI-RADS",
  "Lung-RADS",
  "PI-RADS",
  "CAD-RADS",
  "LI-RADS",
  "C-RADS",
  "TI-RADS",
  "O-RADS",
  "RECIST 1.1",
  "PERCIST",
  "Deauville",
  "Hopkins",
  "Mannheim",
];

// [v3.0.6.11-99 Wave2B (模板设计器 P1)] 可视化模式 — 结构化字段面板 (RECIST/RADS 等)
const STRUCTURED_FIELD_PRESETS: Array<{
  fieldKey: string;
  label: string;
  desc: string;
  color: string;
}> = [
  {
    fieldKey: "RECIST",
    label: t("templateDesigner.structured.recist"),
    desc: t("templateDesigner.structured.recistDesc"),
    color: "var(--color-error-600)",
  },
  {
    fieldKey: "lungRads",
    label: "Lung-RADS",
    desc: t("templateDesigner.structured.lungRadsDesc"),
    color: "var(--color-info-600)",
  },
  {
    fieldKey: "biRads",
    label: "BI-RADS",
    desc: t("templateDesigner.structured.biRadsDesc"),
    color: "#7c3aed",
  },
  {
    fieldKey: "piRads",
    label: "PI-RADS",
    desc: t("templateDesigner.structured.piRadsDesc"),
    color: "var(--color-warning-500)",
  },
  {
    fieldKey: "liRads",
    label: "LI-RADS",
    desc: t("templateDesigner.structured.liRadsDesc"),
    color: "#10b981",
  },
  {
    fieldKey: "tiRads",
    label: "TI-RADS",
    desc: t("templateDesigner.structured.tiRadsDesc"),
    color: "#f97316",
  },
  {
    fieldKey: "cadRads",
    label: "CAD-RADS",
    desc: t("templateDesigner.structured.cadRadsDesc"),
    color: "var(--color-error-600)",
  },
  {
    fieldKey: "lesionSize",
    label: t("templateDesigner.structured.lesionSize"),
    desc: t("templateDesigner.structured.lesionSizeDesc"),
    color: "#6366f1",
  },
  {
    fieldKey: "lymphNodes",
    label: t("templateDesigner.structured.lymphNodes"),
    desc: t("templateDesigner.structured.lymphNodesDesc"),
    color: "#0ea5e9",
  },
  {
    fieldKey: "effusion",
    label: t("templateDesigner.structured.effusion"),
    desc: t("templateDesigner.structured.effusionDesc"),
    color: "#0ea5e9",
  },
];

// 可视化模式段落预设 (所见/印象/结论 等)
const VISUAL_SECTION_PRESETS = [
  {
    name: t("templateDesigner.section.findings"),
    color: "var(--color-primary-800)",
  },
  { name: t("templateDesigner.section.impression"), color: "#7c3aed" },
  {
    name: t("templateDesigner.section.recommendation"),
    color: "var(--color-info-600)",
  },
  {
    name: t("templateDesigner.section.conclusion"),
    color: "var(--color-warning-500)",
  },
  {
    name: t("templateDesigner.section.comparison"),
    color: "var(--text-secondary, #475569)",
  },
];

const defaultVisualBlocks = (): TemplateStructure => [
  { type: "text", content: t("templateDesigner.defaultFindings") },
  { type: "text", content: "" },
  { type: "text", content: t("templateDesigner.defaultImpression") },
  { type: "text", content: "" },
  { type: "text", content: t("templateDesigner.defaultRecommendation") },
  { type: "text", content: "" },
];

// ---------- IHE RR / DICOM SR 模板 ----------
interface IheRRMapping {
  fieldId: string;
  fieldLabel: string;
  srTemplateId: string;
  srTemplateName: string;
  mappingPath: string;
  complianceStatus: "compliant" | "partial" | "non-compliant";
}

const IHE_RR_TEMPLATES = [
  { id: "SR-TID-1500", name: t("templateDesigner.sr.tid1500") },
  { id: "SR-TID-1501", name: t("templateDesigner.sr.tid1501") },
  { id: "SR-TID-1502", name: t("templateDesigner.sr.tid1502") },
  { id: "SR-TID-1503", name: t("templateDesigner.sr.tid1503") },
  { id: "SR-TID-1504", name: t("templateDesigner.sr.tid1504") },
  { id: "SR-TID-1400", name: t("templateDesigner.sr.tid1400") },
  { id: "SR-MR-RR-001", name: t("templateDesigner.sr.rr001") },
  { id: "SR-MR-RR-002", name: t("templateDesigner.sr.rr002") },
  { id: "SR-MR-RR-003", name: t("templateDesigner.sr.rr003") },
  { id: "SR-MR-RR-004", name: t("templateDesigner.sr.rr004") },
];

// ---------- 条件规则 ----------
interface ConditionalRule {
  id: string;
  fieldId: string;
  operator: "equals" | "not-equals" | "greater-than" | "less-than";
  value: string;
  targetFieldId: string;
  action: "show" | "hide" | "require";
}

// ---------- 模板段落 / 预览元信息 ----------
interface TemplateSection {
  id: string;
  name: string;
  order: number;
  color: string;
  fields: TemplateFieldDefinition[];
}

interface TemplateMeta {
  name: string;
  modality: string;
  bodyPart: string;
  version: string;
  author: string;
}

// ============================================================
// 主组件
// ============================================================
export default function TemplateDesignerPage() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const canvasRef = useRef<HTMLDivElement>(null);
  const [activeRightTab, setActiveRightTab] = useState<
    "properties" | "conditional" | "sr-mapping"
  >("properties");

  const initialTemplate = id
    ? STRUCTURED_FIELD_TEMPLATES.find((tpl) => tpl.id === id) ||
      STRUCTURED_FIELD_TEMPLATES[0]
    : null;

  /**
   * [v3.0.6.16-6] URL 上的 :id 是否真的是后端模板库里的模板?
   *
   * 背景: /template-designer/:id 可能是 (a) 后端真实模板, (b) 前端内置种子模板
   * (tpl-chest-ct-001…), (c) 一个无效/过期链接。此前把 (b)(c) 也当后端 id 用,
   * 保存/克隆直接打 /templates/<id> 得到 404。
   * 这里用一次 list() (必然 200) 来判定, 避免用 getById 探测产生 404 噪声。
   */
  const [backendIdKnown, setBackendIdKnown] = useState(false);
  useEffect(() => {
    if (!id) {
      setBackendIdKnown(false);
      return;
    }
    let cancelled = false;
    void (async () => {
      const res = await templatesApi.list().catch(() => null);
      if (cancelled) return;
      const raw = res?.data as unknown;
      const rows = Array.isArray(raw)
        ? (raw as Array<{ id?: string }>)
        : Array.isArray((raw as { data?: unknown } | null)?.data)
          ? (raw as { data: Array<{ id?: string }> }).data
          : [];
      setBackendIdKnown(rows.some((r) => r?.id === id));
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const [meta, setMeta] = useState({
    name: initialTemplate?.name || t("templateDesigner.newTemplate"),
    code: initialTemplate?.id || "tpl-custom-001",
    modality: initialTemplate?.modality || "CT",
    bodyPart:
      initialTemplate?.bodyPart || t("templateDesigner.defaultBodyPart"),
    version: initialTemplate?.version || "v1.0",
    description: initialTemplate?.description || "",
    author: t("templateDesigner.currentDoctor"),
    scope: "department" as "default" | "department" | "personal",
    minAge: 0,
    maxAge: 120,
    gender: "all" as "all" | "male" | "female",
    // [v3.0.6.11-100 Wave2C P2] 模板类型: 全文/段落/短语 (保存时写入, 模板库分类展示)
    templateType: "SECTION" as "FULL" | "SECTION" | "PHRASE",
  });

  const [sections, setSections] = useState<TemplateSection[]>(() => {
    if (initialTemplate) {
      const sectionMap = new Map<string, TemplateFieldDefinition[]>();
      for (const f of initialTemplate.fields) {
        if (!sectionMap.has(f.fieldGroup)) sectionMap.set(f.fieldGroup, []);
        sectionMap.get(f.fieldGroup)!.push(f);
      }
      const result: TemplateSection[] = [];
      let idx = 0;
      for (const [groupName, fields] of sectionMap.entries()) {
        result.push({
          id: `sec-${idx}`,
          name: groupName,
          order: idx,
          color: PRESET_SECTIONS[idx % PRESET_SECTIONS.length]!.color,
          fields,
        });
        idx++;
      }
      return result;
    }
    return [
      {
        id: "sec-0",
        name: t("templateDesigner.section.findings"),
        order: 0,
        color: "var(--color-primary-800)",
        fields: [],
      },
      {
        id: "sec-1",
        name: t("templateDesigner.section.impression"),
        order: 1,
        color: "#7c3aed",
        fields: [],
      },
    ];
  });

  const [selectedFieldId, setSelectedFieldId] = useState<string | null>(null);
  const [selectedSectionId, setSelectedSectionId] = useState<string | null>(
    null,
  );
  const [, setDraggedType] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // ---------- [v3.0.6.11-99 Wave2B P1] 可视化模式: 段落块画布 ----------
  const [designerMode, setDesignerMode] = useState<"fields" | "visual">(
    "fields",
  );
  const [visualApiId, setVisualApiId] = useState<string | null>(null);
  /** [v3.0.6.16-6] 写后端时真正可用的模板 id: 会话内创建/解析出来的 id 优先,
   *  否则仅当 URL 上的 :id 确实存在于后端模板库时才用它 (避免对无效链接打 404)。 */
  const writableBackendId = visualApiId ?? (backendIdKnown ? id : null);
  const [visualLoading, setVisualLoading] = useState(false);
  const [visualBlocks, setVisualBlocks] = useState<TemplateStructure>(() =>
    defaultVisualBlocks(),
  );
  const [selectedVisualIdx, setSelectedVisualIdx] = useState<number | null>(
    null,
  );

  // 进入可视化模式且带模板 id 时读取已保存的 structure, 失败(无/不存在)回退默认段落
  useEffect(() => {
    if (designerMode !== "visual" || !id) return;
    let cancelled = false;
    setVisualLoading(true);
    templatesApi
      .getStructure(id)
      .then((res) => {
        if (cancelled || !res.success) return;
        if (
          Array.isArray(res.data?.structure) &&
          res.data.structure.length > 0
        ) {
          setVisualBlocks(res.data.structure);
          setVisualApiId(id);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setVisualLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [designerMode, id]);

  const insertVisualBlock = (block: TemplateBlock, idx?: number | null) => {
    const at = idx != null && idx >= 0 ? idx + 1 : visualBlocks.length;
    setVisualBlocks((prev) => [...prev.slice(0, at), block, ...prev.slice(at)]);
    setSelectedVisualIdx(at);
  };

  const moveVisualBlock = (idx: number, dir: -1 | 1) => {
    setVisualBlocks((prev) => {
      const next = [...prev];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      const tmp: TemplateBlock = next[idx] ?? { type: "text", content: "" };
      next[idx] = next[target] ?? tmp;
      next[target] = tmp;
      return next;
    });
    setSelectedVisualIdx(idx + dir);
  };

  const removeVisualBlock = (idx: number) => {
    setVisualBlocks((prev) => prev.filter((_, i) => i !== idx));
    setSelectedVisualIdx(null);
  };

  const changeVisualBlockContent = (idx: number, content: string) => {
    setVisualBlocks((prev) =>
      prev.map((b, i) => (i === idx ? { ...b, content } : b)),
    );
  };

  const visualContent = visualBlocks
    .map((b) => b.content)
    .filter((c) => c && c.trim() !== "")
    .join("\n");

  // 保存可视化模板: 有 id → PATCH structure; 无 id → 先 create 再写入 structure
  // [v3.0.6.11-100 Wave2C P2] 保存时写入 templateType (全文/段落/短语), 模板库分类 Tab 区分展示
  // [v3.0.6.16-6] 修复: URL 里的 id 可能是页面本地种子模板 id (TMP001…), 它并不存在于
  //   后端模板库 —— 直接 PATCH/PUT 会 404。本地 id 一律走 create 落地成真实模板。
  const saveVisualTemplate = async () => {
    const content = visualContent;
    const targetId = writableBackendId;
    try {
      if (targetId) {
        const res = await templatesApi.saveStructure(
          targetId,
          visualBlocks,
          content,
        );
        if (res.success) {
          await templatesApi
            .update(targetId, { templateType: meta.templateType })
            .catch(() => {
              /* 类型字段更新失败不阻塞 */
            });
          setVisualApiId(targetId);
          message.success(
            `可视化模板已保存 (${targetId}, ${meta.templateType})`,
          );
        } else {
          message.error(res.error?.message || t("templateDesigner.saveFailed"));
        }
      } else {
        const res = await templatesApi.create({
          name: meta.name || t("templateDesigner.visualTemplate"),
          category: meta.modality || "CT",
          modality: meta.modality,
          bodyPart: meta.bodyPart || t("templateDesigner.general"),
          templateType: meta.templateType,
          body: content || t("templateDesigner.toEdit"),
          structure: visualBlocks,
          createdById: "u-current",
        });
        if (res.success && res.data?.id) {
          setVisualApiId(res.data.id);
          message.success(
            `已创建模板 ${res.data.id}, 段落结构已保存 (${meta.templateType})`,
          );
        } else {
          message.error(
            res.error?.message || t("templateDesigner.createFailed"),
          );
        }
      }
    } catch (e) {
      message.error("可视化保存失败: " + ((e as Error)?.message || String(e)));
    }
  };

  // ---------- IHE RR / 条件规则状态 ----------
  const [srMappings, setSrMappings] = useState<IheRRMapping[]>([]);
  const [conditionalRules, setConditionalRules] = useState<ConditionalRule[]>(
    [],
  );
  const [selectedSrTemplate, setSelectedSrTemplate] = useState("SR-MR-RR-001");
  const [complianceScore, setComplianceScore] = useState(0);

  const selectedField = sections
    .flatMap((s) => s.fields)
    .find((f) => f.id === selectedFieldId);
  const selectedSection = sections.find((s) => s.id === selectedSectionId);

  const allFields = sections.flatMap((s) => s.fields);

  const addField = (
    sectionId: string,
    type: TemplateFieldDefinition["dataType"] | string,
  ) => {
    const typeMeta = FIELD_TYPE_META.find((ftMeta) => ftMeta.type === type);
    if (!typeMeta) return;
    let storedType: TemplateFieldDefinition["dataType"] = "text";
    if (
      [
        "text",
        "number",
        "date",
        "boolean",
        "enum",
        "multi-enum",
        "scale",
      ].includes(type as string)
    ) {
      storedType = type as TemplateFieldDefinition["dataType"];
    } else if (["length", "area", "volume"].includes(type as string)) {
      storedType = "number";
    }
    const newField: TemplateFieldDefinition = {
      id: uniqueId("f"),
      fieldKey: uniqueId("field"),
      fieldLabel: typeMeta.label,
      fieldGroup:
        sections.find((s) => s.id === sectionId)?.name ||
        t("templateDesigner.section.findings"),
      dataType: storedType,
      required: false,
      order: sections.find((s) => s.id === sectionId)?.fields.length || 0,
      unit:
        type === "length"
          ? "mm"
          : type === "area"
            ? "mm²"
            : type === "volume"
              ? "cm³"
              : type === "density"
                ? "HU"
                : undefined,
    };
    setSections((prev) =>
      prev.map((s) =>
        s.id === sectionId ? { ...s, fields: [...s.fields, newField] } : s,
      ),
    );
    setSelectedFieldId(newField.id);
  };

  const removeField = (fieldId: string) => {
    setSections((prev) =>
      prev.map((s) => ({
        ...s,
        fields: s.fields.filter((f) => f.id !== fieldId),
      })),
    );
    if (selectedFieldId === fieldId) setSelectedFieldId(null);
    setSrMappings((prev) => prev.filter((m) => m.fieldId !== fieldId));
    setConditionalRules((prev) =>
      prev.filter((r) => r.fieldId !== fieldId && r.targetFieldId !== fieldId),
    );
  };

  const updateField = (
    fieldId: string,
    patch: Partial<TemplateFieldDefinition>,
  ) => {
    setSections((prev) =>
      prev.map((s) => ({
        ...s,
        fields: s.fields.map((f) =>
          f.id === fieldId ? { ...f, ...patch } : f,
        ),
      })),
    );
  };

  const addSection = () => {
    const newSection = {
      id: uniqueId("sec"),
      name: `新章节 ${sections.length + 1}`,
      order: sections.length,
      color: PRESET_SECTIONS[sections.length % PRESET_SECTIONS.length]!.color,
      fields: [],
    };
    setSections([...sections, newSection]);
  };

  const removeSection = (sectionId: string) => {
    if (sections.length <= 1) {
      message.warning(t("templateDesigner.needOneSection"));
      return;
    }
    setSections((prev) => prev.filter((s) => s.id !== sectionId));
    if (selectedSectionId === sectionId) setSelectedSectionId(null);
  };

  const handleDragStart = (e: React.DragEvent, type: string) => {
    setDraggedType(type);
    e.dataTransfer.setData("text/plain", type);
    e.dataTransfer.effectAllowed = "copy";
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  };

  const handleDrop = (e: React.DragEvent, sectionId: string) => {
    e.preventDefault();
    const type = e.dataTransfer.getData(
      "text/plain",
    ) as TemplateFieldDefinition["dataType"];
    if (type) addField(sectionId, type);
    setDraggedType(null);
  };

  // ---------- 条件规则操作 ----------
  const addConditionalRule = () => {
    if (allFields.length < 2) {
      message.warning(t("templateDesigner.needTwoFields"));
      return;
    }
    const newRule: ConditionalRule = {
      id: uniqueId("rule"),
      fieldId: allFields?.[0]?.id ?? "",
      operator: "equals",
      value: "",
      targetFieldId: allFields?.[1]?.id ?? "",
      action: "show",
    };
    setConditionalRules([...conditionalRules, newRule]);
  };

  const updateConditionalRule = (
    ruleId: string,
    patch: Partial<ConditionalRule>,
  ) => {
    setConditionalRules((prev) =>
      prev.map((r) => (r.id === ruleId ? { ...r, ...patch } : r)),
    );
  };

  const removeConditionalRule = (ruleId: string) => {
    setConditionalRules((prev) => prev.filter((r) => r.id !== ruleId));
  };

  // ---------- IHE RR 映射 ----------
  const handleMapFieldToSr = (
    fieldId: string,
    srTemplateId: string,
    mappingPath: string,
  ) => {
    const field = allFields.find((f) => f.id === fieldId);
    if (!field) return;
    const existing = srMappings.findIndex((m) => m.fieldId === fieldId);
    const tpl = IHE_RR_TEMPLATES.find((t) => t.id === srTemplateId);
    const mapping: IheRRMapping = {
      fieldId,
      fieldLabel: field.fieldLabel,
      srTemplateId,
      srTemplateName: tpl?.name || srTemplateId,
      mappingPath,
      complianceStatus: mappingPath ? "compliant" : "partial",
    };
    if (existing >= 0) {
      setSrMappings((prev) =>
        prev.map((m, i) => (i === existing ? mapping : m)),
      );
    } else {
      setSrMappings((prev) => [...prev, mapping]);
    }
    const totalFields = allFields.length;
    const mappedCount =
      srMappings.filter((m) => allFields.some((f) => f.id === m.fieldId))
        .length + 1;
    setComplianceScore(
      Math.round((mappedCount / Math.max(totalFields, 1)) * 100),
    );
  };

  const removeSrMapping = (fieldId: string) => {
    setSrMappings((prev) => prev.filter((m) => m.fieldId !== fieldId));
    const totalFields = allFields.length;
    const mappedCount = srMappings.filter(
      (m) => m.fieldId !== fieldId && allFields.some((f) => f.id === m.fieldId),
    ).length;
    setComplianceScore(
      Math.round((mappedCount / Math.max(totalFields, 1)) * 100),
    );
  };

  const totalFields = sections.reduce((sum, s) => sum + s.fields.length, 0);
  const requiredFields = sections.reduce(
    (sum, s) => sum + s.fields.filter((f) => f.required).length,
    0,
  );

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "calc(100vh - 100px)",
        background: "var(--content-bg)",
      }}
    >
      <div
        style={{
          background: "var(--bg-card)",
          borderBottom: "1px solid var(--border-color)",
          padding: "10px 16px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexShrink: 0,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "var(--space-3, 12px)",
          }}
        >
          <button
            aria-label="返回"
            onClick={() => navigate("/template-management")}
            style={{
              padding: "var(--space-1, 4px)",
              border: "none",
              background: "transparent",
              color: "var(--text-secondary)",
              cursor: "pointer",
            }}
          >
            <ChevronLeft size={18} />
          </button>
          <div>
            <div
              style={{
                fontSize: 14,
                fontWeight: 700,
                color: "var(--text-primary)",
                display: "flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              <Sparkles size={14} color="#7c3aed" />{" "}
              {t("templateDesigner.headerTitle")}
              <span
                style={{
                  fontSize: 12,
                  padding: "0 5px",
                  borderRadius: 3,
                  background: "#10b981",
                  color: "#fff",
                  fontWeight: 700,
                }}
              >
                R2
              </span>
            </div>
            <div
              style={{
                fontSize: 12,
                color: "var(--text-secondary)",
                marginTop: 2,
                display: "flex",
                alignItems: "center",
                gap: "var(--space-2, 8px)",
              }}
            >
              <span>{meta.name}</span>
              <span>·</span>
              <span>
                {meta.modality} / {meta.bodyPart}
              </span>
              <span>·</span>
              <span>
                {totalFields} {t("templateDesigner.fieldsUnit")}
              </span>
              <span>·</span>
              <span
                style={{
                  color:
                    requiredFields > 0 ? "var(--color-error-600)" : "#64748b",
                }}
              >
                {requiredFields} {t("templateDesigner.requiredUnit")}
              </span>
            </div>
          </div>
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "var(--space-2, 8px)",
          }}
        >
          <button
            onClick={() =>
              setDesignerMode(designerMode === "visual" ? "fields" : "visual")
            }
            style={{
              padding: "4px 10px",
              border: "1px solid #7c3aed",
              borderRadius: 6,
              background:
                designerMode === "visual" ? "#7c3aed" : "var(--bg-card)",
              color: designerMode === "visual" ? "#fff" : "#7c3aed",
              fontSize: 12,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "var(--space-1, 4px)",
            }}
          >
            <Layers size={12} />{" "}
            {designerMode === "visual"
              ? t("templateDesigner.visualMode")
              : t("templateDesigner.fieldsMode")}
          </button>
          <button
            onClick={() => setPreviewMode(!previewMode)}
            style={{
              padding: "4px 10px",
              border: "1px solid var(--border-color)",
              borderRadius: 6,
              background: previewMode
                ? "var(--color-info-bg)"
                : "var(--bg-card)",
              color: "var(--text-secondary)",
              fontSize: 12,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "var(--space-1, 4px)",
            }}
          >
            <Eye size={12} />{" "}
            {previewMode
              ? t("templateDesigner.edit")
              : t("templateDesigner.preview")}
          </button>
          <button
            onClick={async () => {
              // [v3.0.6.16-6] 修复: sourceId 可能是页面本地演示 id (tpl-custom-001 / TMP001),
              // 直接 POST /templates/<本地id>/clone 会 404。改为: 本地模板用 create 落地新模板,
              // 仅当 id 确实来自后端时才走 clone 端点。
              const sourceId = id ?? initialTemplate?.id ?? meta.code;
              if (!sourceId) {
                message.warning(t("templateDesigner.noIdClone"));
                return;
              }
              const isLocalId = !writableBackendId;
              try {
                if (isLocalId) {
                  const res = await templatesApi.create({
                    name: `${meta.name} (克隆)`,
                    category: meta.modality || "CT",
                    modality: meta.modality,
                    bodyPart: meta.bodyPart,
                    templateType: meta.templateType,
                    body:
                      visualContent ||
                      meta.description ||
                      t("templateDesigner.toEdit"),
                    structure: visualBlocks,
                    createdById: "u-current",
                  });
                  if (res.success && res.data?.id) {
                    message.success(`已克隆为新模板 ${res.data.id}`);
                    navigate(`/template-designer/${res.data.id}`);
                  } else {
                    message.error(
                      res.error?.message || t("templateDesigner.cloneFailed"),
                    );
                  }
                  return;
                }
                const res = await api.post<{ id: string }>(
                  `/templates/${sourceId}/clone`,
                );
                if (res.success) {
                  const newId = res.data?.id ?? uniqueId("tpl-clone");
                  message.success(`已克隆为新模板 ${newId}`);
                  navigate(`/template-designer/${newId}`);
                } else {
                  message.error(
                    res.error?.message || t("templateDesigner.cloneFailed"),
                  );
                }
              } catch (e) {
                message.error(
                  "克隆失败: " + ((e as Error)?.message || String(e)),
                );
              }
            }}
            style={{
              padding: "4px 10px",
              border: "1px solid var(--border-color)",
              borderRadius: 6,
              background: "var(--bg-card)",
              color: "var(--text-secondary)",
              fontSize: 12,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "var(--space-1, 4px)",
            }}
          >
            <Copy size={12} /> {t("templateDesigner.clone")}
          </button>
          <button
            onClick={() => setIsFullscreen(!isFullscreen)}
            style={{
              padding: "var(--space-1, 4px)",
              border: "1px solid var(--border-color)",
              borderRadius: 6,
              background: "var(--bg-card)",
              color: "var(--text-secondary)",
              cursor: "pointer",
            }}
            title={
              isFullscreen
                ? t("templateDesigner.exitFullscreen")
                : t("templateDesigner.fullscreen")
            }
          >
            {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
          <button
            onClick={async () => {
              // [v3.0.6.11-99 Wave2B P1] 可视化模式 → 保存 structure JSON + content 预览文本
              if (designerMode === "visual") {
                await saveVisualTemplate();
                return;
              }
              const targetId = id ?? meta.code;
              try {
                const res = await v3WritingApi.updateTemplate(targetId, {
                  id: targetId,
                  name: meta.name,
                  modality: meta.modality,
                  bodyPart: meta.bodyPart,
                  version: meta.version,
                  description: meta.description,
                  author: meta.author,
                  scope: meta.scope,
                  gender: meta.gender,
                  minAge: meta.minAge,
                  maxAge: meta.maxAge,
                  sections: sections.map((s) => ({
                    id: s.id,
                    name: s.name,
                    order: s.order,
                    color: s.color,
                    fields: s.fields,
                  })),
                  srMappings,
                  conditionalRules,
                  complianceScore,
                });
                if (res.success) {
                  message.success(`模板 ${meta.name} 已保存 (${targetId})`);
                } else {
                  message.error(
                    res.error?.message || t("templateDesigner.saveFailed"),
                  );
                }
              } catch (e) {
                message.error(
                  "保存失败: " + ((e as Error)?.message || String(e)),
                );
              }
            }}
            style={{
              padding: "4px 12px",
              border: "none",
              borderRadius: 6,
              background: "#10b981",
              color: "#fff",
              fontSize: 12,
              fontWeight: 600,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "var(--space-1, 4px)",
            }}
          >
            <Save size={12} /> {t("templateDesigner.saveTemplate")}
          </button>
        </div>
      </div>

      {!previewMode && !isFullscreen && (
        <div
          style={{
            background: "var(--bg-card)",
            borderBottom: "1px solid var(--border-color)",
            padding: "8px 16px",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: "var(--space-3, 12px)",
            fontSize: 12,
            flexShrink: 0,
          }}
        >
          <MetaField label={t("templateDesigner.meta.name")}>
            <input
              type="text"
              value={meta.name}
              onChange={(e) => setMeta({ ...meta, name: e.target.value })}
              style={inputStyle}
            />
          </MetaField>
          <MetaField label={t("templateDesigner.meta.code")}>
            <input
              type="text"
              value={meta.code}
              onChange={(e) => setMeta({ ...meta, code: e.target.value })}
              style={{ ...inputStyle, width: 140 }}
            />
          </MetaField>
          <MetaField label={t("templateDesigner.meta.modality")}>
            <AppSelectField
              value={meta.modality}
              onChange={(v) => setMeta({ ...meta, modality: String(v ?? "") })}
              options={["CT", "MR", "DR", "MG", "US", "PET-CT", "DSA"].map(
                (m) => ({ value: m, label: m }),
              )}
              style={selectStyle}
            />
          </MetaField>
          <MetaField label={t("templateDesigner.meta.bodyPart")}>
            <input
              type="text"
              value={meta.bodyPart}
              onChange={(e) => setMeta({ ...meta, bodyPart: e.target.value })}
              style={{ ...inputStyle, width: 100 }}
            />
          </MetaField>
          {/* [v3.0.6.11-100 Wave2C P2] 模板类型: 全文/段落/短语 (保存时写入, 模板库分类 Tab 展示) */}
          <MetaField label={t("templateDesigner.meta.templateType")}>
            <AppSelectField
              value={meta.templateType}
              onChange={(v) =>
                setMeta({
                  ...meta,
                  templateType: String(v ?? "") as typeof meta.templateType,
                })
              }
              options={[
                {
                  value: "FULL",
                  label: t("templateDesigner.templateTypeFull"),
                },
                {
                  value: "SECTION",
                  label: t("templateDesigner.templateTypeSection"),
                },
                {
                  value: "PHRASE",
                  label: t("templateDesigner.templateTypePhrase"),
                },
              ]}
              style={selectStyle}
            />
          </MetaField>
          <MetaField label={t("templateDesigner.meta.scope")}>
            <AppSelectField
              value={meta.scope}
              onChange={(v) =>
                setMeta({
                  ...meta,
                  scope: String(v ?? "") as typeof meta.scope,
                })
              }
              options={[
                { value: "default", label: t("templateDesigner.scopeDefault") },
                {
                  value: "department",
                  label: t("templateDesigner.scopeDepartment"),
                },
                {
                  value: "personal",
                  label: t("templateDesigner.scopePersonal"),
                },
              ]}
              style={selectStyle}
            />
          </MetaField>
          <MetaField label={t("templateDesigner.meta.gender")}>
            <AppSelectField
              value={meta.gender}
              onChange={(v) =>
                setMeta({
                  ...meta,
                  gender: String(v ?? "") as typeof meta.gender,
                })
              }
              options={[
                { value: "all", label: t("templateDesigner.genderAll") },
                { value: "male", label: t("templateDesigner.genderMale") },
                { value: "female", label: t("templateDesigner.genderFemale") },
              ]}
              style={selectStyle}
            />
          </MetaField>
          <MetaField label={t("templateDesigner.meta.age")}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "var(--space-1, 4px)",
              }}
            >
              <input
                type="number"
                value={meta.minAge}
                onChange={(e) =>
                  setMeta({ ...meta, minAge: Number(e.target.value) })
                }
                style={{ ...inputStyle, width: 50 }}
              />
              <span>~</span>
              <input
                type="number"
                value={meta.maxAge}
                onChange={(e) =>
                  setMeta({ ...meta, maxAge: Number(e.target.value) })
                }
                style={{ ...inputStyle, width: 50 }}
              />
            </div>
          </MetaField>
        </div>
      )}

      <div style={{ flex: 1, display: "flex", overflow: "hidden", gap: 0 }}>
        {designerMode === "visual" ? (
          <VisualDesignerBody
            blocks={visualBlocks}
            loading={visualLoading}
            selectedIdx={selectedVisualIdx}
            onSelect={setSelectedVisualIdx}
            onInsertBlock={insertVisualBlock}
            onMoveBlock={moveVisualBlock}
            onRemoveBlock={removeVisualBlock}
            onChangeBlockContent={changeVisualBlockContent}
          />
        ) : (
          <>
            {!isFullscreen && !previewMode && (
              <div
                style={{
                  width: 240,
                  background: "var(--bg-card)",
                  borderRight: "1px solid var(--border-color)",
                  display: "flex",
                  flexDirection: "column",
                  flexShrink: 0,
                }}
              >
                <div
                  style={{
                    padding: "8px 12px",
                    borderBottom: "1px solid var(--border-color)",
                    fontSize: 12,
                    fontWeight: 700,
                    color: "var(--color-primary-800)",
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <FileSpreadsheet size={13} />{" "}
                  {t("templateDesigner.fieldLibrary")}
                </div>
                <div
                  style={{
                    flex: 1,
                    overflowY: "auto",
                    padding: "var(--space-2, 8px)",
                  }}
                >
                  {FIELD_LIBRARY_GROUPS.map((group) => {
                    const groupTypes = FIELD_TYPE_META.filter((ftMeta) =>
                      group.types.includes(ftMeta.type),
                    );
                    return (
                      <div
                        key={group.key}
                        style={{ marginBottom: "var(--space-3, 12px)" }}
                      >
                        <div
                          style={{
                            fontSize: 12,
                            fontWeight: 700,
                            color: "var(--text-secondary)",
                            marginBottom: "var(--space-1, 4px)",
                            textTransform: "uppercase",
                            letterSpacing: 1,
                          }}
                        >
                          {group.label}
                        </div>
                        {groupTypes.map((meta) => {
                          const Icon = meta.icon;
                          return (
                            <div
                              key={meta.type}
                              role="presentation"
                              draggable
                              onDragStart={(e) => handleDragStart(e, meta.type)}
                              style={{
                                padding: 6,
                                marginBottom: 3,
                                background: "var(--content-bg)",
                                borderRadius: 4,
                                border: `1px solid ${meta.color}30`,
                                cursor: "grab",
                                display: "flex",
                                alignItems: "center",
                                gap: 6,
                                transition: "all 0.15s",
                              }}
                              onMouseEnter={(e) => {
                                e.currentTarget.style.background = `${meta.color}10`;
                                e.currentTarget.style.borderColor = meta.color;
                              }}
                              onMouseLeave={(e) => {
                                e.currentTarget.style.background =
                                  "var(--bg-card)";
                                e.currentTarget.style.borderColor = `${meta.color}30`;
                              }}
                            >
                              <GripVertical
                                size={11}
                                color="var(--text-secondary)"
                              />
                              <div
                                style={{
                                  width: 22,
                                  height: 22,
                                  borderRadius: 4,
                                  background: `${meta.color}15`,
                                  color: meta.color,
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  flexShrink: 0,
                                }}
                              >
                                <Icon size={12} />
                              </div>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div
                                  style={{
                                    fontSize: 12,
                                    fontWeight: 600,
                                    color: "var(--text-primary)",
                                  }}
                                >
                                  {meta.label}
                                </div>
                                <AppText size="xs" color="secondary" as="div">
                                  {meta.description}
                                </AppText>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                  <div
                    style={{
                      marginTop: "var(--space-4, 16px)",
                      padding: "var(--space-2, 8px)",
                      background: "var(--color-warning-bg)",
                      border: "1px solid var(--color-warning-300, #fcd34d)",
                      borderRadius: 6,
                      fontSize: 12,
                      color: "#92400e",
                    }}
                  >
                    <div
                      style={{
                        fontWeight: 700,
                        marginBottom: "var(--space-1, 4px)",
                      }}
                    >
                      {t("templateDesigner.dragTipTitle")}
                    </div>
                    <div>{t("templateDesigner.dragTipBody")}</div>
                  </div>
                </div>
              </div>
            )}

            <div
              ref={canvasRef}
              style={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
                background: "var(--content-bg)",
                overflow: "auto",
                padding: "var(--space-3, 12px)",
              }}
            >
              {previewMode ? (
                <PreviewCanvas meta={meta} sections={sections} />
              ) : (
                <>
                  {sections.map((section) => (
                    <div
                      key={section.id}
                      role="presentation"
                      onDragOver={handleDragOver}
                      onDrop={(e) => handleDrop(e, section.id)}
                      onClick={() => setSelectedSectionId(section.id)}
                      style={{
                        background: "var(--bg-card)",
                        border: `2px ${selectedSectionId === section.id ? "solid" : "dashed"} ${selectedSectionId === section.id ? section.color : "#cbd5e1"}`,
                        borderRadius: 8,
                        marginBottom: 10,
                        overflow: "hidden",
                      }}
                    >
                      <div
                        style={{
                          padding: "8px 12px",
                          background: `${section.color}10`,
                          borderBottom: `1px solid ${section.color}30`,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 6,
                          }}
                        >
                          <ChevronDown size={12} color={section.color} />
                          <span
                            style={{
                              fontSize: 12,
                              fontWeight: 700,
                              color: section.color,
                            }}
                          >
                            {section.name}
                          </span>
                          <AppText size="xs" color="secondary" as="span">
                            ({section.fields.length}{" "}
                            {t("templateDesigner.fieldsUnit")})
                          </AppText>
                        </div>
                        <div
                          style={{
                            display: "flex",
                            gap: "var(--space-1, 4px)",
                          }}
                        >
                          <button
                            aria-label="删除"
                            onClick={(e) => {
                              e.stopPropagation();
                              removeSection(section.id);
                            }}
                            style={{
                              padding: "2px 6px",
                              border: "1px solid var(--color-error-600)",
                              borderRadius: 3,
                              background: "var(--bg-card)",
                              color: "var(--color-error-600)",
                              fontSize: 12,
                              cursor: "pointer",
                            }}
                          >
                            <Trash2 size={10} />
                          </button>
                        </div>
                      </div>
                      <div
                        style={{
                          padding: "var(--space-2, 8px)",
                          minHeight: 60,
                        }}
                      >
                        {section.fields.length === 0 ? (
                          <div
                            style={{
                              padding: "var(--space-5, 20px)",
                              textAlign: "center",
                              color: "var(--text-secondary)",
                              fontSize: 12,
                              background: "var(--content-bg)",
                              borderRadius: 4,
                              border: "1px dashed var(--border-color)",
                            }}
                          >
                            {t("templateDesigner.dropHere")}
                          </div>
                        ) : (
                          section.fields.map((field) => {
                            const typeMeta = FIELD_TYPE_META.find(
                              (ftMeta) => ftMeta.type === field.dataType,
                            );
                            const isSelected = selectedFieldId === field.id;
                            const hasCondition = conditionalRules.find(
                              (r) => r.targetFieldId === field.id,
                            );
                            const hasMapping = srMappings.find(
                              (m) => m.fieldId === field.id,
                            );
                            return (
                              <div
                                key={field.id}
                                role="button"
                                tabIndex={0}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedFieldId(field.id);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    setSelectedFieldId(field.id);
                                  }
                                }}
                                style={{
                                  padding: "var(--space-2, 8px)",
                                  marginBottom: "var(--space-1, 4px)",
                                  background: isSelected
                                    ? `${typeMeta?.color}15`
                                    : "var(--bg-card)",
                                  border: `1px solid ${isSelected ? typeMeta?.color : "var(--border-color, #e2e8f0)"}`,
                                  borderRadius: 4,
                                  cursor: "pointer",
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "var(--space-2, 8px)",
                                  transition: "all 0.15s",
                                }}
                                onMouseEnter={(e) => {
                                  if (!isSelected)
                                    e.currentTarget.style.background =
                                      "var(--bg-card)";
                                }}
                                onMouseLeave={(e) => {
                                  if (!isSelected)
                                    e.currentTarget.style.background =
                                      "var(--bg-card)";
                                }}
                              >
                                <GripVertical
                                  size={11}
                                  color="var(--text-secondary)"
                                />
                                <div
                                  style={{
                                    width: 24,
                                    height: 24,
                                    borderRadius: 4,
                                    background: `${typeMeta?.color}20`,
                                    color: typeMeta?.color,
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    flexShrink: 0,
                                  }}
                                >
                                  {typeMeta && <typeMeta.icon size={12} />}
                                </div>
                                <div style={{ flex: 1, minWidth: 0 }}>
                                  <div
                                    style={{
                                      display: "flex",
                                      alignItems: "center",
                                      gap: "var(--space-1, 4px)",
                                    }}
                                  >
                                    {field.required && (
                                      <span
                                        style={{
                                          color: "var(--color-error-600)",
                                        }}
                                      >
                                        *
                                      </span>
                                    )}
                                    <span
                                      style={{
                                        fontSize: 12,
                                        fontWeight: 600,
                                        color: "var(--text-primary)",
                                      }}
                                    >
                                      {field.fieldLabel}
                                    </span>
                                    {field.unit && (
                                      <span
                                        style={{
                                          fontSize: 12,
                                          color: "var(--text-secondary)",
                                        }}
                                      >
                                        ({field.unit})
                                      </span>
                                    )}
                                    {field.category && (
                                      <span
                                        style={{
                                          fontSize: 12,
                                          padding: "0 4px",
                                          background: "var(--color-info-bg)",
                                          color: "var(--color-primary-800)",
                                          borderRadius: 3,
                                        }}
                                      >
                                        {field.category}
                                      </span>
                                    )}
                                    {hasCondition && (
                                      <span
                                        style={{
                                          fontSize: 12,
                                          padding: "0 4px",
                                          background: "var(--color-warning-bg)",
                                          color: "#92400e",
                                          borderRadius: 3,
                                        }}
                                      >
                                        {t("templateDesigner.conditionalTag")}
                                      </span>
                                    )}
                                    {hasMapping && (
                                      <span
                                        style={{
                                          fontSize: 12,
                                          padding: "0 4px",
                                          background: "var(--color-success-bg)",
                                          color: "var(--color-success-600)",
                                          borderRadius: 3,
                                        }}
                                      >
                                        SR
                                      </span>
                                    )}
                                  </div>
                                  <div
                                    style={{
                                      fontSize: 12,
                                      color: "var(--text-secondary)",
                                      marginTop: 1,
                                    }}
                                  >
                                    {typeMeta?.label} · {field.fieldKey}
                                  </div>
                                </div>
                                <button
                                  aria-label="删除"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    removeField(field.id);
                                  }}
                                  style={{
                                    padding: 2,
                                    border: "none",
                                    background: "transparent",
                                    color: "var(--color-error-600)",
                                    cursor: "pointer",
                                  }}
                                >
                                  <X size={12} />
                                </button>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  ))}
                  <button
                    onClick={addSection}
                    style={{
                      width: "100%",
                      padding: 10,
                      marginTop: "var(--space-1, 4px)",
                      background: "var(--bg-card)",
                      border: "2px dashed var(--border-color)",
                      borderRadius: 8,
                      color: "var(--text-secondary)",
                      fontSize: 12,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 6,
                    }}
                  >
                    <Plus size={14} /> {t("templateDesigner.addSection")}
                  </button>
                </>
              )}
            </div>

            {!isFullscreen && !previewMode && (
              <div
                style={{
                  width: 340,
                  background: "var(--bg-card)",
                  borderLeft: "1px solid var(--border-color)",
                  display: "flex",
                  flexDirection: "column",
                  flexShrink: 0,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    gap: 2,
                    padding: "6px 8px",
                    borderBottom: "1px solid var(--border-color)",
                    background: "var(--content-bg)",
                  }}
                >
                  {[
                    {
                      key: "properties",
                      label: t("templateDesigner.tab.properties"),
                      icon: <Settings size={12} />,
                    },
                    {
                      key: "conditional",
                      label: t("templateDesigner.tab.conditional"),
                      icon: <GitMerge size={12} />,
                    },
                    {
                      key: "sr-mapping",
                      label: t("templateDesigner.tab.srMapping"),
                      icon: <Activity size={12} />,
                    },
                  ].map((tab) => (
                    <button
                      key={tab.key}
                      onClick={() =>
                        setActiveRightTab(tab.key as typeof activeRightTab)
                      }
                      style={{
                        flex: 1,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: "var(--space-1, 4px)",
                        padding: "6px 8px",
                        borderRadius: 4,
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: "pointer",
                        border: "none",
                        background:
                          activeRightTab === tab.key ? "#fff" : "transparent",
                        color:
                          activeRightTab === tab.key
                            ? "var(--color-primary-800)"
                            : "#64748b",
                        boxShadow:
                          activeRightTab === tab.key
                            ? "0 1px 3px rgba(0,0,0,0.1)"
                            : "none",
                      }}
                    >
                      {tab.icon} {tab.label}
                    </button>
                  ))}
                </div>

                <div
                  style={{
                    flex: 1,
                    overflowY: "auto",
                    padding: "var(--space-3, 12px)",
                  }}
                >
                  {activeRightTab === "properties" && (
                    <>
                      {!selectedField && !selectedSection && (
                        <div
                          style={{
                            textAlign: "center",
                            color: "var(--text-secondary)",
                            padding: 30,
                            fontSize: 12,
                          }}
                        >
                          <Settings
                            size={32}
                            style={{
                              color: "#cbd5e1",
                              display: "block",
                              margin: "0 auto 8px",
                            }}
                          />
                          {t("templateDesigner.clickToEdit")}
                        </div>
                      )}
                      {selectedField && (
                        <FieldPropertyPanel
                          field={selectedField}
                          onChange={(patch) =>
                            updateField(selectedField.id, patch)
                          }
                        />
                      )}
                      {selectedSection && !selectedField && (
                        <SectionPropertyPanel
                          section={selectedSection}
                          onChange={(patch) =>
                            setSections((prev) =>
                              prev.map((s) =>
                                s.id === selectedSection.id
                                  ? { ...s, ...patch }
                                  : s,
                              ),
                            )
                          }
                        />
                      )}
                    </>
                  )}

                  {activeRightTab === "conditional" && (
                    <div>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                          marginBottom: "var(--space-3, 12px)",
                        }}
                      >
                        <GitMerge size={13} color="var(--color-warning-500)" />
                        <span
                          style={{
                            fontSize: 12,
                            fontWeight: 700,
                            color: "var(--color-primary-800)",
                          }}
                        >
                          {t("templateDesigner.conditionalLogic")}
                        </span>
                        <button
                          onClick={addConditionalRule}
                          style={{
                            marginLeft: "auto",
                            display: "flex",
                            alignItems: "center",
                            gap: 3,
                            padding: "3px 8px",
                            background: "var(--color-warning-500)",
                            color: "#fff",
                            border: "none",
                            borderRadius: 4,
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                        >
                          <Plus size={10} /> {t("templateDesigner.addRule")}
                        </button>
                      </div>
                      {conditionalRules.length === 0 ? (
                        <div
                          style={{
                            textAlign: "center",
                            color: "var(--text-secondary)",
                            padding: "var(--space-5, 20px)",
                            fontSize: 12,
                            background: "var(--content-bg)",
                            borderRadius: 8,
                          }}
                        >
                          <GitMerge
                            size={24}
                            style={{
                              color: "#cbd5e1",
                              display: "block",
                              margin: "0 auto 8px",
                            }}
                          />
                          {t("templateDesigner.noConditionalRules")}
                          <br />
                          {t("templateDesigner.clickAddRule")}
                        </div>
                      ) : (
                        conditionalRules.map((rule) => (
                          <div
                            key={rule.id}
                            style={{
                              background: "var(--color-warning-bg)",
                              border:
                                "1px solid var(--color-warning-300, #fcd34d)",
                              borderRadius: 6,
                              padding: 10,
                              marginBottom: "var(--space-2, 8px)",
                            }}
                          >
                            <div
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                                marginBottom: 6,
                              }}
                            >
                              <span
                                style={{
                                  fontSize: 12,
                                  fontWeight: 700,
                                  color: "#92400e",
                                }}
                              >
                                {t("templateDesigner.conditionalRule")}
                              </span>
                              <button
                                aria-label="删除"
                                onClick={() => removeConditionalRule(rule.id)}
                                style={{
                                  padding: 2,
                                  border: "none",
                                  background: "transparent",
                                  color: "var(--color-error-600)",
                                  cursor: "pointer",
                                }}
                              >
                                <X size={11} />
                              </button>
                            </div>
                            <div
                              style={{
                                display: "flex",
                                flexDirection: "column",
                                gap: 6,
                              }}
                            >
                              <div
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "var(--space-1, 4px)",
                                  fontSize: 12,
                                }}
                              >
                                <AppText size="xs" color="secondary" as="span">
                                  {t("templateDesigner.if")}
                                </AppText>
                                <AppSelectField
                                  value={rule.fieldId}
                                  onChange={(v) =>
                                    updateConditionalRule(rule.id, {
                                      fieldId: String(v ?? ""),
                                    })
                                  }
                                  options={allFields.map((f) => ({
                                    value: f.id,
                                    label: f.fieldLabel,
                                  }))}
                                  style={{
                                    padding: "2px 4px",
                                    border: "1px solid var(--border-color)",
                                    borderRadius: 3,
                                    fontSize: 12,
                                    flex: 1,
                                  }}
                                />
                              </div>
                              <div
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "var(--space-1, 4px)",
                                  fontSize: 12,
                                }}
                              >
                                <AppSelectField
                                  value={rule.operator}
                                  onChange={(v) =>
                                    updateConditionalRule(rule.id, {
                                      operator: String(
                                        v ?? "",
                                      ) as ConditionalRule["operator"],
                                    })
                                  }
                                  options={[
                                    {
                                      value: "equals",
                                      label: t("templateDesigner.op.equals"),
                                    },
                                    {
                                      value: "not-equals",
                                      label: t("templateDesigner.op.notEquals"),
                                    },
                                    {
                                      value: "greater-than",
                                      label: t(
                                        "templateDesigner.op.greaterThan",
                                      ),
                                    },
                                    {
                                      value: "less-than",
                                      label: t("templateDesigner.op.lessThan"),
                                    },
                                  ]}
                                  style={{
                                    padding: "2px 4px",
                                    border: "1px solid var(--border-color)",
                                    borderRadius: 3,
                                    fontSize: 12,
                                    flex: 1,
                                  }}
                                />
                                <input
                                  type="text"
                                  value={rule.value}
                                  onChange={(e) =>
                                    updateConditionalRule(rule.id, {
                                      value: e.target.value,
                                    })
                                  }
                                  placeholder={t(
                                    "templateDesigner.valuePlaceholder",
                                  )}
                                  style={{
                                    padding: "2px 4px",
                                    border: "1px solid var(--border-color)",
                                    borderRadius: 3,
                                    fontSize: 12,
                                    width: 80,
                                  }}
                                />
                              </div>
                              <div
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "var(--space-1, 4px)",
                                  fontSize: 12,
                                }}
                              >
                                <span
                                  style={{
                                    color: "var(--text-secondary)",
                                    fontSize: 12,
                                  }}
                                >
                                  {t("templateDesigner.then")}
                                </span>
                                <AppSelectField
                                  value={rule.action}
                                  onChange={(v) =>
                                    updateConditionalRule(rule.id, {
                                      action: String(
                                        v ?? "",
                                      ) as ConditionalRule["action"],
                                    })
                                  }
                                  options={[
                                    {
                                      value: "show",
                                      label: t("templateDesigner.action.show"),
                                    },
                                    {
                                      value: "hide",
                                      label: t("templateDesigner.action.hide"),
                                    },
                                    {
                                      value: "require",
                                      label: t(
                                        "templateDesigner.action.require",
                                      ),
                                    },
                                  ]}
                                  style={{
                                    padding: "2px 4px",
                                    border: "1px solid var(--border-color)",
                                    borderRadius: 3,
                                    fontSize: 12,
                                  }}
                                />
                                <AppSelectField
                                  value={rule.targetFieldId}
                                  onChange={(v) =>
                                    updateConditionalRule(rule.id, {
                                      targetFieldId: String(v ?? ""),
                                    })
                                  }
                                  options={allFields
                                    .filter((f) => f.id !== rule.fieldId)
                                    .map((f) => ({
                                      value: f.id,
                                      label: f.fieldLabel,
                                    }))}
                                  style={{
                                    padding: "2px 4px",
                                    border: "1px solid var(--border-color)",
                                    borderRadius: 3,
                                    fontSize: 12,
                                    flex: 1,
                                  }}
                                />
                              </div>
                            </div>
                          </div>
                        ))
                      )}
                      <div
                        style={{
                          marginTop: "var(--space-2, 8px)",
                          fontSize: 12,
                          color: "var(--text-secondary)",
                          lineHeight: 1.4,
                        }}
                      >
                        {t("templateDesigner.conditionalNote")}
                      </div>
                    </div>
                  )}

                  {activeRightTab === "sr-mapping" && (
                    <div>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                          marginBottom: "var(--space-3, 12px)",
                        }}
                      >
                        <Activity size={13} color="var(--color-info-600)" />
                        <span
                          style={{
                            fontSize: 12,
                            fontWeight: 700,
                            color: "var(--color-primary-800)",
                          }}
                        >
                          {t("templateDesigner.srMappingTitle")}
                        </span>
                      </div>
                      <div
                        style={{
                          background: "#06b6d422",
                          border: "1px solid var(--color-info-600)",
                          borderRadius: 6,
                          padding: "8px 10px",
                          marginBottom: "var(--space-3, 12px)",
                        }}
                      >
                        <StatCard
                          title={t("templateDesigner.complianceScore")}
                          value={complianceScore}
                          suffix="%"
                          color={
                            complianceScore > 80
                              ? "success"
                              : complianceScore > 50
                                ? "warning"
                                : "error"
                          }
                          variant="compact"
                          size="sm"
                          style={{
                            marginBottom: "var(--space-3, 12px)",
                            padding: "8px 10px",
                          }}
                        />
                      </div>
                      <div style={{ marginBottom: "var(--space-3, 12px)" }}>
                        <label
                          style={{
                            fontSize: 12,
                            color: "var(--text-secondary)",
                            fontWeight: 600,
                            marginBottom: 3,
                            display: "block",
                          }}
                        >
                          {t("templateDesigner.srTemplateSelect")}
                        </label>
                        <AppSelectField
                          value={selectedSrTemplate}
                          onChange={(v) =>
                            setSelectedSrTemplate(String(v ?? ""))
                          }
                          options={IHE_RR_TEMPLATES.map((sr) => ({
                            value: sr.id,
                            label: `${sr.name} (${sr.id})`,
                          }))}
                          style={{
                            width: "100%",
                            padding: "6px 8px",
                            border: "1px solid var(--border-color)",
                            borderRadius: 4,
                            fontSize: 12,
                            color: "var(--text-primary)",
                            background: "var(--bg-card)",
                          }}
                        />
                      </div>
                      {totalFields > 0 ? (
                        <DataTable
                          rowKey="id"
                          dataSource={allFields}
                          pagination={false}
                          columns={[
                            {
                              title: t("templateDesigner.colField"),
                              dataIndex: "fieldLabel",
                              key: "fieldLabel",
                              render: (v: string) => (
                                <span
                                  style={{
                                    fontWeight: 600,
                                    color: "var(--text-primary)",
                                  }}
                                >
                                  {v}
                                </span>
                              ),
                            },
                            {
                              title: t("templateDesigner.colSrTemplate"),
                              key: "srTemplate",
                              render: (_v, f) => {
                                const mapping = srMappings.find(
                                  (m) => m.fieldId === f.id,
                                );
                                return mapping ? (
                                  <span
                                    style={{
                                      fontSize: 12,
                                      color: "var(--color-info-600)",
                                    }}
                                  >
                                    {mapping.srTemplateId}
                                  </span>
                                ) : (
                                  <AppSelectField
                                    value=""
                                    onChange={(v) =>
                                      handleMapFieldToSr(
                                        f.id,
                                        String(v ?? ""),
                                        "",
                                      )
                                    }
                                    options={[
                                      {
                                        value: "",
                                        label: t("templateDesigner.unmapped"),
                                      },
                                      ...IHE_RR_TEMPLATES.map((sr) => ({
                                        value: sr.id,
                                        label: sr.id,
                                      })),
                                    ]}
                                    style={{
                                      padding: "2px 4px",
                                      border: "1px solid var(--border-color)",
                                      borderRadius: 3,
                                      fontSize: 12,
                                      width: "100%",
                                    }}
                                  />
                                );
                              },
                            },
                            {
                              title: t("templateDesigner.colStatus"),
                              key: "complianceStatus",
                              render: (_v, f) => {
                                const mapping = srMappings.find(
                                  (m) => m.fieldId === f.id,
                                );
                                return mapping ? (
                                  <span
                                    style={{
                                      display: "flex",
                                      alignItems: "center",
                                      gap: 2,
                                      padding: "1px 4px",
                                      borderRadius: 3,
                                      fontSize: 12,
                                      fontWeight: 600,
                                      background:
                                        mapping.complianceStatus === "compliant"
                                          ? "var(--color-success-bg)"
                                          : "var(--color-warning-bg)",
                                      color:
                                        mapping.complianceStatus === "compliant"
                                          ? "var(--color-success-600)"
                                          : "var(--color-warning-600)",
                                    }}
                                  >
                                    {mapping.complianceStatus === "compliant"
                                      ? t("templateDesigner.compliant")
                                      : t("templateDesigner.partial")}
                                  </span>
                                ) : (
                                  <span
                                    style={{
                                      color: "var(--text-secondary)",
                                      fontSize: 12,
                                    }}
                                  >
                                    —
                                  </span>
                                );
                              },
                            },
                            {
                              title: t("templateDesigner.colActions"),
                              key: "actions",
                              align: "center",
                              render: (_v, f) => {
                                const mapping = srMappings.find(
                                  (m) => m.fieldId === f.id,
                                );
                                return mapping ? (
                                  <button
                                    aria-label="删除"
                                    onClick={() => removeSrMapping(f.id)}
                                    style={{
                                      padding: 2,
                                      border: "none",
                                      background: "transparent",
                                      color: "var(--color-error-600)",
                                      cursor: "pointer",
                                    }}
                                  >
                                    <X size={9} />
                                  </button>
                                ) : null;
                              },
                            },
                          ]}
                        />
                      ) : (
                        <div
                          style={{
                            textAlign: "center",
                            color: "var(--text-secondary)",
                            padding: "var(--space-4, 16px)",
                            fontSize: 12,
                          }}
                        >
                          {t("templateDesigner.addFieldFirst")}
                        </div>
                      )}
                      <div
                        style={{
                          marginTop: "var(--space-2, 8px)",
                          fontSize: 12,
                          color: "var(--text-secondary)",
                          lineHeight: 1.4,
                        }}
                      >
                        {t("templateDesigner.srMappingNote")}
                      </div>
                    </div>
                  )}
                </div>

                <div
                  style={{
                    padding: 10,
                    borderTop: "1px solid var(--border-color)",
                    background: "var(--content-bg)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 6,
                  }}
                >
                  <button
                    onClick={async () => {
                      const targetId = id ?? meta.code;
                      try {
                        const res = await v3WritingApi.updateTemplate(
                          targetId,
                          {
                            sections: sections.map((s) => ({
                              id: s.id,
                              name: s.name,
                              order: s.order,
                              color: s.color,
                              fields: s.fields,
                            })),
                            selectedFieldPatch: selectedFieldId
                              ? {
                                  id: selectedFieldId,
                                  field: sections
                                    .flatMap((s) => s.fields)
                                    .find((f) => f.id === selectedFieldId),
                                }
                              : null,
                            srMappings,
                          },
                        );
                        if (res.success) {
                          message.success(`已应用字段属性到模板 ${meta.name}`);
                        } else {
                          message.error(
                            res.error?.message ||
                              t("templateDesigner.applyFailed"),
                          );
                        }
                      } catch (e) {
                        message.error(
                          "应用失败: " + ((e as Error)?.message || String(e)),
                        );
                      }
                    }}
                    style={{
                      padding: "6px 12px",
                      border: "none",
                      borderRadius: 4,
                      background: "var(--color-primary-500)",
                      color: "#fff",
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "var(--space-1, 4px)",
                    }}
                  >
                    <Check size={11} /> {t("templateDesigner.applyProps")}
                  </button>
                  <button
                    onClick={() => {
                      if (confirm(t("templateDesigner.confirmDeleteField")))
                        removeField(selectedFieldId!);
                    }}
                    disabled={!selectedField}
                    style={{
                      padding: "6px 12px",
                      border: "1px solid var(--color-error-600)",
                      borderRadius: 4,
                      background: "var(--bg-card)",
                      color: "var(--color-error-600)",
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: selectedField ? "pointer" : "not-allowed",
                      opacity: selectedField ? 1 : 0.5,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "var(--space-1, 4px)",
                    }}
                  >
                    <Trash2 size={11} /> {t("templateDesigner.deleteField")}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  padding: "4px 8px",
  border: "1px solid var(--border-color)",
  borderRadius: 4,
  fontSize: 12,
  minWidth: 100,
};
const selectStyle: React.CSSProperties = {
  padding: "4px 8px",
  border: "1px solid var(--border-color)",
  borderRadius: 4,
  fontSize: 12,
  minWidth: 80,
};

const MetaField: React.FC<{ label: string; children: React.ReactNode }> = ({
  label,
  children,
}) => (
  <div
    style={{
      display: "flex",
      alignItems: "center",
      gap: "var(--space-1, 4px)",
    }}
  >
    <AppText size="xs" color="secondary" as="span" style={{ fontWeight: 600 }}>
      {label}:
    </AppText>
    {children}
  </div>
);

const FieldPropertyPanel: React.FC<{
  field: TemplateFieldDefinition;
  onChange: (patch: Partial<TemplateFieldDefinition>) => void;
}> = ({ field, onChange }) => (
  <div>
    <div
      style={{
        fontSize: 12,
        fontWeight: 700,
        color: "var(--color-primary-800)",
        marginBottom: "var(--space-2, 8px)",
        display: "flex",
        alignItems: "center",
        gap: 6,
      }}
    >
      <Info size={12} /> {t("templateDesigner.fieldProps")}
    </div>
    <PropRow label={t("templateDesigner.prop.displayLabel")}>
      <input
        type="text"
        value={field.fieldLabel}
        onChange={(e) => onChange({ fieldLabel: e.target.value })}
        style={{ ...inputStyle, width: "100%" }}
      />
    </PropRow>
    <PropRow label={t("templateDesigner.prop.fieldKey")}>
      <input
        type="text"
        value={field.fieldKey}
        onChange={(e) =>
          onChange({ fieldKey: e.target.value.replace(/[^a-zA-Z0-9_]/g, "_") })
        }
        style={{ ...inputStyle, width: "100%", fontFamily: "monospace" }}
      />
    </PropRow>
    <PropRow label={t("templateDesigner.prop.dataType")}>
      <AppSelectField
        value={field.dataType}
        onChange={(v) =>
          onChange({
            dataType: String(v ?? "") as TemplateFieldDefinition["dataType"],
          })
        }
        options={FIELD_TYPE_META.map((m) => ({
          value: m.type,
          label: m.label,
        }))}
        style={{ ...selectStyle, width: "100%" }}
      />
    </PropRow>
    <PropRow label={t("templateDesigner.prop.section")}>
      <input
        type="text"
        value={field.fieldGroup}
        onChange={(e) => onChange({ fieldGroup: e.target.value })}
        style={{ ...inputStyle, width: "100%" }}
      />
    </PropRow>
    <PropRow label={t("templateDesigner.prop.unit")}>
      <input
        type="text"
        value={field.unit || ""}
        onChange={(e) => onChange({ unit: e.target.value })}
        placeholder={t("templateDesigner.unitPlaceholder")}
        style={{ ...inputStyle, width: "100%" }}
      />
    </PropRow>
    <PropRow label={t("templateDesigner.prop.required")}>
      <label
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          fontSize: 12,
          color: "var(--text-secondary)",
        }}
      >
        <input
          type="checkbox"
          checked={field.required}
          onChange={(e) => onChange({ required: e.target.checked })}
        />{" "}
        {t("templateDesigner.isRequired")}
      </label>
    </PropRow>
    {field.dataType === "number" && (
      <>
        <PropRow label={t("templateDesigner.prop.min")}>
          <input
            type="number"
            value={field.validation?.min ?? ""}
            onChange={(e) =>
              onChange({
                validation: {
                  ...field.validation,
                  min: e.target.value ? Number(e.target.value) : undefined,
                },
              })
            }
            style={{ ...inputStyle, width: "100%" }}
          />
        </PropRow>
        <PropRow label={t("templateDesigner.prop.max")}>
          <input
            type="number"
            value={field.validation?.max ?? ""}
            onChange={(e) =>
              onChange({
                validation: {
                  ...field.validation,
                  max: e.target.value ? Number(e.target.value) : undefined,
                },
              })
            }
            style={{ ...inputStyle, width: "100%" }}
          />
        </PropRow>
      </>
    )}
    <PropRow label={t("templateDesigner.prop.placeholder")}>
      <input
        type="text"
        value={field.placeholder || ""}
        onChange={(e) => onChange({ placeholder: e.target.value })}
        style={{ ...inputStyle, width: "100%" }}
      />
    </PropRow>
    <PropRow label={t("templateDesigner.prop.category")}>
      <AppSelectField
        value={field.category || ""}
        onChange={(v) => onChange({ category: String(v ?? "") || undefined })}
        options={[
          { value: "", label: t("templateDesigner.none") },
          ...PRESET_CATEGORIES.map((c) => ({ value: c, label: c })),
        ]}
        style={{ ...selectStyle, width: "100%" }}
      />
    </PropRow>
    <PropRow label={t("templateDesigner.prop.dependsOn")}>
      <input
        type="text"
        value={field.dependsOn || ""}
        onChange={(e) => onChange({ dependsOn: e.target.value || undefined })}
        placeholder={t("templateDesigner.dependsOnPlaceholder")}
        style={{ ...inputStyle, width: "100%", fontFamily: "monospace" }}
      />
    </PropRow>
    <PropRow label={t("templateDesigner.prop.description")}>
      <textarea
        value={field.description || ""}
        onChange={(e) => onChange({ description: e.target.value })}
        rows={2}
        style={{
          ...inputStyle,
          width: "100%",
          resize: "vertical",
          fontFamily: "inherit",
        }}
      />
    </PropRow>
    {(field.dataType === "enum" ||
      field.dataType === "multi-enum" ||
      field.dataType === "scale") && (
      <PropRow label={t("templateDesigner.prop.options")}>
        <textarea
          value={(field.options || [])
            .map((o) => `${o.label}:${o.value}`)
            .join("\n")}
          onChange={(e) => {
            const opts = e.target.value
              .split("\n")
              .filter((line) => line.includes(":"))
              .map((line) => {
                const [label = "", value = ""] = line.split(":");
                return { label: label.trim(), value: value.trim() };
              });
            onChange({ options: opts });
          }}
          rows={5}
          placeholder={t("templateDesigner.optionsPlaceholder")}
          style={{
            ...inputStyle,
            width: "100%",
            resize: "vertical",
            fontFamily: "monospace",
          }}
        />
      </PropRow>
    )}
  </div>
);

const SectionPropertyPanel: React.FC<{
  section: { id: string; name: string; color: string; order: number };
  onChange: (patch: { name?: string; color?: string; order?: number }) => void;
}> = ({ section, onChange }) => (
  <div>
    <div
      style={{
        fontSize: 12,
        fontWeight: 700,
        color: "var(--color-primary-800)",
        marginBottom: "var(--space-2, 8px)",
        display: "flex",
        alignItems: "center",
        gap: 6,
      }}
    >
      <Info size={12} /> {t("templateDesigner.sectionProps")}
    </div>
    <PropRow label={t("templateDesigner.prop.sectionName")}>
      <input
        type="text"
        value={section.name}
        onChange={(e) => onChange({ name: e.target.value })}
        style={{ ...inputStyle, width: "100%" }}
      />
    </PropRow>
    <PropRow label={t("templateDesigner.prop.themeColor")}>
      <div
        style={{
          display: "flex",
          gap: "var(--space-1, 4px)",
          flexWrap: "wrap",
        }}
      >
        {[
          "var(--color-primary-800)",
          "#7c3aed",
          "var(--color-info-600)",
          "var(--color-warning-500)",
          "var(--color-error-600)",
          "#10b981",
          "#475569",
        ].map((c) => (
          <button
            key={c}
            onClick={() => onChange({ color: c })}
            style={{
              width: 24,
              height: 24,
              borderRadius: 4,
              background: c,
              border:
                section.color === c ? "2px solid #1e293b" : "1px solid #cbd5e1",
              cursor: "pointer",
            }}
          />
        ))}
      </div>
    </PropRow>
    <PropRow label={t("templateDesigner.prop.order")}>
      <input
        type="number"
        value={section.order}
        onChange={(e) => onChange({ order: Number(e.target.value) })}
        style={{ ...inputStyle, width: 80 }}
      />
    </PropRow>
  </div>
);

const PropRow: React.FC<{ label: string; children: React.ReactNode }> = ({
  label,
  children,
}) => (
  <div style={{ marginBottom: 10 }}>
    <div
      style={{
        fontSize: 12,
        color: "var(--text-secondary)",
        fontWeight: 600,
        marginBottom: 3,
      }}
    >
      {label}
    </div>
    {children}
  </div>
);

const PreviewCanvas: React.FC<{
  meta: TemplateMeta;
  sections: TemplateSection[];
}> = ({ meta, sections }) => (
  <div
    style={{
      background: "var(--bg-card)",
      borderRadius: 8,
      padding: "var(--space-5, 20px)",
      maxWidth: 800,
      margin: "0 auto",
      boxShadow: "0 2px 8px rgba(0,0,0,0.05)",
    }}
  >
    <div
      style={{
        textAlign: "center",
        marginBottom: "var(--space-5, 20px)",
        borderBottom: "2px solid var(--color-primary-800)",
        paddingBottom: "var(--space-3, 12px)",
      }}
    >
      <Title level={5} style={{ margin: 0 }}>
        {meta.name}
      </Title>
      <div
        style={{
          fontSize: 12,
          color: "var(--text-secondary)",
          marginTop: "var(--space-1, 4px)",
        }}
      >
        {meta.modality} · {meta.bodyPart} · {meta.version} · {meta.author}
      </div>
    </div>
    {sections.map((section) => (
      <div key={section.id} style={{ marginBottom: "var(--space-4, 16px)" }}>
        <h3
          style={{
            fontSize: 14,
            color: section.color,
            marginBottom: "var(--space-2, 8px)",
            borderLeft: `3px solid ${section.color}`,
            paddingLeft: "var(--space-2, 8px)",
          }}
        >
          {section.name}{" "}
          {section.fields.length > 0 && (
            <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
              ({section.fields.length} {t("templateDesigner.itemsUnit")})
            </span>
          )}
        </h3>
        {section.fields.map((field) => (
          <div
            key={field.id}
            style={{
              padding: "var(--space-2, 8px)",
              marginBottom: "var(--space-1, 4px)",
              background: "var(--content-bg)",
              borderRadius: 4,
              fontSize: 12,
            }}
          >
            <span style={{ color: "var(--text-primary)", fontWeight: 600 }}>
              {field.required && (
                <span style={{ color: "var(--color-error-600)" }}>*</span>
              )}
              {field.fieldLabel}
              {field.unit && (
                <span style={{ color: "var(--text-secondary)" }}>
                  {" "}
                  ({field.unit})
                </span>
              )}
            </span>
            <span
              style={{
                color: "var(--text-secondary)",
                marginLeft: "var(--space-2, 8px)",
                fontSize: 12,
              }}
            >
              [{field.dataType}]
            </span>
          </div>
        ))}
      </div>
    ))}
  </div>
);

// ═══════════════════════════════════════════════════════════════════
// [v3.0.6.11-99 Wave2B (模板设计器 P1)] 可视化模式主体
// 左: 变量面板 + 结构化字段面板 / 中: 段落块画布 (上移/下移/删除) / 右: 实时预览 ({{变量}} 高亮)
// ═══════════════════════════════════════════════════════════════════
const VARIABLE_PLACEHOLDER_RE = /(\{\{[^}]*\}\})/g;

const VisualDesignerBody: React.FC<{
  blocks: TemplateStructure;
  loading: boolean;
  selectedIdx: number | null;
  onSelect: (idx: number | null) => void;
  onInsertBlock: (block: TemplateBlock, idx?: number | null) => void;
  onMoveBlock: (idx: number, dir: -1 | 1) => void;
  onRemoveBlock: (idx: number) => void;
  onChangeBlockContent: (idx: number, content: string) => void;
}> = ({
  blocks,
  loading,
  selectedIdx,
  onSelect,
  onInsertBlock,
  onMoveBlock,
  onRemoveBlock,
  onChangeBlockContent,
}) => {
  const content = blocks
    .map((b) => b.content)
    .filter((c) => c && c.trim() !== "")
    .join("\n");
  const varCount = (
    content.match(/[{}]\s*[\w\u4e00-\u9fa5]+\s*[{}]/g) || []
  ).filter((m) => m.includes("{{")).length;

  return (
    <PageContainer
      background="none"
      maxWidth="fluid"
      padding={0}
      minHeight="auto"
      style={{ display: "flex", width: "100%", overflow: "hidden" }}
    >
      {/* 左: 变量面板 + 结构化字段面板 */}
      <div
        style={{
          width: 250,
          background: "var(--bg-card)",
          borderRight: "1px solid var(--border-color)",
          display: "flex",
          flexDirection: "column",
          flexShrink: 0,
          overflowY: "auto",
        }}
      >
        <div
          style={{
            padding: "8px 12px",
            borderBottom: "1px solid var(--border-color)",
            fontSize: 12,
            fontWeight: 700,
            color: "var(--color-info-600)",
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <Braces size={13} /> {t("templateDesigner.variablePanel")}
        </div>
        <div
          style={{
            padding: "var(--space-2, 8px)",
            borderBottom: "1px solid var(--border-color)",
          }}
        >
          {TEMPLATE_VARIABLES.map((v) => (
            <button
              key={v.key}
              onClick={() =>
                onInsertBlock(
                  {
                    type: "variable",
                    content: `{{${v.key}}}`,
                    variable: v.key,
                  },
                  selectedIdx,
                )
              }
              title={
                v.auto
                  ? t("templateDesigner.autoFill")
                  : t("templateDesigner.manualFill")
              }
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                width: "100%",
                padding: "5px 8px",
                marginBottom: 3,
                border: "1px solid #0891b260",
                borderRadius: 4,
                background: "var(--content-bg)",
                color: "var(--text-primary)",
                fontSize: 12,
                cursor: "pointer",
                textAlign: "left",
              }}
            >
              <code style={{ color: "var(--color-info-600)", fontSize: 12 }}>
                {"{{" + v.key + "}}"}
              </code>
              <span
                style={{ marginLeft: "auto", color: "var(--text-secondary)" }}
              >
                {v.label}
              </span>
            </button>
          ))}
        </div>
        <div
          style={{
            padding: "8px 12px",
            borderBottom: "1px solid var(--border-color)",
            fontSize: 12,
            fontWeight: 700,
            color: "#7c3aed",
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <Layers size={13} /> {t("templateDesigner.structuredFields")}
        </div>
        <div style={{ padding: "var(--space-2, 8px)" }}>
          {STRUCTURED_FIELD_PRESETS.map((f) => (
            <button
              key={f.fieldKey}
              onClick={() =>
                onInsertBlock(
                  {
                    type: "field",
                    content: `{{field:${f.fieldKey}}}`,
                    fieldKey: f.fieldKey,
                  },
                  selectedIdx,
                )
              }
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                width: "100%",
                padding: "5px 8px",
                marginBottom: 3,
                border: `1px solid ${f.color}40`,
                borderRadius: 4,
                background: `${f.color}08`,
                color: "var(--text-primary)",
                fontSize: 12,
                cursor: "pointer",
                textAlign: "left",
              }}
            >
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 2,
                  background: f.color,
                  flexShrink: 0,
                }}
              />
              <span style={{ fontWeight: 600 }}>{f.label}</span>
              <span
                style={{
                  marginLeft: "auto",
                  color: "var(--text-secondary)",
                  fontSize: 12,
                }}
              >
                {f.desc}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* 中: 段落块画布 */}
      <div
        style={{
          flex: 1,
          background: "var(--content-bg)",
          overflowY: "auto",
          padding: "var(--space-3, 12px)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            marginBottom: 10,
            flexWrap: "wrap",
          }}
        >
          <AppText
            size="xs"
            weight={700}
            as="span"
            style={{ color: "var(--color-primary-800)" }}
          >
            {t("templateDesigner.blockCanvas")} ({blocks.length})
          </AppText>
          <AppText size="xs" color="secondary" as="span">
            {t("templateDesigner.insertHint")}
          </AppText>
          <AppText
            size="xs"
            color="secondary"
            as="span"
            style={{ marginLeft: "auto" }}
          >
            {varCount} {t("templateDesigner.variablePlaceholders")}
          </AppText>
        </div>
        {loading && (
          <AppText
            size="xs"
            color="secondary"
            as="div"
            style={{ padding: "var(--space-5, 20px)" }}
          >
            {t("templateDesigner.loadingStructured")}
          </AppText>
        )}
        {blocks.map((block, idx) => {
          const selected = selectedIdx === idx;
          return (
            <div
              key={idx}
              role="presentation"
              onClick={() => onSelect(selected ? null : idx)}
              style={{
                background: "var(--bg-card)",
                border: `1px solid ${selected ? "#7c3aed" : "var(--border-color)"}`,
                borderRadius: 6,
                marginBottom: "var(--space-2, 8px)",
                padding: "var(--space-2, 8px)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "var(--space-1, 4px)",
                  marginBottom: 6,
                }}
              >
                {block.type === "text" && (
                  <span
                    style={{
                      fontSize: 12,
                      padding: "0 5px",
                      borderRadius: 3,
                      background: "#3b82f610",
                      color: "var(--color-primary-500)",
                      fontWeight: 600,
                    }}
                  >
                    {t("templateDesigner.blockText")}
                  </span>
                )}
                {block.type === "variable" && (
                  <span
                    style={{
                      fontSize: 12,
                      padding: "0 5px",
                      borderRadius: 3,
                      background: "#0891b210",
                      color: "var(--color-info-600)",
                      fontWeight: 600,
                    }}
                  >
                    {t("templateDesigner.blockVariable")}{" "}
                    {block.variable && `· ${block.variable}`}
                  </span>
                )}
                {block.type === "field" && (
                  <span
                    style={{
                      fontSize: 12,
                      padding: "0 5px",
                      borderRadius: 3,
                      background: "#7c3aed10",
                      color: "#7c3aed",
                      fontWeight: 600,
                    }}
                  >
                    {t("templateDesigner.blockField")}{" "}
                    {block.fieldKey && `· ${block.fieldKey}`}
                  </span>
                )}
                {block.type === "structured" && (
                  <span
                    style={{
                      fontSize: 12,
                      padding: "0 5px",
                      borderRadius: 3,
                      background: "#f59e0b15",
                      color: "var(--color-warning-600)",
                      fontWeight: 600,
                    }}
                  >
                    {t("templateDesigner.blockStructured")}
                  </span>
                )}
                <span style={{ marginLeft: "auto", display: "flex", gap: 2 }}>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onMoveBlock(idx, -1);
                    }}
                    disabled={idx === 0}
                    title={t("templateDesigner.moveUp")}
                    style={blockBtnStyle}
                  >
                    <ArrowUp size={11} />
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onMoveBlock(idx, 1);
                    }}
                    disabled={idx === blocks.length - 1}
                    title={t("templateDesigner.moveDown")}
                    style={blockBtnStyle}
                  >
                    <ArrowDown size={11} />
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveBlock(idx);
                    }}
                    title={t("templateDesigner.deleteBlock")}
                    style={{
                      ...blockBtnStyle,
                      color: "var(--color-error-600)",
                    }}
                  >
                    <Trash2 size={11} />
                  </button>
                </span>
              </div>
              {block.type === "text" ? (
                <textarea
                  value={block.content}
                  onChange={(e) => onChangeBlockContent(idx, e.target.value)}
                  onFocus={() => onSelect(idx)}
                  rows={block.content.includes("\n") ? 3 : 2}
                  placeholder={t("templateDesigner.paragraphPlaceholder")}
                  style={{
                    width: "100%",
                    border: "1px solid var(--border-color)",
                    borderRadius: 4,
                    padding: "6px 8px",
                    fontSize: 12,
                    lineHeight: 1.6,
                    resize: "vertical",
                    background: "var(--bg-card)",
                    color: "var(--text-primary)",
                  }}
                />
              ) : (
                <code
                  style={{
                    display: "block",
                    padding: "6px 8px",
                    borderRadius: 4,
                    background:
                      block.type === "field" ? "#7c3aed0d" : "#0891b20d",
                    color:
                      block.type === "field"
                        ? "#7c3aed"
                        : "var(--color-info-600)",
                    fontSize: 12,
                    fontFamily: "monospace",
                  }}
                >
                  {block.content}
                </code>
              )}
            </div>
          );
        })}
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <button
            onClick={() => onInsertBlock({ type: "text", content: "" })}
            style={{
              padding: "6px 12px",
              border: "2px dashed var(--border-color)",
              borderRadius: 6,
              background: "var(--bg-card)",
              color: "var(--text-secondary)",
              fontSize: 12,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "var(--space-1, 4px)",
            }}
          >
            <Plus size={12} /> {t("templateDesigner.addParagraph")}
          </button>
          {VISUAL_SECTION_PRESETS.map((s) => (
            <button
              key={s.name}
              onClick={() =>
                onInsertBlock({ type: "text", content: `${s.name}:` })
              }
              style={{
                padding: "6px 12px",
                border: `1px solid ${s.color}40`,
                borderRadius: 6,
                background: `${s.color}08`,
                color: s.color,
                fontSize: 12,
                cursor: "pointer",
              }}
            >
              + {s.name}
            </button>
          ))}
        </div>
      </div>

      {/* 右: 实时预览 */}
      <div
        style={{
          width: 340,
          background: "var(--bg-card)",
          borderLeft: "1px solid var(--border-color)",
          display: "flex",
          flexDirection: "column",
          flexShrink: 0,
        }}
      >
        <div
          style={{
            padding: "8px 12px",
            borderBottom: "1px solid var(--border-color)",
            fontSize: 12,
            fontWeight: 700,
            color: "#10b981",
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <Eye size={13} /> {t("templateDesigner.livePreview")}{" "}
          {"{{变量}} 高亮"}
        </div>
        <div
          style={{
            flex: 1,
            overflowY: "auto",
            padding: "var(--space-3, 12px)",
          }}
        >
          {content ? (
            <div
              style={{
                background: "var(--content-bg)",
                borderRadius: 6,
                padding: "var(--space-3, 12px)",
                fontSize: 12,
                lineHeight: 1.9,
                whiteSpace: "pre-wrap",
                color: "var(--text-primary)",
              }}
            >
              {content.split(VARIABLE_PLACEHOLDER_RE).map((part, i) =>
                part.startsWith("{{") ? (
                  <mark
                    key={i}
                    style={{
                      background: "#10b98122",
                      color: "#0d9488",
                      borderRadius: 3,
                      padding: "0 3px",
                      fontWeight: 600,
                    }}
                  >
                    {part}
                  </mark>
                ) : (
                  <span key={i}>{part}</span>
                ),
              )}
            </div>
          ) : (
            <div
              style={{
                textAlign: "center",
                color: "var(--text-secondary)",
                padding: 30,
                fontSize: 12,
              }}
            >
              <Eye
                size={28}
                style={{
                  color: "#cbd5e1",
                  display: "block",
                  margin: "0 auto 8px",
                }}
              />
              {t("templateDesigner.previewEmpty1")}
              <br />
              {t("templateDesigner.previewEmpty2")}
            </div>
          )}
        </div>
      </div>
    </PageContainer>
  );
};

const blockBtnStyle: React.CSSProperties = {
  padding: 2,
  border: "1px solid var(--border-color)",
  borderRadius: 3,
  background: "var(--bg-card)",
  color: "var(--text-secondary)",
  cursor: "pointer",
  display: "flex",
  alignItems: "center",
};

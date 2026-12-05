/**
 * G005 放射RIS系统 v3.0.0 - Data 业务组件
 * Phase T2-W4: ProTable / Statistic / Descriptions / Tabs / Collapse
 */

import { useDebounce } from "@utils/performance";
import {
  Table,
  Button,
  Statistic as AntStatistic,
  Descriptions,
  Tabs,
  Collapse,
  Input,
  Space,
  Segmented,
  Empty,
  type TableProps,
  type TablePaginationConfig,
} from "antd";
import type { ColumnType } from "antd/es/table";
import {
  useState,
  useMemo,
  useEffect,
  useRef,
  type ReactNode,
  type ComponentType,
  type ComponentProps,
} from "react";
import { useTranslation } from "react-i18next";
import { Inbox, Search, RefreshCw, Download } from "lucide-react";
import { useTableColumnConfig } from "./useTableColumnConfig";
import {
  applyDefaultEllipsis,
  normalizeColumnWidths,
} from "../common/DataTable";
import "../../styles/data-table.css";

// antd Statistic 类型未声明 children, 但运行时支持 (趋势区); 放宽类型以保留原渲染
const StatisticWithChildren = AntStatistic as unknown as ComponentType<
  ComponentProps<typeof AntStatistic> & { children?: ReactNode }
>;

// ============= ProTable 业务封装(搜索 + 筛选 + 分页 + 导出) =============
export const DEFAULT_TABLE_PAGE_SIZE = 20;
export const TABLE_PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const;

export interface ProTableProps<
  T extends object = Record<string, unknown>,
> extends Omit<TableProps<T>, "dataSource" | "columns" | "rowKey"> {
  dataSource: T[];
  columns: ProColumn<T>[];
  rowKey: TableProps<T>["rowKey"];
  searchFields?: (keyof T)[];
  searchPlaceholder?: string;
  showToolbar?: boolean;
  onExport?: (data: T[]) => void;
  onRefresh?: () => void;
  pageSize?: number;
  rowSelection?: TableProps<T>["rowSelection"];
  /** [W14-UX] 启用列显隐/排序 + 保存视图 (需提供稳定 storageKey) */
  columnConfigKey?: string;
  /** [W14-UX] 保存视图时读取当前 filter/sort 状态 */
  getViewState?: () => Record<string, unknown>;
  /** [W14-UX] 应用保存视图时恢复 filter/sort */
  applyViewState?: (state: Record<string, unknown>) => void;
  /** [W14-UX] 侧栏额外工具栏内容 (显示在列配置按钮左侧) */
  toolbarExtra?: ReactNode;
  /** [v3.0.6.15-5] 列宽归一基准容器宽度 (px), 默认与 DataTable 一致 */
  layoutWidth?: number;
  /** [v3.0.6.2A-1] 单元格换行策略: nowrap/ellipsis 默认截断, wrap 整表允许换行 */
  cellWrap?: "ellipsis" | "nowrap" | "wrap";
}

export interface ProColumn<T extends object = Record<string, unknown>> {
  title: ReactNode;
  dataIndex?: keyof T | string | readonly string[];
  key?: string;
  width?: number | string;
  /** [v3.0.6.15-5] 列 className; 含 dt-wrap 表示该列允许多行换行 */
  className?: string;
  fixed?: "left" | "right";
  sorter?: ColumnType<T>["sorter"];
  sortOrder?: ColumnType<T>["sortOrder"];
  defaultSortOrder?: ColumnType<T>["defaultSortOrder"];
  filters?: ColumnType<T>["filters"];
  onFilter?: ColumnType<T>["onFilter"];
  filterMultiple?: boolean;
  filteredValue?: ColumnType<T>["filteredValue"];
  defaultFilteredValue?: ColumnType<T>["defaultFilteredValue"];
  render?: (value: unknown, record: T, index: number) => ReactNode;
  align?: "left" | "center" | "right";
  ellipsis?: boolean;
  searchable?: boolean;
  hidden?: boolean;
}

function getColumnValue<T extends object>(
  row: T,
  field: keyof T | string | readonly string[],
): unknown {
  const path = Array.isArray(field) ? field : String(field).split(".");
  return path.reduce<unknown>(
    (value, key) =>
      value && typeof value === "object"
        ? (value as Record<string, unknown>)[key]
        : undefined,
    row,
  );
}

function isActionColumn<T extends object>(column: ProColumn<T>): boolean {
  const dataIndex = Array.isArray(column.dataIndex)
    ? column.dataIndex[column.dataIndex.length - 1]
    : column.dataIndex;
  const key = String(column.key ?? dataIndex ?? "").toLowerCase();
  return ["action", "actions", "operation", "operations", "操作"].includes(key);
}

export function ProTable<T extends object = Record<string, unknown>>({
  dataSource,
  columns,
  rowKey,
  searchFields,
  searchPlaceholder,
  showToolbar = true,
  onExport,
  onRefresh,
  pageSize = DEFAULT_TABLE_PAGE_SIZE,
  rowSelection,
  columnConfigKey,
  getViewState,
  applyViewState,
  toolbarExtra,
  layoutWidth = 1200,
  cellWrap = "ellipsis",
  pagination: paginationProp,
  locale,
  scroll,
  size = "small",
  ...restProps
}: ProTableProps<T>) {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 300);

  // [W14-UX] 列配置 + 保存视图 (可选)
  const columnConfig = useTableColumnConfig<ProColumn<T>>({
    columns,
    storageKey: columnConfigKey ?? "__protable_default__",
    getKey: (col, i) =>
      String(
        col.key ??
          (Array.isArray(col.dataIndex)
            ? col.dataIndex.join(".")
            : (col.dataIndex ?? `__col_${i}`)),
      ),
    getViewState,
    applyViewState,
  });
  const baseColumns = columnConfigKey ? columnConfig.visibleColumns : columns;

  // 过滤 + 搜索
  const filteredData = useMemo(() => {
    if (!debouncedSearch.trim()) return dataSource;
    const q = debouncedSearch.toLowerCase();
    const fields =
      searchFields ??
      columns
        .filter(
          (c) => c.searchable && c.dataIndex && !Array.isArray(c.dataIndex),
        )
        .map((c) => c.dataIndex as keyof T);
    if (fields.length === 0) {
      return dataSource.filter((row) =>
        Object.values(row).some(
          (value) =>
            typeof value === "string" && value.toLowerCase().includes(q),
        ),
      );
    }
    return dataSource.filter((row) =>
      fields.some((field) => {
        const value = getColumnValue(row, field);
        return String(value ?? "")
          .toLowerCase()
          .includes(q);
      }),
    );
  }, [dataSource, debouncedSearch, columns, searchFields]);

  const visibleColumns = useMemo(
    () =>
      baseColumns
        .filter((column) => !column.hidden)
        .map((column) =>
          isActionColumn(column) && !column.fixed
            ? { ...column, fixed: "right" as const }
            : column,
        ),
    [baseColumns],
  );

  // [v3.0.6.16-0] 与 DataTable 保持一致: ResizeObserver 实测容器宽度 (T5)
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [measuredWidth, setMeasuredWidth] = useState(0);
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const w = Math.round(el.getBoundingClientRect().width);
      if (w > 0) setMeasuredWidth(w);
    };
    measure();
    const ro = new ResizeObserver(() => measure());
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const effectiveLayoutWidth = measuredWidth > 0 ? measuredWidth : layoutWidth;

  // [v3.0.6.15-5] 与 DataTable 对齐: 列宽归一 + 默认 ellipsis + tableLayout=fixed
  const normalized = useMemo(
    () => normalizeColumnWidths(visibleColumns as never, effectiveLayoutWidth),
    [visibleColumns, effectiveLayoutWidth],
  );
  const finalColumns = useMemo(
    () =>
      applyDefaultEllipsis(normalized.columns as never, cellWrap !== "wrap"),
    [normalized.columns, cellWrap],
  );
  // [v3.0.6.16-6] 归一列宽只在超出实测容器 (或调用方显式要求 max-content) 时写 x;
  // 调用方显式给的字面量 x 保持原样, 放得下时不写 x, 避免窄卡出现横向滚动条。
  const resolvedScroll = useMemo(() => {
    const next = { ...scroll } as NonNullable<TableProps<T>["scroll"]>;
    const extra = (rowSelection ? 48 : 0) + (restProps.expandable ? 48 : 0);
    const total = normalized.totalWidth > 0 ? normalized.totalWidth + extra : 0;
    if (total > 0 && (next.x === undefined || next.x === "max-content")) {
      if (next.x === "max-content" || total > effectiveLayoutWidth) {
        next.x = total;
      }
    }
    return next;
  }, [
    scroll,
    normalized.totalWidth,
    rowSelection,
    restProps.expandable,
    effectiveLayoutWidth,
  ]);

  // [v3.0.6.16-6] 固定高度表格把高度让给表体, 自动收起搜索/导出工具栏。
  const effectiveShowToolbar = showToolbar && scroll?.y === undefined;

  const pagination = useMemo<TablePaginationConfig | false>(() => {
    if (paginationProp === false) return false;
    return {
      pageSize,
      showSizeChanger: false,
      showTotal: (total) =>
        `${t("common.total")} ${total} ${t("common.records")}`,
      pageSizeOptions: [...TABLE_PAGE_SIZE_OPTIONS],
      ...paginationProp,
    };
  }, [pageSize, paginationProp, t]);

  return (
    <div
      ref={wrapRef}
      className="data-table pro-table"
      style={{ background: "var(--bg-card)", borderRadius: "var(--radius-lg)" }}
    >
      {effectiveShowToolbar && (
        <div
          style={{
            display: "flex",
            gap: "var(--space-2, 8px)",
            // [v3.0.6.15-5] 与 DataTable 工具栏一致 (原为 16px, 偏高)
            padding: "8px 12px",
            borderBottom: "1px solid var(--border-subtle)",
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          <Input
            prefix={<Search />}
            placeholder={searchPlaceholder ?? t("common.search")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            allowClear
            size="small"
            style={{ width: 220 }}
            aria-label={t("common.search")}
          />
          <div style={{ flex: 1 }} />
          {toolbarExtra}
          {columnConfigKey && columnConfig.toolbar}
          {onRefresh && (
            <Button
              size="small"
              onClick={onRefresh}
              icon={<RefreshCw />}
              aria-label={t("common.refresh")}
            >
              {t("common.refresh")}
            </Button>
          )}
          {onExport && filteredData.length > 0 && (
            <Button
              size="small"
              onClick={() => onExport(filteredData)}
              icon={<Download />}
              aria-label={t("common.export")}
            >
              {t("common.export")}
            </Button>
          )}
        </div>
      )}

      <Table<T>
        {...restProps}
        rowKey={rowKey}
        columns={finalColumns as never}
        dataSource={filteredData}
        pagination={pagination}
        rowSelection={rowSelection}
        scroll={resolvedScroll}
        tableLayout="fixed"
        size={size}
        // [v3.0.6.15-5] 斑马纹与 DataTable 对齐 (此前 ProTable 缺失, 同页两表风格不一)
        rowClassName={(_r, i) => (i % 2 === 1 ? "dt-zebra" : "")}
        locale={{
          emptyText: (
            <Empty
              image={<Inbox size={48} style={{ opacity: 0.4 }} />}
              description={t("common.noData")}
            />
          ),
          ...locale,
        }}
      />
    </div>
  );
}

// ============= Statistic 业务封装 =============
export interface AppStatisticProps {
  title: ReactNode;
  value: number | string;
  precision?: number;
  prefix?: ReactNode;
  suffix?: ReactNode;
  /** 趋势(对比上一周期) */
  trend?: { value: number; positive: boolean };
  /** 颜色 */
  color?: string;
  /** 帮助 */
  help?: ReactNode;
  /** 加载 */
  loading?: boolean;
}

export function AppStatistic({
  title,
  value,
  precision = 0,
  prefix,
  suffix,
  trend,
  color,
  loading = false,
}: AppStatisticProps) {
  return (
    <StatisticWithChildren
      title={<span style={{ color: "var(--color-gray-600)" }}>{title}</span>}
      value={value}
      precision={precision}
      prefix={prefix}
      suffix={suffix}
      loading={loading}
      styles={{
        content: {
          color: color ?? "var(--color-gray-900)",
          fontSize: 30,
          fontWeight: 600,
        },
      }}
    >
      {trend && (
        <div
          style={{
            fontSize: 12,
            color: trend.positive
              ? "var(--color-success-600)"
              : "var(--color-error-600)",
            marginTop: "var(--space-1, 4px)",
          }}
        >
          {trend.positive ? "↑" : "↓"} {Math.abs(trend.value)}% 较上期
        </div>
      )}
    </StatisticWithChildren>
  );
}

// ============= Descriptions 业务封装 =============
export interface AppDescriptionsProps {
  title?: ReactNode;
  items: Array<{
    key: string;
    label: ReactNode;
    value: ReactNode;
    span?: number;
  }>;
  column?: number;
  bordered?: boolean;
  size?: "default" | "middle" | "small";
}

export function AppDescriptions({
  title,
  items,
  column = 2,
  bordered = true,
  size = "default",
}: AppDescriptionsProps) {
  return (
    <Descriptions
      title={title}
      column={column}
      bordered={bordered}
      size={size}
      items={items.map((item) => ({
        key: item.key,
        label: item.label,
        children: item.value,
        span: item.span,
      }))}
    />
  );
}

// ============= Tabs 业务封装 =============
export interface AppTabsProps {
  items: Array<{
    key: string;
    label: ReactNode;
    children: ReactNode;
    disabled?: boolean;
  }>;
  defaultActiveKey?: string;
  onChange?: (key: string) => void;
  type?: "line" | "card" | "editable-card";
  size?: "default" | "small" | "large";
  position?: "top" | "right" | "bottom" | "left";
  tabBarExtraContent?: ReactNode;
}

export function AppTabs({
  items,
  defaultActiveKey,
  onChange,
  type = "line",
  size = "default",
  position = "top",
  tabBarExtraContent,
}: AppTabsProps) {
  return (
    <Tabs
      items={items.map((item) => ({
        key: item.key,
        label: item.label,
        children: item.children,
        disabled: item.disabled,
      }))}
      defaultActiveKey={defaultActiveKey}
      onChange={onChange}
      type={type}
      size={size as unknown as ComponentProps<typeof Tabs>["size"]}
      tabPosition={position}
      tabBarExtraContent={tabBarExtraContent}
    />
  );
}

// ============= Collapse 业务封装 =============
export interface AppCollapseProps {
  items: Array<{
    key: string;
    label: ReactNode;
    children: ReactNode;
    extra?: ReactNode;
    disabled?: boolean;
  }>;
  defaultActiveKey?: string | string[];
  accordion?: boolean;
  bordered?: boolean;
}

export function AppCollapse({
  items,
  defaultActiveKey,
  accordion = false,
  bordered = true,
}: AppCollapseProps) {
  return (
    <Collapse
      items={items.map((item) => ({
        key: item.key,
        label: item.label,
        children: item.children,
        extra: item.extra,
        disabled: item.disabled,
      }))}
      defaultActiveKey={defaultActiveKey as never}
      accordion={accordion}
      bordered={bordered}
    />
  );
}

// ============= Segmented Filter(业务) =============
export interface AppSegmentedFilterProps<T extends string> {
  options: Array<{ label: string; value: T }>;
  value: T;
  onChange: (value: T) => void;
}

export function AppSegmentedFilter<T extends string>({
  options,
  value,
  onChange,
}: AppSegmentedFilterProps<T>) {
  return (
    <Segmented
      options={options}
      value={value}
      onChange={(v) => onChange(v as T)}
    />
  );
}

// ============= PageContainer(页面容器) =============
export interface PageContainerProps {
  title?: ReactNode;
  extra?: ReactNode;
  breadcrumb?: ReactNode;
  children: ReactNode;
  /** 是否有 padding */
  noPadding?: boolean;
  /** 是否有 background */
  noBackground?: boolean;
}

export function PageContainer({
  title,
  extra,
  breadcrumb,
  children,
  noPadding = false,
  noBackground = false,
}: PageContainerProps) {
  return (
    <div
      style={{
        background: noBackground
          ? "transparent"
          : "var(--content-bg, var(--color-gray-50))",
        minHeight: "100%",
        padding: noPadding ? 0 : "var(--space-6)",
      }}
    >
      {(title || extra) && (
        <header
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "var(--space-6, 24px)",
            flexWrap: "wrap",
            gap: "var(--space-3, 12px)",
          }}
        >
          {breadcrumb}
          {title && (
            <h1
              style={{
                fontSize: "var(--font-size-3xl)",
                fontWeight: 700,
                color: "var(--content-fg, var(--color-gray-900))",
                margin: 0,
              }}
            >
              {title}
            </h1>
          )}
          {extra && <Space>{extra}</Space>}
        </header>
      )}
      {children}
    </div>
  );
}

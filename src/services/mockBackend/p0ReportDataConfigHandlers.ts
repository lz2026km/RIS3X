/**
 * [v3.0.6.21-4A] P0-3 报告数据配置 MSW handlers
 *   - GET/PUT  /reports/:id/structured-fields
 *   - GET/POST /reports/:id/comments
 *   - DELETE   /reports/:id/comments/:commentId
 *   - GET      /dist/channel-configs
 *   - PUT      /dist/channel-configs/:channel
 */
import { http, HttpResponse, delay } from "msw";
// [v3.0.6.33-1] 数据统一入 canonical store (可持久化到 IDB), 不再用模块内 Map
import {
  list as storeList,
  get as storeGet,
  create as storeCreate,
  update as storeUpdate,
  ensureHydrated,
} from "./store";

type CollectionName = Parameters<typeof storeList>[0];
const STRUCTURED_FIELDS = "report_structured_fields" as CollectionName;
const REPORT_COMMENTS = "report_comments" as CollectionName;
const CHANNEL_CONFIGS = "dist_channel_configs" as CollectionName;

const API_BASE =
  typeof process !== "undefined" && process.env.VITEST
    ? "http://localhost:5173/api/v1"
    : typeof window !== "undefined" && window.location?.origin
      ? window.location.origin + "/api/v1"
      : "http://localhost:5173/api/v1";

const CHANNELS = ["PRINT", "EMAIL", "SMS", "HIS", "PORTAL", "WECHAT"] as const;

interface StoredComment {
  id: string;
  reportId: string;
  authorId: string;
  authorName: string;
  content: string;
  parentId: string | null;
  createdAt: string;
  deletedAt: string | null;
}

interface StoredChannelConfig {
  channel: string;
  enabled: boolean;
  endpoint: string | null;
  config: Record<string, unknown> | null;
  updatedBy: string | null;
  updatedAt: string;
  source: "db" | "default";
}

interface StructuredFieldRow {
  id: string;
  reportId: string;
  fields: Record<string, unknown>;
  updatedAt: string;
}

let seq = 0;

const now = () => new Date().toISOString();

function reportComments(reportId: string): StoredComment[] {
  return storeList<StoredComment>(REPORT_COMMENTS).filter(
    (c) => c.reportId === reportId,
  );
}

function channelConfig(channel: string): StoredChannelConfig {
  const existing = storeGet<StoredChannelConfig>(CHANNEL_CONFIGS, channel);
  if (existing) return existing;
  return {
    channel,
    enabled: false,
    endpoint: null,
    config: null,
    updatedBy: null,
    updatedAt: now(),
    source: "default",
  };
}

export const p0ReportDataConfigHandlers = [
  http.get(`${API_BASE}/reports/:id/structured-fields`, async ({ params }) => {
    await delay(80);
    // [v3.0.6.33-1] 刷新后 IDB 恢复未完成时读到空字段会丢正文: 先等恢复
    await ensureHydrated();
    const reportId = String(params.id);
    const row = storeGet<StructuredFieldRow>(STRUCTURED_FIELDS, reportId);
    return HttpResponse.json({
      success: true,
      data: {
        reportId,
        fields: row?.fields ?? {},
        updatedAt: row?.updatedAt ?? null,
      },
    });
  }),

  http.put(
    `${API_BASE}/reports/:id/structured-fields`,
    async ({ params, request }) => {
      await delay(120);
      const reportId = String(params.id);
      const body = (await request.json()) as { fields?: unknown };
      if (
        !body?.fields ||
        typeof body.fields !== "object" ||
        Array.isArray(body.fields)
      ) {
        return HttpResponse.json(
          { success: false, error: { message: "fields 必须是对象" } },
          { status: 400 },
        );
      }
      const fields = body.fields as Record<string, unknown>;
      await ensureHydrated();
      const existing = storeGet<StructuredFieldRow>(
        STRUCTURED_FIELDS,
        reportId,
      );
      const updatedAt = now();
      if (existing) {
        storeUpdate<StructuredFieldRow>(STRUCTURED_FIELDS, reportId, {
          fields,
          updatedAt,
        });
      } else {
        storeCreate(STRUCTURED_FIELDS, {
          id: reportId,
          reportId,
          fields,
          updatedAt,
        });
      }
      // [v3.0.6.35-1] 结构化字段同时回写报告主行 (exams): store 会把正文镜像到
      //   reports 索引, 读 reports 的端点与书写数据不再分裂。
      if (storeGet("exams" as CollectionName, reportId)) {
        storeUpdate<{ id: string; structuredFields?: Record<string, unknown> }>(
          "exams" as CollectionName,
          reportId,
          { structuredFields: fields },
        );
      }
      return HttpResponse.json({
        success: true,
        data: { reportId, fields, updatedAt },
      });
    },
  ),

  http.get(`${API_BASE}/reports/:id/comments`, async ({ params }) => {
    await delay(80);
    await ensureHydrated();
    const reportId = String(params.id);
    const data = reportComments(reportId).filter((c) => c.deletedAt === null);
    return HttpResponse.json({
      success: true,
      data: { reportId, total: data.length, data },
    });
  }),

  http.post(`${API_BASE}/reports/:id/comments`, async ({ params, request }) => {
    await delay(120);
    const reportId = String(params.id);
    const body = (await request.json()) as {
      content?: string;
      parentId?: string;
    };
    const content = String(body?.content ?? "").trim();
    if (content.length < 1 || content.length > 2000) {
      return HttpResponse.json(
        { success: false, error: { message: "评论内容长度必须为 1-2000" } },
        { status: 400 },
      );
    }
    await ensureHydrated();
    const rows = reportComments(reportId);
    const parentId = body?.parentId?.trim() || null;
    if (parentId && !rows.some((c) => c.id === parentId && !c.deletedAt)) {
      return HttpResponse.json(
        { success: false, error: { message: `父评论 ${parentId} 不存在` } },
        { status: 400 },
      );
    }
    const row: StoredComment = {
      // 会话序号 + 时间戳, 避免刷新后序号归零与 IDB 中旧评论撞 id
      id: `cm-${Date.now().toString(36)}-${++seq}`,
      reportId,
      authorId: "u-demo",
      authorName: "演示医师",
      content,
      parentId,
      createdAt: now(),
      deletedAt: null,
    };
    storeCreate(REPORT_COMMENTS, row);
    return HttpResponse.json({ success: true, data: row }, { status: 201 });
  }),

  http.delete(
    `${API_BASE}/reports/:id/comments/:commentId`,
    async ({ params }) => {
      await delay(100);
      await ensureHydrated();
      const reportId = String(params.id);
      const commentId = String(params.commentId);
      const row = reportComments(reportId).find((c) => c.id === commentId);
      if (!row || row.deletedAt) {
        return HttpResponse.json(
          { success: false, error: { message: "评论不存在" } },
          { status: 404 },
        );
      }
      storeUpdate<StoredComment>(REPORT_COMMENTS, commentId, {
        deletedAt: now(),
      });
      return HttpResponse.json({
        success: true,
        data: { reportId, commentId, deleted: true },
      });
    },
  ),

  http.get(`${API_BASE}/dist/channel-configs`, async () => {
    await delay(80);
    await ensureHydrated();
    return HttpResponse.json({
      success: true,
      data: CHANNELS.map((channel) => channelConfig(channel)),
    });
  }),

  http.put(
    `${API_BASE}/dist/channel-configs/:channel`,
    async ({ params, request }) => {
      await delay(120);
      const channel = String(params.channel).toUpperCase();
      if (!(CHANNELS as readonly string[]).includes(channel)) {
        return HttpResponse.json(
          { success: false, error: { message: `不支持的渠道: ${channel}` } },
          { status: 400 },
        );
      }
      const body = (await request.json()) as {
        enabled?: boolean;
        endpoint?: string | null;
        config?: Record<string, unknown> | null;
      };
      await ensureHydrated();
      const current = channelConfig(channel);
      const updated: StoredChannelConfig = {
        ...current,
        enabled: body?.enabled === true,
        endpoint:
          body?.endpoint === undefined
            ? current.endpoint
            : body.endpoint?.trim() || null,
        config: body?.config === undefined ? current.config : body.config,
        updatedBy: "u-demo",
        updatedAt: now(),
        source: "db",
      };
      const existing = storeGet<StoredChannelConfig>(CHANNEL_CONFIGS, channel);
      if (existing)
        storeUpdate<StoredChannelConfig & { id: string }>(
          CHANNEL_CONFIGS,
          channel,
          updated,
        );
      else storeCreate(CHANNEL_CONFIGS, { ...updated, id: channel });
      return HttpResponse.json({ success: true, data: updated });
    },
  ),
];

export default p0ReportDataConfigHandlers;

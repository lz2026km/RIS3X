/**
 * [v3.0.6.21-4A] P0-3 报告数据配置 MSW handlers
 *   - GET/PUT  /reports/:id/structured-fields
 *   - GET/POST /reports/:id/comments
 *   - DELETE   /reports/:id/comments/:commentId
 *   - GET      /dist/channel-configs
 *   - PUT      /dist/channel-configs/:channel
 */
import { http, HttpResponse, delay } from "msw";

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

const structuredFields = new Map<string, Record<string, unknown>>();
const comments = new Map<string, StoredComment[]>();
const channelConfigs = new Map<string, StoredChannelConfig>();
let seq = 0;

const now = () => new Date().toISOString();

function reportComments(reportId: string): StoredComment[] {
  let rows = comments.get(reportId);
  if (!rows) {
    rows = [];
    comments.set(reportId, rows);
  }
  return rows;
}

function channelConfig(channel: string): StoredChannelConfig {
  const existing = channelConfigs.get(channel);
  if (existing) return existing;
  const fallback: StoredChannelConfig = {
    channel,
    enabled: false,
    endpoint: null,
    config: null,
    updatedBy: null,
    updatedAt: now(),
    source: "default",
  };
  channelConfigs.set(channel, fallback);
  return fallback;
}

export const p0ReportDataConfigHandlers = [
  http.get(`${API_BASE}/reports/:id/structured-fields`, async ({ params }) => {
    await delay(80);
    const reportId = String(params.id);
    const fields = structuredFields.get(reportId) ?? {};
    return HttpResponse.json({
      success: true,
      data: { reportId, fields, updatedAt: null },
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
      structuredFields.set(reportId, fields);
      return HttpResponse.json({
        success: true,
        data: { reportId, fields, updatedAt: now() },
      });
    },
  ),

  http.get(`${API_BASE}/reports/:id/comments`, async ({ params }) => {
    await delay(80);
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
    const rows = reportComments(reportId);
    const parentId = body?.parentId?.trim() || null;
    if (parentId && !rows.some((c) => c.id === parentId && !c.deletedAt)) {
      return HttpResponse.json(
        { success: false, error: { message: `父评论 ${parentId} 不存在` } },
        { status: 400 },
      );
    }
    const row: StoredComment = {
      id: `cm-${++seq}`,
      reportId,
      authorId: "u-demo",
      authorName: "演示医师",
      content,
      parentId,
      createdAt: now(),
      deletedAt: null,
    };
    rows.push(row);
    return HttpResponse.json({ success: true, data: row }, { status: 201 });
  }),

  http.delete(
    `${API_BASE}/reports/:id/comments/:commentId`,
    async ({ params }) => {
      await delay(100);
      const reportId = String(params.id);
      const commentId = String(params.commentId);
      const row = reportComments(reportId).find((c) => c.id === commentId);
      if (!row || row.deletedAt) {
        return HttpResponse.json(
          { success: false, error: { message: "评论不存在" } },
          { status: 404 },
        );
      }
      row.deletedAt = now();
      return HttpResponse.json({
        success: true,
        data: { reportId, commentId, deleted: true },
      });
    },
  ),

  http.get(`${API_BASE}/dist/channel-configs`, async () => {
    await delay(80);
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
      channelConfigs.set(channel, updated);
      return HttpResponse.json({ success: true, data: updated });
    },
  ),
];

export default p0ReportDataConfigHandlers;

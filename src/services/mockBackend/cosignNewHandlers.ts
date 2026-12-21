// [v3.0.6.11-7] /api/v1/cosign MSW handlers
// [v3.0.6.21-2] demo 数据确定性化: Math.random 改为 seededUnit
import { seededUnit } from "../../utils/deterministicSeed";
import { http, HttpResponse, delay } from "msw";
import { list, get, create } from "./store";
import { parseQuery, applyQuery } from "./queryBuilder";
import { v4 as uuidv4 } from "uuid";

const API = "/api/v1/cosign";

const delayMs = (min = 50, max = 150) =>
  Math.floor(
    seededUnit("a2:src/services/mockBackend/cosignNewHandlers.ts:1") *
      (max - min) +
      min,
  );

/** store 集合中的松散记录: 字段随集合而异, 已知字段在使用处收窄 */
type StoreRecord = Record<string, unknown>;

/** 会诊签核动作请求体: id 可选, 其余字段原样回存 */
interface CosignActionBody {
  id?: string;
  [key: string]: unknown;
}

export const cosignNewHandlers = [
  http.get(`${API}/pending`, async ({ request }) => {
    await delay(delayMs());
    const url = new URL(request.url);
    const opts = parseQuery(url);
    let items: StoreRecord[] = [];
    try {
      items = list<StoreRecord>("cosignTasks");
    } catch {}
    if (!items.length)
      items = [
        {
          id: "CS001",
          reportId: "RPT001",
          requester: "李医生",
          status: "PENDING",
          createdAt: "2026-07-08",
        },
      ];
    const result = applyQuery(items, opts);
    return HttpResponse.json({
      success: true,
      data: result.data,
      meta: { total: result.total },
    });
  }),
  http.get(`${API}/pending/:id`, async ({ params }) => {
    await delay(delayMs());
    let item: StoreRecord | null | undefined = null;
    try {
      item = get<StoreRecord>("cosignTasks", params.id as string);
    } catch {}
    if (!item)
      return HttpResponse.json(
        { success: false, error: { code: "NOT_FOUND" } },
        { status: 404 },
      );
    return HttpResponse.json({ success: true, data: item });
  }),
  http.post(`${API}/pending/:id/approve`, async ({ request }) => {
    await delay(delayMs());
    const body = (await request.json()) as CosignActionBody;
    const newItem = {
      id: body.id || uuidv4(),
      ...body,
      createdAt: new Date().toISOString(),
    };
    try {
      create("cosignTasks", newItem);
    } catch {}
    return HttpResponse.json({ success: true, data: newItem }, { status: 201 });
  }),
  http.post(`${API}/pending/:id/reject`, async ({ request }) => {
    await delay(delayMs());
    const body = (await request.json()) as CosignActionBody;
    const newItem = {
      id: body.id || uuidv4(),
      ...body,
      createdAt: new Date().toISOString(),
    };
    try {
      create("cosignTasks", newItem);
    } catch {}
    return HttpResponse.json({ success: true, data: newItem }, { status: 201 });
  }),
  http.get(`${API}/history`, async ({ request }) => {
    await delay(delayMs());
    const url = new URL(request.url);
    const opts = parseQuery(url);
    let items: StoreRecord[] = [];
    try {
      items = list<StoreRecord>("cosignTasks");
    } catch {}
    if (!items.length)
      items = [
        {
          id: "CS002",
          reportId: "RPT002",
          approver: "张主任",
          status: "APPROVED",
          approvedAt: "2026-07-07",
        },
      ];
    const result = applyQuery(items, opts);
    return HttpResponse.json({
      success: true,
      data: result.data,
      meta: { total: result.total },
    });
  }),
  http.get(`${API}/rules`, async ({ request }) => {
    await delay(delayMs());
    const url = new URL(request.url);
    const opts = parseQuery(url);
    let items: StoreRecord[] = [];
    try {
      items = list<StoreRecord>("rules");
    } catch {}
    if (!items.length)
      items = [{ id: "CR001", name: "疑难报告", trigger: "DIFFICULT" }];
    const result = applyQuery(items, opts);
    return HttpResponse.json({
      success: true,
      data: result.data,
      meta: { total: result.total },
    });
  }),
  http.get(`${API}/stats`, async ({ request }) => {
    await delay(delayMs());
    const url = new URL(request.url);
    const opts = parseQuery(url);
    let items: StoreRecord[] | Record<string, number> = [];
    try {
      items = list<StoreRecord>("cosignTasks");
    } catch {}
    if (!items.length) items = { total: 156, pending: 12, avgHours: 4.5 };
    const result = applyQuery(items as StoreRecord[], opts);
    return HttpResponse.json({
      success: true,
      data: result.data,
      meta: { total: result.total },
    });
  }),
];

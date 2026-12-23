// [v3.0.6.8-32] 审计日志层
// 所有 mutating 操作自动记录 (operator/action/entity/before/after)
import { logAudit, listAudit } from "./store";

// ==================== 上下文 ====================
interface AuditContext {
  userId: string;
  userName: string;
  ip?: string;
  userAgent?: string;
}

const currentContext: AuditContext | null = null;
function getAuditContext(): AuditContext {
  return (
    currentContext || {
      userId: "system",
      userName: "系统",
    }
  );
}

// ==================== 审计记录函数 ====================
/** 取实体 id 作为审计 resourceId (缺省回退 'unknown', 与原有运行时行为一致) */
function auditResourceId(entity: unknown): string {
  const id =
    typeof entity === "object" && entity !== null && "id" in entity
      ? (entity as { id?: unknown }).id
      : undefined;
  return (id as string | undefined) || "unknown";
}
export function auditCreate<T>(
  resource: string,
  after: T,
  ctx?: AuditContext,
): void {
  const c = ctx || getAuditContext();
  logAudit({
    userId: c.userId,
    userName: c.userName,
    ip: c.ip,
    action: "create",
    resource,
    resourceId: auditResourceId(after),
    after,
  });
}
export function auditUpdate<T>(
  resource: string,
  before: T | undefined,
  after: T,
  ctx?: AuditContext,
): void {
  const c = ctx || getAuditContext();
  logAudit({
    userId: c.userId,
    userName: c.userName,
    ip: c.ip,
    action: "update",
    resource,
    resourceId: auditResourceId(after),
    before,
    after,
  });
}

interface AuditDeleteParams {
  resource: string;
  resourceId: string;
  before?: unknown;
}

export function auditDelete(
  params: AuditDeleteParams,
  ctx?: AuditContext,
): void {
  const c = ctx || getAuditContext();
  logAudit({
    userId: c.userId,
    userName: c.userName,
    ip: c.ip,
    action: "delete",
    resource: params.resource,
    resourceId: params.resourceId,
    before: params.before,
  });
}

export function auditStatusChange<T>(
  resource: string,
  entity: T,
  fromState: string,
  toState: string,
  reason?: string,
  ctx?: AuditContext,
): void {
  const c = ctx || getAuditContext();
  logAudit({
    userId: c.userId,
    userName: c.userName,
    ip: c.ip,
    action: "status_change",
    resource,
    resourceId: auditResourceId(entity),
    before: { status: fromState },
    after: { status: toState, reason },
  });
}
// ==================== 查询 ====================
export { listAudit };

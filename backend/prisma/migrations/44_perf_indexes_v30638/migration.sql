-- G005 v3.0.6.38-1 E: 后端性能体检 - 补高频查询缺失索引
-- 依据: backend/src/**/*.service.ts 实际查询形态 (where/orderBy 共现统计), 详见 docs/BACKEND-PERF-AUDIT.md
-- 注意: 大表在线执行时建议改用 CREATE INDEX CONCURRENTLY (需在事务外单独执行)。

-- AuditLog: 审计列表 where tenantId order createdAt; 各模块 where resource order createdAt
CREATE INDEX "audit_logs_tenant_id_created_at_idx" ON "audit_logs"("tenant_id", "created_at");
CREATE INDEX "audit_logs_resource_created_at_idx" ON "audit_logs"("resource", "created_at");

-- Report: 报告列表 where tenantId order updatedAt; 患者时间线/统计 where tenantId order createdAt
CREATE INDEX "reports_tenant_id_updated_at_idx" ON "reports"("tenant_id", "updated_at");
CREATE INDEX "reports_tenant_id_created_at_idx" ON "reports"("tenant_id", "created_at");

-- CriticalValue: 危急值列表 where tenantId(+state) order createdAt
CREATE INDEX "critical_values_tenant_id_state_idx" ON "critical_values"("tenant_id", "state");
CREATE INDEX "critical_values_tenant_id_created_at_idx" ON "critical_values"("tenant_id", "created_at");

-- Patient: 患者列表 where tenantId + deletedAt is null order createdAt
CREATE INDEX "patients_tenant_id_deleted_at_created_at_idx" ON "patients"("tenant_id", "deleted_at", "created_at");

-- Exam: 每日趋势/工作列表统计 where tenantId + completedAt 范围
CREATE INDEX "exams_tenant_id_completed_at_idx" ON "exams"("tenant_id", "completed_at");

-- WorklistOp: 检查详情操作日志 where examId order createdAt
CREATE INDEX "worklist_ops_exam_id_created_at_idx" ON "worklist_ops"("exam_id", "created_at");

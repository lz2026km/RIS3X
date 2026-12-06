-- [v3.0.6.20-5C] 检查持久化: 独立时间戳 / 重拍审批 / 剂量 / 主备技师 / 取消元数据
-- 应用方式: `prisma migrate deploy`

ALTER TABLE "exams"
  ADD COLUMN IF NOT EXISTS "arrived_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "resumed_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "cancel_reason" TEXT,
  ADD COLUMN IF NOT EXISTS "cancelled_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "cancelled_by" TEXT,
  ADD COLUMN IF NOT EXISTS "retake_status" TEXT,
  ADD COLUMN IF NOT EXISTS "retake_approver" TEXT,
  ADD COLUMN IF NOT EXISTS "retake_approved_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "retake_requested_by" TEXT,
  ADD COLUMN IF NOT EXISTS "retake_requested_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "retake_reason" TEXT,
  ADD COLUMN IF NOT EXISTS "retake_request_note" TEXT,
  ADD COLUMN IF NOT EXISTS "retake_review_note" TEXT,
  ADD COLUMN IF NOT EXISTS "dose_dlp" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "dose_ctdivol" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "primary_technician_id" TEXT,
  ADD COLUMN IF NOT EXISTS "backup_technician_id" TEXT;

-- [v3.0.6.21-3A] 检查执行门禁与持久化:
--   1) Exam 协议/曝光/扫描范围真实列 (原进程 Map)
--   2) Exam Time-Out 风险获益覆盖 + 完成例外原因
--   3) DicomInstance ↔ Exam 关联 (完成门禁「至少 1 幅图像」)
--   4) 序列级质控落库 exam_series_qc (原进程 Map)
-- 应用方式: `prisma migrate deploy`

-- 1) 协议/曝光/扫描范围 + 2) Time-Out 覆盖 / 完成例外
ALTER TABLE "exams"
  ADD COLUMN IF NOT EXISTS "protocol_id" TEXT,
  ADD COLUMN IF NOT EXISTS "protocol_name" TEXT,
  ADD COLUMN IF NOT EXISTS "series_count" INTEGER,
  ADD COLUMN IF NOT EXISTS "expected_images" INTEGER,
  ADD COLUMN IF NOT EXISTS "exposure_params" JSONB,
  ADD COLUMN IF NOT EXISTS "scan_range" JSONB,
  ADD COLUMN IF NOT EXISTS "contrast_protocol_id" TEXT,
  ADD COLUMN IF NOT EXISTS "timeout_override" JSONB,
  ADD COLUMN IF NOT EXISTS "no_image_reason" TEXT,
  ADD COLUMN IF NOT EXISTS "dose_exception_reason" TEXT;

-- 3) DICOM 实例关联检查
ALTER TABLE "dicom_instances"
  ADD COLUMN IF NOT EXISTS "exam_id" TEXT;

CREATE INDEX IF NOT EXISTS "dicom_instances_tenant_id_exam_id_idx"
  ON "dicom_instances"("tenant_id", "exam_id");

-- 4) 序列级质控
CREATE TABLE IF NOT EXISTS "exam_series_qc" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "exam_id" TEXT NOT NULL,
  "series_number" INTEGER NOT NULL,
  "quality" TEXT NOT NULL,
  "reason" TEXT,
  "score" DOUBLE PRECISION,
  "scored_by" TEXT,
  "scored_at" TIMESTAMP(3) NOT NULL,
  "retake_count" INTEGER NOT NULL DEFAULT 0,
  "note" TEXT,
  "resolved_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "exam_series_qc_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "exam_series_qc_tenant_id_exam_id_idx"
  ON "exam_series_qc"("tenant_id", "exam_id");
CREATE INDEX IF NOT EXISTS "exam_series_qc_tenant_id_exam_id_series_number_idx"
  ON "exam_series_qc"("tenant_id", "exam_id", "series_number");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'exam_series_qc_exam_id_fkey'
  ) THEN
    ALTER TABLE "exam_series_qc"
      ADD CONSTRAINT "exam_series_qc_exam_id_fkey"
      FOREIGN KEY ("exam_id") REFERENCES "exams"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

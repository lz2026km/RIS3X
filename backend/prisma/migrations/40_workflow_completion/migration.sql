-- [G005 8A] 剩余后端流程补全:
--   1) 影像质控确认 (QC 工作台「确认质控」) -> dicom_instances 质控列
--   2) 医联体转诊真实 CRUD -> regional_referrals
--   3) 模板分享持久化 -> template_shares
--   4) 口腔照片分享 token -> dental_photos 分享列
-- 应用方式: `prisma migrate deploy`

-- 1) QC 影像确认
ALTER TABLE "dicom_instances"
  ADD COLUMN IF NOT EXISTS "qc_status" TEXT,
  ADD COLUMN IF NOT EXISTS "qc_note" TEXT,
  ADD COLUMN IF NOT EXISTS "qc_confirmed_by" TEXT,
  ADD COLUMN IF NOT EXISTS "qc_confirmed_at" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "dicom_instances_tenant_id_qc_status_idx"
  ON "dicom_instances"("tenant_id", "qc_status");

-- 2) 医联体转诊
CREATE TABLE IF NOT EXISTS "regional_referrals" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "patient_name" TEXT NOT NULL DEFAULT '',
  "patient_id" TEXT NOT NULL DEFAULT '',
  "from_member_id" TEXT NOT NULL DEFAULT '',
  "from_member_name" TEXT NOT NULL DEFAULT '',
  "to_member_id" TEXT NOT NULL DEFAULT '',
  "to_member_name" TEXT NOT NULL DEFAULT '',
  "modality" TEXT NOT NULL DEFAULT '',
  "exam_item" TEXT NOT NULL DEFAULT '',
  "reason" TEXT NOT NULL DEFAULT '',
  "status" TEXT NOT NULL DEFAULT '待接收',
  "note" TEXT,
  "apply_time" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "accept_time" TIMESTAMP(3),
  "complete_time" TIMESTAMP(3),
  "cancel_time" TIMESTAMP(3),
  "created_by_id" TEXT,
  "updated_by_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "regional_referrals_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "regional_referrals_tenant_id_status_idx"
  ON "regional_referrals"("tenant_id", "status");
CREATE INDEX IF NOT EXISTS "regional_referrals_tenant_id_apply_time_idx"
  ON "regional_referrals"("tenant_id", "apply_time");

-- 3) 模板分享
CREATE TABLE IF NOT EXISTS "template_shares" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "template_id" TEXT NOT NULL,
  "shared_by_id" TEXT NOT NULL,
  "target_user_id" TEXT,
  "target_dept" TEXT,
  "note" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "template_shares_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "template_shares_tenant_id_template_id_idx"
  ON "template_shares"("tenant_id", "template_id");
CREATE INDEX IF NOT EXISTS "template_shares_target_user_id_idx"
  ON "template_shares"("target_user_id");
CREATE INDEX IF NOT EXISTS "template_shares_target_dept_idx"
  ON "template_shares"("target_dept");

-- 4) 口腔照片分享
ALTER TABLE "dental_photos"
  ADD COLUMN IF NOT EXISTS "share_token" TEXT,
  ADD COLUMN IF NOT EXISTS "shared_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "share_expires_at" TIMESTAMP(3);

CREATE UNIQUE INDEX IF NOT EXISTS "dental_photos_share_token_key"
  ON "dental_photos"("share_token");

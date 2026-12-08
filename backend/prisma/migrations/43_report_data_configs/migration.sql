-- [v3.0.6.21-4A] 结构化报告字段 / 审核评论 / 分发渠道配置持久化
-- 应用方式: `prisma migrate deploy`

CREATE TABLE IF NOT EXISTS "report_structured_fields" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "report_id" TEXT NOT NULL,
  "field_key" TEXT NOT NULL,
  "value" JSONB NOT NULL,
  "updated_by" TEXT NOT NULL DEFAULT '',
  "updated_at" TIMESTAMP(3) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "report_structured_fields_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "report_structured_fields_report_id_field_key_key"
  ON "report_structured_fields"("report_id", "field_key");
CREATE INDEX IF NOT EXISTS "report_structured_fields_tenant_id_idx"
  ON "report_structured_fields"("tenant_id");

CREATE TABLE IF NOT EXISTS "review_comments" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "report_id" TEXT NOT NULL,
  "author_id" TEXT NOT NULL,
  "author_name" TEXT NOT NULL DEFAULT '',
  "content" TEXT NOT NULL,
  "parent_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMP(3),
  CONSTRAINT "review_comments_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "review_comments_tenant_id_report_id_created_at_idx"
  ON "review_comments"("tenant_id", "report_id", "created_at");
CREATE INDEX IF NOT EXISTS "review_comments_parent_id_idx"
  ON "review_comments"("parent_id");

CREATE TABLE IF NOT EXISTS "distribution_channel_configs" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "channel" TEXT NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "endpoint" TEXT,
  "config" JSONB,
  "updated_by" TEXT NOT NULL DEFAULT '',
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "distribution_channel_configs_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "distribution_channel_configs_tenant_id_channel_key"
  ON "distribution_channel_configs"("tenant_id", "channel");
CREATE INDEX IF NOT EXISTS "distribution_channel_configs_tenant_id_idx"
  ON "distribution_channel_configs"("tenant_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'report_structured_fields_report_id_fkey'
  ) THEN
    ALTER TABLE "report_structured_fields"
      ADD CONSTRAINT "report_structured_fields_report_id_fkey"
      FOREIGN KEY ("report_id") REFERENCES "reports"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'review_comments_report_id_fkey'
  ) THEN
    ALTER TABLE "review_comments"
      ADD CONSTRAINT "review_comments_report_id_fkey"
      FOREIGN KEY ("report_id") REFERENCES "reports"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- [v3.0.6.19] 报告完整性: 电子签名/内容版本/证书持久化 + 医师职称资历 + 召回回执字段
-- 1) User 职称/资历 (分级审核、终审与双签门禁依据)
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "title" TEXT;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "seniority" TEXT;
UPDATE "users" SET "seniority" = CASE "role"::text
    WHEN 'DIRECTOR' THEN 'chief'
    WHEN 'ADMIN' THEN 'chief'
    WHEN 'DOCTOR' THEN 'attending'
    WHEN 'TECHNICIAN' THEN 'attending'
    ELSE 'attending'
  END
WHERE "seniority" IS NULL;

-- 2) 报告电子签名 (替代内存 Map; 不可抵赖, 修订时 superseded)
CREATE TABLE IF NOT EXISTS "report_signatures" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "report_id" TEXT NOT NULL,
    "signer_id" TEXT NOT NULL,
    "signer_name" TEXT NOT NULL DEFAULT '',
    "algorithm" TEXT NOT NULL DEFAULT 'SHA-256',
    "content_hash" TEXT NOT NULL,
    "signature" TEXT NOT NULL DEFAULT '',
    "tsa_token" TEXT NOT NULL DEFAULT '',
    "certificate_id" TEXT NOT NULL,
    "content" JSONB,
    "status" TEXT NOT NULL DEFAULT 'valid',
    "signed_at" TIMESTAMP(3) NOT NULL,
    "superseded_at" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "report_signatures_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "report_signatures_tenant_id_report_id_version_idx" ON "report_signatures"("tenant_id", "report_id", "version");
CREATE INDEX IF NOT EXISTS "report_signatures_tenant_id_status_idx" ON "report_signatures"("tenant_id", "status");
DO $$ BEGIN
  ALTER TABLE "report_signatures" ADD CONSTRAINT "report_signatures_report_id_fkey"
    FOREIGN KEY ("report_id") REFERENCES "reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 3) 报告内容版本快照 (替代内存 Map + 内置假种子)
CREATE TABLE IF NOT EXISTS "report_revision_contents" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "report_id" TEXT NOT NULL,
    "version_number" INTEGER NOT NULL,
    "findings" TEXT NOT NULL DEFAULT '',
    "impression" TEXT NOT NULL DEFAULT '',
    "conclusion" TEXT NOT NULL DEFAULT '',
    "diagnosis" TEXT NOT NULL DEFAULT '',
    "recommendations" TEXT NOT NULL DEFAULT '',
    "quality_score" INTEGER,
    "actor_id" TEXT NOT NULL,
    "from_state" TEXT NOT NULL DEFAULT '',
    "to_state" TEXT NOT NULL DEFAULT '',
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "report_revision_contents_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "report_revision_contents_report_id_version_number_key" ON "report_revision_contents"("report_id", "version_number");
CREATE INDEX IF NOT EXISTS "report_revision_contents_tenant_id_report_id_version_number_idx" ON "report_revision_contents"("tenant_id", "report_id", "version_number");
DO $$ BEGIN
  ALTER TABLE "report_revision_contents" ADD CONSTRAINT "report_revision_contents_report_id_fkey"
    FOREIGN KEY ("report_id") REFERENCES "reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 4) 签名证书注册表 (替代内存数组)
CREATE TABLE IF NOT EXISTS "report_certificates" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "serial" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "issuer" TEXT NOT NULL,
    "algorithm" TEXT NOT NULL DEFAULT 'SHA-256',
    "usage" TEXT NOT NULL DEFAULT 'signature',
    "not_before" TIMESTAMP(3) NOT NULL,
    "not_after" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'valid',
    "key_id" TEXT NOT NULL,
    "revocation_reason" TEXT,
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "report_certificates_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "report_certificates_serial_key" ON "report_certificates"("serial");
CREATE INDEX IF NOT EXISTS "report_certificates_tenant_id_status_idx" ON "report_certificates"("tenant_id", "status");

-- 5) 召回回执/HL7 ACK 落库 (不再依赖内存)
ALTER TABLE "report_recalls"
    ADD COLUMN IF NOT EXISTS "hl7_ack_status" TEXT,
    ADD COLUMN IF NOT EXISTS "hl7_ack_message" TEXT,
    ADD COLUMN IF NOT EXISTS "acknowledged_by" TEXT,
    ADD COLUMN IF NOT EXISTS "acknowledged_at" TIMESTAMP(3);

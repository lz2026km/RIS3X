-- [v3.0.6.20-5A] 预约↔检查联动 + 取消/失约元数据落库 + 检查号号池 + 规则/提醒持久化

ALTER TABLE "appointments"
  ADD COLUMN IF NOT EXISTS "exam_id" TEXT,
  ADD COLUMN IF NOT EXISTS "room_id" TEXT,
  ADD COLUMN IF NOT EXISTS "technician_id" TEXT,
  ADD COLUMN IF NOT EXISTS "rescheduled_from_id" TEXT,
  ADD COLUMN IF NOT EXISTS "cancel_reason" TEXT,
  ADD COLUMN IF NOT EXISTS "cancelled_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "cancelled_by" TEXT,
  ADD COLUMN IF NOT EXISTS "no_show_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "no_show_from_state" TEXT,
  ADD COLUMN IF NOT EXISTS "green_channel" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS "appointments_exam_id_idx" ON "appointments"("exam_id");
CREATE INDEX IF NOT EXISTS "appointments_tenant_id_state_idx" ON "appointments"("tenant_id", "state");
CREATE INDEX IF NOT EXISTS "appointments_tenant_id_no_show_at_idx" ON "appointments"("tenant_id", "no_show_at");
CREATE INDEX IF NOT EXISTS "appointments_tenant_id_cancelled_at_idx" ON "appointments"("tenant_id", "cancelled_at");

DO $$ BEGIN
  ALTER TABLE "appointments" ADD CONSTRAINT "appointments_exam_id_fkey"
    FOREIGN KEY ("exam_id") REFERENCES "exams"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "appointment_rules" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "device_id" TEXT NOT NULL,
  "device_name" TEXT NOT NULL DEFAULT '',
  "modality" TEXT NOT NULL,
  "max_daily_appointments" INTEGER NOT NULL DEFAULT 60,
  "max_per_time_slot" INTEGER NOT NULL DEFAULT 4,
  "min_advance_days" INTEGER NOT NULL DEFAULT 0,
  "max_advance_days" INTEGER NOT NULL DEFAULT 30,
  "no_show_penalty" INTEGER NOT NULL DEFAULT 3,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "open_time" TEXT NOT NULL DEFAULT '08:00',
  "close_time" TEXT NOT NULL DEFAULT '18:00',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "appointment_rules_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "appointment_rules_tenant_id_device_id_key" ON "appointment_rules"("tenant_id", "device_id");
CREATE INDEX IF NOT EXISTS "appointment_rules_tenant_id_modality_idx" ON "appointment_rules"("tenant_id", "modality");

CREATE TABLE IF NOT EXISTS "appointment_reminder_plans" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "appointment_id" TEXT,
  "patient_name" TEXT NOT NULL,
  "phone" TEXT NOT NULL DEFAULT '',
  "channel" TEXT NOT NULL,
  "scheduled_at" TIMESTAMP(3) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "template" TEXT NOT NULL DEFAULT '',
  "message" TEXT NOT NULL DEFAULT '',
  "sent_at" TIMESTAMP(3),
  "failure_reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "appointment_reminder_plans_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "appointment_reminder_plans_tenant_id_status_scheduled_at_idx" ON "appointment_reminder_plans"("tenant_id", "status", "scheduled_at");

CREATE TABLE IF NOT EXISTS "accession_counters" (
  "tenant_id" TEXT NOT NULL,
  "modality" TEXT NOT NULL,
  "year" INTEGER NOT NULL,
  "last_seq" INTEGER NOT NULL DEFAULT 0,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "accession_counters_pkey" PRIMARY KEY ("tenant_id", "modality", "year")
);

-- 从既有检查号回填号池, 避免升级后从 0 开始与存量号段冲突
INSERT INTO "accession_counters" ("tenant_id", "modality", "year", "last_seq")
SELECT t."tenant_id", t.m[1], t.m[2]::int, MAX(t.m[3]::int)
FROM (
  SELECT "tenant_id",
         regexp_match("accession_number", '^([A-Z]{2,4})([0-9]{4})([0-9]{5})[0-9]$') AS m
  FROM "exams"
) t
WHERE t.m IS NOT NULL
GROUP BY t."tenant_id", t.m[1], t.m[2]
ON CONFLICT ("tenant_id", "modality", "year")
DO UPDATE SET "last_seq" = GREATEST("accession_counters"."last_seq", EXCLUDED."last_seq");

-- [v3.0.6.20-5D] 开单/预约/到检/分诊/叫号/MWL 后端补齐
-- 应用方式: `prisma migrate deploy`

-- 1) 设备 AE Title (MWL scheduledStationAeTitle 来源)
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "ae_title" TEXT;

-- 2) 检查 StudyInstanceUID (合法 DICOM UID, 与 MWL/PACS 对齐)
ALTER TABLE "exams" ADD COLUMN IF NOT EXISTS "study_instance_uid" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "exams_study_instance_uid_key" ON "exams"("study_instance_uid");

-- 3) 预约临床/准备/医保/资源字段 (原 appointments 内存 Map)
ALTER TABLE "appointments"
  ADD COLUMN IF NOT EXISTS "cancelled_from_state" TEXT,
  ADD COLUMN IF NOT EXISTS "duration_min" INTEGER,
  ADD COLUMN IF NOT EXISTS "buffer_min" INTEGER,
  ADD COLUMN IF NOT EXISTS "prep_instruction" TEXT,
  ADD COLUMN IF NOT EXISTS "consent_required" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "insurance_type" TEXT,
  ADD COLUMN IF NOT EXISTS "insurance_pre_auth_no" TEXT,
  ADD COLUMN IF NOT EXISTS "height_cm" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "waitlist_seq" INTEGER,
  ADD COLUMN IF NOT EXISTS "renal_function" TEXT;

-- 4) 独立申请单
CREATE TABLE IF NOT EXISTS "exam_orders" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "patient_id" TEXT NOT NULL,
  "accession_number" TEXT,
  "referring_dept" TEXT NOT NULL,
  "referring_doctor" TEXT NOT NULL,
  "clinical_indication" TEXT NOT NULL,
  "modality" TEXT NOT NULL,
  "body_part" TEXT NOT NULL,
  "laterality" TEXT,
  "priority" TEXT NOT NULL DEFAULT 'ROUTINE',
  "is_contrast" BOOLEAN NOT NULL DEFAULT false,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "appointment_id" TEXT,
  "exam_id" TEXT,
  "created_by" TEXT NOT NULL,
  "cancelled_by" TEXT,
  "cancelled_at" TIMESTAMP(3),
  "cancel_reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "exam_orders_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "exam_orders_tenant_id_status_idx" ON "exam_orders"("tenant_id", "status");
CREATE INDEX IF NOT EXISTS "exam_orders_tenant_id_patient_id_idx" ON "exam_orders"("tenant_id", "patient_id");
CREATE INDEX IF NOT EXISTS "exam_orders_tenant_id_created_at_idx" ON "exam_orders"("tenant_id", "created_at");

-- 5) 机房资源持久化
CREATE TABLE IF NOT EXISTS "exam_rooms" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "modality" TEXT NOT NULL,
  "location" TEXT NOT NULL DEFAULT '',
  "max_per_slot" INTEGER NOT NULL DEFAULT 4,
  "open_time" TEXT NOT NULL DEFAULT '08:00',
  "close_time" TEXT NOT NULL DEFAULT '18:00',
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "exam_rooms_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "exam_rooms_tenant_id_name_key" ON "exam_rooms"("tenant_id", "name");
CREATE INDEX IF NOT EXISTS "exam_rooms_tenant_id_modality_idx" ON "exam_rooms"("tenant_id", "modality");

-- 5b) 改约记录
CREATE TABLE IF NOT EXISTS "appointment_reschedules" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "appointment_id" TEXT NOT NULL,
  "from_scheduled_at" TIMESTAMP(3) NOT NULL,
  "to_scheduled_at" TIMESTAMP(3) NOT NULL,
  "from_device_id" TEXT,
  "to_device_id" TEXT,
  "from_room_id" TEXT,
  "to_room_id" TEXT,
  "reason" TEXT,
  "operator_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "appointment_reschedules_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "appointment_reschedules_tenant_id_appointment_id_idx" ON "appointment_reschedules"("tenant_id", "appointment_id");
CREATE INDEX IF NOT EXISTS "appointment_reschedules_tenant_id_created_at_idx" ON "appointment_reschedules"("tenant_id", "created_at");

-- 6) 分诊记录: 租户隔离 + ESI/护士/生命体征持久化
ALTER TABLE "triage_records"
  ADD COLUMN IF NOT EXISTS "tenant_id" TEXT NOT NULL DEFAULT 'default',
  ADD COLUMN IF NOT EXISTS "assigned_doctor_id" TEXT,
  ADD COLUMN IF NOT EXISTS "esi_level" INTEGER,
  ADD COLUMN IF NOT EXISTS "queue_priority" TEXT,
  ADD COLUMN IF NOT EXISTS "nurse_id" TEXT,
  ADD COLUMN IF NOT EXISTS "nurse_name" TEXT,
  ADD COLUMN IF NOT EXISTS "vitals" JSONB,
  ADD COLUMN IF NOT EXISTS "re_triage_at" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "triage_records_tenant_id_status_idx" ON "triage_records"("tenant_id", "status");

-- 7) 叫号优先级持久化 (队列号复用 current_number)
ALTER TABLE "queue_states" ADD COLUMN IF NOT EXISTS "priority" TEXT;

-- 8) 工作列表签到 (Exam -> ARRIVED) 同步预约 CHECKED_IN
CREATE OR REPLACE FUNCTION "sync_appointment_from_exam_arrival"() RETURNS trigger AS $$
BEGIN
  IF NEW."state" = 'ARRIVED' AND (OLD."state" IS DISTINCT FROM 'ARRIVED') THEN
    UPDATE "appointments"
       SET "state" = 'CHECKED_IN'
     WHERE "exam_id" = NEW."id"
       AND "tenant_id" = NEW."tenant_id"
       AND "state" IN ('SCHEDULED', 'CONFIRMED', 'REGISTERED');
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS "exams_arrival_sync_appointment" ON "exams";
CREATE TRIGGER "exams_arrival_sync_appointment"
AFTER UPDATE OF "state" ON "exams"
FOR EACH ROW EXECUTE FUNCTION "sync_appointment_from_exam_arrival"();

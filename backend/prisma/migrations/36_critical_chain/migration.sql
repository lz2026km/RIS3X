-- [v3.0.6.17-4] 危急值全链路合规: 通报/接收/复述确认真实身份与时间戳落库
-- (原 notifiedAt/notifiedBy/receivedBy/receiveNote 仅存内存 overlay, 重启即丢失)
ALTER TABLE "critical_values"
    ADD COLUMN IF NOT EXISTS "notified_at" TIMESTAMP(3),
    ADD COLUMN IF NOT EXISTS "notified_by" TEXT,
    ADD COLUMN IF NOT EXISTS "received_by" TEXT,
    ADD COLUMN IF NOT EXISTS "receive_note" TEXT,
    ADD COLUMN IF NOT EXISTS "read_back_text" TEXT,
    ADD COLUMN IF NOT EXISTS "read_back_by" TEXT,
    ADD COLUMN IF NOT EXISTS "read_back_at" TIMESTAMP(3);

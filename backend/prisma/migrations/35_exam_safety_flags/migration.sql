-- [v3.0.6.17-3] 检查安全结构化字段: 增强检查标记 + 知情同意状态 (Time-Out 服务端门禁读取真实列)
ALTER TABLE "exams" ADD COLUMN "is_contrast_exam" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "exams" ADD COLUMN "consent_status" TEXT;

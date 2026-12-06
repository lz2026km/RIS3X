import { z } from "zod";

// imageId 已移至路径参数 (/qc-ext/image/:id/rate), body 不再携带
export const RateQcImageSchema = z.object({
  score: z.number().int().min(0).max(100),
  radiologistId: z.string().optional(),
  comments: z.string().optional(),
});

// [G005 8A] 影像质控确认: PASS/REJECT + 备注
export const ConfirmQcImageSchema = z.object({
  conclusion: z.enum(["PASS", "REJECT"]),
  note: z.string().max(1000).optional(),
});

export const ReportQcDefectSchema = z.object({
  imageId: z.string().min(1),
  defectType: z.string().min(1),
  description: z.string().min(1),
  severity: z.enum(["MINOR", "MAJOR", "CRITICAL"]).default("MINOR"),
  reportedBy: z.string().min(1),
});

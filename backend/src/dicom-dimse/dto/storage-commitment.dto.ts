import { z } from "zod";

export const StorageCommitmentRequestSchema = z.object({
  studyUids: z.array(z.string().min(1).max(128)).min(1).max(200),
  aeTitle: z.string().min(1).max(16).optional(),
  transactionUid: z.string().min(1).max(128).optional(),
});
export type StorageCommitmentRequestDto = z.infer<
  typeof StorageCommitmentRequestSchema
>;

export const StorageCommitmentEventSchema = z.object({
  transactionUid: z.string().min(1).max(128),
  success: z.boolean(),
  referencedSopSequence: z
    .array(
      z.object({
        sopClassUid: z.string().min(1),
        sopInstanceUid: z.string().min(1),
      }),
    )
    .max(5000)
    .optional(),
  failureReason: z.string().max(500).optional(),
  remoteAe: z.string().max(16).optional(),
  rawDataset: z.string().max(10_000_000).optional(),
});
export type StorageCommitmentEventDto = z.infer<
  typeof StorageCommitmentEventSchema
>;

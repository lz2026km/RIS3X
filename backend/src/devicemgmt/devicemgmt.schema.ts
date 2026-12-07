import { z } from "zod";

export const UpdateEquipmentLifecycleSchema = z.object({
  status: z.enum(["ACTIVE", "MAINTENANCE", "RETIRED"]),
  maintenanceDate: z.string().optional(),
  notes: z.string().optional(),
});

export const RequestRetirementSchema = z.object({
  reason: z.string().max(500).optional(),
  requestedBy: z.string().max(64).optional(),
});

export const ApproveRetirementSchema = z.object({
  approved: z.boolean(),
  approvedBy: z.string().max(64).optional(),
  opinion: z.string().max(500).optional(),
});
export const UpdateDeviceSchema = z.object({
  name: z.string().min(1).optional(),
  location: z.string().min(1).optional(),
  status: z.enum(["ONLINE", "OFFLINE", "MAINTENANCE", "RETIRED"]).optional(),
  model: z.string().optional(),
  serialNumber: z.string().optional(),
});

export const ReportDeviceFaultSchema = z.object({
  deviceId: z.string().min(1),
  description: z.string().min(1),
  severity: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]),
  reportedBy: z.string().min(1),
});

// [G005 8A] 设备故障验收/指派/解决 (故障记录存 AuditLog, 状态变更以追加记录持久化)
export const UpdateDeviceFaultSchema = z
  .object({
    status: z.enum(["ACCEPTED", "ASSIGNED", "RESOLVED"]).optional(),
    assignee: z.string().max(64).optional(),
    note: z.string().max(500).optional(),
  })
  .refine((v) => Boolean(v.status || v.assignee || v.note), {
    message: "status/assignee/note 至少提供一项",
  });

export const AddMaterialSchema = z.object({
  name: z.string().min(1),
  category: z.string().min(1),
  quantity: z.number().int().nonnegative(),
  unit: z.string().min(1),
  minStock: z.number().int().nonnegative().optional(),
});

export const RecordDoseSchema = z.object({
  patientId: z.string().min(1),
  deviceId: z.string().min(1),
  doseValue: z.number().positive(),
  doseUnit: z.string().min(1),
  examType: z.string().min(1),
  recordedAt: z.string().datetime().optional(),
});

export const ReportAdverseReactionSchema = z.object({
  patientId: z.string().min(1),
  contrastType: z.string().min(1),
  reaction: z.string().min(1),
  severity: z.enum(["MILD", "MODERATE", "SEVERE"]),
  administeredAt: z.string().datetime(),
  notes: z.string().optional(),
});

export const UpdateContrastInventorySchema = z.object({
  quantity: z.number().int().nonnegative(),
  batchNo: z.string().min(1).optional(),
  expiryDate: z.string().optional(),
  location: z.string().optional(),
});

// [W1-B] 对比剂注射指令下发 (ContrastInjectionWorkstationPage 开始注射)
export const SendInjectionCommandSchema = z
  .object({
    examId: z.string().min(1),
    patientId: z.string().min(1).optional(),
    patientName: z.string().optional(),
    protocolId: z.string().min(1),
    protocolName: z.string().optional(),
    contrastType: z.string().min(1).optional(),
    batchNo: z.string().max(64).optional(),
    batchMissingReason: z.string().min(1).max(500).optional(),
    route: z.enum(["IV", "IA", "PO"]),
    totalVolumeMl: z.number().positive().optional(),
    flowRateMls: z.number().positive().optional(),
    operator: z.string().min(1).optional(),
    weightKg: z.number().positive().optional(),
    eGFR: z.number().optional(),
    adjustedVolumeMl: z.number().positive().optional(),
  })
  .refine(
    (value) =>
      Boolean(value.batchNo?.trim() || value.batchMissingReason?.trim()),
    { message: "batchNo or batchMissingReason is required", path: ["batchNo"] },
  );

// [W4-B] 设备保养计划
export const CreateMaintenancePlanSchema = z.object({
  deviceId: z.string().min(1),
  deviceName: z.string().min(1).optional(),
  maintenanceDate: z.string().min(1),
  intervalDays: z.number().int().positive().default(90),
  type: z.string().default("定期保养"),
  content: z.string().default(""),
  estimatedCost: z.number().nonnegative().optional(),
  assignee: z.string().optional(),
});

export const UpdateMaintenancePlanSchema =
  CreateMaintenancePlanSchema.partial();

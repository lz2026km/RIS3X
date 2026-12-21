import { z } from "zod";
import { isPublicUrl } from "./fhir-ssrf";

export const CreatePatientSchema = z.object({
  resourceType: z.literal("Patient"),
  name: z
    .array(
      z.object({
        use: z.string().optional(),
        family: z.string(),
        given: z.array(z.string()),
      }),
    )
    .min(1),
  gender: z.enum(["male", "female", "other", "unknown"]).optional(),
  birthDate: z.string().optional(),
  identifier: z
    .array(z.object({ system: z.string(), value: z.string() }))
    .optional(),
  telecom: z
    .array(z.object({ system: z.enum(["phone", "email"]), value: z.string() }))
    .optional(),
  address: z
    .array(
      z.object({
        line: z.array(z.string()).optional(),
        city: z.string().optional(),
        country: z.string().optional(),
      }),
    )
    .optional(),
});

export const UpdatePatientSchema = z.object({
  name: z
    .array(
      z.object({
        use: z.string().optional(),
        family: z.string(),
        given: z.array(z.string()),
      }),
    )
    .optional(),
  gender: z.enum(["male", "female", "other", "unknown"]).optional(),
  birthDate: z.string().optional(),
  identifier: z
    .array(z.object({ system: z.string(), value: z.string() }))
    .optional(),
  telecom: z
    .array(z.object({ system: z.enum(["phone", "email"]), value: z.string() }))
    .optional(),
  address: z
    .array(
      z.object({
        line: z.array(z.string()).optional(),
        city: z.string().optional(),
        country: z.string().optional(),
      }),
    )
    .optional(),
});

// [v3.0.6.30-1] FHIR Bundle (batch) / [v3.0.6.34-1] transaction:
// 每条 entry 带 request.method/url 与可选 resource。
export const BundleSchema = z.object({
  resourceType: z.literal("Bundle"),
  type: z.string().min(1),
  entry: z
    .array(
      z.object({
        resource: z.record(z.unknown()).optional(),
        request: z.object({
          method: z.string().min(1),
          url: z.string().min(1),
        }),
      }),
    )
    .max(100)
    .optional(),
});

export const CreateSubscriptionSchema = z.object({
  resourceType: z.literal("Subscription"),
  status: z.enum(["requested", "active", "error", "off"]),
  channel: z.object({
    type: z.enum(["rest-hook", "websocket", "email"]),
    endpoint: z
      .string()
      .url()
      .refine(isPublicUrl, { message: "SUBSCRIPTION_ENDPOINT_BLOCKED" }),
  }),
  criteria: z.string().min(1),
  reason: z.string().min(1),
});

import { Injectable } from "@nestjs/common";

/**
 * [G005 v3.0.6.16-0] FHIR R4 CapabilityStatement 生成
 *
 * 背景: 前端 `FhirServerPage` 此前**硬编码**了一份 CapabilityStatement
 * (含 `SMART: true` / `create` / `update`), 而后端根本没有 `/fhir/r4/metadata`
 * 端点 —— 对懂 FHIR 的客户而言属于"可被现场戳穿"的虚假能力声明。
 *
 * 本服务改为**由实际已注册的路由**推导能力声明, 不做任何超报:
 *  - 只有真实存在的 interaction 才会出现在声明里
 *  - 未实现的资源类型 / 写事务不会被列入
 *  - SMART on FHIR 已实现 (smart-auth.controller.ts), 据实声明并给出正确端点路径
 *    (旧版前端硬编码的 `tokenEndpoint: '/oauth2/token'` 是一个并不存在的路径)
 */

/** 服务端实际支持的交互 (与 fhir.controller.ts 中的 @Get/@Post/@Put/@Patch/@Delete 一一对应) */
const SUPPORTED = {
  Patient: {
    read: true,
    "search-type": true,
    vread: true,
    create: true,
    update: true,
    patch: true,
    delete: true,
    "history-instance": false,
  },
  // [v3.0.6.35-1] Practitioner 由 users 表中的临床人员映射, 仅 read / search-type
  // (无写路由, 也没有 _history, 因此 vread=false 如实声明)。
  Practitioner: {
    read: true,
    "search-type": true,
    vread: false,
    create: false,
    update: false,
    delete: false,
    "history-instance": false,
  },
  Observation: {
    read: true,
    "search-type": true,
    vread: true,
    create: false,
    update: false,
    delete: false,
    "history-instance": false,
  },
  DiagnosticReport: {
    read: true,
    "search-type": true,
    vread: true,
    create: false,
    update: false,
    delete: false,
    "history-instance": false,
  },
  ImagingStudy: {
    read: true,
    "search-type": true,
    vread: true,
    create: false,
    update: false,
    delete: false,
    "history-instance": false,
  },
  Subscription: {
    read: true,
    "search-type": true,
    vread: true,
    create: true,
    update: false,
    delete: true,
    "history-instance": false,
  },
  Bundle: {
    read: true,
    "search-type": false,
    vread: false,
    create: false,
    update: false,
    delete: false,
    "history-instance": false,
  },
} as const;

export type FhirResourceType = keyof typeof SUPPORTED;

/**
 * [v3.0.6.33-1] 条件写能力 (按资源类型)。
 * FHIR 中 conditional-create/update 是布尔声明, conditional-delete 是
 * "not-supported" | "single" | "multiple" 代码; patch 则是 interaction 里的 `patch`。
 */
interface ConditionalSupport {
  create: boolean;
  update: boolean;
  delete: "not-supported" | "single" | "multiple";
}

const CONDITIONAL: Partial<Record<FhirResourceType, ConditionalSupport>> = {
  // [v3.0.6.35-1] conditional-delete 只接受单一命中 (多条 412), 故为 "single"。
  Patient: { create: true, update: true, delete: "single" },
};

/** 该服务**未实现**的常见交互, 用于生成诚实的缺口说明 */
// [v3.0.6.34-1] Bundle transaction 已实现 (POST /fhir/r4, 单个数据库事务原子提交)。
// [v3.0.6.35-1] conditional-delete (Patient) 与 Practitioner (read/search-type) 已实现,
//   从缺口清单移除; 其余未实现项继续在此如实声明 (当前没有)。
const NOT_IMPLEMENTED: Record<string, string> = {};

@Injectable()
export class FhirCapabilityService {
  /** 生成服务端 CapabilityStatement (data-driven, 无硬编码超报) */
  capabilityStatement(baseUrl: string): Record<string, unknown> {
    const resources = Object.entries(SUPPORTED).map(([type, interactions]) => {
      const supported = Object.entries(interactions)
        .filter(([, enabled]) => enabled)
        .map(([code]) => ({ code }));
      const notSupported = Object.entries(interactions)
        .filter(([, enabled]) => !enabled)
        .map(([code]) => ({ code }));
      const conditional = CONDITIONAL[type as FhirResourceType];

      return {
        type,
        interaction: supported,
        versioning: "versioned",
        readHistory: false,
        updateCreate: false,
        conditionalCreate: conditional?.create ?? false,
        conditionalRead: "not-supported",
        conditionalUpdate: conditional?.update ?? false,
        conditionalDelete: conditional?.delete ?? "not-supported",
        referencePolicy: ["literal", "resolves"],
        searchInclude: ["*"],
        searchParam: [],
        ...(notSupported.length
          ? {
              extension: [
                {
                  url: "http://hl7.org/fhir/StructureDefinition/capability-statement-not-supported",
                  valueString: `未实现: ${notSupported.map((c) => c.code).join(", ")}`,
                },
              ],
            }
          : {}),
      };
    });

    const interactions = Array.from(
      new Set(
        resources.flatMap((r) =>
          (r.interaction as Array<{ code: string }>).map((i) => i.code),
        ),
      ),
    );

    // [v3.0.6.34-1] 系统级交互: POST /fhir/r4 同时提供 batch 与 transaction, 据实声明。
    const systemInteractions = [
      { code: "batch" },
      { code: "transaction" },
      ...interactions.map((code) => ({ code })),
    ];

    return {
      resourceType: "CapabilityStatement",
      id: "g005-ris-fhir-r4",
      status: "active",
      date: new Date().toISOString(),
      publisher: "G005 Radiology RIS",
      kind: "instance",
      software: { name: "G005 RIS FHIR Facade", version: "3.0.6.16" },
      implementation: {
        description: "G005 RIS FHIR R4 服务端",
        url: `${baseUrl}/fhir/r4`,
      },
      fhirVersion: "4.0.1",
      format: ["application/fhir+json", "json"],
      rest: [
        {
          mode: "server",
          documentation:
            "支持 search-type / read / create / update / patch / delete (按资源类型差异化, 见各资源 not-supported 扩展); Patient 支持 conditional-create (If-None-Exist)、conditional-update 与 conditional-delete (仅单一命中); Practitioner 支持 read / search-type; POST /fhir/r4 支持 Bundle batch 与 transaction (transaction 在单个数据库事务中原子提交, 失败整体回滚)",
          security: {
            cors: true,
            // [G005 v3.0.6.16-0] SMART on FHIR **确实已实现** (见 smart-auth.controller.ts:
            // .well-known/smart-configuration / auth/authorize / auth/token / auth/revoke /
            // auth/introspect), 因此此处据实声明为 'SMART on FHIR'。
            // 旧版本前端硬编码的声明里 `tokenEndpoint: '/oauth2/token'` 是一个
            // 并不存在的路径 —— 真实端点是 `auth/token`, 这里给出正确值。
            service: [
              {
                coding: [
                  {
                    system:
                      "http://terminology.hl7.org/CodeSystem/restful-security-service",
                    code: "SMART on FHIR",
                  },
                ],
              },
            ],
            description: `SMART on FHIR 授权端点: ${baseUrl}/fhir/r4/auth/authorize (token: ${baseUrl}/fhir/r4/auth/token, 配置: ${baseUrl}/fhir/r4/.well-known/smart-configuration)`,
          },
          resource: resources,
          interaction: systemInteractions,
          operation: [
            { name: "export", definition: `GET ${baseUrl}/fhir/r4/$export` },
            {
              name: "export-status",
              definition: `GET ${baseUrl}/fhir/r4/$export-status/{jobId}`,
            },
          ],
        },
      ],
    };
  }

  /** 能力缺口清单 (前端可直接展示, 避免"宣称支持但实际不可用") */
  gaps(): Array<{ code: string; reason: string }> {
    return Object.entries(NOT_IMPLEMENTED).map(([code, reason]) => ({
      code,
      reason,
    }));
  }

  /** 前端可用的资源类型清单 (仅含后端真实支持的) */
  supportedResourceTypes(): string[] {
    return Object.keys(SUPPORTED);
  }
}

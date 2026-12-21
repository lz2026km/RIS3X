/**
 * [v3.0.6.33-1] FHIR OperationOutcome 构造器
 *
 * 新实现的 conditional-create / conditional-update / PATCH 在出错时统一返回
 * 标准 OperationOutcome (而不是 Nest 默认的 {statusCode,message} 形状),
 * 便于 FHIR 客户端按 issue.code 处理错误。
 */

export type IssueSeverity = "error" | "warning" | "information";

export interface OperationOutcomeOptions {
  severity?: IssueSeverity;
  /** 出错资源/字段的 FHIRPath 或 JSON Pointer, 如 "If-None-Exist" / "/name/0" */
  expression?: string;
}

export function operationOutcome(
  code: string,
  diagnostics: string,
  options: OperationOutcomeOptions = {},
): Record<string, unknown> {
  return {
    resourceType: "OperationOutcome",
    issue: [
      {
        severity: options.severity ?? "error",
        code,
        ...(diagnostics ? { diagnostics } : {}),
        ...(options.expression ? { expression: [options.expression] } : {}),
      },
    ],
  };
}

/**
 * [v3.0.6.33-1] RFC 6902 JSON Patch (FHIR PATCH 使用)
 *
 * 背景: 此前 CapabilityStatement 如实声明 `patch` 未实现。本文件提供一个
 * 无第三方依赖、纯 JSON 语义的 JSON Patch 应用器, 供 FhirService.patchPatient
 * 对患者资源的 JSON 视图应用补丁后再写回。
 *
 * 支持全部六种标准操作: add / remove / replace / move / copy / test。
 * 路径为 RFC 6901 JSON Pointer (`""`, `/name/0/family`, 数组下标 `-` 仅 add 可用)。
 * 任一操作失败都会抛出带「操作序号 + path」的 JsonPatchError, 由上层转换成
 * FHIR OperationOutcome (不静默忽略、不部分成功)。
 */

export interface JsonPatchOperation {
  op: string;
  path: string;
  value?: unknown;
  from?: string;
}

const OPERATIONS = [
  "add",
  "remove",
  "replace",
  "move",
  "copy",
  "test",
] as const;

export class JsonPatchError extends Error {
  constructor(
    message: string,
    readonly index: number,
    readonly path: string,
    readonly op: string,
  ) {
    super(message);
    this.name = "JsonPatchError";
  }
}

function cloneJson<T>(value: T): T {
  if (typeof structuredClone === "function") return structuredClone(value);
  return JSON.parse(JSON.stringify(value)) as T;
}

/** RFC 6901: "" 表示整个文档; 其余必须以 / 开头, ~1 => /, ~0 => ~ */
function parsePointer(pointer: string): string[] {
  if (pointer === "") return [];
  if (!pointer.startsWith("/")) {
    throw new Error(`JSON Pointer 必须以 / 开头: "${pointer}"`);
  }
  return pointer
    .slice(1)
    .split("/")
    .map((segment) => {
      if (/~(?![01])/.test(segment)) {
        throw new Error(`JSON Pointer 含非法转义: "${segment}"`);
      }
      return segment.replace(/~1/g, "/").replace(/~0/g, "~");
    });
}

function arrayIndex(token: string, length: number, allowEnd: boolean): number {
  if (token === "-") {
    if (allowEnd) return length;
    throw new Error('数组末尾下标 "-" 仅用于 add 操作');
  }
  if (!/^(0|[1-9]\d*)$/.test(token)) {
    throw new Error(`非法数组下标: "${token}"`);
  }
  const index = Number(token);
  const max = allowEnd ? length : length - 1;
  if (index > max) {
    throw new Error(`数组下标越界: ${index} (长度 ${length})`);
  }
  return index;
}

function isContainer(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** 读取指针指向的节点 (不存在则报错) */
function getAt(document: unknown, tokens: string[]): unknown {
  let node: unknown = document;
  for (const token of tokens) {
    if (Array.isArray(node)) {
      node = node[arrayIndex(token, node.length, false)];
    } else if (isContainer(node)) {
      if (!Object.prototype.hasOwnProperty.call(node, token)) {
        throw new Error(`路径不存在: 缺少 "${token}"`);
      }
      node = node[token];
    } else {
      throw new Error(`路径不存在: 无法在 ${typeof node} 上读取 "${token}"`);
    }
  }
  return node;
}

/** add: 对象成员存在则覆盖, 数组下标则为插入 (含 "-" 追加), "" 替换整个文档 */
function addAt(document: unknown, tokens: string[], value: unknown): unknown {
  if (tokens.length === 0) return cloneJson(value);
  const parent = getAt(document, tokens.slice(0, -1));
  const key = tokens[tokens.length - 1]!;
  if (Array.isArray(parent)) {
    parent.splice(arrayIndex(key, parent.length, true), 0, cloneJson(value));
  } else if (isContainer(parent)) {
    parent[key] = cloneJson(value);
  } else {
    throw new Error(`无法在 ${typeof parent} 上添加 "${key}"`);
  }
  return document;
}

/** remove: 返回删除后的文档与被删除的值 */
function removeAt(
  document: unknown,
  tokens: string[],
): { document: unknown; value: unknown } {
  if (tokens.length === 0) throw new Error("不能删除整个文档");
  const parent = getAt(document, tokens.slice(0, -1));
  const key = tokens[tokens.length - 1]!;
  if (Array.isArray(parent)) {
    const [value] = parent.splice(arrayIndex(key, parent.length, false), 1);
    return { document, value };
  }
  if (isContainer(parent)) {
    if (!Object.prototype.hasOwnProperty.call(parent, key)) {
      throw new Error(`路径不存在: 缺少 "${key}"`);
    }
    const value = parent[key];
    delete parent[key];
    return { document, value };
  }
  throw new Error(`无法在 ${typeof parent} 上删除 "${key}"`);
}

/** replace: 目标必须已存在 */
function replaceAt(
  document: unknown,
  tokens: string[],
  value: unknown,
): unknown {
  if (tokens.length === 0) return cloneJson(value);
  const parent = getAt(document, tokens.slice(0, -1));
  const key = tokens[tokens.length - 1]!;
  if (Array.isArray(parent)) {
    parent[arrayIndex(key, parent.length, false)] = cloneJson(value);
  } else if (isContainer(parent)) {
    if (!Object.prototype.hasOwnProperty.call(parent, key)) {
      throw new Error(`路径不存在: 缺少 "${key}"`);
    }
    parent[key] = cloneJson(value);
  } else {
    throw new Error(`无法在 ${typeof parent} 上替换 "${key}"`);
  }
  return document;
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, i) => deepEqual(v, b[i]));
  }
  if (
    isContainer(a) &&
    isContainer(b) &&
    !Array.isArray(a) &&
    !Array.isArray(b)
  ) {
    const ka = Object.keys(a);
    const kb = Object.keys(b);
    return (
      ka.length === kb.length &&
      ka.every(
        (k) =>
          Object.prototype.hasOwnProperty.call(b, k) && deepEqual(a[k], b[k]),
      )
    );
  }
  return false;
}

/** 校验并规范化请求体为操作数组 (不符合 RFC 6902 结构时抛 JsonPatchError) */
export function parseJsonPatch(body: unknown): JsonPatchOperation[] {
  if (!Array.isArray(body)) {
    throw new JsonPatchError(
      "JSON Patch 必须是操作数组 (RFC 6902)",
      -1,
      "",
      "",
    );
  }
  return body.map((entry, index) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      throw new JsonPatchError(
        "每个操作必须是 {op,path,...} 对象",
        index,
        "",
        "",
      );
    }
    const raw = entry as Record<string, unknown>;
    const op = raw["op"];
    const path = raw["path"];
    if (typeof op !== "string" || typeof path !== "string") {
      throw new JsonPatchError("操作缺少字符串字段 op/path", index, "", "");
    }
    if (!(OPERATIONS as readonly string[]).includes(op)) {
      throw new JsonPatchError(`不支持的操作 "${op}"`, index, path, op);
    }
    if (
      (op === "add" || op === "replace" || op === "test") &&
      !Object.prototype.hasOwnProperty.call(raw, "value")
    ) {
      throw new JsonPatchError(`${op} 操作缺少 value`, index, path, op);
    }
    if ((op === "move" || op === "copy") && typeof raw["from"] !== "string") {
      throw new JsonPatchError(
        `${op} 操作缺少字符串字段 from`,
        index,
        path,
        op,
      );
    }
    return {
      op,
      path,
      value: raw["value"],
      from: raw["from"] as string | undefined,
    };
  });
}

/**
 * 对文档应用 JSON Patch, 返回新文档 (原文档不被修改)。
 * 原子语义: 任一操作失败即抛出 JsonPatchError, 调用方不应保存部分结果。
 */
export function applyJsonPatch<T>(
  target: T,
  operations: JsonPatchOperation[],
): T {
  let document: unknown = cloneJson(target);
  operations.forEach((operation, index) => {
    try {
      const tokens = parsePointer(operation.path);
      switch (operation.op) {
        case "add":
          document = addAt(document, tokens, operation.value);
          break;
        case "remove":
          document = removeAt(document, tokens).document;
          break;
        case "replace":
          document = replaceAt(document, tokens, operation.value);
          break;
        case "move": {
          const fromTokens = parsePointer(operation.from ?? "");
          const removed = removeAt(document, fromTokens);
          document = addAt(removed.document, tokens, removed.value);
          break;
        }
        case "copy": {
          const value = cloneJson(
            getAt(document, parsePointer(operation.from ?? "")),
          );
          document = addAt(document, tokens, value);
          break;
        }
        case "test": {
          const actual = getAt(document, tokens);
          if (!deepEqual(actual, operation.value)) {
            throw new Error("test 操作失败: 目标值与 value 不相等");
          }
          break;
        }
        default:
          throw new Error(`不支持的操作 "${operation.op}"`);
      }
    } catch (error) {
      throw new JsonPatchError(
        error instanceof Error ? error.message : String(error),
        index,
        operation.path,
        operation.op,
      );
    }
  });
  return document as T;
}

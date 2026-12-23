// [v3.0.6.22-1] 可复现的数据压缩脚本
// [v3.0.6.24-2] 第二轮: 新增 initialData / reportWritingMock / reportSubsystemMock /
//               radiologyTerminology 四个静态大字面量模块, 并把 i18n 基础字典拆成
//               zh / en 两个压缩载荷 (appI18n 首屏只解压 zh, en 切语言时懒加载)。
// 生成命令: node scripts/seed/compress-data-modules.mjs
//
// 作用: 把巨型内联数据字典以 gzip + base64 固化到 *.generated.ts, 运行期由
//       pako.inflate 同步解压。
// 数据来源 (按优先级):
//   1) 若 *.generated.ts 已存在 -> 直接从其中的 base64 blob 解压回对象 (幂等往返)
//   2) 否则 -> 从工作树源文件的真实字面量提取对象 (首次引导)
//   3) 工作树已转换且 generated 缺失 -> 从 git HEAD 的源文件字面量提取
// 因此本脚本在「原始仓库」「已转换仓库」「generated 被删除」三种情形下均可重复运行,
// 输出逐字节一致。
// [v3.0.6.24-2] 单个生成文件只承载一个载荷; 一个 SPEC 可含多个 UNIT (i18n zh/en)。

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { gzipSync, gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const ROOT = join(SCRIPT_DIR, '..', '..');
const SRC = join(ROOT, 'src');
const TAG = 'v3.0.6.24-2';

// 括号配对扫描: 从 startIdx 起提取完整的 JS 对象/数组字面量, 正确跳过字符串与注释。
function extractLiteral(text, startIdx) {
  const stack = [];
  let inStr = false;
  let strChar = '';
  let esc = false;
  let inLine = false;
  let inBlock = false;
  for (let i = startIdx; i < text.length; i += 1) {
    const c = text[i];
    if (inLine) {
      if (c === '\n') inLine = false;
      continue;
    }
    if (inBlock) {
      if (c === '*' && text[i + 1] === '/') {
        inBlock = false;
        i += 1;
      }
      continue;
    }
    if (inStr) {
      if (esc) {
        esc = false;
      } else if (c === '\\') {
        esc = true;
      } else if (c === strChar) {
        inStr = false;
      }
      continue;
    }
    if (c === '/' && text[i + 1] === '/') {
      inLine = true;
      i += 1;
      continue;
    }
    if (c === '/' && text[i + 1] === '*') {
      inBlock = true;
      i += 1;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      inStr = true;
      strChar = c;
      continue;
    }
    if (c === '{' || c === '[' || c === '(') {
      stack.push(c);
    } else if (c === '}' || c === ']' || c === ')') {
      stack.pop();
      if (stack.length === 0) return text.slice(startIdx, i + 1);
    }
  }
  throw new Error('[compress-data] 字面量括号未闭合');
}

// 从源文件定位 `export const <name> ... = ` 之后的首个 '{' 或 '['
function findLiteralStart(text, exportName) {
  const decl = new RegExp('export const ' + exportName + '\\b');
  const dm = text.match(decl);
  if (!dm) throw new Error(`[compress-data] 源文件中找不到 export const ${exportName}`);
  const eq = text.indexOf('=', dm.index + dm[0].length);
  let i = eq + 1;
  while (i < text.length && /\s/.test(text[i])) i += 1;
  if (text[i] !== '{' && text[i] !== '[') {
    throw new Error(`[compress-data] export const ${exportName} 之后不是对象/数组字面量`);
  }
  return i;
}

// [v3.0.6.24-2] 顶层声明定位: 返回 name 的初始化表达式文本 (支持多行类型注解)。
// 只匹配行首 (可带 export) 的 const/let/var, 不会误抓函数体内部的局部声明。
function findDeclExpr(text, name) {
  const re = new RegExp('(?:^|\\n)(?:export\\s+)?(?:const|let|var)\\s+' + name + '\\b');
  const m = re.exec(text);
  if (!m) return null;
  let i = m.index + m[0].length;
  let depth = 0;
  let angle = 0;
  let inAnnotation = false;
  let inStr = false;
  let strChar = '';
  let esc = false;
  let inLine = false;
  let inBlock = false;
  for (; i < text.length; i += 1) {
    const c = text[i];
    if (inLine) {
      if (c === '\n') inLine = false;
      continue;
    }
    if (inBlock) {
      if (c === '*' && text[i + 1] === '/') {
        inBlock = false;
        i += 1;
      }
      continue;
    }
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === strChar) inStr = false;
      continue;
    }
    if (c === '/' && text[i + 1] === '/') {
      inLine = true;
      i += 1;
      continue;
    }
    if (c === '/' && text[i + 1] === '*') {
      inBlock = true;
      i += 1;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      inStr = true;
      strChar = c;
      continue;
    }
    if (!inAnnotation && c === ':' && depth === 0 && angle === 0) {
      inAnnotation = true;
      continue;
    }
    if (inAnnotation) {
      if (c === '<') angle += 1;
      else if (c === '>' && text[i - 1] !== '=') angle -= 1;
      else if (c === '(' || c === '[' || c === '{') depth += 1;
      else if (c === ')' || c === ']' || c === '}') depth -= 1;
      else if (c === '=' && depth === 0 && angle === 0 && text[i + 1] !== '=' && text[i + 1] !== '>') {
        i += 1;
        break;
      }
      continue;
    }
    if (c === '=' && text[i + 1] !== '=' && text[i + 1] !== '>') {
      i += 1;
      break;
    }
  }
  while (i < text.length && /\s/.test(text[i])) i += 1;
  // 表达式结束于顶层 ';'
  const start = i;
  depth = 0;
  inStr = false;
  strChar = '';
  esc = false;
  inLine = false;
  inBlock = false;
  for (; i < text.length; i += 1) {
    const c = text[i];
    if (inLine) {
      if (c === '\n') inLine = false;
      continue;
    }
    if (inBlock) {
      if (c === '*' && text[i + 1] === '/') {
        inBlock = false;
        i += 1;
      }
      continue;
    }
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === strChar) inStr = false;
      continue;
    }
    if (c === '/' && text[i + 1] === '/') {
      inLine = true;
      i += 1;
      continue;
    }
    if (c === '/' && text[i + 1] === '*') {
      inBlock = true;
      i += 1;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      inStr = true;
      strChar = c;
      continue;
    }
    if (c === '(' || c === '[' || c === '{') depth += 1;
    else if (c === ')' || c === ']' || c === '}') depth -= 1;
    else if (c === ';' && depth === 0) return text.slice(start, i);
  }
  return text.slice(start);
}

// [v3.0.6.24-2] 在源文件作用域内求值表达式: 标识符按需解析同文件顶层声明,
// 从而支持 `initialRadiologyExams = radiologyExamsData` / `[...pendingAssignment]`
// 这类纯字面量组合; 引用了函数或外部导入的表达式会抛错, 由调用方判为「不可压缩」。
function createFileScope(text) {
  const cache = new Map();
  const scope = new Proxy(Object.create(null), {
    has(_target, key) {
      if (typeof key !== 'string') return false;
      if (cache.has(key)) return true;
      if (findDeclExpr(text, key) !== null) return true;
      return key in globalThis;
    },
    get(_target, key) {
      if (typeof key !== 'string') return undefined;
      if (cache.has(key)) return cache.get(key);
      const expr = findDeclExpr(text, key);
      if (expr === null) return globalThis[key];
      const value = evaluateExpr(expr, scope);
      cache.set(key, value);
      return value;
    },
  });
  return scope;
}

function evaluateExpr(expr, scope) {
  // eslint-disable-next-line no-new-func
  return new Function('scope', 'with (scope) { return (' + expr + '\n); }')(scope);
}

// [v3.0.6.24-2] 旧版 i18n 生成块同时含 zh/en, 拆分迁移时按 pick 取出对应语言;
// 拆分后的生成块本身已是单语言字典, 顶层不存在 pick 键时原样返回。
function pickPayload(data, unit) {
  const pick = unit.source?.pick;
  if (!pick) return data;
  if (data && typeof data === 'object' && data[pick] && typeof data[pick] === 'object') {
    return data[pick];
  }
  return data;
}

// 从已生成的 *.generated.ts 中提取 base64 -> 解压 -> 反序列化
function loadFromGenerated(genPath, unit, { requirePick = false } = {}) {
  return loadFromGeneratedText(readFileSync(genPath, 'utf-8'), unit, { requirePick });
}

function loadFromGeneratedText(text, unit, { requirePick = false } = {}) {
  const m = text.match(/const RAW\s*=\s*"([A-Za-z0-9+/=]+)"/);
  if (!m) throw new Error('[compress-data] generated 文件中找不到 RAW base64');
  const json = gunzipSync(Buffer.from(m[1], 'base64')).toString('utf-8');
  const parsed = decodePayload(json, unit);
  const pick = unit.source?.pick;
  if (requirePick && pick && !(parsed && typeof parsed === 'object' && parsed[pick])) {
    throw new Error(`[compress-data] 迁移兜底生成块中不含 ${pick}`);
  }
  return pickPayload(parsed, unit);
}

// [v3.0.6.24-2] undefined 感知的 JSON 编解码: 数据里存在 `key: undefined` 时必须逐键保留,
// 否则 JSON 往返会丢键, 与 HEAD 不再逐键等价。哨兵串含 NUL, 正常数据不会出现;
// encode() 内部会解码回来做深比较, 一旦碰撞立即报错。
// 注意: JSON.parse 的 reviver 返回 undefined 会删除该键, 所以解码后要显式回填。
const UNDEFINED_SENTINEL = '\u0000__undefined__\u0000';
const undefinedReplacer = (_key, value) => (value === undefined ? UNDEFINED_SENTINEL : value);
function restoreUndefined(value) {
  if (value === UNDEFINED_SENTINEL) return undefined;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) value[i] = restoreUndefined(value[i]);
    return value;
  }
  if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) value[key] = restoreUndefined(value[key]);
    return value;
  }
  return value;
}
function decodePayload(json, unit) {
  const parsed = JSON.parse(json);
  return unit.preserveUndefined ? restoreUndefined(parsed) : parsed;
}

function encode(obj, { preserveUndefined = false } = {}) {
  const json = JSON.stringify(obj, preserveUndefined ? undefinedReplacer : undefined);
  const gz = gzipSync(Buffer.from(json, 'utf-8'), { level: 9 });
  return { base64: gz.toString('base64'), jsonBytes: Buffer.byteLength(json), gzBytes: gz.length };
}

function deepEqual(a, b) {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  for (const k of ka) {
    if (!Object.prototype.hasOwnProperty.call(b, k)) return false;
    if (!deepEqual(a[k], b[k])) return false;
  }
  return true;
}

// 生成文件内容模板。运行期同步解压, 无 top-level await / 异步竞态。
function renderGenerated({ header, dataType, raw, exportName, typeImport, tag, preserveUndefined }) {
  const lines = [
    `// [${tag ?? TAG}] 自动生成, 请勿手工编辑。生成命令: node scripts/seed/compress-data-modules.mjs`,
    `// ${header}`,
    `import { inflate } from "pako";`,
    ...(typeImport ? [`import type ${typeImport};`] : []),
    ``,
    `const RAW = "${raw}";`,
    ``,
  ];
  if (preserveUndefined) {
    lines.push(
      `const restore = (value: unknown): unknown => {`,
      `  if (value === "\\u0000__undefined__\\u0000") return undefined;`,
      `  if (Array.isArray(value)) {`,
      `    for (let i = 0; i < value.length; i += 1) value[i] = restore(value[i]);`,
      `    return value;`,
      `  }`,
      `  if (value && typeof value === "object") {`,
      `    for (const key of Object.keys(value)) {`,
      `      (value as Record<string, unknown>)[key] = restore((value as Record<string, unknown>)[key]);`,
      `    }`,
      `    return value;`,
      `  }`,
      `  return value;`,
      `};`,
      ``,
    );
  }
  lines.push(
    `export const ${exportName} = ${preserveUndefined ? 'restore(' : ''}JSON.parse(`,
    `  inflate(Uint8Array.from(atob(RAW), (c) => c.charCodeAt(0)), { to: "string" }),`,
    `)${preserveUndefined ? ')' : ''} as ${dataType};`,
    ``,
  );
  return lines.join('\n');
}

// [v3.0.6.24-2] SPEC -> UNIT 归一化。一个 UNIT 对应一个生成文件 (单载荷)。
// 旧格式 (exportName/dataType/genRel) 保持不变, 保证既有生成块逐字节不漂移。
function specUnits(spec) {
  if (spec.units) {
    return spec.units.map((unit) => ({
      ...unit,
      genRel: unit.genRel ?? spec.genRel,
      tag: unit.tag ?? spec.tag ?? TAG,
      typeImport: unit.typeImport ?? spec.typeImport,
    }));
  }
  return [
    {
      genRel: spec.genRel,
      exportName: spec.exportName,
      dataType: spec.dataType,
      header: spec.header,
      typeImport: spec.typeImport,
      tag: spec.tag ?? 'v3.0.6.22-1',
      source: { exportName: spec.exportName },
    },
  ];
}

const SPECS = [
  {
    key: 'i18n',
    srcRel: ['i18n', 'appI18n.ts'],
    // [v3.0.6.24-2] zh 随首屏加载, en 单独成文件由 appI18n 动态 import (按语言懒加载)。
    units: [
      {
        genRel: ['i18n', 'appI18nData.generated.ts'],
        fallbackGenRel: ['i18n', 'appI18nData.generated.ts'],
        exportName: 'zhTranslations',
        dataType: 'Record<string, string>',
        header: '源: src/i18n/appI18n.ts (translations 基础字典 zh-CN 部分, 逐键值等价)',
        source: { exportName: 'translations', pick: 'zh-CN' },
      },
      {
        genRel: ['i18n', 'appI18nData.en.generated.ts'],
        fallbackGenRel: ['i18n', 'appI18nData.generated.ts'],
        exportName: 'enTranslations',
        dataType: 'Record<string, string>',
        header: '源: src/i18n/appI18n.ts (translations 基础字典 en-US 部分, 切语言时懒加载)',
        source: { exportName: 'translations', pick: 'en-US' },
      },
    ],
  },
  {
    key: 'kpiHistory',
    srcRel: ['data', 'kpiHistory.ts'],
    genRel: ['data', 'kpiHistoryData.generated.ts'],
    exportName: 'KPI_HISTORY',
    header: '源: src/data/kpiHistory.ts (KPI_HISTORY 全量 36 KPI × 1096 天)',
    dataType: 'Record<string, Array<{ date: string; value: number; _monthly?: { avg: number; min: number; max: number; total: number }; [key: string]: unknown }>>',
  },
  {
    key: 'finance',
    srcRel: ['data', 'financeMock.ts'],
    genRel: ['data', 'financeData.generated.ts'],
    exportName: 'GENERATED_INVOICES',
    header: '源: src/data/financeMock.ts (GENERATED_INVOICES 全量发票记录, invoiceId 与内容逐条等价)',
    dataType: 'Array<{ invoiceId: string; patientId: string; patientName: string; siteId: string; items: Array<{ itemCode: string; itemName: string; quantity: number; unitPrice: number; totalPrice: number }>; totalAmount: number; insurancePaid: number; selfPaid: number; status: "PAID" | "UNPAID" | "REFUNDED"; issuedAt: string; paidAt?: string }>',
  },
  // [v3.0.6.24-1] 统一危急值: 500 条逐条等价, 与前三块共用 gzip+base64 + pako.inflate 方案
  {
    key: 'criticalValues',
    srcRel: ['data', 'unifiedCriticalValues.ts'],
    genRel: ['data', 'criticalValuesData.generated.ts'],
    exportName: 'GENERATED_CRITICAL_VALUES',
    header: '源: src/data/unifiedCriticalValues.ts (GENERATED_CRITICAL_VALUES 全量 500 条危急值, 逐条逐键等价)',
    dataType: 'CriticalValue[]',
    typeImport: '{ CriticalValue } from "../pages/critical/types"',
    tag: 'v3.0.6.24-1',
  },
  // [v3.0.6.24-2] 第二轮: 四个静态大字面量模块。计算型导出 (依赖 RNG/当前时间) 保留在源模块,
  // 只压缩可静态求值的字面量导出, 保证运行期语义与 HEAD 完全一致。
  {
    key: 'initialData',
    srcRel: ['data', 'initialData.ts'],
    genRel: ['data', 'initialData.generated.ts'],
    units: [
      {
        exportName: 'INITIAL_DATA',
        dataType: 'Record<string, unknown>',
        preserveUndefined: true,
        header: '源: src/data/initialData.ts (静态字面量导出逐键值等价; 计算型导出保留在源模块)',
        moduleExports: [
          'EXAM_ITEMS_DICT',
          'DEVICE_DATA',
          'EXAM_ROOMS_DATA',
          'ROLE_PERMISSIONS',
          'initialRadiologyExams',
          'initialExamExecutions',
          'initialQueueCalls',
          'initialCriticalValues',
          'initialConsultations',
          'initialReportTemplates',
          'initialTermLibrary',
          'initialUsers',
          'initialModalityDevices',
          'initialExamItems',
          'initialPatients',
          'initialDailyStats',
          'initialStatisticsData',
          'initialDoctorSchedules',
          'initialExamRooms',
          'DRG_RECORDS',
          'DRG_RULES',
        ],
      },
    ],
  },
  {
    key: 'reportWritingMock',
    srcRel: ['data', 'reportWritingMock.ts'],
    genRel: ['data', 'reportWritingMock.generated.ts'],
    units: [
      {
        exportName: 'REPORT_WRITING_DATA',
        dataType: 'Record<string, unknown>',
        preserveUndefined: true,
        header: '源: src/data/reportWritingMock.ts (静态 mock 字面量逐键值等价; 虚拟列表与模板函数保留在源模块)',
        moduleExports: [
          'RECIST_TEMPLATE',
          'BIRADS_TEMPLATE',
          'PIRADS_TEMPLATE',
          'RECIST_LESIONS',
          'RECIST_RESPONSE',
          'BIRADS_CATEGORY_MAP',
          'BIRADS_FINDINGS',
          'RICH_DEFAULT_STYLE',
          'AI_DRAFT_REQUEST',
          'AI_DRAFT_RESULT',
          'VOICE_DICTATION_MOCK',
          'PHRASES_MOCK',
          'RADLEX_TERMS_MOCK',
          'PRIOR_REPORTS_MOCK',
          'SIMILAR_CASES_MOCK',
          'REPORT_TEMPLATES_MOCK',
          'TEMPLATE_CATEGORIES_MOCK',
          'REPORT_DRAFTS_MOCK',
          'WRITING_METRICS_MOCK',
          'PRE_SUBMIT_SCORE_MOCK',
          'MULTI_MODALITY_MOCK',
          'KEYWORD_HIGHLIGHTS_MOCK',
          'AI_CONFIDENCE_MOCK',
          'AI_MODELS_MOCK',
          'ANNOTATION_COLORS_MOCK',
          'ANNOTATION_TOOLS_MOCK',
          'AUTO_SAVE_HISTORY_MOCK',
          'BODY_PARTS_MOCK',
          'C_RADS_TEMPLATE',
          'CAD_RADS_TEMPLATE',
          'CHARGE_CODES_MOCK',
          'COLLABORATORS_MOCK',
          'COMPLIANCE_RULES_MOCK',
          'CRITICAL_PATTERNS_MOCK',
          'CRITICAL_RULES_MOCK',
          'DIFFERENTIAL_DX_MOCK',
          'LI_RADS_TEMPLATE',
          'LUNG_RADS_TEMPLATE',
          'MULTIMODAL_EMBED_MOCK',
          'O_RADS_TEMPLATE',
          'PHRASE_CATEGORIES_MOCK',
          'PRINT_LAYOUTS_MOCK',
          'SPEAKER_PROFILES_MOCK',
          'STYLE_GUIDES_MOCK',
          'TI_RADS_TEMPLATE',
          'TNM_STAGING_TEMPLATE',
          'VOICE_COMMANDS_MOCK',
        ],
      },
    ],
  },
  {
    key: 'reportSubsystemMock',
    srcRel: ['data', 'reportSubsystemMock.ts'],
    genRel: ['data', 'reportSubsystemMock.generated.ts'],
    units: [
      {
        exportName: 'REPORT_SUBSYSTEM_DATA',
        dataType: 'Record<string, unknown>',
        preserveUndefined: true,
        header: '源: src/data/reportSubsystemMock.ts (报告子系统 mock 数据集, 逐键值等价)',
        moduleExports: [
          'REPORT_STATUS_GROUPS',
          'REPORT_STATUS_ORDER',
          'REPORT_DOCTORS',
          'extendedReportMock',
          'statusTransitionLog',
        ],
      },
    ],
  },
  {
    key: 'radiologyTerminology',
    srcRel: ['data', 'radiologyTerminology.ts'],
    genRel: ['data', 'radiologyTerminology.generated.ts'],
    units: [
      {
        exportName: 'RADIOLOGY_TERMINOLOGY_DATA',
        dataType: 'Record<string, unknown>',
        preserveUndefined: true,
        header: '源: src/data/radiologyTerminology.ts (影像征象/病变描述/报告短语词典, 逐条等价)',
        moduleExports: ['IMAGING_SIGNS', 'LESION_DESCRIPTORS', 'REPORT_PHRASES'],
      },
    ],
  },
];

// 从当前 HEAD 的真实源字面量引导数据 (首次运行 / generated 缺失时)
function loadFromSource(srcPath, exportName) {
  let text = readFileSync(srcPath, 'utf-8');
  let start;
  try {
    start = findLiteralStart(text, exportName);
  } catch {
    // 工作树已转换且 generated 缺失 -> 回退读取 git HEAD 中的原始字面量
    const rel = relative(ROOT, srcPath).replace(/\\/g, '/');
    text = execFileSync('git', ['show', `HEAD:${rel}`], { cwd: ROOT, encoding: 'utf-8', maxBuffer: 32 * 1024 * 1024 });
    start = findLiteralStart(text, exportName);
  }
  const literal = extractLiteral(text, start);
  // 字面量是纯 JS (引号键、字符串、数字、注释), 直接求值得到与模块完全相同的值
  return new Function('return (' + literal + ');')();
}

// [v3.0.6.24-2] 多导出模块的字面量引导: 在文件作用域内逐个求值 moduleExports。
function loadModuleExports(text, exportNames) {
  const scope = createFileScope(text);
  const out = {};
  const failed = [];
  for (const name of exportNames) {
    const expr = findDeclExpr(text, name);
    if (expr === null) {
      failed.push(name);
      continue;
    }
    try {
      out[name] = evaluateExpr(expr, scope);
    } catch (error) {
      if (process.env.DEBUG_COMPRESS) console.error(`[compress-data][debug] ${name}:`, error.message);
      failed.push(name);
    }
  }
  return { data: out, failed };
}

function loadUnitFromSource(srcPath, unit, { allowGitHead }) {
  const { exportName, pick } = unit.source ?? {};
  if (!exportName) {
    // [v3.0.6.24-2] 模块型载荷: 逐导出求值
    let text = readFileSync(srcPath, 'utf-8');
    let { data, failed } = loadModuleExports(text, unit.moduleExports);
    if (failed.length === unit.moduleExports.length && allowGitHead) {
      const rel = relative(ROOT, srcPath).replace(/\\/g, '/');
      text = execFileSync('git', ['show', `HEAD:${rel}`], { cwd: ROOT, encoding: 'utf-8', maxBuffer: 32 * 1024 * 1024 });
      ({ data, failed } = loadModuleExports(text, unit.moduleExports));
    }
    if (failed.length > 0) {
      throw new Error(`[compress-data] ${srcPath} 无法静态求值: ${failed.join(', ')}`);
    }
    return data;
  }
  try {
    const translations = loadFromSource(srcPath, exportName);
    return pick ? translations[pick] : translations;
  } catch (error) {
    const legacy = loadPickedFromLegacyGenerated(unit, allowGitHead);
    if (legacy !== null) return legacy;
    throw error;
  }
}

// [v3.0.6.24-2] i18n 拆分迁移兜底: en 载荷可来自旧版「zh+en 合并」生成块 (工作树或 git HEAD)。
function loadPickedFromLegacyGenerated(unit, allowGitHead) {
  if (!unit.fallbackGenRel || !unit.source?.pick) return null;
  const fbPath = join(SRC, ...unit.fallbackGenRel);
  if (existsSync(fbPath)) {
    try {
      return loadFromGenerated(fbPath, unit, { requirePick: true });
    } catch {
      // 工作树里的旧块已被拆成单语言 -> 继续尝试 git HEAD
    }
  }
  if (!allowGitHead) return null;
  try {
    const rel = unit.fallbackGenRel.join('/');
    const text = execFileSync('git', ['show', `HEAD:src/${rel}`], {
      cwd: ROOT,
      encoding: 'utf-8',
      maxBuffer: 32 * 1024 * 1024,
    });
    return loadFromGeneratedText(text, unit, { requirePick: true });
  } catch {
    return null;
  }
}

// [v3.0.6.24-1] 漂移检查专用: 只读当前工作树的真实字面量, 不做 git HEAD 回退。
// 源模块已改为 shim (re-export generated) 时返回 null, 调用方回退到 generated 做幂等往返比对。
// 若源码里又出现了字面量且与 generated 不一致, 这里会以字面量为准, 从而在 --check 中报漂移。
function tryLoadUnitFromSource(srcPath, unit) {
  if (!existsSync(srcPath)) return null;
  try {
    if (!unit.source?.exportName) {
      const text = readFileSync(srcPath, 'utf-8');
      const { data, failed } = loadModuleExports(text, unit.moduleExports);
      if (failed.length === unit.moduleExports.length) return null;
      if (failed.length > 0) {
        throw new Error(`[compress-data] ${srcPath} 部分导出可求值, 部分不可: ${failed.join(', ')}`);
      }
      return data;
    }
    const text = readFileSync(srcPath, 'utf-8');
    const scope = createFileScope(text);
    const expr = findDeclExpr(text, unit.source.exportName);
    if (expr === null) return null;
    const value = evaluateExpr(expr, scope);
    const picked = unit.source.pick ? value?.[unit.source.pick] : value;
    // shim 里的 translations 只是 re-export 组合, 取不到真实字典时回退 generated。
    // 空对象 (en-US 初始占位) 同样视为不可用, 否则会被误判成「源数据是空字典」。
    if (picked === undefined || picked === null) return null;
    if (typeof picked === 'object' && Object.keys(picked).length === 0) return null;
    return picked;
  } catch {
    return null;
  }
}

function unitGenPath(unit) {
  return join(SRC, ...unit.genRel);
}

const checkOnly = process.argv.includes('--check');
const sha256 = (text) => createHash('sha256').update(normalizeGenerated(text)).digest('hex');
const kb = (n) => (n / 1024).toFixed(1);

let changed = 0;
let unitCount = 0;
const drifts = [];
for (const spec of SPECS) {
  const srcPath = join(SRC, ...spec.srcRel);
  const units = specUnits(spec);
  for (const unit of units) {
    unitCount += 1;
    const genPath = unitGenPath(unit);
    const genExists = existsSync(genPath);

    let data;
    let source;
    if (checkOnly) {
      const fromSource = tryLoadUnitFromSource(srcPath, unit);
      if (fromSource !== null) {
        data = fromSource;
        source = 'source(字面量)';
      } else if (genExists) {
        data = loadFromGenerated(genPath, unit);
        source = 'generated(往返)';
      } else {
        drifts.push({ key: `${spec.key}.${unit.exportName}`, reason: 'generated 文件缺失且源码无字面量' });
        console.log(`[compress-data][check] ${spec.key}.${unit.exportName}: DRIFT 缺失`);
        continue;
      }
    } else {
      data = genExists ? loadFromGenerated(genPath, unit) : loadUnitFromSource(srcPath, unit, { allowGitHead: true });
      source = genExists ? 'generated(往返)' : 'source(引导)';
    }

    const { base64, jsonBytes, gzBytes } = encode(data, unit);
    // [v3.0.6.24-2] 编码自检: 解码后必须与源数据逐键深比较一致 (含 undefined 键)。
    const decoded = decodePayload(
      gunzipSync(Buffer.from(base64, 'base64')).toString('utf-8'),
      unit,
    );
    if (!deepEqual(decoded, data)) {
      if (process.env.DEBUG_COMPRESS) {
        const firstDiff = (a, b, path = '') => {
          if (Object.is(a, b)) return null;
          if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) {
            return `${path || '.'}: ${JSON.stringify(a)} !== ${JSON.stringify(b)}`;
          }
          if (Array.isArray(a) !== Array.isArray(b)) return `${path || '.'}: array vs object`;
          const ka = Object.keys(a);
          const kb = Object.keys(b);
          if (ka.length !== kb.length) return `${path || '.'}: keys ${ka.length} !== ${kb.length}`;
          for (const k of new Set([...ka, ...kb])) {
            if (!(k in a)) return `${path}.${k}: missing in decoded`;
            if (!(k in b)) return `${path}.${k}: missing in source`;
            const d = firstDiff(a[k], b[k], `${path}.${k}`);
            if (d) return d;
          }
          return null;
        };
        console.error('[compress-data][debug] first diff:', firstDiff(decoded, data));
      }
      throw new Error(`[compress-data] ${spec.key}.${unit.exportName}: 编解码往返与源数据不一致`);
    }
    const out = renderGenerated({ ...unit, raw: base64 });
    const expectedHash = sha256(out);

    if (checkOnly) {
      const actual = genExists ? readFileSync(genPath, 'utf-8') : '';
      const actualHash = genExists ? sha256(actual) : '(missing)';
      const ok = genExists && actualHash === expectedHash;
      console.log(
        `[compress-data][check] ${spec.key}.${unit.exportName}: 来源=${source} ` +
          `JSON ${kb(jsonBytes)}KB -> gzip ${kb(gzBytes)}KB -> base64 ${kb(base64.length)}KB ` +
          `-> 文件 ${kb(Buffer.byteLength(out))}KB sha256=${expectedHash.slice(0, 12)} ` +
          `${ok ? '一致' : `DRIFT (实际=${actualHash.slice(0, 12)})`}`,
      );
      if (!ok) {
        drifts.push({
          key: `${spec.key}.${unit.exportName}`,
          reason: genExists ? '内容 sha256 不一致' : 'generated 文件缺失',
          expected: expectedHash,
          actual: actualHash,
        });
      }
      continue;
    }

    const prev = genExists ? readFileSync(genPath, 'utf-8') : '';
    const unchanged = normalizeGenerated(prev) === normalizeGenerated(out);
    if (!unchanged) {
      writeFileSync(genPath, out, 'utf-8');
      changed += 1;
    }
    console.log(
      `[compress-data] ${spec.key}.${unit.exportName}: 来源=${source} ` +
        `JSON ${kb(jsonBytes)}KB -> gzip ${kb(gzBytes)}KB -> base64 ${kb(base64.length)}KB ` +
        `-> 文件 ${kb(Buffer.byteLength(out))}KB${unchanged ? ' (未变化)' : ' (已写入)'}`,
    );
  }
}

if (checkOnly) {
  if (drifts.length > 0) {
    console.error(`[compress-data][check] FAIL: ${drifts.length}/${unitCount} 个生成块漂移:`);
    for (const d of drifts) {
      console.error(
        `  - ${d.key}: ${d.reason}` +
          (d.expected ? ` (期望 sha256=${d.expected.slice(0, 16)}, 实际=${d.actual.slice(0, 16)})` : ''),
      );
    }
    process.exit(1);
  }
  console.log(`[compress-data][check] PASS: ${SPECS.length}/${SPECS.length} 个生成块一致, 漂移 0`);
} else {
  console.log(`[compress-data] 完成: ${changed} 个文件写入, ${unitCount - changed} 个保持不变。`);
}

// [v3.0.6.24-1] 生成块在提交前会经 prettier 折行 / CRLF 转换, 直接逐字节比对会产生假漂移。
// 归一化只在字符串字面量之外去掉空白, RAW base64 与全部数据字节原样保留 =>
// 数据变了必然漂移, 仅排版/换行变了不会误报。
function normalizeGenerated(text) {
  let out = '';
  let inStr = false;
  let strChar = '';
  let esc = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (inStr) {
      out += c;
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === strChar) inStr = false;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      inStr = true;
      strChar = c;
      out += c;
      continue;
    }
    if (/\s/.test(c)) continue;
    out += c;
  }
  // prettier 会在多行调用尾部补 trailing comma (`..., }),`), 并在多行类型成员后补分号
  // (`{ x: string; }`), 生成模板不带; 一并抹平
  return out.replace(/,([)\]}])/g, '$1').replace(/;(\})/g, '$1');
}

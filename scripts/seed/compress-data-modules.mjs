// [v3.0.6.22-1] 可复现的数据压缩脚本
// 生成命令: node scripts/seed/compress-data-modules.mjs
//
// 作用: 把三个巨型内联数据字典 (i18n 基础字典 / KPI 历史 / 财务发票)
//       以 gzip + base64 固化到 *.generated.ts, 运行期由 pako.inflate 同步解压。
// 数据来源 (按优先级):
//   1) 若 *.generated.ts 已存在 -> 直接从其中的 base64 blob 解压回对象 (幂等往返)
//   2) 否则 -> 从工作树源文件的真实字面量提取对象 (首次引导)
//   3) 工作树已转换且 generated 缺失 -> 从 git HEAD 的源文件字面量提取
// 因此本脚本在「原始仓库」「已转换仓库」「generated 被删除」三种情形下均可重复运行,
// 输出逐字节一致。

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { gzipSync, gunzipSync } from 'node:zlib';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const ROOT = join(SCRIPT_DIR, '..', '..');
const SRC = join(ROOT, 'src');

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

// 从已生成的 *.generated.ts 中提取 base64 -> 解压 -> 反序列化
function loadFromGenerated(genPath) {
  const text = readFileSync(genPath, 'utf-8');
  const m = text.match(/const RAW\s*=\s*"([A-Za-z0-9+/=]+)"/);
  if (!m) throw new Error(`[compress-data] ${genPath} 中找不到 RAW base64`);
  const json = gunzipSync(Buffer.from(m[1], 'base64')).toString('utf-8');
  return JSON.parse(json);
}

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

function encode(obj) {
  const json = JSON.stringify(obj);
  const gz = gzipSync(Buffer.from(json, 'utf-8'), { level: 9 });
  return { base64: gz.toString('base64'), jsonBytes: Buffer.byteLength(json), gzBytes: gz.length };
}

// 生成文件内容模板。运行期同步解压, 无 top-level await / 异步竞态。
function renderGenerated({ header, dataType, raw, exportName }) {
  return [
    `// [v3.0.6.22-1] 自动生成, 请勿手工编辑。生成命令: node scripts/seed/compress-data-modules.mjs`,
    `// ${header}`,
    `import { inflate } from "pako";`,
    ``,
    `const RAW = "${raw}";`,
    ``,
    `export const ${exportName} = JSON.parse(`,
    `  inflate(Uint8Array.from(atob(RAW), (c) => c.charCodeAt(0)), { to: "string" }),`,
    `) as ${dataType};`,
    ``,
  ].join('\n');
}

const SPECS = [
  {
    key: 'i18n',
    srcRel: ['i18n', 'appI18n.ts'],
    genRel: ['i18n', 'appI18nData.generated.ts'],
    exportName: 'translations',
    header: '源: src/i18n/appI18n.ts (translations 基础字典, 与命名空间合并前的字面量逐键值等价)',
    dataType: 'Record<"zh-CN" | "en-US", Record<string, string>>',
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
];

let changed = 0;
for (const spec of SPECS) {
  const srcPath = join(SRC, ...spec.srcRel);
  const genPath = join(SRC, ...spec.genRel);
  const fromGenerated = existsSync(genPath);
  const data = fromGenerated ? loadFromGenerated(genPath) : loadFromSource(srcPath, spec.exportName);
  const { base64, jsonBytes, gzBytes } = encode(data);
  const out = renderGenerated({ ...spec, raw: base64 });
  const prev = fromGenerated ? readFileSync(genPath, 'utf-8') : '';
  if (prev !== out) {
    writeFileSync(genPath, out, 'utf-8');
    changed += 1;
  }
  const kb = (n) => (n / 1024).toFixed(1);
  console.log(
    `[compress-data] ${spec.key}: 来源=${fromGenerated ? 'generated(往返)' : 'source(引导)'} ` +
      `JSON ${kb(jsonBytes)}KB -> gzip ${kb(gzBytes)}KB -> base64 ${kb(base64.length)}KB ` +
      `-> 文件 ${kb(Buffer.byteLength(out))}KB${prev === out ? ' (未变化)' : ' (已写入)'}`,
  );
}

console.log(`[compress-data] 完成: ${changed} 个文件写入, ${SPECS.length - changed} 个保持不变。`);

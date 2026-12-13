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
import { createHash } from 'node:crypto';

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

// [v3.0.6.24-1] 漂移检查专用: 只读当前工作树的真实字面量, 不做 git HEAD 回退。
// 源模块已改为 shim (re-export generated) 时返回 null, 调用方回退到 generated 做幂等往返比对。
// 若源码里又出现了字面量且与 generated 不一致, 这里会以字面量为准, 从而在 --check 中报漂移。
function tryLoadFromSource(srcPath, exportName) {
  if (!existsSync(srcPath)) return null;
  try {
    const text = readFileSync(srcPath, 'utf-8');
    const start = findLiteralStart(text, exportName);
    return new Function('return (' + extractLiteral(text, start) + ');')();
  } catch {
    return null;
  }
}

function encode(obj) {
  const json = JSON.stringify(obj);
  const gz = gzipSync(Buffer.from(json, 'utf-8'), { level: 9 });
  return { base64: gz.toString('base64'), jsonBytes: Buffer.byteLength(json), gzBytes: gz.length };
}

// 生成文件内容模板。运行期同步解压, 无 top-level await / 异步竞态。
function renderGenerated({ header, dataType, raw, exportName, typeImport, tag }) {
  return [
    `// [${tag ?? 'v3.0.6.22-1'}] 自动生成, 请勿手工编辑。生成命令: node scripts/seed/compress-data-modules.mjs`,
    `// ${header}`,
    `import { inflate } from "pako";`,
    ...(typeImport ? [`import type ${typeImport};`] : []),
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
];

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

const checkOnly = process.argv.includes('--check');
const sha256 = (text) => createHash('sha256').update(normalizeGenerated(text)).digest('hex');
const kb = (n) => (n / 1024).toFixed(1);

let changed = 0;
const drifts = [];
for (const spec of SPECS) {
  const srcPath = join(SRC, ...spec.srcRel);
  const genPath = join(SRC, ...spec.genRel);
  const genExists = existsSync(genPath);

  // [v3.0.6.24-1] --check: 源码若仍有字面量则以它为准 (可抓出「改了源没重生成」),
  // 否则以现存的 generated 为准做幂等往返比对, 两者都不存在即为缺失漂移。
  let data;
  let source;
  if (checkOnly) {
    const fromSource = tryLoadFromSource(srcPath, spec.exportName);
    if (fromSource !== null) {
      data = fromSource;
      source = 'source(字面量)';
    } else if (genExists) {
      data = loadFromGenerated(genPath);
      source = 'generated(往返)';
    } else {
      drifts.push({ key: spec.key, reason: 'generated 文件缺失且源码无字面量' });
      console.log(`[compress-data][check] ${spec.key}: DRIFT 缺失`);
      continue;
    }
  } else {
    const fromGenerated = genExists;
    data = fromGenerated ? loadFromGenerated(genPath) : loadFromSource(srcPath, spec.exportName);
    source = fromGenerated ? 'generated(往返)' : 'source(引导)';
  }

  const { base64, jsonBytes, gzBytes } = encode(data);
  const out = renderGenerated({ ...spec, raw: base64 });
  const expectedHash = sha256(out);

  if (checkOnly) {
    const actual = genExists ? readFileSync(genPath, 'utf-8') : '';
    const actualHash = genExists ? sha256(actual) : '(missing)';
    const ok = genExists && actualHash === expectedHash;
    console.log(
      `[compress-data][check] ${spec.key}: 来源=${source} ` +
        `JSON ${kb(jsonBytes)}KB -> gzip ${kb(gzBytes)}KB -> base64 ${kb(base64.length)}KB ` +
        `-> 文件 ${kb(Buffer.byteLength(out))}KB sha256=${expectedHash.slice(0, 12)} ` +
        `${ok ? '一致' : `DRIFT (实际=${actualHash.slice(0, 12)})`}`,
    );
    if (!ok) {
      drifts.push({
        key: spec.key,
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
    `[compress-data] ${spec.key}: 来源=${source} ` +
      `JSON ${kb(jsonBytes)}KB -> gzip ${kb(gzBytes)}KB -> base64 ${kb(base64.length)}KB ` +
      `-> 文件 ${kb(Buffer.byteLength(out))}KB${unchanged ? ' (未变化)' : ' (已写入)'}`,
  );
}

if (checkOnly) {
  if (drifts.length > 0) {
    console.error(`[compress-data][check] FAIL: ${drifts.length}/${SPECS.length} 个生成块漂移:`);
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
  console.log(`[compress-data] 完成: ${changed} 个文件写入, ${SPECS.length - changed} 个保持不变。`);
}

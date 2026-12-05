import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = process.cwd();
const SRC = join(ROOT, 'src');
const ALLOW_FILE = join(ROOT, 'scripts/ui-geometry.allowlist.json');

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const e of readdirSync(dir)) {
    if (e === 'node_modules' || e === '__tests__') continue;
    const p = join(dir, e);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const allow = existsSync(ALLOW_FILE)
  ? JSON.parse(readFileSync(ALLOW_FILE, 'utf8'))
  : { viewportCalcUsage: [], hiddenOverflowClip: [], tinyFontUsage: [] };

const files = walk(SRC).filter((f) => /\.(tsx|ts|css)$/.test(f) && !/\.(test|spec)\./.test(f));

const findings = { viewportCalcUsage: [], hiddenOverflowClip: [], tinyFontUsage: [] };

for (const f of files) {
  const rel = relative(SRC, f).replace(/\\/g, '/');
  const src = readFileSync(f, 'utf8');
  const lines = src.split(/\r?\n/);

  // 1. 视口高度耦合: 阶段1 已全部改为 100% / 100dvh, 禁止回归
  lines.forEach((line, i) => {
    if (/calc\(\s*100vh/.test(line)) findings.viewportCalcUsage.push(`${rel}:${i + 1}`);
  });

  // 2. 固定高度 + overflow:hidden 的裁切组合 (可能吞掉内容)
  const stripped = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  const styleBlocks = stripped.match(/\{[^{}]{0,900}\}/g) || [];
  for (const block of styleBlocks) {
    const hasHidden = /overflow(?:Y|X)?\s*:\s*["']?hidden/.test(block);
    const hasFixed = /(?:^|[,;{]\s*)(?:maxHeight|height)\s*:/.test(block);
    if (!hasHidden || !hasFixed) continue;
    const anchor = block.slice(0, 70).replace(/\s+/g, ' ').trim();
    const line = src.slice(0, src.indexOf(block)).split(/\r?\n/).length;
    findings.hiddenOverflowClip.push(`${rel}:${line} ${anchor}`);
  }

  // 3. 过小字号 (企业医疗高密度 UI 最小 12px)
  lines.forEach((line, i) => {
    if (/fontSize\s*:\s*["']?(?:9|10|11)(?:\.?\d*)?(?:px)?["']?/.test(line)) {
      findings.tinyFontUsage.push(`${rel}:${i + 1}`);
    }
  });
}

function notAllowed(key, item) {
  return !(allow[key] || []).some((a) => item.startsWith(a));
}
for (const key of Object.keys(findings)) {
  findings[key] = findings[key].filter((x) => notAllowed(key, x));
}

const BUDGET = {
  // 基线只减不增: 随整改逐步下调
  viewportCalcUsage: Number(process.env['GUARD_VIEWPORT_CALC'] ?? 39),
  hiddenOverflowClip: Number(process.env['GUARD_HIDDEN_CLIP'] ?? 201),
  tinyFontUsage: Number(process.env['GUARD_TINY_FONT'] ?? 1430),
};

console.log('[ui-geometry-guard] UI 几何防回归检查');
console.log(`  扫描文件: ${files.length}`);
let failed = false;
for (const [key, budget] of Object.entries(BUDGET)) {
  const items = findings[key];
  const ok = items.length <= budget;
  if (!ok) failed = true;
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${key}: ${items.length} / 上限 ${budget}`);
  for (const x of items.slice(0, 12)) console.log(`        ${x}`);
}
if (failed) {
  console.error('\n[ui-geometry-guard] 存在超预算项, 请修复或写入 allowlist 后重试');
  process.exit(1);
}
console.log('\n[ui-geometry-guard] 通过');

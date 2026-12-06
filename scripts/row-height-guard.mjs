import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const CSS = join(ROOT, 'src/styles/data-table.css');

console.log('[row-height-guard] 表格行高防回归检查');
let failed = false;

if (!existsSync(CSS)) {
  console.error('  FAIL  data-table.css 缺失');
  process.exit(1);
}

const css = readFileSync(CSS, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

function ruleBody(selectorPattern) {
  const re = new RegExp(`(${selectorPattern})\\s*\\{([^}]*)\\}`, 'g');
  const out = [];
  let m;
  while ((m = re.exec(css))) out.push(m[2]);
  return out;
}

const cellRules = ruleBody('\\.data-table \\.ant-table-tbody > tr > td(?!\\.)');
const childRules = ruleBody('\\.data-table \\.ant-table-tbody > tr > td > \\*');
const optOutMatch = css.match(/\.data-table \.ant-table-tbody > tr > td\.dt-wrap > \*,\s*\.data-table \.ant-table-tbody > tr > td\.dt-actions > \*\s*\{([^}]*)\}/);

const expandedExempt = /\.data-table \.ant-table-expanded-row > td > \*\s*\{[^}]*max-height\s*:\s*none/.test(css);

const hasCellHeight = cellRules.some((b) => /height\s*:\s*var\(--dt-row-height\)/.test(b));
const hasChildCap = childRules.some((b) => /max-height\s*:\s*calc\(var\(--dt-row-height\)/.test(b));
const hasOptOut = !!optOutMatch && /max-height\s*:\s*none/.test(optOutMatch[1]);

const checks = [
  ['cellHeight', hasCellHeight, 'td 必须使用 --dt-row-height 固定基准高度'],
  ['childMaxHeight', hasChildCap, 'td 直接子元素必须有 max-height 上限 (否则行被撑到 200px+)'],
  ['wrapOptOut', hasOptOut, 'dt-wrap / dt-actions 必须保留多行豁免'],
  ['expandedRowExempt', expandedExempt, '展开行详情不能被行高上限裁切'],
];

for (const [name, ok, hint] of checks) {
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}: ${ok ? 'ok' : 'missing'} — ${hint}`);
  if (!ok) failed = true;
}

if (failed) {
  console.error('\n[row-height-guard] 行高约束被破坏, 请恢复 data-table.css 的约束');
  process.exit(1);
}
console.log('\n[row-height-guard] 通过');

// [v3.0.6.24-1] a11y / CSP 配置静态门禁
// 1) e2e/lighthouse-a11y.spec.ts 不得退回 .withRules( 四规则子集,
//    必须是全量 serious/critical 0 断言, 且豁免清单为空。
// 2) src/security/csp.ts 不得在 meta CSP 中写 upgrade-insecure-requests
//    或 frame-ancestors (WebKit 本地 HTTPS 升级回归), 且保留必要指令。
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const results = [];

function check(name, ok, detail) {
  results.push({ name, ok: !!ok, detail });
}

// [v3.0.6.24-1] 字符串感知的注释剥离: 避免 csp.ts 顶部说明里的
// "upgrade-insecure-requests" / "frame-ancestors" 造成假阳性。
function stripComments(text) {
  let out = '';
  let inStr = false;
  let strChar = '';
  let esc = false;
  let inLine = false;
  let inBlock = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (inLine) {
      if (c === '\n') { inLine = false; out += '\n'; }
      continue;
    }
    if (inBlock) {
      if (c === '*' && text[i + 1] === '/') { inBlock = false; i += 1; }
      else if (c === '\n') out += '\n';
      continue;
    }
    if (inStr) {
      out += c;
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === strChar) inStr = false;
      continue;
    }
    if (c === '/' && text[i + 1] === '/') { inLine = true; i += 1; continue; }
    if (c === '/' && text[i + 1] === '*') { inBlock = true; i += 1; continue; }
    if (c === '"' || c === "'" || c === '`') { inStr = true; strChar = c; }
    out += c;
  }
  return out;
}

const a11yPath = join(ROOT, 'e2e', 'lighthouse-a11y.spec.ts');
const cspPath = join(ROOT, 'src', 'security', 'csp.ts');
const a11y = readFileSync(a11yPath, 'utf-8');
const csp = stripComments(readFileSync(cspPath, 'utf-8'));

check('a11y spec 不含 .withRules( 子集扫描', !a11y.includes('.withRules('), '发现 .withRules(');
check('a11y spec 含 serious 断言', /\bimpact\s*===\s*["']serious["']/.test(a11y), '缺少 serious impact 过滤');
check('a11y spec 含 critical 断言', /\bimpact\s*===\s*["']critical["']/.test(a11y), '缺少 critical impact 过滤');
check(
  'a11y spec 断言全量违规为空',
  /\.toEqual\(\s*\[\s*\]\s*\)/.test(a11y) || /toHaveLength\(\s*0\s*\)/.test(a11y),
  '缺少 toEqual([]) / toHaveLength(0) 空断言',
);

const exIdx = a11y.indexOf('const SERIOUS_CRITICAL_EXEMPTIONS');
const exEq = exIdx >= 0 ? a11y.indexOf('=', exIdx) : -1;
const exDecl = exEq >= 0 ? a11y.slice(exEq + 1).trimStart() : '';
check('a11y spec 豁免清单为空', /^\[\s*\]/.test(exDecl) && !/SERIOUS_CRITICAL_EXEMPTIONS\s*\.\s*push/.test(a11y) && !/EXEMPT_IDS\s*\.\s*add/.test(a11y), '豁免清单存在条目或运行时追加');

check('CSP 不含 upgrade-insecure-requests', !csp.includes('upgrade-insecure-requests'), '发现 upgrade-insecure-requests 指令');
check('CSP 不含 frame-ancestors', !csp.includes('frame-ancestors'), '发现 frame-ancestors 指令');
check('CSP 保留 default-src', csp.includes("default-src 'self'"), "缺少 default-src 'self'");
check('CSP 保留 script-src', csp.includes('script-src '), '缺少 script-src');
check('CSP 保留 connect-src', csp.includes('connect-src '), '缺少 connect-src');

// [v3.0.6.26-1] 深色主题专项 + 核心页扩到 32 页 (浅色/深色双主题均须覆盖)
check(
  'a11y spec 含深色主题守卫',
  /const A11Y_THEMES\s*=\s*\[[\s\S]*?key:\s*["']dark["']/.test(a11y) &&
    /seedA11ySession\(page,\s*theme\.key\)/.test(a11y),
  '缺少深色主题扫描',
);
const a11yRouteCount = (a11y.match(/\{\s*name:\s*"[^"]+",\s*path:\s*"[^"]+"\s*\}/g) || []).length;
check(
  'a11y spec 核心路由 >= 32',
  a11yRouteCount >= 32,
  `当前仅 ${a11yRouteCount} 条核心路由`,
);

const failed = results.filter((r) => !r.ok);
for (const r of results) {
  console.log(`[a11y-config-guard] ${r.ok ? 'OK  ' : 'FAIL'} ${r.name}${r.ok ? '' : ' — ' + r.detail}`);
}
if (failed.length > 0) {
  console.error(`[a11y-config-guard] FAIL ${failed.length}/${results.length} 项配置回归, 预算=0`);
  process.exit(1);
}
console.log(`[a11y-config-guard] PASS ${results.length}/${results.length} 项配置合规, 预算=0`);

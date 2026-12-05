import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = process.cwd();
const PAGES = join(ROOT, 'src/pages');
const ALLOW_FILE = join(ROOT, 'scripts/write-through.allowlist.json');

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

const allow = existsSync(ALLOW_FILE) ? JSON.parse(readFileSync(ALLOW_FILE, 'utf8')) : [];
const files = walk(PAGES).filter((f) => /\.tsx$/.test(f) && !/\.(test|spec)\./.test(f));

function readBlock(src, start) {
  let depth = 0;
  let started = false;
  for (let i = start; i < src.length; i++) {
    const c = src[i];
    if (c === '{') { depth++; started = true; }
    else if (c === '}') {
      depth--;
      if (started && depth === 0) return src.slice(start, i + 1);
    }
  }
  return '';
}

const findings = [];
const HANDLER = /(?:const|function)\s+(handle(?:Save|Create|Add|Submit|Confirm|Update)|onComplete)\s*(?:=|\()/g;

for (const f of files) {
  const rel = relative(ROOT, f).replace(/\\/g, '/');
  const src = readFileSync(f, 'utf8');
  let m;
  while ((m = HANDLER.exec(src))) {
    const brace = src.indexOf('{', m.index + m[0].length);
    if (brace < 0) continue;
    const block = readBlock(src, brace);
    if (!block) continue;
    const success = /message\.(success|info)\s*\(/.test(block);
    if (!success) continue;
    const writes = /\b(?:api|Api)\.\w+|\.(?:create|update|post|patch|put|remove|delete)\s*\(|\bawait\s+\w*(?:Api|api)\b|(?:localStorage|sessionStorage)\.setItem\s*\(|\bimport\s*\(|\bsubmitReport\s*\(/.test(block);
    if (writes) continue;
    const line = src.slice(0, m.index).split(/\r?\n/).length;
    const id = `${rel}:${line} ${m[1]}`;
    if (!allow.some((a) => id.startsWith(a))) findings.push(id);
  }
}

const BUDGET = Number(process.env['GUARD_FAKE_WRITE'] ?? 0);
console.log('[write-through-guard] 假写入防回归检查');
console.log(`  扫描页面: ${files.length}`);
const ok = findings.length <= BUDGET;
console.log(`  ${ok ? 'PASS' : 'FAIL'}  fakeWriteHandlers: ${findings.length} / 上限 ${BUDGET}`);
for (const x of findings.slice(0, 20)) console.log(`        ${x}`);
if (!ok) {
  console.error('\n[write-through-guard] 存在「只提示成功不写后端」的处理函数, 请修复或写入 allowlist');
  process.exit(1);
}
console.log('\n[write-through-guard] 通过');

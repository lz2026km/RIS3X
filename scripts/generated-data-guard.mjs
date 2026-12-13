// [v3.0.6.24-1] 生成数据漂移门禁
// 委托 scripts/seed/compress-data-modules.mjs --check 重算四块生成数据的
// 规范化 SHA256 (i18n / kpiHistory / finance / unifiedCriticalValues),
// 任何漂移或非零退出都使本门禁 FAIL (预算: 漂移数 0)。
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHECK_SCRIPT = join(ROOT, 'scripts', 'seed', 'compress-data-modules.mjs');

try {
  const output = execFileSync(process.execPath, [CHECK_SCRIPT, '--check'], {
    cwd: ROOT,
    encoding: 'utf-8',
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 8 * 1024 * 1024,
  });
  process.stdout.write(output);
  console.log('[generated-data-guard] PASS 漂移数=0 / 预算=0 (四块生成块均与源数据一致)');
} catch (error) {
  if (error.stdout) process.stdout.write(error.stdout);
  if (error.stderr) process.stderr.write(error.stderr);
  console.error('[generated-data-guard] FAIL 漂移数>0 / 预算=0 (源数据变更但未重生成生成块)');
  process.exit(1);
}

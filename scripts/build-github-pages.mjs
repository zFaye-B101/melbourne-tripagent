import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(readFileSync(join(root, 'deploy/pages-versions.json'), 'utf8'));
const args = process.argv.slice(2);
const legacyIndex = args.indexOf('--legacy-repo');
const legacyRepo = legacyIndex < 0 ? root : resolve(args[legacyIndex + 1]);
const output = join(root, 'pages-dist');
const site = join(root, 'site');

if (!args.includes('--skip-build')) {
  const build = spawnSync('npm', ['run', 'build'], { cwd: site, stdio: 'inherit', env: {
    ...process.env,
    TRIPAGENT_TARGET: 'github-pages',
    PAGES_BASE: `${config.basePath}v2/`,
    VITE_TRIP_PARSE_BFF_URL: config.parseEndpoint,
  } });
  if (build.status !== 0) process.exit(build.status ?? 1);
}
const client = join(site, 'dist/client');
const index = readFileSync(join(client, 'index.html'), 'utf8');
if (!index.includes(`${config.basePath}v2/`) || !existsSync(join(client, 'plan.html'))) {
  throw new Error('Build the GitHub Pages target before assembling the versioned release.');
}

// Freeze the already-published V1 artifact, rather than rebuilding old source
// with newer dependencies. The immutable commit remains in repository history.
const archive = execFileSync('git', ['archive', config.legacyCommit], { cwd: legacyRepo, maxBuffer: 80 * 1024 * 1024 });
rmSync(output, { recursive: true, force: true });
mkdirSync(join(output, 'v1'), { recursive: true });
execFileSync('tar', ['-xf', '-', '-C', join(output, 'v1')], { input: archive });

const textTypes = new Set(['.html', '.js', '.css', '.rsc', '.json', '.svg']);
let relocatedFiles = 0;
function relocate(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const file = join(directory, entry.name);
    if (entry.isDirectory()) relocate(file);
    else if (textTypes.has(extname(file))) {
      const before = readFileSync(file, 'utf8');
      const after = before.replaceAll(config.basePath, `${config.basePath}v1/`);
      if (before !== after) { writeFileSync(file, after); relocatedFiles++; }
    }
  }
}
relocate(join(output, 'v1'));
cpSync(client, join(output, 'v2'), { recursive: true });
cpSync(join(root, 'deploy/versions.html'), join(output, 'index.html'));
writeFileSync(join(output, '.nojekyll'), '');
writeFileSync(join(output, 'release.json'), JSON.stringify({
  generatedAt: new Date().toISOString(), legacyCommit: config.legacyCommit,
  sourceCommit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
  versions: { v1: `${config.basePath}v1/`, v2: `${config.basePath}v2/` },
  aiEndpoint: config.parseEndpoint,
}, null, 2) + '\n');

function redirect(file, target) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TripAgent · 行程规划</title><script>location.replace(${JSON.stringify(target)}+location.search+location.hash)</script><meta http-equiv="refresh" content="0;url=${target}"><p><a href="${target}">继续打开行程规划</a></p></html>`);
}
// Keep old shared planning links working, and allow direct /v2/plan bookmarks.
redirect(join(output, 'plan.html'), `${config.basePath}v1/plan.html`);
redirect(join(output, 'plan/index.html'), `${config.basePath}v1/plan.html`);
for (const version of ['v1', 'v2']) redirect(join(output, version, 'plan/index.html'), `${config.basePath}${version}/plan.html`);
writeFileSync(join(output, '404.html'), `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TripAgent · 页面未找到</title><main style="max-width:600px;margin:15vh auto;padding:24px;font:18px/1.8 system-ui"><h1>这个页面已移动</h1><p>TripAgent 现在有旧版与新版两个入口。</p><a href="${config.basePath}">返回版本入口</a></main></html>`);
console.log(`Pages release assembled: ${output}; V1 relocated ${relocatedFiles} text files, other assets unchanged.`);

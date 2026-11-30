import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const base = process.argv[2] ?? 'http://localhost:3000';
const output = process.argv[3];
const origin = process.argv[4] ?? new URL(base).origin;
const dataset = JSON.parse(readFileSync(new URL('../site/data/melbourne-pois-v0.1.json', import.meta.url), 'utf8'));
const results = [];
for (const interest of ['艺术', '自然']) {
  const text = `墨尔本玩 2 天，住 CBD，节奏轻松，${interest}优先。`;
  const started = Date.now();
  const response = await fetch(new URL('/v1/trip-requests/parse', base), {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin },
    body: JSON.stringify({ text, locale: 'zh-CN', datasetVersion: dataset.dataVersion }), signal: AbortSignal.timeout(30_000),
  });
  const body = await response.json();
  const result = { input: text, httpStatus: response.status, elapsedMs: Date.now() - started,
    decision: body.decision, parser: body.parser, allowedOrigin: response.headers.get('access-control-allow-origin'),
    conditions: body.request ? { days: body.request.days, interests: body.request.interests, pace: body.request.pace, origin: body.request.origin.refId } : null };
  results.push(result);
  console.log(JSON.stringify(result));
  if (response.status !== 200 || body.parser?.acceptedMode !== 'llm' || body.decision !== 'ready' || result.allowedOrigin !== origin) process.exitCode = 1;
}
if (output) {
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, JSON.stringify({ base, origin, checkedAt: new Date().toISOString(), results }, null, 2) + '\n');
}

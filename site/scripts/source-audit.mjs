/**
 * Read-only source audit: check every POI reference URL and report status.
 * It never edits the dataset automatically; a reachable page is a candidate
 * for manual review, not proof that every fact on the page is current.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const datasetPath = resolve(root, 'data/melbourne-pois-v0.1.json');
const outDir = resolve(root, 'eval/reports');
const dataset = JSON.parse(readFileSync(datasetPath, 'utf8'));
const today = new Date().toISOString().slice(0, 10);

async function check(url) {
  try {
    const response = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(12_000),
      headers: { 'user-agent': 'melbourne-tripagent-source-audit/1.0' },
    });
    await response.body?.cancel();
    return { httpStatus: response.status, ok: response.status >= 200 && response.status < 400 };
  } catch (error) {
    return { httpStatus: null, ok: false, error: String(error) };
  }
}

const rows = [];
for (const poi of dataset.pois) {
  const result = await check(poi.referenceUrl);
  rows.push({
    poiId: poi.id,
    nameZh: poi.nameZh,
    referenceUrl: poi.referenceUrl,
    referenceKind: poi.referenceKind,
    storedStatus: poi.referenceStatus,
    storedVerifiedAt: poi.referenceVerifiedAt,
    httpStatus: result.httpStatus,
    reachable: result.ok,
    candidate: !result.ok ? 'no' : poi.referenceStatus === 'unverified' ? 'yes' : 'no',
    error: result.error ?? null,
  });
}

mkdirSync(outDir, { recursive: true });
const base = resolve(outDir, `source-audit-${today}`);
writeFileSync(`${base}.json`, JSON.stringify({
  generatedAt: new Date().toISOString(),
  datasetVersion: dataset.dataVersion,
  total: rows.length,
  verified: rows.filter((row) => row.storedStatus === 'verified').length,
  pending: rows.filter((row) => row.storedStatus === 'unverified').length,
  reachable: rows.filter((row) => row.reachable).length,
  rows,
}, null, 2) + '\n');
const lines = [
  '# 地点参考页核验',
  '',
  `生成：${new Date().toISOString()}`,
  `数据：${dataset.dataVersion}`,
  '',
  `已存核验：${rows.filter((row) => row.storedStatus === 'verified').length}/${rows.length}；待复核：${rows.filter((row) => row.storedStatus === 'unverified').length}；本次可访问：${rows.filter((row) => row.reachable).length}`,
  '',
  '| 地点 | 现存状态 | HTTP | 可访问 | 建议 |',
  '|---|---|---:|---|---|',
  ...rows.map((row) => `| ${row.nameZh} (${row.poiId}) | ${row.storedStatus} | ${row.httpStatus ?? 'ERR'} | ${row.reachable ? '是' : '否'} | ${row.candidate === 'yes' ? '人工复核后可标记' : row.reachable ? '保持' : '检查链接/反爬'} |`),
  '',
  '> 可访问只说明链接当前能打开；票价、营业时间、无障碍和实时交通仍需出发前逐项核对。',
];
writeFileSync(`${base}.md`, lines.join('\n'));
console.log(`source audit: ${base}.md`);

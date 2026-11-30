/**
 * 报表 B：云端解析路径（BFF）30 题评测。
 *
 * 跑的是线上同一条 Parse API：页面 → BFF → 模型 → schema/evidence/语义校验，
 * 失败回退规则。与 `baseline.eval.ts`（纯规则）和 `three-mode.eval.ts`（Ollama）
 * 不是同一口径，报告里会分别写清楚。
 *
 * 运行：
 *   cd site
 *   BFF_PARSE_URL=http://localhost:8787/v1/trip-requests/parse npm run eval:cloud
 *
 * 需要先在另一个终端跑 `npm run bff:dev`，并让 BFF 带上可用的 provider key；
 * 没有 BFF 时本文件 skip，不会让 `npm test` 变红。
 *
 * 口径：
 * - “接受”指 NLU 结果通过 schema + evidence + 语义校验，acceptedMode=llm。
 * - “回退”指任意校验失败后走规则解析，fallbackReasonCode 记录原因。
 * - 接受不等于行程正确；这里同时跑一次确定性规划器的硬检查，作为第二道参考。
 */
import { execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { afterAll, describe, it } from 'vitest';

import { interpretTripRequestViaBff } from '@/app/lib/bff-parse-client';
import { planTrip } from '@/app/lib/planner';

import taskSet from './tasks.v1.json';

interface Task {
  id: string;
  kind: string;
  support: 'supported' | 'partial' | 'unsupported';
  featureTag: string;
  text: string;
}

interface Row {
  id: string;
  support: Task['support'];
  status: 'complete' | 'failed' | 'aborted';
  acceptedMode: string;
  fallbackReason: string;
  days: number | null;
  interests: string;
  planOk: boolean | null;
  hardFails: number | null;
  elapsedMs: number;
}

const ENDPOINT = process.env.BFF_PARSE_URL;
const DEADLINE_MS = Number(process.env.BFF_DEADLINE_MS ?? 8_000);
const TASKS = (taskSet as { tasks: Task[] }).tasks;
const RUN = ENDPOINT ? it : it.skip;
const rows: Row[] = [];

function gitCommit(): string {
  try {
    return execSync('git rev-parse --short HEAD', {
      cwd: fileURLToPath(new URL('../..', import.meta.url)),
    })
      .toString()
      .trim();
  } catch {
    return 'unknown';
  }
}

RUN(
  `云端解析 ${TASKS.length} 题（BFF）`,
  async () => {
    const started = Date.now();
    for (const task of TASKS) {
      const taskStart = Date.now();
      const outcome = await interpretTripRequestViaBff({
        endpoint: ENDPOINT!,
        rawText: task.text,
        sourceFingerprint: `cloud-eval-${task.id}`,
        deadlineMs: DEADLINE_MS,
      });
      const elapsedMs = Date.now() - taskStart;
      if (outcome.status !== 'complete') {
        rows.push({
          id: task.id,
          support: task.support,
          status: outcome.status,
          acceptedMode: '—',
          fallbackReason: '—',
          days: null,
          interests: '—',
          planOk: null,
          hardFails: null,
          elapsedMs,
        });
        continue;
      }
      const plan = planTrip(outcome.request);
      const hardFails = plan.ok
        ? plan.result.checks.filter(
            (check) => check.hard && check.status === 'fail',
          ).length
        : null;
      rows.push({
        id: task.id,
        support: task.support,
        status: 'complete',
        acceptedMode: outcome.diagnostics.acceptedMode,
        fallbackReason: outcome.diagnostics.fallbackReasonCode ?? '—',
        days: outcome.request.days,
        interests: outcome.request.interests.join(','),
        planOk: plan.ok,
        hardFails,
        elapsedMs,
      });
    }
    writeReport(Date.now() - started);
  },
  0,
);

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
}

function writeReport(totalMs: number): void {
  const dir = fileURLToPath(new URL('./reports', import.meta.url));
  mkdirSync(dir, { recursive: true });
  const total = rows.length;
  const accepted = rows.filter((row) => row.acceptedMode === 'llm').length;
  const fallback = rows.filter(
    (row) => row.acceptedMode === 'rules' && row.fallbackReason !== '—',
  ).length;
  const failed = rows.filter((row) => row.status !== 'complete').length;
  const reasons = new Map<string, number>();
  for (const row of rows) {
    if (row.fallbackReason !== '—')
      reasons.set(row.fallbackReason, (reasons.get(row.fallbackReason) ?? 0) + 1);
  }
  const latencies = rows.map((row) => row.elapsedMs);
  const lines = [
    '# 云端解析评测（BFF 路径）',
    '',
    `- 时间：${new Date().toISOString()}`,
    `- 提交：${gitCommit()}`,
    `- 端点：${ENDPOINT}`,
    `- 任务集：${(taskSet as { taskSetVersion?: string }).taskSetVersion ?? 'v1'}（${total} 题）`,
    `- 期限：${DEADLINE_MS} ms`,
    '',
    '## 汇总',
    '',
    `- 接受（acceptedMode=llm）：${accepted}/${total}`,
    `- 回退（acceptedMode=rules + fallbackReasonCode）：${fallback}/${total}`,
    `- 未完成（failed/aborted）：${failed}/${total}`,
    `- 解析后规划硬检查全过：${rows.filter((row) => row.planOk && row.hardFails === 0).length}/${total}`,
    `- 延迟：总 ${(totalMs / 1000).toFixed(1)} s，平均 ${(latencies.reduce((sum, value) => sum + value, 0) / Math.max(1, total)).toFixed(0)} ms，P95 ${percentile(latencies, 0.95)} ms`,
    '',
    '### 回退原因',
    '',
    ...[...reasons.entries()].map(([reason, count]) => `- \`${reason}\`：${count}`),
    ...(reasons.size === 0 ? ['- 无'] : []),
    '',
    '| 题号 | 支持档 | 状态 | acceptedMode | fallback | 天数 | 兴趣 | 规划 | 硬检查失败 | 耗时(ms) |',
    '|---|---|---|---|---|---|---|---|---|---|',
    ...rows.map(
      (row) =>
        `| ${row.id} | ${row.support} | ${row.status} | ${row.acceptedMode} | ${row.fallbackReason} | ${row.days ?? '—'} | ${row.interests} | ${row.planOk === null ? '—' : row.planOk ? 'ok' : 'fail'} | ${row.hardFails ?? '—'} | ${row.elapsedMs} |`,
    ),
    '',
    '## 口径说明',
    '',
    '- 这张表只回答“云端解析接受率 / 回退率 / 延迟”，不回答“行程质量”。',
    '- 第二道参考是确定性规划器的硬检查；它通过不代表五维人工评分通过。',
    '- 与 `baseline-rules-2026-11-21.md`（纯规则）和 `three-mode.eval.ts`（Ollama）不是同一套任务口径，引用时分开写。',
    '',
  ];
  const file = `${dir}/cloud-parse-${new Date().toISOString().slice(0, 10)}.md`;
  writeFileSync(file, lines.join('\n'));
  console.log(`\n云端解析报告：${file}`);
  console.log(
    `接受 ${accepted}/${total}，回退 ${fallback}/${total}，未完成 ${failed}/${total}`,
  );
}

afterAll(() => {
  if (rows.length > 0) {
    const accepted = rows.filter((row) => row.acceptedMode === 'llm').length;
    console.log(`[cloud-parse] 接受 ${accepted}/${rows.length}`);
  }
});

describe('cloud parse report', () => {
  it('is report-only and never asserts a quality bar', () => {
    // 本文件是报表，不是回归门禁；真实断言在单元测试里。
  });
});

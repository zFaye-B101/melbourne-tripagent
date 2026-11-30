/**
 * P0 重复性验收：同一组条件跑两次，规则/混合的行程必须一致。
 *
 * 运行：
 *   cd site
 *   EVAL_MODES=rules npm run eval:repeat
 *   OLLAMA_MODEL=qwen3:8b EVAL_MODES=rules,hybrid npm run eval:repeat
 *
 * 只比较最终 itinerary（天、stop、起止分钟）和阻断类型；不把模型耗时算进“一致”。
 */
import { execSync } from 'node:child_process';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { afterAll, beforeAll, it } from 'vitest';

import { assessRulesTier } from '@/app/lib/interpretation-tier';
import { interpretTripRequest } from '@/app/lib/nlu-orchestrator';
import {
  PLANNER_VERSION,
  POI_DATASET,
  parseTripRequest,
  planTrip,
  type PlanOutcome,
} from '@/app/lib/planner';

import { modelCallRecord, type EvalMode, type ModelCallRecord } from './model-call-log';
import { createOllamaDraftAdapter } from './ollama-draft-adapter';
import { PROMPT_VERSION } from '../bff/provider-shared';
import taskSet from './tasks.v1.json';

const BASE_URL = process.env.OLLAMA_URL ?? 'http://127.0.0.1:11434';
const MODEL = process.env.OLLAMA_MODEL ?? 'qwen3:8b';
const NUM_CTX = Number(process.env.OLLAMA_NUM_CTX ?? 16_384);
const DEADLINE_MS = Number(process.env.OLLAMA_DEADLINE_MS ?? 120_000);
const MODES = (process.env.EVAL_MODES ?? 'rules,hybrid')
  .split(',')
  .map((item) => item.trim())
  .filter((item): item is EvalMode => item === 'rules' || item === 'hybrid');
const ONLY = (process.env.EVAL_TASKS ?? '')
  .split(',')
  .map((item) => item.trim())
  .filter(Boolean);
const SKIP = new Set(['29']);
const SCRIPTED_FALLBACK = process.env.EVAL_ADAPTER === 'fallback';

interface Task {
  id: string;
  support: 'supported' | 'partial' | 'unsupported';
  text: string;
  editedText?: string;
}

interface RunRecord {
  taskId: string;
  mode: 'rules' | 'hybrid';
  equal: boolean;
  first: string;
  second: string;
  fellBack: boolean;
  calls: number;
}

const outDir = fileURLToPath(new URL('./reports/', import.meta.url));
const stamp = new Date().toISOString().slice(0, 10);
const safeModel = MODEL.replace(/[^a-z0-9.]+/gi, '-');
const REPORT_SUFFIX = process.env.EVAL_REPORT_SUFFIX ?? '';
const base = `${outDir}repeatability-${safeModel}-${stamp}${REPORT_SUFFIX}`;
const tasks = (taskSet.tasks as Task[]).filter(
  (task) => !SKIP.has(task.id) && (ONLY.length === 0 || ONLY.includes(task.id)),
);
const records: RunRecord[] = [];
const callLog: ModelCallRecord[] = [];
let modelAvailable = false;

function logCall(record: ModelCallRecord) {
  callLog.push(record);
  appendFileSync(base + '.jsonl', JSON.stringify(record) + '\n');
}

function inputFor(task: Task): string {
  return task.id === '22' ? (task.editedText as string) : task.text;
}

function canonical(outcome: PlanOutcome): string {
  if (!outcome.ok) {
    return JSON.stringify({ ok: false, kind: outcome.kind, message: outcome.message });
  }
  return JSON.stringify({
    ok: true,
    days: outcome.result.days.map((day) => ({
      day: day.day,
      stops: day.stops.map((stop) => [
        stop.poiId,
        stop.startMinutes,
        stop.endMinutes,
      ]),
    })),
  });
}

async function hybridPlan(text: string, taskId: string) {
  const rules = parseTripRequest(text);
  const tier = assessRulesTier(rules);
  if (tier.verdict === 'rules' || (!modelAvailable && !SCRIPTED_FALLBACK)) {
    return { outcome: planTrip(rules), calls: 0, fellBack: false };
  }
  const state: { call: import('./ollama-draft-adapter').OllamaCallRecord | null } = {
    call: null,
  };
  const adapter = SCRIPTED_FALLBACK
    ? {
        async extractDraft() {
          return { ok: false as const, code: 'provider_unavailable' as const };
        },
      }
    : createOllamaDraftAdapter({
        baseUrl: BASE_URL,
        model: MODEL,
        think: false,
        numCtx: NUM_CTX,
        onCall: (call) => {
          state.call = call;
        },
      });
  const interpreted = await interpretTripRequest({
    rawText: text,
    sourceFingerprint: `repeat-${taskId}`,
    adapter,
    deadlineMs: DEADLINE_MS,
  });
  const accepted =
    interpreted.status === 'complete' &&
    interpreted.diagnostics.acceptedMode === 'llm';
  const request = interpreted.status === 'complete' ? interpreted.request : rules;
  const call = state.call;
  logCall(
    modelCallRecord({
      caseId: taskId,
      mode: 'hybrid',
      status: call?.ok ? 'called' : 'failed',
      model: MODEL,
      promptVersion: PROMPT_VERSION,
      latencyMs: call?.wallMs ?? null,
      fellBack: !accepted,
      reason: accepted ? null : interpreted.status === 'complete'
        ? interpreted.diagnostics.fallbackReasonCode
        : 'interpretation_failed',
      httpStatus: call?.httpStatus ?? null,
      promptTokens: call?.promptTokens ?? null,
      outputTokens: call?.outputTokens ?? null,
      accepted,
    }),
  );
  return {
    outcome: planTrip(request),
    calls: call ? 1 : 0,
    fellBack: !accepted,
  };
}

function git(args: string): string | null {
  try {
    return execSync(`git ${args}`, { encoding: 'utf8' }).trim();
  } catch {
    return null;
  }
}

beforeAll(async () => {
  mkdirSync(outDir, { recursive: true });
  writeFileSync(`${base}.jsonl`, '');
  try {
    const response = await fetch(`${BASE_URL}/api/tags`);
    if (!response.ok) return;
    const body = (await response.json()) as { models?: Array<{ name?: string }> };
    modelAvailable = (body.models ?? []).some((item) => item.name === MODEL);
  } catch {
    modelAvailable = false;
  }
});

for (const task of tasks) {
  it(`task ${task.id}`, async () => {
    const text = inputFor(task);
    if (MODES.includes('rules')) {
      const first = planTrip(parseTripRequest(text));
      const second = planTrip(parseTripRequest(text));
      records.push({
        taskId: task.id,
        mode: 'rules',
        equal: canonical(first) === canonical(second),
        first: canonical(first),
        second: canonical(second),
        calls: 0,
        fellBack: false,
      });
    }
    if (MODES.includes('hybrid')) {
      const first = await hybridPlan(text, task.id);
      const second = await hybridPlan(text, task.id);
      records.push({
        taskId: task.id,
        mode: 'hybrid',
        equal: canonical(first.outcome) === canonical(second.outcome),
        first: canonical(first.outcome),
        second: canonical(second.outcome),
        calls: first.calls + second.calls,
        fellBack: first.fellBack || second.fellBack,
      });
    }
  });
}

function listForMode(mode: 'rules' | 'hybrid') {
  return records.filter((record) => record.mode === mode);
}

afterAll(() => {
  const summary = (['rules', 'hybrid'] as const).filter((mode) => MODES.includes(mode)).map((mode) => {
    const list = listForMode(mode);
    return {
      mode,
      tasks: list.length,
      equal: list.filter((record) => record.equal).length,
      mismatches: list.filter((record) => !record.equal).map((record) => record.taskId),
      calls: list.reduce((sum, record) => sum + record.calls, 0),
      evaluated: list.length,
    };
  });
  const report = {
    generatedAt: new Date().toISOString(),
    model: MODEL,
    modelAvailable,
    adapter: SCRIPTED_FALLBACK ? 'scripted_fallback' : 'ollama',
    modes: MODES,
    tasks: tasks.length,
    gitCommit: git('rev-parse --short HEAD'),
    plannerVersion: PLANNER_VERSION,
    poiDataVersion: POI_DATASET.dataVersion,
    summary,
    records,
  };
  writeFileSync(`${base}.json`, JSON.stringify(report, null, 2) + '\n');
  const lines = [
    '# 重复性验收（同条件跑两次）',
    '',
    `生成：${report.generatedAt}`,
    `模型：${MODEL}（${modelAvailable ? '可用' : '不可用'}）${SCRIPTED_FALLBACK ? ' · adapter=scripted_fallback' : ''}`,
    '',
    '| 模式 | 题数 | 完全一致 | 不一致 | 调用 |',
    '|---|---:|---:|---|---:|',
    ...summary.map(
      (row) =>
        `| ${row.mode} | ${row.tasks} | ${row.equal}/${row.tasks} | ${row.mismatches.join(', ') || '无'} | ${row.calls} |`,
    ),
    '',
  ];
  writeFileSync(`${base}.md`, lines.join('\n'));
  console.log(`repeatability report: ${base}.md`);
});

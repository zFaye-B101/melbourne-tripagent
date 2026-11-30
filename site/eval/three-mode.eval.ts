/**
 * P0：规则 / 混合 / 纯模型三方评测。
 *
 * 运行：
 *   cd site
 *   EVAL_MODES=rules npm run eval:modes
 *   OLLAMA_MODEL=qwen3:8b EVAL_MODES=rules,hybrid,pure-model npm run eval:modes
 *
 * 口径：
 * - 三种模式使用同一份 tasks.v1.json、同一份 POI 数据集、同一套“核心硬检查”：
 *   天数、POI ID 合法、跨天不重复、时间不重叠/不越界、必去/避开。
 * - 混合模式：规则先跑；门槛判断要模型时才调模型；模型失败回退规则。
 * - 纯模型：模型只输出 poiId + 起止分钟，仍由本文件校验；不进入产品主路径。
 * - 第 29 题是超时故障注入，不属于三方能力对比，标记 skipped。
 * - 本报告是硬约束 smoke 对比，不等同于 docs/43 的五维人工评分。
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
  POIS,
  parseTripRequest,
  planTrip,
  type ParsedTripRequest,
  type PlanOutcome,
} from '@/app/lib/planner';

import {
  modelCallRecord,
  type EvalMode,
  type ModelCallRecord,
} from './model-call-log';
import { PROMPT_VERSION } from '../bff/provider-shared';
import { createOllamaDraftAdapter, type OllamaCallRecord } from './ollama-draft-adapter';
import {
  PURE_PLAN_PROMPT_VERSION,
  runOllamaPurePlan,
  type PurePlanDay,
} from './ollama-plan-adapter';
import extensionTaskSet from './tasks.extension.v1.json';
import taskSet from './tasks.v1.json';

const BASE_URL = process.env.OLLAMA_URL ?? 'http://127.0.0.1:11434';
const MODEL = process.env.OLLAMA_MODEL ?? 'qwen3:8b';
const NUM_CTX = Number(process.env.OLLAMA_NUM_CTX ?? 16_384);
const DEADLINE_MS = Number(process.env.OLLAMA_DEADLINE_MS ?? 120_000);
const MODES = (process.env.EVAL_MODES ?? 'rules,hybrid,pure-model')
  .split(',')
  .map((item) => item.trim())
  .filter((item): item is EvalMode =>
    item === 'rules' || item === 'hybrid' || item === 'pure-model',
  );
const ONLY = (process.env.EVAL_TASKS ?? '')
  .split(',')
  .map((item) => item.trim())
  .filter(Boolean);
const SKIP = new Set(['29']);
const TASKSET = process.env.EVAL_TASKSET === 'extension' ? 'extension' : 'v1';
const ACTIVE_TASK_SET = TASKSET === 'extension' ? extensionTaskSet : taskSet;

interface Task {
  id: string;
  kind: string;
  support: 'supported' | 'partial' | 'unsupported';
  featureTag: string;
  text: string;
  editedText?: string;
  expect?: { blocked?: boolean };
}

interface CoreCheck {
  ok: boolean;
  detail: string;
}

interface ModeRecord {
  taskId: string;
  mode: EvalMode;
  support: Task['support'];
  skipped: boolean;
  reason: string | null;
  coreOk: boolean | null;
  plannerHardFailures: number | null;
  calls: number;
  fellBack: boolean;
  elapsedMs: number;
  detail: string;
}

const outDir = fileURLToPath(new URL('./reports/', import.meta.url));
const stamp = new Date().toISOString().slice(0, 10);
const safeModel = MODEL.replace(/[^a-z0-9.]+/gi, '-');
const REPORT_SUFFIX = process.env.EVAL_REPORT_SUFFIX ?? '';
const base = `${outDir}three-mode-${safeModel}-${stamp}${REPORT_SUFFIX}`;
const records: ModeRecord[] = [];
const callLog: ModelCallRecord[] = [];

function logCall(record: ModelCallRecord) {
  callLog.push(record);
  appendFileSync(base + '.jsonl', JSON.stringify(record) + '\n');
}
const taskResults: Task[] = (ACTIVE_TASK_SET.tasks as Task[]).filter(
  (task) => !SKIP.has(task.id) && (ONLY.length === 0 || ONLY.includes(task.id)),
);
let modelAvailable = false;

function git(args: string): string | null {
  try {
    return execSync(`git ${args}`, { encoding: 'utf8' }).trim();
  } catch {
    return null;
  }
}

function inputFor(task: Task): string {
  return task.id === '22' ? (task.editedText as string) : task.text;
}

function expectedBlocked(task: Task): boolean {
  if (task.expect?.blocked !== undefined) return task.expect.blocked;
  return ['23', '25', '26', '27', '28', '30'].includes(task.id);
}


/** 三种模式共用的核心硬检查。 */
function coreCheck(
  request: ParsedTripRequest,
  days: Array<{
    day: number;
    stops: Array<{ poiId: string; startMinutes: number; endMinutes: number }>;
  }>,
): CoreCheck {
  const known = new Set(POIS.map((poi) => poi.id));
  const errors: string[] = [];
  if (!Array.isArray(days)) {
    return { ok: false, detail: 'days is not an array' };
  }
  if (days.some((day) => !day || !Array.isArray(day.stops))) {
    return { ok: false, detail: 'day.stops is not an array' };
  }
  if (days.length !== (request.days ?? days.length)) {
    errors.push(`天数 ${days.length} != ${request.days ?? '未指定'}`);
  }
  const allIds: string[] = [];
  for (const [index, day] of days.entries()) {
    if (day.day !== index + 1) errors.push(`天序号 ${day.day}`);
    if (day.stops.length < 2 || day.stops.length > 4)
      errors.push(`第 ${day.day} 天地点数 ${day.stops.length}`);
    const sorted = [...day.stops].sort((a, b) => a.startMinutes - b.startMinutes);
    for (const [stopIndex, stop] of sorted.entries()) {
      if (!known.has(stop.poiId)) errors.push(`未知 POI ${stop.poiId}`);
      allIds.push(stop.poiId);
      if (
        !Number.isInteger(stop.startMinutes) ||
        !Number.isInteger(stop.endMinutes) ||
        stop.startMinutes < request.dailyWindow.startMinutes ||
        stop.endMinutes > request.dailyWindow.endMinutes ||
        stop.endMinutes <= stop.startMinutes
      ) {
        errors.push(`第 ${day.day} 天时间 ${stop.startMinutes}-${stop.endMinutes}`);
      }
      if (
        stopIndex > 0 &&
        sorted[stopIndex - 1].endMinutes > stop.startMinutes
      ) {
        errors.push(`第 ${day.day} 天时间重叠`);
      }
    }
  }
  const unique = new Set(allIds);
  if (unique.size !== allIds.length) errors.push('跨天重复地点');
  const missing = request.mustIncludePoiIds.filter((id) => !unique.has(id));
  if (missing.length > 0) errors.push(`缺必去 ${missing.join(',')}`);
  const leaked = request.excludePoiIds.filter((id) => unique.has(id));
  if (leaked.length > 0) errors.push(`未避开 ${leaked.join(',')}`);
  return {
    ok: errors.length === 0,
    detail: errors.length === 0 ? 'core checks passed' : errors.slice(0, 6).join('; '),
  };
}

function plannerDays(outcome: PlanOutcome) {
  if (!outcome.ok) return [];
  return outcome.result.days.map((day) => ({
    day: day.day,
    stops: day.stops.map((stop) => ({
      poiId: stop.poiId,
      startMinutes: stop.startMinutes,
      endMinutes: stop.endMinutes,
    })),
  }));
}

function record(
  task: Task,
  mode: EvalMode,
  result: Omit<ModeRecord, 'taskId' | 'mode' | 'support'>,
) {
  records.push({
    taskId: task.id,
    mode,
    support: task.support,
    ...result,
  });
}

async function runRules(task: Task): Promise<void> {
  const started = Date.now();
  const request = parseTripRequest(inputFor(task));
  const outcome = planTrip(request);
  const days = plannerDays(outcome);
  const core = outcome.ok ? coreCheck(request, days) : null;
  const blocked = expectedBlocked(task);
  const ok = blocked ? !outcome.ok : Boolean(core?.ok);
  record(task, 'rules', {
    skipped: false,
    reason: blocked && outcome.ok ? 'expected block but plan generated' : null,
    coreOk: ok,
    plannerHardFailures: outcome.ok ? outcome.result.summary.hardFailures : null,
    calls: 0,
    fellBack: false,
    elapsedMs: Date.now() - started,
    detail: blocked
      ? outcome.ok
        ? 'expected blocked'
        : `blocked: ${outcome.message}`
      : core?.detail ?? (outcome.ok ? '' : `plan failed: ${outcome.message}`),
  });
}

async function runHybrid(task: Task): Promise<void> {
  const started = Date.now();
  const request = parseTripRequest(inputFor(task));
  const tier = assessRulesTier(request);
  if (!modelAvailable) {
    record(task, 'hybrid', skip(`model_unavailable (${MODEL})`, started));
    return;
  }
  if (task.id === '29') {
    record(task, 'hybrid', skip('timeout_fixture_not_applicable', started));
    return;
  }
  if (tier.verdict === 'rules') {
    const outcome = planTrip(request);
    const days = plannerDays(outcome);
    const core = outcome.ok ? coreCheck(request, days) : null;
    const blocked = expectedBlocked(task);
    const ok = blocked ? !outcome.ok : Boolean(core?.ok);
    logCall(
      modelCallRecord({
        caseId: task.id,
        mode: 'hybrid',
        status: 'skipped',
        model: null,
        promptVersion: null,
        latencyMs: 0,
        fellBack: false,
        reason: 'gate_rules',
        httpStatus: null,
        promptTokens: null,
        outputTokens: null,
        accepted: false,
      }),
    );
    record(task, 'hybrid', {
      skipped: false,
      reason: null,
      coreOk: ok,
      plannerHardFailures: outcome.ok ? outcome.result.summary.hardFailures : null,
      calls: 0,
      fellBack: false,
      elapsedMs: Date.now() - started,
      detail: blocked
        ? outcome.ok
          ? 'expected blocked'
          : `blocked: ${outcome.message}`
        : core?.detail ?? (outcome.ok ? '' : `plan failed: ${outcome.message}`),
    });
    return;
  }

  const callState: { value: OllamaCallRecord | null } = { value: null };
  const adapter = createOllamaDraftAdapter({
    baseUrl: BASE_URL,
    model: MODEL,
    think: false,
    numCtx: NUM_CTX,
    onCall: (next) => {
      callState.value = next;
    },
  });
  const outcome = await interpretTripRequest({
    rawText: inputFor(task),
    sourceFingerprint: `three-mode-${task.id}`,
    adapter,
    deadlineMs: DEADLINE_MS,
  });
  const accepted =
    outcome.status === 'complete' && outcome.diagnostics.acceptedMode === 'llm';
  const usedRequest =
    outcome.status === 'complete' ? outcome.request : request;
  const plan = planTrip(usedRequest);
  const days = plannerDays(plan);
  const core = plan.ok ? coreCheck(usedRequest, days) : null;
  const blocked = expectedBlocked(task);
  const ok = blocked ? !plan.ok : Boolean(core?.ok);
  const callRecord: OllamaCallRecord | null = callState.value;
  if (callRecord) {
    logCall(
      modelCallRecord({
        caseId: task.id,
        mode: 'hybrid',
        status: callRecord.ok ? 'called' : 'failed',
        model: MODEL,
        promptVersion: PROMPT_VERSION,
        latencyMs: callRecord.wallMs,
        fellBack: !accepted,
        reason:
          outcome.status === 'complete'
            ? outcome.diagnostics.fallbackReasonCode
            : outcome.status === 'failed'
              ? outcome.message
              : callRecord.error,
        httpStatus: callRecord.httpStatus,
        promptTokens: callRecord.promptTokens,
        outputTokens: callRecord.outputTokens,
        accepted,
      }),
    );
  }
  record(task, 'hybrid', {
    skipped: false,
    reason: accepted ? null : (outcome.status === 'complete' ? outcome.diagnostics.fallbackReasonCode : 'interpretation_failed'),
    coreOk: ok,
    plannerHardFailures: plan.ok ? plan.result.summary.hardFailures : null,
    calls: callRecord ? 1 : 0,
    fellBack: !accepted,
    elapsedMs: Date.now() - started,
    detail: blocked
      ? plan.ok
        ? 'expected blocked'
        : `blocked: ${plan.message}`
      : core?.detail ?? `plan failed: ${plan.ok ? '' : plan.message}`,
  });
}

function skip(reason: string, started: number) {
  return {
    skipped: true,
    reason,
    coreOk: null,
    plannerHardFailures: null,
    calls: 0,
    fellBack: false,
    elapsedMs: Date.now() - started,
    detail: reason,
  };
}

async function runPureModel(task: Task): Promise<void> {
  const started = Date.now();
  if (!modelAvailable) {
    record(task, 'pure-model', skip(`model_unavailable (${MODEL})`, started));
    return;
  }
  if (task.id === '29') {
    record(task, 'pure-model', skip('timeout_fixture_not_applicable', started));
    return;
  }
  if (expectedBlocked(task)) {
    record(task, 'pure-model', skip('expected_blocked_task_not_comparable', started));
    return;
  }
  const parsed = parseTripRequest(inputFor(task));
  const callState: { value: ModelCallRecord | null } = { value: null };
  const outcome = await runOllamaPurePlan(inputFor(task), parsed.days, {
    baseUrl: BASE_URL,
    model: MODEL,
    numCtx: NUM_CTX,
    deadlineMs: DEADLINE_MS,
    startMinutes: parsed.dailyWindow.startMinutes,
    endMinutes: parsed.dailyWindow.endMinutes,
    onCall: (next) => {
      callState.value = next;
    },
  });
  const days: PurePlanDay[] = outcome.ok && outcome.days ? outcome.days : [];
  const core = outcome.ok ? coreCheck(parsed, days) : { ok: false, detail: outcome.reason ?? 'model_failed' };
  if (callState.value) {
    logCall(
      modelCallRecord({
        ...(callState.value as ModelCallRecord),
        caseId: task.id,
        mode: 'pure-model',
        fellBack: !core.ok,
        reason: core.ok ? callState.value?.reason ?? null : core.detail,
        accepted: core.ok,
      }),
    );
  }
  record(task, 'pure-model', {
    skipped: false,
    reason: core.ok ? null : outcome.reason ?? 'validation_failed',
    coreOk: core.ok,
    plannerHardFailures: null,
    calls: callState.value ? 1 : 0,
    fellBack: !core.ok,
    elapsedMs: Date.now() - started,
    detail: core.detail,
  });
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

for (const task of taskResults) {
  it(`task ${task.id}`, async () => {
    if (MODES.includes('rules')) await runRules(task);
    if (MODES.includes('hybrid')) await runHybrid(task);
    if (MODES.includes('pure-model')) await runPureModel(task);
  });
}

function percentile(values: number[], p: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p))];
}

function summary() {
  return MODES.map((mode) => {
    const list = records.filter((item) => item.mode === mode);
    const done = list.filter((item) => !item.skipped);
    const supported = done.filter((item) => item.support === 'supported');
    const latencies = done.map((item) => item.elapsedMs);
    return {
      mode,
      tasks: list.length,
      skipped: list.filter((item) => item.skipped).length,
      done: done.length,
      corePass: done.filter((item) => item.coreOk).length,
      supportedTasks: supported.length,
      supportedPass: supported.filter((item) => item.coreOk).length,
      calls: done.reduce((sum, item) => sum + item.calls, 0),
      fellBack: done.filter((item) => item.fellBack).length,
      p50Ms: percentile(latencies, 0.5),
      p90Ms: percentile(latencies, 0.9),
    };
  });
}

afterAll(() => {
  const summaryRows = summary();
  const report = {
    generatedAt: new Date().toISOString(),
    model: MODEL,
    modelAvailable,
    modes: MODES,
    tasks: taskResults.length,
    taskSet: TASKSET,
    gitCommit: git('rev-parse --short HEAD'),
    plannerVersion: PLANNER_VERSION,
    poiDataVersion: POI_DATASET.dataVersion,
    purePlanPromptVersion: PURE_PLAN_PROMPT_VERSION,
    summary: summaryRows,
    records,
  };
  writeFileSync(`${base}.json`, `${JSON.stringify(report, null, 2)}\n`);
  const lines = [
    '# 三方评测（规则 / 混合 / 纯模型）',
    '',
    `生成时间：${report.generatedAt}`,
    `模型：${MODEL}（${modelAvailable ? '可用' : '不可用'}）`,
    `POI：${report.poiDataVersion} · 规划器：${report.plannerVersion}`,
    '',
    '> 这是核心硬约束 smoke 对比，不是 docs/43 的五维人工评分；纯模型只输出受限 POI ID + 时间，再走同一套核心校验。',
    '',
    '| 模式 | 题数 | 完成 | 跳过 | 核心硬检查通过 | 支持题通过 | 模型调用 | 回退 | P50 | P90 |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
    ...summaryRows.map(
      (row) =>
        `| ${row.mode} | ${row.tasks} | ${row.done} | ${row.skipped} | ${row.corePass}/${row.done} | ${row.supportedPass}/${row.supportedTasks} | ${row.calls} | ${row.fellBack} | ${row.p50Ms ?? '-'} ms | ${row.p90Ms ?? '-'} ms |`,
    ),
    '',
    '## 逐题',
    '',
    '| 题号 | 类型 | 模式 | 结果 | 调用 | 回退 | 说明 |',
    '|---|---|---|---|---:|---:|---|',
    ...records.map(
      (row) =>
        `| ${row.taskId} | ${row.support} | ${row.mode} | ${row.skipped ? '跳过' : row.coreOk ? '通过' : '失败'} | ${row.calls} | ${row.fellBack ? '是' : '否'} | ${String(row.reason ?? row.detail).replaceAll('|', '/')} |`,
    ),
    '',
  ];
  writeFileSync(`${base}.md`, lines.join('\n'));
  console.log(`three-mode report: ${base}.md`);
});

/**
 * 纯模型规划适配器：只用于三方评测，不进入产品主路径。
 *
 * 模型只允许输出 `poiId + startMinutes + endMinutes`，不能输出名称、价格、营业时间或新地点。
 * 结果仍由评测端用同一份 POI 数据集和硬约束校验；校验不过就是失败，不修补成“看起来能走”。
 */
import { POI_DATASET } from '@/app/lib/planner';

import type { ModelCallRecord } from './model-call-log';

export const PURE_PLAN_PROMPT_VERSION = 'eval-pure-plan-v1';

export interface PurePlanDay {
  day: number;
  stops: Array<{ poiId: string; startMinutes: number; endMinutes: number }>;
}

export interface PurePlanDraft {
  days: PurePlanDay[];
}

export interface OllamaPlanOptions {
  baseUrl: string;
  model: string;
  numCtx: number;
  deadlineMs: number;
  startMinutes: number;
  endMinutes: number;
  onCall?: (record: ModelCallRecord) => void;
}

interface PlanCallResult {
  ok: boolean;
  days: PurePlanDay[] | null;
  reason: string | null;
  latencyMs: number;
  httpStatus: number | null;
  promptTokens: number | null;
  outputTokens: number | null;
}

const PLAN_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['days'],
  properties: {
    days: {
      type: 'array',
      minItems: 1,
      maxItems: 3,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['day', 'stops'],
        properties: {
          day: { type: 'integer', minimum: 1, maximum: 3 },
          stops: {
            type: 'array',
            minItems: 2,
            maxItems: 4,
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['poiId', 'startMinutes', 'endMinutes'],
              properties: {
                poiId: { type: 'string' },
                startMinutes: { type: 'integer', minimum: 480, maximum: 1050 },
                endMinutes: { type: 'integer', minimum: 480, maximum: 1050 },
              },
            },
          },
        },
      },
    },
  },
} as const;

function poiLines(): string {
  return POI_DATASET.pois
    .map(
      (poi) =>
        `- ${poi.id} | ${poi.nameZh} / ${poi.nameEn} | ${poi.area} | ${poi.suggestedMinutes} 分钟`,
    )
    .join('\n');
}

function prompt(
  rawText: string,
  days: number | null,
  startMinutes: number,
  endMinutes: number,
): string {
  return `你是墨尔本 1–3 天行程规划器。只输出 JSON，不要解释。

规则：
- 只能使用下面列表中的 poiId，不能发明地点、餐厅或活动。
- 每天 2–4 个地点；所有天不重复使用同一个 poiId。
- 时间用从 00:00 起算的分钟数；第一站不能早于 ${startMinutes}，最后一站不能晚于 ${endMinutes}。
- 同一天时间不能重叠；按先后顺序排列。
- 用户说几天就排几天；没说就按 1–3 天判断。
- 不要输出价格、开放时间、交通时间或来源；这些由程序另行核对。
${days ? `- 用户要求 ${days} 天。` : ''}

地点列表：
${poiLines()}

用户输入：
${rawText}

输出格式：
{"days":[{"day":1,"stops":[{"poiId":"...","startMinutes":570,"endMinutes":660}]}]}`;
}

export async function runOllamaPurePlan(
  rawText: string,
  days: number | null,
  options: OllamaPlanOptions,
): Promise<PlanCallResult> {
  const started = Date.now();
  const record = (partial: Partial<ModelCallRecord>): ModelCallRecord => ({
    caseId: '',
    mode: 'pure-model',
    status: 'failed',
    model: options.model,
    promptVersion: PURE_PLAN_PROMPT_VERSION,
    latencyMs: Date.now() - started,
    fellBack: false,
    reason: null,
    httpStatus: null,
    promptTokens: null,
    outputTokens: null,
    accepted: null,
    ...partial,
  });

  const finish = (partial: Partial<ModelCallRecord>) => {
    options.onCall?.(record(partial));
  };

  try {
    const response = await fetch(`${options.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      signal: AbortSignal.timeout(options.deadlineMs),
      body: JSON.stringify({
        model: options.model,
        stream: false,
        think: false,
        format: PLAN_SCHEMA,
        options: { temperature: 0, num_ctx: options.numCtx },
        messages: [
          { role: 'system', content: '只输出符合给定 JSON Schema 的 JSON。' },
          { role: 'user', content: prompt(rawText, days, options.startMinutes, options.endMinutes) },
        ],
      }),
    });
    const httpStatus = response.status;
    if (!response.ok) {
      finish({ status: 'failed', httpStatus, reason: `HTTP ${httpStatus}` });
      return { ok: false, days: null, reason: `HTTP ${httpStatus}`, latencyMs: Date.now() - started, httpStatus, promptTokens: null, outputTokens: null };
    }
    const body = (await response.json()) as {
      message?: { content?: string };
      prompt_eval_count?: number;
      eval_count?: number;
    };
    let parsed: unknown;
    try {
      parsed = JSON.parse(body.message?.content ?? '');
    } catch {
      finish({ status: 'failed', httpStatus, reason: 'invalid_json' });
      return { ok: false, days: null, reason: 'invalid_json', latencyMs: Date.now() - started, httpStatus, promptTokens: body.prompt_eval_count ?? null, outputTokens: body.eval_count ?? null };
    }
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !Array.isArray((parsed as { days?: unknown }).days)
    ) {
      finish({ status: 'failed', httpStatus, reason: 'shape_invalid' });
      return { ok: false, days: null, reason: 'shape_invalid', latencyMs: Date.now() - started, httpStatus, promptTokens: body.prompt_eval_count ?? null, outputTokens: body.eval_count ?? null };
    }
    const draft = parsed as PurePlanDraft;
    finish({
      status: 'called',
      httpStatus,
      promptTokens: body.prompt_eval_count ?? null,
      outputTokens: body.eval_count ?? null,
      accepted: null,
    });
    return {
      ok: true,
      days: draft.days,
      reason: null,
      latencyMs: Date.now() - started,
      httpStatus,
      promptTokens: body.prompt_eval_count ?? null,
      outputTokens: body.eval_count ?? null,
    };
  } catch (error) {
    const reason = error instanceof Error && error.name === 'TimeoutError'
      ? 'deadline_exceeded'
      : 'provider_unavailable';
    finish({ status: 'failed', reason });
    return { ok: false, days: null, reason, latencyMs: Date.now() - started, httpStatus: null, promptTokens: null, outputTokens: null };
  }
}

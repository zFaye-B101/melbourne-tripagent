/**
 * P1：局部调整。
 *
 * 模型只输出“改哪天、哪个停靠点、什么偏好”的结构化 mutation；不能直接写行程、
 * 不能发明 POI。真正的替换由 planner 的候选审计和 replaceStopWithPoi 执行，
 * 其他日期保持不变。模型失败时只能回退到调用方明确给出的目标停靠点。
 */
import {
  listReplacementOptions,
  replaceStop,
  replaceStopWithPoi,
  type Poi,
  type PoiCategory,
  type PlannerResult,
  type ReplaceOutcome,
} from './planner';

export const LOCAL_ADJUSTMENT_PROMPT_VERSION = 'local-adjustment-v1';

export interface LocalAdjustmentFilters {
  category?: PoiCategory;
  indoorOutdoor?: Poi['indoorOutdoor'];
  preferLessWalking?: boolean;
}

export interface ReplaceStopDraft {
  kind: 'replace_stop';
  /** 1-based day number, matching the UI. */
  day: number;
  stopPoiId: string;
  filters?: LocalAdjustmentFilters;
}

export interface UnsupportedDraft {
  kind: 'unsupported';
  reason: string;
}

export type LocalAdjustmentDraft = ReplaceStopDraft | UnsupportedDraft;

export interface LocalAdjustmentTarget {
  day: number;
  stopPoiId: string;
}

export interface LocalAdjustmentContext {
  text: string;
  result: PlannerResult;
  /** Optional UI selection; only used for a deterministic fallback. */
  target?: LocalAdjustmentTarget;
}

export interface LocalAdjustmentAdapter {
  interpret(
    context: LocalAdjustmentContext,
  ): Promise<
    | { ok: true; draft: LocalAdjustmentDraft }
    | { ok: false; reason: string }
  >;
}

export interface LocalAdjustmentResult {
  ok: boolean;
  result: PlannerResult;
  message: string;
  source: 'model' | 'fallback' | 'none';
  replacementId?: string;
}

const CATEGORY_VALUES = new Set<PoiCategory>([
  'art_culture',
  'history',
  'nature',
  'city_landmark',
  'market_food',
  'family',
]);
const INDOOR_VALUES = new Set<Poi['indoorOutdoor']>([
  'indoor',
  'outdoor',
  'mixed',
  'conditional',
  'unknown',
]);

/**
 * Validate a model answer. Unknown keys are ignored; the allowed POI is not
 * chosen here. A malformed answer is a model failure, not a reason to guess.
 */
export function parseLocalAdjustmentDraft(
  value: unknown,
): LocalAdjustmentDraft | null {
  if (!value || typeof value !== 'object') return null;
  const candidate = value as Record<string, unknown>;
  if (candidate.kind === 'unsupported') {
    return typeof candidate.reason === 'string' && candidate.reason.trim()
      ? { kind: 'unsupported', reason: candidate.reason.trim().slice(0, 200) }
      : null;
  }
  if (candidate.kind !== 'replace_stop') return null;
  if (
    !Number.isInteger(candidate.day) ||
    (candidate.day as number) < 1 ||
    (candidate.day as number) > 3
  )
    return null;
  if (typeof candidate.stopPoiId !== 'string' || !candidate.stopPoiId.trim())
    return null;
  const filters: LocalAdjustmentFilters = {};
  if (candidate.filters && typeof candidate.filters === 'object') {
    const raw = candidate.filters as Record<string, unknown>;
    if (typeof raw.category === 'string' && CATEGORY_VALUES.has(raw.category as PoiCategory))
      filters.category = raw.category as PoiCategory;
    if (
      typeof raw.indoorOutdoor === 'string' &&
      INDOOR_VALUES.has(raw.indoorOutdoor as Poi['indoorOutdoor'])
    )
      filters.indoorOutdoor = raw.indoorOutdoor as Poi['indoorOutdoor'];
    if (typeof raw.preferLessWalking === 'boolean')
      filters.preferLessWalking = raw.preferLessWalking;
  }
  return {
    kind: 'replace_stop',
    day: candidate.day as number,
    stopPoiId: candidate.stopPoiId.trim(),
    ...(Object.keys(filters).length > 0 ? { filters } : {}),
  };
}


/** Deterministic guard: common words in the request override missing model filters. */
function withTextFilters(
  text: string,
  draft: LocalAdjustmentDraft,
): LocalAdjustmentDraft {
  if (draft.kind !== 'replace_stop') return draft;
  const filters: LocalAdjustmentFilters = {};
  if (draft.filters) Object.assign(filters, draft.filters);
  if (/室内/.test(text)) filters.indoorOutdoor = 'indoor';
  if (/户外|室外/.test(text)) filters.indoorOutdoor = 'outdoor';
  if (/历史|老城/.test(text)) filters.category = 'history';
  if (/花园|公园|自然/.test(text)) filters.category = 'nature';
  if (/艺术|美术馆|博物馆/.test(text)) filters.category = 'art_culture';
  if (/市集|市场/.test(text)) filters.category = 'market_food';
  if (/地标|观景/.test(text)) filters.category = 'city_landmark';
  if (/亲子|孩子/.test(text)) filters.category = 'family';
  if (/少走路|少走|轻松/.test(text)) filters.preferLessWalking = true;
  return {
    ...draft,
    ...(Object.keys(filters).length > 0 ? { filters } : {}),
  };
}

export function applyLocalAdjustment(
  result: PlannerResult,
  draft: LocalAdjustmentDraft,
): LocalAdjustmentResult {
  if (draft.kind === 'unsupported')
    return {
      ok: false,
      result,
      message: draft.reason || '这次修改还需要更具体的条件。',
      source: 'model',
    };
  const dayIndex = draft.day - 1;
  const day = result.days[dayIndex];
  if (!day)
    return {
      ok: false,
      result,
      message: '找不到要修改的日期，原行程保持不变。',
      source: 'model',
    };
  const stopIndex = day.stops.findIndex((stop) => stop.poiId === draft.stopPoiId);
  if (stopIndex < 0)
    return {
      ok: false,
      result,
      message: '找不到要修改的地点，原行程保持不变。',
      source: 'model',
    };
  if (result.request.mustIncludePoiIds.includes(draft.stopPoiId))
    return {
      ok: false,
      result,
      message: '这是你标记的必去地点，不能直接换掉。',
      source: 'model',
    };

  const options = listReplacementOptions(result, dayIndex, stopIndex);
  const filtered = options.filter((option) => {
    const filters = draft.filters;
    if (!filters) return true;
    if (filters.category && option.poi.category !== filters.category) return false;
    if (
      filters.indoorOutdoor &&
      option.poi.indoorOutdoor !== filters.indoorOutdoor
    )
      return false;
    return true;
  });
  if (filtered.length === 0)
    return {
      ok: false,
      result,
      message: '没有符合条件的替换地点，原行程保持不变。',
      source: 'model',
    };
  const chosen = draft.filters?.preferLessWalking
    ? [...filtered].sort((a, b) => a.distanceDeltaKm - b.distanceDeltaKm)[0]
    : filtered[0];
  const outcome: ReplaceOutcome = replaceStopWithPoi(
    result,
    dayIndex,
    stopIndex,
    chosen.poi.id,
  );
  return {
    ok: outcome.ok,
    result: outcome.result,
    message: outcome.message,
    source: 'model',
    replacementId: outcome.replacementId,
  };
}

/**
 * The only deterministic fallback: the caller selected a stop in the UI.
 * Without a target we must not guess which stop the sentence meant.
 */
export function isSimpleReplaceRequest(text: string): boolean {
  return /^(?:再)?(?:换一个|换掉|换个|换一处)(?:吧|地点)?[。！!]?$/.test(text.trim());
}

export function fallbackLocalAdjustment(
  context: LocalAdjustmentContext,
): LocalAdjustmentResult {
  if (!context.target)
    return {
      ok: false,
      result: context.result,
      message: '这次修改需要先选定要换的地点。',
      source: 'none',
    };
  const dayIndex = context.target.day - 1;
  const day = context.result.days[dayIndex];
  if (!day)
    return {
      ok: false,
      result: context.result,
      message: '找不到要修改的日期，原行程保持不变。',
      source: 'none',
    };
  const stopIndex = day.stops.findIndex(
    (stop) => stop.poiId === context.target?.stopPoiId,
  );
  if (stopIndex < 0)
    return {
      ok: false,
      result: context.result,
      message: '找不到要修改的地点，原行程保持不变。',
      source: 'none',
    };
  const outcome = replaceStop(context.result, dayIndex, stopIndex);
  return {
    ok: outcome.ok,
    result: outcome.result,
    message: outcome.message,
    source: 'fallback',
    replacementId: outcome.replacementId,
  };
}

export async function interpretAndApplyLocalAdjustment(
  context: LocalAdjustmentContext,
  adapter: LocalAdjustmentAdapter | null,
): Promise<LocalAdjustmentResult> {
  if (!adapter) {
    return isSimpleReplaceRequest(context.text)
      ? fallbackLocalAdjustment(context)
      : {
          ok: false,
          result: context.result,
          message: '当前演示版没有接局部调整模型；可以点每个地点的“更换地点”。',
          source: 'none',
        };
  }
  try {
    const answer = await adapter.interpret(context);
    if (!answer.ok) return fallbackLocalAdjustment(context);
    const draft = parseLocalAdjustmentDraft(answer.draft);
    if (!draft) return fallbackLocalAdjustment(context);
    const applied = applyLocalAdjustment(
      context.result,
      withTextFilters(context.text, draft),
    );
    return applied.ok ? applied : fallbackLocalAdjustment(context);
  } catch {
    return fallbackLocalAdjustment(context);
  }
}

/** Prompt text for a future transport; no itinerary is sent, only the user change. */
export function buildLocalAdjustmentPrompt(context: LocalAdjustmentContext): string {
  return `只输出 JSON，不要解释。用户在已有行程上提出局部修改。

允许的输出：
{"kind":"replace_stop","day":1,"stopPoiId":"...","filters":{"category":"history","indoorOutdoor":"indoor","preferLessWalking":true}}
或
{"kind":"unsupported","reason":"缺少可执行条件"}

规则：
- 只能指向已有行程里的 day 和 stopPoiId；
- 不能输出新地点、名称、价格或营业时间；
- 不知道就输出 unsupported，不要猜。

用户修改：
${context.text}`;
}

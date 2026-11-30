import { describe, expect, it } from 'vitest';

import {
  applyLocalAdjustment,
  fallbackLocalAdjustment,
  interpretAndApplyLocalAdjustment,
  parseLocalAdjustmentDraft,
  type LocalAdjustmentAdapter,
  type LocalAdjustmentContext,
} from './local-adjustment';
import { parseTripRequest, planTrip, type PlannerResult } from './planner';

function resultFor(text: string): PlannerResult {
  const outcome = planTrip(parseTripRequest(text));
  if (!outcome.ok) throw new Error(outcome.message);
  return outcome.result;
}

const BASE = '墨尔本玩 2 天，住 CBD，喜欢历史和花园，别太赶';

describe('local adjustment', () => {
  it('validates only structured replace mutations', () => {
    expect(
      parseLocalAdjustmentDraft({
        kind: 'replace_stop',
        day: 1,
        stopPoiId: 'mel-cbd-state-library',
        filters: { category: 'history', preferLessWalking: true },
      }),
    ).toMatchObject({
      kind: 'replace_stop',
      day: 1,
      stopPoiId: 'mel-cbd-state-library',
      filters: { category: 'history', preferLessWalking: true },
    });
    expect(parseLocalAdjustmentDraft({ kind: 'replace_stop', day: 4 })).toBeNull();
    expect(
      parseLocalAdjustmentDraft({ kind: 'replace_stop', day: 1, stopPoiId: '' }),
    ).toBeNull();
    expect(parseLocalAdjustmentDraft({ kind: 'plan', days: [] })).toBeNull();
    expect(
      parseLocalAdjustmentDraft({ kind: 'unsupported', reason: '没有室内候选' }),
    ).toEqual({ kind: 'unsupported', reason: '没有室内候选' });
  });

  it('replaces one stop and leaves the other day untouched', () => {
    const result = resultFor(BASE);
    const otherDay = JSON.stringify(result.days[1]);
    const target = result.days[0].stops[0];
    const out = applyLocalAdjustment(result, {
      kind: 'replace_stop',
      day: 1,
      stopPoiId: target.poiId,
    });

    expect(out.ok).toBe(true);
    expect(out.source).toBe('model');
    expect(out.result.days[0].stops[0].poiId).not.toBe(target.poiId);
    expect(JSON.stringify(out.result.days[1])).toBe(otherDay);
  });

  it('refuses to replace a must-include stop', () => {
    const result = resultFor(
      '墨尔本玩 1 天，住 CBD，必去 NGV International，喜欢艺术',
    );
    const target = result.days[0].stops.find((stop) =>
      result.request.mustIncludePoiIds.includes(stop.poiId),
    );
    expect(target).toBeDefined();
    const out = applyLocalAdjustment(result, {
      kind: 'replace_stop',
      day: 1,
      stopPoiId: target?.poiId as string,
    });
    expect(out.ok).toBe(false);
    expect(out.result).toEqual(result);
  });

  it('falls back only when the caller selected a target stop', async () => {
    const result = resultFor(BASE);
    const target = result.days[0].stops[0];
    const context: LocalAdjustmentContext = {
      text: '换一个',
      result,
      target: { day: 1, stopPoiId: target.poiId },
    };
    const out = fallbackLocalAdjustment(context);
    expect(out.ok).toBe(true);
    expect(out.source).toBe('fallback');
    expect(fallbackLocalAdjustment({ text: '换个安静点的', result }).ok).toBe(false);
    const noAdapter = await interpretAndApplyLocalAdjustment(
      { text: '换个安静点的', result, target: { day: 1, stopPoiId: target.poiId } },
      null,
    );
    expect(noAdapter.ok).toBe(false);
    expect(noAdapter.source).toBe('none');
  });

  it('uses an adapter and falls back on adapter failure', async () => {
    const result = resultFor(BASE);
    const target = result.days[0].stops[0];
    const context: LocalAdjustmentContext = {
      text: '把这个换成历史类',
      result,
      target: { day: 1, stopPoiId: target.poiId },
    };
    const adapter: LocalAdjustmentAdapter = {
      async interpret() {
        return {
          ok: true,
          draft: {
            kind: 'replace_stop',
            day: 1,
            stopPoiId: target.poiId,
            filters: { category: 'history' },
          },
        };
      },
    };
    const out = await interpretAndApplyLocalAdjustment(context, adapter);
    expect(out.ok).toBe(true);
    expect(out.source).toBe('model');

    const failing: LocalAdjustmentAdapter = {
      async interpret() {
        return { ok: false, reason: 'timeout' };
      },
    };
    const fallback = await interpretAndApplyLocalAdjustment(context, failing);
    expect(fallback.ok).toBe(true);
    expect(fallback.source).toBe('fallback');
  });
});

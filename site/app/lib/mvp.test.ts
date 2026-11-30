import { describe, expect, it } from 'vitest';
import { parseTripRequest, planTrip, mvpTimeBlocks, listReplacementOptions, replaceStopWithPoi, type PlannerResult } from './planner';
import { withMvpProfile } from './mvp-experiences';

const requestFor = (profile: 'art' | 'nature', accepted = true) =>
  withMvpProfile(parseTripRequest(`墨尔本玩 2 天，住 CBD，节奏轻松，${profile === 'art' ? '艺术' : '自然'}优先。`), accepted);
function resultFor(profile: 'art' | 'nature'): PlannerResult {
  const outcome = planTrip(requestFor(profile));
  if (!outcome.ok) throw new Error(outcome.message);
  return outcome.result;
}

describe('two-day MVP user journeys', () => {
  it.each(['art', 'nature'] as const)('%s provides two complete days without optional selections', (profile) => {
    const result = resultFor(profile);
    expect(result.days).toHaveLength(2);
    expect(new Set(result.days.flatMap((day) => day.stops.map((stop) => stop.poiId))).size).toBe(4);
    expect(result.checks.filter((check) => check.hard && check.status === 'fail')).toEqual([]);
    for (const day of result.days) {
      expect(day.stops).toHaveLength(2);
      expect(day.mealBreak.startMinutes).toBeGreaterThanOrEqual(11 * 60 + 30);
      expect(day.mealBreak.startMinutes).toBeLessThanOrEqual(14 * 60);
      expect(day.restBlocks?.some((rest) => rest.endMinutes - rest.startMinutes >= 20)).toBe(true);
      expect(day.returnLeg?.endMinutes).toBeLessThanOrEqual(result.request.dailyWindow.endMinutes);
      const blocks = mvpTimeBlocks(day);
      expect(blocks[0].startMinutes).toBe(result.request.dailyWindow.startMinutes);
      for (let i = 1; i < blocks.length; i++) expect(blocks[i].startMinutes).toBe(blocks[i - 1].endMinutes);
      expect(day.stops.every((stop) => stop.endMinutes - stop.startMinutes >= 45 && stop.reason.length > 10)).toBe(true);
    }
    if (profile === 'nature') {
      expect(result.days[0].stops.map((s) => s.poiId)).toEqual(['mel-south-royal-botanic-gardens', 'mel-birrarung-marr-56a2e583']);
      expect(result.days[1].stops.map((s) => s.poiId)).toEqual(['mel-east-fitzroy-gardens', 'mel-carlton-melbourne-museum']);
    }
  });

  it('requires paid nature exhibit consent and retains explicit restrictions', () => {
    expect(planTrip(requestFor('nature', false))).toMatchObject({ ok: false, kind: 'clarification' });
    const conflict = requestFor('nature');
    conflict.rawText += '只去免费地点';
    expect(planTrip(conflict).ok).toBe(false);
  });

  it.each(['art', 'nature'] as const)('%s can replace a stop, keeps the other day, and rejects invalid replacement without mutation', (profile) => {
    const original = resultFor(profile);
    const before = structuredClone(original);
    const options = listReplacementOptions(original, 0, 1);
    expect(options.length).toBeGreaterThan(0);
    const changed = replaceStopWithPoi(original, 0, 1, options[0].poi.id);
    expect(changed.ok).toBe(true);
    expect(original).toEqual(before);
    if (changed.ok) {
      expect(changed.result.days[1]).toEqual(original.days[1]);
      expect(changed.result.days[0].stops[1].poiId).not.toBe(original.days[0].stops[1].poiId);
      expect(changed.result.days[0].returnLeg).toBeDefined();
      expect(changed.result.days[0].title).toContain(options[0].poi.nameZh);
    }
    const rejected = replaceStopWithPoi(original, 0, 1, 'not-a-real-place');
    expect(rejected).toMatchObject({ ok: false, result: original });
  });

  it('rejects a day that cannot include the return journey', () => {
    const request = requestFor('nature');
    request.dailyWindow.endMinutes = 13 * 60;
    expect(planTrip(request).ok).toBe(false);
  });

  it('does not silently upgrade an unrelated journey to the MVP', () => {
    expect(withMvpProfile(parseTripRequest('墨尔本玩 1 天，喜欢历史和艺术'), false).mvpProfile).toBeUndefined();
  });
});

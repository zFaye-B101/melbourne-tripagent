import { describe, expect, it } from 'vitest';
import { parseTripRequest, planTrip, replaceStopWithPoi, type PlannerResult } from './planner';
import { withMvpProfile } from './mvp-experiences';
import { buildDayTimeline, describeDayUpdate } from './itinerary-timeline';

function plan(profile: 'art' | 'nature'): PlannerResult {
  const outcome = planTrip(withMvpProfile(parseTripRequest(`墨尔本玩 2 天，住 CBD，节奏轻松，${profile === 'art' ? '艺术' : '自然'}优先。`), true));
  if (!outcome.ok) throw new Error(outcome.message);
  return outcome.result;
}

describe('readable itinerary timeline', () => {
  it.each(['art', 'nature'] as const)('%s shows every visit and break exactly once, in continuous chronological order', profile => {
    const result = plan(profile);
    const original = structuredClone(result);
    for (const day of result.days) {
      const timeline = buildDayTimeline(day);
      expect(timeline.map(entry => entry.key).sort()).toEqual(['meal', 'rest-0', 'return', 'travel-0', 'travel-1', 'visit-0', 'visit-1']);
      expect(timeline[0].startMinutes).toBe(570);
      expect(timeline.at(-1)?.endMinutes).toBe(day.returnLeg?.endMinutes);
      timeline.slice(1).forEach((entry, index) => expect(entry.startMinutes).toBe(timeline[index].endMinutes));
      expect(timeline.filter(entry => entry.kind === 'visit').map(entry => entry.stopIndex)).toEqual([0, 1]);
    }
    expect(result).toEqual(original);
  });

  it('does not invent travel timestamps for older plans', () => {
    const day = structuredClone(plan('art').days[0]);
    delete day.returnLeg;
    delete day.returnTime;
    day.stops.forEach(stop => {
      delete stop.travelFromPrevious.departureMinutes;
      delete stop.travelFromPrevious.arrivalMinutes;
    });
    const timeline = buildDayTimeline(day);
    expect(timeline.filter(entry => entry.kind === 'travel' || entry.kind === 'return')).toEqual([]);
    expect(timeline.filter(entry => entry.kind === 'meal')).toHaveLength(1);
    expect(timeline.filter(entry => entry.kind === 'visit')).toHaveLength(day.stops.length);
  });

  it('marks a replacement and affected travel, leaves the unchanged museum visit alone, and supports undo', () => {
    const original = plan('nature');
    const change = replaceStopWithPoi(original, 1, 0, 'mel-carlton-gardens-south-46d0249e');
    if (!change.ok) throw new Error(change.message);
    const before = original.days[1], after = change.result.days[1];
    const notice = describeDayUpdate(before, after);
    expect(notice.day).toBe(2);
    expect(notice.timing).toBe('返回时间不变，仍为 15:45');
    expect(notice.changedEntries).toEqual(expect.arrayContaining(['visit-0', 'travel-0', 'travel-1']));
    expect(notice.changedEntries).not.toContain('visit-1');
    expect(notice.changedEntries).not.toContain('return');
    expect(change.result.days[0]).toEqual(original.days[0]);
    expect(describeDayUpdate(after, before).changedEntries).toEqual(notice.changedEntries);
    expect(describeDayUpdate(before, before).changedEntries).toEqual([]);
  });

  it('identifies downstream time changes and gives the before/after return time', () => {
    const before = plan('nature').days[1];
    const after = structuredClone(before);
    after.stops[1].startMinutes += 30;
    after.stops[1].endMinutes += 30;
    after.returnLeg!.startMinutes += 30;
    after.returnLeg!.endMinutes += 30;
    after.returnTime = '16:15';
    const notice = describeDayUpdate(before, after);
    expect(notice.timing).toBe('返回时间由 15:45 调整为 16:15');
    expect(notice.changedEntries).toEqual(['visit-1', 'return']);
  });
});

import type { DayPlan } from './planner';

export interface TimelineEntry {
  key: string;
  kind: 'visit' | 'travel' | 'meal' | 'rest' | 'return';
  startMinutes: number;
  endMinutes: number;
  stopIndex?: number;
  label?: string;
  signature: string;
}

/** Presentation only: keep the planner's times and include each activity once. */
export function buildDayTimeline(day: DayPlan): TimelineEntry[] {
  const entries: TimelineEntry[] = [];
  day.stops.forEach((stop, stopIndex) => {
    entries.push({
      key: `visit-${stopIndex}`, kind: 'visit', stopIndex,
      startMinutes: stop.startMinutes, endMinutes: stop.endMinutes,
      signature: JSON.stringify([stop.poiId, stop.startMinutes, stop.endMinutes]),
    });
    const travel = stop.travelFromPrevious;
    // Older experimental plans do not have timed legs. Show their estimates
    // on the visit instead of inventing departure/arrival times.
    if (travel.departureMinutes !== undefined && travel.arrivalMinutes !== undefined) {
      entries.push({
        key: `travel-${stopIndex}`, kind: 'travel', stopIndex,
        startMinutes: travel.departureMinutes, endMinutes: travel.arrivalMinutes,
        signature: JSON.stringify([stop.poiId, travel]),
      });
    }
  });
  entries.push({
    key: 'meal', kind: 'meal', ...day.mealBreak,
    signature: JSON.stringify(day.mealBreak),
  });
  day.restBlocks?.forEach((rest, index) => entries.push({
    key: `rest-${index}`, kind: 'rest', ...rest,
    signature: JSON.stringify(rest),
  }));
  if (day.returnLeg) entries.push({
    key: 'return', kind: 'return', ...day.returnLeg,
    signature: JSON.stringify(day.returnLeg),
  });
  return entries.sort((a, b) => a.startMinutes - b.startMinutes || a.endMinutes - b.endMinutes);
}

export interface DayUpdate {
  id: number;
  day: number;
  kind: 'replace' | 'undo';
  message: string;
  timing: string;
  changedEntries: string[];
}

export function describeDayUpdate(before: DayPlan, after: DayPlan): Pick<DayUpdate, 'day' | 'timing' | 'changedEntries'> {
  const previous = new Map(buildDayTimeline(before).map(entry => [entry.key, entry.signature]));
  const beforeEnd = before.returnTime ?? before.finishTime;
  const afterEnd = after.returnTime ?? after.finishTime;
  const label = after.returnTime ? '返回时间' : '结束时间';
  return {
    day: after.day,
    timing: beforeEnd === afterEnd ? `${label}不变，仍为 ${afterEnd}` : `${label}由 ${beforeEnd} 调整为 ${afterEnd}`,
    changedEntries: buildDayTimeline(after).filter(entry => previous.get(entry.key) !== entry.signature).map(entry => entry.key),
  };
}

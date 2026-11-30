/**
 * Extra diagnostic examples, separate from the frozen 30.
 * These are not part of mel-eval-30-v1 and must not be merged into it.
 */
import { describe, expect, it } from 'vitest';

import { POIS, parseTripRequest, planTrip, type PlanOutcome } from '@/app/lib/planner';

import taskSet from './tasks.extension.v1.json';

interface Expect {
  days?: number;
  budgetCents?: number;
  originIncludes?: string;
  startAfterNoon?: boolean;
  childAges?: number[];
  mustIncludeText?: string[];
  blocked?: boolean;
}

interface Task {
  id: string;
  text: string;
  expect: Expect;
}

const tasks = taskSet.tasks as Task[];

function canonical(outcome: PlanOutcome): string {
  if (!outcome.ok) return JSON.stringify({ ok: false, kind: outcome.kind });
  return JSON.stringify({
    days: outcome.result.days.map((day) => ({
      day: day.day,
      stops: day.stops.map((stop) => [stop.poiId, stop.startMinutes, stop.endMinutes]),
    })),
  });
}

function check(task: Task) {
  const request = parseTripRequest(task.text);
  const outcome = planTrip(request);
  const expected = task.expect;
  if (expected.days !== undefined) expect(request.days, 'days').toBe(expected.days);
  if (expected.budgetCents !== undefined)
    expect(request.totalBudgetCents, 'budgetCents').toBe(expected.budgetCents);
  if (expected.originIncludes) {
    expect(JSON.stringify(request.origin), 'origin').toContain(expected.originIncludes);
  }
  if (expected.startAfterNoon)
    expect(request.dailyWindow.startMinutes, 'start').toBeGreaterThanOrEqual(12 * 60);
  if (expected.childAges)
    expect(request.pricingParty.childAges, 'childAges').toEqual(expected.childAges);
  if (expected.mustIncludeText) {
    const names = request.mustIncludePoiIds.map(
      (id) => POIS.find((poi) => poi.id === id)?.nameZh ?? id,
    );
    for (const fragment of expected.mustIncludeText)
      expect(names.join(' '), 'mustInclude').toContain(fragment);
  }
  if (expected.blocked) {
    expect(outcome.ok, 'blocked').toBe(false);
  } else {
    expect(outcome.ok, outcome.ok ? 'ok' : outcome.message).toBe(true);
    if (outcome.ok)
      expect(outcome.result.summary.hardFailures, 'hardFailures').toBe(0);
  }
  return canonical(planTrip(parseTripRequest(task.text)));
}

describe('extension examples', () => {
  for (const task of tasks) {
    it(`${task.id} ${task.text}`, () => {
      const first = check(task);
      const second = canonical(planTrip(parseTripRequest(task.text)));
      expect(second).toBe(first);
    });
  }
});

import { describe, expect, it } from 'vitest';

import { POIS, parseTripRequest, planTrip } from './planner';

describe('multi-interest coverage', () => {
  it('includes both history and art when a one-day request asks for both', () => {
    const outcome = planTrip(
      parseTripRequest('我住 CBD，只玩 1 天，11 点开始，想看历史和艺术，别太赶。'),
    );
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    const categories = outcome.result.days.flatMap((day) =>
      day.stops.map(
        (stop) => POIS.find((poi) => poi.id === stop.poiId)?.category,
      ),
    );
    expect(categories).toContain('history');
    expect(categories).toContain('art_culture');
  });
});

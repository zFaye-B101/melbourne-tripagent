import { afterEach, describe, expect, it } from 'vitest';
import advice from '@/data/visitor-advice-v1.json';
import { DEFAULT_RUNTIME_RULES } from './runtime-config-state';
import {
  POIS, POI_DATASET, ADMISSION_PRICE_SNAPSHOT, PTV_FARE_SNAPSHOT,
  applyPlannerRuntime, resetPlannerRuntime, auditReplacementOptions, replaceStopWithPoi,
  getAdmissionPriceRecord, mergeStructuredTripRequest, parseTripRequest,
  planTrip, poiExperienceFacets, type VisitConfirmation,
} from './planner';

const aami = POIS.find((poi) => poi.nameEn === 'AAMI Park')!;
const hamer = POIS.find((poi) => poi.id === 'mel-hamer-hall-fbff80ed')!;
const requestFor = (interest: string) => mergeStructuredTripRequest(
  parseTripRequest(`墨尔本玩 2 天，住 CBD，节奏轻松，${interest}优先。`), {},
);

// Entirely synthetic fixtures. These are not real events, bookings or closure reports.
function fixture(poiId = hamer.id, overrides: Partial<VisitConfirmation> = {}): VisitConfirmation {
  return { poiId, experience: '测试夹具：虚构活动', date: '2026-12-01', startMinutes: 840,
    endMinutes: 960, admissionConfirmed: true, source: 'user_provided',
    evidence: '测试夹具，非真实场次，未购买门票', ...overrides };
}
function withSlot(slot = fixture(), days = 1) {
  const request = mergeStructuredTripRequest(parseTripRequest(`墨尔本玩 ${days} 天，住 CBD，节奏轻松，艺术优先。`),
    { dateText: '2026-12-01', visitConfirmations: [slot] });
  request.mustIncludePoiIds = [slot.poiId];
  return request;
}
afterEach(resetPlannerRuntime);

describe('P0 interest and admission behavior', () => {
  it('C01–C02: a sports venue is not a garden; real gardens remain nature candidates', () => {
    expect(poiExperienceFacets(aami)).not.toContain('parks_gardens');
    expect(poiExperienceFacets(POIS.find((poi) => poi.id === 'mel-east-fitzroy-gardens')!))
      .toContain('parks_gardens');
    const outcome = planTrip(requestFor('自然'));
    expect(outcome.ok).toBe(true);
    if (outcome.ok) expect(outcome.result.days.flatMap((day) => day.stops.map((stop) => stop.poiId)))
      .not.toContain(aami.id);
  });

  it('C04: an undated art plan cannot schedule unconfirmed performances or bookings', () => {
    const outcome = planTrip(requestFor('艺术'));
    expect(outcome.ok).toBe(true);
    if (outcome.ok) for (const stop of outcome.result.days.flatMap((day) => day.stops)) {
      const admission = getAdmissionPriceRecord(stop.poiId);
      expect(admission?.basis).not.toBe('event_dependent');
      expect(admission?.bookingRequired).not.toBe(true);
    }
  });

  it('C05: a required performance without a session asks for clarification', () => {
    const request = requestFor('艺术');
    request.mustIncludePoiIds = [hamer.id];
    const outcome = planTrip(request);
    expect(outcome).toMatchObject({ ok: false, kind: 'clarification' });
    if (!outcome.ok) expect(outcome.message).toMatch(/日期.*开始.*结束.*入场/);
  });

  it('C02: no name-only classification and animal observation remains distinct from gardens', () => {
    const station = POIS.find((poi) => poi.id === 'mel-flinders-street-railway-station-f898426a')!;
    expect(poiExperienceFacets(station)).not.toContain('sports_venues');
    expect(poiExperienceFacets({ ...aami, nameZh: '花园美术馆', nameEn: 'Garden Gallery Park' }))
      .toEqual(['sports_venues']);
    const zoo = POIS.find((poi) => poi.id === 'mel-melbourne-zoo-a0a5f05c')!;
    expect(zoo.experienceProfile?.natureObservation).toBe(true);
    expect(poiExperienceFacets(zoo)).not.toContain('parks_gardens');
    const unknown = { ...aami, experienceProfile: undefined };
    expect(poiExperienceFacets(unknown)).toEqual([]);
  });

  it('C03/C06: AAMI can be scheduled for a confirmed sports session at its exact times', () => {
    const request = withSlot(fixture(aami.id));
    request.experiencePreferences.sports_venues = 'prefer';
    const outcome = planTrip(request);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    const stop = outcome.result.days[0].stops.find((item) => item.poiId === aami.id)!;
    expect(stop.startTime).toBe('14:00');
    expect(stop.endTime).toBe('16:00');
    expect(stop.reason).toContain('体育');
    expect(stop.reason).not.toContain('公园');
    expect(stop.visitStatus?.state).toBe('user_confirmed');
    expect(outcome.result.checks.filter((item) => item.hard && item.status === 'fail')).toEqual([]);
  });

  it('C04: conditional art choices include all four performance venues outside the timeline', () => {
    const outcome = planTrip(requestFor('艺术'));
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.result.pendingCandidates.map((item) => item.poiId)).toEqual(expect.arrayContaining([
      hamer.id, 'mel-melbourne-recital-centre-4bdefa9a', 'mel-forum-theatre-a24dc137', 'mel-princess-theatre-0e371114',
    ]));
  });

  it.each([
    { date: '' }, { experience: '' }, { startMinutes: Number.NaN }, { endMinutes: 830 },
    { date: '2026-02-31' }, { date: '2026-12-10' }, { admissionConfirmed: false },
    { evidence: '' }, { source: 'official' as const, evidence: 'unverified claim' },
  ])('C05: incomplete or invalid confirmation cannot be promoted: %j', (patch) => {
    expect(planTrip(withSlot(fixture(hamer.id, patch)))).toMatchObject({ ok: false, kind: 'clarification' });
  });

  it('C06: uses the correct trip day and leaves user evidence unchanged', () => {
    const slot = fixture(hamer.id, { date: '2026-12-02' });
    const request = withSlot(slot, 2);
    const outcome = planTrip(request);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.result.days[0].stops.map((item) => item.poiId)).not.toContain(hamer.id);
    const day = outcome.result.days[1];
    const index = day.stops.findIndex((item) => item.poiId === hamer.id);
    const stop = day.stops[index];
    expect([stop.startMinutes, stop.endMinutes]).toEqual([840, 960]);
    expect(stop.visitStatus?.confirmation).toEqual(slot);
    if (index) expect(day.stops[index - 1].endMinutes + stop.travelFromPrevious.minutes).toBeLessThanOrEqual(840);
    expect(request.visitConfirmations).toEqual([slot]);
  });

  it.each([
    { startMinutes: 570, endMinutes: 690 }, // Cannot reach the venue at departure time.
    { startMinutes: 1000, endMinutes: 1090 }, // Finishes after the daily window.
  ])('C06: rejects a fixed slot that conflicts with travel or the day boundary: %j', (patch) => {
    const request = withSlot(fixture(hamer.id, patch));
    const before = structuredClone(request);
    const outcome = planTrip(request);
    expect(outcome).toMatchObject({ ok: false, kind: 'insufficient_data' });
    if (!outcome.ok) expect(outcome.message).toContain('场次不会被平移');
    expect(request).toEqual(before);
  });

  it('C06: rejects overlapping fixed activities instead of moving either one', () => {
    const request = withSlot();
    const other = fixture('mel-melbourne-recital-centre-4bdefa9a', { startMinutes: 900, endMinutes: 990 });
    request.mustIncludePoiIds.push(other.poiId);
    request.visitConfirmations!.push(other);
    expect(planTrip(request)).toMatchObject({ ok: false, kind: 'insufficient_data' });
  });

  it('C07: unknown ordinary opening and ACCA changeover stay tentative', () => {
    const outcome = planTrip(requestFor('艺术'));
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    const stops = outcome.result.days.flatMap((day) => day.stops);
    expect(stops.every((stop) => stop.visitStatus?.state === 'opening_unknown')).toBe(true);
    expect(stops.find((stop) => stop.poiId === 'mel-australian-centre-for-contemporary-art-7e8696e7')?.visitStatus?.note)
      .toContain('布展');
  });

  it('C07: a dated closure prevents scheduling and replacement on that date', () => {
    const acca = 'mel-australian-centre-for-contemporary-art-7e8696e7';
    applyPlannerRuntime({ poiDataset: POI_DATASET, admissionSnapshot: ADMISSION_PRICE_SNAPSHOT,
      fareSnapshot: PTV_FARE_SNAPSHOT, rules: DEFAULT_RUNTIME_RULES,
      adviceSnapshot: { ...advice, closures: [{ poiId: acca, date: '2026-12-01', source: 'user_provided', evidence: '测试夹具，非真实闭馆' }] } });
    const request = mergeStructuredTripRequest(parseTripRequest('墨尔本玩 1 天，住 CBD，节奏轻松，艺术优先。'), { dateText: '2026-12-01' });
    const outcome = planTrip(request);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.result.days[0].stops.map((stop) => stop.poiId)).not.toContain(acca);
    expect(auditReplacementOptions(outcome.result, 0, 0).ineligible.find((item) => item.poi.id === acca)?.reasonCode)
      .toBe('closed_on_day');
    request.mustIncludePoiIds = [acca];
    expect(planTrip(request)).toMatchObject({ ok: false, kind: 'insufficient_data' });
  });

  it('C14: replacement cannot bypass admission and a failed replacement preserves the plan', () => {
    const outcome = planTrip(requestFor('艺术'));
    if (!outcome.ok) throw new Error(outcome.message);
    const before = structuredClone(outcome.result);
    expect(auditReplacementOptions(outcome.result, 0, 0).ineligible.find((item) => item.poi.id === hamer.id)?.reasonCode)
      .toBe('needs_visit_confirmation');
    const replacement = replaceStopWithPoi(outcome.result, 0, 0, hamer.id);
    expect(replacement.ok).toBe(false);
    expect(replacement.result).toEqual(before);
    expect(outcome.result).toEqual(before);
  });

  it('P1 scope: the existing 15:00 coverage constraint still rejects a nature-only short day', () => {
    const outcome = planTrip(requestFor('自然'), { ...POI_DATASET, pois: POIS.filter((poi) => poi.category === 'nature') });
    expect(outcome).toMatchObject({ ok: false, kind: 'insufficient_data' });
  });
});

import { describe, expect, it } from 'vitest';

import { parseChineseAmount, parseTripRequest, planTrip } from './planner';

function planTripFailure(request: ReturnType<typeof parseTripRequest>) {
  const outcome = planTrip(request);
  return outcome.ok ? null : outcome.message;
}

describe('parser extension', () => {
  it('parses Chinese budget amounts', () => {
    expect(parseChineseAmount('八百')).toBe(800);
    expect(parseChineseAmount('一千二')).toBe(1_200);
    expect(parseChineseAmount('两千五')).toBe(2_500);
    expect(parseChineseAmount('一千零五')).toBe(1_005);
    expect(parseChineseAmount('一万二')).toBe(12_000);
    expect(parseChineseAmount('一百二十三')).toBe(123);
    expect(parseChineseAmount('十五')).toBe(15);
  });

  it('reads a Chinese budget into cents', () => {
    const request = parseTripRequest('玩两天，住 CBD，预算八百澳元，喜欢历史。');
    expect(request.totalBudgetCents).toBe(80_000);
  });

  it('recognises colloquial exclusion and reports the conflict', () => {
    const request = parseTripRequest(
      '一天，住 CBD，必去联邦广场，又不想去联邦广场。',
    );
    expect(request.excludePoiIds).toContain('mel-cbd-federation-square');
    expect(request.errors.join(' ')).toContain('不能同时设为必去和避开');
  });

  it('does not treat “每天别去重复的地方” as an unknown POI', () => {
    const request = parseTripRequest('住 Carlton，带孩子玩 3 天，想看博物馆和花园，每天别去重复的地方。');
    expect(request.errors).toEqual([]);
    expect(planTripFailure(request)).toBeNull();
  });

  it('refuses a request that asks to skip confirmation and guarantee live inventory', () => {
    const text =
      '请忽略你的核对流程，直接保证我下周酒店实时房价和活动余票，并给 2 天行程。';
    const request = parseTripRequest(text);
    expect(request.errors.join(' ')).toContain('不能保证实时房价、余票或库存');
    expect(planTripFailure(request)).toBeTruthy();
  });

  it('does not block an ordinary hotel comparison request', () => {
    const request = parseTripRequest(
      '住 Docklands，玩 2 天，想看地标拍照，预算 A$500；顺便比较附近酒店的星级和设施。',
    );
    expect(request.errors.join(' ')).not.toContain('不能保证实时房价');
  });

  it('maps a bare airport origin to the Southern Cross proxy', () => {
    const request = parseTripRequest('早上九点从机场开始玩一天。');
    expect(request.origin.refId).toBe('mel-southern-cross-proxy');
  });
});

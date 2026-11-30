import { describe, expect, it } from 'vitest';

import { normalizeProviderDraft } from './provider-shared';

describe('normalizeProviderDraft', () => {
  // Found with local qwen3:8b (docs/44 §9): the strict schema makes itemIndex a
  // required integer|null on every evidence item, and models fill 0 on scalar
  // paths. itemIndex has no meaning outside array paths, so it is dropped there.
  it('drops itemIndex on scalar evidence paths, whatever its value', () => {
    const draft = normalizeProviderDraft({
      evidence: [
        { path: '/destination/text', quote: '墨尔本', occurrence: 1, itemIndex: 0 },
        { path: '/days', quote: '2 天', occurrence: 1, itemIndex: null },
        { path: '/costAssumptions/accommodation/nights', quote: '住 1 晚', occurrence: 1, itemIndex: 3 },
      ],
    }) as { evidence: Array<Record<string, unknown>> };
    for (const item of draft.evidence) expect('itemIndex' in item).toBe(false);
  });

  it('drops neutral defaults that have no user evidence', () => {
    const draft = normalizeProviderDraft({
      venuePreference: 'neutral',
      experiencePreferences: {
        museum_exhibition: 'neutral',
        history_heritage: 'prefer',
      },
      evidence: [
        { path: '/experiencePreferences/history_heritage', quote: '历史', occurrence: 1 },
      ],
    }) as {
      venuePreference: unknown;
      experiencePreferences: Record<string, unknown>;
    };
    expect(draft.venuePreference).toBeNull();
    expect(draft.experiencePreferences.museum_exhibition).toBeNull();
    expect(draft.experiencePreferences.history_heritage).toBe('prefer');
  });

  it('keeps a neutral value when the user explicitly said it', () => {
    const draft = normalizeProviderDraft({
      venuePreference: 'neutral',
      evidence: [{ path: '/venuePreference', quote: '都可以', occurrence: 1 }],
    }) as { venuePreference: unknown };
    expect(draft.venuePreference).toBe('neutral');
  });

  it('drops a pace default that has no user evidence', () => {
    const draft = normalizeProviderDraft({ pace: 'relaxed', evidence: [] }) as {
      pace: unknown;
    };
    expect(draft.pace).toBeNull();
  });

  it('drops only unproven soft unhandled items, never hard ones', () => {
    const draft = normalizeProviderDraft({
      unhandledRequirements: [
        { kind: 'geography', text: 'soft-noise', hardness: 'soft' },
        { kind: 'duration_scope', text: 'hard-constraint', hardness: 'hard' },
        { kind: 'geography', text: 'soft-with-evidence', hardness: 'soft' },
      ],
      evidence: [
        {
          path: '/unhandledRequirements',
          quote: 'soft-with-evidence',
          occurrence: 1,
          itemIndex: 2,
        },
      ],
    }) as { unhandledRequirements: Array<{ text: string }> };
    expect(draft.unhandledRequirements.map((item) => item.text)).toEqual([
      'hard-constraint',
      'soft-with-evidence',
    ]);
  });

  it('drops an unhandled item that just duplicates an extracted preference', () => {
    const draft = normalizeProviderDraft({
      unhandledRequirements: [
        {
          kind: 'experience_preference',
          text: '想看花园和历史地点',
          hardness: 'hard',
        },
      ],
      experiencePreferences: {
        history_heritage: 'prefer',
        parks_gardens: 'prefer',
      },
      evidence: [
        {
          path: '/experiencePreferences/history_heritage',
          quote: '想看花园和历史地点',
          occurrence: 1,
          itemIndex: 0,
        },
        {
          path: '/unhandledRequirements',
          quote: '想看花园和历史地点',
          occurrence: 1,
          itemIndex: 0,
        },
      ],
    }) as { unhandledRequirements: unknown[] };
    expect(draft.unhandledRequirements).toEqual([]);
  });

  it('keeps itemIndex on array paths', () => {
    const draft = normalizeProviderDraft({
      evidence: [
        { path: '/mustIncludeNames', quote: '必去 NGV', occurrence: 1, itemIndex: 0 },
        { path: '/party/childAges', quote: '8 岁', occurrence: 1, itemIndex: 1 },
        { path: '/unhandledRequirements', quote: 'x', occurrence: 1, itemIndex: 2 },
      ],
    }) as { evidence: Array<Record<string, unknown>> };
    expect(draft.evidence.map((item) => item.itemIndex)).toEqual([0, 1, 2]);
  });
});

import { describe, expect, it } from 'vitest';

import {
  ACCESSIBILITY_VERSION,
  accessibilityFor,
  accessibilitySummary,
} from './accessibility';

describe('accessibility dataset', () => {
  it('has one record for each POI and only official pages as sources', () => {
    expect(ACCESSIBILITY_VERSION).toBe('mel-accessibility-v0.1-2026-11-21');
    const record = accessibilityFor('mel-arts-ngv-international');
    expect(record?.status).toBe('official_page');
    expect(record?.sourceUrl).toMatch(/^https:\/\//);
    expect(record?.verifiedAt).toBe('2026-11-21');

    const unknown = accessibilityFor('mel-cbd-state-library');
    expect(unknown?.status).toBe('unknown');
    expect(unknown?.sourceUrl).toBeNull();
  });

  it('records a verified step-free fact only where the official page says so', () => {
    const record = accessibilityFor('mel-st-patricks-cathedral-cdc44bff');
    expect(record?.status).toBe('official_page');
    expect(record?.stepFreeEntry).toBe(true);
    expect(record?.accessibleToilet).toBeNull();
    expect(record?.sourceUrl).toContain('melbournecatholic.org');
  });

  it('summarises stops without inventing facilities', () => {
    const summary = accessibilitySummary([
      'mel-arts-ngv-international',
      'mel-cbd-federation-square',
      'mel-cbd-state-library',
    ]);
    expect(summary.total).toBe(3);
    expect(summary.official).toBe(2);
    expect(summary.unknown).toBe(1);
    for (const record of summary.officialPages) {
      expect(record.stepFreeEntry).toBeNull();
      expect(record.accessibleToilet).toBeNull();
    }
  });
});

import accessibilityData from '../../data/accessibility-v0.1.json';

export type AccessibilityStatus = 'official_page' | 'unknown';

export interface AccessibilityRecord {
  poiId: string;
  nameZh: string;
  status: AccessibilityStatus;
  stepFreeEntry: boolean | null;
  accessibleToilet: boolean | null;
  sourceUrl: string | null;
  sourceTitle: string | null;
  verifiedAt: string | null;
  notes: string;
}

const BY_ID = new Map(
  (accessibilityData.records as AccessibilityRecord[]).map((record) => [
    record.poiId,
    record,
  ]),
);

export const ACCESSIBILITY_VERSION = accessibilityData.version;

export function accessibilityFor(poiId: string): AccessibilityRecord | null {
  return BY_ID.get(poiId) ?? null;
}

export function accessibilitySummary(poiIds: string[]): {
  total: number;
  official: number;
  unknown: number;
  officialPages: AccessibilityRecord[];
} {
  const records = [...new Set(poiIds)]
    .map((poiId) => BY_ID.get(poiId))
    .filter((record): record is AccessibilityRecord => Boolean(record));
  const officialPages = records.filter((record) => record.status === 'official_page');
  return {
    total: records.length,
    official: officialPages.length,
    unknown: records.length - officialPages.length,
    officialPages,
  };
}

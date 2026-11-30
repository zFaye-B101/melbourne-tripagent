import type { AdmissionPriceRecord, ParsedTripRequest, Poi } from './planner';

/** A user report is not an independently verified booking. Times are Melbourne local. */
export interface VisitConfirmation {
  poiId: string;
  experience: string;
  date: string;
  startMinutes: number;
  endMinutes: number;
  admissionConfirmed: boolean;
  source: 'user_provided' | 'official';
  evidence: string;
}

export interface DatedClosure {
  poiId: string;
  date: string;
  source: 'user_provided' | 'official';
  evidence: string;
}

export interface VisitStatus {
  state: 'pending_confirmation' | 'user_confirmed' | 'official_confirmed' | 'opening_unknown';
  note: string;
  confirmation?: VisitConfirmation;
}

export function needsVisitConfirmation(admission: AdmissionPriceRecord | undefined): boolean {
  return admission?.basis === 'event_dependent' || admission?.bookingRequired === true;
}

export function tripDate(request: ParsedTripRequest, dayIndex: number): string | null {
  if (!request.dateText || !validDate(request.dateText)) return null;
  const date = new Date(`${request.dateText}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + dayIndex);
  return date.toISOString().slice(0, 10);
}

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(`${value}T12:00:00Z`);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}

export function visitStatus(
  poi: Poi,
  admission: AdmissionPriceRecord | undefined,
  request: ParsedTripRequest,
  dayIndex?: number,
): VisitStatus {
  if (!needsVisitConfirmation(admission)) return {
    state: 'opening_unknown',
    note: poi.id === 'mel-australian-centre-for-contemporary-art-7e8696e7'
      ? '拟定安排；需核实当天展览及布展期间是否开放。'
      : '拟定安排；出行当天营业时间待核实。来源页核验不代表当天开放。',
  };
  const matches = (request.visitConfirmations ?? []).filter((item) => item.poiId === poi.id);
  const item = matches.length === 1 ? matches[0] : undefined;
  const firstDate = tripDate(request, 0);
  const lastDate = tripDate(request, (request.days ?? 1) - 1);
  const valid = item && validDate(item.date) && firstDate && lastDate
    && item.date >= firstDate && item.date <= lastDate
    && (dayIndex === undefined || item.date === tripDate(request, dayIndex))
    && item.experience.trim() && item.evidence.trim()
    && Number.isInteger(item.startMinutes) && Number.isInteger(item.endMinutes)
    && item.startMinutes >= 0 && item.endMinutes <= 1440 && item.endMinutes > item.startMinutes
    && item.admissionConfirmed === true
    && (item.source === 'user_provided' || (item.source === 'official' && /^https:\/\//.test(item.evidence)));
  if (!valid) return {
    state: 'pending_confirmation',
    note: '需提供行程日期、活动/参观内容、场次日期、开始与结束时间，以及必要入场条件的确认和依据。场次必须在行程日期内；每个地点只保留一个场次。',
  };
  return {
    state: item.source === 'user_provided' ? 'user_confirmed' : 'official_confirmed',
    note: `${item.experience}；${item.source === 'user_provided' ? '场次与入场条件由用户提供，系统未独立核实' : '场次依据见官方来源'}。`,
    confirmation: item,
  };
}

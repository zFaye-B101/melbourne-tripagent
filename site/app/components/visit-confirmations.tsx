'use client';

import { Button } from '@/components/ui/button';
import { POIS, getAdmissionPriceRecord, needsVisitConfirmation, type VisitConfirmation } from '@/app/lib/planner';

export interface VisitConfirmationDraft {
  poiId: string;
  experience: string;
  date: string;
  startTime: string;
  endTime: string;
  admissionConfirmed: boolean;
  evidence: string;
}

export function emptyVisitDraft(poiId = ''): VisitConfirmationDraft {
  return { poiId, experience: '', date: '', startTime: '', endTime: '', admissionConfirmed: false, evidence: '' };
}

export function visitConfirmationsFromDraft(items: VisitConfirmationDraft[]): VisitConfirmation[] {
  const minutes = (value: string) => /^\d{2}:\d{2}$/.test(value)
    ? Number(value.slice(0, 2)) * 60 + Number(value.slice(3)) : Number.NaN;
  return items.map(({ startTime, endTime, ...item }) => ({
    ...item, startMinutes: minutes(startTime), endMinutes: minutes(endTime), source: 'user_provided',
  }));
}

export function VisitConfirmationFields({ value, onChange }: {
  value: VisitConfirmationDraft[];
  onChange: (next: VisitConfirmationDraft[]) => void;
}) {
  const choices = POIS.filter((poi) => needsVisitConfirmation(getAdmissionPriceRecord(poi.id)));
  const update = (index: number, patch: Partial<VisitConfirmationDraft>) =>
    onChange(value.map((item, i) => i === index ? { ...item, ...patch } : item));
  const fieldClass = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm';
  return (
    <section aria-labelledby="visit-confirmations-title" className="rounded-xl border border-amber-200 bg-amber-50/50 p-4">
      <h3 id="visit-confirmations-title" className="font-semibold text-slate-950">场次与预约</h3>
      <p className="mt-1 text-sm leading-6 text-slate-600">
        演出、赛事、导览或需要预约的参观，须先核对日期、时段和入场条件。填写的地点会列为必去；请同时填写行程出发日期。所有时间均为墨尔本当地时间。
      </p>
      {value.map((item, index) => (
        <fieldset key={index} className="mt-4 space-y-3 rounded-lg border border-slate-200 bg-white p-3">
          <legend className="px-1 text-sm font-semibold">场次 {index + 1}</legend>
          <label className="block text-sm">场馆 {index + 1}
            <select aria-label={`场馆 ${index + 1}`} className={fieldClass} value={item.poiId} onChange={(e) => update(index, { poiId: e.target.value })}>
              <option value="">请选择</option>
              {choices.map((poi) => <option key={poi.id} value={poi.id}>{poi.nameZh}</option>)}
            </select>
          </label>
          <label className="block text-sm">活动或参观内容 {index + 1}
            <input className={fieldClass} value={item.experience} onChange={(e) => update(index, { experience: e.target.value })} placeholder="填写实际节目、赛事或预约内容" />
          </label>
          <label className="block text-sm">场次日期 {index + 1}
            <input className={fieldClass} type="date" value={item.date} onChange={(e) => update(index, { date: e.target.value })} />
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-sm">开始时间 {index + 1}
              <input className={fieldClass} type="time" value={item.startTime} onChange={(e) => update(index, { startTime: e.target.value })} />
            </label>
            <label className="text-sm">结束时间 {index + 1}
              <input className={fieldClass} type="time" value={item.endTime} onChange={(e) => update(index, { endTime: e.target.value })} />
            </label>
          </div>
          <label className="block text-sm">核对依据 {index + 1}
            <input className={fieldClass} value={item.evidence} onChange={(e) => update(index, { evidence: e.target.value })} placeholder="例如已核对门票、预约邮件或官方场次链接；无需填订单号" />
          </label>
          <label className="flex items-start gap-2 text-sm leading-6">
            <input className="mt-1.5" type="checkbox" checked={item.admissionConfirmed} onChange={(e) => update(index, { admissionConfirmed: e.target.checked })} />
            我已核对该场次及必要入场条件（如门票或预约）
          </label>
          <p className="text-xs leading-5 text-slate-500">记录为用户提供，系统未独立验证；不会替你购买门票或预约。</p>
          <Button type="button" size="sm" variant="outline" onClick={() => onChange(value.filter((_, i) => i !== index))}>移除场次 {index + 1}</Button>
        </fieldset>
      ))}
      <Button className="mt-3" type="button" size="sm" variant="outline" onClick={() => onChange([...value, emptyVisitDraft()])}>添加场次或预约</Button>
    </section>
  );
}

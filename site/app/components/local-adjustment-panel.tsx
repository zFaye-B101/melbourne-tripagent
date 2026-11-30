'use client';

import { useMemo, useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  interpretAndApplyLocalAdjustment,
  type LocalAdjustmentTarget,
} from '@/app/lib/local-adjustment';
import { resolveLocalAdjustmentAdapter } from '@/app/lib/local-adjustment-transport';
import { POIS, type PlannerResult } from '@/app/lib/planner';

/**
 * Result-page local adjustment entry. The model, when configured locally, only
 * returns a structured replace instruction; this component never edits the
 * itinerary itself.
 */
export function LocalAdjustmentPanel({
  onApplied,
  result,
}: {
  onApplied: (next: PlannerResult, message: string) => void;
  result: PlannerResult;
}) {
  const adapter = useMemo(() => resolveLocalAdjustmentAdapter(), []);
  const options = useMemo(
    () =>
      result.days.flatMap((day) =>
        day.stops
          .filter(
            (stop) => !result.request.mustIncludePoiIds.includes(stop.poiId),
          )
          .map((stop) => ({
            value: `${day.day}::${stop.poiId}`,
            label: `第 ${day.day} 天 · ${stop.startTime} · ${POIS.find((poi) => poi.id === stop.poiId)?.nameZh ?? stop.poiId}`,
          })),
      ),
    [result],
  );
  const [targetValue, setTargetValue] = useState(options[0]?.value ?? '');
  const [text, setText] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const selectedValue = options.some((option) => option.value === targetValue)
    ? targetValue
    : (options[0]?.value ?? '');

  async function submit() {
    const effectiveText = adapter ? text.trim() : '换一个';
    if (!selectedValue || !effectiveText) return;
    const [day, ...idParts] = selectedValue.split('::');
    const target: LocalAdjustmentTarget = {
      day: Number(day),
      stopPoiId: idParts.join('::'),
    };
    setBusy(true);
    setMessage('');
    try {
      const outcome = await interpretAndApplyLocalAdjustment(
        { text: effectiveText, result, target },
        adapter,
      );
      if (outcome.ok && outcome.result !== result) {
        onApplied(outcome.result, outcome.message);
        setText('');
      } else {
        setMessage(outcome.message);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      aria-labelledby="local-adjustment-title"
      className="mt-3 border-t border-slate-200 pt-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2
            className="font-semibold text-slate-950"
            id="local-adjustment-title"
          >
            局部修改
          </h2>
        </div>
      </div>

      {options.length === 0 ? (
        <p className="mt-3 text-sm text-slate-600">
          行程里没有可替换的非必去地点。
        </p>
      ) : (
        <div
          className={`mt-3 grid gap-2 ${adapter ? 'sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto]' : 'sm:grid-cols-[minmax(0,1fr)_auto]'} `}
        >
          <label className="text-xs font-medium text-slate-600">
            要改哪里
            <select
              className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-800"
              onChange={(event) => setTargetValue(event.target.value)}
              value={selectedValue}
            >
              {options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          {adapter ? (
            <label className="text-xs font-medium text-slate-600">
              想怎么改
              <input
                className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-800 placeholder:text-slate-600"
                onChange={(event) => setText(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') void submit();
                }}
                placeholder="例如：换一个 / 换成室内"
                value={text}
              />
            </label>
          ) : null}
          <Button
            aria-busy={busy}
            className="h-9 self-end bg-slate-950 text-white hover:bg-slate-800"
            disabled={busy || (adapter ? !text.trim() : false)}
            onClick={() => void submit()}
          >
            {busy ? '调整中…' : adapter ? '调整' : '换一个'}
          </Button>
        </div>
      )}
      {message ? (
        <p className="mt-2 text-xs leading-5 text-slate-600">{message}</p>
      ) : null}
      {!adapter ? (
        <p className="mt-2 text-xs leading-5 text-slate-600">
          更换地点只调整当天；确认后可以撤销，恢复原方案。
        </p>
      ) : null}
    </section>
  );
}

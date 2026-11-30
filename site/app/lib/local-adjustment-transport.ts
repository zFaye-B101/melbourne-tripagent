import {
  buildLocalAdjustmentPrompt,
  parseLocalAdjustmentDraft,
  type LocalAdjustmentAdapter,
  type LocalAdjustmentContext,
} from './local-adjustment';

/**
 * Dev-only local Ollama transport for P1.
 *
 * It is intentionally opt-in through VITE_LOCAL_ADJUSTMENT_URL and only accepts
 * a loopback URL. The public static demo has no model endpoint, so the panel
 * falls back to the deterministic “换一个” path.
 */
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

function loopbackBase(value: string): string | null {
  try {
    const url = new URL(value);
    if (!LOCAL_HOSTS.has(url.hostname)) return null;
    if (url.protocol !== 'http:') return null;
    if (url.pathname !== '/' && url.pathname !== '/api/chat') return null;
    return url.origin;
  } catch {
    return null;
  }
}

function itineraryForPrompt(context: LocalAdjustmentContext): string {
  return context.result.days
    .map((day) => {
      const stops = day.stops
        .map(
          (stop) =>
            `${stop.poiId} | ${stop.startTime}-${stop.endTime}`,
        )
        .join('\n');
      return `Day ${day.day}:\n${stops}`;
    })
    .join('\n\n');
}

export function createOllamaLocalAdjustmentAdapter(options: {
  baseUrl: string;
  model: string;
  numCtx?: number;
  deadlineMs?: number;
}): LocalAdjustmentAdapter | null {
  const base = loopbackBase(options.baseUrl);
  if (!base) return null;
  const deadlineMs = options.deadlineMs ?? 30_000;
  const numCtx = options.numCtx ?? 8_192;

  return {
    async interpret(context) {
      const prompt = `${buildLocalAdjustmentPrompt(context)}\n\n已有行程（只能引用这里的 id）：\n${itineraryForPrompt(context)}`;
      try {
        const response = await fetch(`${base}/api/chat`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          signal: AbortSignal.timeout(deadlineMs),
          body: JSON.stringify({
            model: options.model,
            stream: false,
            think: false,
            format: 'json',
            options: { temperature: 0, num_ctx: numCtx },
            messages: [
              { role: 'system', content: '只输出符合用户给定形状的 JSON。' },
              { role: 'user', content: prompt },
            ],
          }),
        });
        if (!response.ok) return { ok: false, reason: `HTTP ${response.status}` };
        const body = (await response.json()) as {
          message?: { content?: string };
        };
        let parsed: unknown;
        try {
          parsed = JSON.parse(body.message?.content ?? '');
        } catch {
          return { ok: false, reason: 'invalid_json' };
        }
        const draft = parseLocalAdjustmentDraft(parsed);
        return draft ? { ok: true, draft } : { ok: false, reason: 'shape_invalid' };
      } catch {
        return { ok: false, reason: 'provider_unavailable' };
      }
    },
  };
}

/** Resolve only when the developer explicitly configured a local endpoint. */
export function resolveLocalAdjustmentAdapter(): LocalAdjustmentAdapter | null {
  const baseUrl = import.meta.env.VITE_LOCAL_ADJUSTMENT_URL;
  if (!baseUrl) return null;
  return createOllamaLocalAdjustmentAdapter({
    baseUrl,
    model: import.meta.env.VITE_LOCAL_ADJUSTMENT_MODEL ?? 'qwen3:8b',
    deadlineMs: 30_000,
  });
}

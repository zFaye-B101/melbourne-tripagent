import { handleParseRequest } from './index';
import { createDashscopeAdapter, type DashscopeProviderEnv } from './provider-dashscope';
import type { NluDraftAdapter } from '../app/lib/nlu-contract';

export interface SitesEnv extends DashscopeProviderEnv {
  DB: D1Database;
}

// The conditional upsert reserves both limits in one database write, including
// across Worker instances. Failed/unknown provider attempts still consume a slot.
export const RESERVE_AI_CALL_SQL = `
  INSERT INTO ai_usage (day, calls, minute, minute_calls)
  VALUES (?, 1, ?, 1)
  ON CONFLICT(day) DO UPDATE SET
    calls = ai_usage.calls + 1,
    minute = excluded.minute,
    minute_calls = CASE WHEN ai_usage.minute = excluded.minute
      THEN ai_usage.minute_calls + 1 ELSE 1 END
  WHERE ai_usage.calls < 50
    AND (ai_usage.minute <> excluded.minute OR ai_usage.minute_calls < 5)
  RETURNING calls
`;

export async function reserveAiCall(db: D1Database, now = Date.now()): Promise<boolean> {
  const day = new Date(now).toISOString().slice(0, 10);
  const minute = Math.floor(now / 60_000);
  const row = await db.prepare(RESERVE_AI_CALL_SQL).bind(day, minute).first();
  return row !== null;
}

export function handleSitesParse(request: Request, env: SitesEnv): Promise<Response> {
  const unavailable = (code: 'rate_limited' | 'provider_unavailable'): NluDraftAdapter => ({
    async extractDraft() { return { ok: false, code }; },
  });
  return handleParseRequest(request, {
    ALLOWED_ORIGINS: `${new URL(request.url).origin},https://zfaye-b101.github.io`,
  }, {
    deadlineMs: 20_000,
    // Remove only optional assertions unsupported by any source language, then
    // run the existing evidence and semantic validators without bypasses.
    enableOptionalAssertionElision: true,
    resolveAdapter: async () => {
      try {
        if (!env.DB) return unavailable('provider_unavailable');
        if (!await reserveAiCall(env.DB)) return unavailable('rate_limited');
        return createDashscopeAdapter(env);
      } catch {
        return unavailable('provider_unavailable');
      }
    },
  });
}

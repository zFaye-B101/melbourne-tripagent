import type { NluDraftAdapter } from '../app/lib/nlu-contract';
import {
  EXTRACTION_PROMPT,
  normalizeProviderDraft,
  PROMPT_VERSION,
  structuredDraftSchema,
} from './provider-shared';

const DEEPSEEK_URL = 'https://api.deepseek.com/responses';

export interface DeepSeekProviderEnv {
  DEEPSEEK_API_KEY?: string;
  DEEPSEEK_MODEL?: string;
}

export function createDeepSeekAdapter(
  env: DeepSeekProviderEnv,
  fetchImpl: typeof fetch = fetch,
): NluDraftAdapter {
  const callOnce = async (
    input: { text: string; locale: string; datasetVersion: string },
    signal: AbortSignal,
  ) => {
    try {
      const response = await fetchImpl(DEEPSEEK_URL, {
        method: 'POST',
        signal,
        headers: {
          authorization: `Bearer ${env.DEEPSEEK_API_KEY}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          model: env.DEEPSEEK_MODEL,
          max_output_tokens: 4_000,
          reasoning: { effort: 'none' },
          temperature: 0,
          input: [
            {
              role: 'system',
              content: [{ type: 'input_text', text: EXTRACTION_PROMPT }],
            },
            {
              role: 'user',
              content: [{ type: 'input_text', text: input.text }],
            },
          ],
          text: {
            format: {
              type: 'json_schema',
              name: 'trip_request_draft_v2',
              schema: structuredDraftSchema(),
            },
          },
        }),
      });
      if (
        response.status === 401 ||
        response.status === 402 ||
        response.status === 403
      )
        return { ok: false as const, code: 'auth_or_config' as const };
      if (response.status === 400 || response.status === 422)
        return { ok: false as const, code: 'auth_or_config' as const };
      if (response.status === 429)
        return { ok: false as const, code: 'rate_limited' as const };
      if (!response.ok)
        return { ok: false as const, code: 'provider_unavailable' as const };

      const payload = (await response.json()) as {
        status?: unknown;
        error?: unknown;
        output?: Array<{
          type?: unknown;
          content?: Array<{ type?: unknown; text?: unknown }>;
        }>;
      };
      if (payload.status !== 'completed' || payload.error)
        return { ok: false as const, code: 'provider_unavailable' as const };
      const outputText = payload.output
        ?.filter((item) => item.type === 'message')
        .flatMap((item) => item.content ?? [])
        .find(
          (item) =>
            item.type === 'output_text' && typeof item.text === 'string',
        )?.text;
      if (typeof outputText !== 'string')
        return { ok: false as const, code: 'invalid_json' as const };
      let draft: unknown;
      try {
        draft = normalizeProviderDraft(JSON.parse(outputText));
      } catch {
        return { ok: false as const, code: 'invalid_json' as const };
      }
      return {
        ok: true as const,
        draft,
        promptVersion: PROMPT_VERSION,
        datasetVersion: input.datasetVersion,
      };
    } catch {
      if (signal.aborted)
        return { ok: false as const, code: 'deadline_exceeded' as const };
      return { ok: false as const, code: 'provider_unavailable' as const };
    }
  };

  return {
    async extractDraft(input, { signal }) {
      if (!env.DEEPSEEK_API_KEY || !env.DEEPSEEK_MODEL)
        return { ok: false, code: 'auth_or_config' };
      let result = await callOnce(input, signal);
      // 结构化输出偶发 invalid_json，重试一次能显著降低规则回退。
      if (!result.ok && result.code === 'invalid_json')
        result = await callOnce(input, signal);
      return result;
    },
  };
}

import { interpretTripRequest } from '../site/app/lib/nlu-orchestrator';
import { createDashscopeAdapter } from '../site/bff/provider-dashscope';

const inputs = [
  '墨尔本玩 2 天，住 CBD，节奏轻松，艺术优先。',
  '墨尔本玩 2 天，住 CBD，节奏轻松，自然优先。',
  '我在墨尔本市中心住两天，喜欢公园花园，想慢慢逛，不要排太满。',
];
const count = Number(process.argv[2] ?? 1);
for (const [index, rawText] of inputs.slice(0, count).entries()) {
  const started = Date.now();
  const provider = createDashscopeAdapter(process.env);
  const result = await interpretTripRequest({ rawText, sourceFingerprint: `mvp-smoke-${index}`,
    adapter: { async extractDraft(input, options) { const result = await provider.extractDraft(input, options); if (result.ok && process.env.MVP_DEBUG_DRAFT === '1') console.log(JSON.stringify({ draft: result.draft })); return result; } }, deadlineMs: 20_000,
    enableOptionalAssertionElision: true,
    localDiagnostics: { emit: (event) => console.log(JSON.stringify({ validation: event })) } });
  console.log(JSON.stringify({ input: rawText, status: result.status, elapsedMs: Date.now() - started,
    diagnostics: 'diagnostics' in result ? result.diagnostics : null,
    conditions: result.status === 'complete' ? { days: result.request.days, interests: result.request.interests, pace: result.request.pace, origin: result.request.origin.refId } : null }));
  if (result.status !== 'complete' || result.diagnostics.acceptedMode !== 'llm') process.exitCode = 1;
}

import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import { handleSitesParse, reserveAiCall, type SitesEnv } from './sites-runtime';

const databases: DatabaseSync[] = [];
describe('GitHub Pages access to the hosted AI', () => {
  it('accepts the GitHub preflight without a provider call or quota reservation', async () => {
    const response = await handleSitesParse(new Request('https://tripagent-melbourne.zfaye1226.chatgpt.site/v1/trip-requests/parse', {
      method: 'OPTIONS', headers: { Origin: 'https://zfaye-b101.github.io', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' },
    }), {} as SitesEnv);
    expect(response.status).toBe(204);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('https://zfaye-b101.github.io');
    expect(response.headers.get('Access-Control-Allow-Headers')).toBe('content-type');
  });
  it('rejects a different origin before parsing or touching the provider', async () => {
    const response = await handleSitesParse(new Request('https://tripagent-melbourne.zfaye1226.chatgpt.site/v1/trip-requests/parse', {
      method: 'POST', headers: { Origin: 'https://zfaye-b101.github.io.example.com', 'Content-Type': 'application/json' }, body: '{}',
    }), {} as SitesEnv);
    expect(response.status).toBe(403);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });
});
afterEach(() => databases.splice(0).forEach((db) => db.close()));
function database(): D1Database {
  const sqlite = new DatabaseSync(':memory:');
  databases.push(sqlite);
  sqlite.exec('CREATE TABLE ai_usage (day TEXT PRIMARY KEY, calls INTEGER NOT NULL, minute INTEGER NOT NULL, minute_calls INTEGER NOT NULL)');
  // Exercise the production SQL against real SQLite; this small adapter only
  // bridges the D1 binding API used in production to Node's SQLite API.
  return { prepare: (sql: string) => ({ bind: (...args: Array<string | number>) => ({ first: async () => sqlite.prepare(sql).get(...args) ?? null }) }) } as unknown as D1Database;
}
describe('public AI quota', () => {
  it('limits a burst to 5 attempts and allows the next minute', async () => {
    const db = database();
    const now = Date.parse('2026-11-29T12:00:00Z');
    expect(await Promise.all(Array.from({ length: 6 }, () => reserveAiCall(db, now)))).toEqual([true, true, true, true, true, false]);
    expect(await reserveAiCall(db, now + 60_000)).toBe(true);
  });
  it('caps the entire site at 50 attempts per day, then resets next day', async () => {
    const db = database();
    const now = Date.parse('2026-11-29T12:00:00Z');
    for (let i = 0; i < 50; i++) expect(await reserveAiCall(db, now + i * 60_000)).toBe(true);
    expect(await reserveAiCall(db, now + 60 * 60_000)).toBe(false);
    expect(await reserveAiCall(db, now + 24 * 60 * 60_000)).toBe(true);
  });
});

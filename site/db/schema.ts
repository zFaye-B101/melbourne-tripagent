import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const aiUsage = sqliteTable('ai_usage', {
  day: text('day').primaryKey(),
  calls: integer('calls').notNull(),
  minute: integer('minute').notNull(),
  minuteCalls: integer('minute_calls').notNull(),
});

import { sqliteTable, text, integer, uniqueIndex, index } from 'drizzle-orm/sqlite-core';
export const profiles = sqliteTable('profiles', {
  id: text('id').primaryKey(),
  owner: text('owner').notNull().unique(),
  name: text('name').notNull(), role: text('role').notNull(), location: text('location').notNull(),
  offers: text('offers').notNull(), needs: text('needs').notNull(),
  offerNote: text('offer_note').notNull(), needNote: text('need_note').notNull(),
  availability: text('availability').notNull(), linkedin: text('linkedin').notNull(),
  updated: integer('updated').notNull(),
});
export const connections = sqliteTable('connections', {
  id: text('id').primaryKey(), from: text('from_id').notNull().references(()=>profiles.id,{onDelete:'cascade'}),
  to: text('to_id').notNull().references(()=>profiles.id,{onDelete:'cascade'}),
  message: text('message').notNull(), reply: text('reply').notNull().default(''),
  status: text('status').notNull().default('pending'),
  created: integer('created').notNull(),
}, t=>[uniqueIndex('connections_pair').on(t.from,t.to),index('connections_recipient').on(t.to)]);

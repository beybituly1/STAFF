import { sqliteTable, integer, text } from 'drizzle-orm/sqlite-core'
export const workspace = sqliteTable('workspace', {
  id: integer('id').primaryKey(),
  revision: integer('revision').notNull(),
  payload: text('payload').notNull(),
})

// Never include private credentials in the team projection.
export const logins = sqliteTable('staff_login', {
  actor: text('actor').primaryKey(),
  phone: text('phone').notNull().unique(),
  verifier: text('verifier').notNull(),
  // The first pilot predates company registration. Unchanged accounts belong to it.
  companies: text('companies').notNull().default('[1]'),
  backup: text('backup'),
})
export const grants = sqliteTable('staff_grant', {
  digest: text('digest').primaryKey(),
  actor: text('actor').notNull(),
  kind: text('kind').notNull(),
  expires: integer('expires').notNull(),
  proof: text('proof').notNull().default(''),
  attempts: integer('attempts').notNull().default(0),
})
export const passkeys = sqliteTable('staff_passkey', {
  id: text('id').primaryKey(),
  actor: text('actor').notNull(),
  pubkey: text('pubkey').notNull(),
  counter: integer('counter').notNull(),
})

export const arrivals = sqliteTable('staff_arrival', {
  actor: text('actor').primaryKey().notNull(),
  companies: text('companies').notNull(),
  expires: integer('expires').notNull(),
})

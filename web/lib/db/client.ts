// One database connection per server process. SQLite file by default, so the
// app runs with no account and no setup, and the data survives restarts.

import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { createClient, type Client } from '@libsql/client';
import { drizzle, type LibSQLDatabase } from 'drizzle-orm/libsql';
import { migrate } from 'drizzle-orm/libsql/migrator';
import * as schema from './schema';

export type Db = LibSQLDatabase<typeof schema>;

interface Holder {
  url: string;
  client: Client;
  db: Db;
  migrated?: Promise<void>;
}

// Kept on globalThis so Next.js hot reloads in dev reuse the open connection.
const g = globalThis as unknown as { __awasDb?: Holder };

/** `AWAS_DB_URL` overrides the default file, e.g. for tests or a hosted database. */
export function dbUrl(): string {
  return process.env.AWAS_DB_URL ?? 'file:./data/awas.db';
}

function open(): Holder {
  const url = dbUrl();
  if (url.startsWith('file:')) {
    const file = url.slice('file:'.length);
    if (file && !file.startsWith(':memory:')) {
      mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
    }
  }
  const client = createClient({ url });
  return { url, client, db: drizzle(client, { schema }) };
}

function holder(): Holder {
  if (!g.__awasDb || g.__awasDb.url !== dbUrl()) g.__awasDb = open();
  return g.__awasDb;
}

export function db(): Db {
  return holder().db;
}

/** Applies any migrations in `drizzle/` that this database has not seen yet. */
export function ensureMigrated(): Promise<void> {
  const h = holder();
  h.migrated ??= migrate(h.db, {
    migrationsFolder: path.join(process.cwd(), 'drizzle'),
  });
  return h.migrated;
}

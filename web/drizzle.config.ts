import { defineConfig } from 'drizzle-kit';

// `pnpm run db:generate` writes a new migration into drizzle/ after a schema change.
// The app applies pending migrations by itself on start.
export default defineConfig({
  dialect: 'sqlite',
  schema: './lib/db/schema.ts',
  out: './drizzle',
  dbCredentials: {
    url: process.env.AWAS_DB_URL ?? 'file:./data/awas.db',
  },
});

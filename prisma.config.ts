import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // Supabase transaction pooling URL — used for all runtime queries
    url: process.env.DATABASE_URL,
  },
});

// NOTE: For Supabase migrations, the DIRECT_URL (non-pooled connection) is
// required. Set DATABASE_URL to the direct URL when running migrations:
//   DATABASE_URL=$DIRECT_URL npx prisma migrate deploy
// This is handled by the deploy script in package.json (see scripts.migrate).

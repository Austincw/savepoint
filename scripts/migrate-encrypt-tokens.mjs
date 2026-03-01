/**
 * One-time migration: encrypt any plaintext PSN OAuth tokens in the database.
 *
 * Usage:
 *   node -e "require('dotenv').config({path:'.env.local'})" scripts/migrate-encrypt-tokens.mjs
 *   OR (simpler):
 *   node --env-file=.env.local scripts/migrate-encrypt-tokens.mjs
 *
 * Safe to run multiple times — already-encrypted tokens are skipped.
 * Run this before deploying the token-crypto changes to production.
 */

import { createCipheriv, createHmac, randomBytes } from "crypto";
import pg from "pg";

const { Client } = pg;

const PREFIX     = "v1:";
const ALGORITHM  = "aes-256-gcm";
const IV_BYTES   = 12;

function getDerivedKey() {
  const explicit = process.env.TOKEN_ENCRYPTION_KEY;
  if (explicit) {
    if (explicit.length !== 64) throw new Error("TOKEN_ENCRYPTION_KEY must be 64 hex chars.");
    return Buffer.from(explicit, "hex");
  }
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET or TOKEN_ENCRYPTION_KEY must be set.");
  return createHmac("sha256", secret).update("savepoint-token-encryption-v1").digest();
}

function encryptToken(plaintext) {
  const key        = getDerivedKey();
  const iv         = randomBytes(IV_BYTES);
  const cipher     = createCipheriv(ALGORITHM, key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag    = cipher.getAuthTag();
  return `${PREFIX}${iv.toString("hex")}:${authTag.toString("hex")}:${ciphertext.toString("hex")}`;
}

async function main() {
  // Use DIRECT_URL for migration (bypasses pgBouncer)
  const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DIRECT_URL or DATABASE_URL must be set.");

  const client = new Client({ connectionString });
  await client.connect();
  console.log("Connected to database.");

  // Find all PSN platform accounts that have tokens not yet encrypted
  const { rows } = await client.query(
    `SELECT id, "accessToken", "refreshToken"
     FROM "PlatformAccount"
     WHERE platform = 'PSN'
       AND ("accessToken" IS NOT NULL OR "refreshToken" IS NOT NULL)`
  );

  console.log(`Found ${rows.length} PSN account(s) to inspect.`);

  let migrated = 0;
  let skipped  = 0;

  for (const row of rows) {
    const needsUpdate =
      (row.accessToken  && !row.accessToken.startsWith(PREFIX)) ||
      (row.refreshToken && !row.refreshToken.startsWith(PREFIX));

    if (!needsUpdate) {
      skipped++;
      continue;
    }

    const newAccessToken  = row.accessToken  && !row.accessToken.startsWith(PREFIX)
      ? encryptToken(row.accessToken)
      : row.accessToken;

    const newRefreshToken = row.refreshToken && !row.refreshToken.startsWith(PREFIX)
      ? encryptToken(row.refreshToken)
      : row.refreshToken;

    await client.query(
      `UPDATE "PlatformAccount"
       SET "accessToken" = $1, "refreshToken" = $2
       WHERE id = $3`,
      [newAccessToken, newRefreshToken, row.id]
    );

    migrated++;
    console.log(`  Encrypted tokens for account ${row.id}`);
  }

  await client.end();

  console.log(`\nDone. Migrated: ${migrated}, Already encrypted (skipped): ${skipped}`);
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});

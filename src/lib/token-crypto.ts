/**
 * AES-256-GCM token encryption for PSN OAuth tokens stored in the database.
 *
 * Key derivation:
 *   - If TOKEN_ENCRYPTION_KEY is set (64 hex chars = 32 bytes), use it directly.
 *   - Otherwise derive a purpose-specific 32-byte key from AUTH_SECRET via HMAC-SHA256.
 *     This produces a different key than the one used for JWT signing.
 *
 * Stored format: "v1:<iv_hex>:<authTag_hex>:<ciphertext_hex>"
 *   - v1 prefix allows future algorithm upgrades
 *   - 12-byte random IV per encryption (GCM recommended size)
 *   - 16-byte GCM auth tag (tamper detection)
 *
 * Legacy compatibility:
 *   - If a stored value does not start with "v1:", it is treated as plaintext
 *     and returned as-is. This allows a graceful migration of existing data
 *     via the migration script without a hard cutover.
 */

import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "crypto";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES   = 12; // 96-bit IV — GCM standard
const PREFIX     = "v1:";

function getDerivedKey(): Buffer {
  const explicit = process.env.TOKEN_ENCRYPTION_KEY;
  if (explicit) {
    if (explicit.length !== 64) {
      throw new Error("TOKEN_ENCRYPTION_KEY must be exactly 64 hex characters (32 bytes).");
    }
    return Buffer.from(explicit, "hex");
  }

  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    throw new Error("AUTH_SECRET (or TOKEN_ENCRYPTION_KEY) must be set to encrypt platform tokens.");
  }

  // Derive a purpose-specific key so it's distinct from the JWT signing key
  return createHmac("sha256", secret)
    .update("savepoint-token-encryption-v1")
    .digest();
}

/** Encrypt a plaintext token. Returns the "v1:..." encoded string to store in the DB. */
export function encryptToken(plaintext: string): string {
  const key        = getDerivedKey();
  const iv         = randomBytes(IV_BYTES);
  const cipher     = createCipheriv(ALGORITHM, key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag    = cipher.getAuthTag();

  return `${PREFIX}${iv.toString("hex")}:${authTag.toString("hex")}:${ciphertext.toString("hex")}`;
}

/** Decrypt a stored token. Handles both encrypted ("v1:...") and legacy plaintext values. */
export function decryptToken(stored: string): string {
  if (!stored.startsWith(PREFIX)) {
    // Legacy plaintext — return as-is until migrated
    return stored;
  }

  const payload = stored.slice(PREFIX.length);
  const parts   = payload.split(":");

  if (parts.length !== 3) {
    throw new Error("Malformed encrypted token: unexpected format.");
  }

  const [ivHex, authTagHex, ciphertextHex] = parts;
  const key        = getDerivedKey();
  const iv         = Buffer.from(ivHex, "hex");
  const authTag    = Buffer.from(authTagHex, "hex");
  const ciphertext = Buffer.from(ciphertextHex, "hex");

  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  return decipher.update(ciphertext).toString("utf8") + decipher.final("utf8");
}

/** Returns true if the stored value is already in our encrypted format. */
export function isEncryptedToken(stored: string): boolean {
  return stored.startsWith(PREFIX);
}

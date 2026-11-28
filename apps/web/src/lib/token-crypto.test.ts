import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { decryptToken, encryptToken, isEncryptedToken } from "./token-crypto";

describe("token encryption (AES-256-GCM)", () => {
  beforeEach(() => {
    vi.stubEnv("TOKEN_ENCRYPTION_KEY", "");
    vi.stubEnv("AUTH_SECRET", "test-auth-secret-for-unit-tests");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("round-trips a token", () => {
    const stored = encryptToken("psn-refresh-token-123");
    expect(isEncryptedToken(stored)).toBe(true);
    expect(stored).not.toContain("psn-refresh-token-123");
    expect(decryptToken(stored)).toBe("psn-refresh-token-123");
  });

  it("uses a fresh IV for every encryption", () => {
    expect(encryptToken("same")).not.toBe(encryptToken("same"));
  });

  it("rejects ciphertext that has been tampered with", () => {
    const [prefix, iv, tag, ciphertext] = encryptToken("secret").split(":");
    const flipped = (parseInt(ciphertext[0], 16) ^ 1).toString(16) + ciphertext.slice(1);
    expect(() => decryptToken([prefix, iv, tag, flipped].join(":"))).toThrow();
  });

  it("cannot be decrypted with a different key", () => {
    const stored = encryptToken("secret");
    vi.stubEnv("AUTH_SECRET", "a-different-secret");
    expect(() => decryptToken(stored)).toThrow();
  });

  it("passes legacy plaintext values through unchanged", () => {
    expect(isEncryptedToken("legacy-plaintext")).toBe(false);
    expect(decryptToken("legacy-plaintext")).toBe("legacy-plaintext");
  });

  it("rejects malformed encrypted values", () => {
    expect(() => decryptToken("v1:only-two:parts")).toThrow(/Malformed/);
  });

  it("uses an explicit 32-byte key when provided", () => {
    vi.stubEnv("TOKEN_ENCRYPTION_KEY", "ab".repeat(32));
    expect(decryptToken(encryptToken("secret"))).toBe("secret");
  });

  it("refuses an explicit key of the wrong length", () => {
    vi.stubEnv("TOKEN_ENCRYPTION_KEY", "abcd");
    expect(() => encryptToken("secret")).toThrow(/64 hex characters/);
  });

  it("refuses to run without any key material", () => {
    vi.stubEnv("AUTH_SECRET", "");
    expect(() => encryptToken("secret")).toThrow(/must be set/);
  });
});

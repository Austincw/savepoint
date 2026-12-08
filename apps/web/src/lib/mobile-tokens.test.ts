import { createHash } from "node:crypto";
import { jwtVerify } from "jose";
import { beforeEach, describe, expect, it, vi } from "vitest";

// In-memory stand-in for the two Prisma models these functions touch.
const db = vi.hoisted(() => ({
  refreshTokens: new Map<string, { userId: string; tokenHash: string; expiresAt: Date }>(),
  users: new Map<string, { id: string; email: string | null; username: string | null; displayName: string | null; name: string | null }>(),
}));

vi.mock("./prisma", () => {
  const prisma = {
    $queryRaw: async () => [],
    $transaction: async (run: (tx: unknown) => unknown): Promise<unknown> => run(prisma),
    mobileRefreshToken: {
      create: async ({ data }: { data: { userId: string; tokenHash: string; expiresAt: Date } }) => {
        db.refreshTokens.set(data.tokenHash, data);
        return data;
      },
      findUnique: async ({ where }: { where: { tokenHash: string } }) => db.refreshTokens.get(where.tokenHash) ?? null,
      deleteMany: async ({ where }: { where: { userId?: string; tokenHash?: string } }) => {
        let count = 0;
        for (const [hash, row] of db.refreshTokens) {
          if (row.userId === where.userId || hash === where.tokenHash) {
            db.refreshTokens.delete(hash);
            count++;
          }
        }
        return { count };
      },
    },
    user: {
      findUnique: async ({ where }: { where: { id: string } }) => db.users.get(where.id) ?? null,
    },
  };
  return { prisma };
});

import {
  issueMobileTokens,
  issueRefreshToken,
  revokeAllRefreshTokens,
  rotateRefreshToken,
  signAccessToken,
} from "./mobile-tokens";

const SECRET = "test-auth-secret-for-unit-tests";
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const payload = { id: "user-1", email: "player@example.com", username: "player", displayName: "Player One" };

beforeEach(() => {
  vi.stubEnv("AUTH_SECRET", SECRET);
  db.refreshTokens.clear();
  db.users.clear();
  db.users.set("user-1", { ...payload, name: null });
});

describe("access tokens", () => {
  it("are HS256 JWTs carrying the user claims and an expiry", async () => {
    const token = await signAccessToken(payload);
    const { payload: claims, protectedHeader } = await jwtVerify(token, new TextEncoder().encode(SECRET));
    expect(protectedHeader.alg).toBe("HS256");
    expect(claims).toMatchObject(payload);
    expect(claims.exp! - claims.iat!).toBe(15 * 24 * 60 * 60);
  });

  it("fail verification with the wrong secret", async () => {
    const token = await signAccessToken(payload);
    await expect(jwtVerify(token, new TextEncoder().encode("wrong-secret"))).rejects.toThrow();
  });
});

describe("refresh tokens", () => {
  it("are stored only as a SHA-256 hash", async () => {
    const raw = await issueRefreshToken("user-1");
    expect(db.refreshTokens.has(raw)).toBe(false);
    expect(db.refreshTokens.get(sha256(raw))?.userId).toBe("user-1");
  });

  it("rotate on use: the old token stops working and a new pair is issued", async () => {
    const { refreshToken } = await issueMobileTokens(payload);
    const rotated = await rotateRefreshToken(refreshToken);

    expect(rotated?.user).toEqual(payload);
    expect(rotated?.refreshToken).not.toBe(refreshToken);
    expect(db.refreshTokens.has(sha256(refreshToken))).toBe(false);
    expect(db.refreshTokens.has(sha256(rotated!.refreshToken))).toBe(true);

    // Replaying the old token must fail.
    expect(await rotateRefreshToken(refreshToken)).toBeNull();
  });

  it("reject unknown tokens", async () => {
    expect(await rotateRefreshToken("not-a-real-token")).toBeNull();
  });

  it("reject and clean up expired tokens", async () => {
    const raw = await issueRefreshToken("user-1");
    db.refreshTokens.get(sha256(raw))!.expiresAt = new Date(Date.now() - 1000);

    expect(await rotateRefreshToken(raw)).toBeNull();
    expect(db.refreshTokens.has(sha256(raw))).toBe(false);
  });

  it("are all revoked on logout", async () => {
    await issueRefreshToken("user-1");
    await issueRefreshToken("user-1");
    await revokeAllRefreshTokens("user-1");
    expect(db.refreshTokens.size).toBe(0);
  });
});

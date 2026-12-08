import { createHash } from "crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const prisma = {
    user: { findUnique: vi.fn(), update: vi.fn() },
    verificationToken: { findFirst: vi.fn(), deleteMany: vi.fn(), create: vi.fn() },
    mobileRefreshToken: { deleteMany: vi.fn() },
    $transaction: vi.fn(),
    $queryRaw: vi.fn(),
  };
  return { prisma };
});

vi.mock("./prisma", () => ({ prisma: mocks.prisma }));

import { createPasswordResetToken, resetPassword } from "./password-reset";
import { isSessionRevoked } from "./session-revocation";

const { prisma } = mocks;
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

beforeEach(() => {
  vi.resetAllMocks();
  prisma.$transaction.mockImplementation(async (arg) =>
    typeof arg === "function" ? arg(prisma) : Promise.all(arg)
  );
});

describe("createPasswordResetToken", () => {
  it("returns null and stores nothing for an unknown email", async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    expect(await createPasswordResetToken("nobody@example.com")).toBeNull();
    expect(prisma.verificationToken.create).not.toHaveBeenCalled();
  });

  it("replaces older links and stores only a hash", async () => {
    prisma.user.findUnique.mockResolvedValue({ id: "u1" });

    const raw = await createPasswordResetToken("a@example.com");

    expect(prisma.verificationToken.deleteMany).toHaveBeenCalledWith({
      where: { identifier: "password-reset:u1" },
    });
    const { data } = prisma.verificationToken.create.mock.calls[0][0];
    expect(data.token).toBe(sha256(raw!));
    expect(data.token).not.toBe(raw);
    expect(data.expires.getTime()).toBeGreaterThan(Date.now());
  });
});

describe("resetPassword", () => {
  const found = { identifier: "password-reset:u1" };

  it("rejects an unknown or expired link", async () => {
    prisma.verificationToken.findFirst.mockResolvedValue(null);

    expect(await resetPassword("bad", "new-password")).toBe(false);
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.verificationToken.findFirst.mock.calls[0][0].where.expires.gt).toBeInstanceOf(Date);
  });

  it("rejects a link another request has just used", async () => {
    prisma.verificationToken.findFirst.mockResolvedValue(found);
    prisma.verificationToken.deleteMany.mockResolvedValue({ count: 0 });

    expect(await resetPassword("raw", "new-password")).toBe(false);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("takes the timestamp only after locking the user", async () => {
    prisma.verificationToken.findFirst.mockResolvedValue(found);
    prisma.verificationToken.deleteMany.mockResolvedValue({ count: 1 });
    let lockedAt = 0;
    prisma.$queryRaw.mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 20)); // another transaction holds the lock
      lockedAt = Date.now();
    });

    await resetPassword("raw", "new-password");

    const { data } = prisma.user.update.mock.calls[0][0];
    expect(data.passwordChangedAt.getTime()).toBeGreaterThanOrEqual(lockedAt);
    expect(lockedAt).toBeGreaterThan(0);
  });

  it("sets the password and revokes mobile refresh tokens", async () => {
    prisma.verificationToken.findFirst.mockResolvedValue(found);
    prisma.verificationToken.deleteMany.mockResolvedValue({ count: 1 });

    expect(await resetPassword("raw", "new-password")).toBe(true);
    const { where, data } = prisma.user.update.mock.calls[0][0];
    expect(where).toEqual({ id: "u1" });
    expect(data.passwordHash).not.toContain("new-password");
    expect(data.passwordChangedAt).toBeInstanceOf(Date);
    expect(prisma.mobileRefreshToken.deleteMany).toHaveBeenCalledWith({ where: { userId: "u1" } });
  });
});

describe("isSessionRevoked", () => {
  const changedAt = new Date("2026-01-02T00:00:00Z");

  it("revokes only logins from before the password changed", async () => {
    prisma.user.findUnique.mockResolvedValue({ passwordChangedAt: changedAt });

    expect(await isSessionRevoked("u1", changedAt.getTime() - 1000)).toBe(true);
    expect(await isSessionRevoked("u1", changedAt.getTime() + 1000)).toBe(false);
  });

  it("keeps sessions for users who never reset", async () => {
    prisma.user.findUnique.mockResolvedValue({ passwordChangedAt: null });

    expect(await isSessionRevoked("u1", 0)).toBe(false);
  });
});

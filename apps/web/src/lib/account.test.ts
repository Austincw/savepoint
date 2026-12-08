import bcrypt from "bcryptjs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  prisma: {
    user: { findUnique: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
    verificationToken: { deleteMany: vi.fn() },
    mobileRefreshToken: { deleteMany: vi.fn() },
    $transaction: vi.fn(),
    $queryRaw: vi.fn(),
  },
}));

vi.mock("./prisma", () => ({ prisma: mocks.prisma }));

import { changeEmail, changePassword } from "./account";

const { prisma } = mocks;
const passwordHash = bcrypt.hashSync("right-password", 4);
const withPassword = { email: "old@example.com", passwordHash };
const socialOnly = { email: "old@example.com", passwordHash: null };

beforeEach(() => {
  vi.resetAllMocks();
  prisma.$transaction.mockImplementation(async (arg) =>
    typeof arg === "function" ? arg(prisma) : Promise.all(arg)
  );
});

describe("changeEmail", () => {
  const input = { newEmail: "new@example.com", currentPassword: "right-password" };

  it.each([
    ["a wrong password", withPassword, { ...input, currentPassword: "nope" }, null],
    ["an account with no password", socialOnly, input, null],
    ["an address another account uses", withPassword, input, { id: "other" }],
  ])("rejects %s", async (_label, user, values, taken) => {
    prisma.user.findUnique.mockResolvedValue(user);
    prisma.user.findFirst.mockResolvedValue(taken);

    expect((await changeEmail("u1", values)).success).toBe(false);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("updates the address and cancels pending reset links", async () => {
    prisma.user.findUnique.mockResolvedValue(withPassword);

    expect(await changeEmail("u1", input)).toEqual({ success: true });
    expect(prisma.user.update.mock.calls[0][0].data).toEqual({ email: "new@example.com", emailVerified: null });
    expect(prisma.verificationToken.deleteMany).toHaveBeenCalledWith({
      where: { identifier: "password-reset:u1" },
    });
  });
});

describe("changePassword", () => {
  const now = () => Date.now();

  it("requires the current password", async () => {
    prisma.user.findUnique.mockResolvedValue(withPassword);

    const result = await changePassword("u1", { currentPassword: "nope", newPassword: "next-password", signedInAt: now() });

    expect(result.success).toBe(false);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("revokes other sessions and mobile tokens", async () => {
    prisma.user.findUnique.mockResolvedValue(withPassword);

    await changePassword("u1", { currentPassword: "right-password", newPassword: "next-password", signedInAt: 0 });

    expect(prisma.user.update.mock.calls[0][0].data.passwordChangedAt).toBeInstanceOf(Date);
    expect(prisma.mobileRefreshToken.deleteMany).toHaveBeenCalledWith({ where: { userId: "u1" } });
  });

  it("lets a social account set a password only after a recent sign-in", async () => {
    prisma.user.findUnique.mockResolvedValue(socialOnly);

    const stale = await changePassword("u1", { newPassword: "next-password", signedInAt: now() - 11 * 60 * 1000 });
    expect(stale.success).toBe(false);
    expect(prisma.user.update).not.toHaveBeenCalled();

    expect(await changePassword("u1", { newPassword: "next-password", signedInAt: now() })).toEqual({ success: true });
  });
});

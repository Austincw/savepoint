import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  userFind: vi.fn(),
  prefFind: vi.fn(),
  push: vi.fn(),
  suppress: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    notification: { create: mocks.create },
    user: { findUnique: mocks.userFind },
    notificationPreference: { findUnique: mocks.prefFind },
  },
}));
vi.mock("@/server/queries/safety", () => ({ shouldSuppressNotification: mocks.suppress }));
vi.mock("@/lib/push-notifications", () => ({ sendPushNotification: mocks.push }));

import { createNotification } from "./notifications";

const input = {
  recipientId: "r1",
  actorId: "a1",
  actorName: "Alex",
  type: "REVIEW_LIKED",
  message: "liked your review",
  linkUrl: "/reviews/x",
};

describe("createNotification", () => {
  beforeEach(() => {
    Object.values(mocks).forEach((m) => m.mockReset());
    mocks.userFind.mockResolvedValue({ expoPushToken: "ExponentPushToken[abc]" });
    mocks.prefFind.mockResolvedValue(null); // no row = defaults
    mocks.create.mockResolvedValue({});
    mocks.suppress.mockResolvedValue(false);
  });

  it("with no saved preferences, creates the notification and pushes (unchanged behavior)", async () => {
    await createNotification(input);

    expect(mocks.create).toHaveBeenCalledTimes(1);
    expect(mocks.push).toHaveBeenCalledTimes(1);
  });

  it("never notifies someone about their own action", async () => {
    await createNotification({ ...input, actorId: "r1" });

    expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it("looks up the preference for this recipient and this type", async () => {
    await createNotification(input);

    expect(mocks.prefFind).toHaveBeenCalledWith({
      where: { userId_type: { userId: "r1", type: "REVIEW_LIKED" } },
      select: { inApp: true, push: true },
    });
  });

  it("in-app off: no notification row is created, so it never counts toward the bell", async () => {
    mocks.prefFind.mockResolvedValue({ inApp: false, push: true });

    await createNotification(input);

    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("push off: the row is still created but no push is sent", async () => {
    mocks.prefFind.mockResolvedValue({ inApp: true, push: false });

    await createNotification(input);

    expect(mocks.create).toHaveBeenCalledTimes(1);
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it("the channels are independent: in-app off still pushes when push is on", async () => {
    mocks.prefFind.mockResolvedValue({ inApp: false, push: true });

    await createNotification(input);

    expect(mocks.push).toHaveBeenCalledTimes(1);
  });

  it("both off: nothing happens at all", async () => {
    mocks.prefFind.mockResolvedValue({ inApp: false, push: false });

    await createNotification(input);

    expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it("does not push when the recipient has no push token", async () => {
    mocks.userFind.mockResolvedValue({ expoPushToken: null });

    await createNotification(input);

    expect(mocks.create).toHaveBeenCalledTimes(1);
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it("ignores an unknown type instead of writing it", async () => {
    await createNotification({ ...input, type: "ADMIN_ALERT" });

    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("blocked either way, or muted by the recipient: nothing is created and nothing is pushed", async () => {
    mocks.suppress.mockResolvedValue(true);

    await createNotification(input);

    expect(mocks.suppress).toHaveBeenCalledWith("r1", "a1");
    expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.push).not.toHaveBeenCalled();
  });
});

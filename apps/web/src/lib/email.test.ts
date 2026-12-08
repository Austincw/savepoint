import { beforeEach, describe, expect, it, vi } from "vitest";

const send = vi.hoisted(() => vi.fn());
vi.mock("resend", () => ({
  Resend: class {
    emails = { send };
  },
}));
vi.mock("./prisma", () => ({ prisma: {} }));

import { sendEmail } from "./email";

const message = { from: "a@example.com", to: "b@example.com", subject: "s", text: "t" };

describe("sendEmail", () => {
  beforeEach(() => vi.stubEnv("RESEND_API_KEY", "test-key"));

  it("throws when Resend rejects the message", async () => {
    send.mockResolvedValue({ data: null, error: { message: "not allowed" } });
    await expect(sendEmail(message)).rejects.toThrow("not allowed");
  });

  it("resolves when the message is accepted", async () => {
    send.mockResolvedValue({ data: { id: "1" }, error: null });
    await expect(sendEmail(message)).resolves.toBeUndefined();
  });
});

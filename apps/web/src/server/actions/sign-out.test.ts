import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ signOut: vi.fn(), redirect: vi.fn() }));

vi.mock("@/lib/auth", () => ({ signOut: mocks.signOut }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));

import { signOutAction } from "./sign-out";

describe("signOutAction", () => {
  beforeEach(() => vi.resetAllMocks());

  it("clears the session without letting Auth.js pick the redirect target", async () => {
    await signOutAction();

    // Auth.js builds absolute redirect URLs from AUTH_URL/NEXTAUTH_URL, which on a
    // preview deployment can point at production.
    expect(mocks.signOut).toHaveBeenCalledWith({ redirect: false });
  });

  it("then redirects with a relative path so the user stays on the current host", async () => {
    await signOutAction();

    expect(mocks.redirect).toHaveBeenCalledWith("/");
    expect(mocks.signOut.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.redirect.mock.invocationCallOrder[0]
    );
  });
});

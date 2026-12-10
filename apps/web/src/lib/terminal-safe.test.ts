import { describe, expect, it } from "vitest";
import { terminalSafe } from "./terminal-safe";

describe("terminalSafe", () => {
  it("leaves ordinary text, including accents and emoji, alone", () => {
    expect(terminalSafe("Héllo wörld 🎮 — fine")).toBe("Héllo wörld 🎮 — fine");
  });

  it("escapes the terminal escape character and other control codes", () => {
    expect(terminalSafe("a\u001b[31mred\u001b[0m")).toBe("a\\u001b[31mred\\u001b[0m");
    expect(terminalSafe("bell\u0007")).toBe("bell\\u0007");
  });

  it("escapes newlines and tabs so one value cannot fake extra lines", () => {
    expect(terminalSafe("one\ntwo\r\nthree\tx")).toBe("one\\u000atwo\\u000d\\u000athree\\u0009x");
  });

  it("escapes C1 controls, line separators and bidirectional overrides", () => {
    expect(terminalSafe(String.fromCharCode(0x9b) + "31m")).toBe("\\u009b31m");
    expect(terminalSafe("a" + String.fromCharCode(0x2028) + "b")).toBe("a\\u2028b");
    expect(terminalSafe(String.fromCharCode(0x202e) + "evil")).toBe("\\u202eevil");
    expect(terminalSafe(String.fromCharCode(0x2066) + "x" + String.fromCharCode(0x2069))).toBe("\\u2066x\\u2069");
  });

  it("handles non-strings and null safely", () => {
    expect(terminalSafe(null)).toBe("");
    expect(terminalSafe(undefined)).toBe("");
    expect(terminalSafe({ body: "a\u001b" })).toBe('{"body":"a\\u001b"}');
  });
});

import { describe, expect, it } from "vitest";
import { callbackErrorKey, cleanCode, codeLooksRight, friendlyAuthError, passwordProblem, safeNext } from "./authFlow";

describe("safeNext", () => {
  it("keeps same-site paths with query and hash", () => {
    expect(safeNext("/portal/files?x=1#top")).toBe("/portal/files?x=1#top");
    expect(safeNext("/settings?s=account")).toBe("/settings?s=account");
  });
  it("falls back for anything that could leave the site", () => {
    for (const bad of ["//evil.com", "https://evil.com", "/\\evil.com", "\\\\evil.com", "javascript:alert(1)", "evil.com", "/\tfoo", "/\r\nfoo", "", null, undefined])
      expect(safeNext(bad)).toBe("/");
  });
  it("never sends people back to sign-in pages", () => {
    expect(safeNext("/login")).toBe("/");
    expect(safeNext("/auth/callback?next=/x")).toBe("/");
    expect(safeNext("/login?next=//evil.com", "/home")).toBe("/home");
  });
});

describe("codes", () => {
  it("accepts 6 to 8 digits, ignoring spaces", () => {
    expect(codeLooksRight("123456")).toBe(true);
    expect(codeLooksRight("1234 5678")).toBe(true);
    expect(codeLooksRight("12345")).toBe(false);
    expect(cleanCode("12 34 56 78 9")).toBe("12345678");
  });
});

describe("passwordProblem", () => {
  it("needs 12+ characters and a matching confirmation", () => {
    expect(passwordProblem("short")).toMatch(/12/);
    expect(passwordProblem("correct horse battery", "correct horse battery")).toBeNull();
    expect(passwordProblem("correct horse battery", "correct horse batter")).toMatch(/match/);
  });
});

describe("errors", () => {
  it("maps Supabase messages to plain words", () => {
    expect(friendlyAuthError({ message: "Invalid login credentials" })).toMatch(/don't match/);
    expect(friendlyAuthError({ message: "Token has expired or is invalid", code: "otp_expired" })).toMatch(/expired/);
    expect(friendlyAuthError({ message: "Unsupported provider: provider is not enabled" })).toMatch(/Microsoft/);
  });
  it("sorts callback errors", () => {
    expect(callbackErrorKey("server_error", "Database error saving new user")).toBe("microsoft_no_account");
    expect(callbackErrorKey("validation_failed", "Unsupported provider: provider is not enabled")).toBe("microsoft_off");
    expect(callbackErrorKey("access_denied", "Email link is invalid or has expired")).toBe("link");
    expect(callbackErrorKey("access_denied", "The user cancelled")).toBe("microsoft");
  });
});

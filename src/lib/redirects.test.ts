import { describe, expect, it } from "vitest";
import { homePathForRole, resolvePostLoginPath, safeRedirectPath } from "./redirects";

describe("safeRedirectPath", () => {
  it("keeps same-origin paths, including query and hash", () => {
    expect(safeRedirectPath("/appointments?status=ACTIVE")).toBe("/appointments?status=ACTIVE");
    expect(safeRedirectPath("/manage/demo/overview#queue")).toBe("/manage/demo/overview#queue");
  });

  it("falls back for missing values", () => {
    expect(safeRedirectPath(null)).toBe("/dashboard");
    expect(safeRedirectPath(undefined, "/login")).toBe("/login");
  });

  it("rejects absolute and protocol-relative URLs", () => {
    expect(safeRedirectPath("https://evil.example/phish")).toBe("/dashboard");
    expect(safeRedirectPath("//evil.example/phish")).toBe("/dashboard");
  });

  it("rejects backslash-normalized and encoded tricks", () => {
    expect(safeRedirectPath("/\\evil.example")).toBe("/dashboard");
    expect(safeRedirectPath("/%5Cevil.example")).toBe("/dashboard");
    expect(safeRedirectPath("/%2F%2Fevil.example")).toBe("/dashboard");
  });

  it("rejects non-path values", () => {
    expect(safeRedirectPath("javascript:alert(1)")).toBe("/dashboard");
    expect(safeRedirectPath("dashboard")).toBe("/dashboard");
  });
});

describe("resolvePostLoginPath", () => {
  it("sends platform administrators to the platform console by default", () => {
    expect(homePathForRole(true)).toBe("/platform/overview");
    expect(resolvePostLoginPath(null, true)).toBe("/platform/overview");
    expect(resolvePostLoginPath(undefined, true)).toBe("/platform/overview");
  });

  it("sends normal users to the customer dashboard by default", () => {
    expect(homePathForRole(false)).toBe("/dashboard");
    expect(resolvePostLoginPath(null, false)).toBe("/dashboard");
  });

  it("honors an explicit safe next destination for any role", () => {
    expect(resolvePostLoginPath("/manage/acme/overview", true)).toBe("/manage/acme/overview");
    expect(resolvePostLoginPath("/platform/users", false)).toBe("/platform/users");
    expect(resolvePostLoginPath("/dashboard", true)).toBe("/dashboard");
    expect(resolvePostLoginPath("/book/acme?service=1", false)).toBe("/book/acme?service=1");
  });

  it("falls back to the role home for unsafe next values", () => {
    expect(resolvePostLoginPath("https://evil.example/phish", true)).toBe("/platform/overview");
    expect(resolvePostLoginPath("//evil.example", false)).toBe("/dashboard");
    expect(resolvePostLoginPath("/%2F%2Fevil.example", true)).toBe("/platform/overview");
  });

  it("never bounces a signed-in user back to an auth page (no loops)", () => {
    expect(resolvePostLoginPath("/login", true)).toBe("/platform/overview");
    expect(resolvePostLoginPath("/signup?next=/dashboard", false)).toBe("/dashboard");
    expect(resolvePostLoginPath("/forgot-password", true)).toBe("/platform/overview");
  });
});

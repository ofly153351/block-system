import { describe, expect, it } from "vitest";
import { loginFormSchema, loginSchema, registerFormSchema, registerSchema } from "../../features/auth/schemas";

describe("authentication input schemas", () => {
  it("requires matching passwords and accepted terms in the registration form", () => {
    const result = registerFormSchema.safeParse({
      name: "Riley",
      email: "riley@example.com",
      password: "secure-pass-9",
      confirmPassword: "different-pass-9",
      termsAccepted: false,
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.map((issue) => issue.path[0])).toEqual(expect.arrayContaining(["confirmPassword", "termsAccepted"]));
    }
  });

  it("accepts a username as the login identifier", () => {
    expect(loginFormSchema.safeParse({ identifier: "Riley Editor", password: "12345678", remember: false }).success).toBe(true);
  });

  it("accepts an email address as the login identifier", () => {
    expect(loginFormSchema.safeParse({ identifier: "riley@example.com", password: "12345678", remember: false }).success).toBe(true);
  });

  it("normalizes registration name and email", () => {
    const parsed = registerSchema.parse({
      name: "  Riley Editor  ",
      email: "  RILEY@Example.COM ",
      password: "secure-pass-9",
      termsAccepted: true,
    });

    expect(parsed.name).toBe("Riley Editor");
    expect(parsed.email).toBe("riley@example.com");
  });

  it("rejects attempts to assign a role during registration", () => {
    const parsed = registerSchema.safeParse({
      name: "Riley Editor",
      email: "riley@example.com",
      password: "secure-pass-9",
      role: "superadmin",
    });

    expect(parsed.success).toBe(false);
  });

  it("rejects passwords that do not satisfy the registration policy", () => {
    const parsed = registerSchema.safeParse({
      name: "Riley Editor",
      email: "riley@example.com",
      password: "onlyletters",
      termsAccepted: true,
    });

    expect(parsed.success).toBe(false);
    if (!parsed.success) expect(parsed.error.issues.map((issue) => issue.path[0])).toContain("password");
  });

  it("rejects a password longer than bcrypt's UTF-8 input limit", () => {
    const parsed = registerSchema.safeParse({
      name: "Riley Editor",
      email: "riley@example.com",
      password: `${"é".repeat(37)}1!`,
      termsAccepted: true,
    });

    expect(parsed.success).toBe(false);
  });

  it("accepts the remember-session choice only as a boolean", () => {
    expect(loginSchema.safeParse({ identifier: "riley@example.com", password: "valid-password-9", remember: true }).success).toBe(true);
    expect(loginSchema.safeParse({ identifier: "riley@example.com", password: "valid-password-9", remember: "true" }).success).toBe(false);
  });
});

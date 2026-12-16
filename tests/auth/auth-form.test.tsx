// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import AuthForm from "../../components/auth/auth-form";
import { Toaster } from "../../components/ui/sonner";

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));

function renderRegisterForm() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthForm mode="register" />
      <Toaster />
    </QueryClientProvider>,
  );
}

function renderLoginForm() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthForm mode="login" />
      <Toaster />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("authentication form", () => {
  it("maps API field validation errors to the matching field and preserves the entered values", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      error: {
        code: "VALIDATION_ERROR",
        message: "Please check the submitted fields.",
        fields: { email: "Enter a valid email address." },
      },
    }), { status: 400, headers: { "Content-Type": "application/json" } })));
    renderRegisterForm();

    await user.type(screen.getByLabelText("Username"), "Riley Editor");
    await user.type(screen.getByLabelText("Email"), "riley@example.com");
    await user.type(screen.getByLabelText("Password", { selector: "input" }), "secure-pass-9");
    await user.type(screen.getByLabelText("Confirm password"), "secure-pass-9");
    await user.click(screen.getByLabelText(/workspace terms and security policy/i));
    await user.click(screen.getByRole("button", { name: "Create account" }));

    await waitFor(() => expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true"));
    expect(screen.getByLabelText("Username")).toHaveValue("Riley Editor");
    expect(screen.getByLabelText("Email")).toHaveValue("riley@example.com");
    expect(screen.getByText("Enter a valid email address.")).toBeInTheDocument();
  });

  it("locks the login submit while pending and redirects using the server-returned role", async () => {
    const actor = userEvent.setup();
    let resolveResponse!: (response: Response) => void;
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((resolve) => { resolveResponse = resolve; })));
    renderLoginForm();

    await actor.type(screen.getByLabelText("Username or email"), "riley@example.com");
    await actor.type(screen.getByLabelText("Password", { selector: "input" }), "secure-pass-9");
    await actor.click(screen.getByRole("button", { name: "Sign in" }));

    const pendingButton = await screen.findByRole("button", { name: "Signing in..." });
    expect(pendingButton).toBeDisabled();

    resolveResponse(new Response(JSON.stringify({ user: {
      id: "user-1", name: "Riley Editor", email: "riley@example.com", role: "GENERAL_USER", status: "Active", createdAt: 1,
    } }), { status: 200, headers: { "Content-Type": "application/json" } }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/pages"));
  });

  it("redirects super admins to their role-based pages route after login", async () => {
    const actor = userEvent.setup();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ user: {
      id: "admin-1", name: "Admin", email: "admin@example.com", role: "SUPER_ADMIN", status: "Active", createdAt: 1,
    } }), { status: 200, headers: { "Content-Type": "application/json" } })));
    renderLoginForm();

    await actor.type(screen.getByLabelText("Username or email"), "admin@example.com");
    await actor.type(screen.getByLabelText("Password", { selector: "input" }), "secure-pass-9");
    await actor.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/admin/pages"));
  });

  it("sends only registration fields and redirects to login after creation", async () => {
    const actor = userEvent.setup();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ user: {
      id: "user-2", name: "Riley Editor", email: "riley@example.com", role: "GENERAL_USER", status: "Active", createdAt: 1,
    } }), { status: 201, headers: { "Content-Type": "application/json" } })));
    renderRegisterForm();

    await actor.type(screen.getByLabelText("Username"), "Riley Editor");
    await actor.type(screen.getByLabelText("Email"), "riley@example.com");
    await actor.type(screen.getByLabelText("Password", { selector: "input" }), "secure-pass-9");
    await actor.type(screen.getByLabelText("Confirm password"), "secure-pass-9");
    await actor.click(screen.getByLabelText(/workspace terms and security policy/i));
    await actor.click(screen.getByRole("button", { name: "Create account" }));

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
    expect(document.querySelector(".auth-success")).not.toBeInTheDocument();
    const body = JSON.parse(vi.mocked(fetch).mock.calls[0][1]?.body as string);
    expect(body).toMatchObject({ name: "Riley Editor", email: "riley@example.com", termsAccepted: true });
    expect(body).not.toHaveProperty("role");
    expect(body).not.toHaveProperty("confirmPassword");
  });
});

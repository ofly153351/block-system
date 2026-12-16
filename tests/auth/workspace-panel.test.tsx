// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Toaster } from "../../components/ui/sonner";
import type { AuthUser } from "../../features/auth/types";
import { WorkspacePanel } from "../../features/auth/components/workspace-panel";

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));

const viewer: AuthUser = {
  id: "user-1",
  name: "Riley Editor",
  username: "riley.editor",
  email: "riley@example.com",
  role: "GENERAL_USER",
  status: "Active",
  createdAt: 1,
};

function renderWorkspace(user: AuthUser) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <WorkspacePanel initialUser={user} area="pages" />
      <Toaster />
    </QueryClientProvider>,
  );
}

function renderAdmin(user: AuthUser) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <WorkspacePanel initialUser={user} area="userManagement" />
      <Toaster />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("authenticated workspace", () => {
  it("renders the admin sidebar and user directory layout", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const body = String(input) === "/api/auth/me" ? { user: { ...viewer, role: "SUPER_ADMIN" } } : { users: [], nextOffset: null };
      return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
    }));
    const admin = { ...viewer, role: "SUPER_ADMIN" as const };
    renderAdmin(admin);

    expect(screen.getByRole("navigation", { name: "Admin navigation" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pages & Sharing" })).toHaveAttribute("href", "/admin/pages");
    const header = screen.getByRole("heading", { name: "User Management" }).parentElement?.parentElement;
    expect(header).toHaveClass("admin-header", { exact: true });
    expect(header).toHaveAttribute("data-role", "SUPER_ADMIN");

    expect(await screen.findByText("No users found")).toBeInTheDocument();
  });

  it("does not infer page read-only access from the account role", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ user: viewer }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    })));
    renderWorkspace(viewer);

    expect(await screen.findByRole("heading", { name: "My Pages" })).toBeInTheDocument();
    expect(screen.queryByText("You have read-only access to this workspace.")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "My Pages" }).parentElement?.parentElement).toHaveAttribute("data-role", "GENERAL_USER");
    expect(screen.queryByRole("link", { name: "User Management" })).not.toBeInTheDocument();
  });

  it("shows User Management navigation only for a Super Admin", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ user: { ...viewer, role: "SUPER_ADMIN" } }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    })));
    renderWorkspace({ ...viewer, role: "SUPER_ADMIN" });

    expect(await screen.findByRole("link", { name: "User Management" })).toHaveAttribute("href", "/admin/users");
  });

  it("invalidates the server session and navigates to sign-in on logout", async () => {
    const user = userEvent.setup();
    let loggedOut = false;
    const fetchMock = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      if (init?.method === "POST") {
        loggedOut = true;
        return new Response(JSON.stringify({ success: true }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (loggedOut) return new Response(JSON.stringify({ error: { code: "UNAUTHENTICATED", message: "Sign in required." } }), { status: 401 });
      return new Response(JSON.stringify({ user: viewer }), { status: 200, headers: { "Content-Type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchMock);
    renderWorkspace(viewer);

    await user.click(await screen.findByRole("button", { name: "Log out" }));

    expect(replace).toHaveBeenCalledWith("/login");
    expect(fetchMock.mock.calls.filter(([url]) => url === "/api/auth/me")).toHaveLength(1);
  });
});

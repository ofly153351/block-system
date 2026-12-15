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
  email: "riley@example.com",
  role: "viewer",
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
  it("renders the admin sidebar and user directory layout", () => {
    const admin = { ...viewer, role: "superadmin" as const };
    renderAdmin(admin);

    expect(screen.getByRole("navigation", { name: "Admin navigation" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pages & Sharing" })).toHaveAttribute("href", "/admin/pages");
    expect(screen.getByRole("heading", { name: "User Management" })).toBeInTheDocument();
    expect(screen.getByText("No users found")).toBeInTheDocument();
  });

  it("shows a Viewer read-only state without administrative navigation", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ user: viewer }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    })));
    renderWorkspace(viewer);

    expect(await screen.findByText("You have read-only access to this workspace.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "User Management" })).not.toBeInTheDocument();
  });

  it("invalidates the server session and navigates to sign-in on logout", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
      if (init?.method === "POST") return new Response(JSON.stringify({ success: true }), { status: 200, headers: { "Content-Type": "application/json" } });
      return new Response(JSON.stringify({ user: viewer }), { status: 200, headers: { "Content-Type": "application/json" } });
    }));
    renderWorkspace(viewer);

    await user.click(await screen.findByRole("button", { name: "Log out" }));

    expect(replace).toHaveBeenCalledWith("/login");
  });
});

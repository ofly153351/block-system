// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Toaster } from "../../components/ui/sonner";
import { WorkspacePanel } from "../../features/auth/components/workspace-panel";
import type { AuthUser } from "../../features/auth/types";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));

const admin: AuthUser = {
  id: "admin-1",
  name: "Admin User",
  username: "admin.user",
  email: "admin@example.com",
  role: "superadmin",
  status: "Active",
  createdAt: 1,
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("workspace user creation", () => {
  it("submits email and username to the API and refreshes the directory", async () => {
    const actor = userEvent.setup();
    let created: AuthUser | undefined;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input);
      if (path === "/api/auth/me") {
        return new Response(JSON.stringify({ user: admin }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (path === "/api/users" && init?.method === "POST") {
        const submitted = JSON.parse(String(init.body)) as { name: string; username: string; email: string; role: AuthUser["role"] };
        created = { id: "user-2", ...submitted, username: submitted.username.toLowerCase(), status: "Active", createdAt: 2 };
        return new Response(JSON.stringify({ user: created }), { status: 201, headers: { "Content-Type": "application/json" } });
      }
      if (path === "/api/users") {
        return new Response(JSON.stringify({ users: created ? [admin, created] : [admin] }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      throw new Error(`Unexpected request: ${path}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });

    render(<QueryClientProvider client={queryClient}><WorkspacePanel initialUser={admin} area="userManagement" /><Toaster /></QueryClientProvider>);

    await actor.type(screen.getByLabelText("Full name"), "Priya Nair");
    await actor.type(screen.getByLabelText("Username"), "Priya.Nair");
    await actor.type(screen.getByLabelText("Work email"), "PRIYA@example.com");
    await actor.type(screen.getByLabelText(/Initial password/), "secure-pass-9");
    await actor.selectOptions(screen.getByLabelText("Role"), "editor");
    await actor.click(screen.getByRole("button", { name: "Create user" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/users", expect.objectContaining({ method: "POST" })));
    expect(JSON.parse(String(fetchMock.mock.calls.find(([, init]) => init?.method === "POST")?.[1]?.body))).toMatchObject({
      username: "priya.nair",
      email: "priya@example.com",
      role: "editor",
    });
    expect(await screen.findByText("priya.nair")).toBeInTheDocument();
    expect(screen.getByText("priya@example.com")).toBeInTheDocument();
  });
});

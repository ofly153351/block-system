// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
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
  role: "SUPER_ADMIN",
  status: "Active",
  createdAt: 1,
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("workspace user creation", () => {
  it("shows inline errors and a validation summary before sending invalid data", async () => {
    const actor = userEvent.setup();
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const path = String(input);
      if (path === "/api/auth/me") {
        return new Response(JSON.stringify({ user: admin }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (path.startsWith("/api/users?")) {
        return new Response(JSON.stringify({ users: [admin], nextOffset: null }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      throw new Error(`Unexpected request: ${path}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });

    render(<QueryClientProvider client={queryClient}><WorkspacePanel initialUser={admin} area="userManagement" /><Toaster /></QueryClientProvider>);

    expect(screen.getByText("8+ characters")).toBeInTheDocument();
    expect(screen.getByText("1 symbol")).toBeInTheDocument();
    await actor.click(screen.getByRole("button", { name: "Create user" }));

    expect(await screen.findByPlaceholderText("e.g. priya.nair")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Work email", { exact: false })).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText(/Initial password/)).toHaveAttribute("aria-invalid", "true");
    expect(await screen.findByText("Please fix the 4 validation errors before creating this user.")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith("/api/users", expect.objectContaining({ method: "POST" }));
  });

  it("blocks creation when the password has numbers but no symbol", async () => {
    const actor = userEvent.setup();
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const path = String(input);
      if (path === "/api/auth/me") {
        return new Response(JSON.stringify({ user: admin }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (path.startsWith("/api/users?")) {
        return new Response(JSON.stringify({ users: [admin], nextOffset: null }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      throw new Error(`Unexpected request: ${path}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });

    render(<QueryClientProvider client={queryClient}><WorkspacePanel initialUser={admin} area="userManagement" /><Toaster /></QueryClientProvider>);

    const symbolRequirement = screen.getByText("1 symbol").parentElement;
    expect(symbolRequirement).not.toHaveClass("met");
    await actor.type(screen.getByLabelText("Username"), "keaw");
    await actor.type(screen.getByLabelText("Work email"), "keaw@example.com");
    await actor.type(screen.getByLabelText(/Initial password/), "password123");
    expect(symbolRequirement).not.toHaveClass("met");
    await actor.click(screen.getByRole("button", { name: "Create user" }));

    expect(await screen.findByLabelText(/Initial password/)).toHaveAttribute("aria-invalid", "true");
    expect(await screen.findByText("Password must contain at least one symbol.")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith("/api/users", expect.objectContaining({ method: "POST" }));
  });

  it("submits email and username to the API and refreshes the directory", async () => {
    const actor = userEvent.setup();
    let created: AuthUser | undefined;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input);
      if (path === "/api/auth/me") {
        return new Response(JSON.stringify({ user: admin }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (path === "/api/users" && init?.method === "POST") {
        const submitted = JSON.parse(String(init.body)) as { name: string; username: string; email: string; role: AuthUser["role"]; status: "Active" | "Inactive" };
        created = { id: "user-2", ...submitted, username: submitted.username.toLowerCase(), status: submitted.status, createdAt: 2 };
        return new Response(JSON.stringify({ user: created }), { status: 201, headers: { "Content-Type": "application/json" } });
      }
      if (path.startsWith("/api/users?")) {
        return new Response(JSON.stringify({ users: created ? [admin, created] : [admin], nextOffset: null }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      throw new Error(`Unexpected request: ${path}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });

    render(<QueryClientProvider client={queryClient}><WorkspacePanel initialUser={admin} area="userManagement" /><Toaster /></QueryClientProvider>);

    expect(screen.getByLabelText("Full name")).toBeInTheDocument();
    await actor.type(screen.getByLabelText("Full name"), "Priya Nair");
    await actor.type(screen.getByLabelText("Username"), "Priya.Nair");
    await actor.type(screen.getByLabelText("Work email"), "PRIYA@example.com");
    await actor.type(screen.getByLabelText(/Initial password/), "secure-pass-9");
    await actor.selectOptions(screen.getByLabelText("Role"), "GENERAL_USER");
    await actor.click(screen.getByRole("button", { name: "Create user" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/users", expect.objectContaining({ method: "POST" })));
    const createPayload = JSON.parse(String(fetchMock.mock.calls.find(([, init]) => init?.method === "POST")?.[1]?.body));
    expect(createPayload).toMatchObject({
      name: "Priya Nair",
      username: "priya.nair",
      email: "priya@example.com",
      role: "GENERAL_USER",
      status: "Active",
    });
    const emailCell = await screen.findByText("priya@example.com");
    expect(emailCell.closest("tr")).toHaveTextContent("priya.nair");
  });

  it("shows color-coded roles, icon-supported status badges, and labeled action icons", async () => {
    const inactiveUser: AuthUser = {
      id: "user-2",
      name: "Inactive Member",
      username: "inactive.member",
      email: "inactive@example.com",
      role: "GENERAL_USER",
      status: "Inactive",
      createdAt: 2,
    };
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const path = String(input);
      if (path === "/api/auth/me") {
        return new Response(JSON.stringify({ user: admin }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (path.startsWith("/api/users?")) {
        return new Response(JSON.stringify({ users: [admin, inactiveUser], nextOffset: null }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      throw new Error(`Unexpected request: ${path}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });

    render(<QueryClientProvider client={queryClient}><WorkspacePanel initialUser={admin} area="userManagement" /><Toaster /></QueryClientProvider>);

    const table = await screen.findByRole("table");
    await screen.findByText("Admin User");
    const adminRow = within(table).getByText("Admin User").closest("tr");
    const inactiveRow = within(table).getByText("Inactive Member").closest("tr");
    expect(adminRow).not.toBeNull();
    expect(inactiveRow).not.toBeNull();

    const adminRole = within(adminRow as HTMLElement).getByText("Super Admin");
    const memberRole = within(inactiveRow as HTMLElement).getByText("General User");
    expect(adminRole).toHaveClass("admin-role-badge", "admin-role-super-admin");
    expect(memberRole).toHaveClass("admin-role-badge", "admin-role-general-user");

    const activeStatus = within(adminRow as HTMLElement).getByText("Active").closest(".admin-status-badge") as HTMLElement;
    const inactiveStatus = within(inactiveRow as HTMLElement).getByText("Inactive").closest(".admin-status-badge") as HTMLElement;
    expect(activeStatus).toHaveClass("admin-status-badge", "admin-status-active");
    expect(activeStatus.querySelector("svg")).toBeInTheDocument();
    expect(inactiveStatus).toHaveClass("admin-status-badge", "admin-status-inactive");
    expect(inactiveStatus.querySelector("svg")).toBeInTheDocument();

    for (const [action, className] of [["Edit", "admin-user-action-edit"], ["Deactivate", "admin-user-action-deactivate"], ["Delete", "admin-user-action-delete"]] as const) {
      const button = within(adminRow as HTMLElement).getByRole("button", { name: action });
      expect(button.querySelector("svg")).toBeInTheDocument();
      expect(button).toHaveAccessibleName(action);
      expect(button).toHaveClass(className);
    }
    expect(within(inactiveRow as HTMLElement).getByRole("button", { name: "Activate" })).toBeInTheDocument();
  });
});

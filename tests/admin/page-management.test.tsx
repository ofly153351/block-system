// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Toaster } from "../../components/ui/sonner";
import { PageManagementPanel } from "../../features/admin/components/page-management-panel";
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

describe("admin page management", () => {
  it("loads real page data and exposes management controls", async () => {
    const page = {
      id: "page-1", title: "Getting Started", slug: "getting-started", ownerId: "owner-1", ownerName: "Owner",
      publicationStatus: "DRAFT", createdAt: 1, updatedAt: 1, publishedAt: null, permission: "OWNER",
    };
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const path = String(input);
      const body = path === "/api/auth/me" ? { user: admin }
        : path.startsWith("/api/pages?") ? { pages: [page], nextOffset: null }
          : path.includes("/share-candidates") ? { candidates: [] }
            : path.includes("/shares") ? { shares: [] }
              : { page };
      return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
    }));
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(<QueryClientProvider client={queryClient}><PageManagementPanel initialUser={admin} /><Toaster /></QueryClientProvider>);

    const header = screen.getByRole("heading", { name: "Pages & Sharing" }).parentElement?.parentElement;
    expect(header).toHaveClass("admin-header", { exact: true });
    expect(header).toHaveAttribute("data-role", "SUPER_ADMIN");

    expect(await screen.findByText("Getting Started")).toBeInTheDocument();
    expect(screen.getByLabelText("Search pages by title or slug")).toBeEnabled();
    expect(screen.getByLabelText("Page title")).toBeEnabled();
    expect(screen.getByRole("button", { name: "Create page" })).toBeEnabled();
    expect(screen.getByRole("heading", { name: "Share & Permissions" })).toBeInTheDocument();
    expect(screen.queryByText(/Page and sharing data are not connected yet/)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pages & Sharing" })).toHaveAttribute("href", "/admin/pages");
    expect(screen.getByRole("link", { name: "Users" })).toHaveAttribute("href", "/admin/users");
  });

  it("preserves the page title when creation fails", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input);
      if (path === "/api/auth/me") return new Response(JSON.stringify({ user: admin }), { status: 200 });
      if (path.startsWith("/api/pages?") && init?.method !== "POST") return new Response(JSON.stringify({ pages: [], nextOffset: null }), { status: 200 });
      if (path === "/api/pages" && init?.method === "POST") return new Response(JSON.stringify({ error: { code: "FAILED", message: "save failed" } }), { status: 500 });
      if (path.includes("/shares")) return new Response(JSON.stringify({ shares: [] }), { status: 200 });
      return new Response(JSON.stringify({ candidates: [] }), { status: 200 });
    }));
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={queryClient}><PageManagementPanel initialUser={admin} /><Toaster /></QueryClientProvider>);

    const title = await screen.findByLabelText("Page title");
    await user.type(title, "Unsaved title");
    await user.click(screen.getByRole("button", { name: "Create page" }));

    expect(await screen.findByText("save failed")).toBeInTheDocument();
    expect(title).toHaveValue("Unsaved title");
  });
});

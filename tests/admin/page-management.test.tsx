// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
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
  role: "superadmin",
  status: "Active",
  createdAt: 1,
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("admin page management", () => {
  it("renders the page directory, sharing panels, and truthful empty state", () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ user: admin }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    })));
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(<QueryClientProvider client={queryClient}><PageManagementPanel initialUser={admin} /><Toaster /></QueryClientProvider>);

    const header = screen.getByRole("heading", { name: "Pages & Sharing" }).parentElement?.parentElement;
    expect(header).toHaveClass("admin-header", { exact: true });
    expect(header).toHaveAttribute("data-role", "superadmin");

    expect(screen.getByRole("heading", { name: "All Pages" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Create or Rename Page" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Share & Permissions" })).toBeInTheDocument();
    expect(screen.getByText(/Page and sharing data are not connected yet/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pages & Sharing" })).toHaveAttribute("href", "/admin/pages");
    expect(screen.getByRole("link", { name: "Users" })).toHaveAttribute("href", "/admin/users");
  });
});

// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AdminSidebar } from "../../features/admin/components/admin-sidebar";
import type { AuthUser } from "../../features/auth/types";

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
  window.localStorage.setItem("block-system.admin-sidebar-collapsed", "false");
});

describe("AdminSidebar", () => {
  it("renders shared admin navigation with the active page and signed-in profile", () => {
    render(<AdminSidebar activeItem="pages" user={admin} isLoggingOut={false} onLogout={vi.fn()} />);

    const navigation = screen.getByRole("navigation", { name: "Admin navigation" });
    expect(navigation).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pages & Sharing" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Users" })).toHaveAttribute("href", "/admin/users");
    expect(screen.queryByRole("link", { name: "Block Editor" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pages & Sharing" })).toHaveTextContent(/^Pages & Sharing$/);
    expect(screen.getByRole("link", { name: "Users" })).toHaveTextContent(/^Users$/);
    expect(screen.getByText("Admin User")).toBeInTheDocument();
    expect(screen.getByText("Super Admin")).toBeInTheDocument();
  });

  it("collapses the sidebar accessibly and persists the preference", async () => {
    const actor = userEvent.setup();
    render(<AdminSidebar activeItem="pages" user={admin} isLoggingOut={false} onLogout={vi.fn()} />);

    const toggle = screen.getByRole("button", { name: "Collapse sidebar" });
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    await actor.click(toggle);

    const collapsedToggle = screen.getByRole("button", { name: "Expand sidebar" });
    expect(collapsedToggle).toHaveAttribute("aria-expanded", "false");
    expect(document.querySelector(".admin-sidebar")).toHaveClass("is-collapsed");
    expect(screen.getByRole("link", { name: "Pages & Sharing" })).toHaveAttribute("title", "Pages & Sharing");
    expect(window.localStorage.getItem("block-system.admin-sidebar-collapsed")).toBe("true");
    expect(screen.getByRole("link", { name: "Pages & Sharing" })).toHaveAttribute("href", "/admin/pages");
  });

  it("restores the saved collapsed state after remount", async () => {
    window.localStorage.setItem("block-system.admin-sidebar-collapsed", "true");
    render(<AdminSidebar activeItem="users" user={admin} isLoggingOut={false} onLogout={vi.fn()} />);

    await waitFor(() => expect(screen.getByRole("button", { name: "Expand sidebar" })).toHaveAttribute("aria-expanded", "false"));
    expect(document.querySelector(".admin-sidebar")).toHaveClass("is-collapsed");
    expect(screen.getByRole("link", { name: "Users" })).toHaveAttribute("aria-current", "page");
  });

  it("places the toggle above the brand and stretches the collapsed separator across the sidebar", async () => {
    window.localStorage.setItem("block-system.admin-sidebar-collapsed", "true");
    render(<AdminSidebar activeItem="users" user={admin} isLoggingOut={false} onLogout={vi.fn()} />);

    await waitFor(() => expect(document.querySelector(".admin-sidebar")).toHaveClass("is-collapsed"));

    const sidebarTop = document.querySelector(".admin-sidebar-top");
    const toggle = screen.getByRole("button", { name: "Expand sidebar" });
    const brandRow = document.querySelector(".admin-brand-row");
    const brand = screen.getByRole("link", { name: "block-system" });

    expect(sidebarTop?.firstElementChild).toBe(toggle);
    expect(brandRow).toHaveClass("w-full", "border-b");
    expect(brand).not.toHaveClass("border-b");
  });
});

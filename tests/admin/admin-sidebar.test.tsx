// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AdminSidebar } from "../../features/admin/components/admin-sidebar";
import type { AuthUser } from "../../features/auth/types";

const admin: AuthUser = {
  id: "admin-1",
  name: "Admin User",
  username: "admin.user",
  email: "admin@example.com",
  role: "superadmin",
  status: "Active",
  createdAt: 1,
};

afterEach(cleanup);

describe("AdminSidebar", () => {
  it("renders shared admin navigation with the active page and signed-in profile", () => {
    render(<AdminSidebar activeItem="pages" user={admin} isLoggingOut={false} onLogout={vi.fn()} />);

    const navigation = screen.getByRole("navigation", { name: "Admin navigation" });
    expect(navigation).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pages & Sharing" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Users" })).toHaveAttribute("href", "/admin/users");
    expect(screen.getByRole("link", { name: "Block Editor" })).toHaveTextContent(/^Block Editor$/);
    expect(screen.getByRole("link", { name: "Pages & Sharing" })).toHaveTextContent(/^Pages & Sharing$/);
    expect(screen.getByRole("link", { name: "Users" })).toHaveTextContent(/^Users$/);
    expect(screen.getByText("Admin User")).toBeInTheDocument();
    expect(screen.getByText("Super Admin")).toBeInTheDocument();
  });

  it("does not render a sidebar collapse toggle", () => {
    render(<AdminSidebar activeItem="pages" user={admin} isLoggingOut={false} onLogout={vi.fn()} />);

    expect(screen.queryByRole("button", { name: /collapse sidebar|expand sidebar/i })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pages & Sharing" })).toHaveAttribute("href", "/admin/pages");
  });
});

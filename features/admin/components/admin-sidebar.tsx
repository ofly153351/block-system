"use client";

import Link from "next/link";
import { appContent, workspaceContent } from "../../../app/content";
import { rolePagesPath } from "../../auth/role-routes";
import type { AuthUser } from "../../auth/types";

interface AdminSidebarProps {
  activeItem: "pages" | "users";
  user: AuthUser;
  isLoggingOut: boolean;
  onLogout: () => void;
}

export function AdminSidebar({ activeItem, user, isLoggingOut, onLogout }: AdminSidebarProps) {
  const content = workspaceContent.userManagement;

  return (
    <aside className="admin-sidebar">
      <div className="admin-sidebar-top">
        <div className="admin-brand-row">
          <Link className="admin-brand" href={rolePagesPath(user.role)} aria-label={appContent.brand} title={appContent.brand}>
            <span className="admin-brand-mark" aria-hidden="true">S</span>
            <span className="admin-brand-copy"><strong>{appContent.brand}</strong><small>docs-prod</small></span>
          </Link>
        </div>
        <nav id="admin-navigation" className="admin-nav" aria-label={content.navigation}>
          <Link href="/pages" aria-label={content.editor} title={content.editor}>
            <span className="admin-nav-label">{content.editor}</span>
          </Link>
          <Link href={rolePagesPath(user.role)} aria-label={content.pageSharing} title={content.pageSharing} aria-current={activeItem === "pages" ? "page" : undefined}>
            <span className="admin-nav-label">{content.pageSharing}</span>
          </Link>
          <Link href="/admin/users" aria-label={content.users} title={content.users} aria-current={activeItem === "users" ? "page" : undefined}>
            <span className="admin-nav-label">{content.users}</span>
          </Link>
        </nav>
      </div>
      <div className="admin-profile">
        <span className="admin-avatar" aria-hidden="true">{user.name.slice(0, 1).toUpperCase()}</span>
        <span className="admin-profile-details"><strong>{user.name}</strong><small>{content.profileFallback}</small></span>
        <button
          type="button"
          onClick={onLogout}
          disabled={isLoggingOut}
          aria-label={isLoggingOut ? workspaceContent.actions.loggingOut : workspaceContent.actions.logOut}
        >↪</button>
      </div>
    </aside>
  );
}

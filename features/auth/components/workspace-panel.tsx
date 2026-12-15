"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { toast } from "sonner";
import { appContent, workspaceContent } from "../../../app/content";
import { AuthApiError } from "../services/auth-api";
import { useCurrentUser, useLogoutMutation } from "../hooks/use-auth";
import type { AuthUser } from "../types";
import { rolePagesPath } from "../role-routes";

export function WorkspacePanel({ initialUser, area }: { initialUser: AuthUser; area: "pages" | "userManagement" }) {
  const router = useRouter();
  const currentUser = useCurrentUser(initialUser);
  const logout = useLogoutMutation();
  const user = currentUser.data ?? initialUser;
  const copy = workspaceContent[area];
  const viewer = user.role === "viewer";

  useEffect(() => {
    if (currentUser.error instanceof AuthApiError && currentUser.error.status === 401) {
      toast.error(workspaceContent.errors.sessionExpired);
      router.replace("/login");
    }
  }, [currentUser.error, router]);

  async function handleLogout() {
    try {
      await logout.mutateAsync();
      router.replace("/login");
    } catch {
      toast.error(workspaceContent.errors.logoutFailed);
    }
  }

  if (area === "userManagement") {
    const admin = workspaceContent.userManagement;
    return (
      <main className="admin-shell">
        <aside className="admin-sidebar">
          <div className="admin-sidebar-top">
            <Link className="admin-brand" href={rolePagesPath(user.role)}>
              <span className="admin-brand-mark" aria-hidden="true">S</span>
              <span><strong>{appContent.brand}</strong><small>docs-prod</small></span>
            </Link>
            <nav className="admin-nav" aria-label={admin.navigation}>
              <Link href={rolePagesPath(user.role)}>{admin.editor}</Link>
              <Link href={rolePagesPath(user.role)}>{admin.pageSharing}</Link>
              <Link href="/admin/users" aria-current="page">{admin.users}</Link>
            </nav>
          </div>
          <div className="admin-profile">
            <span className="admin-avatar" aria-hidden="true">{user.name.slice(0, 1).toUpperCase()}</span>
            <span><strong>{user.name}</strong><small>{user.role === "superadmin" ? admin.profileFallback : user.role}</small></span>
            <button type="button" onClick={handleLogout} disabled={logout.isPending} aria-label={logout.isPending ? workspaceContent.actions.loggingOut : workspaceContent.actions.logOut}>↪</button>
          </div>
        </aside>
        <section className="admin-main">
          <header className="admin-header">
            <div><h1>{admin.title}</h1><p>{admin.adminDescription}</p></div>
            <span className="admin-only-badge">{admin.adminOnly}</span>
          </header>
          <div className="admin-content">
            <section className="admin-directory" aria-labelledby="admin-directory-title">
              <div className="admin-table-wrap">
                <table>
                  <thead><tr><th>{admin.fullName}</th><th>{admin.role}</th><th>{admin.status}</th><th>{admin.actions}</th></tr></thead>
                  <tbody><tr><td colSpan={4} className="admin-empty"><strong id="admin-directory-title">{admin.noUsers}</strong><span>{admin.directoryUnavailable}</span></td></tr></tbody>
                </table>
              </div>
            </section>
            <section className="admin-add-card" aria-labelledby="admin-add-title">
              <div className="admin-add-heading"><h2 id="admin-add-title">{admin.addUser}</h2><p>{admin.addUserDescription}</p></div>
              <label>{admin.fullName}<input type="text" placeholder="e.g. Priya Nair" disabled /></label>
              <label>{admin.workEmail}<input type="email" placeholder="priya@example.com" disabled /></label>
              <label>{admin.role}<select disabled defaultValue="user"><option value="user">{admin.generalUser}</option><option value="viewer">Viewer</option><option value="superadmin">Super Admin</option></select></label>
              <button className="admin-create-button" type="button" disabled>{admin.createUser}</button>
            </section>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="workspace-page">
      <header className="workspace-header">
        <Link className="workspace-brand" href={rolePagesPath(user.role)} aria-label={appContent.brand}>
          <span className="brand-mark" aria-hidden="true">{appContent.brand.charAt(0).toUpperCase()}</span>
          <span>{appContent.brand}</span>
        </Link>
        <nav className="workspace-nav" aria-label={workspaceContent.navigation.label}>
          <Link href={rolePagesPath(user.role)} aria-current={area === "pages" ? "page" : undefined}>{workspaceContent.navigation.pages}</Link>
          {user.role === "superadmin" && (
            <Link href="/admin/users">{workspaceContent.navigation.userManagement}</Link>
          )}
        </nav>
        <button className="workspace-logout" type="button" onClick={handleLogout} disabled={logout.isPending}>
          {logout.isPending ? workspaceContent.actions.loggingOut : workspaceContent.actions.logOut}
        </button>
      </header>
      <section className="workspace-card" aria-labelledby="workspace-title">
        <div className="workspace-intro">
          <h1 id="workspace-title">{copy.title}</h1>
          <p>{copy.description}</p>
          {viewer && <p className="workspace-readonly">{workspaceContent.pages.readOnly}</p>}
        </div>
        <dl className="workspace-profile">
          <div>
            <dt>{workspaceContent.profile.signedInAs}</dt>
            <dd>{user.name}</dd>
          </div>
          <div>
            <dt>{workspaceContent.profile.email}</dt>
            <dd>{user.email}</dd>
          </div>
          <div>
            <dt>{workspaceContent.profile.role}</dt>
            <dd>{user.role}</dd>
          </div>
          <div>
            <dt>{workspaceContent.profile.status}</dt>
            <dd>{user.status}</dd>
          </div>
        </dl>
      </section>
    </main>
  );
}

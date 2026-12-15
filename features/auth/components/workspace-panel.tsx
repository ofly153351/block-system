"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { toast } from "sonner";
import { appContent, workspaceContent } from "../../../app/content";
import { AuthApiError } from "../services/auth-api";
import { useCurrentUser, useLogoutMutation } from "../hooks/use-auth";
import type { AuthUser } from "../types";

export function WorkspacePanel({ initialUser, area }: { initialUser: AuthUser; area: "pages" | "userManagement" }) {
  const router = useRouter();
  const currentUser = useCurrentUser(initialUser);
  const logout = useLogoutMutation();
  const user = currentUser.data ?? initialUser;
  const copy = workspaceContent[area];
  const viewer = user.role === "Viewer";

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

  return (
    <main className="workspace-page">
      <header className="workspace-header">
        <Link className="workspace-brand" href="/pages" aria-label={appContent.brand}>
          <span className="brand-mark" aria-hidden="true">{appContent.brand.charAt(0).toUpperCase()}</span>
          <span>{appContent.brand}</span>
        </Link>
        <nav className="workspace-nav" aria-label={workspaceContent.navigation.label}>
          <Link href="/pages" aria-current={area === "pages" ? "page" : undefined}>{workspaceContent.navigation.pages}</Link>
          {user.role === "Super Admin" && (
            <Link href="/admin/users" aria-current={area === "userManagement" ? "page" : undefined}>{workspaceContent.navigation.userManagement}</Link>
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
          {area === "pages" && viewer && <p className="workspace-readonly">{workspaceContent.pages.readOnly}</p>}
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

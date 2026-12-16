"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { appContent, workspaceContent } from "../../../app/content";
import { PageHeader } from "../../../components/layout/page-header";
import { UserManagementPanel } from "../../admin/components/user-management-panel";
import { AuthApiError } from "../services/auth-api";
import { useCurrentUser, useLogoutMutation } from "../hooks/use-auth";
import type { AuthUser } from "../types";
import { rolePagesPath } from "../role-routes";

export function WorkspacePanel({ initialUser, area }: { initialUser: AuthUser; area: "pages" | "userManagement" }) {
  const router = useRouter();
  const [isEndingSession, setIsEndingSession] = useState(false);
  const currentUser = useCurrentUser(initialUser, !isEndingSession);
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
    setIsEndingSession(true);
    try {
      await logout.mutateAsync();
      router.replace("/login");
    } catch {
      setIsEndingSession(false);
      toast.error(workspaceContent.errors.logoutFailed);
    }
  }

  if (area === "userManagement") {
    return <UserManagementPanel user={user} isLoggingOut={logout.isPending} onLogout={handleLogout} />;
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
        <PageHeader role={user.role} variant="workspace" headingId="workspace-title" title={copy.title} description={copy.description}>
          {viewer && <p className="workspace-readonly">{workspaceContent.pages.readOnly}</p>}
        </PageHeader>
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

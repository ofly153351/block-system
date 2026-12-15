"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { toast } from "sonner";
import { appContent } from "../../../app/content";
import { useCurrentUser, useLogoutMutation } from "../../auth/hooks/use-auth";
import { AuthApiError } from "../../auth/services/auth-api";
import type { AuthUser } from "../../auth/types";
import { rolePagesPath } from "../../auth/role-routes";
import { pageManagementContent as content } from "../content";

export function PageManagementPanel({ initialUser }: { initialUser: AuthUser }) {
  const router = useRouter();
  const currentUser = useCurrentUser(initialUser);
  const logout = useLogoutMutation();
  const user = currentUser.data ?? initialUser;

  useEffect(() => {
    if (currentUser.error instanceof AuthApiError && currentUser.error.status === 401) {
      toast.error(content.sessionExpired);
      router.replace("/login");
    }
  }, [currentUser.error, router]);

  async function handleLogout() {
    try {
      await logout.mutateAsync();
      router.replace("/login");
    } catch {
      toast.error(content.logoutFailed);
    }
  }

  return (
    <main className="admin-shell">
      <aside className="admin-sidebar">
        <div className="admin-sidebar-top">
          <Link className="admin-brand" href={rolePagesPath(user.role)}>
            <span className="admin-brand-mark" aria-hidden="true">S</span>
            <span><strong>{appContent.brand}</strong><small>docs-prod</small></span>
          </Link>
          <nav className="admin-nav" aria-label={content.navigation}>
            <Link href={rolePagesPath(user.role)}>{content.editor}</Link>
            <Link href={rolePagesPath(user.role)} aria-current="page">{content.title}</Link>
            <Link href="/admin/users">{content.users}</Link>
          </nav>
        </div>
        <div className="admin-profile">
          <span className="admin-avatar" aria-hidden="true">{user.name.slice(0, 1).toUpperCase()}</span>
          <span><strong>{user.name}</strong><small>{content.adminRole}</small></span>
          <button type="button" onClick={handleLogout} disabled={logout.isPending} aria-label={logout.isPending ? content.signOutPending : content.signOut}>↪</button>
        </div>
      </aside>

      <section className="admin-main">
        <header className="admin-header page-admin-header">
          <div><h1>{content.title}</h1><p>{content.description}</p></div>
          <div className="page-admin-header-actions">
            <span className="admin-only-badge">{content.adminOnly}</span>
            <button className="page-admin-secondary" type="button" disabled title={content.unavailableAction}>{content.unpublish}</button>
            <button className="page-admin-danger" type="button" disabled title={content.unavailableAction}>{content.delete}</button>
          </div>
        </header>

        <div className="page-admin-content">
          <p className="page-admin-unavailable" role="status">{content.unavailable}</p>

          <section className="page-admin-list" aria-labelledby="page-list-heading">
            <div className="page-admin-list-heading">
              <h2 id="page-list-heading">{content.listHeading}</h2>
              <input aria-label={content.search} type="search" placeholder={content.search} disabled />
            </div>
            <div className="page-admin-table-wrap">
              <table>
                <thead><tr>
                  <th>{content.titleColumn}</th><th>{content.slugColumn}</th><th>{content.statusColumn}</th>
                  <th>{content.ownerColumn}</th><th>{content.updatedColumn}</th><th>{content.actionsColumn}</th>
                </tr></thead>
                <tbody><tr><td colSpan={6} className="page-admin-empty"><strong>{content.noPages}</strong><span>{content.noPagesDescription}</span></td></tr></tbody>
              </table>
            </div>
          </section>

          <div className="page-admin-forms">
            <section className="page-admin-card" aria-labelledby="page-form-heading">
              <header className="page-admin-card-heading"><div><h2 id="page-form-heading">{content.createOrRename}</h2><p>{content.pageFormDescription}</p></div></header>
              <form className="page-admin-form">
                <label>{content.pageTitle}<input type="text" placeholder={content.pageTitlePlaceholder} disabled /></label>
                <label>{content.pageSlug}<input className="page-admin-slug" type="text" placeholder={content.pageSlugPlaceholder} disabled /></label>
                <footer><button type="button" disabled title={content.unavailableAction}>{content.createPage}</button></footer>
              </form>
            </section>

            <section className="page-admin-card" aria-labelledby="sharing-heading">
              <header className="page-admin-card-heading"><div><h2 id="sharing-heading">{content.sharePermissions}</h2><p>{content.shareDescription}</p></div></header>
              <div className="page-admin-share-form">
                <label>{content.userEmail}<input type="email" placeholder={content.emailPlaceholder} disabled /></label>
                <label>{content.role}<select defaultValue="editor" disabled><option value="editor">{content.editorRole}</option><option value="viewer">{content.viewerRole}</option></select></label>
                <button type="button" disabled title={content.unavailableAction}>{content.share}</button>
              </div>
              <div className="page-admin-permissions">
                <div><strong>{content.editorCapability}</strong><span>{content.editorDescription}</span></div>
                <div><strong>{content.viewerCapability}</strong><span>{content.viewerDescription}</span></div>
              </div>
              <div className="page-admin-collaborators" role="status">{content.noCollaborators}</div>
            </section>
          </div>
        </div>
      </section>
    </main>
  );
}

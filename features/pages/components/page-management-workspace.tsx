"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { toast } from "sonner";
import type { AuthUser } from "../../auth/types";
import { pageManagementContent as adminContent } from "../../admin/content";
import { pagesContent as content } from "../content";
import type { ManagedPage } from "../types";
import {
  useCreatePage,
  useDeletePage,
  usePageShareCandidates,
  usePageShares,
  usePages,
  useRevokePageShare,
  useSetPagePublication,
  useSharePage,
  useUpdatePage,
  useUpdatePageShare,
} from "../hooks/use-pages";

const PAGE_LIMIT = 25;

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

function flattenPages(data: ReturnType<typeof usePages>["data"]) {
  return data?.pages.flatMap((page) => page.pages) ?? [];
}

export function PageManagementWorkspace({ initialUser, isSuperAdmin }: { initialUser: AuthUser; isSuperAdmin: boolean }) {
  const [search, setSearch] = useState("");
  const [ownerId, setOwnerId] = useState("all");
  const [publicationStatus, setPublicationStatus] = useState<"all" | "DRAFT" | "PUBLISHED">("all");
  const [view, setView] = useState<"all" | "owned" | "shared">("all");
  const [selectedPageId, setSelectedPageId] = useState<string | null>(null);
  const [editingPageId, setEditingPageId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [formError, setFormError] = useState("");
  const [titleError, setTitleError] = useState("");
  const [shareSearch, setShareSearch] = useState("");
  const [shareUserId, setShareUserId] = useState("");
  const [sharePermission, setSharePermission] = useState<"EDITOR" | "VIEWER">("EDITOR");

  const filters = { search, ownerId, publicationStatus, view, limit: PAGE_LIMIT };
  const pageQuery = usePages(filters);
  const ownerQuery = usePages({ search: "", ownerId: "all", publicationStatus: "all", view: "all", limit: 100 }, isSuperAdmin);
  const pages = flattenPages(pageQuery.data);
  const ownerPages = flattenPages(ownerQuery.data);
  const selectedPage = pages.find((page) => page.id === selectedPageId) ?? pages[0] ?? null;
  const canManageSelected = Boolean(selectedPage && (isSuperAdmin || selectedPage.permission === "OWNER"));
  const managedPageId = canManageSelected ? selectedPage?.id ?? null : null;
  const sharesQuery = usePageShares(managedPageId);
  const candidatesQuery = usePageShareCandidates(managedPageId, shareSearch);

  const createPage = useCreatePage();
  const updatePage = useUpdatePage();
  const deletePage = useDeletePage();
  const sharePage = useSharePage();
  const updatePageShare = useUpdatePageShare();
  const revokePageShare = useRevokePageShare();
  const setPublication = useSetPagePublication();


  const isSavingPage = createPage.isPending || updatePage.isPending;
  const ownerOptions = new Map(ownerPages.map((page) => [page.ownerId, page.ownerName]));
  const allPages = pageQuery.data?.pages.flatMap((page) => page.pages) ?? [];
  const mayCreatePage = isSuperAdmin || initialUser.role === "GENERAL_USER";

  function resetPageForm() {
    setEditingPageId(null);
    setTitle("");
    setSlug("");
    setTitleError("");
    setFormError("");
  }

  function startEditing(page: ManagedPage) {
    setSelectedPageId(page.id);
    setEditingPageId(page.id);
    setTitle(page.title);
    setSlug(page.slug);
    setTitleError("");
    setFormError("");
  }

  async function savePage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    if (!title.trim()) {
      setTitleError(content.titleRequired);
      return;
    }
    setTitleError("");
    const input = { title: title.trim(), ...(slug.trim() ? { slug: slug.trim() } : {}) };
    try {
      if (editingPageId) {
        await updatePage.mutateAsync({ id: editingPageId, input });
        toast.success(content.updateSuccess);
      } else {
        await createPage.mutateAsync(input);
        toast.success(content.createSuccess);
      }
      resetPageForm();
    } catch (error) {
      const message = errorMessage(error, editingPageId ? content.updateFailed : content.createFailed);
      setFormError(message);
    }
  }

  async function removePage(page: ManagedPage) {
    if (!window.confirm(content.deleteConfirmation(page.title))) return;
    try {
      await deletePage.mutateAsync(page.id);
      if (selectedPageId === page.id) setSelectedPageId(null);
      if (editingPageId === page.id) resetPageForm();
      toast.success(content.deleteSuccess);
    } catch (error) {
      toast.error(errorMessage(error, content.deleteFailed));
    }
  }

  async function togglePublication(page: ManagedPage) {
    const published = page.publicationStatus !== "PUBLISHED";
    try {
      await setPublication.mutateAsync({ id: page.id, input: { published, slug: page.slug } });
      toast.success(published ? content.publishedSuccess : content.unpublishedSuccess);
    } catch (error) {
      toast.error(errorMessage(error, content.publicationFailed));
    }
  }

  async function submitShare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedPage || !shareUserId) {
      toast.error(content.userRequired);
      return;
    }
    try {
      await sharePage.mutateAsync({ id: selectedPage.id, input: { userId: shareUserId, permission: sharePermission } });
      setShareUserId("");
      toast.success(content.shareSuccess);
    } catch (error) {
      toast.error(errorMessage(error, content.shareFailed));
    }
  }

  async function changePermission(userId: string, permission: "EDITOR" | "VIEWER") {
    if (!selectedPage) return;
    try {
      await updatePageShare.mutateAsync({ id: selectedPage.id, userId, input: { permission } });
      toast.success(content.shareSuccess);
    } catch (error) {
      toast.error(errorMessage(error, content.shareFailed));
    }
  }

  async function revokePermission(userId: string) {
    if (!selectedPage) return;
    try {
      await revokePageShare.mutateAsync({ id: selectedPage.id, userId });
      toast.success(content.revokeSuccess);
    } catch (error) {
      toast.error(errorMessage(error, content.shareFailed));
    }
  }

  function resetFilters() {
    setSearch("");
    setOwnerId("all");
    setPublicationStatus("all");
    setView("all");
  }

  return (
    <div className="page-admin-content">
      <section className="page-admin-list" aria-labelledby="pages-list-heading">
        <div className="page-admin-list-heading">
          <h2 id="pages-list-heading">{isSuperAdmin ? adminContent.listHeading : content.allPages}</h2>
          <div className="page-admin-filters">
            <input aria-label={content.search} type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={content.search} />
            {isSuperAdmin && (
              <select aria-label={content.ownerFilter} value={ownerId} onChange={(event) => setOwnerId(event.target.value)}>
                <option value="all">{content.allOwners}</option>
                {Array.from(ownerOptions, ([id, name]) => <option key={id} value={id}>{content.ownerIdOption(name, id)}</option>)}
              </select>
            )}
            <select aria-label={content.statusFilter} value={publicationStatus} onChange={(event) => setPublicationStatus(event.target.value as typeof publicationStatus)}>
              <option value="all">{content.allStatuses}</option>
              <option value="DRAFT">{content.draft}</option>
              <option value="PUBLISHED">{content.published}</option>
            </select>
            <select aria-label={content.viewFilter} value={view} onChange={(event) => setView(event.target.value as typeof view)}>
              <option value="all">{content.allPages}</option>
              <option value="owned">{content.owned}</option>
              <option value="shared">{content.shared}</option>
            </select>
            <button className="page-admin-secondary" type="button" onClick={resetFilters}>{content.resetFilters}</button>
          </div>
        </div>
        {pageQuery.isPending && <p role="status">{content.loading}</p>}
        {pageQuery.isError && (
          <div role="alert"><p>{errorMessage(pageQuery.error, content.loadFailed)}</p><button type="button" onClick={() => void pageQuery.refetch()}>{content.retry}</button></div>
        )}
        {!pageQuery.isPending && !pageQuery.isError && (
          <div className="page-admin-table-wrap">
            <table>
              <thead><tr><th>{content.title}</th><th>{content.slug}</th><th>{content.status}</th><th>{content.owner}</th><th>{content.updated}</th><th>{content.actions}</th></tr></thead>
              <tbody>
                {allPages.map((page) => {
                  const canManage = isSuperAdmin || page.permission === "OWNER";
                  return (
                    <tr key={page.id} aria-selected={selectedPage?.id === page.id}>
                      <td><strong>{page.title}</strong><span className="page-admin-row-meta">{page.permission ?? "—"}</span></td>
                      <td className="page-admin-slug">{page.slug}</td>
                      <td>{page.publicationStatus === "PUBLISHED" ? content.published : content.draft}</td>
                      <td>{page.ownerName}</td>
                      <td>{new Date(page.updatedAt).toLocaleDateString()}</td>
                      <td className="page-admin-row-actions">
                        <button type="button" onClick={() => setSelectedPageId(page.id)} aria-label={content.managePage(page.title)}>{content.selectPage}</button>
                        {canManage && <button type="button" onClick={() => startEditing(page)} aria-label={content.editPageAction(page.title)}>{content.edit}</button>}
                        {canManage && <button type="button" onClick={() => void togglePublication(page)} disabled={setPublication.isPending}>{page.publicationStatus === "PUBLISHED" ? content.unpublish : content.publish}</button>}
                        {canManage && <button type="button" onClick={() => setSelectedPageId(page.id)}>{content.sharePanel}</button>}
                        {page.publicationStatus === "PUBLISHED" && <Link href={`/p/${encodeURIComponent(page.slug)}`}>{content.publishedLink}</Link>}
                        {canManage && <button className="page-admin-danger" type="button" onClick={() => void removePage(page)} disabled={deletePage.isPending}>{content.delete}</button>}
                      </td>
                    </tr>
                  );
                })}
                {allPages.length === 0 && <tr><td colSpan={6} className="page-admin-empty"><strong>{content.noPages}</strong><span>{content.noPagesDescription}</span></td></tr>}
              </tbody>
            </table>
          </div>
        )}
        {pageQuery.hasNextPage && <button type="button" onClick={() => void pageQuery.fetchNextPage()} disabled={pageQuery.isFetchingNextPage}>{pageQuery.isFetchingNextPage ? content.loadingMore : content.loadMore}</button>}
      </section>

      <div className="page-admin-forms">
        <section className="page-admin-card" aria-labelledby="page-form-heading">
          <header className="page-admin-card-heading"><div><h2 id="page-form-heading">{editingPageId ? content.editPage : adminContent.createOrRename}</h2><p>{adminContent.pageFormDescription}</p></div></header>
          {mayCreatePage ? (
            <form className="page-admin-form" onSubmit={(event) => void savePage(event)}>
              <label htmlFor="managed-page-title">{content.title}<input id="managed-page-title" type="text" value={title} onChange={(event) => setTitle(event.target.value)} aria-invalid={Boolean(titleError)} aria-describedby={titleError ? "managed-page-title-error" : undefined} /></label>
              {titleError && <p id="managed-page-title-error" role="alert">{titleError}</p>}
              <label htmlFor="managed-page-slug">{content.slug}<input id="managed-page-slug" className="page-admin-slug" type="text" value={slug} onChange={(event) => setSlug(event.target.value)} /></label>
              {formError && <p role="alert">{formError}</p>}
              <footer>
                {editingPageId && <button className="page-admin-secondary" type="button" onClick={resetPageForm}>{content.cancel}</button>}
                <button type="submit" disabled={isSavingPage}>{isSavingPage ? content.save : editingPageId ? content.save : content.create}</button>
              </footer>
            </form>
          ) : <p role="status">{content.readOnlyAccess}</p>}
        </section>

        <section className="page-admin-card" aria-labelledby="sharing-heading">
          <header className="page-admin-card-heading"><div><h2 id="sharing-heading">{content.sharePanel}</h2><p>{content.shareDescription}</p></div></header>
          <div className="page-admin-permissions">
            <div><strong>{content.editor}</strong><span>{adminContent.editorDescription}</span></div>
            <div><strong>{content.viewer}</strong><span>{adminContent.viewerDescription}</span></div>
          </div>
          {selectedPage && canManageSelected ? (
            <>
              <form className="page-admin-share-form" onSubmit={(event) => void submitShare(event)}>
                <label htmlFor="share-search">{content.searchUsers}<input id="share-search" type="search" value={shareSearch} onChange={(event) => setShareSearch(event.target.value)} placeholder={content.userSearchPlaceholder} /></label>
                <label htmlFor="share-user">{content.shareMember}<select id="share-user" value={shareUserId} onChange={(event) => setShareUserId(event.target.value)}>
                  <option value="">{content.selectMember}</option>
                  {(candidatesQuery.data ?? []).map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name} · {candidate.email}</option>)}
                </select></label>
                <label htmlFor="share-permission">{content.permission}<select id="share-permission" value={sharePermission} onChange={(event) => setSharePermission(event.target.value as "EDITOR" | "VIEWER")}>
                  <option value="EDITOR">{content.editor}</option><option value="VIEWER">{content.viewer}</option>
                </select></label>
                <button type="submit" disabled={sharePage.isPending || !shareUserId}>{content.share}</button>
              </form>
              {candidatesQuery.isError && <p role="alert">{errorMessage(candidatesQuery.error, content.loadFailed)}</p>}
              {candidatesQuery.data?.length === 0 && <p role="status">{content.noCandidates}</p>}
              <div className="page-admin-collaborators">
                <h3>{content.collaborators}</h3>
                {sharesQuery.isPending && <p role="status">{content.loading}</p>}
                {sharesQuery.isError && <p role="alert">{errorMessage(sharesQuery.error, content.loadFailed)}</p>}
                {!sharesQuery.isPending && !sharesQuery.isError && (sharesQuery.data?.length ? sharesQuery.data.map((share) => (
                  <div className="page-admin-collaborator" key={share.userId}>
                    <span><strong>{share.name}</strong><small>{share.email}</small></span>
                    <select aria-label={content.permissionFor(share.name)} value={share.permission} onChange={(event) => void changePermission(share.userId, event.target.value as "EDITOR" | "VIEWER")}>
                      <option value="EDITOR">{content.editor}</option><option value="VIEWER">{content.viewer}</option>
                    </select>
                    <button type="button" onClick={() => void revokePermission(share.userId)} aria-label={content.revokeFor(share.name)} disabled={revokePageShare.isPending}>{content.revoke}</button>
                  </div>
                )) : <p>{content.noCollaborators}</p>)}
              </div>
            </>
          ) : <p role="status">{selectedPage ? content.readOnlyAccess : content.noPages}</p>}
        </section>
      </div>
    </div>
  );
}

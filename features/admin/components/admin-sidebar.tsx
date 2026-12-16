"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { appContent, workspaceContent } from "../../../app/content";
import { rolePagesPath } from "../../auth/role-routes";
import type { AuthUser } from "../../auth/types";

const SIDEBAR_STORAGE_KEY = "block-system.admin-sidebar-collapsed";
const SIDEBAR_PREFERENCE_EVENT = "admin-sidebar-preference-change";
let fallbackCollapsedPreference = false;

function subscribeToSidebarPreference(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(SIDEBAR_PREFERENCE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(SIDEBAR_PREFERENCE_EVENT, onChange);
  };
}

function getCollapsedPreference() {
  try {
    const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
    if (saved !== null) return saved === "true";
  } catch {
    // Fall back to the in-memory preference when storage is unavailable.
  }
  return fallbackCollapsedPreference;
}

function setCollapsedPreference(collapsed: boolean) {
  fallbackCollapsedPreference = collapsed;
  try {
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(collapsed));
  } catch {
    // The preference still applies in the current page session.
  }
  window.dispatchEvent(new Event(SIDEBAR_PREFERENCE_EVENT));
}

interface AdminSidebarProps {
  activeItem: "pages" | "users";
  user: AuthUser;
  isLoggingOut: boolean;
  onLogout: () => void;
}

export function AdminSidebar({ activeItem, user, isLoggingOut, onLogout }: AdminSidebarProps) {
  const content = workspaceContent.userManagement;
  const isCollapsed = useSyncExternalStore(subscribeToSidebarPreference, getCollapsedPreference, () => false);
  const [transitionsReady, setTransitionsReady] = useState(false);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setTransitionsReady(true));
    return () => window.cancelAnimationFrame(frame);
  }, []);

  function toggleSidebar() {
    setCollapsedPreference(!isCollapsed);
  }

  const sidebarClassName = [
    "admin-sidebar flex min-h-screen w-[240px] shrink-0 basis-[240px] flex-col justify-between overflow-hidden border-r border-outline bg-sidebar-surface",
    transitionsReady ? "transition-[width,flex-basis] duration-300 ease-in-out motion-reduce:transition-none" : "transition-none",
    "max-[760px]:min-h-0 max-[760px]:w-full max-[760px]:basis-auto max-[760px]:overflow-visible max-[760px]:border-r-0 max-[760px]:border-b max-[760px]:transition-none",
    isCollapsed ? "is-collapsed w-[68px] basis-[68px]" : "",
  ].join(" ");
  const sidebarTopClassName = `admin-sidebar-top ${isCollapsed ? "px-0 py-2" : "p-4"} max-[760px]:px-4 max-[760px]:py-3`;
  const brandRowClassName = `admin-brand-row flex w-full items-center justify-between gap-2 border-b border-outline pb-4 ${isCollapsed ? "flex-col pb-2" : ""} max-[760px]:flex-row max-[760px]:items-center max-[760px]:pb-[10px]`;
  const brandClassName = `admin-brand flex min-w-0 items-center gap-2 text-foreground hover:no-underline ${isCollapsed ? "w-full justify-center" : "flex-1"} max-[760px]:w-auto max-[760px]:justify-start`;
  const brandCopyClassName = `admin-brand-copy grid min-w-0 max-w-[180px] gap-0.5 overflow-hidden opacity-100 transition-[max-width,opacity] duration-200 ease-in-out ${isCollapsed ? "max-w-0 opacity-0" : ""} max-[760px]:max-w-[180px] max-[760px]:opacity-100`;
  const navClassName = "admin-nav mt-5 grid gap-1 max-[760px]:mt-2.5 max-[760px]:flex max-[760px]:gap-1";
  const navLinkBaseClassName = "flex min-w-0 items-center gap-2.5 rounded px-2 py-2 text-[13px] font-medium text-on-surface-variant focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-info max-[760px]:flex-1 max-[760px]:flex-col max-[760px]:justify-center max-[760px]:gap-1.5 max-[760px]:px-1.5 max-[760px]:text-center max-[760px]:text-xs";
  const collapsedNavLinkClassName = isCollapsed ? "justify-center gap-0 px-0" : "";
  const navLabelClassName = `admin-nav-label min-w-0 max-w-[180px] overflow-hidden whitespace-nowrap opacity-100 transition-[max-width,opacity] duration-200 ease-in-out ${isCollapsed ? "max-w-0 opacity-0" : ""} max-[760px]:max-w-[180px] max-[760px]:opacity-100`;
  const profileClassName = `admin-profile flex items-center gap-2 border-t border-outline p-4 ${isCollapsed ? "flex-col gap-2 px-2 py-3" : ""} max-[760px]:hidden`;
  const profileDetailsClassName = `admin-profile-details grid min-w-0 max-w-[180px] flex-1 gap-0.5 overflow-hidden opacity-100 transition-[max-width,opacity] duration-200 ease-in-out ${isCollapsed ? "max-w-0 opacity-0" : ""}`;

  return (
    <aside className={sidebarClassName}>
      <div className={sidebarTopClassName}>
        <button
          className="admin-sidebar-toggle mb-2 ml-auto grid size-8 shrink-0 place-items-center rounded border border-outline bg-white text-foreground hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-info"
          type="button"
          onClick={toggleSidebar}
          aria-label={isCollapsed ? workspaceContent.actions.expandSidebar : workspaceContent.actions.collapseSidebar}
          aria-expanded={!isCollapsed}
          aria-controls="admin-navigation"
          title={isCollapsed ? workspaceContent.actions.expandSidebar : workspaceContent.actions.collapseSidebar}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path className="fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:1.8]" d={isCollapsed ? "m9 18 6-6-6-6" : "m15 18-6-6 6-6"} />
          </svg>
        </button>
        <div className={brandRowClassName}>
          <Link className={brandClassName} href={rolePagesPath(user.role)} aria-label={appContent.brand} title={appContent.brand}>
            <span className="admin-brand-mark grid size-7 shrink-0 place-items-center rounded bg-primary font-bold text-white" aria-hidden="true">S</span>
            <span className={brandCopyClassName}>
              <strong className="text-[13px] font-semibold">{appContent.brand}</strong>
              <small className="font-mono text-[11px] text-on-surface-variant">docs-prod</small>
            </span>
          </Link>
        </div>
        <nav id="admin-navigation" className={navClassName} aria-label={content.navigation}>
          <Link className={`${navLinkBaseClassName} ${collapsedNavLinkClassName} ${activeItem === "pages" ? "bg-sidebar-active text-foreground" : ""}`} href={rolePagesPath(user.role)} aria-label={content.pageSharing} title={content.pageSharing} aria-current={activeItem === "pages" ? "page" : undefined}>
            <span className="admin-nav-icon grid size-5 shrink-0 place-items-center" aria-hidden="true">
              <svg className="size-5 fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:1.6]" viewBox="0 0 24 24" focusable="false"><path d="M6 3.75h9l3 3V20.25H6z" /><path d="M14.75 3.75v3.5h3.5M9 12h6M9 15.5h6" /></svg>
            </span>
            <span className={navLabelClassName}>{content.pageSharing}</span>
          </Link>
          <Link className={`${navLinkBaseClassName} ${collapsedNavLinkClassName} ${activeItem === "users" ? "bg-sidebar-active text-foreground" : ""}`} href="/admin/users" aria-label={content.users} title={content.users} aria-current={activeItem === "users" ? "page" : undefined}>
            <span className="admin-nav-icon grid size-5 shrink-0 place-items-center" aria-hidden="true">
              <svg className="size-5 fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:1.6]" viewBox="0 0 24 24" focusable="false"><path d="M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20" /><circle cx="10" cy="7.5" r="3.5" /><path d="M16 4.25a3.5 3.5 0 0 1 0 6.75M17 15h.5a3.5 3.5 0 0 1 3.5 3.5V20" /></svg>
            </span>
            <span className={navLabelClassName}>{content.users}</span>
          </Link>
        </nav>
      </div>
      <div className={profileClassName}>
        <span className="admin-avatar grid size-7 shrink-0 place-items-center rounded bg-primary font-bold text-white" aria-hidden="true">{user.name.slice(0, 1).toUpperCase()}</span>
        <span className={profileDetailsClassName}><strong className="overflow-hidden text-ellipsis whitespace-nowrap text-[13px] font-semibold">{user.name}</strong><small className="font-mono text-[11px] text-on-surface-variant">{content.profileFallback}</small></span>
        <button
          className="grid size-8 place-items-center rounded border border-outline bg-white text-foreground hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-info disabled:cursor-wait disabled:opacity-60"
          type="button"
          onClick={onLogout}
          disabled={isLoggingOut}
          aria-label={isLoggingOut ? workspaceContent.actions.loggingOut : workspaceContent.actions.logOut}
        >↪</button>
      </div>
    </aside>
  );
}

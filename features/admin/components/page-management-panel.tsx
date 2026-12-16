"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { toast } from "sonner";
import { AdminSidebar } from "./admin-sidebar";
import { PageHeader } from "../../../components/layout/page-header";
import { useCurrentUser, useLogoutMutation } from "../../auth/hooks/use-auth";
import { AuthApiError } from "../../auth/services/auth-api";
import type { AuthUser } from "../../auth/types";
import { pageManagementContent as content } from "../content";
import { PageManagementWorkspace } from "../../pages/components/page-management-workspace";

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
      <AdminSidebar activeItem="pages" user={user} isLoggingOut={logout.isPending} onLogout={handleLogout} />

      <section className="admin-main">
        <PageHeader role={user.role} variant="admin" title={content.title} description={content.description} />
        <PageManagementWorkspace initialUser={user} isSuperAdmin={user.role === "SUPER_ADMIN"} />
      </section>
    </main>
  );
}

import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { PageManagementPanel } from "../../../features/admin/components/page-management-panel";
import { WorkspaceLoading } from "../../../features/auth/components/workspace-loading";
import { WorkspacePanel } from "../../../features/auth/components/workspace-panel";
import { authRoleFromPagesSlug, rolePagesPath } from "../../../features/auth/role-routes";
import { requireServerAuthUser, requireSuperAdmin } from "../../../lib/auth/server";

export default function RolePages({ params }: { params: Promise<{ role: string }> }) {
  return (
    <Suspense fallback={<WorkspaceLoading />}>
      <AuthenticatedRolePages params={params} />
    </Suspense>
  );
}

async function AuthenticatedRolePages({ params }: { params: Promise<{ role: string }> }) {
  const [{ role }, user] = await Promise.all([params, requireServerAuthUser()]);
  const routeRole = authRoleFromPagesSlug(role);
  if (!routeRole) notFound();
  if (routeRole !== user.role) redirect(rolePagesPath(user.role));
  if (routeRole === "superadmin" && role !== "admin") redirect(rolePagesPath(user.role));

  if (routeRole === "superadmin") {
    return <PageManagementPanel initialUser={requireSuperAdmin(user)} />;
  }

  return <WorkspacePanel initialUser={user} area="pages" />;
}

import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { WorkspaceLoading } from "../../../features/auth/components/workspace-loading";
import { authRoleFromPagesSlug, rolePagesPath } from "../../../features/auth/role-routes";
import { requireServerAuthUser } from "../../../lib/auth/server";

export default function RolePages({ params }: { params: Promise<{ role: string }> }) {
  return (
    <Suspense fallback={<WorkspaceLoading />}>
      <AuthenticatedRolePages params={params} />
    </Suspense>
  );
}

async function AuthenticatedRolePages({ params }: { params: Promise<{ role: string }> }) {
  const [{ role }, user] = await Promise.all([params, requireServerAuthUser()]);
  if (!authRoleFromPagesSlug(role)) notFound();
  return redirect(rolePagesPath(user.role));
}

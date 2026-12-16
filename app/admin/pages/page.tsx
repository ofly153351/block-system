import { Suspense } from "react";
import { PageManagementPanel } from "../../../features/admin/components/page-management-panel";
import { WorkspaceLoading } from "../../../features/auth/components/workspace-loading";
import { requireServerAuthUser, requireSuperAdmin } from "../../../lib/auth/server";

export default function AdminPages() {
  return (
    <Suspense fallback={<WorkspaceLoading />}>
      <AuthenticatedAdminPages />
    </Suspense>
  );
}

async function AuthenticatedAdminPages() {
  const user = requireSuperAdmin(await requireServerAuthUser());
  return <PageManagementPanel initialUser={user} />;
}

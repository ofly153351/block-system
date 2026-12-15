import { Suspense } from "react";
import { WorkspaceLoading } from "../../../features/auth/components/workspace-loading";
import { WorkspacePanel } from "../../../features/auth/components/workspace-panel";
import { requireServerAuthUser, requireSuperAdmin } from "../../../lib/auth/server";

export default function UserManagement() {
  return (
    <Suspense fallback={<WorkspaceLoading />}>
      <AuthenticatedUserManagement />
    </Suspense>
  );
}

async function AuthenticatedUserManagement() {
  const user = requireSuperAdmin(await requireServerAuthUser());
  return <WorkspacePanel initialUser={user} area="userManagement" />;
}

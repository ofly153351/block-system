import { Suspense } from "react";
import { WorkspaceLoading } from "../../features/auth/components/workspace-loading";
import { WorkspacePanel } from "../../features/auth/components/workspace-panel";
import { requireServerAuthUser } from "../../lib/auth/server";

export default function Pages() {
  return (
    <Suspense fallback={<WorkspaceLoading />}>
      <AuthenticatedPages />
    </Suspense>
  );
}

async function AuthenticatedPages() {
  const user = await requireServerAuthUser();
  return <WorkspacePanel initialUser={user} area="pages" />;
}

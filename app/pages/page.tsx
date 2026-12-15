import { redirect } from "next/navigation";
import { Suspense } from "react";
import { WorkspaceLoading } from "../../features/auth/components/workspace-loading";
import { rolePagesPath } from "../../features/auth/role-routes";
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
  return redirect(rolePagesPath(user.role));
}

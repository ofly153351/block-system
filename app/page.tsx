import { redirect } from "next/navigation";
import { Suspense } from "react";
import { WorkspaceLoading } from "../features/auth/components/workspace-loading";
import { requireServerAuthUser } from "../lib/auth/server";

export default function Home() {
  return (
    <Suspense fallback={<WorkspaceLoading />}>
      <AuthenticatedHome />
    </Suspense>
  );
}

async function AuthenticatedHome() {
  const user = await requireServerAuthUser();
  return redirect(user.role === "Super Admin" ? "/admin/users" : "/pages");
}

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { SESSION_COOKIE } from "../../features/auth/constants";
import type { AuthUser } from "../../features/auth/types";
import { rolePagesPath } from "../../features/auth/role-routes";
import { isActiveSuperAdmin } from "./authorization";
import { getAuthService } from "./runtime";

export async function getServerAuthUser(): Promise<AuthUser | null> {
  await connection();
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  return getAuthService().getCurrentUser(token);
}

export async function requireServerAuthUser() {
  const user = await getServerAuthUser();
  if (!user) redirect("/login");
  return user;
}

export function requireSuperAdmin(user: AuthUser) {
  if (user.status !== "Active") redirect("/login");
  if (!isActiveSuperAdmin(user)) redirect(rolePagesPath(user.role));
  return user;
}

export function requireGeneralUser(user: AuthUser) {
  if (user.status !== "Active") redirect("/login");
  if (isActiveSuperAdmin(user)) redirect(rolePagesPath(user.role));
  return user;
}

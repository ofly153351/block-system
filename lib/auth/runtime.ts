import type { AuthService } from "./auth-service";
import { createAuthService } from "./auth-service";
import { getAuthRepository } from "../db/connection";

const authGlobal = globalThis as typeof globalThis & {
  __blockSystemAuthService?: AuthService;
};

export function getAuthService() {
  if (!authGlobal.__blockSystemAuthService) {
    authGlobal.__blockSystemAuthService = createAuthService(getAuthRepository());
  }
  return authGlobal.__blockSystemAuthService;
}

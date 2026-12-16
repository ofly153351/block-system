import { createPageRepository } from "./page-repository";
import { createPageService } from "./page-service";
import { getAuthDatabase } from "../db/connection";

const globalPages = globalThis as typeof globalThis & { __blockSystemPageService?: ReturnType<typeof createPageService> };

export function getPageService() {
  if (!globalPages.__blockSystemPageService) globalPages.__blockSystemPageService = createPageService(createPageRepository(getAuthDatabase()));
  return globalPages.__blockSystemPageService;
}

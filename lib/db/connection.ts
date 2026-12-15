import { mkdirSync } from "node:fs";
import { dirname, isAbsolute, join, sep } from "node:path";
import Database from "better-sqlite3";
import { createAuthRepository } from "./auth-repository";

const globalDatabase = globalThis as typeof globalThis & {
  __blockSystemAuthDatabase?: Database.Database;
  __blockSystemAuthRepository?: ReturnType<typeof createAuthRepository>;
};

export function getAuthDatabasePath(configured = process.env.AUTH_DATABASE_PATH, workingDirectory = process.cwd()) {
  if (!configured) return join(workingDirectory, "data", "auth.sqlite");
  if (configured === ":memory:") return configured;
  if (isAbsolute(configured)) return configured;

  const dataDirectory = join(workingDirectory, "data");
  const path = join(dataDirectory, configured);
  if (!path.startsWith(`${dataDirectory}${sep}`)) {
    throw new Error("Relative AUTH_DATABASE_PATH must remain inside the data directory.");
  }
  return path;
}

export function getAuthDatabase() {
  if (!globalDatabase.__blockSystemAuthDatabase) {
    const path = getAuthDatabasePath();
    if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    const database = new Database(path);
    database.pragma("journal_mode = WAL");
    database.pragma("foreign_keys = ON");
    database.pragma("busy_timeout = 5000");
    globalDatabase.__blockSystemAuthDatabase = database;
  }
  return globalDatabase.__blockSystemAuthDatabase;
}

export function getAuthRepository() {
  if (!globalDatabase.__blockSystemAuthRepository) {
    globalDatabase.__blockSystemAuthRepository = createAuthRepository(getAuthDatabase());
  }
  return globalDatabase.__blockSystemAuthRepository;
}

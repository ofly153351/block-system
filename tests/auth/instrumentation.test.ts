import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, describe, expect, it, vi } from "vitest";
import { register } from "../../instrumentation";

const directory = mkdtempSync(join(process.env.TMPDIR ?? process.cwd(), "auth-instrumentation-"));
const databasePath = join(directory, "auth.sqlite");
const authGlobal = globalThis as typeof globalThis & {
  __blockSystemAuthDatabase?: { close(): void };
  __blockSystemAuthRepository?: unknown;
};

afterEach(() => {
  authGlobal.__blockSystemAuthDatabase?.close();
  delete authGlobal.__blockSystemAuthDatabase;
  delete authGlobal.__blockSystemAuthRepository;
  vi.unstubAllEnvs();
  rmSync(directory, { recursive: true, force: true });
});

describe("server startup instrumentation", () => {
  it("migrates the auth database before the Node.js server handles requests", async () => {
    vi.stubEnv("AUTH_DATABASE_PATH", databasePath);
    vi.stubEnv("NEXT_RUNTIME", "nodejs");

    await register();

    const database = new Database(databasePath, { readonly: true });
    const tables = database.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all();
    const usersTable = database.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'").get() as { sql: string };

    expect(database.pragma("user_version", { simple: true })).toBe(5);
    expect(tables).toEqual([{ name: "page_shares" }, { name: "pages" }, { name: "users" }]);
    expect(usersTable.sql).toContain("'SUPER_ADMIN'");
    expect(usersTable.sql).toContain("'GENERAL_USER'");
    database.close();
  });
});

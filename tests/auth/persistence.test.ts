import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterAll, describe, expect, it } from "vitest";
import { createAuthRepository } from "../../lib/db/auth-repository";
import { createAuthService } from "../../lib/auth/auth-service";

const directory = mkdtempSync(join(process.cwd(), ".auth-persistence-test-"));
const databasePath = join(directory, "auth.sqlite");

afterAll(() => rmSync(directory, { recursive: true, force: true }));

describe("authentication persistence", () => {
  it("retains users and sessions after the database connection is reopened", async () => {
    const firstDatabase = new Database(databasePath);
    const firstRepository = createAuthRepository(firstDatabase);
    const firstService = createAuthService(firstRepository, { passwordRounds: 4 });
    const registered = await firstService.register({
      name: "Persistent User",
      email: "persistent@example.com",
      password: "secure-pass-9",
      termsAccepted: true,
    });
    const login = await firstService.login({
      email: "persistent@example.com",
      password: "secure-pass-9",
      remember: false,
    });
    firstDatabase.close();

    const reopenedDatabase = new Database(databasePath);
    const reopenedRepository = createAuthRepository(reopenedDatabase);
    const reopenedService = createAuthService(reopenedRepository, { passwordRounds: 4 });
    const user = reopenedRepository.findUserById(registered.id);

    expect(user?.email).toBe("persistent@example.com");
    expect(reopenedService.getCurrentUser(login.sessionToken)?.id).toBe(registered.id);
    reopenedDatabase.close();
  });
});

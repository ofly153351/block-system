import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { getAuthDatabasePath } from "../../lib/db/connection";

describe("authentication database path", () => {
  const workingDirectory = "/workspace/block-system";

  it("defaults to the persistent data directory", () => {
    expect(getAuthDatabasePath(undefined, workingDirectory)).toBe(join(workingDirectory, "data", "auth.sqlite"));
  });

  it("resolves configured relative paths beneath the data directory", () => {
    expect(getAuthDatabasePath("custom/auth.sqlite", workingDirectory)).toBe(join(workingDirectory, "data", "custom", "auth.sqlite"));
  });

  it("preserves absolute paths and the in-memory test option", () => {
    expect(getAuthDatabasePath("/var/lib/block-system/auth.sqlite", workingDirectory)).toBe("/var/lib/block-system/auth.sqlite");
    expect(getAuthDatabasePath(":memory:", workingDirectory)).toBe(":memory:");
  });

  it("rejects relative paths that escape the data directory", () => {
    expect(() => getAuthDatabasePath("../../outside.sqlite", workingDirectory)).toThrow();
  });
});

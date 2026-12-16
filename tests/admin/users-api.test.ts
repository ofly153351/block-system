import { afterEach, describe, expect, it, vi } from "vitest";
import { userManagementApi } from "../../features/admin/services/users-api";

afterEach(() => vi.unstubAllGlobals());

describe("user management API client", () => {
  it("sends filters and returns the next page cursor", async () => {
    const page = { users: [], nextOffset: 25 };
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(page), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await userManagementApi.list({ search: "  priya  ", role: "GENERAL_USER", status: "Active", offset: 0, limit: 25 });

    expect(fetchMock).toHaveBeenCalledWith("/api/users?search=priya&role=GENERAL_USER&status=Active&offset=0&limit=25", expect.any(Object));
    expect(result).toEqual(page);
  });

  it("sends account edits and deletes to the selected user resource", async () => {
    const user = { id: "user-1", name: "Priya Nair", username: "priya", email: "priya@example.com", role: "GENERAL_USER", status: "Active", createdAt: 1, deletedAt: null };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ user }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ user: { ...user, status: "Deleted" } }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await userManagementApi.update("user-1", { name: "Priya Nair", role: "GENERAL_USER" });
    await userManagementApi.delete("user-1");

    expect(fetchMock.mock.calls[0][0]).toBe("/api/users/user-1");
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: "PATCH", body: JSON.stringify({ name: "Priya Nair", role: "GENERAL_USER" }) });
    expect(fetchMock.mock.calls[1][0]).toBe("/api/users/user-1");
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ method: "DELETE" });
  });
});

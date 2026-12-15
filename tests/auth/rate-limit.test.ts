import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { createRateLimiter } from "../../lib/auth/route-utils";

function request(address: string) {
  return new NextRequest("http://localhost:3000/api/auth/login", {
    headers: { "x-real-ip": address },
  });
}

describe("process-local authentication rate limiting", () => {
  it("does not evict active address buckets when the configured capacity is full", () => {
    const rateLimit = createRateLimiter(1);
    const firstAddress = request("198.51.100.10");
    const secondAddress = request("198.51.100.11");

    for (let attempt = 0; attempt < 10; attempt += 1) {
      expect(rateLimit(firstAddress, "login")).toBeNull();
    }
    expect(rateLimit(firstAddress, "login")?.status).toBe(429);
    expect(rateLimit(secondAddress, "login")?.status).toBe(429);
    expect(rateLimit(firstAddress, "login")?.status).toBe(429);
  });
});

import { describe, expect, it, vi } from "vitest";

import { createBrowserCommunityClient } from "./communityClient";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

describe("browser community client", () => {
  it("uses the authorized game-server boundary for context and submissions", async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const authorizedFetch = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
      calls.push({ url: String(input), init });
      return jsonResponse({ ok: true, items: [] });
    }) as unknown as typeof fetch;
    const client = createBrowserCommunityClient({ authorizedFetch });

    await client.fetchAcceptedKnowledge("room-alpha");
    await client.submitPost({ text: "Hold the rim.", clientPostId: "post-1" });

    expect(calls.map((call) => call.url)).toEqual([
      "/api/community/context",
      "/api/community/posts"
    ]);
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ roomId: "room-alpha" });
  });

  it("keeps server error codes for actionable UI states", async () => {
    const client = createBrowserCommunityClient({
      authorizedFetch: vi.fn(async () => jsonResponse({
        error: "external_app_not_found",
        message: "External app is not registered."
      }, 404)) as unknown as typeof fetch
    });

    await expect(client.fetchAcceptedKnowledge()).rejects.toMatchObject({
      code: "external_app_not_found",
      status: 404
    });
  });
});

import { describe, expect, it, vi } from "vitest";

import { createBrowserCommunityClient } from "./communityClient";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

describe("browser community client", () => {
  it("reads public context without a wallet and keeps submissions authorized", async () => {
    const publicCalls: Array<{ url: string; init: RequestInit }> = [];
    const authorizedCalls: Array<{ url: string; init: RequestInit }> = [];
    const publicFetch = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
      publicCalls.push({ url: String(input), init });
      return jsonResponse({ ok: true, items: [] });
    }) as unknown as typeof fetch;
    const authorizedFetch = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
      authorizedCalls.push({ url: String(input), init });
      return jsonResponse({ ok: true, items: [] });
    }) as unknown as typeof fetch;
    const client = createBrowserCommunityClient({ publicFetch, authorizedFetch });

    await client.fetchAcceptedKnowledge();
    await client.submitPost({ text: "Hold the rim.", clientPostId: "post-1" });

    expect(publicCalls.map((call) => call.url)).toEqual(["/api/community/context"]);
    expect(JSON.parse(String(publicCalls[0].init.body))).toEqual({});
    expect(authorizedCalls.map((call) => call.url)).toEqual(["/api/community/posts"]);
  });

  it("keeps server error codes for actionable UI states", async () => {
    const client = createBrowserCommunityClient({
      publicFetch: vi.fn(async () => jsonResponse({
        error: "external_app_not_found",
        message: "External app is not registered."
      }, 404)) as unknown as typeof fetch,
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

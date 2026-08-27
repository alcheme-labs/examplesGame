import { describe, expect, it, vi } from "vitest";

import { createBrowserMessageSourceSubmitter } from "./browserMessageSources";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

describe("browser message SourceMaterial submitter", () => {
  it("sends only room and envelope ids to the protected Game endpoint", async () => {
    const fetchImpl = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => jsonResponse({
      ok: true,
      results: [
        {
          ok: true,
          envelopeId: "message-1",
          sourceMaterialId: 91,
          lifecycleStatus: "submitted",
          circleId: 247,
          originRef: "message-1",
          deduplicated: false
        }
      ],
      failure: null
    }, 201));
    const submit = createBrowserMessageSourceSubmitter({
      fetch: fetchImpl as unknown as typeof fetch,
      sessionToken: () => "player-token"
    });

    await expect(submit({ roomId: "room-1", envelopeIds: ["message-1"] })).resolves.toMatchObject([
      { sourceMaterialId: 91, envelopeId: "message-1" }
    ]);
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe("/api/community/message-source-materials");
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer player-token");
    expect(JSON.parse(String(init?.body))).toEqual({ roomId: "room-1", envelopeIds: ["message-1"] });
  });

  it("preserves the failed envelope and completed ids from a partial submission", async () => {
    const submit = createBrowserMessageSourceSubmitter({
      fetch: vi.fn(async () => jsonResponse({
        ok: false,
        results: [
          {
            ok: true,
            envelopeId: "message-1",
            sourceMaterialId: 91,
            lifecycleStatus: "submitted",
            circleId: 247,
            originRef: "message-1",
            deduplicated: false
          }
        ],
        failure: {
          envelopeId: "message-2",
          envelopeIndex: 1,
          code: "communication_message_contribution_not_authorized",
          message: "Contribution grant is missing."
        }
      }, 207)) as unknown as typeof fetch,
      sessionToken: () => "player-token"
    });

    await expect(submit({ roomId: "room-1", envelopeIds: ["message-1", "message-2"] }))
      .rejects.toMatchObject({
        code: "communication_message_contribution_not_authorized",
        envelopeId: "message-2",
        completedSourceMaterialIds: [91]
      });
  });
});

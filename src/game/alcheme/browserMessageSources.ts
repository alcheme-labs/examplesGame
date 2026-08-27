import { readBrowserPlayerSessionToken } from "./playerSession";

export interface BrowserMessageSourceResult {
  ok: true;
  envelopeId: string;
  sourceMaterialId: number;
  lifecycleStatus: string;
  circleId: number;
  originRef: string;
  deduplicated: boolean;
}

export function createBrowserMessageSourceSubmitter(options: {
  endpoint?: string;
  fetch?: typeof fetch;
  sessionToken?: () => string | null;
} = {}) {
  const endpoint = options.endpoint ?? "/api/community/message-source-materials";
  const fetchImpl = options.fetch ?? fetch;
  const sessionToken = options.sessionToken ?? readBrowserPlayerSessionToken;

  return async (input: { roomId: string; envelopeIds: string[] }) => {
    const token = sessionToken();
    if (!token) {
      throw Object.assign(new Error("Player session is required."), { code: "player_session_required" });
    }
    const response = await fetchImpl(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(input)
    });
    const body = await response.json().catch(() => null) as {
      ok?: unknown;
      results?: BrowserMessageSourceResult[];
      failure?: {
        envelopeId?: unknown;
        envelopeIndex?: unknown;
        code?: unknown;
        message?: unknown;
      } | null;
      error?: unknown;
      message?: unknown;
    } | null;
    if (!response.ok || body?.ok !== true || !Array.isArray(body.results)) {
      const failure = body?.failure;
      const code = typeof failure?.code === "string"
        ? failure.code
        : typeof body?.error === "string"
          ? body.error
          : "message_source_submission_failed";
      const message = typeof failure?.message === "string"
        ? failure.message
        : typeof body?.message === "string"
          ? body.message
          : code;
      throw Object.assign(new Error(message), {
        code,
        status: response.status,
        envelopeId: typeof failure?.envelopeId === "string" ? failure.envelopeId : undefined,
        envelopeIndex: typeof failure?.envelopeIndex === "number" ? failure.envelopeIndex : undefined,
        completedSourceMaterialIds: Array.isArray(body?.results)
          ? body.results.map((result) => result.sourceMaterialId)
          : [],
        completedResults: Array.isArray(body?.results) ? body.results : []
      });
    }
    return body.results;
  };
}

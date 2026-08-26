export interface AcceptedCommunityKnowledge {
  id: string;
  kind: "source_material" | "crystal" | "announcement" | "faq";
  title: string;
  summary: string;
  sourceId: number | string | null;
  updatedAt: string;
  permissions: {
    canDisplay: true;
    canQuote: boolean;
    canContinueDiscussion: boolean;
  };
}

export interface CommunityKnowledgeContext {
  ok: true;
  circleId: number;
  emptyReason: string | null;
  cacheTtlSec: number;
  disclaimer: {
    notEndorsement: boolean;
    operatorResponsible: boolean;
  };
  items: AcceptedCommunityKnowledge[];
}

export interface CommunitySubmission {
  ok: true;
  sourceMaterialId: number;
  lifecycleStatus: string;
  circleId: number;
  originRef: string;
  deduplicated: boolean;
}

export function createBrowserCommunityClient(options: {
  publicFetch?: typeof fetch;
  authorizedFetch: typeof fetch;
  apiBaseUrl?: string;
}) {
  const apiBaseUrl = (options.apiBaseUrl ?? "").replace(/\/+$/, "");
  const publicFetch = options.publicFetch ?? fetch;

  return {
    async fetchAcceptedKnowledge() {
      return await postJson<CommunityKnowledgeContext>("/api/community/context", {}, publicFetch);
    },
    async submitPost(input: { text: string; clientPostId: string }) {
      return await postJson<CommunitySubmission>("/api/community/posts", input, options.authorizedFetch);
    },
    async submitRunExperience(input: {
      roomId?: string | null;
      stageId: string;
      title: string;
      lesson: string;
      receiptId: string;
    }) {
      return await postJson<CommunitySubmission>("/api/community/experiences", input, options.authorizedFetch);
    }
  };

  async function postJson<T>(path: string, body: unknown, fetchImpl: typeof fetch): Promise<T> {
    const response = await fetchImpl(`${apiBaseUrl}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    const payload = await response.json().catch(() => null) as any;
    if (!response.ok) {
      const code = typeof payload?.error === "string" ? payload.error : "community_request_failed";
      const message = typeof payload?.message === "string" ? payload.message : code;
      throw Object.assign(new Error(message), { code, status: response.status });
    }
    return payload as T;
  }
}

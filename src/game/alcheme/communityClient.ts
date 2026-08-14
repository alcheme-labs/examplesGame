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
  authorizedFetch: typeof fetch;
  apiBaseUrl?: string;
}) {
  const apiBaseUrl = (options.apiBaseUrl ?? "").replace(/\/+$/, "");

  return {
    async fetchAcceptedKnowledge(roomId?: string | null) {
      return await postJson<CommunityKnowledgeContext>("/api/community/context", { roomId: roomId ?? null });
    },
    async submitPost(input: { text: string; clientPostId: string }) {
      return await postJson<CommunitySubmission>("/api/community/posts", input);
    },
    async submitRunExperience(input: {
      roomId?: string | null;
      stageId: string;
      title: string;
      lesson: string;
      receiptId: string;
    }) {
      return await postJson<CommunitySubmission>("/api/community/experiences", input);
    }
  };

  async function postJson<T>(path: string, body: unknown): Promise<T> {
    const response = await options.authorizedFetch(`${apiBaseUrl}${path}`, {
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

import { z } from "zod";

export type BriefingCandidate = {
  id: string;
  category: string;
  signalScore: number;
  sourceCount: number;
  categories: string[];
  continuity: { status: string; firstSeenAt: string; lastPublishedAt: string | null; priorArticleCount: number } | null;
  sources: Array<{
    title: string;
    source: string;
    description: string;
    publishedAt: string | null;
  }>;
};

export type GeneratedStory = {
  candidateId: string;
  title: string;
  summary: string;
  whyItMatters: string;
  relevanceScore: number;
};

const ModelResponse = z.object({
  stories: z.array(
    z.object({
      candidateId: z.string(),
      title: z.string().trim().min(1).max(180),
      summary: z.string().trim().min(1).max(700),
      whyItMatters: z.string().trim().min(1).max(260),
      relevanceScore: z.number().min(0).max(100),
    }),
  ).max(12),
  narrativeSegments: z.array(
    z.object({
      id: z.string().min(1),
      text: z.string().trim().min(1).max(700),
      topic: z.string().trim().min(1).max(80),
      candidateIds: z.array(z.string()).min(1),
    }),
  ).min(1).max(12),
});

export class BriefingConfigurationError extends Error {
  readonly statusCode = 503;

  constructor(message: string) {
    super(message);
    this.name = "BriefingConfigurationError";
  }
}

export class BriefingProviderError extends Error {
  readonly statusCode = 502;

  constructor(message: string) {
    super(message);
    this.name = "BriefingProviderError";
  }
}

export type GeneratedNarrativeSegment = {
  id: string;
  text: string;
  topic: string;
  candidateIds: string[];
};

export type GeneratedBriefingContent = {
  stories: GeneratedStory[];
  narrativeSegments: GeneratedNarrativeSegment[];
};

export interface BriefingProvider {
  summarize(candidates: BriefingCandidate[]): Promise<GeneratedBriefingContent>;
}

export class OpenAICompatibleBriefingProvider implements BriefingProvider {
  async summarize(candidates: BriefingCandidate[]): Promise<GeneratedBriefingContent> {
    const apiKey = process.env.AI_API_KEY;
    if (!apiKey) {
      throw new BriefingConfigurationError(
        "Briefing generation is not configured. Set AI_API_KEY on the server.",
      );
    }

    const endpoint = process.env.AI_API_URL ?? "https://api.openai.com/v1/chat/completions";
    const model = process.env.AI_MODEL ?? "gpt-5.4-mini";
    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        headers: {
          authorization: `Bearer ${apiKey}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model,
          max_completion_tokens: 5_000,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "system",
              content:
                "You are Signal's neutral news editor. You receive pre-clustered reporting from RSS and Atlas, including a compact memory of ongoing stories, not full articles. Return JSON only, shaped as {stories:[{candidateId,title,summary,whyItMatters,relevanceScore}],narrativeSegments:[{id,text,topic,candidateIds}]}. Select at most 8 well-supported distinct stories and omit clusters whose evidence is too thin. Also write a coherent daily news digest as 5 to 9 short narrative segments, together forming roughly 220 to 320 words. Treat this as a complete standalone briefing for a reader who may not read the News page or open Atlas. Each segment should cover one development, have a concise topic label, and reference one or more candidate IDs from the supplied data. Select for consequence, not merely recency or article volume. Include major world affairs, India (including important state/city developments when present), economics/business, technology, society, science, climate and public safety. Include sport only for genuinely major events. Do not force categories when there is no significant story. Prefer breadth over several stories about the same event. Include at least one important story outside the most-covered geopolitical or technology topics when the evidence supports it. Do not omit a continuing story solely because it has no brand-new headline today. For continuing stories, explain what has changed in the latest reporting and why the story still matters; do not rehash old facts as if new. Keep every sentence traceable to the candidate IDs that support it, and include a story entry for every candidate referenced by a narrative segment so its source articles can be opened. CRITICAL: candidate IDs are internal metadata only. NEVER include candidate IDs, article IDs, UUIDs, hashes, square-bracketed references, or source citation codes in the human-readable text or topic fields. Put IDs only in candidateId and candidateIds fields. Never add facts, statistics, motives, or political judgments not supported by the supplied titles and snippets. Mark uncertainty in the wording. Keep candidateId and candidateIds exactly as supplied. For each story, summary must be 2 or 3 concise factual sentences and whyItMatters one cautious sentence. The narrative should give a reader enough context to understand what happened, why it matters, what changed recently, and what remains uncertain or worth watching when supported by evidence. Never imply that the selected set is exhaustive. When continuity metadata is present, use it as context about story duration, not as proof of any factual claim.",
            },
            {
              role: "user",
              content: JSON.stringify({
                candidates: candidates.map((candidate) => ({
                  id: candidate.id,
                  category: candidate.category,
                  sourceCount: candidate.sourceCount,
                  categories: candidate.categories,
                  signalScore: candidate.signalScore,
                  continuity: candidate.continuity,
                  sources: candidate.sources.slice(0, 3).map((source) => ({
                    title: source.title,
                    publication: source.source,
                    snippet: source.description.slice(0, 220),
                    publishedAt: source.publishedAt,
                  })),
                })),
              }),
            },
          ],
        }),
        signal: AbortSignal.timeout(45_000),
      });
    } catch (error) {
      throw new BriefingProviderError(
        error instanceof Error ? error.message : "AI provider request failed.",
      );
    }

    if (!response.ok) {
      const responseText = await response.text();
      let providerMessage = "";
      try {
        const errorPayload = JSON.parse(responseText) as {
          error?: { message?: unknown } | string;
        };
        const errorValue = errorPayload.error;
        providerMessage =
          typeof errorValue === "string"
            ? errorValue
            : typeof errorValue?.message === "string"
              ? errorValue.message
              : "";
      } catch {
        // Ignore non-JSON provider error bodies; never log request headers or the API key.
      }
      const detail = providerMessage
        ? ` ${providerMessage.slice(0, 500)}`
        : "";
      throw new BriefingProviderError(
        `AI provider returned HTTP ${response.status}.${detail}`,
      );
    }

    let payload: unknown;
    try {
      payload = await response.json();
      const content = (payload as {
        choices?: Array<{ message?: { content?: unknown } }>;
      }).choices?.[0]?.message?.content;
      if (typeof content !== "string") {
        throw new Error("AI provider returned no text content.");
      }
      const parsed: unknown = JSON.parse(content);
      const validated = ModelResponse.parse(parsed);
      const knownIds = candidates.map((candidate) => candidate.id);
      const cleanNarrativeText = (value: string) => {
        let clean = value;
        for (const id of knownIds) {
          clean = clean.split(id).join("");
        }
        clean = clean.replace(/\s*\[[0-9a-f,\s-]{16,}\]/gi, "");
        // Models sometimes leak their internal source-mapping note into the prose.
        clean = clean.replace(/<u>\s*Candidate IDs:\s*[\s\S]*?<\/u>/gi, "");
        clean = clean.replace(/\bCandidate IDs:\s*[^\n<]*/gi, "");
        clean = clean.replace(/<\/?u>/gi, "");
        clean = clean.replace(/\s{2,}/g, " ").trim();
        return clean;
      };
      return {
        ...validated,
        narrativeSegments: validated.narrativeSegments.map((segment) => ({
          ...segment,
          text: cleanNarrativeText(segment.text),
          topic: cleanNarrativeText(segment.topic),
        })).filter((segment) => segment.text.length > 0),
      };
    } catch (error) {
      throw new BriefingProviderError(
        error instanceof Error
          ? `Could not validate AI response: ${error.message}`
          : "Could not validate AI response.",
      );
    }
  }
}

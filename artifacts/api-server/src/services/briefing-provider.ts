import { z } from "zod";

export type BriefingCandidate = {
  id: string;
  category: string;
  signalScore: number;
  sourceCount: number;
  categories: string[];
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
                "You are Signal's neutral news editor. You receive pre-clustered RSS headlines and short publisher-provided snippets, not full articles. Return JSON only, shaped as {stories:[{candidateId,title,summary,whyItMatters,relevanceScore}],narrativeSegments:[{id,text,topic,candidateIds}]}. Select at most 8 well-supported distinct stories and omit clusters whose evidence is too thin. Also write a coherent daily news digest as 4 to 8 short narrative segments, together forming one or two paragraphs of roughly 150 to 250 words. Each segment should cover one development, have a concise topic label, and reference one or more candidate IDs from the supplied data. Include a balanced mix of major world affairs, India, economics/business, technology and society; include sport only for genuinely major events. Do not force categories when there is no significant story. Keep every sentence traceable to the candidate IDs that support it, and include a story entry for every candidate referenced by a narrative segment so its source articles can be opened. CRITICAL: candidate IDs are internal metadata only. NEVER include candidate IDs, article IDs, UUIDs, hashes, square-bracketed references, or source citation codes in the human-readable text or topic fields. Put IDs only in candidateId and candidateIds fields. Never add facts, statistics, motives, or political judgments not supported by the supplied titles and snippets. Mark uncertainty in the wording. Keep candidateId and candidateIds exactly as supplied. For stories, summary must be 2 or 3 concise factual sentences and whyItMatters one cautious sentence.",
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
      const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\\\      const parsed: unknown = JSON.parse(content);
      return ModelResponse.parse(parsed);");
      const cleanNarrativeText = (value: string) => {
        let clean = value;
        for (const id of knownIds) {
          clean = clean.replace(new RegExp(escapeRegExp(id), "gi"), "");
        }
        clean = clean.replace(/\\s*\\[[\\da-f-]{12,}(?:\\s*,\\s*[\\da-f-]{12,})*\\]/gi, "");
        clean = clean.replace(/\\s{2,}/g, " ").trim();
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

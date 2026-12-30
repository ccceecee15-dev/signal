import { createHash } from "node:crypto";
import type { NewsArticle } from "@workspace/api-zod";
import { readAtlasSnapshot, type AtlasSignal, type AtlasStory } from "./atlas-service";
import { getNewsArticle, getNewsFeedData } from "./news-service";

export type DeepDive = {
  title: string;
  framing: string;
  overview: string;
  background: string;
  timeline: Array<{ date: string; event: string }>;
  perspectives: Array<{ actor: string; view: string; evidence: string }>;
  whyItMatters: string;
  whatToWatch: string[];
  uncertainties: string[];
  evidence: Array<{ title: string; source: string; url: string; publishedAt: string | null; role: string }>;
  generatedAt: string;
};

const cache = new Map<string, { expiresAt: number; result: DeepDive }>();
const inFlight = new Map<string, Promise<DeepDive>>();
const CACHE_TTL = 7 * 24 * 60 * 60 * 1000;
const MAX_EVIDENCE = 8;

function tokens(value: string): Set<string> {
  return new Set(value.toLowerCase().replace(/https?:\\/\\/\\S+/g, " ").replace(/[^a-z0-9 ]/g, " ").split(/\\s+/).filter(x => x.length > 2));
}
function similarity(a: string, b: string): number {
  const left = tokens(a), right = tokens(b);
  if (!left.size || !right.size) return 0;
  let common = 0;
  for (const token of left) if (right.has(token)) common++;
  return common / Math.min(left.size, right.size);
}
function articleEvidence(article: NewsArticle, role: string) {
  return { title: article.title, source: article.source, url: article.url, publishedAt: article.publishedAt?.toISOString() ?? null, role, snippet: article.description.slice(0, 500) };
}
function atlasEvidence(signal: AtlasSignal, role: string) {
  return { title: signal.title, source: signal.source, url: signal.url, publishedAt: signal.publishedAt, role, snippet: (signal.excerpt ?? "").slice(0, 500) };
}
function storyEligible(story: AtlasStory, signals: AtlasSignal[]) {
  const linked = signals.filter(item => story.articleIds.includes(item.id));
  return linked.length >= 2 || story.sourceCount >= 2;
}
function model() { return process.env.AI_RESEARCH_MODEL ?? process.env.AI_MODEL ?? "gpt-5.4-mini"; }

async function generate(title: string, seed: ReturnType<typeof articleEvidence> | ReturnType<typeof atlasEvidence>, context: Array<ReturnType<typeof articleEvidence> | ReturnType<typeof atlasEvidence>>, key: string): Promise<DeepDive> {
  const apiKey = process.env.AI_API_KEY;
  if (!apiKey) throw new Error("Deep Dive is not configured. Set AI_API_KEY on the server.");
  const endpoint = process.env.AI_API_URL ?? "https://api.openai.com/v1/chat/completions";
  const evidence = [seed, ...context].slice(0, MAX_EVIDENCE);
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
    signal: AbortSignal.timeout(60_000),
    body: JSON.stringify({
      model: model(),
      max_completion_tokens: 3_200,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: "You are Signal's careful research editor. Create an explanatory Deep Dive using ONLY the supplied evidence. The evidence consists of headlines and short snippets, not full articles. Never invent historical facts, dates, motives, quotations, statistics, actor positions or causal links. If the supplied evidence cannot support a section, say so plainly in uncertainties or omit timeline entries. Clearly distinguish reported facts, attributed perspectives and cautious analysis. Do not manufacture a false balance: include competing perspectives only when evidence actually represents them. Explain the broader context only when supported by the evidence; otherwise identify what additional research is needed. Use concise, readable prose. Return JSON with exactly: title, framing, overview, background, timeline[{date,event}], perspectives[{actor,view,evidence}], whyItMatters, whatToWatch[string], uncertainties[string]. Timeline max 6, perspectives max 4, whatToWatch max 4, uncertainties max 4. The framing field must state whether this is a developing story, a persistent issue, or a single reported event based on supplied evidence." },
        { role: "user", content: JSON.stringify({ story: title, evidence: evidence.map(({title,source,url,publishedAt,role,snippet})=>({title,source,url,publishedAt,role,snippet})) }) }
      ]
    })
  });
  if (!response.ok) throw new Error(`Deep Dive provider returned HTTP ${response.status}.`);
  const payload = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
  const content = payload.choices?.[0]?.message?.content;
  if (!content) throw new Error("Deep Dive provider returned no content.");
  const parsed = JSON.parse(content) as Omit<DeepDive, "evidence" | "generatedAt">;
  const result: DeepDive = { ...parsed, evidence: evidence.map(({title,source,url,publishedAt,role})=>({title,source,url,publishedAt,role})), generatedAt: new Date().toISOString() };
  return result;
}

export async function getDeepDive(input: { articleId?: string; atlasStoryId?: string }): Promise<DeepDive> {
  const atlas = await readAtlasSnapshot();
  let title = "";
  let seed: ReturnType<typeof articleEvidence> | ReturnType<typeof atlasEvidence> | undefined;
  let related: Array<ReturnType<typeof articleEvidence> | ReturnType<typeof atlasEvidence>> = [];
  let cacheKey = "";
  if (input.articleId) {
    const article = await getNewsArticle(input.articleId);
    if (!article) throw new Error("This article is no longer available in the current news feeds.");
    title = article.title;
    seed = articleEvidence(article, "Starting article");
    cacheKey = `article:${article.id}`;
    const signals = atlas?.reporting ?? [];
    const linkedStory = atlas?.stories.find(story => story.articleIds.includes(`rss:${article.id}`) || story.articleIds.includes(article.id));
    const relevant = linkedStory ? signals.filter(signal => linkedStory.articleIds.includes(signal.id)) : signals.filter(signal => signal.kind === "reporting" && similarity(title, signal.title) >= 0.45);
    related = relevant.filter(signal => signal.url !== article.url).slice(0, MAX_EVIDENCE - 1).map(signal => atlasEvidence(signal, "Related reporting"));
    const feed = await getNewsFeedData();
    for (const other of feed.articles) {
      if (other.id !== article.id && similarity(title, other.title) >= 0.5 && related.length < MAX_EVIDENCE - 1) related.push(articleEvidence(other, "Related coverage"));
    }
    if (related.length === 0 && article.description.trim().length < 80) throw new Error("There is not enough supporting context for a useful Deep Dive yet.");
  } else if (input.atlasStoryId) {
    const story = atlas?.stories.find(item => item.id === input.atlasStoryId);
    if (!story) throw new Error("This Atlas story is no longer available.");
    const signals = atlas?.reporting ?? [];
    const linked = signals.filter(signal => story.articleIds.includes(signal.id));
    if (!storyEligible(story, signals)) throw new Error("This story does not yet have enough independent reporting for a reliable Deep Dive.");
    title = story.title;
    const ordered = linked.slice().sort((a,b)=>String(b.publishedAt??"").localeCompare(String(a.publishedAt??"")));
    const first = ordered[0];
    if (!first) throw new Error("There is not enough reporting to build this Deep Dive.");
    seed = atlasEvidence(first, "Latest reporting");
    related = ordered.slice(1, MAX_EVIDENCE).map(signal => atlasEvidence(signal, "Earlier or additional reporting"));
    cacheKey = `atlas:${story.id}`;
  } else {
    throw new Error("Choose an article or Atlas story to explore.");
  }
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.result;
  const existing = inFlight.get(cacheKey);
  if (existing) return existing;
  const request = generate(title, seed!, related, createHash("sha256").update(cacheKey).digest("hex"))
    .then(result => { cache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL, result }); return result; })
    .finally(() => inFlight.delete(cacheKey));
  inFlight.set(cacheKey, request);
  return request;
}

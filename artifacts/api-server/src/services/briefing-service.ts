import { createHash } from "node:crypto";
import type { AtlasSnapshot, AtlasSignal, AtlasStory } from "./atlas-service";
import type {
  BriefingStory,
  NewsArticle,
  NewsCategory,
} from "@workspace/api-zod";
import { NarrativeBriefingResponseSchema, type NarrativeBriefingResponse } from "@workspace/api-zod";
import {
  BriefingConfigurationError,
  OpenAICompatibleBriefingProvider,
  type BriefingCandidate,
  type BriefingProvider,
} from "./briefing-provider";

type ArticleCluster = {
  id: string;
  articles: NewsArticle[];
  category: NewsCategory;
  categories: Set<NewsCategory>;
  sourceCount: number;
  latestPublishedAt: Date | null;
  firstPublishedAt: Date | null;
  signalScore: number;
  continuity: { status: string; firstSeenAt: string; lastPublishedAt: string | null; priorArticleCount: number } | null;
};

const ignoredTitleWords = new Set([
  "after", "amid", "among", "around", "before", "could", "from", "have",
  "into", "more", "over", "says", "that", "their", "there", "these", "this",
  "those", "today", "with", "would", "will", "what", "when", "where", "which",
  "while", "about", "report", "reports", "live", "latest", "update", "updates",
]);

const maxCandidateCount = 18;
const maxBriefedStoryCount = 12;
const topStoryCount = 6;
const discoveryWindowMs = 7 * 24 * 60 * 60 * 1000;
const continuingStoryWindowMs = 14 * 24 * 60 * 60 * 1000;

function articleDate(article: NewsArticle): Date | null {
  if (!article.publishedAt) return null;
  const date = new Date(String(article.publishedAt));
  return Number.isFinite(date.getTime()) ? date : null;
}

function titleTokens(title: string): Set<string> {
  return new Set(
    title
      .normalize("NFKC")
      .toLocaleLowerCase("en")
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .split(/\s+/)
      .map((token) => {
        if (token.length > 5 && token.endsWith("ing")) return token.slice(0, -3);
        if (token.length > 4 && token.endsWith("ed")) return token.slice(0, -2);
        if (token.length > 4 && token.endsWith("es")) return token.slice(0, -2);
        if (token.length > 3 && token.endsWith("s")) return token.slice(0, -1);
        return token;
      })
      .filter((token) => token.length > 2 && !ignoredTitleWords.has(token)),
  );
}

function titlesDescribeSameStory(left: string, right: string): boolean {
  const leftTokens = titleTokens(left);
  const rightTokens = titleTokens(right);
  const sharedCount = [...leftTokens].filter((token) => rightTokens.has(token)).length;
  const smallerTitleTokenCount = Math.min(leftTokens.size, rightTokens.size);
  if (sharedCount < 2 || smallerTitleTokenCount === 0) return false;

  const containment = sharedCount / smallerTitleTokenCount;
  const unionCount = new Set([...leftTokens, ...rightTokens]).size;
  const overlap = sharedCount / unionCount;
  return containment >= 0.67 && overlap >= 0.4;
}

function stableClusterId(articles: NewsArticle[]): string {
  const articleIds = articles.map((article) => article.id).sort();
  return createHash("sha256").update(articleIds.join("\u001f")).digest("hex").slice(0, 24);
}

function deduplicateArticles(articles: NewsArticle[]): NewsArticle[] {
  const byId = new Map<string, NewsArticle>();
  for (const article of articles) {
    if (article.title.trim() && article.url.trim()) byId.set(article.id, article);
  }
  return [...byId.values()];
}

function atlasArticle(signal: AtlasSignal): NewsArticle {
  let sourceUrl = "https://example.com";
  try { sourceUrl = new URL(signal.url).origin; } catch { /* retain safe fallback */ }
  const text = `${signal.title} ${signal.excerpt ?? ""}`.toLowerCase();
  const category = signal.issueId === "india" || signal.region === "India" || signal.region.endsWith(", India")
    ? "india"
    : /united states|washington|congress|white house|federal reserve|u\.s\./i.test(text)
      ? "united-states"
      : /technology|artificial intelligence|software|chipmaker|cybersecurity/i.test(text)
        ? "technology"
        : "international";
  return {
    id: signal.id,
    title: signal.title,
    description: signal.excerpt ?? "",
    url: signal.url,
    source: signal.source,
    sourceUrl,
    publishedAt: signal.publishedAt ? new Date(signal.publishedAt) : null,
    category,
    perspective: "unknown",
  } as NewsArticle;
}

function makeClusters(
  articles: NewsArticle[],
  now: Date,
  atlasStories: AtlasStory[] = [],
): ArticleCluster[] {
  const storyByArticleId = new Map<string, AtlasStory>();
  for (const story of atlasStories) {
    if (story.status === "cooling" && now.getTime() - Date.parse(story.lastPublishedAt ?? story.lastSeenAt) > continuingStoryWindowMs) continue;
    for (const id of story.articleIds) storyByArticleId.set(id, story);
  }
  const eligibleArticles = deduplicateArticles(articles).filter((article) => {
    const publishedAt = articleDate(article);
    const story = storyByArticleId.get(article.id);
    const isRecent = !publishedAt || now.getTime() - publishedAt.getTime() <= discoveryWindowMs;
    const isContinuing = Boolean(story) &&
      now.getTime() - Date.parse(story!.lastPublishedAt ?? story!.lastSeenAt) <= continuingStoryWindowMs;
    return isRecent || isContinuing;
  });
  eligibleArticles.sort(
    (left, right) =>
      (articleDate(right)?.getTime() ?? 0) - (articleDate(left)?.getTime() ?? 0),
  );

  const groups: NewsArticle[][] = [];
  for (const article of eligibleArticles) {
    const matchingGroup = groups.find((group) =>
      titlesDescribeSameStory(article.title, group[0].title),
    );
    if (matchingGroup) matchingGroup.push(article);
    else groups.push([article]);
  }

  return groups.map((group) => {
    const datedArticles = group
      .map((article) => ({ article, date: articleDate(article) }))
      .filter((entry): entry is { article: NewsArticle; date: Date } => Boolean(entry.date));
    const latestPublishedAt = datedArticles[0]?.date ?? null;
    const firstPublishedAt = datedArticles.at(-1)?.date ?? null;
    const uniqueSources = new Set(group.map((article) => article.source));
    const categories = new Set(group.map((article) => article.category));
    const recentSourceCount = new Set(
      datedArticles
        .filter(({ date }) => now.getTime() - date.getTime() <= 12 * 60 * 60 * 1000)
        .map(({ article }) => article.source),
    ).size;
    const ageHours = latestPublishedAt
      ? Math.max(0, (now.getTime() - latestPublishedAt.getTime()) / (60 * 60 * 1000))
      : 72;
    const sourceSignal = Math.min(28, 8 + Math.max(0, uniqueSources.size - 1) * 10);
    const recencySignal = Math.max(0, 28 * (1 - ageHours / 168));
    const categorySignal = Math.min(14, Math.max(0, categories.size - 1) * 7);
    const developmentSignal = Math.min(8, recentSourceCount * 2);
    const reportSignal = Math.min(8, Math.max(0, group.length - uniqueSources.size) * 2);
    const representative = datedArticles[0]?.article ?? group[0];
    const matchingStories = group.map((article) => storyByArticleId.get(article.id)).filter((story): story is AtlasStory => Boolean(story));
    const continuityStory = matchingStories.sort((a, b) =>
      Date.parse(b.lastPublishedAt ?? b.lastSeenAt) - Date.parse(a.lastPublishedAt ?? a.lastSeenAt),
    )[0] ?? null;
    const continuitySignal = continuityStory ? 12 : 0;

    return {
      id: stableClusterId(group),
      articles: group,
      category: representative.category,
      categories,
      sourceCount: uniqueSources.size,
      latestPublishedAt,
      firstPublishedAt,
      continuity: continuityStory ? {
        status: continuityStory.status,
        firstSeenAt: continuityStory.firstSeenAt,
        lastPublishedAt: continuityStory.lastPublishedAt,
        priorArticleCount: continuityStory.articleIds.length,
      } : null,
      signalScore: Math.min(100, Math.round(
        sourceSignal + recencySignal + categorySignal + developmentSignal + reportSignal + continuitySignal,
      )),
    };
  });
}

function candidateFor(cluster: ArticleCluster): BriefingCandidate {
  const selectedArticles = cluster.continuity
    ? [...new Map([
        ...cluster.articles.slice(0, 2),
        ...(cluster.articles.length > 2 ? [cluster.articles[cluster.articles.length - 1]] : []),
      ].map((article) => [article.id, article])).values()]
    : cluster.articles.slice(0, 2);
  return {
    id: cluster.id,
    category: cluster.category,
    signalScore: cluster.signalScore,
    sourceCount: cluster.sourceCount,
    categories: [...cluster.categories],
    continuity: cluster.continuity,
    sources: selectedArticles.map((article) => ({
      title: article.title,
      source: article.source,
      description: article.description.slice(0, 180),
      publishedAt: articleDate(article)?.toISOString() ?? null,
    })),
  };
}

export class BriefingService {
  constructor(
    private readonly provider: BriefingProvider = new OpenAICompatibleBriefingProvider(),
  ) {}

  async generate(articles: NewsArticle[], atlas?: AtlasSnapshot | null): Promise<NarrativeBriefingResponse> {
    const generatedAt = new Date();
    const atlasReporting = (atlas?.reporting ?? []).filter((signal) => signal.kind === "reporting");
    const atlasArticles = atlasReporting.map(atlasArticle);
    const combinedArticles = deduplicateArticles([...articles, ...atlasArticles]);
    const clusters = makeClusters(combinedArticles, generatedAt, atlas?.stories ?? [])
      .sort((left, right) => right.signalScore - left.signalScore)
      .slice(0, maxCandidateCount);

    if (clusters.length === 0) {
      throw new BriefingConfigurationError(
        "There is not enough recent or continuing reporting available to build a briefing.",
      );
    }

    const candidates = clusters.map(candidateFor);
    const generatedContent = await this.provider.summarize(candidates);
    const clustersById = new Map(clusters.map((cluster) => [cluster.id, cluster]));
    const stories: BriefingStory[] = generatedContent.stories
      .filter((generated) => clustersById.has(generated.candidateId))
      .map((generated) => {
        const cluster = clustersById.get(generated.candidateId)!;
        const story = {
          id: cluster.id,
          title: generated.title,
          summary: generated.summary,
          whyItMatters: generated.whyItMatters,
          category: cluster.category,
          signalScore: Math.round(
            cluster.signalScore * 0.75 + generated.relevanceScore * 0.25,
          ),
          articleIds: cluster.articles.map((article) => article.id),
          sourceCount: cluster.sourceCount,
          sources: cluster.articles.slice(0, 6).map((article) => ({
            id: article.id,
            title: article.title,
            source: article.source,
            url: article.url,
            publishedAt: articleDate(article),
          })),
          firstPublishedAt: cluster.firstPublishedAt,
          updatedAt: cluster.latestPublishedAt ?? generatedAt,
        } satisfies BriefingStory;
        return story;
      })
      .sort((left, right) => right.signalScore - left.signalScore)
      .slice(0, maxBriefedStoryCount);

    const narrativeSegments = generatedContent.narrativeSegments
      .map((segment) => ({
        id: segment.id,
        text: segment.text,
        topic: segment.topic,
        sourceArticleIds: [...new Set(
          segment.candidateIds.flatMap((candidateId) =>
            clustersById.get(candidateId)?.articles.map((article) => article.id) ?? [],
          ),
        )],
      }))
      .filter((segment) => segment.sourceArticleIds.length > 0);

    const response = {
      generatedAt,
      topStories: stories.slice(0, topStoryCount),
      alsoHappening: stories.slice(topStoryCount),
      narrativeSegments,
    };
    return NarrativeBriefingResponseSchema.parse(response);
  }
}

export const briefingService = new BriefingService();
import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNowStrict } from 'date-fns';
import { ArrowUpRight, BookOpen, Check, Copy, ExternalLink, RefreshCw, X } from 'lucide-react';
import { Link } from 'wouter';
import {
  getGetBriefingQueryKey,
  useGetBriefing,
  useRefreshBriefing,
  type BriefingResponse,
} from '@workspace/api-client-react';
import { EmptyState, Eyebrow } from '../components/SignalUI';

type NarrativeSegment = BriefingResponse['narrativeSegments'][number];
type BriefingSource = BriefingResponse['topStories'][number]['sources'][number];

function relativeTime(value: Date | string | null): string {
  if (!value) return 'time unavailable';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'time unavailable'
    : formatDistanceToNowStrict(date, { addSuffix: true });
}

function NarrativeSourcePanel({
  segment,
  sources,
  onClose,
}: {
  segment: NarrativeSegment;
  sources: BriefingSource[];
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/25" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="source-panel-title"
        className="flex h-full w-full max-w-[480px] flex-col overflow-y-auto border-l border-border bg-background shadow-2xl"
      >
        <header className="sticky top-0 flex items-start justify-between gap-4 border-b border-border bg-background px-6 py-5">
          <div>
            <Eyebrow>Sources behind this passage</Eyebrow>
            <h2 id="source-panel-title" className="serif mt-2 text-[25px] leading-tight">{segment.topic}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close sources" className="p-2 text-muted-foreground hover:text-foreground">
            <X size={18} />
          </button>
        </header>
        <div className="px-6 py-5">
          <p className="border-l-2 border-primary/50 pl-3 text-[12px] leading-6 text-muted-foreground">
            “{segment.text}”
          </p>
          <div className="mb-3 mt-7 flex items-baseline justify-between">
            <h3 className="text-[10px] font-semibold uppercase tracking-[.14em]">Suggested reading order</h3>
            <span className="text-[10px] text-muted-foreground">{sources.length} {sources.length === 1 ? 'article' : 'articles'}</span>
          </div>
          <ol className="space-y-3">
            {sources.map((source, index) => (
              <li key={source.id} className="border-t border-border pt-3">
                <div className="mb-1 flex items-center gap-2 text-[9px] font-semibold uppercase tracking-[.1em] text-primary">
                  <span>{String(index + 1).padStart(2, '0')}</span>
                  <span>{index === 0 ? 'Start here · Most recent report' : 'Additional coverage'}</span>
                </div>
                <a href={source.url} target="_blank" rel="noreferrer" className="group flex items-start justify-between gap-3">
                  <span className="text-[13px] leading-5 group-hover:text-primary">{source.title}</span>
                  <ExternalLink size={13} className="mt-1 shrink-0 text-muted-foreground" />
                </a>
                <p className="mt-1 text-[10px] text-muted-foreground">
                  {source.source} · {relativeTime(source.publishedAt)}
                </p>
                <div className="mt-2">
                  <Link href={`/news/${source.id}`} onClick={onClose} className="inline-flex items-center gap-1 text-[10px] text-primary hover:underline">
                    Open in Signal <ArrowUpRight size={11} />
                  </Link>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-6 text-[10px] leading-5 text-muted-foreground">
            Reading order is a convenience based on the available feed metadata, not an assessment of publisher credibility or article quality.
          </p>
        </div>
      </section>
    </div>
  );
}

export function BriefingPage() {
  const queryClient = useQueryClient();
  const briefingQuery = useGetBriefing({
    query: {
      queryKey: getGetBriefingQueryKey(),
      staleTime: Infinity,
      retry: false,
    },
  });
  const refreshMutation = useRefreshBriefing();
  const [refreshStatus, setRefreshStatus] = useState<'updated' | 'error' | null>(null);
  const [activeSegmentId, setActiveSegmentId] = useState<string | null>(null);
  const [shareStatus, setShareStatus] = useState<'copied' | 'error' | null>(null);
  const briefing = briefingQuery.data;

  const allStories = useMemo(
    () => [...(briefing?.topStories ?? []), ...(briefing?.alsoHappening ?? [])],
    [briefing],
  );
  const sourceById = useMemo(() => {
    const map = new Map<string, BriefingSource>();
    allStories.forEach((story) => story.sources.forEach((source) => map.set(source.id, source)));
    return map;
  }, [allStories]);
  const activeSegment = briefing?.narrativeSegments.find((segment) => segment.id === activeSegmentId);
  const activeSources = activeSegment
    ? activeSegment.sourceArticleIds
        .map((id) => sourceById.get(id))
        .filter((source): source is BriefingSource => Boolean(source))
        .sort((a, b) => {
          const aTime = a.publishedAt ? new Date(a.publishedAt).getTime() : 0;
          const bTime = b.publishedAt ? new Date(b.publishedAt).getTime() : 0;
          return bTime - aTime;
        })
    : [];

  const copyBriefing = async () => {
    if (!briefing) return;
    const sections = briefing.narrativeSegments.map((segment, index) => {
      const sources = [...new Set(segment.sourceArticleIds)]
        .map((id) => sourceById.get(id))
        .filter((source): source is BriefingSource => Boolean(source));
      const sourceLines = sources.map((source) => `- ${source.title} — ${source.source}\n  ${source.url}`);
      return [
        `${index + 1}. ${segment.topic.toUpperCase()}`,
        segment.text,
        ...(sourceLines.length ? ['', 'Sources:', ...sourceLines] : []),
      ].join('\n');
    });
    const alsoHappening = briefing.alsoHappening.map((story) =>
      `• ${story.title}\n${story.summary}\nWhy it matters: ${story.whyItMatters}`,
    );
    const text = [
      'SIGNAL — THE DAY, IN PERSPECTIVE',
      briefing.generatedAt ? new Date(briefing.generatedAt).toLocaleString() : 'Time unavailable',
      '',
      ...sections.flatMap((section) => [section, '']),
      ...(alsoHappening.length ? ['ALSO IN THE NEWS', '', ...alsoHappening] : []),
      '',
      'A source-linked briefing from Signal.',
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setShareStatus('copied');
    } catch {
      setShareStatus('error');
    }
  };

  const refreshBriefing = async () => {
    setRefreshStatus(null);
    try {
      const updated = await refreshMutation.mutateAsync();
      queryClient.setQueryData(getGetBriefingQueryKey(), updated);
      setActiveSegmentId(null);
      setRefreshStatus('updated');
    } catch {
      setRefreshStatus('error');
    }
  };

  return (
    <>
      <header className="mb-7 flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <Eyebrow>Your briefing</Eyebrow>
          <h1 className="serif mt-2 text-[37px] leading-[1.08] md:text-[44px]" data-testid="heading-your-briefing">
            The day, in perspective.
          </h1>
          <p className="mt-3 max-w-[650px] text-[12px] leading-5 text-muted-foreground">
            A concise, source-linked account of the developments shaping today.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2">
          {refreshStatus === 'updated' ? <span className="text-[10px] text-muted-foreground" role="status">Updated just now</span> : null}
          {refreshStatus === 'error' ? <span className="max-w-[230px] text-[10px] leading-4 text-muted-foreground" role="alert">Could not refresh. Your previous briefing is unchanged.</span> : null}
          {shareStatus === 'error' ? <span className="text-[10px] text-muted-foreground" role="alert">Could not copy. Check clipboard permissions.</span> : null}
          {briefing?.narrativeSegments?.length ? (
            <button
              type="button"
              onClick={copyBriefing}
              className="inline-flex min-h-9 items-center justify-center gap-2 border border-border px-3 py-2 text-[11px] text-muted-foreground hover:border-primary hover:text-foreground"
              data-testid="button-share-briefing"
            >
              {shareStatus === 'copied' ? <Check size={13} /> : <Copy size={13} />}
              {shareStatus === 'copied' ? 'Copied briefing' : 'Share briefing'}
            </button>
          ) : null}
          <button
            type="button"
            onClick={refreshBriefing}
            disabled={refreshMutation.isPending}
            className="inline-flex min-h-9 min-w-[145px] items-center justify-center gap-2 border border-border px-3 py-2 text-[11px] text-muted-foreground hover:border-primary hover:text-foreground disabled:cursor-wait disabled:opacity-60"
            data-testid="button-refresh-briefing"
          >
            <RefreshCw size={13} className={refreshMutation.isPending ? 'animate-spin' : ''} />
            {refreshMutation.isPending ? 'Preparing briefing' : 'Refresh briefing'}
          </button>
        </div>
      </header>

      {briefingQuery.isError && !briefing ? (
        <p className="mb-5 text-[11px] text-muted-foreground" role="alert">The saved briefing could not be loaded. Try refreshing to generate a new one.</p>
      ) : null}

      {briefingQuery.isLoading ? (
        <div className="animate-pulse border-t border-border" aria-label="Loading briefing">
          <div className="py-8"><div className="h-3 w-32 bg-muted/70" /><div className="mt-5 h-5 w-full bg-muted/70" /><div className="mt-3 h-5 w-5/6 bg-muted/70" /><div className="mt-3 h-5 w-4/5 bg-muted/70" /></div>
        </div>
      ) : null}

      {!briefingQuery.isLoading && briefing?.narrativeSegments?.length ? (
        <section aria-labelledby="heading-daily-narrative" className="max-w-[780px]">
          <div className="mb-7 flex items-center justify-between border-b border-border pb-3">
            <h2 id="heading-daily-narrative" className="text-[10px] font-semibold uppercase tracking-[.15em]">Today’s briefing</h2>
            <span className="text-[10px] text-muted-foreground">{briefing.narrativeSegments.length} linked developments</span>
          </div>

          <div className="space-y-7 sm:space-y-8" data-testid="daily-narrative">
            {briefing.narrativeSegments.map((segment, index) => {
              const sourceCount = segment.sourceArticleIds.filter((id) => sourceById.has(id)).length;
              return (
                <article key={segment.id} className="group">
                  <div className="mb-2 flex items-center gap-3">
                    <span className="text-[10px] font-semibold tabular-nums tracking-[.12em] text-primary/75">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span className="h-px w-5 bg-border" />
                    <span className="text-[10px] font-semibold uppercase tracking-[.13em] text-muted-foreground">
                      {segment.topic}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveSegmentId(segment.id)}
                    className="serif block max-w-[740px] text-left text-[19px] leading-[1.72] tracking-[-.018em] text-foreground decoration-primary/40 underline decoration-dotted underline-offset-[5px] transition-colors hover:text-primary focus-visible:rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary sm:text-[21px] sm:leading-[1.75]"
                    aria-label={`Show sources for ${segment.topic}`}
                    data-testid={`briefing-segment-${segment.id}`}
                  >
                    {segment.text}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSegmentId(segment.id)}
                    className="mt-3 inline-flex items-center gap-1.5 text-[10px] font-medium text-muted-foreground transition-colors hover:text-primary"
                    aria-label={`Read ${sourceCount} sources for ${segment.topic}`}
                  >
                    <BookOpen size={11} />
                    {sourceCount} {sourceCount === 1 ? 'source' : 'sources'}
                    <ArrowUpRight size={10} />
                  </button>
                </article>
              );
            })}
          </div>

          <div className="mt-9 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border pt-4 text-[10px] text-muted-foreground">
            <span>{new Set(briefing.narrativeSegments.flatMap((segment) => segment.sourceArticleIds)).size} source articles</span>
            <span>·</span>
            <span>Generated {relativeTime(briefing.generatedAt)}</span>
            <span className="ml-auto">Select a passage to explore its sources</span>
          </div>
          {briefing.alsoHappening.length ? (
            <div className="mt-12 border-t border-border pt-5">
              <h2 className="text-[10px] font-semibold uppercase tracking-[.15em]">Also in the news</h2>
              <div className="mt-2 divide-y divide-border">
                {briefing.alsoHappening.map((story) => (
                  <div key={story.id} className="py-4">
                    <p className="text-[13px] font-medium leading-5">{story.title}</p>
                    <p className="mt-1.5 text-[12px] leading-6 text-muted-foreground">{story.summary}</p>
                    <p className="mt-2 text-[11px] leading-5 text-foreground/80">{story.whyItMatters}</p>
                    {story.firstPublishedAt && story.updatedAt &&
                    new Date(story.updatedAt).getTime() - new Date(story.firstPublishedAt).getTime() > 24 * 60 * 60 * 1000 ? (
                      <p className="mt-2 text-[9px] uppercase tracking-[.1em] text-muted-foreground">
                        Ongoing · first reported {relativeTime(story.firstPublishedAt)}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {!briefingQuery.isLoading && briefing && !briefing.narrativeSegments?.length ? (
        <EmptyState
          title="Your next briefing will read differently"
          text="Refresh the briefing to generate a concise daily narrative with clickable passages and source links."
        />
      ) : null}

      {!briefingQuery.isLoading && !briefingQuery.isError && !briefing ? (
        <EmptyState
          title="Your briefing is ready when you are"
          text="Refresh to fetch the latest RSS coverage and prepare a source-linked daily narrative."
        />
      ) : null}

      {activeSegment ? (
        <NarrativeSourcePanel segment={activeSegment} sources={activeSources} onClose={() => setActiveSegmentId(null)} />
      ) : null}
    </>
  );
}

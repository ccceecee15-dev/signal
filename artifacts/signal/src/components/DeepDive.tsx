import { useState } from 'react';
import { BookOpen, ExternalLink, LoaderCircle, X } from 'lucide-react';

type DeepDiveData = {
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

export function DeepDiveButton({ articleId, atlasStoryId, compact = false }: { articleId?: string; atlasStoryId?: string; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState<DeepDiveData | null>(null);

  const activate = async () => {
    setOpen(true);
    if (data || loading) return;
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/deep-dive', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(articleId ? { articleId } : { atlasStoryId }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? 'Deep Dive could not be generated.');
      setData(result as DeepDiveData);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Deep Dive could not be generated.');
    } finally {
      setLoading(false);
    }
  };

  return <>
    <button type="button" onClick={() => void activate()} disabled={loading}
      className={compact
        ? 'inline-flex items-center gap-1.5 border border-border px-2.5 py-1.5 text-[10px] text-muted-foreground hover:border-primary hover:text-primary disabled:opacity-50'
        : 'inline-flex items-center gap-2 border border-primary/50 px-3 py-2 text-[11px] font-medium text-primary hover:bg-primary/[.05] disabled:opacity-50'}
      data-testid="button-deep-dive">
      {loading ? <LoaderCircle size={13} className="animate-spin" /> : <BookOpen size={13} />}
      {loading ? 'Researching…' : 'Deep Dive'}
    </button>
    {open ? <div className="fixed inset-0 z-[70] flex justify-end bg-black/35" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setOpen(false); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="deep-dive-title" className="flex h-full w-full max-w-[760px] flex-col overflow-y-auto border-l border-border bg-background shadow-2xl">
        <header className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-border bg-background px-6 py-5 md:px-9">
          <div><p className="text-[9px] font-semibold uppercase tracking-[.16em] text-primary">Signal research · On demand</p><h2 id="deep-dive-title" className="serif mt-2 text-[30px] leading-tight">Deep Dive</h2><p className="mt-1 text-[10px] text-muted-foreground">AI-generated context from the reporting available to Signal.</p></div>
          <button type="button" onClick={() => setOpen(false)} aria-label="Close Deep Dive" className="p-2 text-muted-foreground hover:text-foreground"><X size={18}/></button>
        </header>
        <div className="px-6 py-6 md:px-9">
          {loading ? <div className="py-16 text-center"><LoaderCircle size={22} className="mx-auto animate-spin text-primary"/><p className="mt-4 text-[12px]">Putting the reporting in context…</p><p className="mt-2 text-[10px] text-muted-foreground">This only runs because you asked for it.</p></div> : null}
          {error ? <div className="border border-border p-4"><p className="text-[12px]">{error}</p><button type="button" onClick={() => { setData(null); void activate(); }} className="mt-3 text-[10px] text-primary hover:underline">Try again</button></div> : null}
          {data ? <article className="mx-auto max-w-[620px]">
            <p className="text-[9px] font-semibold uppercase tracking-[.14em] text-primary">{data.framing}</p>
            <h3 className="serif mt-3 text-[28px] leading-tight">{data.title}</h3>
            <section className="mt-7"><h4 className="text-[10px] font-semibold uppercase tracking-[.14em] text-muted-foreground">The short version</h4><p className="serif mt-2 text-[18px] leading-[1.65]">{data.overview}</p></section>
            <section className="mt-7 border-t border-border pt-5"><h4 className="text-[10px] font-semibold uppercase tracking-[.14em] text-muted-foreground">Background and context</h4><p className="mt-3 text-[13px] leading-7 text-foreground/85">{data.background}</p></section>
            {data.timeline?.length ? <section className="mt-7 border-t border-border pt-5"><h4 className="text-[10px] font-semibold uppercase tracking-[.14em] text-muted-foreground">Timeline</h4><div className="mt-3 space-y-4 border-l border-border pl-4">{data.timeline.map((item,index)=><div key={index}><p className="text-[9px] font-semibold uppercase tracking-wide text-primary">{item.date}</p><p className="mt-1 text-[12px] leading-6">{item.event}</p></div>)}</div></section> : null}
            {data.perspectives?.length ? <section className="mt-7 border-t border-border pt-5"><h4 className="text-[10px] font-semibold uppercase tracking-[.14em] text-muted-foreground">Perspectives and interests</h4><div className="mt-3 divide-y divide-border">{data.perspectives.map((item,index)=><div key={index} className="py-3"><p className="text-[12px] font-medium">{item.actor}</p><p className="mt-1 text-[12px] leading-6 text-foreground/85">{item.view}</p><p className="mt-1 text-[10px] leading-5 text-muted-foreground">Evidence: {item.evidence}</p></div>)}</div></section> : null}
            <section className="mt-7 border-t border-border pt-5"><h4 className="text-[10px] font-semibold uppercase tracking-[.14em] text-muted-foreground">Why it matters</h4><p className="mt-2 text-[13px] leading-7">{data.whyItMatters}</p></section>
            {data.whatToWatch?.length ? <section className="mt-7 border-t border-border pt-5"><h4 className="text-[10px] font-semibold uppercase tracking-[.14em] text-muted-foreground">What to watch next</h4><ul className="mt-3 list-disc space-y-2 pl-4 text-[12px] leading-6">{data.whatToWatch.map((item,index)=><li key={index}>{item}</li>)}</ul></section> : null}
            {data.uncertainties?.length ? <section className="mt-7 border-t border-border pt-5"><h4 className="text-[10px] font-semibold uppercase tracking-[.14em] text-muted-foreground">What remains unclear</h4><ul className="mt-3 list-disc space-y-2 pl-4 text-[12px] leading-6 text-muted-foreground">{data.uncertainties.map((item,index)=><li key={index}>{item}</li>)}</ul></section> : null}
            <section className="mt-8 border-t border-border pt-5"><h4 className="text-[10px] font-semibold uppercase tracking-[.14em] text-muted-foreground">Evidence used</h4><p className="mt-1 text-[10px] text-muted-foreground">The model was given headlines and short excerpts, not full articles. These are the reports used to prepare this explanation.</p><div className="mt-3 divide-y divide-border">{data.evidence.map((item,index)=><a key={index} href={item.url} target="_blank" rel="noreferrer" className="flex items-start justify-between gap-3 py-3"><span><span className="block text-[11px] leading-5 hover:text-primary">{item.title}</span><span className="mt-1 block text-[9px] text-muted-foreground">{item.source} · {item.role}</span></span><ExternalLink size={12} className="mt-1 shrink-0 text-muted-foreground"/></a>)}</div></section>
            <p className="mt-6 text-[9px] leading-5 text-muted-foreground">Generated {new Date(data.generatedAt).toLocaleString()}. This is an evidence-limited explanation, not a definitive account. Verify consequential claims against the original reporting.</p>
          </article> : null}
        </div>
      </section>
    </div> : null}
  </>;
}

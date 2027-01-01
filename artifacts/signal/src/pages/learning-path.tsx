import { BookOpen, Compass, Layers3, Youtube } from 'lucide-react';
import { PageHeading, Eyebrow } from '../components/SignalUI';

const tracks = [
  { name: 'Economics & inequality', detail: 'Markets, labour, wealth, taxation and public policy.', weekly: '2 lessons', tone: 'bg-[#9d7950]' },
  { name: 'Philosophy & critical thinking', detail: 'Ethics, knowledge, logic, religion and intellectual humility.', weekly: '2 lessons', tone: 'bg-[#635566]' },
  { name: 'Bangalore, India & society', detail: 'Cities, housing, transport, institutions, history and social change.', weekly: '1–2 lessons', tone: 'bg-[#6d8377]' },
  { name: 'Politics & global history', detail: 'Power, geopolitics, political systems and competing ideologies.', weekly: '1 lesson', tone: 'bg-[#617a8a]' },
  { name: 'Science, technology & society', detail: 'Scientific ideas, AI and the consequences of new technologies.', weekly: '1 lesson', tone: 'bg-[#597e7b]' },
  { name: 'Open exploration', detail: 'A worthwhile surprise or a perspective that challenges the usual frame.', weekly: '0–1 lesson', tone: 'bg-[#ad7565]' },
];

export function LearningPathPage() {
  return <div className="mx-auto max-w-[1000px]">
    <PageHeading eyebrow="Learn deliberately · 2027" title="Learning Path" description="A weekly course built from thoughtful videos. A small, balanced playlist; context for each lesson; and ideas that connect across disciplines." />
    <section className="mb-10 border-y border-border py-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><Eyebrow>First edition · setup</Eyebrow><h2 className="serif mt-2 text-[29px] leading-tight">Build a better mental model of the world.</h2></div>
        <span className="border border-border px-3 py-1.5 text-[10px] uppercase tracking-[.12em] text-muted-foreground">Not connected</span>
      </div>
      <p className="mt-4 max-w-[700px] text-[13px] leading-7 text-muted-foreground">Signal will use your subscriptions as a starting pool—not as a recommendation algorithm. Each week it will select roughly 8–10 worthwhile videos across the learning tracks below, add contrasting perspectives where useful, and explain what to pay attention to. If a week has fewer good videos, it will stay shorter rather than pad the list.</p>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <div className="flex gap-3 border border-border p-4"><Youtube size={19} className="mt-0.5 shrink-0 text-primary"/><div><p className="text-[12px] font-semibold">Connect your YouTube account</p><p className="mt-1 text-[11px] leading-5 text-muted-foreground">Read-only access to your channel subscriptions and public video metadata. Signal will not like, save, upload or change anything on YouTube.</p></div></div>
        <div className="flex gap-3 border border-border p-4"><BookOpen size={19} className="mt-0.5 shrink-0 text-primary"/><div><p className="text-[12px] font-semibold">One edition per week</p><p className="mt-1 text-[11px] leading-5 text-muted-foreground">The playlist stays stable once generated. You can explicitly regenerate it; previous editions and your progress should remain available.</p></div></div>
      </div>
      <p className="mt-5 text-[11px] leading-5 text-muted-foreground">Account connection is the next implementation step. It needs a Google Cloud OAuth client configured for this Signal instance; no credentials are required in the browser or in chat.</p>
    </section>
    <section className="mb-10">
      <div className="mb-5 flex items-end justify-between gap-4"><div><Eyebrow>Every week · balanced by design</Eyebrow><h2 className="serif mt-2 text-[27px]">The learning tracks</h2></div><span className="text-[10px] text-muted-foreground">Illustrative weekly mix</span></div>
      <div className="grid gap-px border border-border bg-border sm:grid-cols-2">
        {tracks.map(track=><article key={track.name} className="bg-background p-5"><div className="flex items-center justify-between gap-3"><span className="flex items-center gap-2 text-[12px] font-semibold"><span className={track.tone + " h-2 w-2 rounded-full"}/>{track.name}</span><span className="shrink-0 text-[10px] text-muted-foreground">{track.weekly}</span></div><p className="mt-3 pl-4 text-[11px] leading-5 text-muted-foreground">{track.detail}</p></article>)}
      </div>
      <p className="mt-3 text-[10px] leading-5 text-muted-foreground">These are editorial guardrails, not quotas. A video can serve more than one track, and the system should never include weak material just to fill a slot.</p>
    </section>
    <section className="border-t border-border pt-7">
      <div className="flex items-center gap-2"><Layers3 size={16} className="text-primary"/><Eyebrow>How the course will work</Eyebrow></div>
      <div className="mt-5 grid gap-6 md:grid-cols-3">
        <div><p className="serif text-[22px]">01 · Curate</p><p className="mt-2 text-[11px] leading-6 text-muted-foreground">Filter new uploads from your subscriptions, discover strong additions, and assess metadata before spending AI tokens on deeper review.</p></div>
        <div><p className="serif text-[22px]">02 · Understand</p><p className="mt-2 text-[11px] leading-6 text-muted-foreground">Get a weekly introduction, a reason for each selection, learning objectives, useful disagreements and links between ideas.</p></div>
        <div><p className="serif text-[22px]">03 · Reflect</p><p className="mt-2 text-[11px] leading-6 text-muted-foreground">Mark lessons watched, save them and leave short reflections. Progress should shape future editions without narrowing your perspective.</p></div>
      </div>
    </section>
    <div className="mt-10 flex items-start gap-2 border-t border-border pt-5 text-[10px] leading-5 text-muted-foreground"><Compass size={14} className="mt-0.5 shrink-0"/>Signal will distinguish what it can infer from titles and descriptions from claims supported by transcript content. It will not pretend to have analysed a video it has not inspected.</div>
  </div>;
}

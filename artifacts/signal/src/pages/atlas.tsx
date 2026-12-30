import { useMemo, useState } from 'react';
import { ArrowUpRight, BookOpen, Globe2, MapPin, Radio, Search } from 'lucide-react';
import { useGetNews } from '@workspace/api-client-react';
import { Eyebrow, formatPublishedTime } from '../components/SignalUI';

type Issue = {
  id: string; name: string; region: string; category: string; status: 'Ongoing' | 'Monitoring';
  x: number; y: number; summary: string; why: string; context: string;
  keywords: string[];
};

const issues: Issue[] = [
  { id:'sudan',name:'Sudan conflict',region:'Northeast Africa',category:'Conflict & humanitarian',status:'Ongoing',x:56.5,y:49,summary:'A war between the Sudanese Armed Forces and the Rapid Support Forces has driven mass displacement, severe food insecurity and a prolonged humanitarian emergency.',why:'The conflict affects civilian protection, regional stability and access to humanitarian assistance across the region.',context:'The current war began in April 2023 after tensions between rival military formations escalated into open conflict. Its roots include Sudan’s contested political transition and the legacy of earlier conflicts.',keywords:['sudan','darfur','khartoum','rapid support forces','saf'] },
  { id:'ukraine',name:'Russia–Ukraine war',region:'Eastern Europe',category:'Conflict & security',status:'Ongoing',x:57.5,y:31,summary:'Russia’s full-scale invasion of Ukraine continues to shape European security, military policy, energy markets and international diplomacy.',why:'Developments affect civilian life, European security arrangements, sanctions and global food and energy markets.',context:'Russia launched its full-scale invasion in February 2022, following the annexation of Crimea in 2014 and conflict in eastern Ukraine. The war has evolved through shifting front lines, international military support and diplomatic efforts.',keywords:['ukraine','russia','kyiv','donbas','zelensky','moscow'] },
  { id:'palestine',name:'Israel–Palestine',region:'Eastern Mediterranean',category:'Conflict & humanitarian',status:'Ongoing',x:59.5,y:39,summary:'The Israeli–Palestinian conflict continues to involve questions of security, occupation, Palestinian statehood, civilian protection and regional diplomacy.',why:'Its humanitarian consequences and regional implications make it a continuing international concern beyond individual news cycles.',context:'The conflict has a long history involving competing national movements, displacement, occupation, wars and failed political negotiations. Developments in Gaza, the West Bank and Israel are connected but distinct.',keywords:['palestine','gaza','israel','west bank','hamas','jerusalem'] },
  { id:'haiti',name:'Haiti instability',region:'Caribbean',category:'Governance & humanitarian',status:'Ongoing',x:27.5,y:48,summary:'Haiti faces overlapping security, governance and humanitarian challenges, including armed-group violence and pressure on public institutions.',why:'The crisis has consequences for civilian safety, migration, regional diplomacy and the delivery of basic services.',context:'Political instability and institutional weakness have deepened over many years, compounded by economic hardship, natural disasters and the expansion of armed groups.',keywords:['haiti','port-au-prince','gangs','caribbean'] },
  { id:'taiwan',name:'Taiwan Strait',region:'East Asia',category:'Security & diplomacy',status:'Monitoring',x:82,y:46,summary:'Relations between China and Taiwan remain a major regional security issue, involving sovereignty claims, military activity and international diplomacy.',why:'The Strait is strategically important for regional stability and global technology supply chains.',context:'The political status of Taiwan has remained contested since the Chinese civil war. Beijing claims Taiwan, while Taiwan has its own elected government and political institutions.',keywords:['taiwan','china','strait','beijing','taipei'] },
  { id:'myanmar',name:'Myanmar crisis',region:'Southeast Asia',category:'Conflict & humanitarian',status:'Ongoing',x:76,y:51,summary:'Myanmar remains affected by armed conflict and political upheaval following the military coup of February 2021.',why:'The crisis affects civilians, regional displacement and the wider security and diplomatic landscape in Southeast Asia.',context:'The military takeover overturned the elected government and triggered widespread resistance. Multiple armed groups and ethnic organisations are involved in a fragmented conflict.',keywords:['myanmar','burma','yangon','junta'] },
  { id:'sahel',name:'Sahel security crisis',region:'West Africa',category:'Security & governance',status:'Ongoing',x:47,y:49,summary:'Parts of the Sahel face persistent insecurity, displacement and governance challenges involving armed groups and changing regional alliances.',why:'The situation has cross-border implications for civilian protection, food security and regional cooperation.',context:'The crisis has developed over more than a decade, with insecurity spreading across parts of Mali, Burkina Faso and Niger amid political upheaval and changing international partnerships.',keywords:['sahel','mali','burkina faso','niger'] },
  { id:'climate',name:'Climate & extreme weather',region:'Global',category:'Climate',status:'Monitoring',x:49,y:19,summary:'Climate change is intensifying risks from heat, extreme rainfall, drought and ecosystem disruption, with impacts varying across regions.',why:'Climate impacts connect public health, food systems, infrastructure, migration and economic resilience.',context:'The scientific understanding of human-driven warming is well established. Local impacts and adaptation needs differ, making sustained monitoring important.',keywords:['climate','heatwave','drought','flood','emissions'] },
];

const continents = [
  'M75 76 L93 58 112 54 127 61 135 75 127 88 116 92 108 108 96 111 88 98 79 94 71 84 Z',
  'M125 111 L139 113 148 126 151 145 143 166 137 184 128 171 125 150 117 135 Z',
  'M235 65 L249 54 274 52 291 60 304 73 299 86 282 88 273 100 260 94 249 81 237 82 Z',
  'M265 99 L281 95 298 109 304 128 296 151 287 173 275 162 269 141 260 121 Z',
  'M303 67 L326 53 355 55 374 66 402 64 427 76 452 77 472 91 463 105 443 107 426 117 405 111 390 122 369 116 355 106 338 110 324 98 307 94 Z',
  'M363 121 L385 117 403 130 414 153 404 177 389 192 374 179 366 157 353 141 Z',
  'M448 142 L468 137 489 147 493 165 480 178 459 173 447 158 Z',
];

export function AtlasPage() {
  const [selectedId, setSelectedId] = useState('sudan');
  const [query, setQuery] = useState('');
  const { data, isLoading, isError } = useGetNews();
  const selected = issues.find(issue => issue.id === selectedId) ?? issues[0];
  const articles = useMemo(() => {
    const terms = selected.keywords;
    return (data?.articles ?? []).filter(article => {
      const haystack = `${article.title} ${article.description ?? ''}`.toLowerCase();
      return terms.some(term => haystack.includes(term));
    }).slice(0, 8);
  }, [data, selected]);
  const visibleIssues = issues.filter(issue => `${issue.name} ${issue.region} ${issue.category}`.toLowerCase().includes(query.toLowerCase()));

  return <div className="space-y-8">
    <header className="border-b border-border pb-6">
      <Eyebrow>World monitor</Eyebrow>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="serif text-[40px] leading-none md:text-[46px]">Atlas</h1><p className="mt-3 max-w-[650px] text-[13px] leading-6 text-muted-foreground">The stories that matter don't disappear when the headlines move on.</p></div>
        <div className="flex items-center gap-2 text-[10px] text-muted-foreground"><span className="h-2 w-2 rounded-full bg-primary"/>{issues.length} tracked topics · editorial preview</div>
      </div>
    </header>

    <section className="grid gap-6 xl:grid-cols-[minmax(0,1.45fr)_minmax(300px,.8fr)]">
      <div className="min-w-0">
        <div className="mb-3 flex items-center justify-between"><h2 className="text-[10px] font-semibold uppercase tracking-[.15em]">Explore the world</h2><span className="text-[10px] text-muted-foreground">Select a marker</span></div>
        <div className="relative overflow-hidden border border-border bg-[hsl(var(--sidebar))] p-3 sm:p-5" data-testid="atlas-world-map">
          <svg viewBox="0 0 540 225" role="img" aria-label="Stylised world map with selectable issue markers" className="h-auto w-full">
            <defs><pattern id="atlas-grid" width="27" height="22" patternUnits="userSpaceOnUse"><path d="M 27 0 L 0 0 0 22" fill="none" stroke="currentColor" strokeOpacity=".055" strokeWidth=".7"/></pattern></defs>
            <rect width="540" height="225" fill="url(#atlas-grid)"/>
            {continents.map((path,index)=><path key={index} d={path} fill="hsl(var(--muted-foreground))" fillOpacity=".13" stroke="hsl(var(--muted-foreground))" strokeOpacity=".25" strokeWidth="1.1"/>)}
            {issues.filter(issue=>issue.id!=='climate').map(issue=><g key={issue.id} role="button" tabIndex={0} aria-label={`Explore ${issue.name}`} onClick={()=>setSelectedId(issue.id)} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();setSelectedId(issue.id)}}} className="cursor-pointer">
              <circle cx={issue.x*5.4} cy={issue.y*2.25} r={selectedId===issue.id?8:5.5} fill={selectedId===issue.id?'hsl(var(--primary))':'hsl(var(--primary))'} fillOpacity={selectedId===issue.id?'.95':'.65'} stroke="hsl(var(--background))" strokeWidth="2"/>
              {selectedId===issue.id&&<circle cx={issue.x*5.4} cy={issue.y*2.25} r="13" fill="none" stroke="hsl(var(--primary))" strokeOpacity=".55" strokeWidth="1.3"/>}
            </g>)}
          </svg>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border pt-3 text-[9px] text-muted-foreground"><span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-primary"/>Tracked issue</span><span>Markers indicate editorially tracked topics, not live conflict intensity.</span></div>
        </div>
        <label className="mt-4 flex items-center gap-2 border border-border px-3 py-2 text-muted-foreground"><Search size={13}/><input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Find a tracked issue…" className="w-full bg-transparent text-[11px] text-foreground outline-none placeholder:text-muted-foreground"/></label>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {visibleIssues.map(issue=><button key={issue.id} onClick={()=>setSelectedId(issue.id)} className={`flex items-center justify-between gap-3 border px-3 py-3 text-left transition-colors ${selectedId===issue.id?'border-primary bg-primary/[.04]':'border-border hover:border-primary/50'}`}><span className="min-w-0"><span className="block text-[12px] font-medium">{issue.name}</span><span className="mt-1 block text-[10px] text-muted-foreground">{issue.region}</span></span><span className="shrink-0 text-[9px] uppercase tracking-wider text-muted-foreground">{issue.status}</span></button>)}
        </div>
      </div>

      <aside className="border-t border-border pt-4 xl:border-l xl:border-t-0 xl:pl-6 xl:pt-0" aria-live="polite">
        <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.14em] text-primary"><MapPin size={12}/>{selected.region}</div>
        <h2 className="serif mt-3 text-[29px] leading-tight">{selected.name}</h2>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-[9px] uppercase tracking-[.1em] text-muted-foreground"><span className="border border-border px-2 py-1">{selected.category}</span><span className="border border-border px-2 py-1">{selected.status}</span></div>
        <h3 className="mt-7 text-[10px] font-semibold uppercase tracking-[.13em]">What's happening</h3>
        <p className="mt-2 text-[12px] leading-6 text-muted-foreground">{selected.summary}</p>
        <h3 className="mt-5 text-[10px] font-semibold uppercase tracking-[.13em]">Why it matters</h3>
        <p className="mt-2 text-[12px] leading-6 text-muted-foreground">{selected.why}</p>
        <h3 className="mt-5 text-[10px] font-semibold uppercase tracking-[.13em]">Background</h3>
        <p className="mt-2 text-[12px] leading-6 text-muted-foreground">{selected.context}</p>
        <div className="mt-7 border-t border-border pt-4">
          <div className="flex items-center justify-between"><h3 className="text-[10px] font-semibold uppercase tracking-[.13em]">Related reporting</h3><span className="text-[9px] text-muted-foreground">{articles.length} found in current feeds</span></div>
          {isLoading?<p className="py-4 text-[11px] text-muted-foreground">Checking your news sources…</p>:null}
          {isError?<p className="py-4 text-[11px] text-muted-foreground">News sources are temporarily unavailable.</p>:null}
          {!isLoading&&!isError&&!articles.length?<p className="py-4 text-[11px] leading-5 text-muted-foreground">No matching article in the current feed snapshot. The issue remains on Atlas; it won't disappear when coverage is quiet.</p>:null}
          <div className="mt-2 divide-y divide-border">{articles.map(article=><a key={article.id} href={article.url} target="_blank" rel="noreferrer" className="group flex items-start justify-between gap-3 py-3"><span><span className="block text-[11px] leading-5 group-hover:text-primary">{article.title}</span><span className="mt-1 block text-[9px] text-muted-foreground">{article.source} · {formatPublishedTime(article.publishedAt)}</span></span><ArrowUpRight size={13} className="mt-1 shrink-0 text-muted-foreground"/></a>)}</div>
        </div>
        <p className="mt-5 border-t border-border pt-3 text-[9px] leading-5 text-muted-foreground">Issue summaries are editorial background, not live situation reports. Check linked reporting for current developments.</p>
      </aside>
    </section>

    <section className="border-t border-border pt-6">
      <div className="flex flex-wrap items-end justify-between gap-3"><div><Eyebrow>Global pulse</Eyebrow><h2 className="serif mt-2 text-[25px]">What deserves a closer look</h2><p className="mt-2 max-w-[650px] text-[11px] leading-5 text-muted-foreground">A discovery layer for stories that may be gaining attention beyond your usual feeds.</p></div><span className="flex items-center gap-1.5 text-[9px] text-muted-foreground"><Radio size={12}/>Source expansion planned</span></div>
      <div className="mt-5 grid gap-4 md:grid-cols-3">
        <div className="border border-border p-4"><Globe2 size={15} className="text-primary"/><h3 className="mt-3 text-[12px] font-medium">Emerging stories</h3><p className="mt-2 text-[10px] leading-5 text-muted-foreground">Spot developments appearing across multiple independent sources, not just the newest headline.</p></div>
        <div className="border border-border p-4"><Radio size={15} className="text-primary"/><h3 className="mt-3 text-[12px] font-medium">Public conversation</h3><p className="mt-2 text-[10px] leading-5 text-muted-foreground">Bring in public discussion signals from open platforms, clearly separated from verified reporting.</p></div>
        <div className="border border-border p-4"><BookOpen size={15} className="text-primary"/><h3 className="mt-3 text-[12px] font-medium">Reading paths</h3><p className="mt-2 text-[10px] leading-5 text-muted-foreground">Pair accessible introductions with recent reporting and deeper background reading.</p></div>
      </div>
      <p className="mt-4 text-[9px] leading-5 text-muted-foreground">Atlas currently matches tracked issues against Signal's connected RSS snapshot. Social and trend sources are not connected yet; no social trend is being inferred or presented as live.</p>
    </section>
  </div>;
}

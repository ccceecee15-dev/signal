import { useEffect, useMemo, useRef, useState } from 'react';
import maplibregl, { type Map as MapLibreMap, type Marker } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { ArrowUpRight, BookOpen, Globe2, MapPin, Radio, RefreshCw, Search } from 'lucide-react';
import { Eyebrow, formatPublishedTime } from '../components/SignalUI';
import { DeepDiveButton } from '../components/DeepDive';

type Signal={id:string;title:string;url:string;source:string;publishedAt:string|null;kind:'reporting'|'conversation';region:string;lat:number;lon:number;issueId:string;excerpt?:string};
type Issue={id:string;name:string;region:string;lat:number;lon:number;summary:string;reportCount:number;contextReportCount:number;conversationCount:number;activeStoryCount?:number};
type Story={id:string;title:string;locationId:string;firstSeenAt:string;lastSeenAt:string;firstPublishedAt:string|null;lastPublishedAt:string|null;articleIds:string[];sourceCount:number;status:'active'|'persistent'|'cooling'};
type Snapshot={generatedAt:string|null;nextUpdateAt:string|null;reporting:Signal[];conversations:Signal[];stories:Story[];issues:Issue[];sources:Record<string,string>;sourceCounts:Record<string,number>;warnings:string[]};
const empty:Snapshot={generatedAt:null,nextUpdateAt:null,reporting:[],conversations:[],stories:[],issues:[],sources:{},sourceCounts:{},warnings:[]};
const SEVEN_DAYS=7*24*60*60*1000;
const dateLabel=(value:string|null)=>value?new Intl.DateTimeFormat('en',{dateStyle:'medium',timeStyle:'short'}).format(new Date(value)):'Not yet updated';

export function AtlasPage(){
  const mapNode=useRef<HTMLDivElement|null>(null);
  const mapRef=useRef<MapLibreMap|null>(null);
  const markersRef=useRef<Marker[]>([]);
  const [snapshot,setSnapshot]=useState<Snapshot>(empty);
  const [selectedId,setSelectedId]=useState('');
  const [query,setQuery]=useState('');
  const [loading,setLoading]=useState(true);
  const [refreshing,setRefreshing]=useState(false);
  const [error,setError]=useState('');
  const [showConversation,setShowConversation]=useState(false);

  const load=async()=>{
    setLoading(true);setError('');
    try{const response=await fetch('/api/atlas');if(!response.ok)throw new Error('Could not load Atlas snapshot.');const value=await response.json() as Snapshot;setSnapshot(value);if(value.issues.length&&!selectedId)setSelectedId(value.issues[0].id);}
    catch(e){setError(e instanceof Error?e.message:'Atlas is temporarily unavailable.');}
    finally{setLoading(false);}
  };
  useEffect(()=>{void load();},[]);
  useEffect(()=>{
    if(!mapNode.current||mapRef.current)return;
    const map=new maplibregl.Map({container:mapNode.current,style:'https://tiles.openfreemap.org/styles/liberty',center:[20,18],zoom:1.35,minZoom:1,maxZoom:12,attributionControl:false});
    map.addControl(new maplibregl.NavigationControl({showCompass:true}),'top-right');
    mapRef.current=map;
    return()=>{markersRef.current.forEach(marker=>marker.remove());markersRef.current=[];map.remove();mapRef.current=null;};
  },[]);
  useEffect(()=>{
    const map=mapRef.current;if(!map)return;
    const draw=()=>{
      markersRef.current.forEach(marker=>marker.remove());markersRef.current=[];
      snapshot.issues.forEach(issue=>{
        const el=document.createElement('button');el.type='button';el.className='atlas-map-marker';el.title=issue.name;el.setAttribute('aria-label',`Explore ${issue.name}`);
        el.innerHTML='<span></span>';
        if(issue.id===selectedId)el.classList.add('is-selected');
        el.addEventListener('click',()=>{setSelectedId(issue.id);map.flyTo({center:[issue.lon,issue.lat],zoom:Math.max(map.getZoom(),3.8),duration:850});});
        const marker=new maplibregl.Marker({element:el,anchor:'center'}).setLngLat([issue.lon,issue.lat]).addTo(map);markersRef.current.push(marker);
      });
    };
    if(map.isStyleLoaded())draw();else map.once('load',draw);
    return()=>{markersRef.current.forEach(marker=>marker.remove());markersRef.current=[];};
  },[snapshot.issues,selectedId]);
  const selected=snapshot.issues.find(issue=>issue.id===selectedId)??snapshot.issues[0];
  const visibleIssues=snapshot.issues.filter(issue=>`${issue.name} ${issue.region}`.toLowerCase().includes(query.toLowerCase()));
  const reports=useMemo(()=>snapshot.reporting.filter(item=>item.issueId===selected?.id&&item.publishedAt&&Date.now()-Date.parse(item.publishedAt)<=SEVEN_DAYS).slice(0,12),[snapshot.reporting,selected]);
  const conversations=useMemo(()=>snapshot.conversations.filter(item=>item.issueId===selected?.id).slice(0,10),[snapshot.conversations,selected]);
  const stories=useMemo(()=>(snapshot.stories??[]).filter(story=>story.locationId===selected?.id).sort((a,b)=>Date.parse(b.lastPublishedAt??b.lastSeenAt)-Date.parse(a.lastPublishedAt??a.lastSeenAt)),[snapshot.stories,selected]);
  const olderReports=useMemo(()=>snapshot.reporting.filter(item=>item.issueId===selected?.id&&item.publishedAt&&Date.now()-Date.parse(item.publishedAt)>SEVEN_DAYS).slice(0,8),[snapshot.reporting,selected]);
  const refresh=async()=>{
    if(!window.confirm(`Atlas was last updated ${dateLabel(snapshot.generatedAt)}. Fetch a fresh weekly snapshot from GDELT, RSS and Bluesky? This uses no AI generation, but will make external API requests.`))return;
    setRefreshing(true);setError('');
    try{const response=await fetch('/api/atlas/refresh',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({confirmed:true})});const value=await response.json();if(!response.ok)throw new Error(value.error??'Refresh failed.');setSnapshot(value);if(value.issues.length&&!selectedId)setSelectedId(value.issues[0].id);}
    catch(e){setError(e instanceof Error?e.message:'Atlas refresh failed.');}
    finally{setRefreshing(false);}
  };
  const focusIssue=(issue:Issue)=>{setSelectedId(issue.id);mapRef.current?.flyTo({center:[issue.lon,issue.lat],zoom:issue.id==='india'?5.5:4.2,duration:900});};
  return <div className="space-y-8">
    <header className="border-b border-border pb-6"><Eyebrow>World monitor</Eyebrow><div className="mt-2 flex flex-wrap items-end justify-between gap-4"><div><h1 className="serif text-[40px] leading-none md:text-[46px]">Atlas</h1><p className="mt-3 max-w-[650px] text-[13px] leading-6 text-muted-foreground">The last seven days of developments, with a 90-day memory for stories that persist. Global coverage is grouped by country or region; India includes state and city-level locations. Reporting and public conversation remain separate.</p></div><button onClick={()=>void refresh()} disabled={refreshing} className="inline-flex items-center gap-2 border border-border px-3 py-2 text-[11px] hover:border-primary disabled:opacity-50"><RefreshCw size={13} className={refreshing?'animate-spin':''}/>{refreshing?'Fetching snapshot…':'Refresh snapshot'}</button></div><div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-[10px] text-muted-foreground"><span>Last updated: {dateLabel(snapshot.generatedAt)}</span><span>Next scheduled check: {dateLabel(snapshot.nextUpdateAt)}</span><span>{snapshot.reporting.length} reporting links · {(snapshot.stories??[]).length} tracked stories</span></div></header>
    {error&&<p role="alert" className="border border-destructive/40 px-3 py-2 text-[11px] text-destructive">{error}</p>}
    {snapshot.warnings.length>0&&<p className="text-[10px] leading-5 text-muted-foreground">{snapshot.warnings.join(' · ')}</p>}
    <section className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(290px,.7fr)]">
      <div className="min-w-0"><div className="mb-3 flex items-center justify-between"><h2 className="text-[10px] font-semibold uppercase tracking-[.15em]">Explore the world</h2><span className="text-[10px] text-muted-foreground">Scroll to zoom · drag to explore</span></div><div ref={mapNode} className="atlas-map h-[430px] w-full overflow-hidden border border-border bg-[hsl(var(--sidebar))]" aria-label="Interactive world map with issue markers"/><p className="mt-2 text-[9px] text-muted-foreground">Map tiles: OpenFreeMap · © OpenStreetMap contributors · markers show editorially matched coverage, not live conflict intensity.</p>
        <label className="mt-4 flex items-center gap-2 border border-border px-3 py-2 text-muted-foreground"><Search size={13}/><input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Find an issue or region…" className="w-full bg-transparent text-[11px] text-foreground outline-none placeholder:text-muted-foreground"/></label>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">{visibleIssues.map(issue=><button key={issue.id} onClick={()=>focusIssue(issue)} className={`flex items-center justify-between gap-3 border px-3 py-3 text-left transition-colors ${selectedId===issue.id?'border-primary bg-primary/[.04]':'border-border hover:border-primary/50'}`}><span className="min-w-0"><span className="block text-[12px] font-medium">{issue.name}</span><span className="mt-1 block text-[10px] text-muted-foreground">{issue.region}</span></span><span className="shrink-0 text-[9px] text-muted-foreground">{issue.reportCount} in 7d · {issue.activeStoryCount??0} ongoing</span></button>)}</div>
      </div>
      <aside className="border-t border-border pt-4 xl:border-l xl:border-t-0 xl:pl-6 xl:pt-0" aria-live="polite">
        {selected?<><div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.14em] text-primary"><MapPin size={12}/>{selected.region}</div><h2 className="serif mt-3 text-[29px] leading-tight">{selected.name}</h2><p className="mt-3 text-[12px] leading-6 text-muted-foreground">{selected.summary}</p><div className="mt-4 grid grid-cols-2 gap-2"><div className="border border-border p-3"><div className="text-[20px] tabular-nums">{selected.reportCount}</div><div className="mt-1 text-[9px] uppercase tracking-wider text-muted-foreground">Reporting links</div></div><div className="border border-border p-3"><div className="text-[20px] tabular-nums">{selected.conversationCount}</div><div className="mt-1 text-[9px] uppercase tracking-wider text-muted-foreground">Public posts</div></div></div>
        <div className="mt-5 border-t border-border pt-4"><h3 className="text-[10px] font-semibold uppercase tracking-[.13em]">Story continuity · 90-day memory</h3>{stories.length?<div className="mt-2 divide-y divide-border">{stories.slice(0,12).map(story=><div key={story.id} className="py-3"><div className="flex items-start justify-between gap-2"><span className="text-[11px] leading-5">{story.title}</span><span className="shrink-0 text-[9px] uppercase tracking-wide text-muted-foreground">{story.status}</span></div><p className="mt-1 text-[9px] text-muted-foreground">{story.articleIds.length} linked reports · {story.sourceCount} sources · last report {formatPublishedTime(story.lastPublishedAt)}</p>{story.sourceCount>=2||story.articleIds.length>=2?<div className="mt-2"><DeepDiveButton atlasStoryId={story.id} compact /></div>:<p className="mt-2 text-[9px] text-muted-foreground">More independent reporting needed for Deep Dive.</p>}</div>)}</div>:<p className="py-3 text-[10px] text-muted-foreground">No continuing stories have been identified yet.</p>}</div>
        <div className="mt-5 border-t border-border pt-4"><h3 className="text-[10px] font-semibold uppercase tracking-[.13em]">Reporting · last 7 days</h3>{reports.length? <div className="mt-2 divide-y divide-border">{reports.map(item=><a key={item.id} href={item.url} target="_blank" rel="noreferrer" className="group flex items-start justify-between gap-3 py-3"><span><span className="block text-[11px] leading-5 group-hover:text-primary">{item.title}</span><span className="mt-1 block text-[9px] text-muted-foreground">{item.source} · {formatPublishedTime(item.publishedAt)}</span></span><ArrowUpRight size={13} className="mt-1 shrink-0 text-muted-foreground"/></a>)}</div>:<p className="py-4 text-[11px] text-muted-foreground">{loading?'Loading weekly snapshot…':`No reporting in the last seven days. There are ${selected.contextReportCount} links in the 30-day context window.`}</p>}</div>
        <div className="mt-5 border-t border-border pt-4"><button onClick={()=>setShowConversation(!showConversation)} className="flex w-full items-center justify-between text-left"><span className="text-[10px] font-semibold uppercase tracking-[.13em]">Public conversation · Bluesky</span><span className="text-[10px] text-primary">{showConversation?'Hide':'Show'}</span></button>{showConversation&&<div className="mt-2 divide-y divide-border">{conversations.map(item=><a key={item.id} href={item.url} target="_blank" rel="noreferrer" className="block py-3"><span className="block text-[11px] leading-5">{item.title}</span><span className="mt-1 block text-[9px] text-muted-foreground">{item.source} · {formatPublishedTime(item.publishedAt)}</span></a>)}{!conversations.length&&<p className="py-3 text-[10px] text-muted-foreground">No matching public posts in this snapshot.</p>}</div>}</div></>:<p className="text-[12px] text-muted-foreground">{loading?'Preparing the first Atlas snapshot…':'No issues found in the current snapshot. Try refreshing.'}</p>}
      </aside>
    </section>
    <section className="border-t border-border pt-6"><div className="flex flex-wrap items-end justify-between gap-3"><div><Eyebrow>How to read Atlas</Eyebrow><h2 className="serif mt-2 text-[25px]">Signals, not verdicts</h2><p className="mt-2 max-w-[650px] text-[11px] leading-5 text-muted-foreground">The main view focuses on the last seven days; story continuity and earlier reporting are retained for up to 90 days. Neither is a measure of truth, importance or public consensus.</p></div><span className="flex items-center gap-1.5 text-[9px] text-muted-foreground"><Radio size={12}/>Checks every 6 hours</span></div><div className="mt-5 grid gap-4 md:grid-cols-3"><div className="border border-border p-4"><Globe2 size={15} className="text-primary"/><h3 className="mt-3 text-[12px] font-medium">GDELT + RSS + Google News</h3><p className="mt-2 text-[10px] leading-5 text-muted-foreground">News is discovered from broad global and India-focused feeds, then grouped by inferred country, state or city. Stories are retained across refreshes.</p></div><div className="border border-border p-4"><Radio size={15} className="text-primary"/><h3 className="mt-3 text-[12px] font-medium">Bluesky</h3><p className="mt-2 text-[10px] leading-5 text-muted-foreground">Public conversation is displayed separately and never treated as verified reporting.</p></div><div className="border border-border p-4"><BookOpen size={15} className="text-primary"/><h3 className="mt-3 text-[12px] font-medium">No routine AI</h3><p className="mt-2 text-[10px] leading-5 text-muted-foreground">Collection, matching and ranking use code. The scheduled pipeline does not call an AI model. It uses public news feeds, deterministic matching and local story continuity.</p></div></div><p className="mt-4 text-[9px] leading-5 text-muted-foreground">Issue locations are representative topic coordinates, not precise geocoding of each article or post. Atlas is a discovery aid, not a live incident tracker.</p></section>
  </div>;
}

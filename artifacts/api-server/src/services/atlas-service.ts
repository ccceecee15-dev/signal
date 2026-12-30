import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

export type AtlasSignal = {
  id: string; title: string; url: string; source: string; publishedAt: string | null;
  kind: "reporting" | "conversation"; region: string; lat: number; lon: number;
  issueId: string; excerpt?: string;
};
export type AtlasSnapshot = {
  generatedAt: string; nextUpdateAt: string; reporting: AtlasSignal[];
  conversations: AtlasSignal[]; issues: Array<{id:string;name:string;region:string;lat:number;lon:number;summary:string;reportCount:number;contextReportCount:number;conversationCount:number}>;
  sources: {gdelt: string; rss: string; bluesky: string}; warnings: string[];
};
const WEEK = 7 * 24 * 60 * 60 * 1000;\nconst CONTEXT_WINDOW = 30 * 24 * 60 * 60 * 1000;
const storePath = path.join(process.cwd(), ".data", "atlas-snapshot.json");
const issueDefs = [
  {id:"sudan",name:"Sudan conflict",region:"Northeast Africa",lat:15.5,lon:32.5,terms:["sudan","darfur","khartoum","rsf"] ,summary:"Conflict, displacement and humanitarian access across Sudan."},
  {id:"ukraine",name:"Russia–Ukraine war",region:"Eastern Europe",lat:49.0,lon:31.0,terms:["ukraine","kyiv","donbas","zelensky"],summary:"The war and its implications for European security and global markets."},
  {id:"palestine",name:"Israel–Palestine",region:"Eastern Mediterranean",lat:31.5,lon:34.5,terms:["gaza","palestine","israel","west bank"],summary:"Developments affecting civilians, security and regional diplomacy."},
  {id:"cuba",name:"Cuba",region:"Caribbean",lat:21.5,lon:-79.5,terms:["cuba","havana","cubans","cuban government"],summary:"Political, economic and diplomatic developments affecting Cuba and the Caribbean."},\n  {id:"haiti",name:"Haiti instability",region:"Caribbean",lat:18.9,lon:-72.3,terms:["haiti","port-au-prince"],summary:"Security, governance and humanitarian conditions in Haiti."},
  {id:"taiwan",name:"Taiwan Strait",region:"East Asia",lat:23.7,lon:121.0,terms:["taiwan","taipei","taiwan strait"],summary:"Cross-strait relations, regional security and diplomacy."},
  {id:"myanmar",name:"Myanmar crisis",region:"Southeast Asia",lat:19.0,lon:96.0,terms:["myanmar","burma","yangon"],summary:"Conflict and political upheaval following the 2021 military coup."},
  {id:"sahel",name:"Sahel security",region:"West Africa",lat:16.0,lon:0.0,terms:["sahel","mali","burkina faso","niger"],summary:"Regional insecurity, displacement and governance challenges."},
  {id:"bengaluru",name:"Bengaluru",region:"Karnataka, India",lat:12.9716,lon:77.5946,terms:["bengaluru","bangalore"],summary:"Local developments in Bengaluru, from civic policy and infrastructure to technology and the economy."},
  {id:"india",name:"India",region:"South Asia",lat:20.6,lon:78.9,terms:["india","new delhi"],summary:"Major political, economic, social and technology developments across India."},
  {id:"climate",name:"Climate & extreme weather",region:"Global",lat:8,lon:15,terms:["climate","heatwave","drought","flood","emissions"],summary:"Climate impacts, extreme weather and the transition to lower emissions."},
];
function isoDate(value:unknown):string|null {
  if(!value)return null;
  const raw=String(value);
  const match=raw.match(/^(\d{4})(\d{2})(\d{2})T?(\d{2})(\d{2})(\d{2})Z?$/);
  const date=match?new Date(Date.UTC(Number(match[1]),Number(match[2])-1,Number(match[3]),Number(match[4]),Number(match[5]),Number(match[6]))):new Date(raw);
  return Number.isNaN(date.getTime())?null:date.toISOString();
}
function issueFor(text:string) {
  const value=text.toLowerCase();
  return issueDefs.find(issue=>issue.terms.some(term=>value.includes(term))) ?? null;
}
async function fetchJson(url:string, timeoutMs=18000):Promise<any> {
  const response=await fetch(url,{headers:{"user-agent":"SignalAtlas/1.0 (personal news research)","accept":"application/json"},signal:AbortSignal.timeout(timeoutMs)});
  if(!response.ok) throw new Error(`HTTP ${response.status} from ${new URL(url).hostname}`);
  return response.json();
}
async function gdeltSignals():Promise<AtlasSignal[]> {
  const params=new URLSearchParams({query:"(Cuba OR Sudan OR Ukraine OR Gaza OR Israel OR Haiti OR Taiwan OR Myanmar OR Sahel OR India OR climate OR conflict OR election OR coup OR sanctions OR protest OR diplomacy OR humanitarian)",mode:"ArtList",format:"json",sort:"HybridRel",maxrecords:"250",timespan:"30d"});
  const data=await fetchJson(`https://api.gdeltproject.org/api/v2/doc/doc?${params}`);
  const rows=Array.isArray(data.articles)?data.articles:[];
  return rows.flatMap((row:any)=>{
    const title=String(row.title??""); const issue=issueFor(`${title} ${row.snippet??""} ${row.domain??""}`);
    if(!issue||!row.url) return [];
    return [{id:`gdelt:${String(row.url)}`,title,url:String(row.url),source:String(row.domain??"GDELT indexed source"),publishedAt:isoDate(row.seendate),kind:"reporting" as const,region:issue.region,lat:issue.lat,lon:issue.lon,issueId:issue.id,excerpt:row.snippet?String(row.snippet):undefined}];
  });
}
async function rssSignals():Promise<AtlasSignal[]> {
  const {getNewsFeedData}=await import("./news-service");
  const {articles}=await getNewsFeedData(false);
  return articles.flatMap(article=>{
    const issue=issueFor(`${article.title} ${article.description??""}`);
    if(!issue) return [];
    return [{id:`rss:${article.id}`,title:article.title,url:article.url,source:article.source,publishedAt:article.publishedAt,kind:"reporting" as const,region:issue.region,lat:issue.lat,lon:issue.lon,issueId:issue.id,excerpt:article.description??undefined}];
  });
}
async function blueskySignals():Promise<AtlasSignal[]> {
  const queries=["Sudan conflict","Ukraine war","Gaza Israel Palestine","Taiwan Strait","Myanmar","Haiti","Sahel","India politics economy"];
  const results=await Promise.allSettled(queries.map(async query=>{
    const params=new URLSearchParams({q:query,limit:"25",sort:"latest"});
    const data=await fetchJson(`https://public.api.bsky.app/xrpc/app.bsky.feed.searchPosts?${params}`);
    return (data.posts??[]).flatMap((post:any)=>{
      const text=String(post.record?.text??""); const issue=issueFor(text);
      if(!issue) return [];
      const uri=String(post.uri??""); const parts=uri.split("/");
      const handle=String(post.author?.handle??""); const rkey=parts[parts.length-1];
      const url=handle&&rkey?`https://bsky.app/profile/${handle}/post/${rkey}`:uri;
      return [{id:`bluesky:${uri}`,title:text.slice(0,240),url,source:`Bluesky · @${handle}`,publishedAt:isoDate(post.record?.createdAt),kind:"conversation" as const,region:issue.region,lat:issue.lat,lon:issue.lon,issueId:issue.id}];
    });
  }));
  const failed=results.filter(result=>result.status==="rejected");
  if(failed.length===queries.length) {
    const reason=failed[0].status==="rejected"?failed[0].reason:null;
    throw new Error(`all ${queries.length} Bluesky searches failed: ${reason instanceof Error?reason.message:String(reason??"unknown error")}`);
  }
  if(failed.length) console.warn(`[Atlas] ${failed.length}/${queries.length} Bluesky searches failed`);
  return results.flatMap(result=>result.status==="fulfilled"?result.value:[]);
}
function dedupe(items:AtlasSignal[]) { const seen=new Set<string>(); return items.filter(item=>{const key=item.url.toLowerCase();if(seen.has(key))return false;seen.add(key);return true;}); }
export async function readAtlasSnapshot():Promise<AtlasSnapshot|null> {
  try { return JSON.parse(await readFile(storePath,"utf8")) as AtlasSnapshot; } catch { return null; }
}
export async function refreshAtlasSnapshot():Promise<AtlasSnapshot> {
  const warnings:string[]=[];
  const tasks=await Promise.allSettled([gdeltSignals(),rssSignals(),blueskySignals()]);
  const [gdelt,rss,bluesky]=tasks.map((task,index)=>{
    if(task.status==="fulfilled") return task.value as AtlasSignal[];
    warnings.push(["GDELT","RSS","Bluesky"][index]+`: ${task.reason instanceof Error?task.reason.message:"source unavailable"}`);
    return [] as AtlasSignal[];
  });
  if(!gdelt.length&&!rss.length&&!bluesky.length) throw new Error("Atlas refresh failed: no sources returned data.");
  const reporting=dedupe([...gdelt,...rss]).filter(item=>!item.publishedAt||Date.now()-Date.parse(item.publishedAt)<=CONTEXT_WINDOW).sort((a,b)=>String(b.publishedAt??"").localeCompare(String(a.publishedAt??""))).slice(0,500);
  const conversations=dedupe(bluesky).sort((a,b)=>String(b.publishedAt??"").localeCompare(String(a.publishedAt??""))).slice(0,150);
  const issues=issueDefs.map(issue=>({id:issue.id,name:issue.name,region:issue.region,lat:issue.lat,lon:issue.lon,summary:issue.summary,reportCount:reporting.filter(item=>item.issueId===issue.id&&item.publishedAt&&Date.now()-Date.parse(item.publishedAt)<=WEEK).length,contextReportCount:reporting.filter(item=>item.issueId===issue.id).length,conversationCount:conversations.filter(item=>item.issueId===issue.id).length})).filter(issue=>issue.reportCount||issue.conversationCount);
  const generatedAt=new Date().toISOString();
  const snapshot:AtlasSnapshot={generatedAt,nextUpdateAt:new Date(Date.now()+WEEK).toISOString(),reporting,conversations,issues,sources:{gdelt:gdelt.length?"ok":"unavailable",rss:rss.length?"ok":"unavailable",bluesky:bluesky.length?"ok":"unavailable"},warnings};
  await mkdir(path.dirname(storePath),{recursive:true});
  await writeFile(storePath,JSON.stringify(snapshot,null,2),"utf8");
  return snapshot;
}
let inFlight:Promise<AtlasSnapshot>|null=null;
export function getOrRefreshAtlas(force=false):Promise<AtlasSnapshot> {
  if(inFlight) return inFlight;
  inFlight=(async()=>{
    const existing=await readAtlasSnapshot();
    if(!force&&existing&&Date.now()-Date.parse(existing.generatedAt)<WEEK) return existing;
    return refreshAtlasSnapshot();
  })().finally(()=>{inFlight=null;});
  return inFlight;
}
export function startAtlasScheduler() {
  const check=()=>{void getOrRefreshAtlas(false).catch(error=>console.error("[Atlas] Scheduled refresh failed",error));};
  check();
  const timer=setInterval(check,60*60*1000);
  timer.unref?.();
}

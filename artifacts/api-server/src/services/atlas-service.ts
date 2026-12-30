import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

export type AtlasSignal = {
  id: string; title: string; url: string; source: string; publishedAt: string | null;
  kind: "reporting" | "conversation"; region: string; lat: number; lon: number;
  issueId: string; excerpt?: string;
};
export type AtlasStory = {
  id: string; title: string; locationId: string; firstSeenAt: string; lastSeenAt: string;
  firstPublishedAt: string | null; lastPublishedAt: string | null; articleIds: string[];
  sourceCount: number; status: "active" | "persistent" | "cooling";
};
export type AtlasSnapshot = {
  generatedAt: string; nextUpdateAt: string; reporting: AtlasSignal[];
  conversations: AtlasSignal[]; stories: AtlasStory[];
  issues: Array<{id:string;name:string;region:string;lat:number;lon:number;summary:string;reportCount:number;contextReportCount:number;conversationCount:number;storyCount:number;activeStoryCount:number}>;
  sources: Record<string,string>; sourceCounts: Record<string,number>; warnings: string[];
};
const DAY = 24 * 60 * 60 * 1000;
const WEEK = 7 * DAY;
const HISTORY = 90 * DAY;
const storePath = path.join(process.cwd(), ".data", "atlas-snapshot.json");

type Location = { id:string; name:string; region:string; lat:number; lon:number; aliases:string[]; summary:string };
const locations: Location[] = [
  {id:"india",name:"India",region:"South Asia",lat:22.5,lon:79,aliases:["india","indian","new delhi","delhi"],summary:"National developments across politics, economy, society, science and public life."},
  {id:"us",name:"United States",region:"North America",lat:39.5,lon:-98.35,aliases:["united states","u.s.","usa","washington dc","white house"],summary:"Political, economic, social and foreign-policy developments."},
  {id:"china",name:"China",region:"East Asia",lat:35.8,lon:104.1,aliases:["china","beijing","chinese"],summary:"Political, economic, social and regional developments."},
  {id:"russia",name:"Russia",region:"Eurasia",lat:61.5,lon:90,aliases:["russia","moscow","kremlin","russian"],summary:"Domestic and international developments involving Russia."},
  {id:"ukraine",name:"Ukraine",region:"Eastern Europe",lat:49,lon:31,aliases:["ukraine","kyiv","kharkiv","donbas","ukrainian"],summary:"War, diplomacy, civilian impacts and reconstruction."},
  {id:"palestine",name:"Israel and Palestine",region:"Eastern Mediterranean",lat:31.5,lon:34.5,aliases:["gaza","palestine","israel","west bank","jerusalem"],summary:"Developments affecting civilians, security and regional diplomacy."},
  {id:"sudan",name:"Sudan",region:"Northeast Africa",lat:15.5,lon:32.5,aliases:["sudan","darfur","khartoum","rsf"],summary:"Conflict, displacement and humanitarian access."},
  {id:"myanmar",name:"Myanmar",region:"Southeast Asia",lat:19,lon:96,aliases:["myanmar","burma","yangon"],summary:"Conflict, governance and humanitarian conditions."},
  {id:"taiwan",name:"Taiwan",region:"East Asia",lat:23.7,lon:121,aliases:["taiwan","taipei","taiwan strait"],summary:"Cross-strait relations, regional security and diplomacy."},
  {id:"haiti",name:"Haiti",region:"Caribbean",lat:18.9,lon:-72.3,aliases:["haiti","port-au-prince"],summary:"Security, governance and humanitarian conditions."},
  {id:"cuba",name:"Cuba",region:"Caribbean",lat:21.5,lon:-79.5,aliases:["cuba","havana","cuban"],summary:"Political, economic and diplomatic developments."},
  {id:"iran",name:"Iran",region:"Middle East",lat:32,lon:53,aliases:["iran","tehran","iranian"],summary:"Domestic affairs, diplomacy, security and regional developments."},
  {id:"pakistan",name:"Pakistan",region:"South Asia",lat:30.4,lon:69.3,aliases:["pakistan","islamabad","karachi","pakistani"],summary:"Political, economic and social developments."},
  {id:"bangladesh",name:"Bangladesh",region:"South Asia",lat:23.7,lon:90.4,aliases:["bangladesh","dhaka"],summary:"Political, economic and social developments."},
  {id:"europe",name:"Europe",region:"Europe",lat:50,lon:14,aliases:["european union","europe","brussels","nato","european"],summary:"Cross-border European political, economic and security developments."},
  {id:"africa",name:"Africa",region:"Africa",lat:1,lon:20,aliases:["africa","african union"],summary:"Continental developments and cross-border issues."},
  {id:"global",name:"Global",region:"Global",lat:8,lon:15,aliases:[],summary:"Major cross-border developments without a confidently identified single location."},
  {id:"karnataka",name:"Karnataka",region:"India",lat:15.3,lon:75.7,aliases:["karnataka","bengaluru rural","mysuru district","mangaluru"],summary:"State politics, civic affairs, environment, economy and public life."},
  {id:"bengaluru",name:"Bengaluru",region:"Karnataka, India",lat:12.9716,lon:77.5946,aliases:["bengaluru","bangalore","bbmp","bmtc"],summary:"Civic policy, infrastructure, environment, technology and city life."},
  {id:"chennai",name:"Chennai",region:"Tamil Nadu, India",lat:13.0827,lon:80.2707,aliases:["chennai","madras","tambaram","avadi"],summary:"City-level developments, civic affairs, environment and public safety."},
  {id:"tamil-nadu",name:"Tamil Nadu",region:"India",lat:11.1,lon:78.6,aliases:["tamil nadu","tamilnadu","coimbatore","madurai","tiruchirappalli","salem"],summary:"State politics, economy, environment and public life."},
  {id:"maharashtra",name:"Maharashtra",region:"India",lat:19.7,lon:75.7,aliases:["maharashtra","mumbai","pune","nagpur","nashik"],summary:"State and city developments across politics, economy and civic life."},
  {id:"delhi",name:"Delhi",region:"India",lat:28.6139,lon:77.209,aliases:["new delhi","delhi","ncr","noida","gurugram","gurgaon"],summary:"Capital-region politics, governance, environment and civic affairs."},
  {id:"west-bengal",name:"West Bengal",region:"India",lat:22.9,lon:87.8,aliases:["west bengal","kolkata","howrah","siliguri"],summary:"State politics, society, economy and civic developments."},
  {id:"kerala",name:"Kerala",region:"India",lat:10.5,lon:76.3,aliases:["kerala","kochi","thiruvananthapuram","trivandrum","kozhikode"],summary:"State and city developments, public policy and environment."},
  {id:"telangana",name:"Telangana",region:"India",lat:17.8,lon:79,aliases:["telangana","hyderabad","warangal"],summary:"State politics, economy, civic affairs and technology."},
  {id:"andhra-pradesh",name:"Andhra Pradesh",region:"India",lat:15.9,lon:79.7,aliases:["andhra pradesh","amaravati","visakhapatnam","vijayawada"],summary:"State politics, economy, environment and civic developments."},
  {id:"uttar-pradesh",name:"Uttar Pradesh",region:"India",lat:27,lon:80.8,aliases:["uttar pradesh","lucknow","kanpur","varanasi","ayodhya"],summary:"State politics, society, economy and public safety."},
  {id:"rajasthan",name:"Rajasthan",region:"India",lat:26.5,lon:73.8,aliases:["rajasthan","jaipur","jodhpur","udaipur"],summary:"State politics, environment, economy and public life."},
  {id:"assam",name:"Assam",region:"India",lat:26.2,lon:92.9,aliases:["assam","guwahati","kaziranga"],summary:"State developments, environment, biodiversity and public affairs."},
  {id:"odisha",name:"Odisha",region:"India",lat:20.5,lon:84.4,aliases:["odisha","bhubaneswar","cuttack"],summary:"State developments, environment, disaster resilience and public affairs."},
  {id:"punjab",name:"Punjab",region:"India",lat:31,lon:75.3,aliases:["punjab","amritsar","ludhiana"],summary:"State developments, agriculture, politics and public affairs."},
  {id:"madhya-pradesh",name:"Madhya Pradesh",region:"India",lat:23.5,lon:78.5,aliases:["madhya pradesh","bhopal","indore","jabalpur"],summary:"State developments, environment, economy and public affairs."},
  {id:"gujarat",name:"Gujarat",region:"India",lat:22.3,lon:71.6,aliases:["gujarat","ahmedabad","surat","vadodara"],summary:"State and city developments, economy and public affairs."},
];
const stop = new Set(["the","and","for","with","from","that","this","after","over","into","amid","says","said","will","has","have","are","was","were","about","new","latest","update","what","how","why","their","its","his","her","they","you","more","than","who","which","could","would","should","first","year","years","day","days","live"]);
function isoDate(value:unknown):string|null { if(!value)return null;const raw=String(value);const match=raw.match(/^(\d{4})(\d{2})(\d{2})T?(\d{2})(\d{2})(\d{2})Z?$/);const date=match?new Date(Date.UTC(+match[1],+match[2]-1,+match[3],+match[4],+match[5],+match[6])):new Date(raw);return Number.isNaN(date.getTime())?null:date.toISOString(); }
function locate(text:string):Location {
  const value=text.toLowerCase();
  const matches=locations.filter(location=>location.aliases.some(alias=>new RegExp(`(^|[^a-z])${alias.replace(/[.*+?^${}()|[\\]\\\\]/g,"\\\\$&")}([^a-z]|$)`,"i").test(value)));
  const indiaLocal=matches.filter(item=>item.region==="India"||item.region.endsWith(", India"));
  return indiaLocal.sort((a,b)=>Math.max(...b.aliases.map(x=>x.length))-Math.max(...a.aliases.map(x=>x.length)))[0]
    ?? matches.sort((a,b)=>Math.max(...b.aliases.map(x=>x.length))-Math.max(...a.aliases.map(x=>x.length)))[0]
    ?? locations.find(item=>item.id==="global")!;
}
async function fetchJson(url:string,timeoutMs=18000):Promise<any>{const response=await fetch(url,{headers:{"user-agent":"SignalAtlas/2.0 (personal news research)","accept":"application/json"},signal:AbortSignal.timeout(timeoutMs)});if(!response.ok)throw new Error(`HTTP ${response.status} from ${new URL(url).hostname}`);return response.json();}
function signal(row:any,prefix:string,source:string):AtlasSignal|null {
  const title=String(row.title??"").trim(),url=String(row.url??"").trim();if(!title||!url)return null;
  const location=locate(`${title} ${row.snippet??""} ${row.domain??""}`);
  return {id:`${prefix}:${url}`,title,url,source,publishedAt:isoDate(row.seendate??row.publishedAt??row.pubDate),kind:"reporting",region:location.region,lat:location.lat,lon:location.lon,issueId:location.id,excerpt:row.snippet?String(row.snippet):undefined};
}
async function gdeltSignals():Promise<AtlasSignal[]> {
  // Broad event vocabulary; location assignment happens after retrieval, never as a query allow-list.
  const terms=["election","government","court","economy","markets","protest","conflict","war","diplomacy","disaster","flood","fire","wildlife","health","science","technology","climate","education","crime","infrastructure","humanitarian","sanctions","trade"];
  const params=new URLSearchParams({query:`(${terms.join(" OR ")})`,mode:"ArtList",format:"json",sort:"HybridRel",maxrecords:"250",timespan:"7d"});
  const data=await fetchJson(`https://api.gdeltproject.org/api/v2/doc/doc?${params}`);
  return (Array.isArray(data.articles)?data.articles:[]).map((row:any)=>signal(row,"gdelt",String(row.domain??"GDELT indexed source"))).filter(Boolean) as AtlasSignal[];
}
async function rssSignals():Promise<AtlasSignal[]> {
  const {getNewsFeedData}=await import("./news-service");const {articles}=await getNewsFeedData(true);
  return articles.map(article=>({id:`rss:${article.id}`,title:article.title,url:article.url,source:article.source,publishedAt:article.publishedAt,kind:"reporting" as const,region:locate(`${article.title} ${article.description??""}`).region,lat:locate(`${article.title} ${article.description??""}`).lat,lon:locate(`${article.title} ${article.description??""}`).lon,issueId:locate(`${article.title} ${article.description??""}`).id,excerpt:article.description??undefined}));
}
async function googleNewsSignals():Promise<AtlasSignal[]> {
  const queries=["world news","India news","India state news","India wildlife environment","India cities civic news","Asia news","Africa news","Europe news","Americas news","Middle East news"];
  const { XMLParser }=await import("fast-xml-parser");const parser=new XMLParser({ignoreAttributes:false,attributeNamePrefix:"@"});
  const results=await Promise.allSettled(queries.map(async query=>{const url=`https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-IN&gl=IN&ceid=IN:en`;const response=await fetch(url,{headers:{"user-agent":"SignalAtlas/2.0"} ,signal:AbortSignal.timeout(12000)});if(!response.ok)throw new Error(`HTTP ${response.status} for Google News query ${query}`);const parsed=parser.parse(await response.text());const raw=parsed?.rss?.channel?.item??[];return (Array.isArray(raw)?raw:[raw]).map((item:any)=>{const title=String(item.title??"");const url=String(item.link??"");const source=String(item.source?.["#text"]??"Google News");const location=locate(`${title} ${item.description??""}`);return {id:`google-news:${url}`,title,url,source,publishedAt:isoDate(item.pubDate),kind:"reporting" as const,region:location.region,lat:location.lat,lon:location.lon,issueId:location.id,excerpt:String(item.description??"").replace(/<[^>]*>/g,"").slice(0,400)};}).filter((item:any)=>item.title&&item.url);}));
  const failed=results.filter(x=>x.status==="rejected");if(failed.length===queries.length)throw new Error("All Google News RSS queries failed.");
  return results.flatMap(x=>x.status==="fulfilled"?x.value:[]);
}
async function blueskySignals():Promise<AtlasSignal[]> {
  const queries=["world breaking news","India news","wildlife India","Bengaluru news","Chennai news","international conflict diplomacy","climate disaster"];
  const results=await Promise.allSettled(queries.map(async query=>{const params=new URLSearchParams({q:query,limit:"20",sort:"latest"});const data=await fetchJson(`https://public.api.bsky.app/xrpc/app.bsky.feed.searchPosts?${params}`);return (data.posts??[]).flatMap((post:any)=>{const text=String(post.record?.text??"");if(!text)return [];const location=locate(text);const uri=String(post.uri??"");const handle=String(post.author?.handle??"");const rkey=uri.split("/").pop();return [{id:`bluesky:${uri}`,title:text.slice(0,240),url:handle&&rkey?`https://bsky.app/profile/${handle}/post/${rkey}`:uri,source:`Bluesky · @${handle}`,publishedAt:isoDate(post.record?.createdAt),kind:"conversation" as const,region:location.region,lat:location.lat,lon:location.lon,issueId:location.id}];});}));
  const failed=results.filter(x=>x.status==="rejected");if(failed.length===queries.length)throw new Error("All Bluesky searches failed.");return results.flatMap(x=>x.status==="fulfilled"?x.value:[]);
}
function dedupe(items:AtlasSignal[]):AtlasSignal[]{const seen=new Set<string>();return items.filter(item=>{const key=item.url.toLowerCase().replace(/\/$/,"");if(seen.has(key))return false;seen.add(key);return true;});}
function tokens(value:string):Set<string>{return new Set(value.toLowerCase().replace(/https?:\/\/\S+/g," ").replace(/[^a-z0-9 ]/g," ").split(/\s+/).filter(word=>word.length>2&&!stop.has(word)));}
function similarity(a:string,b:string):number{const left=tokens(a),right=tokens(b);if(!left.size||!right.size)return 0;let common=0;for(const word of left)if(right.has(word))common++;return common/Math.min(left.size,right.size);}
function buildStories(items:AtlasSignal[],previous:AtlasStory[],now:number):AtlasStory[]{
  const groups:AtlasSignal[][]=[];
  for(const item of [...items].sort((a,b)=>String(a.publishedAt??"").localeCompare(String(b.publishedAt??"")))){
    const match=groups.find(group=>group[0].issueId===item.issueId&&similarity(group[0].title,item.title)>=0.48);
    if(match)match.push(item);else groups.push([item]);
  }
  const next:AtlasStory[]=groups.map(group=>{
    const sorted=group.slice().sort((a,b)=>String(a.publishedAt??"").localeCompare(String(b.publishedAt??"")));
    const title=group.slice().sort((a,b)=>b.title.length-a.title.length)[0].title;
    const last=sorted[sorted.length-1];const first=sorted[0];
    const prior=previous.find(story=>story.locationId===first.issueId&&similarity(story.title,title)>=0.48);
    const firstSeenAt=prior?.firstSeenAt??first.publishedAt??new Date(now).toISOString();
    const lastSeenAt=new Date(now).toISOString();
    const articleIds=[...new Set([...(prior?.articleIds??[]),...group.map(item=>item.id)])].slice(-100);
    const sourceCount=new Set(group.map(item=>item.source)).size;
    const age=now-Date.parse(last.publishedAt??lastSeenAt);
    return {id:prior?.id??`story:${first.issueId}:${BufferlessHash(title)}`,title,locationId:first.issueId,firstSeenAt,lastSeenAt,firstPublishedAt:prior?.firstPublishedAt??first.publishedAt,lastPublishedAt:last.publishedAt,articleIds,sourceCount,status:age<=2*DAY?"active":age<=14*DAY?"persistent":"cooling"};
  });
  const seen=new Set(next.map(x=>x.id));for(const old of previous){if(seen.has(old.id)||now-Date.parse(old.lastSeenAt)>HISTORY)continue;next.push({...old,status:now-Date.parse(old.lastSeenAt)<=14*DAY?"persistent":"cooling"});}
  return next.sort((a,b)=>Date.parse(b.lastSeenAt)-Date.parse(a.lastSeenAt)).slice(0,600);
}
function BufferlessHash(value:string):string{let hash=2166136261;for(const char of value)hash=Math.imul(hash^char.charCodeAt(0),16777619);return (hash>>>0).toString(36);}
export async function readAtlasSnapshot():Promise<AtlasSnapshot|null>{try{return JSON.parse(await readFile(storePath,"utf8")) as AtlasSnapshot;}catch{return null;}}
export async function refreshAtlasSnapshot():Promise<AtlasSnapshot>{
  const warnings:string[]=[];const names=["GDELT","RSS","Google News RSS","Bluesky"];
  const tasks=await Promise.allSettled([gdeltSignals(),rssSignals(),googleNewsSignals(),blueskySignals()]);
  const values=tasks.map((task,index)=>{if(task.status==="fulfilled")return task.value as AtlasSignal[];warnings.push(`${names[index]}: ${task.reason instanceof Error?task.reason.message:"source unavailable"}`);return [] as AtlasSignal[];});
  const previous=await readAtlasSnapshot();const now=Date.now();
  if(values.slice(0,3).every(items=>items.length===0)&&!previous)throw new Error("Atlas refresh failed: no reporting source returned data.");
  const incoming=dedupe([...values[0],...values[1],...values[2]]);
  const reporting=dedupe([...(previous?.reporting??[]),...incoming]).filter(item=>!item.publishedAt||now-Date.parse(item.publishedAt)<=HISTORY).sort((a,b)=>String(b.publishedAt??"").localeCompare(String(a.publishedAt??""))).slice(0,1500);
  const conversations=dedupe([...(previous?.conversations??[]),...values[3]]).filter(item=>!item.publishedAt||now-Date.parse(item.publishedAt)<=WEEK).sort((a,b)=>String(b.publishedAt??"").localeCompare(String(a.publishedAt??""))).slice(0,200);
  const stories=buildStories(reporting,previous?.stories??[],now);
  const ids=new Set([...reporting.map(x=>x.issueId),...stories.map(x=>x.locationId)]);const issues=locations.filter(location=>ids.has(location.id)).map(location=>{const related=reporting.filter(x=>x.issueId===location.id);const recent=related.filter(x=>x.publishedAt&&now-Date.parse(x.publishedAt)<=WEEK);const persistent=stories.filter(x=>x.locationId===location.id&&x.status!=="cooling");return {id:location.id,name:location.name,region:location.region,lat:location.lat,lon:location.lon,summary:location.summary,reportCount:recent.length,contextReportCount:related.length,conversationCount:conversations.filter(x=>x.issueId===location.id).length,storyCount:stories.filter(x=>x.locationId===location.id).length,activeStoryCount:persistent.length};}});
  const snapshot:AtlasSnapshot={generatedAt:new Date(now).toISOString(),nextUpdateAt:new Date(now+6*60*60*1000).toISOString(),reporting,conversations,stories,issues,sources:Object.fromEntries(names.map((name,i)=>[name.toLowerCase().replace(/[^a-z]+/g,"_"),tasks[i].status==="fulfilled"?"ok":"unavailable"])),sourceCounts:Object.fromEntries(names.map((name,i)=>[name,tasks[i].status==="fulfilled"?values[i].length:0])),warnings};
  await mkdir(path.dirname(storePath),{recursive:true});await writeFile(storePath,JSON.stringify(snapshot,null,2),"utf8");return snapshot;
}
let inFlight:Promise<AtlasSnapshot>|null=null;
export function getOrRefreshAtlas(force=false):Promise<AtlasSnapshot>{if(inFlight)return inFlight;inFlight=(async()=>{const existing=await readAtlasSnapshot();if(!force&&existing&&Date.now()-Date.parse(existing.generatedAt)<6*60*60*1000)return existing;return refreshAtlasSnapshot();})().finally(()=>{inFlight=null;});return inFlight;}
export function startAtlasScheduler(){const check=()=>{void getOrRefreshAtlas(false).catch(error=>console.error("[Atlas] Scheduled refresh failed",error));};check();const timer=setInterval(check,60*60*1000);timer.unref?.();}

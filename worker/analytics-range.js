// Calendar-day analytics reporting in the Cyprus business timezone.
const DAY_MS=86400000;
const MAX_RANGE_DAYS=366;
function localDay(now){
 const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Nicosia',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 const part=type=>parts.find(p=>p.type===type).value;
 return part('year')+'-'+part('month')+'-'+part('day');
}
function isDate(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const time=Date.parse(value+'T00:00:00Z');
 return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===value;
}
function shiftDate(day,amount){return new Date(Date.parse(day+'T00:00:00Z')+amount*DAY_MS).toISOString().slice(0,10)}
export function parseAnalyticsRange(params,now=new Date()){
 const today=localDay(now),bucket=params.get('bucket')||'day';
 if(!['day','week','month'].includes(bucket))return {error:'Invalid analytics grouping.'};
 const custom=params.has('start')||params.has('end');
 let start,end,days;
 if(custom){
  start=params.get('start');end=params.get('end');
  if(!isDate(start)||!isDate(end))return {error:'Select valid start and end dates.'};
  if(start>end)return {error:'Start date must be on or before end date.'};
  if(end>today)return {error:'End date cannot be in the future.'};
  days=(Date.parse(end+'T00:00:00Z')-Date.parse(start+'T00:00:00Z'))/DAY_MS+1;
  if(days>MAX_RANGE_DAYS)return {error:'Select a range of no more than 366 days.'};
 }else{
  const count=Number(params.get('days')||30);
  if(!Number.isFinite(count)||!Number.isInteger(count)||count<1)return {error:'Invalid number of days.'};
  days=Math.min(MAX_RANGE_DAYS,count);end=today;start=shiftDate(end,1-days);
 }
 return {start,end,days,bucket,today};
}
function periodStart(day,bucket){
 if(bucket==='month')return day.slice(0,7)+'-01';
 if(bucket==='week'){const weekday=new Date(day+'T00:00:00Z').getUTCDay();return shiftDate(day,-((weekday+6)%7));}
 return day;
}
export function buildAnalyticsBuckets(range,rows){
 const byDay=new Map(rows.map(r=>[r.day,Number(r.views)||0]));
 const result=new Map();
 for(let day=range.start;day<=range.end;day=shiftDate(day,1)){
  const key=periodStart(day,range.bucket);
  let item=result.get(key);
  if(!item){item={day:key,start:day,end:day,views:0};result.set(key,item);}
  item.end=day;item.views+=byDay.get(day)||0;
 }
 return [...result.values()];
}
export async function getAnalyticsSummary(db,range,getGeoSummary){
 const {start,end,bucket,days,today}=range;
 const query=sql=>db.prepare(sql).bind(start,end);
 const [daily,visitors,pages,sources,devices,total,unique]=await db.batch([
  query('SELECT day,SUM(views) AS views FROM analytics_daily WHERE day BETWEEN ? AND ? GROUP BY day ORDER BY day'),
  query('SELECT day,COUNT(*) AS visitors FROM analytics_visitors WHERE day BETWEEN ? AND ? GROUP BY day ORDER BY day'),
  query('SELECT page,SUM(views) AS views FROM analytics_daily WHERE day BETWEEN ? AND ? GROUP BY page ORDER BY views DESC,page LIMIT 10'),
  query('SELECT source,SUM(views) AS views FROM analytics_daily WHERE day BETWEEN ? AND ? GROUP BY source ORDER BY views DESC,source'),
  query('SELECT device,SUM(views) AS views FROM analytics_daily WHERE day BETWEEN ? AND ? GROUP BY device ORDER BY views DESC,device'),
  query('SELECT COALESCE(SUM(views),0) AS views FROM analytics_daily WHERE day BETWEEN ? AND ?'),
  query('SELECT COUNT(DISTINCT visitor_hash) AS visitors FROM analytics_visitors WHERE day BETWEEN ? AND ?')
 ]);
 let locations={available:false,countries:[],cities:[],firstDay:null};
 try{locations=await getGeoSummary(db,start,end)}catch(error){console.error('Location analytics summary unavailable',error)}
 return {start,end,bucket,days,today,daily:buildAnalyticsBuckets(range,daily.results||[]),visitors:visitors.results||[],pages:pages.results||[],sources:sources.results||[],devices:devices.results||[],totalViews:Number(total.results?.[0]?.views)||0,uniqueVisitors:Number(unique.results?.[0]?.visitors)||0,locations};
}

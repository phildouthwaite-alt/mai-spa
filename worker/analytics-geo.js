// Approximate location reporting for public site page views only.
const schemaPromises=new WeakMap();
const pruneDays=new WeakMap();
const dailyTable="CREATE TABLE IF NOT EXISTS analytics_geo_daily (\n  day TEXT NOT NULL,\n  country TEXT NOT NULL,\n  city TEXT NOT NULL,\n  views INTEGER NOT NULL DEFAULT 0,\n  visitors INTEGER NOT NULL DEFAULT 0,\n  PRIMARY KEY(day,country,city)\n)";
const seenTable="CREATE TABLE IF NOT EXISTS analytics_geo_seen (\n  day TEXT NOT NULL,\n  daily_token TEXT NOT NULL,\n  PRIMARY KEY(day,daily_token)\n)";
async function ensureSchema(db){
 let ready=schemaPromises.get(db);
 if(!ready){
  ready=db.batch([db.prepare(dailyTable),db.prepare(seenTable)]).catch(error=>{schemaPromises.delete(db);throw error});
  schemaPromises.set(db,ready);
 }
 await ready;
}
function locationOf(req){
 const cf=req.cf||{};
 const code=String(cf.country||'').trim().toUpperCase();
 const country=/^[A-Z]{2}$/.test(code)&&code!=='XX'?code:'';
 const city=country&&typeof cf.city==='string'?cf.city.replace(/[\u0000-\u001f\u007f]/g,' ').trim().replace(/\s+/g,' ').slice(0,100):'';
 return {country,city};
}
async function tokenFor(day,visitorHash){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('maispa-geo-daily-v1|'+day+'|'+visitorHash));
 return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
}
export async function recordGeoVisit(db,req,day,visitorHash){
 await ensureSchema(db);
 const {country,city}=locationOf(req);
 const token=await tokenFor(day,visitorHash);
 // Deduplication tokens contain no location. Keep only recent days.
 if(pruneDays.get(db)!==day){
  const cutoff=new Date(Date.parse(day+'T00:00:00Z')-2*86400000).toISOString().slice(0,10);
  await db.prepare('DELETE FROM analytics_geo_seen WHERE day<?').bind(cutoff).run();
  pruneDays.set(db,day);
 }
 // D1 executes this batch in a single SQLite transaction. changes() reflects
 // the immediately preceding insert (1 for the first visitor of the day, 0 otherwise).
 await db.batch([
  db.prepare('INSERT OR IGNORE INTO analytics_geo_seen(day,daily_token) VALUES(?,?)').bind(day,token),
  db.prepare('INSERT INTO analytics_geo_daily(day,country,city,views,visitors) VALUES(?,?,?,1,changes()) ON CONFLICT(day,country,city) DO UPDATE SET views=views+1,visitors=visitors+excluded.visitors').bind(day,country,city)
 ]);
}
export async function getGeoSummary(db,since,until){
 await ensureSchema(db);
 const [countries,cities,first]=await db.batch([
  db.prepare('SELECT country,SUM(visitors) AS visitors,SUM(views) AS views FROM analytics_geo_daily WHERE day BETWEEN ? AND ? GROUP BY country ORDER BY visitors DESC,views DESC,country').bind(since,until),
  db.prepare('SELECT country,city,SUM(visitors) AS visitors,SUM(views) AS views FROM analytics_geo_daily WHERE day BETWEEN ? AND ? GROUP BY country,city ORDER BY visitors DESC,views DESC,country,city LIMIT 500').bind(since,until),
  db.prepare('SELECT MIN(day) AS firstDay FROM analytics_geo_daily')
 ]);
 return {available:true,countries:countries.results||[],cities:cities.results||[],firstDay:first.results?.[0]?.firstDay||null};
}

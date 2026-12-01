const SESSION_HOURS=8;
const BASE_PERMISSIONS={
 owner:{all:true},
 manager:{dashboard:true,treatments:true,vouchers:true,homepage:true,gallery:true,contact:true,crm:true,bookings:true,checkout:true,reports:true,staff:true,settings:false},
 receptionist:{dashboard:true,crm:true,bookings:true,checkout:true,vouchers:true},
 therapist:{dashboard:true,bookings:true,crm_read:true,treatment_notes:true},
 accounts:{dashboard:true,checkout:true,reports:true},
 custom:{}
};
const json=(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store',...headers}});
const uuid=()=>crypto.randomUUID();
const hex=b=>Array.from(new Uint8Array(b)).map(x=>x.toString(16).padStart(2,'0')).join('');
const randomToken=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
async function digest(v){return hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v)));}
async function hashPassword(password,salt){const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:new TextEncoder().encode(salt),iterations:310000,hash:'SHA-256'},key,256);return hex(bits);}
function cookie(name,value,opts={}){return name+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Strict'+(opts.maxAge!==undefined?'; Max-Age='+opts.maxAge:'');}
function getCookie(req,name){const c=req.headers.get('Cookie')||'';const m=c.match(new RegExp('(?:^|; )'+name+'=([^;]*)'));return m?m[1]:null;}
function sameOrigin(req){const o=req.headers.get('Origin');return !o||o===new URL(req.url).origin;}
async function audit(db,actor,action,target,details={}){await db.prepare('INSERT INTO audit_log(id,actor_user_id,action,target_user_id,details_json) VALUES(?,?,?,?,?)').bind(uuid(),actor||null,action,target||null,JSON.stringify(details)).run();}
async function session(req,env){const token=getCookie(req,'mai_session');if(!token)return null;const th=await digest(token);const row=await env.DB.prepare('SELECT s.csrf_token,s.expires_at,u.id,u.username,u.role,u.permissions_json,u.active,u.force_password_change FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=?').bind(th).first();if(!row||!row.active||Date.parse(row.expires_at)<Date.now())return null;return {id:row.id,username:row.username,role:row.role,permissions:JSON.parse(row.permissions_json||'{}'),csrf:row.csrf_token,forcePasswordChange:!!row.force_password_change};}
function allowed(user,permission){return user.role==='owner'||user.permissions?.all===true||user.permissions?.[permission]===true;}
async function requireUser(req,env,permission){const u=await session(req,env);if(!u)return {error:json({error:'Authentication required'},401)};if(u.forcePasswordChange&&permission!=='password')return {error:json({error:'Password change required'},403)};if(permission&&permission!=='password'&&!allowed(u,permission))return {error:json({error:'Insufficient permission'},403)};if(req.method!=='GET'&&req.method!=='HEAD'){if(!sameOrigin(req)||req.headers.get('X-CSRF-Token')!==u.csrf)return {error:json({error:'CSRF validation failed'},403)}}return {user:u};}
async function createUser(db,body){if(!body.username||!body.password||body.password.length<12)throw new Error('Username and password (minimum 12 characters) required');const username=body.username.trim().toLowerCase();if(!/^[a-z0-9._-]{3,32}$/.test(username))throw new Error('Username must be 3–32 characters using letters, numbers, dot, dash or underscore');const salt=randomToken();const ph=await hashPassword(body.password,salt);const role=['owner','manager','receptionist','therapist','accounts','custom'].includes(body.role)?body.role:'custom';const perms=role==='custom'?body.permissions||{}:BASE_PERMISSIONS[role];const id=uuid();await db.prepare('INSERT INTO users(id,username,password_hash,salt,role,permissions_json,force_password_change) VALUES(?,?,?,?,?,?,?)').bind(id,username,ph,salt,role,JSON.stringify(perms),body.forcePasswordChange?1:0).run();return {id,username,role,permissions:perms};}
async function api(req,env,url){
 if(url.pathname==='/api/auth/bootstrap'&&req.method==='POST'){if(!env.BOOTSTRAP_SECRET)return json({error:'BOOTSTRAP_SECRET not configured'},503);const supplied=req.headers.get('X-Bootstrap-Secret');if(!supplied||supplied!==env.BOOTSTRAP_SECRET)return json({error:'Invalid bootstrap secret'},403);const count=await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first();if(count.n>0)return json({error:'Bootstrap already completed'},409);const body=await req.json();if(body.role!=='owner')body.role='owner';body.forcePasswordChange=false;const user=await createUser(env.DB,body);await audit(env.DB,user.id,'bootstrap_owner_created',user.id);return json({user},201);}
 if(url.pathname==='/api/auth/login'&&req.method==='POST'){if(!sameOrigin(req))return json({error:'Invalid origin'},403);const body=await req.json();const uname=(body.username||'').trim().toLowerCase();const ip=req.headers.get('CF-Connecting-IP')||'unknown';const now=Math.floor(Date.now()/1000);await env.DB.prepare('DELETE FROM login_attempts WHERE attempted_at<?').bind(now-900).run();const attempts=await env.DB.prepare('SELECT COUNT(*) AS n FROM login_attempts WHERE username=? OR ip=?').bind(uname,ip).first();if(attempts.n>=10)return json({error:'Too many login attempts. Try again later.'},429);await env.DB.prepare('INSERT INTO login_attempts(username,ip,attempted_at) VALUES(?,?,?)').bind(uname,ip,now).run();const u=await env.DB.prepare('SELECT * FROM users WHERE username=?').bind(uname).first();if(!u||!u.active||await hashPassword(body.password||'',u.salt)!==u.password_hash)return json({error:'Invalid username or password'},401);await env.DB.prepare('DELETE FROM login_attempts WHERE username=?').bind(uname).run();const token=randomToken(),csrf=randomToken(),th=await digest(token),expiry=new Date(Date.now()+SESSION_HOURS*3600000).toISOString();await env.DB.prepare('INSERT INTO sessions(token_hash,user_id,csrf_token,expires_at) VALUES(?,?,?,?)').bind(th,u.id,csrf,expiry).run();await env.DB.prepare('UPDATE users SET last_login=CURRENT_TIMESTAMP WHERE id=?').bind(u.id).run();await audit(env.DB,u.id,'login',null);return json({user:{id:u.id,username:u.username,role:u.role,permissions:JSON.parse(u.permissions_json),forcePasswordChange:!!u.force_password_change},csrf},200,{'Set-Cookie':cookie('mai_session',token,{maxAge:SESSION_HOURS*3600})});}
 if(url.pathname==='/api/auth/logout'&&req.method==='POST'){const check=await requireUser(req,env,null);if(check.error)return check.error;const token=getCookie(req,'mai_session');await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await digest(token)).run();await audit(env.DB,check.user.id,'logout',null);return json({ok:true},200,{'Set-Cookie':cookie('mai_session','',{maxAge:0})});}
 if(url.pathname==='/api/auth/change-password'&&req.method==='POST'){const c=await requireUser(req,env,'password');if(c.error)return c.error;const body=await req.json();if(!body.password||body.password.length<12)return json({error:'Password must be at least 12 characters'},400);const salt=randomToken(),ph=await hashPassword(body.password,salt);await env.DB.prepare('UPDATE users SET password_hash=?,salt=?,force_password_change=0 WHERE id=?').bind(ph,salt,c.user.id).run();await env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(c.user.id).run();await audit(env.DB,c.user.id,'password_changed',c.user.id);return json({ok:true},200,{'Set-Cookie':cookie('mai_session','',{maxAge:0})});}
 if(url.pathname==='/api/auth/me'&&req.method==='GET'){const u=await session(req,env);return u?json({user:{id:u.id,username:u.username,role:u.role,permissions:u.permissions,forcePasswordChange:u.forcePasswordChange},csrf:u.csrf}):json({error:'Authentication required'},401);}
 if(url.pathname==='/api/users'&&req.method==='GET'){const c=await requireUser(req,env,'staff');if(c.error)return c.error;const rows=await env.DB.prepare('SELECT id,username,role,permissions_json,active,force_password_change,created_at,last_login FROM users ORDER BY username').all();return json({users:rows.results.map(r=>({...r,permissions:JSON.parse(r.permissions_json)}))});}
 if(url.pathname==='/api/users'&&req.method==='POST'){const c=await requireUser(req,env,'staff');if(c.error)return c.error;const body=await req.json();if(body.role==='owner'&&c.user.role!=='owner')return json({error:'Only the owner can create another owner account'},403);try{const u=await createUser(env.DB,body);await audit(env.DB,c.user.id,'user_created',u.id,{username:u.username,role:u.role});return json({user:u},201)}catch(e){return json({error:e.message},400)}}
 if(url.pathname.startsWith('/api/users/')&&req.method==='PATCH'){const c=await requireUser(req,env,'staff');if(c.error)return c.error;const id=url.pathname.split('/').pop();const body=await req.json();const target=await env.DB.prepare('SELECT id,username,role FROM users WHERE id=?').bind(id).first();if(!target)return json({error:'User not found'},404);if(target.role==='owner'&&c.user.role!=='owner')return json({error:'Only owner can manage owner account'},403);if(target.id===c.user.id&&body.active===false)return json({error:'You cannot disable your own account'},400);if(body.active!==undefined)await env.DB.prepare('UPDATE users SET active=? WHERE id=?').bind(body.active?1:0,id).run();if(body.role&&['owner','manager','receptionist','therapist','accounts','custom'].includes(body.role)){if(c.user.role!=='owner'&&body.role==='owner')return json({error:'Only owner can assign owner role'},403);await env.DB.prepare('UPDATE users SET role=?,permissions_json=? WHERE id=?').bind(body.role,JSON.stringify(body.role==='custom'?body.permissions||{}:BASE_PERMISSIONS[body.role]),id).run();}if(body.permissions&&target.role==='custom')await env.DB.prepare('UPDATE users SET permissions_json=? WHERE id=?').bind(JSON.stringify(body.permissions),id).run();if(body.password){if(body.password.length<12)return json({error:'New password must be at least 12 characters'},400);const salt=randomToken(),ph=await hashPassword(body.password,salt);await env.DB.prepare('UPDATE users SET password_hash=?,salt=?,force_password_change=? WHERE id=?').bind(ph,salt,body.forcePasswordChange?1:0,id).run();await env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(id).run();}await audit(env.DB,c.user.id,'user_updated',id,body);return json({ok:true});}
 if(url.pathname==='/api/audit'&&req.method==='GET'){const c=await requireUser(req,env,'audit');if(c.error)return c.error;const rows=await env.DB.prepare('SELECT a.*,u.username AS actor FROM audit_log a LEFT JOIN users u ON u.id=a.actor_user_id ORDER BY created_at DESC LIMIT 200').all();return json({entries:rows.results});}
 
 // Public, privacy-conscious analytics event collector. Only aggregate counts and hashed anonymous visitor IDs are stored.
 if(url.pathname==='/api/analytics/track'&&req.method==='POST'){
   if(!sameOrigin(req))return json({error:'Invalid origin'},403);
   let body={};try{body=await req.json()}catch{return json({error:'Invalid JSON'},400)}
   const page=String(body.page||'/').slice(0,160).replace(/[^a-zA-Z0-9/._?&=-]/g,'');
   const visitor=String(body.visitor||'').slice(0,120);if(!visitor)return json({ok:true});
   const ref=String(body.referrer||'').slice(0,300);let source='direct';
   if(ref){try{const host=new URL(ref).hostname.toLowerCase();if(/google|bing|yahoo|duckduckgo/.test(host))source='search';else if(/facebook|instagram|tiktok|youtube|whatsapp/.test(host))source='social';else source='referral'}catch{}}
   const ua=req.headers.get('User-Agent')||'';const device=/tablet|ipad/i.test(ua)?'tablet':/mobile|android|iphone/i.test(ua)?'mobile':'desktop';
   const day=new Date().toISOString().slice(0,10),vh=await digest(visitor);
   await env.DB.prepare('INSERT INTO analytics_daily(day,page,source,device,views) VALUES(?,?,?,?,1) ON CONFLICT(day,page,source,device) DO UPDATE SET views=views+1').bind(day,page,source,device).run();
   await env.DB.prepare('INSERT OR IGNORE INTO analytics_visitors(day,visitor_hash) VALUES(?,?)').bind(day,vh).run();
   return json({ok:true});
 }
 if(url.pathname==='/api/analytics/summary'&&req.method==='GET'){
   const c=await requireUser(req,env,'reports');if(c.error)return c.error;
   const days=Math.max(1,Math.min(365,Number(url.searchParams.get('days')||30)));const bucket=url.searchParams.get('bucket')||'day';
   const since=new Date(Date.now()-days*86400000).toISOString().slice(0,10);
   const groupExpr=bucket==='week' ? "strftime('%Y-%W',day)" : bucket==='month' ? "substr(day,1,7)" : 'day';const daily=await env.DB.prepare('SELECT '+groupExpr+' AS day,SUM(views) views FROM analytics_daily WHERE day>=? GROUP BY day ORDER BY day').bind(since).all();
   const visitors=await env.DB.prepare('SELECT day,COUNT(*) visitors FROM analytics_visitors WHERE day>=? GROUP BY day ORDER BY day').bind(since).all();
   const pages=await env.DB.prepare('SELECT page,SUM(views) views FROM analytics_daily WHERE day>=? GROUP BY page ORDER BY views DESC LIMIT 10').bind(since).all();
   const sources=await env.DB.prepare('SELECT source,SUM(views) views FROM analytics_daily WHERE day>=? GROUP BY source ORDER BY views DESC').bind(since).all();
   const devices=await env.DB.prepare('SELECT device,SUM(views) views FROM analytics_daily WHERE day>=? GROUP BY device ORDER BY views DESC').bind(since).all();
   const total=await env.DB.prepare('SELECT SUM(views) views FROM analytics_daily WHERE day>=?').bind(since).first();
   const unique=await env.DB.prepare('SELECT COUNT(DISTINCT visitor_hash) visitors FROM analytics_visitors WHERE day>=?').bind(since).first();
   return json({days,daily:daily.results,visitors:visitors.results,pages:pages.results,sources:sources.results,devices:devices.results,totalViews:total?.views||0,uniqueVisitors:unique?.visitors||0});
 }
 if(url.pathname==='/api/seo'&&req.method==='GET'){
   const c=await requireUser(req,env,'settings');if(c.error)return c.error;
   const rows=await env.DB.prepare('SELECT * FROM seo_settings ORDER BY page_key').all();return json({settings:rows.results});
 }
 if(url.pathname==='/api/seo'&&req.method==='PUT'){
   const c=await requireUser(req,env,'settings');if(c.error)return c.error;
   const body=await req.json();if(!Array.isArray(body.settings))return json({error:'settings array required'},400);
   const keys=['home','story','treatments','prices','vouchers','gallery','contact','booking'];
   for(const s of body.settings){if(!keys.includes(s.page_key))continue;
    await env.DB.prepare('INSERT INTO seo_settings(page_key,title,description,canonical,og_title,og_description,og_image,updated_at) VALUES(?,?,?,?,?,?,?,CURRENT_TIMESTAMP) ON CONFLICT(page_key) DO UPDATE SET title=excluded.title,description=excluded.description,canonical=excluded.canonical,og_title=excluded.og_title,og_description=excluded.og_description,og_image=excluded.og_image,updated_at=CURRENT_TIMESTAMP')
    .bind(s.page_key,String(s.title||'').slice(0,180),String(s.description||'').slice(0,320),String(s.canonical||'').slice(0,500),String(s.og_title||'').slice(0,180),String(s.og_description||'').slice(0,320),String(s.og_image||'').slice(0,500)).run();
   }
   await audit(env.DB,c.user.id,'seo_settings_updated',null,{pages:body.settings.length});return json({ok:true});
 }
 if(url.pathname==='/api/seo/public'&&req.method==='GET'){
   const rows=await env.DB.prepare('SELECT * FROM seo_settings').all();return json({settings:rows.results});
 }
 
 return json({error:'Not found'},404);
}
export default {async fetch(req,env){
 const url=new URL(req.url);
 if(url.pathname.startsWith('/api/'))return api(req,env,url);
 const response=await env.ASSETS.fetch(req);
 if(req.method!=='GET'||!response.headers.get('content-type')?.includes('text/html'))return response;
 const pageMap={'/':'home','/index.html':'home','/story.html':'story','/treatments.html':'treatments','/prices.html':'prices','/vouchers.html':'vouchers','/gallery.html':'gallery','/contact.html':'contact','/booking.html':'booking'};
 const key=pageMap[url.pathname]||'';
 let seo={};if(key){try{const row=await env.DB.prepare('SELECT * FROM seo_settings WHERE page_key=?').bind(key).first();if(row)seo=row}catch{}}
 const tracker=`<script>(function(){try{var consent=localStorage.getItem('mai-analytics-consent');function track(){var id=localStorage.getItem('mai-analytics-id');if(!id){id=(crypto.randomUUID?crypto.randomUUID():String(Date.now())+Math.random());localStorage.setItem('mai-analytics-id',id)}fetch('/api/analytics/track',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({page:location.pathname,referrer:document.referrer,visitor:id}),keepalive:true})}if(consent==='yes'){track()}else if(consent!=='no'&&!document.getElementById('mai-consent-banner')){var b=document.createElement('div');b.id='mai-consent-banner';b.style='position:fixed;z-index:99999;bottom:14px;left:14px;right:14px;max-width:760px;margin:auto;background:#181614;color:#eee;border:1px solid #8b744a;border-radius:12px;padding:14px 16px;box-shadow:0 6px 24px #0008;font:14px system-ui';b.innerHTML='<div style=\"font-weight:600;margin-bottom:5px\">Website analytics</div><div style=\"margin-bottom:10px\">MaiSpa would like to collect anonymous traffic statistics to improve the website. No names, emails or phone numbers are collected. You can accept or reject analytics.</div><button id=\"mai-consent-accept\" style=\"padding:8px 14px;margin-right:8px;background:#b89a5c;color:#17130d;border:0;border-radius:7px\">Accept analytics</button><button id=\"mai-consent-reject\" style=\"padding:8px 14px;background:#333;color:#fff;border:0;border-radius:7px\">Reject</button>';document.body.appendChild(b);document.getElementById('mai-consent-accept').onclick=function(){localStorage.setItem('mai-analytics-consent','yes');b.remove();track()};document.getElementById('mai-consent-reject').onclick=function(){localStorage.setItem('mai-analytics-consent','no');b.remove()}}}catch(e){}})();</script>`;
 return new HTMLRewriter()
 .on('head', {element(e){if(seo.title)e.append('<title>'+escapeHtml(seo.title)+'</title>',{html:true});if(seo.description)e.append('<meta name="description" content="'+escapeHtml(seo.description)+'">',{html:true});if(seo.canonical)e.append('<link rel="canonical" href="'+escapeHtml(seo.canonical)+'">',{html:true});if(seo.og_title)e.append('<meta property="og:title" content="'+escapeHtml(seo.og_title)+'">',{html:true});if(seo.og_description)e.append('<meta property="og:description" content="'+escapeHtml(seo.og_description)+'">',{html:true});if(seo.og_image)e.append('<meta property="og:image" content="'+escapeHtml(seo.og_image)+'">',{html:true});}})
 .on('body',{element(e){e.append(tracker,{html:true})}})
 .transform(response);
}};
function escapeHtml(v){return String(v||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}

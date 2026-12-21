import { applyApprovedMenu } from './approved-menu-20261220.js';
import { recordGeoVisit, getGeoSummary } from './analytics-geo.js';
import { ensureBookingAttendance, parsePartySize, PARTY_SIZE_ERROR } from './booking-attendance.js';
import { ensureBookingPreferences, parsePreferredTherapist } from './booking-preferences.js';
import { buildFinanceReport } from './finance-report.js';
import { ensureStaffRota, staffRota } from './staff-rota.js';
const SESSION_HOURS=8;
const BASE_PERMISSIONS={
 owner:{all:true},
 manager:{dashboard:true,treatments:true,vouchers:true,homepage:true,gallery:true,contact:true,crm:true,bookings:true,checkout:true,finance:true,reports:true,staff:true,settings:false},
 receptionist:{dashboard:true,crm:true,bookings:true,checkout:true,vouchers:true},
 therapist:{dashboard:true,bookings:true,crm_read:true,treatment_notes:true},
 accounts:{dashboard:true,checkout:true,finance:true,reports:true},
 custom:{}
};
const json=(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store',...headers}});
const uuid=()=>crypto.randomUUID();
const hex=b=>Array.from(new Uint8Array(b)).map(x=>x.toString(16).padStart(2,'0')).join('');
const randomToken=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
async function digest(v){return hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v)));}
async function hashPassword(password,salt){const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:new TextEncoder().encode(salt),iterations:100000,hash:'SHA-256'},key,256);return hex(bits);}
function cookie(name,value,opts={}){return name+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Strict'+(opts.maxAge!==undefined?'; Max-Age='+opts.maxAge:'');}
function getCookie(req,name){const c=req.headers.get('Cookie')||'';const m=c.match(new RegExp('(?:^|; )'+name+'=([^;]*)'));return m?m[1]:null;}
function sameOrigin(req){const o=req.headers.get('Origin');return !o||o===new URL(req.url).origin;}
async function audit(db,actor,action,target,details={}){await db.prepare('INSERT INTO audit_log(id,actor_user_id,action,target_user_id,details_json) VALUES(?,?,?,?,?)').bind(uuid(),actor||null,action,target||null,JSON.stringify(details)).run();}
async function session(req,env){const token=getCookie(req,'mai_session');if(!token)return null;const th=await digest(token);const row=await env.DB.prepare('SELECT s.csrf_token,s.expires_at,u.id,u.username,u.role,u.permissions_json,u.active,u.force_password_change FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=?').bind(th).first();if(!row||!row.active||Date.parse(row.expires_at)<Date.now())return null;return {id:row.id,username:row.username,role:row.role,permissions:JSON.parse(row.permissions_json||'{}'),csrf:row.csrf_token,forcePasswordChange:!!row.force_password_change};}
function allowed(user,permission){return user.role==='owner'||user.permissions?.all===true||user.permissions?.[permission]===true||(permission==='finance'&&['manager','accounts'].includes(user.role));}
async function requireUser(req,env,permission){const u=await session(req,env);if(!u)return {error:json({error:'Authentication required'},401)};if(u.forcePasswordChange&&permission!=='password')return {error:json({error:'Password change required'},403)};if(permission&&permission!=='password'&&!allowed(u,permission))return {error:json({error:'Insufficient permission'},403)};if(req.method!=='GET'&&req.method!=='HEAD'){if(!sameOrigin(req)||req.headers.get('X-CSRF-Token')!==u.csrf)return {error:json({error:'CSRF validation failed'},403)}}return {user:u};}
async function createUser(db,body){if(!body.username||!body.password||body.password.length<12)throw new Error('Username and password (minimum 12 characters) required');const username=body.username.trim().toLowerCase();if(!/^[a-z0-9._-]{3,32}$/.test(username))throw new Error('Username must be 3–32 characters using letters, numbers, dot, dash or underscore');const salt=randomToken();const ph=await hashPassword(body.password,salt);const role=['owner','manager','receptionist','therapist','accounts','custom'].includes(body.role)?body.role:'custom';const perms=role==='custom'?body.permissions||{}:BASE_PERMISSIONS[role];const id=uuid();await db.prepare('INSERT INTO users(id,username,password_hash,salt,role,permissions_json,force_password_change) VALUES(?,?,?,?,?,?,?)').bind(id,username,ph,salt,role,JSON.stringify(perms),body.forcePasswordChange?1:0).run();return {id,username,role,permissions:perms};}
async function sendMaiSpaEmail(env,to,subject,html){
 const mailbox='bookings@maispa.eu';
 if(!env.MS_TENANT_ID||!env.MS_CLIENT_ID||!env.MS_CLIENT_SECRET)throw new Error('Microsoft email credentials are not fully configured');
 const tokenResponse=await fetch('https://login.microsoftonline.com/'+encodeURIComponent(env.MS_TENANT_ID)+'/oauth2/v2.0/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:env.MS_CLIENT_ID,client_secret:env.MS_CLIENT_SECRET,scope:'https://graph.microsoft.com/.default',grant_type:'client_credentials'})});
 if(!tokenResponse.ok)throw new Error('Microsoft token request failed: '+tokenResponse.status);
 const tokenData=await tokenResponse.json();
 const recipients=[...new Set((Array.isArray(to)?to:[to]).map(x=>String(x||'').trim()).filter(x=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x)))];
 if(!recipients.length)return;
 const sendResponse=await fetch('https://graph.microsoft.com/v1.0/users/'+encodeURIComponent(mailbox)+'/sendMail',{method:'POST',headers:{authorization:'Bearer '+tokenData.access_token,'content-type':'application/json'},body:JSON.stringify({message:{subject,body:{contentType:'HTML',content:html},toRecipients:recipients.map(address=>({emailAddress:{address}}))},saveToSentItems:true})});
 if(!sendResponse.ok)throw new Error('Microsoft sendMail failed: '+sendResponse.status+' '+(await sendResponse.text()).slice(0,300));
}
async function graphToken(env){
 if(!env.MS_TENANT_ID||!env.MS_CLIENT_ID||!env.MS_CLIENT_SECRET)throw new Error('Microsoft Graph credentials are not configured');
 const r=await fetch('https://login.microsoftonline.com/'+encodeURIComponent(env.MS_TENANT_ID)+'/oauth2/v2.0/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:env.MS_CLIENT_ID,client_secret:env.MS_CLIENT_SECRET,scope:'https://graph.microsoft.com/.default',grant_type:'client_credentials'})});
 if(!r.ok)throw new Error('Microsoft Graph token request failed: '+r.status);
 return (await r.json()).access_token;
}
async function syncMaiSpaCalendar(env,booking,eventId=null,remove=false){
 const token=await graphToken(env),mailbox='bookings@maispa.eu',base='https://graph.microsoft.com/v1.0/users/'+encodeURIComponent(mailbox)+'/calendar/events';
 const headers={authorization:'Bearer '+token,'content-type':'application/json'};
 if(remove&&eventId){const r=await fetch(base+'/'+encodeURIComponent(eventId),{method:'DELETE',headers});if(!r.ok&&r.status!==404)throw new Error('Calendar event deletion failed: '+r.status);return null}
 const start=new Date(booking.start_at),end=new Date(start.getTime()+Number(booking.duration||0)*60000);
 const local=d=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Nicosia',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(d).replace(' ','T');
 const event={subject:booking.treatment_name+' – '+booking.customer_name,body:{contentType:'HTML',content:'<p><b>Customer:</b> '+mailSafe(booking.customer_name)+'</p><p><b>Phone:</b> '+mailSafe(booking.customer_phone)+'</p><p><b>Treatment:</b> '+mailSafe(booking.treatment_name)+'</p><p><b>People attending:</b> '+Number(booking.party_size??1)+'</p><p><b>Preferred therapist:</b> '+mailSafe(booking.preferred_therapist||'No preference')+'</p><p><b>Assigned therapist:</b> '+mailSafe(booking.therapist||'To be confirmed')+'</p><p><b>Notes:</b> '+mailSafe(booking.notes||'')+'</p><p><b>MaiSpa reference:</b> '+mailSafe(booking.id)+'</p>'},start:{dateTime:local(start),timeZone:'Europe/Nicosia'},end:{dateTime:local(end),timeZone:'Europe/Nicosia'},showAs:'busy'};
 const r=await fetch(eventId?base+'/'+encodeURIComponent(eventId):base,{method:eventId?'PATCH':'POST',headers,body:JSON.stringify(event)});
 if(!r.ok)throw new Error('Microsoft calendar sync failed: '+r.status+' '+(await r.text()).slice(0,250));
 if(r.status===204)return eventId;
 const data=await r.json();return data.id||eventId;
}
function mailSafe(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function bookingDate(v){try{return new Intl.DateTimeFormat('en-GB',{dateStyle:'full',timeStyle:'short',timeZone:'Europe/Nicosia'}).format(new Date(v))+' (Cyprus time)'}catch{return String(v||'')}}
async function notifyBooking(env,booking,kind){
 const date=bookingDate(booking.start_at),name=mailSafe(booking.customer_name),treatment=mailSafe(booking.treatment_name),phone=mailSafe(booking.customer_phone),email=String(booking.customer_email||'').trim();
 const reference=mailSafe(booking.id||'');
 let subject,customerText,staffText;
 if(kind==='requested'){subject='New booking request – MaiSpa';customerText='We have received your appointment request. It is not confirmed yet; MaiSpa will contact you shortly.';staffText='A new appointment request has been submitted.'}
 else if(kind==='confirmed'){subject='Your MaiSpa appointment is confirmed';customerText='Your appointment is confirmed. We look forward to welcoming you.';staffText='An appointment has been confirmed.'}
 else {subject='Your MaiSpa appointment has been cancelled';customerText='Your appointment has been cancelled. Please contact MaiSpa if you would like to arrange another time.';staffText='An appointment has been cancelled.'}
 const details='<p><strong>Customer:</strong> '+name+'</p><p><strong>Treatment:</strong> ' +treatment+'</p><p><strong>Number of people attending:</strong> '+Number(booking.party_size??1)+'</p><p><strong>Preferred therapist:</strong> '+mailSafe(booking.preferred_therapist||'No preference')+'</p><p><strong>Date and time:</strong> '+mailSafe(date)+'</p><p><strong>Phone:</strong> '+phone+'</p><p><strong>Reference:</strong> '+reference+'</p>';
 const tasks=[];
 tasks.push(sendMaiSpaEmail(env,'bookings@maispa.eu',subject, '<h2>'+staffText+'</h2>'+details));
 if(email&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))tasks.push(sendMaiSpaEmail(env,email,kind==='requested'?'We received your MaiSpa booking request':subject,'<h2>Dear '+name+'</h2><p>'+customerText+'</p>'+details+'<p>MaiSpa</p>'));
 if(booking.sms_opt_in&&env.TWILIO_ACCOUNT_SID&&env.TWILIO_AUTH_TOKEN&&env.TWILIO_FROM_NUMBER){
  const sms='MaiSpa: '+booking.customer_name+', your '+booking.treatment_name+' appointment '+(kind==='requested'?'has been requested (not confirmed)':kind==='confirmed'?'is confirmed':'has been cancelled')+' for '+date+'.';
  tasks.push(sendTwilioText(env,phone,sms).then(()=>({channel:'sms'})));
 }
 if(booking.whatsapp_opt_in&&env.META_WA_PHONE_NUMBER_ID&&env.META_WA_ACCESS_TOKEN&&env.META_WA_BOOKING_TEMPLATE_NAME){
  tasks.push(sendWhatsAppTemplate(env,phone,booking,kind).then(()=>({channel:'whatsapp'})));
 }
 const results=await Promise.allSettled(tasks);
 for(let i=0;i<results.length;i++)if(results[i].status==='rejected')console.error('MaiSpa notification delivery failed',results[i].reason);
}

async function notificationStatus(env){
 return {email:{provider:'Microsoft 365',configured:!!(env.MS_TENANT_ID&&env.MS_CLIENT_ID&&env.MS_CLIENT_SECRET),mailbox:'bookings@maispa.eu'},whatsapp:{provider:'Meta WhatsApp Cloud API',configured:!!(env.META_WA_PHONE_NUMBER_ID&&env.META_WA_ACCESS_TOKEN),templateReady:!!env.META_WA_BOOKING_TEMPLATE_NAME},sms:{provider:'Twilio SMS',configured:!!(env.TWILIO_ACCOUNT_SID&&env.TWILIO_AUTH_TOKEN&&env.TWILIO_FROM_NUMBER)}};
}
async function sendWhatsAppText(env,to,body){
 if(!env.META_WA_PHONE_NUMBER_ID||!env.META_WA_ACCESS_TOKEN)throw new Error('Meta WhatsApp Cloud API secrets are not configured');
 const version=String(env.META_WA_API_VERSION||'v22.0').replace(/^v?/,'v');
 const response=await fetch('https://graph.facebook.com/'+version+'/'+encodeURIComponent(env.META_WA_PHONE_NUMBER_ID)+'/messages',{method:'POST',headers:{authorization:'Bearer '+env.META_WA_ACCESS_TOKEN,'content-type':'application/json'},body:JSON.stringify({messaging_product:'whatsapp',recipient_type:'individual',to:String(to).replace(/\D/g,''),type:'text',text:{preview_url:false,body:String(body).slice(0,1000)}})});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error('WhatsApp send failed: '+response.status+' '+JSON.stringify(data).slice(0,300));
 return data.messages?.[0]?.id||'accepted';
}
async function sendTwilioText(env,to,body){
 if(!env.TWILIO_ACCOUNT_SID||!env.TWILIO_AUTH_TOKEN||!env.TWILIO_FROM_NUMBER)throw new Error('Twilio SMS secrets are not configured');
 const sid=env.TWILIO_ACCOUNT_SID,auth=btoa(sid+':'+env.TWILIO_AUTH_TOKEN);
 const response=await fetch('https://api.twilio.com/2010-04-01/Accounts/'+encodeURIComponent(sid)+'/Messages.json',{method:'POST',headers:{authorization:'Basic '+auth,'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({To:String(to),From:String(env.TWILIO_FROM_NUMBER),Body:String(body).slice(0,1400)})});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error('Twilio SMS send failed: '+response.status+' '+String(data.message||JSON.stringify(data)).slice(0,250));
 return data.sid||'accepted';
}
async function sendWhatsAppTemplate(env,to,booking,kind){
 if(!env.META_WA_PHONE_NUMBER_ID||!env.META_WA_ACCESS_TOKEN||!env.META_WA_BOOKING_TEMPLATE_NAME)throw new Error('WhatsApp booking template is not configured');
 const version=String(env.META_WA_API_VERSION||'v22.0').replace(/^v?/,'v');
 const status=kind==='requested'?'has been requested (not confirmed)':kind==='confirmed'?'is confirmed':'has been cancelled';
 const start=new Date(booking.start_at),date=bookingDate(start),time=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Nicosia',hour:'2-digit',minute:'2-digit'}).format(start);
 const params=[booking.customer_name,booking.treatment_name,status,date,time].map(value=>({type:'text',text:String(value||'').slice(0,200)}));
 const response=await fetch('https://graph.facebook.com/'+version+'/'+encodeURIComponent(env.META_WA_PHONE_NUMBER_ID)+'/messages',{method:'POST',headers:{authorization:'Bearer '+env.META_WA_ACCESS_TOKEN,'content-type':'application/json'},body:JSON.stringify({messaging_product:'whatsapp',to:String(to).replace(/\D/g,''),type:'template',template:{name:env.META_WA_BOOKING_TEMPLATE_NAME,language:{code:env.META_WA_TEMPLATE_LANGUAGE||'en'},components:[{type:'body',parameters:params}]}})});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error('WhatsApp template send failed: '+response.status+' '+JSON.stringify(data).slice(0,300));
 return data.messages?.[0]?.id||'accepted';
}
async function customerNotificationPrefs(env,customerId){
 if(!customerId)return {sms_opt_in:0,whatsapp_opt_in:0};
 try{return (await env.DB.prepare('SELECT sms_opt_in,whatsapp_opt_in FROM customers WHERE id=?').bind(customerId).first())||{sms_opt_in:0,whatsapp_opt_in:0}}
 catch{return {sms_opt_in:0,whatsapp_opt_in:0}}
}
// Public appointments are available only from the anticipated opening date.
const PUBLIC_OPENING_DATE='2027-03-01';
const PUBLIC_SLOT_MINUTES=30;
const PUBLIC_BOOKING_HORIZON=90*86400000;
const publicBookingFormatter=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Nicosia',year:'numeric',month:'2-digit',day:'2-digit',weekday:'short',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
const publicBookingParts=d=>Object.fromEntries(publicBookingFormatter.formatToParts(d).map(p=>[p.type,p.value]));
const publicBookingDay=p=>p.year+'-'+p.month+'-'+p.day;
function publicSlotAllowed(date,duration,now=Date.now()){
 const p=publicBookingParts(date),h=Number(p.hour),m=Number(p.minute);
 return publicBookingDay(p)>=PUBLIC_OPENING_DATE&&p.weekday!=='Sun'&&h>=9&&h<19&&m%PUBLIC_SLOT_MINUTES===0&&Number(p.second)===0&&date.getUTCMilliseconds()===0&&h*60+m+duration<=19*60&&date.getTime()>=now+30*60000&&date.getTime()<=now+PUBLIC_BOOKING_HORIZON;
}
async function api(req,env,url){
 // Apply the approved menu release before any treatment or booking API reads it.
 if(/^\/api\/treatments(?:\/|$)/.test(url.pathname)||url.pathname==='/api/booking-availability'||url.pathname==='/api/booking-requests') await applyApprovedMenu(env.DB);
 if(url.pathname==='/api/notifications/status'&&req.method==='GET'){
  const c=await requireUser(req,env,'settings');if(c.error)return c.error;
  return json({channels:await notificationStatus(env)});
 }
 if(url.pathname==='/api/notifications/test/whatsapp'&&req.method==='POST'){
  const c=await requireUser(req,env,'settings');if(c.error)return c.error;
  let b={};try{b=await req.json()}catch{return json({error:'Invalid JSON'},400)}
  const phone=String(b.phone||'').trim();if(phone.replace(/\D/g,'').length<8)return json({error:'Enter the recipient phone in international format, e.g. 3579XXXXXXX'},400);
  try{const id=await sendWhatsAppText(env,phone,'MaiSpa WhatsApp connection test. Your WhatsApp Business messaging connection is working.');await audit(env.DB,c.user.id,'notification_test_whatsapp',null,{recipient:phone});return json({ok:true,channel:'whatsapp',messageId:id,message:'Meta accepted the WhatsApp test message.'})}
  catch(error){console.error('MaiSpa WhatsApp test failed',error);return json({error:String(error?.message||error).slice(0,300)},502)}
 }
 if(url.pathname==='/api/notifications/test/sms'&&req.method==='POST'){
  const c=await requireUser(req,env,'settings');if(c.error)return c.error;
  let b={};try{b=await req.json()}catch{return json({error:'Invalid JSON'},400)}
  const phone=String(b.phone||'').trim();if(phone.replace(/\D/g,'').length<8)return json({error:'Enter the recipient phone in international format, e.g. +3579XXXXXXX'},400);
  try{const id=await sendTwilioText(env,phone,'MaiSpa SMS connection test. Your SMS notification connection is working.');await audit(env.DB,c.user.id,'notification_test_sms',null,{recipient:phone});return json({ok:true,channel:'sms',messageId:id,message:'Twilio accepted the SMS test message.'})}
  catch(error){console.error('MaiSpa SMS test failed',error);return json({error:String(error?.message||error).slice(0,300)},502)}
 }
 if(url.pathname==='/api/notifications/test/email'&&req.method==='POST'){
  const c=await requireUser(req,env,'settings');if(c.error)return c.error;
  let b={};try{b=await req.json()}catch{return json({error:'Invalid JSON'},400)}
  const recipient=String(b.email||'bookings@maispa.eu').trim();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient))return json({error:'Enter a valid test email address'},400);
  try{
   await sendMaiSpaEmail(env,recipient,'MaiSpa email system test','<h2>MaiSpa email test successful</h2><p>This test confirms that the Microsoft 365 email connection can send from bookings@maispa.eu.</p><p>No customer booking has been created.</p>');
   await audit(env.DB,c.user.id,'notification_test_email',null,{recipient});
   return json({ok:true,channel:'email',recipient,message:'Microsoft 365 accepted the test email.'});
  }catch(error){console.error('MaiSpa test email failed',error);return json({error:String(error?.message||error).slice(0,240)},502)}
 }

 if(url.pathname==='/api/auth/bootstrap'&&req.method==='POST'){try{if(!env.BOOTSTRAP_SECRET)return json({error:'BOOTSTRAP_SECRET not configured on this Worker deployment'},503);const supplied=(req.headers.get('X-Bootstrap-Secret')||'').trim();const configured=String(env.BOOTSTRAP_SECRET||'').trim();if(!configured)return json({error:'Bootstrap secret is missing from this Worker environment. Check the Production secret binding and deploy.'},503);if(!supplied||supplied!==configured)return json({error:'Bootstrap secret mismatch. Confirm the exact current Production secret.'},403);const count=await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first();if(Number(count?.n||0)>0)return json({error:'Bootstrap already completed. Try signing in at /login.html.'},409);let body;try{body=await req.json()}catch{return json({error:'Invalid JSON request body'},400)}if(body.role!=='owner')body.role='owner';body.forcePasswordChange=false;const user=await createUser(env.DB,body);try{await audit(env.DB,user.id,'bootstrap_owner_created',user.id)}catch(auditError){console.error('Bootstrap audit write failed',auditError)}return json({user},201)}catch(error){console.error('Bootstrap failed',error);return json({error:'Bootstrap failed inside Worker: '+String(error?.message||error).slice(0,240)},500)}}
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
 if(url.pathname==='/api/analytics/diagnostic'&&req.method==='GET'){
   const c=await requireUser(req,env,'reports');if(c.error)return c.error;
   const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Nicosia',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
   const totals=await env.DB.prepare('SELECT COALESCE(SUM(views),0) AS views,COUNT(*) AS rows FROM analytics_daily').first();
   const visitors=await env.DB.prepare('SELECT COUNT(*) AS visitors FROM analytics_visitors').first();
   const latest=await env.DB.prepare('SELECT day,page,source,device,views FROM analytics_daily ORDER BY day DESC LIMIT 10').all();
   return json({ok:true,database:'connected',today,totalViews:totals?.views||0,aggregateRows:totals?.rows||0,visitorRows:visitors?.visitors||0,latest:latest.results});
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
   let locations={available:false,countries:[],cities:[],firstDay:null};
   try{locations=await getGeoSummary(env.DB,since)}catch(error){console.error('Location analytics summary unavailable',error)}
   return json({days,daily:daily.results,visitors:visitors.results,pages:pages.results,sources:sources.results,devices:devices.results,totalViews:total?.views||0,uniqueVisitors:unique?.visitors||0,locations});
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
 
 
 // Shared website content settings
 if(url.pathname==='/api/content/public'&&req.method==='GET'){
  const rows=await env.DB.prepare('SELECT content_key,content_json FROM site_content WHERE content_key IN (\'homepage\',\'contact\',\'hours\')').all();const content={};for(const r of rows.results){try{content[r.content_key]=JSON.parse(r.content_json)}catch{content[r.content_key]={}}}return json({content},200,{'cache-control':'public, max-age=60'});
 }
 if(url.pathname==='/api/content'&&req.method==='GET'){
  const p=await requireUser(req,env,'homepage');if(p.error)return p.error;const rows=await env.DB.prepare('SELECT content_key,content_json,updated_at FROM site_content ORDER BY content_key').all();const content={};for(const r of rows.results){try{content[r.content_key]=JSON.parse(r.content_json)}catch{content[r.content_key]={}}}return json({content});
 }
 if(url.pathname==='/api/content'&&req.method==='PUT'){
  const p=await requireUser(req,env,'homepage');if(p.error)return p.error;const b=await req.json(),allowedKeys=['homepage','contact','hours','gallery'];if(!b.content||typeof b.content!=='object'||Array.isArray(b.content))return json({error:'content object required'},400);
  for(const key of allowedKeys){if(!(key in b.content))continue;const value=b.content[key];if(!value||typeof value!=='object'||Array.isArray(value))return json({error:'Invalid content for '+key},400);const raw=JSON.stringify(value);if(raw.length>30000)return json({error:'Content too large: '+key},413);await env.DB.prepare('INSERT INTO site_content(content_key,content_json,updated_by,updated_at) VALUES(?,?,?,CURRENT_TIMESTAMP) ON CONFLICT(content_key) DO UPDATE SET content_json=excluded.content_json,updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP').bind(key,raw,p.user.id).run()}
  await audit(env.DB,p.user.id,'site_content_updated',null,{keys:Object.keys(b.content)});return json({ok:true});
 }
 // Operational APIs: CRM, treatments, bookings, transactions and treatment history
 // Gift voucher configuration and issuance
 if(url.pathname==='/api/vouchers/settings'&&req.method==='GET'){
  const p=await requireUser(req,env,'vouchers');if(p.error)return p.error;const row=await env.DB.prepare('SELECT * FROM voucher_settings WHERE id=1').first();return json({settings:row});
 }
 if(url.pathname==='/api/vouchers/settings'&&req.method==='PUT'){
  const p=await requireUser(req,env,'vouchers');if(p.error)return p.error;const b=await req.json();const amount=Number(b.amount);if(!Number.isFinite(amount)||amount<=0)return json({error:'Voucher amount must be greater than zero'},400);
  await env.DB.prepare('INSERT INTO voucher_settings(id,amount,description,active,updated_at) VALUES(1,?,?,?,CURRENT_TIMESTAMP) ON CONFLICT(id) DO UPDATE SET amount=excluded.amount,description=excluded.description,active=excluded.active,updated_at=CURRENT_TIMESTAMP').bind(amount,String(b.description||'Thai Massage & Therapy'),b.active?1:0).run();await audit(env.DB,p.user.id,'voucher_settings_updated',null,{amount,active:!!b.active});return json({ok:true});
 }
 if(url.pathname==='/api/vouchers'&&req.method==='GET'){
  const p=await requireUser(req,env,'vouchers');if(p.error)return p.error;const rows=await env.DB.prepare('SELECT * FROM gift_vouchers ORDER BY issued_at DESC LIMIT 300').all();return json({vouchers:rows.results});
 }
 if(url.pathname==='/api/vouchers'&&req.method==='POST'){
  const p=await requireUser(req,env,'vouchers');if(p.error)return p.error;const b=await req.json(),settings=await env.DB.prepare('SELECT * FROM voucher_settings WHERE id=1').first();if(!settings||!settings.active)return json({error:'Gift vouchers are disabled'},403);
  const count=Math.max(1,Math.min(50,Number(b.quantity||1)));const issued=[];
  for(let i=0;i<count;i++){const id=uuid(),code='MAI-'+hex(crypto.getRandomValues(new Uint8Array(5))).toUpperCase();await env.DB.prepare('INSERT INTO gift_vouchers(id,code,amount,purchaser_name,purchaser_phone,recipient_name,message) VALUES(?,?,?,?,?,?,?)').bind(id,code,settings.amount,String(b.purchaser_name||''),String(b.purchaser_phone||''),String(b.recipient_name||''),String(b.message||'')).run();issued.push({id,code,amount:settings.amount})}
  await audit(env.DB,p.user.id,'gift_vouchers_issued',null,{quantity:count,amount:settings.amount});return json({vouchers:issued},201)
 }
 if(url.pathname==='/api/customers'&&(req.method==='GET'||req.method==='POST')){
  const p=await requireUser(req,env,req.method==='GET'?'crm_read':'crm');if(p.error)return p.error;
  if(req.method==='GET'){const rows=await env.DB.prepare('SELECT * FROM customers ORDER BY name LIMIT 1000').all();return json({customers:rows.results})}
  const b=await req.json(),id=uuid(),name=String(b.name||'').trim(),phone=String(b.phone||'').trim();if(!name||!phone)return json({error:'Name and phone required'},400);
  try{await env.DB.prepare('INSERT INTO customers(id,name,phone,email,notes) VALUES(?,?,?,?,?)').bind(id,name,phone,String(b.email||''),String(b.notes||'')).run();await audit(env.DB,p.user.id,'customer_created',id);return json({customer:{id,name,phone,email:b.email||'',notes:b.notes||''}},201)}catch(e){return json({error:'Customer with this phone may already exist'},409)}
 }
 if(url.pathname.startsWith('/api/customers/')&&req.method==='PATCH'){
  const p=await requireUser(req,env,'crm');if(p.error)return p.error;const id=url.pathname.split('/').pop(),b=await req.json();await env.DB.prepare('UPDATE customers SET name=?,phone=?,email=?,notes=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').bind(String(b.name||''),String(b.phone||''),String(b.email||''),String(b.notes||''),id).run();await audit(env.DB,p.user.id,'customer_updated',id);return json({ok:true});
 }
 if(url.pathname.startsWith('/api/customers/')&&req.method==='DELETE'){
  const p=await requireUser(req,env,'crm');if(p.error)return p.error;const id=url.pathname.split('/').pop();await env.DB.prepare('DELETE FROM customers WHERE id=?').bind(id).run();await audit(env.DB,p.user.id,'customer_deleted',id);return json({ok:true});
 }
 if(url.pathname==='/api/treatments/public'&&req.method==='GET'){
  const rows=await env.DB.prepare('SELECT id,name,description,price,duration FROM treatments WHERE active=1 ORDER BY name').all();
  return json({treatments:rows.results},200,{'cache-control':'public, max-age=60'});
 }
 if(url.pathname==='/api/booking-availability'&&req.method==='GET'){
  const day=String(url.searchParams.get('date')||''),treatmentId=String(url.searchParams.get('treatment_id')||'');
  if(!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(day)||!treatmentId||!Number.isFinite(Date.parse(day+'T00:00:00Z'))||new Date(day+'T00:00:00Z').toISOString().slice(0,10)!==day)return json({error:'Choose a valid date and treatment.'},400);
  if(day<PUBLIC_OPENING_DATE)return json({slots:[],openingDate:PUBLIC_OPENING_DATE,message:'Appointments are available from the expected opening date of 1 March 2027.'});
  const treatment=await env.DB.prepare('SELECT duration FROM treatments WHERE id=? AND active=1').bind(treatmentId).first();
  if(!treatment)return json({error:'Treatment unavailable.'},404);
  const duration=Math.max(1,Number(treatment.duration||0));
  const rows=await env.DB.prepare("SELECT start_at,duration,status,hold_expires_at FROM bookings WHERE status='confirmed' OR (status='pending' AND hold_expires_at IS NOT NULL AND unixepoch(hold_expires_at)>unixepoch('now'))").all();
  const busy=(rows.results||[]).map(r=>({start:Date.parse(r.start_at),end:Date.parse(r.start_at)+Number(r.duration||0)*60000}));
  const slots=[],now=Date.now();
  for(let t=Date.parse(day+'T00:00:00Z')-86400000;t<=Date.parse(day+'T23:59:00Z')+86400000;t+=PUBLIC_SLOT_MINUTES*60000){
   const d=new Date(t),p=publicBookingParts(d),h=Number(p.hour),m=Number(p.minute);
   if(publicBookingDay(p)!==day||!publicSlotAllowed(d,duration,now))continue;
   if(busy.some(b=>t<b.end&&t+duration*60000>b.start))continue;
   slots.push({value:d.toISOString(),label:String(h).padStart(2,'0')+':'+String(m).padStart(2,'0')});
  }
  return json({slots,openingDate:PUBLIC_OPENING_DATE,openingHours:'Monday–Saturday, 09:00–19:00',timezone:'Europe/Nicosia'});
 }
 if(url.pathname==='/api/booking-requests'&&req.method==='POST'){
  if(!sameOrigin(req))return json({error:'Invalid origin'},403);
  let b={};try{b=await req.json()}catch{return json({error:'Invalid request'},400)}
  if(String(b.website||'').trim())return json({ok:true},202);
  const ip=req.headers.get('CF-Connecting-IP')||'unknown',ipHash=await digest(ip),now=Math.floor(Date.now()/1000);
  await env.DB.prepare('DELETE FROM public_booking_limits WHERE window_start<?').bind(now-3600).run();
  const limit=await env.DB.prepare('SELECT request_count,window_start FROM public_booking_limits WHERE ip_hash=?').bind(ipHash).first();
  if(limit&&Number(limit.request_count)>=5&&now-Number(limit.window_start)<3600)return json({error:'Too many booking requests. Please try again later or contact MaiSpa.'},429);
  if(limit)await env.DB.prepare('UPDATE public_booking_limits SET request_count=request_count+1 WHERE ip_hash=?').bind(ipHash).run();
  else await env.DB.prepare('INSERT INTO public_booking_limits(ip_hash,request_count,window_start) VALUES(?,1,?)').bind(ipHash,now).run();
  const name=String(b.name||'').trim().slice(0,100),phone=String(b.phone||'').trim().slice(0,40),email=String(b.email||'').trim().slice(0,160),notes=String(b.notes||'').trim().slice(0,1000),treatmentId=String(b.treatment_id||'');
  if(name.length<2||phone.replace(/\D/g,'').length<6||!treatmentId||!b.start_at)return json({error:'Please provide your name, a valid phone number, treatment and requested date/time.'},400);
  const start=new Date(String(b.start_at));if(!Number.isFinite(start.getTime())||start.getTime()<Date.now()+30*60000||start.getTime()>Date.now()+90*86400000)return json({error:'Please choose a time at least 30 minutes from now and within the next 90 days.'},400);
  const treatment=await env.DB.prepare('SELECT id,name,price,duration FROM treatments WHERE id=? AND active=1').bind(treatmentId).first();
  if(!treatment)return json({error:'That treatment is no longer available. Please refresh and choose another.'},400);
  if(!publicSlotAllowed(start,Math.max(1,Number(treatment.duration||0))))return json({error:'Choose an available half-hour appointment from 1 March 2027 onwards, during opening hours.'},400);
  const partySize=parsePartySize(b.party_size),preferredTherapist=parsePreferredTherapist(b.preferred_therapist);if(partySize===null)return json({error:PARTY_SIZE_ERROR},400);if(preferredTherapist===null)return json({error:"Preferred therapist must be a name of up to 80 characters."},400);
  await ensureBookingAttendance(env.DB);await ensureBookingPreferences(env.DB);
  const normalizedPhone=phone.replace(/[\s().-]/g,'');
  const smsOptIn=b.sms_opt_in===true||b.sms_opt_in==='true'?1:0,whatsappOptIn=b.whatsapp_opt_in===true||b.whatsapp_opt_in==='true'?1:0;
  let customer=await env.DB.prepare('SELECT id FROM customers WHERE phone=?').bind(normalizedPhone).first();
  if(!customer){const customerId=uuid();try{await env.DB.prepare('INSERT OR IGNORE INTO customers(id,name,phone,email,notes,sms_opt_in,whatsapp_opt_in) VALUES(?,?,?,?,?,?,?)').bind(customerId,name,normalizedPhone,email,'',smsOptIn,whatsappOptIn).run()}catch{await env.DB.prepare('INSERT OR IGNORE INTO customers(id,name,phone,email,notes) VALUES(?,?,?,?,?)').bind(customerId,name,normalizedPhone,email,'').run()}customer=await env.DB.prepare('SELECT id FROM customers WHERE phone=?').bind(normalizedPhone).first()}
  else try{await env.DB.prepare('UPDATE customers SET name=?,email=?,sms_opt_in=?,whatsapp_opt_in=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').bind(name,email,smsOptIn,whatsappOptIn,customer.id).run()}catch{await env.DB.prepare('UPDATE customers SET name=?,email=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').bind(name,email,customer.id).run()}
  const id=uuid(),localStart=start.toISOString(),duration=Math.max(1,Number(treatment.duration||0)),holdExpires=new Date(Date.now()+30*60000).toISOString();
  const [inserted]=await env.DB.batch([env.DB.prepare("INSERT INTO bookings(id,customer_id,customer_name,customer_phone,treatment_id,treatment_name,therapist,start_at,duration,price,status,notes,hold_expires_at) SELECT ?,?,?,?,?,?,'',?,?,?,'pending',?,? WHERE NOT EXISTS (SELECT 1 FROM bookings WHERE (status='confirmed' OR (status='pending' AND hold_expires_at IS NOT NULL AND unixepoch(hold_expires_at)>unixepoch('now'))) AND julianday(start_at)<julianday(?) AND julianday(start_at)+duration/1440.0>julianday(?))").bind(id,customer?.id||null,name,normalizedPhone,treatment.id,treatment.name,localStart,duration,Number(treatment.price||0),notes,holdExpires,new Date(start.getTime()+duration*60000).toISOString(),localStart),env.DB.prepare('INSERT INTO booking_attendance(booking_id,party_size) SELECT ?,? WHERE EXISTS (SELECT 1 FROM bookings WHERE id=?)').bind(id,partySize,id),env.DB.prepare("INSERT INTO booking_preferences(booking_id,preferred_therapist) SELECT ?,? WHERE EXISTS (SELECT 1 FROM bookings WHERE id=?)").bind(id,preferredTherapist,id)]);
  if(!inserted.meta?.changes)return json({error:'That appointment time has just been taken. Please choose another time.'},409);
  await notifyBooking(env,{id,customer_name:name,customer_phone:normalizedPhone,customer_email:email,treatment_name:treatment.name,start_at:localStart,party_size:partySize,preferred_therapist:preferredTherapist,sms_opt_in:smsOptIn,whatsapp_opt_in:whatsappOptIn},'requested');
  return json({ok:true,reference:id,holdExpiresAt:holdExpires,message:'Your request has been received. This time is held for 30 minutes while MaiSpa reviews your request.'},201);
 }
 if(url.pathname==='/api/treatments'&&(req.method==='GET'||req.method==='POST')){
  const p=await requireUser(req,env,req.method==='GET'?'dashboard':'treatments');if(p.error)return p.error;
  if(req.method==='GET'){const rows=await env.DB.prepare('SELECT * FROM treatments ORDER BY name').all();return json({treatments:rows.results})}
  const b=await req.json(),id=uuid();if(!String(b.name||'').trim())return json({error:'Treatment name required'},400);await env.DB.prepare('INSERT INTO treatments(id,name,description,price,duration,active) VALUES(?,?,?,?,?,?)').bind(id,String(b.name).trim(),String(b.description||''),Math.max(0,Number(b.price||0)),Math.max(0,Number(b.duration||0)),b.active===false?0:1).run();await audit(env.DB,p.user.id,'treatment_created',id);return json({id},201)
 }
 if(url.pathname.startsWith('/api/treatments/')&&req.method==='PATCH'){
  const p=await requireUser(req,env,'treatments');if(p.error)return p.error;const id=url.pathname.split('/').pop(),b=await req.json();await env.DB.prepare('UPDATE treatments SET name=?,description=?,price=?,duration=?,active=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').bind(String(b.name||''),String(b.description||''),Math.max(0,Number(b.price||0)),Math.max(0,Number(b.duration||0)),b.active===false?0:1,id).run();await audit(env.DB,p.user.id,'treatment_updated',id);return json({ok:true});
 }
 if(url.pathname.startsWith('/api/treatments/')&&req.method==='DELETE'){
  const p=await requireUser(req,env,'treatments');if(p.error)return p.error;const id=url.pathname.split('/').pop();await env.DB.prepare('UPDATE treatments SET active=0 WHERE id=?').bind(id).run();await audit(env.DB,p.user.id,'treatment_archived',id);return json({ok:true});
 }
 if(url.pathname==='/api/bookings'&&(req.method==='GET'||req.method==='POST')){
  const p=await requireUser(req,env,req.method==='GET'?'bookings':'bookings');if(p.error)return p.error;await ensureBookingAttendance(env.DB);await ensureBookingPreferences(env.DB);
  if(req.method==='GET'){await env.DB.prepare("UPDATE bookings SET status='expired',updated_at=CURRENT_TIMESTAMP WHERE status='pending' AND hold_expires_at IS NOT NULL AND unixepoch(hold_expires_at)<=unixepoch('now')").run();const from=url.searchParams.get('from')||new Date(Date.now()-86400000).toISOString(),to=url.searchParams.get('to')||new Date(Date.now()+31*86400000).toISOString();const rows=await env.DB.prepare('SELECT b.*,COALESCE(a.party_size,1) AS party_size,COALESCE(bp.preferred_therapist,\'\') AS preferred_therapist FROM bookings b LEFT JOIN booking_attendance a ON a.booking_id=b.id LEFT JOIN booking_preferences bp ON bp.booking_id=b.id WHERE b.start_at>=? AND b.start_at<=? ORDER BY b.start_at').bind(from,to).all();return json({bookings:rows.results})}
  const b=await req.json(),id=uuid(),start=new Date(String(b.start_at||'')),duration=Math.max(1,Number(b.duration||0)),status=String(b.status||'pending'),partySize=parsePartySize(b.party_size),preferredTherapist=parsePreferredTherapist(b.preferred_therapist);if(partySize===null)return json({error:PARTY_SIZE_ERROR},400);if(preferredTherapist===null)return json({error:'Preferred therapist must be a name of up to 80 characters.'},400);if(!b.customer_name||!b.customer_phone||!b.treatment_name||!Number.isFinite(start.getTime()))return json({error:'Customer, phone, treatment and valid start time required'},400);if(status==='confirmed'){const end=new Date(start.getTime()+duration*60000).toISOString();const conflict=await env.DB.prepare("SELECT id FROM bookings WHERE (status='confirmed' OR (status='pending' AND hold_expires_at IS NOT NULL AND unixepoch(hold_expires_at)>unixepoch('now'))) AND julianday(start_at)<julianday(?) AND julianday(start_at)+duration/1440.0>julianday(?) LIMIT 1").bind(end,start.toISOString()).first();if(conflict)return json({error:'This time overlaps another confirmed or temporarily held booking.'},409)}const holdExpires=status==='pending'?new Date(Date.now()+30*60000).toISOString():null;await env.DB.batch([env.DB.prepare('INSERT INTO bookings(id,customer_id,customer_name,customer_phone,treatment_id,treatment_name,therapist,start_at,duration,price,status,notes,hold_expires_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(id,b.customer_id||null,String(b.customer_name),String(b.customer_phone),b.treatment_id||null,String(b.treatment_name),String(b.therapist||''),start.toISOString(),duration,Number(b.price||0),status,String(b.notes||''),holdExpires),env.DB.prepare('INSERT INTO booking_attendance(booking_id,party_size) VALUES(?,?)').bind(id,partySize),env.DB.prepare("INSERT INTO booking_preferences(booking_id,preferred_therapist) VALUES(?,?)").bind(id,preferredTherapist)]);await audit(env.DB,p.user.id,'booking_created',id);return json({id},201)
 }
 if(url.pathname.startsWith('/api/bookings/')&&req.method==='PATCH'){
  const p=await requireUser(req,env,'bookings');if(p.error)return p.error;await ensureBookingAttendance(env.DB);await ensureBookingPreferences(env.DB);const id=url.pathname.split('/').pop(),b=await req.json();const current=await env.DB.prepare('SELECT b.*,c.email AS customer_email,COALESCE(a.party_size,1) AS party_size,COALESCE(bp.preferred_therapist,\'\') AS preferred_therapist FROM bookings b LEFT JOIN customers c ON c.id=b.customer_id LEFT JOIN booking_attendance a ON a.booking_id=b.id LEFT JOIN booking_preferences bp ON bp.booking_id=b.id WHERE b.id=?').bind(id).first();if(!current)return json({error:'Booking not found'},404);const fields={...current,...b};fields.party_size=parsePartySize(fields.party_size);fields.preferred_therapist=parsePreferredTherapist(fields.preferred_therapist);if(fields.preferred_therapist===null)return json({error:"Preferred therapist must be a name of up to 80 characters."},400);if(fields.party_size===null)return json({error:PARTY_SIZE_ERROR},400);const preferences=await customerNotificationPrefs(env,current.customer_id);
  if(fields.status==='confirmed'){const conflict=await env.DB.prepare("SELECT id FROM bookings WHERE id<>? AND (status='confirmed' OR (status='pending' AND hold_expires_at IS NOT NULL AND unixepoch(hold_expires_at)>unixepoch('now'))) AND julianday(start_at)<julianday(?) AND julianday(start_at)+duration/1440.0>julianday(?) LIMIT 1").bind(id,new Date(new Date(fields.start_at).getTime()+Number(fields.duration||0)*60000).toISOString(),fields.start_at).first();if(conflict)return json({error:'This time overlaps another confirmed or temporarily held booking.'},409)}
  await env.DB.batch([env.DB.prepare('UPDATE bookings SET customer_id=?,customer_name=?,customer_phone=?,treatment_id=?,treatment_name=?,therapist=?,start_at=?,duration=?,price=?,status=?,notes=?,hold_expires_at=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').bind(fields.customer_id||null,fields.customer_name,fields.customer_phone,fields.treatment_id||null,fields.treatment_name,fields.therapist||'',fields.start_at,Number(fields.duration||0),Number(fields.price||0),fields.status||'pending',fields.notes||'',fields.status==='pending'?(current.hold_expires_at||new Date(Date.now()+30*60000).toISOString()):null,id),env.DB.prepare('INSERT INTO booking_attendance(booking_id,party_size) VALUES(?,?) ON CONFLICT(booking_id) DO UPDATE SET party_size=excluded.party_size').bind(id,fields.party_size),env.DB.prepare("INSERT INTO booking_preferences(booking_id,preferred_therapist) VALUES(?,?) ON CONFLICT(booking_id) DO UPDATE SET preferred_therapist=excluded.preferred_therapist").bind(id,fields.preferred_therapist)]);
  let calendarSync='not_required';
  try{
   if(fields.status==='confirmed'){const eventId=await syncMaiSpaCalendar(env,{...fields,id},current.calendar_event_id||null,false);if(eventId&&!current.calendar_event_id)await env.DB.prepare('UPDATE bookings SET calendar_event_id=? WHERE id=?').bind(eventId,id).run();calendarSync='synced'}
   else if(fields.status==='cancelled'&&current.calendar_event_id){await syncMaiSpaCalendar(env,fields,current.calendar_event_id,true);await env.DB.prepare('UPDATE bookings SET calendar_event_id=NULL WHERE id=?').bind(id).run();calendarSync='removed'}
  }catch(e){console.error('MaiSpa calendar sync failed',e);calendarSync='failed'}
  await audit(env.DB,p.user.id,'booking_updated',id);if(current.status!=='confirmed'&&fields.status==='confirmed'||current.status!=='cancelled'&&fields.status==='cancelled')await notifyBooking(env,{...fields,...preferences,id},fields.status);return json({ok:true,calendarSync,calendarMessage:calendarSync==='failed'?'Booking status saved, but calendar sync failed. Check Microsoft 365 permissions.':undefined});
 }
 if(url.pathname.startsWith('/api/bookings/')&&req.method==='DELETE'){
  const p=await requireUser(req,env,'bookings');if(p.error)return p.error;await ensureBookingAttendance(env.DB);await ensureBookingPreferences(env.DB);const id=url.pathname.split('/').pop();const booking=await env.DB.prepare('SELECT b.*,c.email AS customer_email,COALESCE(a.party_size,1) AS party_size,COALESCE(bp.preferred_therapist,\'\') AS preferred_therapist FROM bookings b LEFT JOIN customers c ON c.id=b.customer_id LEFT JOIN booking_attendance a ON a.booking_id=b.id LEFT JOIN booking_preferences bp ON bp.booking_id=b.id WHERE b.id=?').bind(id).first();if(!booking)return json({error:'Booking not found'},404);await env.DB.prepare('UPDATE bookings SET status=? WHERE id=?').bind('cancelled',id).run();let calendarSync='not_required';if(booking.calendar_event_id){try{await syncMaiSpaCalendar(env,booking,booking.calendar_event_id,true);await env.DB.prepare('UPDATE bookings SET calendar_event_id=NULL WHERE id=?').bind(id).run();calendarSync='removed'}catch(e){console.error('MaiSpa calendar cancellation sync failed',e);calendarSync='failed'}}await audit(env.DB,p.user.id,'booking_cancelled',id);if(booking.status!=='cancelled')await notifyBooking(env,{...booking,...await customerNotificationPrefs(env,booking.customer_id)},'cancelled');return json({ok:true,calendarSync});
 }
 // Finance: expenses, categories and management summaries
 if(url.pathname==='/api/finance/categories'&&req.method==='GET'){
  const p=await requireUser(req,env,'finance');if(p.error)return p.error;
  const rows=await env.DB.prepare('SELECT id,name FROM expense_categories WHERE active=1 ORDER BY name').all();return json({categories:rows.results});
 }
 if(url.pathname==='/api/finance/categories'&&req.method==='POST'){
  const p=await requireUser(req,env,'finance');if(p.error)return p.error;const b=await req.json(),name=String(b.name||'').trim().slice(0,80);
  if(name.length<2)return json({error:'Category name must contain at least two characters'},400);
  const id='custom-'+uuid();try{await env.DB.prepare('INSERT INTO expense_categories(id,name,active) VALUES(?,?,1)').bind(id,name).run()}catch{return json({error:'A category with that name may already exist'},409)}
  await audit(env.DB,p.user.id,'expense_category_created',id,{name});return json({id,name},201);
 }
 if(url.pathname.startsWith('/api/finance/categories/')&&req.method==='PATCH'){
  const p=await requireUser(req,env,'finance');if(p.error)return p.error;const id=url.pathname.split('/').pop(),b=await req.json(),name=String(b.name||'').trim().slice(0,80);
  if(name.length<2)return json({error:'Category name must contain at least two characters'},400);
  try{await env.DB.prepare('UPDATE expense_categories SET name=? WHERE id=? AND active=1').bind(name,id).run()}catch{return json({error:'A category with that name may already exist'},409)}
  await env.DB.prepare('UPDATE expenses SET category_name=? WHERE category_id=?').bind(name,id).run();await audit(env.DB,p.user.id,'expense_category_renamed',id,{name});return json({ok:true});
 }
 if(url.pathname==='/api/expenses'&&(req.method==='GET'||req.method==='POST')){
  const p=await requireUser(req,env,'finance');if(p.error)return p.error;
  if(req.method==='GET'){
   const from=url.searchParams.get('from')||'0000-01-01',to=url.searchParams.get('to')||'9999-12-31',status=url.searchParams.get('status')||'';
   const rows=status?await env.DB.prepare('SELECT * FROM expenses WHERE expense_date>=? AND expense_date<=? AND status=? ORDER BY expense_date DESC,created_at DESC LIMIT 1000').bind(from,to,status).all():await env.DB.prepare('SELECT * FROM expenses WHERE expense_date>=? AND expense_date<=? ORDER BY expense_date DESC,created_at DESC LIMIT 1000').bind(from,to).all();
   return json({expenses:rows.results});
  }
  const b=await req.json(),amount=Number(b.amount),category=await env.DB.prepare('SELECT id,name FROM expense_categories WHERE id=? AND active=1').bind(String(b.category_id||'')).first();
  const expenseDate=String(b.expense_date||'').trim();const validDate=/^\d{4}-\d{2}-\d{2}$/.test(expenseDate)&&!Number.isNaN(Date.parse(expenseDate+'T00:00:00Z'));if(!category)return json({error:'The selected category could not be found. Please refresh the page and select the category again.'},400);if(!String(b.description||'').trim())return json({error:'Please enter an expense description.'},400);if(!Number.isFinite(amount)||amount<=0)return json({error:'Enter an amount greater than zero.'},400);if(!validDate)return json({error:'The expense date was not received in YYYY-MM-DD format. Please select the date again.'},400);
  const status=['paid','unpaid','part-paid'].includes(b.status)?b.status:'paid',method=['cash','card','bank-transfer','direct-debit','other'].includes(b.payment_method)?b.payment_method:'';
  const id=uuid();await env.DB.prepare('INSERT INTO expenses(id,category_id,category_name,supplier,description,amount,expense_date,due_date,paid_date,payment_method,status,recurring,reference,notes,created_by) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(id,category.id,category.name,String(b.supplier||'').slice(0,160),String(b.description).trim().slice(0,240),amount,String(b.expense_date),String(b.due_date||''),status==='paid'?String(b.paid_date||b.expense_date):'',method,status,['none','weekly','monthly','quarterly','annually'].includes(b.recurring)?b.recurring:'none',String(b.reference||'').slice(0,100),String(b.notes||'').slice(0,1500),p.user.id).run();
  await audit(env.DB,p.user.id,'expense_created',id,{category:category.name,amount,status});return json({id},201);
 }
 if(url.pathname.startsWith('/api/expenses/')&&(req.method==='PATCH'||req.method==='DELETE')){
  const p=await requireUser(req,env,'finance');if(p.error)return p.error;const id=url.pathname.split('/').pop(),current=await env.DB.prepare('SELECT * FROM expenses WHERE id=?').bind(id).first();if(!current)return json({error:'Expense not found'},404);
  if(req.method==='DELETE'){await env.DB.prepare('DELETE FROM expenses WHERE id=?').bind(id).run();await audit(env.DB,p.user.id,'expense_deleted',id);return json({ok:true})}
  const b=await req.json(),fields={...current,...b},amount=Number(fields.amount),category=await env.DB.prepare('SELECT id,name FROM expense_categories WHERE id=? AND active=1').bind(String(fields.category_id)).first();
  if(!category||!Number.isFinite(amount)||amount<=0||!String(fields.description||'').trim())return json({error:'Invalid expense details'},400);
  const status=['paid','unpaid','part-paid'].includes(fields.status)?fields.status:'unpaid';
  await env.DB.prepare('UPDATE expenses SET category_id=?,category_name=?,supplier=?,description=?,amount=?,expense_date=?,due_date=?,paid_date=?,payment_method=?,status=?,recurring=?,reference=?,notes=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').bind(category.id,category.name,String(fields.supplier||''),String(fields.description),amount,String(fields.expense_date),String(fields.due_date||''),status==='paid'?String(fields.paid_date||fields.expense_date):'',String(fields.payment_method||''),status,String(fields.recurring||'none'),String(fields.reference||''),String(fields.notes||''),id).run();
  await audit(env.DB,p.user.id,'expense_updated',id,{amount,status});return json({ok:true});
 }
 if(url.pathname==='/api/rota'||url.pathname.startsWith('/api/rota/')){
  const p=await requireUser(req,env,'staff');if(p.error)return p.error;const result=await staffRota(env.DB,req,url);if(req.method!=='GET'&&result.status<300)await audit(env.DB,p.user.id,'rota_'+req.method.toLowerCase(),result.data.id||url.pathname.split('/').pop());return json(result.data,result.status);
 }
 if(url.pathname==='/api/finance/report'&&req.method==='GET'){
  const p=await requireUser(req,env,'finance');if(p.error)return p.error;
  const result=await buildFinanceReport(env.DB,url.searchParams);return json(result.data,result.status);
 }
 if(url.pathname==='/api/finance/summary'&&req.method==='GET'){
  const p=await requireUser(req,env,'finance');if(p.error)return p.error;
  const from=url.searchParams.get('from')||new Date().toISOString().slice(0,7)+'-01',to=url.searchParams.get('to')||new Date().toISOString().slice(0,10);
  const income=await env.DB.prepare("SELECT COALESCE(SUM(total),0) total,COUNT(*) count FROM transactions WHERE substr(created_at,1,10)>=? AND substr(created_at,1,10)<=? AND status='recorded'").bind(from,to).first();
  const expense=await env.DB.prepare("SELECT COALESCE(SUM(CASE WHEN status='paid' THEN amount ELSE 0 END),0) paid,COALESCE(SUM(CASE WHEN status!='paid' THEN amount ELSE 0 END),0) outstanding,COALESCE(SUM(amount),0) total,COUNT(*) count FROM expenses WHERE expense_date>=? AND expense_date<=?").bind(from,to).first();
  const categories=await env.DB.prepare("SELECT category_name,SUM(amount) amount,SUM(CASE WHEN status='paid' THEN amount ELSE 0 END) paid FROM expenses WHERE expense_date>=? AND expense_date<=? GROUP BY category_name ORDER BY amount DESC").bind(from,to).all();
  const methods=await env.DB.prepare("SELECT method,SUM(total) amount,COUNT(*) count FROM transactions WHERE substr(created_at,1,10)>=? AND substr(created_at,1,10)<=? AND status='recorded' GROUP BY method ORDER BY amount DESC").bind(from,to).all();
  const due=await env.DB.prepare("SELECT COUNT(*) count,COALESCE(SUM(amount),0) amount FROM expenses WHERE status!='paid' AND due_date!='' AND due_date<?").bind(new Date().toISOString().slice(0,10)).first();
  return json({from,to,income:income?.total||0,transactionCount:income?.count||0,paidExpenses:expense?.paid||0,outstandingExpenses:expense?.outstanding||0,totalExpenses:expense?.total||0,expenseCount:expense?.count||0,netRecorded:(Number(income?.total||0)-Number(expense?.paid||0)),categories:categories.results,paymentMethods:methods.results,overdue:due});
 }
 if(url.pathname==='/api/transactions'&&(req.method==='GET'||req.method==='POST')){
  const p=await requireUser(req,env,'checkout');if(p.error)return p.error;
  if(req.method==='GET'){const rows=await env.DB.prepare('SELECT * FROM transactions ORDER BY created_at DESC LIMIT 300').all();return json({transactions:rows.results.map(x=>({...x,items:JSON.parse(x.items_json||'[]')}))})}
  const b=await req.json(),id=uuid(),items=Array.isArray(b.items)?b.items:[],subtotal=items.reduce((sum,x)=>sum+Math.max(0,Number(x.price||0)),0),discount=Math.min(subtotal,Math.max(0,Number(b.discount||0))),tip=Math.max(0,Number(b.tip||0)),total=subtotal-discount+tip;const method=String(b.method||'cash').toLowerCase();if(!['cash','card','voucher','other'].includes(method))return json({error:'Invalid payment method'},400);if(method==='card'&&!b.terminal_confirmed)return json({error:'Card payment must be confirmed at terminal before recording'},400);await env.DB.prepare('INSERT INTO transactions(id,customer_id,customer_name,items_json,subtotal,discount,tip,total,method,status,terminal_reference) VALUES(?,?,?,?,?,?,?,?,?,?,?)').bind(id,b.customer_id||null,String(b.customer_name||'Walk-in'),JSON.stringify(items),subtotal,discount,tip,total,method,'recorded',String(b.terminal_reference||'')).run();if(b.customer_id){for(const x of items){await env.DB.prepare('INSERT INTO treatment_history(id,customer_id,treatment_name,therapist,date,duration,price,notes) VALUES(?,?,?,?,?,?,?,?)').bind(uuid(),b.customer_id,String(x.name),String(b.therapist||''),new Date().toISOString().slice(0,10),Number(x.duration||0),Number(x.price||0),'Transaction '+id).run()}}await audit(env.DB,p.user.id,'transaction_recorded',id,{method,total});return json({id,total},201)
 }
 if(url.pathname.startsWith('/api/customers/')&&url.pathname.endsWith('/history')&&(req.method==='GET'||req.method==='POST')){
  const p=await requireUser(req,env,req.method==='GET'?'crm_read':'crm');if(p.error)return p.error;const id=url.pathname.split('/')[3];
  if(req.method==='GET'){const rows=await env.DB.prepare('SELECT * FROM treatment_history WHERE customer_id=? ORDER BY date DESC').bind(id).all();return json({history:rows.results})}
  const b=await req.json();if(!b.treatment_name||!b.date)return json({error:'Treatment and date required'},400);const hid=uuid();
  await env.DB.prepare('INSERT INTO treatment_history(id,customer_id,treatment_name,therapist,date,duration,price,notes) VALUES(?,?,?,?,?,?,?,?)').bind(hid,id,String(b.treatment_name),String(b.therapist||''),String(b.date),Number(b.duration||0),Math.max(0,Number(b.price||0)),String(b.notes||'')).run();
  await audit(env.DB,p.user.id,'treatment_history_created',hid,{customer_id:id});return json({id:hid},201);
 }
 return json({error:'Not found'},404);
}
export default {async fetch(req,env){
 const url=new URL(req.url);
 if(url.pathname.startsWith('/api/')){try{return await api(req,env,url)}catch(error){console.error('API route exception',url.pathname,error);return json({error:'Worker API internal error',route:url.pathname,detail:String(error?.message||error).slice(0,240)},500)}}
 const response=await env.ASSETS.fetch(req);
 if(req.method!=='GET'||!response.headers.get('content-type')?.includes('text/html'))return response;
 const pageMap={'/':'home','/index.html':'home','/story.html':'story','/treatments.html':'treatments','/prices.html':'prices','/vouchers.html':'vouchers','/gallery.html':'gallery','/contact.html':'contact','/booking.html':'booking'};
 const key=pageMap[url.pathname]||pageMap[url.pathname+'.html']||'';
 // Server-side aggregate analytics: record every successful public HTML page view without cookies or a browser consent banner.
 // Raw IP addresses are never stored; the visitor identifier is a SHA-256 hash used for approximate unique-visitor counts.
 try{
  const ip=req.headers.get('CF-Connecting-IP')||'unknown';
  const ua=req.headers.get('User-Agent')||'';
  const visitorHash=await digest(ip+'|'+ua);
  const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Nicosia',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const page=url.pathname.slice(0,160).replace(/[^a-zA-Z0-9/._?&=-]/g,'');
  const ref=req.headers.get('Referer')||'';
  let source='direct';
  if(ref){try{const host=new URL(ref).hostname.toLowerCase();if(/google|bing|yahoo|duckduckgo/.test(host))source='search';else if(/facebook|instagram|tiktok|youtube|whatsapp/.test(host))source='social';else source='referral'}catch{}}
  const device=/tablet|ipad/i.test(ua)?'tablet':/mobile|android|iphone/i.test(ua)?'mobile':'desktop';
  await env.DB.prepare('INSERT INTO analytics_daily(day,page,source,device,views) VALUES(?,?,?,?,1) ON CONFLICT(day,page,source,device) DO UPDATE SET views=views+1').bind(day,page,source,device).run();
  await env.DB.prepare('INSERT OR IGNORE INTO analytics_visitors(day,visitor_hash) VALUES(?,?)').bind(day,visitorHash).run();
  // Geographic analytics excludes admin/login pages and unsuccessful responses.
  if(key&&response.ok){try{await recordGeoVisit(env.DB,req,day,visitorHash)}catch(error){console.error('Location analytics recording failed',error)}}
 }catch(error){console.error('Analytics recording failed',error)}
 let seo={};if(key){try{const row=await env.DB.prepare('SELECT * FROM seo_settings WHERE page_key=?').bind(key).first();if(row)seo=row}catch{}}
 return new HTMLRewriter()
 .on('head', {element(e){if(seo.title)e.append('<title>'+escapeHtml(seo.title)+'</title>',{html:true});if(seo.description)e.append('<meta name="description" content="'+escapeHtml(seo.description)+'">',{html:true});if(seo.canonical)e.append('<link rel="canonical" href="'+escapeHtml(seo.canonical)+'">',{html:true});if(seo.og_title)e.append('<meta property="og:title" content="'+escapeHtml(seo.og_title)+'">',{html:true});if(seo.og_description)e.append('<meta property="og:description" content="'+escapeHtml(seo.og_description)+'">',{html:true});if(seo.og_image)e.append('<meta property="og:image" content="'+escapeHtml(seo.og_image)+'">',{html:true});}})
 .on('body',{element(e){e.append('<script src="/public-content.js?v=20261221-1" defer></script>',{html:true})}})
 .transform(response);
}};
function escapeHtml(v){return String(v||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}


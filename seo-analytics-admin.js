(()=>{const $=s=>document.querySelector(s),csrf=()=>sessionStorage.getItem('mai-csrf')||'',pageNames={home:'Home',story:'Our Story',treatments:'Treatments',prices:'Prices',vouchers:'Gift Vouchers',gallery:'Gallery',contact:'Contact',booking:'Booking'},defaults={home:{title:'MaiSpa | Thai Massage & Therapy',description:'Traditional Thai massage and therapy at MaiSpa. Discover authentic Thai wellness, relaxation and personalised treatments.',canonical:'https://maispa.eu/',og_title:'MaiSpa | Thai Wellness',og_description:'Traditional Thai massage. Modern relaxation.',og_image:''},story:{title:'Our Story | MaiSpa Thai Massage',description:'Discover the story and philosophy behind MaiSpa, bringing authentic Thai massage traditions into a tranquil modern setting.',canonical:'https://maispa.eu/story.html'},treatments:{title:'Thai Massage Treatments | MaiSpa',description:'Explore MaiSpa massage and wellness treatments, including traditional Thai massage, Thai oil massage and aromatherapy.',canonical:'https://maispa.eu/treatments.html'},prices:{title:'Massage Prices | MaiSpa Cyprus',description:'View MaiSpa treatment prices, durations and massage services. Find the right Thai wellness experience for you.',canonical:'https://maispa.eu/prices.html'},vouchers:{title:'MaiSpa Gift Vouchers',description:'Give the gift of relaxation with MaiSpa gift vouchers. Available in a set value and suitable for multiple vouchers.',canonical:'https://maispa.eu/vouchers.html'},gallery:{title:'MaiSpa Gallery | Thai Spa',description:'Explore MaiSpa spa spaces, atmosphere, massage treatments and wellness gallery.',canonical:'https://maispa.eu/gallery.html'},contact:{title:'Contact MaiSpa | Appointments',description:'Contact MaiSpa for massage treatment information, opening hours and appointment enquiries.',canonical:'https://maispa.eu/contact.html'},booking:{title:'Book a MaiSpa Treatment',description:'Request your MaiSpa massage and wellness appointment. Contact the team to arrange your treatment.',canonical:'https://maispa.eu/booking.html'}};let settings={};async function req(url,opt={}){const r=await fetch(url,{credentials:'same-origin',...opt,headers:{...(opt.headers||{}),...(opt.method&&opt.method!=='GET'?{'X-CSRF-Token':csrf()}: {})}});if(!r.ok){let d={};try{d=await r.json()}catch{}throw Error(d.error||'Request failed ('+r.status+')')}return r.json()}function page(){return $('#seo-page-select').value}function loadFields(){const s={...defaults[page()],...(settings[page()]||{})},f=$('#seo-form');for(const k of ['title','description','canonical','og_title','og_description','og_image'])f.elements[k].value=s[k]||'';preview();}function preview(){const f=$('#seo-form'),t=f.elements.title.value.trim(),d=f.elements.description.value.trim(),c=f.elements.canonical.value.trim();$('#seo-preview-title').textContent=t||'Page title';$('#seo-preview-url').textContent=c||'maispa.eu';$('#seo-preview-description').textContent=d||'Your description preview appears here.';const checks=[t.length>=30&&t.length<=60,d.length>=120&&d.length<=160,!!c,!!f.elements.og_title.value.trim(),!!f.elements.og_description.value.trim(),!!f.elements.og_image.value.trim()];const score=Math.round(checks.filter(Boolean).length/checks.length*100);$('#seo-score').textContent='SEO checklist: '+score+'% ('+checks.filter(Boolean).length+'/'+checks.length+')';$('#seo-score').className='seo-score '+(score>=80?'good':score>=50?'mid':'low')}async function initSEO(){try{const d=await req('/api/seo');settings={};d.settings.forEach(s=>settings[s.page_key]=s);loadFields()}catch(e){$('#seo-score').textContent=e.message;}}$('#seo-page-select').addEventListener('change',loadFields);$('#seo-form').addEventListener('input',preview);$('#seo-form').onsubmit=async e=>{e.preventDefault();const f=e.target,s={page_key:page(),title:f.elements.title.value.trim(),description:f.elements.description.value.trim(),canonical:f.elements.canonical.value.trim(),og_title:f.elements.og_title.value.trim(),og_description:f.elements.og_description.value.trim(),og_image:f.elements.og_image.value.trim()};try{await req('/api/seo',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({settings:[s]})});settings[s.page_key]=s;const t=$('#toast');t.textContent='SEO settings saved to server';t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2200)}catch(e){alert('Could not save SEO settings: '+e.message)}};
function renderBars(el,rows,labelKey,valueKey){if(!rows.length){el.innerHTML='<p class="hint">No data recorded yet.</p>';return}const max=Math.max(...rows.map(r=>Number(r[valueKey])||0),1);el.innerHTML=rows.map(r=>'<div class="analytics-bar-row"><span>'+escapeHtml(r[labelKey])+'</span><div class="analytics-bar-track"><i style="width:'+Math.max(1,(Number(r[valueKey])/max)*100)+'%"></i></div><b>'+Number(r[valueKey]).toLocaleString()+'</b></div>').join('')}function escapeHtml(v){return String(v||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}async function runAnalyticsDiagnostic(){const out=$('#analytics-diagnostic-result'),btn=$('#analytics-diagnostic-button');if(!out)return;out.textContent='Checking analytics database…';if(btn)btn.disabled=true;try{const d=await req('/api/analytics/diagnostic');out.textContent=JSON.stringify(d,null,2)}catch(e){out.textContent='Diagnostic failed: '+e.message}finally{if(btn)btn.disabled=false}}
function countryName(code){if(!code)return 'Unknown country';try{return new Intl.DisplayNames(['en'],{type:'region'}).of(code)||code}catch{return code}}
function renderLocationTable(el,rows,city){if(!el)return;if(!rows.length){el.innerHTML='<p class="hint">No location data recorded for this period yet.</p>';return}
 const n=v=>(Number(v)||0).toLocaleString();
 const header=city?'City / country':'Country';
 el.innerHTML='<table class="analytics-location-table"><thead><tr><th scope="col">'+header+'</th><th scope="col">Visitors</th><th scope="col">Views</th></tr></thead><tbody>'+rows.map(r=>{
  const country=countryName(r.country);
  const label=city?escapeHtml(r.city||'Unknown city')+'<small>'+escapeHtml(country)+'</small>':escapeHtml(country);
  return '<tr><td>'+label+'</td><td>'+n(r.visitors)+'</td><td>'+n(r.views)+'</td></tr>';
 }).join('')+'</tbody></table>';
}
function renderLocations(locations){
 const countries=$('#analytics-countries'),cities=$('#analytics-cities'),note=$('#analytics-location-note');
 if(!countries||!cities||!note)return;
 if(!locations?.available){
  countries.textContent='Location analytics is not available yet.';
  cities.textContent='Location analytics is not available yet.';
 }else{
  renderLocationTable(countries,Array.isArray(locations.countries)?locations.countries:[],false);
  renderLocationTable(cities,Array.isArray(locations.cities)?locations.cities:[],true);
 }
 let start='Location records begin with new public website visits.';
 if(locations?.firstDay){const d=new Date(locations.firstDay+'T00:00:00Z');if(!Number.isNaN(d.getTime()))start='Location records started '+new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(d)+'.';}
 note.textContent=start+' Earlier traffic has no location records. Locations are approximate (VPNs and mobile networks may affect accuracy). Visitors are counted once per day in the first observed location; repeat days count again. Admin and login pages are excluded. Up to 500 cities are displayed.';
}
const analyticsPeriod=$('#analytics-period'),singleDate=$('#analytics-single-date'),startDate=$('#analytics-start'),endDate=$('#analytics-end'),analyticsStatus=$('#analytics-range-status'),backRange=$('#analytics-back-range');
const dateFormat=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const shortDateFormat=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',timeZone:'UTC'});
const monthFormat=new Intl.DateTimeFormat('en-GB',{month:'short',year:'2-digit',timeZone:'UTC'});
const isoDate=value=>new Date(value+'T00:00:00Z');
function cyprusToday(){const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Nicosia',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const p=kind=>parts.find(x=>x.type===kind).value;return p('year')+'-'+p('month')+'-'+p('day')}
function shiftDay(day,amount){return new Date(isoDate(day).getTime()+amount*86400000).toISOString().slice(0,10)}
function displayDate(day){return dateFormat.format(isoDate(day))}
function dateRangeLabel(start,end){return start===end?displayDate(start):displayDate(start)+' – '+displayDate(end)}
let lastAnalytics=null,previousPeriod=null,requestGeneration=0;
function status(message='',error=false){analyticsStatus.textContent=message;analyticsStatus.dataset.error=String(error)}
function filterState(){return {period:analyticsPeriod.value,single:singleDate.value,start:startDate.value,end:endDate.value}}
function showDateControls(){
 const v=analyticsPeriod.value,today=cyprusToday();
 singleDate.max=startDate.max=endDate.max=today;
 $('#analytics-single-controls').hidden=v!=='single';
 $('#analytics-custom-controls').hidden=v!=='custom';
 $('#analytics-next-day').disabled=!singleDate.value||singleDate.value>=today;
 backRange.hidden=!previousPeriod;
}
function applyState(state){
 analyticsPeriod.value=state.period;singleDate.value=state.single||cyprusToday();startDate.value=state.start||cyprusToday();endDate.value=state.end||cyprusToday();showDateControls();
}
function requestParams(){
 const v=analyticsPeriod.value,today=cyprusToday();
 if(v==='single'||v==='custom'){
  const start=v==='single'?singleDate.value:startDate.value,end=v==='single'?singleDate.value:endDate.value;
  if(!start||!end)throw Error('Select the date or both range dates.');
  if(start>end)throw Error('Start date must be on or before end date.');
  if(end>today)throw Error('End date cannot be in the future.');
  if((isoDate(end)-isoDate(start))/86400000+1>366)throw Error('Choose a period of no more than 366 days.');
  return new URLSearchParams({start,end,bucket:'day'});
 }
 const presets={day7:{days:7,bucket:'day'},day30:{days:30,bucket:'day'},week12:{days:84,bucket:'week'},month12:{days:365,bucket:'month'}};
 return new URLSearchParams(presets[v]||presets.day30);
}
function clearAnalytics(){
 $('#analytics-views').textContent='—';$('#analytics-visitors').textContent='—';$('#analytics-top-page').textContent='—';$('#analytics-top-count').textContent='';$('#analytics-top-source').textContent='—';
 for(const key of ['pages','sources','devices','countries','cities'])$('#analytics-'+key).textContent='—';
 $('#analytics-chart').innerHTML='';$('#analytics-range-label').textContent='Selected period';
}
function renderChart(d){
 const daily=d.daily||[],max=Math.max(...daily.map(x=>Number(x.views)||0),1),mode=d.bucket||'day';
 $('#analytics-chart-title').textContent=(mode==='week'?'Weekly':mode==='month'?'Monthly':'Daily')+' page views';
 $('#analytics-chart-hint').textContent=mode==='day'?'Select a bar to see traffic for that day.':'Select a bar to see daily traffic within that period.';
 const container=$('#analytics-chart');container.replaceChildren();
 if(!daily.length){container.innerHTML='<p class="hint">No page views recorded for this period yet.</p>';return}
 for(const x of daily){
  const views=Number(x.views)||0,btn=document.createElement('button'),dateLabel=mode==='month'?monthFormat.format(isoDate(x.day)):shortDateFormat.format(isoDate(x.start));
  btn.type='button';btn.className='analytics-day';btn.dataset.start=x.start;btn.dataset.end=x.end;btn.dataset.zero=String(views===0);
  const readable=dateRangeLabel(x.start,x.end)+': '+views.toLocaleString()+' page views';
  btn.title=readable;btn.setAttribute('aria-label',readable+'. View traffic.');
  const track=document.createElement('span');track.className='analytics-day-track';
  const bar=document.createElement('i');bar.style.setProperty('--bar-height',Math.max(0,views/max*100)+'%');track.append(bar);
  const count=document.createElement('span');count.className='analytics-day-count';count.textContent=views.toLocaleString();
  const label=document.createElement('small');label.textContent=dateLabel;
  btn.append(track,count,label);container.append(btn);
 }
 container.scrollLeft=container.scrollWidth;
}
async function loadAnalytics(){
 let params;const id=++requestGeneration;
 try{params=requestParams()}catch(e){$('#analytics').setAttribute('aria-busy','false');status(e.message,true);return}
 status('Loading selected traffic…');$('#analytics').setAttribute('aria-busy','true');clearAnalytics();
 try{
  const d=await req('/api/analytics/summary?'+params.toString());if(id!==requestGeneration)return;
  if(!d.start||!d.end||!d.daily?.every(x=>x.start&&x.end))throw Error('The date-range reporting update is still deploying. Please refresh shortly.');
  lastAnalytics=d;$('#analytics-range-label').textContent=dateRangeLabel(d.start,d.end);
  $('#analytics-views').textContent=Number(d.totalViews||0).toLocaleString();$('#analytics-visitors').textContent=Number(d.uniqueVisitors||0).toLocaleString();
  const top=d.pages[0];$('#analytics-top-page').textContent=top?top.page:'—';$('#analytics-top-count').textContent=top?Number(top.views).toLocaleString()+' views':'';
  $('#analytics-top-source').textContent=d.sources[0]?.source||'—';
  renderChart(d);renderBars($('#analytics-pages'),d.pages,'page','views');renderBars($('#analytics-sources'),d.sources,'source','views');renderBars($('#analytics-devices'),d.devices,'device','views');renderLocations(d.locations);
  status(Number(d.totalViews)===0?'No traffic recorded for these dates.':'');showDateControls();
 }catch(e){if(id!==requestGeneration)return;status(e.message,true);$('#analytics-chart').innerHTML='<p class="hint">'+escapeHtml(e.message)+'</p>';renderLocations(null)}
 finally{if(id===requestGeneration)$('#analytics').setAttribute('aria-busy','false')}
}
analyticsPeriod.addEventListener('change',()=>{
 previousPeriod=null;const today=cyprusToday();
 if(analyticsPeriod.value==='single'){singleDate.value=today;showDateControls();loadAnalytics()}
 else if(analyticsPeriod.value==='custom'){
  ++requestGeneration;$('#analytics').setAttribute('aria-busy','false');
  startDate.value=lastAnalytics?.start||shiftDay(today,-29);endDate.value=lastAnalytics?.end||today;
  showDateControls();status('Choose your start and end dates, then select Apply range.');
 }else{showDateControls();loadAnalytics()}
});
singleDate.addEventListener('change',()=>{showDateControls();loadAnalytics()});
$('#analytics-prev-day').addEventListener('click',()=>{singleDate.value=shiftDay(singleDate.value||cyprusToday(),-1);showDateControls();loadAnalytics()});
$('#analytics-next-day').addEventListener('click',()=>{const next=shiftDay(singleDate.value||cyprusToday(),1);if(next<=cyprusToday()){singleDate.value=next;showDateControls();loadAnalytics()}});
$('#analytics-apply-range').addEventListener('click',loadAnalytics);
$('#analytics-chart').addEventListener('click',event=>{
 const btn=event.target.closest('button.analytics-day');if(!btn)return;
 const start=btn.dataset.start,end=btn.dataset.end;
 if(analyticsPeriod.value==='single'&&start===singleDate.value&&end===start)return;
 if(!previousPeriod)previousPeriod=filterState();
 if(start===end){analyticsPeriod.value='single';singleDate.value=start}
 else{analyticsPeriod.value='custom';startDate.value=start;endDate.value=end}
 showDateControls();loadAnalytics();
});
backRange.addEventListener('click',()=>{if(!previousPeriod)return;const state=previousPeriod;previousPeriod=null;applyState(state);loadAnalytics()});
const initialToday=cyprusToday();singleDate.value=initialToday;startDate.value=shiftDay(initialToday,-29);endDate.value=initialToday;showDateControls();
const diagnosticButton=$('#analytics-diagnostic-button');if(diagnosticButton)diagnosticButton.addEventListener('click',runAnalyticsDiagnostic);document.addEventListener('maispa-auth-ready',()=>{initSEO();loadAnalytics()});document.querySelectorAll('.nav-item[data-panel="seo"],.nav-item[data-panel="analytics"]').forEach(b=>b.addEventListener('click',()=>b.dataset.panel==='seo'?initSEO():loadAnalytics()));})();
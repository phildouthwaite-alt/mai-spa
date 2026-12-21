(()=>{
 const $=s=>document.querySelector(s),panel=$('#rota');if(!panel)return;
 const form=$('#rota-form'),week=$('#rota-week'),grid=$('#rota-grid'),status=$('#rota-status'),cancel=$('#rota-cancel');
 const make=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=String(text);if(cls)e.className=cls;return e};
 const iso=d=>d.toISOString().slice(0,10),today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Nicosia',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),shiftDay=(s,delta)=>{const d=new Date(s+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+delta);return iso(d)},monday=s=>{const d=new Date(s+'T00:00:00Z');return shiftDay(s,-((d.getUTCDay()+6)%7))};
 const dateTitle=s=>new Date(s+'T00:00:00Z').toLocaleDateString('en-GB',{timeZone:'UTC',weekday:'short',day:'numeric',month:'short'});
 let shifts=[],editing=null,sequence=0;
 async function api(path,method='GET',body){const r=await fetch(path,{method,credentials:'same-origin',headers:{'Content-Type':'application/json','X-CSRF-Token':sessionStorage.getItem('mai-csrf')||''},...(body?{body:JSON.stringify(body)}:{})});const d=await r.json();if(!r.ok)throw Error(d.error||'Rota request failed');return d}
 function reset(){editing=null;form.reset();form.elements.shift_date.value=week.value;form.elements.start_time.value='09:00';form.elements.end_time.value='19:00';form.querySelector('[type=submit]').textContent='Add shift';cancel.hidden=true}
 function render(){
  grid.replaceChildren();
  for(let i=0;i<7;i++){const day=shiftDay(week.value,i),col=make('section',undefined,'rota-day');col.append(make('h3',dateTitle(day)));const rows=shifts.filter(s=>s.shift_date===day);
   if(!rows.length)col.append(make('p','No shifts','hint'));
   for(const s of rows){const card=make('article',undefined,'rota-shift');card.append(make('strong',s.staff_name),make('p',s.start_time+' – '+s.end_time));if(s.notes)card.append(make('small',s.notes));const actions=make('div',undefined,'rota-shift-actions'),edit=make('button','Edit'),remove=make('button','Remove');edit.type=remove.type='button';edit.addEventListener('click',()=>{editing=s.id;for(const field of ['staff_name','shift_date','start_time','end_time','notes'])form.elements[field].value=s[field]||'';form.querySelector('[type=submit]').textContent='Save shift';cancel.hidden=false;form.scrollIntoView({behavior:'smooth',block:'center'});form.elements.staff_name.focus()});remove.addEventListener('click',async()=>{if(!confirm('Remove this shift from the rota?'))return;try{await api('/api/rota/'+encodeURIComponent(s.id),'DELETE');await load();status.textContent='Shift removed.'}catch(e){status.textContent=e.message}});actions.append(edit,remove);card.append(actions);col.append(card)}
   grid.append(col);
  }
 }
 async function load(){const current=++sequence;if(!week.value)return;week.value=monday(week.value);status.textContent='Loading rota…';try{const d=await api('/api/rota?'+new URLSearchParams({from:week.value,to:shiftDay(week.value,6)}));if(current!==sequence)return;shifts=d.shifts||[];render();status.textContent=shifts.length+' shifts · Cyprus local time';$('#rota-staff-names').replaceChildren(...[...new Set(shifts.map(s=>s.staff_name))].map(v=>{const o=make('option');o.value=v;return o}))}catch(e){if(current===sequence){grid.replaceChildren();status.textContent=e.message}}}
 week.value=monday(today());reset();
 $('#rota-prev').onclick=()=>{week.value=shiftDay(week.value,-7);reset();load()};$('#rota-next').onclick=()=>{week.value=shiftDay(week.value,7);reset();load()};$('#rota-current').onclick=()=>{week.value=monday(today());reset();load()};week.onchange=()=>{if(!week.value)return;week.value=monday(week.value);reset();load()};
 cancel.onclick=reset;
 form.addEventListener('submit',async e=>{e.preventDefault();const data=Object.fromEntries(new FormData(form));try{await api(editing?'/api/rota/'+encodeURIComponent(editing):'/api/rota',editing?'PATCH':'POST',data);week.value=monday(data.shift_date);reset();await load();status.textContent='Shift saved.'}catch(e){status.textContent=e.message}});
 document.querySelector('[data-panel="rota"]')?.addEventListener('click',load);document.addEventListener('maispa-auth-ready',()=>{if(panel.classList.contains('active'))load()});
 if(panel.classList.contains('active'))load();
})();

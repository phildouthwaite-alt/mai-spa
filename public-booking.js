(()=>{
 const form=document.getElementById('public-booking-form');if(!form)return;
 const select=form.elements.treatment_id,dateInput=document.getElementById('public-date'),timeSelect=form.elements.start_at,status=document.getElementById('public-booking-status'),submit=form.querySelector('button[type="submit"]');
 const requestedTreatment=new URLSearchParams(window.location.search).get('treatment_id'),openingDate='2027-03-01';
 const dayFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Nicosia',year:'numeric',month:'2-digit',day:'2-digit'});
 const day=d=>{const p=Object.fromEntries(dayFormat.formatToParts(d).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day};
 function setDateBounds(){const today=day(new Date());dateInput.min=today>openingDate?today:openingDate;dateInput.max=day(new Date(Date.now()+90*86400000));dateInput.value=dateInput.min}
 setDateBounds();
 const setStatus=(message,error=false)=>{status.textContent=message;status.dataset.state=error?'error':'success'};
 function clearTimes(message){timeSelect.innerHTML='';const o=document.createElement('option');o.value='';o.textContent=message;timeSelect.append(o);timeSelect.disabled=true}
 let sequence=0;
 async function availability(){
   const current=++sequence;clearTimes('Checking available times…');
   if(!select.value||!dateInput.value){clearTimes('Choose a treatment and date first');return}
   if(dateInput.value<dateInput.min||dateInput.value>dateInput.max){clearTimes('Choose a date within the booking window');return}
   try{const r=await fetch('/api/booking-availability?date='+encodeURIComponent(dateInput.value)+'&treatment_id='+encodeURIComponent(select.value),{cache:'no-store'});const data=await r.json();if(current!==sequence)return;if(!r.ok)throw new Error(data.error||'Unable to check availability');
     if(!data.slots?.length){clearTimes(data.message||'No available times on this date');return}
     clearTimes('Select an available time');for(const slot of data.slots){const o=document.createElement('option');o.value=slot.value;o.textContent=slot.label;timeSelect.append(o)}timeSelect.disabled=false;
   }catch(e){if(current!==sequence)return;clearTimes('Availability unavailable');setStatus(e.message,true)}
 }
 async function load(){
   try{const r=await fetch('/api/treatments/public');if(!r.ok)throw new Error('Unable to load treatments');const data=await r.json();select.innerHTML='<option value="">Select a treatment</option>';
     const order=['traditional thai massage','relaxation massage','deep tissue / sports','hot stones','foot massage'];const rank=t=>{let i=order.indexOf(String(t.name).toLowerCase());return i<0?order.length:i};
     for(const t of (data.treatments||[]).slice().sort((a,b)=>rank(a)-rank(b)||String(a.name).localeCompare(String(b.name))||Number(a.duration)-Number(b.duration))){const o=document.createElement('option');o.value=t.id;o.textContent=t.name+' · '+t.duration+' mins · €'+Number(t.price).toFixed(2);select.append(o)}
     if(!data.treatments?.length){select.innerHTML='<option value="">Please contact us to book</option>';submit.disabled=true;setStatus('Treatments are not available online yet. Please contact MaiSpa.',true)}
     else if(requestedTreatment){if(Array.from(select.options).some(option=>option.value===requestedTreatment)){select.value=requestedTreatment;await availability()}else{setStatus('This treatment option is no longer available. Please choose another treatment.',true)}}
   }catch(e){select.innerHTML='<option value="">Unable to load treatments</option>';submit.disabled=true;setStatus('We could not load treatments. Please contact MaiSpa directly.',true)}
 }
 select.addEventListener('change',availability);dateInput.addEventListener('change',availability);
 form.addEventListener('submit',async e=>{e.preventDefault();if(!form.reportValidity())return;if(!timeSelect.value){setStatus('Please choose an available appointment time.',true);return}
   submit.disabled=true;submit.textContent='Sending…';setStatus('Sending your appointment request…');const data=Object.fromEntries(new FormData(form).entries());delete data.booking_date;data.party_size=Number(data.party_size);
   try{const r=await fetch('/api/booking-requests',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});const result=await r.json().catch(()=>({}));if(!r.ok)throw new Error(result.error||'Unable to send your request. Please try again.');++sequence;form.reset();setDateBounds();clearTimes('Choose a treatment and date first');setStatus('Thank you. Your request has been received and the selected time is held for 30 minutes while MaiSpa reviews it. We will contact you to confirm.')}
   catch(err){setStatus(err.message,true);await availability()}finally{submit.disabled=false;submit.textContent='Send booking request ›'}
 });
 clearTimes('Choose a treatment and date first');load();
})();
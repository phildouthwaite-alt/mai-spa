(()=>{
 const banner=document.querySelector('.opening-announcement');if(!banner)return;
 const header=document.querySelector('.approved-header'),menu=header?.querySelector('.approved-menu-toggle');
 const html=document.documentElement,storage='maispa-public-language';
 const localeNames={en:'English',el:'Ελληνικά (Greek)',th:'ไทย (Thai)',ru:'Русский (Russian)',de:'Deutsch (German)',fr:'Français (French)',browser:'Other languages — browser translation'};
 const wrapper=document.createElement('label');wrapper.className='site-language-control notranslate';wrapper.setAttribute('translate','no');
 const label=document.createElement('span');label.className='site-language-current';label.setAttribute('aria-hidden','true');label.textContent='EN';
 const shortNames={en:'English',el:'Ελληνικά',th:'ไทย',ru:'Русский',de:'Deutsch',fr:'Français',browser:'Other languages'};
 const full=document.createElement('span');full.className='site-language-name';full.setAttribute('aria-hidden','true');full.textContent='English';
 const updateDisplay=value=>{label.textContent=value==='browser'?'…':value.toUpperCase();full.textContent=shortNames[value]||'English';};
 const select=document.createElement('select');select.setAttribute('aria-label','Website language');select.id='site-language';
 for(const [value,name] of Object.entries(localeNames)){const o=document.createElement('option');o.value=value;o.textContent=name;select.append(o)}
 wrapper.append(label,full,select);
 if(header&&menu){const desktop=window.matchMedia('(min-width:901px)');const placeLanguage=()=>{if(desktop.matches)header.append(wrapper);else header.insertBefore(wrapper,menu);};placeLanguage();desktop.addEventListener('change',placeLanguage);header.classList.add('language-in-header');}else{banner.append(wrapper);}
 const note=document.createElement('div');note.className='site-language-note notranslate';note.setAttribute('translate','no');note.setAttribute('role','status');note.hidden=true;banner.after(note);
 const ignored='script,style,noscript,template,svg,input,textarea,[contenteditable],.notranslate,[translate="no"]';
 const original=new WeakMap(),applied=new WeakMap(),attrOriginal=new WeakMap();
 let packs,language='en',generation=0,queued=false;
 const normalize=s=>String(s).trim().replace(/\s+/g,' ');
 function dictionary(lang){
  const result=new Map();for(const [key,value] of Object.entries(packs?.[lang]||{}))result.set(normalize(key).toLocaleLowerCase('en'),value);return result;
 }
 let dict=new Map();
 const lookup=source=>{
  const clean=normalize(source),key=clean.toLocaleLowerCase('en');
  if(dict.has(key))return dict.get(key);
  if(clean.endsWith('›')){const k=normalize(clean.slice(0,-1)).toLocaleLowerCase('en');if(dict.has(k))return dict.get(k)+' ›'}
  const minutes=clean.match(/^(\d+)\s+(min|mins)$/i);if(minutes)return minutes[1]+' '+(dict.get('min')||minutes[2]);
  // Preserve the actual option value and price; only localize visible labels.
  if(clean.includes(' · ')){return clean.split(' · ').map(x=>dict.get(x.toLocaleLowerCase('en'))||(/^\d+\s+mins?$/i.test(x)?lookup(x):x)).join(' · ')}
  return source;
 };
 function canTranslate(el){return el&&!el.closest(ignored)}
 function applyText(node){
  const raw=node.nodeValue;if(!canTranslate(node.parentElement)||!raw?.trim())return;
  if(!original.has(node)||raw!==applied.get(node))original.set(node,raw);
  const src=original.get(node),translated=language==='en'||language==='browser'?src:lookup(src);
  const final=translated===src?src:src.match(/^\s*/)[0]+translated.trim()+src.match(/\s*$/)[0];
  if(raw!==final)node.nodeValue=final;applied.set(node,final);
 }
 function applyAttr(el,key){
  // Input placeholders are public instructions; never read or translate entered values.
  if(el.closest('.notranslate,[translate="no"]')||!el.hasAttribute(key))return;
  let map=attrOriginal.get(el);if(!map){map=new Map();attrOriginal.set(el,map)}
  const current=el.getAttribute(key),old=map.get(key);
  const src=old&&current===old.applied?old.source:current;
  const final=language==='en'||language==='browser'?src:lookup(src);
  if(current!==final)el.setAttribute(key,final);
  map.set(key,{source:src,applied:final});
 }
 function translate(){
  const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let node;
  while(node=walker.nextNode())applyText(node);
  document.querySelectorAll('[aria-label],[placeholder],[alt]').forEach(el=>['aria-label','placeholder','alt'].forEach(key=>applyAttr(el,key)));
 }
 const observer=new MutationObserver(()=>{if(language==='en'||language==='browser'||queued)return;queued=true;queueMicrotask(()=>{queued=false;observer.disconnect();translate();observe()})});
 const observe=()=>observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['aria-label','placeholder','alt']});
 async function setLanguage(value){
  const current=++generation;observer.disconnect();
  if(!Object.hasOwn(localeNames,value))value='en';
  select.value=value;updateDisplay(value);
  if(value!=='en'&&value!=='browser'&&!packs){
   note.hidden=false;note.textContent='Loading languages…';
   try{const r=await fetch('/site-languages.json?v=20261223-gallery',{cache:'force-cache'});if(!r.ok)throw Error();packs=await r.json()}catch{if(current===generation){select.value='en';updateDisplay('en');note.textContent='Translations could not load. Please try your browser’s Translate option.';language='en';dict=new Map();translate();html.classList.remove('maispa-readable-home');html.lang='en'}return}
  }
  if(current!==generation)return;
  language=value;dict=dictionary(value);
  translate();
  html.lang=value==='browser'?'en':value;html.classList.toggle('maispa-readable-home',value!=='en');
  note.hidden=value!=='browser';
  if(value==='browser')note.textContent='Use your browser’s Translate page option (Chrome/Edge: menu → Translate; Safari: page menu → Translate) and choose your language. If your browser does not offer translation, try another browser.';
  try{localStorage.setItem(storage,value)}catch{}
  if(value!=='en'&&value!=='browser')observe();
 }
 select.addEventListener('change',()=>setLanguage(select.value));
 let saved='en';try{saved=localStorage.getItem(storage)||'en'}catch{}
 setLanguage(Object.hasOwn(localeNames,saved)?saved:'en');
})();

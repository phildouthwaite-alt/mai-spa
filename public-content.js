(()=>{const clean=v=>String(v??'').trim(),phoneDigits=v=>clean(v).replace(/[^+\d]/g,''),waDigits=v=>clean(v).replace(/\D/g,'');const setText=(el,value)=>{if(el&&value)el.textContent=clean(value)};
function link(value,href){const a=document.createElement('a');a.textContent=value;a.href=href;return a}
function safeWeb(value){try{const url=new URL(value);return ['https:','http:'].includes(url.protocol)?url.href:null}catch{return null}}
async function apply(){try{const r=await fetch('/api/content/public');if(!r.ok)return;const {content={}}=await r.json(),home=content.homepage||{},contact=content.contact||{};
 const hero=document.querySelector('.hero-copy');if(hero){setText(hero.querySelector('.eyebrow'),home.eyebrow);setText(hero.querySelector('h1'),home.headline);setText(hero.querySelector('.hero-intro'),home.intro)}
 const story=document.querySelector('.story-copy');if(story){setText(story.querySelector('h2'),home.storyTitle);setText(story.querySelector('p:not(.eyebrow)'),home.storyText)}
 const phone=clean(contact.phone)||'+357 9555 1050',whatsapp=waDigits(contact.whatsapp)||'35795551050';
 document.querySelectorAll('.contact-details > div').forEach(block=>{const label=clean(block.querySelector('span')?.textContent).toLowerCase(),p=block.querySelector('p');if(!p)return;
   if(label.includes('visit')||label.includes('address')){if(contact.address)p.textContent=clean(contact.address).replace(/Apostolou Pavlou Street/i,'Apostolou Pavlou Avenue')}
   else if(label.includes('call')||label.includes('phone')){const tel=link(phone,'tel:'+phoneDigits(phone));const wa=link('WhatsApp','https://wa.me/'+whatsapp);wa.target='_blank';wa.rel='noopener noreferrer';p.replaceChildren(tel,document.createTextNode(' · '),wa)}
   else if(label.includes('follow')||label.includes('social')){const profiles=[['Instagram',contact.instagram],['Facebook',contact.facebook],['TikTok',contact.tiktok]].map(([name,value])=>({name,value:clean(value),href:safeWeb(clean(value))})).filter(v=>v.value);if(profiles.length){p.replaceChildren();profiles.forEach((v,i)=>{if(i)p.append(' · ');if(v.href){const a=link(v.name,v.href);a.target='_blank';a.rel='noopener noreferrer';p.append(a)}else p.append(v.name+': '+v.value)})}}
 });
 document.querySelectorAll('a[href^="tel:"]').forEach(a=>{if(contact.phone){a.href='tel:'+phoneDigits(phone);if(a.textContent.includes('+357'))a.textContent=a.textContent.replace(/\+357\s?\d{4}\s?\d{4}/,phone)}});
 document.querySelectorAll('a[href^="https://wa.me/"]').forEach(a=>{if(contact.whatsapp){const url=new URL(a.href);url.pathname='/'+whatsapp;a.href=url.href}});
}catch(e){console.warn('Public content unavailable',e)}}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',apply);else apply()})();
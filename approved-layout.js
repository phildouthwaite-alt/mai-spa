/* Shared accessible mobile navigation. Desktop links never depend on JavaScript. */
(()=>{const header=document.querySelector('.approved-header');if(!header)return;
const button=header.querySelector('.approved-menu-toggle'),nav=header.querySelector('.approved-nav');
if(!button||!nav)return;
const setOpen=open=>{nav.classList.toggle('is-open',open);button.setAttribute('aria-expanded',String(open));button.setAttribute('aria-label',open?'Close navigation':'Open navigation');button.querySelector('span').textContent=open?'×':'☰';};
header.classList.add('menu-ready');setOpen(false);
button.addEventListener('click',()=>setOpen(button.getAttribute('aria-expanded')!=='true'));
nav.addEventListener('click',e=>{if(e.target.closest('a'))setOpen(false)});
header.addEventListener('keydown',e=>{if(e.key==='Escape'&&button.getAttribute('aria-expanded')==='true'){setOpen(false);button.focus()}});
window.matchMedia('(min-width:901px)').addEventListener('change',()=>setOpen(false));
})();

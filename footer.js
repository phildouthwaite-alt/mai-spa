(()=>{const old=document.querySelector('footer');const footer=old||document.createElement('footer');footer.className='mai-global-footer';footer.innerHTML=`
<div class="mai-footer-main">
  <a class="mai-footer-brand" href="index.html" aria-label="MaiSpa home"><img src="mai-logo.jpg" alt="MaiSpa Thai Massage & Therapy"></a>
  <section class="mai-footer-social" aria-label="Follow MaiSpa"><h2>FOLLOW US</h2><div class="mai-social-icons" aria-label="Social media"><span class="mai-social-circle" aria-label="Facebook">f</span><span class="mai-social-instagram" aria-label="Instagram">◎</span><span class="mai-social-tiktok" aria-label="TikTok">♪</span><span class="mai-social-deezer" aria-label="Deezer">D<span>e</span></span></div></section>
  <a class="mai-footer-address" href="https://www.google.com/maps/search/?api=1&query=Shop%206%2C%20Papados%20Court%2C%20109%20Apostolou%20Pavlou%20Street%2C%208046%2C%20Kato%20Paphos%2C%20Cyprus" target="_blank" rel="noopener noreferrer"><span class="mai-map-pin" aria-hidden="true">●</span><span>Shop 6, Papados Court,<br>109 Apostolou Pavlou Street,<br>8046, Kato Paphos</span></a>
  <a class="mai-footer-group" href="https://mai-group.cy" target="_blank" rel="noopener noreferrer"><span class="mai-group-caption">MaiSpa, part of Mai Group</span><span class="mai-group-wordmark"><span class="mai-group-emblem">M</span><span><b>mai</b>group</span></span></a>
</div><div class="mai-footer-wood" aria-hidden="true"></div>
<div class="mai-footer-bottom"><span>© <span id="mai-footer-year"></span> MaiSpa · Thai Massage &amp; Therapy</span><a href="tel:+35795551050">+357 9555 1050</a></div>`;
if(!old)document.body.appendChild(footer);const y=footer.querySelector('#mai-footer-year');if(y)y.textContent=new Date().getFullYear();
})();
(() => {
  const make = (tag, cls, value) => {
    const element = document.createElement(tag);
    if (cls) element.className = cls;
    if (value !== undefined) element.textContent = String(value);
    return element;
  };
  const order = ['traditional thai massage','relaxation massage','deep tissue / sports','hot stones','foot massage'];
  const keyFor = value => String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  const treatmentPhotos = new Map([
    ['traditional thai massage','traditional-thai'],
    ['relaxation massage','relaxation'],
    ['deep tissue / sports','deep-tissue'],
    ['hot stones','hot-stones'],
    ['foot massage','foot']
  ]);
  const euro = value => new Intl.NumberFormat('en-IE', {style:'currency',currency:'EUR',minimumFractionDigits:0,maximumFractionDigits:2}).format(value);
  function group(rows) {
    const grouped = new Map();
    for (const row of rows) {
      const name = String(row.name ?? '').trim();
      const key = keyFor(name);
      const duration = Number(row.duration), price = Number(row.price);
      if (!row.id || !key || !Number.isFinite(duration) || duration <= 0 || !Number.isFinite(price) || price < 0) continue;
      if (!grouped.has(key)) grouped.set(key,{key,name,description:row.description || '',options:[]});
      const item = grouped.get(key);
      if (!item.description && row.description) item.description = row.description;
      // All real database variants remain available; only identical displayed
      // duration/price pairs are collapsed so repeated cards can't occur.
      if (!item.options.some(option => option.duration === duration && option.price === price)) {
        item.options.push({id:String(row.id),duration,price});
      }
    }
    const rank = key => { const index = order.indexOf(key); return index < 0 ? order.length : index; };
    return [...grouped.values()].map(item => ({...item,options:item.options.sort((a,b)=>a.duration-b.duration||a.price-b.price)}))
      .sort((a,b)=>rank(a.key)-rank(b.key)||a.name.localeCompare(b.name));
  }
  function optionsFor(item) {
    const options = make('dl','menu-options');
    options.setAttribute('aria-label','Available durations and prices');
    for (const option of item.options) {
      const cell = make('div','menu-option');
      cell.append(make('dt','menu-duration',option.duration+' min'),make('dd','menu-price',euro(option.price)));
      options.append(cell);
    }
    return options;
  }
  function bookingOptionsFor(item) {
    const options = make('div','menu-options');
    options.setAttribute('role','group');
    options.setAttribute('aria-label','Choose a duration to book '+item.name);
    for (const option of item.options) {
      const link = make('a','menu-option menu-option-link');
      link.href = 'booking.html?treatment_id='+encodeURIComponent(option.id);
      link.setAttribute('aria-label','Book '+item.name+' - '+option.duration+' min - '+euro(option.price));
      link.append(make('span','menu-duration',option.duration+' min'),make('span','menu-price',euro(option.price)));
      options.append(link);
    }
    return options;
  }
  function dropdownFor(item) {
    const dropdown = make('details','menu-dropdown');
    const summary = make('summary','menu-dropdown-toggle','View durations & prices');
    summary.setAttribute('aria-label','View durations and prices for '+item.name);
    dropdown.append(summary,bookingOptionsFor(item));
    return dropdown;
  }
  function renderCards(el, items, useDropdown = false) {
    el.replaceChildren();
    if (!items.length) { el.append(make('p','public-menu-status','No treatments are currently published. Please contact MaiSpa for details.')); return; }
    for (const item of items) {
      const card = make('article','treatment-card menu-treatment');
      if (useDropdown && treatmentPhotos.has(item.key)) card.dataset.treatmentPhoto = treatmentPhotos.get(item.key);
      const copy = make('div','card-copy');
      const details = make('div','menu-details');
      details.append(make('h3','',item.name));
      if (item.description) details.append(make('p','',item.description));
      copy.append(details,useDropdown ? dropdownFor(item) : optionsFor(item));
      card.append(copy);
      el.append(card);
    }
  }
  function renderPrices(el, items) {
    el.replaceChildren();
    if (!items.length) {el.append(make('p','public-menu-status','No treatments are currently published. Please contact MaiSpa for details.')); return;}
    for(const item of items) {
      const row = make('div','price-item menu-price-row');
      const details = make('div','menu-details');
      details.append(make('strong','',item.name));
      if(item.description) details.append(make('p','',item.description));
      row.append(details, optionsFor(item));
      el.append(row);
    }
  }
  async function load() {
    const cards = document.querySelector('#public-treatments-list');
    const prices = document.querySelector('#public-price-list');
    const home = document.querySelector('#homepage-public-treatments');
    if (!cards && !prices && !home) return;
    try {
      const response = await fetch('/api/treatments/public',{cache:'no-store'});
      if (!response.ok) throw Error('Treatment menu unavailable ('+response.status+').');
      const data = await response.json();
      const items = group(Array.isArray(data.treatments) ? data.treatments : []);
      if (cards) renderCards(cards,items,true);
      if (home) renderCards(home,items.slice(0,4));
      if (prices) renderPrices(prices,items);
    } catch (error) {
      [cards, prices, home].filter(Boolean).forEach(el => el.replaceChildren(make('p','public-menu-status','We could not load the current treatment menu. Please try again shortly.')));
      console.error('Public treatments unavailable',error);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',load); else load();
})();

"use strict";
// CARMATCH AI v30 • API v69.3
(() => {
  const config = window.CARMATCH_CONFIG || {};
  const $ = id => document.getElementById(id);
  const form = $("searchForm"), query = $("aiRequest"), button = $("searchButton");
  const results = $("results"), section = $("resultsSection");
  const label = button.querySelector(".button-label");
  let client, busy = false;

  function status(message, type = "") {
    $("status").className = ("status " + type).trim();
    $("status").textContent = message;
  }

  let unlimited = false, modeKnown = false;
  function usage(n, limit = 5) {
    modeKnown = true;
    unlimited = limit === null;
    if (unlimited) {
      $("usageCount").textContent = "Testovací režim";
      $("remainingSearches").textContent = "Bez denného limitu";
      return;
    }
    const known = Number.isInteger(n) && n >= 0 && n <= limit;
    $("remainingSearches").textContent = known ? "Zostáva " + n : "";
    $("usageCount").textContent = known ? (limit - n) + " / " + limit + " vyhľadávaní dnes" : "Denný limit " + limit + " vyhľadávaní";
  }

  async function checkMode() {
    try {
      const url = new URL(config.apiEndpoint || "/api/search", location.href);
      if (url.origin !== location.origin) return;
      url.searchParams.set("health","1");
      const res = await fetch(url,{cache:"no-store"});
      const data = await res.json();
      if (!modeKnown && res.ok && data.ok) usage(undefined,data.unlimited === true ? null : 5);
    } catch { /* The next POST also reports the mode. */ }
  }
  checkMode();

  function payload() {
    const filters = {};
    const length = $("length").value.trim().replace(",", ".");
    $("length").setCustomValidity(length && (!/^\d{1,2}(?:\.\d{1,3})?$/.test(length) || Number(length) <= 0)
      ? "Zadaj dĺžku v metroch, napríklad 4,850." : "");
    if (!form.checkValidity()) {
      $("advanced").open = true;
      form.reportValidity();
      status("Skontroluj označené pole.", "error");
      return null;
    }
    if (length) filters.length = Number(length);
    for (const id of ["budget","seats","power","trunk","year"]) {
      if ($(id).value !== "") filters[id] = $(id).valueAsNumber;
    }
    for (const id of ["drive","fuel","body","style","avoidBrands","transmission"]) {
      const value = $(id)?.value.trim()||"";
      if (value) filters[id === "avoidBrands" ? "avoid" : id] = value;
    }
    if ($("maxConsumption")?.value) filters.maxConsumption=$("maxConsumption").valueAsNumber;
    const naturalLanguage = query.value.trim().slice(0,1000);
    if (!naturalLanguage && !Object.keys(filters).length) {
      status("Napíš požiadavku alebo nastav aspoň jeden filter.", "error");
      query.focus();
      return null;
    }
    return { naturalLanguage, filters };
  }

  function failure(message) {
    return Object.assign(new Error(message), { publicMessage: message });
  }

  async function accessToken(refresh) {
    if (!window.supabase?.createClient) throw failure("Prihlásenie sa nenačítalo. Obnov stránku.");
    client ??= window.supabase.createClient(config.supabaseUrl, config.supabasePublishableKey || config.supabaseAnonKey,
      { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
    const result = await (refresh ? client.auth.refreshSession() : client.auth.getSession());
    if (result.error) throw failure("Prihlásenie sa nepodarilo obnoviť. Skús to znova o chvíľu.");
    if (result.data?.session?.access_token) return result.data.session.access_token;
    if (refresh) throw failure("Relácia vypršala. Obnov stránku.");
    const login = await client.auth.signInAnonymously();
    if (login.error || !login.data?.session?.access_token) throw failure("Prihlásenie sa nepodarilo. Skús to znova neskôr.");
    return login.data.session.access_token;
  }

  async function search(input, signal) {
    const endpoint = new URL(config.apiEndpoint || "/api/search", location.href);
    if (endpoint.origin !== location.origin) throw failure("Skontroluj nastavenie vyhľadávania.");
    for (let attempt = 0; attempt < 2; attempt++) {
      const token = await accessToken(attempt > 0);
      if (signal.aborted) throw failure("Čas vyhľadávania vypršal.");
      const response = await fetch(endpoint, {
        method: "POST", cache: "no-store", signal,
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify({...input,acceptSummary:true})
      });
      const raw = await response.text();
      let data;
      try { data = JSON.parse(raw); } catch { data = null; }
      if(data?.unlimited===true)usage(null,null);
      else if(data?.unlimited===false&&unlimited)usage(undefined,data.dailyLimit);
      if (!response.ok) {
        if (response.status === 401 && data?.code === "invalid_token" && !attempt) continue;
        if (data?.code === "DAILY_LIMIT_REACHED") usage(0);
        const fallback = response.status === 504 ? "Overovanie trvalo príliš dlho." : "Vyhľadávanie je dočasne nedostupné.";
        const err=failure(data?.backendVersion && typeof data.message === "string" ? data.message : fallback);
        if (data?.refunded && Number.isInteger(data.remaining)) usage(data.remaining,data.dailyLimit);
        throw err;
      }
      if(data?.outcome==="incomplete" && data.code==="INSUFFICIENT_VERIFIED_MODELS" &&
         Array.isArray(data.matches)&&[1,2].includes(data.matches.length)&&data.matches.every(m=>
          m?.name&&secure(m.priceSource)&&secure(m.officialUrl)&&Array.isArray(m.variants)&&m.variants.length&&
          m.variants.every(v=>price(v?.price)&&power(v?.power))))return data;
      if (!Array.isArray(data?.cars) || data.cars.length !== 3 ||
          data.cars.some(car => !car?.brand || !car.model || car.currentModelVerified!==true || !car.sourceIds?.length || !car.sourceIds.some(id=>data.sources?.some(s=>s.id===id&&secure(s.url)))) ||
          new Set(data.cars.map(car => (car.brand+" "+car.model).toLowerCase().trim().replace(/\s+/g," "))).size!==3) {
        throw failure("Server nevrátil tri úplné odporúčania.");
      }
      return data;
    }
  }

  function node(tag, className = "", value = "") {
    const element = document.createElement(tag);
    if (className) element.className = className;
    element.textContent = value;
    return element;
  }
  function secure(value) {
    try {
      const u = new URL(value);
      return u.protocol === "https:" && !u.username && !u.password ? u.href : "";
    } catch { return ""; }
  }
  function link(parent, url, title, css = "") {
    const href = secure(url);
    if (!href) return;
    const a = node("a", css, title);
    Object.assign(a, { href, target: "_blank", rel: "noopener noreferrer" });
    parent.append(a);
  }

  // Keep the source paired with the image that actually loads.
  function photo(car, wrap, actions, name) {
    const choices = [], seen = new Set();
    for (const item of car.imageCandidates || car.images || []) {
      const href=secure(item?.url), source=secure(item?.source);
      if(!href || !source || seen.has(href) || choices.length>=8)continue;
      if(!(item.modelYearMatched || item.generationMatched || item.officialCurrentModel || item.recentCurrentYear)) continue;
      choices.push({...item,href,source});
      seen.add(href);
    }
    const primary=secure(car.image || car.imageUrl);
    if(!choices.length && primary && secure(car.photoSource) && car.photoStatus!=="unavailable")
      choices.push({href:primary,source:car.photoSource,illustration:true});
    function next() {
      const item = choices.shift();
      if (!item) {
        wrap.replaceChildren(node("div","empty-image photo-placeholder","Fotografia modelu nie je dostupná."));
        return;
      }
      const img = new Image();
      img.alt = name;
      img.loading = "lazy";
      img.decoding = "async";
      img.referrerPolicy = "no-referrer";
      if(item.trim)img.style.objectFit="contain";
      img.onerror = next;
      img.onload = () => {
        if(img.naturalWidth<640 || img.naturalHeight<280)return next();
        const title=item.illustration?"Ilustračná fotografia modelu":"Zdroj fotografie";
        link(actions,item.source,title,"card-action card-action-soft");
        if(item.illustration)img.alt=name+" – ilustračná fotografia, výbava sa môže líšiť";
      };
      wrap.replaceChildren(img);
      img.src = item.href;
    }
    next();
  }

  const number = n => n.toLocaleString("sk-SK", { maximumFractionDigits: 3 });
  function known(value) {
    if(typeof value==="number")return Number.isFinite(value)&&value>0;
    return typeof value==="string" && value.trim().length>0 &&
      !/^(?:neoveren[éáýeay]|cena neoveren[áa]|unknown|null|undefined|n\/?a|[-–—])\.?$/i.test(value.trim());
  }
  const unit = (value,suffix)=>Number.isFinite(value)&&value>0?number(value)+suffix:null;
  function power(value){
    const m=String(value).match(/(\d+(?:[.,]\d+)?)\s*kW\b/i);
    if(!m)return null;
    const kw=Number(m[1].replace(",","."));
    return kw>0?number(kw)+" kW / "+Math.round(kw/0.73549875)+" k":null;
  }
  function price(value) {
    const match = String(value).match(/^(od )?([\d .,]+)\s*€$/i);
    if (!match) return null;
    let raw = match[2].replace(/\s/g,"");
    if(/^\d{1,3}(?:[.,]\d{3})+$/.test(raw))raw=raw.replace(/[.,]/g,"");
    else if(raw.includes(","))raw=raw.replace(/\./g,"").replace(",",".");
    const amount = Number(raw);
    return Number.isFinite(amount) ? (match[1] || "") + number(amount) + " €" : value;
  }

  function card(car, index, sources) {
    const name = car.brand + " " + car.model;
    const article = node("article","carmatch-car-card");
    article.dataset.carIndex = index;
    const wrap = node("div","carmatch-photo-wrap");
    const body = node("div","card-body");
    const actions = node("div","card-actions");
    article.append(wrap,body);
    body.append(node("div","card-rank","Odporúčanie č. " + (index + 1)),node("h3","card-title",name));
    if(car.alternativeBrand)body.append(node("div","card-subtitle","Alternatíva inej značky"));
    const subtitle = [car.trim, car.body, car.generation, car.modelYear].filter(known);
    if (subtitle.length) body.append(node("div","card-subtitle",subtitle.join(" · ")));
    const missing=[];
    function grid(rows,track=false){
      const grid=node("div","spec-grid");
      for(const [title,value] of rows){
        if(!known(value)){if(track)missing.push(title);continue;}
        const field=node("div","spec-item");
        field.append(node("b","",title), node("span","",String(value)));
        grid.append(field);
      }
      return grid;
    }
    const seats=car.seats || (car.verifiedSeatOptions?.length ? car.verifiedSeatOptions.join(" / ")+" podľa verzie":null);
    const system=car.powerType==="systémový"||/systémový/i.test(car.power);
    const volume=car.trunkLiters??car.catalogueBootLiters;
    const specs=grid([
      ["Cena",price(car.price)], [system?"Systémový výkon":"Výkon",power(car.power)],
      ["Spotreba WLTP",car.consumptionWltp], ["Motor",car.engine],
      ["Sedadlá",seats], [car.trunkLabel||"Kufor",unit(volume," l")],
      ["Pohon",car.drivetrain], ["Palivo",car.fuel],
      ["Prevodovka",car.transmission],["Dĺžka",unit(car.lengthMm," mm")]
    ],true);
    if(specs.childElementCount)body.append(specs);
    if(car.trunkNote)body.append(node("div","card-reason","Kufor – "+car.trunkNote));
    const extra=grid([
      [system?"Systémový krútiaci moment":"Krútiaci moment",unit(car.torqueNm," Nm")],
      ["0 – 100 km/h",unit(car.sprint," s")],
      ["Max. rýchlosť",unit(car.maxKmh," km/h")],["Rázvor",unit(car.wheelbaseMm," mm")],
      ["Palivová nádrž",unit(car.tankL," l")],["Brzdený príves",unit(car.towKg," kg")],
      ["Kufor po sklopení zadných radov",unit(car.foldedL," l")]
    ]);
    if(extra.childElementCount){
      const panel=node("details");
      panel.append(node("summary","","Ďalšie technické údaje"),extra);
      body.append(panel);
    }
    if(known(car.reason))body.append(node("div","card-reason",car.reason));
    const columns=node("div","card-columns");
    for(const [title,values] of [["Výhody",car.pros],["Nevýhody",car.cons]]){
      const items=Array.isArray(values)?values.filter(known):[];
      if(!items.length) continue;
      const block=node("div"), list=node("ul");
      for(const v of items)list.append(node("li","",v));
      block.append(node("h4","",title),list);
      columns.append(block);
    }
    if(columns.childElementCount)body.append(columns);
    if(known(car.maintenance)){
      const service=node("div","maintenance");
      service.append(node("h4","","Údržba"),node("span","",car.maintenance));
      body.append(service);
    }else missing.push("Údržba");
    if(missing.length)body.append(node("div","card-reason","Pre túto verziu chýba potvrdenie týchto údajov – "+missing.join(", ")+"."));
    body.append(actions);
    link(actions,car.serviceUrl,"Servis výrobcu","card-action card-action-soft");
    link(actions,car.priceSource,"Oficiálna cena","card-action card-action-dark");
    link(actions,car.configurator,"Konfigurátor","card-action card-action-soft");
    if (car.officialUrl !== car.configurator) link(actions,car.officialUrl,"Výrobca","card-action card-action-soft");
    const details = node("details"), links = node("div","source-links");
    for (const id of car.sourceIds || []) {
      const source = sources.get(id);
      if (source) link(links,source.url,source.title || id);
    }
    if (links.childElementCount) {
      details.append(node("summary","","Zdroje k modelu (" + links.childElementCount + ")"),links);
      body.append(details);
    }
    photo(car,wrap,actions,name);
    return article;
  }

  function feedback() {
    try { navigator.vibrate?.([70,40,100]); } catch {}
    try {
      const ctx = new AudioContext();
      const tone = ctx.createOscillator(), gain = ctx.createGain();
      tone.connect(gain).connect(ctx.destination);
      tone.frequency.value = 760;
      gain.gain.setValueAtTime(0.05,ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001,ctx.currentTime + 0.18);
      tone.onended = () => ctx.close().catch(() => {});
      tone.start();
      tone.stop(ctx.currentTime + 0.2);
    } catch {}
  }

  async function findCars() {
    if (busy) return;
    const input=payload();
    if (input) await executeSearch(input);
  }
  async function executeSearch(input) {
    if (busy) return;

    const submitted=JSON.stringify(payload());
    busy = button.disabled = true;
    const locked=Array.from(form.querySelectorAll("input,textarea,select,.example-chip")).filter(el=>!el.disabled);
    for(const el of locked)el.disabled=true;
    label.textContent = "Vyhľadávam…";
    section.hidden = true;
    results.replaceChildren();
    $("resultsCount").textContent = "";
    status("Hľadám vhodné autá a overujem údaje…");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(),280000);
    const notice = setTimeout(() => status("Overovanie stále prebieha. Môže trvať niekoľko minút."),15000);
    try {
      const timeout = new Promise((_,reject) => controller.signal.addEventListener("abort",
        () => reject(failure("Čas vyhľadávania vypršal.")), {once:true}));
      const data = await Promise.race([search(input,controller.signal),timeout]);
      if (JSON.stringify(payload())!==submitted) {
        usage(data.remaining,data.dailyLimit);
        status("Zadanie sa zmenilo počas overovania. Spusti nové vyhľadávanie.", "error");
        return;
      }
      if(data.outcome==="incomplete"){
        results.replaceChildren(...data.matches.map(m=>{
          const article=node("article","carmatch-car-card"),body=node("div","card-body");
          article.append(body);
          body.append(node("h3","card-title",m.name));
          for(const v of m.variants)body.append(node("div","card-reason",
            [v.trim,power(v.power),price(v.price)].filter(Boolean).join(" · ")));
          const actions=node("div","card-actions");
          link(actions,m.priceSource,data.referenceOnly?"Zdroj ceny":"Oficiálna cena","card-action card-action-dark");
          link(actions,m.officialUrl,"Výrobca","card-action card-action-soft");
          body.append(actions);
          return article;
        }));
        usage(data.remaining,data.dailyLimit);
        $("resultsCount").textContent=data.referenceOnly?"Dostupnosť nepotvrdená":data.matches.length+" z 3";
        $("resultsTitle").textContent=data.referenceOnly?"Orientačné ceny z cenníka":"Overené verzie";
        const box=$("resultNotice");
        if(box){box.hidden=false;box.textContent=data.message;}
        section.hidden=false;
        status(data.message);
        section.scrollIntoView({behavior:"smooth",block:"start"});
        return;
      }
      const sources = new Map((data.sources || []).map(s => [s.id,s]));
      results.replaceChildren(...data.cars.map((car,i) => card(car,i,sources)));
      usage(data.remaining,data.dailyLimit);
      section.hidden = false;
      $("resultsCount").textContent = "3 odporúčania";
      $("resultsTitle").textContent=data.expandedBrands?"Výber doplnený o ďalšie značky":"Autá pre teba";
      const noticeBox=$("resultNotice");
      if(noticeBox){noticeBox.hidden=!data.warning;noticeBox.textContent=data.warning||"";}
      status(data.warning || "Hotovo. Našli sme tri autá.", "success");
      section.scrollIntoView({ behavior: "smooth", block: "start" });
      feedback();
    } catch (error) {

      status(error.publicMessage || "Vyhľadávanie sa nepodarilo dokončiť. Skontroluj pripojenie a skús to znova.", "error");
    } finally {
      clearTimeout(timer);
      clearTimeout(notice);
      for(const el of locked)el.disabled=false;
      busy = button.disabled = false;
      label.textContent = "Nájsť moje auto";
    }
  }

  const count = () => { $("charCount").textContent = query.value.length + " / " + query.maxLength; };
  query.addEventListener("input",count);
  query.addEventListener("keydown",event => {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      findCars();
    }
  });
  form.addEventListener("submit",event => { event.preventDefault(); findCars(); });
  for (const chip of document.querySelectorAll(".example-chip")) {
    chip.onclick = () => { query.value = chip.dataset.example; count(); query.focus(); };
  }
  $("advanced").ontoggle = () => {
    form.querySelector(".summary-arrow").textContent = $("advanced").open ? "−" : "+";
  };
  $("year").max = new Date().getUTCFullYear() + 1;
  window.findCars = findCars;
  count();
  button.disabled = false;
  status("Pripravené na vyhľadávanie.");
})();

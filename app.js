"use strict";
// CARMATCH AI v71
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
    $("usageCount").textContent=unlimited?"Testovací režim":Number.isInteger(n)?"Dnes zostáva "+n+" z "+limit:"Denný limit "+limit;
  }
  const world=()=>form.elements.scope.value==="world";
  const single=()=>world()&&$("single").checked;
  const action=()=>single()?"Nájsť model":"Porovnať autá";
  function modes(){
    $("year").min=world()?1886:2000;
    $("international").hidden=!world();
    $("onlineRow").hidden=world();
    $("identity").hidden=!single();
    $("general").hidden=single();
    $("similarRow").hidden=single()||(!world()&&$("online").checked);
    label.textContent=action();
    query.placeholder=world()?"Napríklad japonské športové autá z 90. rokov.":"Napríklad sedemmiestne SUV do 70 000 € s výkonom nad 150 kW.";
    const examples=world()?[["Japonsko","Japonské športové autá z 90. rokov"],["USA","Americké pickupy"],["Čína","Čínske elektromobily"]]:
      [["Do 20 000 €","Auto do 20 000 €"],["Rodinné SUV","SUV pre 7 osôb do 70 000 €, nad 150 kW"],["Kabriolet","Kabriolet nad 150 koní do 50 000 €"]];
    form.querySelectorAll(".example-chip").forEach((el,i)=>{[el.textContent,el.dataset.example]=examples[i]});
    section.hidden=true;status("");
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
    const naturalLanguage=single()?"":query.value.trim().slice(0,1000);
    const make=$("make").value.trim(),model=$("model").value.trim();
    if(single()){
      if(!make||!model){status("Zadaj značku aj model.","error");return null}
      return {scope:"world",make,model,filters};
    }
    if (!naturalLanguage && !Object.keys(filters).length) {
      status("Napíš požiadavku alebo nastav aspoň jeden filter.", "error");
      query.focus();
      return null;
    }
    return { naturalLanguage, filters,scope:world()?"world":"sk",catalogue:!world()&&!$("online").checked,similar:(world()||!$("online").checked)&&$("similar").checked };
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
        body: JSON.stringify(input)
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
        if(Number.isInteger(data?.remaining))usage(data.remaining,data.dailyLimit);
        if(data?.code==="DAILY_LIMIT_REACHED")throw failure("Denný limit si vyčerpal. Skús to zajtra.");
        if(response.status===400)throw failure("Skontroluj zadanie a filtre.");
        if(world()&&["WORLD_AI_REQUIRED","AI_UNAVAILABLE"].includes(data?.code))throw failure("Skús vyhľadať konkrétnu značku a model.");
        if(data?.code==="WORLD_SOURCES_DOWN")throw failure("Svetové vyhľadávanie je dočasne obmedzené. Skús to neskôr.");
        if(response.status===422||/^(FILTER_|CURRENT_|FINAL_FILTER)/.test(data?.code))throw failure("Skús menej filtrov alebo presnejší názov modelu.");
        throw failure(fallback);
      }
      const cars=data?.cars;
      if(!Array.isArray(cars)||!cars.length||cars.length>3||
        (data.outcome!=="world"&&data.outcome!=="catalogue"&&cars.length!==3)||
        cars.some(c=>!c?.brand||!c.model||!(c.currentModelVerified===true||c.marketStatus===data.outcome&&["world","catalogue"].includes(data.outcome))||
         !c.sourceIds?.some(id=>data.sources?.some(s=>s.id===id&&secure(s.url))))||
        new Set(cars.map(c=>(c.brand+c.model).toLowerCase().replace(/\s/g,""))).size!==cars.length)
        throw failure("Skús vyhľadávanie znova.");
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
      const href=/^\/photos\/\d+\.webp$/.test(item?.url)?item.url:secure(item?.url),source=secure(item?.source);
      if(!href || !source || seen.has(href) || choices.length>=8)continue;
      if(!(item.illustration || item.modelYearMatched || item.generationMatched || item.officialCurrentModel || item.recentCurrentYear)) continue;
      choices.push({...item,href,source});
      seen.add(href);
    }
    const primary=secure(car.image || car.imageUrl);
    if(!choices.length && primary && secure(car.photoSource) && car.photoStatus!=="unavailable")
      choices.push({href:primary,source:car.photoSource,illustration:true});
    function next() {
      const item = choices.shift();
      if (!item) {
        wrap.hidden=true;
        return;
      }
      const img = new Image();
      img.alt = name;
      img.loading = "eager";
      img.decoding = "async";
      img.referrerPolicy = "no-referrer";
      if(item.trim)img.style.objectFit="contain";
      img.onerror = next;
      img.onload = () => {
        if(img.naturalWidth<280 || img.naturalHeight<140)return next();
        const title=item.illustration?"Ilustračná fotografia":"Zdroj fotografie";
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

  function card(c,i,sources){
    const a=node("article"),name=c.brand+" "+c.model;
    const frame=node("div","photo"),body=node("div","body"),links=node("div","links");
    a.append(frame,body);
    const diff=c.difference;
    let badge=diff?.field==="budget"?number(diff.value)+" € nad rozpočet":diff?"Nižší výkon":c.alternativeBrand?"Iná značka":c.market||"";
    if(diff&&c.market)badge=c.market+" · "+badge;
    if(badge)body.append(node("strong","badge",badge));
    body.append(node("h3","",name));
    const sub=[c.trim,c.generation,c.modelYear,c.body].filter(known);
    if(sub.length)body.append(node("small","",sub.join(" · ")));
    const amount=price(c.price)||(/^\d+ (USD|GBP|JPY|CAD|AUD|CNY|INR|KRW|CHF|£)$/.test(c.price)?number(parseInt(c.price))+" "+c.price.split(" ")[1]:null);
    if(amount)body.append(node("div","price",amount));
    const grid=(parent,fields)=>{
      const dl=node("dl");
      for(const [k,v] of fields)if(known(v))dl.append(node("dt","",k),node("dd","",v));
      if(dl.childElementCount)parent.append(dl);
    };
    grid(body,[[c.powerType?"Výkon systému":"Výkon",c.ps?c.power+" / "+c.ps+" k":power(c.power)],["Motor",c.engine],["Palivo",c.fuel],
      ["Prevodovka",c.transmission],["Pohon",({FWD:"Predný",RWD:"Zadný",AWD:"4×4","4x4":"4×4","4x2":"4×2"})[c.drivetrain]||c.drivetrain],
      ["Počet miest",c.seats],[c.trunkLabel||"Kufor",unit(c.trunkLiters," l")],["Spotreba WLTP",c.consumptionWltp],["Dojazd WLTP",unit(c.rangeKm," km")]]);
    const d=node("details");
    d.append(node("summary","","Ďalšie údaje"));
    grid(d,[["Dĺžka",unit(c.lengthMm," mm")],["Šírka",unit(c.widthMm," mm")],["Výška",unit(c.heightMm," mm")],["Hmotnosť",unit(c.weightKg," kg")],["Výroba",c.production],["Rázvor",unit(c.wheelbaseMm," mm")],["Krútiaci moment",unit(c.torqueNm," Nm")],
      ["0 – 100 km/h",unit(c.sprint," s")],["Najvyššia rýchlosť",unit(c.maxKmh," km/h")],["Emisie CO₂",unit(c.co2," g/km")],
      ["Nádrž",unit(c.tankL," l")],["Brzdený príves",unit(c.towKg," kg")],["Po sklopení sedadiel",unit(c.foldedL," l")],
      ["Kufor verzie so 6 alebo 7 miestami",unit(c.catalogueBootLiters," l")]]);
    for(const text of [c.trunkNote,c.maintenance])if(known(text))d.append(node("p","",text));
    if(d.childElementCount>1)body.append(d);
    const urls=new Set();
    function add(url,text){if(url&&!urls.has(url)){link(links,url,text);urls.add(url)}}
    add(c.configurator,"Konfigurátor");add(c.priceSource,"Zdroj ceny");add(c.officialUrl,"Výrobca");add(c.tech,"Technický list");add(c.serviceUrl,"Servis");
    const more=node("details"),refs=node("div","refs");
    for(const id of c.sourceIds||[]){
      const s=sources.get(id);
      if(s&&secure(s.url)&&!urls.has(s.url)){link(refs,s.url,s.title);urls.add(s.url)}
    }
    if(refs.childElementCount){more.append(node("summary","","Zdroje"),refs);body.append(more)}
    body.append(links);photo(c,frame,links,name);return a;
  }

  async function findCars() {
    if (busy) return;
    const input=payload();
    if (input) await executeSearch(input);
  }
  async function executeSearch(input) {
    if (busy) return;

    const submitted=JSON.stringify(input);
    busy = button.disabled = true;
    const locked=Array.from(form.querySelectorAll("input,textarea,select,button")).filter(el=>!el.disabled);
    for(const el of locked)el.disabled=true;
    label.textContent = "Vyhľadávam…";
    section.hidden = true;
    results.replaceChildren();

    status("Hľadám…");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(),280000);
    const notice = setTimeout(() => status("Prechádzam ďalšie zdroje…"),15000);
    try {
      const timeout = new Promise((_,reject) => controller.signal.addEventListener("abort",
        () => reject(failure("Čas vyhľadávania vypršal.")), {once:true}));
      const data = await Promise.race([search(input,controller.signal),timeout]);
      if (JSON.stringify(payload())!==submitted) {
        usage(data.remaining,data.dailyLimit);
        status("Zadanie sa zmenilo počas overovania. Spusti nové vyhľadávanie.", "error");
        return;
      }
      const sources=new Map(data.sources.map(s=>[s.id,s]));
      results.replaceChildren(...data.cars.map((c,i)=>card(c,i,sources)));
      usage(data.remaining,data.dailyLimit);
      $("resultsTitle").textContent=data.single?"Detail modelu":data.cars.length===3?"Tvoje porovnanie":"Dostupné modely";
      $("resultNotice").textContent=data.outcome==="catalogue"?"Slovenský katalóg k 27. 12. 2026 · Ilustračné fotografie":
        data.snapshot?"Svetový výber dopĺňa slovenský katalóg k 27. 12. 2026.":data.outcome==="world"?"Svetový prehľad · Výbava a fotografie sa môžu líšiť podľa verzie.":"Slovenská ponuka";
      status("");
      section.hidden=false;
      section.scrollIntoView({block:"start"});
    } catch (error) {

      status(error.publicMessage || "Vyhľadávanie sa nepodarilo dokončiť. Skontroluj pripojenie a skús to znova.", "error");
    } finally {
      clearTimeout(timer);
      clearTimeout(notice);
      for(const el of locked)el.disabled=false;
      busy = button.disabled = false;
      label.textContent=action();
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
  form.addEventListener("reset",()=>setTimeout(()=>{modes();count();$("advanced").open=false;$("length").setCustomValidity("")},0));
  for(const el of form.querySelectorAll('[name="scope"],#single,#online,#similar'))el.onchange=modes;
  modes();
})();

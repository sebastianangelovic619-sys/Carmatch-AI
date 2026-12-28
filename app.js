"use strict";
// CARMATCH AI v75
(() => {
  const config = window.CARMATCH_CONFIG || {};
  const $ = id => document.getElementById(id);
  const form = $("searchForm"), query = $("aiRequest"), button = $("searchButton");
  const results = $("results"), section = $("resultsSection");
  const label = button.querySelector(".button-label");
  const prev = $("prev"), next = $("next"), nextHint = $("nextHint");
  let client, busy = false;
  let makes=[], pages=[], pageNumber=-1, lastInput="";

  // Staršie HTML obsahuje len tri prázdne tlačidlá bez dát.
  const presets = [
    { id: "budget", label: "Do 20 000 €", text: "Auto do 20 000 €" },
    { id: "family", label: "Rodinné SUV", text: "SUV pre 7 osôb do 70 000 €, nad 150 kW" },
    { id: "cabrio", label: "Kabriolet", text: "Kabriolet nad 150 koní do 50 000 €" }
  ];
  function cleanText(value) {
    if (typeof value !== "string") return "";
    const text = value.trim();
    return /^(?:undefined|null|\[object object\])$/i.test(text) ? "" : text;
  }
  function count() {
    const counter = $("charCount");
    if (counter) counter.textContent = query.value.length + " / " + query.maxLength;
  }
  function restoreQuery() {
    // Prehliadač môže obnoviť starú chybnú hodnotu aj pri návrate na stránku.
    if (query.value.trim() && !cleanText(query.value)) query.value = "";
    count();
  }
  function clearResults() {
    pages = [];
    pageNumber = -1;
    lastInput = "";
    section.hidden = true;
  }
  function bindExamples() {
    form.querySelectorAll(".example-chip").forEach((chip, index) => {
      chip.type = "button";
      const id = chip.dataset.exampleId;
      const fallback = id ? presets.find(item => item.id === id) : presets[index];
      const title = cleanText(chip.textContent) || fallback?.label;
      const text = cleanText(chip.dataset.example) || fallback?.text;
      if (!title || !text) {
        chip.hidden = chip.disabled = true;
        return;
      }
      chip.textContent = title;
      chip.dataset.example = text;
      chip.onclick = () => {
        if (busy) return;
        // Použi už skontrolovaný text aj po zmene alebo odstránení atribútu.
        query.value = text;
        count();
        clearResults();
        status("");
        query.focus();
      };
    });
  }
  bindExamples();
  restoreQuery();
  window.addEventListener?.("pageshow", restoreQuery);

  const decimals={power:2,maxPower:2,length:3,maxConsumption:2};
  const numeric=["minBudget","budget","seats","trunk","length","power","maxPower","maxConsumption","year","minRange","minTow"];
  const labels={budget:"hornej hranice ceny",minBudget:"dolnej hranice ceny",seats:"počtu miest",trunk:"objemu kufra",length:"dĺžky",power:"minimálneho výkonu",maxPower:"maximálneho výkonu",maxConsumption:"spotreby",year:"modelového roka",minRange:"dojazdu",minTow:"hmotnosti prívesu",brand:"značky",model:"modelu",drive:"pohonu",fuel:"paliva",body:"karosérie",transmission:"prevodovky",avoid:"vylúčených značiek"};
  const norm=s=>s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().replace(/[- ]+/g," ");
  function options(target,list){
    $(target)?.replaceChildren(...list.map(s=>{const el=node("option");el.value=s;return el}));
  }
  function modelList(){
    if (!$("modelList")) return;
    const brand=norm($("brand")?.value || "");
    const key=({"vw":"volkswagen","mercedes":"mercedes benz","ds":"ds automobiles"})[brand]||brand;
    const names=makes.filter(m=>!key||norm(m.brand)===key).flatMap(m=>m.models);
    options("modelList",[...new Set(names)].sort((a,b)=>a.localeCompare(b,"sk",{numeric:true})));
  }
  async function loadOptions(){
    if (!$("brandList") && !$("modelList")) return;
    try{
      const url=new URL(config.apiEndpoint||"/api/search",location.href);
      if(url.origin!==location.origin)return;
      url.searchParams.set("options","1");
      const res=await fetch(url);
      if(!res.ok)return;
      const data=await res.json();
      if(!Array.isArray(data.makes))return;
      makes=data.makes.filter(x=>typeof x.brand==="string"&&Array.isArray(x.models));
      options("brandList",makes.map(x=>x.brand));modelList();
    }catch{ /* Written make and model names work without autocomplete. */ }
  }
  function countFilters(){
    if (!$("filterCount") || !$("advanced")) return;
    const selected=[...$("advanced").querySelectorAll("input,select")].filter(el=>el.id!=="sort"&&el.value.trim());
    $("filterCount").textContent=selected.length?"("+selected.length+")":"";
  }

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
  function resetView(){
    clearResults();
    status("");modelList();countFilters();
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
    let invalid=null;
    for(const id of numeric){
      const el=$(id);
      if (!el) continue;
      const raw=el.value.trim();
      el.setCustomValidity("");
      if(!raw)continue;
      const places=decimals[id]||0;
      const compact=raw.replace(/[\s\u00a0\u202f]/g,"");
      const valid=places?new RegExp("^\\d{1,7}(?:[.,]\\d{1,"+places+"})?$").test(raw)
         :/^(?:\d{1,8}|\d{1,3}(?:[ .,\u00a0\u202f]\d{3})+)$/.test(raw);
      const n=Number(places?compact.replace(",","."):compact.replace(/[.,]/g,""));
      if(!valid||!Number.isFinite(n)||n<=0){
        el.setCustomValidity(places?"Zadaj kladné číslo. Môžeš použiť desatinnú čiarku.":"Zadaj kladné celé číslo.");
        invalid??=el;
      }else filters[id]=n;
    }
    for(const [min,max] of [["minBudget","budget"],["power","maxPower"]]){
      if(filters[min]>filters[max]){
        $(max).setCustomValidity("Horná hranica musí byť aspoň taká vysoká ako dolná.");
        invalid??=$(max);
      }
    }
    if(invalid||!form.checkValidity()){
      if ($("advanced")) $("advanced").open=true;
      form.reportValidity();
      status("Skontroluj označené pole.", "error");
      return null;
    }
    for (const id of ["brand","model","drive","fuel","body","style","avoidBrands","transmission","availability"]) {
      const value = $(id)?.value.trim()||"";
      if (value) filters[id === "avoidBrands" ? "avoid" : id] = value;
    }
    restoreQuery();
    const naturalLanguage=query.value.trim().slice(0,1000);
    if (!naturalLanguage && !Object.keys(filters).length) {
      status("Vyber aspoň jeden filter alebo opíš auto.", "error");
      query.focus();
      return null;
    }
    return {naturalLanguage,filters,scope:"sk",catalogue:true,sort:$("sort")?.value||"recommended",similar:$("similar")?.checked===true};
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
        if(response.status===401)throw failure("Obnov stránku a prihlás sa znova.");
        if(data?.code==="WEB_SEARCH_UNAVAILABLE")throw failure("V katalógu sme nenašli zhodu. Ďalšie zdroje sú dočasne nedostupné.");
        if(response.status===400)throw failure("Skontroluj zadanie a filtre.");
        if(response.status===422||/^(FILTER_|CURRENT_|FINAL_FILTER)/.test(data?.code))throw failure("V ponuke sme nenašli zhodu. Skús upraviť filtre.");
        throw failure(fallback);
      }
      const cars=data?.cars;
      if(data?.outcome==="empty"&&Array.isArray(cars)&&cars.length===0&&Array.isArray(data.sources))return data;
      if(!Array.isArray(cars)||!cars.length||cars.length>3||
        (!["catalogue","verified"].includes(data.outcome)&&cars.length!==3)||
        cars.some(c=>!c?.brand||!c.model||!(c.currentModelVerified===true||c.marketStatus===data.outcome&&data.outcome==="catalogue")||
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
    const endpoint = new URL(config.apiEndpoint || "/api/search", location.href);
    function add(item) {
      const local = /^\/photos\/(0|[1-9]\d{0,3})\.webp$/.exec(item?.url);
      const href = local ? item.url : secure(item?.url);
      const source = secure(item?.source);
      if (!href || !source || seen.has(href)) return;
      if (!(local || item.illustration || item.modelYearMatched || item.generationMatched ||
            item.officialCurrentModel || item.recentCurrentYear)) return;
      seen.add(href);
      const id = local ? Number(local[1]) : null;
      choices.push({...item,href,source,id});
      if (local && endpoint.origin === location.origin) {
        const backup = new URL(endpoint);
        backup.search = "?photo=" + id + "&v=75";
        choices.push({...item,id,href:backup.href,source,illustration:true});
      }
    }
    for (const list of [car.imageCandidates,car.images]) {
      if (Array.isArray(list)) for (const item of list.slice(0,8)) add(item);
    }
    if (car.photoStatus !== "unavailable") {
      for (const url of [car.image,car.imageUrl]) add({url,source:car.photoSource,illustration:true});
    }
    // Try the original photo first. A local copy, if present, takes priority
    // over a long series of other remote photos from the same unavailable host.
    if (choices.length>2 && choices[0].id===null) {
      choices.splice(1,choices.length-1,...choices.slice(1).sort((a,b)=>Number(a.id===null)-Number(b.id===null)));
    }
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
      img.style.visibility="hidden";
      if(item.trim)img.style.objectFit="contain";
      let done=false;
      function finish() {
        if (done) return false;
        done=true;
        clearTimeout(timer);
        img.onload=img.onerror=null;
        return true;
      }
      const retry=()=>{ if (finish()) next(); };
      const timer=setTimeout(retry,choices.length?3800:10000);
      timer.unref?.();
      img.onerror = retry;
      img.onload = () => {
        if (!finish()) return;
        if(img.naturalWidth<280 || img.naturalHeight<140)return next();
        const ratio=img.naturalWidth/img.naturalHeight;
        const id=item.id;
        if(ratio>1.92)img.style.objectFit="contain";
        if(ratio<1.1){
          // Portrait cover photographs from the price lists have a lower focal point.
          img.style.objectPosition="center "+(id>=80&&id<=101?"73%":id>=102&&id<=122?"61%":"56%");
        }
        if(id>=43&&id<=47||id===51||id>=59&&id<=64)wrap.style.background="#000";
        if(id>=123&&id<=128||id>=48&&id<=58&&id!==51)wrap.style.background="linear-gradient(#e4e9ef,#fbfcfd 70%,#bec8d5)";
        const title=item.illustration?"Ilustračná fotografia":"Zdroj fotografie";
        link(actions,item.source,title,"card-action card-action-soft");
        if(item.illustration)img.alt=name+" – ilustračná fotografia, výbava sa môže líšiť";
        img.style.visibility="visible";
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

  const displayDate=s=>/^\d{4}-\d\d-\d\d$/.test(s)?new Date(s).toLocaleDateString("sk-SK",{timeZone:"UTC"}):"";
  function card(c,i,sources,mixed){
    const a=node("article"),name=c.brand+" "+c.model;
    const frame=node("div","photo"),body=node("div","body"),links=node("div","links");
    a.append(frame,body);
    const diff=c.difference;
    const changes=[];
    if (diff?.field==="budget") changes.push(number(diff.overBudgetEUR??diff.value)+" € nad rozpočet");
    if (diff?.belowPowerKw>0) changes.push(number(diff.belowPowerKw)+" kW pod minimom");
    else if (diff?.field==="power") changes.push("Nižší výkon");
    let badge=changes.join(" · ") || (c.alternativeBrand?"Iná značka":c.market||"");
    if(diff&&c.market)badge=c.market+" · "+badge;
    if(badge)body.append(node("strong","badge",badge));
    body.append(node("h3","",name));
    const sub=[c.trim,c.generation,c.modelYear,c.body].filter(known);
    if(sub.length)body.append(node("small","",sub.join(" · ")));
    const amount=price(c.price)||(/^\d+ (USD|GBP|JPY|CAD|AUD|CNY|INR|KRW|CHF|£)$/.test(c.price)?number(parseInt(c.price))+" "+c.price.split(" ")[1]:null);
    if(amount)body.append(node("div","price",amount));
    if(c.stock||mixed&&displayDate(c.asOf))
      body.append(node("small","",[(c.stock?"Skladová ponuka":"Cenník")+" k "+displayDate(c.asOf),c.stock&&c.city].filter(Boolean).join(" · ")));

    const grid=(parent,fields)=>{
      const dl=node("dl");
      for(const [k,v] of fields)if(known(v))dl.append(node("dt","",k),node("dd","",v));
      if(dl.childElementCount)parent.append(dl);
    };
    grid(body,[[c.powerType?"Výkon systému":"Výkon",c.ps?c.power+" / "+c.ps+" k":power(c.power)],["Motor",c.engine?.replace(/(\d) (\d{3}) cm³/g,"$1 $2 cm³")],["Palivo",c.fuel],
      ["Prevodovka",c.transmission],["Pohon",({FWD:"Predný",RWD:"Zadný",AWD:"4×4","4x4":"4×4","4x2":"4×2"})[c.drivetrain]||c.drivetrain],
      ["Počet miest",c.seats],[c.trunkLabel||"Kufor",unit(c.trunkLiters," l")],["Spotreba WLTP",c.consumptionWltp],["Dojazd WLTP",unit(c.rangeKm," km")]]);
    if(c.comfort)body.append(node("p","",c.comfort));
    const d=node("details");
    d.append(node("summary","","Ďalšie údaje"));
    grid(d,[["Dĺžka",unit(c.lengthMm," mm")],["Šírka",unit(c.widthMm," mm")],["Výška",unit(c.heightMm," mm")],["Hmotnosť",unit(c.weightKg," kg")],["Počet valcov",c.cylinders],["Výroba",c.production],["Rázvor",unit(c.wheelbaseMm," mm")],["Krútiaci moment",unit(c.torqueNm," Nm")],
      ["0 – 100 km/h",unit(c.sprint," s")],["Najvyššia rýchlosť",unit(c.maxKmh," km/h")],["Emisie CO₂",unit(c.co2," g/km")],
      ["Nádrž",unit(c.tankL," l")],["Brzdený príves",unit(c.towKg," kg")],["Po sklopení sedadiel",unit(c.foldedL," l")],
      ["Kufor verzie so 6 alebo 7 miestami",unit(c.catalogueBootLiters," l")]]);
    for(const text of [c.priceNote,c.trunkNote,c.maintenance])if(known(text))d.append(node("p","",text));
    if(d.childElementCount>1)body.append(d);
    const urls=new Set();
    function add(url,text){if(url&&!urls.has(url)){link(links,url,text);urls.add(url)}}
    add(c.configurator,"Konfigurátor");add(c.priceSource,c.stock?"Skladová ponuka":"Zdroj ceny");add(c.officialUrl,"Výrobca");add(c.tech,"Technický list");add(c.serviceUrl,"Servis");
    const more=node("details"),refs=node("div","refs");
    for(const id of c.sourceIds||[]){
      const s=sources.get(id);
      if(s&&secure(s.url)&&!urls.has(s.url)){link(refs,s.url,s.title);urls.add(s.url)}
    }
    if(refs.childElementCount){more.append(node("summary","","Zdroje"),refs);body.append(more)}
    body.append(links);photo(c,frame,links,name);return a;
  }

  function display(index){
    const data=pages[index];
    const sources=new Map((data.sources||[]).map(s=>[s.id,s]));
    results.replaceChildren(...data.cars.map((c,i)=>card(c,i,sources,!data.snapshot)));
    const empty=data.outcome==="empty";
    $("resultsTitle").textContent=empty?"Bez zhody":data.exactCount===0?"Najbližšie alternatívy":data.cars.length===1?"Vybraný model":
      data.exactCount<data.cars.length?"Zhody a alternatívy":index?"Ďalšie modely":"Tvoje porovnanie";
    const stock=data.cars.some(c=>c.stock);
    $("resultNotice").textContent=empty?
      (data.coverage==="limited"?"V dostupných ponukách sme nenašli zhodu.":"Skús upraviť filtre."):
      data.outcome==="catalogue"?
      (data.archive?"Archív cien":stock?"Slovenské ponuky":"Slovenský katalóg")+
      (!stock&&displayDate(data.snapshot)?" k "+displayDate(data.snapshot):"")+" · Ilustračné fotografie":
      "Slovenská ponuka";
    const suggestions=$("suggestions");
    suggestions?.replaceChildren();
    for(const key of data.suggestions||[]){
      if(!suggestions||!Object.hasOwn(labels,key))continue;
      const el=$(key==="avoid"?"avoidBrands":key);
      if (!el) continue;
      const remove=node("button","example-chip","Bez "+labels[key]);
      remove.type="button";
      remove.onclick=()=>{
        if(busy)return;
        el.value="";
        if(key==="brand")modelList();
        section.hidden=true;countFilters();
        if ($("advanced")) $("advanced").open=true;
        el.focus();
      };
      suggestions.append(remove);
    }
    if (prev) prev.hidden=index===0;
    const cached=index<pages.length-1;
    if (next) next.hidden=!cached&&!data.hasMore;
    if (nextHint) nextHint.textContent=next&&!cached&&data.hasMore&&!unlimited?"Nové porovnanie využije jedno vyhľadávanie.":"";
    const slot=$("marketLink");
    slot?.replaceChildren();
    if(slot&&data.moreUrl&&secure(data.moreUrl).startsWith("https://www.skladoveauta.sk/")){
      link(slot,data.moreUrl,"Ďalšie ponuky na skladoveauta.sk ↗");
      slot.append(node("small","","Niektoré filtre treba nastaviť znova."));
    }
    section.hidden=false;
    section.scrollIntoView({block:"start"});
  }

  async function findCars(){
    if(busy)return;
    const input=payload();
    if(input)await executeSearch(input,false);
  }
  async function executeSearch(input,more){
    if(busy)return;
    const submitted=JSON.stringify(input);
    const skip=more?pages.flatMap(p=>p.cars.map(c=>c.family).filter(Boolean)):[];
    busy=button.disabled=true;
    const locked=Array.from(form.querySelectorAll("input,textarea,select,button")).filter(el=>!el.disabled);
    for(const el of locked)el.disabled=true;
    if (prev) prev.disabled=true;
    if (next) {
      next.disabled=true;
      next.textContent=more?"Vyhľadávam…":"Ďalšie modely →";
    }
    label.textContent="Vyhľadávam…";
    if(!more){section.hidden=true;results.replaceChildren();pages=[];pageNumber=-1}
    status("");
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),95000);
    try{
      const timeout=new Promise((_,reject)=>controller.signal.addEventListener("abort",
        ()=>reject(failure("Skús vyhľadávanie ešte raz.")),{once:true}));
      const data=await Promise.race([search(more?{...input,skip}:input,controller.signal),timeout]);
      usage(data.remaining,data.dailyLimit);
      if(JSON.stringify(payload())!==submitted){status("Zadanie sa zmenilo. Spusti nové vyhľadávanie.");return}
      if(more&&data.outcome==="empty"){
        pages[pageNumber].hasMore=false;
        if (next) next.hidden=true;
        if (nextHint) nextHint.textContent="Ďalšie zhody sme nenašli.";
        return;
      }
      lastInput=submitted;
      pages.push(data);
      pageNumber=pages.length-1;
      display(pageNumber);
    }catch(error){
      const message=error.publicMessage||"Skontroluj pripojenie a skús to znova.";
      if(more && nextHint)nextHint.textContent=message;
      else status(message,"error");
    }finally{
      clearTimeout(timer);
      for(const el of locked)el.disabled=false;
      if (prev) prev.disabled=false;
      if (next) {
        next.disabled=false;
        next.textContent="Ďalšie modely →";
      }
      busy=button.disabled=false;
      label.textContent="Porovnať autá";
    }
  }

  query.addEventListener("input",count);
  query.addEventListener("keydown",event => {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      findCars();
    }
  });
  form.addEventListener("submit",event => { event.preventDefault(); findCars(); });
  const advanced = $("advanced");
  if (advanced) advanced.ontoggle = () => {
    const arrow = form.querySelector(".summary-arrow");
    if (arrow) arrow.textContent = advanced.open ? "−" : "+";
  };
  if ($("year")) $("year").max = new Date().getUTCFullYear() + 1;
  form.addEventListener("input",event=>{
    if(event.target.id==="brand")modelList();
    if(event.target.setCustomValidity)event.target.setCustomValidity("");
    countFilters();
    if(!busy&&!section.hidden)clearResults();
  });
  if (prev) prev.onclick=()=>{if(!busy&&pageNumber>0)display(--pageNumber)};
  if (next) next.onclick=async()=>{
    if(busy)return;
    if(pageNumber+1<pages.length){display(++pageNumber);return}
    const input=payload();
    if(input)await executeSearch(input,JSON.stringify(input)===lastInput);
  };
  window.findCars = findCars;
  button.disabled = false;
  form.addEventListener("reset",()=>setTimeout(()=>{
    resetView();
    count();
    if (advanced) advanced.open=false;
    for (const id of numeric) $(id)?.setCustomValidity("");
  },0));
  if ($("similar")) $("similar").onchange=resetView;
  resetView();
  loadOptions();
})();

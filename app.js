"use strict";
// CARMATCH AI v92
(() => {
  const config = window.CARMATCH_CONFIG || {};
  const $ = id => document.getElementById(id);
  const form = $("searchForm"), query = $("aiRequest"), button = $("searchButton");
  const results = $("results"), section = $("resultsSection");
  const label = button.querySelector(".button-label");
  const prev = $("prev"), next = $("next"), nextHint = $("nextHint");
  let client, busy = false;
  let makes=[], pages=[], pageNumber=-1, lastInput="";

  const language=$("language"), market=$("market");
  let en=false, locale="sk-SK", lastUsage, marketList=[{scope:"eu",currency:"EUR"},{scope:"sk",currency:"EUR"}];
  const t=value=>en&&Object.hasOwn(window.CARMATCH_EN||{},value)?window.CARMATCH_EN[value]:value;
  const currency=()=>marketList.find(x=>x.scope===market.value)?.currency||"EUR";
  const priceUnit=()=>currency()==="EUR"?"€":currency();
  const money=(n,code=currency())=>new Intl.NumberFormat(locale,{style:"currency",currency:code,
    currencyDisplay:code==="EUR"?"symbol":"code",minimumFractionDigits:0,maximumFractionDigits:2}).format(n);
  const stored=(key,fallback)=>{try{return localStorage.getItem("cm."+key)||fallback}catch{return fallback}};
  const save=(key,value)=>{try{localStorage.setItem("cm."+key,value)}catch{}};
  const textBindings=[];
  // Keep the original API values even when the visible labels are translated.
  for(const opt of document.querySelectorAll("option:not([value])"))opt.value=opt.textContent.trim();
  const walker=document.createTreeWalker(document.documentElement,NodeFilter.SHOW_TEXT);
  while(walker.nextNode()){
    const n=walker.currentNode, raw=n.nodeValue.trim();
    if(!raw||!Object.hasOwn(window.CARMATCH_EN||{},raw)||n.parentElement.closest("script, #market, .example-chip, #resultsTitle"))continue;
    const original=n.nodeValue;
    textBindings.push(()=>n.nodeValue=original.replace(raw,t(raw)));
  }
  for(const el of document.querySelectorAll("[placeholder],[aria-label]")){
    for(const attr of ["placeholder","aria-label"]){
      const value=el.getAttribute(attr);
      if(value)textBindings.push(()=>el.setAttribute(attr,t(value)));
    }
  }
  function updateMarkets(scope=market.value){
    const names=Intl.DisplayNames?new Intl.DisplayNames(locale,{type:"region"}):{of:x=>x};
    const options=marketList.map(({scope,currency})=>new Option(
      scope==="eu"?t("Slovensko a EÚ · EUR"):names.of(scope.toUpperCase())+" · "+currency,scope));
    market.replaceChildren(...options);
    market.value=marketList.some(m=>m.scope===scope)?scope:"eu";
    updatePrices();
  }
  function updatePrices(){
    $("maxPriceLabel").textContent=t("Cena do")+" ("+priceUnit()+")";
    $("minPriceLabel").textContent=t("Cena od")+" ("+priceUnit()+")";
    bindExamples();
    syncMode();
  }
  function setLanguage(next){
    en=next==="en";
    locale=en?"en-GB":"sk-SK";
    language.value=document.documentElement.lang=en?"en":"sk";
    for(const translate of textBindings)translate();
    updateMarkets();
    if(lastUsage)usage(...lastUsage);
    if(pageNumber>=0&&!section.hidden)display(pageNumber,false);
    status("");
  }
  function fact(value){
    if(!en||typeof value!=="string")return value;
    if(value.startsWith("Predajca nepotvrdil vybavenie – "))
      return "Equipment not confirmed by seller — "+value.split(" – ")[1].replace(/\.$/,"").split(", ").map(t).join(", ")+".";
    return t(value).replace(/^(\d+) miest$/,"$1 seats").replace(/^kufor /,"boot ")
      .replace(/^(Automatická|Manuálna) prevodovka$/,(_,v)=>t(v)+" transmission")
      .replace("Hybrid (benzín)","Hybrid (petrol)");
  }
  function hintLabel(hint){
    if(!en)return hint.label;
    const labels={budget:["Raise budget to",money(hint.value)],power:["Lower minimum power to",hint.value+" kW"],
      maxMileage:["Allow up to",hint.value+" km"],productionFrom:["Built since",hint.value],
      seats:["Reduce minimum seats to",hint.value],trunk:["Reduce minimum boot space to",hint.value+" l"],
      length:["Allow length up to",hint.value+" m"],year:["Include model year",hint.value],
      minRange:["Reduce minimum range to",hint.value+" km"],maxPower:["Raise maximum power to",hint.value+" kW"]};
    return labels[hint.key]?.join(" ")||hint.key+" "+hint.value;
  }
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
    results.replaceChildren();
    $("suggestions")?.replaceChildren();
  }
  function bindExamples(){
    const examplePrice=n=>n+" "+currency();
    const presets={
      budget:[(en?"Up to ":"Do ")+money(20000),(en?"Car up to ":"Auto do ")+examplePrice(20000)],
      family:[t(t("Rodinné SUV")),(en?"Family SUV with 7 seats up to ":"SUV pre 7 osôb do ")+examplePrice(70000)+(en?", over 150 kW":", nad 150 kW")],
      cabrio:[t(t("Kabriolet")),(en?"Convertible over 150 PS up to ":"Kabriolet nad 150 koní do ")+examplePrice(50000)]
    };
    for(const chip of form.querySelectorAll(".example-chip")){
      const preset=presets[chip.dataset.exampleId];
      if(!preset)continue;
      chip.textContent=preset[0];chip.dataset.example=preset[1];
      chip.onclick=()=>{
        if(busy)return;
        query.value=preset[1];count();clearResults();status("");query.focus();
      };
    }
  }
  restoreQuery();
  window.addEventListener?.("pageshow", restoreQuery);

  const decimals={power:2,maxPower:2,length:3,maxConsumption:2};
  const numeric=["productionFrom","maxMileage","minBudget","budget","seats","trunk","length","power","maxPower","maxConsumption","year","minRange","minTow"];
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
  let optionRequest;
  async function loadOptions(){
    const scope=market.value;
    if(optionRequest===scope||makes.length)return;
    optionRequest=scope;
    if (!$("brandList") && !$("modelList")) return;
    try{
      const url=new URL(config.apiEndpoint||"/api/search",location.href);
      if(url.origin!==location.origin)return;
      url.searchParams.set("options","1");
      url.searchParams.set("scope",scope);
      const res=await fetch(url,{signal:AbortSignal.timeout(5200)});
      if(!res.ok)return;
      const data=await res.json();
      if(market.value!==scope||!Array.isArray(data.makes))return;
      makes=data.makes.filter(x=>typeof x.brand==="string"&&Array.isArray(x.models));
      options("brandList",makes.map(x=>x.brand));modelList();
    }catch{ /* Typed values still work. */ }finally{if(optionRequest===scope)optionRequest=null}
  }
  function syncMode(){
    const used=$("modeUsed").checked;
    const km=$("maxMileage");
    $("mileageField").hidden=!used;
    km.disabled=busy||!used;
    if(!used)km.setCustomValidity("");
    query.placeholder=used?t("Napríklad jazdené kombi do 18 000 € s nájazdom do 80 000 km."):t("Napríklad nové rodinné SUV s automatom do 35 000 €.");
    if(currency()!=="EUR")query.placeholder=used?(en?"Used estate with up to 80,000 km.":"Jazdené kombi s nájazdom do 80 000 km."):(en?"Family SUV with 7 seats, over 150 kW.":"Rodinné SUV so 7 miestami nad 150 kW.");
    countFilters();
  }
  window.addEventListener("pageshow",syncMode);
  function countFilters(){
    if (!$("filterCount") || !$("advanced")) return;
    const selected=[...$("advanced").querySelectorAll("input,select")].filter(el=>el.id!=="sort"&&!el.closest("[hidden]")&&el.value.trim());
    $("filterCount").textContent=selected.length?"("+selected.length+")":"";
  }

  function status(message, type = "") {
    $("status").className = ("status " + type).trim();
    $("status").textContent = message;
  }

  let unlimited = false, modeKnown = false;
  function usage(n, limit = 5, plan = "Free") {
    lastUsage=[n,limit,plan];
    modeKnown = true;
    unlimited = limit === null;
    if(en){
      $("usageCount").textContent=unlimited?"Test mode":(plan==="Pro"?"Pro · ":"")+
        (Number.isInteger(n)?n+" of "+limit+" left today":"Daily limit "+limit);
      return;
    }
    $("usageCount").textContent=unlimited?t("Testovací režim"):(plan==="Pro"?"Pro · ":"")+(Number.isInteger(n)?"Dnes zostáva "+n+" z "+limit:"Denný limit "+limit);
  }
  function resetView(){
    syncMode();
    clearResults();
    status("");modelList();countFilters();
  }

  async function checkMode() {
    try {
      const url = new URL(config.apiEndpoint || "/api/search", location.href);
      if (url.origin !== location.origin) return;
      url.searchParams.set("health","1");
      const res = await fetch(url,{cache:"no-store",signal:AbortSignal.timeout(5000)});
      const data = await res.json();
      if(res.ok&&data.ok&&Array.isArray(data.markets)&&data.markets.length>=2){
        marketList=data.markets.filter(m=>/^[a-z]{2}$/.test(m.scope)&&/^[A-Z]{3}$/.test(m.currency));
        updateMarkets();
      }
      if (!modeKnown && res.ok && data.ok) usage(undefined,data.unlimited === true ? null : data.dailyLimit);
    } catch { /* The next POST also reports the mode. */ }
  }

  function payload() {
    const filters = {};
    let invalid=null;
    for(const id of numeric){
      if(id==="maxMileage"&&!$("modeUsed").checked)continue;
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
      if(!valid||!Number.isFinite(n)||n<0||n===0&&id!=="maxMileage"){
        el.setCustomValidity(places?t("Zadaj kladné číslo. Môžeš použiť desatinnú čiarku."):t("Zadaj kladné celé číslo."));
        invalid??=el;
      }else filters[id]=n;
    }
    for(const [min,max] of [["minBudget","budget"],["power","maxPower"]]){
      if(filters[min]>filters[max]){
        $(max).setCustomValidity(t("Horná hranica musí byť aspoň taká vysoká ako dolná."));
        invalid??=$(max);
      }
    }
    if(invalid||!form.checkValidity()){
      if ($("advanced")) $("advanced").open=true;
      form.reportValidity();
      status(t("Skontroluj označené pole."), "error");
      return null;
    }
    for (const id of ["brand","model","drive","fuel","body","style","avoidBrands","transmission"]) {
      const value = $(id)?.value.trim()||"";
      if (value) filters[id === "avoidBrands" ? "avoid" : id] = value;
    }
    restoreQuery();
    const naturalLanguage=query.value.trim().slice(0,1000);
    filters.condition=$("modeUsed").checked?"used":"new";
    return {comparisonSize:3,reserve:true,naturalLanguage,filters,scope:market.value,currency:currency(),sort:$("sort")?.value||"recommended",similar:$("similar")?.checked===true};
  }

  function failure(message) {
    return Object.assign(new Error(message), { publicMessage: message });
  }

  async function accessToken(refresh) {
    if(!window.supabase?.createClient)throw failure(t("Prihlásenie je dočasne nedostupné. Skús to znova."));
    client ??= window.supabase.createClient(config.supabaseUrl, config.supabasePublishableKey || config.supabaseAnonKey,
      { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
    const result = await (refresh ? client.auth.refreshSession() : client.auth.getSession());
    if (result.error) throw failure(t("Prihlásenie sa nepodarilo obnoviť. Skús to znova o chvíľu."));
    if (result.data?.session?.access_token) return result.data.session.access_token;
    if (refresh) throw failure(t("Relácia vypršala. Obnov stránku."));
    const login = await client.auth.signInAnonymously();
    if (login.error || !login.data?.session?.access_token) throw failure(t("Prihlásenie sa nepodarilo. Skús to znova neskôr."));
    return login.data.session.access_token;
  }

  async function search(input, signal) {
    const endpoint = new URL(config.apiEndpoint || "/api/search", location.href);
    if (endpoint.origin !== location.origin) throw failure(t("Skontroluj nastavenie vyhľadávania."));
    for (let attempt = 0; attempt < 2; attempt++) {
      const token = await accessToken(attempt > 0);
      if(!signal.aborted)status(en?"Checking listings and prices…":"Overujem ponuky a ceny…");
      if (signal.aborted) throw failure(t("Čas vyhľadávania vypršal."));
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
        if (data?.code === "DAILY_LIMIT_REACHED") usage(0,data.dailyLimit,data.plan);
        const fallback = response.status === 504 ? t("Overovanie trvalo príliš dlho.") : t("Vyhľadávanie je dočasne nedostupné.");
        if(Number.isInteger(data?.remaining))usage(data.remaining,data.dailyLimit,data.plan);
        if(data?.code==="SLOW_DOWN")throw failure(t("Počkaj chvíľu a skús to znova."));
        if(data?.code==="DAILY_LIMIT_REACHED")throw failure(t("Denný limit si vyčerpal. Skús to zajtra."));
        if(response.status===401)throw failure(t("Obnov stránku a prihlás sa znova."));
        if(data?.code==="WEB_SEARCH_UNAVAILABLE")throw failure(t("Ponuky sú dočasne nedostupné."));
        if(data?.code==="CURRENCY_MISMATCH")throw failure(en?"Use the selected currency, "+currency()+".":"Použi menu zvoleného trhu ("+currency()+").");
        if(data?.code==="INVALID_MARKET")throw failure(en?"Market unavailable. Reload the page.":"Tento trh už nie je dostupný. Obnov stránku.");
        if(data?.refundError)throw failure((en?"Could not confirm credit restoration.":"Vrátenie pokusu sa nepodarilo potvrdiť.")+" ID "+(data.searchId||""));
        if(response.status===400)throw failure(t("Skontroluj zadanie a filtre."));
        if(response.status===422||/^(FILTER_|CURRENT_|FINAL_FILTER)/.test(data?.code))throw failure(t("Skús iný opis auta."));
        throw failure(fallback);
      }
      if(data?.scope!==input.scope||data?.currency!==input.currency)throw failure(t("Skús vyhľadávanie znova."));
      const cars=data?.cars;
      if(data?.outcome==="empty"&&Array.isArray(cars)&&cars.length===0&&Array.isArray(data.sources))return data;
      if(!Array.isArray(cars)||cars.length!==3||!["catalogue","verified"].includes(data.outcome)||
        cars.some(c=>c?.condition!==input.filters.condition||!c?.brand||!c.model||!(c.currentModelVerified===true||c.marketStatus===data.outcome&&data.outcome==="catalogue")||
         !c.sourceIds?.some(id=>data.sources?.some(s=>s.id===id&&secure(s.url))))||
        new Set(cars.map(c=>c.family)).size!==cars.length)
        throw failure(t("Skús vyhľadávanie znova."));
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

  // Preserve the very Image element that decoded successfully for each card.
  const readyImages=new WeakMap();
  function loadPhoto(url,signal,ms){
    return new Promise(resolve=>{
      if(signal.aborted||ms<=0)return resolve(null);
      const img=new Image();
      const finish=ok=>{
        clearTimeout(timer);
        signal.removeEventListener("abort",cancel);
        img.onload=img.onerror=null;
        if(!ok)img.removeAttribute("src");
        resolve(ok?img:null);
      };
      const cancel=()=>finish(false);
      const timer=setTimeout(cancel,ms);
      signal.addEventListener("abort",cancel,{once:true});
      img.referrerPolicy="no-referrer";
      img.decoding="async";
      img.onload=()=>finish(img.naturalWidth>=320&&img.naturalHeight>=160);
      img.onerror=cancel;
      img.src=url;
    });
  }
  // Once a high resolution image loads, don't wait for a slower backup host.
  async function bestPhotoPair(urls,signal,ms){
    if(signal.aborted||!urls.length)return [];
    const controller=new AbortController();
    const abort=()=>controller.abort();
    signal.addEventListener("abort",abort,{once:true});
    try{
      return await Promise.all(urls.map(async url=>{
        const img=await loadPhoto(url,controller.signal,ms);
        if(img?.naturalWidth>=900&&img.naturalHeight>=450)abort();
        return img;
      }));
    }finally{signal.removeEventListener("abort",abort)}
  }
  // Keep the original result only in memory. An image retry makes no
  // second search request and cannot change usage or the verified data.
  const retries=new WeakMap();
  async function preparePhotos(data,signal,expires=Date.now()+5*60000){
    if(!data.cars.length)return data;
    const reserve=Array.isArray(data.reserve)?data.reserve.slice(0,6):[];
    const queue=[...data.cars,...reserve];
    const accepted=[],seen=new Set(),used=new Set();
    const deadline=Date.now()+8200;
    async function check(c){
      if(!c?.stock||c.currency!==data.currency||(data.scope!=="eu"&&c.market!==data.scope.toUpperCase())||
         !Number.isFinite(c.priceAmount)||c.priceAmount<=0||c.condition!==data.cars[0].condition||!c.listingId||!c.dealer||!c.family||!c.brand||!c.model||
         !secure(c.priceSource)||!c.sourceIds?.some(id=>data.sources.some(s=>s.id===id&&s.url===c.priceSource))||
         !Array.isArray(c.imageCandidates))return;
      const urls=[...new Set(c.imageCandidates.filter(x=>x?.vehiclePhoto===true &&
        x.listingId===c.listingId && x.source===c.priceSource).map(x=>secure(x.url)).filter(Boolean))].slice(0,5);
      let best=null,quality=-1;
      // Leave some time for reserve candidates even if every image URL stalls.
      const cardLimit=Math.min(deadline,Date.now()+(reserve.length>3?2550:reserve.length?3900:7400));
      for(let i=0;i<urls.length&&Date.now()<cardLimit&&!signal.aborted;i+=2){
        const pair=urls.slice(i,i+2).filter(url=>!used.has(url));
        const images=await bestPhotoPair(pair,signal,Math.min(1950,cardLimit-Date.now()));
        for(const img of images){
          if(!img)continue;
          const ratio=img.naturalWidth/img.naturalHeight;
          const score=Math.min(img.naturalWidth,1600)*Math.min(img.naturalHeight,1000)/
             (1+Math.abs(Math.log(ratio/1.65)));
          if(score>quality){quality=score;best=img}
        }
        if(best?.naturalWidth>=900&&best.naturalHeight>=450)break;
      }
      if(best)return {c,img:best};
    }
    while(queue.length&&accepted.length<3&&!signal.aborted&&Date.now()<deadline){
      const checked=await Promise.all(queue.splice(0,3).map(check));
      for(const row of checked){
        if(accepted.length===3)break;
        if(!row||seen.has(row.c.family))continue;
        if(used.has(row.img.src)){queue.unshift(row.c);continue}
        readyImages.set(row.c,row.img);
        accepted.push(row.c);seen.add(row.c.family);used.add(row.img.src);
      }
    }
    if(accepted.length!==3){
      const empty={...data,cars:[],reserve:[],exactCount:0,hasMore:false,snapshot:null,
        outcome:"empty",coverage:"photos",emptyReason:"download",suggestions:[]};
      retries.set(empty,{data,expires});
      return empty;
    }
    const dates=new Set(accepted.map(c=>c.asOf));
    return {...data,cars:accepted,reserve:[],exactCount:data.inspiration?0:accepted.filter(c=>!c.difference).length,
      snapshot:dates.size===1?accepted[0].asOf:null,hasMore:data.hasMore&&data.total>=6};
  }
  function photo(car,wrap,actions,name){
    const img=readyImages.get(car);
    if(!img)throw failure(t("Skús vyhľadávanie znova."));
    img.alt=name+(car.trim?" · "+car.trim:"");
    wrap.replaceChildren(img);
  }
  const number = n => n.toLocaleString(locale, { maximumFractionDigits: 3 });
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
    return kw>0?number(kw)+" kW / "+Math.round(kw/0.73549875)+(en?" PS":" k"):null;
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

  const displayDate=s=>/^\d{4}-\d\d-\d\d$/.test(s)?new Date(s).toLocaleDateString(locale,{timeZone:"UTC"}):"";
  function card(c,i,sources,mixed){
    const a=node("article"),name=c.brand+" "+c.model;
    const frame=node("div","photo"),body=node("div","body"),links=node("div","links");
    a.append(frame,body);
    const diff=c.difference;
    const changes=[];
    if (diff?.field==="budget") changes.push(money(diff.overBudget??diff.overBudgetEUR??diff.value,c.currency)+(en?" over budget":" nad rozpočet"));
    if (diff?.belowPowerKw>0) changes.push(number(diff.belowPowerKw)+t(" kW pod minimom"));
    else if (diff?.field==="power") changes.push(t("Nižší výkon"));
    let badge=changes.join(" · ") || (c.alternativeBrand?t("Iná značka"):c.market||"");
    if(diff&&c.market)badge=c.market+" · "+badge;
    if(badge)body.append(node("strong","badge",badge));
    body.append(node("h3","",name));
    const sub=[c.trim,c.generation,c.modelYear?t("Modelový rok ")+c.modelYear:"",fact(c.body)].filter(known);
    if(sub.length)body.append(node("small","",sub.join(" · ")));
    const amount=Number.isFinite(c.priceAmount)?money(c.priceAmount,c.currency):price(c.price)||(/^\d+ (USD|GBP|JPY|CAD|AUD|CNY|INR|KRW|CHF|£)$/.test(c.price)?number(parseInt(c.price))+" "+c.price.split(" ")[1]:null);
    if(amount)body.append(node("div","price",amount));
    if(!c.stock&&c.priceNote)body.append(node("p","card-subtitle",c.priceNote));
    if(c.stale)body.append(node("strong","old-price",t("Posledná známa cena · ")+new Date(c.checkedAt).toLocaleString(locale,{dateStyle:"short",timeStyle:"short"})));
    const desc=[({used:t("Jazdené"),new:t("Nové"),demo:t("Predvádzacie")})[c.condition],c.productionYear?t("Výroba ")+c.productionYear:"",
       c.firstRegistration?t("V prevádzke od ")+c.firstRegistration:"",
      Number.isInteger(c.mileageKm)?number(c.mileageKm)+" km":""].filter(Boolean);
    if(desc.length)body.append(node("small","",desc.join(" · ")));
    const seller=[c.dealer||(!c.stock?t("Cenník"):""),c.city].filter(Boolean);
    if(seller.length)body.append(node("small","",seller.join(" · ")));
    const grid=(parent,fields)=>{
      const dl=node("dl");
      for(const [k,v] of fields)if(known(v))dl.append(node("dt","",k),node("dd","",fact(v)));
      if(dl.childElementCount)parent.append(dl);
    };
    grid(body,[[c.powerType?t("Výkon systému"):t("Výkon"),c.ps?c.power+" / "+c.ps+(en?" PS":" k"):power(c.power)],[t("Motor"),c.engine?.replace(/(\d) (\d{3}) cm³/g,"$1 $2 cm³")],[t("Palivo"),c.fuel],
      [t("Prevodovka"),c.transmission],[t("Pohon"),({FWD:t("Predný"),RWD:t("Zadný"),AWD:"4×4","4x4":"4×4","4x2":"4×2"})[c.drivetrain]||c.drivetrain],
      [t("Počet miest"),c.seats],[c.trunkLabel||t("Kufor"),unit(c.trunkLiters," l")],[t("Spotreba WLTP"),c.consumptionWltp],[t("Dojazd WLTP"),unit(c.rangeKm," km")]]);
    if(c.matchFacts?.length)body.append(node("p","match-facts",t("Podľa ponuky · ")+c.matchFacts.map(fact).join(" · ")));
    for(const text of c.matchWarnings||[])body.append(node("small","match-note",fact(text)));
    if(c.comfort)body.append(node("p","",c.comfort));
    const d=node("details");
    d.append(node("summary","",t("Ďalšie údaje")));
    grid(d,[[t("Dĺžka"),unit(c.lengthMm," mm")],[t("Šírka"),unit(c.widthMm," mm")],[t("Výška"),unit(c.heightMm," mm")],[t("Hmotnosť"),unit(c.weightKg," kg")],[t("Počet valcov"),c.cylinders],[t("Výroba"),c.production],[t("Rázvor"),unit(c.wheelbaseMm," mm")],[t("Krútiaci moment"),unit(c.torqueNm," Nm")],
      ["0 – 100 km/h",unit(c.sprint," s")],[t("Najvyššia rýchlosť"),unit(c.maxKmh," km/h")],[t("Emisie CO₂"),unit(c.co2," g/km")],
      [t("Nádrž"),unit(c.tankL," l")],[t("Brzdený príves"),unit(c.towKg," kg")],[t("Po sklopení sedadiel"),unit(c.foldedL," l")],
      [t("Kufor verzie so 6 alebo 7 miestami"),unit(c.catalogueBootLiters," l")]]);
    for(const text of [c.stock&&c.priceNote,c.trunkNote,c.maintenance])if(known(text))d.append(node("p","",text));
    if(d.childElementCount>1)body.append(d);
    const urls=new Set();
    function add(url,text){if(url&&!urls.has(url)){link(links,url,text);urls.add(url)}}
    add(c.configurator,t("Konfigurátor"));add(c.priceSource,c.stock?t("Ponuka predajcu"):t("Zdroj ceny"));add(c.officialUrl,t("Výrobca"));add(c.tech,t("Technický list"));add(c.serviceUrl,t("Servis"));
    const more=node("details"),refs=node("div","refs");
    for(const id of c.sourceIds||[]){
      const s=sources.get(id);
      if(s&&secure(s.url)&&!urls.has(s.url)){link(refs,s.url,t(s.title));urls.add(s.url)}
    }
    if(refs.childElementCount){more.append(node("summary","",t("Zdroje")),refs);body.append(more)}
    body.append(links);photo(c,frame,links,name);return a;
  }

  function ensureSlot(id,parent,before,css=""){
    if($(id))return $(id);
    const el=node("div",css);el.id=id;
    parent.insertBefore(el,before);return el;
  }
  ensureSlot("suggestions",results.parentNode,results,"examples");
  ensureSlot("marketLink",section,null);
  function display(index,scroll=true){

    const data=pages[index];
    const sources=new Map((data.sources||[]).map(s=>[s.id,s]));
    results.replaceChildren(...data.cars.map((c,i)=>card(c,i,sources,!data.snapshot)));
    const empty=data.outcome==="empty";
    $("resultsTitle").textContent=empty?(["limited","photos"].includes(data.coverage)?t("Skús vyhľadávanie znova"):t("Dostupnosť ponúk")):data.inspiration?t("Na inšpiráciu"):data.exactCount===0?t("Najbližšie alternatívy"):data.cars.length===1?t("Vybraný model"):
      data.exactCount<data.cars.length?t("Zhody a alternatívy"):data.specific?t("Verzie modelu"):index?t("Ďalšie ponuky"):t("Tvoje porovnanie");
    $("resultNotice").textContent=empty?
      (["limited","photos"].includes(data.coverage)?(data.coverage==="photos"?t("Chýba dostupná fotka konkrétneho vozidla."):t("Ponuky sa teraz nepodarilo načítať.")):data.moreSimilar?t("K dispozícii sú aj alternatívy."):data.suggestions?.length?t("Skús jednu z týchto zmien."):t("V preverených ponukách sme nenašli auto s vlastnou fotkou a požadovanými údajmi. Filtre sú voliteľné.")):
      (data.cars.some(c=>c.stale)?t("Výber zahŕňa posledné známe ceny."):data.aiRanked?t("Poradie podľa AI"):data.aiPlanned?t("Vyhľadávanie s AI"):t("Výber podľa parametrov"))+(data.snapshot&&!data.cars.some(c=>c.stale)?" · "+displayDate(data.snapshot):"");
    if(!empty&&data.inspiration)$("resultNotice").textContent=t("Výber pre inšpiráciu podľa dostupných ponúk.");
    else if(!empty&&data.partialText)$("resultNotice").textContent=t("Výber podľa rozpoznaných požiadaviek.");
    if(empty){
      const messages={
        insufficient:[t("Na porovnanie chýbajú ponuky"),
          (data.availableCount===1?t("Našli sme iba jednu z troch potrebných ponúk."):data.availableCount===2?
            t("Našli sme iba dve z troch potrebných ponúk."):t("Nepodarilo sa overiť tri vhodné ponuky."))+
          (data.missingSeats?t(" Ponuky bez potvrdeného počtu miest sme vynechali."):"")+t(" Skús upraviť filtre alebo zopakovať hľadanie neskôr.")],
        body:[t("Zatiaľ bez zhody"),t("Nenašli sme overenú ponuku pre tento výber. Požadovaný typ auta sme zachovali.")],
        photos:[t("Chýba fotka vozidla"),t("Našli sme vhodnú ponuku, ale fotku sme nevedeli priradiť ku konkrétnemu autu.")],
        download:[t("Fotky sa nenačítali"),t("Na porovnanie potrebujeme tri autá s fotkami. Skús znova načítať len fotografie.")],
        sources:[t("Ponuky sa nepodarilo overiť"),t("Z dostupných zdrojov sme teraz nezískali žiadnu overenú ponuku.")],
        alternatives:[t("Presná zhoda sa nenašla"),t("Máme ponuky mimo zadanej ceny alebo výkonu. Ostatné požiadavky zostávajú v platnosti.")]
      };
      if(Object.hasOwn(messages,data.emptyReason)){
        const [title,notice]=messages[data.emptyReason];
        $("resultsTitle").textContent=title;
        $("resultNotice").textContent=notice;
      }
      if(data.partialSources)$("resultNotice").textContent+=t(" Časť zdrojov je dočasne nedostupná.");
    }
    if(!en&&data.corrections?.length)$("resultNotice").textContent+=" · "+data.corrections.join(", ");
    const suggestions=$("suggestions");
    suggestions?.replaceChildren();
    const retryData=retries.get(data);
    if(empty&&suggestions&&retryData){
      showSaved(t("Znova načítať fotky bez ďalšieho pokusu"),retryData.data,retryData.expires);
    }
    function showSaved(title,record,expires){
      const load=node("button","example-chip",title);
      load.type="button";
      load.onclick=async()=>{
        if(busy||load.disabled)return;
        load.disabled=true;
        if(Date.now()>expires){
          load.textContent=t("Platnosť ponúk vypršala. Spusti nové vyhľadávanie.");
          return;
        }
        load.textContent=t("Načítavam fotografie…");
        try{
          const checked=await preparePhotos(record,new AbortController().signal,expires);
          if(pages[index]!==data||index!==pageNumber||busy)return;
          pages[index]=checked;
          display(index);
        }catch{
          load.disabled=false;
          load.textContent=title;
        }
      };
      suggestions.append(load);
    }
    if(data.refunded)$("resultNotice").textContent+=t(" Pokus sme ti vrátili.");
    else if(data.refundError)$("resultNotice").textContent+=t(" Vrátenie pokusu sa nepodarilo potvrdiť.");
    $("searchInfo").hidden=!data.searchId;
    $("searchInfo").open=false;
    if(data.searchId){
      const mode=data.similarApplied?t("Odchýlka ceny a výkonu najviac 10 %"):t("Bez cenových a výkonových výnimiek");
      $("searchMeta").textContent=mode+" · "+data.scope.toUpperCase()+" · "+data.currency+" · ID "+data.searchId;
    }
    if(suggestions&&data.moreSimilar&&$("similar")&&!$("similar").checked){
      const enable=node("button","example-chip",t("Povoliť odchýlku ceny a výkonu do 10 %"));
      enable.type="button";
      enable.onclick=()=>{if(!busy){$("similar").checked=true;resetView();findCars()}};
      suggestions.append(enable);
    }
    if(empty&&suggestions&&data.canSearchUsed&&$("modeNew").checked&&data.emptyReason!=="sources"){
      const used=node("button","example-chip",t("Vyhľadať jazdené · nový pokus"));
      used.type="button";
      used.onclick=()=>{
        if(busy)return;
        $("modeUsed").checked=true;
        resetView();
        findCars();
      };
      suggestions.append(used);
    }
    if(suggestions&&empty&&!retryData&&["limited","photos"].includes(data.coverage)){
      const retry=node("button","example-chip",t("Skúsiť znova"));
      retry.type="button";
      retry.onclick=()=>{if(!busy){resetView();findCars()}};
      suggestions.append(retry);
    }
    for(const hint of data.suggestions||[]){
      if(hint.key==="maxMileage"&&!$("modeUsed").checked)continue;
      if(!suggestions||!numeric.includes(hint.key)||!Number.isFinite(hint.value))continue;
      const el=$(hint.key);
      if(!el)continue;
      const apply=node("button","example-chip",hintLabel(hint));
      apply.type="button";
      apply.onclick=()=>{
        if(busy)return;
        el.value=String(hint.value);
        clearResults();countFilters();
        if(el.closest("details"))el.closest("details").open=true;
        el.focus();el.scrollIntoView({block:"center"});
      };
      suggestions.append(apply);
    }
    if(next)next.textContent=data.specific?t("Ďalšie verzie →"):t("Ďalšie ponuky →");
    if (prev) prev.hidden=index===0;
    const cached=index<pages.length-1;
    if (next) next.hidden=!cached&&!data.hasMore;
    if (nextHint) nextHint.textContent=next&&!cached&&data.hasMore&&!unlimited?t("Nové porovnanie využije jedno vyhľadávanie."):"";
    const slot=$("marketLink");
    slot?.replaceChildren();
    if(slot&&data.moreUrl==="https://www.autobazar.eu/vysledky-filter/cabrio/"){
      link(slot,data.moreUrl,t("Prehľad kabrioletov na Autobazar.EU ↗"));
      slot.append(node("small","",t("Externý prehľad zahŕňa aj jazdené autá a iné ceny.")));
    }else if(slot&&data.moreUrl&&secure(data.moreUrl).startsWith("https://www.skladoveauta.sk/")){
      link(slot,data.moreUrl,t("Ďalšie ponuky na skladoveauta.sk ↗"));
      slot.append(node("small","",t("Externá stránka môže zobraziť širší výber.")));
    }
    section.hidden=false;
    if(!scroll)return;
    $("resultsTitle").focus({preventScroll:true});
    section.scrollIntoView({block:"start",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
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
    if(navigator.onLine===false){status(en?"You are offline. Check your connection.":"Si offline. Skontroluj pripojenie.","error");return}
    busy=button.disabled=language.disabled=true;
    $("progress").hidden=false;
    form.setAttribute("aria-busy","true");
    const locked=Array.from(form.querySelectorAll("input,textarea,select,button")).filter(el=>!el.disabled);
    for(const el of locked)el.disabled=true;
    if (prev) prev.disabled=true;
    if (next) {
      next.disabled=true;
      next.textContent=more?t("Vyhľadávam…"):t("Ďalšie ponuky →");
    }
    label.textContent=t("Vyhľadávam…");
    if(!more){section.hidden=true;results.replaceChildren();pages=[];pageNumber=-1}
    status(en?"Checking your session…":"Overujem prihlásenie…");
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),49000);
    try{
      const timeout=new Promise((_,reject)=>controller.signal.addEventListener("abort",
        ()=>reject(failure(t("Skús vyhľadávanie ešte raz."))),{once:true}));
      const data=await Promise.race([search(more?{...input,skip}:input,controller.signal).then(r=>{
        if(!controller.signal.aborted&&r.cars.length)status(t("Načítavam fotografie…"));
        return preparePhotos(r,controller.signal);
      }),timeout]);
      status("");
      usage(data.remaining,data.dailyLimit,data.plan);
      if(JSON.stringify(payload())!==submitted){status(t("Zadanie sa zmenilo. Spusti nové vyhľadávanie."));return}
      if(more&&data.outcome==="empty"&&!retries.has(data)){
        pages[pageNumber].hasMore=false;
        if (next) next.hidden=true;
        if (nextHint) nextHint.textContent=t("Ďalšie tri ponuky sa nepodarilo overiť.")+
          (data.refunded?t(" Pokus sme ti vrátili."):data.refundError?t(" Vrátenie pokusu sa nepodarilo potvrdiť."):"");
        return;
      }
      lastInput=submitted;
      pages.push(data);
      pageNumber=pages.length-1;
      display(pageNumber);
    }catch(error){
      const message=error.publicMessage||t("Skontroluj pripojenie a skús to znova.");
      if(more && nextHint){status("");nextHint.textContent=message}
      else status(message,"error");
    }finally{
      clearTimeout(timer);
      for(const el of locked)el.disabled=false;
      if (prev) prev.disabled=false;
      if (next) {
        next.disabled=false;
        next.textContent=pages[pageNumber]?.specific?t("Ďalšie verzie →"):t("Ďalšie ponuky →");
      }
      busy=button.disabled=language.disabled=false;
      $("progress").hidden=true;
      form.removeAttribute("aria-busy");
      syncMode();
      label.textContent=t("Porovnať autá");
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
  if ($("productionFrom")) $("productionFrom").max=new Date().getUTCFullYear();
  if ($("year")) $("year").max = new Date().getUTCFullYear() + 1;
  form.addEventListener("input",event=>{
    if(event.target.name==="vehicleMode"){resetView();return}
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
    changeMarket();
    count();
    if (advanced) advanced.open=false;
    for (const id of numeric) $(id)?.setCustomValidity("");
  },0));
  if ($("similar")) $("similar").onchange=resetView;
  const defaultLanguage=/^(sk|cs)\b/i.test(navigator.language)?"sk":"en";
  setLanguage(stored("language",defaultLanguage));
  language.onchange=()=>{save("language",language.value);setLanguage(language.value)};
  let oldCurrency=currency();
  function changeMarket(){
    const changed=oldCurrency!==currency();
    oldCurrency=currency();
    if(changed)for(const id of ["minBudget","budget"]){$(id).value="";$(id).setCustomValidity("")}
    makes=[];options("brandList",[]);options("modelList",[]);
    updatePrices();resetView();
    if(changed)status(en?"Currency changed. Check your budget.":"Zmenila sa mena. Skontroluj rozpočet.");
  }
  market.addEventListener("change",changeMarket);
  resetView();checkMode();
  $("brand")?.addEventListener("focus",loadOptions);
  $("model")?.addEventListener("focus",loadOptions);
})();

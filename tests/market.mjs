import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const clock=Date.now,original=global.fetch;
Date.now=()=>Date.parse("2026-12-27T13:00:00Z");
test.after(()=>{Date.now=clock;global.fetch=original});
// A deployment may set lower provider caps or disable individual sources.
// Isolate the offline suite from those settings and from production credentials.
for(const key of Object.keys(process.env)){
 if(/^(?:CARMATCH_|SUPABASE_|UPSTASH_|KV_REST_|SERPER_|TAVILY_|GROQ_|OPENROUTER_)/.test(key))delete process.env[key];
}
Object.assign(process.env,{
 VERCEL_ENV:"production",SUPABASE_URL:"https://stub.invalid",SUPABASE_ANON_KEY:"mock",
 KV_REST_API_TOKEN:"",UPSTASH_REDIS_REST_TOKEN:"",KV_REST_API_URL:"",UPSTASH_REDIS_REST_URL:"",CARMATCH_ADS:"0",CARMATCH_AI:"1",CARMATCH_PRICELISTS:"0",CARMATCH_PORSCHE:"0",CARMATCH_STOCK:"1",CARMATCH_WEB_LOOKUP:"1",CARMATCH_FEED_URL:"",CARMATCH_FEED_URLS:"[]",
 GROQ_API_KEY:"",OPENROUTER_API_KEY:"",SERPER_API_KEY:"",TAVILY_API_KEY:""
});
const origin="https://www.skladoveauta.sk";
const page=key=>origin+"/testcar/"+key+"/";
const code=readFileSync(new URL("../api/search.js",import.meta.url),"utf8")+
 "\nexport {providerProblem,fordGallery,apRead,apCar,apDirectory,relatedOffers,repairIdentities,attachListingImages,chooseOffers,priorityForOffer,parseStockIndex,stockDetail,stockUrl,parsePowerKw,parseNumeric,normalizeInput,identityIndex,resolveNames,validateFilters,liveFilters,finalVehicle,loadRow,memo,adRecord,germanRows,filterHints,allowedPage,structuredPage,rankOffers};";
const lib=await import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));
const models=["Alba","Brio","Canto","Delta","Eden","Fenix"];
function summary(){
 return ["> Nové autá na Slovensku, stav k 2026-12-27. Ceny v EUR vrátane DPH.","## Testcar",...models.flatMap((m,i)=>{
   const url=page(m.toLowerCase());
   return ["### Testcar "+m,"Palivo: Benzín","Všetky ponuky: "+url,
     "- Testcar "+m+" 150 kW, "+(30500+i*500)+" €, Dealer: "+url+(i+1)+"-auto/"];
 })].join("\n");
}
function details(i,change=()=>{}){
 const m=models[i],url=page(m.toLowerCase())+(i+1)+"-auto/",price=30500+i*500;
 const data={"@type":"Car",brand:{name:"Testcar"},model:m,url,bodyType:"SUV",
   vehicleModelDate:"2026",vehicleTransmission:"Automatická",driveWheelConfiguration:"AWD",fuelType:"Gasoline",
   vehicleEngine:{enginePower:{unitCode:"KWT",value:150+i}},vehicleConfiguration:"Turbo "+(i+1),
   numberOfSeats:5,image:["https://foto.skladoveauta.sk/sk/cars/aa/abc"+i+".webp"],
   offers:{"@type":"Offer",url,availability:"https://schema.org/InStock",itemCondition:"https://schema.org/NewCondition",
   priceCurrency:"EUR",price,priceSpecification:{priceCurrency:"EUR",price,valueAddedTaxIncluded:true},
   seller:{name:"Test",address:{addressCountry:"SK"}}}};
 change(data);
 return '<script type="application/ld+json">'+JSON.stringify(data)+'</script><dl class="specs"><dt>Motor</dt><dd>2.0</dd></dl>';
}
async function run(t,config={}){
 const events={usage:0,refund:0,stock:0,paid:0,ai:0};
 const auth=process.env.GROQ_API_KEY=config.paid?"sk":"";
 process.env.SERPER_API_KEY=process.env.TAVILY_API_KEY=auth;
 const handler=(await import("../api/search.js?"+encodeURIComponent(t.name))).default;
 global.fetch=async(url,o)=>{
   if(url.endsWith("/auth/v1/user"))return Response.json({id:"test"});
   if(url.endsWith("/increment_search")){events.usage++;return Response.json({remaining:4})}
   if(url.endsWith("/refund_search")){events.refund++;return Response.json({refunded:config.refund!==false})}
   if(url.startsWith(origin+"/")){
     events.stock++;
     if(o.redirect!=="error"||o.headers.Authorization)throw Error("unsafe");
     if(config.down)throw Error("unavailable");
     if(url.endsWith("llms-full.txt"))return new Response(summary());
     const id=url.match(/(\d+)-auto\/$/);
     if(!id)return new Response('No list');
     return new Response(details(Number(id[1])-1,config.change));
   }
   if(url.includes("serper.dev")){events.paid++;return Response.json({message:"Not enough credits"},{status:400})}
   if(url.includes("tavily.com")){events.paid++;return Response.json({message:"This request exceeds your plan usage limit"},{status:432})}
   events.ai++;throw Error("unexpected");
 };
 const res={setHeader(){},status:status=>({json:x=>({...x,status})})};
 const post=(body={})=>handler({method:"POST",headers:{authorization:"Bearer test"},body},res);
 return {post,events,options:()=>handler({method:"GET",url:"/?options=1"},res)};
}
test("Dátum, mena a bezpečné adresy prehľadu",()=>{
 const dir=lib.parseStockIndex(summary());
 assert.equal(dir.models.length,6);
 assert.equal(dir.models[0].offers.length,1);
 for(const x of [summary().replace("2026-12-27","2026-11-27"),summary().replace("EUR","USD"),summary().replaceAll(origin,"https://www.skladoveauta.sk.invalid")])
   assert.equal(lib.parseStockIndex(x),null);
 for(const u of ["http://www.skladoveauta.sk/a/b/1-a/",origin+"/hladat/?q=abc",origin+"/a/b/1-x/?x=1",origin+"/a/b/1-x/#x","https://evil.invalid/a/b/1-x/","https://u@www.skladoveauta.sk/a/b/1-x/"])
   assert.equal(lib.stockUrl(u,"detail"),"");
});
test("Každá karta má samostatný dôkaz o cene s DPH, trhu a dostupnosti",()=>{
 const m=lib.parseStockIndex(summary()).models[0];
 const parse=(change)=>lib.stockDetail(details(0,change),m,m.offers[0]);
 assert.equal(parse().price,"30500 €");
 for(const bad of [
   d=>d.offers.priceCurrency="GBP",d=>d.offers.priceSpecification.valueAddedTaxIncluded=false,
   d=>d.offers.price=1,d=>d.offers.availability="https://schema.org/PreOrder",
   d=>d.offers.itemCondition="https://schema.org/UsedCondition",d=>d.model="Alba Cross",
   d=>d.offers.seller.address.addressCountry="CZ",d=>d.brand.name="Other",d=>d.url="https://example.invalid"
 ])assert.equal(parse(bad),null);
 assert.equal(parse(d=>d.image=["https://bad.invalid/q.webp"]).image,undefined);
 assert.equal(parse(d=>d.vehicleEngine.enginePower.unitCode="PS").power,undefined);
 assert.equal(parse(d=>d.fuelType="elektro").fuel,"Elektrické");
});
test("Bez textu – nová značka, dva rozsahy, pohon, palivo a iné filtre. Ďalšie tri bez duplicít",async t=>{
 const {post,events,options}=await run(t);
 const a=await options();
 assert.equal(events.usage,0);assert.equal(events.stock,1);
 assert.equal(a.makes.find(m=>m.brand==="Testcar").models.length,6);
 const filters={brand:"Testcar",availability:"stock",fuel:"Benzín",drive:"4x4",body:"SUV",seats:5,
   year:2026,minBudget:"30 000",budget:"34 000",power:150,maxPower:160,transmission:"Automat"};
 const first=await post({filters,sort:"price"});
 assert.equal(first.status,200);assert.equal(first.cars.length,3);assert.equal(first.hasMore,true);
 assert.deepEqual(first.cars.map(c=>c.model),models.slice(0,3));
 for(const c of first.cars){
   lib.validateFilters([c],lib.normalizeInput({filters}).filters);
   assert(c.stock&&c.imageCandidates[0].url&&first.sources.some(s=>s.id===c.sourceIds[0]&&s.url===c.priceSource));
 }
 const second=await post({filters,skip:first.cars.map(c=>c.family),sort:"price"});
 assert.deepEqual(second.cars.map(c=>c.model),models.slice(3));
 assert.equal(second.hasMore,false);
 assert.deepEqual(events,{usage:2,refund:0,stock:7,paid:0,ai:0});
});
test("Chýbajúci výkon sa nedopočíta z názvu ani z inej ponuky",async t=>{
 const {post,events}=await run(t,{change:d=>delete d.vehicleEngine});
 const x=await post({filters:{brand:"Testcar",availability:"stock",power:110}});
 assert.equal(x.outcome,"empty");assert.deepEqual(x.cars,[]);assert.equal(x.refunded,true);
 assert.equal(events.usage,1);assert.equal(events.refund,1);
});
test("Dve súbežné vyhľadávania zdieľajú len verejné dáta, počítadlá sú oddelené",async t=>{
 const {post,events}=await run(t);
 const [a,b]=await Promise.all([post({query:"Testcar Alba"}),post({filters:{brand:"Testcar",model:"Alba"}})]);
 for(const r of [a,b]){assert.deepEqual(r.cars.map(c=>c.name),["Testcar Alba"]);assert.equal(r.refunded,true)}
 assert.deepEqual(events,{usage:2,refund:2,stock:3,paid:0,ai:0});
});
test("Neplatné čísla, rozsahy a požiadavky sa odmietnu pred odpočítaním",async t=>{
 const {post,events}=await run(t);
 for(const body of [{filters:{budget:"25abc"}},{filters:{maxPower:130,power:150}},{filters:{minBudget:40000,budget:20000}},
    {filters:{availability:"fake"}},{filters:{fuel:"Benzín"},skip:"x"},{query:"SUV",sort:"random"},{filters:{length:"1..2"}},{}]){
   assert.equal((await post(body)).status,400);
 }
 assert.equal(events.usage,0);assert.equal(events.stock,0);
});
test("Doplnkové rozmery, dojazd a kombinovaná spotreba sa čítajú z jedného auta",()=>{
 const m=lib.parseStockIndex(summary()).models[0];
 const fields=[["Dĺžka","4 875 mm"],["Objem batožinového priestoru","505 l"],["Dojazd WLTP","486 km"],
 ["Brzdený príves","1 600 kg"],["Kombinovaná spotreba WLTP","5,5 – 6,4 l/100 km"]];
 const html=details(0).replace("</dl>",fields.map(([k,v])=>"<dt>"+k+"</dt><dd>"+v+"</dd>").join("")+"</dl>");
 const c=lib.stockDetail(html,m,m.offers[0]);
 assert.equal(c.trunkLiters,505);assert.equal(c.towKg,1600);assert.equal(c.lengthMm,4875);
 assert.equal(c.rangeKm,486);assert.equal(c.consumptionWltp,"5,5 – 6,4 l/100 km");
 assert.throws(()=>lib.validateFilters([c],{maxConsumption:6.3}));
 lib.validateFilters([c],{maxConsumption:6.4,minRange:486,minTow:1600,length:4.875,trunk:505});
});
test("Aj čisto skladové hľadanie ponúkne tri alternatívy pri nulovej presnej zhode", async t=>{
 const {post,events}=await run(t);
 const filters={brand:"Testcar",body:"SUV",availability:"stock",budget:30000,power:165};
 const a=await post({filters,similar:false});
 assert.equal(a.cars.length,0);
 const b=await post({filters,similar:true});
 assert.equal(b.cars.length,3);
 assert.equal(b.exactCount,0);
 assert.equal(new Set(b.cars.map(c=>c.model)).size,3);
 for(const c of b.cars){
   assert(c.stock&&c.image&&c.brand==="Testcar");
   assert.equal(c.difference.overBudgetEUR,lib.parseNumeric(c.price)-filters.budget);
   assert.equal(c.difference.belowPowerKw,filters.power-lib.parsePowerKw(c.power));
 }
 assert.equal(events.paid,0);
 assert.equal(events.ai,0);
});
test("Skladový zdroj môže používať objekt obrázka aj reťazec s parametrami",()=>{
 const m=lib.parseStockIndex(summary()).models[0];
 const src="https://foto.skladoveauta.sk/sk/cars/aa/abc.webp?width=1280";
 const second="https://foto.skladoveauta.sk/sk/models/b/front.jpg";
 const parse=image=>lib.stockDetail(details(0,d=>{d.image=image}),m,m.offers[0]);
 assert.equal(parse({contentUrl:src}).image,src);
 assert.deepEqual(parse([src,{url:src},{contentUrl:second}]).imageCandidates.map(i=>i.url),[src]);
 for(const bad of [src.replace(".sk/",".sk.example/"),src.replace("https:","http:"),src.replace("/sk/cars/","/services/"),src.replace(".webp",".svg")]){
   assert.equal(parse({url:bad}).image,undefined);
 }
});
test("Skladová ponuka bez poľa image nepoužije všeobecné metadáta",()=>{
 const entry=lib.parseStockIndex(summary()).models[0];
 const html=details(0,d=>{delete d.image});
 const img="https://foto.skladoveauta.sk/sk/cars/ab/exterior.webp";
 const parse=meta=>lib.stockDetail(meta+html,entry,entry.offers[0]);
 const car=parse('<meta content="'+img+'?width=1280&amp;h=720" property="og:image">');
 assert.equal(car.image,undefined);
 assert.equal(car.imageCandidates,undefined);
 assert.equal(parse('<meta name="twitter:image" content="'+img+'">').image,undefined);
 for(const bad of [img.replace("exterior","interior"),img.replace("exterior","logo"),img.replace(".sk/",".sk.bad/"),img.replace("https:","http:")]){
   assert.equal(parse('<meta property="og:image" content="'+bad+'">').image,undefined);
 }
});
test("Vyčerpané služby nespôsobia 503 a nezoberú pokus",async t=>{
 const {post,events}=await run(t,{paid:true,down:true});
 for(const budget of [45000,45002]){
  const res=await post({filters:{brand:"Testcar",budget}});
  assert.equal(res.status,200);assert.equal(res.outcome,"empty");assert(res.refunded);
 }
 assert.equal(events.paid,2);assert.equal(events.refund,2);
});
test("AI iba zoradí výsledky. Nevymyslí cenu ani nové auto.",async t=>{
 const {post}=await run(t,{paid:true});
 const fake=global.fetch;
 global.fetch=async (url,o)=>url.includes("groq.com")?Response.json({choices:[{message:{content:JSON.stringify({models:[
  {brand:"Fake",model:"Nil",price:1},{brand:"Testcar",model:"Fenix",price:3}]})}}]}):fake(url,o);
 const r=await post({query:"Rodinné SUV do 35 000 eur"});
 assert.equal(r.status,200);assert.equal(r.cars.length,3);assert.equal(r.cars[0].model,"Fenix");
 assert.equal(r.cars[0].price,"33000 €");assert(r.cars.every(c=>c.brand==="Testcar"));
});
test("Webové výsledky bez identifikátora vozidla nepoužijú všeobecný obrázok",async t=>{
 process.env.CARMATCH_PARTNER_HOSTS="predajca.example";
 const {post}=await run(t,{down:true,paid:true});
 const fake=global.fetch, link="https://predajca.example/sk/nove/alba";
 const page=details(0,x=>{x.brand.name="Zeta";x.name="Zeta Alba";x.url=link;x.offers.url=link;x.image="https://predajca.example/auto.jpg"});
 global.fetch=async (url,o)=>{
   if(url.includes("serper.dev"))return Response.json({organic:[{link,title:"Auto za 1 €"},{link:"https://other.example/new"}]});
   if(url===link)return new Response(page);
   return fake(url,o);
 };
 const a=await post({filters:{brand:"Zeta",model:"Alba",budget:32000}});
 assert.equal(a.cars.length,0);assert.equal(a.coverage,"photos");
 delete process.env.CARMATCH_PARTNER_HOSTS;
});
test("Neplatná relácia nevolá web ani počítadlo",async t=>{
 const {post,events}=await run(t);
 const fake=global.fetch;
 global.fetch=async(url,o)=>url.endsWith("/user")?Response.json({},{status:401}):fake(url,o);
 assert.equal((await post({query:"auto"})).status,401);
 assert.equal(events.usage,0);assert.equal(events.stock,0);
});
test("Dve inštancie si cez simulovaný Redis zdieľajú dopyt na poskytovateľa, nie účty",async t=>{
 const env={...process.env};t.after(()=>{process.env=env});
 Object.assign(process.env,{UPSTASH_REDIS_REST_URL:"https://cache.example/",UPSTASH_REDIS_REST_TOKEN:"mock",
   CARMATCH_STOCK:"0",CARMATCH_PRICELISTS:"0",CARMATCH_PORSCHE:"0",GROQ_API_KEY:"mock",SERPER_API_KEY:"",TAVILY_API_KEY:""});
 const first=(await import("../api/search.js?alpha")).default;
 const second=(await import("../api/search.js?beta")).default;
 const kv=new Map();
 let ai=0,auth=0,quota=0;
 global.fetch=async (url,o)=>{
   if(url==="https://cache.example/"){
     const [action,a,b,k,x,v]=JSON.parse(o.body);
     let result;
     if(action==="GET")result=kv.get(a)??null;
     if(action==="SET"){
       if(k==="NX"&&kv.has(a))result=null;else {kv.set(a,b);result="OK"}
     }
     if(action==="EVAL"){
       if(b===1){result=(kv.get(k)||0)+1;kv.set(k,result)}
       else if(b===2){assert.equal(kv.get(k),v);kv.set(x,JSON.parse(o.body)[6]);kv.delete(k);result=1}
     }
     assert(!o.body.includes("user-secret"));
     return Response.json({result});
   }
   if(url.endsWith("/user")){auth++;return Response.json({id:o.headers.Authorization})}
   if(url.endsWith("/increment_search")){quota++;return Response.json({remaining:4})}
   if(url.endsWith("/refund_search"))return Response.json({refunded:true});
   if(url.includes("groq.com")){ai++;return Response.json({choices:[{message:{content:'{"models":[]}'}}]})}
   throw Error("offline");
 };
 const ask=(fn,id)=>fn({method:"POST",headers:{authorization:"Bearer user-secret-"+id},body:{query:"Športové SUV"}},
   {setHeader(){},status(s){this.s=s;return this},json(x){return {...x,status:this.s}}});
 const replies=await Promise.all([ask(first,1),ask(second,2)]);
 assert(replies.every(x=>x.status===200&&x.refunded===true));
 assert.equal(ai,1);assert.equal(auth,2);assert.equal(quota,2);
});

// v79. No real network, no production quotas.
const sample=(override={})=>({brand:"Testcar",model:"Alba",trim:"Sport",engine:"2.0",fuel:"Benzín",seats:5,body:"SUV",
 drivetrain:"4x4",transmission:"Automatická",priceEUR:30000,powerKw:150,currency:"EUR",market:"SK",
 condition:"used",productionYear:2023,modelYear:2024,mileageKm:20000,finalPrice:true,
 seller:"Dealer SK",listingId:"SE1",photoScope:"vehicle",priceSource:"https://dealer.example/sk/se1",
 photoSource:"https://dealer.example/sk/se1",image:"https://dealer.example/se1.webp",...override});
const vehicle=o=>lib.loadRow(sample(o),"2026-12-27");
const request=(args,rows)=>{
 const input=lib.liveFilters(args);
 lib.resolveNames(input,lib.identityIndex(rows));
 return input;
};
test("Samostatné filtre pre jazdené, kilometre, rok výroby a modelový rok",()=>{
 const rows=[vehicle(),vehicle({mileageKm:30000}),vehicle({productionYear:2022}),vehicle({condition:"demo"}),vehicle({modelYear:2023})];
 const input=request({filters:{condition:"used",productionFrom:2023,year:2024,maxMileage:20000}},rows);
 assert.deepEqual(rows.map(c=>!!lib.rankOffers(input,true,[c])),[true,false,false,false,false]);
 const auto=lib.liveFilters({query:"Jazdené SUV od roku 2021 do 100 tisíc km do 35 000 €"});
 assert.equal(auto.filters.budget,35000);assert.equal(auto.filters.productionFrom,2021);
 assert.equal(auto.filters.maxMileage,100000);assert.equal(auto.filters.condition,"used");
 assert.equal(lib.liveFilters({query:"Jazdené auto do 30 000 km"}).filters.budget,undefined);
 assert.equal(lib.liveFilters({filters:{maxMileage:0}}).filters.maxMileage,0);
 assert.throws(()=>lib.liveFilters({filters:{condition:"any"}}));
 assert.throws(()=>lib.liveFilters({filters:{maxMileage:0.5}}));
});
test("Bez ceny, pri splátke, bez predajcu, mimo EÚ alebo po predaji sa ponuka vyradí",()=>{
 for(const bad of [{priceEUR:0},{priceEUR:null},{currency:"USD"},{priceType:"monthly"},{market:"CH"},{seller:""},
  {sold:true},{available:false},{listingId:""},{mileageKm:null},{finalPrice:false},{vatIncluded:false}]){
   assert.equal(vehicle(bad),null,JSON.stringify(bad));
 }
});
test("Iba fotka konkrétneho auta v správnom inzeráte",()=>{
 const car=vehicle();assert.equal(car.imageCandidates[0].listingId,"SE1");
 assert.equal(car.imageCandidates[0].vehiclePhoto,true);
 for(const bad of [{photoScope:"model"},{photoSource:"https://dealer.example/sk/se2"},{image:"https://dealer.example/models/img.jpg"},{image:"https://dealer.example/logo.png"}]){
  assert.equal(vehicle(bad).image,undefined);
 }
});
test("Konkrétny model má až tri verzie, bez opakovania tej istej výbavy u dvoch predajcov",()=>{
 const rows=[vehicle(),vehicle({priceEUR:29000,seller:"Dealer 2",listingId:"SE2"}),vehicle({trim:"Comfort"}),vehicle({trim:"Plus"}),vehicle({model:"Beta"})];
 for(const args of [{filters:{brand:"Testcar",model:"Alba"}},{query:"Testcar Alba"}]){
   const r=lib.rankOffers(request(args,rows),true,rows);
   assert.equal(r.specific,true);assert.equal(r.cars.length,3);assert.equal(new Set(r.cars.map(c=>c.trim)).size,3);
   assert(r.cars.every(c=>c.model==="Alba"));
 }
 assert.equal(lib.rankOffers(request({query:"Rodinné SUV"},rows),true,rows).cars.length,2);
});
test("Výslovné radenie podľa ceny naprieč trhmi a prednosť SK pri odporúčaniach",()=>{
 const rows=[vehicle(),vehicle({model:"Beta",market:"DE",priceEUR:20000}),
  vehicle({model:"Delta",priceEUR:30100,powerKw:149}),vehicle({model:"Epsilon",priceEUR:60000}),
  vehicle({model:"Gama",seats:4})];
 const input=request({filters:{seats:5,power:150,budget:30000},sort:"price"},rows);
 const r=lib.rankOffers(input,true,rows);
 assert.deepEqual(r.cars.map(c=>c.model),["Beta","Alba","Delta"]);
 assert.equal(lib.rankOffers({...input,sort:"recommended"},true,rows).cars[0].model,"Alba");
 assert.equal(r.cars[2].difference.overBudgetEUR,100);assert.equal(r.cars[2].difference.belowPowerKw,1);
 const strict=lib.rankOffers(input,false,rows);
 assert.equal(strict.cars.length,2);
 assert(lib.filterHints(input,rows,strict,false).some(x=>x.key==="seats"&&x.value===4));
});
test("Výpadok zachová čas poslednej ceny najviac 24 hodín. Vyradenie ju zruší",async()=>{
 const saved=Date.now,base=saved();let now=base;
 Date.now=()=>now;
 try{
  for(const key of ["fail","removed","expired"]){
   now=base;
   const call=work=>lib.memo("test-"+key,300,work,{prices:true});
   const fresh=await call(async()=>vehicle());assert.equal(fresh.stale,false);
   now+=301000;
   const fail=async()=>{throw Object.assign(Error("HTTP"),{status:503})};
   const old=await call(fail);
   assert.equal(old.checkedAt,fresh.checkedAt);assert(old.stale);
   now+=60000;
   if(key==="removed"){assert.equal(await call(async()=>null),null);now+=60000;assert.equal(await call(fail),null)}
   if(key==="expired"){now=base+86400000;assert.equal(await call(fail),null)}
   if(key==="fail")assert.equal(await call(async()=>{throw Object.assign(Error("HTTP"),{status:404})}),null);
  }
 }finally{Date.now=saved}
});
test("Inzerát s jasnou cenou a profesionálnym predajcom, bez prenesenia mesačnej splátky",()=>{
 const page="<title>Porsche 911 Carrera za 123 000 € | Autobazar.EU</title><div>Porsche Osobné vozidlá</div><a>911</a> 2020 <h1>Porsche 911 Carrera</h1>id: 456 (Ab1) 123 000 € Splátka 200 € Žilinský kraj Auto Firma Základné údaje: Benzín Palivo Cabrio Karoséria 1/2020 Rok výroby 8-st. automatická Prevodovka 283 kW (385 PS) Výkon 55 900 km Kilometre 4x4 Pohon 2 (4 miesta) Dvere Stav vozidla: 1. majiteľ STK Používané <h2>Auto Firma</h2>Profesionálny predajca";
 const url="https://www.autobazar.eu/detail/porsche-911-carrera/Ab1/";
 const car=lib.adRecord(page,url);
 assert.equal(car.price,"123000 €");assert.equal(car.mileageKm,55900);
 assert.equal(car.condition,"used");assert.equal(car.seats,4);
 assert.equal(lib.adRecord(page.replace("Profesionálny predajca",""),url),undefined);
 assert.equal(lib.adRecord(page.replace("123 000","120 000"),url),undefined);
});
test("Nemecká ponuka neoznačí prvú registráciu za rok výroby",()=>{
 const de='<h2>Porsche 911 Turbo S (992 I)</h2>Porsche Approved Gebrauchtwagen Benzin 93.210 km 02/2021 478 kW / 650 PS Allradantrieb PDK (Automatik) 163.900 € inkl. MwSt. <a href="/de/de-DE/details/porsche-911-turbo-s-abc">Details</a>Porsche Zentrum Frankfurt';
 const [a]=lib.germanRows(de);
 assert.equal(a.market,"DE");assert.equal(a.price,"163900 €");assert.equal(a.productionYear,undefined);
 assert.equal(a.mileageKm,93210);assert.equal(a.power,"478 kW");
 assert.equal(lib.germanRows(de.replace("inkl.","zzgl.")).length,0);
});
test("Vyšší limit potvrdzuje server, klient ho nemôže nastaviť. Bez zapnutia služieb sa kľúče nepoužijú",async()=>{
 const env={...process.env};
 try{
  Object.assign(process.env,{UPSTASH_REDIS_REST_TOKEN:"",UPSTASH_REDIS_REST_URL:"",CARMATCH_AI:"0",CARMATCH_PRO_DAILY:"25",CARMATCH_WEB_LOOKUP:"0",GROQ_API_KEY:"stub",SERPER_API_KEY:"stub",TAVILY_API_KEY:"stub"});
  const handler=(await import("../api/search.js?pro-tests")).default;
  let quota=0,unexpected=0;
  global.fetch=async (url,options)=>{
   if(url.includes("/auth/v1/user"))return Response.json({id:"A",app_metadata:options.headers.Authorization==="Bearer yes"?{carmatch_pro_until:"2027-01-02T00:00:00Z"}:{},user_metadata:{carmatch_pro_until:"2030-01-01"}});
   if(url.includes("increment_search")){quota=JSON.parse(options.body).daily_limit;return Response.json({remaining:quota-1})}
   if(url.includes("refund_search"))return Response.json({refunded:true});
   if(url.startsWith(origin+"/"))return new Response("");
   ++unexpected;throw Error("unexpected");
  };
  for(const token of ["no","yes","no"]){
   const res=await handler({method:"POST",headers:{authorization:"Bearer "+token},body:{query:"Testcar SUV",plan:"Pro",dailyLimit:400}},
    {setHeader(){},status:status=>({json:x=>({...x,status})})});
   assert.equal(res.status,200);assert.equal(quota,token==="yes"?25:5);assert.equal(res.dailyLimit,quota);
  }
  assert.equal(unexpected,0);
 }finally{process.env=env}
});

test("Viaceré fotografie z rovnakej ponuky bez všeobecných obrázkov a duplicít",()=>{
 const c=vehicle({photos:["https://dealer.example/se1.webp","https://dealer.example/sk/se1b.jpg","https://dealer.example/models/img.jpg"]});
 assert.equal(c.imageCandidates.length,2);
 assert(c.imageCandidates.every(x=>x.source===c.priceSource&&x.listingId===c.listingId));
});
test("Filtre majú prednosť aj pri nulovom nájazde a zakážu protichodné nastavenia",()=>{
 const f=lib.liveFilters({query:"Jazdené auto do 35 000 km",filters:{condition:"new",maxMileage:0}}).filters;
 assert.equal(f.condition,"new");assert.equal(f.maxMileage,0);
 assert.throws(()=>lib.liveFilters({filters:{condition:"demo",availability:"list"}}));
});

const cabrioQuery="Chcem nový športový kabriolet na víkendy, s výkonom nad 150 koní a kvalitným motorom do 50000 eur";
test("Karoséria má pri kontrole prednosť pred cenou a výkonom",()=>{
 const f=lib.liveFilters({query:cabrioQuery});
 for(const title of ["Roadster","Cabrio","Convertible","Cabriolet"])
   assert.ok(lib.priorityForOffer({model:title},{title:"90 kW",hintPrice:70000},f)>
    lib.priorityForOffer({model:"Sedan"},{title:"200 kW",hintPrice:25000},f));
});
test("Údaje z JSON-LD grafu a číselné ceny v texte",()=>{
 const m=lib.parseStockIndex(summary()).models[0];
 const html=details(0,d=>{d.offers.price=d.offers.priceSpecification.price="30500.00";d.bodyType="Roadster"})
   .replace('>{"@type"', '>{"@graph":[{"@type"').replace("</script>","]}</script>");
 assert.equal(lib.stockDetail(html,m,m.offers[0]).body,"Kabriolet");
});
test("Zriedkavá karoséria až po 12 lacnejších ponukách inej karosérie",async t=>{
 const initial=models.slice();
 const oldStock=process.env.CARMATCH_STOCK;process.env.CARMATCH_STOCK="1";t.after(()=>process.env.CARMATCH_STOCK=oldStock);
 t.after(()=>{models.splice(0,models.length,...initial);global.fetch=original});
 models.splice(0,models.length,...Array.from({length:15},(_,i)=>"Testmodel"+String.fromCharCode(65+i)));
 const index=summary().replace(/(Testmodel[MNO]) 150 kW, \d+/g,"$1 Roadster 160 kW, 55000");
 const {post}=await run(t);
 const fallback=global.fetch;
 global.fetch=async(url,o)=>{
   if(url.endsWith("llms-full.txt"))return new Response(index);
   const id=Number(url.match(/(\d+)-auto\/$/)?.[1]);
   if(id>=13)return new Response(details(id-1,d=>{
     d.bodyType="Roadster";
     d.offers.price=d.offers.priceSpecification.price=55000;
   }));
   return fallback(url,o);
 };
 const a=await post({naturalLanguage:cabrioQuery,similar:true});
 assert.equal(a.cars.length,3);
 assert.ok(a.cars.every(c=>c.body==="Kabriolet"&&c.difference.overBudgetEUR===5000));
 assert.equal(a.exactCount,0);
});
test("AI zoradí iba doložené ponuky, neprepíše výkon, cenu ani URL",async t=>{
 const old={...process.env};
 t.after(()=>Object.assign(process.env,old));
 Object.assign(process.env,{CARMATCH_AI:"1",CARMATCH_STOCK:"1",CARMATCH_WEB_LOOKUP:"0",CARMATCH_ADS:"0",UPSTASH_REDIS_REST_TOKEN:"",UPSTASH_REDIS_REST_URL:""});
 const {post}=await run(t,{paid:true});
 const fake=global.fetch;
 let calls=0;
 global.fetch=async(url,o)=>{
   if(!url.includes("groq.com"))return fake(url,o);
   const payload=JSON.parse(JSON.parse(o.body).messages[1].content);
   if(!payload.table)return Response.json({choices:[{message:{content:'{"models":[]}'}}]});
   calls++;
   assert.ok(payload.table.every(c=>c.priceEUR>=30500&&c.powerKw>=150&&!c.priceSource));
   return Response.json({choices:[{message:{content:JSON.stringify({order:payload.table.map(c=>c.id).reverse(),price:1,url:"https://bad.invalid",power:900})}}]});
 };
 const r=await post({filters:{body:"SUV"},reserve:true});
 assert.equal(calls,1);assert.equal(r.aiRanked,true);
 assert.equal(r.cars.length,3);assert.equal(r.reserve.length,3);
 assert.equal(r.cars[0].model,"Fenix");
 assert.equal(r.cars[0].price,"33000 €");assert.equal(r.cars[0].power,"155 kW");
 assert.ok(r.cars[0].priceSource.startsWith(origin));
});
test("Auto bez fotky nahradí ďalšie auto, filtre zostanú zachované",async t=>{
 const old={...process.env};
 t.after(()=>Object.assign(process.env,old));
 Object.assign(process.env,{CARMATCH_STOCK:"1",CARMATCH_ADS:"0",UPSTASH_REDIS_REST_TOKEN:"",UPSTASH_REDIS_REST_URL:""});
 const {post}=await run(t,{change:c=>{if(c.model==="Alba")delete c.image}});
 const r=await post({query:"SUV do 35 000 €",reserve:true});
 assert.equal(r.cars.length,3);
 assert.equal(r.reserve.length,2);
 assert.ok([...r.cars,...r.reserve].every(c=>c.model!=="Alba"&&c.image&&c.body==="SUV"));
 const a=await post({query:"SUV do 29 000 €",similar:false});
 assert.ok(a.moreSimilar);assert.equal(a.cars.length,0);
});
test("Fotografia patrí rovnakej ponuke s identifikátorom, cenou a modelom",()=>{
 const url="https://dealer.example/alba/21";
 const c={brand:"Testcar",model:"Alba",priceSource:url,price:"25000 €",listingId:"21",dealer:"Firma",stock:true};
 const x={"@type":"Car",name:"Testcar Alba",url,sku:"21",offers:{price:25000,url},image:"https://dealer.example/alba/21.jpg"};
 const attach=diff=>lib.attachListingImages(c,'<script type="application/ld+json">'+JSON.stringify({...x,...diff})+'</script>');
 assert.equal(attach({}).image,x.image);
 for(const diff of [{name:"Testcar Brio"},{url:url+"2"},{offers:{price:10000,url}},{image:"https://dealer.example/logo.png"},{sku:null}])assert.equal(attach(diff).image,undefined);
});

test("Nejasný text ponúkne inšpiráciu, preklepy a šum nezrušia filtre",async t=>{
 const old={...process.env};
 t.after(()=>Object.assign(process.env,old));
 Object.assign(process.env,{CARMATCH_STOCK:"1",CARMATCH_ADS:"0",CARMATCH_AI:"0",UPSTASH_REDIS_REST_TOKEN:"",UPSTASH_REDIS_REST_URL:""});
 const {post}=await run(t);
 const a=await post({naturalLanguage:"qzzzx4 ???"});
 assert.equal(a.cars.length,3);assert.ok(a.inspiration);assert.equal(a.exactCount,0);assert.ok(a.refunded);
 const b=await post({naturalLanguage:"abc123 neviem čo",filters:{body:"SUV",budget:31000}});
 assert.equal(b.cars.length,2);
 assert.ok(b.cars.every(c=>c.body==="SUV"&&lib.parseNumeric(c.price)<=31000&&c.image));
 const c=await post({naturalLanguage:"rodine svu s avtomat do 32000 eur",filters:{budget:31000}});
 assert.equal(c.cars.length,2);assert.ok(c.corrections.length>=2);
 const d=await post({query:"Testcar Fenxi"});
 assert.deepEqual(d.cars.map(c=>c.model),["Fenix"]);
 const e=await post({query:"qzzzx4",filters:{brand:"Testacr",model:"Fenxi"}});
 assert.deepEqual(e.cars.map(c=>c.model),["Fenix"]);
});
test("Preklep značky a modelu, vylúčená značka a čísla",()=>{
 const index=lib.identityIndex([{brand:"Škoda",model:"Octavia"},{brand:"Toyota",model:"Corolla"}]);
 const parse=query=>{const x=lib.liveFilters({query});lib.repairIdentities(x,index);lib.resolveNames(x,index);return x.filters};
 const f=parse("shkoda octvia do 30 000 eur nad 150 koní");
 assert.equal(f.brand,"skoda");assert.deepEqual(f.modelNames,["skoda octavia"]);
 assert.equal(f.power,110.33);assert.equal(f.budget,30000);
 assert.ok(parse("SUV nechcm Toytoa").avoid.includes("toyota"));
 assert.equal(parse("Porsche 911").model,"911");
 assert.equal(parse("7 miestne SUV").seats,7);
 assert.equal(parse("kabrioelt do 50000 eur").body,"Kabriolet");
});
test("Súvisiaci obrázok zostáva pri vlastnom odkaze",()=>{
 const m=lib.parseStockIndex(summary()).models[0];
 const other=m.page+"25-nove/";
 const title="Testcar Alba T";
 const html=details(0,d=>delete d.image)+'<article class="card"><a href="'+other+'" aria-label="'+title+'"></a><img alt="'+title+'" src="https://foto.skladoveauta.sk/sk/cars/aa/car.webp"></article>';
 assert.equal(lib.stockDetail(html,m,m.offers[0]).image,undefined);
 assert.equal(lib.relatedOffers(html,m)[0].url,other);
 assert.deepEqual(lib.relatedOffers(html.replace('alt="'+title+'"','alt="Iné vozidlo"'),m),[]);
});
test("Počet sedadiel z vehicleSeatingCapacity a vnorených polí",()=>{
 const m=lib.parseStockIndex(summary()).models[0];
 for(const html of [details(0,x=>{delete x.numberOfSeats;x.vehicleSeatingCapacity={value:7}}),
   details(0,x=>delete x.numberOfSeats).replace("</dl>","<dt><b>Počet sedadiel</b></dt><dd><span>7 miest</span></dd></dl>")]){
   assert.equal(lib.stockDetail(html,m,m.offers[0]).seats,7);
 }
});
test("Chýbajúci údaj sa ponúkne oddelene. Známa nezhoda sa nezobrazí.",async t=>{
 const old={...process.env};
 t.after(()=>Object.assign(process.env,old));
 Object.assign(process.env,{CARMATCH_STOCK:"1",CARMATCH_ADS:"0",CARMATCH_AI:"0",UPSTASH_REDIS_REST_TOKEN:"",UPSTASH_REDIS_REST_URL:""});
 const {post}=await run(t,{change:c=>{if(c.model!=="Alba")delete c.numberOfSeats}});
 const r=await post({query:"SUV pre 7 osôb",similar:true,reserve:true});
 assert.equal(r.exactCount,0);assert.equal(r.cars.length,0);assert.equal(r.refunded,true);
 const preview=r.optionalPreview;
 assert.equal(preview.omitted,"seats");assert.equal(preview.exactCount,0);
 assert.equal(preview.cars.length,3);assert.ok([...preview.cars,...preview.reserve].every(c=>c.model!=="Alba"&&c.image&&c.body==="SUV"));
 assert.equal((await post({query:"SUV pre 7 osôb s kufrom aspoň 500 l",filters:{trunk:500}})).optionalPreview,undefined);
 assert.equal((await post({query:"Testcar Alba",filters:{seats:7},similar:true})).optionalPreview,undefined);
});
test("Karoséria sa nesmie ignorovať ani pri alternatívach",async t=>{
 const {post}=await run(t,{change:d=>{delete d.bodyType}});
 const r=await post({query:"Chcem nový športový kabriolet na víkendy, s výkonom nad 150 koní a kvalitným motorom do 50000 eur",similar:true});
 assert.equal(r.cars.length,0);assert.equal(r.optionalPreview,undefined);assert.equal(r.refunded,true);
});
test("Karoséria z výslovného názvu tej istej ponuky",async t=>{
 const {post}=await run(t,{change:d=>{delete d.bodyType;d.name="Testcar "+d.model+" Cabriolet"}});
 const r=await post({query:"Nový kabriolet nad 150 koní do 50000 eur"});
 assert.equal(r.exactCount,3);assert.ok(r.cars.every(c=>c.body==="Kabriolet"));
});
test("Neúplná ponuka môže uspieť iba pri zadaní bez chýbajúceho parametra",()=>{
 const c=vehicle({seats:null,transmission:null,engine:null});
 assert.ok(c?.image);
 assert.ok(lib.rankOffers(request({query:"SUV"},[c]),false,[c]));
 assert.equal(lib.rankOffers(request({query:"SUV pre 7 osôb"},[c]),true,[c]),null);
});
test("Fotografia exteriéru s väčším rozlíšením má prednosť",()=>{
 const c=vehicle({image:"https://dealer.example/thumb.jpg",photos:["https://dealer.example/interier.jpg","https://dealer.example/front.jpg?w=1200"]});
 assert.ok(c.image.endsWith("front.jpg?w=1200"));assert.equal(c.imageCandidates.length,2);
});
test("Výslovný filter nesmie zmiznúť v náhľade",async t=>{
 const {post}=await run(t,{change:d=>{delete d.numberOfSeats}});
 const r=await post({filters:{seats:7},similar:true});assert.equal(r.optionalPreview,undefined);assert.equal(r.cars.length,0);
});
test("Kabriolet s vlastnou fotkou dostupný až na stránke modelu pri výpadku oboch vyhľadávačov",async t=>{
 const {post}=await run(t,{paid:true});
 const base=global.fetch;
 const url=page("alba")+"101-auto/";
 global.fetch=async (u,o)=>{
   if(u.endsWith("llms-full.txt"))return new Response(summary().replace("Alba 150 kW","Alba Cabrio 150 kW"));
   if(u===page("alba"))return new Response('<script type="application/ld+json">'+JSON.stringify({"@type":"ItemList",itemListElement:[{url,name:"Testcar Alba Cabrio"}]})+'</script>');
   if(u===url)return new Response(details(0,d=>{d.bodyType="Cabrio";d.url=d.offers.url=url;d.image=["https://foto.skladoveauta.sk/sk/cars/aa/101.webp"]}));
   return base(u,o);
 };
 const a=await post({query:cabrioQuery,similar:false});
 assert.equal(a.exactCount,1);assert.equal(a.cars[0].priceSource,url);
 assert.equal(a.cars[0].photoSource,url);assert.equal(a.similarApplied,false);
 assert.match(a.searchId,/^[a-f0-9]{8}$/);
 const b=await post({query:cabrioQuery,similar:true});
 assert.equal(b.similarApplied,true);assert.notEqual(a.searchId,b.searchId);
});

// Regression for the reported search. All dealer IDs, prices and media below
// are deterministic fixtures. No production service is contacted.
const adBase="https://www.autobazar.eu";
const adKey="AU_123456789";
const adNo="90007777";
const detail=adBase+"/detail-nove-auto/ford-mustang-cabrio-gt/"+adKey+"/";
const adPhoto="https://img.autobazar.eu/cars/GT/front.webp";
function newAd({price=45990,photo=true,fields={}}={}){
 const label="Ford Mustang Cabrio GT";
 const money=price.toLocaleString("sk-SK");
 const data={"@type":"Product",sku:adNo,name:label,url:detail,offers:{url:detail,price,priceCurrency:"EUR"},
   image:[{name:"Interiér",url:"https://img.autobazar.eu/inside.jpg"},{contentUrl:adPhoto}],...fields};
 return '<title>'+label+' za '+money+' € | Autobazar.EU | Nové auto</title>'+
  '<div>Bratislavský kraj (SK) Kontaktovať predajcu Autobazar.EU Nové autá Nové autá Ford Nové autá Mustang 2026</div>'+
  '<h1>'+label+'</h1>id: '+adNo+' ('+adKey+') Cabrio '+money+' € Odpočet DPH 33 000 € Splátka 300 € '+
  'Nové auto Bratislavský kraj Test Motor <h2>Základné údaje</h2> Palivo Benzín Karoséria Cabrio Rok výroby 2026 '+
  'Prevodovka 10-st. automatická Objem motora 5 038 cm³ Výkon 328kW (446 PS) Kilometre 15 km Pohon Zadný Dvere 3 (4 miesta) '+
  'Financovanie <h2>Stav vozidla:</h2>Servisná knižka Nové Na sklade Test Motor tiež ponúka '+
  '<h2><a>Test Motor</a></h2>Profesionálny predajca Registrovaný predajca na Autobazar.EU od 2021'+
  (photo?'<script type="application/ld+json">'+JSON.stringify(data)+'</script>':"");
}
test("Nová šablóna, správne poradie polí, číslo inzerátu a cena s medzerami",()=>{
 const c=lib.adRecord(newAd(),detail);
 assert.ok(c);
 assert.deepEqual([c.body,c.market,c.condition,c.power,c.seats,c.productionYear,c.mileageKm,c.drivetrain,c.price,c.fuel,c.transmission],
   ["Kabriolet","SK","new","328 kW",4,2026,15,"RWD","45990 €","Benzín","automatická"]);
 assert.equal(c.dealer,"Test Motor");assert.equal(c.image,adPhoto);
 assert.equal(c.imageCandidates.length,1);assert.equal(c.photoSource,detail);
 assert.equal(c.imageCandidates[0].listingId,adKey);
});
test("Vyraď nezhodné, predané a nesprávne priradené ponuky",()=>{
 for(const bad of [
   ["(446 PS)","(215 PS)"],["Rok výroby 2026","Rok výroby 2018"],
   ["Nové Na sklade","Predvádzacie Na sklade"],["Nové Na sklade","Nové Rezervované"],
   ["Profesionálny predajca","Súkromný predajca"],["("+adKey+")","(AH123456)"],
   ["Výkon 328kW","Nabíjanie 328kW"],["<h1>Ford","<h1>Opel"]
 ]){
   assert.ok(newAd().includes(bad[0]));
   assert.equal(lib.adRecord(newAd().replace(...bad),detail),undefined,bad[0]);
 }
 assert.equal(lib.adRecord(newAd().replace("Karoséria Cabrio","Karoséria Kupé"),detail).body,undefined);
 for(const fields of [{sku:"99887766"},{offers:{url:detail,price:200}},{url:detail+"another"},
   {image:"https://img.autobazar.eu.evil.example/car.jpg"},{image:"https://img.autobazar.eu/ilustracna-fotka.jpg"},
   {image:"https://img.autobazar.eu/snimka_obrazovky.jpg"},{image:"https://img.autobazar.eu/model/front.jpg"}]){
   assert.equal(lib.adRecord(newAd({fields}),detail).image,undefined);
 }
});
test("Galéria v JSON patrí len overenému ID a cene",()=>{
 const item={id:Number(adNo),title:"Ford Mustang Cabrio GT",price:{amount:45990},
   photos:[{url:adPhoto,adId:adNo},{url:"https://img.autobazar.eu/x.jpg",alt:"Palubná doska"}]};
 const parse=x=>lib.adRecord(newAd({photo:false})+'<script type="application/json">'+
     JSON.stringify({props:{pageProps:{ad:x,related:[item]}}})+'</script>',detail);
 assert.equal(parse(item).image,adPhoto);assert.equal(parse(item).imageCandidates.length,1);
 for(const bad of [{id:125},{title:"Tesla Model S"},{price:200},{photos:[{url:adPhoto,adId:"other"}]}]){
   assert.equal(parse({...item,...bad}).image,undefined);
 }
});
test("Karoséria z ďalšieho parametra a zhodnej verzie výrobcu, bez odhadu pre Mustang a MINI",()=>{
 const parse=(brand,model,trim,bodyType,extra={})=>{
   const m=lib.parseStockIndex(summary()).models[0];
   return lib.stockDetail(details(0,x=>{x.brand.name=brand;x.model=model;x.bodyType=bodyType;
     x.vehicleConfiguration=trim;Object.assign(x,extra)}),{...m,brand,model,original:model},m.offers[0]);
 };
 assert.equal(parse("Ford","Mustang","GT").body,undefined);
 assert.equal(parse("MINI","Cooper","S").body,undefined);
 assert.equal(parse("Ford","Mustang","GT",undefined,{additionalProperty:[{name:"Karoséria",value:"Cabrio"}]}).body,"Kabriolet");
 assert.equal(parse("Ford","Mustang","GT",[{name:"Roadster"}]).body,"Kabriolet");
 assert.equal(parse("Ford","Mustang","GT","Kupé",{additionalProperty:[{name:"Karoséria",value:"Cabrio"}]}).body,undefined);
 const car=parse("BMW","Z4","Z4 M40i");
 assert.equal(car.body,"Kabriolet");assert.ok(car.bodySource.includes("www.bmw.sk/"));
 assert.equal(parse("BMW","Z4","Z4 M40i","Kupé").body,"Kupé");
 assert.equal(parse("BMW","Z4","Z4 M40i","SUV / Cabrio").body,undefined);
 assert.equal(parse("BMW","Z4","Z4").body,undefined);
 assert.equal(parse("BMW","Z4","Z4 M40i Coupé").body,"Kupé");
});
function simulatedIndex(){
 return ["> Nové autá na Slovensku, stav k 2026-12-27. Ceny v EUR vrátane DPH.","## Testcar",
   ...Array.from({length:24},(_,i)=>["### Testcar Auto"+i,"Všetky ponuky: "+page("auto"+i),
     "- Testcar Auto"+i+" 145 kW, 33 000 €, Test: "+page("auto"+i)+(i+1)+"-auto/"]).flat()].join("\n");
}
async function replay(t,source,options={}){
 const prev={...process.env};t.after(()=>{process.env=prev});
 Object.assign(process.env,{CARMATCH_AI:"1",CARMATCH_WEB_LOOKUP:"1",CARMATCH_STOCK:"1",CARMATCH_ADS:"1",CARMATCH_FEED_URL:"",CARMATCH_FEED_URLS:"[]"});
 const {post,events}=await run(t,{paid:true});
 const fake=global.fetch,urls=[],logs=[],warn=[];
 t.mock.method(console,"info",(tag,data)=>{if(/^CARMATCH v\d+$/.test(tag)&&data?.requestId)logs.push(data)});
 t.mock.method(console,"warn",(tag,data)=>warn.push(data));
 global.fetch=async (u,o)=>{
   urls.push(u);
   if(u.includes("api.groq.com"))return Response.json({choices:[{message:{content:'{"models":[],"named":null}'}}]});
   if(u.endsWith("llms-full.txt"))return new Response(simulatedIndex());
   const id=u.match(/\/(\d+)-auto\/$/);
   if(id){
     const n=Number(id[1]);
     if(n>=23)return new Response("",{status:404});
     return new Response(details(0,x=>{
       x.model="Auto"+(n-1);x.url=x.offers.url=u;
       if(n<=17)delete x.image;
       else x.image=["https://foto.skladoveauta.sk/sk/cars/ab/"+n+".webp"];
       if(n!==22)delete x.bodyType;
     }));
   }
   if(u.startsWith(adBase+"/")){
     assert.equal(o.redirect,"error");assert(!o.headers.Authorization);
     if(u===detail)return new Response(source);
     if(u.endsWith("/ford/mustang/")&&source)return new Response('<a href="'+detail+'">Ford</a><a href="'+detail+'">dup</a><a href="https://other.invalid/detail-nove-auto/abc/123/">invalid</a>');
     return new Response("",{status:options.outage?503:200});
   }
   return fake(u,o);
 };
 return {post,events,urls,logs,warn};
}
test("afa0630c bez náhrady – 17 bez fotky, 4 bez karosérie, 1 iná, vrátený pokus",async t=>{
 const {post,events,logs,warn}=await replay(t,null,{outage:true});
 const a=await post({query:cabrioQuery,similar:true,reserve:true});
 assert.equal(a.cars.length,0);assert.equal(a.refunded,true);assert.equal(a.remaining,5);assert.equal(a.emptyReason,"body");
 assert.equal(a.partialSources,true);assert.equal(logs.length,1,"Chýba diagnostika vyhľadávania v console.info");
 const stat=logs[0];
 assert.equal(stat.attempts,24);assert.equal(stat.validated,22);
 assert.equal(stat.withPhotos,5);assert.equal(stat.reason,"unverified_body");
 assert.deepEqual(stat.breakdown,{noPhoto:17,unknownBody:4,wrongBody:1});
 assert.deepEqual(stat.providers,{serper:"credits",tavily:"plan_limit"});assert.equal(stat.portal.unavailable,4);
 assert.equal(events.refund,1);assert.equal(warn.length,2);
 const second=await post({query:cabrioQuery.replace("50000","51000"),similar:true});
 assert.equal(second.cars.length,0);assert.equal(events.paid,2);assert.equal(events.refund,2);
 assert.deepEqual(logs[1].providers,{serper:"paused",tavily:"paused"});
});
test("afa0630c – jedna overená ponuka aj pri 400 a 432, bez cudzích fotiek a bez odpočtu",async t=>{
 const {post,events,logs,urls}=await replay(t,newAd());
 const result=await post({query:cabrioQuery,similar:true,reserve:true});
 assert.equal(result.status,200);assert.equal(result.cars.length,1);
 assert.equal(result.exactCount,1);assert.equal(result.refunded,true);
 assert.equal(result.cars[0].image,adPhoto);assert.equal(result.cars[0].priceSource,detail);
 assert.equal(result.cars[0].condition,"new");assert.equal(result.cars[0].body,"Kabriolet");
 assert.equal(events.paid,2);assert.equal(events.refund,1);
 assert.equal(urls.filter(u=>u===detail).length,1);assert.ok(!urls.some(u=>u.includes("other.invalid")));
 assert.equal(logs.length,1,"Chýba diagnostika vyhľadávania v console.info");
 assert.equal(logs[0].portal.withPhoto,1);assert.ok(logs[0].aiPlan);
 assert.ok(urls.includes(adBase+"/vysledky-nove-auta/ford/mustang/"));
 assert.ok(!urls.includes(adBase+"/vysledky-filter/cabrio/"));
});
test("Drahšia ponuka je iba alternatíva, zapnutie výnimiek nemení karosériu",async t=>{
 const {post}=await replay(t,newAd({price:55000}));
 const a=await post({query:cabrioQuery,similar:false});
 assert.ok(a.moreSimilar);assert.equal(a.cars.length,0);
 const b=await post({query:cabrioQuery,similar:true});
 assert.equal(b.cars.length,1);assert.equal(b.exactCount,0);
 assert.equal(b.cars[0].difference.overBudgetEUR,5000);assert.equal(b.refunded,true);
});
const apBase="https://www.autopalace.sk";
const apPath="/skladove-vozidla/jazdene-mg-cyberster-250-kw-automat-czto112233.html";
const apList='<h3><a href="'+apPath+'">MG Cyberster</a></h3>';
const apImage="/uploads/images/vehicles/stock/88888/abc-1.webp";
const apDoc='<h1>Jazdené vozidlo MG Cyberster 250 kW automat</h1><a href="'+apImage+'">+4</a>'+
  ' Skladom AutoPalace Test 28 950 km automat Vozidlo je na pobočke v CZ Pôvodná cena 46 000 € s DPH Teraz ušetríte 1 000 € s DPH '+
  'Cena 45 000 € s DPH 36 500 € bez DPH Mesačne na splátky od 60 € Interné číslo: CZ TO112233 '+
  '<h2>O vozidle</h2> Test <h2>Parametre</h2> V prevádzke od 2025/5 Stav tachometra 28 950 km '+
  ' Motor 250 kW Farba modrá Palivo elektro Karoséria kabriolet Prevodovka automat <h2>Výbava vozidla</h2>';
test("Skladový predajca poskytne presnú cenu s DPH a fotku z vlastnej galérie",()=>{
 const items=lib.apDirectory(apList+apList+apList.replace(apPath,"https://other.invalid"+apPath));
 assert.equal(items.length,1);
 const c=lib.apCar(apDoc,items[0]);
 assert.equal(c.price,"45000 €");assert.equal(c.dealer,"AutoPalace Test");assert.equal(c.market,"CZ");
 assert.equal(c.body,"Kabriolet");assert.equal(c.condition,"used");assert.equal(c.mileageKm,28950);
 assert.equal(c.power,"250 kW");assert.equal(c.firstRegistration,"2025-05");assert.equal(c.productionYear,undefined);
 assert.equal(c.image,apBase+apImage);assert.equal(c.photoSource,apBase+apPath);
 assert.equal(lib.apCar(apDoc.replace(apImage,"/images/no-photo-vehicle.jpg"),items[0]).image,undefined);
 for(const [a,b] of [["Skladom","Na objednanie"],["CZ TO112233","SK TO112234"],["Motor 250","Motor 350"],
    ["Cena 45 000","Mesačne 450"],["Jazdené vozidlo","Nové vozidlo"],["Test <h2>","Vzorová konfigurácia <h2>"]]){
   assert.equal(lib.apCar(apDoc.replace(a,b),items[0]),undefined,a);
 }
});
test("Priamy zdroj funguje pri výpadku webu a nezamieňa stav auta ani rok výroby",async t=>{
 const prev={...process.env};t.after(()=>{process.env=prev});
 Object.assign(process.env,{CARMATCH_WEB_LOOKUP:"0",CARMATCH_ADS:"1",CARMATCH_STOCK:"0",CARMATCH_AUTOPALACE:"1"});
 const {post}=await run(t);
 const base=global.fetch;
 let calls=0;
 global.fetch=async (u,o)=>{
   if(u===apBase+"/skladove-vozidla/karoserie_kabriolet/")return new Response(apList);
   if(u===apBase+apPath){
     assert.equal(o.redirect,"manual");calls++;
     return new Response("",{status:302,headers:{location:apPath.replace("jazdene","ojete")}});
   }
   if(u===apBase+apPath.replace("jazdene","ojete")){calls++;return new Response(apDoc)}
   if(u.startsWith(adBase))return new Response("");
   return base(u,o);
 };
 const a=await post({query:cabrioQuery,similar:true});
 assert.equal(a.cars.length,0);assert.equal(calls,0);assert.equal(a.refunded,true);
 const b=await post({query:cabrioQuery,filters:{condition:"used"},similar:false});
 assert.equal(calls,2);assert.equal(b.cars.length,1);assert.equal(b.cars[0].condition,"used");
 const d=await post({query:"Jazdený kabriolet",filters:{productionFrom:2020}});
 assert.equal(d.cars.length,0);
});
test("Presmerovanie mimo overenej adresy neposiela ďalšiu požiadavku",async t=>{
 let requests=0;
 const item=lib.apDirectory(apList)[0];
 global.fetch=async (url,options)=>{
   requests++;return new Response("",{status:302,headers:{location:"https://other.example"+apPath}});
 };
 assert.equal(await lib.apRead(item),null);
 assert.equal(requests,1);
});
test("Neskôr objavená fotka sa vráti k správnemu detailu aj po dokončení jeho spracovania",async t=>{
 const {post}=await run(t,{change:d=>{delete d.image;d.name="Testcar "+d.model+" Turbo"}});
 const base=global.fetch,full=page("alba")+"1-auto/";
 const tag='<article class="card selected"><a href="'+full+'" aria-label="Testcar Alba Turbo"></a>'+
  '<img data-src="https://foto.skladoveauta.sk/sk/cars/aa/own.webp" alt="Testcar Alba Turbo – pohľad spredu"></article>';
 global.fetch=async (u,o)=>{
   if(u.endsWith("llms-full.txt"))return new Response(summary().replace("### Testcar Brio",
     "- Testcar Alba Base, 38 000 €, Test: "+page("alba")+"66-auto/\n### Testcar Brio"));
   if(u.endsWith("/66-auto/"))return new Response(details(0,d=>{d.url=d.offers.url=u;d.name="Testcar Alba Base";delete d.image})+tag);
   return base(u,o);
 };
 const a=await post({query:"Auto do 40 000 eur"});
 assert.equal(a.cars.length,1);assert.equal(a.cars[0].model,"Alba");assert.equal(a.cars[0].photoSource,full);
 assert.ok(a.cars[0].image.endsWith("own.webp"));
});
test("Tri čerstvé presné výsledky nevyužijú kredit Serper ani Tavily",async t=>{
 const old={...process.env};t.after(()=>{process.env=old});
 Object.assign(process.env,{CARMATCH_WEB_LOOKUP:"1",CARMATCH_ADS:"0",CARMATCH_STOCK:"1"});
 const {post,events}=await run(t,{paid:true});
 const ok=await post({query:"SUV do 40000 eur",similar:true});
 assert.equal(ok.exactCount,3);
 assert.equal(events.paid,0);
 const more=await post({query:"SUV pre 7 osôb",similar:true});
 assert.equal(more.exactCount,0);
 assert.equal(events.paid,2);
});
test("Chybná požiadavka nie je vyčerpanie kreditov, funkčný záložný zdroj zostáva zapnutý",async t=>{
 const old={...process.env};t.after(()=>{process.env=old});
 Object.assign(process.env,{CARMATCH_WEB_LOOKUP:"1",CARMATCH_ADS:"0",CARMATCH_STOCK:"1"});
 const {post}=await run(t,{paid:true,down:true}),base=global.fetch;
 const statuses=[];
 let serper=0,tavily=0;
 t.mock.method(console,"warn",(_,x)=>statuses.push(x));
 global.fetch=async (u,o)=>{
   if(u.includes("serper.dev")){serper++;return Response.json({message:"Invalid field"},{status:400})}
   if(u.includes("tavily.com")){tavily++;return Response.json({results:[]})}
   return base(u,o);
 };
 for(const v of [30000,31000])assert.equal((await post({filters:{budget:v}})).refunded,true);
 assert.equal(serper,2);assert.equal(tavily,2);
 assert.ok(statuses.every(x=>x.reason==="bad_request"));
});

const demoVin="ABC12345678901234",demoSlug="ford-example-gt";
const galleryUrl="https://fordskladom.sk/product/"+demoSlug;
const sampleStock=origin+"/ford/example/2-new/";
function fordSample(){
 return details(0,c=>{
   c.brand={name:"Ford"};c.model="Example";c.name="Ford Example 150kW";
   c.offers.seller.name="Test Dealer";c.vehicleIdentificationNumber=demoVin;
   c.url=c.offers.url=sampleStock;c.bodyType="Cabrio";delete c.image;
 })+'<div class="detail__media"><p><a href="'+galleryUrl+'">Fotky tohto auta nájdete v ponuke predajcu.</a></p></div><div class="detail__main">';
}
function dealerSample(){
 return '<title>Ford Example 150kW - fordskladom.sk</title>'+
  '<div offerid="'+demoVin+'">Dostupné od: Ihneď Umiestnenie Test Dealer Cena so zľavou 30500 €</div>'+
  '<script>window.__NUXT__=(function(a,b,c,d){return {data:[{carDetails:{id:"17",name:d,price:"30500.000",sku:"'+demoVin+'/Z0001",url:"'+demoSlug+'",model:"Example",brand:"Ford",files:['+
  '{file_name:"'+demoVin.toLowerCase()+'_02.jpg",content_type:b,file_path:c,alt:a},'+
  '{file_name:"AAA99999999999999_01.jpg",content_type:b,file_path:c,alt:a},'+
  '{file_name:"'+demoVin.toLowerCase()+'_14.jpg",content_type:b,file_path:c,alt:a}],productsParameters:['+
  '{value:["Cabrio"],parameter_id:w,parameter_name:I},{value:[x],parameter_id:J,parameter_name:"Počet najazdených kilometrov"},'+
  '{value:["150"],parameter_id:Z,parameter_name:"Výkon motora (kW)"}]}}]}}("","image/jpeg","/uploads/135/products/17/","test"));</script>';
}
function galleryCar(html){
 const entry={brand:"Ford",model:"Example",original:"Example",asOf:"2026-12-27",page:origin+"/ford/example/"};
 return lib.stockDetail(html,entry,{url:sampleStock});
}
test("Galéria na odkaze z ponuky musí potvrdiť VIN, model, sklad, cenu, predajcu, výkon a karosériu",()=>{
 const car=galleryCar(fordSample()),html=dealerSample();
 assert.equal(car.dealerRef.url,galleryUrl);
 assert.deepEqual(lib.fordGallery(html,car,car.dealerRef),["https://prevereneauto2.sellio.net/uploads/135/products/17/"+demoVin.toLowerCase()+"_02.jpg"]);
 for(const [from,to] of [[demoVin,"ABC12345678901239"],["Cabrio","Kupé"],["Ihneď","do troch dní"],
  ["30500 €","31000 €"],["30500.000","29000.000"],['"150"','"99"'],["Test Dealer","Other"],
  ["Umiestnenie","Rezervované"],["products/17/","products/18/"],["model:\"Example\"","model:\"E\""],
  [demoSlug,"ford-example-2"],["_02.jpg","_42.jpg"],["150kW","250kW"],['sku:"'+demoVin,'sku:"ABC12345678901238'],["Umiestnenie","Ilustračná fotografia"]]){
    const changed=html.replace(from,to);
    assert.notEqual(changed,html);
    assert.equal(lib.fordGallery(changed,car,car.dealerRef),undefined,from);
 }
 assert.equal(lib.fordGallery(html,{...car,stale:true},car.dealerRef),undefined);
});
test("Obmedzenie odkazov na fotky predajcu na overenú doménu a detail s VIN",()=>{
 const html=fordSample();
 for(const url of ["https://fordskladom.sk.invalid/product/ford-example","http://fordskladom.sk/product/ford-example",
  "https://fordskladom.sk@other.invalid/product/ford-example",galleryUrl+"?ref=test",galleryUrl+"/../index",galleryUrl+"#test"]){
   assert.equal(galleryCar(html.replace(galleryUrl,url)).dealerRef,undefined);
 }
 for(const changed of [html.replace(demoVin,""),html.replace("Fotky tohto auta","Ilustračné fotky"),html.replace("detail__media","extra_media")])
   assert.equal(galleryCar(changed).dealerRef,undefined);
});
test("Dve rovnaké mená. Lacnejšie kupé nesmie prevziať obrázok kabrioletu, alternatíva je jasne označená",async t=>{
 const old={...process.env};t.after(()=>{process.env=old});
 Object.assign(process.env,{CARMATCH_WEB_LOOKUP:"1",CARMATCH_ADS:"0",CARMATCH_STOCK:"1",CARMATCH_DEALER_PHOTOS:"1"});
 const {post,events}=await run(t,{paid:true}),base=global.fetch;
 const coupe=sampleStock.replace("/2-new/","/1-new/");
 const index=["> Nové autá na Slovensku, stav k 2026-12-27. Ceny v EUR vrátane DPH.","## Ford","### Ford Example",
   "Všetky ponuky: "+origin+"/ford/example/","- Ford Example 150kW, 29 000 €, Test: "+coupe,
   "- Ford Example 150kW, 30 500 €, Test: "+sampleStock].join("\n");
 const logs=[];let reads=0;
 t.mock.method(console,"info",(_,value)=>logs.push(value));
 global.fetch=async (u,o)=>{
   if(u.endsWith("llms-full.txt"))return new Response(index);
   if(u===sampleStock)return new Response(fordSample());
   if(u===coupe)return new Response(fordSample().replaceAll(sampleStock,coupe).replaceAll("30500","29000").replaceAll("Cabrio","Kupé").replace(demoVin,"ABC12345678901237"));
   if(u===galleryUrl){reads++;assert.equal(o.redirect,"error");assert(!o.headers.Authorization);return new Response(dealerSample())}
   return base(u,o);
 };
 const query=cabrioQuery.replace("50000","30000");
 const a=await post({query,similar:true,reserve:true});
 assert.equal(a.cars.length,1);assert.equal(a.exactCount,0);
 const car=a.cars[0];
 assert.equal(car.price,"30500 €");assert.equal(car.difference.overBudgetEUR,500);
 assert.equal(car.body,"Kabriolet");assert.equal(car.priceSource,galleryUrl);assert.equal(car.photoSource,galleryUrl);
 assert.equal(car.dealerRef,undefined);assert.equal(car.imageCandidates.length,1);
 assert.equal(car.imageCandidates[0].listingId,car.listingId);
 assert.ok(a.sources.some(x=>x.url===sampleStock));assert.ok(!a.sources.some(x=>x.url===coupe));
 assert.equal(a.refunded,true);
 assert.deepEqual(logs[0].dealerPhotos,{attempts:1,verified:1});
 assert.ok(!JSON.stringify(logs).toUpperCase().includes(demoVin));
 const b=await post({query,similar:false});
 assert.equal(b.cars.length,0);assert.equal(b.refunded,true);assert.equal(b.moreSimilar,true);
 const c=await post({query:cabrioQuery,similar:false});
 assert.equal(c.cars.length,1);assert.equal(c.exactCount,1);assert.equal(c.cars[0].difference,null);
 assert.equal(reads,1);assert.equal(events.refund,3);
});

test("Po uplynutí hodinovej prestávky služba znovu skúsi web bez zmeny nastavení",async t=>{
 const old={...process.env},now=Date.now;
 t.after(()=>{process.env=old;Date.now=now});
 let instant=now();
 Date.now=()=>instant;
 Object.assign(process.env,{CARMATCH_WEB_LOOKUP:"1",CARMATCH_STOCK:"0",CARMATCH_ADS:"0",CARMATCH_AI:"0"});
 const {post}=await run(t,{paid:true});
 const fake=global.fetch;
 let calls=0;
 global.fetch=async (u,o)=>{
   if(u.includes("serper.dev")||u.includes("tavily.com")){
     calls++;
     if(calls>2)return Response.json({organic:[],results:[]});
   }
   return fake(u,o);
 };
 await post({query:"Auto do 40 000 eur"});
 assert.equal(calls,2);
 instant+=3500*1000;
 await post({query:"Auto do 42 000 eur"});
 assert.equal(calls,2);
 instant+=102*1000;
 await post({query:"Auto do 43 000 eur"});
 assert.equal(calls,4);
});

test("Tavily 432 rozlišuje limit kľúča, pracovného priestoru a programu bez úniku správy",async()=>{
 for(const [message,expected] of [
   ["This request exceeds this API key's set usage limit","key_limit"],
   ["Workspace Example has exceeded its limit","workspace_limit"],
   ["This request exceeds your plan's set usage limit","plan_limit"],
   ["No details available","usage_limit"]
 ]){
   assert.equal(await lib.providerProblem("tavily",Response.json({detail:{error:message+" ExamplePrivateString"}},{status:432})),expected);
 }
 assert.equal(await lib.providerProblem("tavily",new Response(null,{status:432})),"usage_limit");
 assert.equal(await lib.providerProblem("serper",new Response(null,{status:429})),"rate_limit");
});

const everyday="Chcem spoľahlivé rodinné suv do 30k eur aby bolo vhodné na každodenné jazdenie";
const seven="Chcem rodinné suv do 70k eur pre 7 osôb s výkonom nad 150kw a pohodlným interiérom. Nemecká značka.";
test("Jazdenie nie je stav auta a nespôsobí vynechanie nových áut",async t=>{
 const x=lib.liveFilters({query:everyday});
 assert.deepEqual(x.filters,{body:"SUV",budget:30000});
 assert.deepEqual(x.changes,[]);
 assert.equal(lib.liveFilters({query:"Jazdené auto na každodenné jazdenie"}).filters.condition,"used");
 const {post}=await run(t);
 const r=await post({query:everyday,similar:true});
 assert.equal(r.cars.length,3);
 assert.ok(r.cars.every(c=>c.condition==="new"&&c.matchWarnings.some(x=>x.startsWith("Spoľahlivosť"))));
});
test("Nemecké SUV musí mať sedem miest a aj s alternatívami zostať do 77 000 €",()=>{
 const cars=[["Audi","Q3",5,59000],["Audi","Q7",7,89900],["Audi","Q8",5,105900],["BMW","X7",7,77000],["BMW","X5",7,70000],["Kia","Sorento",7,50000]]
   .map(([brand,model,seats,priceEUR])=>vehicle({brand,model,seats,priceEUR,powerKw:190}));
 const q=request({query:seven},cars);
 assert.equal(q.filters.seats,7);assert.equal(q.filters.power,150.01);
 const r=lib.rankOffers(q,true,cars);
 assert.deepEqual(r.cars.map(c=>c.model),["X5","X7"]);assert.equal(r.exactCount,1);
 assert.equal(lib.rankOffers(q,false,cars).cars.length,1);
 assert.equal(lib.rankOffers(q,true,[{...cars[0],seats:null}]),null);
});
test("AI nesmie presadiť auto bez požadovanej výbavy alebo podhodnotiť lepšiu zhodu",()=>{
 const rows=[vehicle({equipment:["bez ISOFIX","voliteľný adaptívny tempomat"]}),vehicle({model:"Beta",equipment:["ISOFIX","Adaptívny tempomat"]})];
 const q=request({query:"Rodinné SUV, ideálne ISOFIX a adaptívny tempomat"},rows);
 const r=lib.rankOffers(q,false,rows,null,new Map([[rows[0],0],[rows[1],1]]));
 assert.equal(r.cars[0].model,"Beta");
 assert.ok(r.cars[0].matchFacts.includes("ISOFIX"));assert.ok(r.cars[1].matchWarnings.join().includes("ISOFIX"));
 const hard=request({query:"SUV musí mať ISOFIX a adaptívny tempomat"},rows);
 assert.equal(lib.rankOffers(hard,true,rows).cars.length,1);
 assert.equal(lib.rankOffers(hard,true,[rows[0]]),null);
});
test("Limit 10 % chráni cenu aj výkon aj pri zapnutých alternatívach",()=>{
 const input=lib.liveFilters({filters:{power:200,budget:30000}});
 for(const [priceEUR,powerKw,ok] of [[33000,180,true],[33000.01,200,false],[30000,179.99,false],[59000,300,false]]){
   assert.equal(!!lib.rankOffers(input,true,[vehicle({priceEUR,powerKw})]),ok);
 }
});
test("AI dostáva len výbavu potvrdenú pre každé ID a nemôže nahradiť parametre",async t=>{
 const old={...process.env};t.after(()=>{process.env=old});
 Object.assign(process.env,{CARMATCH_AI:"1",CARMATCH_WEB_LOOKUP:"0",CARMATCH_STOCK:"1",CARMATCH_ADS:"0"});
 const {post}=await run(t,{paid:true,change:c=>{c.additionalProperty=[{name:"ISOFIX",value:c.model==="Alba"}]}});
 const fake=global.fetch;let plan,table;
 global.fetch=async (u,o)=>{
   if(!u.includes("api.groq.com"))return fake(u,o);
   const payload=JSON.parse(JSON.parse(o.body).messages[1].content);
   if(payload.table)table=payload.table;else plan=payload;
   return Response.json({choices:[{message:{content:JSON.stringify(payload.table?{order:table.map(x=>x.id).reverse()}:{models:[{brand:"Testcar",model:"Brio"}]})}}]});
 };
 const r=await post({query:"Rodinné SUV do 35000 eur, ideálne ISOFIX na každodenné jazdenie"});
 assert.ok(r.aiPlanned&&r.aiRanked);assert.ok(plan.preferences.daily);
 assert.deepEqual(plan.requestedEquipment.wants,["ISOFIX"]);
 assert.deepEqual(table.filter(c=>c.equipment.includes("ISOFIX")).map(c=>c.model),["Alba"]);
 assert.equal(r.cars[0].model,"Alba");
});
test("Klimatizácia neurčuje prevodovku a ideálna výbava nie je povinná",()=>{
 const x=lib.liveFilters({query:"SUV musí mať ISOFIX, ideálne aj vyhrievaný volant a automatickú klimatizáciu"});
 assert.deepEqual(x.needs.must,["ISOFIX"]);
 assert.equal(x.needs.wants.length,3);
 assert.equal(x.filters.transmission,undefined);
 assert.equal(lib.liveFilters({query:"SUV s automatickou klimatizáciou a manuálom"}).filters.transmission,"Manuál");
});
test("Karoséria z ďalších polí rovnakej ponuky",()=>{
 const m=lib.parseStockIndex(summary()).models[0];
 for(const [key,value] of [["Druh karosérie","Kabriolet dvojdverový"],["Body style","ConvertibleCar"],["Karosserieform","Cabriolet"]]){
  const html=details(0,x=>delete x.bodyType).replace("</dl>","<dt>"+key+"</dt><dd>"+value+"</dd></dl>");
  assert.equal(lib.stockDetail(html,m,m.offers[0]).body,"Kabriolet");
 }
});
test("Rozpor a zápor nie sú potvrdením kabrioletu",()=>{
 const m=lib.parseStockIndex(summary()).models[0];
 for(const body of ["Kupé","Nie kabriolet"]){
  const html=details(0,x=>{x.bodyType=body;x.additionalProperty={name:"bodyStyle",value:"Roadster"}});
  assert.equal(lib.stockDetail(html,m,m.offers[0]).body,undefined);
 }
});
test("Druhá vlna nájde overený kabriolet po 24 neúplných záznamoch",async t=>{
 const initial=models.slice();
 t.after(()=>models.splice(0,models.length,...initial));
 models.splice(0,models.length,...Array.from({length:34},(_,i)=>"Testmodel"+i));
 const index=summary().replaceAll(" 150 kW,"," Cabrio 150 kW,");
 const {post,events}=await run(t);
 const fallback=global.fetch;
 let count=0;
 global.fetch=async(url,o)=>{
  if(url.endsWith("llms-full.txt"))return new Response(index);
  const id=Number(url.match(/(\d+)-auto\/$/)?.[1]);
  if(id)return new Response(details(id-1,d=>{if(++count<=24)delete d.bodyType;else d.bodyType="Cabriolet"}));
  return fallback(url,o);
 };
 const a=await post({naturalLanguage:cabrioQuery,similar:false});
 assert.equal(count,30);assert.equal(a.cars.length,3);assert.equal(events.usage,1);
});
for(const mode of ["new","used"])test("Režim "+mode+" bez filtra karosérie prijme aj neúplný údaj",()=>{
 const cars=["new","used","demo"].map(condition=>vehicle({condition,vatIncluded:true,body:null}));
 const q=request({query:mode==="new"?"jazdené auto do 35k":"nové auto do 35k",filters:{condition:mode}},cars);
 assert.equal(q.filters.body,undefined);
 assert.equal(q.filters.condition,mode);
 for(const c of cars)assert.equal(!!lib.rankOffers(q,true,[c]),c.condition===mode);
 for(const args of [{query:"SUV"},{filters:{body:"SUV"}}]){
   const x=request({...args,filters:{...args.filters,condition:mode}},cars);
   assert.equal(lib.rankOffers(x,true,cars),null);
 }
});
test("AutoPalace bez uvedenej karosérie zachová ponuku a palivo",()=>{
 const c=lib.apCar(apDoc.replace("Karoséria kabriolet ",""),lib.apDirectory(apList)[0]);
 assert.equal(c.body,undefined);assert.equal(c.fuel,"Elektrické");assert.ok(c.image);
});
test("Zostavenie obsahuje rovnakú verziu webu aj API a skrytý nájazd",()=>{
 const file=f=>readFileSync(new URL("../"+f,import.meta.url),"utf8");
 const html=file("index.html");
 assert.ok(code.includes('backendVersion:"v92-online"'));
 assert.ok(html.includes('app.js?v=92')&&html.includes('style.css?v=92'));
 assert.ok(file("app.js").includes("CARMATCH AI v92"));
 assert.ok(file("style.css").includes("CARMATCH v92"));
 assert.ok(html.includes('id="mileageField" hidden')&&html.includes('id="maxMileage" disabled'));
});

// v92. The web client requests complete comparisons in a single transaction.
const triple=(condition,extra={})=>({naturalLanguage:seven,comparisonSize:3,reserve:true,
  filters:{condition},similar:false,...extra});
function offer91(number,condition,values={}){
 const priceSource="https://dealer.example/sk/car"+number;
 return sample({brand:"Audi",model:"Q7",trim:"Trim "+number,listingId:"CAR"+number,priceSource,
   photoSource:priceSource,image:"https://dealer.example/front"+number+".jpg",
   vatIncluded:true,stock:true,condition,seats:7,powerKw:180,priceEUR:49000,...values});
}
async function feed91(t,rows){
 const feed="https://dealer.example/vehicles";
 const old=process.env.CARMATCH_FEED_URL;
 process.env.CARMATCH_FEED_URL=feed;
 t.after(()=>{process.env.CARMATCH_FEED_URL=old});
 const api=await run(t);
 const fallback=global.fetch;
 global.fetch=async (url,opt)=>url===feed?Response.json({cars:rows,asOf:"2026-12-27"}):fallback(url,opt);
 return api;
}
for(const mode of ["new","used"]){
 test("Trojica pre sedem osôb, 70 000 €, nemecká značka, nad 150 kW – "+mode,async t=>{
   const rows=[offer91(1,mode),offer91(2,mode,{brand:"BMW",model:"X7"}),offer91(3,mode,{brand:"Volkswagen",model:"Tayron",priceEUR:70000}),
     offer91(4,mode,{powerKw:150}),offer91(5,mode,{seats:undefined}),offer91(6,mode,{priceEUR:70001}),
     offer91(7,mode,{brand:"Kia",model:"Sorento"}),offer91(8,mode,{seats:5}),offer91(9,mode==="new"?"used":"new")];
   const {post,events}=await feed91(t,rows);
   const r=await post(triple(mode));
   assert.equal(r.status,200);
   assert.deepEqual(r.cars.map(c=>c.listingId).sort(),["CAR1","CAR2","CAR3"]);
   assert.equal(r.reserve.length,0);assert.equal(r.exactCount,3);
   assert.ok(r.cars.every(c=>c.seats===7&&c.condition===mode&&c.body==="SUV"&&c.image));
   assert.equal(events.usage,1);assert.equal(events.refund,0);
 });
 test("Dve zhody, chýbajúce miesta a duplicity nezaplnia porovnanie – "+mode,async t=>{
   const {post,events}=await feed91(t,[offer91(1,mode),offer91(2,mode),offer91(3,mode,{seats:null}),
     offer91(4,mode,{image:offer91(1,mode).image}),offer91(5,mode,{listingId:"CAR2"})]);
   const r=await post(triple(mode,{similar:true}));
   assert.equal(r.availableCount,2);assert.equal(r.missingSeats,true);
   assert.equal(r.emptyReason,"insufficient");assert.equal(r.optionalPreview,undefined);
   assert.deepEqual(r.cars,[]);assert.deepEqual(r.reserve,[]);assert.equal(r.refunded,true);
   assert.equal(events.usage,1);assert.equal(events.refund,1);
 });
}
test("Doplnenie verzií a ďalšia trojica zo samostatných ponúk",async t=>{
 const {post}=await feed91(t,Array.from({length:10},(_,i)=>offer91(i,"used")));
 const r=await post(triple("used"));
 assert.equal(r.cars.length,3);assert.equal(r.reserve.length,6);assert.ok(r.hasMore);
 const skip=r.cars.map(c=>c.family);
 const next=await post(triple("used",{skip}));
 assert.equal(next.cars.length,3);assert.ok(next.cars.every(c=>!skip.includes(c.family)));
});
test("Skladové auto má počet miest určený pre konkrétnu verziu",()=>{
 const m=lib.parseStockIndex(summary()).models[0];
 function parse(changes){
   return lib.stockDetail(details(0,d=>Object.assign(d,{numberOfSeats:undefined},changes)),m,m.offers[0]).seats;
 }
 assert.equal(parse({additionalProperty:{name:"Počet miest na sedenie",value:"7"}}),7);
 assert.equal(parse({vehicleConfiguration:"Turbo 7-miestne"}),7);
 assert.equal(parse({vehicleSeatingCapacity:{value:7}}),7);
 for(const text of ["5/7 miest","5 až 7 miest","7 miest za príplatok","možnosť 7 miest","príprava na 7 miest","7 miestne alebo 5 miestne"]){
   assert.equal(parse({vehicleConfiguration:text}),undefined,text);
 }
 assert.equal(parse({vehicleConfiguration:"7-miestne",numberOfSeats:5}),undefined);
});
function usedDoc91(id,seats){
 const title="Audi Q7 TFSI verzia "+id;
 return '<title>'+title+' za 32 000 € | Autobazar.EU</title><p>Trenčiansky kraj (SK) Audi SUV/Terénne vozidlá Q7 2021</p>'+
  '<h1>'+title+'</h1>id: '+id+' SUV / Combi 32 000 € <h2>Základné údaje</h2>'+
  'Benzín Palivo SUV / Combi Karoséria 2/2021 Rok výroby 8-st. automatická Prevodovka 185kW (252 PS) Výkon 81 000 km Kilometre 4x4 Pohon 5 ('+seats+' miest)Dvere '+
  'Stav vozidla: Používané <h2>Predajca Test</h2>Profesionálny predajca <img alt="'+title+'" src="https://img.autobazar.eu/'+id+'/front.webp">';
}
test("SUV s jedným ID a počtom miest pri dverách",()=>{
 const u=adBase+"/detail/audi-q7/abc56789/";
 const doc=usedDoc91("abc56789",7);
 const c=lib.adRecord(doc,u);
 assert.deepEqual([c.body,c.seats,c.condition,c.listingId],["SUV",7,"used","abc56789"]);
 assert.ok(c.image);
 assert.equal(lib.adRecord(doc.replace("abc56789","abc12345"),u),undefined);
 assert.equal(lib.adRecord(doc.replace("SUV/Terénne vozidlá","Osobné vozidlá"),u).body,undefined);
});
test("Druhá skupina inzerátov doplní porovnanie bez ďalšieho odpočtu",async t=>{
 const old=process.env.CARMATCH_ADS;process.env.CARMATCH_ADS="1";
 t.after(()=>{process.env.CARMATCH_ADS=old});
 const {post,events}=await run(t);
 const fallback=global.fetch;
 let checks=0;
 global.fetch=async(url,opt)=>{
   if(!url.startsWith(adBase))return fallback(url,opt);
   if(url.includes("/vysledky/suv-terenne-vozidla/audi/q7/"))return new Response(
     Array.from({length:9},(_,i)=>'<a href="/detail/audi-q7/testid0'+i+'/">Auto</a>').join(""));
   if(!url.includes("/detail/"))return new Response("empty");
   const id=url.split("/").at(-2);
   checks++;
   return new Response(usedDoc91(id,Number(id.at(-1))>=6?7:5));
 };
 const r=await post(triple("used"));
 assert.equal(checks,9);assert.equal(r.exactCount,3);assert.equal(events.usage,1);assert.equal(events.refund,0);
});

test("index.html obsahuje celý vyhľadávací formulár a načítava aplikáciu",()=>{
 const html=readFileSync(new URL("../index.html",import.meta.url),"utf8");
 assert.doesNotMatch(html,/Kód na kopírovanie|export default async function handler/i,
   "Do index.html patrí stránka CARMATCH AI s formulárom. Skontroluj súbor z balíka.");
 assert.match(html,/<form\b[^>]*\bid="searchForm"[^>]*>[\s\S]*?<\/form>/i);
 for(const id of ["modeNew","modeUsed","aiRequest","searchButton","resultsSection","results"]){
   assert.equal(html.split('id="'+id+'"').length,2,"Chýba alebo sa opakuje prvok "+id);
 }
 assert.match(html,/<script\b[^>]*src="app\.js\?v=92"[^>]*><\/script>/i);
 assert.match(html,/<\/body>\s*<\/html>\s*$/i,"Neúplný koniec index.html");
 assert.match(readFileSync(new URL("../app.js",import.meta.url),"utf8"),/comparisonSize\s*:\s*3\b/);
});

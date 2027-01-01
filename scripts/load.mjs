// Local capacity exercise with deterministic fake services. No remote costs or real sessions.
import assert from "node:assert/strict";
Object.assign(process.env,{
 VERCEL_ENV:"production",SUPABASE_URL:"https://stub.invalid",SUPABASE_ANON_KEY:"mock",CARMATCH_STOCK:"0",
 CARMATCH_FEED_URL:"https://partner.example/cars",CARMATCH_FEED_URLS:"[]",CARMATCH_ADS:"0",CARMATCH_AI:"0",CARMATCH_PRICELISTS:"0",CARMATCH_PORSCHE:"0",
 GROQ_API_KEY:"mock",OPENROUTER_API_KEY:"",SERPER_API_KEY:"",TAVILY_API_KEY:"",
 UPSTASH_REDIS_REST_TOKEN:"",KV_REST_API_TOKEN:"",UPSTASH_REDIS_REST_URL:"",KV_REST_API_URL:""
});
const varied=process.argv.includes("--varied");
const handler=(await import("../api/search.js")).default;
const counts=new Map();
let modelCalls=0,feedCalls=0,auth=0,clock=Date.parse("2026-12-29T00:00:00Z");
Date.now=()=>clock;
const mock=global.fetch=async (url,opt)=>{
 const token=opt.headers?.Authorization||"";
 if(url.endsWith("/auth/v1/user")){auth++;return Response.json({id:token})}
 if(url.endsWith("/increment_search")){
   const n=(counts.get(token)||0)+1;counts.set(token,n);
   return Response.json({remaining:5-n});
 }
 if(url==="https://partner.example/cars"){
   feedCalls++;
   assert(!token);
   const cars=Array.from({length:varied?1200:24},(_,i)=>({brand:"Test"+(i%6),model:"Demo"+i,body:i%2?"SUV":"Kombi",
      priceEUR:20000+i*500,powerKw:132+i,drive:"4x4",drivetrain:"4x4",market:"SK",vatIncluded:true,condition:"new",currency:"EUR",stock:true,listingId:"id"+i,seller:"Dealer",photoScope:"vehicle",
      engine:"2.0",fuel:"Benzín",seats:5,transmission:"Automatická",
      priceSource:url+"/"+i,image:"https://partner.example/img/"+i+".webp",photoSource:url+"/"+i}));
   return Response.json({asOf:new Date(clock).toISOString().slice(0,10),cars});
 }
 if(url.includes("groq.com")){
   modelCalls++;
   return Response.json({choices:[{message:{content:JSON.stringify({models:[{brand:"Test1",model:"Demo1"}]})}}]});
 }
 throw Error(url);
};
console.info=()=>{};
async function search(id,seq){
 const req={method:"POST",headers:{authorization:"Bearer user"+id},body:{
    comparisonSize:3,reserve:true,naturalLanguage:seq?"Rodinné kombi":"Rodinné SUV",filters:{condition:"new",budget:varied?635000+id*10:35000+(id%6)*1000}}};
 const res=await handler(req,{setHeader(){},status(s){this.s=s;return this},json(x){assert.equal(this.s,200);return x}});
 assert.equal(res.remaining,4-seq);
 assert.equal(new Set(res.cars.map(c=>c.family)).size,3);
 assert(res.cars.every(c=>c.imageCandidates[0].url.startsWith("https:")&&c.body===(seq?"Kombi":"SUV")));
}
const users=varied?12:2400,batch=varied?12:40,start=performance.now();
for(let i=0;i<users;i+=batch){
 for(let k=0;k<2;k++)await Promise.all(Array.from({length:batch},(_,j)=>search(i+j,k)));
 clock+=Math.floor(7*86400000/(users/batch));
}
assert.equal(counts.size,users);
assert.equal(auth,users*2);
assert.equal(feedCalls,users/batch);
assert.equal(modelCalls,0);
console.log({users,requests:auth,concurrent:batch,feedCalls,modelCalls,localTimeMs:Math.round(performance.now()-start)});

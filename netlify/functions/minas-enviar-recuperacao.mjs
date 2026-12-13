const saida=(status,obj)=>new Response(JSON.stringify(obj),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
export function handler({env=process.env,fetcher=fetch}={}){
 return async req=>{
  if(req.method!=="POST")return saida(405,{ok:false});
  const app=env.MINAS_RECOVERY_ORIGIN, supa=env.MINAS_RECOVERY_SUPABASE_URL;
  const email=env.MINAS_RECOVERY_OWNER_EMAIL, key=env.MINAS_RECOVERY_PUBLISHABLE_KEY;
  if(!app||!supa||!email||!key)return saida(503,{ok:false});
  let origem;
  try {origem=new URL(app); if(origem.protocol!=="https:"||origem.origin!==app||!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(supa))return saida(503,{ok:false});}
  catch {return saida(503,{ok:false});}
  if(req.headers.get("origin")!==origem.origin||new URL(req.url).origin!==origem.origin)return saida(403,{ok:false});
  let desafio;
  try {
    const raw=await req.text();
    if(raw.length>512)return saida(413,{ok:false});
    desafio=JSON.parse(raw)?.challenge;
  } catch{return saida(400,{ok:false});}
  if(typeof desafio!=="string"||!/^[A-Za-z0-9_-]{43}$/.test(desafio))return saida(400,{ok:false});
  const url=new URL("/auth/v1/recover",supa);
  url.searchParams.set("redirect_to",new URL("/recuperar-gestor.html",origem).href);
  try {
    const r=await fetcher(url,{method:"POST",headers:{apikey:key,"Content-Type":"application/json"},
      body:JSON.stringify({email,code_challenge:desafio,code_challenge_method:"s256"}),
      signal:AbortSignal.timeout(8000),redirect:"error"});
    if(!r.ok)return saida(r.status===429?429:503,{ok:false});
    return saida(200,{ok:true});
  } catch{return saida(503,{ok:false});}
 };
}
export default handler();
export const config={
  path:"/api/minas/gestor/recuperar",
  method:"POST",
  rateLimit:{windowSize:60,windowLimit:3,aggregateBy:["ip","domain"],action:"rate_limit"}
};

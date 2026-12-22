import {pesquisar} from "../lib/minas-pesquisa-fontes.mjs";
import {calcular,moeda} from "../../avaliacao-veiculos/calculo.mjs";
const resposta=(n,obj)=>new Response(JSON.stringify(obj),{status:n,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
const erro=(n,msg)=>resposta(n,{erro:msg});
const texto=(v,n)=>typeof v==="string"&&v.trim().length>0&&v.length<=n;
const anoValido=v=>Number.isInteger(v)&&v>=1980&&v<=2100;
const codigoValido=v=>typeof v==="string"&&/^\d{6}-\d$/.test(v);
const ambiente=()=>process.env;
const mesAtual=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit"}).format();
const agora=()=>new Date().toISOString();
function endpoint(url, path='') {
  const u=new URL(url);
  if(u.protocol!=="https:"||u.username||u.password||u.hash||u.search) throw Error("endpoint");
  return new URL(path,u).toString();
}
async function dados(fetcher,url,opts={}) {
  const r=await fetcher(url,{...opts,redirect:"error",signal:AbortSignal.timeout(4500)});
  if(!r.ok) throw Error(String(r.status));
  return r.json();
}
export function criarHandler({env=ambiente(),fetcher=fetch}={}) {
  return async req=>{
    if(req.method!=="POST")return erro(405,"Use POST.");
    const origin=req.headers.get("origin");
    if(!origin || origin!==new URL(req.url).origin)return erro(403,"Origem não autorizada.");
    if(!req.headers.get("content-type")?.startsWith("application/json"))return erro(415,"Formato inválido.");
    let input;
    try {
      const corpo=await req.text();
      if(corpo.length>3500)return erro(413,"Consulta muito longa.");
      input=JSON.parse(corpo);
      if(!input||typeof input!=="object"||Array.isArray(input))throw Error();
    } catch {return erro(400,"Consulta inválida.");}
    const allow=new Set((env.MINAS_EMAILS||"").toLowerCase().split(",").map(x=>x.trim()).filter(Boolean));
    if(!env.MINAS_AUTH_URL||!env.MINAS_AUTH_PUBLIC_KEY||!allow.size)return erro(503,"Acesso da equipe ainda não foi configurado.");
    const apikey=env.MINAS_AUTH_PUBLIC_KEY;
    if(input.acao==="entrar") {
      const email=typeof input.email==="string"?input.email.toLowerCase().trim():"";
      if(!allow.has(email)||!texto(input.senha,200))return erro(401,"Acesso não autorizado.");
      try {
        const url=new URL(endpoint(env.MINAS_AUTH_URL,"/auth/v1/token"));
        url.searchParams.set("grant_type","password");
        const r=await dados(fetcher,url,{method:"POST",headers:{apikey,"Content-Type":"application/json"},body:JSON.stringify({email,password:input.senha})});
        if(r.user?.email?.toLowerCase()!==email||!r.user?.email_confirmed_at||!r.access_token)return erro(401,"Acesso não autorizado.");
        return resposta(200,{token:r.access_token});
      } catch {return erro(401,"Não foi possível entrar. Confira os dados ou tente mais tarde.");}
    }
    const bearer=req.headers.get("authorization")||"";
    if(!/^Bearer [\w.-]{20,4000}$/.test(bearer))return erro(401,"Entre com seu acesso corporativo.");
    try {
      const user=await dados(fetcher,endpoint(env.MINAS_AUTH_URL,"/auth/v1/user"),{headers:{apikey,Authorization:bearer}});
      if(!user?.email_confirmed_at||!allow.has(String(user.email||"").toLowerCase()))return erro(403,"Acesso não autorizado.");
    } catch {return erro(401,"Sessão expirada ou indisponível.");}
    if(!anoValido(input.ano))return erro(400,"Ano-modelo inválido.");
    if(input.acao==="pesquisar") {
      const {busca,ano,condicao,km}=input;
      if(!texto(busca,100)||!/^[\p{L}\p{N} .+()/-]+$/u.test(busca)||
        !["usado","licenciado","zero"].includes(condicao)||!Number.isInteger(km)||km<0||km>999999)
        return erro(400,"Informe só marca/modelo/versão, condição e km.");
      const r=await pesquisar({veiculo:{descricao:busca.trim(),ano,condicao,km,regiao:"Belo Horizonte e RMBH"},env,fetcher});
      return r.resultado?resposta(r.status,r.resultado):erro(r.status,r.erro);
    }
    const chamada=async (url,key,payload=null)=>{
      if(!url||!key)return null;
      const headers={Authorization:"Bearer "+key,...(payload?{"content-type":"application/json"}:{})};
      return dados(fetcher,endpoint(url),{headers,...(payload?{method:"POST",body:JSON.stringify(payload)}:{})}).catch(()=>null);
    };
    if(input.acao==="buscar") {
      if(!texto(input.busca,80))return erro(400,"Informe a marca, modelo ou versão.");
      const x=await chamada(env.MINAS_CATALOGO_URL,env.MINAS_CATALOGO_TOKEN,{busca:input.busca.trim(),ano:input.ano});
      if(!Array.isArray(x?.itens))return erro(503,"O catálogo de versões ainda não está disponível.");
      const itens=x.itens.filter(v=>codigoValido(v?.codigo)&&v?.ano===input.ano&&texto(v?.rotulo,180)).slice(0,35)
        .map(({codigo,ano,rotulo})=>({codigo,ano,rotulo}));
      return resposta(200,{itens});
    }
    const {codigo,ano,condicao,km,custos}=input;
    if(input.acao!=="avaliar"||!codigoValido(codigo)||!["usado","licenciado","zero"].includes(condicao)||
       !Number.isInteger(km)||km<0||km>999999||(custos!==null&&(!Number.isFinite(custos)||custos<0||custos>1000000)))
      return erro(400,"Confira a versão, condição e quilometragem.");
    const veiculo={codigo,ano,condicao,km,regiao:"RMBH"};
    // A consulta nunca envia custos, identidade do funcionário ou regras internas aos fornecedores.
    const [f,m,a]=await Promise.all([
      chamada(env.MINAS_FIPE_URL,env.MINAS_FIPE_TOKEN,{codigo,ano,condicao}),
      chamada(env.MINAS_MERCADO_URL,env.MINAS_MERCADO_TOKEN,veiculo),
      chamada(env.MINAS_AUTO_AVALIAR_URL,env.MINAS_AUTO_AVALIAR_TOKEN,{codigo,ano,uf:"MG"})
    ]);
    const fipeOk=f?.codigo===codigo&&f?.ano===ano&&f?.referencia===mesAtual()&&f?.condicao===condicao&&moeda(f?.valor);
    const tempoAA=Date.parse(a?.conferidoEm);
    const aaOk=a?.codigo===codigo&&a?.ano===ano&&a?.uf==="MG"&&Number.isFinite(tempoAA)&&Date.now()>=tempoAA&&Date.now()-tempoAA<48*3600000&&moeda(a?.compra)&&moeda(a?.venda);
    const {mediana,top3,comps}=calcular({veiculo,anuncios:Array.isArray(m?.anuncios)?m.anuncios.slice(0,300):[]});
    // Fechamento estimado não é preço de anúncio: sem política aprovada, não oferece teto.
    const pct=env.MINAS_DESCONTO_PORCENTO?Number(env.MINAS_DESCONTO_PORCENTO):NaN;
    const fechamento=mediana&&Number.isFinite(pct)&&pct>=0&&pct<=30?Math.round(mediana*(100-pct))/100:null;
    const calc=calcular({veiculo,anuncios:comps.length?m.anuncios.slice(0,300):[],fechamento,custos,
      margem:Number(env.MINAS_MARGEM_APROVADA||NaN),folga:Number(env.MINAS_FOLGA_APROVADA||NaN)});
    return resposta(200,{consultadoEm:agora(),fipe:fipeOk?{valor:f.valor,referencia:f.referencia}:null,
      auto:aaOk?{compra:a.compra,venda:a.venda,conferidoEm:a.conferidoEm}:null,
      mediana,top3,comps:comps.slice(0,12),amostra:comps.length,fechamento,teto:calc.teto,oferta:calc.oferta,motivo:calc.motivo});
  };
}
export default (request, context) => {
  if (process.env.CONTEXT !== "deploy-preview" ||
      process.env.MINAS_AVALIACAO_PILOTO !== "ativado" ||
      !process.env.MINAS_AVALIACAO_ORIGIN ||
      new URL(request.url).origin !== process.env.MINAS_AVALIACAO_ORIGIN)
    return erro(503,"Pesquisa ao vivo desativada nesta versão.");
  return criarHandler()(request, context);
};
export const config = {rateLimit:{windowLimit:5,windowSize:60,aggregateBy:["ip","domain"]}};

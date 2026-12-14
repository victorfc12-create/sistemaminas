import test from "node:test";
import assert from "node:assert/strict";
import {criarHandler} from "../netlify/functions/minas-avaliar.mjs";
import {calcular} from "../avaliacao-veiculos/calculo.mjs";
const base={codigo:"076009-9",ano:2027,condicao:"usado",km:400};
const rodou=new Date(Date.now()-1000).toISOString();
const ad=(unidade,preco,extra={})=>({...base,unidade,preco,regiao:"RMBH",url:"https://anuncios.example/"+unidade,ativo:true,proprio:false,termos:"vista_sem_condicao",historico:"sem_indicio",conferidoEm:rodou,...extra});
test("três comparáveis únicos; resíduos de leilão, zero, ano diferente, desconhecidos e desatualizados não entram",()=>{
 const anuncios=[ad("a",120000),ad("b",125000),ad("c",135000),ad("a",110000),ad("leilao",90000,{historico:"leilao"}),ad("km",119000,{km:16000}),ad("sem-termos",98000,{termos:null}),ad("zero",145000,{condicao:"zero"}),ad("ano",118000,{ano:2026}),ad("velho",90000,{conferidoEm:"2026-01-01"}),ad("minas",95000,{proprio:true})];
 const out=calcular({veiculo:base,anuncios,fechamento:123000,custos:3000,margem:15000,folga:5000});
 assert.equal(out.comps.length,3); assert.equal(out.mediana,125000); assert.equal(out.top3,134999); assert.equal(out.teto,105000); assert.equal(out.oferta,100000);
});
test("falta de comparáveis, custos ou margem não gera teto",()=>{
 const args={veiculo:base,anuncios:[ad("a",120000),ad("b",125000),ad("c",135000)],fechamento:123000,custos:3000,margem:15000,folga:5000};
 assert.equal(calcular({...args,anuncios:args.anuncios.slice(0,2)}).teto,null);
 assert.equal(calcular({...args,custos:null}).teto,null);
 assert.equal(calcular({...args,margem:NaN}).teto,null);
});
const autorizados={MINAS_EMAILS:"pessoa@example.com",MINAS_AUTH_URL:"https://auth.example",MINAS_AUTH_PUBLIC_KEY:"public",MINAS_CATALOGO_URL:"https://dados.example/catalogo",MINAS_CATALOGO_TOKEN:"segredo",MINAS_FIPE_URL:"https://dados.example/fipe",MINAS_FIPE_TOKEN:"segredo"};
const pedido=(payload,token="",origin="https://avaliacao.example")=>new Request("https://avaliacao.example/.netlify/functions/avaliar",{method:"POST",headers:{origin,"content-type":"application/json",authorization:token},body:JSON.stringify(payload)});
test("sem token e fora da origem do app nenhuma consulta externa é disparada",async()=>{
 const h=criarHandler({env:autorizados,fetcher:()=>assert.fail("consulta indevida")});
 assert.equal((await h(pedido({acao:"buscar",ano:2027,busca:"MG4"}))).status,401);
 assert.equal((await h(pedido({},"","https://terceiro.example"))).status,403);
});
test("só a versão correta entra; não vaza custos, e FIPE de mês antigo não aparece como atual",async()=>{
 let calls=[];
 const h=criarHandler({env:autorizados,fetcher:async (url,opts)=>{
   calls.push([String(url),opts.body]);
   if(String(url).includes("auth.example"))return Response.json({email:"pessoa@example.com",email_confirmed_at:rodou});
   if(String(url).endsWith("/catalogo"))return Response.json({itens:[{codigo:base.codigo,ano:2027,rotulo:"MG 4"},{codigo:"outro",ano:2026,rotulo:"Erro"}]});
   if(String(url).endsWith("/fipe"))return Response.json({...base,valor:125048,referencia:"2022-01"});
   return Response.json({}, {status:404});
 }});
 const token="Bearer "+"a".repeat(40);
 const itens=await (await h(pedido({acao:"buscar",ano:2027,busca:"MG4"},token))).json();
 assert.equal(itens.itens.length,1);
 const x=await (await h(pedido({...base,acao:"avaliar",custos:3737},token))).json();
 assert.equal(x.fipe,null);assert.equal(x.teto,null);assert.equal(x.amostra,0);
 assert.ok(!JSON.stringify(calls).includes("3737"));
});

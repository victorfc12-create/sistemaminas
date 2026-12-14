import {test} from "node:test";
import assert from "node:assert/strict";
import {lerPesquisa,pesquisar} from "../netlify/lib/minas-pesquisa-fontes.mjs";
import {criarHandler} from "../netlify/functions/minas-avaliar.mjs";

const url="https://www.webmotors.com.br/comprar/marca/modelo/123";
const item={tipo:"anuncio",url,valor:120000,ano:"2026/2027",km:400,rotulo:"Versão em BH",referencia:"13/12/2026"};
const restrito={tipo:"auto_avaliar",url,valor:99999,referencia:"2026-12"};
const resp=(referencias=[item],cited=[url])=>({status:"completed",output:[
 {type:"web_search_call",status:"completed"},
 {type:"message",role:"assistant",content:[{type:"output_text",text:JSON.stringify({referencias}),
  annotations:cited.map(url=>({type:"url_citation",url,title:"Fonte"}))}]}
]});
test("sem citação válida ou com domínio falso não mostra valores",()=>{
 const falso="https://olx.com.br.outro.example/carros";
 assert.deepEqual(lerPesquisa(resp([item],[])).achados,[]);
 assert.deepEqual(lerPesquisa(resp([{...item,url:falso}],[falso])).achados,[]);
 assert.deepEqual(lerPesquisa(resp([restrito])).achados,[]);
 assert.equal(lerPesquisa({...resp(),status:"incomplete"}),null);
});
test("exibe achado com link citado; não transforma um anúncio em teto de compra",()=>{
 const p=lerPesquisa(resp([item,{...item,url:url+"?utm_source=compartilhamento"}]));
 assert.equal(p.achados.length,1);
 assert.equal(p.achados[0].url,url);
 assert.ok(!("teto" in p));
});
test("integração chama apenas o endpoint oficial e exige pesquisa",async()=>{
 const p=await pesquisar({veiculo:{descricao:"MG4 Urban Luxury",ano:2027,km:400},
   env:{OPENAI_API_KEY:"chave-teste",MINAS_OPENAI_MODEL:"modelo-teste"},
   fetcher:async (u,o)=>{
     assert.equal(u,"https://api.openai.com/v1/responses");
     assert.equal(o.headers.Authorization,"Bearer chave-teste");
     let body=JSON.parse(o.body);
     assert.equal(body.store,false);assert.equal(body.tool_choice,"required");
     assert.equal(body.tools[0].type,"web_search");
     return Response.json(resp());
   }});
 assert.equal(p.status,200);
 assert.equal(p.resultado.achados.length,1);
});
test("ao pesquisar, não transmite custos, segredo do login nem e-mail do avaliador",async()=>{
 let enviado;
 const env={MINAS_EMAILS:"equipe@example.com",MINAS_AUTH_URL:"https://auth.example",MINAS_AUTH_PUBLIC_KEY:"public",OPENAI_API_KEY:"chave-teste",MINAS_OPENAI_MODEL:"modelo-teste"};
 const h=criarHandler({env,fetcher:async(u,o)=>{
   if(String(u).includes("auth.example")) return Response.json({email:"equipe@example.com",email_confirmed_at:"confirmado"});
   enviado=o;return Response.json(resp());
 }});
 const r=await h(new Request("https://minas.example/.netlify/functions/avaliar",{method:"POST",headers:{
   origin:"https://minas.example",authorization:"Bearer "+"w".repeat(40),"content-type":"application/json"
 },body:JSON.stringify({acao:"pesquisar",busca:"MG4 Urban Luxury 43 kWh",ano:2027,condicao:"usado",km:400,custos:3872,senha:"nao_enviar",email:"equipe@example.com"})}));
 assert.equal(r.status,200);
 for(const v of ["3872","nao_enviar","equipe@example.com","w".repeat(40)])assert.ok(!JSON.stringify(enviado).includes(v));
});
test("não tenta consultar sem configuração real",async()=>{
 assert.equal((await pesquisar({veiculo:{},env:{},fetcher:()=>assert.fail()})).status,503);
});

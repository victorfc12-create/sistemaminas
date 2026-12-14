import test from "node:test";
import assert from "node:assert/strict";
import {simular} from "../avaliacao-veiculos/manual.mjs";
import handler from "../netlify/functions/minas-avaliar.mjs";
const exemplo={modelo:"MG4 Urban Luxury",ano:2027,km:400,condicao:"usado",venda:123000,custos:3000,margem:15000,folga:5000,fipe:null,fipeMes:"",autoCompra:null,autoVenda:null,link:""};
test("MG4: teto de 105 mil e oferta de 100 mil",()=>assert.deepEqual(simular(exemplo),{teto:105000,oferta:100000,link:null}));
test("sem margem positiva não recomenda compra",()=>assert.equal(simular({...exemplo,margem:121000}).teto,null));
test("referências manuais nunca alteram a conta",()=>assert.equal(simular({...exemplo,fipe:125048,fipeMes:"2026-12",autoCompra:100038,autoVenda:122907}).teto,105000));
test("FIPE exige mês, URL exige HTTPS e zero não aceita 400 km",()=>{
  assert.throws(()=>simular({...exemplo,fipe:125048}),/mês/);
  assert.throws(()=>simular({...exemplo,link:"javascript:alert(0)"}),/https/);
  assert.throws(()=>simular({...exemplo,condicao:"zero"}),/100 km/);
});
test("rotina de pesquisa desativada por padrão antes de qualquer chamada externa",async()=>assert.equal((await handler(new Request("https://sistemaminas.com/.netlify/functions/minas-avaliar"))).status,503));

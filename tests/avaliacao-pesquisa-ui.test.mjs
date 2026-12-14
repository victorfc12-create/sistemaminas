import test from "node:test";
import assert from "node:assert/strict";
import {pesquisarNaPrevia,filtrarExemplos} from "../avaliacao-veiculos/pesquisa-ui.mjs";
test("MG4: referências simuladas não retornam preço de compra",async()=>{
 const r=await pesquisarNaPrevia({modelo:"MG4 Urban Luxury",ano:2027,condicao:"usado",km:400});
 assert.equal(r.simulado,true); assert.equal(r.achados.length,2); assert.equal(r.teto,undefined); assert.equal(r.oferta,undefined);
});
test("T-Cross 2026 não herda a FIPE do 2027",async()=>{
 const r=await pesquisarNaPrevia({modelo:"T-Cross Highline",ano:2026,condicao:"licenciado",km:120});
 assert.equal(r.rejeitados.ano,1);assert.equal(r.achados.length,1);assert.equal(r.achados[0].tipo,"anuncio");
});
test("Kicks: exclui leilão e procedência não confirmada",async()=>{
 const q={modelo:"Kicks Exclusive",ano:2024,condicao:"usado",km:60000};
 const r=await pesquisarNaPrevia(q);
 assert.equal(r.rejeitados.proveniencia,1);assert.deepEqual(r.achados.map(x=>x.valor),[99500]);
 assert.equal(filtrarExemplos([{...q,tipo:"anuncio"}],q).achados.length,0);
});
test("quilometragem em branco não equivale a zero",async()=>{
 await assert.rejects(()=>pesquisarNaPrevia({modelo:"MG4 Urban Luxury",ano:2027,condicao:"usado",km:null}),/quilometragem/);
});

// O botão na prévia não acessa provedores. O mesmo formato de achados pode ser
// usado em um piloto autenticado, mas referências nunca preenchem preços da simulação.
const def = (ano, condicao, km) => ({ano,condicao,km});
const casos = [
 {modelo:/mg\s?4.*luxury/i, ano:2027, condicao:"usado", achados:[
    {...def(2027,"usado",null),tipo:"fipe",titulo:"FIPE simulada",rotulo:"MG4 Urban Luxury 43 kWh",valor:125000},
    {...def(2027,"usado",420),tipo:"anuncio",titulo:"Anúncio simulado",rotulo:"MG4 Urban Luxury 43 kWh · BH",valor:123500,procedencia:"sem_indicio"}
 ]},
 {modelo:/t[ -]?cross.*highline/i, ano:2026, condicao:"licenciado", achados:[
    {...def(2027,"licenciado",null),tipo:"fipe",titulo:"FIPE simulada",rotulo:"T-Cross 250 TSI Highline 2027",valor:156000},
    {...def(2026,"licenciado",120),tipo:"anuncio",titulo:"Anúncio simulado",rotulo:"T-Cross 250 TSI Highline 2026 · BH",valor:158000,procedencia:"sem_indicio"}
 ]},
 {modelo:/kicks.*exclusive/i, ano:2024, condicao:"usado", achados:[
    {...def(2024,"usado",61500),tipo:"anuncio",titulo:"Anúncio simulado",rotulo:"Kicks Exclusive 2024 · Leilão",valor:81000,procedencia:"leilao"},
    {...def(2024,"usado",60500),tipo:"anuncio",titulo:"Anúncio simulado",rotulo:"Kicks Exclusive 2024 · BH",valor:99500,procedencia:"sem_indicio"}
 ]}
];
export function filtrarExemplos(dados, alvo) {
 const faixa = alvo.km<=5000?5000:Math.min(15000,Math.round(alvo.km*.2));
 const rejeitados={ano:0,proveniencia:0,outros:0}, achados=[];
 for(const d of dados) {
   if(d.ano!==alvo.ano){rejeitados.ano++;continue;}
   if(d.condicao!==alvo.condicao || (d.tipo==="anuncio" && (!Number.isInteger(d.km)||Math.abs(d.km-alvo.km)>faixa))){rejeitados.outros++;continue;}
   if(d.tipo==="anuncio" && d.procedencia!=="sem_indicio"){rejeitados.proveniencia++;continue;}
   achados.push(d);
 }
 return {achados,rejeitados};
}
export async function pesquisarNaPrevia(alvo) {
  if(!alvo.modelo?.trim() || !Number.isInteger(alvo.ano) || !Number.isInteger(alvo.km) || alvo.km<0 || alvo.km>999999)
    throw Error("Preencha marca, modelo, versão, ano-modelo e quilometragem.");
  const c=casos.find(c=>c.modelo.test(alvo.modelo) && c.ano===alvo.ano && c.condicao===alvo.condicao);
  return {simulado:true, ...(filtrarExemplos(c?.achados??[],alvo))};
}

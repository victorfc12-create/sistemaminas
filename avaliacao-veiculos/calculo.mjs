export const reais = n => new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(n);
export const moeda = n => Number.isFinite(n) && n > 0 && n <= 100000000;
const menos = (a,b) => Math.round((a-b)*100)/100;
export function calcular({veiculo, anuncios=[], fechamento=null, custos=null, margem=null, folga=null, agora=Date.now(), demo=false}) {
  const {codigo,ano,km,condicao} = veiculo;
  const faixaKm=km===0?0:km<=5000?5000:Math.min(15000,Math.round(km*.2));
  const vistos=new Set();
  const comps=[];
  for(const a of anuncios) {
    const tempo=Date.parse(a?.conferidoEm);
    if(!a || a.codigo!==codigo || a.ano!==ano || a.condicao!==condicao ||
       !Number.isInteger(a.km) || a.km<0 || Math.abs(km-a.km)>faixaKm ||
       a.ativo!==true || a.termos!=="vista_sem_condicao" || a.historico!=="sem_indicio" ||
       a.proprio!==false || a.regiao!=="RMBH" || !moeda(a.preco) || !a.unidade ||
       typeof a.url!=="string" || !a.url.startsWith("https://") ||
       !Number.isFinite(tempo) || tempo>agora || agora-tempo>48*3600000 || vistos.has(a.unidade)) continue;
    vistos.add(a.unidade);
    comps.push({preco:a.preco, km:a.km, fonte:String(a.fonte||"Anúncio"), url:a.url, conferidoEm:a.conferidoEm});
  }
  comps.sort((a,b)=>a.preco-b.preco);
  const vendas=comps.map(a=>a.preco);
  const m=Math.floor(vendas.length/2);
  const mediana=vendas.length<3?null:(vendas.length%2?vendas[m]:(vendas[m-1]+vendas[m])/2);
  const top3=vendas.length<3?null:Math.max(0,menos(vendas[2],1));
  const custosValidos=Number.isFinite(custos)&&custos>=0&&custos<=1000000;
  const regrasValidas=moeda(margem)&&Number.isFinite(folga)&&folga>=0&&folga<=1000000;
  const podeCalcular=(demo||vendas.length>=3)&&moeda(fechamento)&&custosValidos&&regrasValidas;
  const bruto=podeCalcular?menos(menos(fechamento,custos),margem):null;
  const teto=bruto>0?bruto:null;
  return {comps,faixaKm,mediana,top3,fechamento:veiculo.condicao?fechamento:null,teto,
    oferta:teto!==null?Math.max(0,menos(teto,folga)):null,
    motivo:teto!==null?null:!demo&&vendas.length<3?"Menos de 3 anúncios equivalentes verificados. Encaminhar para revisão.":"Sem preço provável de fechamento, custos ou regra aprovada suficientes."};
}

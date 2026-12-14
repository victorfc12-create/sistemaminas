import {calcular,moeda} from "./calculo.mjs";
export function simular(d) {
  if(typeof d.modelo!=="string" || !d.modelo.trim() || d.modelo.trim().length>100 ||
    !Number.isInteger(d.ano)||d.ano<1980||d.ano>2100||
    !Number.isInteger(d.km)||d.km<0||d.km>999999||
    !["usado","licenciado","zero"].includes(d.condicao)||
    (d.condicao==="zero"&&d.km>100)||
    !moeda(d.venda)||!moeda(d.margem)||!Number.isFinite(d.custos)||d.custos<0||d.custos>1000000||
    !Number.isFinite(d.folga)||d.folga<0||d.folga>1000000) throw Error("Confira os dados do veículo e da simulação. Para 0 km sem emplacar, informe até 100 km.");
  if((d.fipe===null)!==(!d.fipeMes)||d.fipeMes&&!/^\d{4}-(0[1-9]|1[0-2])$/.test(d.fipeMes)||
     [d.fipe,d.autoCompra,d.autoVenda].some(n=>n!==null&&!moeda(n)))
    throw Error("Se informar a FIPE, inclua o mês de referência e confira os valores.");
  let link=null;
  if(d.link) {
    try {
      const u=new URL(d.link);
      if(u.protocol!=="https:"||u.username||u.password) throw Error();
      link=u.href;
    } catch {throw Error("Informe um link de anúncio que comece com https://.");}
  }
  const r=calcular({veiculo:d,fechamento:d.venda,custos:d.custos,margem:d.margem,folga:d.folga,demo:true});
  return {teto:r.teto,oferta:r.oferta,link};
}

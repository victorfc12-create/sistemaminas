import {pesquisarNaPrevia} from "./pesquisa-ui.mjs";
import {simular} from "./manual.mjs";
import {reais} from "./calculo.mjs";
const $=id=>document.getElementById(id), form=$("avaliar");
const moedaOuVazio=v=>v===""?null:Number(v);
function limpar(){ $("resultado").hidden=true;$("status").textContent="";$("fonte").removeAttribute("href");$("fonte").hidden=true; }
form.addEventListener("input",limpar);
$("exemplo").addEventListener("click",()=>{
  limpar();form.reset();
  for(const [k,v] of Object.entries({modelo:"MG4 Urban Luxury 43 kWh",ano:"2027",km:"400",condicao:"usado",venda:"123000",custos:"3000",margem:"15000",folga:"5000"}))form.elements.namedItem(k).value=v;
  $("status").textContent="Exemplo ilustrativo. Toque em Calcular para simular.";
});
form.addEventListener("submit",e=>{
  e.preventDefault();limpar();
  const d=Object.fromEntries(new FormData(form));
  for(const id of ["ano","km","venda","custos","margem","folga","fipe","autoCompra","autoVenda"])d[id]=moedaOuVazio(d[id]);
  try {
    const r=simular(d);
    $("veiculo").textContent=[d.modelo.trim(),d.ano,d.km.toLocaleString("pt-BR")+" km",form.elements.condicao.selectedOptions[0].textContent].join(" · ");
    const valores=$("valores");valores.replaceChildren();
    for(const [k,v] of [["Oferta inicial",r.oferta>0?r.oferta:null],["Teto de compra",r.teto],["Venda provável",d.venda],["FIPE informada"+(d.fipeMes?" · "+d.fipeMes:""),d.fipe],["Auto Avaliar · compra informada",d.autoCompra],["Auto Avaliar · venda informada",d.autoVenda]]){
      const bloco=document.createElement("div"),dt=document.createElement("dt"),dd=document.createElement("dd");
      dt.textContent=k;dd.textContent=v===null?"Não disponível":reais(v);bloco.append(dt,dd);valores.append(bloco);
    }
    $("aviso").textContent=r.teto?"Simulação manual: venda provável menos custos diretos e margem desejada. A oferta inicial desconta também a folga de negociação.":"Com estes valores, não há teto positivo para a margem desejada.";
    if(r.link){$("fonte").href=r.link;$("fonte").hidden=false;}
    $("resultado").hidden=false;
  }catch(e){$("status").textContent=e.message;}
});

let ultimaPesquisa=0;
function limparPesquisa(){
  ultimaPesquisa++;
  $("pesquisa-resultado").hidden=true;
  $("pesquisa-itens").replaceChildren();
  $("pesquisa-status").textContent="";
}
form.addEventListener("input",e=>{
  if(["modelo","ano","km","condicao"].includes(e.target.name))limparPesquisa();
});
$("exemplo").addEventListener("click",limparPesquisa);
$("pesquisar").addEventListener("click",async()=>{
  limparPesquisa();
  const ordem=ultimaPesquisa;
  const a=Object.fromEntries(new FormData(form));
  try{
    const r=await pesquisarNaPrevia({modelo:a.modelo,ano:moedaOuVazio(a.ano),km:moedaOuVazio(a.km),condicao:a.condicao});
    if(ordem!==ultimaPesquisa)return;
    for(const x of r.achados){
      const li=document.createElement("li");
      li.textContent=[x.titulo,reais(x.valor),x.rotulo,x.km===null?"":x.km.toLocaleString("pt-BR")+" km"].filter(Boolean).join(" · ");
      $("pesquisa-itens").append(li);
    }
    const info=[r.rejeitados.ano?"Ignorado: ano-modelo diferente.":"",
                r.rejeitados.proveniencia?"Ignorado: leilão ou procedência não confirmada.":"",
                r.rejeitados.outros?"Ignorado: condição ou km diferente.":""].filter(Boolean).join(" ");
    $("pesquisa-status").textContent=(r.achados.length?"Demonstração: nenhuma consulta real. Os resultados não entram na conta.":"Nenhum resultado simulado para esta combinação. A calculadora manual continua disponível.")+" "+info;
    $("pesquisa-resultado").hidden=!r.achados.length;
  } catch(e){if(ordem===ultimaPesquisa)$("pesquisa-status").textContent=e.message;}
});

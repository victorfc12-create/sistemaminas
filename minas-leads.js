(()=>{
const root=document.getElementById('page-leads');
if(!root)return;
const $=k=>root.querySelector('#lm'+k), esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
root.innerHTML=`<style>
#page-leads{color:#152942;max-width:1500px;margin:auto;padding:16px}
#page-leads .lmflex{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
#page-leads .lmbox{background:white;border:1px solid #dae3ee;border-radius:16px;padding:17px;min-width:0;overflow:auto}
#page-leads .lmgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:12px;margin:14px 0}
#page-leads :is(button,input,select,.lmfile){border:1px solid #cedaea;background:white;color:#174582;border-radius:9px;padding:9px;font:inherit;font-size:13px;max-width:100%}
#page-leads :is(button,select,.lmfile){cursor:pointer}
#page-leads button:hover,#page-leads button.on{background:#184db5;color:#fff}
#page-leads :is(h2,h3){margin:0 0 9px;color:#112a4b}
#page-leads small,#page-leads p{font-size:13px;line-height:1.6;color:#536787;margin:6px 0}
#page-leads .lmstats{display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:8px;margin:16px 0}
#page-leads .lmstats button{text-align:left;padding:14px}
#page-leads strong{display:block;font-size:27px;margin-top:6px}
#page-leads table{width:100%;border-collapse:collapse;white-space:nowrap;font-size:13px}
#page-leads :is(td,th){padding:10px 7px;border-bottom:1px solid #edf1f6;text-align:left;color:#213a59}
#page-leads th{background:#f3f7fd}
#page-leads a{color:#195bc5;font-weight:600}
#page-leads .lmbar{background:#e7eefb;border-radius:6px;margin:4px 0 10px}
#page-leads .lmbar div{height:5px;background:#346cda;border-radius:6px}
</style>
<div class="lmflex"><h2 style="flex:1">Análise de leads</h2><a href="https://sistema.autocerto.com/Lead/Busca" target="_blank" rel="noopener">Abrir Autocerto ↗</a><label class="lmfile">Importar consulta<input id="lmfile" hidden type="file" accept=".json"></label><button id="lmsync">Conectar ao vivo</button></div>
<p id="lmstate" role="status"></p><p id="lmtime"></p>
<details><summary>Como atualizar e interpretar os números</summary><p>Instale o Minas Conector no Chrome. Na mesma janela, entre na Consulta do Autocerto, escolha datas e filtros, clique em Localizar e depois no ícone da extensão. Volte aqui e clique em Conectar ao vivo. A consulta será refeita a cada 90 segundos com os filtros daquela aba enquanto este painel estiver aberto. Clique no ícone novamente para desativar. Altere a data final ao virar o dia.</p>
<p>O status vem do CRM. Em andamento não comprova resposta do cliente. Retornos são anotações locais neste navegador e não alteram o CRM. A finalização é feita pelo link do cliente no Autocerto. Datas dos filtros usam a entrada do lead. A fila mostra os mais antigos primeiro.</p></details>
<div class="lmflex" style="margin-top:14px">De <input type="date" id="lmde" aria-label="Início"> até <input type="date" id="lmate" aria-label="Fim"><select id="lmvendedor" aria-label="Vendedor"></select><select id="lmorigem" aria-label="Origem"></select><input id="lmq" placeholder="Cliente ou veículo" aria-label="Cliente ou veículo"><button id="lmclear">Limpar filtros</button></div>
<div id="lmout"></div>`;
const key='minas.leads.v1', memo='minas.retorno.v1';
let pack=null,follow={},mode='Todos',live=false,timeout;
try{pack=JSON.parse(sessionStorage.getItem(key));follow=JSON.parse(localStorage.getItem(memo))||{}}catch{}
const day=x=>x.data.slice(0,10).split('/').reverse().join('-'),fmt=x=>new Date(x).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'}),clean=x=>x.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const end=x=>x.status==='Finalizado',due=x=>!end(x)&&follow[x.id]?.ag,late=x=>due(x)&&due(x)<=Date.now(),done=x=>follow[x.id]?.ok;
function options(){
 for(const k of ['vendedor','origem']){
 const prev=$(k).value;
 $(k).innerHTML='<option value="">'+(k==='vendedor'?'Toda a equipe':'Todas as origens')+'</option>'+[...new Set((pack?.items||[]).map(x=>x[k]))].sort().map(v=>'<option>'+esc(v)+'</option>').join('');
 $(k).value=prev;if($(k).selectedIndex<0)$(k).value=''
 }
}
function table(head,rows){return '<table><thead><tr>'+head.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table>'}
function paint(){
 if(!pack){$('out').innerHTML='<div class="lmbox">Conecte a consulta do Autocerto ou importe o arquivo JSON para começar.</div>';return}
 $('time').textContent='Consulta de '+pack.periodo+' • Última leitura em '+fmt(pack.at)+' (BH)'+(Date.now()-pack.at>180000?' • Dados sem atualização recente':'');
 const all=pack.items.filter(x=>(!$('de').value||day(x)>=$('de').value)&&(!$('ate').value||day(x)<=$('ate').value)&&['origem','vendedor'].every(k=>!$(k).value||$(k).value===x[k])&&clean(x.nome+' '+x.carro).includes(clean($('q').value)));
 const skip=x=>['duplicidade','spam'].includes(clean(x.motivo)),valid=all.filter(x=>!skip(x));
 const pen=x=>x.status==='Pendente',work=x=>x.status==='Em andamento';
 const bins={'Todos':valid,'Pendentes':valid.filter(pen),'Em andamento':valid.filter(work),'Agendados':valid.filter(due),'Em atraso':valid.filter(late),'Retorno feito':valid.filter(done),'Finalizados':valid.filter(end),'Spam / duplicados':all.filter(skip)};
 const group=(rows,k)=>Object.entries(Object.groupBy(rows,x=>x[k]||'Sem informação')).sort((a,b)=>b[1].length-a[1].length);
 const bars=(rows,k)=>group(rows,k).map(([name,a])=>'<div style="display:flex;justify-content:space-between">'+esc(name)+'<b>'+a.length+'</b></div><div class="lmbar"><div style="width:'+100*a.length/rows.length+'%"></div></div>').join('')||'Nenhum registro';
 const list=bins[mode].slice().sort((a,b)=>(day(a)+a.data).localeCompare(day(b)+b.data));
 $('out').innerHTML='<div class="lmstats">'+Object.entries(bins).map(([k,a])=>'<button data-mode="'+k+'" class="'+(mode===k?'on':'')+'">'+k+'<strong>'+a.length+'</strong></button>').join('')+'</div><small>'+all.length+' registros na seleção. Todos exclui spam e duplicidades. Retornos podem coincidir com outras etapas.</small>'+
 '<div class="lmgrid"><div class="lmbox"><h3>Equipe</h3>'+table(['Vendedor','Total','Pend.','Andam.','Fim','Atraso'],group(valid,'vendedor').map(([n,a])=>[esc(n),a.length,...[pen,work,end,late].map(f=>a.filter(f).length)]))+'</div><div class="lmbox"><h3>Origem dos leads</h3>'+bars(valid,'origem')+'</div><div class="lmbox"><h3>Motivos de finalização</h3>'+bars(bins.Finalizados,'motivo')+'</div></div>'+
 '<div class="lmbox"><h3>'+mode+' · '+list.length+'</h3>'+(list.length?table(['Entrada','Cliente / CRM ↗','Veículo','Vendedor','Origem','Status','Últ. andamento','Finalização','Retorno no Minas'],list.map(x=>[esc(x.data),'<a target="_blank" rel="noopener" href="https://sistema.autocerto.com/Lead/Detalhes/'+x.id+'">'+esc(x.nome||x.id)+'</a>',esc(x.carro),esc(x.vendedor),esc(x.origem),esc(x.status),esc(x.ultimo),end(x)?esc(x.motivo+' · '+x.fim):'—',(done(x)?'Feito '+fmt(done(x))+'<br>':'')+(end(x)?'':(due(x)?'<b style="color:'+(late(x)?'#ae341c':'#1359b0')+'">'+fmt(due(x))+'</b><br>':'')+'<button data-ag="'+x.id+'">Agendar</button> <button data-ok="'+x.id+'">Registrar retorno</button>')])):'Nenhum lead nesta seleção.')+'</div>'
}
function accept(r){
 if(!r?.items?.length||!Array.isArray(r.items)||!Number.isFinite(r.at)||!r.items.every(x=>/^\d+$/.test(x.id)&&x.loja==='Minas Automóveis'&&['nome','data','carro','origem','vendedor','status','motivo'].every(k=>typeof x[k]==='string'))||new Set(r.items.map(x=>x.id)).size!==r.items.length)throw Error();
 sessionStorage.setItem(key,JSON.stringify(r));pack=r;options();paint()
}
function stop(msg){live=false;clearTimeout(timeout);$('sync').textContent='Conectar ao vivo';$('state').textContent=msg}
function request(){
 if(!live||!root.classList.contains('active'))return;
 $('state').textContent='Consultando Autocerto…';clearTimeout(timeout);
 timeout=setTimeout(()=>stop('Sem resposta. Confira a extensão e recarregue as duas abas.'),95000);
 window.dispatchEvent(new Event('minas-consultar'))
}
window.addEventListener('minas-resultado',e=>{
 if(!live)return;clearTimeout(timeout);
 try{const r=JSON.parse(e.detail);if(r.erro)return stop(r.erro);accept(r);$('state').textContent='Conectado • consulta automática a cada 90 s';timeout=setTimeout(request,90000)}catch{stop('Dados inválidos. Última leitura preservada.')}
});
$('sync').onclick=()=>{if(live)return stop('Atualização pausada.');live=true;$('sync').textContent='Pausar';request()};
$('file').onchange=async e=>{stop('Consulta importada • atualização automática desligada');try{accept(JSON.parse(await e.target.files[0].text()))}catch{stop('Arquivo inválido. Use uma consulta JSON do Minas.')}e.target.value=''};
for(const k of ['de','ate','vendedor','origem','q'])$(k).oninput=paint;
$('clear').onclick=()=>{for(const k of ['de','ate','vendedor','origem','q'])$(k).value='';mode='Todos';paint()};
$('out').onclick=e=>{
 const d=e.target.closest('button')?.dataset;if(!d)return;
 if(d.mode){mode=d.mode;paint();return}
 const id=d.ag||d.ok;
 if(!id)return;
 const f={...follow[id]};
 if(d.ag){
 const val=prompt('Próximo retorno em horário de BH (DD/MM/AAAA HH:MM)');if(!val)return;
 const m=val.match(/^(\d\d)\/(\d\d)\/(\d{4}) (\d\d:\d\d)$/);
 const dt=m&&Date.parse(m[3]+'-'+m[2]+'-'+m[1]+'T'+m[4]+':00-03:00');
 if(!dt||dt<=Date.now()||fmt(dt).replace(',','')!==val)return alert('Informe uma data futura válida.');
 f.ag=dt
 }else{if(!confirm('Confirmar retorno já feito ao cliente? O registro será apenas neste navegador.'))return;f.ok=Date.now();delete f.ag}
 try{const next={...follow,[id]:f};localStorage.setItem(memo,JSON.stringify(next));follow=next;paint()}catch{alert('Não foi possível salvar o retorno.')}
};
new MutationObserver(()=>{if(!root.classList.contains('active')&&live)stop('Atualização pausada ao sair da aba.');else if(root.classList.contains('active'))paint()}).observe(root,{attributes:true,attributeFilter:['class']});
window.addEventListener('storage',e=>{if(e.key===memo){follow=JSON.parse(e.newValue)||{};paint()}});
setInterval(()=>{if(root.classList.contains('active')&&!root.contains(document.activeElement))paint()},60000);
options();stop('Modo local • retornos salvos somente neste navegador.');paint()
})();
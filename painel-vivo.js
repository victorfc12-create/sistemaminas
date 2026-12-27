(()=>{
 const page=document.getElementById('page-painel-vivo');if(!page)return;
 const $=id=>document.getElementById('pv-'+id);
 let sheet=null,auto=null,loadError='',loaded=false,installed=false,local=null,busy=false,setupVisto=false;
 const LIMITE=16*60000;
 const money=v=>v==null?'—':new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(v);
 const hora=v=>new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'}).format(new Date(v));
 const node=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e};
 const blank=m=>node('p','pv-empty',m);
 const kpi=([label,val,detail,tone])=>{const c=node('div','pv-card'+(tone?' '+tone:''));c.append(node('div','pv-label',label),node('strong','pv-value',val),node('small','pv-detail',detail||''));return c};
 const fill=(id,list)=>$(id).replaceChildren(...list);
 function table(headers,rows,right=[]){
  const w=node('div','pv-table-wrap'),t=node('table','pv-table'),h=node('thead'),tr=node('tr'),b=node('tbody');
  headers.forEach((x,i)=>tr.append(node('th',right.includes(i)?'pv-num':'',x)));h.append(tr);
  for(const row of rows){const r=node('tr');row.forEach((c,i)=>{const d=node('td',right.includes(i)?'pv-num':'');if(c instanceof Node)d.append(c);else d.textContent=c;r.append(d)});b.append(r)}
  t.append(h,b);w.append(t);return w;
 }
 function bars(items,show=x=>x){
  const box=node('div'),max=Math.max(1,...items.map(x=>x.value));
  for(const x of items){const r=node('div','pv-bar-row'),l=node('div','pv-bar-label'),k=node('div','pv-track'),f=node('div','pv-fill');
   l.append(node('span','',x.name),node('b','',show(x.value)));f.style.width=Math.max(0,Math.round(x.value/max*100))+'%';k.append(f);r.append(l,k);box.append(r)}
  return box;
 }
 const espera=ms=>{const m=Math.max(0,Math.round((Date.now()-ms)/60000));return m<60?m+' min':m<1440?Math.floor(m/60)+' h':Math.floor(m/1440)+' d'};
 function selo(id,row,at){
  const e=$(id),velho=!at||Date.now()-new Date(at)>LIMITE;
  e.textContent=!row?'Ainda não conectado':!at?'Sem leitura':(velho?'⚠ Parado desde ':'● Atualizado ')+hora(at);
  e.dataset.status=velho?'error':'ok';
 }
 function planilha(){
  const d=sheet?.dados,t=d?.totais;selo('sheet-time',sheet,sheet?.lido_em);
  $('sheet-tab').textContent=d?.aba?'Aba: '+d.aba:'';
  $('sheet-error').textContent=[sheet?.erro,...(d?.avisos||[])].filter(Boolean).join(' ');
  if(!t){for(const k of ['money','month'])fill(k,[]);for(const k of ['banks','pay','costs','sales'])fill(k,[blank('Aguardando a primeira leitura da planilha.')]);return}
  const sobra=t.bancos+t.receber-t.pagar,vend=d.vendidos.filter(v=>!v.repasse).length,rep=d.vendidos.length-vend;
  fill('money',[
   ['Disponível em bancos e caixa',money(t.bancos),d.bancos.length+' contas'],
   ['A receber',money(t.receber),d.receber.length+' itens'],
   ['A pagar',money(t.pagar),'Inclui sinais e acertos'],
   ['Depois de receber e pagar',money(sobra),'Bancos + a receber − a pagar',sobra<0?'pv-bad':'pv-good']
  ].map(kpi));
  fill('month',[
   ['Custo da loja no mês',money(t.custoLoja),t.pessoais?'Mais '+money(t.pessoais)+' de pessoais':'Sem despesas pessoais lançadas'],
   ['Lucro bruto',money(t.lucroVendas),'Vendas + retornos de financeira'],
   ['Lucro do mês',money(t.lucroMes),'Depois das despesas',t.lucroMes<0?'pv-bad':'pv-good'],
   ['Veículos vendidos',vend,rep?'Mais '+rep+' repasses':'Sem repasses'],
   ['Patrimônio (carros e contas)',money(t.patrimonio),t.patrimonioAnterior?'Mês anterior: '+money(t.patrimonioAnterior):'']
  ].map(kpi));
  const linhas=a=>a.map(x=>[x.nome,money(x.valor)]);
  const bancos=[table(['Conta','Saldo'],linhas(d.bancos),[1])];
  if(d.receber.length)bancos.push(node('h4','','A receber'),table(['Origem','Valor'],linhas(d.receber),[1]));
  if(d.ajustes.length)bancos.push(node('h4','','Outros valores somados na planilha'),table(['Item','Valor'],linhas(d.ajustes),[1]),node('p','pv-note','Entram no total "em contas" da planilha ('+money(t.contasPlanilha)+'), mas não são saldo de banco.'));
  fill('banks',bancos);
  fill('pay',[d.pagar.length?table(['Item','Valor'],linhas([...d.pagar].sort((a,b)=>b.valor-a.valor)),[1]):blank('Nada a pagar na planilha.')]);
  fill('costs',[bars([...d.custos].sort((a,b)=>b.valor-a.valor).map(x=>({name:x.nome,value:x.valor})),money)]);
  fill('sales',[d.vendidos.length?table(['Veículo','Lucro'],d.vendidos.map(v=>[v.nome,v.lucro==null?'Não informado':money(v.lucro)]),[1]):blank('Nenhuma venda lançada.')]);
 }
 function autocerto(){
  const l=auto?.dados?.leads,s=auto?.dados?.stock;
  selo('lead-time',auto,l?.at);selo('stock-time',auto,s?.at);
  $('auto-error').textContent=auto?.erro||'';
  if(!l){fill('lead-kpis',[]);for(const k of ['team','origins','today','reasons'])fill(k,[blank('Aguardando a primeira leitura do Autocerto.')])}
  else{
   const mesmoDia=new Date(l.at).toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'})===new Date().toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'});
   const quando=mesmoDia?'Hoje':'No dia da última leitura',tp=l.sellers.reduce((n,v)=>n+(v.todayPending||0),0);
   fill('lead-kpis',[
    ['Leads do dia',l.today,quando+', sem spam e duplicados'],
    ['Do dia sem atendimento',tp,'Ainda "Pendente" no Autocerto',tp?'pv-bad':'pv-good'],
    ['Pendentes no mês',l.pending,'Ninguém iniciou o atendimento',l.pending?'pv-bad':'pv-good'],
    ['Parados há 2+ dias',l.stale,'Abertos e sem andamento'],
    ['Leads do mês',l.valid,l.progress+' em andamento · '+l.closed+' finalizados']
   ].map(kpi));
   fill('team',[table(['Vendedor','Dia','Dia sem atend.','Mês','Pend.','Andam.','Finaliz.','Parados'],l.sellers.map(v=>[v.name,v.today??'—',v.todayPending??'—',v.total,v.pending,v.progress,v.closed,v.stale]),[1,2,3,4,5,6,7])]);
   fill('origins',[table(['Site / origem','Dia','Mês','% do mês','Pend.'],(l.origins||[]).map(o=>[o.name,o.today,o.total,l.valid?Math.round(o.total/l.valid*100)+'%':'—',o.pending]),[1,2,3,4])]);
   const list=(l.list||[]).filter(x=>x.today||x.status==='pendente');
   fill('today',[list.length?table(['Entrada','Vendedor','Origem','Veículo','Situação','Lead'],list.map(x=>{
     const a=node('a','','Abrir ↗');a.href='https://sistema.autocerto.com/Lead/Detalhes/'+encodeURIComponent(x.id);a.target='_blank';a.rel='noopener noreferrer';
     const st=node('span',x.status==='pendente'?'pv-tag bad':'pv-tag good',x.status==='pendente'?'Sem atendimento'+(x.hora&&x.at?' há '+espera(x.at):''):x.status==='em andamento'?'Em atendimento':'Finalizado');
     return[x.at?(x.hora?hora(x.at):hora(x.at).slice(0,10).replace(',','')):'—',x.seller,x.channel,x.car||'—',st,a]})):blank('Nenhum lead do dia nem pendente.')]);
   fill('reasons',[l.reasons.length?bars(l.reasons.map(r=>({name:r.name,value:r.count}))):blank('Nenhum lead finalizado.')]);
  }
  if(!s){fill('stock-kpis',[]);for(const k of ['stock','portals'])fill(k,[blank('Aguardando a primeira leitura do estoque.')])}
  else{
   fill('stock-kpis',[['Estoque no Autocerto',s.total,'Veículos cadastrados'],['35 dias ou mais',s.aging,'Prioridade de giro'],['Sem preço no site',s.missingPrice,'Preço ausente ou zero'],['Inativos no site',s.notOnSite,'Verificar publicação']].map(kpi));
   const cars=s.cars.filter(v=>v.days>=35||!v.priceCents||!v.active);
   fill('stock',[cars.length?table(['Veículo','Placa','Dias','Preço site','Site','Portais'],cars.map(v=>[v.model,v.plate||'—',v.days??'—',v.priceCents?money(v.priceCents/100):'Não informado',v.active?'Ativo':'Inativo',v.portals.length]),[2,3,5]):blank('Nenhum veículo fora dos critérios.')]);
   fill('portals',[bars(s.portals.map(p=>({name:p.name,value:p.count})))]);
  }
  const al=[];
  if(l){const tp=l.sellers.filter(v=>v.todayPending).map(v=>v.name+' ('+v.todayPending+')');if(tp.length)al.push('Leads do dia sem atendimento: '+tp.join(', ')+'.');if(l.stale)al.push(l.stale+' leads com 2+ dias sem movimento: retomar contato.')}
  if(s){if(s.aging)al.push(s.aging+' veículos com 35+ dias: revisar giro e preço.');if(s.missingPrice)al.push(s.missingPrice+' veículos sem preço anunciado.');if(s.notOnSite)al.push(s.notOnSite+' veículos inativos no site.')}
  fill('alerts',al.length?al.map(a=>node('div','pv-alert',a)):[blank(l&&s?'Nenhum alerta agora.':'Alertas aparecem após a leitura do Autocerto.')]);
 }
 function conector(){
  $('connection').textContent=!installed?'Conector não instalado neste Chrome':local?.status==='syncing'?'Lendo o Autocerto…':local?.enabled?(local.status==='error'?'Ligado, com falha na última leitura':'Ligado neste computador'):'Instalado, desligado';
  $('connection').dataset.status=installed&&local?.enabled&&local.status!=='error'?'ok':'error';
  $('error').textContent=local?.error||'';$('connect').textContent=local?.enabled?'Conectar de novo':'Conectar ao Autocerto';
  $('stop').hidden=!local?.enabled;$('refresh').disabled=!local?.enabled||local.status==='syncing';
 }
 function render(){$('load-error').textContent=loadError;planilha();autocerto();conector();if(loaded&&!setupVisto&&(!sheet||!auto)){setupVisto=true;$('setup').open=true}}
 async function load(){
  if(busy)return;busy=true;
  try{const {data,error}=await sb.from('minas_painel').select('fonte,dados,erro,lido_em,tentativa_em');
   if(error)throw error;sheet=data.find(x=>x.fonte==='planilha')||null;auto=data.find(x=>x.fonte==='autocerto')||null;loadError='';loaded=true}
  catch{loadError='Não foi possível buscar os dados agora. Mostrando a última leitura carregada.'}
  finally{busy=false;render()}
 }
 const chave=async f=>{const {data,error}=await sb.rpc('minas_painel_chave',{p_fonte:f});if(error)throw error;return data};
 $('copy').onclick=async()=>{
  if(sheet&&!confirm('Gerar um script novo faz o anterior parar de funcionar. Continuar?'))return;
  $('copy').disabled=true;
  try{const r=await fetch('planilha-painel.txt?v=1',{cache:'no-store'});if(!r.ok)throw Error();
   const s=(await r.text()).replace('__CHAVE__',await chave('planilha')).replace('__URL__',SUPA_URL).replace('__PUBLICA__',SUPA_KEY);
   try{await navigator.clipboard.writeText(s);$('copied').textContent='Script copiado. Cole no Google Apps Script.'}
   catch{$('script').hidden=false;$('script').value=s;$('script').select();$('copied').textContent='Copie o texto abaixo.'}
  }catch{$('copied').textContent='Não foi possível gerar o script. Tente de novo.'}
  $('copy').disabled=false;
 };
 $('connect').onclick=async()=>{
  if(!installed){$('error').textContent='Instale o conector (passo 2) e recarregue esta página.';return}
  try{window.dispatchEvent(new CustomEvent('minas-live-connect',{detail:await chave('autocerto')}))}catch{$('error').textContent='Não foi possível gerar a chave. Tente de novo.'}
 };
 $('refresh').onclick=()=>window.dispatchEvent(new Event('minas-live-refresh'));
 $('stop').onclick=()=>window.dispatchEvent(new Event('minas-live-stop'));
 window.addEventListener('minas-live-data',e=>{try{const d=JSON.parse(e.detail);if(!d?.state)return;const fim=local?.status==='syncing'&&d.state.status!=='syncing';installed=true;local=d.state;if(page.classList.contains('active')){conector();if(fim)load()}}catch{}});
 const abrir=()=>{render();load();window.dispatchEvent(new Event('minas-live-get'))};
 new MutationObserver(()=>{if(page.classList.contains('active'))abrir()}).observe(page,{attributes:true,attributeFilter:['class']});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&page.classList.contains('active'))load()});
 setInterval(()=>{if(!document.hidden&&page.classList.contains('active'))load()},60000);
})();

(()=>{
 const page=document.getElementById('page-painel-vivo'),leadsPage=document.getElementById('page-leads');if(!page||!leadsPage)return;
 const $=id=>document.getElementById('pv-'+id);
 let sheet=null,auto=null,loadError='',loaded=false,installed=false,local=null,busy=false,setupVisto=false,periodo='mes';
 const LIMITE=16*60000,TZ='America/Sao_Paulo';
 const money=v=>v==null?'—':new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(v);
 const curto=v=>v==null?'—':new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL',maximumFractionDigits:0}).format(v);
 const hora=v=>new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:TZ}).format(new Date(v));
 const dia=(n=0)=>new Intl.DateTimeFormat('en-CA',{timeZone:TZ}).format(new Date(Date.now()-n*86400000));
 const br=d=>d.split('-').reverse().slice(0,2).join('/');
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
 function selo(id,row,at){const e=$(id),velho=!at||Date.now()-new Date(at)>LIMITE;e.textContent=!row?'Ainda não conectado':!at?'Sem leitura':(velho?'⚠ Parado desde ':'● Atualizado ')+hora(at);e.dataset.status=velho?'error':'ok'}

 // ---- nomes e cruzamento de leads com vendas
 const chaveNome=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toUpperCase();
 const nome=s=>{const p=String(s||'').trim().toLowerCase().split(/\s+/).filter(Boolean);if(!p.length)return'Não informado';const c=x=>x[0].toUpperCase()+x.slice(1);return p.length>1?c(p[0])+' '+c(p[p.length-1]):c(p[0])};
 const ehSite=m=>/olx|webmotors|mercado|seminovos|mobiauto|usados|na ?pista|icarros|instagram|facebook|\bsite\b|google|tiktok/i.test(m||'');
 function cruzar(de,ate){
  const l=auto?.dados?.leads,s=auto?.dados?.sales,dentro=d=>d>=de&&d<=ate;
  const leads=(l?.days||[]).filter(x=>dentro(x[0])),vendas=(s?.list||[]).filter(x=>dentro(x.date));
  const por=(kl,kv,fmt)=>{const m=new Map(),g=k=>{const id=chaveNome(k)||'?';if(!m.has(id))m.set(id,{name:fmt(k),leads:0,vendas:0,valor:0});return m.get(id)};
   for(const x of leads)g(x[kl]).leads+=x[3];for(const v of vendas){const o=g(v[kv]);o.vendas++;o.valor+=v.value}
   return[...m.values()].sort((a,b)=>b.vendas-a.vendas||b.leads-a.leads)};
  return{leads,vendas,nLeads:leads.reduce((n,x)=>n+x[3],0),sites:por(1,'media',x=>x||'Não informada'),vendedores:por(2,'seller',nome)};
 }
 const campeao=(a,k)=>{const top=Math.max(0,...a.map(x=>x[k]));if(!top)return null;const v=a.filter(x=>x[k]===top).map(x=>x.name),e=v.length>1;return{nomes:e?v.slice(0,-1).join(', ')+' e '+v.at(-1):v[0],n:top,cada:e?' cada':''}};
 const plural=(n,a,b)=>n+' '+(n===1?a:b);
 const inicioMes=()=>dia().slice(0,8)+'01';

 // ---- painel simples
 function resultado(){
  const d=sheet?.dados,t=d?.totais;selo('sheet-time',sheet,sheet?.lido_em);
  $('sheet-error').textContent=[sheet?.erro,...(d?.avisos||[])].filter(Boolean).join(' ');
  if(!t){fill('money',[]);for(const k of ['banks','pay','costs','sales'])fill(k,[blank('Aguardando a primeira leitura da planilha.')])}
  else{
   const sobra=t.bancos+t.receber-t.pagar,vend=d.vendidos.filter(v=>!v.repasse).length,rep=d.vendidos.length-vend;
   fill('money',[
    ['Em bancos e caixa',curto(t.bancos),'Mais '+curto(t.receber)+' a receber'],
    ['A pagar',curto(t.pagar),(sobra<0?'Faltam ':'Sobram ')+curto(Math.abs(sobra))+' depois de receber e pagar','pv-bad'],
    ['Lucro do mês',curto(t.lucroMes),'Depois das despesas',t.lucroMes<0?'pv-bad':'pv-good'],
    ['Custo do mês',curto(t.custoLoja+(t.pessoais||0)),t.pessoais?'Loja '+curto(t.custoLoja)+' + pessoais '+curto(t.pessoais):'Despesas da loja'],
    ['Carros vendidos',vend,rep?'Mais '+plural(rep,'repasse','repasses')+' na planilha':'Na planilha'],
    ['Patrimônio',curto(t.patrimonio),t.patrimonioAnterior?'Mês anterior: '+curto(t.patrimonioAnterior):'']
   ].map(kpi));
   const linhas=a=>a.map(x=>[x.nome,money(x.valor)]),bancos=[table(['Conta','Saldo'],linhas(d.bancos),[1])];
   if(d.receber.length)bancos.push(node('h4','','A receber'),table(['Origem','Valor'],linhas(d.receber),[1]));
   if(d.ajustes.length)bancos.push(node('h4','','Outros valores somados na planilha'),table(['Item','Valor'],linhas(d.ajustes),[1]),node('p','pv-note','Entram no total "em contas" da planilha ('+money(t.contasPlanilha)+'), mas não são saldo de banco.'));
   fill('banks',bancos);
   fill('pay',[d.pagar.length?table(['Item','Valor'],linhas([...d.pagar].sort((a,b)=>b.valor-a.valor)),[1]):blank('Nada a pagar na planilha.')]);
   fill('costs',[bars([...d.custos].sort((a,b)=>b.valor-a.valor).map(x=>({name:x.nome,value:x.valor})),money)]);
   fill('sales',[d.vendidos.length?table(['Veículo','Lucro'],d.vendidos.map(v=>[v.nome,v.lucro==null?'Não informado':money(v.lucro)]),[1]):blank('Nenhuma venda lançada.'),node('p','pv-note','O lucro bruto do mês ('+money(t.lucroVendas)+') soma também os retornos de financeira. Aba lida: '+(d.aba||'')+'.')]);
  }
  const l=auto?.dados?.leads,s=auto?.dados?.stock,v=auto?.dados?.sales;selo('com-time',auto,l?.at);
  if(!l)fill('com',[blank('Aguardando a leitura do Autocerto.')]);
  else{
   const tp=l.sellers.reduce((n,x)=>n+(x.todayPending||0),0),c=cruzar(inicioMes(),dia()),site=campeao(c.sites.filter(x=>ehSite(x.name)),'vendas'),vd=campeao(c.vendedores.filter(x=>x.name!=='Não informado'),'vendas');
   fill('com',[['Leads do dia',l.today,l.valid+' no mês'],['Do dia sem atendimento',tp,'Pendentes no Autocerto',tp?'pv-bad':'pv-good'],
    ['Site campeão do mês',site?.nomes||'—',site?plural(site.n,'venda','vendas')+site.cada:v?'Nenhuma venda por site':'Aguardando as vendas'],
    ['Vendedor campeão do mês',vd?.nomes||'—',vd?plural(vd.n,'venda','vendas')+vd.cada:v?'Nenhuma venda':'Aguardando as vendas']].map(kpi));
  }
  selo('stock-time',auto,s?.at);
  if(!s){for(const k of ['stock-kpis','portals'])fill(k,[]);fill('stock',[blank('Aguardando a primeira leitura do estoque.')])}
  else{
   fill('stock-kpis',[['No Autocerto',s.total,'Veículos cadastrados'],['35 dias ou mais',s.aging,'Prioridade de giro'],['Sem preço no site',s.missingPrice,'Preço ausente ou zero'],['Inativos no site',s.notOnSite,'Verificar publicação']].map(kpi));
   const cars=s.cars.filter(x=>x.days>=35||!x.priceCents||!x.active);
   fill('stock',[cars.length?table(['Veículo','Placa','Dias','Preço site','Site','Portais'],cars.map(x=>[x.model,x.plate||'—',x.days??'—',x.priceCents?money(x.priceCents/100):'Não informado',x.active?'Ativo':'Inativo',x.portals.length]),[2,3,5]):blank('Nenhum veículo fora dos critérios.')]);
   fill('portals',[bars(s.portals.map(p=>({name:p.name,value:p.count})))]);
  }
 }

 // ---- análise de leads e vendas
 function leads(){
  const l=auto?.dados?.leads,v=auto?.dados?.sales;selo('lead-time',auto,l?.at);$('auto-error').textContent=auto?.erro||'';
  for(const b of leadsPage.querySelectorAll('[data-periodo]'))b.classList.toggle('on',b.dataset.periodo===periodo);
  const ids=['champs','bysite','byseller','daily','soldlist','today','team','reasons'];
  if(!l){for(const k of ids)fill(k,[]);fill('champs',[blank('Aguardando a primeira leitura do Autocerto.')]);return}
  const hoje=dia(),mes=inicioMes(),faixas={hoje:[hoje,hoje,'hoje'],ontem:[dia(1),dia(1),'ontem'],semana:[dia(6)<mes?mes:dia(6),hoje,'nos últimos 7 dias'],mes:[mes,hoje,'no mês']};
  const [de,ate,quando]=faixas[periodo],antigo=!l.days||!v,c=cruzar(de,ate);
  $('need').hidden=!antigo;
  const sites=c.sites.filter(x=>ehSite(x.name)),sv=campeao(sites,'vendas'),sl=campeao(sites,'leads'),vd=campeao(c.vendedores.filter(x=>x.name!=='Não informado'),'vendas');
  fill('champs',antigo?[]:[
   ['🏆 Site campeão de vendas',sv?.nomes||'—',sv?plural(sv.n,'venda','vendas')+sv.cada+' '+quando:'Nenhuma venda por site '+quando,sv?'pv-good':''],
   ['Site que mais trouxe leads',sl?.nomes||'—',sl?plural(sl.n,'lead','leads')+sl.cada+' '+quando:'Nenhum lead '+quando],
   ['Vendedor campeão',vd?.nomes||'—',vd?plural(vd.n,'venda','vendas')+vd.cada+' '+quando:'Nenhuma venda '+quando],
   ['Leads',c.nLeads,'Chegaram '+quando],
   ['Vendas',c.vendas.length,money(c.vendas.reduce((n,x)=>n+x.value,0))+' '+quando]
  ].map(kpi));
  const taxa=x=>x.leads?(x.vendas/x.leads*100).toFixed(1).replace('.',',')+'%':'—',linha=x=>[x.name,x.leads,x.vendas,taxa(x),money(x.valor)],cab=n=>[n,'Leads','Vendas','Vendas/leads','Valor vendido'];
  if(antigo){for(const k of ['bysite','byseller','daily','soldlist'])fill(k,[blank('Aguardando o conector novo.')])}
  else{
   const fora=c.sites.filter(x=>!ehSite(x.name));
   fill('bysite',[sites.length?table(cab('Site'),sites.map(linha),[1,2,3,4]):blank('Sem leads nem vendas por site '+quando+'.'),...(fora.length?[node('h4','','Vendas que não vieram de site'),table(['Origem','Vendas','Valor vendido'],fora.map(x=>[x.name,x.vendas,money(x.valor)]),[1,2])]:[])]);
   fill('byseller',[c.vendedores.length?table(cab('Vendedor'),c.vendedores.map(linha),[1,2,3,4]):blank('Sem movimento '+quando+'.')]);
   const dias=[];for(let i=0;;i++){const d=dia(i);if(d<mes)break;dias.push(d)}
   fill('daily',[table(['Dia','Leads','Site com mais leads','Vendas','Vendas por site','Vendas por vendedor'],dias.map(d=>{const x=cruzar(d,d),m=campeao(x.sites.filter(y=>ehSite(y.name)),'leads'),lista=a=>a.filter(y=>y.vendas).map(y=>y.name+' '+y.vendas).join(', ')||'—';return[br(d),x.nLeads,m?m.nomes+' ('+m.n+')':'—',x.vendas.length,lista(x.sites),lista(x.vendedores)]}),[1,3])]);
   const vs=[...c.vendas].sort((a,b)=>b.date.localeCompare(a.date));
   fill('soldlist',[vs.length?table(['Data','Veículo','Placa','Vendedor','Origem','Valor'],vs.map(x=>[br(x.date),x.car,x.plate||'—',x.seller?nome(x.seller):node('span','pv-tag bad','Não informado'),x.media||node('span','pv-tag bad','Não informada'),money(x.value)]),[5]):blank('Nenhuma venda '+quando+'.')]);
  }
  const semMidia=(v?.list||[]).filter(x=>!x.media).length,semVend=(v?.list||[]).filter(x=>!x.seller).length,plan=sheet?.dados?.vendidos?.length,av=[];
  if(semMidia)av.push(plural(semMidia,'venda do mês está','vendas do mês estão')+' sem a origem no Autocerto e não '+(semMidia===1?'conta':'contam')+' para nenhum site.');
  if(semVend)av.push(plural(semVend,'venda está','vendas estão')+' sem vendedor.');
  if(v&&plan!=null&&plan!==v.list.length)av.push('O Autocerto registra '+v.list.length+' vendas no mês e a planilha, '+plan+'.');
  if(v?.ignored)av.push(plural(v.ignored,'registro com valor zero ficou','registros com valor zero ficaram')+' de fora.');
  fill('quality',av.map(a=>node('div','pv-alert',a)));
  const list=(l.list||[]).filter(x=>x.today||x.status==='pendente');
  fill('today',[list.length?table(['Entrada','Vendedor','Origem','Veículo','Situação','Lead'],list.map(x=>{const a=node('a','','Abrir ↗');a.href='https://sistema.autocerto.com/Lead/Detalhes/'+encodeURIComponent(x.id);a.target='_blank';a.rel='noopener noreferrer';
    const st=node('span',x.status==='pendente'?'pv-tag bad':'pv-tag good',x.status==='pendente'?'Sem atendimento'+(x.hora&&x.at?' há '+espera(x.at):''):x.status==='em andamento'?'Em atendimento':'Finalizado');
    return[x.at?(x.hora?hora(x.at):hora(x.at).slice(0,10)):'—',nome(x.seller),x.channel,x.car||'—',st,a]})):blank('Nenhum lead do dia nem pendente.')]);
  fill('team',[table(['Vendedor','Leads do dia','Do dia sem atend.','Pendentes','Em andamento','Finalizados','Parados 2+ dias'],l.sellers.map(x=>[nome(x.name),x.today??'—',x.todayPending??'—',x.pending,x.progress,x.closed,x.stale]),[1,2,3,4,5,6])]);
  fill('reasons',[l.reasons.length?bars(l.reasons.slice(0,10).map(r=>({name:r.name,value:r.count}))):blank('Nenhum lead finalizado.')]);
 }
 function conector(){
  $('connection').textContent=!installed?'Conector não instalado neste Chrome':local?.status==='syncing'?'Lendo o Autocerto…':local?.enabled?(local.status==='error'?'Ligado, com falha na última leitura':'Ligado neste computador'):'Instalado, desligado';
  $('connection').dataset.status=installed&&local?.enabled&&local.status!=='error'?'ok':'error';
  $('error').textContent=local?.error||'';$('connect').textContent=local?.enabled?'Conectar de novo':'Conectar ao Autocerto';
  $('stop').hidden=!local?.enabled;$('refresh').disabled=!local?.enabled||local.status==='syncing';
 }
 const ativa=()=>page.classList.contains('active')||leadsPage.classList.contains('active');
 function render(){$('load-error').textContent=loadError;$('load-error2').textContent=loadError;resultado();leads();conector();if(loaded&&!setupVisto&&(!sheet||!auto?.dados?.sales)){setupVisto=true;$('setup').open=true}}
 async function load(){
  if(busy)return;busy=true;
  try{const {data,error}=await sb.from('minas_painel').select('fonte,dados,erro,lido_em,tentativa_em');
   if(error)throw error;sheet=data.find(x=>x.fonte==='planilha')||null;auto=data.find(x=>x.fonte==='autocerto')||null;loadError='';loaded=true}
  catch{loadError='Não foi possível buscar os dados agora. Mostrando a última leitura carregada.'}
  finally{busy=false;render()}
 }
 const chave=async f=>{const {data,error}=await sb.rpc('minas_painel_chave',{p_fonte:f});if(error)throw error;return data};
 $('copy').onclick=async()=>{
  if(sheet&&!confirm('A planilha já está ligada. Gerar um script novo faz o atual parar de funcionar. Continuar?'))return;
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
 leadsPage.addEventListener('click',e=>{const p=e.target.closest('[data-periodo]')?.dataset.periodo;if(p){periodo=p;leads()}});
 window.addEventListener('minas-live-data',e=>{try{const d=JSON.parse(e.detail);if(!d?.state)return;const fim=local?.status==='syncing'&&d.state.status!=='syncing';installed=true;local=d.state;if(ativa()){conector();if(fim)load()}}catch{}});
 const abrir=()=>{render();load();window.dispatchEvent(new Event('minas-live-get'))};
 for(const p of [page,leadsPage])new MutationObserver(()=>{if(p.classList.contains('active'))abrir()}).observe(p,{attributes:true,attributeFilter:['class']});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&ativa())load()});
 setInterval(()=>{if(!document.hidden&&ativa())load()},60000);
})();

const ALARM='minas-live-sync';
let pending=null;
const DELAY=5;
const BASE='https://sistema.autocerto.com';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function report(){
 const {snapshot=null,state={enabled:false,status:'paused'}}=await chrome.storage.local.get(['snapshot','state']);
 return {snapshot,state};
}
async function setState(patch){
 const {state={enabled:false}}=await chrome.storage.local.get('state');
 await chrome.storage.local.set({state:{...state,...patch}});
}
async function inFreshTab(path,func){
 let tab;
 try{
   tab=await chrome.tabs.create({url:BASE+path,active:false});
   const deadline=Date.now()+35000;
   while(Date.now()<deadline){
     const t=await chrome.tabs.get(tab.id);
     if(t.status==='complete'){ 
       if(!t.url?.startsWith(BASE+'/'))throw Error('Entre no Autocerto neste Chrome.');
       break;
     }
     await sleep(400);
   }
   const [result]=await chrome.scripting.executeScript({target:{tabId:tab.id},func});
   if(!result?.result)throw Error('Não foi possível ler a consulta.');
   if(result.result.error)throw Error(result.result.error);
   return result.result;
 }finally{if(tab)await chrome.tabs.remove(tab.id).catch(()=>{})}
}
function readStock(){
 const normalize=s=>String(s||'').replace(/\s+/g,' ').trim();
 const text=document.body.innerText;
 if(!/Minas Automóveis/i.test(text))return {error:'Sessão do Autocerto não identificada como Minas Automóveis.'};
 const h=[...document.querySelectorAll('h1')].find(x=>/veículos em estoque/i.test(x.innerText));
 const total=Number(h?.innerText.match(/\d+/)?.[0]);
 const table=[...document.querySelectorAll('table')].find(t=>/WebMotors/i.test(t.tHead?.innerText||'')&&t.tBodies[0]);
 if(!h||!table||!Number.isInteger(total))return {error:'Lista de estoque não encontrada.'};
 const rows=[...table.tBodies[0].rows];
 if(rows.length!==total)return {error:'Estoque incompleto: '+rows.length+' de '+total+'.'};
 const portalNames=[...table.tHead.rows[0].cells].slice(1).map(c=>normalize(c.innerText.split('\n')[0]));
 const parseMoney=s=>{const m=s.match(/R\$\s*([\d.]+,\d{2})/);return m?Math.round(Number(m[1].replace(/\./g,'').replace(',','.'))*100):null};
 const cars=rows.map(r=>{
   const c=r.cells[0],s=c.innerText,days=Number(s.match(/(\d+)\s*dias?/i)?.[1]);
   const model=normalize(c.querySelector('a[href*="/Veiculo/Editar/"] strong')?.innerText||[...c.querySelectorAll('a[href*="/Veiculo/Editar/"]')].find(a=>a.innerText.trim())?.innerText||'Veículo');
   const plate=s.match(/\b[A-Z]{3}-?[0-9][A-Z0-9][0-9]{2}\b/)?.[0]||'';
   const sitePrice=parseMoney(s.split(/Classificados/i)[0]);
   const portals=[...r.cells].slice(1).map((x,i)=>/Ver anúncio/i.test(x.innerText)?portalNames[i]:null).filter(Boolean);
   return {model,plate,days:Number.isFinite(days)?days:null,priceCents:sitePrice,active:/\bAtivo no site\b/i.test(s)&&!/Inativo no site/i.test(s),portals};
 });
 const aging=cars.filter(v=>v.days!==null&&v.days>=35);
 return {at:Date.now(),total,aging:aging.length,agingPriceCents:aging.reduce((a,v)=>a+(v.priceCents||0),0),missingPrice:cars.filter(v=>!v.priceCents).length,notOnSite:cars.filter(v=>!v.active).length,portals:portalNames.map(name=>({name,count:cars.filter(v=>v.portals.includes(name)).length})),cars:cars.sort((a,b)=>(b.days??-1)-(a.days??-1))};
}
async function readLeads(){
 const norm=s=>String(s||'').replace(/\s+/g,' ').trim(), clean=s=>norm(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const pause=ms=>new Promise(r=>setTimeout(r,ms));
 if(!/Minas Automóveis/i.test(document.body.innerText))return {error:'Entre no Autocerto com a conta da Minas Automóveis.'};
 const button=name=>[...document.querySelectorAll('button')].find(b=>norm(b.innerText)===name&&b.getClientRects().length&&!b.disabled);
 const wait=async(fn,ms=20000)=>{let end=Date.now()+ms;while(Date.now()<end){let out=fn();if(out)return out;await pause(250)}return null};
 const table=()=>[...document.querySelectorAll('table')].find(t=>t.getClientRects().length&&/Últ\. andamento/i.test(t.tHead?.innerText||'')&&/Vendedor/i.test(t.tHead?.innerText||''));
 const allRows=()=>[...(table()?.tBodies[0]?.rows||[])].filter(r=>r.querySelector('a[href*="/Lead/Detalhes/"]'));
 const total=()=>{const art=[...document.querySelectorAll('article')].find(a=>a.contains(table()));const m=(art?.getAttribute('aria-label')||art?.innerText||'').match(/(?:^|\n)([\d.]+)\s+leads?\b/i);return m?Number(m[1].replace(/\./g,'')):null};
 const reset=button('Limpar filtros');if(!reset)return {error:'Consulta de leads não encontrada.'};
 reset.click();await pause(400);
 const month=button('Este mês');if(!month)return {error:'Filtro mensal não encontrado.'};
 month.click();await pause(350);
 const search=button('Localizar');if(!search)return {error:'Botão de consulta indisponível.'};
 search.click();
 const found=await wait(()=>{const n=total();return n!==null&&(n===0||allRows().length)?{n}:null});
 if(!found)return {error:'Consulta mensal não respondeu.'};
 const expected=found.n;
 // Carregamento por lotes, sempre verificando cobertura integral antes de publicar.
 for(let i=0;allRows().length<expected&&i<100;i++){
   const before=allRows().length;
   const more=[...document.querySelectorAll('button')].find(b=>/Carregar mais/i.test(b.innerText)&&b.getClientRects().length&&!b.disabled);
   if(!more)break;more.click();
   if(!await wait(()=>allRows().length>before,15000))break;
 }
 const rows=allRows();
 if(rows.length!==expected)return {error:'Consulta incompleta: '+rows.length+' de '+expected+' leads.'};
 const t=table();
 const heads=[...t.tHead.rows[0].cells].map(x=>clean(x.textContent));
 const index=name=>heads.indexOf(clean(name));
 const needed=['Data','Últ. andamento','Mídia','Status','Vendedor','Situação','Loja'];
 if(needed.some(n=>index(n)<0))return {error:'Colunas da consulta alteradas. O conector precisa de atualização.'};
 const dateObj=s=>{const m=String(s||'').match(/(\d\d)\/(\d\d)\/(\d{4})/);return m?Date.UTC(+m[3],+m[2]-1,+m[1]):null};
 const todayString=new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',year:'numeric'}).format(new Date());
 const today=dateObj(todayString);
 const sellers=Object.create(null),channels=Object.create(null),reasons=Object.create(null);let todayCount=0,pending=0,progress=0,closed=0,stale=0,spam=0,unexplained=0,lojaCount=0;
 const ids=new Set();
 for(const r of rows){
   const v=name=>norm(r.cells[index(name)]?.innerText||r.cells[index(name)]?.textContent);
   const id=r.querySelector('a[href*="/Lead/Detalhes/"]')?.getAttribute('href');
   if(!id||ids.has(id))return {error:'Consulta com linhas repetidas ou sem identificação.'};ids.add(id);
   if(clean(v('Loja'))!=='minas automoveis')return {error:'A consulta inclui outra loja; não foi publicada.'};
   lojaCount++;
   const status=clean(v('Status')),reason=v('Motivo de finalização')||v('Situação'),reasonClean=clean(reason);
   if(['spam','duplicidade'].includes(reasonClean)){spam++;continue}
   const vendor=v('Vendedor')||'Sem responsável',channel=v('Mídia')||'Sem origem';
   const a=sellers[vendor]??=( {name:vendor,total:0,pending:0,progress:0,closed:0,stale:0} );
   a.total++;channels[channel]=(channels[channel]||0)+1;
   const date=dateObj(v('Data'));if(date===today)todayCount++;
   if(status==='pendente'){pending++;a.pending++}
   else if(status==='em andamento'){progress++;a.progress++}
   else if(status==='finalizado'){closed++;a.closed++;const label=reason&&reason!=='—'?reason:'Sem motivo';reasons[label]=(reasons[label]||0)+1;if(label==='Sem motivo')unexplained++}
   if(status==='pendente'||status==='em andamento'){
     const last=dateObj(v('Últ. andamento'))??date;
     if(last!==null&&today-last>=2*86400000){stale++;a.stale++}
   }
 }
 const grouped=o=>Object.entries(o).map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count);
 return {at:Date.now(),period:'Mês atual',raw:lojaCount,valid:lojaCount-spam,today:todayCount,pending,progress,closed,stale,spam,unexplained,sellers:Object.values(sellers).sort((a,b)=>b.total-a.total),channels:grouped(channels),reasons:grouped(reasons)};
}
async function sync(){
 if(pending)return pending;
 pending=(async()=>{
   const {snapshot=null,state}=await report();if(!state.enabled)return;
   await setState({status:'syncing',error:null});
   const results=await Promise.allSettled([inFreshTab('/Veiculo/Lista',readStock),inFreshTab('/Lead/Busca',readLeads)]);
   const latest=await report();if(!latest.state.enabled)return;
   const stock=results[0].status==='fulfilled'?results[0].value:snapshot?.stock;
   const leads=results[1].status==='fulfilled'?results[1].value:snapshot?.leads;
   const errors=results.map((r,i)=>r.status==='rejected'?((i?'Leads: ':'Estoque: ')+(r.reason?.message||'Falha na leitura.')):null).filter(Boolean);
   if(stock||leads)await chrome.storage.local.set({snapshot:{stock:stock||null,leads:leads||null}});
   await setState({status:errors.length?'error':'ready',error:errors.join(' | ')||null,checkedAt:Date.now()});
 })().catch(e=>setState({status:'error',error:e.message})).finally(()=>{pending=null});
 return pending;
}
chrome.runtime.onMessage.addListener((m,s,respond)=>{
 if(!s.url?.startsWith('https://sistemaminas.com/'))return;
 (async()=>{
    if(m.kind==='connect'){await setState({enabled:true,status:'syncing',error:null});await chrome.alarms.create(ALARM,{periodInMinutes:DELAY});sync()}
    if(m.kind==='stop'){await chrome.alarms.clear(ALARM);await setState({enabled:false,status:'paused',error:null})}
    if(m.kind==='refresh'){const {state}=await report();if(state.enabled)sync()}
    respond(await report());
 })().catch(e=>respond({error:e.message}));
 return true;
});
chrome.alarms.onAlarm.addListener(a=>{if(a.name===ALARM)sync()});
chrome.runtime.onStartup.addListener(async()=>{const {state}=await report();if(state.enabled){await chrome.alarms.create(ALARM,{periodInMinutes:DELAY});sync()}});

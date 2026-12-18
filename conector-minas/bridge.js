(() => {
  const send = (kind) => chrome.runtime.sendMessage({kind}).then(data => {
    window.dispatchEvent(new CustomEvent('minas-live-data', {detail: JSON.stringify(data)}));
  }).catch(() => window.dispatchEvent(new CustomEvent('minas-live-data', {detail:JSON.stringify({error:'Conector indisponível. Recarregue esta página.'})})));
  window.addEventListener('minas-live-get', () => send('get'));
  window.addEventListener('minas-live-connect', () => send('connect'));
  window.addEventListener('minas-live-stop', () => send('stop'));
  window.addEventListener('minas-live-refresh', () => send('refresh'));
  chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&(changes.snapshot||changes.state))send('get')});
  send('get');
})();

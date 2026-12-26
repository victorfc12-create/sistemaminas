export const MSG_LIMITE="A nova senha precisa ter de 14 a 72 caracteres, com no máximo 72 bytes.";
export function validarSenha(nova,confirmacao){
  if(typeof nova!=="string"||nova.length<14||new TextEncoder().encode(nova).length>72||!nova.trim())return MSG_LIMITE;
  return nova===confirmacao?null:"As duas senhas não conferem.";
}

const chaveNavegador="minas-recovery-verifier-v1";
const base64url = bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
export async function desafioPKCE(){
  const verifier=base64url(crypto.getRandomValues(new Uint8Array(32)));
  const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(verifier));
  return {verifier,challenge:base64url(new Uint8Array(hash))};
}
export async function pedirLink(fetcher,storage){
 const {verifier,challenge}=await desafioPKCE();
 const anterior=storage.getItem(chaveNavegador);
 // Guarda o novo verificador antes do envio para não perder uma resposta muito rápida.
 storage.setItem(chaveNavegador,verifier);
 try {
  const r=await fetcher("/api/minas/gestor/recuperar",{method:"POST",redirect:"error",headers:{"Content-Type":"application/json"},body:JSON.stringify({challenge})});
  if(r.ok)return "O link foi solicitado. Veja seu e-mail e abra o link neste mesmo navegador e dispositivo.";
  if(storage.getItem(chaveNavegador)===verifier){if(anterior) storage.setItem(chaveNavegador,anterior); else storage.removeItem(chaveNavegador);}
  if(r.status===429)return "Aguarde antes de pedir outro link.";
  return "Não foi possível solicitar o link agora. Tente novamente mais tarde.";
 } catch {
  return "Não consegui confirmar o envio. Confira seu e-mail antes de solicitar outro link.";
 }
}
export async function trocarSenha(rpc,nova,confirmacao) {
  const erro=validarSenha(nova,confirmacao);
  if(erro)return {ok:false,msg:erro};
  const r=await rpc("minas_reset_admin_password",{p_new_password:nova});
  if(r!==true)return {ok:false,msg:"Não foi possível concluir. Solicite um novo link se o anterior tiver vencido."};
  return {ok:true,msg:"Senha de gestor alterada. Volte ao Sistema Minas e teste a nova senha."};
}
async function montar(){
  const $=id=>document.getElementById(id);
  const aviso=t=>{$("aviso").textContent=t;};
  const pedir=$("pedir"), trocar=$("trocar");
  if(typeof SUPA_URL==="undefined"||typeof SUPA_KEY==="undefined"||!crypto.subtle){
    aviso("A recuperação não está disponível.");return;
  }
  const u=new URL(location.href);
  const code=u.searchParams.get("code");
  const bad=u.searchParams.has("error")||u.hash.length>0;
  u.search="";u.hash="";
  if(location.href!==u.href)history.replaceState(null,"",u.href);
  let access=null;
  const rpc=async (nome,parametros={})=>{
    const r=await fetch(new URL("/rest/v1/rpc/"+nome,SUPA_URL),{method:"POST",redirect:"error",
      headers:{Authorization:"Bearer "+access,apikey:SUPA_KEY,"Content-Type":"application/json"},
      body:JSON.stringify(parametros)});
    if(!r.ok)return false;
    return r.json();
  };
  if(code&&!bad){
    const verifier=localStorage.getItem(chaveNavegador);
    localStorage.removeItem(chaveNavegador);
    try {
      if(!verifier)throw Error();
      const url=new URL("/auth/v1/token",SUPA_URL);
      url.searchParams.set("grant_type","pkce");
      const r=await fetch(url,{method:"POST",redirect:"error",headers:{apikey:SUPA_KEY,"Content-Type":"application/json"},
        body:JSON.stringify({auth_code:code,code_verifier:verifier})});
      if(!r.ok)throw Error();
      access=(await r.json()).access_token;
      if(!access||await rpc("minas_can_reset_admin_password")!==true)throw Error();
      trocar.hidden=false;aviso("Escolha uma nova senha.");
    } catch {access=null;pedir.hidden=false;aviso("Link inválido ou aberto em outro navegador. Peça um novo link neste navegador.");}
  } else {
    pedir.hidden=false;aviso(bad?"Link inválido ou vencido. Peça um novo.":"Envie um link de uso único para redefinir a senha.");
  }
  pedir.addEventListener("submit",async e=>{
    e.preventDefault();const btn=pedir.querySelector("button");btn.disabled=true;
    try {aviso(await pedirLink(fetch,localStorage));}
    catch {aviso("Não foi possível preparar o link neste navegador.");}
    finally {btn.disabled=false;}
  });
  trocar.addEventListener("submit",async e=>{
    e.preventDefault();const btn=trocar.querySelector("button");btn.disabled=true;
    try {
      const r=await trocarSenha(rpc,trocar.elements.nova.value,trocar.elements.confirmacao.value);
      aviso(r.msg);
      if(r.ok){access=null;trocar.reset();trocar.hidden=true;sessionStorage.removeItem("finsys_auth");}
    } catch {aviso("Não consegui verificar a troca. Tente entrar com a senha escolhida antes de pedir outro link.");}
    finally {btn.disabled=false;}
  });
}
if(typeof document!=="undefined")void montar();

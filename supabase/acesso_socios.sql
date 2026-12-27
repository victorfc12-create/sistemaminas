-- Acesso restrito aos sócios + área do funcionário por função no servidor.
-- Aplicar junto com a publicação do index.html desta mesma versão.
-- Reversão: supabase/acesso_socios_reverter.sql
begin;

create schema if not exists minas_private;
revoke all on schema minas_private from public, anon, authenticated;

-- 1. Quem é sócio (só o administrador do banco altera esta lista)
create table if not exists minas_private.socios(
  user_id uuid primary key references auth.users(id) on delete cascade,
  criado_em timestamptz not null default now()
);

create or replace function public.minas_socio() returns boolean
language sql stable security definer set search_path to '' as $$
  select exists(select 1 from minas_private.socios s where s.user_id = auth.uid())
$$;
revoke all on function public.minas_socio() from public, anon;
grant execute on function public.minas_socio() to authenticated;

-- 2. Senhas de funcionários: apenas o código cifrado, fora do alcance do navegador
create table if not exists minas_private.func_login(
  func_id text primary key,
  senha_hash text not null,
  falhas int not null default 0,
  bloqueado_ate timestamptz
);
create table if not exists minas_private.func_sessao(
  token_hash text primary key,
  func_id text not null,
  expira_em timestamptz not null
);
alter table minas_private.socios enable row level security;
alter table minas_private.func_login enable row level security;
alter table minas_private.func_sessao enable row level security;
revoke all on minas_private.socios, minas_private.func_login, minas_private.func_sessao from public, anon, authenticated;

-- A tela de cadastro continua gravando login_senha; aqui ela vira hash e a coluna guarda só um marcador.
create or replace function minas_private.guardar_senha_func() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  if coalesce(new.login_senha,'') <> '' and new.login_senha <> '********' then
    insert into minas_private.func_login(func_id, senha_hash)
      values(new.id, extensions.crypt(new.login_senha, extensions.gen_salt('bf', 10)))
      on conflict(func_id) do update set senha_hash=excluded.senha_hash, falhas=0, bloqueado_ate=null;
    delete from minas_private.func_sessao where func_id=new.id;
    new.login_senha := '********';
  end if;
  return new;
end $$;
revoke all on function minas_private.guardar_senha_func() from public, anon, authenticated;
drop trigger if exists guardar_senha_func on public.funcionarios_cad;
create trigger guardar_senha_func before insert or update on public.funcionarios_cad
  for each row execute function minas_private.guardar_senha_func();
-- Converte as senhas existentes (as pessoas continuam usando as mesmas)
update public.funcionarios_cad set login_senha=login_senha where coalesce(login_senha,'') not in ('','********');

-- 3. Área do funcionário: cada um enxerga e altera somente os próprios lançamentos
create or replace function public.minas_func(p_acao text, p jsonb default '{}'::jsonb, p_token text default null)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare f record; l minas_private.func_login; fid text; fnome text; tok text; v numeric;
begin
  if p_acao='entrar' then
    select c.id, c.nome into f from public.funcionarios_cad c
      join minas_private.func_login x on x.func_id=c.id
      where upper(trim(c.nome))=upper(trim(p->>'nome')) and c.ativo is true limit 1;
    if not found then return jsonb_build_object('erro','Nome ou senha incorretos.'); end if;
    select * into l from minas_private.func_login where func_id=f.id for update;
    if l.bloqueado_ate > now() then return jsonb_build_object('erro','Muitas tentativas. Aguarde 15 minutos.'); end if;
    if l.senha_hash is distinct from extensions.crypt(coalesce(p->>'senha',''), l.senha_hash) then
      update minas_private.func_login set
        falhas=case when falhas>=9 then 0 else falhas+1 end,
        bloqueado_ate=case when falhas>=9 then now()+interval '15 minutes' end
        where func_id=f.id;
      return jsonb_build_object('erro','Nome ou senha incorretos.');
    end if;
    update minas_private.func_login set falhas=0, bloqueado_ate=null where func_id=f.id;
    delete from minas_private.func_sessao where expira_em<now();
    tok:=encode(extensions.gen_random_bytes(32),'hex');
    insert into minas_private.func_sessao values(encode(extensions.digest(tok,'sha256'),'hex'), f.id, now()+interval '12 hours');
    return jsonb_build_object('id',f.id,'nome',f.nome,'token',tok);
  end if;

  select c.id, c.nome into fid, fnome from minas_private.func_sessao s
    join public.funcionarios_cad c on c.id=s.func_id
    where s.token_hash=encode(extensions.digest(coalesce(p_token,''),'sha256'),'hex')
      and s.expira_em>now() and c.ativo is true;
  if fid is null then return jsonb_build_object('erro','Sessão expirada. Entre novamente.','sair',true); end if;

  if p_acao='listar' then
    return coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from public.func_lancamentos x
      where x.func_id=fid and (p->>'mes_id' is null or x.mes_id=p->>'mes_id')),'[]'::jsonb);
  elsif p_acao='lancar' then
    v:=(p->>'valor')::numeric;
    if v is null or v::text in ('NaN','Infinity','-Infinity') or v=0 or abs(v)>999999999.99 then
      return jsonb_build_object('erro','Informe um valor válido.'); end if;
    if coalesce(p->>'tipo','') not in ('venda','compra','consignacao','troca','laudo','comissao','premiacao','salario','meta','outro')
      or length(coalesce(p->>'descricao',''))>500 or coalesce(p->>'descricao','') ~ '[<>]' then
      return jsonb_build_object('erro','Confira o tipo e a descrição.'); end if;
    insert into public.func_lancamentos(func_id,func_nome,tipo,valor,descricao,data_ref,mes_id)
      values(fid,fnome,p->>'tipo',v,p->>'descricao',(p->>'data_ref')::date,p->>'mes_id');
    return jsonb_build_object('ok',true);
  elsif p_acao='excluir' then
    delete from public.func_lancamentos where id=(p->>'id')::bigint and func_id=fid;
    return jsonb_build_object('ok',found);
  elsif p_acao='sair' then
    delete from minas_private.func_sessao where token_hash=encode(extensions.digest(p_token,'sha256'),'hex');
    return jsonb_build_object('ok',true);
  end if;
  return jsonb_build_object('erro','Operação inválida.');
end $$;
revoke all on function public.minas_func(text,jsonb,text) from public;
grant execute on function public.minas_func(text,jsonb,text) to anon, authenticated;

-- 4. Troca as regras abertas pela regra dos sócios
do $$
declare t text; r record;
begin
  foreach t in array array['anuncios','banco_historico','bancos','compromissos','despesas_fixas','despesas_gerais',
    'despesas_pessoais','estoque','estoque_despesas','func_lancamentos','funcionarios','funcionarios_cad','garantias',
    'gasolina','historico_geral','impostos','lj_custos','lj_servicos','mes_saldos_snapshot','meses','multas',
    'operacionais','oportunidades_compra','retornos','veic_vendidos','veiculos'] loop
    for r in select policyname from pg_catalog.pg_policies where schemaname='public' and tablename=t loop
      execute format('drop policy %I on public.%I', r.policyname, t);
    end loop;
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy socios_total on public.%I for all to authenticated using ((select public.minas_socio())) with check ((select public.minas_socio()))', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('revoke truncate, trigger, references on public.%I from authenticated', t);
  end loop;
end $$;

revoke execute on function public.minas_save_expenses(jsonb) from public, anon;
grant execute on function public.minas_save_expenses(jsonb) to authenticated;
revoke execute on function public.minas_verify_admin_password(text) from public, anon;

commit;

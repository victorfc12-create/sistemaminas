-- Painel ao vivo: última leitura da planilha e do Autocerto. Só sócios leem; cada fonte grava com a própria chave.
create table if not exists public.minas_painel(
  fonte text primary key check (fonte in ('planilha','autocerto')),
  dados jsonb,
  erro text,
  lido_em timestamptz,
  tentativa_em timestamptz not null default now()
);
alter table public.minas_painel enable row level security;
revoke all on public.minas_painel from public, anon, authenticated;
grant select on public.minas_painel to authenticated;
drop policy if exists socios_leem on public.minas_painel;
create policy socios_leem on public.minas_painel for select to authenticated using ((select public.minas_socio()));

create table if not exists minas_private.painel_chave(
  fonte text primary key,
  chave_hash text not null,
  criada_em timestamptz not null default now()
);
alter table minas_private.painel_chave enable row level security;
revoke all on minas_private.painel_chave from public, anon, authenticated;

-- Gera uma chave nova (a anterior deixa de valer). Só grava o painel, não lê nada.
create or replace function public.minas_painel_chave(p_fonte text) returns text
language plpgsql security definer set search_path to '' as $$
declare k text;
begin
  if not public.minas_socio() then raise exception 'Acesso restrito aos sócios'; end if;
  if p_fonte is null or p_fonte not in ('planilha','autocerto') then raise exception 'Fonte inválida'; end if;
  k:=encode(extensions.gen_random_bytes(32),'hex');
  insert into minas_private.painel_chave(fonte,chave_hash) values(p_fonte,encode(extensions.digest(k,'sha256'),'hex'))
    on conflict(fonte) do update set chave_hash=excluded.chave_hash, criada_em=now();
  return k;
end $$;
revoke all on function public.minas_painel_chave(text) from public, anon;
grant execute on function public.minas_painel_chave(text) to authenticated;

create or replace function public.minas_painel_receber(p_fonte text, p_chave text, p_dados jsonb default null, p_erro text default null)
returns boolean language plpgsql security definer set search_path to '' as $$
begin
  if not exists(select 1 from minas_private.painel_chave c where c.fonte=p_fonte
    and c.chave_hash=encode(extensions.digest(coalesce(p_chave,''),'sha256'),'hex')) then
    raise exception 'Chave inválida'; end if;
  if octet_length(coalesce(p_dados,'null'::jsonb)::text)>1000000 then raise exception 'Leitura grande demais'; end if;
  insert into public.minas_painel as m(fonte,dados,erro,lido_em,tentativa_em)
    values(p_fonte,p_dados,left(p_erro,300),case when p_dados is not null then now() end,now())
    on conflict(fonte) do update set
      dados=coalesce(excluded.dados,m.dados), lido_em=coalesce(excluded.lido_em,m.lido_em),
      erro=excluded.erro, tentativa_em=now();
  return true;
end $$;
revoke all on function public.minas_painel_receber(text,text,jsonb,text) from public;
grant execute on function public.minas_painel_receber(text,text,jsonb,text) to anon, authenticated;

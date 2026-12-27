-- EMERGÊNCIA: volta às regras anteriores, SEM proteção de login. Usar só junto com o index.html antigo.
-- As senhas de funcionários não voltam ao texto original: seria preciso cadastrá-las de novo.
begin;
do $$
declare t text;
begin
  foreach t in array array['anuncios','banco_historico','bancos','compromissos','despesas_fixas','despesas_gerais',
    'despesas_pessoais','estoque','estoque_despesas','func_lancamentos','funcionarios','funcionarios_cad','garantias',
    'gasolina','historico_geral','impostos','lj_custos','lj_servicos','meses','multas',
    'operacionais','oportunidades_compra','retornos','veic_vendidos','veiculos'] loop
    execute format('drop policy if exists socios_total on public.%I', t);
    execute format('create policy %I on public.%I for all to public using (true) with check (true)', 'allow_all_'||t, t);
    execute format('grant select,insert,update,delete on public.%I to anon', t);
  end loop;
end $$;
drop policy if exists socios_total on public.mes_saldos_snapshot;
grant select,insert,update,delete on public.mes_saldos_snapshot to anon;
drop trigger if exists guardar_senha_func on public.funcionarios_cad;
grant execute on function public.minas_save_expenses(jsonb) to anon;
grant execute on function public.minas_verify_admin_password(text) to anon;
commit;

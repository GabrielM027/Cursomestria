begin;

alter table public."copaTournaments"
  add column "finalFormat" text not null default 'two_legged'
  check ("finalFormat" in ('single', 'two_legged'));

-- Preserve the format of older tournaments without touching their results.
update public."copaTournaments" t set "finalFormat" = 'single'
where (select count(*) from public."copaFixtures" f
       where f."tournamentId" = t.id and f.stage = 'final') = 1;

create or replace function public.set_copa_final_format(
  p_tournament_id bigint, p_final_format text, p_expected_updated_at timestamptz,
  p_home_penalty integer default null, p_away_penalty integer default null
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_tournament public."copaTournaments";
  v_first public."copaFixtures";
  v_second public."copaFixtures";
  v_match public.matches;
  v_before jsonb; v_after jsonb; v_state jsonb;
  v_count integer;
begin
  if auth.uid() is null or not public.is_amigos_admin() then
    raise exception 'Faça login com uma conta administrativa ativa.' using errcode = '42501';
  end if;
  if p_final_format is null or p_final_format not in ('single','two_legged') then
    raise exception 'Escolha jogo único ou ida e volta.';
  end if;
  select * into v_tournament from public."copaTournaments" where id = p_tournament_id for update;
  if not found then raise exception 'Copa não encontrada.'; end if;
  if v_tournament."updatedAt" is distinct from p_expected_updated_at then
    raise exception 'A Copa foi alterada por outro administrador. Atualize o painel antes de salvar.' using errcode = '40001';
  end if;
  if v_tournament.status not in ('draft','active','paused') then
    raise exception 'O formato só pode ser alterado enquanto a Copa estiver em rascunho, ativa ou pausada.';
  end if;
  -- Same lock order as save_copa_match_result; never race a recorded result.
  perform id from public."copaFixtures" where "tournamentId" = p_tournament_id order by id for update;
  perform id from public.matches where "copaFixtureId" in
    (select id from public."copaFixtures" where "tournamentId" = p_tournament_id) order by id for update;
  if v_tournament."finalFormat" = p_final_format then
    return jsonb_build_object('tournamentId', p_tournament_id, 'finalFormat', p_final_format);
  end if;
  select count(*) into v_count from public."copaFixtures" where "tournamentId" = p_tournament_id and stage = 'final';
  select * into v_first from public."copaFixtures" where "tournamentId" = p_tournament_id and stage = 'final' and "slotNumber" = 1;
  select * into v_second from public."copaFixtures" where "tournamentId" = p_tournament_id and stage = 'final' and "slotNumber" = 2;
  if v_first.id is null or v_count <> (case when v_tournament."finalFormat" = 'single' then 1 else 2 end)
    or (v_tournament."finalFormat" = 'two_legged' and v_second.id is null) then
    raise exception 'A final está incompleta. Revise os confrontos antes de alterar o formato.';
  end if;
  if v_first.status = 'cancelled' then raise exception 'A final está cancelada.'; end if;
  v_before := jsonb_build_object('tournament', to_jsonb(v_tournament), 'fixtures',
    (select jsonb_agg(to_jsonb(f) order by f.id) from public."copaFixtures" f where f."tournamentId" = p_tournament_id));

  if p_final_format = 'single' then
    if v_second.status = 'completed' or v_second."winnerEntrantId" is not null
      or v_second."homePenaltyScore" is not null or v_second."awayPenaltyScore" is not null
      or exists (select 1 from public.matches where "copaFixtureId" = v_second.id) then
      raise exception 'A volta já tem partida ou resultado registrado. O formato não foi alterado para preservar esse jogo.';
    end if;
    -- Only an unused fixture is removed. Match/statistic tables are never deleted.
    delete from public."copaFixtures" where id = v_second.id;
  else
    if v_first.status = 'completed' or v_first."winnerEntrantId" is not null then
      raise exception 'A final já definiu o campeão. Não é possível acrescentar uma volta.';
    end if;
    insert into public."copaFixtures" ("tournamentId",stage,"slotNumber","scheduledDate","homeEntrantId","awayEntrantId")
    values (p_tournament_id,'final',2,v_first."scheduledDate" + 7,v_first."homeEntrantId",v_first."awayEntrantId");
  end if;
  update public."copaTournaments" set "finalFormat" = p_final_format where id = p_tournament_id;

  -- If the first leg was already closed, reuse the audited result path to
  -- determine the single-match champion without changing the match or its stats.
  if p_final_format = 'single' and v_first.status = 'completed' then
    select * into v_match from public.matches where "copaFixtureId" = v_first.id;
    if not found then raise exception 'A partida da final não foi encontrada. Nenhum dado foi alterado.'; end if;
    v_state := public.get_copa_match_state(v_first.id, v_match.id);
    perform public.save_copa_match_result(v_first.id, v_match.id, v_state->>'revision',
      jsonb_build_object('homePenaltyScore',p_home_penalty,'awayPenaltyScore',p_away_penalty),
      'Final alterada para jogo único pelo administrador.', true);
  end if;

  select jsonb_build_object('tournament', to_jsonb(t), 'fixtures',
    (select jsonb_agg(to_jsonb(f) order by f.id) from public."copaFixtures" f where f."tournamentId" = t.id))
    into v_after from public."copaTournaments" t where t.id = p_tournament_id;
  insert into public."copaAuditLogs" ("tournamentId",action,reason,"beforeData","afterData","performedBy")
    values (p_tournament_id,'final_format_changed','Formato da final alterado pelo administrador.',v_before,v_after,auth.uid());
  return jsonb_build_object('tournamentId',p_tournament_id,'finalFormat',p_final_format,'status',v_after->'tournament'->>'status');
end;
$$;
revoke all on function public.set_copa_final_format(bigint,text,timestamptz,integer,integer) from public, anon;
grant execute on function public.set_copa_final_format(bigint,text,timestamptz,integer,integer) to authenticated;

commit;

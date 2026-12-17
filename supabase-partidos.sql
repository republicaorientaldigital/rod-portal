-- =====================================================================
-- R.O.D. · Partidos, presidentes y coaliciones
--
-- Ejecutar en Supabase → SQL Editor, DESPUÉS de supabase-rod2.sql.
-- Se puede volver a ejecutar sin perder datos.
--
--  · La administración controla todo: crear, editar, aprobar o borrar
--    partidos, nombrar al presidente de cada partido y los cargos del
--    gobierno (Presidencia, Vicepresidencia, ministerios), y armar o
--    deshacer coaliciones.
--  · Cada partido aprobado tiene un presidente y un vicepresidente. El
--    vice lo elige el presidente (entre los afiliados) o la administración.
--  · Coaliciones: el presidente de un partido puede formar una coalición e
--    invitar a otros partidos; el presidente del partido invitado acepta o
--    rechaza. Un partido está en una sola coalición a la vez.
-- =====================================================================

alter table public.rod_parties add column if not exists president_num bigint references public.citizens(num) on delete set null;
alter table public.rod_parties add column if not exists vice_num bigint references public.citizens(num) on delete set null;

create table if not exists public.rod_coalitions (
  id          bigint generated always as identity primary key,
  name        text not null check (char_length(name) between 3 and 60),
  color       text not null default '#D4AF37' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  description text not null default '' check (char_length(description) <= 400),
  created_at  timestamptz not null default now()
);
create unique index if not exists rod_coalitions_name on public.rod_coalitions (lower(name));

create table if not exists public.rod_coalition_members (
  coalition_id bigint not null references public.rod_coalitions(id) on delete cascade,
  party_id     bigint not null references public.rod_parties(id) on delete cascade,
  status       text   not null check (status in ('miembro','invitada')),
  created_at   timestamptz not null default now(),
  primary key (coalition_id, party_id)
);
-- un partido, una sola coalición
create unique index if not exists rod_coalition_one on public.rod_coalition_members (party_id) where status = 'miembro';

create table if not exists public.rod_gov_offices (
  code        text primary key check (code ~ '^[a-z_]{2,30}$'),
  title       text not null check (char_length(title) between 3 and 60),
  area        text not null default 'Gobierno' check (char_length(area) between 2 and 30),
  description text not null default '' check (char_length(description) <= 300),
  citizen_num bigint references public.citizens(num) on delete set null,
  party_id    bigint references public.rod_parties(id) on delete set null,
  ord         int not null default 0,
  updated_at  timestamptz not null default now()
);
insert into public.rod_gov_offices (code, title, area, description, ord) values
  ('presidencia',     'Presidencia de la República',  'Ejecutivo',  'Representa y coordina la comunidad virtual.', 1),
  ('vicepresidencia', 'Vicepresidencia',              'Ejecutivo',  'Acompaña a la Presidencia y preside el Parlamento.', 2),
  ('interior',        'Ministerio del Interior',      'Ministerio', 'Moderación, convivencia y seguridad comunitaria; sin funciones policiales reales.', 3),
  ('economia',        'Ministerio de Economía',       'Ministerio', 'Administra el presupuesto y la moneda ficticios (POD).', 4),
  ('cultura',         'Ministerio de Cultura',        'Ministerio', 'Organiza eventos, concursos y actividades comunitarias.', 5)
on conflict (code) do nothing;

alter table public.rod_coalitions        enable row level security;
alter table public.rod_coalition_members enable row level security;
alter table public.rod_gov_offices       enable row level security;
revoke all on public.rod_coalitions, public.rod_coalition_members, public.rod_gov_offices from anon, authenticated;

-- ---------- Auxiliares ----------
create or replace function public._rod_alias_num(p_alias text) returns bigint
language plpgsql stable security definer set search_path = public as $$
declare n bigint;
begin
  if p_alias is null or trim(p_alias) = '' then return null; end if;
  select num into n from citizens where alias = upper(trim(p_alias));
  if not found then raise exception 'ciudadano_no_encontrado'; end if;
  return n;
end $$;

-- Partido aprobado que preside quien tiene esta billetera
create or replace function public._rod_my_party(p_token text) returns bigint
language plpgsql security definer set search_path = public as $$
declare w pod_wallets := _pod_wallet(p_token); pid bigint;
begin
  select id into pid from rod_parties where president_num = w.citizen_num and status = 'aprobado' order by id limit 1;
  if pid is null then raise exception 'no_sos_presidente'; end if;
  return pid;
end $$;

create or replace function public._rod_party_json(p_id bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', p.id, 'name', p.name, 'acronym', p.acronym, 'color', p.color, 'logo', p.logo,
                            'president', (select alias from citizens where num = p.president_num),
                            'vice', (select alias from citizens where num = p.vice_num))
  from rod_parties p where p.id = p_id
$$;

-- ---------- Directorio público (reemplaza la versión de supabase-rod2.sql) ----------
create or replace function public.rod_parties(p_token text default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me bigint; total bigint;
begin
  if p_token is not null then select citizen_num into me from pod_wallets where token_hash = _pod_hash(p_token); end if;
  select count(*) into total from citizens;
  return jsonb_build_object(
    'citizens', total, 'threshold', 250, 'open', total >= 250,
    'parties', (select coalesce(jsonb_agg(x order by x->>'status' <> 'aprobado', (x->>'id')::bigint), '[]'::jsonb) from (
        select jsonb_build_object('id', p.id, 'name', p.name, 'acronym', p.acronym, 'color', p.color, 'logo', p.logo,
                 'ideology', p.ideology, 'description', p.description, 'program', p.program, 'authorities', p.authorities,
                 'status', p.status, 'reason', case when p.created_by = me then p.reason end, 'created_at', p.created_at,
                 'mine', p.created_by = me,
                 'president', (select alias from citizens where num = p.president_num),
                 'vice', (select alias from citizens where num = p.vice_num),
                 'i_preside', me is not null and p.president_num = me,
                 'coalition', (select jsonb_build_object('id', co.id, 'name', co.name, 'color', co.color)
                               from rod_coalition_members m join rod_coalitions co on co.id = m.coalition_id
                               where m.party_id = p.id and m.status = 'miembro'),
                 'founders', (select coalesce(jsonb_agg(c.alias order by s.created_at), '[]'::jsonb) from rod_party_supports s join citizens c on c.num = s.citizen_num where s.party_id = p.id and s.role = 'fundador'),
                 'adherents', (select count(*) from rod_party_supports s where s.party_id = p.id and s.role = 'adherente'),
                 'members', (select count(*) from citizens c where c.party = p.name),
                 'my_role', (select s.role from rod_party_supports s where s.party_id = p.id and s.citizen_num = me)) as x
        from rod_parties p where p.status <> 'rechazado') t)
  );
end $$;

-- Gobierno y coaliciones (público)
create or replace function public.rod_gov() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'offices', coalesce((select jsonb_agg(jsonb_build_object('code', o.code, 'title', o.title, 'area', o.area, 'description', o.description,
                                   'alias', (select alias from citizens where num = o.citizen_num),
                                   'party', case when o.party_id is not null then _rod_party_json(o.party_id) end, 'ord', o.ord) order by o.ord, o.code)
                         from rod_gov_offices o), '[]'::jsonb),
    'coalitions', coalesce((select jsonb_agg(jsonb_build_object('id', co.id, 'name', co.name, 'color', co.color, 'description', co.description,
                                   'members', coalesce((select jsonb_agg(_rod_party_json(m.party_id) order by m.created_at) from rod_coalition_members m where m.coalition_id = co.id and m.status = 'miembro'), '[]'::jsonb),
                                   'invited', coalesce((select jsonb_agg(_rod_party_json(m.party_id) order by m.created_at) from rod_coalition_members m where m.coalition_id = co.id and m.status = 'invitada'), '[]'::jsonb),
                                   'afiliados', (select count(*) from citizens c join rod_parties p on p.name = c.party join rod_coalition_members m on m.party_id = p.id and m.status = 'miembro' where m.coalition_id = co.id))
                                   order by co.id)
                            from rod_coalitions co), '[]'::jsonb))
$$;

-- ---------- Coaliciones: lo hacen los presidentes de partido ----------
create or replace function public.rod_coalition_create(p_token text, p_name text, p_color text, p_description text, p_invite bigint[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare mine bigint := _rod_my_party(p_token); cid bigint;
begin
  if exists (select 1 from rod_coalition_members where party_id = mine and status = 'miembro') then raise exception 'ya_en_coalicion'; end if;
  begin
    insert into rod_coalitions (name, color, description) values (trim(p_name), coalesce(p_color, '#D4AF37'), left(trim(coalesce(p_description, '')), 400))
    returning id into cid;
  exception when unique_violation then raise exception 'coalicion_repetida';
  end;
  insert into rod_coalition_members (coalition_id, party_id, status) values (cid, mine, 'miembro');
  insert into rod_coalition_members (coalition_id, party_id, status)
  select cid, p.id, 'invitada' from rod_parties p where p.id = any(coalesce(p_invite, '{}')) and p.id <> mine and p.status = 'aprobado'
  on conflict do nothing;
  return jsonb_build_object('ok', true, 'id', cid);
end $$;

create or replace function public.rod_coalition_invite(p_token text, p_coalition bigint, p_party bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare mine bigint := _rod_my_party(p_token);
begin
  if not exists (select 1 from rod_coalition_members where coalition_id = p_coalition and party_id = mine and status = 'miembro') then raise exception 'no_sos_de_la_coalicion'; end if;
  if not exists (select 1 from rod_parties where id = p_party and status = 'aprobado') then raise exception 'partido_no_disponible'; end if;
  insert into rod_coalition_members (coalition_id, party_id, status) values (p_coalition, p_party, 'invitada') on conflict do nothing;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.rod_coalition_respond(p_token text, p_coalition bigint, p_accept boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare mine bigint := _rod_my_party(p_token);
begin
  if not exists (select 1 from rod_coalition_members where coalition_id = p_coalition and party_id = mine and status = 'invitada') then raise exception 'sin_invitacion'; end if;
  if p_accept then
    if exists (select 1 from rod_coalition_members where party_id = mine and status = 'miembro') then raise exception 'ya_en_coalicion'; end if;
    update rod_coalition_members set status = 'miembro', created_at = now() where coalition_id = p_coalition and party_id = mine;
  else
    delete from rod_coalition_members where coalition_id = p_coalition and party_id = mine;
  end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.rod_coalition_leave(p_token text, p_coalition bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare mine bigint := _rod_my_party(p_token);
begin
  delete from rod_coalition_members where coalition_id = p_coalition and party_id = mine;
  if not exists (select 1 from rod_coalition_members where coalition_id = p_coalition and status = 'miembro') then
    delete from rod_coalitions where id = p_coalition;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- Administración ----------
create or replace function public.rod_admin_parties(p_key text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform _pod_require_admin(p_key);
  return coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'acronym', p.acronym, 'color', p.color, 'logo', p.logo,
            'ideology', p.ideology, 'description', p.description, 'program', p.program, 'authorities', p.authorities,
            'status', p.status, 'reason', p.reason, 'created_at', p.created_at,
            'creator', (select alias from citizens where num = p.created_by),
            'president', (select alias from citizens where num = p.president_num),
            'vice', (select alias from citizens where num = p.vice_num),
            'founders', (select coalesce(jsonb_agg(c.alias), '[]'::jsonb) from rod_party_supports s join citizens c on c.num = s.citizen_num where s.party_id = p.id and s.role = 'fundador'),
            'adherents', (select count(*) from rod_party_supports s where s.party_id = p.id and s.role = 'adherente'),
            'members', (select count(*) from citizens c where c.party = p.name)) order by p.status <> 'pendiente', p.id)
          from rod_parties p), '[]'::jsonb);
end $$;

create or replace function public.rod_admin_party_save(p_key text, p_id bigint, p_name text, p_acronym text, p_color text, p_logo text,
    p_ideology text, p_description text, p_program text, p_authorities text, p_status text, p_president text) returns bigint
language plpgsql security definer set search_path = public as $$
declare pid bigint := p_id; old_name text; pres bigint; st text := coalesce(p_status, 'aprobado');
begin
  perform _pod_require_admin(p_key);
  if st not in ('reuniendo','pendiente','correccion','aprobado','rechazado') then raise exception 'estado_invalido'; end if;
  pres := _rod_alias_num(p_president);
  begin
    if pid is null then
      insert into rod_parties (name, acronym, color, logo, ideology, description, program, authorities, status, president_num, reviewed_at)
      values (trim(p_name), upper(trim(p_acronym)), p_color, coalesce(nullif(trim(p_logo), ''), '🏛️'), trim(p_ideology),
              trim(p_description), trim(p_program), trim(p_authorities), st, pres, now())
      returning id into pid;
    else
      select name into old_name from rod_parties where id = pid for update;
      if not found then raise exception 'partido_no_disponible'; end if;
      update rod_parties set name = trim(p_name), acronym = upper(trim(p_acronym)), color = p_color,
             logo = coalesce(nullif(trim(p_logo), ''), '🏛️'), ideology = trim(p_ideology), description = trim(p_description),
             program = trim(p_program), authorities = trim(p_authorities), status = st, president_num = pres, reviewed_at = now()
       where id = pid;
      -- los afiliados acompañan el cambio de nombre
      if old_name is distinct from trim(p_name) then update citizens set party = trim(p_name) where party = old_name; end if;
    end if;
  exception when unique_violation then raise exception 'partido_repetido';
  end;
  if st = 'aprobado' and pres is not null then update citizens set party = trim(p_name) where num = pres; end if;
  if st <> 'aprobado' then delete from rod_coalition_members where party_id = pid; end if;
  return pid;
end $$;

create or replace function public.rod_admin_party_delete(p_key text, p_id bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare nm text;
begin
  perform _pod_require_admin(p_key);
  select name into nm from rod_parties where id = p_id;
  if not found then raise exception 'partido_no_disponible'; end if;
  update citizens set party = 'Independiente (Sin partido aún)' where party = nm;
  delete from rod_parties where id = p_id;
  delete from rod_coalitions co where not exists (select 1 from rod_coalition_members m where m.coalition_id = co.id and m.status = 'miembro');
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.rod_admin_coalition_save(p_key text, p_id bigint, p_name text, p_color text, p_description text, p_parties bigint[]) returns bigint
language plpgsql security definer set search_path = public as $$
declare cid bigint := p_id;
begin
  perform _pod_require_admin(p_key);
  begin
    if cid is null then
      insert into rod_coalitions (name, color, description) values (trim(p_name), coalesce(p_color, '#D4AF37'), left(trim(coalesce(p_description, '')), 400)) returning id into cid;
    else
      update rod_coalitions set name = trim(p_name), color = coalesce(p_color, color), description = left(trim(coalesce(p_description, '')), 400) where id = cid;
      if not found then raise exception 'coalicion_no_encontrada'; end if;
    end if;
  exception when unique_violation then raise exception 'coalicion_repetida';
  end;
  -- los partidos elegidos pasan a esta coalición (si estaban en otra, se mudan)
  delete from rod_coalition_members where coalition_id = cid and status = 'miembro' and not (party_id = any(coalesce(p_parties, '{}')));
  delete from rod_coalition_members where coalition_id <> cid and status = 'miembro' and party_id = any(coalesce(p_parties, '{}'));
  insert into rod_coalition_members (coalition_id, party_id, status)
  select cid, p.id, 'miembro' from rod_parties p where p.id = any(coalesce(p_parties, '{}')) and p.status = 'aprobado'
  on conflict (coalition_id, party_id) do update set status = 'miembro';
  delete from rod_coalitions co where co.id <> cid and not exists (select 1 from rod_coalition_members m where m.coalition_id = co.id and m.status = 'miembro');
  return cid;
end $$;

create or replace function public.rod_admin_coalition_delete(p_key text, p_id bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform _pod_require_admin(p_key);
  delete from rod_coalitions where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.rod_admin_office_save(p_key text, p_code text, p_title text, p_area text, p_description text,
    p_alias text, p_party bigint, p_ord int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare who bigint;
begin
  perform _pod_require_admin(p_key);
  who := _rod_alias_num(p_alias);
  if p_party is not null and not exists (select 1 from rod_parties where id = p_party) then raise exception 'partido_no_disponible'; end if;
  insert into rod_gov_offices (code, title, area, description, citizen_num, party_id, ord, updated_at)
  values (lower(trim(p_code)), trim(p_title), coalesce(nullif(trim(p_area), ''), 'Gobierno'), left(trim(coalesce(p_description, '')), 300), who, p_party, coalesce(p_ord, 0), now())
  on conflict (code) do update set title = excluded.title, area = excluded.area, description = excluded.description,
    citizen_num = excluded.citizen_num, party_id = excluded.party_id, ord = excluded.ord, updated_at = now();
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.rod_admin_office_delete(p_key text, p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform _pod_require_admin(p_key);
  delete from rod_gov_offices where code = p_code;
  return jsonb_build_object('ok', true);
end $$;

revoke execute on function public._rod_alias_num(text), public._rod_my_party(text), public._rod_party_json(bigint) from public, anon, authenticated;
grant execute on function public.rod_parties(text), public.rod_gov(),
  public.rod_coalition_create(text, text, text, text, bigint[]), public.rod_coalition_invite(text, bigint, bigint),
  public.rod_coalition_respond(text, bigint, boolean), public.rod_coalition_leave(text, bigint),
  public.rod_admin_parties(text),
  public.rod_admin_party_save(text, bigint, text, text, text, text, text, text, text, text, text, text),
  public.rod_admin_party_delete(text, bigint),
  public.rod_admin_coalition_save(text, bigint, text, text, text, bigint[]), public.rod_admin_coalition_delete(text, bigint),
  public.rod_admin_office_save(text, text, text, text, text, text, bigint, int), public.rod_admin_office_delete(text, text)
  to anon, authenticated;

-- ---------- Vicepresidente del partido ----------
-- Lo elige el presidente del partido, entre sus afiliados (vacío = sin vice).
create or replace function public.rod_party_set_vice(p_token text, p_alias text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare mine bigint := _rod_my_party(p_token); v bigint := _rod_alias_num(p_alias); pname text;
begin
  select name into pname from rod_parties where id = mine;
  if v is not null and not exists (select 1 from citizens where num = v and party = pname) then raise exception 'no_es_afiliado'; end if;
  if v is not null and v = (select president_num from rod_parties where id = mine) then raise exception 'vice_es_presidente'; end if;
  update rod_parties set vice_num = v where id = mine;
  return jsonb_build_object('ok', true, 'vice', (select alias from citizens where num = v));
end $$;

-- La administración nombra presidente y vicepresidente de cualquier partido.
create or replace function public.rod_admin_party_leaders(p_key text, p_id bigint, p_president text, p_vice text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare pres bigint; v bigint; pname text; st text;
begin
  perform _pod_require_admin(p_key);
  pres := _rod_alias_num(p_president); v := _rod_alias_num(p_vice);
  if v is not null and v = pres then raise exception 'vice_es_presidente'; end if;
  select name, status into pname, st from rod_parties where id = p_id;
  if not found then raise exception 'partido_no_disponible'; end if;
  update rod_parties set president_num = pres, vice_num = v where id = p_id;
  if st = 'aprobado' then update citizens set party = pname where num in (pres, v); end if;
  return jsonb_build_object('ok', true);
end $$;

grant execute on function public.rod_party_set_vice(text, text), public.rod_admin_party_leaders(text, bigint, text, text) to anon, authenticated;

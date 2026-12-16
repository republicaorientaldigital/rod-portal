-- =====================================================================
-- R.O.D. · CABILDO — el gobierno de tu localidad, en república
--
-- Ejecutar en Supabase → SQL Editor, DESPUÉS de supabase-pod.sql.
-- Incluye al final la lista de las 629 localidades.
-- Se puede volver a ejecutar sin perder datos.
--
-- Reglas (todas se aplican acá, en el servidor):
--  · Cada ciudadano elige UNA localidad (puede mudarse cada 30 días).
--    Nadie es dueño de un pueblo: todos los vecinos forman la Junta Vecinal.
--  · Vocero/a de la semana POR SORTEO entre los vecinos activos, rotando:
--    primero los que nunca fueron. No decide nada: abre el cabildo con un
--    mensaje y su nombre queda en las obras que se inauguran esa semana.
--  · Cualquier vecino propone una obra por semana. Si ya hay una propuesta
--    igual, se apoya esa (no hay listas enfrentadas).
--  · Se vota con APOYOS: cada uno apoya todas las que quiera. No hay votos
--    en contra ni candidatos.
--  · Domingo 21:00 (Uruguay) es el Cabildo: se aprueban las propuestas que
--    tengan el apoyo de al menos la mitad de los vecinos que apoyaron algo
--    esa semana, de la más apoyada a la menos, mientras alcance el fondo.
--    Lo que no entra pasa una semana más.
--  · El fondo de cada localidad: Fondo Solidario semanal de la República
--    (60 + 15 por vecino activo, tope 300) + aportes voluntarios en POD.
-- =====================================================================

-- ---------- Tablas ----------
create table if not exists public.rod_localidades (
  id        text primary key check (id ~ '^(Q[0-9]{1,12}|MVD-[A-Z]{1,2})$'),
  name      text not null,
  dept      text not null,
  pop       int  not null default 0,
  fondo     int  not null default 0 check (fondo >= 0),
  last_week int
);

create table if not exists public.rod_cab_tipos (
  code      text primary key,
  name      text not null,
  icon      text not null,
  area      text not null,
  cost      int  not null check (cost > 0),
  days      int  not null check (days between 1 and 30),
  points    int  not null check (points > 0),
  max_level int  not null default 3,
  ord       int  not null default 0
);
insert into public.rod_cab_tipos (code, name, icon, area, cost, days, points, ord) values
  ('feria',       'Feria vecinal',         '🧺', 'economía',    100, 1,  8, 1),
  ('plaza',       'Plaza con juegos',      '🎠', 'convivencia', 120, 2, 10, 2),
  ('ciclovia',    'Ciclovía',              '🚲', 'ambiente',    160, 2, 10, 3),
  ('cancha',      'Cancha de baby fútbol', '⚽', 'deporte',     180, 3, 12, 4),
  ('biblioteca',  'Biblioteca popular',    '📚', 'educación',   220, 3, 15, 5),
  ('tablado',     'Tablado de carnaval',   '🎭', 'cultura',     240, 3, 15, 6),
  ('policlinica', 'Policlínica barrial',   '🏥', 'salud',       300, 4, 20, 7),
  ('oficios',     'Escuela de oficios',    '🔧', 'educación',   320, 4, 20, 8),
  ('solar',       'Parque solar',          '☀️', 'ambiente',    350, 5, 22, 9)
on conflict (code) do update set name = excluded.name, icon = excluded.icon, area = excluded.area,
  cost = excluded.cost, days = excluded.days, points = excluded.points, ord = excluded.ord;

create table if not exists public.rod_vecinos (
  citizen_num bigint primary key references public.citizens(num) on delete cascade,
  loc_id      text not null references public.rod_localidades(id),
  since       timestamptz not null default now(),
  moved_at    timestamptz not null default now()
);
create index if not exists rod_vecinos_loc on public.rod_vecinos (loc_id);

create table if not exists public.rod_cab_activity (
  loc_id      text   not null references public.rod_localidades(id) on delete cascade,
  week        int    not null,
  citizen_num bigint not null references public.citizens(num) on delete cascade,
  primary key (loc_id, week, citizen_num)
);

create table if not exists public.rod_cab_props (
  id            bigint generated always as identity primary key,
  loc_id        text   not null references public.rod_localidades(id) on delete cascade,
  week          int    not null,           -- semana en que se vota (avanza si pasa a la siguiente)
  created_week  int    not null,
  tipo          text   not null references public.rod_cab_tipos(code),
  note          text   not null default '' check (char_length(note) <= 200),
  author        bigint references public.citizens(num) on delete set null,
  status        text   not null default 'abierta' check (status in ('abierta','aprobada','sin_fondos','sin_apoyo','archivada')),
  carried       boolean not null default false,
  resolved_week int,
  created_at    timestamptz not null default now()
);
create index if not exists rod_cab_props_loc on public.rod_cab_props (loc_id, status, week);

create table if not exists public.rod_cab_support (
  prop_id     bigint not null references public.rod_cab_props(id) on delete cascade,
  citizen_num bigint not null references public.citizens(num) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (prop_id, citizen_num)
);

create table if not exists public.rod_cab_obras (
  id         bigint generated always as identity primary key,
  loc_id     text not null references public.rod_localidades(id) on delete cascade,
  tipo       text not null references public.rod_cab_tipos(code),
  level      int  not null default 1,
  prop_id    bigint references public.rod_cab_props(id) on delete set null,
  vocero     text,
  supports   int  not null default 0,
  started_at timestamptz not null default now(),
  ready_at   timestamptz not null
);
create index if not exists rod_cab_obras_loc on public.rod_cab_obras (loc_id);

create table if not exists public.rod_cab_voceros (
  loc_id      text   not null references public.rod_localidades(id) on delete cascade,
  week        int    not null,
  citizen_num bigint references public.citizens(num) on delete set null,
  message     text   check (message is null or char_length(message) <= 280),
  msg_at      timestamptz,
  primary key (loc_id, week)
);

create table if not exists public.rod_cab_log (
  id         bigint generated always as identity primary key,
  loc_id     text not null references public.rod_localidades(id) on delete cascade,
  week       int  not null,
  kind       text not null,
  text       text not null,
  created_at timestamptz not null default now()
);
create index if not exists rod_cab_log_loc on public.rod_cab_log (loc_id, id desc);

-- Todas cerradas al público: se usan solo mediante las funciones de abajo.
alter table public.rod_localidades  enable row level security;
alter table public.rod_cab_tipos    enable row level security;
alter table public.rod_vecinos      enable row level security;
alter table public.rod_cab_activity enable row level security;
alter table public.rod_cab_props    enable row level security;
alter table public.rod_cab_support  enable row level security;
alter table public.rod_cab_obras    enable row level security;
alter table public.rod_cab_voceros  enable row level security;
alter table public.rod_cab_log      enable row level security;
revoke all on public.rod_localidades, public.rod_cab_tipos, public.rod_vecinos, public.rod_cab_activity, public.rod_cab_props,
              public.rod_cab_support, public.rod_cab_obras, public.rod_cab_voceros, public.rod_cab_log from anon, authenticated;

-- Los aportes al fondo quedan registrados en la billetera como 'aporte'
do $$
declare c record;
begin
  for c in select conname from pg_constraint
           where conrelid = 'public.pod_movements'::regclass and contype = 'c'
             and pg_get_constraintdef(oid) like '%kind%' and pg_get_constraintdef(oid) not like '%aporte%'
  loop
    execute format('alter table public.pod_movements drop constraint %I', c.conname);
  end loop;
  if not exists (select 1 from pg_constraint where conrelid = 'public.pod_movements'::regclass and pg_get_constraintdef(oid) like '%aporte%') then
    alter table public.pod_movements add constraint pod_movements_kind_check
      check (kind in ('bienvenida','video','comentario','desafio','canje','reembolso','ajuste','aporte')) not valid;
  end if;
end $$;

-- ---------- Calendario: la semana cierra el domingo a las 21:00 de Uruguay ----------
create or replace function public._cab_week(ts timestamptz default now()) returns int
language sql stable as $$
  select floor(extract(epoch from ((ts at time zone 'America/Montevideo') - timestamp '2026-12-13 21:00')) / 604800)::int
$$;
create or replace function public._cab_week_end(w int) returns timestamptz
language sql stable as $$
  select (timestamp '2026-12-13 21:00' + (w + 1) * interval '7 days') at time zone 'America/Montevideo'
$$;

-- ---------- Auxiliares ----------
create or replace function public._cab_touch(p_loc text, p_num bigint) returns void
language sql security definer set search_path = public as $$
  insert into rod_cab_activity (loc_id, week, citizen_num) values (p_loc, _cab_week(), p_num) on conflict do nothing
$$;

create or replace function public._cab_cost(p_loc text, p_tipo text) returns int
language sql stable security definer set search_path = public as $$
  select (t.cost * (1 + 0.5 * (select count(*) from rod_cab_obras o where o.loc_id = p_loc and o.tipo = t.code)))::int
  from rod_cab_tipos t where t.code = p_tipo
$$;

-- Sorteo del vocero: entre vecinos activos en las últimas 3 semanas, primero quien nunca fue
-- (o quien fue hace más tiempo); entre ellos, al azar.
create or replace function public._cab_pick_vocero(p_loc text, p_week int) returns void
language plpgsql security definer set search_path = public as $$
declare pick bigint;
begin
  if exists (select 1 from rod_cab_voceros where loc_id = p_loc and week = p_week and citizen_num is not null) then return; end if;
  select a.citizen_num into pick
  from (select distinct citizen_num from rod_cab_activity
        where loc_id = p_loc and week between p_week - 2 and p_week) a
  join rod_vecinos v on v.citizen_num = a.citizen_num and v.loc_id = p_loc
  left join lateral (select max(week) as lw from rod_cab_voceros x where x.loc_id = p_loc and x.citizen_num = a.citizen_num) s on true
  order by s.lw asc nulls first, random()
  limit 1;
  if pick is null then return; end if;
  insert into rod_cab_voceros (loc_id, week, citizen_num) values (p_loc, p_week, pick)
  on conflict (loc_id, week) do update set citizen_num = excluded.citizen_num
    where rod_cab_voceros.citizen_num is null;
  insert into rod_cab_log (loc_id, week, kind, text)
  values (p_loc, p_week, 'vocero', 'Sorteo: ' || (select alias from citizens where num = pick) || ' es vocero/a de la semana.');
end $$;

-- Resuelve el cabildo pendiente de una localidad (se llama sola cuando alguien entra; no hace falta un reloj).
create or replace function public._cab_tick(p_loc text) returns void
language plpgsql security definer set search_path = public as $$
declare
  l rod_localidades; cw int := _cab_week(); w int; active int; voters int; need int; aid int;
  p record; c int; lvl int; mx int; voc text; ndays int;
begin
  select * into l from rod_localidades where id = p_loc for update;
  if not found then raise exception 'localidad_invalida'; end if;
  if l.last_week is null then
    update rod_localidades set last_week = cw where id = p_loc;
  elsif l.last_week < cw then
    w := l.last_week;
    select count(*) into active from rod_cab_activity where loc_id = p_loc and week = w;
    if active > 0 then
      aid := least(300, 60 + 15 * active);
      update rod_localidades set fondo = fondo + aid where id = p_loc;
      insert into rod_cab_log (loc_id, week, kind, text)
      values (p_loc, w, 'fondo', format('Fondo Solidario de la República: +%s POD (%s vecinos activos).', aid, active));
    end if;
    -- votantes: quienes apoyaron alguna propuesta de esa semana
    select count(distinct s.citizen_num) into voters
    from rod_cab_support s join rod_cab_props pr on pr.id = s.prop_id
    where pr.loc_id = p_loc and pr.week = w;
    need := greatest(1, ceil(voters / 2.0)::int);
    select citizens.alias into voc from rod_cab_voceros join citizens on citizens.num = rod_cab_voceros.citizen_num
      where rod_cab_voceros.loc_id = p_loc and rod_cab_voceros.week = w;
    for p in
      select pr.*, (select count(*) from rod_cab_support s where s.prop_id = pr.id) as sup
      from rod_cab_props pr
      where pr.loc_id = p_loc and pr.status = 'abierta' and pr.week <= w
      order by sup desc, pr.id asc
    loop
      select fondo into c from rod_localidades where id = p_loc;
      select t.max_level, t.days into mx, ndays from rod_cab_tipos t where t.code = p.tipo;
      select count(*) + 1 into lvl from rod_cab_obras where loc_id = p_loc and tipo = p.tipo;
      if lvl > mx then
        update rod_cab_props set status = 'archivada', resolved_week = w where id = p.id;
      elsif p.sup >= need and _cab_cost(p_loc, p.tipo) <= c then
        update rod_localidades set fondo = fondo - _cab_cost(p_loc, p.tipo) where id = p_loc;
        insert into rod_cab_obras (loc_id, tipo, level, prop_id, vocero, supports, ready_at)
        values (p_loc, p.tipo, lvl, p.id, voc, p.sup, _cab_week_end(w) + ndays * interval '1 day');
        update rod_cab_props set status = 'aprobada', resolved_week = w where id = p.id;
        insert into rod_cab_log (loc_id, week, kind, text)
        select p_loc, w, 'aprobada', format('Aprobada con %s apoyos: %s %s (nivel %s). Arranca la obra.', p.sup, t.icon, t.name, lvl)
        from rod_cab_tipos t where t.code = p.tipo;
      elsif not p.carried then
        update rod_cab_props set carried = true, week = cw where id = p.id;
      else
        update rod_cab_props set status = case when p.sup >= need then 'sin_fondos' else 'sin_apoyo' end, resolved_week = w where id = p.id;
      end if;
    end loop;
    update rod_localidades set last_week = cw where id = p_loc;
  end if;
  perform _cab_pick_vocero(p_loc, cw);
end $$;

create or replace function public._cab_me(p_token text) returns bigint
language plpgsql security definer set search_path = public as $$
begin
  if p_token is null or p_token = '' then return null; end if;
  return (_pod_wallet(p_token)).citizen_num;
exception when others then
  return null;      -- clave vieja o inválida: se trata como visitante
end $$;

-- ---------- Funciones públicas ----------

-- Mapa: localidades con vida (vecinos u obras) y totales de la República
create or replace function public.cab_map() returns jsonb
language sql stable security definer set search_path = public as $$
  with v as (select loc_id, count(*) n from rod_vecinos group by loc_id),
       o as (select o.loc_id, count(*) n,
                    coalesce(sum(t.points) filter (where o.ready_at <= now()), 0) pts,
                    count(*) filter (where o.ready_at > now()) building
             from rod_cab_obras o join rod_cab_tipos t on t.code = o.tipo group by o.loc_id)
  select jsonb_build_object(
    'locs', coalesce((select jsonb_agg(jsonb_build_array(l.id, coalesce(v.n, 0), coalesce(o.pts, 0), coalesce(o.n, 0), coalesce(o.building, 0)))
                      from rod_localidades l left join v on v.loc_id = l.id left join o on o.loc_id = l.id
                      where v.n > 0 or o.n > 0), '[]'::jsonb),
    'vecinos', (select count(*) from rod_vecinos),
    'localidades', (select count(*) from v),
    'obras', (select count(*) from rod_cab_obras where ready_at <= now()),
    'en_obra', (select count(*) from rod_cab_obras where ready_at > now()),
    'bienestar', (select coalesce(sum(t.points), 0) from rod_cab_obras o join rod_cab_tipos t on t.code = o.tipo where o.ready_at <= now()),
    'week', _cab_week(), 'closes_at', _cab_week_end(_cab_week()))
$$;

-- Detalle de una localidad (si mandás tu clave, también lo tuyo)
create or replace function public.cab_loc(p_loc text, p_token text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me bigint := _cab_me(p_token); cw int := _cab_week(); l rod_localidades; my_loc text; mine boolean; res jsonb;
begin
  perform _cab_tick(p_loc);
  select * into l from rod_localidades where id = p_loc;
  if me is not null then
    select loc_id into my_loc from rod_vecinos where citizen_num = me;
    if my_loc = p_loc then perform _cab_touch(p_loc, me); end if;
  end if;
  mine := my_loc is not distinct from p_loc and me is not null;
  res := jsonb_build_object(
    'id', l.id, 'name', l.name, 'dept', l.dept, 'pop', l.pop, 'fondo', l.fondo,
    'week', cw, 'closes_at', _cab_week_end(cw),
    'vecinos', (select count(*) from rod_vecinos where loc_id = p_loc),
    'activos', (select count(*) from rod_cab_activity where loc_id = p_loc and week = cw),
    'votantes', (select count(distinct s.citizen_num) from rod_cab_support s join rod_cab_props pr on pr.id = s.prop_id where pr.loc_id = p_loc and pr.week = cw),
    'vocero', (select jsonb_build_object('alias', c.alias, 'message', v.message, 'me', v.citizen_num = me)
               from rod_cab_voceros v join citizens c on c.num = v.citizen_num where v.loc_id = p_loc and v.week = cw),
    'obras', coalesce((select jsonb_agg(jsonb_build_object('tipo', o.tipo, 'level', o.level, 'ready_at', o.ready_at, 'ready', o.ready_at <= now(),
                                                         'vocero', o.vocero, 'supports', o.supports) order by o.id desc)
                       from rod_cab_obras o where o.loc_id = p_loc), '[]'::jsonb),
    'props', coalesce((select jsonb_agg(jsonb_build_object('id', pr.id, 'tipo', pr.tipo, 'note', pr.note, 'carried', pr.carried,
                                                         'author', (select alias from citizens where num = pr.author),
                                                         'cost', _cab_cost(p_loc, pr.tipo),
                                                         'supports', (select count(*) from rod_cab_support s where s.prop_id = pr.id),
                                                         'mine', exists (select 1 from rod_cab_support s where s.prop_id = pr.id and s.citizen_num = me))
                                     order by pr.id)
                       from rod_cab_props pr where pr.loc_id = p_loc and pr.status = 'abierta'), '[]'::jsonb),
    'tipos', (select jsonb_agg(jsonb_build_object('code', t.code, 'name', t.name, 'icon', t.icon, 'area', t.area, 'days', t.days, 'points', t.points,
                                                 'cost', _cab_cost(p_loc, t.code),
                                                 'level', (select count(*) from rod_cab_obras o where o.loc_id = p_loc and o.tipo = t.code),
                                                 'max', t.max_level,
                                                 'open', exists (select 1 from rod_cab_props pr where pr.loc_id = p_loc and pr.tipo = t.code and pr.status = 'abierta'))
                               order by t.ord) from rod_cab_tipos t),
    'log', coalesce((select jsonb_agg(jsonb_build_object('week', g.week, 'kind', g.kind, 'text', g.text, 'at', g.created_at) order by g.id desc)
                     from (select * from rod_cab_log where loc_id = p_loc order by id desc limit 12) g), '[]'::jsonb),
    'me', case when me is null then null else jsonb_build_object(
            'num', me, 'loc', my_loc, 'vecino', mine,
            'can_move_at', (select moved_at + interval '30 days' from rod_vecinos where citizen_num = me),
            'proposed', exists (select 1 from rod_cab_props where loc_id = p_loc and author = me and created_week = cw),
            'aporte_hoy', coalesce((select -sum(amount) from pod_movements where citizen_num = me and kind = 'aporte'
                                     and created_at >= (date_trunc('day', now() at time zone 'America/Montevideo') at time zone 'America/Montevideo')), 0)
          ) end);
  return res;
end $$;

-- Mudarse / elegir localidad
create or replace function public.cab_join(p_token text, p_loc text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me bigint := _cab_me(p_token); cur rod_vecinos;
begin
  if me is null then raise exception 'billetera_invalida'; end if;
  if not exists (select 1 from rod_localidades where id = p_loc) then raise exception 'localidad_invalida'; end if;
  select * into cur from rod_vecinos where citizen_num = me for update;
  if found then
    if cur.loc_id = p_loc then return jsonb_build_object('ok', true, 'loc', p_loc); end if;
    if cur.moved_at > now() - interval '30 days' then raise exception 'mudanza_reciente'; end if;
    -- los apoyos de la semana en la localidad anterior se retiran
    delete from rod_cab_support s using rod_cab_props pr
      where s.prop_id = pr.id and s.citizen_num = me and pr.status = 'abierta' and pr.loc_id = cur.loc_id;
    update rod_vecinos set loc_id = p_loc, moved_at = now() where citizen_num = me;
  else
    insert into rod_vecinos (citizen_num, loc_id) values (me, p_loc);
  end if;
  perform _cab_tick(p_loc);
  perform _cab_touch(p_loc, me);
  insert into rod_cab_log (loc_id, week, kind, text)
  values (p_loc, _cab_week(), 'vecino', (select alias from citizens where num = me) || ' se sumó como vecino/a.');
  perform _cab_pick_vocero(p_loc, _cab_week());
  return jsonb_build_object('ok', true, 'loc', p_loc);
end $$;

-- Proponer una obra (una por semana por vecino; si ya existe igual, apoyala)
create or replace function public.cab_propose(p_token text, p_tipo text, p_note text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare me bigint := _cab_me(p_token); loc text; cw int := _cab_week(); t rod_cab_tipos; pid bigint; note text;
begin
  if me is null then raise exception 'billetera_invalida'; end if;
  select loc_id into loc from rod_vecinos where citizen_num = me;
  if loc is null then raise exception 'sin_localidad'; end if;
  perform _cab_tick(loc);
  select * into t from rod_cab_tipos where code = p_tipo;
  if not found then raise exception 'tipo_invalido'; end if;
  if exists (select 1 from rod_cab_props where loc_id = loc and author = me and created_week = cw) then raise exception 'ya_propusiste'; end if;
  if exists (select 1 from rod_cab_props where loc_id = loc and tipo = p_tipo and status = 'abierta') then raise exception 'ya_propuesta'; end if;
  if (select count(*) from rod_cab_obras where loc_id = loc and tipo = p_tipo) >= t.max_level then raise exception 'nivel_maximo'; end if;
  if (select count(*) from rod_cab_props where loc_id = loc and status = 'abierta') >= 9 then raise exception 'demasiadas_propuestas'; end if;
  note := left(regexp_replace(trim(coalesce(p_note, '')), '\s+', ' ', 'g'), 200);
  insert into rod_cab_props (loc_id, week, created_week, tipo, note, author) values (loc, cw, cw, p_tipo, note, me) returning id into pid;
  insert into rod_cab_support (prop_id, citizen_num) values (pid, me);
  perform _cab_touch(loc, me);
  insert into rod_cab_log (loc_id, week, kind, text)
  values (loc, cw, 'propuesta', format('%s propuso: %s %s.', (select alias from citizens where num = me), t.icon, t.name));
  return jsonb_build_object('ok', true, 'id', pid);
end $$;

-- Apoyar o retirar el apoyo
create or replace function public.cab_support(p_token text, p_prop bigint, p_on boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me bigint := _cab_me(p_token); loc text; pr rod_cab_props;
begin
  if me is null then raise exception 'billetera_invalida'; end if;
  select loc_id into loc from rod_vecinos where citizen_num = me;
  select * into pr from rod_cab_props where id = p_prop;
  if not found or pr.loc_id is distinct from loc then raise exception 'no_es_tu_localidad'; end if;
  perform _cab_tick(loc);
  select * into pr from rod_cab_props where id = p_prop;
  if pr.status <> 'abierta' then raise exception 'propuesta_cerrada'; end if;
  if p_on then insert into rod_cab_support (prop_id, citizen_num) values (p_prop, me) on conflict do nothing;
  else delete from rod_cab_support where prop_id = p_prop and citizen_num = me; end if;
  perform _cab_touch(loc, me);
  return jsonb_build_object('ok', true, 'supports', (select count(*) from rod_cab_support where prop_id = p_prop));
end $$;

-- Aportar POD al fondo de tu localidad (10 a 200 por día)
create or replace function public.cab_contribute(p_token text, p_amount int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w pod_wallets; loc text; today int; bal int; lname text;
begin
  w := _pod_wallet(p_token, true);
  select loc_id into loc from rod_vecinos where citizen_num = w.citizen_num;
  if loc is null then raise exception 'sin_localidad'; end if;
  if p_amount is null or p_amount < 10 or p_amount > 200 then raise exception 'monto_invalido'; end if;
  select coalesce(-sum(amount), 0) into today from pod_movements
   where citizen_num = w.citizen_num and kind = 'aporte'
     and created_at >= (date_trunc('day', now() at time zone 'America/Montevideo') at time zone 'America/Montevideo');
  if today + p_amount > 200 then raise exception 'tope_diario'; end if;
  perform _cab_tick(loc);
  select name into lname from rod_localidades where id = loc;
  bal := _pod_credit(w.citizen_num, -p_amount, 'aporte', 'Aporte al fondo vecinal de ' || lname, 'aporte', null);
  update rod_localidades set fondo = fondo + p_amount where id = loc;
  perform _cab_touch(loc, w.citizen_num);
  insert into rod_cab_log (loc_id, week, kind, text)
  values (loc, _cab_week(), 'aporte', format('%s aportó %s POD al fondo.', (select alias from citizens where num = w.citizen_num), p_amount));
  return jsonb_build_object('ok', true, 'balance', bal, 'fondo', (select fondo from rod_localidades where id = loc));
end $$;

-- Mensaje del vocero (solo quien salió sorteado esta semana)
create or replace function public.cab_vocero_say(p_token text, p_text text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me bigint := _cab_me(p_token); loc text; msg text;
begin
  if me is null then raise exception 'billetera_invalida'; end if;
  select loc_id into loc from rod_vecinos where citizen_num = me;
  if not exists (select 1 from rod_cab_voceros where loc_id = loc and week = _cab_week() and citizen_num = me) then raise exception 'no_sos_vocero'; end if;
  msg := left(regexp_replace(trim(coalesce(p_text, '')), '\s+', ' ', 'g'), 280);
  update rod_cab_voceros set message = nullif(msg, ''), msg_at = now() where loc_id = loc and week = _cab_week();
  return jsonb_build_object('ok', true);
end $$;

-- Administración: archivar una propuesta o borrar el mensaje de un vocero (moderación)
create or replace function public.cab_admin_moderate(p_key text, p_prop bigint default null, p_loc text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform _pod_require_admin(p_key);
  if p_prop is not null then update rod_cab_props set status = 'archivada', resolved_week = _cab_week() where id = p_prop; end if;
  if p_loc is not null then update rod_cab_voceros set message = null where loc_id = p_loc and week = _cab_week(); end if;
  return jsonb_build_object('ok', true);
end $$;

revoke execute on function public._cab_touch(text, bigint), public._cab_cost(text, text), public._cab_pick_vocero(text, int),
                          public._cab_tick(text), public._cab_me(text) from public, anon, authenticated;
grant execute on function public.cab_map(), public.cab_loc(text, text), public.cab_join(text, text),
                          public.cab_propose(text, text, text), public.cab_support(text, bigint, boolean),
                          public.cab_contribute(text, int), public.cab_vocero_say(text, text),
                          public.cab_admin_moderate(text, bigint, text) to anon, authenticated;

-- ---------- Localidades (629: Wikidata CC0 + 8 municipios de Montevideo) ----------
insert into public.rod_localidades (id, name, dept, pop) values
('MVD-A','Montevideo · Municipio A (Cerro, Paso de la Arena)','Montevideo',0),
('MVD-B','Montevideo · Municipio B (Centro, Ciudad Vieja, Cordón)','Montevideo',0),
('MVD-C','Montevideo · Municipio C (Prado, Aguada, Reducto)','Montevideo',0),
('MVD-CH','Montevideo · Municipio CH (Pocitos, Punta Carretas, Buceo)','Montevideo',0),
('MVD-D','Montevideo · Municipio D (Casavalle, Piedras Blancas)','Montevideo',0),
('MVD-E','Montevideo · Municipio E (Malvín, Carrasco, Unión)','Montevideo',0),
('MVD-F','Montevideo · Municipio F (Maroñas, Punta de Rieles)','Montevideo',0),
('MVD-G','Montevideo · Municipio G (Colón, Peñarol, Lezica)','Montevideo',0),
('Q335506','Salto','Salto',112527),
('Q869403','Ciudad de la Costa','Canelones',112449),
('Q16258','Maldonado','Maldonado',86782),
('Q646498','Rivera','Rivera',82602),
('Q309442','Paysandú','Paysandú',81489),
('Q615470','Las Piedras','Canelones',61292),
('Q833016','Tacuarembó','Tacuarembó',58707),
('Q738250','Melo','Cerro Largo',55633),
('Q712567','Artigas','Artigas',42891),
('Q844914','Mercedes','Soriano',41519),
('Q855645','Durazno','Durazno',40279),
('Q983435','San José de Mayo','San José',38550),
('Q868205','Minas','Lavalleja',38336),
('Q370254','Ciudad del Plata','San José',38249),
('Q808981','Barros Blancos','Canelones',35660),
('Q842472','Florida','Florida',34893),
('Q56064','Colonia del Sacramento','Colonia',31720),
('Q639340','Pando','Canelones',31174),
('Q374670','San Carlos','Maldonado',29299),
('Q1017387','Rocha','Rocha',26784),
('Q849835','Fray Bentos','Río Negro',26231),
('Q830390','Treinta y Tres','Treinta y Tres',25870),
('Q841342','Canelones','Canelones',24159),
('Q862508','Trinidad','Flores',22893),
('Q50293544','18 de Mayo','Canelones',22592),
('Q1020954','Lomas de Solymar','Canelones',22525),
('Q1043575','Carmelo','Colonia',19972),
('Q997833','La Paz','Canelones',19132),
('Q815782','Bella Unión','Artigas',19100),
('Q546964','Dolores','Soriano',18781),
('Q1006165','Río Branco','Cerro Largo',17379),
('Q2055651','Paso Carrasco','Canelones',17239),
('Q1005607','Young','Río Negro',17035),
('Q1014315','Santa Lucía','Canelones',16876),
('Q2000138','Progreso','Canelones',16244),
('Q1020933','Fraccionamiento Camino Maldonado','Canelones',15057),
('Q911248','General Líber Seregni','Canelones',14686),
('Q664156','Paso de los Toros','Tacuarembó',14210),
('Q1026307','Chuy','Rocha',13538),
('Q952273','Parque del Plata','Canelones',13142),
('Q946150','Libertad','San José',12971),
('Q657514','Juan Lacaze','Colonia',12397),
('Q1006155','Piriápolis','Maldonado',12213),
('Q999572','Nueva Helvecia','Colonia',11740),
('Q1970117','Salinas','Canelones',11284),
('Q1023521','Nueva Palmira','Colonia',10775),
('Q1791090','Villa Crespo y San Andrés','Canelones',10609),
('Q1023540','Rosario','Colonia',10260),
('Q1009696','Pinares-Las Delicias','Maldonado',9819),
('Q635591','Fraccionamiento Camino del Andaluz y Ruta 84','Canelones',9560),
('Q56069','Punta del Este','Maldonado',9277),
('Q984189','Neptunia','Canelones',9146),
('Q984779','Pinamar','Canelones',8727),
('Q1005809','Joaquín Suárez','Canelones',8353),
('Q984715','Cerro Pelado','Maldonado',8177),
('Q1549798','Atlántida','Canelones',8139),
('Q953667','Castillos','Rocha',7715),
('Q1784163','Sarandí del Yí','Durazno',7700),
('Q985145','Ejido de Treinta y Tres','Treinta y Tres',7692),
('Q1532147','Pan de Azúcar','Maldonado',7620),
('Q1013691','Lascano','Rocha',7525),
('Q1020814','Nuevo Paysandú','Paysandú',7468),
('Q429855','Sauce','Canelones',7438),
('Q1727968','Tarariras','Colonia',7269),
('Q1784710','Tranqueras','Rivera',7235),
('Q1784539','San Ramón','Canelones',7158),
('Q383094','Playa Pascual','San José',6870),
('Q1783586','Sarandí Grande','Florida',6827),
('Q808781','Barra de Carrasco','Canelones',6559),
('Q2096039','Toledo','Canelones',6520),
('Q1005961','Mandubí','Rivera',6019),
('Q893173','La Paloma','Rocha',6007),
('Q603086','Guichón','Paysandú',5762),
('Q525163','San Jacinto','Canelones',5586),
('Q984723','Las Toscas','Canelones',5425),
('Q2096693','Tala','Canelones',5419),
('Q1709570','José Pedro Varela','Lavalleja',5401),
('Q984184','Marindia','Canelones',5359),
('Q247843','Cardona','Soriano',5186),
('Q1005309','Chacras de Paysandú','Paysandú',5082),
('Q630016','Empalme Olmos','Canelones',4921),
('Q805484','Balneario Buenos Aires','Maldonado',4612),
('Q1798670','La Capuera','Maldonado',4592),
('Q1020820','Santa Rosa','Canelones',4242),
('Q1110810','Colonia Valdense','Colonia',4135),
('Q2298580','Vergara','Treinta y Tres',3960),
('Q972190','Florencio Sánchez','Colonia',3879),
('Q260096','San Luis','Canelones',3847),
('Q1020376','Minas de Corrales','Rivera',3788),
('Q2093578','Vichadero','Rivera',3769),
('Q2093549','San Gregorio de Pólanco','Tacuarembó',3754),
('Q1020402','Ombúes de Lavalle','Colonia',3595),
('Q1007603','Los Cerrillos','Canelones',3564),
('Q1108777','Colinas de Solymar','Canelones',3349),
('Q1440500','Fraile Muerto','Cerro Largo',3294),
('Q947532','Chacras de Dolores','Soriano',3251),
('Q2096045','Solís de Mataojo','Lavalleja',3244),
('Q1055823','Cerro Chato','Durazno',3236),
('Q475116','La Floresta','Canelones',3146),
('Q987051','San Rafael – El Placer','Maldonado',3146),
('Q32453','Rodríguez','San José',3100),
('Q569882','Villa Ansina','Tacuarembó',2891),
('Q987058','El Tesoro','Maldonado',2888),
('Q1128223','Constitución','Salto',2873),
('Q1313974','Tomás Gomensoro','Artigas',2843),
('Q2095080','Quebracho','Paysandú',2817),
('Q805555','Baltasar Brum','Artigas',2728),
('Q289379','Ciudad del Carmen','Durazno',2715),
('Q1452089','Fray Marcos','Florida',2701),
('Q1714088','Nuevo Berlín','Río Negro',2692),
('Q1050009','Casupá','Florida',2667),
('Q984713','Santa Teresa','Rivera',2657),
('Q1673970','Isidoro Noblía','Cerro Largo',2655),
('Q1281233','Ecilda Paullier','San José',2585),
('Q1003589','Pintadito','Artigas',2500),
('Q404803','Aiguá','Maldonado',2465),
('Q984842','Estación Atlántida','Canelones',2397),
('Q984691','Lagunón','Rivera',2376),
('Q1508561','Santa Clara de Olimar','Treinta y Tres',2347),
('Q1668942','José Batlle y Ordóñez','Lavalleja',2313),
('Q489450','Palmitas','Soriano',2218),
('Q218472','25 de Mayo','Florida',2172),
('Q1005725','San Bautista','Canelones',2163),
('Q29585','Migues','Canelones',2109),
('Q984836','Soca','Canelones',2094),
('Q1020396','José Enrique Rodó','Soriano',2070),
('Q1749947','Punta del Diablo','Rocha',2014),
('Q518618','San Javier','Río Negro',1946),
('Q816336','Belén','Salto',1926),
('Q162416','Montes','Canelones',1893),
('Q975553','Punta Ballena','Maldonado',1888),
('Q366924','City Golf','Canelones',1822),
('Q218465','25 de Agosto','Florida',1814),
('Q984848','Costa Azul','Canelones',1776),
('Q1005301','Mariscala','Lavalleja',1753),
('Q2094814','San Félix','Paysandú',1718),
('Q1440332','Fraccionamiento Sobre Ruta 74','Canelones',1705),
('Q987082','Villa Delia','Maldonado',1703),
('Q984849','Playa Grande','Maldonado',1681),
('Q1022303','Cebollatí','Rocha',1665),
('Q1231337','Santa Mónica','San José',1662),
('Q1274595','Tambores','Tacuarembó',1635),
('Q423201','Puntas de Valdez','San José',1618),
('Q1005778','Centenario','Durazno',1607),
('Q987077','La Sonrisa','Maldonado',1562),
('Q2525747','Villa San José','Canelones',1560),
('Q2093378','Aceguá','Cerro Largo',1489),
('Q1005259','San Antonio','Canelones',1489),
('Q1368993','Estación La Floresta','Canelones',1463),
('Q1005765','Playa Hermosa','Maldonado',1456),
('Q1004948','Juanicó','Canelones',1453),
('Q655264','General Enrique Martínez','Treinta y Tres',1429),
('Q1799165','La Tahona','Canelones',1389),
('Q922511','Costa Azul','Rocha',1373),
('Q1022308','Villa Sara','Treinta y Tres',1347),
('Q984692','Puimayen','Rocha',1346),
('Q2525104','Villa Felicidad','Canelones',1344),
('Q958365','Cardal','Florida',1316),
('Q1514901','Villa Soriano','Soriano',1290),
('Q1945844','Monte Grande','San José',1287),
('Q281754','La Paloma','Durazno',1283),
('Q1891613','Rafael Perazza','San José',1277),
('Q1005338','Villa Argentina','Canelones',1274),
('Q1020969','Tupambaé','Cerro Largo',1264),
('Q957863','Gregorio Aznárez','Maldonado',1262),
('Q585137','La Barra','Maldonado',1229),
('Q944394','Sequeira','Artigas',1212),
('Q1022313','Las Toscas','Tacuarembó',1200),
('Q1005781','Porvenir','Paysandú',1175),
('Q1009497','El Chorro','Maldonado',1168),
('Q950640','Alejandro Gallinal','Florida',1165),
('Q552052','Totoral del Sauce','Canelones',1162),
('Q397975','Aguas Corrientes','Canelones',1154),
('Q204526','18 de Julio','Rocha',1153),
('Q984844','El Bosque','Canelones',1138),
('Q816012','Bello Horizonte','Canelones',1132),
('Q5818023','Carlos Reyles','Durazno',1128),
('Q530827','Piedras Coloradas','Paysandú',1113),
('Q1022299','Santa Bernardina','Durazno',1094),
('Q2211511','Safici (Parque Postel)','San José',1087),
('Q389098','Blanquillo','Durazno',1084),
('Q1020807','Ismael Cortinas','Flores',1075),
('Q1010400','Mendoza Chico','Florida',1060),
('Q1022310','Santa Catalina','Soriano',1053),
('Q1020948','Colonia Lavalleja','Salto',1049),
('Q987067','Juan Soler','San José',1048),
('Q1891873','Nico Pérez','Florida',1046),
('Q1020386','Curtina','Tacuarembó',1037),
('Q984718','Cuareim','Artigas',1025),
('Q1020369','Velázquez','Rocha',1022),
('Q984941','Cuchilla Alta','Canelones',1000),
('Q1271428','Villa El Tato','Canelones',997),
('Q1004983','Miguelete','Colonia',975),
('Q808951','Barrio Los Aromos','Maldonado',956),
('Q1684143','Jaureguiberry','Canelones',942),
('Q984714','Franquia','Artigas',935),
('Q1868714','Lomas de Carrasco','Canelones',931),
('Q282394','Capilla del Sauce','Florida',914),
('Q987098','Punta Negra','Maldonado',914),
('Q808783','Barra del Chuy','Rocha',905),
('Q1010384','Kiyú','San José',897),
('Q987073','Ocean Park','Maldonado',891),
('Q615727','Ituzaingó','San José',877),
('Q1007618','San Antonio','Salto',877),
('Q1111925','Migliaro','Salto',871),
('Q644348','Colonia 18 de Julio','Salto',865),
('Q1005720','Egaña','Soriano',852),
('Q1369750','Estanque de Pando','Canelones',843),
('Q984838','Santa Ana','Canelones',840),
('Q4863727','Barrio Cópola','Canelones',838),
('Q1010391','Raigón','San José',825),
('Q1604881','Jardines de Pando','Canelones',819),
('Q2219299','Viejo Molino San Bernardo','Canelones',818),
('Q1800382','Lago Merín','Cerro Largo',794),
('Q984716','Cerro Ejido','Artigas',790),
('Q181267','Castellanos','Canelones',786),
('Q808944','Barrio Anglo','Río Negro',783),
('Q1007589','Algorta','Río Negro',782),
('Q624505','Arachania','Rocha',778),
('Q1800499','Lagos del Norte','Rivera',778),
('Q1004971','Rincón de Valentín','Salto',761),
('Q984944','Achar','Tacuarembó',754),
('Q1004930','Lorenzo Geyres','Paysandú',754),
('Q940362','La Cruz','Florida',747),
('Q1010378','Portezuelo','Maldonado',741),
('Q1020973','Pirarajá','Lavalleja',740),
('Q735816','La Montañesa','Canelones',731),
('Q1035207','Capurro','San José',730),
('Q397984','Aguas Dulces','Rocha',724),
('Q986647','Mendoza','Florida',722),
('Q1004922','Chapicuy','Paysandú',707),
('Q1020391','La Coronilla','Rocha',707),
('Q579754','Rincón','Treinta y Tres',697),
('Q29382','Olmos','Canelones',689),
('Q1022302','Gerona','Maldonado',679),
('Q642059','Arenitas Blancas','Salto',678),
('Q1324497','Villa Porvenir','Canelones',665),
('Q1805150','Villa María','San José',655),
('Q723686','Seis Hermanos','Canelones',653),
('Q984719','San Luis al Medio','Rocha',649),
('Q2222751','Santa Ana','Colonia',649),
('Q984712','Portones de Hierro y Campodónico','Artigas',640),
('Q985053','Risso','Soriano',634),
('Q984433','Grecco','Río Negro',627),
('Q681463','Chamizo','Florida',622),
('Q1552958','Guazú-Virá','Canelones',607),
('Q984839','La Paz','Colonia',603),
('Q984782','El Semillero','Colonia',600),
('Q1005797','Plácido Rosas','Cerro Largo',590),
('Q1411480','Fortín de Santa Rosa','Canelones',583),
('Q984866','Gallinal','Paysandú',576),
('Q2524812','Villa Arejo','Canelones',574),
('Q2831928','Albisu','Salto',572),
('Q719194','Arévalo','Cerro Largo',572),
('Q1136423','Costa y Guillamón','Canelones',550),
('Q1241377','Garibaldi','Salto',549),
('Q1004035','Conchillas','Colonia',545),
('Q1034180','Capacho','Rocha',544),
('Q984693','Playa Verde','Maldonado',543),
('Q1632917','Villa Paz S.A.','Canelones',542),
('Q204531','18 de Julio','San José',533),
('Q1004955','Mones Quintela','Artigas',533),
('Q984728','Merinos','Paysandú',532),
('Q984725','Los Arrayanes','Río Negro',530),
('Q1470253','Villa San Cono','Canelones',529),
('Q147368','Zapicán','Lavalleja',527),
('Q808946','Barrio López Benítez','Cerro Largo',522),
('Q592790','Orgoroso','Paysandú',522),
('Q984850','Cainsa','Artigas',516),
('Q395880','Agraciada','Colonia',513),
('Q1455608','Hipódromo','Cerro Largo',505),
('Q770683','San Jorge','Durazno',502),
('Q625750','Araminda','Canelones',494),
('Q815779','Bella Vista','Maldonado',485),
('Q681212','Paso Bonilla','Tacuarembó',482),
('Q140435400','Termas del Daymán','Salto',482),
('Q1110764','Colonia Palma','Artigas',477),
('Q1004938','Coronado','Artigas',477),
('Q646255','Balneario Argentino','Canelones',474),
('Q427025','Estación Las Flores','Maldonado',467),
('Q943708','Solís','Maldonado',467),
('Q1058449','Chacras de Belén','Salto',466),
('Q1108771','Colinas de Carrasco','Canelones',464),
('Q1142144','Cuchilla de Caraguatá','Tacuarembó',463),
('Q808782','Barra de Valizas','Rocha',462),
('Q1110740','Colonia Itapebí','Salto',460),
('Q1149390','Pastoreo','Colonia',456),
('Q201755','Villa Darwin','Soriano',456),
('Q2223003','Santa Lucía del Este','Canelones',453),
('Q1324139','El Galeón','Canelones',441),
('Q1368153','Esperanza','Paysandú',439),
('Q1052104','Cañada Nieto','Soriano',430),
('Q1055955','Cerro San Eugenio','Artigas',425),
('Q166455','Cerros Azules','Maldonado',423),
('Q582146','Las Flores','Maldonado',416),
('Q1891624','Punta Colorada','Maldonado',413),
('Q29376','Parada Cabrera','Canelones',409),
('Q822131','Bernabé Rivera','Artigas',403),
('Q987035','Independencia','Florida',396),
('Q1046658','Casa Blanca','Paysandú',390),
('Q1143273','Cufré','Colonia',390),
('Q1799235','La Vinchuca','Cerro Largo',388),
('Q616593','Palmar','Soriano',381),
('Q1030198','Campana','Colonia',380),
('Q139624688','Punta Rubia y Santa Isabel de la Pedrera','Rocha',379),
('Q110636202','Las Brujas','Canelones',376),
('Q814888','Beisso','Paysandú',375),
('Q261771','Las Flores','Rivera',373),
('Q1886592','Mal Abrigo','San José',373),
('Q992675','Manantiales','Maldonado',364),
('Q541184','Villa General Borges','Río Negro',362),
('Q855498','Biassini','Salto',345),
('Q703834','Arrozal Treinta y Tres','Treinta y Tres',344),
('Q984935','El Eucalipto','Paysandú',335),
('Q2055619','Paso Espinosa','Canelones',335),
('Q29378','Piedra del Toro','Canelones',334),
('Q145465','González','San José',331),
('Q121961','Tapia','Canelones',330),
('Q1542837','Britópolis','Colonia',325),
('Q613090','La Puente','Rivera',321),
('Q984843','Los Pinos','Colonia',318),
('Q1292823','Villa Hadita','Canelones',317),
('Q984942','Goñi','Florida',316),
('Q1799011','La Pedrera','Rocha',315),
('Q805486','Balneario Iporá','Tacuarembó',313),
('Q1004963','Masoller','Rivera',312),
('Q984777','Paso de los Mellizos','Río Negro',312),
('Q1369753','Estanzuela','Colonia',305),
('Q551848','Campo Militar','Canelones',299),
('Q987087','Paso Hospital','Rivera',295),
('Q1043520','Carmel','Canelones',293),
('Q1279702','Radial Conchillas','Colonia',293),
('Q987044','Reboledo','Florida',293),
('Q1303777','José Ignacio','Maldonado',292),
('Q1056030','Cerro de las Cuentas','Cerro Largo',287),
('Q284634','Bellaco','Río Negro',283),
('Q958859','Cerro Chato','Paysandú',281),
('Q551839','Cruz de los Caminos','Canelones',279),
('Q2525727','Villa San Felipe','Canelones',278),
('Q545655','Los Titanes','Canelones',277),
('Q2227041','Saucedo','Salto',270),
('Q986657','Paso del Cerro','Tacuarembó',269),
('Q984727','Las Cañas','Río Negro',267),
('Q503373','Andresito','Flores',261),
('Q1033715','Canteras de Marelli','Maldonado',259),
('Q1531615','Lluveras','Salto',257),
('Q984922','Morató','Paysandú',252),
('Q812707','Bañado de Medina','Cerro Largo',250),
('Q1721450','La Radial','San José',250),
('Q1407441','Fernández','Salto',247),
('Q984724','La Esmeralda','Rocha',245),
('Q2153361','Rincón del Pino','San José',245),
('Q140250','Zagarzazú','Colonia',245),
('Q1799208','La Tuna','Canelones',244),
('Q1799010','La Pedrera','Tacuarembó',240),
('Q984730','Sarandí de Navarro','Río Negro',239),
('Q1798733','Constancia','Paysandú',227),
('Q1004993','Paso Campamento','Artigas',225),
('Q630222','Arbolito','Cerro Largo',217),
('Q208905','19 de Abril','Rocha',215),
('Q984726','Villa Serrana','Lavalleja',215),
('Q1031469','Campo de Todos','Salto',212),
('Q984932','Palo Solo','Soriano',211),
('Q1143052','Cuchilla de Peralta','Tacuarembó',210),
('Q808947','Barrio Pereira','Rocha',209),
('Q1943036','Moirones','Rivera',209),
('Q643320','Cañada del Pueblo','Paysandú',208),
('Q985066','Isla Patrulla','Treinta y Tres',207),
('Q808938','Cololó','San José',206),
('Q2053987','Parque Medina','Maldonado',204),
('Q1665201','Instituto Adventista','Canelones',203),
('Q984854','Puntas de Maciel','Florida',202),
('Q577535','Villa María','Río Negro',199),
('Q1009502','Garzón','Maldonado',198),
('Q1007583','Ramón Trigo','Cerro Largo',198),
('Q1654136','Pueblo Barceló','Florida',196),
('Q771442','Berrondo','Florida',194),
('Q1368999','Estación Pedrera','Canelones',194),
('Q1799079','La Riviera','Rocha',192),
('Q1368997','Estación Porvenir','Paysandú',190),
('Q891703','Bolívar','Canelones',185),
('Q570722','Paso de la Cadena','Canelones',184),
('Q733747','Scavino','San José',183),
('Q509760','La Casilla','Flores',181),
('Q928534','Colón','Lavalleja',180),
('Q855464','Biarritz','Canelones',179),
('Q529894','Javier de Viana','Artigas',179),
('Q808949','Barrio Remanso','Canelones',178),
('Q2118590','Puntas de Valentín','Salto',178),
('Q2227047','Sauce de Batoví','Tacuarembó',175),
('Q2219573','San Gabriel','Florida',172),
('Q937059','La Macana','Florida',171),
('Q2117336','Pueblo de Barro','Tacuarembó',171),
('Q1395812','Pueblo de Arriba','Tacuarembó',170),
('Q984774','Topador','Artigas',169),
('Q808257','Barker','Colonia',168),
('Q1289570','Santa Regina','Colonia',166),
('Q1056180','Cerro de Vera','Salto',164),
('Q747819','Nueva Carrara','Maldonado',163),
('Q812539','Baygorria','Durazno',161),
('Q1095138','Clara','Tacuarembó',160),
('Q166068','Tres Islas','Cerro Largo',157),
('Q180318','Blanes Viale','Lavalleja',154),
('Q985070','Piedra Sola','Tacuarembó',151),
('Q1055903','Cerro Pelado','Rivera',150),
('Q1136477','Costas de Pereira','San José',150),
('Q1425155','Perseverano','Soriano',150),
('Q1642369','Tres Quintas','Río Negro',149),
('Q1166990','Villa del Rosario','Lavalleja',149),
('Q1799171','La Tentación','Paysandú',148),
('Q387511','Paso de Pache','Canelones',147),
('Q2148485','Riachuelo','Colonia',147),
('Q1004925','Termas del Arapey','Salto',147),
('Q2099003','Fomento','Colonia',146),
('Q1416678','San Francisco de las Sierras','Lavalleja',146),
('Q1440322','Fraccionamiento Progreso','Canelones',145),
('Q2020681','Olivera','Salto',145),
('Q384933','Estación Migues','Canelones',144),
('Q1072583','Chihuahua','Maldonado',142),
('Q984869','Sarandí del Arapey','Salto',142),
('Q1523721','Paso Ataques','Rivera',141),
('Q1143043','Cuchilla de Guaviyú','Salto',140),
('Q2100076','Aramendía','Lavalleja',138),
('Q700196','Arrivillaga','Colonia',135),
('Q713012','Artilleros','Colonia',133),
('Q653685','Blancarena','Colonia',132),
('Q1552943','Guaviyú de Arapey','Salto',132),
('Q1047068','La Pedrera','Cerro Largo',132),
('Q2439134','Toledo','Cerro Largo',132),
('Q605136','Castillos','Soriano',130),
('Q534550','Cerámicas del Sur','San José',129),
('Q1024895','Cabo Polonio','Rocha',128),
('Q1798728','La Concordia','Soriano',127),
('Q775193','Mendizábal','Treinta y Tres',127),
('Q2033390','Osimani y Llerena','Salto',125),
('Q1143068','Cuchilla del Ombú','Tacuarembó',124),
('Q938166','Horqueta','Colonia',124),
('Q1806459','Las Flores','Salto',124),
('Q510639','Paraje Minuano','Colonia',124),
('Q1034610','Capilla de Cella','Canelones',122),
('Q2123279','Quintana','Salto',122),
('Q1658795','Illescas','Florida',121),
('Q1110716','Colonia Cosmopolita','Colonia',120),
('Q1021487','Laureles','Salto',120),
('Q1710515','Juan José Castro','Flores',118),
('Q2097679','Piñera','Paysandú',118),
('Q1470467','Playa Azul','Colonia',117),
('Q700239','Arrocera Zapata','Treinta y Tres',116),
('Q1870552','Los Talas','Maldonado',114),
('Q1324095','El Edén','Maldonado',112),
('Q201731','La Loma','Soriano',111),
('Q1704376','Santa Mónica','Maldonado',111),
('Q8773451','El Tala (Uruguay)','Soriano',110),
('Q2118562','Punta de Carretera','Tacuarembó',110),
('Q2117319','Pueblo Solis','Maldonado',109),
('Q985061','Valentines','Treinta y Tres',109),
('Q1441880','Queguayar','Paysandú',108),
('Q1229079','La Hilera','Tacuarembó',107),
('Q1047072','Las Cañas','Cerro Largo',107),
('Q1522467','Playa Parant','Colonia',107),
('Q2055627','Paso Palomeque','Canelones',106),
('Q1137249','Villa Juana','Canelones',105),
('Q808950','Barrio Torres','Rocha',104),
('Q1634041','Puerto Inglés','Colonia',102),
('Q1425335','Quintas del Bosque','Canelones',102),
('Q1055678','Cerrillada','Rivera',100),
('Q1324101','El Ensueño','Colonia',100),
('Q888942','Boca del Cufré','San José',99),
('Q691513','Carreta Quemada','San José',99),
('Q2117342','Puente Valizas','Rocha',99),
('Q1052863','Celeste','Salto',98),
('Q703051','Arroyo Blanco','Rivera',97),
('Q225647','Polanco Norte','Lavalleja',97),
('Q15696770','Boca del Rosario','Colonia',96),
('Q1055816','Cerro Colorado','Flores',96),
('Q1890255','Mangrullo','San José',95),
('Q397958','Aguas Buenas','Durazno',94),
('Q1220484','Diego Lamas','Artigas',94),
('Q587656','Paso Antolín','Colonia',94),
('Q969539','Punta Rubia','Rocha',94),
('Q381679','Aeropuerto Internacional de Carrasco','Canelones',90),
('Q984771','Cuaró','Artigas',90),
('Q1305312','Ombúes de Oribe','Durazno',89),
('Q18419049','Juan Carlos Caseros','Colonia',88),
('Q1794811','Paso Cementerio','Salto',88),
('Q984837','Colonia Rossell y Rius','Durazno',87),
('Q1740145','Poblado Uruguay','Cerro Largo',86),
('Q2122508','Quebracho','Cerro Largo',86),
('Q911276','Feliciano','Durazno',77),
('Q1870484','Los Corchos','Maldonado',76),
('Q2055646','Paso de las Piedras de Arerunguá','Salto',75),
('Q700234','Arrocera San Fernando','Treinta y Tres',72),
('Q11773386','Zeballos','Paysandú',71),
('Q1385563','María Albina','Treinta y Tres',68),
('Q1712666','Villa María','Paysandú',67),
('Q1056196','Cerros de la Calera','Rivera',66),
('Q510570','Chico Torino','Colonia',65),
('Q630228','Arbolito','Paysandú',64),
('Q588130','Chamberlain','Tacuarembó',63),
('Q700233','Arrocera Rincón','Treinta y Tres',62),
('Q1324532','El Quijote','Maldonado',62),
('Q2177463','Ruta 37 y 9','Maldonado',62),
('Q1670190','La Boyada','San José',61),
('Q2153350','Rincón de Pacheco','Artigas',61),
('Q1469181','Gaetán','Lavalleja',60),
('Q1056173','Los Cerros de San Juan','Colonia',60),
('Q1052099','Fabre','San José',59),
('Q292835','Ñangapiré','Cerro Largo',58),
('Q88418609','Cerro de las Armas','Colonia',56),
('Q281696','Colonia Concordia','Soriano',55),
('Q208904','Diecinueve de Junio','Lavalleja',55),
('Q1369005','Estación Solís','Lavalleja',55),
('Q984722','Menafra','Río Negro',54),
('Q1946004','Montecoral','Florida',54),
('Q2055653','Paso del Parque del Daymán','Salto',54),
('Q808939','Barrio Asunción','Canelones',53),
('Q5643564','El Ombú','Río Negro',53),
('Q1055972','Cerro Signorelli','Artigas',52),
('Q2118581','Puntas de Arroyo Negro','Paysandú',52),
('Q1445630','Estación Piedras de Afilar','Canelones',51),
('Q2118570','Puntas de Cinco Sauces','Tacuarembó',51),
('Q700226','Arrocera Los Ceibos','Treinta y Tres',49),
('Q1054447','Centurión','Cerro Largo',49),
('Q16302083','Juan Jackson','Colonia',49),
('Q984846','Polanco del Yí','Florida',49),
('Q12155875','Araújo','Paysandú',47),
('Q641627','Arenas de José Ignacio','Maldonado',47),
('Q1532835','Federación','Paysandú',47),
('Q2153353','Rincón de Pereira','Tacuarembó',47),
('Q141454998','Estación Ataques','Rivera',46),
('Q624502','Arachania','Cerro Largo',44),
('Q16301508','Cuchilla de Buricayupí','Paysandú',43),
('Q815778','Bella Vista','Paysandú',42),
('Q934594','Cardozo','Tacuarembó',42),
('Q700230','Arrocera Mini','Treinta y Tres',41),
('Q1022528','Colonia Delta','San José',41),
('Q1753541','Russo','Salto',41),
('Q700224','Arrocera Las Palmas','Treinta y Tres',40),
('Q700217','Arrocera El Tigre','Treinta y Tres',39),
('Q176474','Cayetano','Salto',39),
('Q1323889','El Bellaco','Treinta y Tres',39),
('Q917640','Brisas del Plata','Colonia',38),
('Q750835','Laureles','Tacuarembó',38),
('Q2051645','Parallé','Rocha',37),
('Q60464691','Cuchilla de Ramírez','Durazno',35),
('Q2219646','San Gregorio de Carro','San José',35),
('Q700220','Arrocera La Catumbera','Treinta y Tres',34),
('Q723749','Asentamiento Ruta 6 K24500','Canelones',32),
('Q1566400','Paso Farías','Artigas',32),
('Q1368145','Esperanza','Cerro Largo',31),
('Q700223','Arrocera La Querencia','Treinta y Tres',29),
('Q1056015','Cerro de Pastoreo','Tacuarembó',29),
('Q2117330','Pueblo de Álvarez','Durazno',29),
('Q473176','Puntas del Parao','Treinta y Tres',29),
('Q2303870','Soto Goro','Cerro Largo',29),
('Q743957','Estación Capilla del Sauce','Florida',28),
('Q1520136','Getulio Vargas','Cerro Largo',28),
('Q581007','Rincón del Bonete','Tacuarembó',28),
('Q1143065','Cuchilla de Fuego','Paysandú',27),
('Q1295228','Edén Rock','Maldonado',27),
('Q2525581','Villa Passano','Treinta y Tres',27),
('Q1946193','Montevideo Chico','Tacuarembó',26),
('Q2100066','Alonso','Treinta y Tres',25),
('Q700237','Arrocera Santa Fe','Treinta y Tres',25),
('Q455084','Amarillo','Rivera',24),
('Q1806473','Las Palmas','Durazno',24),
('Q984926','Mangrullo','Cerro Largo',23),
('Q2048153','Palmares de la Coronilla','Rocha',22),
('Q2053981','Parque José Luis','Salto',22),
('Q700227','Arrocera Los Teros','Treinta y Tres',21),
('Q1346670','Puerto de los Botes','Rocha',21),
('Q1964560','Nando','Cerro Largo',18),
('Q1027379','Calnú','Artigas',15),
('Q10868203','Cuchilla del Perdido','Soriano',14),
('Q1806458','Cumbres de la Ballena','Maldonado',14),
('Q2389008','Tajamares de la Pedrera','Rocha',14),
('Q1650936','Alonso','Paysandú',13),
('Q1047121','Caserío La Fundación','Florida',13),
('Q1798631','La Bolsa','Artigas',11),
('Q2117317','Pueblo Nuevo','Rocha',10),
('Q1554640','Oceanía del Polonio','Rocha',9),
('Q2117329','Pueblo Ferrer','Florida',9),
('Q2219211','San Antonio','Rocha',6),
('Q1800517','Laguna Blanca','Maldonado',4),
('Q1238874','San Vicente','Maldonado',4),
('Q18670315','Aguas Blancas','Lavalleja',0),
('Q700214','Arrocera Bonomo','Treinta y Tres',0),
('Q700231','Arrocera Procipa','Treinta y Tres',0),
('Q11912222','Capilla de Farruco','Durazno',0),
('Q17616303','Cañada Paraguaya','Soriano',0),
('Q31892887','Cerro Colorado','Florida',0),
('Q5069447','Chamangá','Flores',0),
('Q11913676','Chilcas','Florida',0),
('Q142328610','Colonia 19 de Abril','Paysandú',0),
('Q21011892','Colonia Ofir','Río Negro',0),
('Q11915582','Coquimbo','Soriano',0),
('Q17599447','Corral de Piedra','Flores',0),
('Q3321889','Costas del Tacuarí','Treinta y Tres',0),
('Q5190320','Cruz de los Caminos','Tacuarembó',0),
('Q11918249','El Chaco','Durazno',0),
('Q122087921','El Colorado','Canelones',0),
('Q17600622','El Infiernillo','Florida',0),
('Q122087607','Etchevarría','Canelones',0),
('Q5868647','Franquía','Artigas',0),
('Q1002979','Gartental','Río Negro',0),
('Q18223456','Guazuvirá Nuevo','Canelones',0),
('Q11925468','Heriberto','Tacuarembó',0),
('Q17636479','Las Vegas','Canelones',0),
('Q17618490','Los Talas','Treinta y Tres',0),
('Q56650372','Mataojo Grande','Salto',0),
('Q15696600','Minuano','Colonia',0),
('Q18004903','Molles del Pescado','Florida',0),
('Q18005231','Ordeig','San José',0),
('Q18005479','Paso de Pereira','Cerro Largo',0),
('Q77780827','Paso de los Novillos','Tacuarembó',0),
('Q31997052','Playa San Francisco','Maldonado',0),
('Q3930196','Rapetti','San José',0),
('Q60429050','San José de las Cañas','Durazno',0),
('Q15617870','Santa Isabel de la Pedrera','Rocha',0),
('Q11679525','Soto','Paysandú',0),
('Q7911864','Valle Edén','Tacuarembó',0)
on conflict (id) do update set name = excluded.name, dept = excluded.dept, pop = excluded.pop;

-- =====================================================================
-- R.O.D. · Sistema POD (videos, participación, billetera y tienda)
-- Ejecutar UNA vez en Supabase → SQL Editor, DESPUÉS de supabase-setup.sql.
-- Se puede volver a ejecutar sin perder datos (crea solo lo que falta y
-- reemplaza las funciones).
--
-- Todo el saldo se mueve DENTRO de la base de datos, con funciones
-- "security definer". El navegador nunca puede escribir saldos ni
-- movimientos directamente: las tablas quedan cerradas para el público.
--
-- Al terminar, definí la clave del panel administrativo (ver el final).
-- =====================================================================

-- ---------- Tablas ----------

create table if not exists public.pod_config (
  id                int primary key default 1 check (id = 1),
  admin_key_hash    text,
  welcome_bonus     int not null default 100 check (welcome_bonus between 0 and 10000),
  daily_video_limit int not null default 10  check (daily_video_limit between 1 and 1000),
  updated_at        timestamptz not null default now()
);
insert into public.pod_config (id) values (1) on conflict do nothing;

create table if not exists public.pod_wallets (
  citizen_num bigint primary key references public.citizens(num) on delete cascade,
  token_hash  text not null unique,
  balance     int  not null default 0 check (balance >= 0),
  created_at  timestamptz not null default now()
);

create table if not exists public.pod_movements (
  id          bigint generated always as identity primary key,
  citizen_num bigint not null references public.pod_wallets(citizen_num) on delete cascade,
  amount      int    not null check (amount <> 0),
  kind        text   not null check (kind in ('bienvenida','video','comentario','desafio','canje','reembolso','ajuste')),
  description text   not null,
  ref_type    text,
  ref_id      bigint,
  created_at  timestamptz not null default now()
);
create index if not exists pod_movements_citizen on public.pod_movements (citizen_num, created_at desc);
-- Cada recompensa, canje o reembolso se registra una sola vez (evita duplicaciones)
create unique index if not exists pod_movements_once on public.pod_movements (citizen_num, ref_type, ref_id)
  where ref_type in ('bienvenida','actividad','canje','reembolso');

create table if not exists public.pod_activities (
  id               bigint generated always as identity primary key,
  kind             text not null check (kind in ('video','comentario','desafio')),
  platform         text not null check (platform in ('youtube','tiktok','otro')),
  title            text not null check (char_length(title) between 3 and 120),
  description      text not null default '' check (char_length(description) <= 1500),
  url              text check (url is null or url ~ '^https://'),
  video_id         text check (video_id is null or video_id ~ '^[A-Za-z0-9_-]{5,40}$'),
  duration_seconds int  check (duration_seconds is null or duration_seconds between 10 and 36000),
  reward           int  not null default 0 check (reward between 0 and 1000),
  code             text check (code is null or char_length(code) <= 40),
  active           boolean not null default true,
  created_at       timestamptz not null default now()
);

create table if not exists public.pod_views (
  id           bigint generated always as identity primary key,
  citizen_num  bigint not null references public.pod_wallets(citizen_num) on delete cascade,
  activity_id  bigint not null references public.pod_activities(id) on delete cascade,
  started_at   timestamptz not null default now(),
  completed_at timestamptz
);
create index if not exists pod_views_citizen on public.pod_views (citizen_num, started_at desc);

create table if not exists public.pod_submissions (
  id            bigint generated always as identity primary key,
  citizen_num   bigint not null references public.pod_wallets(citizen_num) on delete cascade,
  activity_id   bigint not null references public.pod_activities(id) on delete cascade,
  external_user text not null default '' check (char_length(external_user) <= 60),
  proof         text not null default '' check (char_length(proof) <= 500),
  code_ok       boolean,
  status        text not null default 'pendiente' check (status in ('pendiente','aprobada','rechazada')),
  created_at    timestamptz not null default now(),
  reviewed_at   timestamptz,
  unique (citizen_num, activity_id)
);

create table if not exists public.pod_rewards (
  id            bigint generated always as identity primary key,
  name          text not null check (char_length(name) between 2 and 80),
  description   text not null default '' check (char_length(description) <= 400),
  cost          int  not null check (cost between 1 and 1000000),
  category      text not null check (category in ('basica','premium','especial')),
  icon          text not null default '🏅' check (char_length(icon) <= 8),
  stock         int  check (stock is null or stock >= 0),
  physical      boolean not null default false,
  duration_days int  check (duration_days is null or duration_days between 1 and 3650),
  active        boolean not null default true,
  sort          int  not null default 0
);

create table if not exists public.pod_redemptions (
  id          bigint generated always as identity primary key,
  citizen_num bigint not null references public.pod_wallets(citizen_num) on delete cascade,
  reward_id   bigint not null references public.pod_rewards(id),
  cost        int    not null,
  status      text   not null check (status in ('pendiente','entregado','cancelado')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists pod_redemptions_citizen on public.pod_redemptions (citizen_num);

-- Tablas cerradas al público: solo se accede a través de las funciones de abajo.
do $$
declare t text;
begin
  foreach t in array array['pod_config','pod_wallets','pod_movements','pod_activities',
                           'pod_views','pod_submissions','pod_rewards','pod_redemptions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- Catálogo inicial (Anexo · Tienda de premios ROD). Solo si la tienda está vacía.
insert into public.pod_rewards (name, description, cost, category, icon, stock, physical, duration_days, active, sort)
select * from (values
  ('Insignia de ciudadano destacado', 'Insignia especial visible en tu perfil y en el padrón.', 100, 'basica',  '🏅', null::int, false, null::int, true, 10),
  ('Marco exclusivo para el perfil',  'Diseño decorativo exclusivo para personalizar tu perfil.', 150, 'basica',  '🖼️', null, false, null, true, 20),
  ('Diploma de honor',                'Reconocimiento por participación, creatividad o colaboración.', 200, 'basica', '📜', null, false, null, true, 30),
  ('Bandera personalizada',           'Bandera propia para representarte dentro de ROD.', 250, 'premium', '🚩', null, false, null, true, 40),
  ('Ciudadano VIP por 30 días',       'Insignia VIP, perfil destacado y acceso a actividades exclusivas.', 400, 'premium', '👑', null, false, 30, true, 50),
  ('Trofeo de campeón',               'Trofeo virtual para ganadores de concursos y competencias.', 500, 'premium', '🏆', null, false, null, true, 60),
  ('Mouse gamer (evento especial)',   'Premio físico de campaña puntual. Bases, stock y entrega se publican en cada evento.', 3000, 'especial', '🖱️', 0, true, null, false, 70),
  ('Auriculares gamer (evento especial)', 'Premio físico de campaña puntual. Bases, stock y entrega se publican en cada evento.', 4000, 'especial', '🎧', 0, true, null, false, 80),
  ('Remera oficial de ROD',           'Premio físico de campaña puntual. Bases, stock y entrega se publican en cada evento.', 2500, 'especial', '👕', 0, true, null, false, 90),
  ('Gorra con el emblema de ROD',     'Premio físico de campaña puntual. Bases, stock y entrega se publican en cada evento.', 2000, 'especial', '🧢', 0, true, null, false, 100)
) as v(name, description, cost, category, icon, stock, physical, duration_days, active, sort)
where not exists (select 1 from public.pod_rewards);

-- ---------- Funciones internas (no accesibles desde la web) ----------

create or replace function public._pod_hash(t text) returns text
language sql immutable as $$
  select encode(sha256(convert_to(coalesce(t, ''), 'UTF8')), 'hex')
$$;

create or replace function public._pod_new_token() returns text
language sql volatile as $$
  select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
$$;

create or replace function public._pod_require_admin(p_key text) returns void
language plpgsql security definer set search_path = public as $$
declare h text;
begin
  select admin_key_hash into h from pod_config where id = 1;
  if h is null or p_key is null or char_length(p_key) < 12 or _pod_hash(p_key) <> h then
    perform pg_sleep(0.7);
    raise exception 'admin_invalido';
  end if;
end $$;

create or replace function public._pod_wallet(p_token text, p_lock boolean default false)
returns public.pod_wallets
language plpgsql security definer set search_path = public as $$
declare w pod_wallets;
begin
  if p_token is null or char_length(p_token) < 32 then raise exception 'billetera_invalida'; end if;
  if p_lock then
    select * into w from pod_wallets where token_hash = _pod_hash(p_token) for update;
  else
    select * into w from pod_wallets where token_hash = _pod_hash(p_token);
  end if;
  if not found then raise exception 'billetera_invalida'; end if;
  return w;
end $$;

-- Único punto donde cambia un saldo: registra el movimiento y actualiza el saldo.
create or replace function public._pod_credit(p_num bigint, p_amount int, p_kind text, p_desc text,
                                              p_ref_type text, p_ref_id bigint) returns int
language plpgsql security definer set search_path = public as $$
declare bal int;
begin
  insert into pod_movements (citizen_num, amount, kind, description, ref_type, ref_id)
  values (p_num, p_amount, p_kind, left(p_desc, 200), p_ref_type, p_ref_id);
  update pod_wallets set balance = balance + p_amount where citizen_num = p_num returning balance into bal;
  return bal;
exception when check_violation then
  raise exception 'saldo_insuficiente';
end $$;

create or replace function public._pod_open_wallet(p_num bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare tok text := _pod_new_token(); bonus int; bal int := 0;
begin
  insert into pod_wallets (citizen_num, token_hash) values (p_num, _pod_hash(tok));
  select welcome_bonus into bonus from pod_config where id = 1;
  if coalesce(bonus, 0) > 0 then
    bal := _pod_credit(p_num, bonus, 'bienvenida', 'Saldo inicial de ciudadanía', 'bienvenida', p_num);
  end if;
  return jsonb_build_object('token', tok, 'balance', bal);
end $$;

-- ---------- Funciones públicas (ciudadanos) ----------

-- Registro de ciudadanía + billetera en un solo paso.
create or replace function public.rod_register(p_alias text, p_dept text, p_party text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c citizens; w jsonb;
begin
  begin
    insert into citizens (alias, dept, party) values (upper(trim(p_alias)), p_dept, p_party) returning * into c;
  exception when unique_violation then
    raise exception 'apodo_repetido';
  end;
  w := _pod_open_wallet(c.num);
  return jsonb_build_object('num', c.num, 'alias', c.alias, 'dept', c.dept, 'party', c.party,
                            'token', w->>'token', 'balance', (w->>'balance')::int);
end $$;

-- Activar la billetera de un ciudadano registrado antes del sistema POD.
create or replace function public.pod_activate(p_alias text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c citizens; w jsonb;
begin
  select * into c from citizens where alias = upper(trim(p_alias));
  if not found then raise exception 'ciudadano_inexistente'; end if;
  if exists (select 1 from pod_wallets where citizen_num = c.num) then raise exception 'billetera_ya_activada'; end if;
  begin
    w := _pod_open_wallet(c.num);
  exception when unique_violation then
    raise exception 'billetera_ya_activada';
  end;
  return jsonb_build_object('num', c.num, 'alias', c.alias, 'token', w->>'token', 'balance', (w->>'balance')::int);
end $$;

create or replace function public.pod_me(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w pod_wallets := _pod_wallet(p_token); c citizens;
begin
  select * into c from citizens where num = w.citizen_num;
  return jsonb_build_object(
    'num', c.num, 'alias', c.alias, 'dept', c.dept, 'balance', w.balance,
    'earned', (select coalesce(sum(amount), 0) from pod_movements where citizen_num = w.citizen_num and amount > 0),
    'spent',  (select coalesce(-sum(amount), 0) from pod_movements where citizen_num = w.citizen_num and amount < 0),
    'movements', (select coalesce(jsonb_agg(to_jsonb(m) order by m.created_at desc, m.id desc), '[]'::jsonb) from (
        select id, amount, kind, description, created_at from pod_movements
        where citizen_num = w.citizen_num order by created_at desc, id desc limit 150) m),
    'redemptions', (select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc), '[]'::jsonb) from (
        select d.id, d.reward_id, d.cost, d.status, d.created_at, p.name, p.icon, p.physical, p.duration_days
        from pod_redemptions d join pod_rewards p on p.id = d.reward_id
        where d.citizen_num = w.citizen_num) r)
  );
end $$;

create or replace function public.pod_activities(p_token text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare num bigint;
begin
  if p_token is not null then
    select citizen_num into num from pod_wallets where token_hash = _pod_hash(p_token);
  end if;
  return (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb) from (
    select a.id, a.kind, a.platform, a.title, a.description, a.url, a.video_id, a.duration_seconds,
           a.reward, a.created_at, (coalesce(a.code, '') <> '') as needs_code,
           case when num is null then false else exists (
             select 1 from pod_movements m where m.citizen_num = num and m.ref_type = 'actividad' and m.ref_id = a.id) end as done,
           (select s.status from pod_submissions s where s.citizen_num = num and s.activity_id = a.id) as submission_status
    from pod_activities a where a.active) x);
end $$;

create or replace function public.pod_start_video(p_token text, p_activity bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w pod_wallets := _pod_wallet(p_token); vid bigint;
begin
  if not exists (select 1 from pod_activities where id = p_activity and active and kind = 'video' and platform in ('youtube','tiktok')) then
    raise exception 'actividad_invalida';
  end if;
  if (select count(*) from pod_views where citizen_num = w.citizen_num and started_at > now() - interval '1 hour') >= 120 then
    raise exception 'demasiados_intentos';
  end if;
  insert into pod_views (citizen_num, activity_id) values (w.citizen_num, p_activity) returning id into vid;
  return jsonb_build_object('view_id', vid);
end $$;

-- Acredita un video (YouTube o TikTok) que el ciudadano abrió desde ROD.
-- El servidor exige que haya pasado el tiempo del video desde que se abrió el
-- enlace (no alcanza con un clic) y, si la actividad tiene código, que el
-- ciudadano escriba el código que aparece al final del video.
drop function if exists public.pod_complete_video(text, bigint, bigint);
create or replace function public.pod_complete_video(p_token text, p_activity bigint, p_view bigint, p_code text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w pod_wallets := _pod_wallet(p_token, true); a pod_activities; v pod_views;
        needed int; elapsed int; n int; lim int; bal int;
begin
  select * into a from pod_activities where id = p_activity and active and kind = 'video' and platform in ('youtube','tiktok');
  if not found then raise exception 'actividad_invalida'; end if;
  if a.reward <= 0 then raise exception 'sin_recompensa'; end if;
  if exists (select 1 from pod_movements where citizen_num = w.citizen_num and ref_type = 'actividad' and ref_id = a.id) then
    raise exception 'ya_cobrada';
  end if;
  select * into v from pod_views where id = p_view and citizen_num = w.citizen_num and activity_id = a.id;
  if not found then raise exception 'reproduccion_invalida'; end if;
  needed  := greatest(10, floor(coalesce(a.duration_seconds, 10) * 0.9)::int);
  elapsed := floor(extract(epoch from now() - v.started_at))::int;
  if elapsed < needed then raise exception 'reproduccion_incompleta:%', needed - elapsed; end if;
  if coalesce(a.code, '') <> '' and lower(trim(coalesce(p_code, ''))) <> lower(trim(a.code)) then
    raise exception 'codigo_incorrecto';
  end if;
  select daily_video_limit into lim from pod_config where id = 1;
  select count(*) into n from pod_movements
   where citizen_num = w.citizen_num and kind = 'video'
     and (created_at at time zone 'America/Montevideo')::date = (now() at time zone 'America/Montevideo')::date;
  if n >= lim then raise exception 'limite_diario'; end if;
  begin
    bal := _pod_credit(w.citizen_num, a.reward, 'video', 'Video completado: ' || a.title, 'actividad', a.id);
  exception when unique_violation then
    raise exception 'ya_cobrada';
  end;
  update pod_views set completed_at = now() where id = v.id;
  return jsonb_build_object('amount', a.reward, 'balance', bal);
end $$;

-- Participación en comentarios externos o desafíos: queda pendiente de revisión.
create or replace function public.pod_submit(p_token text, p_activity bigint, p_external_user text,
                                             p_proof text, p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w pod_wallets := _pod_wallet(p_token); a pod_activities; sid bigint; ok boolean;
begin
  select * into a from pod_activities where id = p_activity and active and kind in ('comentario','desafio');
  if not found then raise exception 'actividad_invalida'; end if;
  if exists (select 1 from pod_movements where citizen_num = w.citizen_num and ref_type = 'actividad' and ref_id = a.id) then
    raise exception 'ya_cobrada';
  end if;
  if a.kind = 'comentario' and char_length(trim(coalesce(p_external_user, ''))) < 2 then raise exception 'falta_usuario'; end if;
  if (select count(*) from pod_submissions where citizen_num = w.citizen_num and status = 'pendiente') >= 20 then
    raise exception 'demasiadas_pendientes';
  end if;
  ok := case when coalesce(a.code, '') = '' then null
             else lower(trim(coalesce(p_code, ''))) = lower(trim(a.code)) end;
  insert into pod_submissions (citizen_num, activity_id, external_user, proof, code_ok)
  values (w.citizen_num, a.id, left(trim(coalesce(p_external_user, '')), 60), left(trim(coalesce(p_proof, '')), 500), ok)
  on conflict (citizen_num, activity_id) do update
     set external_user = excluded.external_user, proof = excluded.proof, code_ok = excluded.code_ok,
         status = 'pendiente', created_at = now(), reviewed_at = null
   where pod_submissions.status = 'rechazada'
  returning id into sid;
  if sid is null then raise exception 'ya_enviada'; end if;
  return jsonb_build_object('submission_id', sid, 'status', 'pendiente');
end $$;

create or replace function public.pod_rewards() returns jsonb
language sql security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(r) order by r.sort, r.cost), '[]'::jsonb) from (
    select id, name, description, cost, category, icon, stock, physical, duration_days, sort
    from pod_rewards where active) r
$$;

-- Canje: descuenta los POD en el servidor y deja el registro auditable.
create or replace function public.pod_redeem(p_token text, p_reward bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w pod_wallets := _pod_wallet(p_token, true); r pod_rewards; rid bigint; bal int;
begin
  select * into r from pod_rewards where id = p_reward and active for update;
  if not found then raise exception 'premio_invalido'; end if;
  if r.stock is not null and r.stock <= 0 then raise exception 'sin_stock'; end if;
  if w.balance < r.cost then raise exception 'saldo_insuficiente'; end if;
  if exists (select 1 from pod_redemptions d where d.citizen_num = w.citizen_num and d.reward_id = r.id
               and d.status <> 'cancelado'
               and (r.physical or r.duration_days is null or d.created_at + make_interval(days => r.duration_days) > now())) then
    raise exception 'ya_canjeado';
  end if;
  insert into pod_redemptions (citizen_num, reward_id, cost, status)
  values (w.citizen_num, r.id, r.cost, case when r.physical then 'pendiente' else 'entregado' end)
  returning id into rid;
  bal := _pod_credit(w.citizen_num, -r.cost, 'canje', 'Canje: ' || r.name, 'canje', rid);
  if r.stock is not null then update pod_rewards set stock = stock - 1 where id = r.id; end if;
  return jsonb_build_object('redemption_id', rid, 'balance', bal, 'physical', r.physical);
end $$;

-- Insignias públicas (premios virtuales vigentes) para mostrar en el padrón.
create or replace function public.pod_badges() returns jsonb
language sql security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('num', d.citizen_num, 'icon', p.icon, 'name', p.name) order by d.created_at), '[]'::jsonb)
  from pod_redemptions d join pod_rewards p on p.id = d.reward_id
  where not p.physical and d.status = 'entregado'
    and (p.duration_days is null or d.created_at + make_interval(days => p.duration_days) > now())
$$;

-- Ranking de participación: solo cuenta actividades válidas (no el saldo inicial).
create or replace function public.pod_ranking() returns jsonb
language sql security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(x) order by x.earned desc, x.num), '[]'::jsonb) from (
    select c.num, c.alias, c.dept, sum(m.amount)::int as earned
    from pod_movements m join citizens c on c.num = m.citizen_num
    where m.kind in ('video','comentario','desafio')
    group by c.num, c.alias, c.dept
    order by earned desc, c.num limit 10) x
$$;

-- ---------- Funciones del panel administrativo (requieren la clave) ----------

create or replace function public.pod_admin_overview(p_key text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform _pod_require_admin(p_key);
  return jsonb_build_object(
    'config', (select jsonb_build_object('welcome_bonus', welcome_bonus, 'daily_video_limit', daily_video_limit) from pod_config where id = 1),
    'stats', jsonb_build_object(
        'wallets', (select count(*) from pod_wallets),
        'circulating', (select coalesce(sum(balance), 0) from pod_wallets),
        'pending', (select count(*) from pod_submissions where status = 'pendiente'),
        'to_deliver', (select count(*) from pod_redemptions where status = 'pendiente')),
    'activities', (select coalesce(jsonb_agg(to_jsonb(a) order by a.created_at desc), '[]'::jsonb) from pod_activities a),
    'rewards', (select coalesce(jsonb_agg(to_jsonb(r) order by r.sort, r.cost), '[]'::jsonb) from pod_rewards r),
    'submissions', (select coalesce(jsonb_agg(to_jsonb(s) order by s.status <> 'pendiente', s.created_at desc), '[]'::jsonb) from (
        select s.id, s.status, s.external_user, s.proof, s.code_ok, s.created_at, s.reviewed_at,
               c.alias, a.title, a.kind, a.platform, a.reward, a.url
        from pod_submissions s join citizens c on c.num = s.citizen_num join pod_activities a on a.id = s.activity_id
        order by s.status <> 'pendiente', s.created_at desc limit 300) s),
    'redemptions', (select coalesce(jsonb_agg(to_jsonb(d) order by d.status <> 'pendiente', d.created_at desc), '[]'::jsonb) from (
        select d.id, d.status, d.cost, d.created_at, c.alias, p.name, p.icon, p.physical
        from pod_redemptions d join citizens c on c.num = d.citizen_num join pod_rewards p on p.id = d.reward_id
        order by d.status <> 'pendiente', d.created_at desc limit 300) d)
  );
end $$;

create or replace function public.pod_admin_save_activity(p_key text, p_id bigint, p_kind text, p_platform text,
    p_title text, p_description text, p_url text, p_video_id text, p_duration int, p_reward int,
    p_code text, p_active boolean) returns bigint
language plpgsql security definer set search_path = public as $$
declare rid bigint;
begin
  perform _pod_require_admin(p_key);
  if p_kind = 'video' and p_platform in ('youtube','tiktok') and (nullif(trim(p_url), '') is null or p_duration is null) then
    raise exception 'video_incompleto';
  end if;
  if p_id is null then
    insert into pod_activities (kind, platform, title, description, url, video_id, duration_seconds, reward, code, active)
    values (p_kind, p_platform, trim(p_title), coalesce(p_description, ''), nullif(trim(p_url), ''), nullif(trim(p_video_id), ''),
            p_duration, coalesce(p_reward, 0), nullif(trim(p_code), ''), coalesce(p_active, true))
    returning id into rid;
  else
    update pod_activities set kind = p_kind, platform = p_platform, title = trim(p_title),
           description = coalesce(p_description, ''), url = nullif(trim(p_url), ''), video_id = nullif(trim(p_video_id), ''),
           duration_seconds = p_duration, reward = coalesce(p_reward, 0), code = nullif(trim(p_code), ''),
           active = coalesce(p_active, true)
     where id = p_id returning id into rid;
    if rid is null then raise exception 'actividad_invalida'; end if;
  end if;
  return rid;
end $$;

create or replace function public.pod_admin_review(p_key text, p_submission bigint, p_approve boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s pod_submissions; a pod_activities; bal int;
begin
  perform _pod_require_admin(p_key);
  select * into s from pod_submissions where id = p_submission for update;
  if not found or s.status <> 'pendiente' then raise exception 'revision_invalida'; end if;
  select * into a from pod_activities where id = s.activity_id;
  if p_approve then
    if a.reward > 0 then
      begin
        bal := _pod_credit(s.citizen_num, a.reward, a.kind,
                           case when a.kind = 'comentario' then 'Comentario validado: ' else 'Desafío completado: ' end || a.title,
                           'actividad', a.id);
      exception when unique_violation then
        raise exception 'ya_cobrada';
      end;
    end if;
    update pod_submissions set status = 'aprobada', reviewed_at = now() where id = s.id;
  else
    update pod_submissions set status = 'rechazada', reviewed_at = now() where id = s.id;
  end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.pod_admin_save_reward(p_key text, p_id bigint, p_name text, p_description text,
    p_cost int, p_category text, p_icon text, p_stock int, p_physical boolean, p_duration_days int,
    p_active boolean, p_sort int) returns bigint
language plpgsql security definer set search_path = public as $$
declare rid bigint;
begin
  perform _pod_require_admin(p_key);
  if p_id is null then
    insert into pod_rewards (name, description, cost, category, icon, stock, physical, duration_days, active, sort)
    values (trim(p_name), coalesce(p_description, ''), p_cost, p_category, coalesce(nullif(trim(p_icon), ''), '🏅'),
            p_stock, coalesce(p_physical, false), p_duration_days, coalesce(p_active, true), coalesce(p_sort, 0))
    returning id into rid;
  else
    update pod_rewards set name = trim(p_name), description = coalesce(p_description, ''), cost = p_cost,
           category = p_category, icon = coalesce(nullif(trim(p_icon), ''), '🏅'), stock = p_stock,
           physical = coalesce(p_physical, false), duration_days = p_duration_days,
           active = coalesce(p_active, true), sort = coalesce(p_sort, 0)
     where id = p_id returning id into rid;
    if rid is null then raise exception 'premio_invalido'; end if;
  end if;
  return rid;
end $$;

create or replace function public.pod_admin_set_redemption(p_key text, p_id bigint, p_status text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d pod_redemptions; r pod_rewards;
begin
  perform _pod_require_admin(p_key);
  if p_status not in ('pendiente','entregado','cancelado') then raise exception 'estado_invalido'; end if;
  select * into d from pod_redemptions where id = p_id for update;
  if not found then raise exception 'canje_invalido'; end if;
  if d.status = 'cancelado' then raise exception 'canje_cancelado'; end if;
  if p_status = 'cancelado' then
    perform 1 from pod_wallets where citizen_num = d.citizen_num for update;
    select * into r from pod_rewards where id = d.reward_id for update;
    perform _pod_credit(d.citizen_num, d.cost, 'reembolso', 'Reembolso de canje: ' || r.name, 'reembolso', d.id);
    if r.stock is not null then update pod_rewards set stock = stock + 1 where id = r.id; end if;
  end if;
  update pod_redemptions set status = p_status, updated_at = now() where id = d.id;
  return jsonb_build_object('ok', true);
end $$;

-- Ajuste manual de saldo (positivo o negativo), queda en el historial.
create or replace function public.pod_admin_adjust(p_key text, p_alias text, p_amount int, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare n bigint; bal int;
begin
  perform _pod_require_admin(p_key);
  if p_amount = 0 or abs(p_amount) > 100000 then raise exception 'monto_invalido'; end if;
  select w.citizen_num into n from pod_wallets w join citizens c on c.num = w.citizen_num
   where c.alias = upper(trim(p_alias)) for update of w;
  if not found then raise exception 'billetera_inexistente'; end if;
  bal := _pod_credit(n, p_amount, 'ajuste', 'Ajuste administrativo: ' || coalesce(nullif(trim(p_reason), ''), 'sin motivo'), null, null);
  return jsonb_build_object('balance', bal);
end $$;

-- Nueva clave de billetera para un ciudadano que la perdió (conserva el saldo).
create or replace function public.pod_admin_reset_wallet(p_key text, p_alias text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c citizens; tok text := _pod_new_token(); w jsonb;
begin
  perform _pod_require_admin(p_key);
  select * into c from citizens where alias = upper(trim(p_alias));
  if not found then raise exception 'ciudadano_inexistente'; end if;
  update pod_wallets set token_hash = _pod_hash(tok) where citizen_num = c.num;
  if not found then
    w := _pod_open_wallet(c.num);
    tok := w->>'token';
  end if;
  return jsonb_build_object('alias', c.alias, 'token', tok);
end $$;

create or replace function public.pod_admin_save_config(p_key text, p_welcome_bonus int, p_daily_video_limit int) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform _pod_require_admin(p_key);
  update pod_config set welcome_bonus = p_welcome_bonus, daily_video_limit = p_daily_video_limit, updated_at = now() where id = 1;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- Permisos ----------
-- Las funciones internas no se pueden llamar desde la web.
revoke all on function public._pod_hash(text) from public, anon, authenticated;
revoke all on function public._pod_new_token() from public, anon, authenticated;
revoke all on function public._pod_require_admin(text) from public, anon, authenticated;
revoke all on function public._pod_wallet(text, boolean) from public, anon, authenticated;
revoke all on function public._pod_credit(bigint, int, text, text, text, bigint) from public, anon, authenticated;
revoke all on function public._pod_open_wallet(bigint) from public, anon, authenticated;

grant execute on function public.rod_register(text, text, text) to anon, authenticated;
grant execute on function public.pod_activate(text) to anon, authenticated;
grant execute on function public.pod_me(text) to anon, authenticated;
grant execute on function public.pod_activities(text) to anon, authenticated;
grant execute on function public.pod_start_video(text, bigint) to anon, authenticated;
grant execute on function public.pod_complete_video(text, bigint, bigint, text) to anon, authenticated;
grant execute on function public.pod_submit(text, bigint, text, text, text) to anon, authenticated;
grant execute on function public.pod_rewards() to anon, authenticated;
grant execute on function public.pod_redeem(text, bigint) to anon, authenticated;
grant execute on function public.pod_badges() to anon, authenticated;
grant execute on function public.pod_ranking() to anon, authenticated;
grant execute on function public.pod_admin_overview(text) to anon, authenticated;
grant execute on function public.pod_admin_save_activity(text, bigint, text, text, text, text, text, text, int, int, text, boolean) to anon, authenticated;
grant execute on function public.pod_admin_review(text, bigint, boolean) to anon, authenticated;
grant execute on function public.pod_admin_save_reward(text, bigint, text, text, int, text, text, int, boolean, int, boolean, int) to anon, authenticated;
grant execute on function public.pod_admin_set_redemption(text, bigint, text) to anon, authenticated;
grant execute on function public.pod_admin_adjust(text, text, int, text) to anon, authenticated;
grant execute on function public.pod_admin_reset_wallet(text, text) to anon, authenticated;
grant execute on function public.pod_admin_save_config(text, int, int) to anon, authenticated;

-- Que la API vea las funciones nuevas sin esperar
notify pgrst, 'reload schema';

-- =====================================================================
-- CLAVE DEL PANEL ADMINISTRATIVO
-- Reemplazá el texto por una clave larga (mínimo 12 caracteres) que solo
-- conozcas vos, y ejecutá esta línea sola. No la publiques en ningún lado.
--
--   update public.pod_config set admin_key_hash = public._pod_hash('ESCRIBI-AQUI-TU-CLAVE-LARGA') where id = 1;
--
-- Para cambiarla más adelante, volvé a ejecutar la misma línea con otra clave.
-- =====================================================================

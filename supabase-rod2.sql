-- =====================================================================
-- R.O.D. 2.0 · Perfiles, vestimenta e inventario, camiseta Fundador,
-- personaje privado, niveles (XP), partidos (apertura a los 250),
-- boletín oficial y herramientas de administración.
--
-- Ejecutar en Supabase → SQL Editor, DESPUÉS de supabase-setup.sql y
-- supabase-pod.sql. Se puede volver a ejecutar sin perder datos:
-- solo crea lo que falta y reemplaza funciones. No modifica ni borra
-- ciudadanos, billeteras ni movimientos existentes.
-- =====================================================================

-- ---------- Tablas ----------

create table if not exists public.rod_items (
  id         bigint generated always as identity primary key,
  code       text not null unique check (code ~ '^[a-z0-9_]{2,40}$'),
  name       text not null check (char_length(name) between 2 and 60),
  collection text not null check (char_length(collection) between 2 and 40),
  slot       text not null,
  style      text not null check (char_length(style) between 2 and 20),
  color      text not null default '#D4AF37' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  color2     text not null default '#0F2342' check (color2 ~ '^#[0-9A-Fa-f]{6}$'),
  cost       int  not null default 0 check (cost between 0 and 1000000),
  exclusive  boolean not null default false,   -- no se compra (ej. camiseta Fundador)
  active     boolean not null default true,
  sort       int  not null default 0
);
-- Rareza (como en los juegos) y lugares del cuerpo, también si la tabla ya existía
alter table public.rod_items add column if not exists rarity text not null default 'comun';
alter table public.rod_items drop constraint if exists rod_items_slot_check;
alter table public.rod_items add constraint rod_items_slot_check
  check (slot in ('cabeza','ojos','cuello','torso','abrigo','piernas','pies','conjunto','accesorio','espalda','efecto','marco'));
alter table public.rod_items drop constraint if exists rod_items_rarity_check;
alter table public.rod_items add constraint rod_items_rarity_check check (rarity in ('comun','raro','epico','legendario'));

create table if not exists public.rod_inventory (
  citizen_num bigint not null references public.citizens(num) on delete cascade,
  item_id     bigint not null references public.rod_items(id) on delete cascade,
  source      text   not null check (source in ('compra','fundador','regalo')),
  created_at  timestamptz not null default now(),
  primary key (citizen_num, item_id)
);

-- Personaje privado: solo se lee y guarda con la clave de la billetera del dueño.
create table if not exists public.rod_characters (
  citizen_num bigint primary key references public.citizens(num) on delete cascade,
  data        jsonb  not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);

create table if not exists public.rod_profiles (
  citizen_num  bigint primary key references public.citizens(num) on delete cascade,
  frame_shape  text not null default 'redondo' check (frame_shape in ('redondo','circular')),
  frame_item   text,
  show_balance boolean not null default false,
  updated_at   timestamptz not null default now()
);

create table if not exists public.rod_parties (
  id          bigint generated always as identity primary key,
  name        text not null check (char_length(name) between 3 and 60),
  acronym     text not null check (acronym ~ '^[A-ZÁÉÍÓÚÑ0-9]{2,8}$'),
  color       text not null check (color ~ '^#[0-9A-Fa-f]{6}$'),
  logo        text not null default '🏛️' check (char_length(logo) <= 8),
  ideology    text not null check (char_length(ideology) between 3 and 80),
  description text not null check (char_length(description) between 10 and 600),
  program     text not null check (char_length(program) between 10 and 3000),
  authorities text not null check (char_length(authorities) between 3 and 300),
  status      text not null default 'reuniendo' check (status in ('reuniendo','pendiente','correccion','aprobado','rechazado')),
  reason      text,
  created_by  bigint references public.citizens(num) on delete set null,
  created_at  timestamptz not null default now(),
  reviewed_at timestamptz
);
create unique index if not exists rod_parties_name on public.rod_parties (lower(name)) where status <> 'rechazado';
create unique index if not exists rod_parties_acr  on public.rod_parties (acronym)     where status <> 'rechazado';

create table if not exists public.rod_party_supports (
  party_id    bigint not null references public.rod_parties(id) on delete cascade,
  citizen_num bigint not null references public.citizens(num) on delete cascade,
  role        text   not null check (role in ('fundador','adherente')),
  created_at  timestamptz not null default now(),
  primary key (party_id, citizen_num)
);

create table if not exists public.rod_news (
  id         bigint generated always as identity primary key,
  title      text not null check (char_length(title) between 3 and 120),
  body       text not null check (char_length(body) between 3 and 4000),
  kind       text not null default 'comunicado' check (kind in ('comunicado','decreto','novedad','evento')),
  pinned     boolean not null default false,
  published  boolean not null default true,
  created_at timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['rod_items','rod_inventory','rod_characters','rod_profiles',
                           'rod_parties','rod_party_supports','rod_news'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- ---------- Catálogo de vestimenta (solo agrega los códigos que falten) ----------
insert into public.rod_items (code, name, collection, slot, style, color, color2, cost, exclusive, sort, rarity)
select * from (values
  ('fundador_camiseta', 'Camiseta Fundador ROD', 'Fundador', 'torso', 'fundador', '#0F2342', '#F3C64F', 0, true, 1, 'legendario'),
  ('marco_fundador', 'Marco Fundador', 'Fundador', 'marco', 'marco', '#F3C64F', '#0F2342', 0, true, 2, 'legendario'),
  ('bombacha_campo', 'Bombacha de campo', 'Gaucha', 'piernas', 'bombacha', '#8B7355', '#5E4B36', 450, false, 10, 'comun'),
  ('poncho_criollo', 'Poncho criollo', 'Gaucha', 'abrigo', 'poncho', '#8E1B1B', '#F3C64F', 600, false, 11, 'raro'),
  ('sombrero_gaucho', 'Sombrero gaucho', 'Gaucha', 'cabeza', 'sombrero', '#1C1C1C', '#5E4B36', 350, false, 12, 'comun'),
  ('botas_gauchas', 'Botas', 'Gaucha', 'pies', 'botas', '#3B2416', '#1C1C1C', 500, false, 13, 'comun'),
  ('panuelo_rojo', 'Pañuelo', 'Gaucha', 'cuello', 'panuelo', '#C0392B', '#FFFFFF', 200, false, 14, 'comun'),
  ('camiseta_celeste', 'Camiseta celeste', 'Celeste', 'torso', 'camiseta', '#6CB4EE', '#FFFFFF', 500, false, 20, 'comun'),
  ('camiseta_blanca', 'Camiseta blanca', 'Celeste', 'torso', 'camiseta', '#F5F5F5', '#6CB4EE', 400, false, 21, 'comun'),
  ('conjunto_futbolero', 'Conjunto futbolero', 'Celeste', 'conjunto', 'futbolero', '#6CB4EE', '#1C1C1C', 900, false, 22, 'raro'),
  ('pelota', 'Pelota de fútbol', 'Celeste', 'accesorio', 'pelota', '#FFFFFF', '#111111', 200, false, 23, 'comun'),
  ('trofeo_oro', 'Trofeo dorado', 'Celeste', 'accesorio', 'trofeo', '#F3C64F', '#3E2A1E', 1500, false, 24, 'epico'),
  ('vestido_folklorico', 'Vestido folklórico', 'Tradicional', 'conjunto', 'vestido', '#2E6DB4', '#FFFFFF', 700, false, 30, 'raro'),
  ('chaleco_criollo', 'Chaleco criollo', 'Tradicional', 'abrigo', 'chaleco', '#3E2A1E', '#D4AF37', 450, false, 31, 'comun'),
  ('alpargatas', 'Alpargatas', 'Tradicional', 'pies', 'alpargatas', '#1C1C1C', '#E8DCC0', 250, false, 32, 'comun'),
  ('tambor_candombe', 'Tambor de candombe', 'Tradicional', 'accesorio', 'tambor', '#8B5A2B', '#F3C64F', 700, false, 33, 'raro'),
  ('buzo_rod', 'Buzo ROD', 'Urbana ROD', 'torso', 'buzo', '#17315A', '#D4AF37', 650, false, 40, 'comun'),
  ('campera_rod', 'Campera ROD', 'Urbana ROD', 'abrigo', 'campera', '#0A1628', '#D4AF37', 900, false, 41, 'raro'),
  ('championes_rod', 'Championes', 'Urbana ROD', 'pies', 'championes', '#FFFFFF', '#D4AF37', 800, false, 42, 'raro'),
  ('lentes_rod', 'Lentes', 'Urbana ROD', 'ojos', 'lentes', '#1C1C1C', '#6CB4EE', 300, false, 43, 'comun'),
  ('cargo_urbano', 'Pantalón cargo', 'Urbana ROD', 'piernas', 'cargo', '#4B5320', '#3B4A2A', 400, false, 44, 'comun'),
  ('gorro_pompon', 'Gorro con pompón', 'Urbana ROD', 'cabeza', 'gorro', '#C0392B', '#FFFFFF', 250, false, 45, 'comun'),
  ('cadena_oro', 'Cadena dorada', 'Urbana ROD', 'cuello', 'cadena', '#F3C64F', '#F3C64F', 1200, false, 46, 'epico'),
  ('guitarra', 'Guitarra eléctrica', 'Urbana ROD', 'accesorio', 'guitarra', '#C0392B', '#1C1C1C', 800, false, 47, 'raro'),
  ('hoodie_glitch', 'Hoodie Glitch', 'Gamer', 'torso', 'hoodie', '#1A1A2E', '#00E5FF', 1300, false, 80, 'epico'),
  ('bomber_neon', 'Campera bomber neón', 'Gamer', 'abrigo', 'bomber', '#12121C', '#FF2BD6', 1400, false, 81, 'epico'),
  ('zapas_neon', 'Zapatillas con luces', 'Gamer', 'pies', 'neon', '#1C1C1C', '#00E5FF', 900, false, 82, 'raro'),
  ('auriculares_pro', 'Auriculares gamer', 'Gamer', 'cabeza', 'auriculares', '#1C1C1C', '#FF2BD6', 650, false, 83, 'raro'),
  ('visor_neon', 'Visor neón', 'Gamer', 'ojos', 'visor', '#111111', '#00E5FF', 1100, false, 84, 'epico'),
  ('jetpack', 'Jetpack ROD', 'Gamer', 'espalda', 'jetpack', '#8A8F98', '#E74C3C', 2200, false, 85, 'epico'),
  ('aura_celeste', 'Aura celeste', 'Gamer', 'efecto', 'aura', '#6CB4EE', '#FFFFFF', 1600, false, 86, 'epico'),
  ('casco_tactico', 'Casco táctico', 'Táctica', 'cabeza', 'casco', '#4B5320', '#2B2F1A', 700, false, 90, 'raro'),
  ('chaleco_tactico', 'Chaleco táctico', 'Táctica', 'abrigo', 'tactico', '#3B4A2A', '#2B2F1A', 800, false, 91, 'raro'),
  ('bandana_tactica', 'Bandana táctica', 'Táctica', 'cuello', 'bandana', '#2B2F1A', '#4B5320', 450, false, 92, 'raro'),
  ('traje_ninja', 'Traje Sombra Oriental', 'Héroes', 'conjunto', 'ninja', '#15151F', '#C0392B', 1800, false, 100, 'epico'),
  ('traje_astronauta', 'Traje Astronauta ROD', 'Héroes', 'conjunto', 'astronauta', '#EDEFF2', '#2E6DB4', 2000, false, 101, 'epico'),
  ('capa_celeste', 'Capa celeste', 'Héroes', 'espalda', 'capa', '#6CB4EE', '#F3C64F', 900, false, 102, 'raro'),
  ('armadura_sol', 'Armadura del Sol', 'Leyendas', 'conjunto', 'armadura', '#D4AF37', '#FFF1B0', 4000, false, 110, 'legendario'),
  ('corona_sol', 'Corona del Sol', 'Leyendas', 'cabeza', 'corona', '#F3C64F', '#E74C3C', 3000, false, 111, 'legendario'),
  ('alas_condor', 'Alas de cóndor', 'Leyendas', 'espalda', 'alas', '#F5F5F5', '#D4AF37', 3500, false, 112, 'legendario'),
  ('aura_fuego', 'Aura de fuego', 'Leyendas', 'efecto', 'chispas', '#FF6A00', '#FFD000', 3000, false, 113, 'legendario'),
  ('galera_murguera', 'Galera murguera', 'Carnaval', 'cabeza', 'galera', '#5B2C83', '#F3C64F', 400, false, 50, 'comun'),
  ('levita_murga', 'Levita de murga', 'Carnaval', 'abrigo', 'levita', '#5B2C83', '#F3C64F', 650, false, 51, 'raro'),
  ('antifaz_carnaval', 'Antifaz de carnaval', 'Carnaval', 'ojos', 'antifaz', '#5B2C83', '#F3C64F', 300, false, 52, 'comun'),
  ('bufanda_rambla', 'Bufanda de la Rambla', 'Montevideo', 'cuello', 'bufanda', '#2E86C1', '#FFFFFF', 220, false, 60, 'comun'),
  ('boina_tacuarembo', 'Boina', 'Tacuarembó', 'cabeza', 'boina', '#1F3A5F', '#1F3A5F', 300, false, 61, 'comun'),
  ('mochila_turismo', 'Mochila de viaje', 'Turismo', 'espalda', 'mochila', '#C2742F', '#3E2A1E', 280, false, 62, 'comun'),
  ('marco_celeste', 'Marco Celeste', 'Marcos', 'marco', 'marco', '#6CB4EE', '#FFFFFF', 150, false, 70, 'raro'),
  ('marco_gaucho', 'Marco Gaucho', 'Marcos', 'marco', 'marco', '#8E1B1B', '#F3C64F', 200, false, 71, 'raro'),
  ('marco_carnaval', 'Marco Carnaval', 'Marcos', 'marco', 'marco', '#5B2C83', '#F3C64F', 250, false, 72, 'raro'),
  ('marco_neon', 'Marco Neón', 'Marcos', 'marco', 'marco', '#00E5FF', '#FF2BD6', 600, false, 73, 'epico')
) as v(code, name, collection, slot, style, color, color2, cost, exclusive, sort, rarity)
where not exists (select 1 from public.rod_items i where i.code = v.code);
-- La mochila pasa a la espalda (si ya existía como accesorio)
update public.rod_items set slot = 'espalda' where code = 'mochila_turismo';

-- ---------- Funciones internas ----------

create or replace function public._rod_rank(p_num bigint) returns bigint
language sql stable security definer set search_path = public as $$
  select count(*) from citizens where num <= p_num
$$;

create or replace function public._rod_xp(p_num bigint) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select sum(amount) from pod_movements
                         where citizen_num = p_num and kind in ('video','comentario','desafio') and amount > 0), 0)::int
$$;

create or replace function public._rod_level(p_xp int) returns int
language sql immutable as $$ select least(99, 1 + greatest(p_xp, 0) / 20) $$;

-- Entrega la camiseta y el marco Fundador a los primeros 100 (una sola vez).
create or replace function public._rod_grant_founder(p_num bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if _rod_rank(p_num) <= 100 then
    insert into rod_inventory (citizen_num, item_id, source)
    select p_num, id, 'fundador' from rod_items where code in ('fundador_camiseta','marco_fundador')
    on conflict do nothing;
  end if;
end $$;

create or replace function public._rod_party_refresh(p_party bigint) returns void
language plpgsql security definer set search_path = public as $$
declare f int; a int;
begin
  select count(*) filter (where role = 'fundador'), count(*) filter (where role = 'adherente')
    into f, a from rod_party_supports where party_id = p_party;
  update rod_parties set status = case when f >= 3 and a >= 10 then 'pendiente' else 'reuniendo' end
   where id = p_party and status in ('reuniendo','pendiente');
end $$;

-- Asignación inicial de la camiseta Fundador a los primeros 100 ciudadanos.
insert into public.rod_inventory (citizen_num, item_id, source)
select c.num, i.id, 'fundador'
from (select num from public.citizens order by num limit 100) c
cross join public.rod_items i
where i.code in ('fundador_camiseta','marco_fundador')
on conflict do nothing;

-- ---------- Funciones públicas ----------

-- Datos propios: nivel, inventario, perfil y personaje privado.
create or replace function public.rod_me(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w pod_wallets := _pod_wallet(p_token); xp int;
begin
  perform _rod_grant_founder(w.citizen_num);
  xp := _rod_xp(w.citizen_num);
  return jsonb_build_object(
    'num', w.citizen_num,
    'rank', _rod_rank(w.citizen_num),
    'xp', xp, 'level', _rod_level(xp),
    'founder', _rod_rank(w.citizen_num) <= 100,
    'inventory', (select coalesce(jsonb_agg(jsonb_build_object('code', i.code, 'source', v.source, 'created_at', v.created_at)), '[]'::jsonb)
                  from rod_inventory v join rod_items i on i.id = v.item_id where v.citizen_num = w.citizen_num),
    'profile', (select to_jsonb(p) - 'citizen_num' from rod_profiles p where p.citizen_num = w.citizen_num),
    'character', (select data from rod_characters where citizen_num = w.citizen_num)
  );
end $$;

create or replace function public.rod_items() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(i) - 'active' order by i.sort, i.id), '[]'::jsonb) from rod_items i where i.active
$$;

-- Compra: el descuento se hace en el servidor y queda en el historial.
create or replace function public.rod_buy_item(p_token text, p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w pod_wallets := _pod_wallet(p_token, true); it rod_items; bal int;
begin
  select * into it from rod_items where code = p_code and active;
  if not found then raise exception 'prenda_invalida'; end if;
  if it.exclusive then raise exception 'prenda_exclusiva'; end if;
  begin
    insert into rod_inventory (citizen_num, item_id, source) values (w.citizen_num, it.id, 'compra');
  exception when unique_violation then
    raise exception 'ya_lo_tenes';
  end;
  if it.cost > 0 then
    if w.balance < it.cost then raise exception 'saldo_insuficiente'; end if;
    bal := _pod_credit(w.citizen_num, -it.cost, 'canje', 'Compra de vestimenta: ' || it.name, 'item', it.id);
  else
    bal := w.balance;
  end if;
  return jsonb_build_object('balance', bal, 'code', it.code);
end $$;

-- Guarda el personaje privado. Las prendas de la tienda deben estar compradas.
create or replace function public.rod_save_character(p_token text, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w pod_wallets := _pod_wallet(p_token); r record;
begin
  if p_data is null or jsonb_typeof(p_data) <> 'object' or char_length(p_data::text) > 4000 then
    raise exception 'personaje_invalido';
  end if;
  if jsonb_typeof(p_data->'equip') = 'object' then
    for r in select value from jsonb_each_text(p_data->'equip') loop
      if coalesce(r.value, '') <> '' and r.value not like 'free:%' and not exists (
           select 1 from rod_inventory v join rod_items i on i.id = v.item_id
            where v.citizen_num = w.citizen_num and i.code = r.value) then
        raise exception 'prenda_no_comprada';
      end if;
    end loop;
  end if;
  insert into rod_characters (citizen_num, data, updated_at) values (w.citizen_num, p_data, now())
  on conflict (citizen_num) do update set data = excluded.data, updated_at = now();
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.rod_save_profile(p_token text, p_shape text, p_frame text, p_show_balance boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w pod_wallets := _pod_wallet(p_token);
begin
  if p_shape not in ('redondo','circular') then raise exception 'perfil_invalido'; end if;
  if coalesce(p_frame, '') <> '' and not exists (
       select 1 from rod_inventory v join rod_items i on i.id = v.item_id
        where v.citizen_num = w.citizen_num and i.code = p_frame and i.slot = 'marco') then
    raise exception 'marco_no_disponible';
  end if;
  insert into rod_profiles (citizen_num, frame_shape, frame_item, show_balance, updated_at)
  values (w.citizen_num, p_shape, nullif(p_frame, ''), coalesce(p_show_balance, false), now())
  on conflict (citizen_num) do update set frame_shape = excluded.frame_shape, frame_item = excluded.frame_item,
       show_balance = excluded.show_balance, updated_at = now();
  return jsonb_build_object('ok', true);
end $$;

-- Perfil público (nunca incluye la clave, el personaje ni datos privados).
create or replace function public.rod_profile(p_num bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare c citizens; p rod_profiles; xp int; rk bigint; acts int; coms int; items int;
begin
  select * into c from citizens where num = p_num;
  if not found then raise exception 'ciudadano_inexistente'; end if;
  select * into p from rod_profiles where citizen_num = p_num;
  xp := _rod_xp(p_num); rk := _rod_rank(p_num);
  select count(*) filter (where kind = 'video'), count(*) filter (where kind in ('comentario','desafio'))
    into acts, coms from pod_movements where citizen_num = p_num;
  select count(*) into items from rod_inventory where citizen_num = p_num and source = 'compra';
  return jsonb_build_object(
    'num', c.num, 'rank', rk, 'alias', c.alias, 'dept', c.dept, 'party', c.party, 'created_at', c.created_at,
    'xp', xp, 'level', _rod_level(xp), 'founder', rk <= 100,
    'frame_shape', coalesce(p.frame_shape, 'redondo'),
    'frame', (select jsonb_build_object('code', i.code, 'color', i.color, 'color2', i.color2) from rod_items i where i.code = p.frame_item),
    'balance', case when coalesce(p.show_balance, false) then (select balance from pod_wallets where citizen_num = p_num) end,
    'badges', (select coalesce(jsonb_agg(jsonb_build_object('icon', r.icon, 'name', r.name)), '[]'::jsonb)
               from pod_redemptions d join pod_rewards r on r.id = d.reward_id
               where d.citizen_num = p_num and not r.physical and d.status = 'entregado'
                 and (r.duration_days is null or d.created_at + make_interval(days => r.duration_days) > now())),
    'achievements', (select coalesce(jsonb_agg(a), '[]'::jsonb) from (
        select 'Fundador' as a where rk <= 100
        union all select 'Primer video' where acts >= 1
        union all select 'Cinéfilo (10 videos)' where acts >= 10
        union all select 'Participativo' where coms >= 1
        union all select 'Coleccionista (5 prendas)' where items >= 5
        union all select 'Nivel 10' where _rod_level(xp) >= 10
        union all select 'Nivel 30' where _rod_level(xp) >= 30) x)
  );
end $$;

-- Partidos: directorio aprobado + solicitudes en curso.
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
                 'founders', (select coalesce(jsonb_agg(c.alias order by s.created_at), '[]'::jsonb) from rod_party_supports s join citizens c on c.num = s.citizen_num where s.party_id = p.id and s.role = 'fundador'),
                 'adherents', (select count(*) from rod_party_supports s where s.party_id = p.id and s.role = 'adherente'),
                 'members', (select count(*) from citizens c where c.party = p.name),
                 'my_role', (select s.role from rod_party_supports s where s.party_id = p.id and s.citizen_num = me)) as x
        from rod_parties p where p.status <> 'rechazado') t)
  );
end $$;

create or replace function public.rod_party_request(p_token text, p_name text, p_acronym text, p_color text, p_logo text,
    p_ideology text, p_description text, p_program text, p_authorities text, p_accept boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w pod_wallets := _pod_wallet(p_token); pid bigint;
begin
  if (select count(*) from citizens) < 250 then raise exception 'partidos_cerrados'; end if;
  if not coalesce(p_accept, false) then raise exception 'falta_aceptar_reglas'; end if;
  if exists (select 1 from rod_party_supports s join rod_parties p on p.id = s.party_id
              where s.citizen_num = w.citizen_num and p.status <> 'rechazado') then
    raise exception 'ya_apoyas_un_partido';
  end if;
  begin
    insert into rod_parties (name, acronym, color, logo, ideology, description, program, authorities, created_by)
    values (trim(p_name), upper(trim(p_acronym)), p_color, coalesce(nullif(trim(p_logo), ''), '🏛️'), trim(p_ideology),
            trim(p_description), trim(p_program), trim(p_authorities), w.citizen_num)
    returning id into pid;
  exception when unique_violation then
    raise exception 'partido_repetido';
  end;
  insert into rod_party_supports (party_id, citizen_num, role) values (pid, w.citizen_num, 'fundador');
  return jsonb_build_object('id', pid);
end $$;

-- El creador corrige la solicitud (cuando la administración pidió cambios).
create or replace function public.rod_party_update(p_token text, p_party bigint, p_name text, p_acronym text, p_color text,
    p_logo text, p_ideology text, p_description text, p_program text, p_authorities text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w pod_wallets := _pod_wallet(p_token); n int := 0;
begin
  begin
    update rod_parties set name = trim(p_name), acronym = upper(trim(p_acronym)), color = p_color,
           logo = coalesce(nullif(trim(p_logo), ''), '🏛️'), ideology = trim(p_ideology), description = trim(p_description),
           program = trim(p_program), authorities = trim(p_authorities),
           status = case when status = 'correccion' then 'reuniendo' else status end
     where id = p_party and created_by = w.citizen_num and status in ('reuniendo','correccion');
    get diagnostics n = row_count;
  exception when unique_violation then
    raise exception 'partido_repetido';
  end;
  if n = 0 then raise exception 'partido_no_editable'; end if;
  perform _rod_party_refresh(p_party);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.rod_party_support(p_token text, p_party bigint, p_role text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w pod_wallets := _pod_wallet(p_token);
begin
  if p_role not in ('fundador','adherente') then raise exception 'rol_invalido'; end if;
  if not exists (select 1 from rod_parties where id = p_party and status in ('reuniendo','pendiente','correccion')) then
    raise exception 'partido_no_disponible';
  end if;
  if exists (select 1 from rod_party_supports s join rod_parties p on p.id = s.party_id
              where s.citizen_num = w.citizen_num and p.status <> 'rechazado') then
    raise exception 'ya_apoyas_un_partido';
  end if;
  insert into rod_party_supports (party_id, citizen_num, role) values (p_party, w.citizen_num, p_role);
  perform _rod_party_refresh(p_party);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.rod_party_unsupport(p_token text, p_party bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w pod_wallets := _pod_wallet(p_token);
begin
  if exists (select 1 from rod_parties where id = p_party and created_by = w.citizen_num and status <> 'rechazado') then
    raise exception 'creador_no_puede_salir';
  end if;
  delete from rod_party_supports s using rod_parties p
   where s.party_id = p.id and p.id = p_party and s.citizen_num = w.citizen_num and p.status in ('reuniendo','pendiente','correccion');
  perform _rod_party_refresh(p_party);
  return jsonb_build_object('ok', true);
end $$;

-- Afiliarse a un partido aprobado (o volver a independiente con p_party = null).
create or replace function public.rod_party_affiliate(p_token text, p_party bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w pod_wallets := _pod_wallet(p_token); nm text;
begin
  if p_party is null then
    nm := 'Independiente (Sin partido aún)';
  else
    select name into nm from rod_parties where id = p_party and status = 'aprobado';
    if not found then raise exception 'partido_no_disponible'; end if;
  end if;
  update citizens set party = nm where num = w.citizen_num;
  return jsonb_build_object('party', nm);
end $$;

create or replace function public.rod_news() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(n) - 'published' order by n.pinned desc, n.created_at desc), '[]'::jsonb)
  from (select * from rod_news where published order by pinned desc, created_at desc limit 30) n
$$;

-- ---------- Administración (requiere la clave del panel) ----------

create or replace function public.rod_admin_check(p_key text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform _pod_require_admin(p_key);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.rod_admin_overview(p_key text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform _pod_require_admin(p_key);
  return jsonb_build_object(
    'items', (select coalesce(jsonb_agg(to_jsonb(i) || jsonb_build_object('owners', (select count(*) from rod_inventory v where v.item_id = i.id)) order by i.sort, i.id), '[]'::jsonb) from rod_items i),
    'parties', (select coalesce(jsonb_agg(to_jsonb(p) || jsonb_build_object(
                   'creator', (select alias from citizens where num = p.created_by),
                   'founders', (select coalesce(jsonb_agg(c.alias), '[]'::jsonb) from rod_party_supports s join citizens c on c.num = s.citizen_num where s.party_id = p.id and s.role = 'fundador'),
                   'adherents', (select count(*) from rod_party_supports s where s.party_id = p.id and s.role = 'adherente'))
                 order by p.status <> 'pendiente', p.created_at desc), '[]'::jsonb) from rod_parties p),
    'news', (select coalesce(jsonb_agg(to_jsonb(n) order by n.created_at desc), '[]'::jsonb) from rod_news n),
    'stats', jsonb_build_object(
        'citizens', (select count(*) from citizens),
        'wallets', (select count(*) from pod_wallets),
        'items_sold', (select count(*) from rod_inventory where source = 'compra'),
        'characters', (select count(*) from rod_characters),
        'parties_pending', (select count(*) from rod_parties where status = 'pendiente'))
  );
end $$;

create or replace function public.rod_admin_citizens(p_key text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform _pod_require_admin(p_key);
  return (select coalesce(jsonb_agg(x order by (x->>'num')::bigint), '[]'::jsonb) from (
    select jsonb_build_object('num', c.num, 'alias', c.alias, 'dept', c.dept, 'party', c.party, 'created_at', c.created_at,
             'balance', w.balance, 'wallet', w.citizen_num is not null) as x
    from citizens c left join pod_wallets w on w.citizen_num = c.num) t);
end $$;

create or replace function public.rod_admin_edit_citizen(p_key text, p_num bigint, p_alias text, p_dept text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare n int := 0;
begin
  perform _pod_require_admin(p_key);
  begin
    update citizens set alias = upper(trim(p_alias)), dept = p_dept where num = p_num;
    get diagnostics n = row_count;
  exception when unique_violation then raise exception 'apodo_repetido';
           when check_violation then raise exception 'datos_invalidos';
  end;
  if n = 0 then raise exception 'ciudadano_inexistente'; end if;
  return jsonb_build_object('ok', true);
end $$;

-- Borra un ciudadano (y su billetera, movimientos, inventario y personaje).
create or replace function public.rod_admin_delete_citizen(p_key text, p_num bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform _pod_require_admin(p_key);
  delete from pod_redemptions where citizen_num = p_num;
  delete from citizens where num = p_num;
  if not found then raise exception 'ciudadano_inexistente'; end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.rod_admin_give_item(p_key text, p_alias text, p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare n bigint; iid bigint;
begin
  perform _pod_require_admin(p_key);
  select num into n from citizens where alias = upper(trim(p_alias));
  if not found then raise exception 'ciudadano_inexistente'; end if;
  select id into iid from rod_items where code = p_code;
  if not found then raise exception 'prenda_invalida'; end if;
  insert into rod_inventory (citizen_num, item_id, source) values (n, iid, 'regalo') on conflict do nothing;
  return jsonb_build_object('ok', true);
end $$;

drop function if exists public.rod_admin_save_item(text, bigint, text, text, text, text, text, text, text, int, boolean, boolean, int);
create or replace function public.rod_admin_save_item(p_key text, p_id bigint, p_code text, p_name text, p_collection text,
    p_slot text, p_style text, p_color text, p_color2 text, p_cost int, p_exclusive boolean, p_active boolean, p_sort int,
    p_rarity text default 'comun') returns bigint
language plpgsql security definer set search_path = public as $$
declare rid bigint;
begin
  perform _pod_require_admin(p_key);
  if p_id is null then
    insert into rod_items (code, name, collection, slot, style, color, color2, cost, exclusive, active, sort, rarity)
    values (lower(trim(p_code)), trim(p_name), trim(p_collection), p_slot, p_style, p_color, p_color2, p_cost,
            coalesce(p_exclusive, false), coalesce(p_active, true), coalesce(p_sort, 0), coalesce(p_rarity, 'comun'))
    returning id into rid;
  else
    update rod_items set name = trim(p_name), collection = trim(p_collection), slot = p_slot, style = p_style,
           color = p_color, color2 = p_color2, cost = p_cost, exclusive = coalesce(p_exclusive, false),
           active = coalesce(p_active, true), sort = coalesce(p_sort, 0), rarity = coalesce(p_rarity, rarity)
     where id = p_id returning id into rid;
    if rid is null then raise exception 'prenda_invalida'; end if;
  end if;
  return rid;
end $$;

create or replace function public.rod_admin_party_review(p_key text, p_party bigint, p_decision text, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform _pod_require_admin(p_key);
  if p_decision not in ('aprobado','rechazado','correccion') then raise exception 'estado_invalido'; end if;
  if p_decision <> 'aprobado' and char_length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'falta_motivo'; end if;
  update rod_parties set status = p_decision, reason = nullif(trim(p_reason), ''), reviewed_at = now()
   where id = p_party and status in ('reuniendo','pendiente','correccion','aprobado');
  if not found then raise exception 'partido_no_disponible'; end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.rod_admin_save_news(p_key text, p_id bigint, p_title text, p_body text, p_kind text,
    p_pinned boolean, p_published boolean) returns bigint
language plpgsql security definer set search_path = public as $$
declare rid bigint;
begin
  perform _pod_require_admin(p_key);
  if p_id is null then
    insert into rod_news (title, body, kind, pinned, published)
    values (trim(p_title), trim(p_body), coalesce(p_kind, 'comunicado'), coalesce(p_pinned, false), coalesce(p_published, true))
    returning id into rid;
  else
    update rod_news set title = trim(p_title), body = trim(p_body), kind = coalesce(p_kind, 'comunicado'),
           pinned = coalesce(p_pinned, false), published = coalesce(p_published, true)
     where id = p_id returning id into rid;
  end if;
  return rid;
end $$;

create or replace function public.rod_admin_delete_news(p_key text, p_id bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform _pod_require_admin(p_key);
  delete from rod_news where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- Permisos ----------
revoke all on function public._rod_rank(bigint) from public, anon, authenticated;
revoke all on function public._rod_xp(bigint) from public, anon, authenticated;
revoke all on function public._rod_grant_founder(bigint) from public, anon, authenticated;
revoke all on function public._rod_party_refresh(bigint) from public, anon, authenticated;

grant execute on function public.rod_me(text) to anon, authenticated;
grant execute on function public.rod_items() to anon, authenticated;
grant execute on function public.rod_buy_item(text, text) to anon, authenticated;
grant execute on function public.rod_save_character(text, jsonb) to anon, authenticated;
grant execute on function public.rod_save_profile(text, text, text, boolean) to anon, authenticated;
grant execute on function public.rod_profile(bigint) to anon, authenticated;
grant execute on function public.rod_parties(text) to anon, authenticated;
grant execute on function public.rod_party_request(text, text, text, text, text, text, text, text, text, boolean) to anon, authenticated;
grant execute on function public.rod_party_update(text, bigint, text, text, text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.rod_party_support(text, bigint, text) to anon, authenticated;
grant execute on function public.rod_party_unsupport(text, bigint) to anon, authenticated;
grant execute on function public.rod_party_affiliate(text, bigint) to anon, authenticated;
grant execute on function public.rod_news() to anon, authenticated;
grant execute on function public.rod_admin_check(text) to anon, authenticated;
grant execute on function public.rod_admin_overview(text) to anon, authenticated;
grant execute on function public.rod_admin_citizens(text) to anon, authenticated;
grant execute on function public.rod_admin_edit_citizen(text, bigint, text, text) to anon, authenticated;
grant execute on function public.rod_admin_delete_citizen(text, bigint) to anon, authenticated;
grant execute on function public.rod_admin_give_item(text, text, text) to anon, authenticated;
grant execute on function public.rod_admin_save_item(text, bigint, text, text, text, text, text, text, text, int, boolean, boolean, int, text) to anon, authenticated;
grant execute on function public.rod_admin_party_review(text, bigint, text, text) to anon, authenticated;
grant execute on function public.rod_admin_save_news(text, bigint, text, text, text, boolean, boolean) to anon, authenticated;
grant execute on function public.rod_admin_delete_news(text, bigint) to anon, authenticated;

notify pgrst, 'reload schema';

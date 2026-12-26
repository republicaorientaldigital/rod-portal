-- =====================================================================
-- R.O.D. · Cuentas (Google y otras, o apodo + contraseña), foto de la
-- cédula y ROD GAME (ciudades).
-- Ejecutar UNA vez en Supabase → SQL Editor, DESPUÉS de todos los demás
-- (setup, pod, rod2, mundo, cabildo y partidos). Se puede repetir.
--
-- NO borra ni cambia ciudadanos, saldos, inventarios ni claves: las claves
-- de billetera actuales siguen funcionando igual. Solo agrega tablas y hace
-- que las funciones que reciben la clave acepten también una "sesión".
-- =====================================================================
create extension if not exists pgcrypto with schema extensions;

-- ---------- Tablas (cerradas al público) ----------
-- Sesiones abiertas al entrar con una cuenta. Igual que la billetera, solo se guarda el hash.
create table if not exists public.rod_sessions (
  token_hash  text primary key,
  citizen_num bigint not null references public.pod_wallets(citizen_num) on delete cascade,
  via         text not null,
  created_at  timestamptz not null default now()
);
create index if not exists rod_sessions_citizen on public.rod_sessions (citizen_num, created_at);

-- Cuenta externa (Google, Discord…) → ciudadano. El correo NO se copia acá: queda solo en Supabase Auth.
create table if not exists public.rod_accounts (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  citizen_num bigint not null references public.pod_wallets(citizen_num) on delete cascade,
  provider    text not null default '',
  created_at  timestamptz not null default now()
);

create table if not exists public.rod_passwords (
  citizen_num  bigint primary key references public.pod_wallets(citizen_num) on delete cascade,
  pass_hash    text not null,
  fails        int not null default 0,
  locked_until timestamptz,
  updated_at   timestamptz not null default now()
);

create table if not exists public.rod_photos (
  citizen_num bigint primary key references public.citizens(num) on delete cascade,
  data        text not null check (char_length(data) <= 120000),
  status      text not null default 'pendiente' check (status in ('pendiente','aprobada','rechazada')),
  uploads     int not null default 1,
  updated_at  timestamptz not null default now()
);

create table if not exists public.rod_cities (
  citizen_num bigint primary key references public.pod_wallets(citizen_num) on delete cascade,
  name        text not null,
  dept        text not null,
  pop         int not null default 0,
  happy       int not null default 0,
  months      int not null default 0,
  data        jsonb not null,
  hidden      boolean not null default false,
  updated_at  timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['rod_sessions','rod_accounts','rod_passwords','rod_photos','rod_cities'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- ---------- La clave de siempre O una sesión ----------
create or replace function public._rod_token_num(p_token text) returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce((select citizen_num from pod_wallets  where token_hash = _pod_hash(p_token)),
                  (select citizen_num from rod_sessions where token_hash = _pod_hash(p_token)))
$$;

create or replace function public._pod_wallet(p_token text, p_lock boolean default false)
returns public.pod_wallets
language plpgsql security definer set search_path = public as $$
declare w pod_wallets; n bigint;
begin
  if p_token is null or char_length(p_token) < 32 then raise exception 'billetera_invalida'; end if;
  n := _rod_token_num(p_token);
  if n is null then raise exception 'billetera_invalida'; end if;
  if p_lock then select * into w from pod_wallets where citizen_num = n for update;
  else select * into w from pod_wallets where citizen_num = n; end if;
  if not found then raise exception 'billetera_invalida'; end if;
  return w;
end $$;

create or replace function public.pod_activities(p_token text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare num bigint;
begin
  if p_token is not null then
    num := _rod_token_num(p_token);
  end if;
  return (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb) from (
    select a.id, a.kind, a.platform, a.title, a.description, a.url, a.video_id, a.duration_seconds,
           a.reward, a.created_at, (coalesce(a.code, '') <> '') as needs_code,
           case when num is null then false else exists (
             select 1 from pod_movements m where m.citizen_num = num and m.ref_type = 'actividad' and m.ref_id = a.id) end as done,
           (select s.status from pod_submissions s where s.citizen_num = num and s.activity_id = a.id) as submission_status
    from pod_activities a where a.active) x);
end $$;

create or replace function public.rod_parties(p_token text default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me bigint; total bigint;
begin
  if p_token is not null then me := _rod_token_num(p_token); end if;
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

create or replace function public._rod_new_session(p_num bigint, p_via text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare tok text := _pod_new_token();
begin
  insert into rod_sessions (token_hash, citizen_num, via) values (_pod_hash(tok), p_num, p_via);
  -- máximo 10 sesiones por ciudadano: se cierran las más viejas
  delete from rod_sessions where token_hash in (
    select token_hash from rod_sessions where citizen_num = p_num order by created_at desc, token_hash offset 10);
  return jsonb_build_object('token', tok, 'num', p_num, 'alias', (select alias from citizens where num = p_num));
end $$;

-- Si la administración genera una clave nueva (cuenta perdida o robada), se cierran
-- las sesiones y se anulan la contraseña y las cuentas vinculadas.
create or replace function public._rod_wallet_rekey() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.token_hash is distinct from old.token_hash then
    delete from rod_sessions  where citizen_num = new.citizen_num;
    delete from rod_passwords where citizen_num = new.citizen_num;
    delete from rod_accounts  where citizen_num = new.citizen_num;
  end if;
  return new;
end $$;
drop trigger if exists rod_wallet_rekey on public.pod_wallets;
create trigger rod_wallet_rekey after update of token_hash on public.pod_wallets
  for each row execute function public._rod_wallet_rekey();

-- ---------- Apodo + contraseña ----------
create or replace function public.rod_set_password(p_token text, p_pass text, p_current text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare w pod_wallets := _pod_wallet(p_token); old rod_passwords;
begin
  if p_pass is null or char_length(p_pass) < 8 or octet_length(p_pass) > 72 then raise exception 'contrasena_invalida'; end if;
  select * into old from rod_passwords where citizen_num = w.citizen_num;
  -- con una sesión (no con la clave de billetera) hay que saber la contraseña anterior
  if found and w.token_hash <> _pod_hash(p_token) and crypt(coalesce(p_current, ''), old.pass_hash) <> old.pass_hash then
    raise exception 'contrasena_actual';
  end if;
  insert into rod_passwords (citizen_num, pass_hash) values (w.citizen_num, crypt(p_pass, gen_salt('bf', 10)))
  on conflict (citizen_num) do update set pass_hash = excluded.pass_hash, fails = 0, locked_until = null, updated_at = now();
  delete from rod_sessions where citizen_num = w.citizen_num and token_hash <> _pod_hash(p_token);
  return jsonb_build_object('ok', true);
end $$;

-- Devuelve {error} en vez de fallar, para que el contador de intentos quede guardado.
create or replace function public.rod_login(p_alias text, p_pass text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare p rod_passwords; n bigint;
begin
  select num into n from citizens where alias = upper(trim(p_alias));
  select * into p from rod_passwords where citizen_num = n for update;
  if not found then
    perform crypt(coalesce(p_pass, ''), gen_salt('bf', 10));   -- mismo tiempo de respuesta
    return jsonb_build_object('error', 'credenciales');
  end if;
  if p.locked_until > now() then return jsonb_build_object('error', 'bloqueado'); end if;
  if octet_length(coalesce(p_pass, '')) > 72 or crypt(coalesce(p_pass, ''), p.pass_hash) <> p.pass_hash then
    update rod_passwords set fails = case when fails >= 7 then 0 else fails + 1 end,
           locked_until = case when fails >= 7 then now() + interval '15 minutes' end where citizen_num = n;
    return jsonb_build_object('error', 'credenciales');
  end if;
  update rod_passwords set fails = 0, locked_until = null where citizen_num = n;
  return _rod_new_session(n, 'contrasena');
end $$;

-- ---------- Google, Discord, etc. (Supabase Auth) ----------
create or replace function public.rod_account_login() returns jsonb
language plpgsql security definer set search_path = public as $$
declare n bigint;
begin
  if auth.uid() is null then raise exception 'sin_sesion'; end if;
  select citizen_num into n from rod_accounts where user_id = auth.uid();
  if not found then return jsonb_build_object('linked', false); end if;
  return _rod_new_session(n, 'cuenta') || jsonb_build_object('linked', true);
end $$;

create or replace function public.rod_account_link(p_token text, p_provider text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w pod_wallets := _pod_wallet(p_token); n bigint;
begin
  if auth.uid() is null then raise exception 'sin_sesion'; end if;
  select citizen_num into n from rod_accounts where user_id = auth.uid();
  if found and n <> w.citizen_num then raise exception 'cuenta_de_otro_ciudadano'; end if;
  insert into rod_accounts (user_id, citizen_num, provider) values (auth.uid(), w.citizen_num, left(coalesce(p_provider, ''), 20))
  on conflict (user_id) do nothing;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.rod_account_unlink(p_token text, p_provider text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w pod_wallets := _pod_wallet(p_token);
begin
  delete from rod_accounts where citizen_num = w.citizen_num and provider = p_provider;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.rod_account_status(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w pod_wallets := _pod_wallet(p_token);
begin
  return jsonb_build_object(
    'password', exists (select 1 from rod_passwords where citizen_num = w.citizen_num),
    'is_key', w.token_hash = _pod_hash(p_token),
    'providers', (select coalesce(jsonb_agg(distinct provider), '[]'::jsonb) from rod_accounts where citizen_num = w.citizen_num),
    'photo', (select jsonb_build_object('data', data, 'status', status) from rod_photos where citizen_num = w.citizen_num));
end $$;

create or replace function public.rod_logout(p_token text) returns jsonb
language sql security definer set search_path = public as $$
  with d as (delete from rod_sessions where token_hash = _pod_hash(p_token) returning 1)
  select jsonb_build_object('ok', true, 'closed', (select count(*) from d))
$$;

-- ---------- Foto de la cédula (la ven los demás recién cuando se aprueba) ----------
create or replace function public.rod_photo_save(p_token text, p_data text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w pod_wallets := _pod_wallet(p_token); old rod_photos; today boolean;
begin
  if coalesce(p_data, '') = '' then
    -- se conserva el contador del día para que borrar y volver a subir no lo esquive
    update rod_photos set data = '', status = 'rechazada' where citizen_num = w.citizen_num;
    return jsonb_build_object('status', null);
  end if;
  if char_length(p_data) > 120000 or p_data !~ '^data:image/(jpeg|webp);base64,[A-Za-z0-9+/]+=*$' then raise exception 'foto_invalida'; end if;
  select * into old from rod_photos where citizen_num = w.citizen_num for update;
  today := found and old.updated_at > now() - interval '1 day';
  if today and old.uploads >= 5 then raise exception 'foto_limite'; end if;
  insert into rod_photos (citizen_num, data) values (w.citizen_num, p_data)
  on conflict (citizen_num) do update set data = excluded.data, status = 'pendiente',
     uploads = case when today then rod_photos.uploads + 1 else 1 end,
     updated_at = case when today then rod_photos.updated_at else now() end;
  return jsonb_build_object('status', 'pendiente');
end $$;

create or replace function public.rod_photo(p_num bigint) returns text
language sql stable security definer set search_path = public as $$
  select nullif(data, '') from rod_photos where citizen_num = p_num and status = 'aprobada'
$$;

create or replace function public.rod_admin_photos(p_key text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform _pod_require_admin(p_key);
  return jsonb_build_object(
    'pending', (select count(*) from rod_photos where status = 'pendiente'),
    'photos', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from (
      select f.citizen_num as num, c.alias, f.data, f.status, f.updated_at from rod_photos f join citizens c on c.num = f.citizen_num
       where f.data <> '' and f.status <> 'rechazada' order by (f.status = 'pendiente') desc, f.updated_at desc limit 40) x),
    'cities', (select coalesce(jsonb_agg(to_jsonb(y)), '[]'::jsonb) from (
      select t.citizen_num as num, c.alias, t.name, t.pop, t.hidden from rod_cities t join citizens c on c.num = t.citizen_num
       order by t.pop desc limit 100) y));
end $$;

create or replace function public.rod_admin_photo_review(p_key text, p_num bigint, p_ok boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform _pod_require_admin(p_key);
  if p_ok then update rod_photos set status = 'aprobada' where citizen_num = p_num and data <> '';
  else update rod_photos set status = 'rechazada', data = '' where citizen_num = p_num; end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.rod_admin_city_hide(p_key text, p_num bigint, p_hidden boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform _pod_require_admin(p_key);
  update rod_cities set hidden = p_hidden where citizen_num = p_num;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- ROD GAME: ciudades (no mueven POD) ----------
create or replace function public.rod_city_save(p_token text, p_name text, p_dept text, p_pop int, p_happy int, p_months int, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w pod_wallets := _pod_wallet(p_token);
begin
  if p_data is null or jsonb_typeof(p_data) <> 'object' or octet_length(p_data::text) > 40000 then raise exception 'ciudad_invalida'; end if;
  if p_name is null or p_name !~ '^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9 .''-]{2,24}$' then raise exception 'nombre_invalido'; end if;
  if p_dept is null or char_length(p_dept) > 20 then raise exception 'ciudad_invalida'; end if;
  insert into rod_cities (citizen_num, name, dept, pop, happy, months, data)
  values (w.citizen_num, trim(p_name), p_dept, least(greatest(coalesce(p_pop, 0), 0), 200000), least(greatest(coalesce(p_happy, 0), 0), 100), greatest(coalesce(p_months, 0), 0), p_data)
  on conflict (citizen_num) do update set name = excluded.name, dept = excluded.dept, pop = excluded.pop,
     happy = excluded.happy, months = excluded.months, data = excluded.data, updated_at = now();
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.rod_city_load(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w pod_wallets := _pod_wallet(p_token);
begin
  return (select jsonb_build_object('name', name, 'dept', dept, 'data', data, 'months', months, 'updated_at', updated_at) from rod_cities where citizen_num = w.citizen_num);
end $$;

create or replace function public.rod_city_top() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from (
    select t.citizen_num as num, c.alias, t.name, t.dept, t.pop, t.happy from rod_cities t join citizens c on c.num = t.citizen_num
     where not t.hidden and t.pop > 0 order by t.pop desc, t.happy desc limit 20) x
$$;

create or replace function public.rod_city_visit(p_num bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('name', t.name, 'dept', t.dept, 'alias', c.alias, 'data', t.data)
    from rod_cities t join citizens c on c.num = t.citizen_num where t.citizen_num = p_num and not t.hidden
$$;

-- ---------- Permisos ----------
do $$
declare f text;
begin
  foreach f in array array['_rod_token_num(text)','_pod_wallet(text,boolean)','_rod_new_session(bigint,text)','_rod_wallet_rekey()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['rod_set_password(text,text,text)','rod_login(text,text)','rod_account_status(text)','rod_logout(text)',
    'rod_account_unlink(text,text)','rod_photo_save(text,text)','rod_photo(bigint)','rod_admin_photos(text)','rod_admin_photo_review(text,bigint,boolean)',
    'rod_admin_city_hide(text,bigint,boolean)','rod_city_save(text,text,text,int,int,int,jsonb)','rod_city_load(text)','rod_city_top()','rod_city_visit(bigint)'] loop
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
  foreach f in array array['rod_account_login()','rod_account_link(text,text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
select 'LISTO: cuentas, foto y ciudades activadas' as resultado;

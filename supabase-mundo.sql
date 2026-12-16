-- R.O.D. · Orientales en el mundo (país de residencia)
-- Ejecutar una vez en Supabase → SQL Editor (después de supabase-setup.sql y supabase-pod.sql).
-- No borra ni cambia datos: agrega la columna "country" (vacía = vive en Uruguay).

alter table public.citizens add column if not exists country text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'citizens_country_iso') then
    alter table public.citizens add constraint citizens_country_iso check (country is null or country ~ '^[A-Z]{2}$');
  end if;
end $$;

grant insert (alias, dept, party, country) on public.citizens to anon, authenticated;

-- Registro desde cualquier país: igual que rod_register, más el país de residencia (código ISO de 2 letras).
create or replace function public.rod_register_mundo(p_alias text, p_dept text, p_party text, p_country text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c citizens; w jsonb; cc text := nullif(upper(trim(coalesce(p_country, ''))), '');
begin
  if cc = 'UY' then cc := null; end if;
  begin
    insert into citizens (alias, dept, party, country) values (upper(trim(p_alias)), p_dept, p_party, cc) returning * into c;
  exception when unique_violation then
    raise exception 'apodo_repetido';
  end;
  w := _pod_open_wallet(c.num);
  return jsonb_build_object('num', c.num, 'alias', c.alias, 'dept', c.dept, 'party', c.party, 'country', c.country,
                            'token', w->>'token', 'balance', (w->>'balance')::int);
end $$;

grant execute on function public.rod_register_mundo(text, text, text, text) to anon, authenticated;

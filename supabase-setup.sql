-- R.O.D. · Padrón público compartido (Supabase)
-- Ejecutar una vez en Supabase → SQL Editor.

create table if not exists public.citizens (
  num        bigint generated always as identity primary key,
  alias      text not null unique check (alias ~ '^[A-Z0-9_]{3,22}$'),
  dept       text not null check (dept in (
               'Artigas','Canelones','Cerro Largo','Colonia','Durazno','Flores','Florida',
               'Lavalleja','Maldonado','Montevideo','Paysandú','Río Negro','Rivera','Rocha',
               'Salto','San José','Soriano','Tacuarembó','Treinta y Tres')),
  party      text not null check (char_length(party) between 1 and 80),
  created_at timestamptz not null default now()
);

alter table public.citizens enable row level security;

-- Cualquiera puede ver el padrón y registrarse; nadie puede editar ni borrar.
drop policy if exists "padron_lectura_publica" on public.citizens;
create policy "padron_lectura_publica" on public.citizens
  for select to anon, authenticated using (true);

drop policy if exists "padron_registro_publico" on public.citizens;
create policy "padron_registro_publico" on public.citizens
  for insert to anon, authenticated with check (true);

revoke all on public.citizens from anon, authenticated;
grant select on public.citizens to anon, authenticated;
grant insert (alias, dept, party) on public.citizens to anon, authenticated;

-- Actualización en vivo para todos los visitantes
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'citizens'
  ) then
    alter publication supabase_realtime add table public.citizens;
  end if;
end $$;

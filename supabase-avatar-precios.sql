-- =====================================================================
-- R.O.D. · Propuesta de precios del catálogo de vestimenta (OPCIONAL)
--
-- Solo cambia la columna rod_items.cost. NO toca saldos, movimientos,
-- inventarios ni prendas ya compradas. Guarda antes una copia de los precios.
--
-- Economía actual: bienvenida 100 POD · video 10 POD (máx. 10 por día)
-- · comentario 5 · desafío 20. Escala propuesta:
--   Común 60–150 · Raro 180–350 · Épico 450–800 · Legendario 1.200–2.000
-- =====================================================================

create table if not exists public.rod_items_precios_backup as
  select id, code, cost, now() as saved_at from public.rod_items;
alter table public.rod_items_precios_backup enable row level security;
revoke all on public.rod_items_precios_backup from anon, authenticated;

update public.rod_items set cost = case rarity
    when 'comun'      then least(150,  greatest(60,   round(cost * 0.30 / 10) * 10))
    when 'raro'       then least(350,  greatest(180,  round(cost * 0.33 / 10) * 10))
    when 'epico'      then least(800,  greatest(450,  round(cost * 0.40 / 10) * 10))
    when 'legendario' then least(2000, greatest(1200, round(cost * 0.45 / 10) * 10))
    else cost end
where not exclusive;

select code, rarity, cost from public.rod_items order by rarity, cost;

-- Para volver a los precios anteriores:
--   update public.rod_items i set cost = b.cost from public.rod_items_precios_backup b where b.id = i.id;

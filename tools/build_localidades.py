"""Genera localidades-data.js y supabase-cabildo-localidades.sql.

Fuente: Wikidata (CC0), consulta de asentamientos de Uruguay con coordenadas,
población y departamento (loc.csv). Montevideo se reemplaza por sus 8 municipios.

Uso:  python -I tools/build_localidades.py loc.csv localidades-data.js localidades.sql
(el SQL generado va al final de supabase-cabildo.sql)
"""
import csv
import json
import sys

DEPTS = ['Artigas', 'Canelones', 'Cerro Largo', 'Colonia', 'Durazno', 'Flores', 'Florida', 'Lavalleja', 'Maldonado',
         'Montevideo', 'Paysandú', 'Río Negro', 'Rivera', 'Rocha', 'Salto', 'San José', 'Soriano', 'Tacuarembó', 'Treinta y Tres']

# Montevideo: sus 8 municipios (centro aproximado de cada uno)
MVD = [
    ('MVD-A', 'Montevideo · Municipio A (Cerro, Paso de la Arena)', -34.865, -56.270),
    ('MVD-B', 'Montevideo · Municipio B (Centro, Ciudad Vieja, Cordón)', -34.905, -56.190),
    ('MVD-C', 'Montevideo · Municipio C (Prado, Aguada, Reducto)', -34.875, -56.200),
    ('MVD-CH', 'Montevideo · Municipio CH (Pocitos, Punta Carretas, Buceo)', -34.903, -56.150),
    ('MVD-D', 'Montevideo · Municipio D (Casavalle, Piedras Blancas)', -34.835, -56.165),
    ('MVD-E', 'Montevideo · Municipio E (Malvín, Carrasco, Unión)', -34.880, -56.090),
    ('MVD-F', 'Montevideo · Municipio F (Maroñas, Punta de Rieles)', -34.845, -56.110),
    ('MVD-G', 'Montevideo · Municipio G (Colón, Peñarol, Lezica)', -34.810, -56.220),
]


def num(s):
    try:
        return float(s)
    except ValueError:
        return 0.0


def main(src, out_js, out_sql):
    best = {}
    for row in csv.DictReader(open(src, encoding='utf8')):
        q = row['item'].rsplit('/', 1)[1]
        dept = row['deptLabel'].replace('Departamento de ', '').strip()
        if dept not in DEPTS or dept == 'Montevideo':
            continue
        name = row['itemLabel'].strip()
        if not name or name.startswith('Q') and name[1:].isdigit():
            continue
        lon, lat = [float(v) for v in row['coord'].replace('Point(', '').replace(')', '').split()]
        p = num(row['pop'])
        if q not in best or p > best[q]['pop']:
            best[q] = dict(id=q, name=name, dept=dept, lat=round(lat, 4), lon=round(lon, 4), pop=int(p))
    locs = sorted(best.values(), key=lambda x: (-x['pop'], x['name']))
    locs = [dict(id=i, name=n, dept='Montevideo', lat=la, lon=lo, pop=0) for i, n, la, lo in MVD] + locs
    # ningún nombre repetido dentro del mismo departamento
    seen = set(); out = []
    for l in locs:
        k = (l['name'].lower(), l['dept'])
        if k in seen:
            continue
        seen.add(k); out.append(l)
    with open(out_js, 'w', encoding='utf8') as f:
        f.write('// Localidades de Uruguay (Wikidata, CC0) + los 8 municipios de Montevideo. Generado por tools/build_localidades.py\n')
        f.write('// [id, nombre, departamento, lat, lon, población]\n')
        f.write('window.ROD_LOCS = ' + json.dumps([[l['id'], l['name'], l['dept'], l['lat'], l['lon'], l['pop']] for l in out], ensure_ascii=False, separators=(',', ':')) + ';\n')
    esc = lambda s: s.replace("'", "''")
    with open(out_sql, 'w', encoding='utf8') as f:
        f.write('-- Localidades para el Cabildo (generado por tools/build_localidades.py). Se puede volver a ejecutar.\n')
        f.write('insert into public.rod_localidades (id, name, dept, pop) values\n')
        f.write(',\n'.join(f"('{l['id']}','{esc(l['name'])}','{esc(l['dept'])}',{l['pop']})" for l in out))
        f.write('\non conflict (id) do update set name = excluded.name, dept = excluded.dept, pop = excluded.pop;\n')
    print(len(out), 'localidades')


if __name__ == '__main__':
    main(*sys.argv[1:4])

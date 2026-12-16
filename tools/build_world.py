"""Genera world-data.js (mapa mundial ROD) a partir de Natural Earth (dominio público).
Uso: python -I tools/build_world.py ne_110m.geojson ne_50m.geojson world-data.js
Proyección Natural Earth I; rutas SVG ya proyectadas para no cargar librerías en la página."""
import json
import math
import sys

src110, src50, out = sys.argv[1:4]
SKIP = {"ATA"}  # Antártida


def iso_of(p):
    for k in ("ISO_A2", "ISO_A2_EH"):
        v = p.get(k)
        if v and v != "-99":
            return v
    return None


def proj(lon, lat):
    lam, phi = math.radians(lon), math.radians(lat)
    p2 = phi * phi
    p4 = p2 * p2
    x = lam * (0.8707 - 0.131979 * p2 + p4 * (-0.013791 + p4 * (0.003971 * p2 - 0.001529 * p4)))
    y = phi * (1.007226 + p2 * (0.015085 + p4 * (-0.044475 + 0.028874 * p2 - 0.005916 * p4)))
    return x, y


S = 1000 / (2 * proj(180, 0)[0])
TOP = proj(0, 84)[1]
BOTTOM = proj(0, -57)[1]


def xy(lon, lat):
    x, y = proj(lon, lat)
    return round(500 + x * S, 1), round((TOP - y) * S, 1)


def ring_path(ring):
    pts = [xy(lon, lat) for lon, lat in ring]
    out_pts = []
    for p in pts:
        if not out_pts or p != out_pts[-1]:
            out_pts.append(p)
    if len(out_pts) < 3:
        return ""
    return "M" + "L".join(f"{x:g},{y:g}" for x, y in out_pts) + "Z"


def geom_path(g):
    polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
    return "".join(ring_path(r) for poly in polys for r in poly)


paths = {}
for f in json.load(open(src110, encoding="utf-8"))["features"]:
    p = f["properties"]
    if p.get("ADM0_A3") in SKIP:
        continue
    iso = iso_of(p)
    if iso:
        paths[iso] = paths.get(iso, "") + geom_path(f["geometry"])

countries = {}
for f in json.load(open(src50, encoding="utf-8"))["features"]:
    p = f["properties"]
    if p.get("ADM0_A3") in SKIP:
        continue
    iso = iso_of(p)
    if not iso or iso in countries:
        continue
    lx, ly = xy(p["LABEL_X"], p["LABEL_Y"])
    countries[iso] = {"iso": iso, "name": p.get("NAME_ES") or p["NAME"], "x": lx, "y": ly, "d": paths.get(iso, "")}

for iso, d in paths.items():  # por si alguno sólo está en 110m
    countries.setdefault(iso, {"iso": iso, "name": iso, "x": 0, "y": 0, "d": d})

data = {
    "w": 1000,
    "h": round((TOP - BOTTOM) * S),
    "countries": sorted(countries.values(), key=lambda c: c["name"]),
}
with open(out, "w", encoding="utf-8") as fh:
    fh.write("// Mapa mundial ROD · Natural Earth (dominio público), proyección Natural Earth I.\n")
    fh.write("// Generado con tools/build_world.py — no editar a mano.\n")
    fh.write("window.WORLD_MAP = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n")
print(len(countries), "países,", sum(1 for c in countries.values() if c["d"]), "con forma")

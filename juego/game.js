// =====================================================================
// ROD GAME · demo 0.1
// Mundo abierto 3D low-poly de la República Oriental Digital.
// - Mapa: los 19 departamentos reales (map-data.js) en escala comprimida
//   (~1 km de juego ≈ 280 km reales), con sus capitales, rutas y carteles.
// - Personaje: el avatar ROD (rod3d.js + avatar/rod-avatar.glb) con la
//   ropa gratuita que el ciudadano eligió en "Mi personaje".
// - Vehículos: auto, moto y ómnibus.
// - Misiones y monedas del juego guardadas en este navegador (sin valor real;
//   la conexión con POD tiene que hacerse desde el servidor, etapa siguiente).
// =====================================================================
import * as THREE from 'three';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import '../rod3d.js?v=game1';

const Rod3D = window.Rod3D;
const $ = id => document.getElementById(id);
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const angLerp = (a, b, t) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return a + d * t; };
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
if (isTouch) document.body.classList.add('touch');

// ---------- semilla determinística (el mundo es igual para todos) ----------
let seed = 20261216;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const rr = (a, b) => a + (b - a) * rnd();

// ---------- progreso ----------
const SAVE_KEY = 'rodgame_v1';
const save = Object.assign({ coins: 0, done: {}, visited: {}, depts: {}, mates: {}, km: 0, name: '', pos: null }, (() => { try { return JSON.parse(localStorage.getItem(SAVE_KEY) || '{}'); } catch (e) { return {}; } })());
let dirty = false;
function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { } dirty = false; }

// ---------- calidad ----------
let quality = (() => { try { return localStorage.getItem('rodgame_quality') || Rod3D.quality(); } catch (e) { return 'alta'; } })();

// =====================================================================
// Geografía
// =====================================================================
const S = 2.0, CX = 451, CY = 500;                 // 1 unidad SVG = 2 m de juego
const toW = (sx, sy) => [(sx - CX) * S, (sy - CY) * S];
// capitales (lat, lon reales) → se ubican con la caja de Uruguay y se validan contra el departamento
const BBOX = { lonW: -58.44, lonE: -53.18, latN: -30.08, latS: -34.97, w: 903.2, h: 1000.6 };
const CAPS = {
    'Artigas': ['Artigas', -30.40, -56.47, 'Ciudad de frontera'],
    'Canelones': ['Canelones', -34.52, -56.28, 'Costa, ciudades y chacras'],
    'Cerro Largo': ['Melo', -32.37, -54.18, 'Paisaje rural'],
    'Colonia': ['Colonia del Sacramento', -34.47, -57.84, 'Costa y faro'],
    'Durazno': ['Durazno', -33.38, -56.52, 'A orillas del río Yí'],
    'Flores': ['Trinidad', -33.52, -56.90, 'Pradera'],
    'Florida': ['Florida', -34.10, -56.21, 'Campo'],
    'Lavalleja': ['Minas', -34.37, -55.24, 'Sierras'],
    'Maldonado': ['Punta del Este', -34.93, -54.95, 'Playas y edificios'],
    'Montevideo': ['Montevideo', -34.88, -56.18, 'Rambla, puerto y estadio'],
    'Paysandú': ['Paysandú', -32.32, -58.07, 'Costanera'],
    'Río Negro': ['Fray Bentos', -33.13, -58.29, 'La chimenea junto al río'],
    'Rivera': ['Rivera', -30.90, -55.55, 'Frontera'],
    'Rocha': ['Rocha', -34.48, -54.33, 'Lagunas y balnearios'],
    'Salto': ['Salto', -31.38, -57.95, 'Termas'],
    'San José': ['San José de Mayo', -34.34, -56.71, 'Campo'],
    'Soriano': ['Mercedes', -33.25, -58.02, 'Sobre el río Negro'],
    'Tacuarembó': ['Tacuarembó', -31.71, -55.98, 'Tierra gaucha'],
    'Treinta y Tres': ['Treinta y Tres', -33.23, -54.38, 'Paisaje del este']
};
const latLonToW = (lat, lon) => toW((lon - BBOX.lonW) / (BBOX.lonE - BBOX.lonW) * BBOX.w, (lat - BBOX.latN) / (BBOX.latS - BBOX.latN) * BBOX.h);

function pip(x, z, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const xi = poly[i][0], zi = poly[i][1], xj = poly[j][0], zj = poly[j][1];
        if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) inside = !inside;
    }
    return inside;
}

const svgLoader = new SVGLoader();
const DEPTS = UY_MAP.paths.map((p, i) => {
    const data = svgLoader.parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${p.d}"/></svg>`);
    const shapes = [], polys = [];
    data.paths.forEach(sp => SVGLoader.createShapes(sp).forEach(sh => {
        const pts = sh.extractPoints(3);
        const ring = pts.shape.map(v => toW(v.x, v.y));
        const shape = new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z)));
        pts.holes.forEach(h => shape.holes.push(new THREE.Path(h.map(v => { const [x, z] = toW(v.x, v.y); return new THREE.Vector2(x, -z); }))));
        shapes.push(shape); polys.push(ring);
    }));
    let minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9;
    polys.forEach(r => r.forEach(([x, z]) => { minx = Math.min(minx, x); maxx = Math.max(maxx, x); minz = Math.min(minz, z); maxz = Math.max(maxz, z); }));
    return { i, name: p.dept, shapes, polys, box: [minx, maxx, minz, maxz] };
});
function deptAt(x, z, hint) {
    const test = d => x >= d.box[0] && x <= d.box[1] && z >= d.box[2] && z <= d.box[3] && d.polys.some(r => pip(x, z, r));
    if (hint && test(hint)) return hint;
    for (const d of DEPTS) if (test(d)) return d;
    return null;
}
// los dibujos de los departamentos dejan rendijas finitas entre sí: se toleran 5 m
const onLand = (x, z) => !!deptAt(x, z, lastDept) || [[5, 0], [-5, 0], [0, 5], [0, -5]].filter(([a, b]) => deptAt(x + a, z + b, lastDept)).length >= 2;
let lastDept = null;

// ciudad de cada departamento
function centroid(d) {
    let best = null, area = 0;
    d.polys.forEach(r => { let a = 0, cx = 0, cz = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const f = r[j][0] * r[i][1] - r[i][0] * r[j][1]; a += f; cx += (r[j][0] + r[i][0]) * f; cz += (r[j][1] + r[i][1]) * f; } if (Math.abs(a) > area) { area = Math.abs(a); best = [cx / (3 * a), cz / (3 * a)]; } });
    return best;
}
const CITIES = DEPTS.map(d => {
    const c = CAPS[d.name] || [d.name, 0, 0, ''];
    let [x, z] = latLonToW(c[1], c[2]);
    // si la coordenada cae fuera (bordes del dibujo o en el agua), se acerca al centro del departamento
    const [gx, gz] = centroid(d);
    for (let k = 0; k < 12 && !(deptAt(x, z) === d && deptAt(x + 25, z) === d && deptAt(x - 25, z) === d && deptAt(x, z + 25) === d && deptAt(x, z - 25) === d); k++) { x = lerp(x, gx, 0.25); z = lerp(z, gz, 0.25); }
    return { dept: d.name, name: c[0], tag: c[3], x, z, big: d.name === 'Montevideo' ? 2.2 : (['Maldonado', 'Salto', 'Paysandú', 'Canelones', 'Rivera'].includes(d.name) ? 1.35 : 1) };
});
const cityOf = name => CITIES.find(c => c.dept === name);
const MVD = cityOf('Montevideo');

// =====================================================================
// Render
// =====================================================================
const renderer = new THREE.WebGLRenderer({ antialias: quality === 'alta', powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(quality === 'alta' ? 1.75 : 1, devicePixelRatio || 1));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = quality === 'alta';
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
$('game').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const SKY = new THREE.Color('#9ED8FF');
scene.background = SKY;
scene.fog = new THREE.Fog(SKY, 140, quality === 'alta' ? 720 : 460);
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.3, 1600);
scene.add(new THREE.HemisphereLight(0xdff3ff, 0x5c7a3a, 1.05));
const sun = new THREE.DirectionalLight(0xfff2d6, 2.0);
sun.position.set(120, 200, 80);
scene.add(sun, sun.target);
if (renderer.shadowMap.enabled) {
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.4;
    Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 10, far: 500 });
}
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

function canvasTex(w, h, draw, rep) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
    return t;
}
const sunFlagTex = canvasTex(256, 160, (x, w, h) => {
    for (let i = 0; i < 9; i++) { x.fillStyle = i % 2 ? '#FFFFFF' : '#0F2342'; x.fillRect(0, i * h / 9, w, h / 9 + 1); }
    x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, w * 0.38, h * 5 / 9);
    x.translate(w * 0.19, h * 2.5 / 9); x.fillStyle = '#D4AF37';
    for (let i = 0; i < 16; i++) { x.rotate(Math.PI / 8); x.beginPath(); x.moveTo(-5, -15); x.lineTo(0, -34); x.lineTo(5, -15); x.fill(); }
    x.beginPath(); x.arc(0, 0, 15, 0, 7); x.fill();
});
function labelTex(title, sub, opt = {}) {
    return canvasTex(1024, 256, (x, w, h) => {
        x.fillStyle = opt.bg || '#0F2342'; x.fillRect(0, 0, w, h);
        x.strokeStyle = opt.border || '#D4AF37'; x.lineWidth = 14; x.strokeRect(7, 7, w - 14, h - 14);
        x.fillStyle = opt.fg || '#FFFFFF'; x.textAlign = 'center'; x.textBaseline = 'middle';
        let size = 118; x.font = `900 ${size}px system-ui, Segoe UI, sans-serif`;
        while (x.measureText(title).width > w - 80 && size > 40) { size -= 4; x.font = `900 ${size}px system-ui, Segoe UI, sans-serif`; }
        x.fillText(title, w / 2, sub ? h * 0.42 : h / 2);
        if (sub) { x.fillStyle = opt.sub || '#F3C64F'; x.font = `700 44px system-ui, Segoe UI, sans-serif`; x.fillText(sub, w / 2, h * 0.8); }
    });
}

// ---------- colisiones (rejilla) ----------
const CELL = 40, grid = new Map();
const gkey = (i, j) => i * 100003 + j;
function addCollider(c) {   // {type:'box', x0,x1,z0,z1,h} | {type:'circle', x,z,r,h}
    const [x0, x1, z0, z1] = c.type === 'box' ? [c.x0, c.x1, c.z0, c.z1] : [c.x - c.r, c.x + c.r, c.z - c.r, c.z + c.r];
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
        for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
            const k = gkey(i, j); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(c);
        }
}
// empuja un círculo (x,z,r) fuera de los obstáculos; devuelve [x,z,chocó]
function collide(x, z, r, y = 0) {
    let hit = false;
    const near = new Set();
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++)
        for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) (grid.get(gkey(i, j)) || []).forEach(c => near.add(c));
    near.forEach(c => {
        if (y > (c.h || 99) - 0.1) return;      // por encima (saltando sobre algo bajo)
        if (c.type === 'box') {
            const px = clamp(x, c.x0, c.x1), pz = clamp(z, c.z0, c.z1);
            let dx = x - px, dz = z - pz, d2 = dx * dx + dz * dz;
            if (d2 < r * r) {
                hit = true;
                if (d2 < 1e-6) {   // centro adentro: salir por el lado más cercano
                    const o = [[x - c.x0, -1, 0], [c.x1 - x, 1, 0], [z - c.z0, 0, -1], [c.z1 - z, 0, 1]].sort((a, b) => a[0] - b[0])[0];
                    x += o[1] * (o[0] + r); z += o[2] * (o[0] + r);
                } else { const d = Math.sqrt(d2); x = px + dx / d * r; z = pz + dz / d * r; }
            }
        } else {
            const dx = x - c.x, dz = z - c.z, d2 = dx * dx + dz * dz, rr2 = r + c.r;
            if (d2 < rr2 * rr2) { hit = true; const d = Math.sqrt(d2) || 1; x = c.x + dx / d * rr2; z = c.z + dz / d * rr2; }
        }
    });
    return [x, z, hit];
}
// zonas sin árboles ni vacas (ciudades y rutas)
const keepClear = [];
const clearAt = (x, z) => keepClear.some(k => k.seg ? distSeg(x, z, k) < k.r : (x - k.x) ** 2 + (z - k.z) ** 2 < k.r * k.r);
function distSeg(x, z, s) {
    const vx = s.bx - s.ax, vz = s.bz - s.az, l2 = vx * vx + vz * vz;
    const t = clamp(((x - s.ax) * vx + (z - s.az) * vz) / l2, 0, 1);
    return Math.hypot(x - (s.ax + vx * t), z - (s.az + vz * t));
}

// =====================================================================
// Mundo
// =====================================================================
const world = new THREE.Group(); scene.add(world);
// agua
const water = new THREE.Mesh(new THREE.PlaneGeometry(8000, 8000), new THREE.MeshLambertMaterial({ color: '#3F9AD8' }));
water.rotation.x = -Math.PI / 2; water.position.y = -0.9; world.add(water);
// silueta del país debajo (tapa las rendijas entre departamentos)
svgLoader.parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${UY_MAP.outline}"/></svg>`).paths.forEach(sp => SVGLoader.createShapes(sp).forEach(sh => {
    const pts = sh.extractPoints(3);
    const shape = new THREE.Shape(pts.shape.map(v => { const [x, z] = toW(v.x, v.y); return new THREE.Vector2(x, -z); }));
    const g = new THREE.ExtrudeGeometry(shape, { depth: 1.4, bevelEnabled: false, curveSegments: 1 });
    g.rotateX(-Math.PI / 2); g.translate(0, -1.45, 0);
    const m = new THREE.Mesh(g, [new THREE.MeshLambertMaterial({ color: '#7DBE5A' }), new THREE.MeshLambertMaterial({ color: '#E6D29A' })]); m.receiveShadow = true; world.add(m);
}));
// departamentos (tierra con borde de arena)
const GREENS = ['#7DBE5A', '#8DC763', '#74B553', '#98CD69', '#82BF5C', '#6FAE4F', '#90C866', '#7BBA58', '#A2D06E', '#86C25F'];
const sandMat = new THREE.MeshLambertMaterial({ color: '#E6D29A' });
DEPTS.forEach((d, i) => {
    const mat = new THREE.MeshLambertMaterial({ color: GREENS[i % GREENS.length] });
    d.shapes.forEach(sh => {
        const g = new THREE.ExtrudeGeometry(sh, { depth: 1.4, bevelEnabled: false, curveSegments: 1 });
        g.rotateX(-Math.PI / 2); g.translate(0, -1.4, 0);
        const m = new THREE.Mesh(g, [mat, sandMat]); m.receiveShadow = true; world.add(m);
    });
    // límites departamentales
    d.polys.forEach(r => {
        const pts = r.map(([x, z]) => new THREE.Vector3(x, 0.08, z)); pts.push(pts[0]);
        world.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.45 })));
    });
});

// ---------- rutas ----------
const roadTex = canvasTex(64, 256, (x, w, h) => {
    x.fillStyle = '#4A4F57'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#E8E8E8'; x.fillRect(3, 0, 3, h); x.fillRect(w - 6, 0, 3, h);
    x.fillStyle = '#F3C64F'; x.fillRect(w / 2 - 2, 20, 4, 100);
}, true);
const roadMat = new THREE.MeshLambertMaterial({ map: roadTex, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
const ROADS = [];
(function buildRoads() {
    const n = CITIES.length, edges = new Set();
    const d = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
    // árbol mínimo + los 2 vecinos más cercanos → red con algunos circuitos
    const inT = new Set([0]);
    while (inT.size < n) { let best = null; inT.forEach(i => CITIES.forEach((c, j) => { if (!inT.has(j)) { const v = d(CITIES[i], c); if (!best || v < best[0]) best = [v, i, j]; } })); edges.add([best[1], best[2]].sort((a, b) => a - b).join('-')); inT.add(best[2]); }
    CITIES.forEach((c, i) => CITIES.map((o, j) => [d(c, o), j]).filter(e => e[1] !== i).sort((a, b) => a[0] - b[0]).slice(0, 2).forEach(([, j]) => edges.add([i, j].sort((a, b) => a - b).join('-'))));
    edges.forEach(e => {
        const [a, b] = e.split('-').map(Number).map(k => CITIES[k]);
        const len = d(a, b);
        for (let t = 0.05; t < 0.96; t += 0.03) if (!onLand(lerp(a.x, b.x, t), lerp(a.z, b.z, t))) return;   // no cruzar el agua
        const w = 9;
        const g = new THREE.PlaneGeometry(w, len); g.rotateX(-Math.PI / 2);
        const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setY(k, uv.getY(k) * len / 28);
        const m = new THREE.Mesh(g, roadMat);
        m.position.set((a.x + b.x) / 2, 0.04, (a.z + b.z) / 2); m.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
        m.receiveShadow = true; world.add(m);
        const seg = { ax: a.x, az: a.z, bx: b.x, bz: b.z, r: 9, seg: true, a, b, len };
        ROADS.push(seg); keepClear.push(seg);
    });
})();

// ---------- ciudades ----------
const winTex = canvasTex(64, 128, (x, w, h) => {
    x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, w, h);
    x.fillStyle = 'rgba(30,50,80,.55)';
    for (let r = 0; r < 4; r++) for (let c = 0; c < 2; c++) x.fillRect(8 + c * 30, 10 + r * 30, 18, 20);
});
const BCOLORS = ['#F4E3C1', '#EBC9A8', '#F2F0EA', '#D9E7F2', '#F6D6D2', '#E7E1F5', '#F7EEC8', '#CFE6D4', '#E9D3B4', '#DCDCDC'];
const buildings = [];   // {x,z,w,d,h,color}
const props = new THREE.Group(); world.add(props);
const flagPoles = [];
const LANDMARKS = [];   // {x,z,r,kind}

function addBuilding(x, z, w, dd, h, color) {
    buildings.push({ x, z, w, d: dd, h, color });
    addCollider({ type: 'box', x0: x - w / 2, x1: x + w / 2, z0: z - dd / 2, z1: z + dd / 2, h });
}
function sign(x, z, rotY, title, sub, scale = 1) {
    const g = new THREE.Group();
    const tex = labelTex(title, sub);
    const board = new THREE.Mesh(new THREE.PlaneGeometry(12 * scale, 3 * scale), new THREE.MeshBasicMaterial({ map: tex }));
    board.position.y = 4.2 * scale;
    const back = board.clone(); back.rotation.y = Math.PI;
    const postM = new THREE.MeshLambertMaterial({ color: '#C9CED6' });
    [-4.5, 4.5].forEach(px => { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 5.7 * scale, 6), postM); p.position.set(px * scale, 2.85 * scale, -0.05); p.castShadow = true; g.add(p); });
    g.add(board, back); g.position.set(x, 0, z); g.rotation.y = rotY; props.add(g);
    addCollider({ type: 'circle', x: x + Math.cos(rotY) * 4.5 * scale, z: z - Math.sin(rotY) * 4.5 * scale, r: 0.3, h: 6 });
    addCollider({ type: 'circle', x: x - Math.cos(rotY) * 4.5 * scale, z: z + Math.sin(rotY) * 4.5 * scale, r: 0.3, h: 6 });
}
function flagPole(x, z, h = 9) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, h, 8), new THREE.MeshLambertMaterial({ color: '#E5E5E5' }));
    pole.position.set(x, h / 2, z); pole.castShadow = true; props.add(pole);
    const fg = new THREE.PlaneGeometry(3.6, 2.25, 12, 1); fg.translate(1.8, 0, 0);
    const flag = new THREE.Mesh(fg, new THREE.MeshLambertMaterial({ map: sunFlagTex, side: THREE.DoubleSide }));
    flag.position.set(x + 0.1, h - 1.3, z); props.add(flag);
    flag.userData.base = fg.attributes.position.array.slice();
    flagPoles.push(flag);
    addCollider({ type: 'circle', x, z, r: 0.3, h });
}
function floatingLabel(c) {
    const tex = labelTex(c.name.toUpperCase(), c.dept === c.name ? 'Departamento' : `Departamento de ${c.dept}`, { bg: 'rgba(15,35,66,0.85)' });
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, fog: false, depthWrite: false, transparent: true }));
    sp.scale.set(44, 11, 1); sp.position.set(c.x, 40 + c.big * 8, c.z); sp.renderOrder = 2; props.add(sp);
    c.sprite = sp;
}

CITIES.forEach(c => {
    const R = 46 * c.big;        // radio urbano
    keepClear.push({ x: c.x, z: c.z, r: R + 14 });
    // plaza
    const plaza = new THREE.Mesh(new THREE.CylinderGeometry(13, 13, 0.18, 32), new THREE.MeshLambertMaterial({ color: '#D8CFC0' }));
    plaza.position.set(c.x, 0.06, c.z); plaza.receiveShadow = true; props.add(plaza);
    const grass = new THREE.Mesh(new THREE.CylinderGeometry(8, 8, 0.22, 32), new THREE.MeshLambertMaterial({ color: '#5FA347' }));
    grass.position.set(c.x, 0.08, c.z); grass.receiveShadow = true; props.add(grass);
    flagPole(c.x, c.z, 10);
    // pavimento urbano
    const pave = new THREE.Mesh(new THREE.CircleGeometry(R + 6, 40), new THREE.MeshLambertMaterial({ color: '#B9BDB5', polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    pave.rotation.x = -Math.PI / 2; pave.position.set(c.x, 0.02, c.z); pave.receiveShadow = true; props.add(pave);
    // manzanas
    const step = 17;
    for (let gx = -R; gx <= R; gx += step) for (let gz = -R; gz <= R; gz += step) {
        const dist = Math.hypot(gx, gz);
        if (dist < 21 || dist > R) continue;
        if (Math.abs(gx) < 6 || Math.abs(gz) < 6) continue;              // avenidas en cruz
        const x = c.x + gx, z = c.z + gz;
        if (deptAt(x, z) === null) continue;
        if (ROADS.some(s => distSeg(x, z, s) < 17)) continue;   // la ruta atraviesa la ciudad libre
        const w = rr(9, 13), dd = rr(9, 13);
        const tall = c.dept === 'Montevideo' ? rr(8, 34) * (1.25 - dist / R * 0.6) : c.dept === 'Maldonado' && gz > 0 ? rr(14, 30) : rr(4, 11) * (1.15 - dist / R * 0.4);
        addBuilding(x + rr(-1.5, 1.5), z + rr(-1.5, 1.5), w, dd, Math.max(4, tall), BCOLORS[Math.floor(rnd() * BCOLORS.length)]);
    }
    // cartel de bienvenida a la entrada (sobre la ruta más larga que llega)
    const road = ROADS.filter(s => s.a === c || s.b === c).sort((a, b) => b.len - a.len)[0];
    let ang = rnd() * TAU;
    if (road) { const o = road.a === c ? road.b : road.a; ang = Math.atan2(o.x - c.x, o.z - c.z); }
    const sx = c.x + Math.sin(ang) * (R + 12) + Math.cos(ang) * 9, sz = c.z + Math.cos(ang) * (R + 12) - Math.sin(ang) * 9;
    sign(sx, sz, ang, c.dept.toUpperCase(), c.dept === c.name ? 'Bienvenidos · R.O.D.' : `${c.name} · R.O.D.`);
    floatingLabel(c);
});

// ---------- lugares especiales ----------
function landmark(kind, c) {
    const off = (ax, az) => [c.x + ax, c.z + az];
    if (kind === 'faro') {   // Colonia
        const [x, z] = off(-20, 24);
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.2, 16, 10), new THREE.MeshLambertMaterial({ map: canvasTex(32, 128, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#C0392B' : '#FFFFFF'; g.fillRect(0, i * h / 8, w, h / 8); } }) }));
        tower.position.set(x, 8, z); tower.castShadow = true; props.add(tower);
        const top = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.5, 2.4, 10), new THREE.MeshLambertMaterial({ color: '#F3C64F', emissive: '#7a5a10' }));
        top.position.set(x, 17.2, z); props.add(top);
        addCollider({ type: 'circle', x, z, r: 2.3, h: 18 }); LANDMARKS.push({ x, z, r: 8, kind, name: 'el faro' });
    } else if (kind === 'termas') {   // Salto
        const [x, z] = off(30, -30);
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 0.6, 28), new THREE.MeshLambertMaterial({ color: '#E8DFCF' }));
        rim.position.set(x, 0.3, z); props.add(rim);
        const pool = new THREE.Mesh(new THREE.CylinderGeometry(7.8, 7.8, 0.62, 28), new THREE.MeshLambertMaterial({ color: '#58C7E8', emissive: '#0b4a5e' }));
        pool.position.set(x, 0.32, z); props.add(pool);
        const steam = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: 240 }, (_, k) => k % 3 === 1 ? rnd() * 4 : rr(-7, 7)), 3)), new THREE.PointsMaterial({ color: '#FFFFFF', size: 0.6, transparent: true, opacity: 0.45, depthWrite: false }));
        steam.position.set(x, 0.6, z); props.add(steam); steam.userData.steam = true;
        LANDMARKS.push({ x, z, r: 8, kind, name: 'las termas', steam });
    } else if (kind === 'sierras') {   // Lavalleja
        for (let k = 0; k < 16; k++) {
            const a = rnd() * TAU, d = rr(80, 190), x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d;
            if (deptAt(x, z)?.name !== 'Lavalleja' || clearAt(x, z)) continue;
            const r = rr(14, 30), h = rr(12, 30);
            const hill = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), new THREE.MeshLambertMaterial({ color: k % 2 ? '#6E8F55' : '#7F9C62', flatShading: true }));
            hill.position.set(x, h / 2 - 0.5, z); hill.rotation.y = rnd(); hill.castShadow = true; hill.receiveShadow = true; props.add(hill);
            addCollider({ type: 'circle', x, z, r: r * 0.85, h });
        }
        LANDMARKS.push({ x: c.x, z: c.z, r: 200, kind, name: 'las sierras' });
    } else if (kind === 'estadio') {   // Montevideo
        const [x, z] = off(-70, -40);
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(22, 25, 9, 32, 1, true), new THREE.MeshLambertMaterial({ color: '#E9E4D8', side: THREE.DoubleSide }));
        ring.scale.z = 0.72; ring.position.set(x, 4.5, z); ring.castShadow = true; props.add(ring);
        const field = new THREE.Mesh(new THREE.CircleGeometry(21, 32), new THREE.MeshLambertMaterial({ color: '#3F9A3F' }));
        field.scale.y = 0.72; field.rotation.x = -Math.PI / 2; field.position.set(x, 0.12, z); props.add(field);
        const tower = new THREE.Mesh(new THREE.BoxGeometry(3, 26, 3), new THREE.MeshLambertMaterial({ color: '#E9E4D8' }));
        tower.position.set(x, 13, z - 19); tower.castShadow = true; props.add(tower);
        for (let k = 0; k < 24; k++) { const a = k / 24 * TAU; addCollider({ type: 'circle', x: x + Math.sin(a) * 23.5, z: z + Math.cos(a) * 23.5 * 0.72, r: 3.2, h: 9 }); }
        LANDMARKS.push({ x, z, r: 26, kind, name: 'el estadio' });
    } else if (kind === 'chimenea') {   // Fray Bentos
        const [x, z] = off(22, 22);
        const ch = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2, 30, 10), new THREE.MeshLambertMaterial({ color: '#A0462F' }));
        ch.position.set(x, 15, z); ch.castShadow = true; props.add(ch);
        addBuilding(x + 8, z, 16, 10, 8, '#B5583D');
        addCollider({ type: 'circle', x, z, r: 2, h: 30 }); LANDMARKS.push({ x, z, r: 10, kind, name: 'la chimenea' });
    } else if (kind === 'playa') {   // Punta del Este / Rocha
        for (let k = 0; k < 18; k++) {
            const a = rnd() * TAU, d = rr(30, 70) * c.big, x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d;
            if (!onLand(x, z)) continue;
            palm(x, z);
        }
        LANDMARKS.push({ x: c.x, z: c.z, r: 90, kind, name: 'la costa' });
    }
}
function palm(x, z) {
    const h = rr(6, 9);
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.35, h, 6), new THREE.MeshLambertMaterial({ color: '#8A6A43' }));
    t.position.set(x, h / 2, z); t.rotation.z = rr(-0.12, 0.12); t.castShadow = true; props.add(t);
    const leaves = new THREE.Mesh(new THREE.ConeGeometry(3, 1.6, 6), new THREE.MeshLambertMaterial({ color: '#3E8E3E', flatShading: true }));
    leaves.position.set(x, h + 0.3, z); leaves.castShadow = true; props.add(leaves);
    addCollider({ type: 'circle', x, z, r: 0.45, h });
}
landmark('faro', cityOf('Colonia'));
landmark('termas', cityOf('Salto'));
landmark('sierras', cityOf('Lavalleja'));
landmark('estadio', MVD);
landmark('chimenea', cityOf('Río Negro'));
landmark('playa', cityOf('Maldonado'));
landmark('playa', cityOf('Rocha'));
landmark('playa', MVD);

// edificios instanciados
(function () {
    const g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, 0.5, 0);
    const mat = new THREE.MeshLambertMaterial({ map: winTex });
    const im = new THREE.InstancedMesh(g, mat, buildings.length);
    const m = new THREE.Matrix4(), col = new THREE.Color();
    buildings.forEach((b, i) => { m.makeScale(b.w, b.h, b.d); m.setPosition(b.x, 0, b.z); im.setMatrixAt(i, m); im.setColorAt(i, col.set(b.color)); });
    im.castShadow = true; im.receiveShadow = true; world.add(im);
    // techos
    const rg = new THREE.BoxGeometry(1, 1, 1); rg.translate(0, 0.5, 0);
    const roofs = new THREE.InstancedMesh(rg, new THREE.MeshLambertMaterial({ color: '#8C8F94' }), buildings.length);
    buildings.forEach((b, i) => { m.makeScale(b.w * 0.92, 0.5, b.d * 0.92); m.setPosition(b.x, b.h, b.z); roofs.setMatrixAt(i, m); });
    world.add(roofs);
})();

// ---------- naturaleza: árboles y vacas ----------
(function nature() {
    const trees = [], cows = [];
    let tries = 0;
    const target = quality === 'alta' ? 2600 : 1500;
    while (trees.length < target && tries++ < target * 8) {
        // montes: grupos de árboles
        const cx = rr(-900, 900), cz = rr(-1000, 1000);
        if (!onLand(cx, cz) || clearAt(cx, cz)) continue;
        const n = 3 + Math.floor(rnd() * 9);
        for (let k = 0; k < n; k++) {
            const x = cx + rr(-14, 14), z = cz + rr(-14, 14);
            if (onLand(x, z) && !clearAt(x, z)) trees.push([x, z, rr(0.8, 1.5), rnd() < 0.35]);
        }
        if (rnd() < 0.25) for (let k = 0; k < 4; k++) { const x = cx + rr(-40, 40), z = cz + rr(-40, 40); if (onLand(x, z) && !clearAt(x, z)) cows.push([x, z, rnd() * TAU]); }
    }
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color();
    const trunkG = new THREE.CylinderGeometry(0.25, 0.35, 2.4, 5); trunkG.translate(0, 1.2, 0);
    const crownG = new THREE.IcosahedronGeometry(2.1, 0); crownG.translate(0, 3.6, 0);
    const eucG = new THREE.ConeGeometry(1.5, 6.5, 6); eucG.translate(0, 5, 0);
    const trunks = new THREE.InstancedMesh(trunkG, new THREE.MeshLambertMaterial({ color: '#7B5A3A' }), trees.length);
    const round = trees.filter(t => !t[3]), tall = trees.filter(t => t[3]);
    const crowns = new THREE.InstancedMesh(crownG, new THREE.MeshLambertMaterial({ flatShading: true }), round.length);
    const eucs = new THREE.InstancedMesh(eucG, new THREE.MeshLambertMaterial({ flatShading: true }), tall.length);
    trees.forEach((t, i) => { s.setScalar(t[2]); p.set(t[0], 0, t[1]); m.compose(p, q.identity(), s); trunks.setMatrixAt(i, m); addCollider({ type: 'circle', x: t[0], z: t[1], r: 0.45 * t[2], h: 6 }); });
    round.forEach((t, i) => { s.setScalar(t[2]); p.set(t[0], 0, t[1]); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t[0]); m.compose(p, q, s); crowns.setMatrixAt(i, m); crowns.setColorAt(i, col.set(['#3F8F3A', '#4E9A40', '#2F7D35', '#5AA548'][i % 4])); });
    tall.forEach((t, i) => { s.set(t[2], t[2] * 1.2, t[2]); p.set(t[0], 0, t[1]); m.compose(p, q.identity(), s); eucs.setMatrixAt(i, m); eucs.setColorAt(i, col.set(['#5E8C5A', '#6B9A63', '#557F50'][i % 3])); });
    [trunks, crowns, eucs].forEach(im => { im.castShadow = true; im.receiveShadow = true; world.add(im); });
    // vacas
    const bodyG = new THREE.BoxGeometry(0.9, 0.8, 1.8); bodyG.translate(0, 1.0, 0);
    const headG = new THREE.BoxGeometry(0.55, 0.55, 0.6); headG.translate(0, 1.35, 1.1);
    const legG = new THREE.BoxGeometry(0.7, 0.6, 1.4); legG.translate(0, 0.3, 0);
    const bodies = new THREE.InstancedMesh(bodyG, new THREE.MeshLambertMaterial(), cows.length);
    const heads = new THREE.InstancedMesh(headG, new THREE.MeshLambertMaterial({ color: '#F0EDE6' }), cows.length);
    const legs = new THREE.InstancedMesh(legG, new THREE.MeshLambertMaterial({ color: '#3A2E28' }), cows.length);
    cows.forEach((c, i) => {
        p.set(c[0], 0, c[1]); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), c[2]); s.setScalar(1); m.compose(p, q, s);
        bodies.setMatrixAt(i, m); heads.setMatrixAt(i, m); legs.setMatrixAt(i, m);
        bodies.setColorAt(i, col.set(i % 3 ? '#5A3B2A' : '#EDE7DC'));
        addCollider({ type: 'circle', x: c[0], z: c[1], r: 1, h: 1.5 });
    });
    [bodies, heads, legs].forEach(im => { im.castShadow = true; world.add(im); });
})();

// ---------- mates dorados escondidos ----------
const MATES = [];
(function () {
    const mateG = new THREE.Group();
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.4, 0.9, 12), new THREE.MeshStandardMaterial({ color: '#E1B53B', metalness: 0.7, roughness: 0.3, emissive: '#5a4210' }));
    const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.9, 6), new THREE.MeshStandardMaterial({ color: '#D9D9D9', metalness: 0.9, roughness: 0.2 }));
    straw.position.set(0.18, 0.5, 0); straw.rotation.z = -0.3;
    mateG.add(cup, straw);
    let id = 0, tries = 0;
    while (MATES.length < 15 && tries++ < 4000) {
        const c = CITIES[id % CITIES.length];
        const a = rnd() * TAU, d = rr(70, 220), x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d;
        if (!onLand(x, z) || collide(x, z, 1.5)[2]) continue;
        const g = mateG.clone(); g.position.set(x, 1.2, z); g.scale.setScalar(1.3); props.add(g);
        const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 40, 10, 1, true), new THREE.MeshBasicMaterial({ color: '#F3C64F', transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }));
        glow.position.set(x, 20, z); props.add(glow);
        MATES.push({ id: 'm' + id, x, z, obj: g, glow, city: c.dept });
        id++;
    }
    MATES.forEach(m => { if (save.mates[m.id]) { m.obj.visible = false; m.glow.visible = false; } });
})();

// =====================================================================
// Vehículos
// =====================================================================
const VTYPES = {
    auto: { name: 'Auto', max: 36, acc: 14, rev: 8, steer: 1.9, r: 1.6, cam: 9, camH: 3.2, seatY: 1.0 },
    moto: { name: 'Moto', max: 42, acc: 18, rev: 4, steer: 2.4, r: 0.9, cam: 7, camH: 2.6, seatY: 1.0 },
    omnibus: { name: 'Ómnibus', max: 25, acc: 7, rev: 4, steer: 1.2, r: 2.6, cam: 16, camH: 6, seatY: 2.2 }
};
const vehicles = [];
function wheel(r, w) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 12), new THREE.MeshLambertMaterial({ color: '#222' })); m.rotation.z = Math.PI / 2; m.castShadow = true; return m; }
function buildVehicleMesh(type, color) {
    const g = new THREE.Group();
    const L = (c) => new THREE.MeshLambertMaterial({ color: c });
    const glass = new THREE.MeshLambertMaterial({ color: '#9CC9E6' });
    const wheels = [];
    if (type === 'auto') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(2, 0.8, 4.2), L(color)); body.position.y = 0.75;
        const cab = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.7, 2.1), glass); cab.position.set(0, 1.5, -0.2);
        const roof = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.12, 2.0), L(color)); roof.position.set(0, 1.9, -0.2);
        g.add(body, cab, roof);
        [[-1, 1.35], [1, 1.35], [-1, -1.35], [1, -1.35]].forEach(([wx, wz]) => { const w = wheel(0.42, 0.35); w.position.set(wx, 0.42, wz); g.add(w); wheels.push(w); });
        const lights = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.18, 0.05), new THREE.MeshBasicMaterial({ color: '#FFF6C8' })); lights.position.set(0, 0.85, 2.11); g.add(lights);
    } else if (type === 'moto') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.5, 1.6), L(color)); body.position.y = 0.8;
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.15, 0.7), L('#222')); seat.position.set(0, 1.1, -0.25);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.08), L('#C9CED6')); bar.position.set(0, 1.3, 0.65);
        g.add(body, seat, bar);
        [0.85, -0.85].forEach(wz => { const w = wheel(0.42, 0.18); w.position.set(0, 0.42, wz); g.add(w); wheels.push(w); });
    } else {
        const body = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.6, 10), L(color)); body.position.y = 1.75;
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.64, 0.9, 9.4), glass); stripe.position.set(0, 2.3, 0.1);
        const band = new THREE.Mesh(new THREE.BoxGeometry(2.66, 0.35, 10.02), L('#0F2342')); band.position.y = 1.2;
        const side = new THREE.Mesh(new THREE.PlaneGeometry(5, 1.1), new THREE.MeshBasicMaterial({ map: labelTex('ROD BUS', null, { bg: '#F3C64F', fg: '#0F2342', border: '#0F2342' }) }));
        side.position.set(1.34, 1.15, -1.6); side.rotation.y = Math.PI / 2; side.scale.set(1, 0.5, 1);
        const side2 = side.clone(); side2.position.x = -1.34; side2.rotation.y = -Math.PI / 2;
        g.add(body, stripe, band, side, side2);
        [[-1.25, 3.4], [1.25, 3.4], [-1.25, -3.2], [1.25, -3.2]].forEach(([wx, wz]) => { const w = wheel(0.55, 0.4); w.position.set(wx, 0.55, wz); g.add(w); wheels.push(w); });
    }
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
    return { g, wheels };
}
function makeVehicle(type, x, z, h, color) {
    const { g, wheels } = buildVehicleMesh(type, color);
    g.position.set(x, 0, z); g.rotation.y = h; world.add(g);
    const v = { type, t: VTYPES[type], obj: g, wheels, x, z, h, speed: 0, color };
    vehicles.push(v); return v;
}
const CAR_COLORS = ['#6CB4EE', '#E74C3C', '#F3C64F', '#2ECC71', '#FFFFFF', '#9B59B6', '#E67E22'];
CITIES.forEach((c, i) => {
    const road = ROADS.find(s => s.a === c || s.b === c);
    const ang = road ? Math.atan2((road.a === c ? road.b : road.a).x - c.x, (road.a === c ? road.b : road.a).z - c.z) : 0;
    const px = c.x + Math.sin(ang) * 18 + Math.cos(ang) * 4, pz = c.z + Math.cos(ang) * 18 - Math.sin(ang) * 4;
    makeVehicle('auto', px, pz, ang, CAR_COLORS[i % CAR_COLORS.length]);
    if (i % 3 === 0) makeVehicle('moto', px - Math.cos(ang) * 8, pz + Math.sin(ang) * 8, ang, '#C0392B');
});
(function () {   // ómnibus en Montevideo y Tacuarembó
    [MVD, cityOf('Tacuarembó')].forEach(c => {
        const road = ROADS.find(s => s.a === c || s.b === c);
        const ang = road ? Math.atan2((road.a === c ? road.b : road.a).x - c.x, (road.a === c ? road.b : road.a).z - c.z) : 0;
        makeVehicle('omnibus', c.x + Math.sin(ang) * 28 - Math.cos(ang) * 4, c.z + Math.cos(ang) * 28 + Math.sin(ang) * 4, ang, '#FFFFFF');
    });
})();

// =====================================================================
// Jugador
// =====================================================================
const FREE_ITEMS = [
    ['free:remera_azul', 'torso', 'remera', '#2F5D9E', '#1E3F6E'], ['free:remera_gris', 'torso', 'remera', '#8A8F98', '#5D626B'], ['free:remera_blanca', 'torso', 'remera', '#EDEDED', '#BDBDBD'],
    ['free:remera_roja', 'torso', 'remera', '#B83A3A', '#7E2424'], ['free:remera_verde', 'torso', 'remera', '#3E8E5A', '#2A6340'], ['free:remera_amarilla', 'torso', 'remera', '#E9B949', '#B88A22'],
    ['free:jean', 'piernas', 'pantalon', '#3B5B8C', '#2A4268'], ['free:pantalon_negro', 'piernas', 'pantalon', '#2A2A2E', '#1A1A1C'], ['free:short_gris', 'piernas', 'short', '#5D626B', '#3E4148'],
    ['free:zap_blancas', 'pies', 'zapatillas', '#F2F2F2', '#9E9E9E'], ['free:zap_negras', 'pies', 'zapatillas', '#2A2A2E', '#F2F2F2'], ['free:gorra', 'cabeza', 'gorra', '#6CB4EE', '#2E6DB4'],
    ['free:lentes_sol', 'ojos', 'lentes_sol', '#1C1C1C', '#1C1C1C'], ['free:bufanda_gris', 'cuello', 'bufanda', '#7C7F86', '#B0B3BA'], ['free:mate', 'accesorio', 'mate', '#7A4A21', '#C9CED6'],
    ['free:remera_dorada', 'torso', 'remera', '#D4AF37', '#AA8722'], ['free:campera_dorada', 'abrigo', 'campera', '#D4AF37', '#0A1628'], ['free:laureles', 'cabeza', 'laureles', '#F3C64F', '#AA8722'],
    ['free:bandera_rod', 'accesorio', 'bandera', '#0F2342', '#F3C64F'],
    ['game:camiseta_celeste', 'torso', 'remera', '#6CB4EE', '#FFFFFF']
].reduce((o, [code, slot, style, color, color2]) => (o[code] = { code, slot, style, color, color2 }, o), {});
Rod3D.setResolver(code => FREE_ITEMS[code] || null);

const player = { x: MVD.x, z: MVD.z + 22, y: 0, vy: 0, h: Math.PI, grounded: true, obj: new THREE.Group(), av: null, inVehicle: null, moving: false };
if (save.pos && onLand(save.pos[0], save.pos[1])) { player.x = save.pos[0]; player.z = save.pos[1]; }
world.add(player.obj);
const shadowDisc = new THREE.Mesh(new THREE.CircleGeometry(0.45, 20), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.25, depthWrite: false }));
shadowDisc.rotation.x = -Math.PI / 2; world.add(shadowDisc);
let nameSprite = null;
function nameTag(n, color = '#F3C64F') {
    const tex = canvasTex(512, 96, (x, w, h) => { x.fillStyle = 'rgba(10,22,40,.75)'; x.beginPath(); x.roundRect(4, 4, w - 8, h - 8, 40); x.fill(); x.fillStyle = color; x.font = '800 54px system-ui, Segoe UI, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(n, w / 2, h / 2 + 2); });
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    sp.scale.set(1.15, 0.22, 1); sp.position.y = 2.25; sp.renderOrder = 5;
    return sp;
}
function setName(n) {
    if (nameSprite) { player.obj.remove(nameSprite); nameSprite.material.map.dispose(); }
    nameSprite = nameTag(n); player.obj.add(nameSprite);
}
function fallbackAvatar() {   // si no carga el modelo 3D
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.8, 4, 10), new THREE.MeshLambertMaterial({ color: '#6CB4EE' })); body.position.y = 0.75;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 10), new THREE.MeshLambertMaterial({ color: '#D9A27E' })); head.position.y = 1.5;
    g.add(body, head); g.traverse(o => o.castShadow = true); return g;
}
function readChar() {
    try {
        const ch = JSON.parse(localStorage.getItem('rod_character_draft_v1') || 'null');
        if (ch && ch.equip) {   // solo prendas que el juego conoce; el resto vuelve a las básicas
            const eq = {}; Object.entries(ch.equip).forEach(([s, c]) => { if (FREE_ITEMS[c]) eq[s] = c; });
            return Object.assign({}, ch, { equip: Object.keys(eq).length ? eq : { torso: 'game:camiseta_celeste' }, anim: 'none', pose: 'parado' });
        }
        return ch ? Object.assign({}, ch, { anim: 'none', pose: 'parado' }) : { equip: { torso: 'game:camiseta_celeste' } };
    } catch (e) { return { equip: { torso: 'game:camiseta_celeste' } }; }
}

// =====================================================================
// Entrada
// =====================================================================
const keys = {};
const input = { mx: 0, mz: 0, run: false, jump: false, use: false };
let camYaw = Math.PI, camPitch = 0.32, camDist = 5.5, lastLook = -10, paused = true, started = false, mapOpen = false;
addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT') { if (e.key === 'Enter') $('playBtn').click(); return; }
    keys[e.code] = true;
    if (e.code === 'KeyE' && !e.repeat) input.use = true;
    if (e.code === 'Digit1' && !e.repeat && started && !paused) emote('wave');
    if (e.code === 'Digit2' && !e.repeat && started && !paused) emote('dance');
    if (e.code === 'Space') { input.jump = true; e.preventDefault(); }
    if (e.code === 'KeyM' && !e.repeat && started) toggleMap();
    if (e.code === 'Escape' && started) { if (mapOpen) toggleMap(false); else if (!paused) pause(true); }
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
const cv = renderer.domElement;
function lockPointer() { try { const p = cv.requestPointerLock?.(); if (p && p.catch) p.catch(() => { }); } catch (e) { } }
cv.addEventListener('click', () => { if (!isTouch && started && !paused && document.pointerLockElement !== cv) lockPointer(); });
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && started && !paused && !mapOpen && !isTouch) pause(true); });
addEventListener('mousemove', e => {
    if (paused || isTouch) return;
    if (document.pointerLockElement === cv || (e.buttons & 1)) { camYaw -= e.movementX * 0.0032; camPitch = clamp(camPitch + e.movementY * 0.0026, -0.15, 1.2); lastLook = performance.now(); }
});
addEventListener('wheel', e => { if (!paused) camDist = clamp(camDist + Math.sign(e.deltaY) * 0.8, 3, 24); }, { passive: true });

// táctil: joystick + mirar + botones
(function touch() {
    const stick = $('stick'), knob = $('knob');
    let stickId = null, lookId = null, sx = 0, sy = 0, lx = 0, ly = 0;
    const R = 50;
    stick.addEventListener('pointerdown', e => { stickId = e.pointerId; const r = stick.getBoundingClientRect(); sx = r.left + r.width / 2; sy = r.top + r.height / 2; stick.setPointerCapture(e.pointerId); move(e); });
    const move = e => { if (e.pointerId !== stickId) return; let dx = e.clientX - sx, dy = e.clientY - sy; const d = Math.hypot(dx, dy); if (d > R) { dx *= R / d; dy *= R / d; } knob.style.transform = `translate(${dx}px,${dy}px)`; input.mx = dx / R; input.mz = dy / R; };
    stick.addEventListener('pointermove', move);
    const end = e => { if (e.pointerId !== stickId) return; stickId = null; knob.style.transform = ''; input.mx = input.mz = 0; };
    stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
    const area = $('touch');
    area.addEventListener('pointerdown', e => { if (e.target !== area || lookId !== null) return; lookId = e.pointerId; lx = e.clientX; ly = e.clientY; area.setPointerCapture(e.pointerId); });
    area.addEventListener('pointermove', e => { if (e.pointerId !== lookId) return; camYaw -= (e.clientX - lx) * 0.006; camPitch = clamp(camPitch + (e.clientY - ly) * 0.005, -0.15, 1.2); lx = e.clientX; ly = e.clientY; lastLook = performance.now(); });
    const lend = e => { if (e.pointerId === lookId) lookId = null; };
    area.addEventListener('pointerup', lend); area.addEventListener('pointercancel', lend);
    const btn = (id, down, up) => { const b = $(id); b.addEventListener('pointerdown', e => { e.stopPropagation(); b.setPointerCapture(e.pointerId); down(b); }); if (up) { b.addEventListener('pointerup', () => up(b)); b.addEventListener('pointercancel', () => up(b)); } };
    btn('tJump', b => { input.jump = true; keys.Space = true; b.classList.add('on'); }, b => { keys.Space = false; b.classList.remove('on'); });
    btn('tRun', b => { input.run = !input.run; b.classList.toggle('on', input.run); });
    btn('tUse', () => { input.use = true; });
    btn('tWave', () => emote('wave'));
    btn('tDance', () => emote('dance'));
})();

// =====================================================================
// HUD
// =====================================================================
const MISSIONS = [
    { id: 'explorador', name: 'Explorador', desc: 'Visitá 3 ciudades', reward: 50, prog: () => [Object.keys(save.visited).length, 3] },
    { id: 'conductor', name: 'Conductor', desc: 'Manejá 3 km', reward: 60, prog: () => [Math.floor(save.km * 10) / 10, 3] },
    { id: 'turista', name: 'Turista', desc: 'Llegá a la costa de Punta del Este o Rocha', reward: 40, prog: () => [save.visited['Maldonado'] || save.visited['Rocha'] ? 1 : 0, 1] },
    { id: 'termas', name: 'Agua caliente', desc: 'Metete en las termas de Salto', reward: 40, prog: () => [save.done.termas_in ? 1 : 0, 1] },
    { id: 'descubridor', name: 'Descubridor', desc: 'Encontrá 5 mates dorados', reward: 80, prog: () => [Object.keys(save.mates).length, 5] },
    { id: 'coleccionista', name: 'Coleccionista', desc: 'Encontrá los 15 mates dorados', reward: 200, prog: () => [Object.keys(save.mates).length, 15] },
    { id: 'gran_viajero', name: 'Gran viajero', desc: 'Pisá los 19 departamentos', reward: 300, prog: () => [Object.keys(save.depts).length, 19] }
];
function renderMissions() {
    const done = MISSIONS.filter(m => save.done[m.id]).length;
    $('missionsC').textContent = `${done}/${MISSIONS.length} ▾`;
    $('missionList').innerHTML = MISSIONS.map(m => {
        const [a, b] = m.prog(), ok = save.done[m.id];
        return `<li class="${ok ? 'done' : ''}"><span>${ok ? '✅' : '⬜'}</span><span><b>${m.name}</b><br><span class="pr">${m.desc}${ok ? '' : ` · ${Math.min(a, b)}/${b}`}</span></span><span class="rw">+${m.reward}</span></li>`;
    }).join('');
    $('coinN').textContent = save.coins.toLocaleString('es-UY');
}
$('missionsH').addEventListener('click', () => $('missions').classList.toggle('closed'));
if (isTouch || innerWidth < 720) $('missions').classList.add('closed');
function checkMissions() {
    let changed = false;
    MISSIONS.forEach(m => {
        if (save.done[m.id]) return;
        const [a, b] = m.prog();
        if (a >= b) { save.done[m.id] = Date.now(); save.coins += m.reward; changed = true; toast(`🏆 Misión cumplida: ${m.name} · +${m.reward} monedas`, true); }
    });
    if (changed) { dirty = true; }
    renderMissions();
}
function toast(msg, gold) {
    const t = document.createElement('div'); t.className = 'panel toast' + (gold ? ' gold' : ''); t.textContent = msg;
    $('toasts').appendChild(t); setTimeout(() => { t.style.transition = 'opacity .4s'; t.style.opacity = 0; setTimeout(() => t.remove(), 400); }, 3200);
}
let bannerTimer = 0;
function banner(title, sub, top = 'Bienvenido a') {
    document.querySelector('#banner .t1').textContent = top;
    $('bannerT').textContent = title; $('bannerS').textContent = sub || '';
    $('banner').classList.add('show'); clearTimeout(bannerTimer); bannerTimer = setTimeout(() => $('banner').classList.remove('show'), 3000);
}

// mapas 2D
function drawMap(ctx, W, H, opts = {}) {
    const sc = Math.min(W / (BBOX.w * S), H / (BBOX.h * S)) * 0.94;
    const ox = W / 2, oz = H / 2;
    const P = (x, z) => [ox + x * sc, oz + (z + (CY - BBOX.h / 2) * S * 0) * sc];
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#2E7FBF'; ctx.fillRect(0, 0, W, H);
    DEPTS.forEach((d, i) => {
        ctx.fillStyle = save.depts[d.name] ? GREENS[i % GREENS.length] : '#5F7F55';
        ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = Math.max(1, W / 400);
        d.polys.forEach(r => { ctx.beginPath(); r.forEach(([x, z], k) => { const [a, b] = P(x, z); k ? ctx.lineTo(a, b) : ctx.moveTo(a, b); }); ctx.closePath(); ctx.fill(); ctx.stroke(); });
    });
    ctx.strokeStyle = '#4A4F57'; ctx.lineWidth = Math.max(1.5, W / 300);
    ROADS.forEach(s => { ctx.beginPath(); ctx.moveTo(...P(s.ax, s.az)); ctx.lineTo(...P(s.bx, s.bz)); ctx.stroke(); });
    CITIES.forEach(c => {
        const [a, b] = P(c.x, c.z), v = save.visited[c.dept];
        ctx.fillStyle = v ? '#F3C64F' : '#FFFFFF'; ctx.strokeStyle = '#0F2342'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(a, b, opts.big ? 9 : Math.max(3, W / 70), 0, TAU); ctx.fill(); ctx.stroke();
        if (opts.big) { ctx.font = '700 18px system-ui, Segoe UI, sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(10,22,40,.85)'; ctx.strokeText(c.name, a, b - 14); ctx.fillStyle = v ? '#F3C64F' : '#FFFFFF'; ctx.fillText(c.name, a, b - 14); }
    });
    if (opts.big) MATES.forEach(m => { if (save.mates[m.id]) return; });
    if (online) online.remotesForMap().forEach(r => { const [a, b] = P(r.x, r.z); ctx.fillStyle = '#6CB4EE'; ctx.strokeStyle = '#0F2342'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(a, b, opts.big ? 7 : Math.max(3, W / 60), 0, TAU); ctx.fill(); ctx.stroke(); });
    const px = player.inVehicle ? player.inVehicle.x : player.x, pz = player.inVehicle ? player.inVehicle.z : player.z;
    const h = player.inVehicle ? player.inVehicle.h : player.h;
    const [a, b] = P(px, pz), s = opts.big ? 16 : Math.max(7, W / 26);
    ctx.save(); ctx.translate(a, b); ctx.rotate(-h + Math.PI);
    ctx.fillStyle = '#E74C3C'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s * 0.6, s * 0.6); ctx.lineTo(0, s * 0.25); ctx.lineTo(-s * 0.6, s * 0.6); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
    return { sc, ox, oz };
}
const mini = $('miniC').getContext('2d');
$('minimap').addEventListener('click', () => toggleMap());
let bigInfo = null;
function toggleMap(force) {
    mapOpen = force === undefined ? !mapOpen : force;
    $('bigmap').classList.toggle('hidden', !mapOpen);
    if (mapOpen) { if (document.pointerLockElement) document.exitPointerLock(); bigInfo = drawMap($('bigC').getContext('2d'), 900, 996, { big: true }); }
    else if (!isTouch && started && !paused) lockPointer();
}
$('bigC').addEventListener('click', e => {
    const r = e.target.getBoundingClientRect(), kx = 900 / r.width, ky = 996 / r.height;
    const mx = (e.clientX - r.left) * kx, my = (e.clientY - r.top) * ky;
    const hit = CITIES.find(c => Math.hypot(bigInfo.ox + c.x * bigInfo.sc - mx, bigInfo.oz + c.z * bigInfo.sc - my) < 22);
    e.stopPropagation();
    if (!hit) { toggleMap(false); return; }
    if (!save.visited[hit.dept]) { toast(`Todavía no llegaste a ${hit.name}: andá por la ruta primero 🚗`); return; }
    if (player.inVehicle) exitVehicle();
    player.x = hit.x + 3; player.z = hit.z + 16; player.y = 0; player.vy = 0;
    toggleMap(false); banner(hit.name.toUpperCase(), hit.tag, 'Viaje rápido a');
});
$('bigmap').addEventListener('click', () => toggleMap(false));

// gestos: saludar y bailar (se ven también en línea)
function emote(kind) {
    if (player.inVehicle || !player.av) return;
    if (kind === 'dance') { player.av.play('dance', true); player.dancing = true; }
    else player.av.play('wave');
    online?.emote(kind);
}
// =====================================================================
// Lógica
// =====================================================================
function nearestVehicle() {
    let best = null, bd = 1e9;
    vehicles.forEach(v => { const d = Math.hypot(v.x - player.x, v.z - player.z) - v.t.r; if (d < bd) { bd = d; best = v; } });
    return bd < 3.2 ? best : null;
}
function enterVehicle(v) {
    player.inVehicle = v; player.obj.visible = false; shadowDisc.visible = false;
    camDist = v.t.cam; camYaw = v.h + Math.PI;
    $('speedo').style.display = 'block'; $('speedV').textContent = v.t.name;
}
function exitVehicle() {
    const v = player.inVehicle; if (!v) return;
    // bajar por la izquierda (o por donde haya lugar)
    for (const side of [1, -1, 0]) {
        const ox = side ? Math.cos(v.h) * side * (v.t.r + 1.4) : Math.sin(v.h) * -(v.t.r + 2.5);
        const oz = side ? -Math.sin(v.h) * side * (v.t.r + 1.4) : Math.cos(v.h) * -(v.t.r + 2.5);
        const x = v.x + ox, z = v.z + oz;
        if (onLand(x, z) && !collide(x, z, 0.4)[2]) { player.x = x; player.z = z; break; }
        player.x = x; player.z = z;
    }
    player.y = 0; player.vy = 0; player.h = v.h;
    player.inVehicle = null; player.obj.visible = true; shadowDisc.visible = true; v.speed = 0;
    camDist = 5.5; $('speedo').style.display = 'none';
}

let distAcc = 0;
let online = null;
function updateVehicle(v, dt) {
    const t = v.t;
    let thr = 0, steer = 0;
    if (keys.KeyW || keys.ArrowUp) thr += 1;
    if (keys.KeyS || keys.ArrowDown) thr -= 1;
    if (keys.KeyA || keys.ArrowLeft) steer += 1;
    if (keys.KeyD || keys.ArrowRight) steer -= 1;
    if (isTouch && (input.mx || input.mz)) { thr = -input.mz; steer = -input.mx; }
    const brake = keys.Space;
    if (thr > 0) v.speed += (v.speed < 0 ? t.acc * 2.2 : t.acc) * thr * dt;
    else if (thr < 0) v.speed += (v.speed > 0 ? t.acc * 2.2 : t.rev) * thr * dt;
    else v.speed -= Math.sign(v.speed) * Math.min(Math.abs(v.speed), 4 * dt);
    if (brake) v.speed -= Math.sign(v.speed) * Math.min(Math.abs(v.speed), 26 * dt);
    v.speed = clamp(v.speed, -t.max * 0.35, t.max);
    const sp = Math.abs(v.speed);
    v.h += steer * t.steer * dt * clamp(sp / 8, 0, 1) * Math.sign(v.speed || 1) * (1 - clamp(sp / t.max, 0, 1) * 0.45);
    let nx = v.x + Math.sin(v.h) * v.speed * dt, nz = v.z + Math.cos(v.h) * v.speed * dt;
    let hit;
    [nx, nz, hit] = collide(nx, nz, t.r, 0);
    if (hit) v.speed *= 0.55;
    if (!onLand(nx, nz)) { v.speed = 0; }
    else { const moved = Math.hypot(nx - v.x, nz - v.z); distAcc += moved; v.x = nx; v.z = nz; }
    v.obj.position.set(v.x, 0, v.z); v.obj.rotation.y = v.h;
    if (v.type === 'moto') v.obj.rotation.z = -steer * clamp(sp / t.max, 0, 1) * 0.35;
    v.wheels.forEach(w => { w.rotation.x += v.speed * dt / 0.45; });
    $('speedN').textContent = Math.round(sp * 3.6);
    player.x = v.x; player.z = v.z;
    if (distAcc > 100) { save.km += distAcc / 1000; distAcc = 0; dirty = true; checkMissions(); }
}

function updatePlayer(dt) {
    let mx = 0, mz = 0;
    if (keys.KeyW || keys.ArrowUp) mz -= 1;
    if (keys.KeyS || keys.ArrowDown) mz += 1;
    if (keys.KeyA || keys.ArrowLeft) mx -= 1;
    if (keys.KeyD || keys.ArrowRight) mx += 1;
    if (isTouch && (input.mx || input.mz)) { mx = input.mx; mz = input.mz; }
    const len = Math.hypot(mx, mz);
    const run = keys.ShiftLeft || keys.ShiftRight || input.run;
    let moving = false;
    if (len > 0.12) {
        const k = Math.min(1, len) / len;
        const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);   // adelante según la cámara
        const rx = -fz, rz = fx;
        const dx = (fx * -mz + rx * mx) * k, dz = (fz * -mz + rz * mx) * k;
        const speed = (run ? 9.5 : 4.6) * Math.min(1, len);
        let nx = player.x + dx * speed * dt, nz = player.z + dz * speed * dt;
        [nx, nz] = collide(nx, nz, 0.42, player.y);
        if (onLand(nx, nz)) { player.x = nx; player.z = nz; }
        else if (onLand(nx, player.z)) player.x = nx;
        else if (onLand(player.x, nz)) player.z = nz;
        player.h = angLerp(player.h, Math.atan2(dx, dz), Math.min(1, dt * 12));
        moving = true;
    }
    // salto y gravedad
    if (input.jump && player.grounded) { player.vy = 7.2; player.grounded = false; player.av?.play('jump'); online?.emote('jump'); }
    player.vy -= 22 * dt; player.y += player.vy * dt;
    if (player.y <= 0) { player.y = 0; player.vy = 0; player.grounded = true; }
    // animación
    if (player.av) {
        if (moving !== player.moving || (moving && player.dancing)) { player.av.play(moving ? 'walk' : 'idle', true); player.moving = moving; player.dancing = false; }
        if (player.av.current) player.av.current.timeScale = moving ? (run ? 1.9 : 1.05) : 1;
    }
    player.obj.position.set(player.x, player.y, player.z); player.obj.rotation.y = player.h;
    shadowDisc.position.set(player.x, 0.1, player.z); shadowDisc.scale.setScalar(1 - Math.min(0.5, player.y / 6));
}

const camTarget = new THREE.Vector3();
function updateCamera(dt) {
    const v = player.inVehicle;
    const tx = v ? v.x : player.x, tz = v ? v.z : player.z, ty = v ? v.t.camH * 0.55 : player.y + 1.45;
    if (v && performance.now() - lastLook > 1500 && Math.abs(v.speed) > 2) camYaw = angLerp(camYaw, v.h + (v.speed < 0 ? 0 : Math.PI), Math.min(1, dt * 2.5));
    camTarget.lerp(new THREE.Vector3(tx, ty, tz), Math.min(1, dt * 14));
    const d = camDist, cp = Math.cos(camPitch);
    camera.position.set(camTarget.x + Math.sin(camYaw) * cp * d, camTarget.y + Math.sin(camPitch) * d + (v ? v.t.camH * 0.3 : 0.2), camTarget.z + Math.cos(camYaw) * cp * d);
    if (camera.position.y < 0.6) camera.position.y = 0.6;
    camera.lookAt(camTarget.x, camTarget.y + 0.25, camTarget.z);
    sun.position.set(camTarget.x + 120, 200, camTarget.z + 80); sun.target.position.set(camTarget.x, 0, camTarget.z);
}

let deptTimer = 0, curDept = null;
function updateWorldState(dt, t) {
    const px = player.x, pz = player.z;
    deptTimer -= dt;
    if (deptTimer <= 0) {
        deptTimer = 0.25;
        const d = deptAt(px, pz, lastDept);
        if (d) lastDept = d;
        if (d && d !== curDept) {
            curDept = d; $('whereT').textContent = d.name;
            if (!save.depts[d.name]) { save.depts[d.name] = Date.now(); dirty = true; banner(d.name.toUpperCase(), `Departamento ${Object.keys(save.depts).length}/19`, 'Entraste a'); checkMissions(); }
        }
        // ciudades visitadas
        CITIES.forEach(c => {
            if (save.visited[c.dept]) return;
            if (Math.hypot(c.x - px, c.z - pz) < 24 * c.big) { save.visited[c.dept] = Date.now(); dirty = true; banner(c.name.toUpperCase(), c.tag); checkMissions(); }
        });
        // termas
        const term = LANDMARKS.find(l => l.kind === 'termas');
        if (term && !save.done.termas_in && !player.inVehicle && Math.hypot(term.x - px, term.z - pz) < 7.5) { save.done.termas_in = 1; dirty = true; toast('♨️ ¡Qué lindo el agua calentita!'); checkMissions(); }
        // vehículo cercano
        const pr = $('prompt');
        if (player.inVehicle) { pr.style.display = 'block'; pr.innerHTML = `<kbd>E</kbd>Bajar del ${player.inVehicle.t.name.toLowerCase()}`; }
        else { const v = nearestVehicle(); if (v) { pr.style.display = 'block'; pr.innerHTML = `<kbd>E</kbd>Subir al ${v.t.name.toLowerCase()}`; } else pr.style.display = 'none'; }
    }
    // mates
    MATES.forEach(m => {
        if (save.mates[m.id]) return;
        m.obj.rotation.y = t * 2; m.obj.position.y = 1.2 + Math.sin(t * 3 + m.x) * 0.25;
        if (Math.hypot(m.x - px, m.z - pz) < (player.inVehicle ? 3.5 : 2.2)) {
            save.mates[m.id] = Date.now(); save.coins += 10; dirty = true; m.obj.visible = false; m.glow.visible = false;
            toast(`🧉 ¡Mate dorado! ${Object.keys(save.mates).length}/15 · +10 monedas`, true); checkMissions();
        }
    });
    // banderas flameando
    flagPoles.forEach((f, k) => {
        if (Math.abs(f.position.x - px) > 250 || Math.abs(f.position.z - pz) > 250) return;
        const p = f.geometry.attributes.position, b = f.userData.base;
        for (let i = 0; i < p.count; i++) { const x = b[i * 3]; p.setZ(i, Math.sin(x * 1.6 - t * 5 + k) * 0.18 * (x / 3.6)); }
        p.needsUpdate = true;
    });
    const term = LANDMARKS.find(l => l.kind === 'termas');
    if (term) { const p = term.steam.geometry.attributes.position; for (let i = 0; i < p.count; i++) { let y = p.getY(i) + dt * 0.9; if (y > 5) y = 0; p.setY(i, y); } p.needsUpdate = true; }
    // carteles flotantes: se ocultan de cerca
    CITIES.forEach(c => { const d = Math.hypot(c.x - px, c.z - pz); c.sprite.visible = d > 60; c.sprite.material.opacity = clamp((d - 60) / 60, 0, 1); });
}

// =====================================================================
// Bucle
// =====================================================================
const clock = new THREE.Clock();
let miniTimer = 0, saveTimer = 0;
function frame() {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, clock.getDelta()), t = clock.elapsedTime;
    if (started && !paused && !mapOpen) {
        if (input.use) {
            if (player.inVehicle) exitVehicle();
            else { const v = nearestVehicle(); if (v) enterVehicle(v); }
        }
        if (player.inVehicle) updateVehicle(player.inVehicle, dt); else updatePlayer(dt);
        updateWorldState(dt, t);
        online?.update(dt, t);
        saveTimer -= dt;
        if (saveTimer <= 0) { saveTimer = 3; save.pos = [Math.round(player.x * 10) / 10, Math.round(player.z * 10) / 10]; persist(); }
    }
    input.use = false; input.jump = false;
    if (player.av) player.av.update(paused ? 0 : dt, t);
    if (online && (paused || mapOpen || !started)) online.update(dt, t, true);
    updateCamera(dt);
    if (!started) { camYaw += dt * 0.08; }
    miniTimer -= dt;
    if (miniTimer <= 0) { miniTimer = 0.1; drawMap(mini, 300, 332); }
    renderer.render(scene, camera);
}

function pause(on) {
    paused = on; $('pause').classList.toggle('hidden', !on);
    if (on && document.pointerLockElement) document.exitPointerLock();
    if (on) persist();
}
$('resumeBtn').addEventListener('click', () => { pause(false); if (!isTouch) lockPointer(); });
$('menuBtn').addEventListener('click', () => started && pause(true));
$('qualBtn').textContent = `Calidad: ${quality}`;
$('qualBtn').addEventListener('click', () => { quality = quality === 'alta' ? 'baja' : 'alta'; try { localStorage.setItem('rodgame_quality', quality); } catch (e) { } persist(); location.reload(); });
$('spawnBtn').addEventListener('click', () => { if (player.inVehicle) exitVehicle(); player.x = MVD.x; player.z = MVD.z + 22; player.y = 0; pause(false); banner('MONTEVIDEO', MVD.tag, 'Volviste a'); });
$('resetBtn').addEventListener('click', () => { if (!confirm('¿Borrar tus monedas, misiones y mates encontrados en este navegador?')) return; localStorage.removeItem(SAVE_KEY); location.reload(); });

// ---------- inicio ----------
let myAlias = '';
try { myAlias = localStorage.getItem('rod_my_citizen_v2') || ''; } catch (e) { }
$('nameIn').value = save.name || myAlias || '';
const bar = $('loadI');
bar.style.width = '35%';
renderMissions();
frame();
window.__rodgame = { player, vehicles, CITIES, keys, save, onLand, deptAt, collide, get online() { return online; } };   // para pruebas desde la consola
(async function boot() {
    let av = null;
    try {
        bar.style.width = '60%';
        av = await Rod3D.createAvatar(readChar());
    } catch (e) { console.warn('ROD GAME: avatar simple', e); }
    if (av) { player.av = av; player.obj.add(av.root); av.play('idle', true); }
    else player.obj.add(fallbackAvatar());
    bar.style.width = '100%';
    $('playBtn').disabled = false; $('playBtn').textContent = '▶ JUGAR';
})();
$('playBtn').addEventListener('click', () => {
    const n = ($('nameIn').value || '').replace(/[^\p{L}\p{N} _.\-]/gu, '').trim().slice(0, 20) || 'Ciudadano';
    save.name = n; setName(n); persist();
    $('start').classList.add('hidden'); started = true; paused = false;
    camYaw = player.h + Math.PI;
    if (!isTouch) lockPointer();
    const d = deptAt(player.x, player.z); curDept = null;
    setTimeout(() => { $('hint').style.transition = 'opacity 1s'; $('hint').style.opacity = 0; }, 12000);
    if (!online) import('./online.js?v=1').then(m => { online = m.startOnline({ THREE, Rod3D, world, player, save, FREE_ITEMS, readChar, buildVehicleMesh, nameTag, fallbackAvatar, toast, DEPTS, getDept: () => curDept, isTouch }); }).catch(e => console.warn('ROD GAME: sin modo en línea', e));
    if (!Object.keys(save.depts).length) setTimeout(() => toast('Seguí las rutas, subite a un auto con E y buscá los mates dorados 🧉'), 3500);
});

// =====================================================================
// R.O.D. · Personaje 3D (three.js)
// Muñeco estilo videojuego con sombreado toon y contorno, armado con
// piezas: cuerpo, cara, pelo, ropa, accesorios, espalda y efectos.
// Expone window.Rod3D: mount(), snapshot(), setResolver().
// Si WebGL no está disponible, rod2.js usa el dibujo SVG de respaldo.
// =====================================================================
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const SKINS = { s1: '#F5D7C3', s2: '#EAC0A0', s3: '#D9A27E', s4: '#B97F5A', s5: '#8D5A3B', s6: '#5E3A26' };
const HAIRC = { h1: '#2B1B12', h2: '#5A3A22', h3: '#A0612E', h4: '#D9B25F', h5: '#B5B5B5', h6: '#B03A2E', h7: '#6CB4EE', h8: '#F3C64F' };
const REQUIRED = { torso: 'free:remera_azul', piernas: 'free:jean', pies: 'free:zap_blancas' };
const BG = {
    cielo:    { top: '#7CC6FF', bottom: '#E4F5FF', floor: '#6FB35A', rim: '#FFFFFF' },
    noche:    { top: '#050B16', bottom: '#1C3560', floor: '#18294A', rim: '#6CB4EE', stars: true },
    campo:    { top: '#9BD7FF', bottom: '#E9F7D8', floor: '#4E8A3A', rim: '#F3C64F' },
    rambla:   { top: '#8FD0FF', bottom: '#F2E6C4', floor: '#E2CF98', rim: '#2E86C1' },
    estadio:  { top: '#0E1A2E', bottom: '#2C5F2D', floor: '#3F8F3F', rim: '#FFFFFF', stars: true },
    carnaval: { top: '#2B1240', bottom: '#6A2C91', floor: '#3D1A57', rim: '#F3C64F', confetti: true },
    sol:      { top: '#AA8722', bottom: '#FFF1B0', floor: '#D4AF37', rim: '#FFFFFF', rays: true }
};

let resolver = () => null;
const supported = (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } })();

// ---------- Materiales ----------
const GRAD = (() => {
    const t = new THREE.DataTexture(new Uint8Array([70, 140, 205, 255]), 4, 1, THREE.RedFormat);
    t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
})();
const OUTLINE = new THREE.MeshBasicMaterial({ color: 0x0b0f1a, side: THREE.BackSide });
OUTLINE.userData.keep = true;
function toon(color, o = {}) {
    return new THREE.MeshToonMaterial({
        color: new THREE.Color(color), gradientMap: GRAD,
        emissive: new THREE.Color(o.emissive || '#000000'), emissiveIntensity: o.ei ?? 1,
        transparent: o.opacity !== undefined, opacity: o.opacity ?? 1, side: o.side || THREE.FrontSide,
        map: o.map || null
    });
}
const metal = (c) => toon(c, { emissive: c, ei: 0.22 });
const glow = (c, ei = 1.4) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(ei) });

// Crea una pieza con contorno ("outline" invertido, como en los juegos con cel shading)
function part(geo, color, o = {}) {
    const g = new THREE.Group();
    const mat = o.mat || toon(color, o);
    const m = new THREE.Mesh(geo, mat);
    g.add(m);
    if (o.outline !== false) {
        const ol = new THREE.Mesh(geo, OUTLINE);
        ol.scale.setScalar(1 + (o.ow ?? 0.045));
        g.add(ol);
    }
    return g;
}
function at(obj, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    obj.position.set(x, y, z); obj.rotation.set(rx, ry, rz); obj.scale.set(sx, sy, sz); return obj;
}
const G = {
    sph: (r, ...a) => new THREE.SphereGeometry(r, 28, 20, ...a),
    cap: (r, l) => new THREE.CapsuleGeometry(r, l, 8, 20),
    cyl: (rt, rb, h, open, ts, tl) => new THREE.CylinderGeometry(rt, rb, h, 28, 1, !!open, ts, tl),
    box: (w, h, d) => new THREE.BoxGeometry(w, h, d),
    tor: (r, t, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, 12, 40, arc),
    cone: (r, h, open) => new THREE.ConeGeometry(r, h, 28, 1, !!open)
};
function rbox(w, h, d, color, o) { // caja con bordes suaves (aprox. con cápsula escalada)
    const inner = part(G.sph(0.5), color, Object.assign({ ow: 0.06 }, o)); inner.scale.set(w, h, d);
    const g = new THREE.Group(); g.add(inner); return g;
}

// ---------- Texturas dibujadas (números, logos, banderas) ----------
const texCache = new Map();
function canvasTex(key, w, h, draw) {
    if (texCache.has(key)) return texCache.get(key);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    t.userData.keep = true;
    texCache.set(key, t); return t;
}
function textDecal(text, color, size = 0.3, font = 'bold 150px Inter, sans-serif') {
    const tex = canvasTex(`t:${text}:${color}:${font}`, 512, 256, (x, w, h) => {
        x.fillStyle = color; x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillText(text, w / 2, h / 2, w * 0.92);
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size * 2, size), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    return m;
}
function sunDecal(color, bg, size) {
    const tex = canvasTex(`sun:${color}:${bg}`, 256, 256, (x, w) => {
        if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, w); }
        x.translate(w / 2, w / 2); x.fillStyle = color;
        for (let i = 0; i < 16; i++) { x.rotate(Math.PI / 8); x.beginPath(); x.moveTo(-12, -40); x.lineTo(0, -110); x.lineTo(12, -40); x.fill(); }
        x.beginPath(); x.arc(0, 0, 42, 0, Math.PI * 2); x.fill();
    });
    return new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: tex, transparent: !bg, side: THREE.DoubleSide }));
}
function stripeTex(c1, c2, n = 6, vertical) {
    return canvasTex(`s:${c1}:${c2}:${n}:${vertical}`, 128, 128, (x, w, h) => {
        x.fillStyle = c1; x.fillRect(0, 0, w, h); x.fillStyle = c2;
        for (let i = 0; i < n; i++) vertical ? x.fillRect(i * w / n, 0, w / n / 2, h) : x.fillRect(0, i * h / n, w, h / n / 3);
    });
}
function ballTex() {
    return canvasTex('ball', 256, 128, (x, w, h) => {
        x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.fillStyle = '#111';
        [[40, 40], [120, 70], [200, 35], [80, 105], [170, 110], [240, 85], [10, 95]].forEach(([a, b]) => { x.beginPath(); for (let i = 0; i < 5; i++) { const t = i / 5 * Math.PI * 2; x.lineTo(a + Math.cos(t) * 16, b + Math.sin(t) * 16); } x.fill(); });
    });
}

// ---------- Fondo / lobby ----------
function bgTexture(bg) {
    return canvasTex(`bg:${bg.top}:${bg.bottom}:${!!bg.stars}:${!!bg.confetti}:${!!bg.rays}`, 512, 512, (x, w, h) => {
        const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, bg.top); gr.addColorStop(1, bg.bottom);
        x.fillStyle = gr; x.fillRect(0, 0, w, h);
        if (bg.rays) { x.save(); x.translate(w / 2, h * 0.42); x.fillStyle = 'rgba(255,255,255,.22)'; for (let i = 0; i < 18; i++) { x.rotate(Math.PI / 9); x.beginPath(); x.moveTo(-14, 0); x.lineTo(0, -700); x.lineTo(14, 0); x.fill(); } x.restore(); }
        if (bg.stars) for (let i = 0; i < 70; i++) { x.fillStyle = `rgba(255,255,255,${0.3 + (i % 5) / 7})`; x.fillRect((i * 97) % w, (i * 61) % (h * 0.7), 2, 2); }
        if (bg.confetti) for (let i = 0; i < 90; i++) { x.fillStyle = ['#F3C64F', '#E74C3C', '#6CB4EE', '#2ECC71', '#F39C12'][i % 5]; x.beginPath(); x.arc((i * 53) % w, (i * 37) % h, 3 + (i % 3), 0, 7); x.fill(); }
    });
}
function lobby(bgId) {
    const bg = BG[bgId] || BG.cielo;
    const g = new THREE.Group();
    const plat = part(G.cyl(1.05, 1.15, 0.18), bg.floor, { ow: 0.02 });
    at(plat, 0, -0.09, 0);
    g.add(plat);
    const ring = new THREE.Mesh(G.tor(1.08, 0.025), glow(bg.rim, 1.2)); ring.rotation.x = Math.PI / 2; ring.position.y = 0.005;
    g.add(ring);
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.55, 32), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.012; g.add(shadow);
    return { group: g, tex: bgTexture(bg) };
}

// ---------- Personaje ----------
function getPiece(equip, slot) {
    const code = equip[slot];
    const it = code ? resolver(code) : null;
    return it && it.style ? it : null;
}

function build(chIn, override) {
    const ch = Object.assign({ skin: 's3', hair: 'corto', hairColor: 'h1', eyes: 'normal', mouth: 'sonrisa', beard: 'none', bg: 'cielo', pose: 'parado', anim: 'none' }, chIn || {});
    const equip = Object.assign({}, REQUIRED, ch.equip || {}, override || {});
    if (override && (override.torso || override.piernas)) delete equip.conjunto;
    const P = s => getPiece(equip, s);
    const skin = SKINS[ch.skin] || SKINS.s3;
    const hair = HAIRC[ch.hairColor] || HAIRC.h1;
    const conj = P('conjunto');
    const torsoIt = conj ? null : P('torso');
    const legsIt = conj ? null : P('piernas');
    const feetIt = P('pies');
    const abrigo = P('abrigo');
    const acc = P('accesorio');
    const back = P('espalda') || (acc && acc.style === 'mochila' ? acc : null);
    const fx = P('efecto');

    const root = new THREE.Group();
    const body = new THREE.Group(); root.add(body);
    const refs = { root, body, anim: ch.anim, pose: ch.pose, flutter: [], spin: [], flames: [], blink: [] };

    // --- Piernas (con pivote en la cadera)
    const legs = [-1, 1].map(sd => {
        const hip = at(new THREE.Group(), sd * 0.15, 0.8, 0); body.add(hip);
        hip.add(at(part(G.cap(0.12, 0.5), skin), 0, -0.37, 0));
        return hip;
    });
    refs.legL = legs[0]; refs.legR = legs[1];
    // --- Torso, cuello y hombros
    const torso = at(part(G.cap(0.29, 0.22), skin), 0, 1.0, 0, 0, 0, 0, 1, 1, 0.8);
    body.add(torso);
    body.add(at(part(G.cyl(0.1, 0.11, 0.2), skin, { outline: false }), 0, 1.36, 0));
    // --- Brazos (hombro → codo → mano)
    const arms = [-1, 1].map(sd => {
        const sh = at(new THREE.Group(), sd * 0.37, 1.26, 0); body.add(sh);
        sh.add(at(part(G.sph(0.105), skin), 0, 0, 0));
        sh.add(at(part(G.cap(0.085, 0.2), skin), 0, -0.17, 0));
        const el = at(new THREE.Group(), 0, -0.33, 0); sh.add(el);
        el.add(at(part(G.cap(0.08, 0.2), skin), 0, -0.15, 0));
        const hand = at(new THREE.Group(), 0, -0.31, 0); el.add(hand);
        hand.add(at(part(G.sph(0.095), skin), 0, 0, 0));
        return { sh, el, hand };
    });
    refs.armL = arms[0]; refs.armR = arms[1];

    // --- Cabeza
    const head = at(new THREE.Group(), 0, 1.68, 0); body.add(head); refs.head = head;
    head.add(at(part(G.sph(0.42), skin, { ow: 0.035 }), 0, 0, 0, 0, 0, 0, 1, 1.02, 0.95));
    [-1, 1].forEach(sd => head.add(at(part(G.sph(0.08), skin), sd * 0.41, -0.02, 0, 0, 0, 0, 0.6, 1, 1)));
    head.add(at(part(G.sph(0.045), new THREE.Color(skin).multiplyScalar(0.9), { outline: false }), 0, -0.06, 0.41));
    [-1, 1].forEach(sd => head.add(at(new THREE.Mesh(G.sph(0.06), new THREE.MeshBasicMaterial({ color: 0xff8080, transparent: true, opacity: 0.28 })), sd * 0.24, -0.12, 0.34, 0, 0, 0, 1, 0.6, 0.3)));
    buildFace(head, ch, hair, refs);
    buildHair(head, ch.hair, hair, !!P('cabeza'));

    // --- Ropa
    const sleeveCol = c => c;
    if (conj) buildConjunto(conj, body, arms, legs, head, skin, refs);
    else {
        buildTorso(torsoIt || resolver(REQUIRED.torso), body, arms);
        buildLegs(legsIt || resolver(REQUIRED.piernas), body, legs);
    }
    buildFeet(feetIt || resolver(REQUIRED.pies), legs);
    if (abrigo) buildAbrigo(abrigo, body, arms, torsoIt);
    const cuello = P('cuello'); if (cuello) buildCuello(cuello, body, head);
    const ojos = P('ojos'); if (ojos) buildOjos(ojos, head);
    const cab = P('cabeza'); if (cab) buildCabeza(cab, head);
    if (back) buildEspalda(back, body, refs);
    if (acc && acc.style !== 'mochila') buildAccesorio(acc, arms[1], arms[0], body, refs);
    if (fx) buildEfecto(fx, root, refs);
    applyPose(refs, 0);
    return refs;
}

function buildFace(head, ch, hair, refs) {
    const ink = '#1A1A22';
    const eyeY = 0.04, eyeX = 0.15, eyeZ = 0.36;
    const eye = (sd, closed) => {
        const g = new THREE.Group(); g.position.set(sd * eyeX, eyeY, eyeZ);
        if (closed) {
            g.add(at(new THREE.Mesh(G.tor(0.055, 0.016, Math.PI), toon(ink)), 0, -0.02, 0.03));
        } else {
            const big = ch.eyes === 'grandes' ? 1.3 : 1;
            g.add(at(new THREE.Mesh(G.sph(0.075 * big), toon('#FFFFFF')), 0, 0, 0, 0, 0, 0, 1, 1.15, 0.5));
            g.add(at(new THREE.Mesh(G.sph(0.05 * big), toon(ink)), 0, -0.005, 0.03, 0, 0, 0, 1, 1.15, 0.5));
            g.add(at(new THREE.Mesh(G.sph(0.017 * big), new THREE.MeshBasicMaterial({ color: 0xffffff })), 0.018, 0.025, 0.06));
            refs.blink.push(g);
        }
        head.add(g);
    };
    if (ch.eyes === 'feliz') { eye(-1, true); eye(1, true); }
    else if (ch.eyes === 'guino') { eye(-1, false); eye(1, true); }
    else { eye(-1, false); eye(1, false); }
    // cejas
    [-1, 1].forEach(sd => head.add(at(part(G.cap(0.018, 0.09), hair, { outline: false }), sd * 0.15, 0.16, 0.36, 0, 0, Math.PI / 2 + sd * -0.12)));
    // boca
    const lip = '#7A2E2E';
    if (ch.mouth === 'seria') head.add(at(new THREE.Mesh(G.cap(0.013, 0.09), toon(lip)), 0, -0.17, 0.37, 0, 0, Math.PI / 2));
    else if (ch.mouth === 'abierta') {
        head.add(at(new THREE.Mesh(G.sph(0.075, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), toon('#5A1E1E')), 0, -0.14, 0.355, 0, 0, 0, 1.1, 1, 0.5));
        head.add(at(new THREE.Mesh(G.box(0.1, 0.02, 0.02), toon('#FFFFFF')), 0, -0.145, 0.39));
    } else {
        head.add(at(new THREE.Mesh(G.tor(0.07, 0.014, Math.PI), toon(lip)), 0, -0.12, 0.37, 0, 0, Math.PI));
        if (ch.mouth === 'lengua') head.add(at(new THREE.Mesh(G.sph(0.035), toon('#E57373')), 0.02, -0.2, 0.37, 0, 0, 0, 1, 1.2, 0.6));
    }
    if (ch.beard === 'barba') head.add(at(part(G.sph(0.44, Math.PI * 0.15, Math.PI * 0.7, Math.PI * 0.55, Math.PI * 0.4), hair, { outline: false, side: THREE.DoubleSide }), 0, 0.01, 0, 0, 0, 0, 1.02, 1.04, 0.98));
    if (ch.beard === 'bigote') [-1, 1].forEach(sd => head.add(at(part(G.cap(0.025, 0.07), hair, { outline: false }), sd * 0.05, -0.085, 0.395, 0, 0, Math.PI / 2 + sd * 0.35)));
}

function buildHair(head, style, col, hat) {
    const cap = (theta, r = 0.445) => part(G.sph(r, 0, Math.PI * 2, 0, theta), col, { ow: 0.03, side: THREE.DoubleSide });
    const back = (r, len) => part(G.sph(r, Math.PI, Math.PI, 0, len), col, { ow: 0.03, side: THREE.DoubleSide });
    switch (style) {
        case 'pelado': return;
        case 'rapado': head.add(at(cap(1.05, 0.428), 0, 0.02, -0.01)); return;
        case 'corto':
            head.add(at(cap(1.1), 0, 0.02, -0.01));
            head.add(at(back(0.445, 1.75), 0, 0.02, -0.01));
            head.add(at(part(G.sph(0.17), col, { ow: 0.04 }), 0.1, 0.3, 0.28, 0, 0, -0.5, 1.4, 0.55, 0.7));
            return;
        case 'rulos':
            head.add(at(cap(1.1), 0, 0.02, -0.01));
            for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, t = 0.55 + (i % 3) * 0.28; head.add(at(part(G.sph(0.11), col, { ow: 0.05 }), Math.cos(a) * Math.sin(t) * 0.44, Math.cos(t) * 0.44 + 0.05, Math.sin(a) * Math.sin(t) * 0.4 - 0.03)); }
            return;
        case 'largo':
            head.add(at(cap(1.15), 0, 0.02, -0.01));
            head.add(at(part(G.cap(0.36, 0.45), col, { ow: 0.03 }), 0, -0.35, -0.16, 0.12, 0, 0, 1.08, 1, 0.55));
            [-1, 1].forEach(sd => head.add(at(part(G.cap(0.08, 0.45), col, { ow: 0.04 }), sd * 0.38, -0.22, 0.12, 0, 0, sd * 0.08)));
            return;
        case 'colita':
            head.add(at(cap(1.1), 0, 0.02, -0.01));
            head.add(at(back(0.445, 1.6), 0, 0.02, -0.01));
            head.add(at(part(G.sph(0.11), col), 0, 0.22, -0.43));
            head.add(at(part(G.cap(0.09, 0.32), col), 0, -0.04, -0.52, -0.35, 0, 0));
            return;
        case 'mohicano':
            head.add(at(cap(1.0, 0.428), 0, 0.02, -0.01));
            if (!hat) for (let i = 0; i < 6; i++) head.add(at(part(G.cone(0.07, 0.3), col), 0, 0.5 - Math.abs(i - 2) * 0.04, 0.3 - i * 0.13, -0.4 + i * 0.25, 0, 0));
            return;
        case 'afro':
            head.add(at(part(G.sph(0.6), col, { ow: 0.03 }), 0, 0.18, -0.1, 0, 0, 0, 1, 0.85, 0.95));
            return;
        default:
            head.add(at(cap(1.1), 0, 0.02, -0.01));
    }
}

function sleeves(arms, color, long, r = 0.1) {
    arms.forEach(a => {
        a.sh.add(at(part(G.sph(r + 0.025), color), 0, 0, 0));
        a.sh.add(at(part(G.cap(r, long ? 0.2 : 0.08), color), 0, long ? -0.17 : -0.1, 0));
        if (long) a.el.add(at(part(G.cap(r - 0.008, 0.18), color), 0, -0.13, 0));
    });
}
function shell(body, color, r = 0.305, o = {}) {
    const s = at(part(G.cap(r, 0.22), color, o), 0, 1.0, 0, 0, 0, 0, 1, 1, 0.8);
    body.add(s); return s;
}
function chestDecal(body, mesh, y = 1.05, z = 0.262) { mesh.position.set(0, y, z); body.add(mesh); }

function buildTorso(it, body, arms) {
    if (!it) return;
    const c = it.color, c2 = it.color2;
    const long = ['buzo', 'hoodie', 'traje'].includes(it.style);
    shell(body, c);
    sleeves(arms, c, long);
    body.add(at(part(G.tor(0.12, 0.03), c2, { outline: false }), 0, 1.3, 0.02, Math.PI / 2, 0, 0, 1, 1, 0.8));
    if (it.style === 'camiseta') {
        chestDecal(body, textDecal('10', c2, 0.22));
        body.add(at(new THREE.Mesh(G.cone(0.1, 0.12), toon(c2)), 0, 1.28, 0.2, Math.PI, 0, 0));
    } else if (it.style === 'buzo' || it.style === 'hoodie') {
        body.add(at(part(G.tor(0.17, 0.07), c, {}), 0, 1.36, -0.12, Math.PI / 2.6, 0, 0, 1, 1, 0.9));
        body.add(at(rbox(0.36, 0.14, 0.06, new THREE.Color(c).multiplyScalar(0.85)), 0, 0.82, 0.24));
        chestDecal(body, textDecal('ROD', c2, 0.14, 'bold 150px Cinzel, serif'), 1.08);
        if (it.style === 'hoodie') [0.9, 1.0, 1.1].forEach(y => body.add(at(new THREE.Mesh(G.tor(0.305, 0.012), glow(c2)), 0, y, 0, Math.PI / 2, 0, 0, 1, 0.8, 1)));
    } else if (it.style === 'fundador') {
        chestDecal(body, textDecal('FUNDADOR', c2, 0.2, 'bold 110px Inter, sans-serif'), 1.13);
        chestDecal(body, sunDecal(c2, null, 0.16), 0.97, 0.27);
    }
}

function buildLegs(it, body, legs) {
    if (!it) return;
    const c = it.color, c2 = it.color2;
    body.add(at(part(G.cyl(0.3, 0.3, 0.12), c), 0, 0.78, 0, 0, 0, 0, 1, 1, 0.8));
    body.add(at(new THREE.Mesh(G.cyl(0.305, 0.305, 0.035), toon(c2)), 0, 0.83, 0, 0, 0, 0, 1, 1, 0.8));
    legs.forEach(h => {
        if (it.style === 'short') h.add(at(part(G.cap(0.135, 0.16), c), 0, -0.14, 0));
        else if (it.style === 'bombacha') {
            h.add(at(part(G.cap(0.17, 0.36), c), 0, -0.3, 0, 0, 0, 0, 1, 1, 0.95));
            h.add(at(new THREE.Mesh(G.tor(0.15, 0.012), toon(c2)), 0, -0.3, 0, Math.PI / 2, 0, 0));
        } else {
            h.add(at(part(G.cap(0.132, 0.5), c), 0, -0.37, 0));
            if (it.style === 'cargo') [-1].forEach(() => h.add(at(rbox(0.06, 0.14, 0.12, c2), h.position.x > 0 ? 0.13 : -0.13, -0.35, 0.02)));
        }
    });
}

function buildFeet(it, legs) {
    if (!it) return;
    const c = it.color, c2 = it.color2;
    legs.forEach(h => {
        const f = at(new THREE.Group(), 0, -0.74, 0.04); h.add(f);
        if (it.style === 'botas') {
            f.add(at(part(G.cyl(0.145, 0.15, 0.36), c), 0, 0.12, -0.03));
            f.add(at(rbox(0.24, 0.12, 0.36, c), 0, -0.02, 0.04));
            f.add(at(new THREE.Mesh(G.tor(0.146, 0.02), toon(c2)), 0, 0.29, -0.03, Math.PI / 2, 0, 0));
        } else if (it.style === 'alpargatas') {
            f.add(at(rbox(0.22, 0.1, 0.34, c), 0, 0, 0.04));
            f.add(at(new THREE.Mesh(G.box(0.22, 0.03, 0.34), toon(c2)), 0, -0.045, 0.04));
        } else {
            f.add(at(rbox(0.23, 0.15, 0.36, c), 0, 0.01, 0.05));
            f.add(at(new THREE.Mesh(G.box(0.235, 0.045, 0.37), it.style === 'neon' ? glow(c2) : toon(c2)), 0, -0.055, 0.05));
            if (it.style === 'championes' || it.style === 'neon') f.add(at(new THREE.Mesh(G.box(0.24, 0.025, 0.14), it.style === 'neon' ? glow(c2) : toon(c2)), 0, 0.03, 0.02, 0.5, 0, 0));
        }
    });
}

function buildAbrigo(it, body, arms, torsoIt) {
    const c = it.color, c2 = it.color2;
    if (it.style === 'poncho') {
        const tex = stripeTex(c, c2, 5);
        const p = part(G.cyl(0.2, 0.7, 0.62, true), c, { map: tex, side: THREE.DoubleSide, ow: 0.02 });
        at(p, 0, 1.05, 0, 0, 0, 0, 1, 1, 0.82); body.add(p);
        body.add(at(part(G.sph(0.46, 0, Math.PI * 2, 0, Math.PI * 0.5), c, { map: tex, side: THREE.DoubleSide, ow: 0.02 }), 0, 1.18, 0, 0, 0, 0, 1, 0.42, 0.82));
        body.add(at(new THREE.Mesh(G.tor(0.7, 0.025), toon(c2)), 0, 0.74, 0, Math.PI / 2, 0, 0, 1, 0.82, 1));
        body.add(at(new THREE.Mesh(G.tor(0.15, 0.04), toon(c2)), 0, 1.35, 0, Math.PI / 2, 0, 0, 1, 0.85, 1));
        arms.forEach(a => a.sh.visible = true);
        return;
    }
    if (it.style === 'chaleco' || it.style === 'tactico') {
        shell(body, c, it.style === 'tactico' ? 0.335 : 0.322);
        body.add(at(new THREE.Mesh(G.box(0.08, 0.52, 0.02), toon(torsoIt ? torsoIt.color : '#2F5D9E')), 0, 1.02, 0.27));
        if (it.style === 'tactico') {
            [-0.15, 0, 0.15].forEach(x => body.add(at(rbox(0.12, 0.14, 0.08, c2), x, 0.88, 0.27)));
            [-1, 1].forEach(sd => body.add(at(new THREE.Mesh(G.box(0.08, 0.5, 0.02), toon(c2)), sd * 0.16, 1.12, 0.272, 0, 0, sd * 0.15)));
            body.add(at(rbox(0.2, 0.1, 0.06, c2), -0.13, 1.17, 0.29));
        } else [1.12, 1.0, 0.88].forEach(y => body.add(at(new THREE.Mesh(G.sph(0.018), metal(c2)), 0.06, y, 0.285)));
        return;
    }
    // campera, bomber, levita
    const puffy = it.style === 'bomber';
    shell(body, c, puffy ? 0.345 : 0.325);
    sleeves(arms, c, true, puffy ? 0.115 : 0.105);
    body.add(at(new THREE.Mesh(G.box(0.02, 0.58, 0.02), it.style === 'bomber' ? glow(c2) : metal(c2)), 0, 1.0, 0.285));
    body.add(at(part(G.cyl(0.17, 0.2, 0.1, true), c, { side: THREE.DoubleSide }), 0, 1.36, 0, 0, 0, 0, 1, 1, 0.85));
    if (puffy) {
        [0.8, 1.2].forEach(y => body.add(at(new THREE.Mesh(G.tor(0.335, 0.02), glow(c2)), 0, y, 0, Math.PI / 2, 0, 0, 1, 0.8, 1)));
        arms.forEach(a => a.el.add(at(new THREE.Mesh(G.tor(0.1, 0.018), glow(c2)), 0, -0.23, 0, Math.PI / 2, 0, 0)));
    }
    if (it.style === 'levita') {
        [-1, 1].forEach(sd => body.add(at(part(G.box(0.24, 0.42, 0.04), c), sd * 0.14, 0.58, -0.2, 0.15, 0, 0)));
        [1.1, 0.95].forEach(y => [-1, 1].forEach(sd => body.add(at(new THREE.Mesh(G.sph(0.022), metal(c2)), sd * 0.08, y, 0.29))));
    }
}

function buildConjunto(it, body, arms, legs, head, skin, refs) {
    const c = it.color, c2 = it.color2;
    if (it.style === 'vestido') {
        shell(body, c); sleeves(arms, c, false);
        const sk = part(G.cyl(0.3, 0.6, 0.62, true), c, { side: THREE.DoubleSide, ow: 0.02 });
        at(sk, 0, 0.55, 0, 0, 0, 0, 1, 1, 0.85); body.add(sk);
        body.add(at(new THREE.Mesh(G.tor(0.59, 0.03), toon(c2)), 0, 0.26, 0, Math.PI / 2, 0, 0, 1, 0.85, 1));
        body.add(at(new THREE.Mesh(G.tor(0.31, 0.025), toon(c2)), 0, 0.85, 0, Math.PI / 2, 0, 0, 1, 0.8, 1));
        return;
    }
    if (it.style === 'futbolero') {
        buildTorso({ style: 'camiseta', color: c, color2: '#FFFFFF' }, body, arms);
        buildLegs({ style: 'short', color: c2, color2: c }, body, legs);
        legs.forEach(h => { h.add(at(part(G.cyl(0.13, 0.12, 0.28), '#FFFFFF'), 0, -0.56, 0)); h.add(at(new THREE.Mesh(G.tor(0.13, 0.02), toon(c)), 0, -0.43, 0, Math.PI / 2, 0, 0)); });
        return;
    }
    if (it.style === 'ninja') {
        buildTorso({ style: 'traje', color: c, color2: c2 }, body, arms);
        buildLegs({ style: 'pantalon', color: c, color2: c2 }, body, legs);
        body.add(at(new THREE.Mesh(G.tor(0.31, 0.04), toon(c2)), 0, 0.86, 0, Math.PI / 2, 0, 0, 1, 0.8, 1));
        head.add(at(part(G.sph(0.445, Math.PI * 0.1, Math.PI * 0.8, Math.PI * 0.52, Math.PI * 0.38), c, { outline: false, side: THREE.DoubleSide }), 0, 0, 0, 0, 0, 0, 1, 1.02, 0.97));
        head.add(at(new THREE.Mesh(G.tor(0.43, 0.035), toon(c2)), 0, 0.2, 0, Math.PI / 2 - 0.15, 0, 0, 1, 0.95, 1));
        const tails = new THREE.Group(); tails.position.set(0.05, 0.22, -0.43); head.add(tails);
        [-0.25, 0.25].forEach(a => tails.add(at(new THREE.Mesh(G.box(0.06, 0.38, 0.015), toon(c2)), a * 0.3, -0.18, 0, 0.3, 0, a)));
        refs.flutter.push(tails);
        return;
    }
    if (it.style === 'astronauta') {
        buildTorso({ style: 'traje', color: c, color2: c2 }, body, arms);
        buildLegs({ style: 'pantalon', color: c, color2: c2 }, body, legs);
        chestDecal(body, sunDecal('#F3C64F', '#0F2342', 0.14), 1.12, 0.27);
        body.add(at(rbox(0.5, 0.55, 0.22, '#D9DDE3'), 0, 1.02, -0.3));
        head.add(at(new THREE.Mesh(G.sph(0.58), new THREE.MeshPhongMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.22, shininess: 120, specular: 0xffffff, depthWrite: false })), 0, 0.02, 0));
        head.add(at(new THREE.Mesh(G.tor(0.42, 0.05), toon(c2)), 0, -0.4, 0, Math.PI / 2, 0, 0));
        return;
    }
    // armadura (legendaria)
    buildTorso({ style: 'traje', color: '#3A2A10', color2: c2 }, body, arms);
    buildLegs({ style: 'pantalon', color: '#3A2A10', color2: c2 }, body, legs);
    shell(body, c, 0.33, { mat: metal(c) });
    chestDecal(body, sunDecal(c2, null, 0.22), 1.05, 0.275);
    arms.forEach(a => { a.sh.add(at(part(G.sph(0.17, 0, Math.PI * 2, 0, Math.PI / 2), c, { mat: metal(c) }), 0, 0.02, 0, 0, 0, 0, 1, 0.8, 1)); a.el.add(at(part(G.cyl(0.1, 0.11, 0.18), c, { mat: metal(c) }), 0, -0.17, 0)); });
    legs.forEach(h => h.add(at(part(G.cyl(0.14, 0.15, 0.3), c, { mat: metal(c) }), 0, -0.52, 0.01)));
    body.add(at(new THREE.Mesh(G.tor(0.33, 0.03), glow(c2)), 0, 0.84, 0, Math.PI / 2, 0, 0, 1, 0.8, 1));
}

function buildCuello(it, body, head) {
    const c = it.color, c2 = it.color2;
    if (it.style === 'bufanda') {
        body.add(at(part(G.tor(0.14, 0.06), c, { map: stripeTex(c, c2, 4, true) }), 0, 1.36, 0, Math.PI / 2, 0, 0));
        body.add(at(part(G.box(0.1, 0.32, 0.04), c), 0.1, 1.17, 0.25, 0.1, 0, 0.1));
    } else if (it.style === 'bandana') {
        head.add(at(part(G.sph(0.448, Math.PI * 0.12, Math.PI * 0.76, Math.PI * 0.53, Math.PI * 0.36), c, { map: stripeTex(c, c2, 7, false), side: THREE.DoubleSide, outline: false }), 0, 0, 0, 0, 0, 0, 1, 1.02, 0.97));
        body.add(at(part(G.cone(0.2, 0.2), c), 0, 1.24, 0.12, Math.PI + 0.3, 0, 0, 1, 1, 0.4));
    } else if (it.style === 'cadena') {
        body.add(at(new THREE.Mesh(G.tor(0.17, 0.018), metal(c)), 0, 1.28, 0.06, Math.PI / 2 - 0.5, 0, 0));
        body.add(at(part(G.cyl(0.05, 0.05, 0.02), c, { mat: metal(c) }), 0, 1.15, 0.26, Math.PI / 2, 0, 0));
    } else {
        body.add(at(part(G.cone(0.17, 0.26), c), 0, 1.24, 0.2, Math.PI, 0, 0, 1, 1, 0.45));
        body.add(at(part(G.sph(0.05), c2), 0, 1.33, 0.22));
    }
}

function buildOjos(it, head) {
    const c = it.color, c2 = it.color2;
    if (it.style === 'visor') {
        head.add(at(new THREE.Mesh(G.cyl(0.445, 0.445, 0.14, true, -Math.PI * 0.32 + Math.PI / 2, Math.PI * 0.64), new THREE.MeshBasicMaterial({ color: new THREE.Color(c2), transparent: true, opacity: 0.55, side: THREE.DoubleSide })), 0, 0.04, 0, 0, Math.PI, 0, 1, 1, 0.95));
        head.add(at(new THREE.Mesh(G.tor(0.445, 0.015, Math.PI * 0.64), glow(c2)), 0, 0.115, 0, Math.PI / 2, 0, Math.PI * 0.18, 1, 0.95, 1));
        return;
    }
    if (it.style === 'antifaz') {
        head.add(at(part(G.cyl(0.43, 0.43, 0.13, true, -Math.PI * 0.35 + Math.PI / 2, Math.PI * 0.7), c, { side: THREE.DoubleSide, outline: false }), 0, 0.05, 0, 0, Math.PI, 0, 1, 1, 0.94));
        return;
    }
    [-1, 1].forEach(sd => {
        if (it.style === 'lentes_sol') head.add(at(part(G.cyl(0.09, 0.09, 0.02), c), sd * 0.15, 0.04, 0.41, Math.PI / 2, 0, 0, 1.15, 1, 0.9));
        else head.add(at(new THREE.Mesh(G.tor(0.085, 0.017), toon(c)), sd * 0.15, 0.04, 0.4));
    });
    head.add(at(new THREE.Mesh(G.cap(0.012, 0.08), toon(c)), 0, 0.06, 0.42, 0, 0, Math.PI / 2));
}

function buildCabeza(it, head) {
    const c = it.color, c2 = it.color2;
    const g = new THREE.Group(); head.add(g);
    switch (it.style) {
        case 'galera':
            g.add(at(part(G.cyl(0.58, 0.58, 0.03), c), 0, 0.33, 0));
            g.add(at(part(G.cyl(0.31, 0.33, 0.6), c), 0, 0.64, 0));
            g.add(at(new THREE.Mesh(G.cyl(0.335, 0.335, 0.08), toon(c2)), 0, 0.4, 0)); break;
        case 'gorra':
            g.add(at(part(G.sph(0.455, 0, Math.PI * 2, 0, Math.PI / 2), c), 0, 0.08, 0));
            g.add(at(part(G.cyl(0.32, 0.32, 0.03, false, -Math.PI / 2, Math.PI), c2), 0, 0.1, 0.22, -0.12, 0, 0, 1, 1, 1.1));
            g.add(at(part(G.sph(0.05), c2), 0, 0.54, 0)); break;
        case 'boina':
            g.add(at(part(G.sph(0.5), c), 0.04, 0.3, -0.02, 0, 0, -0.15, 1, 0.38, 1)); g.add(at(part(G.sph(0.04), c), 0, 0.5, 0)); break;
        case 'laureles':
            for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 1.7 + Math.PI * 0.65; g.add(at(new THREE.Mesh(G.sph(0.06), metal(c)), Math.cos(a) * 0.45, 0.2, Math.sin(a) * 0.45, 0, -a, 0.6, 1.6, 0.6, 0.6)); } break;
        case 'casco':
            g.add(at(part(G.sph(0.49, 0, Math.PI * 2, 0, Math.PI * 0.46), c), 0, 0.04, -0.02));
            g.add(at(part(G.tor(0.47, 0.035), c2), 0, 0.1, -0.02, Math.PI / 2, 0, 0));
            [-1, 1].forEach(sd => g.add(at(rbox(0.1, 0.22, 0.2, c), sd * 0.46, -0.05, -0.02)));
            g.add(at(new THREE.Mesh(G.box(0.08, 0.08, 0.08), glow('#7CFF6B')), 0.2, 0.35, 0.33)); break;
        case 'gorro':
            g.add(at(part(G.sph(0.46, 0, Math.PI * 2, 0, Math.PI * 0.5), c, { map: stripeTex(c, c2, 5, true) }), 0, 0.12, 0, 0, 0, 0, 1, 1.15, 1));
            g.add(at(part(G.tor(0.43, 0.06), c2), 0, 0.14, 0, Math.PI / 2, 0, 0));
            g.add(at(part(G.sph(0.12), c2), 0, 0.68, 0)); break;
        case 'auriculares':
            g.add(at(part(G.tor(0.47, 0.035, Math.PI), c), 0, 0.02, 0));
            [-1, 1].forEach(sd => { g.add(at(part(G.cyl(0.14, 0.14, 0.1), c), sd * 0.46, -0.02, 0, 0, 0, Math.PI / 2)); g.add(at(new THREE.Mesh(G.tor(0.12, 0.018), glow(c2)), sd * 0.52, -0.02, 0, 0, Math.PI / 2, 0)); });
            g.add(at(part(G.cap(0.02, 0.18), c), 0.4, -0.18, 0.18, 0.9, 0, -0.3)); break;
        case 'corona':
            g.add(at(part(G.cyl(0.3, 0.28, 0.12, true), c, { mat: metal(c), side: THREE.DoubleSide }), 0, 0.4, 0));
            for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; g.add(at(new THREE.Mesh(G.cone(0.05, 0.16), metal(c)), Math.cos(a) * 0.29, 0.53, Math.sin(a) * 0.29)); }
            g.add(at(new THREE.Mesh(G.sph(0.045), glow(c2)), 0, 0.42, 0.3)); break;
        default: // sombrero gaucho
            g.add(at(part(G.cyl(0.72, 0.72, 0.035), c), 0, 0.3, 0));
            g.add(at(part(G.cyl(0.33, 0.36, 0.26), c), 0, 0.45, 0));
            g.add(at(new THREE.Mesh(G.cyl(0.365, 0.365, 0.06), toon(c2)), 0, 0.36, 0));
    }
}

function buildEspalda(it, body, refs) {
    const c = it.color, c2 = it.color2;
    const g = at(new THREE.Group(), 0, 1.05, -0.24); body.add(g);
    if (it.style === 'capa') {
        const geo = new THREE.PlaneGeometry(0.75, 1.15, 6, 10);
        const pos = geo.attributes.position;
        for (let i = 0; i < pos.count; i++) { const x = pos.getX(i); pos.setZ(i, -Math.cos(x * 2.2) * 0.12); }
        geo.computeVertexNormals();
        const cape = part(geo, c, { side: THREE.DoubleSide, ow: 0.015 });
        const pivot = at(new THREE.Group(), 0, 0.28, 0); g.add(pivot);
        pivot.add(at(cape, 0, -0.58, -0.04));
        g.add(at(new THREE.Mesh(G.cyl(0.035, 0.035, 0.5), metal(c2)), 0, 0.28, 0.02, 0, 0, Math.PI / 2));
        refs.flutter.push(pivot);
    } else if (it.style === 'alas') {
        [-1, 1].forEach(sd => {
            const wing = new THREE.Group(); wing.position.set(sd * 0.08, 0.15, -0.04); g.add(wing);
            for (let i = 0; i < 5; i++) wing.add(at(part(G.sph(0.5), i % 2 ? c : c2, { ow: 0.03 }), sd * (0.3 + i * 0.07), 0.15 - i * 0.12, -0.02 * i, 0, 0, sd * (0.5 - i * 0.18), 0.55 - i * 0.04, 0.12, 0.05));
            wing.userData.side = sd; refs.spin.push(wing);
        });
    } else if (it.style === 'jetpack') {
        [-1, 1].forEach(sd => {
            g.add(at(part(G.cyl(0.11, 0.11, 0.5), c), sd * 0.14, 0, -0.08));
            g.add(at(part(G.cone(0.11, 0.14), c2), sd * 0.14, 0.32, -0.08));
            const fl = at(new THREE.Mesh(G.cone(0.08, 0.3), glow('#FF9A1F', 1.3)), sd * 0.14, -0.4, -0.08, Math.PI, 0, 0);
            g.add(fl); refs.flames.push(fl);
        });
        g.add(at(rbox(0.22, 0.4, 0.12, c2), 0, 0, -0.02));
    } else { // mochila
        g.add(at(rbox(0.48, 0.55, 0.26, c), 0, -0.05, -0.08));
        g.add(at(rbox(0.36, 0.2, 0.08, c2), 0, -0.15, -0.22));
        [-1, 1].forEach(sd => body.add(at(new THREE.Mesh(G.box(0.07, 0.5, 0.02), toon(c2)), sd * 0.17, 1.05, 0.268)));
    }
}

function buildAccesorio(it, armR, armL, body, refs) {
    const c = it.color, c2 = it.color2;
    const h = armR.hand;
    refs.holding = it.style;
    switch (it.style) {
        case 'mate':
            h.add(at(part(G.sph(0.11), c), 0, -0.02, 0.1, 0, 0, 0, 1, 1.15, 1));
            h.add(at(new THREE.Mesh(G.cyl(0.07, 0.07, 0.01), toon('#6E8B3D')), 0, 0.09, 0.1));
            h.add(at(new THREE.Mesh(G.cyl(0.012, 0.012, 0.28), metal(c2)), 0.03, 0.18, 0.1, 0, 0, -0.25)); break;
        case 'bandera': {
            h.add(at(new THREE.Mesh(G.cyl(0.02, 0.02, 1.3), metal('#C9CED6')), 0, 0.45, 0));
            const flag = at(sunDecal(c2, c, 0.5), 0.27, 0.92, 0); flag.scale.set(1, 0.65, 1);
            h.add(flag); refs.flutter.push(flag); break;
        }
        case 'guitarra': {
            const gt = at(new THREE.Group(), -0.05, 0.05, 0.22, 0, 0, 0.9); h.add(gt);
            gt.add(at(part(G.cyl(0.2, 0.2, 0.08), c), 0, -0.12, 0, Math.PI / 2, 0, 0, 1, 1, 1.3));
            gt.add(at(part(G.cyl(0.15, 0.15, 0.08), c), 0, 0.1, 0, Math.PI / 2, 0, 0));
            gt.add(at(part(G.box(0.07, 0.6, 0.04), c2), 0, 0.45, 0));
            gt.add(at(new THREE.Mesh(G.box(0.02, 0.6, 0.01), glow('#FFFFFF')), 0, 0.3, 0.05)); break;
        }
        case 'tambor':
            h.add(at(part(G.cyl(0.18, 0.12, 0.55, false), c, { map: stripeTex(c, c2, 8, true) }), 0.05, 0, 0.18, 0, 0, 0.2));
            h.add(at(new THREE.Mesh(G.cyl(0.185, 0.185, 0.02), toon('#F2E6C4')), 0.0, 0.28, 0.18, 0, 0, 0.2)); break;
        case 'pelota':
            h.add(at(part(G.sph(0.17), '#FFFFFF', { map: ballTex() }), 0, 0.02, 0.15)); break;
        case 'trofeo':
            h.add(at(part(G.cyl(0.14, 0.05, 0.22, false), c, { mat: metal(c) }), 0, 0.18, 0.1));
            h.add(at(part(G.cyl(0.08, 0.1, 0.06), c2), 0, 0.03, 0.1));
            [-1, 1].forEach(sd => h.add(at(new THREE.Mesh(G.tor(0.06, 0.012), metal(c)), sd * 0.15, 0.2, 0.1))); break;
        default: break;
    }
}

function buildEfecto(it, root, refs) {
    const c = new THREE.Color(it.color), c2 = new THREE.Color(it.color2);
    const n = it.style === 'chispas' ? 70 : 110;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, r = 0.7 + Math.random() * 0.35, y = Math.random() * 2.3;
        pos.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3);
        const cc = i % 2 ? c : c2; col.set([cc.r, cc.g, cc.b], i * 3);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: it.style === 'chispas' ? 0.05 : 0.07, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false }));
    root.add(pts);
    const ring = new THREE.Mesh(G.tor(0.75, 0.03), glow(it.color, 1.5)); ring.rotation.x = Math.PI / 2; ring.position.y = 0.03; root.add(ring);
    refs.effect = { pts, ring, rise: it.style !== 'aura' };
}

// ---------- Poses y animación ----------
function applyPose(r, t) {
    const L = r.armL, R = r.armR;
    const set = (a, z, x = 0, ez = 0, ex = 0) => { a.sh.rotation.set(x, 0, z); a.el.rotation.set(ex, 0, ez); };
    let pose = r.anim === 'saludar' ? 'saludo' : r.anim === 'baile' ? 'baile' : r.pose;
    set(L, -0.14); set(R, 0.14);
    if (pose === 'cintura') { set(L, -0.75, 0, 1.75); set(R, 0.75, 0, -1.75); }
    if (pose === 'saludo') { set(R, 2.55 + (r.anim === 'saludar' ? Math.sin(t * 7) * 0.25 : 0), 0, -0.35 + (r.anim === 'saludar' ? Math.sin(t * 7) * 0.3 : 0)); }
    if (pose === 'festejo') { set(L, -2.7, 0, 0.2); set(R, 2.7, 0, -0.2); }
    if (pose === 'baile') { const s = Math.sin(t * 6); set(L, -1.2 - s * 0.6, 0, 1.2); set(R, 1.2 - s * 0.6, 0, -1.2); }
    if (r.holding && !['saludo', 'festejo', 'baile'].includes(pose)) {
        if (r.holding === 'guitarra') { set(R, 0.5, -0.9, -1.2, -0.3); set(L, -0.25, -0.9, 1.3, -0.9); }
        else if (r.holding === 'bandera') set(R, 0.3, -0.2, 0, -0.6);
        else set(R, 0.2, -0.6, 0, -1.2);
    }
    const legs = [r.legL, r.legR];
    legs.forEach(l => l.rotation.set(0, 0, 0));
    r.body.position.y = 0; r.body.rotation.set(0, 0, 0); r.body.scale.set(1, 1, 1);
    if (r.anim === 'respirar' || r.anim === 'none') r.body.scale.y = 1 + Math.sin(t * 2.2) * (r.anim === 'respirar' ? 0.012 : 0.005);
    if (r.anim === 'saltar') { const j = Math.max(0, Math.sin(t * 4.5)); r.body.position.y = j * 0.35; legs.forEach((l, i) => l.rotation.x = j * (i ? 0.3 : -0.3)); }
    if (r.anim === 'candombe') { r.body.rotation.z = Math.sin(t * 5) * 0.08; r.body.position.y = Math.abs(Math.sin(t * 5)) * 0.05; legs.forEach((l, i) => l.rotation.x = Math.sin(t * 5 + i * Math.PI) * 0.3); }
    if (r.anim === 'baile') { r.body.rotation.y = Math.sin(t * 3) * 0.25; r.body.position.y = Math.abs(Math.sin(t * 6)) * 0.08; legs.forEach((l, i) => l.rotation.z = Math.sin(t * 6 + i * Math.PI) * 0.15); }
    if (r.head) r.head.rotation.y = Math.sin(t * 0.7) * 0.12;
    const blink = (t % 4) < 0.12 ? 0.1 : 1;
    r.blink.forEach(e => e.scale.y = blink);
    r.flutter.forEach((f, i) => { f.rotation.x = 0.08 + Math.sin(t * 3 + i) * 0.08; });
    r.spin.forEach(w => { w.rotation.y = w.userData.side * (0.35 + Math.sin(t * 3) * 0.25); });
    r.flames.forEach((f, i) => { f.scale.y = 0.8 + Math.abs(Math.sin(t * 20 + i * 3)) * 0.5; });
    if (r.effect) {
        r.effect.pts.rotation.y = t * 0.6;
        r.effect.ring.scale.setScalar(1 + Math.sin(t * 3) * 0.04);
        if (r.effect.rise) { const p = r.effect.pts.geometry.attributes.position; for (let i = 0; i < p.count; i++) { let y = p.getY(i) + 0.008; if (y > 2.4) y = 0; p.setY(i, y); } p.needsUpdate = true; }
    }
}

function disposeTree(obj) {
    obj.traverse(o => {
        if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose();
        if (o.material) [].concat(o.material).forEach(m => { if (!m.userData.keep) m.dispose(); });
    });
}

// ---------- Escena ----------
function makeScene(bgId) {
    const scene = new THREE.Scene();
    const lb = lobby(bgId);
    scene.background = lb.tex;
    scene.add(lb.group);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.1));
    const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(2.5, 4, 4); scene.add(key);
    const rim = new THREE.DirectionalLight(0x9fd0ff, 1.6); rim.position.set(-3, 2.5, -3); scene.add(rim);
    const fill = new THREE.DirectionalLight(0xfff0d8, 0.6); fill.position.set(-3, 1, 3); scene.add(fill);
    return { scene, lobby: lb.group };
}
function makeCamera(aspect) {
    const cam = new THREE.PerspectiveCamera(28, aspect, 0.1, 50);
    cam.position.set(0, 1.25, 6.2); cam.lookAt(0, 1.02, 0);
    return cam;
}

// Vista interactiva (editor): arrastrar para girar
function mount(container, ch, opts = {}) {
    if (!supported) return null;
    const w = opts.w || container.clientWidth || 300, h = opts.h || Math.round(w * 1.4);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(w, h);
    renderer.domElement.style.cssText = 'display:block;width:100%;height:auto;touch-action:pan-y;cursor:grab;border-radius:1rem';
    container.innerHTML = ''; container.appendChild(renderer.domElement);
    const cam = makeCamera(w / h);
    let S = null, refs = null, yaw = 0.35, vel = 0, dragging = false, lastX = 0, alive = true;
    function setChar(c, override) {
        if (refs) { S.scene.remove(refs.root); disposeTree(refs.root); }
        const bgId = (c && c.bg) || 'cielo';
        if (!S || S.bgId !== bgId) { if (S) disposeTree(S.lobby); S = makeScene(bgId); S.bgId = bgId; }
        refs = build(c, override); S.scene.add(refs.root);
        refs.root.rotation.y = yaw; applyPose(refs, 0.6);
        renderer.render(S.scene, cam);     // primer cuadro inmediato
    }
    setChar(ch, opts.override);
    const el = renderer.domElement;
    el.addEventListener('pointerdown', e => { dragging = true; lastX = e.clientX; el.setPointerCapture(e.pointerId); el.style.cursor = 'grabbing'; });
    el.addEventListener('pointermove', e => { if (!dragging) return; const dx = e.clientX - lastX; lastX = e.clientX; yaw += dx * 0.012; vel = dx * 0.012; });
    const up = () => { dragging = false; el.style.cursor = 'grab'; };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    const clock = new THREE.Clock();
    (function loop() {
        if (!alive) return;
        if (!document.body.contains(el)) { destroy(); return; }
        if (el.offsetParent === null) { requestAnimationFrame(loop); return; }   // oculto: no dibujar
        const t = clock.getElapsedTime();
        if (!dragging) { yaw += vel; vel *= 0.94; }
        if (refs) { refs.root.rotation.y = yaw; applyPose(refs, t); }
        renderer.render(S.scene, cam);
        requestAnimationFrame(loop);
    })();
    function destroy() { alive = false; if (refs) disposeTree(refs.root); renderer.dispose(); }
    return { setChar, destroy, spin(d) { vel = d; } };
}

// Imagen fija (tarjetas de la tienda, miniaturas)
let snapR = null;
const snapCache = new Map();
function snapshot(ch, override, w = 240, h = 336) {
    if (!supported) return null;
    const key = JSON.stringify([ch, override, w, h, override && Object.values(override).map(c => resolver(c))]);
    if (snapCache.has(key)) return snapCache.get(key);
    if (!snapR) { snapR = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); snapR.setPixelRatio(1); }
    snapR.setSize(w, h);
    const S = makeScene(ch && ch.bg);
    const refs = build(ch, override);
    refs.root.rotation.y = 0.4;
    applyPose(refs, 0.6);
    S.scene.add(refs.root);
    snapR.render(S.scene, makeCamera(w / h));
    const url = snapR.domElement.toDataURL('image/png');
    disposeTree(refs.root); disposeTree(S.lobby);
    if (snapCache.size > 200) snapCache.clear();
    snapCache.set(key, url);
    return url;
}

window.Rod3D = {
    supported, mount, snapshot,
    setResolver(fn) { resolver = fn; snapCache.clear(); }
};
window.dispatchEvent(new Event('rod3d-ready'));

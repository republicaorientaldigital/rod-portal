// =====================================================================
// R.O.D. · Personaje 3D estilo bloques (three.js, sin modelos externos)
//
// Todo se arma por código: cuerpo articulado de cajas redondeadas y ropa
// dibujada en canvas (costuras, bolsillos, pliegues, estampas) más piezas 3D
// (sombreros, calzado, mochila…). Usa los mismos estilos, colores y opciones
// guardadas que el personaje anterior: nadie pierde sus prendas.
// Se importa recién al abrir el personaje o la tienda. API: window.Rod3D.
// =====================================================================
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const SKINS = { s1: '#F5D7C3', s2: '#EAC0A0', s3: '#D9A27E', s4: '#B97F5A', s5: '#8D5A3B', s6: '#5E3A26' };
const HAIRC = { h1: '#2B1B12', h2: '#5A3A22', h3: '#A0612E', h4: '#D9B25F', h5: '#B5B5B5', h6: '#B03A2E', h7: '#6CB4EE', h8: '#F3C64F' };
const REQUIRED = { torso: 'free:remera_azul', piernas: 'free:jean', pies: 'free:zap_blancas' };
const BG = {
    cielo: { top: '#7CC6FF', bottom: '#E4F5FF', floor: '#6FB35A', rim: '#FFFFFF' },
    noche: { top: '#050B16', bottom: '#1C3560', floor: '#18294A', rim: '#6CB4EE', stars: true },
    campo: { top: '#9BD7FF', bottom: '#E9F7D8', floor: '#4E8A3A', rim: '#F3C64F' },
    rambla: { top: '#8FD0FF', bottom: '#F2E6C4', floor: '#E2CF98', rim: '#2E86C1' },
    estadio: { top: '#0E1A2E', bottom: '#2C5F2D', floor: '#3F8F3F', rim: '#FFFFFF', stars: true },
    carnaval: { top: '#2B1240', bottom: '#6A2C91', floor: '#3D1A57', rim: '#F3C64F', confetti: true },
    sol: { top: '#AA8722', bottom: '#FFF1B0', floor: '#D4AF37', rim: '#FFFFFF', rays: true }
};
// Animación base según pose/animación elegidas
function baseClip(ch) {
    const a = ch.anim || 'none';
    const byAnim = { saludar: 'wave', caminar: 'walk', saltar: 'jump', baile: 'dance', candombe: 'candombe' };
    if (byAnim[a]) return byAnim[a];
    return { cintura: 'pose_cintura', festejo: 'pose_festejo', saludo: 'wave' }[ch.pose] || 'idle';
}

let resolver = () => null;
const QKEY = 'rod3d_quality';
const supported = (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } })();
function quality() {
    try { const q = localStorage.getItem(QKEY); if (q) return q; } catch (e) { }
    const slow = (navigator.hardwareConcurrency || 4) <= 4 || /Android|iPhone|iPad/i.test(navigator.userAgent);
    return slow ? 'baja' : 'alta';
}

// ---------- Texturas dibujadas ----------
const texCache = new Map();
function canvasTex(key, w, h, draw) {
    if (texCache.has(key)) return texCache.get(key);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData.keep = true;
    texCache.set(key, t); return t;
}
function bgTexture(bg) {
    return canvasTex(`bg:${bg.top}:${bg.bottom}:${!!bg.stars}:${!!bg.confetti}:${!!bg.rays}`, 256, 512, (x, w, h) => {
        const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, bg.top); gr.addColorStop(1, bg.bottom);
        x.fillStyle = gr; x.fillRect(0, 0, w, h);
        if (bg.rays) { x.save(); x.translate(w / 2, h * 0.4); x.fillStyle = 'rgba(255,255,255,.2)'; for (let i = 0; i < 18; i++) { x.rotate(Math.PI / 9); x.beginPath(); x.moveTo(-10, 0); x.lineTo(0, -600); x.lineTo(10, 0); x.fill(); } x.restore(); }
        if (bg.stars) for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(255,255,255,${0.3 + (i % 5) / 7})`; x.fillRect((i * 97) % w, (i * 61) % (h * 0.7), 2, 2); }
        if (bg.confetti) for (let i = 0; i < 80; i++) { x.fillStyle = ['#F3C64F', '#E74C3C', '#6CB4EE', '#2ECC71', '#F39C12'][i % 5]; x.beginPath(); x.arc((i * 53) % w, (i * 37) % h, 2 + (i % 3), 0, 7); x.fill(); }
    });
}
const ballTex = () => canvasTex('ball', 256, 128, (x, w, h) => {
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.fillStyle = '#111';
    [[40, 40], [120, 70], [200, 35], [80, 105], [170, 110], [240, 85], [10, 95]].forEach(([a, b]) => { x.beginPath(); for (let i = 0; i < 5; i++) { const t = i / 5 * Math.PI * 2; x.lineTo(a + Math.cos(t) * 15, b + Math.sin(t) * 15); } x.fill(); });
});

// ---------- Pinceles para la ropa ----------
const envByRenderer = new WeakMap();
const TAU = Math.PI * 2;
const shade = (hex, k) => { const n = parseInt(String(hex).slice(1), 16) || 0, t = k < 0 ? 0 : 255, m = Math.abs(k); return '#' + [16, 8, 0].map(b => Math.round(((n >> b) & 255) * (1 - m) + t * m).toString(16).padStart(2, '0')).join(''); };
const lum = hex => { const n = parseInt(String(hex).slice(1), 16) || 0; return (0.3 * ((n >> 16) & 255) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255)) / 255; };
const rr = (x, a, b, w, h, r) => { x.beginPath(); x.roundRect(a, b, w, h, r); };
const line = (x, pts, col, w = 3, dash) => { x.save(); x.strokeStyle = col; x.lineWidth = w; x.lineCap = 'round'; x.lineJoin = 'round'; if (dash) x.setLineDash(dash); x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.stroke(); x.restore(); };
const poly = (x, pts, col) => { x.fillStyle = col; x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.closePath(); x.fill(); };
const S = 256;
// tela: color, trama fina, pliegues suaves y sombra abajo
function cloth(x, col, folds = 1, y0 = 0, h = S) {
    x.fillStyle = col; x.fillRect(0, y0, S, h);
    x.save(); x.beginPath(); x.rect(0, y0, S, h); x.clip();
    x.globalAlpha = 0.05; x.fillStyle = '#000'; for (let i = 0; i < S; i += 4) x.fillRect(0, i, S, 1);
    x.fillStyle = '#fff'; for (let i = 0; i < S; i += 4) x.fillRect(i, y0, 1, h);
    x.globalAlpha = 0.07 * folds; x.lineCap = 'round';
    [[30, 200, 84, 150], [226, 200, 172, 150], [20, 110, 62, 92], [236, 110, 194, 92], [96, 236, 128, 206], [150, 240, 176, 196]].forEach(([a, b, c, d], i) => { x.strokeStyle = i % 2 ? '#fff' : '#000'; x.lineWidth = 7; x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo((a + c) / 2 + 8, (b + d) / 2 + 12, c, d); x.stroke(); });
    x.globalAlpha = 1; const g = x.createLinearGradient(0, y0, 0, y0 + h); g.addColorStop(0, 'rgba(255,255,255,.10)'); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.22)'); x.fillStyle = g; x.fillRect(0, y0, S, h);
    x.restore();
}
const stitch = (x, pts, col) => line(x, pts, col, 2.5, [7, 6]);
function sun(x, cx, cy, r, col, face) {
    x.save(); x.translate(cx, cy); x.fillStyle = col;
    for (let i = 0; i < 16; i++) { x.rotate(TAU / 16); x.beginPath(); x.moveTo(-r * 0.16, -r * 0.55); x.lineTo(0, -r * (i % 2 ? 0.86 : 1)); x.lineTo(r * 0.16, -r * 0.55); x.fill(); }
    x.beginPath(); x.arc(0, 0, r * 0.52, 0, TAU); x.fill();
    if (face) { x.fillStyle = face; [-0.18, 0.18].forEach(a => { x.beginPath(); x.arc(a * r, -r * 0.08, r * 0.06, 0, TAU); x.fill(); }); x.strokeStyle = face; x.lineWidth = r * 0.07; x.beginPath(); x.arc(0, r * 0.06, r * 0.2, 0.3, Math.PI - 0.3); x.stroke(); }
    x.restore();
}
const txt = (x, s, cx, cy, size, col, stroke) => { x.font = `900 ${size}px Inter,Arial,sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; if (stroke) { x.lineJoin = 'round'; x.strokeStyle = stroke; x.lineWidth = size * 0.16; x.strokeText(s, cx, cy); } x.fillStyle = col; x.fillText(s, cx, cy); };
const rib = (x, y, h, col) => { x.fillStyle = col; x.fillRect(0, y, S, h); x.fillStyle = 'rgba(0,0,0,.2)'; for (let i = 0; i < S; i += 9) x.fillRect(i, y, 3, h); };
const collar = (x, skin, col, v) => { x.fillStyle = skin; x.beginPath(); if (v) { x.moveTo(88, 0); x.lineTo(128, 52); x.lineTo(168, 0); } else x.ellipse(128, 0, 44, 25, 0, 0, Math.PI); x.fill(); x.strokeStyle = col; x.lineWidth = 11; x.beginPath(); if (v) { x.moveTo(84, 0); x.lineTo(128, 56); x.lineTo(172, 0); } else x.ellipse(128, 0, 49, 30, 0, 0, Math.PI); x.stroke(); };
const plaid = (x, a, b) => { x.save(); x.globalAlpha = 0.5; x.fillStyle = b; for (let i = 0; i < S; i += 64) { x.fillRect(i, 0, 26, S); x.fillRect(0, i, S, 26); } x.globalAlpha = 0.55; x.fillStyle = shade(a, 0.6); for (let i = 45; i < S; i += 64) { x.fillRect(i, 0, 4, S); x.fillRect(0, i, S, 4); } x.restore(); };

// Torso: f = 'front' | 'back' | 'side'
function paintTorso(x, f, st, a, b, skin) {
    cloth(x, a); const dk = shade(a, -0.3), front = f === 'front', back = f === 'back';
    const hem = () => stitch(x, [[0, 242], [S, 242]], shade(a, lum(a) > 0.5 ? -0.25 : 0.25));
    if (st === 'camiseta' || st === 'futbolero') {
        x.fillStyle = b; if (f === 'side') { x.fillRect(104, 0, 48, S); x.fillStyle = shade(b, -0.1); x.fillRect(104, 0, 5, S); x.fillRect(147, 0, 5, S); }
        if (front) { collar(x, skin, b, true); sun(x, 182, 78, 23, '#F3C64F'); x.strokeStyle = b; x.lineWidth = 3; rr(x, 158, 52, 48, 54, 10); x.stroke(); txt(x, '10', 128, 150, 62, b, shade(a, -0.35)); }
        if (back) { txt(x, 'ORIENTAL', 128, 48, 30, b, shade(a, -0.35)); txt(x, '10', 128, 140, 122, b, shade(a, -0.35)); } hem();
    } else if (st === 'fundador') {
        x.fillStyle = b; if (f === 'side') x.fillRect(118, 0, 20, S);
        if (front) { collar(x, skin, b); sun(x, 128, 124, 62, b, a); txt(x, 'FUNDADOR', 128, 214, 32, b); }
        if (back) { txt(x, 'R.O.D.', 128, 66, 46, b); txt(x, '100', 128, 150, 92, b, shade(b, -0.5)); sun(x, 128, 222, 20, b); }
    } else if (st === 'buzo' || st === 'hoodie') {
        rib(x, 230, 26, shade(a, -0.18));
        if (front) {
            x.fillStyle = shade(a, -0.22); x.beginPath(); x.ellipse(128, 0, 58, 34, 0, 0, Math.PI); x.fill(); poly(x, [[70, 160], [186, 160], [214, 228], [42, 228]], shade(a, -0.1)); stitch(x, [[70, 160], [42, 226]], shade(a, 0.3)); stitch(x, [[186, 160], [214, 226]], shade(a, 0.3)); stitch(x, [[72, 162], [184, 162]], shade(a, 0.3));
            line(x, [[106, 24], [102, 84]], b, 6); line(x, [[150, 24], [154, 78]], b, 6);
            if (st === 'buzo') txt(x, 'ROD', 128, 118, 58, b, shade(a, -0.4)); else { txt(x, 'ROD', 122, 118, 60, '#FF2BD6'); txt(x, 'ROD', 134, 122, 60, b); x.fillStyle = a; [[60, 104, 90], [96, 126, 100]].forEach(r => x.fillRect(r[0], r[1], r[2], 5)); }
        }
        if (back) { st === 'hoodie' ? (txt(x, 'GG', 122, 130, 96, '#FF2BD6'), txt(x, 'GG', 134, 134, 96, b)) : sun(x, 128, 128, 58, b, a); }
        if (st === 'hoodie' && f === 'side') for (let i = 0; i < 7; i++) { x.fillStyle = i % 2 ? b : '#FF2BD6'; x.fillRect(20 + (i * 53) % 150, 40 + i * 26, 50, 6); }
    } else if (st === 'camisa') {
        plaid(x, a, b); if (front) { collar(x, skin, dk, true); poly(x, [[84, 0], [122, 48], [96, 66], [66, 10]], shade(a, -0.15)); poly(x, [[172, 0], [134, 48], [160, 66], [190, 10]], shade(a, -0.15)); line(x, [[128, 54], [128, S]], dk, 5); [84, 124, 164, 204].forEach(y => { x.fillStyle = '#F7F2E6'; x.beginPath(); x.arc(128, y, 6, 0, TAU); x.fill(); }); rr(x, 164, 90, 52, 56, 6); x.strokeStyle = dk; x.lineWidth = 4; x.stroke(); }
    } else if (st === 'rayas') {
        x.fillStyle = b; for (let i = 34; i < S; i += 52) x.fillRect(0, i, S, 24); cloth_over(x); if (front) collar(x, skin, a); hem();
    } else if (st === 'matera') {
        if (front) { collar(x, skin, dk); mateIcon(x, 128, 132, 1.25, b); txt(x, 'AMARGO', 128, 222, 28, b); } if (back) txt(x, '¿SALE UN MATE?', 128, 90, 26, b); hem();
    } else if (st === 'solcito') {
        if (front) { collar(x, skin, dk); sun(x, 128, 136, 70, b, shade(b, -0.65)); } if (back) txt(x, 'URUGUAY', 128, 80, 42, b, dk); hem();
    } else if (st === 'ninja') {
        if (front) { poly(x, [[0, 0], [66, 0], [150, 150], [150, S], [0, S]], shade(a, 0.06)); line(x, [[62, 0], [152, 156]], b, 11); line(x, [[196, 0], [128, 118]], b, 11); collar(x, skin, a, true); }
        x.fillStyle = b; x.fillRect(0, 186, S, 32); x.fillStyle = shade(b, -0.3); x.fillRect(0, 212, S, 6); if (back) { sun(x, 128, 96, 44, b); }
    } else if (st === 'astronauta') {
        x.fillStyle = b; x.fillRect(0, 214, S, 12); if (front) { rr(x, 62, 84, 132, 88, 14); x.fillStyle = '#5E6A78'; x.fill(); rr(x, 74, 96, 60, 36, 6); x.fillStyle = '#0B2038'; x.fill(); txt(x, 'O2 98%', 104, 115, 15, '#7CF59A'); ['#E74C3C', '#F3C64F', '#2ECC71'].forEach((c, i) => { x.fillStyle = c; x.beginPath(); x.arc(152 + i * 15, 114, 6, 0, TAU); x.fill(); }); txt(x, 'ROD', 128, 152, 24, '#fff'); x.fillStyle = b; x.fillRect(20, 52, 48, 16); sun(x, 206, 58, 17, '#F3C64F'); } if (f === 'side') { x.fillStyle = b; x.fillRect(110, 0, 36, S); }
    } else if (st === 'armadura') {
        metal(x, a, b); if (front) { poly(x, [[26, 14], [230, 14], [206, 134], [128, 170], [50, 134]], shade(a, 0.15)); line(x, [[26, 14], [230, 14], [206, 134], [128, 170], [50, 134], [26, 14]], shade(a, -0.45), 6); sun(x, 128, 82, 44, b, shade(a, -0.5)); } [184, 208, 232].forEach(y => line(x, [[0, y], [128, y + (front ? 14 : 0)], [S, y]], shade(a, -0.45), 5));
    } else if (st === 'vestido') {
        if (front) { collar(x, skin, b); [90, 130, 170, 210].forEach(y => { x.fillStyle = '#fff'; x.beginPath(); x.arc(128, y, 5, 0, TAU); x.fill(); }); line(x, [[70, 20], [92, 240]], b, 5); line(x, [[186, 20], [164, 240]], b, 5); } x.fillStyle = b; x.fillRect(0, 230, S, 26); for (let i = 10; i < S; i += 36) for (let y = 60; y < 220; y += 40) { x.fillStyle = 'rgba(255,255,255,.35)'; x.beginPath(); x.arc(i + (y / 40 % 2) * 18, y, 4, 0, TAU); x.fill(); }
    } else { // remera
        if (front) { collar(x, skin, dk); sun(x, 182, 82, 17, shade(a, lum(a) > 0.55 ? -0.4 : 0.55)); } if (f === 'side') line(x, [[128, 0], [128, S]], 'rgba(0,0,0,.18)', 3); hem();
    }
}
function cloth_over(x) { x.save(); x.globalAlpha = 0.12; x.strokeStyle = '#000'; x.lineWidth = 7; [[30, 210, 84, 150], [226, 210, 172, 150]].forEach(p => { x.beginPath(); x.moveTo(p[0], p[1]); x.lineTo(p[2], p[3]); x.stroke(); }); x.restore(); }
function metal(x, a) { const g = x.createLinearGradient(0, 0, S, S); g.addColorStop(0, shade(a, 0.35)); g.addColorStop(0.45, a); g.addColorStop(0.55, shade(a, 0.45)); g.addColorStop(1, shade(a, -0.35)); x.fillStyle = g; x.fillRect(0, 0, S, S); }
function mateIcon(x, cx, cy, k, col) { x.save(); x.translate(cx, cy); x.scale(k, k); line(x, [[8, -28], [30, -66], [44, -66]], '#C9CED6', 7); x.fillStyle = col; x.beginPath(); x.moveTo(-34, -26); x.bezierCurveTo(-52, 10, -34, 50, 0, 50); x.bezierCurveTo(34, 50, 52, 10, 34, -26); x.fill(); x.fillStyle = '#5E8C2A'; x.beginPath(); x.ellipse(0, -26, 34, 10, 0, 0, TAU); x.fill(); x.restore(); }

// Brazos: part 0 = hombro→codo, 1 = codo→muñeca
function paintArm(x, part, f, st, a, b, skin) {
    const long = ['buzo', 'hoodie', 'camisa', 'ninja', 'astronauta', 'armadura', 'levita', 'campera', 'bomber', 'jean_campera', 'puffer'].includes(st);
    if (!long && part) { x.fillStyle = skin; x.fillRect(0, 0, S, S); return; }
    x.fillStyle = skin; x.fillRect(0, 0, S, S);
    const h = long ? S : 206; if (st === 'armadura') metal(x, a); else cloth(x, a, 0.8, 0, h);
    if (st === 'camisa') { plaid(x, a, b); if (part) { x.fillStyle = shade(a, -0.15); x.fillRect(0, 214, S, 42); } }
    if (st === 'rayas') { x.fillStyle = b; [34, 86, 138, 190].forEach(y => x.fillRect(0, y, S, 24)); x.fillStyle = skin; x.fillRect(0, h, S, S - h); }
    if (['camiseta', 'futbolero'].includes(st)) { x.fillStyle = b; if (f === 'out') [92, 118, 144].forEach(i => x.fillRect(i, 0, 14, h)); x.fillRect(0, h - 22, S, 22); }
    if (st === 'fundador') { x.fillStyle = b; x.fillRect(0, h - 26, S, 14); if (f === 'out') sun(x, 128, 90, 36, b); }
    if (st === 'vestido') { x.fillStyle = b; x.fillRect(0, h - 34, S, 34); for (let i = 0; i < S; i += 32) { x.beginPath(); x.arc(i + 16, h, 16, 0, Math.PI); x.fill(); } }
    if (['remera', 'matera', 'solcito'].includes(st)) stitch(x, [[0, h - 14], [S, h - 14]], shade(a, lum(a) > 0.5 ? -0.25 : 0.25));
    if (['buzo', 'hoodie', 'campera', 'bomber'].includes(st) && part) rib(x, 212, 44, st === 'bomber' ? shade(a, 0.12) : shade(a, -0.18));
    if (st === 'hoodie') { x.fillStyle = b; if (f === 'out') for (let i = 0; i < 6; i++) x.fillRect(40 + (i * 61) % 110, 20 + i * 32, 66, 7); }
    if (st === 'campera' && f === 'out') { x.fillStyle = b; x.fillRect(100, 0, 20, part ? 212 : S); x.fillRect(136, 0, 20, part ? 212 : S); }
    if (st === 'bomber') { x.fillStyle = b; if (f === 'out') x.fillRect(120, 0, 16, S); if (part) x.fillRect(0, 226, S, 8); }
    if (st === 'levita') { x.fillStyle = b; if (part) { x.fillRect(0, 196, S, 60); x.fillStyle = shade(b, -0.25); x.fillRect(0, 196, S, 6); } else if (f === 'out') { x.beginPath(); x.moveTo(20, 0); x.lineTo(236, 0); x.lineTo(210, 50); for (let i = 200; i > 40; i -= 20) x.lineTo(i, i % 40 ? 78 : 46); x.fill(); } }
    if (st === 'ninja' && part) { x.fillStyle = b; for (let i = 0; i < 5; i++) line(x, [[0, 30 + i * 44], [S, 60 + i * 44]], b, 12); }
    if (st === 'astronauta') { x.fillStyle = b; x.fillRect(0, part ? 200 : 30, S, 20); if (!part && f === 'out') sun(x, 128, 130, 38, '#F3C64F'); line(x, [[0, 236], [S, 236]], '#A9B2BD', 8); }
    if (st === 'armadura') [60, 130, 200].forEach(y => line(x, [[0, y], [S, y]], shade(a, -0.45), 6));
    if (st === 'jean_campera') { line(x, [[128, 0], [128, S]], '#D9A441', 3, [8, 6]); if (part) { x.fillStyle = shade(a, -0.15); x.fillRect(0, 206, S, 50); stitch(x, [[0, 212], [S, 212]], '#D9A441'); } }
    if (st === 'puffer') for (let y = 0; y < S; y += 64) { const g = x.createLinearGradient(0, y, 0, y + 64); g.addColorStop(0, shade(a, -0.35)); g.addColorStop(0.35, shade(a, 0.22)); g.addColorStop(1, shade(a, -0.3)); x.fillStyle = g; x.fillRect(0, y, S, 64); }
}
// Piernas: part 0 = muslo, 1 = canilla
function paintLeg(x, part, f, st, a, b, skin) {
    x.fillStyle = skin; x.fillRect(0, 0, S, S);
    if (['vestido', 'pollera'].includes(st)) { if (part) { x.fillStyle = '#F4F1EA'; x.fillRect(0, 120, S, 136); } return; }
    if (st === 'short' || st === 'futbolero') {
        const c = st === 'futbolero' ? b : a, c2 = st === 'futbolero' ? a : b;
        if (!part) { cloth(x, c, 1, 0, 226); if (f === 'out') { x.fillStyle = c2; x.fillRect(108, 0, 14, 226); x.fillRect(132, 0, 14, 226); } if (st === 'futbolero' && f === 'front') txt(x, '10', 176, 180, 40, '#fff'); stitch(x, [[0, 214], [S, 214]], shade(c, 0.3)); }
        else if (st === 'futbolero') { cloth(x, a, 0.4, 50, 206); x.fillStyle = '#fff'; x.fillRect(0, 50, S, 20); x.fillRect(0, 80, S, 8); }
        return;
    }
    if (st === 'armadura') { metal(x, a); [70, 150, 220].forEach(y => line(x, [[0, y], [S, y]], shade(a, -0.45), 6)); if (part && f === 'front') sun(x, 128, 40, 34, b); return; }
    cloth(x, a, 1.1); const dk = shade(a, -0.3), gold = '#D9A441';
    if (st === 'pantalon' || st === 'jean_roto') {
        const jean = new THREE.Color(a).b > new THREE.Color(a).r * 1.3; const sc = jean ? gold : shade(a, 0.3);
        if (jean) { const g = x.createRadialGradient(128, part ? 20 : 150, 10, 128, part ? 20 : 150, 130); g.addColorStop(0, 'rgba(255,255,255,.28)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, S, S); }
        if (f === 'out' || f === 'in') { line(x, [[128, 0], [128, S]], dk, 4); stitch(x, [[138, 0], [138, S]], sc); }
        if (!part) { x.fillStyle = dk; x.fillRect(0, 0, S, 30); stitch(x, [[0, 34], [S, 34]], sc); if (f === 'front') { line(x, [[40, 34], [60, 92], [128, 104]], dk, 4); stitch(x, [[50, 34], [70, 84], [130, 95]], sc); } if (f === 'back') { rr(x, 62, 62, 132, 130, 12); x.strokeStyle = dk; x.lineWidth = 5; x.stroke(); stitch(x, [[72, 72], [184, 72], [184, 164], [128, 184], [72, 164], [72, 72]], sc); } }
        else { x.fillStyle = shade(a, 0.18); x.fillRect(0, 222, S, 34); stitch(x, [[0, 220], [S, 220]], sc); }
        if (st === 'jean_roto' && f === 'front') { rr(x, 62, part ? 0 : 196, 132, 56, 10); x.fillStyle = skin; x.fill(); for (let i = 0; i < 6; i++) line(x, [[60, (part ? 6 : 202) + i * 9], [196, (part ? 9 : 200) + i * 9]], '#E8EEF6', 3); }
    } else if (st === 'cargo') {
        if (!part) { x.fillStyle = '#1F1B14'; x.fillRect(0, 0, S, 26); if (f === 'front') { rr(x, 104, 2, 48, 22, 4); x.fillStyle = '#C9CED6'; x.fill(); } } else { rib(x, 222, 34, dk); } line(x, [[0, part ? 30 : 236], [S, part ? 30 : 236]], dk, 4);
    } else if (st === 'bombacha') {
        for (let i = 20; i < S; i += 44) line(x, [[i, 0], [i + 10, S]], 'rgba(0,0,0,.16)', 9); if (!part) { x.fillStyle = b; x.fillRect(0, 0, S, 44); x.fillStyle = '#D4AF37'; for (let i = 14; i < S; i += 32) { x.beginPath(); x.arc(i, 22, 8, 0, TAU); x.fill(); } } else { x.fillStyle = b; x.fillRect(0, 214, S, 42); if (f === 'out') [232].forEach(y => { x.fillStyle = '#D4AF37'; x.beginPath(); x.arc(128, y, 9, 0, TAU); x.fill(); }); }
    } else if (st === 'jogging') {
        if (f === 'out') { x.fillStyle = b; [92, 120, 148].forEach(i => x.fillRect(i, 0, 14, S)); } if (part) rib(x, 214, 42, dk); else if (f === 'front') { rib(x, 0, 26, dk); line(x, [[200, 26], [196, 80]], '#fff', 6); }
    } else if (st === 'ninja') { if (part) for (let i = 0; i < 5; i++) line(x, [[0, 40 + i * 44], [S, 66 + i * 44]], b, 11); }
    else if (st === 'astronauta') { x.fillStyle = b; x.fillRect(0, part ? 30 : 200, S, 20); if (!part && f === 'front') { rr(x, 70, 70, 116, 90, 12); x.fillStyle = shade(a, -0.12); x.fill(); line(x, [[70, 98], [186, 98]], '#8A95A2', 5); } }
}
// Campera, chaleco, etc.: capa de afuera, abierta adelante (la remera se ve en el medio)
function paintCoat(x, f, st, a, b) {
    cloth(x, a); const dk = shade(a, -0.35), front = f === 'front', back = f === 'back';
    const open = (t, bt) => { x.save(); x.globalCompositeOperation = 'destination-out'; poly(x, [[128 - t, -4], [128 + t, -4], [128 + bt, S + 4], [128 - bt, S + 4]], '#000'); x.restore(); };
    if (st === 'puffer') for (let y = 0; y < S; y += 52) { const g = x.createLinearGradient(0, y, 0, y + 52); g.addColorStop(0, shade(a, -0.35)); g.addColorStop(0.35, shade(a, 0.22)); g.addColorStop(1, shade(a, -0.3)); x.fillStyle = g; x.fillRect(0, y, S, 52); }
    if (st === 'campera') { rib(x, 228, 28, dk); if (front) { open(26, 14); line(x, [[100, 0], [113, S]], b, 7); line(x, [[156, 0], [143, S]], b, 7); poly(x, [[62, 0], [102, 0], [104, 40], [76, 34]], shade(a, 0.15)); poly(x, [[194, 0], [154, 0], [152, 40], [180, 34]], shade(a, 0.15)); sun(x, 200, 92, 22, b); line(x, [[34, 176], [70, 204]], b, 5); line(x, [[222, 176], [186, 204]], b, 5); } if (back) { txt(x, 'ROD', 128, 92, 82, b, dk); txt(x, 'URUGUAY', 128, 156, 32, b); } if (f === 'side') { x.fillStyle = b; x.fillRect(116, 0, 24, 228); } }
    else if (st === 'bomber') { rib(x, 226, 30, shade(a, 0.12)); if (front) { open(20, 12); line(x, [[107, 0], [115, S]], b, 6); line(x, [[149, 0], [141, S]], b, 6); line(x, [[30, 60], [92, 84]], b, 6); line(x, [[226, 60], [164, 84]], b, 6); } if (back) { x.shadowColor = b; x.shadowBlur = 18; sun(x, 128, 114, 66, b, a); x.shadowBlur = 0; } x.fillStyle = b; x.fillRect(0, 236, S, 6); }
    else if (st === 'jean_campera') { if (front) { open(24, 20); [[36, 74], [166, 74]].forEach(p => { rr(x, p[0], p[1], 54, 52, 6); x.strokeStyle = dk; x.lineWidth = 4; x.stroke(); stitch(x, [[p[0] + 4, p[1] + 18], [p[0] + 27, p[1] + 28], [p[0] + 50, p[1] + 18]], '#D9A441'); }); line(x, [[100, 0], [104, S]], dk, 5); line(x, [[156, 0], [152, S]], dk, 5); } stitch(x, [[0, 62], [S, 62]], '#D9A441'); x.fillStyle = shade(a, -0.15); x.fillRect(0, 226, S, 30); stitch(x, [[0, 230], [S, 230]], '#D9A441'); if (back) sun(x, 128, 144, 46, '#F3C64F'); }
    else if (st === 'chaleco') { if (front) { open(58, 10); line(x, [[70, 0], [118, S]], b, 6); line(x, [[186, 0], [138, S]], b, 6); [150, 186, 222].forEach(y => { x.fillStyle = b; x.beginPath(); x.arc(104, y, 6, 0, TAU); x.fill(); }); [[30, 170], [176, 170]].forEach(p => { x.fillStyle = dk; x.fillRect(p[0], p[1], 50, 9); }); line(x, [[178, 172], [150, 196], [134, 178]], b, 4); } if (back) { x.fillStyle = shade(a, 0.12); x.fillRect(0, 0, S, S); line(x, [[90, 170], [166, 170]], b, 9); } }
    else if (st === 'levita') { if (front) { open(50, 18); poly(x, [[60, 0], [82, 0], [112, 170], [92, 150]], b); poly(x, [[196, 0], [174, 0], [144, 170], [164, 150]], b); [172, 206].forEach(y => { x.fillStyle = b; [86, 170].forEach(c => { x.beginPath(); x.arc(c, y, 8, 0, TAU); x.fill(); }); }); } if (back) { sun(x, 128, 100, 60, b, a); } x.fillStyle = b; x.fillRect(0, 246, S, 10); [[24, 60], [232, 130], [30, 200]].forEach(p => { x.save(); x.translate(p[0], p[1]); x.rotate(0.6); x.fillRect(-8, -8, 16, 16); x.restore(); }); }
    else if (st === 'tactico') { for (let y = 20; y < 240; y += 26) { x.fillStyle = b; x.fillRect(0, y, S, 10); x.fillStyle = 'rgba(255,255,255,.08)'; for (let i = 0; i < S; i += 30) x.fillRect(i, y, 3, 10); } if (front) { rr(x, 70, 40, 116, 34, 5); x.fillStyle = '#11140B'; x.fill(); txt(x, 'GUARDIA', 128, 58, 24, '#E8E2C8'); } if (back) { rr(x, 40, 70, 176, 50, 6); x.fillStyle = '#11140B'; x.fill(); txt(x, 'R.O.D.', 128, 96, 40, '#E8E2C8'); } }
    else if (st === 'puffer' && front) { open(16, 12); line(x, [[111, 0], [115, S]], b, 7); line(x, [[145, 0], [141, S]], b, 7); sun(x, 196, 82, 20, b); }
    if (st === 'puffer' && back) txt(x, 'ROD', 128, 130, 84, b, shade(a, -0.4));
}
function paintFace(x, ch, closed, covered) {
    const skin = SKINS[ch.skin] || SKINS.s3, hair = HAIRC[ch.hairColor] || HAIRC.h1, dark = '#1B120D';
    x.fillStyle = skin; x.fillRect(0, 0, S, S);
    const g = x.createRadialGradient(128, 110, 40, 128, 128, 190); g.addColorStop(0, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(0,0,0,.14)'); x.fillStyle = g; x.fillRect(0, 0, S, S);
    x.fillStyle = 'rgba(225,80,70,.17)'; [[52, 160], [204, 160]].forEach(p => { x.beginPath(); x.ellipse(p[0], p[1], 22, 13, 0, 0, TAU); x.fill(); });
    const big = ch.eyes === 'grandes' ? 1.28 : 1;
    [[82, 0], [174, 1]].forEach(([cx, right]) => {
        const wink = ch.eyes === 'guino' && right;
        if (ch.eyes === 'feliz' || closed || wink) { x.strokeStyle = dark; x.lineWidth = 8; x.lineCap = 'round'; x.beginPath(); ch.eyes === 'feliz' ? x.arc(cx, 128, 19, Math.PI + 0.3, -0.3) : x.arc(cx, 106, 20, 0.45, Math.PI - 0.45); x.stroke(); }
        else {
            x.fillStyle = '#fff'; x.beginPath(); x.ellipse(cx, 116, 21 * big, 25 * big, 0, 0, TAU); x.fill();
            x.fillStyle = '#5A3520'; x.beginPath(); x.ellipse(cx, 119, 14 * big, 18 * big, 0, 0, TAU); x.fill(); x.fillStyle = dark; x.beginPath(); x.ellipse(cx, 120, 8 * big, 11 * big, 0, 0, TAU); x.fill();
            x.fillStyle = '#fff'; x.beginPath(); x.arc(cx + 6, 110, 5.5 * big, 0, TAU); x.fill(); x.beginPath(); x.arc(cx - 5, 127, 2.6, 0, TAU); x.fill();
            x.strokeStyle = dark; x.lineWidth = 6; x.lineCap = 'round'; x.beginPath(); x.ellipse(cx, 116, 21 * big, 25 * big, 0, Math.PI + 0.25, -0.25); x.stroke();
        }
        x.strokeStyle = shade(hair, lum(hair) > 0.5 ? -0.3 : 0); x.lineWidth = 10; x.lineCap = 'round'; x.beginPath(); const s = right ? 1 : -1; x.moveTo(cx - 20 * s, 80 - 2); x.quadraticCurveTo(cx, 68, cx + 22 * s, 80); x.stroke();
    });
    if (covered) return;
    x.strokeStyle = shade(skin, -0.28); x.lineWidth = 5; x.lineCap = 'round'; x.beginPath(); x.arc(128, 142, 8, 0.4, Math.PI - 0.4); x.stroke();
    if (ch.beard === 'barba') { x.fillStyle = hair; x.beginPath(); x.moveTo(0, 130); x.bezierCurveTo(34, 172, 60, 160, 88, 164); x.quadraticCurveTo(128, 148, 168, 164); x.bezierCurveTo(196, 160, 222, 172, S, 130); x.lineTo(S, S); x.lineTo(0, S); x.fill(); x.fillStyle = skin; x.beginPath(); x.ellipse(128, 189, 36, 17, 0, 0, TAU); x.fill(); }
    const m = ch.mouth;
    if (m === 'seria') line(x, [[104, 190], [152, 190]], dark, 8);
    else if (m === 'abierta' || m === 'lengua') { x.fillStyle = '#6B1D1D'; x.beginPath(); x.moveTo(94, 176); x.quadraticCurveTo(128, 184, 162, 176); x.quadraticCurveTo(156, 218, 128, 218); x.quadraticCurveTo(100, 218, 94, 176); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(100, 179); x.quadraticCurveTo(128, 186, 156, 179); x.lineTo(153, 190); x.quadraticCurveTo(128, 196, 103, 190); x.fill(); x.fillStyle = '#F07C84'; x.beginPath(); x.ellipse(m === 'lengua' ? 138 : 128, m === 'lengua' ? 214 : 210, 15, m === 'lengua' ? 15 : 8, 0, 0, TAU); x.fill(); }
    else { x.strokeStyle = dark; x.lineWidth = 8; x.beginPath(); x.moveTo(94, 178); x.quadraticCurveTo(128, 212, 162, 178); x.stroke(); line(x, [[88, 174], [96, 180]], dark, 7); line(x, [[168, 174], [160, 180]], dark, 7); }
    if (ch.beard === 'bigote' || ch.beard === 'barba') { x.fillStyle = hair; x.beginPath(); x.moveTo(128, 156); x.bezierCurveTo(100, 150, 76, 166, 72, 180); x.bezierCurveTo(96, 178, 112, 180, 128, 170); x.bezierCurveTo(144, 180, 160, 178, 184, 180); x.bezierCurveTo(180, 166, 156, 150, 128, 156); x.fill(); }
}

// ---------- Geometrías ----------
const geos = new Map();
const G = (k, f) => { if (!geos.has(k)) { const g = f(); g.userData.keep = true; geos.set(k, g); } return geos.get(k); };
const box = (w, h, d, r = 0.03) => G(`b${w},${h},${d},${r}`, () => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01)));
const cyl = (a, b, h, n = 24, open = false) => G(`c${a},${b},${h},${n},${open}`, () => new THREE.CylinderGeometry(a, b, h, n, 1, open));
const ball = (r, n = 20) => G(`s${r},${n}`, () => new THREE.SphereGeometry(r, n, Math.round(n * 0.7)));
const torus = (r, t, arc = TAU) => G(`t${r},${t},${arc}`, () => new THREE.TorusGeometry(r, t, 10, 36, arc));
const shape = (key, pts, d) => G('x' + key, () => { const s = new THREE.Shape(); pts.forEach((p, i) => i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1])); const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2 }); g.translate(0, 0, -d / 2); return g; });

const CLIPS = ['idle', 'walk', 'wave', 'dance', 'candombe', 'jump', 'pose_cintura', 'pose_festejo'];
const ONCE = { wave: 2.6, jump: 1.15 };
class Avatar {
    constructor() {
        this.root = new THREE.Group(); this.mats = []; this.fx = null; this.cur = 'idle'; this.base = 'idle'; this.t0 = 0; this.now = 0; this.blinkAt = 2.5; this.extras = [];
        const g = (p, x, y, z) => { const o = new THREE.Group(); o.position.set(x, y, z); p.add(o); return o; };
        const n = this.n = {}; n.body = g(this.root, 0, 0, 0); n.torso = g(n.body, 0, 0.72, 0);
        n.head = g(n.torso, 0, 0.6, 0);
        ['L', 'R'].forEach((s, i) => { const k = i ? 1 : -1; n['arm' + s] = g(n.torso, k * 0.375, 0.5, 0); n['fore' + s] = g(n['arm' + s], 0, -0.25, 0); n['hand' + s] = g(n['fore' + s], 0, -0.265, 0); n['leg' + s] = g(n.body, k * 0.14, 0.72, 0); n['shin' + s] = g(n['leg' + s], 0, -0.33, 0); n['foot' + s] = g(n['shin' + s], 0, -0.3, 0); });
        this.target = {};
    }
    clear() { this.extras.forEach(m => m.parent && m.parent.remove(m)); this.extras = []; this.mats.forEach(m => m.dispose()); this.mats = []; }
    M(color, o = {}) { const m = new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.78, metalness: o.metal ?? 0, map: o.map || null, transparent: !!o.alpha, opacity: o.alpha ?? 1, alphaTest: o.cut ? 0.5 : 0, side: o.double ? THREE.DoubleSide : THREE.FrontSide, envMapIntensity: 0.55 }); if (o.alpha) m.depthWrite = false; if (o.glow) { m.emissive.set(color); m.emissiveIntensity = o.glow; } this.mats.push(m); return m; }
    add(parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; parent.add(m); this.extras.push(m); return m; }
    // caja con dibujo distinto en cada cara
    skinBox(parent, geo, key, paint, faces, x, y, z, opt = {}) {
        const mk = f => { const t = canvasTex(key + ':' + f, S, S, c => paint(c, f)); t.anisotropy = 4; return this.M('#ffffff', { map: t, ...opt }); };
        const cache = {}; return this.add(parent, geo, faces.map(f => cache[f] || (cache[f] = f[0] === '#' ? this.M(f, opt) : mk(f))), x, y, z);
    }
    apply(chIn, override) {
        const ch = this.ch = Object.assign({ skin: 's3', hair: 'corto', hairColor: 'h1', eyes: 'normal', mouth: 'sonrisa', beard: 'none', bg: 'cielo', pose: 'parado', anim: 'none' }, chIn || {});
        const equip = Object.assign({}, REQUIRED, ch.equip || {}, override || {});
        if (override && (override.torso || override.piernas)) delete equip.conjunto;
        const item = s => { const it = equip[s] ? resolver(equip[s]) : null; return it && it.style ? it : null; };
        const on = {}; ['cabeza', 'ojos', 'cuello', 'torso', 'abrigo', 'piernas', 'pies', 'conjunto', 'accesorio', 'espalda', 'efecto'].forEach(s => { on[s] = item(s); });
        on.torso = on.conjunto || on.torso || resolver(REQUIRED.torso); on.piernas = on.conjunto || on.piernas || resolver(REQUIRED.piernas); on.pies = on.pies || resolver(REQUIRED.pies);
        const conj = on.conjunto && on.conjunto.style; if (conj === 'astronauta') on.cabeza = null;
        this.clear(); this.on = on; const n = this.n, skin = SKINS[ch.skin] || SKINS.s3, hair = HAIRC[ch.hairColor] || HAIRC.h1;
        const T = on.torso, P = on.piernas, C = on.abrigo, tk = `${T.style}|${T.color}|${T.color2}|${ch.skin}`, pk = `${P.style}|${P.color}|${P.color2}|${ch.skin}`;
        const met = conj === 'armadura' ? { metal: 0.75, rough: 0.32 } : {};
        // cuerpo
        this.skinBox(n.torso, box(0.56, 0.58, 0.3, 0.05), 't' + tk, (c, f) => paintTorso(c, f, T.style, T.color, T.color2, skin), ['side', 'side', T.color, P.color, 'front', 'back'], 0, 0.29, 0, met);
        this.add(n.torso, cyl(0.085, 0.09, 0.08), this.M(skin), 0, 0.6, 0);
        const sleeve = C && ['campera', 'levita', 'bomber', 'jean_campera', 'puffer'].includes(C.style) ? C : T, sk = `${sleeve.style}|${sleeve.color}|${sleeve.color2}|${ch.skin}`, fat = sleeve === C ? (C.style === 'puffer' ? 0.045 : 0.022) : 0;
        const gloves = conj === 'astronauta' ? on.conjunto.color2 : conj === 'armadura' ? shade(T.color, -0.15) : conj === 'ninja' ? T.color : skin;
        ['L', 'R'].forEach((s, i) => {
            const out = i ? ['out', 'in'] : ['in', 'out'];
            const arm = (p, part, y, h) => this.skinBox(p, box(0.185 + fat, h, 0.2 + fat, 0.045), `a${part}${sk}`, (c, f) => paintArm(c, part, f, sleeve.style, sleeve.color, sleeve.color2, skin), [...out, part ? skin : sleeve.color, skin, 'front', 'front'], 0, y, 0, met);
            arm(n['arm' + s], 0, -0.1, 0.31); arm(n['fore' + s], 1, -0.115, 0.26);
            this.add(n['hand' + s], box(0.165, 0.13, 0.18, 0.05), this.M(gloves, met)); this.add(n['hand' + s], box(0.05, 0.08, 0.06, 0.022), this.M(gloves, met), (i ? -1 : 1) * 0.085, 0.01, 0.05);
            const wide = P.style === 'bombacha' ? 0.045 : P.style === 'astronauta' ? 0.03 : 0;
            const leg = (p, part, y, h) => this.skinBox(p, box(0.255 + wide * (part ? 0.6 : 1), h, 0.28 + wide, 0.045), `l${part}${pk}`, (c, f) => paintLeg(c, part, f, P.style, P.color, P.color2, skin), [...out, part ? skin : P.color, skin, 'front', 'back'], 0, y, 0, met);
            leg(n['leg' + s], 0, -0.165, 0.37); leg(n['shin' + s], 1, -0.13, 0.3);
            this.shoes(n['foot' + s], on, conj, i ? 1 : -1);
            if (P.style === 'cargo') this.add(n['leg' + s], box(0.05, 0.17, 0.17, 0.018), this.M(shade(P.color, -0.12)), (i ? 1 : -1) * 0.135, -0.22, 0);
        });
        if (['vestido', 'pollera'].includes(P.style)) this.skirt(P);
        this.face(ch, conj, on); this.hair(ch, conj, on, hair); this.outer(C); this.wear(on, conj);
        if (this.fx) { this.root.remove(this.fx.group); this.fx.dispose(); this.fx = null; }
        const h = { bajo: 0.92, medio: 1, alto: 1.06 }[ch.height] || 1, w = { delgado: 0.9, medio: 1, robusto: 1.12 }[ch.build] || 1;
        this.root.scale.setScalar(h * 0.98); n.torso.scale.set(w, 1, w); n.head.scale.set(1 / w, 1, 1 / w);
        if (on.efecto) this.fx = makeEffect(on.efecto, this.root);
        this.play(baseClip(ch), true);
    }
    face(ch, conj, on) {
        const skin = SKINS[ch.skin] || SKINS.s3, cov = conj === 'ninja' || (on.cuello && on.cuello.style === 'bandana'), ninja = conj === 'ninja';
        const key = ['f', ch.skin, ch.hairColor, ch.eyes, ch.mouth, ch.beard, cov, ninja ? on.conjunto.color : ''].join('|');
        const tex = closed => canvasTex(key + closed, S, S, x => { paintFace(x, ch, closed, cov); if (ninja) { x.fillStyle = on.conjunto.color; x.fillRect(0, 0, S, 62); x.fillRect(0, 152, S, 104); line(x, [[0, 176], [S, 164]], 'rgba(255,255,255,.08)', 6); line(x, [[0, 216], [S, 204]], 'rgba(255,255,255,.08)', 6); } });
        this.eyeOpen = tex(false); this.eyeShut = tex(true);
        const side = ninja ? on.conjunto.color : skin; this.faceMat = this.M('#ffffff', { map: this.eyeOpen });
        const sm = this.M(side); this.add(this.n.head, box(0.46, 0.44, 0.44, 0.085), [sm, sm, sm, sm, this.faceMat, sm], 0, 0.235, 0);
        if (!ninja) [-1, 1].forEach(k => this.add(this.n.head, box(0.05, 0.1, 0.08, 0.024), sm, k * 0.24, 0.22, 0));
    }
    hair(ch, conj, on, col) {
        if (conj === 'ninja' || conj === 'astronauta') return;
        const h = this.n.head, m = this.M(col, { rough: 0.6 }), m2 = this.M(shade(col, 0.14), { rough: 0.55 }), hat = on.cabeza && !['auriculares', 'laureles', 'corona', 'vincha'].includes(on.cabeza.style);
        let st = ch.hair || 'corto'; if (hat && ['afro', 'mohicano', 'rulos'].includes(st)) st = 'corto'; if (st === 'pelado') return;
        const cap = (t, d) => { if (!hat) this.add(h, box(0.49, t, 0.47, 0.06), m, 0, 0.47 - t / 2 + 0.01, -0.005); this.add(h, box(0.49, d, 0.12, 0.05), m, 0, 0.44 - d / 2, -0.19); [-1, 1].forEach(k => this.add(h, box(0.05, d * 0.62, 0.26, 0.022), m, k * 0.236, 0.42 - d * 0.31, -0.07)); };
        if (st === 'rapado') { this.add(h, box(0.474, 0.13, 0.454, 0.07), this.M(shade(col, 0.1), { rough: 1 }), 0, 0.4, -0.006); return; }
        if (st === 'corto') { cap(0.12, 0.26); if (!hat) [[-0.15, 0.1], [-0.05, 0.13], [0.06, 0.11], [0.16, 0.09]].forEach(([x, l], i) => this.add(h, box(0.12, l, 0.07, 0.03), i % 2 ? m2 : m, x, 0.43 - l / 2 + 0.02, 0.215, 0, 0, 0.18 - i * 0.1)); }
        else if (st === 'largo') { cap(0.12, 0.3); this.add(h, box(0.52, 0.5, 0.12, 0.05), m, 0, 0.13, -0.215); [-1, 1].forEach(k => { this.add(h, box(0.07, 0.46, 0.2, 0.03), m2, k * 0.245, 0.17, -0.09); if (!hat) this.add(h, box(0.22, 0.09, 0.06, 0.03), m, k * 0.11, 0.42, 0.215, 0, 0, k * -0.24); }); }
        else if (st === 'colita') { cap(0.11, 0.24); if (!hat) this.add(h, box(0.42, 0.07, 0.06, 0.03), m2, 0.02, 0.43, 0.215, 0, 0, 0.09); this.add(h, box(0.09, 0.05, 0.06, 0.02), this.M('#F3C64F'), 0, 0.36, -0.27); this.add(h, box(0.15, 0.36, 0.13, 0.06), m, 0, 0.18, -0.32, 0.25); }
        else if (st === 'mohicano') { this.add(h, box(0.474, 0.1, 0.454, 0.05), this.M(shade(col, 0.1), { rough: 1 }), 0, 0.41, -0.006); [[0.17, 0.12], [0.09, 0.17], [0, 0.2], [-0.09, 0.18], [-0.18, 0.13]].forEach(([z, l], i) => this.add(h, box(0.09, l + 0.06, 0.12, 0.03), i % 2 ? m2 : m, 0, 0.45 + l / 2, z, -z * 1.6)); }
        else if (st === 'afro') { this.add(h, ball(0.36, 26), this.M(col, { rough: 1 }), 0, 0.42, -0.1).scale.set(1.02, 0.86, 0.86); this.add(h, box(0.48, 0.12, 0.3, 0.06), this.M(col, { rough: 1 }), 0, 0.44, 0.08); }
        else { cap(0.1, 0.26); for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 0.05 + 0.2 * Math.sqrt(i / 26); this.add(h, ball(0.075, 12), i % 3 ? m : m2, Math.cos(a) * r * 1.05, 0.48 + 0.04 * Math.sin(i * 1.7) - r * 0.25, Math.sin(a) * r); } [-0.17, -0.06, 0.06, 0.17].forEach((x, i) => this.add(h, ball(0.062, 12), i % 2 ? m : m2, x, 0.42 + (i % 2) * 0.02, 0.2)); }
    }
    shoes(p, on, conj, k) {
        const it = on.pies; let st = it.style, a = it.color, b = it.color2;
        if (conj === 'astronauta' || conj === 'armadura' || conj === 'ninja') { st = 'botas'; a = conj === 'ninja' ? on.conjunto.color : conj === 'armadura' ? on.conjunto.color : '#DDE2E8'; b = on.conjunto.color2; }
        const m = this.M(a, { rough: 0.6, metal: conj === 'armadura' ? 0.7 : 0 }), sole = this.M(st === 'neon' ? b : st === 'alpargatas' ? '#CDB27C' : st === 'botas' ? shade(a, -0.45) : '#F4F4F0', st === 'neon' ? { glow: 1.5 } : { rough: 0.9 }), t = this.M(b);
        if (st === 'botas') { this.add(p, box(0.275, 0.24, 0.3, 0.045), m, 0, 0.09, 0); this.add(p, box(0.275, 0.12, 0.42, 0.05), m, 0, -0.02, 0.06); this.add(p, box(0.29, 0.045, 0.44, 0.015), sole, 0, -0.07, 0.06); this.add(p, box(0.285, 0.03, 0.31, 0.012), t, 0, 0.18, 0); return; }
        if (st === 'alpargatas') { this.add(p, box(0.265, 0.1, 0.4, 0.045), m, 0, -0.02, 0.055); this.add(p, box(0.28, 0.05, 0.42, 0.018), sole, 0, -0.07, 0.055); this.add(p, box(0.12, 0.012, 0.1, 0.005), t, 0, 0.032, 0.12); return; }
        this.add(p, box(0.27, 0.13, 0.41, 0.055), m, 0, -0.005, 0.06); this.add(p, box(0.29, 0.055, 0.44, 0.022), sole, 0, -0.07, 0.06);
        this.add(p, box(0.12, 0.05, 0.16, 0.02), this.M(shade(a, lum(a) > 0.6 ? -0.12 : 0.15)), 0, 0.06, 0.1, 0.3); [0.06, 0.105, 0.15].forEach(z => this.add(p, box(0.15, 0.014, 0.018, 0.006), this.M(lum(a) > 0.6 ? '#9AA1AB' : '#F4F4F0'), 0, 0.092 - (z - 0.06) * 0.35, z));
        if (st === 'championes' || st === 'altas' || st === 'zapatillas') [-1, 1].forEach(s => { this.add(p, box(0.012, 0.035, 0.17, 0.005), t, s * 0.138, 0.005, 0.03, 0.35); if (st === 'championes') this.add(p, box(0.012, 0.03, 0.13, 0.005), t, s * 0.138, 0.01, 0.1, 0.35); });
        if (st === 'altas') { this.add(p, box(0.285, 0.14, 0.305, 0.04), m, 0, 0.1, 0); this.add(p, box(0.295, 0.03, 0.315, 0.012), t, 0, 0.16, 0); }
        if (st === 'neon') [-1, 1].forEach(s => this.add(p, box(0.012, 0.022, 0.26, 0.005), this.M(b, { glow: 1.6 }), s * 0.138, 0.02, 0.05));
    }
    skirt(P) {
        const long = P.style === 'vestido', t = canvasTex(`sk${P.style}${P.color}${P.color2}`, 512, S, (x, w, h) => { x.fillStyle = P.color; x.fillRect(0, 0, w, h); for (let i = 0; i < w; i += 32) { const g = x.createLinearGradient(i, 0, i + 32, 0); g.addColorStop(0, 'rgba(0,0,0,.28)'); g.addColorStop(0.5, 'rgba(255,255,255,.14)'); g.addColorStop(1, 'rgba(0,0,0,.28)'); x.fillStyle = g; x.fillRect(i, 0, 32, h); } x.fillStyle = P.color2; if (long) { [150, 196].forEach(y => x.fillRect(0, y, w, 12)); x.fillRect(0, 232, w, 24); for (let i = 16; i < w; i += 64) sun(x, i, 176, 13, P.color2); } else x.fillRect(0, 236, w, 10); });
        this.add(this.n.body, cyl(0.29, long ? 0.52 : 0.4, long ? 0.52 : 0.28, 28, true), this.M('#ffffff', { map: t, double: true }), 0, long ? 0.49 : 0.61, 0).scale.z = 0.72;
        if (long) this.add(this.n.body, G('delantal', () => new THREE.CylinderGeometry(0.3, 0.5, 0.4, 14, 1, true, -0.5, 1)), this.M(P.color2, { double: true }), 0, 0.53, 0.012).scale.z = 0.74;
    }
    outer(C) {
        if (!C) return; const t = this.n.torso, a = C.color, b = C.color2;
        if (C.style === 'poncho') {
            const tex = canvasTex(`poncho${a}${b}`, S, S, x => { cloth(x, a, 1.4); [150, 166, 200].forEach((y, i) => { x.fillStyle = i === 2 ? '#fff' : b; x.fillRect(0, y, S, i === 2 ? 6 : 9); }); for (let i = 0; i < S; i += 32) poly(x, [[i, 194], [i + 16, 178], [i + 32, 194]], b); x.save(); x.globalCompositeOperation = 'destination-out'; x.fillStyle = '#000'; for (let i = 0; i < S; i += 12) x.fillRect(i, 234, 6, 22); x.restore(); });
            const m = this.M('#ffffff', { map: tex, cut: true, double: true });
            this.add(t, G('poncho', () => { const g = new THREE.CylinderGeometry(0.2, 0.56, 0.56, 4, 6, true, Math.PI / 4); g.computeVertexNormals(); return g; }), m, 0, 0.33, 0).scale.set(1.12, 1, 0.72);
            this.add(t, torus(0.13, 0.035), this.M(b), 0, 0.6, 0, Math.PI / 2); return;
        }
        const big = C.style === 'puffer' ? 0.07 : 0.035;
        this.skinBox(t, box(0.56 + big, 0.585, 0.3 + big, 0.05), `c${C.style}${a}${b}`, (x, f) => paintCoat(x, f, C.style, a, b), ['side', 'side', a, a, 'front', 'back'], 0, 0.288, 0, { cut: true, double: true });
        if (['campera', 'bomber', 'jean_campera', 'puffer', 'levita'].includes(C.style)) this.add(t, G('cuello', () => new THREE.TorusGeometry(0.135, 0.036, 10, 30, Math.PI * 1.5)), this.M(shade(a, 0.1)), 0, 0.6, 0, Math.PI / 2, 0, -Math.PI * 1.25);
        if (C.style === 'levita') [-1, 1].forEach(k => { this.add(t, box(0.24, 0.4, 0.035, 0.012), this.M(a), k * 0.14, -0.17, -0.17, 0.12); this.add(t, box(0.24, 0.03, 0.04, 0.01), this.M(b), k * 0.14, -0.36, -0.147, 0.12); this.add(t, box(0.2, 0.05, 0.2, 0.02), this.M(b, { metal: 0.4, rough: 0.4 }), k * 0.35, 0.6, 0); });
        if (C.style === 'tactico') { const m = this.M(shade(a, -0.1)), d = this.M(b); [-0.17, 0, 0.17].forEach(x => { this.add(t, box(0.13, 0.15, 0.07, 0.02), m, x, 0.14, 0.195); this.add(t, box(0.135, 0.05, 0.08, 0.016), d, x, 0.21, 0.195); }); this.add(t, box(0.07, 0.17, 0.06, 0.016), this.M('#1B1B1B'), 0.2, 0.42, 0.19); this.add(t, cyl(0.006, 0.006, 0.16, 6), this.M('#111'), 0.22, 0.57, 0.19); [-1, 1].forEach(k => this.add(t, box(0.1, 0.05, 0.36, 0.02), d, k * 0.17, 0.59, 0)); }
    }
    wear(on, conj) {
        const n = this.n, h = n.head, t = n.torso;
        const H = on.cabeza; if (H) {
            const a = H.color, b = H.color2, m = this.M(a), d = this.M(b), gold = { metal: 0.85, rough: 0.28 };
            if (H.style === 'sombrero') { this.add(h, cyl(0.44, 0.46, 0.025, 40), m, 0, 0.42, 0); this.add(h, torus(0.45, 0.016), m, 0, 0.425, 0, Math.PI / 2); this.add(h, cyl(0.225, 0.26, 0.19, 32), m, 0, 0.52, 0); this.add(h, cyl(0.262, 0.266, 0.045, 32), d, 0, 0.455, 0); this.add(h, box(0.05, 0.05, 0.02, 0.01), this.M('#D4AF37', gold), 0.18, 0.455, 0.19, 0, 0.75); }
            else if (H.style === 'galera') { this.add(h, cyl(0.36, 0.37, 0.028, 36), m, 0, 0.44, 0); this.add(h, cyl(0.27, 0.235, 0.32, 36), m, 0, 0.6, 0); this.add(h, cyl(0.247, 0.242, 0.075, 36), d, 0, 0.5, 0); for (let i = 0; i < 6; i++) { const an = i / 6 * TAU; this.add(h, ball(0.026, 10), d, Math.sin(an) * 0.262, 0.66, Math.cos(an) * 0.262); } }
            else if (H.style === 'gorra') { this.add(h, box(0.5, 0.16, 0.48, 0.075), m, 0, 0.43, 0); this.add(h, box(0.4, 0.03, 0.24, 0.014), d, 0, 0.375, 0.31, 0.12); this.add(h, ball(0.024, 10), d, 0, 0.515, 0); const s = canvasTex(`parche${a}${b}`, 128, 128, x => { x.fillStyle = a; x.fillRect(0, 0, 128, 128); sun(x, 64, 64, 54, '#F3C64F', b); }); this.add(h, box(0.13, 0.11, 0.02, 0.008), this.M('#fff', { map: s }), 0, 0.445, 0.24); }
            else if (H.style === 'piluso') { this.add(h, box(0.49, 0.15, 0.47, 0.06), m, 0, 0.45, 0); this.add(h, cyl(0.27, 0.4, 0.1, 30, true), this.M(a, { double: true }), 0, 0.37, 0); this.add(h, cyl(0.272, 0.276, 0.03, 30), d, 0, 0.42, 0); }
            else if (H.style === 'vincha') { this.add(h, box(0.485, 0.07, 0.465, 0.03), m, 0, 0.375, 0); this.add(h, box(0.12, 0.05, 0.01, 0.004), d, 0, 0.375, 0.236); }
            else if (H.style === 'boina') { const g = this.add(h, cyl(0.33, 0.26, 0.09, 32), m, -0.02, 0.475, -0.02, 0, 0, 0.1); g.scale.z = 1.05; this.add(h, box(0.49, 0.06, 0.47, 0.028), d, 0, 0.425, 0); this.add(h, cyl(0.012, 0.012, 0.05, 8), m, -0.03, 0.54, -0.02); }
            else if (H.style === 'gorro') { this.add(h, box(0.5, 0.22, 0.48, 0.1), m, 0, 0.46, 0); this.add(h, box(0.515, 0.085, 0.495, 0.035), d, 0, 0.375, 0); for (let i = -4; i <= 4; i++) this.add(h, box(0.012, 0.075, 0.01, 0.004), this.M(shade(b, -0.2)), i * 0.05, 0.375, 0.25); this.add(h, ball(0.085, 16), this.M(b, { rough: 1 }), 0, 0.61, 0); }
            else if (H.style === 'casco') { this.add(h, box(0.53, 0.25, 0.51, 0.12), m, 0, 0.43, 0); this.add(h, box(0.55, 0.035, 0.54, 0.016), d, 0, 0.33, 0.005); this.add(h, box(0.09, 0.07, 0.04, 0.014), this.M('#15170F'), 0, 0.46, 0.26); [-1, 1].forEach(k => { this.add(h, box(0.03, 0.08, 0.2, 0.012), d, k * 0.27, 0.44, 0); this.add(h, box(0.02, 0.26, 0.05, 0.008), d, k * 0.238, 0.19, 0.05); }); }
            else if (H.style === 'auriculares') { this.add(h, torus(0.27, 0.028, Math.PI), m, 0, 0.24, 0); [-1, 1].forEach(k => { this.add(h, box(0.08, 0.17, 0.17, 0.035), m, k * 0.27, 0.22, 0); this.add(h, cyl(0.055, 0.055, 0.02, 20), this.M(b, { glow: 0.9 }), k * 0.316, 0.22, 0, 0, 0, Math.PI / 2); }); this.add(h, cyl(0.009, 0.009, 0.2, 8), m, 0.26, 0.12, 0.14, 1.2, 0, 0.1); this.add(h, ball(0.022, 10), d, 0.25, 0.085, 0.23); }
            else if (H.style === 'corona') { const g = this.M(a, gold); this.add(h, cyl(0.255, 0.235, 0.09, 32, true), this.M(a, { ...gold, double: true }), 0, 0.485, 0); for (let i = 0; i < 8; i++) { const an = i / 8 * TAU, x = Math.sin(an) * 0.25, z = Math.cos(an) * 0.25; this.add(h, G('punta', () => new THREE.ConeGeometry(0.05, 0.14, 4)), g, x, 0.59, z, 0, an); this.add(h, ball(0.02, 10), i % 2 ? this.M(b, { rough: 0.15 }) : this.M('#6CB4EE', { rough: 0.15 }), x * 1.03, 0.485, z * 1.03); this.add(h, ball(0.018, 10), g, x, 0.665, z); } }
            else if (H.style === 'laureles') { const g = this.M(a, { metal: 0.7, rough: 0.35 }); for (let i = 0; i < 9; i++) [-1, 1].forEach(k => { const an = k * (0.35 + i * 0.27), l = this.add(h, ball(0.045, 10), g, Math.sin(an) * 0.29, 0.38 + (i % 2) * 0.035, Math.cos(an) * 0.275, 0.3, an, k * 0.6); l.scale.set(0.45, 1.25, 0.4); }); }
        }
        const O = on.ojos; if (O && conj !== 'astronauta') {
            const a = O.color, b = O.color2, m = this.M(a, { rough: 0.35 });
            if (O.style === 'visor') { this.add(h, box(0.5, 0.13, 0.12, 0.04), m, 0, 0.25, 0.2); this.add(h, box(0.43, 0.075, 0.03, 0.014), this.M(b, { glow: 1.3, rough: 0.2 }), 0, 0.25, 0.258); }
            else if (O.style === 'antifaz') { const f = canvasTex(`antifaz${a}${b}`, S, 128, x => { x.beginPath(); x.moveTo(8, 30); x.quadraticCurveTo(70, 0, 128, 40); x.quadraticCurveTo(186, 0, 248, 30); x.quadraticCurveTo(250, 110, 190, 114); x.quadraticCurveTo(146, 110, 128, 84); x.quadraticCurveTo(110, 110, 66, 114); x.quadraticCurveTo(6, 110, 8, 30); x.fillStyle = a; x.fill(); x.strokeStyle = b; x.lineWidth = 7; x.stroke(); x.save(); x.globalCompositeOperation = 'destination-out'; [76, 180].forEach(c => { x.beginPath(); x.ellipse(c, 64, 30, 21, 0, 0, TAU); x.fill(); }); x.restore(); [76, 180].forEach(c => { x.beginPath(); x.ellipse(c, 64, 33, 24, 0, 0, TAU); x.stroke(); }); sun(x, 128, 34, 14, b); }); this.add(h, G('plano', () => new THREE.PlaneGeometry(0.46, 0.22)), this.M('#fff', { map: f, cut: true }), 0, 0.255, 0.232); [-0.19, 0.19].forEach((x, i) => this.add(h, G('pluma', () => new THREE.ConeGeometry(0.035, 0.18, 8)), this.M(i ? b : '#2ECC71'), x, 0.41, 0.2, 0, 0, -x * 2)); }
            else { const dark = O.style === 'lentes_sol', lens = dark ? this.M('#0B0D12', { rough: 0.08, metal: 0.4 }) : this.M(b, { alpha: 0.38, rough: 0.05 }); [-1, 1].forEach(k => { if (dark) this.add(h, box(0.18, 0.12, 0.03, 0.03), lens, k * 0.09, 0.25, 0.236); else { this.add(h, torus(0.07, 0.012), m, k * 0.083, 0.25, 0.238); this.add(h, cyl(0.066, 0.066, 0.008, 24), lens, k * 0.083, 0.25, 0.238, Math.PI / 2); } this.add(h, box(0.015, 0.02, 0.24, 0.006), m, k * 0.236, 0.265, 0.12); }); this.add(h, box(0.06, 0.018, 0.02, 0.006), m, 0, 0.265, 0.245); }
        }
        const K = on.cuello; if (K) {
            const a = K.color, b = K.color2, m = this.M(a);
            if (K.style === 'panuelo') { this.add(t, torus(0.15, 0.04), m, 0, 0.585, 0.01, Math.PI / 2 + 0.12); this.add(t, box(0.07, 0.06, 0.06, 0.02), m, 0, 0.55, 0.165); [-1, 1].forEach(k => this.add(t, box(0.08, 0.16, 0.022, 0.01), k > 0 ? m : this.M(shade(a, -0.15)), k * 0.04, 0.45, 0.175, -0.05, 0, k * 0.28)); }
            else if (K.style === 'bufanda') { this.add(t, torus(0.165, 0.06), m, 0, 0.595, 0, Math.PI / 2); const x = canvasTex(`buf${a}${b}`, 64, 256, c => { c.fillStyle = a; c.fillRect(0, 0, 64, 256); c.fillStyle = b; for (let i = 24; i < 256; i += 56) c.fillRect(0, i, 64, 22); c.fillStyle = 'rgba(0,0,0,.12)'; for (let i = 0; i < 64; i += 8) c.fillRect(i, 0, 3, 256); }); this.add(t, box(0.12, 0.38, 0.045, 0.018), this.M('#fff', { map: x }), 0.11, 0.38, 0.185, 0, 0, 0.05); }
            else if (K.style === 'bandana') { this.add(h, box(0.49, 0.2, 0.47, 0.05), this.M('#fff', { map: canvasTex(`ban${a}${b}`, S, S, x => { cloth(x, a); for (let i = 0; i < 14; i++) { x.fillStyle = i % 2 ? b : shade(a, 0.15); x.beginPath(); x.ellipse((i * 71) % S, (i * 47) % S, 26, 14, i, 0, TAU); x.fill(); } }) }), 0, 0.085, 0); }
            else if (K.style === 'cadena') { const g = this.M(a, { metal: 0.9, rough: 0.22 }); for (let i = 0; i <= 18; i++) { const an = -1.25 + i / 18 * 2.5; this.add(t, torus(0.018, 0.007), g, Math.sin(an) * 0.17, 0.56 - Math.cos(an) * 0.13, 0.17, 0, i % 2 ? 1.2 : 0, an); } const s = this.add(t, cyl(0.048, 0.048, 0.016, 24), g, 0, 0.38, 0.178, Math.PI / 2); s.renderOrder = 1; txtMedal(this, t, a); }
        }
        const B = on.espalda; if (B) {
            const a = B.color, b = B.color2, m = this.M(a);
            if (B.style === 'mochila') { this.add(t, box(0.4, 0.46, 0.19, 0.06), m, 0, 0.3, -0.25); this.add(t, box(0.3, 0.2, 0.07, 0.03), this.M(shade(a, -0.15)), 0, 0.19, -0.36); this.add(t, box(0.42, 0.13, 0.21, 0.05), this.M(b), 0, 0.47, -0.25); this.add(t, cyl(0.07, 0.07, 0.42, 18), this.M('#4F7A4A'), 0, 0.6, -0.25, 0, 0, Math.PI / 2); [-1, 1].forEach(k => { this.add(t, box(0.055, 0.5, 0.02, 0.008), this.M(b), k * 0.17, 0.32, 0.172); this.add(t, box(0.055, 0.02, 0.34, 0.008), this.M(b), k * 0.17, 0.585, 0); }); }
            else if (B.style === 'capa') { const tx = canvasTex(`capa${a}${b}`, S, S, x => { cloth(x, a, 1.6); for (let i = 10; i < S; i += 40) { const g = x.createLinearGradient(i, 0, i + 40, 0); g.addColorStop(0, 'rgba(0,0,0,.22)'); g.addColorStop(0.5, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(0,0,0,.22)'); x.fillStyle = g; x.fillRect(i, 0, 40, S); } sun(x, 128, 110, 60, b); x.fillStyle = b; x.fillRect(0, 240, S, 16); }); this.cape = this.add(t, G('capa', () => { const g = new THREE.PlaneGeometry(0.62, 0.98, 8, 10), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = (0.49 - p.getY(i)) / 0.98; p.setX(i, p.getX(i) * (0.85 + v * 0.5)); p.setZ(i, -v * 0.16 + Math.sin(p.getX(i) * 22) * 0.018 * v); } g.translate(0, -0.49, 0); g.computeVertexNormals(); return g; }), this.M('#fff', { map: tx, double: true }), 0, 0.59, -0.18, 0.02); [-1, 1].forEach(k => this.add(t, cyl(0.035, 0.035, 0.02, 16), this.M(b, { metal: 0.8, rough: 0.3 }), k * 0.19, 0.55, 0.165, Math.PI / 2)); }
            else if (B.style === 'alas') { this.wings = [-1, 1].map(k => { const w = new THREE.Group(); w.position.set(k * 0.08, 0.42, -0.17); t.add(w); this.extras.push(w); for (let i = 0; i < 8; i++) { const l = 0.34 + i * 0.045; const f = this.add(w, box(0.085, l, 0.02, 0.01), i > 5 ? this.M(b) : i % 2 ? m : this.M(shade(a, -0.08)), k * (0.1 + i * 0.06), 0.16 - l / 2 + i * 0.045, -0.02 - i * 0.006, 0, 0, k * (0.15 + i * 0.13)); f.userData.w = 1; } this.add(w, box(0.52, 0.08, 0.05, 0.024), m, k * 0.26, 0.24, -0.02, 0, 0, k * 0.55); w.userData.k = k; return w; }); }
            else if (B.style === 'jetpack') { const g = this.M(a, { metal: 0.7, rough: 0.3 }), r = this.M(b, { rough: 0.4 }); [-1, 1].forEach(k => { this.add(t, cyl(0.095, 0.095, 0.4, 24), g, k * 0.12, 0.3, -0.27); this.add(t, ball(0.095, 20), r, k * 0.12, 0.5, -0.27); this.add(t, cyl(0.05, 0.085, 0.09, 20), this.M('#2A2D33'), k * 0.12, 0.06, -0.27); (this.flames = this.flames || []).push(this.add(t, G('llama', () => new THREE.ConeGeometry(0.06, 0.24, 14)), this.M('#FFB02E', { glow: 1.8 }), k * 0.12, -0.1, -0.27, Math.PI)); }); this.add(t, box(0.16, 0.2, 0.06, 0.02), r, 0, 0.32, -0.2); }
        }
        if (conj === 'astronauta') { this.add(h, box(0.62, 0.6, 0.6, 0.2), this.M('#CFE9FF', { alpha: 0.24, rough: 0.03, metal: 0.1 }), 0, 0.24, 0.01); this.add(h, torus(0.25, 0.04), this.M('#DDE2E8', { metal: 0.4, rough: 0.4 }), 0, -0.02, 0, Math.PI / 2); this.add(t, box(0.42, 0.48, 0.17, 0.05), this.M('#DDE2E8'), 0, 0.3, -0.24); }
        if (conj === 'armadura') [-1, 1].forEach(k => { const g = this.M(on.conjunto.color, { metal: 0.85, rough: 0.25 }); this.add(n[k < 0 ? 'armL' : 'armR'], box(0.27, 0.17, 0.29, 0.07), g, k * 0.02, 0.03, 0); this.add(n[k < 0 ? 'legL' : 'legR'], box(0.18, 0.12, 0.05, 0.02), g, 0, -0.33, 0.15); });
        if (conj === 'ninja') { this.add(h, box(0.48, 0.05, 0.46, 0.02), this.M(on.conjunto.color2), 0, 0.36, 0); [-0.03, 0.05].forEach((x, i) => this.add(h, box(0.05, 0.26, 0.015, 0.006), this.M(on.conjunto.color2), x, 0.25, -0.26, 0.3 + i * 0.2, 0, 0.2 - i * 0.4)); this.add(t, box(0.045, 0.78, 0.03, 0.01), this.M('#2B2B33'), 0, 0.34, -0.19, 0, 0, 0.7); this.add(t, box(0.05, 0.18, 0.045, 0.014), this.M(on.conjunto.color2), 0.3, 0.7, -0.19, 0, 0, -0.87); }
        const A = on.accesorio; this.holding = null; if (A) {
            const p = n.handR, a = A.color, b = A.color2; this.holding = A.style;
            if (A.style === 'mate') { this.add(p, ball(0.085, 20), this.M(a, { rough: 0.55 }), 0, 0.0, 0.13).scale.y = 1.15; this.add(p, torus(0.06, 0.014), this.M(b, { metal: 0.85, rough: 0.25 }), 0, 0.085, 0.13, Math.PI / 2); this.add(p, cyl(0.057, 0.057, 0.015, 20), this.M('#6B8E23', { rough: 1 }), 0, 0.086, 0.13); this.add(p, cyl(0.009, 0.009, 0.2, 8), this.M(b, { metal: 0.9, rough: 0.2 }), 0.02, 0.16, 0.11, -0.3); }
            else if (A.style === 'bandera') { this.add(p, cyl(0.014, 0.014, 1.15, 10), this.M('#C9A15A'), 0, 0.3, 0.07); this.add(p, ball(0.03, 12), this.M('#F3C64F', { metal: 0.8, rough: 0.3 }), 0, 0.89, 0.07); const fl = canvasTex(`band${a}${b}`, S, 160, x => { x.fillStyle = a; x.fillRect(0, 0, S, 160); x.fillStyle = '#fff'; x.fillRect(0, 53, S, 54); sun(x, 128, 80, 50, b, a); }); this.flag = this.add(p, G('bandera', () => new THREE.PlaneGeometry(0.56, 0.36, 12, 4)).clone(), this.M('#fff', { map: fl, double: true }), 0.29, 0.68, 0.07); }
            else if (A.style === 'guitarra') { const g = new THREE.Group(); g.position.set(-0.02, 0.36, 0.23); g.rotation.set(0, 0, 0.95); t.add(g); this.extras.push(g); this.add(g, shape('guit', [[-0.13, -0.2], [0, -0.13], [0.13, -0.2], [0.15, -0.04], [0.08, 0.04], [0.12, 0.16], [0.03, 0.09], [-0.03, 0.09], [-0.12, 0.16], [-0.08, 0.04], [-0.15, -0.04]], 0.05), this.M(a, { rough: 0.25 })); this.add(g, box(0.045, 0.52, 0.03, 0.008), this.M('#8B5A2B'), 0, 0.32, 0.02); this.add(g, box(0.08, 0.12, 0.03, 0.012), this.M(b), 0, 0.62, 0.02); [0.02, -0.05].forEach(y => this.add(g, box(0.09, 0.025, 0.02, 0.006), this.M('#E8E8E8', { metal: 0.6, rough: 0.3 }), 0, y, 0.036)); }
            else if (A.style === 'tambor') { const g = new THREE.Group(); g.position.set(0.05, -0.02, 0.32); g.rotation.set(0.25, 0, 0.18); t.add(g); this.extras.push(g); const x = canvasTex(`tamb${a}${b}`, S, 128, c => { c.fillStyle = a; c.fillRect(0, 0, S, 128); for (let i = 0; i < S; i += 32) { c.fillStyle = (i / 32) % 2 ? b : '#2E6DB4'; c.fillRect(i, 30, 32, 68); c.fillStyle = 'rgba(0,0,0,.2)'; c.fillRect(i, 0, 2, 128); } }); this.add(g, cyl(0.17, 0.12, 0.46, 26), this.M('#fff', { map: x })); this.add(g, cyl(0.165, 0.165, 0.02, 26), this.M('#F2E6CC'), 0, 0.235, 0); [0.19, 0.0, -0.19].forEach(y => this.add(g, torus(0.146 + y * 0.12, 0.011), this.M('#C9CED6', { metal: 0.8, rough: 0.3 }), 0, y, 0, Math.PI / 2)); this.add(t, box(0.05, 0.75, 0.015, 0.006), this.M('#fff'), 0, 0.3, 0.172, 0, 0, 0.75); }
            else if (A.style === 'pelota') this.add(p, ball(0.15, 26), this.M('#fff', { map: ballTex(), rough: 0.5 }), 0, -0.06, 0.14);
            else if (A.style === 'trofeo') { const g = this.M(a, { metal: 0.9, rough: 0.2 }); this.add(p, box(0.15, 0.07, 0.15, 0.015), this.M(b), 0, -0.02, 0.12); this.add(p, cyl(0.02, 0.045, 0.12, 14), g, 0, 0.07, 0.12); this.add(p, cyl(0.12, 0.05, 0.18, 24), g, 0, 0.21, 0.12); [-1, 1].forEach(k => this.add(p, torus(0.05, 0.013), g, k * 0.125, 0.22, 0.12)); }
        }
    }
    // ---------- Animación ----------
    play(name, asBase) { if (name === 'turn') return; if (!CLIPS.includes(name)) name = 'idle'; if (asBase) { this.base = name; if (ONCE[this.cur] && this.cur !== name && this.now - this.t0 < ONCE[this.cur] && this.once) return; } this.once = !asBase; this.cur = name; this.t0 = this.now; }
    pose(name, t) {
        const s = Math.sin, r = { body: [0, 0, 0], torso: [0, 0, 0], head: [0, 0, 0], armL: [0, 0, -0.07], armR: [0, 0, 0.07], foreL: [-0.12, 0, 0], foreR: [-0.12, 0, 0], legL: [0, 0, 0], legR: [0, 0, 0], shinL: [0, 0, 0], shinR: [0, 0, 0], footL: [0, 0, 0], footR: [0, 0, 0], y: 0 };
        const br = s(t * 2.1); r.torso[0] = br * 0.012; r.head[0] = -br * 0.02; r.head[1] = s(t * 0.7) * 0.12; r.armL[2] -= br * 0.02; r.armR[2] += br * 0.02;
        if (name === 'walk') { const w = s(t * 7), c = Math.cos(t * 7); r.legL[0] = w * 0.62; r.legR[0] = -w * 0.62; r.shinL[0] = Math.max(0, c) * 0.75; r.shinR[0] = Math.max(0, -c) * 0.75; r.armL[0] = -w * 0.6; r.armR[0] = w * 0.6; r.foreL[0] = r.foreR[0] = -0.4; r.torso[1] = w * 0.09; r.y = Math.abs(c) * 0.03; r.head[1] = -w * 0.06; }
        else if (name === 'wave') { r.armR = [0, 0, 2.55 + s(t * 9) * 0.12]; r.foreR = [0, 0, 0.35 + s(t * 9) * 0.42]; r.head[2] = -0.1; r.torso[2] = 0.03; }
        else if (name === 'dance') { const b = t * 5.2; r.y = Math.abs(s(b)) * 0.055; r.torso[2] = s(b) * 0.13; r.torso[1] = s(b / 2) * 0.35; r.head[2] = -s(b) * 0.14; r.armL = [-1.2 + s(b) * 0.5, 0, -0.5]; r.armR = [-1.2 - s(b) * 0.5, 0, 0.5]; r.foreL[0] = -1.2; r.foreR[0] = -1.2; r.legL[0] = Math.max(0, s(b)) * -0.5; r.legR[0] = Math.max(0, -s(b)) * -0.5; r.shinL[0] = Math.max(0, s(b)) * 0.8; r.shinR[0] = Math.max(0, -s(b)) * 0.8; }
        else if (name === 'candombe') { const b = t * 7.4; r.y = Math.abs(s(b / 2)) * 0.03; r.torso[0] = 0.1; r.torso[2] = s(b / 2) * 0.09; r.armL = [-0.85 + Math.max(0, s(b)) * 0.45, 0, 0.22]; r.armR = [-0.85 + Math.max(0, -s(b + 0.8)) * 0.6, 0, -0.22]; r.foreL[0] = -0.75; r.foreR[0] = -0.75; r.legL[0] = s(b / 2) * 0.25; r.legR[0] = -s(b / 2) * 0.25; r.shinL[0] = 0.2; r.shinR[0] = 0.2; r.head[0] = s(b) * 0.07; }
        else if (name === 'jump') { const u = (t % 1.15) / 1.15, a = u > 0.2 && u < 0.8 ? s((u - 0.2) / 0.6 * Math.PI) : 0, k = u <= 0.2 ? u / 0.2 : u >= 0.8 ? (1 - u) / 0.2 : 0; r.y = a * 0.34 - k * 0.09; r.legL[0] = r.legR[0] = -k * 0.6 - a * 0.25; r.shinL[0] = r.shinR[0] = k * 1.15 + a * 0.5; r.armL = [-a * 2.6 + k * 0.5, 0, -0.25]; r.armR = [-a * 2.6 + k * 0.5, 0, 0.25]; }
        else if (name === 'pose_cintura') { r.armL = [0.12, 0, -0.75]; r.armR = [0.12, 0, 0.75]; r.foreL = [-0.35, 0, 1.45]; r.foreR = [-0.35, 0, -1.45]; r.legL[2] = -0.1; r.legR[2] = 0.1; }
        else if (name === 'pose_festejo') { r.armL = [0, 0, -2.6 + s(t * 6) * 0.1]; r.armR = [0, 0, 2.6 - s(t * 6) * 0.1]; r.foreL = [0, 0, -0.2]; r.foreR = [0, 0, 0.2]; r.y = Math.abs(s(t * 6)) * 0.035; r.head[0] = -0.16; r.legL[2] = -0.08; r.legR[2] = 0.08; }
        const h = this.holding, calm = ['idle', 'walk', 'pose_cintura'].includes(name);
        if (h && calm) { if (h === 'guitarra') { r.armR = [-0.35, 0, 0.3]; r.foreR = [-1.15 + s(t * 8) * 0.1, 0, -0.5]; r.armL = [-0.75, 0, -0.55]; r.foreL = [-1.35, 0, 0]; } else if (h === 'tambor') { r.armR = [-0.55 + Math.max(0, s(t * 6)) * 0.25, 0, 0]; r.foreR[0] = -0.8; r.armL = [-0.55 + Math.max(0, -s(t * 6)) * 0.25, 0, 0]; r.foreL[0] = -0.8; } else { r.armR = [-0.35, 0, 0.12]; r.foreR = [-0.95, 0, 0]; } }
        return r;
    }
    write(r, k) { const n = this.n; for (const j in r) { if (j === 'y') { n.body.position.y += (r.y - n.body.position.y) * k; continue; } const o = n[j].rotation; o.x += (r[j][0] - o.x) * k; o.y += (r[j][1] - o.y) * k; o.z += (r[j][2] - o.z) * k; } n.handR.rotation.x = this.holding && !['guitarra', 'tambor'].includes(this.holding) ? -(n.armR.rotation.x + n.foreR.rotation.x) : 0; }
    freeze(name, t) { this.now = t; this.write(this.pose(name, t), 1); this.soft(t); }
    soft(t) {
        if (this.wings) this.wings.forEach(w => { if (w.parent) w.rotation.y = w.userData.k * (0.35 + Math.sin(t * 2.6) * 0.16); });
        if (this.cape && this.cape.parent) this.cape.rotation.x = 0.05 + Math.sin(t * 1.8) * 0.035 + (this.cur === 'walk' ? 0.3 : 0);
        if (this.flames) this.flames.forEach((f, i) => { f.scale.y = 0.85 + Math.sin(t * 31 + i * 2) * 0.2; });
        if (this.flag && this.flag.parent) { const p = this.flag.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) + 0.28; p.setZ(i, Math.sin(u * 9 - t * 5) * 0.045 * u * 1.8); } p.needsUpdate = true; this.flag.geometry.computeVertexNormals(); }
    }
    update(dt, t) {
        this.now += dt; if (this.once && ONCE[this.cur] && this.now - this.t0 > ONCE[this.cur]) { this.once = false; this.cur = this.base; this.t0 = this.now; }
        else if (this.once && !ONCE[this.cur] && this.now - this.t0 > 6) { this.once = false; this.cur = this.base; }
        this.write(this.pose(this.cur, ONCE[this.cur] ? this.now - this.t0 : this.now), 1 - Math.exp(-dt * 14)); this.soft(this.now);
        if (this.faceMat) { if (t > this.blinkAt + 0.13) this.blinkAt = t + 2.2 + Math.random() * 3.2; const m = t > this.blinkAt ? this.eyeShut : this.eyeOpen; if (this.faceMat.map !== m) this.faceMat.map = m; }
        if (this.fx) this.fx.update(dt, t);
    }
    dispose() { this.clear(); if (this.fx) this.fx.dispose(); }
}
function txtMedal(av, t, a) { av.add(t, cyl(0.036, 0.036, 0.004, 24), av.M('#fff', { map: canvasTex('medal' + a, 128, 128, x => { x.fillStyle = a; x.fillRect(0, 0, 128, 128); sun(x, 64, 64, 58, shade(a, -0.45)); }) }), 0, 0.38, 0.189, Math.PI / 2); }

function makeEffect(it, root) {
    const group = new THREE.Group(); root.add(group);
    const n = it.style === 'chispas' ? 80 : 110;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    const c1 = new THREE.Color(it.color), c2 = new THREE.Color(it.color2);
    for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, r = 0.42 + Math.random() * 0.22;
        pos.set([Math.cos(a) * r, Math.random() * 1.9, Math.sin(a) * r], i * 3);
        const c = i % 2 ? c1 : c2; col.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const pmat = new THREE.PointsMaterial({ size: 0.035, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending });
    const pts = new THREE.Points(geo, pmat);
    const rgeo = new THREE.TorusGeometry(0.5, 0.012, 8, 48), rmat = new THREE.MeshBasicMaterial({ color: c1.clone().multiplyScalar(1.5) });
    const ring = new THREE.Mesh(rgeo, rmat);
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.02;
    group.add(pts, ring);
    const rise = it.style !== 'aura';
    return {
        group,
        update(dt, t) {
            pts.rotation.y = t * 0.6; ring.scale.setScalar(1 + Math.sin(t * 3) * 0.04);
            if (rise) { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { let y = p.getY(i) + dt * 0.5; if (y > 2) y = 0; p.setY(i, y); } p.needsUpdate = true; }
        },
        dispose() { geo.dispose(); pmat.dispose(); rgeo.dispose(); rmat.dispose(); }
    };
}

// ---------- Escena (lobby) ----------
function makeScene(renderer, bgId, q) {
    const bg = BG[bgId] || BG.cielo;
    const scene = new THREE.Scene();
    scene.background = bgTexture(bg);
    let env = envByRenderer.get(renderer);
    if (!env) { const pm = new THREE.PMREMGenerator(renderer); env = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); envByRenderer.set(renderer, env); }
    scene.environment = env;
    const deco = new THREE.Group(); deco.userData.deco = true; scene.add(deco);
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.8, 0.12, 48), new THREE.MeshStandardMaterial({ color: bg.floor, roughness: 0.85 }));
    floor.position.y = -0.06; floor.receiveShadow = true; deco.add(floor);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.77, 0.012, 8, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color(bg.rim).multiplyScalar(1.3) }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.002; deco.add(ring);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.32, 32), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false }));
    disc.rotation.x = -Math.PI / 2; disc.position.y = 0.003; deco.add(disc);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 0.6));
    const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(1.6, 3, 2.4); scene.add(key);
    const rim = new THREE.DirectionalLight(0x9fd0ff, 1.2); rim.position.set(-2, 2, -2.2); scene.add(rim);
    if (q === 'alta') {
        key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0005;
        Object.assign(key.shadow.camera, { left: -1, right: 1, top: 2.2, bottom: -0.2, near: 0.5, far: 8 });
        disc.visible = false;
    }
    scene.userData.bgId = bgId;
    scene.userData.deco = deco;
    return scene;
}
function disposeScene(scene) {
    scene.userData.deco.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
}
function makeCamera(aspect) {
    const cam = new THREE.PerspectiveCamera(28, aspect, 0.1, 30);
    cam.position.set(0, 1.3, 4.9); cam.lookAt(0, 1.04, 0);
    return cam;
}

// ---------- Vista interactiva ----------
function mount(container, ch, opts = {}) {
    if (!supported) return null;
    const q = quality();
    const w = opts.w || 320, h = opts.h || Math.round(w * 1.4);
    const renderer = new THREE.WebGLRenderer({ antialias: q === 'alta', powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(q === 'alta' ? 2 : 1, window.devicePixelRatio || 1));
    renderer.setSize(w, h);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = q === 'alta';
    const el = renderer.domElement;
    el.style.cssText = 'display:block;width:100%;height:auto;touch-action:pan-y;cursor:grab';
    container.innerHTML = ''; container.appendChild(el);
    const cam = makeCamera(w / h);
    let scene = null, av = null, yaw = 0.25, vel = 0, dragging = false, lastX = 0, alive = true, pending = [ch, opts.override];
    const clock = new THREE.Clock();
    function setChar(c, override) {
        pending = [c, override];
                const bgId = (c && c.bg) || 'cielo';
        if (!scene || scene.userData.bgId !== bgId) { if (scene) disposeScene(scene); scene = makeScene(renderer, bgId, q); if (av) scene.add(av.root); }
        if (!av) { av = new Avatar(); scene.add(av.root); }
        av.apply(c, override);
        draw(0);
    }
    function draw(dt) {
        if (!scene || !av) return;
        av.root.rotation.y = yaw;
        av.update(dt, clock.elapsedTime);
        renderer.render(scene, cam);
    }
    setChar(...pending);
    el.addEventListener('pointerdown', e => { dragging = true; lastX = e.clientX; el.setPointerCapture(e.pointerId); el.style.cursor = 'grabbing'; });
    el.addEventListener('pointermove', e => { if (!dragging) return; const dx = e.clientX - lastX; lastX = e.clientX; yaw += dx * 0.012; vel = dx * 0.012; });
    const up = () => { dragging = false; el.style.cursor = 'grab'; };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    let attached = false, detachedFrames = 0;
    (function loop() {
        if (!alive) return;
        // se libera solo si estuvo en la página y la sacaron (no mientras se está insertando)
        if (document.body.contains(el)) { attached = true; detachedFrames = 0; }
        else if (attached && ++detachedFrames > 30) { destroy(); return; }
        requestAnimationFrame(loop);
        const dt = Math.min(0.05, clock.getDelta());
        if (el.offsetParent === null) return;      // oculto: no dibujar
        if (!dragging) { yaw += vel; vel *= 0.93; }
        draw(dt);
    })();
    function destroy() { alive = false; if (av) av.dispose(); if (scene) disposeScene(scene); renderer.dispose(); }
    return {
        setChar, destroy,
        play(name) { if (av) av.play(name); },
        turn() { vel = 0.11; }
    };
}

// ---------- Imagen fija (tarjetas de la tienda y foto de la cédula) ----------
let snapR = null, snapAv = null, snapScene = null;
const snapCache = new Map();
function snapshot(ch, override, w = 260, h = 364, at = null) {
    if (!supported) return null;
    const key = JSON.stringify([ch, override, w, h, at, Object.values(Object.assign({}, ch && ch.equip, override)).map(c => resolver(c))]);
    if (snapCache.has(key)) return snapCache.get(key);
    if (!snapR) {
        snapR = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
        snapR.outputColorSpace = THREE.SRGBColorSpace; snapR.toneMapping = THREE.ACESFilmicToneMapping; snapR.setPixelRatio(1);
    }
    snapR.setSize(w, h);
    const bgId = (ch && ch.bg) || 'cielo';
    if (!snapScene || snapScene.userData.bgId !== bgId) { if (snapScene) disposeScene(snapScene); snapScene = makeScene(snapR, bgId, 'baja'); if (snapAv) snapScene.add(snapAv.root); }
    if (!snapAv) { snapAv = new Avatar(); snapScene.add(snapAv.root); }
    snapAv.apply(ch, override);
    // capa, mochila, alas y jetpack se muestran de espaldas
    const back = override && override.espalda && !(at && at.head);
    snapAv.root.rotation.y = at && at.yaw !== undefined ? at.yaw : back ? 2.6 : 0.38;
    snapAv.freeze((at && at.clip) || baseClip(ch || {}), at && at.time !== undefined ? at.time : 0.6);
    const cam = makeCamera(w / h);
    if (at && at.head) { cam.fov = 20; const y = 1.47 * snapAv.root.scale.y; cam.position.set(0, y + 0.04, 2.6); cam.lookAt(0, y, 0); }
    else { cam.fov = 26; cam.position.set(0, 1.25, 4.9); cam.lookAt(0, 1.01, 0); }
    cam.updateProjectionMatrix();
    snapR.render(snapScene, cam);
    const url = snapR.domElement.toDataURL('image/webp', 0.86);
    if (snapCache.size > 150) snapCache.clear();
    snapCache.set(key, url);
    return url;
}

const api = {
    supported, ready: false, mount, snapshot, quality,
    // ya no se descarga ningún modelo: queda listo al importar el módulo
    load() { if (!api.ready && supported) { api.ready = true; window.dispatchEvent(new Event('rod3d-ready')); } return Promise.resolve(true); },
    portrait(ch, size = 320) { return snapshot(ch, null, size, size, { head: true, yaw: 0.22, clip: 'idle' }); },
    async createAvatar(ch, override) { const av = new Avatar(); av.apply(ch, override); return av; },
    setQuality(q) { try { localStorage.setItem(QKEY, q); } catch (e) { } },
    setResolver(fn) { resolver = fn; snapCache.clear(); }
};
window.Rod3D = api;
window.dispatchEvent(new Event('rod3d-module'));

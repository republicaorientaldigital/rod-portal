// =====================================================================
// R.O.D. · ROD GAME — construí tu ciudad uruguaya
// Constructor de ciudades en vista isométrica (canvas 2D, sin imágenes
// externas). La partida se guarda en el navegador y, con sesión iniciada,
// también en la cuenta (supabase-cuentas.sql). La plata del juego es propia
// de cada ciudad: no son POD y no se mezcla con la billetera.
// =====================================================================
(function () {
    'use strict';
    const N = 26, TW = 64, TH = 32, SS = 2, KEY = 'rod_ciudad_v1', MONTH = 3000;
    const DEPTS = ['Artigas', 'Canelones', 'Cerro Largo', 'Colonia', 'Durazno', 'Flores', 'Florida', 'Lavalleja', 'Maldonado', 'Montevideo', 'Paysandú', 'Río Negro', 'Rivera', 'Rocha', 'Salto', 'San José', 'Soriano', 'Tacuarembó', 'Treinta y Tres'];
    const COSTA = ['Montevideo', 'Canelones', 'Maldonado', 'Rocha', 'Colonia', 'San José'], LITORAL = ['Artigas', 'Salto', 'Paysandú', 'Río Negro', 'Soriano'];
    // id: [nombre, ícono, precio, mantenimiento, tamaño, población para habilitarlo, efectos, descripción]
    const T = {
        calle: ['Calle', '🛣️', 10, 0.4, 1, 0, {}, 'Conecta todo. Tiene que llegar hasta la ruta.'],
        R: ['Casas', '🏠', 20, 0, 1, 0, {}, 'Zona de viviendas. Crece sola si hay calle, luz, agua y trabajo.'],
        C: ['Comercios', '🛒', 25, 0, 1, 0, {}, 'Almacenes, bares y shoppings. Dan trabajo y necesitan clientes.'],
        I: ['Industria', '🏭', 25, 0, 1, 0, { pol: [12, 4] }, 'Mucho trabajo, pero contamina. Mejor lejos de las casas.'],
        molino: ['Molino eólico', '🌬️', 700, 16, 1, 0, { luz: 260 }, 'Luz limpia para unas 260 personas.'],
        usina: ['Usina térmica', '⚡', 1600, 55, 2, 0, { luz: 1200, pol: [22, 6] }, 'Mucha luz, pero contamina.'],
        represa: ['Represa', '🌊', 9000, 120, 2, 2000, { luz: 9000, agua1: 1 }, 'Va al lado del agua.'],
        pozo: ['Pozo de agua', '💧', 500, 10, 1, 0, { agua: 260 }, 'Agua para unas 260 personas.'],
        tanque: ['Planta de agua', '🚰', 3200, 60, 2, 700, { agua: 4200 }, 'Agua potable para un barrio entero.'],
        arbol: ['Árboles', '🌳', 12, 0, 1, 0, { fun: [5, 2], pol: [-6, 2] }, 'Tapan el humo y alegran la cuadra.'],
        plaza: ['Plaza', '⛲', 160, 5, 1, 0, { fun: [18, 4] }, 'Con hamacas y banco para tomar mate.'],
        rambla: ['Rambla', '🌅', 90, 3, 1, 0, { fun: [22, 5], agua1: 1 }, 'Va al lado del agua. Mate, bici y atardecer.'],
        feria: ['Feria vecinal', '🥕', 320, 9, 1, 100, { fun: [14, 5], com: 12 }, 'Frutas, verduras y tortas fritas.'],
        parrillada: ['Parrillada', '🥩', 380, 9, 1, 150, { fun: [18, 5], com: 10 }, 'El olor a asado sube la felicidad.'],
        cancha: ['Cancha', '⚽', 700, 14, 2, 200, { fun: [26, 7] }, 'Baby fútbol todos los sábados.'],
        tablado: ['Tablado', '🎭', 1200, 24, 2, 400, { fun: [32, 8] }, 'Murga, candombe y carnaval.'],
        escuela: ['Escuela', '🏫', 800, 28, 1, 60, { edu: [36, 7] }, 'Túnica blanca y moña azul.'],
        liceo: ['Liceo', '🎒', 2000, 55, 2, 600, { edu: [48, 10] }, 'Con educación crecen los edificios grandes.'],
        uni: ['Universidad', '🎓', 9000, 160, 3, 3500, { edu: [70, 18] }, 'Orgullo del departamento.'],
        poli: ['Policlínica', '🩺', 850, 30, 1, 80, { sal: [36, 7] }, 'Consultas y vacunas del barrio.'],
        hospital: ['Hospital', '🏥', 5500, 120, 2, 1500, { sal: [66, 14] }, 'Atiende a media ciudad.'],
        comisaria: ['Comisaría', '👮', 850, 30, 1, 150, { seg: [40, 8] }, 'Barrios más seguros.'],
        bomberos: ['Bomberos', '🚒', 850, 30, 1, 250, { seg: [28, 9], fuego: 1 }, 'Evitan que los incendios se lleven edificios.'],
        intendencia: ['Intendencia', '🏛️', 3500, 60, 2, 500, { fun: [12, 6], unico: 1, imp: 0.12 }, 'Mejora la recaudación un 12 %.'],
        terminal: ['Terminal de ómnibus', '🚌', 2800, 50, 2, 900, { com: 70, unico: 1 }, 'Trae visitantes para los comercios.'],
        puerto: ['Puerto', '⚓', 7000, 90, 2, 1800, { ind: 160, agua1: 1, unico: 1 }, 'Va al lado del agua. Abre mercados para la industria.'],
        faro: ['Faro', '🗼', 1800, 15, 1, 700, { fun: [30, 7], agua1: 1 }, 'Va al lado del agua. Postal asegurada.'],
        mate: ['Monumento al Mate', '🧉', 6000, 20, 2, 2500, { fun: [45, 12], unico: 1 }, 'El mate más grande del mundo.'],
        estadio: ['Estadio', '🏟️', 12000, 150, 3, 3000, { fun: [60, 16], com: 80, unico: 1 }, '¡Uruguay nomá!']
    };
    const IDS = Object.keys(T), CATS = [['Zonas', '🏘️', ['calle', 'R', 'C', 'I']], ['Luz y agua', '💡', ['molino', 'pozo', 'usina', 'tanque', 'represa']], ['Servicios', '🏫', ['escuela', 'poli', 'comisaria', 'bomberos', 'liceo', 'hospital', 'uni']], ['Disfrute', '🧉', ['arbol', 'plaza', 'rambla', 'feria', 'parrillada', 'cancha', 'tablado', 'faro', 'mate', 'estadio']], ['Ciudad', '🏛️', ['intendencia', 'terminal', 'puerto']]];
    const CAP = { R: [0, 6, 26, 88], C: [0, 6, 20, 56], I: [0, 10, 28, 60] };
    const RANK = [[0, 'Paraje'], [60, 'Pueblo'], [400, 'Villa'], [1200, 'Ciudad'], [3500, 'Capital departamental'], [6000, 'Metrópolis oriental']];
    const GOALS = [
        ['Trazá 8 calles desde la ruta', s => s.n.calle >= 8 + s.road0, 300], ['Marcá 6 zonas de casas al lado de la calle', s => s.n.R >= 6, 300],
        ['Poné un molino y un pozo de agua', s => (s.n.molino || s.n.usina) && s.n.pozo, 500], ['Llegá a 30 habitantes', s => s.pop >= 30, 400],
        ['Sumá 3 comercios y 3 industrias', s => s.n.C >= 3 && s.n.I >= 3, 500], ['Abrí la primera escuela', s => s.n.escuela, 600], ['Llegá a 200 habitantes', s => s.pop >= 200, 1000],
        ['Poné policlínica y comisaría', s => s.n.poli && s.n.comisaria, 1000], ['Felicidad de 70 o más', s => s.happy >= 70 && s.pop >= 200, 1200], ['Llegá a 600 habitantes', s => s.pop >= 600, 2000],
        ['Inaugurá la Intendencia', s => s.n.intendencia, 2000], ['Carnaval: construí un tablado', s => s.n.tablado, 1500], ['Llegá a 1.500 habitantes', s => s.pop >= 1500, 3000],
        ['Juntá $ 15.000', s => s.money >= 15000, 1000], ['Llegá a 3.500 habitantes', s => s.pop >= 3500, 5000], ['Levantá el Monumento al Mate', s => s.n.mate, 3000], ['Inaugurá el estadio', s => s.n.estadio, 5000], ['Convertite en Metrópolis: 6.000 habitantes', s => s.pop >= 6000, 10000]];

    const $ = id => document.getElementById(id);
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const fmt = n => Math.round(n).toLocaleString('es-UY');
    const ix = (x, y) => y * N + x, inb = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
    const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    let g = null, visiting = null, built = false, visible = false;

    // ---------- Terreno ----------
    function terrain(dept, seed) {
        const r = rng(seed), t = new Uint8Array(N * N), k = r() * 6;
        const kind = COSTA.includes(dept) ? 'costa' : LITORAL.includes(dept) ? 'rio' : 'campo';
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
            if (kind === 'costa') { const e = N - 5 + Math.sin(x * 0.45 + k) * 1.4; if (y > e) t[ix(x, y)] = 1; else if (y > e - 1.5) t[ix(x, y)] = 2; }
            else if (kind === 'rio') { const e = 4 + Math.sin(y * 0.4 + k) * 1.3; if (x < e) t[ix(x, y)] = 1; else if (x < e + 0.8) t[ix(x, y)] = 2; }
            else { const c = 6 + Math.sin(x * 0.35 + k) * 2.6; if (Math.abs(y - c) < 0.8 && Math.abs(x - 13) > 0) t[ix(x, y)] = 1; }
        }
        return t;
    }
    function fresh(name, dept) {
        const seed = [...(dept + name)].reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 7) || 1;
        const s = { name, dept, seed, ter: terrain(dept, seed), b: new Array(N * N).fill(null), money: 9000, tax: 9, months: 0, goal: 0, pop: 0, happy: 60, road0: 0 };
        const r = rng(seed + 9);
        for (let i = 0; i < N * N; i++) if (!s.ter[i] && r() < 0.1) s.b[i] = { t: 'arbol', v: i % 4, l: 0 };
        for (let y = 0; y < 5; y++) { const i = ix(13, y); s.ter[i] = 0; s.b[i] = { t: 'calle', v: 0, l: 1 }; s.road0++; }   // la ruta nacional
        for (let x = 10; x < 17; x++) for (let y = 4; y < 11; y++) { const c = s.b[ix(x, y)]; if (c && c.t === 'arbol') s.b[ix(x, y)] = null; }
        derive(s); return s;
    }
    const C36 = '0123456789abcdefghijklmnopqrstuvwxyz';
    const pack = s => ({ v: 1, name: s.name, dept: s.dept, seed: s.seed, money: Math.round(s.money), tax: s.tax, months: s.months, goal: s.goal, b: s.b.map(c => !c ? '..' : c.ref !== undefined ? '--' : C36[IDS.indexOf(c.t)] + C36[c.l * 4 + (c.v & 3)]).join('') });
    function unpack(d) {
        if (!d || d.v !== 1 || typeof d.b !== 'string' || d.b.length !== N * N * 2 || !DEPTS.includes(d.dept)) return null;
        const num = (v, a, b, z) => Number.isFinite(+v) ? Math.min(b, Math.max(a, +v)) : z;
        const s = { name: String(d.name || 'Mi ciudad').slice(0, 24), dept: d.dept, seed: d.seed | 0, ter: terrain(d.dept, d.seed | 0), b: new Array(N * N).fill(null), money: num(d.money, -1e6, 1e9, 9000), tax: num(d.tax, 0, 20, 9), months: num(d.months, 0, 1e7, 0) | 0, goal: num(d.goal, 0, GOALS.length, 0) | 0, pop: 0, happy: 60, road0: 5 };
        for (let y = 0; y < 5; y++) s.ter[ix(13, y)] = 0;
        for (let i = 0; i < N * N; i++) {
            const id = IDS[C36.indexOf(d.b[i * 2])], q = C36.indexOf(d.b[i * 2 + 1]); if (!id || q < 0) continue;
            const x = i % N, y = i / N | 0, z = T[id][4]; if (x + z > N || y + z > N) continue;
            s.b[i] = { t: id, v: q & 3, l: Math.min(3, q >> 2) };
            for (let a = 0; a < z; a++) for (let c = 0; c < z; c++) if (a || c) s.b[ix(x + c, y + a)] = { ref: i };
        }
        derive(s); return s;
    }

    // ---------- Simulación ----------
    const FIELDS = ['fun', 'edu', 'sal', 'seg', 'pol'];
    function derive(s) {   // lo que depende solo de lo construido
        const n = {}; IDS.forEach(k => { n[k] = 0; }); s.n = n; s.luz = 0; s.agua = 0; s.upkeep = 0; s.comX = 0; s.indX = 0; s.fuego = 0; s.imp = 0;
        const con = s.con = new Uint8Array(N * N), q = []; for (let y = 0; y < 1; y++) if (s.b[ix(13, 0)] && s.b[ix(13, 0)].t === 'calle') { con[ix(13, 0)] = 1; q.push([13, 0]); }
        while (q.length) { const [x, y] = q.pop(); [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([a, b]) => { const X = x + a, Y = y + b; if (inb(X, Y) && !con[ix(X, Y)] && s.b[ix(X, Y)] && s.b[ix(X, Y)].t === 'calle') { con[ix(X, Y)] = 1; q.push([X, Y]); } }); }
        FIELDS.forEach(f => { s[f] = new Float32Array(N * N); });
        s.b.forEach((c, i) => {
            if (!c || c.ref !== undefined) return; const d = T[c.t], z = d[4], x = i % N, y = i / N | 0, e = d[6]; n[c.t]++; s.upkeep += d[3];
            c.on = c.t === 'calle' ? !!con[i] : ['arbol', 'plaza', 'rambla'].includes(c.t) || touches(s, x, y, z, k => con[k]);
            if (!c.on) return; if (e.luz) s.luz += e.luz; if (e.agua) s.agua += e.agua; if (e.com) s.comX += e.com; if (e.ind) s.indX += e.ind; if (e.fuego) s.fuego = 1; if (e.imp) s.imp = e.imp;
            FIELDS.forEach(f => { if (!e[f] || (c.t === 'I' && !c.l)) return; const [p, r] = e[f], cx = x + (z - 1) / 2, cy = y + (z - 1) / 2, R = r + z / 2; for (let Y = Math.max(0, Math.floor(cy - R)); Y <= Math.min(N - 1, cy + R); Y++) for (let X = Math.max(0, Math.floor(cx - R)); X <= Math.min(N - 1, cx + R); X++) { const dist = Math.hypot(X - cx, Y - cy); if (dist <= R) s[f][ix(X, Y)] += p * (1 - 0.65 * dist / R); } });
        });
        totals(s);
    }
    function touches(s, x, y, z, ok) { for (let k = 0; k < z; k++) for (const [a, b] of [[x + k, y - 1], [x + k, y + z], [x - 1, y + k], [x + z, y + k]]) if (inb(a, b) && ok(ix(a, b))) return true; return false; }
    function totals(s) {
        let pop = 0, com = 0, ind = 0, h = 0, w = 0; const cap = (v, m) => Math.min(m, v);
        s.b.forEach((c, i) => {
            if (!c || c.ref !== undefined) return; if (c.t === 'C') com += CAP.C[c.l]; else if (c.t === 'I') ind += CAP.I[c.l];
            else if (c.t === 'R' && c.l) { const p = CAP.R[c.l]; pop += p; w += p; h += p * (cap(s.fun[i], 55) * 0.42 + cap(s.edu[i], 60) * 0.2 + cap(s.sal[i], 60) * 0.2 + cap(s.seg[i], 60) * 0.18 - cap(Math.max(0, s.pol[i]), 60) * 0.7); }
        });
        s.pop = pop; s.com = com; s.ind = ind; s.jobs = com + ind; const work = pop * 0.55;
        s.dR = Math.round((s.jobs + 24 - work) * 1.1 + (s.happy - 50) * 0.4); s.dC = Math.round(pop * 0.3 + s.comX + 6 - com); s.dI = Math.round(pop * 0.28 + s.indX + 12 - ind);
        s.needLuz = pop + s.jobs * 0.5; s.needAgua = pop + s.jobs * 0.3; s.okLuz = s.luz >= s.needLuz && s.luz > 0; s.okAgua = s.agua >= s.needAgua && s.agua > 0;
        const unemp = pop > 60 ? Math.max(0, work - s.jobs) / work : 0; s.unemp = unemp;
        const big = Math.min(1, pop / 900);   // a un pueblo chico no se le exige todo
        let H = 62 - big * 18 + (w ? h / w : 0) - (s.tax - 9) * 2.6 - unemp * 34; if (pop && !s.okLuz) H -= 18; if (pop && !s.okAgua) H -= 18; if (s.boost) H += s.boost[0];
        s.target = Math.max(0, Math.min(100, H)); s.income = (pop * 0.5 + s.jobs * 0.66) * (s.tax / 9) * (1 + s.imp) * (1 - 0.3 * Math.min(1, pop / 6000));
    }
    const score = (s, i, t) => t === 'I' ? 55 + (s.seg[i] > 0 ? 12 : 0) + (s.edu[i] > 0 ? 12 : 0) : 22 + Math.min(45, s.fun[i]) * 0.7 + Math.min(50, s.edu[i]) * 0.42 + Math.min(50, s.sal[i]) * 0.42 + Math.min(50, s.seg[i]) * 0.36 - Math.max(0, s.pol[i]) * (t === 'R' ? 1.1 : 0.5);
    function month(s, say) {
        s.months++; if (s.boost && --s.boost[1] <= 0) s.boost = null;
        s.happy += (s.target - s.happy) * 0.25; s.money += s.income - s.upkeep;
        const ok = s.okLuz && s.okAgua, dem = { R: s.dR, C: s.dC, I: s.dI }, z = []; s.b.forEach((c, i) => { if (c && CAP[c.t]) z.push(i); });
        for (let k = z.length - 1; k > 0; k--) { const j = Math.random() * (k + 1) | 0;[z[k], z[j]] = [z[j], z[k]]; }
        let ch = false; const max = 1 + Math.floor(z.length / 16); let up = 0, down = 0;
        for (const i of z) {
            const c = s.b[i], sc = score(s, i, c.t);
            if (c.on && ok && up < max && c.l < 3 && dem[c.t] > (c.l ? 6 : 0) && s.happy > 30 + c.l * 9 && sc >= [0, 38, 62][c.l] && Math.random() < [0.75, 0.3, 0.2][c.l]) { dem[c.t] -= CAP[c.t][c.l + 1] - CAP[c.t][c.l]; c.l++; up++; ch = true; }
            else if (c.l && down < max && ((!c.on && Math.random() < 0.3) || (!ok && Math.random() < 0.05) || (s.happy < 28 && c.t === 'R' && Math.random() < 0.1) || (c.t !== 'R' && dem[c.t] < -CAP[c.t][c.l] * 1.6 - 20 && Math.random() < 0.08))) { c.l--; down++; ch = true; }
        }
        if (ch) derive(s); else totals(s);
        const G = GOALS[s.goal]; if (G && G[1](s)) { s.money += G[2]; s.goal++; say(`🏆 ¡Objetivo cumplido! ${G[0]}. Premio: $ ${fmt(G[2])}`, 'ok'); }
        if (s.money < -400 && s.months - (s.aid || -99) >= 30) { s.aid = s.months; s.money = 1800; say('🆘 Llegó una partida de emergencia: arrancás de nuevo con $ 1.800. Revisá los gastos.', 'ok'); }
        if (s.months % 9 === 0 && s.pop > 50) event(s, say);
        else if (s.months % 5 === 0) hint(s, say);
        return ch;
    }
    function event(s, say) {
        const E = [
            [2, () => { s.boost = [9, 6]; say('⚽ ¡Ganó la celeste! Caravana y bocinazos: sube la felicidad.', 'ok'); }], [2, () => { s.boost = [7, 6]; say('🥁 Llamadas de candombe por la calle principal. ¡Qué fiesta!', 'ok'); }],
            [2, () => { const m = 100 + s.pop * 0.8; s.money += m; say(`🏖️ Semana de Turismo a full: los visitantes dejan $ ${fmt(m)}.`, 'ok'); }], [2, () => { s.boost = [5, 5]; say('🍩 Día de lluvia: torta frita para todos.', 'ok'); }],
            [2, () => { const m = 80 + s.pop * 0.4; s.money -= m; say(`🌪️ Temporal de Santa Rosa. Arreglos: $ ${fmt(m)}.`, 'mal'); }], [1, () => { s.boost = [-7, 4]; say('📢 Paro general de 24 horas. La gente está molesta.', 'mal'); }],
            [2, () => { if (s.fuego) { say('🚒 Hubo un incendio y los bomberos llegaron a tiempo.', 'ok'); return; } const l = s.b.map((c, i) => c && CAP[c.t] && c.l > 0 ? i : -1).filter(i => i >= 0); if (l.length) { const c = s.b[l[Math.random() * l.length | 0]]; c.l = 0; derive(s); G.dirty = true; say('🔥 Se incendió un edificio y no hay bomberos cerca. Construí un cuartel.', 'mal'); } }],
            [1, () => { s.money += 250; say('🐄 Buena zafra en el campo: entran $ 250 extra.', 'ok'); }]];
        let r = Math.random() * E.reduce((a, e) => a + e[0], 0); for (const e of E) { if ((r -= e[0]) < 0) return e[1](); }
    }
    function hint(s, say) {
        if (s.money < 0) return say('💸 Estás en rojo. Subí un poco los impuestos o frená las obras.', 'mal'); if (s.pop && !s.okLuz) return say('💡 Falta luz: construí un molino o una usina.', 'mal'); if (s.pop && !s.okAgua) return say('💧 Falta agua: construí un pozo.', 'mal');
        if (s.unemp > 0.18) return say('👷 Hay desocupación: marcá más comercios o industria.', 'mal'); if (s.tax > 12) return say('😤 Los vecinos se quejan de los impuestos.', 'mal'); if (s.pop > 120 && s.happy < 50) return say('🙁 La gente quiere plazas, escuela, salud y seguridad cerca de su casa.', 'mal');
        if (s.dC > 25) return say('🛒 Hacen falta más comercios.'); if (s.dR > 40) return say('🏠 Hay gente que quiere mudarse: marcá más zonas de casas.');
    }

    // ---------- Construir ----------
    function can(s, id, x, y) {
        const d = T[id], z = d[4]; if (!inb(x, y) || x + z > N || y + z > N) return 'No entra ahí.';
        if (s.pop < d[5]) return `Se habilita con ${fmt(d[5])} habitantes.`; if (d[6].unico && s.n[id]) return 'Ya tenés uno.';
        for (let a = 0; a < z; a++) for (let c = 0; c < z; c++) { const i = ix(x + c, y + a), k = s.b[i]; if (s.ter[i] === 1) { if (id === 'calle') continue; return 'No se puede construir en el agua.'; } if (k && !(k.t === 'arbol' && id !== 'arbol')) return 'Ya hay algo ahí.'; }
        if (d[6].agua1 && !touches(s, x, y, z, i => s.ter[i] === 1)) return 'Tiene que ir pegado al agua.';
        if (s.money < cost(s, id, x, y)) return 'No te alcanza la plata.'; return null;
    }
    const cost = (s, id, x, y) => id === 'calle' && inb(x, y) && s.ter[ix(x, y)] === 1 ? 90 : T[id][2];   // puente
    function place(s, id, x, y) { s.money -= cost(s, id, x, y); const z = T[id][4], i = ix(x, y); s.b[i] = { t: id, v: Math.random() * 4 | 0, l: 0, born: performance.now() }; for (let a = 0; a < z; a++) for (let c = 0; c < z; c++) if (a || c) s.b[ix(x + c, y + a)] = { ref: i }; }
    function raze(s, x, y) { let i = ix(x, y), c = s.b[i]; if (!c) return false; if (c.ref !== undefined) { i = c.ref; c = s.b[i]; } if (c.t === 'calle' && i % N === 13 && (i / N | 0) < 5) { say('La ruta nacional no se puede sacar.', 'mal'); return false; } const z = T[c.t][4]; for (let a = 0; a < z; a++) for (let k = 0; k < z; k++) s.b[i + a * N + k] = null; s.money += CAP[c.t] || c.t === 'arbol' ? 0 : T[c.t][2] * 0.3; return true; }

    // ---------- Dibujo de edificios (isométrico) ----------
    const mix = (a, b, t) => { const p = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16)), A = p(a), B = p(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
    const cache = new Map();
    function pen(c, ox, oy, night, seed) {
        const r = rng(seed * 977 + 5), P = (x, y, z) => [ox + (x - y) * TW / 2, oy + (x + y) * TH / 2 - z], col = h => night ? mix(h, '#0A1440', 0.62) : h;
        const poly = (pts, h) => { c.fillStyle = h; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fill(); };
        const o = { P, col, r, c, poly: (pts, h) => poly(pts, col(h)), flat: (x0, y0, x1, y1, z, h) => poly([P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z)], col(h)),
            box(x0, y0, x1, y1, z, h, w, top) { poly([P(x0, y1, z), P(x1, y1, z), P(x1, y1, z + h), P(x0, y1, z + h)], col(mix(w, '#ffffff', 0.06))); poly([P(x1, y1, z), P(x1, y0, z), P(x1, y0, z + h), P(x1, y1, z + h)], col(mix(w, '#101830', 0.24))); poly([P(x0, y0, z + h), P(x1, y0, z + h), P(x1, y1, z + h), P(x0, y1, z + h)], col(top || mix(w, '#ffffff', 0.25))); },
            // ventanas en las dos caras visibles
            win(x0, y0, x1, y1, z, h, nx, nz, g = '#5E86A8', frac = 0.55, on = 0.6) { const L = (a, b, f) => { for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { const u0 = (i + (1 - frac) / 2) / nx, u1 = (i + (1 + frac) / 2) / nx, z0 = z + h * (k + 0.24) / nz, z1 = z + h * (k + 0.8) / nz, q = (u, v) => P(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, v), lit = r() < on; poly([q(u0, z0), q(u1, z0), q(u1, z1), q(u0, z1)], night ? (lit ? (r() < 0.3 ? '#FFE9A8' : '#FFC95C') : '#16204A') : mix(g, '#101830', f)); } }; L([x0, y1], [x1, y1], 0); L([x1, y1], [x1, y0], 0.25); },
            gable(x0, y0, x1, y1, z, h, k) { const m = (y0 + y1) / 2, e = 0.04; poly([P(x1 + e, y1 + e, z), P(x1 + e, y0 - e, z), P(x1 + e, m, z + h)], col(mix(k, '#ffffff', 0.35))); poly([P(x0 - e, y1 + e, z - 1), P(x1 + e, y1 + e, z - 1), P(x1 + e, m, z + h), P(x0 - e, m, z + h)], col(k)); poly([P(x0 - e, y0 - e, z), P(x1 + e, y0 - e, z), P(x1 + e, m, z + h), P(x0 - e, m, z + h)], col(mix(k, '#101830', 0.3))); },
            tree(x, y, s = 1, pine) { const p = P(x, y, 0); c.fillStyle = 'rgba(0,0,0,.18)'; c.beginPath(); c.ellipse(p[0] + 3, p[1], 8 * s, 4 * s, 0, 0, 7); c.fill(); c.fillStyle = col('#6B4A2B'); c.fillRect(p[0] - 1.3, p[1] - 9 * s, 2.6, 9 * s); if (pine) { [0, 1, 2].forEach(i => poly([[p[0] - (8 - i * 2) * s, p[1] - (6 + i * 7) * s], [p[0] + (8 - i * 2) * s, p[1] - (6 + i * 7) * s], [p[0], p[1] - (18 + i * 7) * s]], col(mix('#2F6B3A', '#7FBF6A', i * 0.16)))); return; } [['#2F7A3D', 0, -13, 8.5], ['#3F9450', -4, -16, 6.5], ['#5DB060', 2.5, -19, 6]].forEach(([k, a, b, q]) => { c.fillStyle = col(k); c.beginPath(); c.arc(p[0] + a * s, p[1] + b * s, q * s, 0, 7); c.fill(); }); },
            icon(e, x, y, z, s = 15) { const p = P(x, y, z); c.font = `${s}px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.globalAlpha = night ? 0.85 : 1; c.fillText(e, p[0], p[1]); c.globalAlpha = 1; },
            sign(t, x0, y0, x1, y1, z, h, bg, fg) { poly([P(x0, y0, z), P(x1, y1, z), P(x1, y1, z + h), P(x0, y0, z + h)], night ? bg : bg); const a = P(x0, y0, z + h / 2), b = P(x1, y1, z + h / 2); c.save(); c.transform((b[0] - a[0]) / 100, (b[1] - a[1]) / 100, 0, 1, a[0], a[1]); c.fillStyle = fg; c.font = `bold ${h * 0.8}px Inter,Arial,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.scale(100 / Math.abs(b[0] - a[0]), 1); c.fillText(t, Math.abs(b[0] - a[0]) / 2, 0.5, Math.abs(b[0] - a[0]) * 0.94); c.restore(); },
            flag(x, y, z, h = 20) { const p = P(x, y, z); c.fillStyle = col('#D8D8D8'); c.fillRect(p[0] - 0.7, p[1] - h, 1.4, h); ['#FFFFFF', '#5AA9E6', '#FFFFFF', '#5AA9E6'].forEach((k, i) => { c.fillStyle = col(k); c.fillRect(p[0] + 0.7, p[1] - h + i * 2.2, 12, 2.2); }); c.fillStyle = col('#F3C64F'); c.fillRect(p[0] + 1.2, p[1] - h + 0.6, 3.4, 3.4); },
            disc(x, y, z, rx, h, k) { const p = P(x, y, z); c.fillStyle = col(mix(k, '#101830', 0.15)); c.beginPath(); c.ellipse(p[0], p[1], rx, rx / 2, 0, 0, Math.PI); c.lineTo(p[0] - rx, p[1] - h); c.lineTo(p[0] + rx, p[1] - h); c.lineTo(p[0] + rx, p[1]); c.fill(); c.fillStyle = col(mix(k, '#ffffff', 0.25)); c.beginPath(); c.ellipse(p[0], p[1] - h, rx, rx / 2, 0, 0, 7); c.fill(); } };
        return o;
    }
    const WALL = ['#F2E3C6', '#F6F1E7', '#E9B8A0', '#BFD8E6', '#F3D37A', '#CFE3C0', '#E8D0E0', '#DDD6CB'], ROOF = ['#B5482F', '#8E3B2A', '#6E7A86', '#A8623A'];
    const DRAW = {
        R(o, l, v) {
            const w = WALL[(v * 2 + l * 3) % 8], k = ROOF[v]; o.flat(0.02, 0.02, 0.98, 0.98, 0, l ? '#7DB65C' : '#8FBF6A');
            if (!l) { const c = o.c; c.strokeStyle = 'rgba(62,160,70,.95)'; c.lineWidth = 1.6; c.setLineDash([4, 3]); c.beginPath();[o.P(0.1, 0.1, 0), o.P(0.9, 0.1, 0), o.P(0.9, 0.9, 0), o.P(0.1, 0.9, 0)].forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.closePath(); c.stroke(); c.setLineDash([]); o.icon('🏠', 0.5, 0.5, 4, 12); return; }
            if (l === 1) { o.tree(0.16, 0.2, 0.62); o.box(0.2, 0.22, 0.78, 0.74, 0, 13, w); o.win(0.2, 0.22, 0.78, 0.74, 1, 12, 3, 1); if (v % 2) o.gable(0.2, 0.22, 0.78, 0.74, 13, 10, k); else { o.box(0.16, 0.18, 0.82, 0.78, 13, 2.4, '#E8E2D6'); o.box(0.28, 0.28, 0.42, 0.42, 15, 7, '#9CB4C4'); } o.box(0.8, 0.86, 0.94, 0.94, 0, 4, ['#D9534F', '#3E7CB1', '#F3C64F', '#5C6B73'][v]); return; }
            if (l === 2) { const h = 34 + v * 4; o.box(0.12, 0.12, 0.86, 0.86, 0, h, w); o.win(0.12, 0.12, 0.86, 0.86, 2, h - 3, 4, 4 + (v > 1)); o.box(0.08, 0.08, 0.9, 0.9, h, 2.4, mix(w, '#101830', 0.15)); o.box(0.3, 0.3, 0.52, 0.52, h + 2, 8, '#B9C4CC'); return; }
            const h = 74 + v * 11; o.box(0.08, 0.08, 0.92, 0.92, 0, 8, '#8C97A3'); o.box(0.15, 0.15, 0.86, 0.86, 8, h, w); o.win(0.15, 0.15, 0.86, 0.86, 10, h - 3, 5, 9 + v, '#4F7FA6', 0.66); if (v % 2) { o.box(0.15, 0.4, 0.88, 0.6, 8, h + 4, mix(k, '#ffffff', 0.15)); } o.box(0.3, 0.3, 0.6, 0.6, h + 8, 8, '#AEB9C4'); const p = o.P(0.45, 0.45, h + 16); o.c.fillStyle = o.col('#666666'); o.c.fillRect(p[0], p[1] - 12, 1.2, 12);
        },
        C(o, l, v) {
            o.flat(0.02, 0.02, 0.98, 0.98, 0, '#C9C4BA'); const N1 = ['ALMACÉN', 'BAR', 'KIOSCO', 'PANADERÍA'], k = ['#C0392B', '#1F6FB2', '#2E8B57', '#E08E1B'][v];
            if (!l) { const c = o.c; c.strokeStyle = 'rgba(40,120,220,.95)'; c.lineWidth = 1.6; c.setLineDash([4, 3]); c.beginPath();[o.P(0.1, 0.1, 0), o.P(0.9, 0.1, 0), o.P(0.9, 0.9, 0), o.P(0.1, 0.9, 0)].forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.closePath(); c.stroke(); c.setLineDash([]); o.icon('🛒', 0.5, 0.5, 4, 12); return; }
            if (l === 1) { o.box(0.12, 0.12, 0.88, 0.8, 0, 17, WALL[v + 1]); o.win(0.12, 0.12, 0.88, 0.8, 0, 13, 3, 1, '#7FB2CE', 0.74, 0.95); for (let i = 0; i < 6; i++) o.poly([o.P(0.12 + i * 0.1267, 0.8, 12), o.P(0.12 + (i + 1) * 0.1267, 0.8, 12), o.P(0.12 + (i + 1) * 0.1267, 0.93, 8), o.P(0.12 + i * 0.1267, 0.93, 8)], i % 2 ? '#FFFFFF' : k); o.sign(N1[v], 0.14, 0.81, 0.86, 0.81, 12, 7, k, '#fff'); return; }
            if (l === 2) { o.box(0.08, 0.08, 0.9, 0.9, 0, 40, '#DDE3E8'); o.win(0.08, 0.08, 0.9, 0.9, 12, 27, 4, 3, '#5C93B8', 0.74); o.win(0.08, 0.08, 0.9, 0.9, 0, 11, 2, 1, '#8CC3DE', 0.86, 1); o.sign(['TIENDA', 'CONFITERÍA', 'BANCO', 'HOTEL'][v], 0.1, 0.91, 0.88, 0.91, 11, 7, k, '#fff'); o.box(0.2, 0.2, 0.4, 0.4, 40, 6, '#9AA6B2'); return; }
            const h = 92 + v * 9; o.box(0.04, 0.04, 0.96, 0.96, 0, 16, '#B8C4CE'); o.win(0.04, 0.04, 0.96, 0.96, 1, 14, 4, 1, '#8CC3DE', 0.84, 1); o.box(0.18, 0.18, 0.82, 0.82, 16, h, ['#3E6E93', '#4E8A8A', '#6C7FA6', '#7A8C99'][v]); o.win(0.18, 0.18, 0.82, 0.82, 17, h - 2, 5, 12, '#A9D3E8', 0.8, 0.5); o.sign(['SHOPPING', 'ROD', 'OFICINAS', 'CENTRO'][v], 0.06, 0.97, 0.94, 0.97, 9, 7, k, '#fff'); o.box(0.36, 0.36, 0.62, 0.62, h + 16, 7, '#8E9BA8');
        },
        I(o, l, v) {
            o.flat(0.02, 0.02, 0.98, 0.98, 0, '#B5AE9E'); if (!l) { const c = o.c; c.strokeStyle = 'rgba(225,150,20,.95)'; c.lineWidth = 1.6; c.setLineDash([4, 3]); c.beginPath();[o.P(0.1, 0.1, 0), o.P(0.9, 0.1, 0), o.P(0.9, 0.9, 0), o.P(0.1, 0.9, 0)].forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.closePath(); c.stroke(); c.setLineDash([]); o.icon('🏭', 0.5, 0.5, 4, 12); return; }
            const w = ['#A9B4BC', '#C08457', '#9FB8A0', '#B7A68B'][v]; if (l === 1) { o.box(0.1, 0.14, 0.9, 0.86, 0, 15, w); o.win(0.1, 0.14, 0.9, 0.86, 4, 9, 4, 1, '#54708A', 0.5, 0.3); o.gable(0.1, 0.14, 0.9, 0.86, 15, 7, '#7C8894'); return; }
            const h = l === 2 ? 22 : 34; o.box(0.06, 0.3, 0.94, 0.94, 0, h, w); o.win(0.06, 0.3, 0.94, 0.94, 5, h - 6, 5, l, '#54708A', 0.55, 0.5); for (let i = 0; i < 3; i++) o.gable(0.06 + i * 0.293, 0.3, 0.06 + (i + 1) * 0.293, 0.94, h, 7, '#6F7C89'); o.disc(0.3, 0.17, 0, 6, h + 28 + l * 5, '#B5583C'); if (l === 3) { o.disc(0.62, 0.17, 0, 6, h + 38, '#B5583C'); o.sign(['FRIGORÍFICO', 'LANAS', 'LÁCTEOS', 'YERBA'][v], 0.1, 0.95, 0.9, 0.95, 12, 9, '#1F4E8C', '#fff'); }
        },
        arbol(o, l, v) { if (v === 3) { o.tree(0.3, 0.35, 1, true); o.tree(0.7, 0.62, 0.85, true); } else { o.tree(0.3, 0.3, 0.95); o.tree(0.72, 0.45, 0.8); o.tree(0.42, 0.76, 0.9); } },
        plaza(o) { o.flat(0.03, 0.03, 0.97, 0.97, 0, '#86C46A'); o.flat(0.43, 0.03, 0.57, 0.97, 0.3, '#E6D9B8'); o.flat(0.03, 0.43, 0.97, 0.57, 0.3, '#E6D9B8'); o.tree(0.2, 0.2, 0.75); o.tree(0.8, 0.22, 0.7); o.disc(0.5, 0.5, 0, 10, 3, '#D9D3C6'); o.disc(0.5, 0.5, 3, 7, 0.5, '#5FB7E5'); o.disc(0.5, 0.5, 3, 2, 8, '#EDE8DC'); o.tree(0.2, 0.8, 0.7); o.box(0.7, 0.72, 0.9, 0.78, 0, 4, '#A0662E'); },
        rambla(o) { o.flat(0, 0, 1, 1, 0, '#E3C9A4'); for (let i = 0; i < 4; i++) o.flat(i * 0.25, 0, i * 0.25 + 0.12, 1, 0.2, '#D4A98A'); o.box(0, 0.9, 1, 1, 0, 5, '#D9B79C'); o.box(0.9, 0, 1, 1, 0, 5, '#D9B79C'); const p = o.P(0.25, 0.6, 0); o.c.fillStyle = o.col('#2E3A46'); o.c.fillRect(p[0], p[1] - 24, 1.6, 24); o.c.fillStyle = o.col === undefined ? '#fff' : '#FFE9A8'; o.c.beginPath(); o.c.arc(p[0] + 0.8, p[1] - 25, 3, 0, 7); o.c.fill(); o.tree(0.65, 0.3, 0.7, false); o.icon('🧉', 0.6, 0.65, 5, 11); },
        feria(o) { o.flat(0.02, 0.02, 0.98, 0.98, 0, '#CFC8BA');[[0.1, 0.12, '#D9534F'], [0.55, 0.12, '#2E8B57'], [0.1, 0.55, '#E0A21B'], [0.55, 0.55, '#3E7CB1']].forEach(([x, y, k], i) => { o.box(x, y, x + 0.34, y + 0.3, 0, 5, '#B98A55'); o.gable(x - 0.02, y - 0.02, x + 0.36, y + 0.32, 13, 5, k); o.icon(['🍅', '🥬', '🍊', '🥕'][i], x + 0.17, y + 0.3, 7, 8); }); },
        parrillada(o) { o.flat(0.02, 0.02, 0.98, 0.98, 0, '#C9B79A'); o.box(0.14, 0.1, 0.9, 0.62, 0, 17, '#A8572F'); o.win(0.14, 0.1, 0.9, 0.62, 2, 13, 3, 1, '#F0C36B', 0.7, 1); o.gable(0.14, 0.1, 0.9, 0.62, 17, 9, '#7A3B22'); o.box(0.2, 0.2, 0.32, 0.32, 20, 16, '#8A4A2C');[0.25, 0.55, 0.85].forEach(x => o.disc(x, 0.8, 0, 5, 5, '#E9D9B0')); o.icon('🥩', 0.55, 0.62, 30, 14); },
        molino(o) { o.flat(0.03, 0.03, 0.97, 0.97, 0, '#8CC46C'); o.disc(0.5, 0.5, 0, 9, 2, '#C9CED6'); const p = o.P(0.5, 0.5, 2); o.poly([[p[0] - 3.4, p[1]], [p[0] + 3.4, p[1]], [p[0] + 1.6, p[1] - 74], [p[0] - 1.6, p[1] - 74]], '#F2F5F8'); o.poly([[p[0], p[1]], [p[0] + 3.4, p[1]], [p[0] + 1.6, p[1] - 74], [p[0], p[1] - 74]], '#CDD5DD'); },
        pozo(o) { o.flat(0.03, 0.03, 0.97, 0.97, 0, '#8CC46C');[[0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7]].forEach(([x, y]) => { const a = o.P(x, y, 0), b = o.P(0.5 + (x - 0.5) * 0.7, 0.5 + (y - 0.5) * 0.7, 32); o.c.strokeStyle = o.col('#8A95A0'); o.c.lineWidth = 2; o.c.beginPath(); o.c.moveTo(...a); o.c.lineTo(...b); o.c.stroke(); }); o.disc(0.5, 0.5, 30, 15, 17, '#5AA9E6'); o.disc(0.5, 0.5, 47, 16, 2, '#E8EEF3'); o.icon('💧', 0.5, 0.5, 34, 13); },
        usina(o) { o.flat(0.04, 0.04, 1.96, 1.96, 0, '#A9A498'); o.box(0.2, 0.9, 1.8, 1.8, 0, 30, '#B9C0C6'); o.win(0.2, 0.9, 1.8, 1.8, 6, 20, 7, 2, '#54708A'); o.disc(0.55, 0.45, 0, 20, 44, '#D6D2C8'); o.disc(1.35, 0.45, 0, 20, 44, '#D6D2C8'); o.disc(0.55, 0.45, 44, 15, 0.5, '#55595E'); o.disc(1.35, 0.45, 44, 15, 0.5, '#55595E'); o.icon('⚡', 1, 1.82, 18, 20); },
        tanque(o) { o.flat(0.04, 0.04, 1.96, 1.96, 0, '#9CC47E');[[0.55, 0.6], [1.4, 0.6], [0.55, 1.4]].forEach(([x, y]) => { o.disc(x, y, 0, 21, 12, '#D5DCE2'); o.disc(x, y, 12, 17, 0.5, '#4AA3D8'); }); o.box(1.15, 1.15, 1.8, 1.8, 0, 22, '#DDE6EC'); o.win(1.15, 1.15, 1.8, 1.8, 3, 17, 3, 2); o.icon('🚰', 1.5, 1.5, 32, 17); },
        represa(o) { o.flat(0.02, 0.02, 1.98, 1.98, 0, '#6FB3DC'); o.box(0.1, 0.8, 1.9, 1.3, 0, 40, '#C6CBCF'); for (let i = 0; i < 5; i++) o.poly([o.P(0.24 + i * 0.35, 1.31, 30), o.P(0.42 + i * 0.35, 1.31, 30), o.P(0.46 + i * 0.35, 1.6, 0), o.P(0.2 + i * 0.35, 1.6, 0)], '#EAF7FF'); o.icon('⚡', 1, 1.3, 50, 18); },
        escuela(o) { o.flat(0.02, 0.02, 0.98, 0.98, 0, '#B9D39A'); o.box(0.1, 0.12, 0.92, 0.7, 0, 22, '#F7F4EC'); o.win(0.1, 0.12, 0.92, 0.7, 2, 18, 4, 2, '#4F86B5'); o.box(0.06, 0.08, 0.96, 0.74, 22, 3, '#2F6DB0'); o.sign('ESCUELA', 0.12, 0.71, 0.9, 0.71, 15, 6, '#2F6DB0', '#fff'); o.flag(0.15, 0.88, 0, 26); },
        liceo(o) { o.flat(0.04, 0.04, 1.96, 1.96, 0, '#B9D39A'); o.box(0.15, 0.15, 1.85, 0.95, 0, 40, '#E6C9A4'); o.win(0.15, 0.15, 1.85, 0.95, 3, 36, 8, 3); o.box(0.1, 0.1, 1.9, 1, 40, 3, '#A8623A'); o.flat(1, 1.15, 1.85, 1.85, 0.4, '#C98A5A'); o.box(0.15, 0.95, 0.8, 1.8, 0, 26, '#EFD9BC'); o.win(0.15, 0.95, 0.8, 1.8, 3, 22, 3, 2); o.sign('LICEO', 0.95, 0.97, 1.7, 0.97, 28, 9, '#A8623A', '#fff'); o.flag(1, 1.4, 0, 34); },
        uni(o) { o.flat(0.04, 0.04, 2.96, 2.96, 0, '#A9CF8A'); o.box(0.3, 0.3, 2.7, 1.5, 0, 46, '#EFE6D2'); o.win(0.3, 0.3, 2.7, 1.5, 4, 40, 10, 3); o.box(0.25, 0.25, 2.75, 1.55, 46, 4, '#C9BCA0'); for (let i = 0; i < 6; i++) { const x = 0.95 + i * 0.22; o.box(x, 1.5, x + 0.08, 1.66, 0, 40, '#FBF7EC'); } o.box(0.9, 1.48, 2.15, 1.72, 40, 5, '#FBF7EC'); o.disc(1.5, 0.9, 50, 26, 16, '#E4DAC2'); const p = o.P(1.5, 0.9, 66); o.c.fillStyle = o.col('#5E8F86'); o.c.beginPath(); o.c.ellipse(p[0], p[1], 24, 24, 0, Math.PI, 0); o.c.ellipse(p[0], p[1], 24, 12, 0, 0, Math.PI); o.c.fill(); o.tree(0.5, 2.3); o.tree(2.4, 2.4); o.tree(1.1, 2.6, 0.8); o.sign('UNIVERSIDAD', 0.95, 1.73, 2.1, 1.73, 40.5, 8, '#1F4E8C', '#fff'); },
        poli(o) { o.flat(0.02, 0.02, 0.98, 0.98, 0, '#C9D6C0'); o.box(0.12, 0.12, 0.9, 0.8, 0, 20, '#FBFBFB'); o.win(0.12, 0.12, 0.9, 0.8, 2, 16, 3, 1, '#7FC2D8'); o.box(0.08, 0.08, 0.94, 0.84, 20, 3, '#3FA796'); o.icon('🩺', 0.5, 0.5, 32, 15); o.box(0.62, 0.86, 0.9, 0.96, 0, 6, '#FFFFFF'); },
        hospital(o) { o.flat(0.04, 0.04, 1.96, 1.96, 0, '#C9D6C0'); o.box(0.2, 0.2, 1.8, 1, 0, 62, '#F6F8FA'); o.win(0.2, 0.2, 1.8, 1, 4, 56, 7, 5, '#7FC2D8'); o.box(0.2, 1, 1.2, 1.75, 0, 30, '#E9EEF2'); o.win(0.2, 1, 1.2, 1.75, 3, 25, 4, 2, '#7FC2D8'); o.disc(1, 0.6, 62, 18, 1.5, '#8C97A3'); const p = o.P(1, 0.6, 64); o.c.fillStyle = '#fff'; o.c.font = 'bold 13px Arial'; o.c.textAlign = 'center'; o.c.textBaseline = 'middle'; o.c.fillText('H', p[0], p[1]); o.sign('HOSPITAL', 0.25, 1.76, 1.15, 1.76, 20, 9, '#C0392B', '#fff'); o.box(1.4, 1.4, 1.75, 1.6, 0, 9, '#FFFFFF'); },
        comisaria(o) { o.flat(0.02, 0.02, 0.98, 0.98, 0, '#C4C4BC'); o.box(0.12, 0.12, 0.9, 0.76, 0, 22, '#D9E2EA'); o.win(0.12, 0.12, 0.9, 0.76, 2, 18, 4, 2, '#3D5F86'); o.box(0.08, 0.08, 0.94, 0.8, 22, 3, '#23415F'); o.sign('POLICÍA', 0.14, 0.77, 0.88, 0.77, 15, 6, '#23415F', '#fff'); o.box(0.2, 0.86, 0.5, 0.96, 0, 5, '#2E6DB4'); o.flag(0.85, 0.9, 0, 24); },
        bomberos(o) { o.flat(0.02, 0.02, 0.98, 0.98, 0, '#C4C4BC'); o.box(0.1, 0.1, 0.92, 0.76, 0, 22, '#C0392B'); o.win(0.1, 0.1, 0.92, 0.76, 0, 15, 2, 1, '#E8E2D6', 0.76, 0.2); o.box(0.1, 0.1, 0.36, 0.36, 22, 26, '#A93226'); o.box(0.3, 0.84, 0.72, 0.96, 0, 8, '#E74C3C'); o.icon('🚒', 0.55, 0.45, 32, 15); },
        cancha(o) { o.flat(0.03, 0.03, 1.97, 1.97, 0, '#5FA84E'); for (let i = 0; i < 6; i += 2) o.flat(0.15 + i * 0.283, 0.2, 0.433 + i * 0.283, 1.8, 0.2, '#6DBB5A'); const c = o.c; c.strokeStyle = o.col('#ffffff'); c.lineWidth = 1.4; const L = a => { c.beginPath(); a.forEach((p, i) => i ? c.lineTo(...o.P(p[0], p[1], 0.4)) : c.moveTo(...o.P(p[0], p[1], 0.4))); c.stroke(); }; L([[0.15, 0.2], [1.85, 0.2], [1.85, 1.8], [0.15, 1.8], [0.15, 0.2]]); L([[1, 0.2], [1, 1.8]]); const m = o.P(1, 1, 0.4); c.beginPath(); c.ellipse(m[0], m[1], 14, 7, 0, 0, 7); c.stroke();[[0.17, 1], [1.83, 1]].forEach(([x]) => { c.lineWidth = 2; const a = o.P(x, 0.82, 0), b = o.P(x, 1.18, 0); c.beginPath(); c.moveTo(...a); c.lineTo(a[0], a[1] - 10); c.lineTo(b[0], b[1] - 10); c.lineTo(...b); c.stroke(); }); o.box(0.3, 0.04, 1.7, 0.16, 0, 8, '#9FB3C4'); },
        tablado(o) { o.flat(0.04, 0.04, 1.96, 1.96, 0, '#CDB98F'); o.box(0.2, 0.15, 1.8, 0.8, 0, 9, '#6A3FA0'); o.box(0.2, 0.15, 1.8, 0.25, 9, 42, '#F3C64F'); o.sign('TABLADO', 0.35, 0.27, 1.65, 0.27, 32, 13, '#5B2C83', '#F3C64F'); o.icon('🥁', 0.7, 0.55, 17, 14); o.icon('🎭', 1.2, 0.55, 18, 14); const c = o.c;[0.95, 1.35].forEach((y, j) => { const a = o.P(0.15, y, 34), b = o.P(1.85, y, 34); c.strokeStyle = '#444'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(...a); c.quadraticCurveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 12, ...b); c.stroke(); for (let i = 1; i < 10; i++) { const t = i / 10, q = [(1 - t) ** 2 * a[0] + 2 * t * (1 - t) * (a[0] + b[0]) / 2 + t * t * b[0], (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * ((a[1] + b[1]) / 2 + 12) + t * t * b[1]]; c.fillStyle = ['#FF5A6C', '#F3C64F', '#6CB4EE', '#7CF59A'][(i + j) % 4]; c.beginPath(); c.arc(q[0], q[1], 2.2, 0, 7); c.fill(); } }); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) o.box(0.35 + i * 0.36, 1.1 + j * 0.26, 0.6 + i * 0.36, 1.18 + j * 0.26, 0, 3, '#EDEDED'); },
        intendencia(o) { o.flat(0.04, 0.04, 1.96, 1.96, 0, '#D9D2C0'); o.box(0.2, 0.2, 1.8, 1.5, 0, 36, '#F1E7D0'); o.win(0.2, 0.2, 1.8, 1.5, 4, 29, 6, 2); o.box(0.15, 0.15, 1.85, 1.55, 36, 4, '#CBBE9F'); o.box(0.75, 0.6, 1.25, 1.1, 40, 34, '#F1E7D0'); o.win(0.75, 0.6, 1.25, 1.1, 44, 26, 2, 2); o.gable(0.75, 0.6, 1.25, 1.1, 74, 14, '#5E8F86'); o.sign('INTENDENCIA', 0.4, 1.51, 1.6, 1.51, 28, 8, '#0F2342', '#F3C64F'); o.flag(1.6, 1.75, 0, 40); },
        terminal(o) { o.flat(0.04, 0.04, 1.96, 1.96, 0, '#8E949B'); o.box(0.15, 0.15, 1.85, 0.95, 0, 24, '#DDE6EC'); o.win(0.15, 0.15, 1.85, 0.95, 1, 18, 6, 1, '#7FB2CE', 0.86, 1); o.box(0.05, 0.05, 1.95, 1.2, 24, 4, '#E08E1B'); o.sign('TERMINAL', 0.3, 1.21, 1.7, 1.21, 23, 9, '#0F2342', '#fff');[0.25, 0.8, 1.35].forEach((x, i) => { o.box(x, 1.35, x + 0.24, 1.88, 0, 13, ['#2E6DB4', '#F4F4F4', '#C0392B'][i]); o.win(x, 1.35, x + 0.24, 1.88, 5, 7, 3, 1, '#22364A', 0.8, 1); }); },
        puerto(o) { o.flat(0.02, 0.02, 1.98, 1.98, 0, '#A9ADB1');[[0.2, 0.2, '#C0392B'], [0.2, 0.55, '#2E6DB4'], [0.75, 0.2, '#E0A21B'], [0.75, 0.55, '#2E8B57'], [0.2, 1.3, '#E08E1B']].forEach(([x, y, k], i) => { o.box(x, y, x + 0.48, y + 0.24, 0, 11, k); if (i < 3) o.box(x, y, x + 0.48, y + 0.24, 11, 11, mix(k, '#ffffff', 0.2)); }); const c = o.c, a = o.P(1.45, 1.2, 0); c.strokeStyle = o.col('#F3A51F'); c.lineWidth = 3; c.beginPath(); c.moveTo(a[0] - 9, a[1]); c.lineTo(a[0] - 5, a[1] - 74); c.moveTo(a[0] + 9, a[1]); c.lineTo(a[0] + 5, a[1] - 74); c.moveTo(a[0] - 34, a[1] - 60); c.lineTo(a[0] + 46, a[1] - 82); c.stroke(); c.lineWidth = 1; c.beginPath(); c.moveTo(a[0] + 38, a[1] - 80); c.lineTo(a[0] + 38, a[1] - 34); c.stroke(); },
        faro(o) { o.flat(0.03, 0.03, 0.97, 0.97, 0, '#CDBE9B'); o.disc(0.5, 0.5, 0, 17, 4, '#B8AD94'); const p = o.P(0.5, 0.5, 4); for (let i = 0; i < 6; i++) { const a = 10 - i, y = p[1] - i * 12; o.poly([[p[0] - a, y], [p[0] + a, y], [p[0] + a - 1, y - 12], [p[0] - a + 1, y - 12]], i % 2 ? '#C0392B' : '#FBFBFB'); } o.disc(0.5, 0.5, 76, 7, 2, '#333A44'); o.c.fillStyle = '#FFE27A'; o.c.fillRect(p[0] - 4, p[1] - 84, 8, 9); o.poly([[p[0] - 6, p[1] - 84], [p[0] + 6, p[1] - 84], [p[0], p[1] - 94]], '#8E2B20'); },
        mate(o) { o.flat(0.04, 0.04, 1.96, 1.96, 0, '#E0D6BE'); o.disc(1, 1, 0, 44, 8, '#C9BFA6'); const p = o.P(1, 1, 8), c = o.c; const G = c.createLinearGradient(p[0] - 32, 0, p[0] + 32, 0); G.addColorStop(0, o.col('#A9683A')); G.addColorStop(0.4, o.col('#8A4E28')); G.addColorStop(1, o.col('#5A2F16')); c.fillStyle = G; c.beginPath(); c.moveTo(p[0] - 14, p[1]); c.bezierCurveTo(p[0] - 48, p[1] - 14, p[0] - 38, p[1] - 58, p[0] - 21, p[1] - 70); c.lineTo(p[0] + 21, p[1] - 70); c.bezierCurveTo(p[0] + 38, p[1] - 58, p[0] + 48, p[1] - 14, p[0] + 14, p[1]); c.fill(); c.fillStyle = o.col('#D9DEE4'); c.beginPath(); c.ellipse(p[0], p[1] - 70, 23, 10, 0, 0, 7); c.fill(); c.fillStyle = o.col('#5F8F2C'); c.beginPath(); c.ellipse(p[0], p[1] - 71, 18, 7, 0, 0, 7); c.fill(); c.strokeStyle = o.col('#E9EDF1'); c.lineWidth = 4; c.beginPath(); c.moveTo(p[0] + 3, p[1] - 70); c.lineTo(p[0] + 17, p[1] - 112); c.lineTo(p[0] + 28, p[1] - 113); c.stroke(); },
        estadio(o) { o.flat(0.04, 0.04, 2.96, 2.96, 0, '#B9BEC4'); const p = o.P(1.5, 1.5, 0), c = o.c, E = (rx, z, k) => { c.fillStyle = o.col(k); c.beginPath(); c.ellipse(p[0], p[1] - z, rx, rx / 2, 0, 0, 7); c.fill(); }; for (let z = 0; z <= 28; z += 1) E(82 + z * 0.15, z, z % 7 === 0 ? '#8FA0AF' : '#DDE3E9'); for (let i = 0; i < 7; i++) E(80 - i * 5, 28 - i * 3.6, i % 2 ? '#5AA9E6' : '#F7FAFC'); E(46, 4, '#4E9A45'); E(40, 4, '#62B455'); c.strokeStyle = o.col('#ffffff'); c.lineWidth = 1.2; c.beginPath(); c.ellipse(p[0], p[1] - 4, 9, 4.5, 0, 0, 7); c.moveTo(p[0] - 20, p[1] - 14); c.lineTo(p[0] + 20, p[1] + 6); c.stroke(); o.box(1.35, 0.12, 1.65, 0.42, 20, 78, '#F1EDE2'); o.box(1.28, 0.2, 1.72, 0.34, 60, 6, '#D9D3C4'); o.flag(1.5, 0.27, 98, 18); }
    };
    function sprite(t, l, v, night) {
        const k = `${t}${l}${v}${night ? 1 : 0}`; let s = cache.get(k); if (s) return s;
        const z = T[t][4], w = z * TW + 12, h = z * TH + 150, cv = document.createElement('canvas'); cv.width = w * SS; cv.height = h * SS; const c = cv.getContext('2d'); c.scale(SS, SS);
        const ox = z * TW / 2 + 6, oy = 146; DRAW[t](pen(c, ox, oy, night, v + l * 5 + IDS.indexOf(t) * 31), l, v); s = { cv, w, h, ox, oy }; cache.set(k, s); return s;
    }

    // ---------- Mapa: vista, cámara y capa de suelo ----------
    const G = { cam: { x: 0, y: N * TH / 2 - 60, z: 1 }, tool: null, hover: null, dirty: true, cars: [], smoke: [], time: 0.12, speed: 1, acc: 0, cat: 0, last: 0 };
    let cv, cx, ground, groundN;
    const world = (x, y) => [(x - y) * TW / 2, (x + y) * TH / 2];
    function toTile(px, py) { const r = cv.getBoundingClientRect(), wx = (px - r.left - r.width / 2) / G.cam.z + G.cam.x, wy = (py - r.top - r.height / 2) / G.cam.z + G.cam.y; return [Math.floor(wx / TW + wy / TH), Math.floor(wy / TH - wx / TW)]; }
    function drawGround(s, night) {
        const c = document.createElement('canvas'), k = 1.5; c.width = (N * TW + 40) * k; c.height = (N * TH + 60) * k; const x = c.getContext('2d'); x.scale(k, k); x.translate(N * TW / 2 + 20, 10); const r = rng(s.seed + 3), col = h => night ? mix(h, '#0A1440', 0.6) : h;
        const dia = (X, Y, h, e = 0.4) => { const [a, b] = world(X, Y); x.fillStyle = h; x.beginPath(); x.moveTo(a, b - e); x.lineTo(a + TW / 2 + e, b + TH / 2); x.lineTo(a, b + TH + e); x.lineTo(a - TW / 2 - e, b + TH / 2); x.fill(); };
        const [lx, ly] = world(0, N), [bx, by] = world(N, N), [rx, ry] = world(N, 0); x.fillStyle = col('#7A5A38'); x.beginPath(); x.moveTo(lx, ly); x.lineTo(bx, by); x.lineTo(rx, ry); x.lineTo(rx, ry + 22); x.lineTo(bx, by + 22); x.lineTo(lx, ly + 22); x.fill();
        const road = (X, Y) => !inb(X, Y) ? (X === 13 && Y < 0) : !!(s.b[ix(X, Y)] && s.b[ix(X, Y)].t === 'calle');
        for (let Y = 0; Y < N; Y++) for (let X = 0; X < N; X++) {
            const i = ix(X, Y), t = s.ter[i], q = r(); dia(X, Y, col(t === 1 ? mix('#3E93C9', '#5FB2DE', q) : t === 2 ? mix('#EAD7A2', '#F3E4B8', q) : mix('#7DB85A', '#93C96C', q * 0.8 + ((X + Y) % 2) * 0.12)));
            const [a, b] = world(X, Y); if (t === 1) { x.strokeStyle = 'rgba(255,255,255,.28)'; x.lineWidth = 1; x.beginPath(); x.moveTo(a - 9 + q * 8, b + 13 + q * 6); x.quadraticCurveTo(a - 3 + q * 8, b + 10 + q * 6, a + 4 + q * 8, b + 13 + q * 6); x.stroke(); } else if (!t && q > 0.72) { x.fillStyle = col(q > 0.94 ? '#F3E36B' : '#5E9C44'); x.fillRect(a - 6 + q * 9, b + 12 + (q * 40) % 8, 2, 2); }
            if (road(X, Y)) {
                const P = (u, v) => { const [m, n] = world(X + u, Y + v); return [m, n]; }, f = (u0, v0, u1, v1, h) => { x.fillStyle = col(h); x.beginPath();[P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)].forEach((p, j) => j ? x.lineTo(...p) : x.moveTo(...p)); x.fill(); }, off = !s.con[i];
                const n = road(X, Y - 1), S_ = road(X, Y + 1), w = road(X - 1, Y), e = road(X + 1, Y), as = off ? '#8A6B4E' : '#4A5058'; f(0, 0, 1, 1, t === 1 ? '#B9B2A4' : '#D5CEC0'); f(0.16, 0.16, 0.84, 0.84, as); if (n) f(0.16, -0.01, 0.84, 0.17, as); if (S_) f(0.16, 0.83, 0.84, 1.01, as); if (w) f(-0.01, 0.16, 0.17, 0.84, as); if (e) f(0.83, 0.16, 1.01, 0.84, as);
                if (!off) { const ns = (n || S_) && !w && !e, we = (w || e) && !n && !S_; if (ns) { f(0.48, 0.12, 0.52, 0.4, '#F0E6B0'); f(0.48, 0.62, 0.52, 0.9, '#F0E6B0'); } if (we) { f(0.12, 0.48, 0.4, 0.52, '#F0E6B0'); f(0.62, 0.48, 0.9, 0.52, '#F0E6B0'); } if (n + S_ + w + e > 2) for (let q2 = 0; q2 < 4; q2++) { if (n) f(0.22 + q2 * 0.15, 0.03, 0.3 + q2 * 0.15, 0.12, '#EDEDED'); if (w) f(0.03, 0.22 + q2 * 0.15, 0.12, 0.3 + q2 * 0.15, '#EDEDED'); } }
            }
        }
        return c;
    }
    const calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    function draw(s, dt) {
        const dpr = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight; if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
        if (G.dirty) { ground = drawGround(s, false); groundN = drawGround(s, true); G.dirty = false; }
        if (G.speed && !calm) G.time = (G.time + dt / 150000 * G.speed) % 1; const nt = Math.max(0, Math.min(1, (Math.cos((G.time - 0.75) * 2 * Math.PI) - 0.25) * 2.2));
        cx.setTransform(dpr, 0, 0, dpr, 0, 0); const sky = cx.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, mix('#8FCBF0', '#0B1538', nt)); sky.addColorStop(1, mix('#DDF1FB', '#1B2C5E', nt)); cx.fillStyle = sky; cx.fillRect(0, 0, W, H);
        const z = G.cam.z; cx.translate(W / 2, H / 2); cx.scale(z, z); cx.translate(-G.cam.x, -G.cam.y); cx.imageSmoothingQuality = 'medium';
        const gx = -(N * TW / 2 + 20), gw = N * TW + 40, gh = N * TH + 60; cx.drawImage(ground, gx, -10, gw, gh); if (nt) { cx.globalAlpha = nt; cx.drawImage(groundN, gx, -10, gw, gh); cx.globalAlpha = 1; }
        const cars = moveCars(s, dt), now = performance.now(), x0 = G.cam.x - W / 2 / z - 120, x1 = G.cam.x + W / 2 / z + 120, y0 = G.cam.y - H / 2 / z - 60, y1 = G.cam.y + H / 2 / z + 170;
        for (let d = 0; d < 2 * N - 1; d++) for (let x = Math.max(0, d - N + 1); x <= Math.min(d, N - 1); x++) {
            const y = d - x, i = ix(x, y), list = cars.get(i); if (list) list.forEach(k => car(k, nt));
            let c = s.b[i], X = x, Y = y; if (!c || c.t === 'calle') continue;
            if (c.ref !== undefined) { const a = c.ref, Z = T[s.b[a].t][4]; X = a % N; Y = a / N | 0; if (x !== X + Z - 1 || y !== Y + Z - 1) continue; c = s.b[a]; } else if (T[c.t][4] > 1) continue;
            const [px, py] = world(X, Y); if (px < x0 || px > x1 || py < y0 || py > y1) continue;
            const p = sprite(c.t, c.l, c.v, false); let k = 1; if (c.born) { const a = (now - c.born) / 260; if (a < 1) k = 0.55 + 0.45 * (1 - (1 - a) ** 3); else c.born = 0; }
            const ph = p.h * k, dy = py - p.oy * k + (T[c.t][4] * TH) * 0; cx.drawImage(p.cv, px - p.ox, dy, p.w, ph); if (nt) { const q = sprite(c.t, c.l, c.v, true); cx.globalAlpha = nt; cx.drawImage(q.cv, px - q.ox, dy, q.w, ph); cx.globalAlpha = 1; }
            if (c.t === 'molino') blades(px, py + TH / 2 - 76, now, nt); if (c.t === 'faro' && nt > 0.2) beam(px, py + TH / 2 - 84, now, nt);
            if ((c.t === 'I' && c.l > 1) || c.t === 'usina') { if (Math.random() < dt / 700) G.smoke.push({ x: px + (c.t === 'usina' ? (Math.random() < 0.5 ? 3 : 28) : 4), y: py - (c.t === 'usina' ? 30 : 60), a: 0 }); }
            if (!c.on && c.t !== 'arbol') { cx.font = '16px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; cx.textAlign = 'center'; cx.fillText('🚧', px, py + TH / 2 - 14 - Math.abs(Math.sin(now / 400)) * 4); }
        }
        G.smoke = G.smoke.filter(p => (p.a += dt / 2600 * (G.speed ? 1 : 0.4)) < 1); if (G.smoke.length > 90) G.smoke.splice(0, 20); G.smoke.forEach(p => { cx.fillStyle = `rgba(${nt > 0.5 ? '90,95,120' : '150,150,155'},${0.4 * (1 - p.a)})`; cx.beginPath(); cx.arc(p.x + p.a * 22, p.y - p.a * 44, 4 + p.a * 11, 0, 7); cx.fill(); });
        if (G.hover && !visiting) ghost(s);
    }
    function blades(x, y, now, nt) { cx.strokeStyle = mix('#FFFFFF', '#5A6690', nt * 0.6); cx.lineWidth = 2.6; cx.lineCap = 'round'; for (let i = 0; i < 3; i++) { const a = now / 700 * (G.speed ? 1 : 0.2) + i * 2.094; cx.beginPath(); cx.moveTo(x, y); cx.lineTo(x + Math.cos(a) * 26, y + Math.sin(a) * 26); cx.stroke(); } cx.fillStyle = '#DDE3E9'; cx.beginPath(); cx.arc(x, y, 3, 0, 7); cx.fill(); }
    function beam(x, y, now, nt) { const a = now / 1400; cx.fillStyle = `rgba(255,233,150,${0.2 * nt})`; cx.beginPath(); cx.moveTo(x, y); cx.lineTo(x + Math.cos(a) * 190, y + Math.sin(a) * 80 - 14); cx.lineTo(x + Math.cos(a + 0.22) * 190, y + Math.sin(a + 0.22) * 80 + 14); cx.fill(); }
    function moveCars(s, dt) {
        const want = calm ? 0 : Math.min(34, Math.floor(s.pop / 22) + (s.n.C ? 1 : 0)), roads = []; if (G.cars.length < want) { s.con.forEach((v, i) => v && roads.push(i)); if (roads.length > 3) { const i = roads[Math.random() * roads.length | 0]; G.cars.push({ x: i % N, y: i / N | 0, dx: 0, dy: 0, p: 1, k: Math.random(), bus: Math.random() < 0.16 }); } } else if (G.cars.length > want) G.cars.pop();
        const at = new Map(), road = (x, y) => inb(x, y) && s.con[ix(x, y)];
        G.cars = G.cars.filter(c => { if (!road(c.x, c.y)) return false; c.p += dt / (c.bus ? 900 : 560) * Math.min(2, G.speed); if (c.p >= 1) { if (c.dx || c.dy) { c.x += c.dx; c.y += c.dy; } if (!road(c.x, c.y)) return false; const o = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => road(c.x + a, c.y + b)), f = o.filter(([a, b]) => !(a === -c.dx && b === -c.dy)), n = (f.length ? f : o); if (!n.length) { c.dx = c.dy = 0; c.p = 0; } else { const m = f.find(([a, b]) => a === c.dx && b === c.dy);[c.dx, c.dy] = m && Math.random() < 0.6 ? m : n[Math.random() * n.length | 0]; c.p = 0; } }
            c.fx = c.x + 0.5 + c.dx * c.p + (c.dy ? -Math.sign(c.dy) * 0.16 : 0); c.fy = c.y + 0.5 + c.dy * c.p + (c.dx ? Math.sign(c.dx) * 0.16 : 0); const i = ix(Math.min(N - 1, Math.max(0, Math.floor(c.fx))), Math.min(N - 1, Math.max(0, Math.floor(c.fy)))); (at.get(i) || at.set(i, []).get(i)).push(c); return true; });
        return at;
    }
    function car(c, nt) {
        const L = c.bus ? 0.27 : 0.15, A = 0.075, ax = c.dx ? L : A, ay = c.dx ? A : L, h = c.bus ? 9 : 4.5, P = (x, y, z) => { const [a, b] = world(x, y); return [a, b - z]; }, k = c.bus ? ['#2E6DB4', '#F3C64F'][c.k > 0.5 ? 1 : 0] : ['#D9534F', '#FFFFFF', '#3E7CB1', '#F3C64F', '#2E8B57', '#333A44', '#C9CED6'][Math.floor(c.k * 7)], d = q => nt ? mix(q, '#0A1440', nt * 0.5) : q, f = (p, q) => { cx.fillStyle = d(q); cx.beginPath(); p.forEach((v, i) => i ? cx.lineTo(...v) : cx.moveTo(...v)); cx.fill(); };
        const { fx: x, fy: y } = c, B = (e, z0, z1, q) => { f([P(x - ax * e, y + ay * e, z0), P(x + ax * e, y + ay * e, z0), P(x + ax * e, y + ay * e, z1), P(x - ax * e, y + ay * e, z1)], q); f([P(x + ax * e, y + ay * e, z0), P(x + ax * e, y - ay * e, z0), P(x + ax * e, y - ay * e, z1), P(x + ax * e, y + ay * e, z1)], mix(q, '#101830', 0.25)); f([P(x - ax * e, y - ay * e, z1), P(x + ax * e, y - ay * e, z1), P(x + ax * e, y + ay * e, z1), P(x - ax * e, y + ay * e, z1)], mix(q, '#ffffff', 0.3)); };
        B(1, 1, h, k); if (!c.bus) B(0.62, h, h + 3, '#2B3A4A'); if (nt > 0.3) { const p = P(x + c.dx * ax, y + c.dy * ay, 3); cx.fillStyle = `rgba(255,240,170,${0.85 * nt})`; cx.beginPath(); cx.arc(p[0], p[1], 2, 0, 7); cx.fill(); }
    }
    function ghost(s) {
        const [x, y] = G.hover; if (!inb(x, y)) return; const id = G.tool, z = id && T[id] ? T[id][4] : 1, bad = id === 'raze' ? !s.b[ix(x, y)] : id ? can(s, id, x, y) : null, col = !id ? '255,255,255' : id === 'raze' ? '255,70,70' : bad ? '255,70,70' : '90,230,120', D = (X, Y, a) => { const [m, n] = world(X, Y); cx.fillStyle = `rgba(${col},${a})`; cx.beginPath(); cx.moveTo(m, n); cx.lineTo(m + TW / 2, n + TH / 2); cx.lineTo(m, n + TH); cx.lineTo(m - TW / 2, n + TH / 2); cx.fill(); };
        if (id && T[id]) { const e = T[id][6], f = FIELDS.find(k => e[k]); if (f) { const [p, r] = e[f], R = r + z / 2, mx = x + (z - 1) / 2, my = y + (z - 1) / 2; for (let Y = 0; Y < N; Y++) for (let X = 0; X < N; X++) if (Math.hypot(X - mx, Y - my) <= R) D(X, Y, 0.1); } }
        for (let a = 0; a < z; a++) for (let c = 0; c < z; c++) if (inb(x + c, y + a)) D(x + c, y + a, 0.45); if (id && T[id] && id !== 'calle' && !bad) { const p = sprite(id, 0, 0, false), [m, n] = world(x, y); cx.globalAlpha = 0.65; cx.drawImage(p.cv, m - p.ox, n - p.oy, p.w, p.h); cx.globalAlpha = 1; }
    }

    // ---------- Interfaz ----------
    let lastSay = '', sayT = 0;
    function say(t, k) { if (t === lastSay && Date.now() - sayT < 12000) return; lastSay = t; sayT = Date.now(); const el = $('cd-msg'); if (!el) return; el.textContent = t; el.className = `cd-msg on ${k || ''}`; clearTimeout(say.t); say.t = setTimeout(() => el.classList.remove('on'), 5200); }
    const btnGold = 'gold-gradient text-rod-navy font-bold rounded-xl hover:opacity-95', btnDark = 'bg-rod-slate border border-rod-gold/40 text-white font-semibold rounded-xl hover:bg-rod-slate/80';
    function build() {
        const root = $('rod-ciudad-root'); if (!root) return; built = true;
        root.innerHTML = `<style>
          .cd-wrap{position:relative;border-radius:18px;overflow:hidden;border:2px solid rgba(212,175,55,.55);background:#0A1628;display:flex;flex-direction:column;height:min(78vh,760px);min-height:520px;user-select:none;-webkit-user-select:none}
          .cd-wrap.full{position:fixed;inset:0;z-index:55;height:100dvh;border-radius:0;border:0}
          .cd-top{display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;padding:8px 12px;background:#0F2342;color:#fff;font-size:13px}
          .cd-top b{font-variant-numeric:tabular-nums}.cd-name{font-weight:800;font-size:15px;color:#F3C64F}
          .cd-map{position:relative;flex:1;min-height:0}.cd-map canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;display:block;cursor:grab}
          .cd-goal{position:absolute;left:10px;top:10px;max-width:min(300px,62%);background:rgba(10,22,40,.88);border:1px solid rgba(243,198,79,.5);border-radius:12px;padding:8px 12px;color:#fff;font-size:13px;pointer-events:none}
          .cd-dem{position:absolute;right:10px;top:10px;display:flex;gap:7px;align-items:flex-end;background:rgba(10,22,40,.88);border-radius:12px;padding:8px 10px;color:#fff;font-size:11px;text-align:center}.cd-dem i{display:block;width:14px;height:40px;background:#1B3357;border-radius:4px;position:relative;overflow:hidden;margin:0 auto 3px}.cd-dem i u{position:absolute;left:0;right:0;bottom:0;border-radius:4px}
          .cd-msg{position:absolute;left:50%;bottom:12px;transform:translate(-50%,16px);opacity:0;transition:.25s;background:#0F2342;border:1px solid #6CB4EE;color:#fff;padding:9px 16px;border-radius:12px;font-size:14px;max-width:92%;text-align:center;pointer-events:none}.cd-msg.on{opacity:1;transform:translate(-50%,0)}.cd-msg.ok{border-color:#F3C64F}.cd-msg.mal{border-color:#FF7B7B}
          .cd-info{position:absolute;left:10px;bottom:10px;background:rgba(10,22,40,.94);border:1px solid rgba(243,198,79,.5);color:#fff;border-radius:12px;padding:10px 14px;font-size:13px;max-width:270px}
          .cd-bar{background:#0A1A33;color:#fff}.cd-cats,.cd-items{display:flex;gap:6px;overflow-x:auto;padding:7px 10px;scrollbar-width:thin}.cd-cats{padding-bottom:0}
          .cd-bar button{flex:none;border-radius:10px;border:1px solid rgba(255,255,255,.16);background:#142B50;color:#fff;font-size:13px;min-height:40px;padding:4px 12px}.cd-bar button[aria-pressed=true]{background:#F3C64F;color:#0A1628;border-color:#F3C64F;font-weight:700}
          .cd-items button{min-width:92px;min-height:58px;line-height:1.2}.cd-items button span{display:block;font-size:20px}.cd-items button small{display:block;font-size:11px;opacity:.85}.cd-items button.lock{opacity:.5}
          .cd-top button,.cd-top input{font:inherit}.cd-sp button{padding:5px 10px;border-radius:8px;background:#17315A;min-width:36px}.cd-sp button[aria-pressed=true]{background:#F3C64F;color:#0A1628}
          @media(max-width:640px){.cd-wrap{height:82dvh}.cd-top{font-size:12px;gap:4px 10px}.cd-goal{font-size:12px}}
        </style><div id="cd-start"></div><div id="cd-game" class="hidden space-y-4"><div class="cd-wrap" id="cd-wrap">
          <div class="cd-top"><span class="cd-name" id="cd-n"></span><span title="Plata de la ciudad">💰 <b id="cd-m"></b> <span id="cd-d"></span></span><span title="Habitantes">👥 <b id="cd-p"></b></span><span title="Felicidad"><span id="cd-hi"></span> <b id="cd-h"></b></span><span title="Luz: uso / capacidad">⚡ <b id="cd-l"></b></span><span title="Agua: uso / capacidad">💧 <b id="cd-a"></b></span>
            <label class="flex items-center gap-1" id="cd-taxl">Impuestos <input id="cd-tax" type="range" min="0" max="20" step="1" class="w-20 accent-rod-gold"><b id="cd-t"></b></label>
            <span class="cd-sp ml-auto flex gap-1" id="cd-sp"><button type="button" data-s="0" aria-label="Pausa">⏸</button><button type="button" data-s="1" aria-label="Velocidad normal">▶</button><button type="button" data-s="3" aria-label="Rápido">⏩</button><button type="button" id="cd-full" aria-label="Pantalla completa">⛶</button></span></div>
          <div class="cd-map"><canvas id="cd-cv" tabindex="0" aria-label="Mapa de tu ciudad"></canvas><div class="cd-goal" id="cd-goal"></div><div class="cd-dem" id="cd-dem" title="Lo que la ciudad necesita"></div><div class="cd-info hidden" id="cd-info"></div><div class="cd-msg" id="cd-msg" role="status"></div></div>
          <div class="cd-bar" id="cd-bar"><div class="cd-cats" id="cd-cats"></div><div class="cd-items" id="cd-items"></div></div></div>
          <div class="flex flex-wrap gap-2 text-sm" id="cd-actions"></div></div>
          <div class="card-glass rounded-2xl p-5" id="cd-rank"></div>`;
        cv = $('cd-cv'); cx = cv.getContext('2d'); input();
        $('cd-sp').addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (b) { G.speed = +b.dataset.s; hud(); } });
        $('cd-full').onclick = () => { $('cd-wrap').classList.toggle('full'); document.body.style.overflow = $('cd-wrap').classList.contains('full') ? 'hidden' : ''; };
        $('cd-tax').oninput = e => { if (visiting) return; g.tax = +e.target.value; totals(g); hud(); };
        document.addEventListener('keydown', e => { if (e.key === 'Escape' && visible) { if ($('cd-wrap').classList.contains('full') && !G.tool) $('cd-full').click(); G.tool = null; tools(); } });
        document.addEventListener('visibilitychange', () => { if (document.hidden) save(); }); window.addEventListener('pagehide', save);
    }
    function start(msg) {
        g = null; $('cd-game').classList.add('hidden'); const el = $('cd-start'); el.classList.remove('hidden');
        el.innerHTML = `<div class="card-glass rounded-2xl p-6 sm:p-8 grid grid-cols-1 md:grid-cols-2 gap-6 items-center"><div class="space-y-3"><h3 class="text-2xl font-extrabold text-white">Fundá tu ciudad</h3><p class="text-gray-300 text-sm">Trazá calles, marcá barrios, poné luz y agua, y mirá cómo se llena de gente. Si los vecinos están contentos, tu pueblo llega a Metrópolis.</p><ul class="text-sm text-gray-300 space-y-1"><li>🌅 En Montevideo, Canelones, Maldonado, Rocha, Colonia y San José hay costa.</li><li>🌊 En Artigas, Salto, Paysandú, Río Negro y Soriano hay río.</li><li>🐄 En el resto hay campo abierto y un arroyo.</li></ul>${msg ? `<p class="text-amber-200 text-sm">${esc(msg)}</p>` : ''}</div>
            <form id="cd-new" class="space-y-3"><label class="block text-sm text-gray-200">Nombre de la ciudad<input name="n" required minlength="2" maxlength="24" placeholder="Villa del Mate" class="w-full mt-1 px-4 py-3 rounded-xl bg-rod-navy border border-rod-gold/40 text-white"></label><label class="block text-sm text-gray-200">Departamento<select name="d" class="w-full mt-1 px-4 py-3 rounded-xl bg-rod-navy border border-rod-gold/40 text-white">${DEPTS.map(d => `<option ${d === 'Montevideo' ? 'selected' : ''}>${d}</option>`).join('')}</select></label><button class="w-full ${btnGold} py-3">Empezar a construir</button></form></div>`;
        $('cd-new').addEventListener('submit', e => { e.preventDefault(); const f = e.target, n = f.n.value.trim().replace(/\s+/g, ' '); if (!/^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9 .'-]{2,24}$/.test(n)) { window.showToast && showToast('Nombre', 'Usá solo letras, números y espacios.', 'error'); return; } play(fresh(n, f.d.value)); save(); say('👋 ¡Bienvenido! Elegí «Calle» y arrastrá desde la ruta.'); });
    }
    function play(s, visit) {
        g = s; visiting = visit || null; G.cars = []; G.smoke = []; G.dirty = true; G.tool = visit ? null : s.n.calle <= s.road0 ? 'calle' : null; G.hover = null; G.acc = 0; G.speed = 1; G.cat = 0; const [a, b] = world(13, s.pop > 150 ? 10 : 7); G.cam = { x: a, y: b, z: innerWidth < 640 ? 0.75 : 1 };
        $('cd-start').classList.add('hidden'); $('cd-game').classList.remove('hidden'); $('cd-bar').classList.toggle('hidden', !!visit); $('cd-taxl').classList.toggle('hidden', !!visit); $('cd-goal').classList.toggle('hidden', !!visit); $('cd-info').classList.add('hidden');
        $('cd-actions').innerHTML = visit ? `<button type="button" id="cd-back" class="${btnGold} px-4 py-2">← Volver a mi ciudad</button><span class="text-gray-300 self-center">Estás visitando la ciudad de <b class="font-mono text-rod-goldLight">${esc(visit)}</b></span>` : `<button type="button" id="cd-save" class="${btnGold} px-4 py-2">💾 Guardar</button><button type="button" id="cd-foto" class="${btnDark} px-4 py-2">📸 Foto de mi ciudad</button><button type="button" id="cd-reset" class="px-4 py-2 rounded-xl border border-red-400/40 text-red-200">Empezar de nuevo</button><span id="cd-sv" class="self-center text-xs text-gray-400"></span>`;
        if (visit) $('cd-back').onclick = () => { visiting = null; open(); };
        else { $('cd-save').onclick = () => save(true); $('cd-foto').onclick = photo; $('cd-reset').onclick = () => { if (confirm(`¿Borrar ${g.name} y fundar otra ciudad? No se puede deshacer.`)) { try { localStorage.removeItem(KEY); } catch (e) { } start(); } }; }
        tools(); hud();
    }
    function tools() {
        if (!g || visiting) return; const c = $('cd-cats'), it = $('cd-items');
        c.innerHTML = `<button type="button" data-hand aria-pressed="${!G.tool}">✋ Mover</button>` + CATS.map((k, i) => `<button type="button" data-c="${i}" aria-pressed="${G.cat === i && G.tool !== 'raze' && !!G.tool}">${k[1]} ${k[0]}</button>`).join('') + `<button type="button" data-raze aria-pressed="${G.tool === 'raze'}">🚜 Demoler</button>`;
        it.innerHTML = CATS[G.cat][2].map(id => { const t = T[id], lock = g.pop < t[5]; return `<button type="button" data-t="${id}" class="${lock ? 'lock' : ''}" aria-pressed="${G.tool === id}" title="${esc(t[7])}"><span>${lock ? '🔒' : t[1]}</span>${t[0]}<small>${lock ? `${fmt(t[5])} hab.` : `$ ${fmt(t[2])}`}</small></button>`; }).join('');
        c.querySelector('[data-hand]').onclick = () => { G.tool = null; tools(); }; c.querySelector('[data-raze]').onclick = () => { G.tool = 'raze'; tools(); };
        c.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { G.cat = +b.dataset.c; const f = CATS[G.cat][2].find(i => g.pop >= T[i][5]); G.tool = f || null; tools(); });
        it.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { const id = b.dataset.t; if (g.pop < T[id][5]) { say(`${T[id][1]} ${T[id][0]} se habilita con ${fmt(T[id][5])} habitantes.`); return; } G.tool = id; $('cd-info').classList.add('hidden'); say(`${T[id][1]} ${T[id][7]}`); tools(); });
        if (cv) cv.style.cursor = G.tool ? 'crosshair' : 'grab'; tools.key = g.pop; unl = unlocked();
    }
    let unl = 0; const unlocked = () => IDS.filter(i => g.pop >= T[i][5]).length;
    const rankOf = p => RANK.filter(r => p >= r[0]).pop()[1];
    function hud() {
        if (!g) return; const net = g.income - g.upkeep, set = (i, t) => { const e = $(i); if (e && e.textContent !== t) e.textContent = t; };
        set('cd-n', `${g.name} · ${rankOf(g.pop)}`); set('cd-m', `$ ${fmt(g.money)}`); const d = $('cd-d'); d.textContent = `(${net >= 0 ? '+' : '−'}${fmt(Math.abs(net))}/mes)`; d.style.color = net >= 0 ? '#7CF59A' : '#FF9B9B'; $('cd-m').style.color = g.money < 0 ? '#FF9B9B' : '';
        set('cd-p', fmt(g.pop)); set('cd-h', `${Math.round(g.happy)} %`); set('cd-hi', g.happy >= 70 ? '😄' : g.happy >= 45 ? '🙂' : '😠'); set('cd-l', `${fmt(g.needLuz)}/${fmt(g.luz)}`); set('cd-a', `${fmt(g.needAgua)}/${fmt(g.agua)}`); $('cd-l').style.color = g.pop && !g.okLuz ? '#FF9B9B' : ''; $('cd-a').style.color = g.pop && !g.okAgua ? '#FF9B9B' : '';
        set('cd-t', `${g.tax} %`); if (document.activeElement !== $('cd-tax')) $('cd-tax').value = g.tax; $('cd-sp').querySelectorAll('[data-s]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.s === G.speed));
        const go = GOALS[g.goal]; $('cd-goal').innerHTML = go ? `<b style="color:#F3C64F">🎯 Objetivo ${g.goal + 1} de ${GOALS.length}</b><br>${esc(go[0])}<br><small>Premio: $ ${fmt(go[2])}</small>` : '<b style="color:#F3C64F">🏆 ¡Cumpliste todos los objetivos!</b>';
        const bar = (v, c, n) => `<div><i><u style="height:${Math.max(4, Math.min(100, v / (12 + g.pop * 0.12) * 60))}%;background:${c}"></u></i>${n}</div>`; $('cd-dem').innerHTML = bar(g.dR, '#4CC26A', '🏠') + bar(g.dC, '#4A9BE8', '🛒') + bar(g.dI, '#F0A52E', '🏭');
        if (!visiting && unlocked() !== unl) { const n = IDS.filter(i => g.pop >= T[i][5]).length; if (n > unl) say('🔓 ¡Hay construcciones nuevas disponibles!', 'ok'); tools(); }
    }
    function info(x, y) {
        const el = $('cd-info'); if (!inb(x, y)) { el.classList.add('hidden'); return; } let i = ix(x, y), c = g.b[i]; if (c && c.ref !== undefined) { i = c.ref; c = g.b[i]; } if (!c) { el.classList.add('hidden'); return; } const t = T[c.t]; let h = `<b style="color:#F3C64F">${t[1]} ${t[0]}</b><br>`;
        if (CAP[c.t]) { const s = score(g, i, c.t); h += c.l ? `Nivel ${c.l} · ${CAP[c.t][c.l]} ${c.t === 'R' ? 'habitantes' : 'empleos'}<br>` : 'Terreno esperando constructores<br>'; if (!c.on) h += '🚧 Le falta una calle conectada con la ruta.'; else if (!g.okLuz) h += '💡 Falta luz.'; else if (!g.okAgua) h += '💧 Falta agua.'; else if (c.l < 3 && s < [0, 38, 62][c.l]) { const need = c.t === 'I' ? [['seg', 'comisaría'], ['edu', 'escuela']] : [['fun', 'lugares para disfrutar'], ['edu', 'escuela'], ['sal', 'salud'], ['seg', 'seguridad']]; h += `Para crecer necesita cerca: ${need.filter(([k]) => g[k][i] < 18).map(n => n[1]).join(', ') || 'más servicios'}.`; if (g.pol[i] > 8) h += ' Hay mucho humo.'; } else if (c.l < 3) h += 'Está listo para crecer cuando haya demanda.'; else h += 'Llegó al máximo.'; }
        else { h += `${esc(t[7])}`; if (t[3] && c.t !== 'calle') h += `<br>Mantenimiento: $ ${fmt(t[3])} por mes`; if (!c.on) h += '<br>🚧 No funciona: conectalo con una calle.'; } el.innerHTML = h; el.classList.remove('hidden');
    }
    function input() {
        const pts = new Map(); let mode = null, lx = 0, ly = 0, moved = 0, lastT = null, pinch = 0;
        const act = (x, y, first) => {
            if (!g || visiting || !G.tool) return; const k = `${x},${y}`; if (k === lastT) return; const steps = []; if (lastT && ['calle', 'R', 'C', 'I', 'arbol', 'rambla', 'raze'].includes(G.tool)) { let [a, b] = lastT.split(',').map(Number); while ((a !== x || b !== y) && steps.length < 60) { if (a !== x) a += Math.sign(x - a); else b += Math.sign(y - b); steps.push([a, b]); } } else steps.push([x, y]); lastT = k; let ch = false;
            for (const [a, b] of steps) { if (G.tool === 'raze') { if (inb(a, b)) ch = raze(g, a, b) || ch; } else { const e = can(g, G.tool, a, b); if (!e) { place(g, G.tool, a, b); ch = true; } else if (first) say(e, 'mal'); } } if (ch) { derive(g); G.dirty = true; hud(); }
        };
        cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); lx = e.clientX; ly = e.clientY; moved = 0; lastT = null; if (pts.size === 2) { mode = 'pinch'; const [a, b] = [...pts.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); lx = (a[0] + b[0]) / 2; ly = (a[1] + b[1]) / 2; return; } mode = G.tool && !visiting && e.button === 0 ? (e.pointerType === 'mouse' ? 'paint' : 'touch') : 'pan'; const t = toTile(e.clientX, e.clientY); G.hover = t; if (mode === 'paint') act(...t, true); });
        cv.addEventListener('pointermove', e => {
            if (pts.has(e.pointerId)) pts.set(e.pointerId, [e.clientX, e.clientY]); const t = toTile(e.clientX, e.clientY); G.hover = t; if (!pts.size) return;
            if (mode === 'pinch' && pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; zoom(d / pinch, mx, my); pinch = d; pan(mx - lx, my - ly); lx = mx; ly = my; return; }
            moved += Math.abs(e.clientX - lx) + Math.abs(e.clientY - ly); if (mode === 'pan') pan(e.clientX - lx, e.clientY - ly); else if (mode === 'paint') act(...t); else if (mode === 'touch' && moved > 10) { act(...toTile(lx, ly), true); mode = 'paint'; act(...t); } lx = e.clientX; ly = e.clientY;
        });
        const up = e => { const t = toTile(e.clientX, e.clientY); if (e.type === 'pointerup' && mode === 'touch') act(...t, true); if (e.type === 'pointerup' && mode === 'pan' && moved < 8 && g) info(...t); pts.delete(e.pointerId); if (!pts.size) { mode = null; if (e.pointerType !== 'mouse') G.hover = null; } else mode = 'fin'; };
        cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('pointerleave', () => { if (!pts.size) G.hover = null; }); cv.addEventListener('contextmenu', e => e.preventDefault());
        cv.addEventListener('wheel', e => { e.preventDefault(); zoom(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX, e.clientY); }, { passive: false });
        cv.addEventListener('keydown', e => { const m = { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] }[e.key]; if (m) { pan(...m); e.preventDefault(); } if (e.key === '+') zoom(1.15); if (e.key === '-') zoom(1 / 1.15); });
    }
    function pan(dx, dy) { G.cam.x = Math.max(-N * TW / 2, Math.min(N * TW / 2, G.cam.x - dx / G.cam.z)); G.cam.y = Math.max(0, Math.min(N * TH, G.cam.y - dy / G.cam.z)); }
    function zoom(k, px, py) { const r = cv.getBoundingClientRect(), z = Math.max(0.4, Math.min(2.4, G.cam.z * k)), a = (px === undefined ? 0 : px - r.left - r.width / 2), b = (py === undefined ? 0 : py - r.top - r.height / 2); G.cam.x += a / G.cam.z - a / z; G.cam.y += b / G.cam.z - b / z; G.cam.z = z; }
    function loop(t) {
        if (!visible) { G.last = 0; return; } requestAnimationFrame(loop); if (!g || document.hidden || !cv.clientWidth) { G.last = t; return; } if (t - G.last < 30 && G.last) return; const dt = Math.min(120, t - (G.last || t)); G.last = t;
        if (!visiting && G.speed) { G.acc += dt * G.speed; if (G.acc >= MONTH) { G.acc -= MONTH; if (month(g, say)) { /* los edificios se redibujan solos */ } hud(); if (g.months % 12 === 0) save(); } } draw(g, dt);
    }
    function photo() { const a = document.createElement('canvas'); a.width = cv.width; a.height = cv.height + 70; const x = a.getContext('2d'); draw(g, 0); x.drawImage(cv, 0, 0); x.fillStyle = '#0A1628'; x.fillRect(0, cv.height, a.width, 70); x.fillStyle = '#F3C64F'; x.font = 'bold 26px Inter,Arial'; x.textBaseline = 'middle'; x.fillText(`${g.name}, ${g.dept} · ${fmt(g.pop)} hab. · ROD GAME`, 20, cv.height + 36, a.width - 40); const l = document.createElement('a'); l.download = `${g.name.replace(/\s+/g, '_')}.png`; l.href = a.toDataURL('image/png'); l.click(); }

    // ---------- Guardado y ranking ----------
    const token = () => (window.PodUI && PodUI.token) || null; let lastCloud = 0, cloudOk = true;
    async function save(manual) {
        if (!g || visiting) return; const d = pack(g); d.at = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { }
        const sv = $('cd-sv'), note = t => { if (sv) sv.textContent = t; }; manual = manual === true; if (!token() || !window.db) { note('Guardada en este dispositivo. Iniciá sesión para jugar desde cualquiera y entrar al ranking.'); if (manual) say('💾 Guardada en este dispositivo.', 'ok'); return; }
        if (!cloudOk && !manual || (!manual && Date.now() - lastCloud < 60000)) return; lastCloud = Date.now();
        const { error } = await db.rpc('rod_city_save', { p_token: token(), p_name: g.name, p_dept: g.dept, p_pop: g.pop, p_happy: Math.round(g.happy), p_months: g.months, p_data: d });
        cloudOk = !error; note(error ? 'Guardada en este dispositivo.' : 'Guardada en tu cuenta.'); if (manual) { say(error ? '💾 Guardada en este dispositivo. La cuenta no respondió.' : '💾 Guardada en tu cuenta.', error ? '' : 'ok'); if (!error) ranking(); }
    }
    async function open() {
        let l = null; try { l = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { }
        if (token() && window.db) { const { data } = await db.rpc('rod_city_load', { p_token: token() }).then(r => r, () => ({})); const c = data && data.data; if (c && (!l || (c.at || 0) > (l.at || 0))) l = c; }
        const s = unpack(l); if (s) play(s); else start();
    }
    async function ranking() {
        const el = $('cd-rank'); if (!el) return; let r = null; if (window.db) { const { data, error } = await db.rpc('rod_city_top').then(x => x, () => ({ error: 1 })); if (!error) r = data; }
        el.innerHTML = `<h3 class="font-bold text-white text-lg mb-2">🏆 Ciudades más pobladas</h3>` + (r === null ? '<p class="text-sm text-gray-400">El ranking se está activando en el servidor. Mientras tanto, tu ciudad se guarda en este dispositivo.</p>' : !r.length ? '<p class="text-sm text-gray-400">Todavía no hay ciudades. ¡La tuya puede ser la primera!</p>' : `<div class="grid sm:grid-cols-2 gap-2">${r.map((c, i) => `<button type="button" data-v="${c.num}" class="flex items-center gap-3 text-left px-3 py-2.5 rounded-xl bg-rod-navy/70 border border-rod-gold/20 hover:border-rod-goldLight"><b class="text-rod-goldLight w-6">${i + 1}</b><span class="flex-1 min-w-0"><span class="block text-white font-semibold truncate">${esc(c.name)}</span><span class="block text-xs text-gray-400 truncate">${esc(c.dept)} · ${esc(c.alias)}</span></span><span class="text-sm text-white">👥 ${fmt(c.pop)}</span></button>`).join('')}</div><p class="text-xs text-gray-400 mt-2">Tocá una ciudad para visitarla.</p>`);
        el.querySelectorAll('[data-v]').forEach(b => b.onclick = async () => { save(); const { data } = await db.rpc('rod_city_visit', { p_num: +b.dataset.v }); const s = data && unpack(data.data); if (!s) { window.showToast && showToast('Ciudad', 'No se pudo abrir esa ciudad.', 'error'); return; } play(s, data.alias); $('cd-wrap').scrollIntoView({ behavior: 'smooth', block: 'center' }); });
    }
    function onSection(id) {
        const v = id === 'ciudad'; if (!v) { if (visible) { visible = false; save(); if ($('cd-wrap').classList.contains('full')) $('cd-full').click(); } return; }
        if (!built) build(); if (!visible) { visible = true; G.last = 0; requestAnimationFrame(loop); } if (!g) open(); ranking();
    }
    window.RodCiudad = { init() { }, onSection, _: { get g() { return g; }, set g(v) { g = v; }, G, T, fresh, pack, unpack, derive, month, place, can, raze, play, draw, IDS, CATS, sprite } };
})();

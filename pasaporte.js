/* ROD · Pasaporte digital de juego (Comunicado 013/2026).
   Se dibuja en canvas con los datos del padrón; no guarda nada en la base.
   Emisión = fecha de la ciudadanía, o el lanzamiento del sistema si es anterior. Vigencia: 5 años. */
(function () {
    'use strict';
    const LAUNCH = new Date(2026, 11, 27), YEARS = 5, W = 1080, H = 1500;
    const NAVY = '#0B2350', GOLD = '#D4AF37', LIGHT = '#F3C64F', PAPER = '#FBF6E8', RED = '#C8283C';
    const $ = id => document.getElementById(id);
    let visible = false, timer = null, sig = '', run = 0;

    function mine() {
        const list = window.rodCitizensList ? rodCitizensList() : [];
        const me = window.PodUI && PodUI.me;
        let alias = null;
        try { alias = localStorage.getItem(window.MY_CITIZEN_KEY); } catch (e) { }
        const c = (me && list.find(x => x.num === me.num)) || (alias && list.find(x => x.alias === alias)) || null;
        return c ? { c, rank: list.indexOf(c) + 1 } : null;
    }
    function dates(c) {
        const made = c && c.created_at ? new Date(c.created_at) : LAUNCH;
        const from = made > LAUNCH ? made : LAUNCH;
        const to = new Date(from); to.setFullYear(to.getFullYear() + YEARS);
        const f = d => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
        return [f(from), f(to)];
    }

    // ---------- Dibujo ----------
    function text(x, s, px, py, size, color, o = {}) {
        const face = o.face || 'Inter, sans-serif', weight = o.weight || 800;
        let z = size;
        do { x.font = `${weight} ${z}px ${face}`; z -= 2; } while (o.max && x.measureText(s).width > o.max && z > 14);
        x.fillStyle = color; x.textAlign = o.align || 'left'; x.fillText(s, px, py);
    }
    const SERIF = { face: 'Cinzel, serif' }, MONO = { face: '"JetBrains Mono", monospace', weight: 700 };
    function emblem(x, cx, cy, r, color) {
        x.save(); x.translate(cx, cy); x.scale(r / 60, r / 60); x.strokeStyle = x.fillStyle = color; x.lineCap = 'round';
        const ring = (q, w, d) => { x.lineWidth = w; x.setLineDash(d || []); x.beginPath(); x.arc(0, 0, q, 0, 7); x.stroke(); x.setLineDash([]); };
        ring(56, 3); ring(50, 1, [4, 2]); ring(16, 4);
        x.lineWidth = 2.4;
        for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; x.beginPath(); x.moveTo(Math.cos(a) * 25, Math.sin(a) * 25); x.lineTo(Math.cos(a) * 36, Math.sin(a) * 36); x.stroke(); }
        x.fillRect(-10, -4, 20, 8);
        x.restore();
    }
    function rounded(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
    function stamp(x, cx, cy, rot, color, lines, round) {
        x.save(); x.translate(cx, cy); x.rotate(rot); x.globalAlpha = .85; x.strokeStyle = color; x.lineWidth = 7;
        if (round) { x.beginPath(); x.arc(0, 0, 125, 0, 7); x.stroke(); x.lineWidth = 2; x.beginPath(); x.arc(0, 0, 112, 0, 7); x.stroke(); }
        else { rounded(x, -195, -88, 390, 176, 18); x.stroke(); }
        const max = round ? 190 : 350, step = 44, y0 = -(lines.length - 1) * step / 2 + 12;
        lines.forEach((l, k) => text(x, l, 0, y0 + k * step, k === 0 ? 38 : 32, color, { align: 'center', max }));
        x.restore();
    }

    function cover(cv) {
        const x = cv.getContext('2d'), g = x.createLinearGradient(0, 0, W, H);
        g.addColorStop(0, '#1B4A8C'); g.addColorStop(1, '#081A3C');
        x.fillStyle = g; x.fillRect(0, 0, W, H); x.fillStyle = 'rgba(0,0,0,.28)'; x.fillRect(0, 0, 46, H);
        x.strokeStyle = GOLD; x.lineWidth = 6; rounded(x, 84, 50, W - 134, H - 100, 34); x.stroke();
        const cx = W / 2 + 17;
        text(x, 'REPÚBLICA', cx, 220, 88, LIGHT, { ...SERIF, align: 'center' });
        text(x, 'ORIENTAL DIGITAL', cx, 312, 76, LIGHT, { ...SERIF, align: 'center' });
        emblem(x, cx, 720, 270, LIGHT);
        text(x, 'PASAPORTE', cx, 1190, 116, LIGHT, { ...SERIF, align: 'center' });
        text(x, 'DOCUMENTO FICTICIO', cx, 1290, 42, '#DCE9FA', { align: 'center' });
        text(x, 'SIN VALIDEZ OFICIAL', cx, 1346, 42, '#DCE9FA', { align: 'center' });
    }

    function inside(cv, m, photo) {
        const x = cv.getContext('2d'), c = m && m.c, [from, to] = dates(c);
        x.fillStyle = PAPER; x.fillRect(0, 0, W, H);
        x.strokeStyle = 'rgba(27,95,168,.09)'; x.lineWidth = 3;
        for (let r = 40; r < 1500; r += 26) { x.beginPath(); x.arc(860, 1050, r, 0, 7); x.stroke(); }

        // Página de sellos
        x.save(); x.globalAlpha = .1; emblem(x, W / 2, 360, 210, NAVY); x.restore();
        text(x, 'SELLOS', 60, 96, 50, NAVY, SERIF); text(x, 'PÁG. 2', W - 60, 92, 32, '#5B6E8C', { ...MONO, align: 'right' });
        x.fillStyle = GOLD; x.fillRect(60, 120, W - 120, 5);
        if (c) {
            stamp(x, 290, 270, -.12, '#1B5FA8', [c.dept.toUpperCase(), 'DEPARTAMENTO', 'DE ORIGEN']);
            if (m.rank <= 100) stamp(x, 790, 300, .14, '#9A6B00', ['FUNDADOR', `N.º ${m.rank}`, 'DE 100'], true);
            else stamp(x, 790, 290, .1, '#12794C', ['CIUDADANO', `N.º ${m.rank}`, 'DEL PADRÓN'], true);
            if (c.country && c.country !== 'UY' && window.RodMundo) stamp(x, 310, 510, .08, '#8C2F7A', ['ORIENTAL EN EL', 'MUNDO DIGITAL', RodMundo.countryName(c.country).toUpperCase()]);
        } else text(x, 'Acá van tus sellos', W / 2, 390, 46, '#5B6E8C', { align: 'center', weight: 600 });

        // Pliegue
        const g = x.createLinearGradient(0, 640, 0, 720); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(.5, 'rgba(0,0,0,.28)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        x.fillStyle = g; x.fillRect(0, 640, W, 80);

        // Página de datos
        x.fillStyle = NAVY; x.fillRect(0, 720, W, 92);
        text(x, 'REPÚBLICA ORIENTAL DIGITAL', 60, 782, 42, LIGHT, { ...SERIF, max: 700 }); text(x, 'PASAPORTE', W - 60, 780, 38, '#FFFFFF', { align: 'right' });
        rounded(x, 60, 850, 300, 360, 18); x.save(); x.clip(); x.fillStyle = '#17315A'; x.fillRect(60, 850, 300, 360);
        if (photo) { const s = Math.max(300 / photo.width, 360 / photo.height); x.drawImage(photo, 210 - photo.width * s / 2, 1030 - photo.height * s / 2, photo.width * s, photo.height * s); }
        else { x.fillStyle = LIGHT; x.beginPath(); x.arc(210, 990, 66, 0, 7); x.fill(); x.beginPath(); x.ellipse(210, 1190, 118, 110, 0, 0, 7); x.fill(); }
        x.restore(); rounded(x, 60, 850, 300, 360, 18); x.strokeStyle = GOLD; x.lineWidth = 6; x.stroke();
        const field = (l, v, a, b, size, o = {}) => { text(x, l, a, b, 27, '#4A5D7C', { weight: 700 }); text(x, v, a, b + size + 8, size, NAVY, o); };
        field('NOMBRE', c ? c.alias : 'TU APODO', 400, 874, 54, { max: 620 });
        field('Nº DE IDENTIFICACIÓN', c ? c.id : 'ROD-??????', 400, 982, 46, { ...MONO, max: 620 });
        field('NACIONALIDAD', 'República Oriental Digital', 400, 1082, 40, { max: 620 });
        field('DEPARTAMENTO', c ? c.dept : 'El que elijas', 400, 1176, 40, { max: 380 });
        field('EMISIÓN', c ? from : 'DD/MM/AAAA', 60, 1262, 40, MONO);
        field('VENCIMIENTO', c ? to : 'DD/MM/AAAA', 400, 1262, 40, MONO);
        if (c) { x.save(); x.translate(905, 1254); x.scale(.8, .8); stamp(x, 0, 0, -.2, RED, ['SELLO', 'OFICIAL', 'R.O.D.'], true); x.restore(); }
        const mrz = `P<ROD<${c ? c.alias.replace(/[^A-Z0-9]/g, '<') : 'TU<APODO'}<<${c ? c.id.replace('-', '<') : ''}`.padEnd(38, '<').slice(0, 38);
        text(x, mrz, 60, 1386, 42, NAVY, { ...MONO, max: 960 });
        x.fillStyle = '#7A1526'; x.fillRect(0, H - 74, W, 74);
        text(x, 'DOCUMENTO FICTICIO. SIN VALIDEZ OFICIAL. NO SIRVE PARA VIAJAR.', W / 2, H - 25, 32, '#FFFFFF', { align: 'center', max: 1000 });
    }

    async function photoFor(m) {
        const d = m && window.RodCuenta ? await RodCuenta.photoOf(m.c.num) : null;
        if (!d) return null;
        return new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = d; });
    }

    async function render() {
        const root = $('rod-pasaporte-root'); if (!root) return;
        const id = ++run, m = mine();
        if (!root.firstElementChild) {
            root.innerHTML = `<div class="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                <div class="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <canvas id="ps-in" width="${W}" height="${H}" class="w-full h-auto rounded-2xl shadow-2xl sm:order-2" role="img"></canvas>
                    <canvas id="ps-cover" width="${W}" height="${H}" class="w-full h-auto rounded-2xl shadow-2xl sm:order-1" role="img" aria-label="Tapa del pasaporte de la República Oriental Digital. Documento ficticio."></canvas>
                </div>
                <div class="lg:col-span-4 space-y-5"><div id="ps-actions" class="card-glass rounded-2xl p-6 space-y-3"></div>
                    <div class="text-sm text-gray-300 space-y-2"><p>Sale del padrón con tu apodo, tu número y tu departamento. Vale por cinco años de juego.</p>
                    <p>Es ficticio: no es un documento de identidad ni sirve para viajar. No uses tu nombre ni datos reales.</p>
                    <button type="button" data-leer="pasaportes" class="text-rod-goldLight font-bold hover:underline py-1">Leer el comunicado N.º 013/2026</button></div></div></div>`;
        }
        $('ps-actions').innerHTML = m
            ? `<h3 class="font-bold text-xl text-white break-words">${m.c.alias}, tu pasaporte está listo</h3>
               <button type="button" id="ps-dl" class="w-full gold-gradient text-rod-navy font-bold py-3 rounded-xl">Descargar pasaporte (PNG)</button>
               <button type="button" id="ps-photo" class="w-full bg-rod-slate border border-rod-gold/40 text-white font-semibold py-3 rounded-xl">Poner foto o avatar</button>`
            : `<h3 class="font-bold text-xl text-white">Primero necesitás tu cédula</h3><p class="text-sm text-gray-300">Es gratis y lleva un minuto. Si ya sos ciudadano, iniciá sesión y tu pasaporte aparece solo.</p>
               <button type="button" id="ps-reg" class="w-full gold-gradient text-rod-navy font-bold py-3 rounded-xl">Sacar mi cédula</button>
               <button type="button" id="ps-login" class="w-full bg-rod-slate border border-rod-gold/40 text-white font-semibold py-3 rounded-xl">Ya soy ciudadano</button>`;
        if (m) { $('ps-dl').onclick = download; $('ps-photo').onclick = () => RodCuenta.photoEditor(); }
        else { $('ps-reg').onclick = () => navigateTo('ciudadania'); $('ps-login').onclick = () => RodCuenta.open(); }
        $('ps-in').setAttribute('aria-label', m ? `Pasaporte ficticio de ${m.c.alias}, ${m.c.id}, ${m.c.dept}. Vence el ${dates(m.c)[1]}.` : 'Ejemplo de pasaporte ficticio sin datos.');
        try { await Promise.all(['800 40px Cinzel', '800 40px Inter', '700 40px "JetBrains Mono"'].map(f => document.fonts.load(f))); } catch (e) { }
        const photo = await photoFor(m);
        if (id !== run) return;
        cover($('ps-cover')); inside($('ps-in'), m, photo);
    }

    function download() {
        const m = mine(); if (!m) return;
        const out = document.createElement('canvas'); out.width = W * 2 + 120; out.height = H + 80;
        const x = out.getContext('2d'); x.fillStyle = '#0A1628'; x.fillRect(0, 0, out.width, out.height);
        x.drawImage($('ps-cover'), 40, 40); x.drawImage($('ps-in'), W + 80, 40);
        const a = document.createElement('a'); a.download = `pasaporte_${m.c.id}_${m.c.alias}.png`; a.href = out.toDataURL('image/png'); a.click();
        if (window.showToast) showToast('Pasaporte descargado', `Se guardó la imagen de tu pasaporte de juego (${m.c.id}).`);
    }

    // Mientras la sección está abierta, se actualiza si cambia el ciudadano, su puesto o su foto
    async function check() {
        const m = mine(), p = m && window.RodCuenta ? await RodCuenta.photoOf(m.c.num) : null;
        const s = m ? [m.c.num, m.rank, m.c.dept, m.c.country, p ? p.length + p.slice(-24) : ''].join('|') : 'nadie';
        if (visible && s !== sig) { sig = s; render(); }
    }
    window.RodPasaporte = {
        onSection(id) {
            visible = id === 'pasaporte'; clearInterval(timer); sig = '';
            if (visible) { check(); timer = setInterval(check, 1500); }
        }
    };
})();

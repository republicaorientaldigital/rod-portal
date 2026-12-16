// =====================================================================
// R.O.D. · CABILDO — gobierno de tu localidad, en república
// Cada ciudadano elige su localidad; los vecinos proponen obras, las apoyan
// y el domingo a las 21:00 el Cabildo aprueba las que tienen apoyo y fondo.
// Vocero/a semanal por sorteo. Nadie es dueño de nada: no hay alcaldes ni
// candidatos. Todas las reglas se aplican en el servidor (supabase-cabildo.sql).
// =====================================================================
(function () {
    const LOCS = window.ROD_LOCS || [];
    const BY_ID = new Map(LOCS.map(l => [l[0], l]));
    const MAPW = 903.2, MAPH = 1000.6, BB = { w: -58.44, e: -53.18, n: -30.08, s: -34.97 };
    const proj = (lat, lon) => [(lon - BB.w) / (BB.e - BB.w) * MAPW, (lat - BB.n) / (BB.s - BB.n) * MAPH];
    const LS_KEY = 'rod_cab_loc';
    const ERR = {
        billetera_invalida: 'Necesitás tu billetera activa para participar.', localidad_invalida: 'Esa localidad no existe.',
        mudanza_reciente: 'Te mudaste hace menos de 30 días. Podés cambiar de localidad una vez por mes.',
        sin_localidad: 'Primero elegí tu localidad.', tipo_invalido: 'Obra desconocida.',
        ya_propusiste: 'Ya hiciste tu propuesta de esta semana. ¡Apoyá las de tus vecinos!',
        ya_propuesta: 'Esa obra ya está propuesta: apoyala en la lista.', nivel_maximo: 'Esa obra ya llegó a su nivel máximo acá.',
        demasiadas_propuestas: 'Ya hay 9 propuestas abiertas. Apoyá alguna de esas.', no_es_tu_localidad: 'Solo los vecinos de esta localidad pueden apoyar.',
        propuesta_cerrada: 'Esa propuesta ya se resolvió en el Cabildo.', monto_invalido: 'El aporte es de 10 a 200 POD.',
        tope_diario: 'Llegaste al tope de 200 POD de aporte por día.', saldo_insuficiente: 'No te alcanza el saldo.',
        no_sos_vocero: 'Solo el vocero/a de esta semana puede escribir el mensaje.', sin_conexion: 'Sin conexión con la base de datos.'
    };
    const AREA_ICON = { 'economía': '🧺', 'convivencia': '🤝', 'ambiente': '🌳', 'deporte': '⚽', 'educación': '📚', 'cultura': '🎭', 'salud': '🏥' };

    let built = false, selected = null, data = null, mapData = null, busy = false, timer = null;
    const $ = id => document.getElementById(id);
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const norm = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
    const token = () => (window.PodUI && window.PodUI.token) || null;
    const fmt = n => Number(n || 0).toLocaleString('es-UY');
    async function rpc(name, args) {
        if (!window.db) throw { message: 'sin_conexion' };
        const { data, error } = await window.db.rpc(name, args || {});
        if (error) throw error;
        return data;
    }
    function errMsg(e) {
        const m = (e && (e.message || e.details)) || '';
        const k = Object.keys(ERR).find(k => m.includes(k));
        if (/cab_|rod_localidades|does not exist|Could not find/i.test(m)) return 'El Cabildo todavía no está activado en la base de datos.';
        return k ? ERR[k] : 'No se pudo completar: ' + m;
    }
    function toast(title, msg, type) { if (window.showToast) window.showToast(title, msg, type); else alert(title + '\n' + msg); }
    function countdown(iso) {
        const ms = new Date(iso) - Date.now();
        if (ms <= 0) return 'ahora';
        const d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24, m = Math.floor(ms / 6e4) % 60;
        return d ? `${d} d ${h} h` : h ? `${h} h ${m} min` : `${m} min`;
    }

    // ---------------- estructura ----------------
    function build() {
        const root = $('rod-cabildo-root');
        if (!root || built) return;
        built = true;
        const UYM = typeof UY_MAP !== 'undefined' ? UY_MAP : null;
        const outline = UYM ? UYM.paths.map(p => `<path d="${p.d}" class="cab-dept"><title>${esc(p.dept)}</title></path>`).join('') : '';
        const dots = LOCS.map(l => { const [x, y] = proj(l[3], l[4]); return `<circle data-id="${l[0]}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3" class="cab-dot"><title>${esc(l[1])} (${esc(l[2])})</title></circle>`; }).join('');
        root.innerHTML = `
        <style>
          .cab-dept{fill:#1f4275;stroke:#4f7fc0;stroke-width:1.5}
          .cab-dot{fill:#6d7f99;opacity:.55;cursor:pointer;transition:r .15s}
          .cab-dot.live{fill:#F3C64F;opacity:1}
          .cab-dot.sel{fill:#fff;stroke:#F3C64F;stroke-width:3;opacity:1}
          .cab-dot:hover{opacity:1}
        </style>
        <div id="cab-stats" class="grid grid-cols-2 sm:grid-cols-5 gap-3"></div>
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div class="lg:col-span-5 space-y-3">
            <div class="card-glass rounded-2xl p-4 space-y-3">
              <div class="relative">
                <input id="cab-search" type="search" autocomplete="off" placeholder="Buscá tu localidad: Salto, Pando, Municipio CH…"
                  class="w-full pl-4 pr-4 py-3 rounded-xl bg-rod-navy border border-rod-gold/40 text-white placeholder-gray-500 focus:outline-none focus:border-rod-goldLight">
                <div id="cab-suggest" class="hidden absolute z-20 left-0 right-0 mt-1 bg-rod-navy border border-rod-gold/40 rounded-xl overflow-hidden shadow-2xl max-h-72 overflow-y-auto"></div>
              </div>
              <button id="cab-mine" class="hidden w-full text-sm bg-rod-gold/20 border border-rod-gold/50 text-rod-goldLight font-bold rounded-xl py-2">🏠 Ir a mi localidad</button>
              <div class="rounded-xl overflow-hidden" style="background:radial-gradient(ellipse at 50% 40%,#0f2a55 0,#081428 75%)">
                <svg id="cab-map" viewBox="-20 -20 ${MAPW + 40} ${MAPH + 40}" class="w-full h-auto block" role="img" aria-label="Mapa de localidades">
                  <g>${outline}</g><g id="cab-dots">${dots}</g>
                </svg>
              </div>
              <p class="text-xs text-gray-400">${fmt(LOCS.length)} localidades. En dorado, las que ya tienen vecinos participando. Tocá un punto o buscala arriba.</p>
            </div>
            <details class="card-glass rounded-2xl p-4 text-sm text-gray-300" open>
              <summary class="font-bold text-rod-goldLight cursor-pointer">¿Cómo funciona? Una república, sin peleas por el poder</summary>
              <ul class="mt-3 space-y-2 list-none">
                <li>🏠 <b>Elegís tu localidad</b> y sos parte de su Junta Vecinal. Nadie es dueño de ningún pueblo: no hay alcaldes ni candidatos.</li>
                <li>🎲 <b>Vocero/a por sorteo</b> cada semana, entre los vecinos activos y rotando: primero los que nunca fueron. No manda: abre el cabildo con un mensaje.</li>
                <li>💡 <b>Cada vecino propone una obra</b> por semana. Si ya está propuesta, se apoya esa. No hay listas enfrentadas.</li>
                <li>👍 <b>Apoyás todas las que quieras.</b> No hay votos en contra.</li>
                <li>🏛️ <b>Domingo 21:00, Cabildo:</b> se aprueba lo que tenga el apoyo de la mitad de los vecinos que participaron, de lo más apoyado a lo menos, mientras alcance el fondo.</li>
                <li>🤝 <b>El fondo es de todos:</b> la República manda un Fondo Solidario cada semana según cuántos vecinos participan, y cada uno puede aportar POD si quiere.</li>
              </ul>
            </details>
          </div>
          <div class="lg:col-span-7" id="cab-panel"></div>
        </div>`;
        $('cab-dots').addEventListener('click', e => { const id = e.target.getAttribute && e.target.getAttribute('data-id'); if (id) open(id); });
        const input = $('cab-search'), sug = $('cab-suggest');
        input.addEventListener('input', () => {
            const n = norm(input.value);
            if (n.length < 2) { sug.classList.add('hidden'); return; }
            const res = LOCS.filter(l => norm(l[1]).includes(n) || norm(l[2]).startsWith(n))
                .sort((a, b) => (norm(a[1]).startsWith(n) ? 0 : 1) - (norm(b[1]).startsWith(n) ? 0 : 1) || b[5] - a[5]).slice(0, 12);
            sug.innerHTML = res.length ? res.map(l => `<button data-id="${l[0]}" class="block w-full text-left px-4 py-2 hover:bg-rod-slate text-sm"><span class="text-white">${esc(l[1])}</span> <span class="text-gray-400">· ${esc(l[2])}</span></button>`).join('')
                : '<div class="px-4 py-3 text-sm text-gray-400">No la encontramos. Probá con el nombre del municipio o de una ciudad cercana.</div>';
            sug.classList.remove('hidden');
        });
        input.addEventListener('keydown', e => { if (e.key === 'Enter') { const b = sug.querySelector('button'); if (b) b.click(); } });
        sug.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; sug.classList.add('hidden'); input.value = ''; open(b.dataset.id); });
        document.addEventListener('click', e => { if (!e.target.closest('#cab-search') && !e.target.closest('#cab-suggest')) sug.classList.add('hidden'); });
        $('cab-mine').addEventListener('click', () => { const m = myLoc(); if (m) open(m); });
        renderEmpty();
        loadMap();
        const m = myLoc();
        if (m && BY_ID.has(m)) open(m);
    }
    const myLoc = () => { try { return localStorage.getItem(LS_KEY); } catch (e) { return null; } };
    function setMyLoc(id) { try { id ? localStorage.setItem(LS_KEY, id) : localStorage.removeItem(LS_KEY); } catch (e) { } $('cab-mine').classList.toggle('hidden', !id || id === selected); }

    async function loadMap() {
        try { mapData = await rpc('cab_map'); } catch (e) { mapData = null; renderStats(errMsg(e)); return; }
        renderStats();
        const live = new Map((mapData.locs || []).map(r => [r[0], r]));
        document.querySelectorAll('#cab-dots circle').forEach(c => {
            const r = live.get(c.dataset.id);
            c.classList.toggle('live', !!r);
            c.setAttribute('r', r ? Math.min(11, 4 + Math.sqrt(r[1]) * 2) : 3);
        });
        // los puntos vivos van arriba
        const g = $('cab-dots'); [...g.querySelectorAll('circle.live')].forEach(c => g.appendChild(c));
        markSelected();
    }
    function renderStats(err) {
        const el = $('cab-stats'); if (!el) return;
        if (err) { el.innerHTML = `<div class="col-span-full card-glass rounded-xl p-4 text-amber-300 text-sm">${esc(err)}</div>`; return; }
        const d = mapData;
        const box = (n, l) => `<div class="card-glass rounded-xl p-3 text-center"><div class="text-2xl font-extrabold text-white font-mono">${n}</div><div class="text-[11px] text-gray-400 uppercase tracking-wide">${l}</div></div>`;
        el.innerHTML = box(fmt(d.vecinos), 'Vecinos participando') + box(fmt(d.localidades), 'Localidades activas') + box(fmt(d.obras), 'Obras inauguradas')
            + box(fmt(d.bienestar), 'Bienestar de la República') + box(countdown(d.closes_at), 'Para el Cabildo del domingo');
    }
    function markSelected() { document.querySelectorAll('#cab-dots circle.sel').forEach(c => c.classList.remove('sel')); const c = selected && document.querySelector(`#cab-dots circle[data-id="${CSS.escape(selected)}"]`); if (c) { c.classList.add('sel'); c.parentNode.appendChild(c); } }

    function renderEmpty() {
        $('cab-panel').innerHTML = `<div class="card-glass rounded-2xl p-8 text-center space-y-3">
            <div class="text-5xl">🏛️</div>
            <h3 class="text-xl font-bold text-white">Elegí tu localidad</h3>
            <p class="text-gray-300 max-w-md mx-auto">Buscá el pueblo, la ciudad o el municipio donde vivís (o de donde sos) y sumate a su Junta Vecinal. Entre todos deciden qué obras construir.</p>
        </div>`;
    }

    // ---------------- localidad ----------------
    async function open(id) {
        selected = id; markSelected(); setMyLoc(myLoc());
        const l = BY_ID.get(id);
        $('cab-panel').innerHTML = `<div class="card-glass rounded-2xl p-8 text-center text-gray-400">Cargando ${esc(l ? l[1] : '')}…</div>`;
        try { data = await rpc('cab_loc', { p_loc: id, p_token: token() }); }
        catch (e) { $('cab-panel').innerHTML = `<div class="card-glass rounded-2xl p-6 text-amber-300">${esc(errMsg(e))}</div>`; return; }
        if (data.me && data.me.loc) setMyLoc(data.me.loc);
        renderLoc();
        if (window.innerWidth < 1024) $('cab-panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function renderLoc() {
        const d = data, me = d.me, vecino = me && me.vecino, l = BY_ID.get(d.id);
        const need = Math.max(1, Math.ceil((d.votantes || 0) / 2));
        const tipos = Object.fromEntries((d.tipos || []).map(t => [t.code, t]));
        const ready = d.obras.filter(o => o.ready), building = d.obras.filter(o => !o.ready);
        const bienestar = ready.reduce((s, o) => s + (tipos[o.tipo] ? tipos[o.tipo].points : 0), 0);
        const areas = {}; ready.forEach(o => { const t = tipos[o.tipo]; if (t) areas[t.area] = (areas[t.area] || 0) + t.points; });

        let join = '';
        if (!token()) join = `<div class="rounded-xl bg-amber-500/10 border border-amber-400/40 p-4 text-sm text-amber-200">Para participar necesitás tu ciudadanía y tu billetera activa. <a href="#ciudadania" onclick="navigateTo('ciudadania')" class="underline font-bold">Tramitar ciudadanía</a> · <a href="#billetera" onclick="navigateTo('billetera')" class="underline font-bold">Activar billetera</a></div>`;
        else if (!me) join = `<div class="rounded-xl bg-amber-500/10 border border-amber-400/40 p-4 text-sm text-amber-200">Tu clave de billetera no es válida en este navegador. Revisala en <a href="#billetera" onclick="navigateTo('billetera')" class="underline font-bold">Billetera</a>.</div>`;
        else if (!vecino) {
            const wait = me.loc && me.can_move_at && new Date(me.can_move_at) > new Date();
            join = `<div class="rounded-xl bg-rod-gold/10 border border-rod-gold/40 p-4 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
                <div class="text-sm text-gray-200">${me.loc ? `Hoy sos vecino/a de <b>${esc((BY_ID.get(me.loc) || [])[1] || me.loc)}</b>.` : 'Todavía no elegiste tu localidad.'}
                ${wait ? `<br><span class="text-amber-300">Podés mudarte desde el ${new Date(me.can_move_at).toLocaleDateString('es-UY')}.</span>` : ''}</div>
                <button id="cab-join" ${wait ? 'disabled' : ''} class="shrink-0 bg-gradient-to-b from-rod-goldLight to-rod-gold text-rod-navy font-extrabold px-5 py-2.5 rounded-xl disabled:opacity-40">${me.loc ? 'Mudarme acá' : 'Ser vecino/a de acá'}</button></div>`;
        }

        const vocero = d.vocero ? `<div class="rounded-xl bg-white/5 border border-white/10 p-4">
                <div class="text-xs uppercase tracking-widest text-rod-goldLight font-bold">🎲 Vocero/a de la semana (por sorteo)</div>
                <div class="text-white font-bold mt-1">${esc(d.vocero.alias)}${d.vocero.me ? ' <span class="text-xs text-rod-goldLight">(¡sos vos!)</span>' : ''}</div>
                ${d.vocero.message ? `<p class="text-gray-200 mt-1 italic">“${esc(d.vocero.message)}”</p>` : '<p class="text-gray-500 text-sm mt-1">Todavía no dejó su mensaje para el cabildo.</p>'}
                ${d.vocero.me ? `<div class="mt-3 flex gap-2"><input id="cab-say" maxlength="280" value="${esc(d.vocero.message || '')}" placeholder="Tu mensaje para los vecinos (280 caracteres)" class="flex-1 px-3 py-2 rounded-lg bg-rod-navy border border-rod-gold/40 text-white text-sm"><button id="cab-say-btn" class="bg-rod-gold text-rod-navy font-bold px-4 rounded-lg text-sm">Publicar</button></div>` : ''}
            </div>` : `<div class="rounded-xl bg-white/5 border border-white/10 p-4 text-sm text-gray-400">🎲 Esta semana todavía no hay vocero: se sortea entre los vecinos activos apenas haya alguno.</div>`;

        const props = d.props.length ? d.props.map(p => {
            const t = tipos[p.tipo] || { icon: '🏗️', name: p.tipo };
            const pct = Math.min(100, Math.round(p.supports / need * 100));
            const ok = p.supports >= need, fondoOk = d.fondo >= p.cost;
            return `<div class="rounded-xl bg-rod-navy/70 border border-white/10 p-4 space-y-2">
                <div class="flex items-start gap-3">
                  <div class="text-3xl leading-none">${t.icon}</div>
                  <div class="flex-1 min-w-0">
                    <div class="font-bold text-white">${esc(t.name)} ${p.carried ? '<span class="text-[11px] font-semibold text-amber-300 bg-amber-400/10 px-1.5 py-0.5 rounded">2.ª semana</span>' : ''}</div>
                    ${p.note ? `<div class="text-sm text-gray-300">“${esc(p.note)}”</div>` : ''}
                    <div class="text-xs text-gray-400 mt-0.5">Propuso ${esc(p.author || 'un vecino')} · cuesta ${fmt(p.cost)} POD ${fondoOk ? '' : '<span class="text-amber-300">· falta fondo</span>'}</div>
                  </div>
                  ${vecino ? `<button data-sup="${p.id}" data-on="${p.mine ? 0 : 1}" class="shrink-0 px-3 py-2 rounded-lg text-sm font-bold ${p.mine ? 'bg-rod-gold text-rod-navy' : 'bg-white/10 text-white border border-white/20'}">${p.mine ? '👍 Apoyás' : '👍 Apoyar'}</button>` : ''}
                </div>
                <div class="flex items-center gap-2 text-xs"><div class="flex-1 h-2 rounded bg-white/10 overflow-hidden"><div class="h-full ${ok ? 'bg-emerald-400' : 'bg-rod-gold'}" style="width:${pct}%"></div></div><span class="${ok ? 'text-emerald-300' : 'text-gray-300'} font-mono">${p.supports}/${need} apoyos</span></div>
            </div>`;
        }).join('') : '<p class="text-gray-400 text-sm">No hay propuestas esta semana. ¡Proponé la primera!</p>';

        const canPropose = vecino && !me.proposed;
        const proposeBox = vecino ? (canPropose ? `<details class="rounded-xl bg-white/5 border border-white/10 p-4" id="cab-propose-box">
                <summary class="font-bold text-rod-goldLight cursor-pointer">💡 Proponer una obra (una por semana)</summary>
                <input id="cab-note" maxlength="200" placeholder="¿Por qué hace falta? (opcional)" class="mt-3 w-full px-3 py-2 rounded-lg bg-rod-navy border border-rod-gold/40 text-white text-sm">
                <div class="grid sm:grid-cols-2 gap-2 mt-3">${d.tipos.map(t => {
                    const off = t.open || t.level >= t.max;
                    return `<button data-tipo="${t.code}" ${off ? 'disabled' : ''} class="text-left rounded-lg border border-white/15 bg-rod-navy/60 hover:border-rod-gold/60 p-3 disabled:opacity-40 disabled:cursor-not-allowed">
                        <div class="font-bold text-white">${t.icon} ${esc(t.name)}${t.level ? ` · nivel ${t.level + 1}` : ''}</div>
                        <div class="text-xs text-gray-400">${fmt(t.cost)} POD · ${t.days} días de obra · +${t.points} bienestar (${esc(t.area)})${t.open ? ' · <span class="text-amber-300">ya propuesta</span>' : ''}${t.level >= t.max ? ' · nivel máximo' : ''}</div></button>`;
                }).join('')}</div></details>` : '<p class="text-xs text-gray-400">Ya hiciste tu propuesta de esta semana. Ahora, a apoyar las que te gusten.</p>') : '';

        const aporte = vecino ? `<div class="rounded-xl bg-white/5 border border-white/10 p-4 space-y-2">
                <div class="font-bold text-white">🤝 Aportar al fondo vecinal</div>
                <p class="text-xs text-gray-400">Sale de tu billetera de POD y va al fondo de todos. Hasta 200 POD por día (hoy aportaste ${fmt(me.aporte_hoy)}).</p>
                <div class="flex gap-2">${[10, 25, 50, 100].map(v => `<button data-aporte="${v}" ${me.aporte_hoy + v > 200 ? 'disabled' : ''} class="flex-1 py-2 rounded-lg bg-rod-navy border border-rod-gold/40 text-rod-goldLight font-bold text-sm disabled:opacity-30">${v}</button>`).join('')}</div>
            </div>` : '';

        const obras = (building.length || ready.length) ? `<div class="grid sm:grid-cols-2 gap-2">${building.map(o => { const t = tipos[o.tipo] || {}; return `<div class="rounded-lg bg-amber-400/10 border border-amber-400/30 p-3 text-sm"><div class="font-bold text-white">🏗️ ${t.icon || ''} ${esc(t.name || o.tipo)}${o.level > 1 ? ` (nivel ${o.level})` : ''}</div><div class="text-xs text-amber-200">En obra · se inaugura en ${countdown(o.ready_at)}</div></div>`; }).join('')}
            ${ready.map(o => { const t = tipos[o.tipo] || {}; return `<div class="rounded-lg bg-emerald-400/10 border border-emerald-400/30 p-3 text-sm"><div class="font-bold text-white">${t.icon || ''} ${esc(t.name || o.tipo)}${o.level > 1 ? ` (nivel ${o.level})` : ''}</div><div class="text-xs text-emerald-200">Inaugurada · ${o.supports} apoyos${o.vocero ? ` · cortó la cinta ${esc(o.vocero)}` : ''}</div></div>`; }).join('')}</div>`
            : '<p class="text-gray-400 text-sm">Todavía no hay obras. La primera la deciden ustedes.</p>';

        $('cab-panel').innerHTML = `<div class="card-glass rounded-2xl p-5 sm:p-6 space-y-5">
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div class="text-xs uppercase tracking-widest text-rod-goldLight font-bold">${esc(d.dept)}${d.pop ? ` · ${fmt(d.pop)} habitantes reales` : ''}</div>
                <h3 class="text-2xl sm:text-3xl font-extrabold text-white">${esc(d.name)}</h3>
              </div>
              <div class="text-right"><div class="text-xs text-gray-400">Cabildo del domingo 21:00</div><div class="text-lg font-bold text-rod-goldLight">en ${countdown(d.closes_at)}</div></div>
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
              ${[[fmt(d.vecinos), 'vecinos'], [fmt(d.activos), 'activos esta semana'], [fmt(d.fondo) + ' POD', 'fondo vecinal'], [fmt(bienestar), 'bienestar']].map(([n, t]) => `<div class="rounded-xl bg-rod-navy/70 border border-white/10 p-3 text-center"><div class="text-xl font-extrabold text-white font-mono">${n}</div><div class="text-[11px] text-gray-400">${t}</div></div>`).join('')}
            </div>
            ${Object.keys(areas).length ? `<div class="flex flex-wrap gap-2 text-xs">${Object.entries(areas).map(([a, p]) => `<span class="bg-white/10 rounded-full px-3 py-1">${AREA_ICON[a] || '•'} ${esc(a)} ${p}</span>`).join('')}</div>` : ''}
            ${join}
            ${vocero}
            <div class="space-y-3">
              <div class="flex flex-wrap items-baseline justify-between gap-x-3"><h4 class="font-bold text-white text-lg">Propuestas de la semana</h4><span class="text-xs text-gray-400">Se aprueban con ${need} apoyo${need > 1 ? 's' : ''} (la mitad de quienes participan)</span></div>
              ${props}
              ${proposeBox}
            </div>
            ${aporte}
            <div class="space-y-2"><h4 class="font-bold text-white text-lg">Obras de ${esc(d.name)}</h4>${obras}</div>
            <details class="text-sm"><summary class="font-bold text-gray-300 cursor-pointer">📜 Libro de actas</summary>
              <ul class="mt-2 space-y-1 text-gray-400">${d.log.map(g => `<li>· ${esc(g.text)}</li>`).join('') || '<li>Sin novedades todavía.</li>'}</ul></details>
        </div>`;
        bind();
    }

    function bind() {
        const panel = $('cab-panel');
        const act = async (fn, okMsg) => {
            if (busy) return; busy = true;
            try { await fn(); if (okMsg) toast('Cabildo', okMsg, 'gold'); await open(selected); loadMap(); if (window.PodUI) window.PodUI.refreshAll(); }
            catch (e) { toast('Cabildo', errMsg(e), 'error'); }
            finally { busy = false; }
        };
        const j = $('cab-join'); if (j) j.onclick = () => act(() => rpc('cab_join', { p_token: token(), p_loc: selected }).then(() => setMyLoc(selected)), '¡Bienvenido/a a la Junta Vecinal!');
        panel.querySelectorAll('[data-sup]').forEach(b => b.onclick = () => act(() => rpc('cab_support', { p_token: token(), p_prop: Number(b.dataset.sup), p_on: b.dataset.on === '1' })));
        panel.querySelectorAll('[data-tipo]').forEach(b => b.onclick = () => act(() => rpc('cab_propose', { p_token: token(), p_tipo: b.dataset.tipo, p_note: ($('cab-note') || {}).value || '' }), 'Propuesta presentada. ¡Contale a tus vecinos para que la apoyen!'));
        panel.querySelectorAll('[data-aporte]').forEach(b => b.onclick = () => { if (confirm(`¿Aportar ${b.dataset.aporte} POD de tu billetera al fondo vecinal?`)) act(() => rpc('cab_contribute', { p_token: token(), p_amount: Number(b.dataset.aporte) }), '¡Gracias por tu aporte!'); });
        const s = $('cab-say-btn'); if (s) s.onclick = () => act(() => rpc('cab_vocero_say', { p_token: token(), p_text: $('cab-say').value }), 'Mensaje publicado.');
    }

    window.RodCabildo = {
        onSection(id) {
            if (id !== 'cabildo') { clearInterval(timer); return; }
            const first = !built;
            build();
            if (built && !first) { loadMap(); if (selected) open(selected); }
            clearInterval(timer); timer = setInterval(() => { if (mapData) renderStats(); }, 30000);
        }
    };
})();

// R.O.D. · Orientales en el mundo
// Mapa mundial con buscador de países: cada ciudadano aparece en el país donde vive
// (sin país = vive en Uruguay). Desde un país se puede ir directo a tramitar la cédula.
(function () {
    const MAP = window.WORLD_MAP;
    if (!MAP) return;
    const BY_ISO = {};
    MAP.countries.forEach(c => { BY_ISO[c.iso] = c; });
    const norm = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
    // Nombres alternativos que la gente escribe al buscar
    const ALIASES = { 'usa': 'US', 'eeuu': 'US', 'ee uu': 'US', 'estados unidos': 'US', 'yanquilandia': 'US', 'uk': 'GB', 'inglaterra': 'GB',
        'reino unido': 'GB', 'escocia': 'GB', 'gales': 'GB', 'holanda': 'NL', 'paises bajos': 'NL', 'rusia': 'RU', 'corea': 'KR', 'emiratos': 'AE', 'dubai': 'AE' };

    let selected = null;
    let counts = {};
    let built = false;

    const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    function flag(iso) {
        if (!iso || iso.length !== 2) return '🌎';
        return String.fromCodePoint(...[...iso.toUpperCase()].map(ch => 0x1F1E6 + ch.charCodeAt(0) - 65));
    }
    function countryName(iso) { return iso && BY_ISO[iso] ? BY_ISO[iso].name : 'Uruguay'; }
    function countryOf(c) { return c.country || 'UY'; }

    function findCountry(q) {
        const n = norm(q);
        if (!n) return null;
        if (ALIASES[n]) return BY_ISO[ALIASES[n]];
        const exact = MAP.countries.find(c => norm(c.name) === n || c.iso.toLowerCase() === n);
        if (exact) return exact;
        return MAP.countries.find(c => norm(c.name).startsWith(n)) || MAP.countries.find(c => norm(c.name).includes(n)) || null;
    }

    function build() {
        const root = document.getElementById('rod-mundo-root');
        if (!root || built) return;
        built = true;
        root.innerHTML = `
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div class="lg:col-span-8 card-glass rounded-2xl p-4 sm:p-5 space-y-3">
                <div class="relative">
                    <input id="mundo-search" type="search" autocomplete="off" placeholder="Buscá tu país: España, Argentina, Australia…"
                        class="w-full pl-11 pr-4 py-3 rounded-xl bg-rod-navy border border-rod-gold/40 text-white placeholder-gray-500 focus:outline-none focus:border-rod-goldLight">
                    <svg class="w-5 h-5 text-rod-goldLight absolute left-4 top-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-4.35-4.35M11 18a7 7 0 100-14 7 7 0 000 14z"/></svg>
                    <div id="mundo-suggest" class="hidden absolute z-20 left-0 right-0 mt-1 bg-rod-navy border border-rod-gold/40 rounded-xl overflow-hidden shadow-2xl max-h-72 overflow-y-auto"></div>
                </div>
                <div class="relative rounded-xl overflow-hidden" style="background:radial-gradient(ellipse at 50% 40%,#0f2a55 0,#081428 75%)">
                    <svg id="mundo-map" viewBox="0 0 ${MAP.w} ${MAP.h}" class="w-full h-auto block" role="img" aria-label="Mapa mundial de ciudadanos de la República Oriental Digital">
                        <g id="mundo-countries"></g>
                        <g id="mundo-dots"></g>
                    </svg>
                    <div id="mundo-tip" class="hidden absolute pointer-events-none px-2.5 py-1 rounded-lg bg-rod-navy/95 border border-rod-gold/50 text-xs text-white whitespace-nowrap"></div>
                </div>
                <p class="text-xs text-gray-400">Tocá un país o buscalo arriba. Los círculos dorados muestran cuántos orientales viven en cada lugar.</p>
            </div>
            <div class="lg:col-span-4 space-y-4">
                <div id="mundo-panel" class="card-glass rounded-2xl p-5"></div>
                <div class="card-glass rounded-2xl p-5">
                    <h4 class="font-bold text-rod-goldLight text-sm uppercase tracking-wider mb-3">Países con más orientales</h4>
                    <div id="mundo-ranking" class="space-y-2 text-sm"></div>
                </div>
            </div>
        </div>`;

        const g = document.getElementById('mundo-countries');
        g.innerHTML = MAP.countries.filter(c => c.d).map(c =>
            `<path class="mundo-c" data-iso="${c.iso}" d="${c.d}" fill="#163A70" stroke="#0A1628" stroke-width=".6" style="cursor:pointer;transition:fill .2s"></path>`).join('');
        const tip = document.getElementById('mundo-tip');
        const svg = document.getElementById('mundo-map');
        svg.addEventListener('click', e => {
            const el = e.target.closest('[data-iso]');
            if (el) select(el.dataset.iso);
        });
        svg.addEventListener('mousemove', e => {
            const el = e.target.closest('[data-iso]');
            if (!el) { tip.classList.add('hidden'); return; }
            const iso = el.dataset.iso;
            const n = counts[iso] || 0;
            tip.textContent = `${flag(iso)} ${countryName(iso)} · ${n} oriental${n === 1 ? '' : 'es'}`;
            const box = svg.parentElement.getBoundingClientRect();
            tip.style.left = Math.min(e.clientX - box.left + 12, box.width - 180) + 'px';
            tip.style.top = (e.clientY - box.top + 12) + 'px';
            tip.classList.remove('hidden');
        });
        svg.addEventListener('mouseleave', () => tip.classList.add('hidden'));

        const input = document.getElementById('mundo-search');
        const sug = document.getElementById('mundo-suggest');
        input.addEventListener('input', () => {
            const n = norm(input.value);
            if (!n) { sug.classList.add('hidden'); return; }
            const list = MAP.countries.filter(c => norm(c.name).includes(n) || c.iso.toLowerCase() === n);
            const alias = ALIASES[n] && BY_ISO[ALIASES[n]];
            if (alias && !list.includes(alias)) list.unshift(alias);
            list.sort((a, b) => (norm(b.name).startsWith(n) - norm(a.name).startsWith(n)));
            sug.innerHTML = list.slice(0, 8).map(c => `<button type="button" data-pick="${c.iso}" class="w-full text-left px-4 py-2.5 hover:bg-rod-slate flex items-center justify-between gap-2">
                <span>${flag(c.iso)} ${esc(c.name)}</span><span class="text-xs text-gray-400 font-mono">${counts[c.iso] || 0}</span></button>`).join('')
                || '<div class="px-4 py-3 text-sm text-gray-400">No encontramos ese país. Probá con otro nombre.</div>';
            sug.classList.remove('hidden');
        });
        input.addEventListener('keydown', e => {
            if (e.key === 'Enter') {
                e.preventDefault();
                const c = findCountry(input.value);
                if (c) { select(c.iso); sug.classList.add('hidden'); }
            } else if (e.key === 'Escape') sug.classList.add('hidden');
        });
        sug.addEventListener('click', e => {
            const b = e.target.closest('[data-pick]');
            if (b) { select(b.dataset.pick); sug.classList.add('hidden'); }
        });
        document.addEventListener('click', e => { if (!e.target.closest('#mundo-suggest') && e.target !== input) sug.classList.add('hidden'); });
        document.getElementById('mundo-panel').addEventListener('click', e => {
            const b = e.target.closest('[data-join]');
            if (b) joinFrom(b.dataset.join);
        });
        document.getElementById('mundo-ranking').addEventListener('click', e => {
            const b = e.target.closest('[data-pick]');
            if (b) select(b.dataset.pick);
        });
    }

    function select(iso) {
        selected = iso;
        const c = BY_ISO[iso];
        const input = document.getElementById('mundo-search');
        if (input && c) input.value = c.name;
        paint();
    }

    function joinFrom(iso) {
        const sel = document.getElementById('citizen-country');
        if (sel) sel.value = iso;
        if (typeof navigateTo === 'function') navigateTo('ciudadania');
        setTimeout(() => { const a = document.getElementById('citizen-alias'); if (a) a.focus(); }, 300);
        if (typeof showToast === 'function') showToast(`${flag(iso)} ${countryName(iso)}`, 'Elegí tu apodo y tu departamento de origen para tramitar la cédula desde ahí.');
    }

    function paint() {
        if (!built) return;
        const max = Math.max(1, ...Object.values(counts));
        document.querySelectorAll('#mundo-countries .mundo-c').forEach(p => {
            const iso = p.dataset.iso;
            const n = counts[iso] || 0;
            let fill = n ? `rgba(212,175,55,${0.35 + 0.55 * Math.sqrt(n / max)})` : '#163A70';
            if (iso === 'UY') fill = '#F3C64F';
            if (iso === selected) fill = '#FFE9A3';
            p.setAttribute('fill', fill);
            p.setAttribute('stroke', iso === selected ? '#FFFFFF' : '#0A1628');
            p.setAttribute('stroke-width', iso === selected ? '1.6' : '.6');
        });
        // Círculos por país (también para países chicos sin forma en el mapa)
        document.getElementById('mundo-dots').innerHTML = Object.entries(counts).map(([iso, n]) => {
            const c = BY_ISO[iso];
            if (!c || !c.x) return '';
            const r = 3 + 9 * Math.sqrt(n / max);
            return `<g data-iso="${iso}" style="cursor:pointer"><circle cx="${c.x}" cy="${c.y}" r="${r.toFixed(1)}" fill="#F3C64F" fill-opacity=".9" stroke="#0A1628" stroke-width="1.2"></circle>
                ${n > 1 ? `<text x="${c.x}" y="${(c.y + 3.2).toFixed(1)}" text-anchor="middle" font-size="${Math.max(7, r).toFixed(1)}" font-weight="800" fill="#0A1628" style="pointer-events:none">${n}</text>` : ''}</g>`;
        }).join('') + (selected && BY_ISO[selected] && BY_ISO[selected].x ? `<circle cx="${BY_ISO[selected].x}" cy="${BY_ISO[selected].y}" r="16" fill="none" stroke="#fff" stroke-width="1.5" stroke-dasharray="3 3" style="pointer-events:none"></circle>` : '');

        const panel = document.getElementById('mundo-panel');
        const total = Object.values(counts).reduce((a, b) => a + b, 0);
        const abroad = total - (counts.UY || 0);
        const nPaises = Object.keys(counts).filter(k => k !== 'UY').length;
        if (!selected) {
            panel.innerHTML = `
                <div class="text-xs uppercase tracking-wider text-gray-400">La República en el mundo</div>
                <div class="text-4xl font-extrabold font-mono text-white mt-1">${abroad}</div>
                <div class="text-sm text-gray-300">orientales fuera de Uruguay, en <b class="text-rod-goldLight">${nPaises}</b> país${nPaises === 1 ? '' : 'es'}</div>
                <p class="text-sm text-gray-300 mt-4">¿Vivís afuera? Buscá tu país en el mapa y sumate a la República desde donde estés. 🧉</p>`;
        } else {
            const n = counts[selected] || 0;
            const isUy = selected === 'UY';
            const list = (window.rodCitizensList ? window.rodCitizensList() : []).filter(c => countryOf(c) === selected).slice(-6).reverse();
            panel.innerHTML = `
                <div class="flex items-center justify-between gap-2">
                    <div class="text-3xl">${flag(selected)}</div>
                    <button type="button" onclick="RodMundo.clear()" class="text-xs text-gray-400 hover:text-rod-goldLight">Ver todo el mundo ✕</button>
                </div>
                <h3 class="text-2xl font-extrabold text-white mt-1">${esc(countryName(selected))}</h3>
                <div class="text-sm text-gray-300 mt-1"><b class="text-rod-goldLight font-mono text-lg">${n}</b> oriental${n === 1 ? '' : 'es'} ${isUy ? 'en casa' : 'viviendo acá'}</div>
                ${list.length ? `<div class="mt-3 space-y-1.5">${list.map(c => `<div class="flex items-center justify-between text-xs bg-rod-navy/60 rounded-lg px-3 py-1.5"><span class="font-mono font-bold text-white">${esc(c.alias)}</span><span class="text-gray-400">${esc(c.dept)}</span></div>`).join('')}</div>`
                    : `<p class="text-sm text-gray-400 mt-3">Todavía nadie se registró desde ${esc(countryName(selected))}. ¡Podés ser el primero o la primera!</p>`}
                <button type="button" data-join="${selected}" class="mt-4 w-full gold-gradient text-rod-navy font-bold px-4 py-3 rounded-xl shadow-lg hover:opacity-95 transition">
                    ${isUy ? 'Tramitar mi cédula' : `Unirme desde ${esc(countryName(selected))}`}
                </button>`;
        }

        const ranking = Object.entries(counts).filter(([iso]) => iso !== 'UY').sort((a, b) => b[1] - a[1]).slice(0, 8);
        document.getElementById('mundo-ranking').innerHTML = ranking.length
            ? ranking.map(([iso, n], i) => `<button type="button" data-pick="${iso}" class="w-full flex items-center justify-between bg-rod-navy/60 hover:bg-rod-slate rounded-lg px-3 py-2">
                <span><span class="text-gray-500 font-mono mr-2">${i + 1}</span>${flag(iso)} ${esc(countryName(iso))}</span><span class="font-mono font-bold text-rod-goldLight">${n}</span></button>`).join('')
            : '<p class="text-gray-400 text-sm">Todavía no hay orientales registrados en el exterior. ¡Buscá tu país y estrenalo!</p>';
    }

    function render(citizens) {
        counts = {};
        (citizens || []).forEach(c => { const k = countryOf(c); counts[k] = (counts[k] || 0) + 1; });
        const hc = document.getElementById('hero-world-count');
        if (hc) {
            const abroad = (citizens || []).filter(c => c.country && c.country !== 'UY').length;
            const np = new Set((citizens || []).filter(c => c.country && c.country !== 'UY').map(c => c.country)).size;
            hc.textContent = abroad ? `${abroad} orientales en ${np} país${np === 1 ? '' : 'es'}` : 'Sumate desde cualquier país';
        }
        paint();
    }

    function fillCountrySelect() {
        const sel = document.getElementById('citizen-country');
        if (!sel) return;
        const others = MAP.countries.filter(c => c.iso !== 'UY');
        sel.innerHTML = `<option value="UY">🇺🇾 Uruguay (vivo en Uruguay)</option>` +
            others.map(c => `<option value="${c.iso}">${flag(c.iso)} ${esc(c.name)}</option>`).join('');
    }

    window.RodMundo = {
        render,
        flag,
        countryName,
        select,
        clear() { selected = null; const i = document.getElementById('mundo-search'); if (i) i.value = ''; paint(); },
        onSection(id) { if (id === 'mundo') { build(); paint(); } },
        init() { fillCountrySelect(); },
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => RodMundo.init());
    else RodMundo.init();
})();

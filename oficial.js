/* ROD · Contenido oficial fijo del gobierno: coalición ganadora y comunicados de Presidencia.
   No depende de Supabase. Los nombres de los partidos se toman en vivo de rod_gov() cuando está disponible. */
(function () {
    'use strict';
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    // Coalición que ganó la presidencia (id de rod_coalitions). Los datos de respaldo se usan si la base no responde.
    const WINNER = {
        id: 1, name: 'Nuevas Ideas e Impulso Ciudadano', color: '#2e6db4',
        members: [{ logo: '🏛️', name: 'Nuevas Ideas', color: '#2e6db4' }, { logo: '🤝', name: 'Impulso Ciudadano', color: '#57d4b9' }]
    };

    const COMUNICADOS = [
        {
            id: 'guardia-digital', n: '003/2026', icon: '🛡️', org: 'Guardia Digital Nacional', sigla: 'G.D.N.',
            title: 'Creación de la Guardia Digital Nacional',
            intro: 'La Presidencia de la República Oriental Digital comunica oficialmente la creación de la Guardia Digital Nacional (G.D.N.), una nueva institución destinada a garantizar la seguridad, el orden y la convivencia dentro de nuestro territorio digital.',
            listTitle: 'Principales objetivos',
            list: ['Proteger las instituciones nacionales.', 'Prevenir estafas y actividades fraudulentas.', 'Recibir e investigar denuncias ciudadanas.', 'Garantizar el respeto entre los ciudadanos.', 'Colaborar con las autoridades de la República.'],
            outro: ['En los próximos días se anunciará su estructura organizativa, sus autoridades y su reglamento oficial.', 'La Presidencia considera que una nación organizada necesita instituciones responsables y comprometidas con sus ciudadanos.', 'La seguridad no es un privilegio, es una responsabilidad compartida.'],
            lema: 'Orden, respeto y compromiso con el futuro.',
            short: 'Seguridad, orden y convivencia dentro del territorio digital.',
            status: 'Autoridades y reglamento: próximamente',
            note: 'Institución ficticia de convivencia comunitaria, sin funciones policiales reales. Ante un delito o una estafa real, acudí a las autoridades de tu país.'
        },
        {
            id: 'banco-central', n: '002/2026', icon: '🏦', org: 'Banco Central Digital', sigla: 'B.C.D.',
            title: 'Creación del Banco Central Digital',
            intro: 'La República Oriental Digital anuncia la creación de su propio Banco Central Digital, una institución destinada a organizar la economía virtual del país.',
            listTitle: 'Principales funciones',
            list: ['Administrar la moneda digital nacional.', 'Registrar los movimientos económicos.', 'Crear un sistema de ahorro ciudadano.', 'Establecer normas para las transacciones.', 'Publicar informes económicos mensuales.'],
            outro: ['Además, se comenzará a trabajar en el diseño de los primeros billetes digitales y en la creación de una identidad económica para los ciudadanos.', 'La institución comenzará sus actividades próximamente.'],
            lema: 'Construyendo el futuro digital.',
            short: 'Organiza la economía virtual y administra la moneda nacional (POD).',
            status: 'Inicio de actividades: próximamente',
            note: 'Institución ficticia: el POD es un punto de juego sin valor monetario real. No es un banco ni capta dinero.'
        }
    ];

    function chips(c) {
        return c.members.map(m => `<span class="text-xs rounded-lg px-2.5 py-1.5 border text-white" style="border-color:${esc(m.color)};background:${esc(m.color)}33">${esc(m.logo)} <strong>${esc(m.name)}</strong></span>`).join('');
    }
    function winner() {
        const st = window.Rod2 && Rod2._state;
        const live = st && st.gov && st.gov.coalitions.find(c => c.id === WINNER.id);
        return live && live.members.length ? live : WINNER;
    }

    function bannerHTML(withButton) {
        const c = winner();
        return `<div class="rounded-2xl p-6 sm:p-8 border-2 border-rod-goldLight/70 bg-gradient-to-r from-rod-blue to-rod-slate flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div class="space-y-3 min-w-0">
                <div class="text-xs font-bold uppercase tracking-widest text-rod-goldLight">🏆 Resultado de la elección presidencial</div>
                <h2 class="font-serif text-2xl sm:text-3xl font-bold text-white leading-tight">Ganó la coalición <span class="gold-text">${esc(c.name)}</span></h2>
                <p class="text-sm text-gray-300">La coalición gobierna la República Oriental Digital.</p>
                <div class="flex flex-wrap gap-2">${chips(c)}</div>
            </div>
            ${withButton ? `<button type="button" onclick="navigateTo('gobierno')" class="gold-gradient text-rod-navy font-bold px-6 py-3.5 rounded-xl shrink-0 hover:opacity-95 transition">Ver el gobierno</button>` : ''}
        </div>`;
    }

    function comunicadoHTML(c) {
        return `<article class="card-glass rounded-2xl p-5 sm:p-6 space-y-3 border-rod-goldLight/70">
            <div class="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span class="text-rod-goldLight font-bold uppercase tracking-wider">📢 Comunicado oficial N.º ${c.n}</span>
                <span class="text-gray-400">Presidencia Nacional</span>
            </div>
            <h3 class="font-bold text-xl text-white leading-snug">${c.icon} ${c.title}</h3>
            <p class="text-sm text-gray-300">${c.intro}</p>
            <details class="text-sm text-gray-300">
                <summary class="cursor-pointer text-rod-goldLight font-bold py-1">Leer el comunicado completo</summary>
                <div class="pt-2 space-y-3">
                    <div class="font-bold text-white">${c.listTitle}</div>
                    <ol class="list-decimal pl-5 space-y-1">${c.list.map(x => `<li>${x}</li>`).join('')}</ol>
                    ${c.outro.map(x => `<p>${x}</p>`).join('')}
                    <p class="font-serif italic text-rod-goldLight">${c.lema}</p>
                </div>
            </details>
            <p class="text-[11px] text-gray-400">${c.note}</p>
        </article>`;
    }

    function institucionHTML(c) {
        return `<div class="card-glass rounded-xl p-5 space-y-2 border-l-4 border-l-rod-gold">
            <div class="flex justify-between items-center gap-2">
                <span class="text-xs font-mono text-rod-goldLight uppercase">${c.sigla}</span>
                <span class="text-[11px] bg-emerald-500/20 text-emerald-200 px-2 py-0.5 rounded">Creada</span>
            </div>
            <h3 class="font-bold text-lg text-white">${c.icon} ${c.org}</h3>
            <p class="text-sm text-gray-300">${c.short}</p>
            <p class="text-xs text-gray-400">${c.status}</p>
            <button type="button" data-leer="${c.id}" class="text-xs font-bold text-rod-goldLight hover:underline py-1">Leer el comunicado N.º ${c.n}</button>
        </div>`;
    }

    function render() {
        const put = (id, html) => { const el = document.getElementById(id); if (el) el.innerHTML = html; };
        put('rod-winner-home', bannerHTML(true));
        put('rod-winner-gov', bannerHTML(false));
        put('rod-winner-parl', bannerHTML(true));
        put('rod-oficial-news', COMUNICADOS.map(comunicadoHTML).join(''));
        put('rod-instituciones', COMUNICADOS.map(institucionHTML).join(''));
        put('laws-container', `<div class="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">${COMUNICADOS.map(comunicadoHTML).join('')}</div>`);
    }
    // Vuelve a pintar solo el resultado, para no cerrar un comunicado que se está leyendo
    function refresh() {
        [['rod-winner-home', true], ['rod-winner-gov', false], ['rod-winner-parl', true]].forEach(([id, b]) => {
            const el = document.getElementById(id); if (el) el.innerHTML = bannerHTML(b);
        });
    }

    document.addEventListener('click', e => {
        const b = e.target.closest('[data-leer]');
        if (!b) return;
        window.navigateTo('parlamento');
        const k = COMUNICADOS.findIndex(c => c.id === b.dataset.leer);
        const art = document.querySelectorAll('#laws-container article')[k];
        if (art) { art.querySelector('details').open = true; setTimeout(() => art.scrollIntoView({ block: 'center' }), 60); }
    });

    window.RodOficial = { WINNER_ID: WINNER.id, render, refresh };
})();

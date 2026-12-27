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

    // Los comunicados 006, 007 y 008 se tomaron de los videos oficiales; el 009, de su audio.
    const COMUNICADOS = [
        {
            id: 'pasaportes', n: '013/2026', icon: '📘', by: 'Ministerio de Relaciones Exteriores', org: 'Sistema Nacional de Pasaportes', sigla: 'PASAPORTES',
            title: 'Creación del Sistema Nacional de Pasaportes y Relaciones Internacionales',
            intro: 'El Gobierno de la República Oriental Digital anuncia la creación del Sistema Nacional de Pasaportes, una iniciativa destinada a establecer la identidad internacional de nuestros ciudadanos y organizar las relaciones con otras comunidades y países.',
            sections: [
                { t: 'I. Pasaporte digital', p: 'Se establece la creación de un pasaporte oficial de R.O.D. que permitirá identificar a los ciudadanos dentro de la comunidad internacional digital. El documento contará con:', list: ['Nombre del ciudadano.', 'Fotografía o avatar.', 'Número de identificación.', 'Nacionalidad: República Oriental Digital.', 'Fecha de emisión y vencimiento.', 'Sello oficial de la República.'] },
                { t: 'II. Relaciones internacionales', p: 'El Ministerio tendrá a su cargo:', list: ['Establecer relaciones con otras repúblicas digitales.', 'Designar embajadores y representantes.', 'Organizar reuniones diplomáticas.', 'Firmar acuerdos de cooperación.', 'Participar en eventos internacionales.'] },
                { t: 'III. Inmigración y extranjería', p: 'Se creará un registro para ciudadanos extranjeros que deseen visitar o incorporarse a R.O.D., estableciendo normas de ingreso, residencia y participación.' },
                { t: 'IV. Embajadas y consulados', p: 'Se podrán establecer embajadas y consulados digitales para representar a nuestra República en comunidades extranjeras y atender a nuestros ciudadanos en el exterior.' },
                { t: 'V. Disposición final', p: 'En los próximos días se anunciarán los requisitos, el procedimiento de solicitud del pasaporte y la organización de las relaciones internacionales.' }
            ],
            lema: 'Nuestra identidad, nuestras fronteras y nuestra presencia en el mundo digital.',
            short: 'Pasaporte de juego, embajadas y relaciones con otras repúblicas digitales.', status: 'El pasaporte ya se puede sacar',
            action: ['pasaporte', 'Sacar mi pasaporte'],
            note: 'Pasaporte ficticio de juego: no es un documento de identidad ni sirve para viajar.'
        },
        {
            id: 'biblioteca', n: '012/2026', icon: '📚', by: 'Ministerio de Educación y Cultura', org: 'Biblioteca Nacional Digital', sigla: 'BIBLIOTECA',
            title: 'Creación de la Biblioteca Nacional Digital',
            intro: 'El Ministerio de Educación y Cultura anuncia la puesta en marcha de la Biblioteca Nacional Digital, un nuevo espacio destinado a promover la lectura, el conocimiento y el acceso a materiales educativos y culturales.',
            sections: [
                { t: 'I. Objetivos del proyecto', list: ['Crear una biblioteca virtual para todos los ciudadanos.', 'Compartir libros, documentos y materiales educativos.', 'Promover la lectura y la escritura.', 'Difundir la historia y la cultura de nuestra República.'] },
                { t: 'II. Actividades', p: 'Se organizarán jornadas de lectura, concursos de escritura y actividades culturales abiertas a la comunidad.' },
                { t: 'III. Participación ciudadana', p: 'Los ciudadanos podrán proponer libros, actividades y proyectos educativos para incorporar a la biblioteca.' }
            ],
            outro: ['El Ministerio invita a toda la comunidad a participar en esta iniciativa y contribuir al desarrollo educativo y cultural de R.O.D.'],
            lema: 'El conocimiento construye el futuro.', short: 'Libros, lectura, escritura y cultura para toda la comunidad.', status: 'En puesta en marcha'
        },
        {
            id: 'navidad', n: '009/2026', icon: '🎄', title: 'Mensaje oficial de Navidad y Año Nuevo',
            intro: 'La Presidencia de la República Oriental Digital se dirige a todos los ciudadanos con motivo de las celebraciones de Navidad y la llegada del Año Nuevo.',
            sections: [
                { p: 'En estas fechas tan especiales queremos hacer llegar nuestros más sinceros deseos de felicidad, paz y prosperidad a cada integrante de nuestra comunidad.' },
                { p: 'Este año ha representado una etapa de crecimiento, participación y nuevos desafíos para nuestra República. Gracias al compromiso de sus ciudadanos, hemos comenzado a construir un proyecto basado en la unión, el respeto y la colaboración.' },
                { p: 'Con la llegada del año 2027, renovamos nuestro compromiso de continuar trabajando por una República más organizada, participativa y con nuevas oportunidades para todos.' },
                { t: 'Mensaje a la ciudadanía', p: 'La Presidencia desea que esta Navidad sea una ocasión para compartir con familiares y seres queridos, y que el próximo año llegue acompañado de nuevos proyectos, objetivos y esperanzas.' },
                { p: 'Agradecemos a los 400 ciudadanos que forman parte de esta comunidad y que contribuyen diariamente a su crecimiento.' }
            ],
            lema: 'Feliz Navidad y un próspero año nuevo 2027. Que el próximo año nos encuentre más unidos, con nuevos desafíos y grandes proyectos por delante.'
        },
        {
            id: 'pronostico', n: '008/2026', icon: '🌦️', by: 'Servicio Meteorológico Nacional', title: 'Pronóstico de la semana y torta frita obligatoria',
            intro: 'El Servicio Meteorológico Nacional informa cómo viene la semana en la República.',
            sections: [
                { t: 'Pronóstico', list: ['Lunes: parcialmente despejado, temperatura agradable.', 'Martes: lluvias y tormentas aisladas.', 'Miércoles: jornada inestable, con precipitaciones.', 'Jueves: mejora de a poco.', 'Viernes: cielo despejado.'] },
                { t: 'Recomendaciones', list: ['Mantenerse informado.', 'Cuidarse de las tormentas.', 'No salir si el tiempo se pone feo.'] },
                { t: 'Medida de emergencia nacional', p: 'Cuando llueve, son obligatorios la torta frita y el mate.' }
            ],
            lema: 'Información, prevención y protección ciudadana.', note: 'Pronóstico ficticio de una semana que ya pasó. Para el de verdad, consultá a Inumet.'
        },
        {
            id: 'infraestructura', n: '007/2026', icon: '🏗️', org: 'Plan de Infraestructura Digital', sigla: 'OBRAS',
            title: 'Plan Nacional de Infraestructura Digital',
            intro: 'Una República sin capital no es República. Por eso se lanza el Plan Nacional de Infraestructura Digital.',
            sections: [{ t: 'Qué se va a construir', list: ['Una capital digital.', 'Edificios de gobierno.', 'Plazas y espacios públicos.', 'Monumentos nacionales.', 'La sede oficial de la Presidencia.'] }],
            outro: ['Cada proyecto se va a presentar a la ciudadanía, que va a poder hacer propuestas.'],
            lema: 'Identidad, desarrollo y unidad nacional.', short: 'Capital digital, edificios, plazas y monumentos.', status: 'Proyectos a presentar'
        },
        {
            id: 'salud', n: '006/2026', icon: '🏥', org: 'Sistema Nacional de Salud Digital', sigla: 'SALUD',
            title: 'Creación del Sistema Nacional de Salud Digital',
            intro: 'Una República fuerte necesita ciudadanos sanos. Por eso nace el Sistema Nacional de Salud Digital.',
            sections: [{ t: 'Funciones', list: ['Campañas de prevención y bienestar.', 'Jornadas informativas.', 'Promover hábitos saludables.', 'Un registro digital de centros de atención.', 'Información sanitaria al alcance de todos.'] }],
            lema: 'Bienestar, compromiso y futuro.', short: 'Prevención, bienestar y hábitos saludables.', status: 'Creado',
            note: 'Institución ficticia: no da atención médica. Si te sentís mal, consultá a tu médico; ante una emergencia, llamá al 911.'
        },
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
        return `<article data-com="${c.id}" class="card-glass rounded-2xl p-5 sm:p-6 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span class="text-rod-goldLight font-bold uppercase tracking-wider">📢 Comunicado oficial N.º ${c.n}</span>
                <span class="text-gray-400">${c.by || 'Presidencia de la República'}</span>
            </div>
            <h3 class="font-bold text-xl text-white leading-snug">${c.icon} ${c.title}</h3>
            <p class="text-sm text-gray-300">${c.intro}</p>
            <details class="text-sm text-gray-300">
                <summary class="cursor-pointer text-rod-goldLight font-bold py-1">Leer el comunicado completo</summary>
                <div class="pt-2 space-y-3">
                    ${(c.sections || [{ t: c.listTitle, list: c.list }]).map(x => `${x.t ? `<h4 class="font-bold text-white">${x.t}</h4>` : ''}${x.p ? `<p>${x.p}</p>` : ''}${x.list ? `<ul class="list-disc pl-5 space-y-1">${x.list.map(i => `<li>${i}</li>`).join('')}</ul>` : ''}`).join('')}
                    ${(c.outro || []).map(x => `<p>${x}</p>`).join('')}
                    <p class="font-serif italic text-rod-goldLight">${c.lema}</p>
                </div>
            </details>
            ${c.action ? `<button type="button" onclick="navigateTo('${c.action[0]}')" class="gold-gradient text-rod-navy font-bold px-4 py-2.5 rounded-xl text-sm">${c.action[1]}</button>` : ''}
            ${c.note ? `<p class="text-xs text-gray-400">${c.note}</p>` : ''}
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
        put('rod-oficial-news', COMUNICADOS.slice(0, 2).map(comunicadoHTML).join(''));
        put('rod-instituciones', COMUNICADOS.filter(c => c.org).map(institucionHTML).join(''));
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
        window.navigateTo('comunicados');
        const art = document.querySelector(`#laws-container [data-com="${b.dataset.leer}"]`);
        if (art) { art.querySelector('details').open = true; art.style.scrollMarginTop = '110px'; setTimeout(() => art.scrollIntoView({ block: 'start' }), 60); }
    });

    window.RodOficial = { WINNER_ID: WINNER.id, render, refresh };
})();

// =====================================================================
// R.O.D. 2.0 · Etapas de crecimiento, partidos (apertura a los 250),
// perfiles públicos con marcos, tienda de vestimenta e inventario,
// camiseta Fundador, personaje privado con niveles, boletín oficial y
// modo administrador dentro de la misma página.
//
// Todo lo que mueve POD o cambia datos pasa por funciones del servidor
// (supabase-rod2.sql). El navegador solo guarda la clave de la billetera
// y, durante la sesión, la clave de administración.
// =====================================================================
(function () {
    'use strict';

    const ADMIN_KEY = 'rod_pod_admin_v1';          // compartida con pod.js
    const CHAR_LOCAL = 'rod_character_draft_v1';
    const PARTY_THRESHOLD = 250;
    const GOAL = 3000000;

    const state = {
        citizens: [],
        installed: true,
        items: [],
        me: null,              // rod_me
        token: null,
        char: null,            // personaje en edición
        history: [],           // cambios para deshacer
        charTab: 'cuerpo',
        parties: null,
        news: [],
        wardrobeTab: 'vestimenta',
        wardrobeCol: 'Todas',
        admin: { key: null, data: null, citizens: null, search: '', editItem: null, editNews: null }
    };

    // ---------- Utilidades ----------
    const $ = id => document.getElementById(id);
    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    }
    const fmt = n => Number(n || 0).toLocaleString('es-UY');
    const fmtPod = n => `${fmt(n)} POD`;
    const rodId = n => `ROD-${String(n).padStart(6, '0')}`;
    function fmtDate(s, withTime) {
        try {
            const o = withTime ? { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' } : { day: '2-digit', month: 'long', year: 'numeric' };
            return new Date(s).toLocaleString('es-UY', o);
        } catch (e) { return ''; }
    }
    const toast = (t, m, type) => window.showToast && window.showToast(t, m, type);
    const inputCls = 'w-full px-3 py-2 rounded-lg bg-rod-navy border border-rod-gold/40 text-white text-sm placeholder-gray-500 focus:outline-none focus:border-rod-goldLight';
    const btnGold = 'gold-gradient text-rod-navy font-bold rounded-xl hover:opacity-95 disabled:opacity-50';
    const btnDark = 'bg-rod-slate border border-rod-gold/40 text-white font-semibold rounded-xl hover:bg-rod-slate/80 disabled:opacity-50';

    const ERRORS = {
        billetera_invalida: 'Tu billetera no es válida. Volvé a vincularla en Mi Billetera.',
        prenda_invalida: 'Esa prenda ya no está disponible.',
        prenda_exclusiva: 'Esa prenda es exclusiva y no se vende.',
        ya_lo_tenes: 'Ya tenés esa prenda en tu inventario.',
        saldo_insuficiente: 'No tenés POD suficientes.',
        prenda_no_comprada: 'Hay prendas equipadas que no están en tu inventario.',
        personaje_invalido: 'No se pudo guardar el personaje.',
        perfil_invalido: 'Datos de perfil inválidos.',
        marco_no_disponible: 'Ese marco no está en tu inventario.',
        ciudadano_inexistente: 'Ese ciudadano no existe.',
        partidos_cerrados: `Los partidos se habilitan al alcanzar ${PARTY_THRESHOLD} ciudadanos.`,
        falta_aceptar_reglas: 'Tenés que aceptar las reglas de ROD.',
        ya_apoyas_un_partido: 'Ya apoyás otra solicitud o partido. Retirá ese apoyo primero.',
        partido_repetido: 'Ya existe un partido con ese nombre o sigla.',
        partido_no_editable: 'Esa solicitud no se puede editar ahora.',
        partido_no_disponible: 'Ese partido no está disponible.',
        creador_no_puede_salir: 'Quien presentó la solicitud no puede retirar su apoyo.',
        rol_invalido: 'Rol inválido.',
        admin_invalido: 'Contraseña de administración incorrecta.',
        apodo_repetido: 'Ese apodo ya está en uso.',
        datos_invalidos: 'Datos inválidos (apodo: 3 a 22 letras, números o _).',
        estado_invalido: 'Estado inválido.',
        falta_motivo: 'Escribí el motivo (lo verá quien presentó la solicitud).',
        monto_invalido: 'Monto inválido.',
        billetera_inexistente: 'Ese ciudadano todavía no activó su billetera.',
        ciudadano_no_encontrado: 'No existe un ciudadano con ese apodo.',
        no_sos_presidente: 'Solo el presidente de un partido aprobado puede hacer esto.',
        ya_en_coalicion: 'Ese partido ya está en una coalición. Primero tiene que salir.',
        coalicion_repetida: 'Ya existe una coalición con ese nombre.',
        coalicion_no_encontrada: 'Esa coalición ya no existe.',
        no_sos_de_la_coalicion: 'Tu partido no es parte de esa coalición.',
        sin_invitacion: 'Esa invitación ya no está vigente.',
        no_es_afiliado: 'El vicepresidente tiene que estar afiliado a tu partido.',
        vice_es_presidente: 'El vicepresidente no puede ser la misma persona que el presidente.'
    };
    const errCode = e => String((e && (e.message || e.details)) || '').split(':')[0].trim();
    const isMissing = e => !!e && (e.code === 'PGRST202' || e.code === '42883' || /Could not find the function/i.test(e.message || ''));
    function errMsg(e) {
        if (isMissing(e)) return 'Esta función de ROD 2.0 todavía se está instalando en el servidor.';
        return ERRORS[errCode(e)] || (e && e.message && !/fetch/i.test(e.message) ? e.message : 'No se pudo conectar con el servidor. Intentá de nuevo.');
    }
    async function rpc(name, args) {
        if (!window.db) throw { message: 'sin_conexion' };
        const { data, error } = await window.db.rpc(name, args || {});
        if (error) { if (isMissing(error)) state.installed = false; throw error; }
        return data;
    }

    // Modal propio (mismo estilo que pod.js)
    function openModal(html, wide) {
        closeModal();
        const wrap = document.createElement('div');
        wrap.id = 'rod2-modal';
        wrap.className = 'fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/75 backdrop-blur-sm p-3 overflow-y-auto';
        wrap.innerHTML = `<div class="relative w-full ${wide ? 'max-w-4xl' : 'max-w-xl'} card-glass rounded-2xl p-5 sm:p-7 my-6 bg-rod-blue/95">
            <button type="button" data-close class="absolute top-3 right-3 w-9 h-9 rounded-lg bg-rod-navy/80 border border-rod-gold/30 text-gray-200 hover:text-rod-goldLight" aria-label="Cerrar">✕</button>
            <div>${html}</div></div>`;
        wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('[data-close]')) closeModal(); });
        document.body.appendChild(wrap);
        document.body.style.overflow = 'hidden';
        return wrap;
    }
    function closeModal() {
        const m = $('rod2-modal');
        if (m) { m.remove(); document.body.style.overflow = ''; }
    }
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });

    // =================================================================
    // 1. ETAPAS DE CRECIMIENTO Y ESTADÍSTICAS
    // =================================================================
    const STAGES = [
        { name: 'Fundación', from: 0, to: 99, text: 'Construcción de la comunidad. Los primeros 100 reciben la camiseta Fundador.' },
        { name: 'Primera República', from: 100, to: 249, text: 'Perfiles, POD, tienda y preparación de las instituciones. Partidos todavía cerrados.' },
        { name: 'Apertura política', from: 250, to: 499, text: 'Se habilitan las solicitudes para crear partidos, con revisión de la administración.' },
        { name: 'Expansión', from: 500, to: 4999, text: 'Más actividades, elecciones y participación institucional.' },
        { name: 'Consolidación', from: 5000, to: 49999, text: 'Herramientas de gestión, representación y eventos comunitarios.' },
        { name: 'Comunidad nacional', from: 50000, to: 499999, text: 'Escala nacional digital, más departamentos y actividades.' },
        { name: 'Meta histórica', from: 500000, to: GOAL, text: 'Camino a los 3.000.000 de ciudadanos de ROD.' }
    ];
    function stageFor(n) {
        let i = STAGES.findIndex(s => n >= s.from && n <= s.to);
        if (i < 0) i = STAGES.length - 1;
        return { i, s: STAGES[i], next: STAGES[i + 1] || null };
    }

    function renderStages() {
        const n = state.citizens.length;
        const { i, s, next } = stageFor(n);
        const target = next ? next.from : GOAL;
        const base = s.from;
        const pct = Math.max(0, Math.min(100, ((n - base) / Math.max(1, target - base)) * 100));
        const set = (id, v, prop) => { const el = $(id); if (el) el[prop || 'textContent'] = v; };

        set('hero-stage-badge', `Etapa ${i + 1}: ${s.name} • Capital: Montevideo Digital`);
        set('hero-stage-chip', s.name.toUpperCase());
        set('hero-goal-label', next ? `Próxima etapa: ${next.name}` : 'Meta histórica');
        set('hero-goal-pct', `${Math.round(pct)}% (${fmt(n)} / ${fmt(target)})`);
        const bar = $('hero-goal-bar'); if (bar) bar.style.width = `${pct}%`;
        set('hero-goal-note', next ? `Faltan ${fmt(target - n)} ciudadanos para la etapa «${next.name}».` : '¡Meta histórica alcanzada!');
        const p3 = Math.min(100, n / GOAL * 100);
        set('hero-3m-pct', `${p3 < 0.01 ? p3.toFixed(4) : p3.toFixed(2)}%`);
        const b3 = $('hero-3m-bar'); if (b3) b3.style.width = `${Math.max(p3, 0.6)}%`;

        const open = n >= PARTY_THRESHOLD;
        set('quick-parties-val', open ? 'Solicitudes abiertas' : 'En espera');
        set('quick-parties-note', open ? 'Presentá tu partido en Parlamento' : `Faltan ${fmt(PARTY_THRESHOLD - n)} ciudadanos (apertura a los ${PARTY_THRESHOLD})`);
        set('election-remaining', open ? '✓' : fmt(PARTY_THRESHOLD - n));

        const root = $('rod-stages-root');
        if (root) {
            root.innerHTML = `
            <div class="card-glass rounded-2xl p-5 sm:p-6 space-y-4">
                <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                    <h2 class="font-serif text-2xl font-bold text-white flex items-center gap-2"><span class="w-2 h-6 bg-rod-gold rounded-full"></span>Etapas de crecimiento</h2>
                    <span class="text-xs text-gray-400">Cada etapa desbloquea nuevas funciones · Meta: <strong class="text-rod-goldLight">3.000.000</strong> de ciudadanos</span>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2">
                    ${STAGES.map((st, k) => {
                        const done = k < i, cur = k === i;
                        return `<div class="rounded-xl p-3 border ${cur ? 'border-rod-goldLight bg-rod-gold/15' : done ? 'border-emerald-400/40 bg-emerald-500/10' : 'border-rod-gold/15 bg-rod-navy/60'}">
                            <div class="flex items-center justify-between gap-1">
                                <span class="text-[10px] font-mono ${cur ? 'text-rod-goldLight' : 'text-gray-400'}">ETAPA ${k + 1}</span>
                                <span class="text-xs">${done ? '✅' : cur ? '📍' : '🔒'}</span>
                            </div>
                            <div class="font-bold text-sm text-white leading-tight mt-1">${esc(st.name)}</div>
                            <div class="text-[11px] font-mono text-rod-goldLight mt-0.5">${st.to >= GOAL ? fmt(GOAL) : `${fmt(st.from)}–${fmt(st.to)}`}</div>
                            <div class="text-[11px] text-gray-400 mt-1 leading-snug">${esc(st.text)}</div>
                        </div>`;
                    }).join('')}
                </div>
            </div>`;
        }

        const stats = $('rod-stats-root');
        if (stats) {
            const week = Date.now() - 7 * 864e5;
            const lastWeek = state.citizens.filter(c => c.created_at && new Date(c.created_at).getTime() > week).length;
            const byDept = {};
            state.citizens.forEach(c => { byDept[c.dept] = (byDept[c.dept] || 0) + 1; });
            const top = Object.entries(byDept).sort((a, b) => b[1] - a[1])[0];
            const founders = Math.min(100, n);
            stats.innerHTML = [
                ['Ciudadanos', fmt(n), 'Padrón público confirmado'],
                ['Últimos 7 días', `+${fmt(lastWeek)}`, 'Nuevas ciudadanías'],
                ['Departamento líder', top ? esc(top[0]) : '—', top ? `${fmt(top[1])} habitantes` : ''],
                ['Fundadores', `${founders}/100`, 'Camisetas Fundador entregadas']
            ].map(([k, v, d]) => `<div class="card-glass rounded-xl p-4"><div class="text-[11px] uppercase text-rod-goldLight font-bold tracking-wider">${k}</div><div class="text-2xl font-bold font-mono text-white mt-1">${v}</div><div class="text-[11px] text-gray-400">${d}</div></div>`).join('');
        }
        renderPartiesLockOnly();
    }

    // =================================================================
    // 2. PERSONAJE: catálogo, dibujo SVG y niveles
    // =================================================================
    const SKINS = { s1: '#F5D7C3', s2: '#EAC0A0', s3: '#D9A27E', s4: '#B97F5A', s5: '#8D5A3B', s6: '#5E3A26' };
    const HAIRC = [
        ['h1', '#2B1B12', 1], ['h2', '#5A3A22', 1], ['h3', '#A0612E', 1], ['h4', '#D9B25F', 1], ['h5', '#9E9E9E', 1], ['h6', '#B03A2E', 1],
        ['h7', '#6CB4EE', 30], ['h8', '#F3C64F', 50]
    ];
    const HAIR = [['pelado', 'Sin pelo', 1], ['corto', 'Corto', 1], ['rapado', 'Rapado', 1], ['rulos', 'Rulos', 1], ['largo', 'Largo', 1], ['colita', 'Colita', 1], ['mohicano', 'Mohicano', 5], ['afro', 'Afro', 5]];
    const EYES = [['normal', 'Normales', 1], ['feliz', 'Felices', 1], ['grandes', 'Grandes', 1], ['guino', 'Guiño', 5]];
    const MOUTH = [['sonrisa', 'Sonrisa', 1], ['seria', 'Seria', 1], ['abierta', 'Contenta', 1], ['lengua', 'Pícara', 5]];
    const BEARD = [['none', 'Ninguna', 1], ['bigote', 'Bigote', 1], ['barba', 'Barba', 1]];
    const BGS = [['cielo', 'Cielo', 1], ['noche', 'Noche', 1], ['campo', 'Campo', 1], ['rambla', 'Rambla', 5], ['estadio', 'Estadio', 10], ['carnaval', 'Carnaval', 30], ['sol', 'Sol de Mayo (legendario)', 50]];
    const POSES = [['parado', 'Parado', 1], ['cintura', 'Manos en la cintura', 5], ['saludo', 'Saludo', 20], ['festejo', 'Festejo', 30]];
    const ANIMS = [['none', 'Quieto (respira)', 1], ['saludar', 'Saludar', 1], ['caminar', 'Caminar', 1], ['saltar', 'Saltar', 5], ['baile', 'Bailar', 10], ['candombe', 'Candombe', 20]];
    const HEIGHTS = [['bajo', 'Bajo', 1], ['medio', 'Medio', 1], ['alto', 'Alto', 1]];
    const BUILDS = [['delgado', 'Delgado', 1], ['medio', 'Medio', 1], ['robusto', 'Robusto', 1]];
    const RARITY = {
        comun: { name: 'Común', cls: 'border-slate-400/50', chip: 'bg-slate-500/30 text-slate-100', glow: '' },
        raro: { name: 'Raro', cls: 'border-sky-400/70', chip: 'bg-sky-500/30 text-sky-100', glow: 'shadow-[0_0_18px_rgba(56,189,248,.25)]' },
        epico: { name: 'Épico', cls: 'border-fuchsia-400/80', chip: 'bg-fuchsia-600/35 text-fuchsia-100', glow: 'shadow-[0_0_22px_rgba(217,70,239,.35)]' },
        legendario: { name: 'Legendario', cls: 'border-amber-300', chip: 'bg-amber-500/40 text-amber-50', glow: 'shadow-[0_0_28px_rgba(251,191,36,.45)]' }
    };
    const rar = i => RARITY[(i && i.rarity) || 'comun'] || RARITY.comun;
    // Prendas gratuitas que se desbloquean por nivel
    const FREE = [
        { code: 'free:remera_azul', name: 'Remera azul', slot: 'torso', style: 'remera', color: '#2F5D9E', color2: '#1E3F6E', lvl: 1 },
        { code: 'free:remera_gris', name: 'Remera gris', slot: 'torso', style: 'remera', color: '#8A8F98', color2: '#5D626B', lvl: 1 },
        { code: 'free:remera_blanca', name: 'Remera blanca', slot: 'torso', style: 'remera', color: '#EDEDED', color2: '#BDBDBD', lvl: 1 },
        { code: 'free:remera_roja', name: 'Remera roja', slot: 'torso', style: 'remera', color: '#B83A3A', color2: '#7E2424', lvl: 5 },
        { code: 'free:remera_verde', name: 'Remera verde', slot: 'torso', style: 'remera', color: '#3E8E5A', color2: '#2A6340', lvl: 5 },
        { code: 'free:remera_amarilla', name: 'Remera amarilla', slot: 'torso', style: 'remera', color: '#E9B949', color2: '#B88A22', lvl: 5 },
        { code: 'free:jean', name: 'Jean', slot: 'piernas', style: 'pantalon', color: '#3B5B8C', color2: '#2A4268', lvl: 1 },
        { code: 'free:pantalon_negro', name: 'Pantalón negro', slot: 'piernas', style: 'pantalon', color: '#2A2A2E', color2: '#1A1A1C', lvl: 1 },
        { code: 'free:short_gris', name: 'Short deportivo', slot: 'piernas', style: 'short', color: '#5D626B', color2: '#3E4148', lvl: 5 },
        { code: 'free:zap_blancas', name: 'Zapatillas blancas', slot: 'pies', style: 'zapatillas', color: '#F2F2F2', color2: '#9E9E9E', lvl: 1 },
        { code: 'free:zap_negras', name: 'Zapatillas negras', slot: 'pies', style: 'zapatillas', color: '#2A2A2E', color2: '#F2F2F2', lvl: 5 },
        { code: 'free:gorra', name: 'Gorra celeste', slot: 'cabeza', style: 'gorra', color: '#6CB4EE', color2: '#2E6DB4', lvl: 10 },
        { code: 'free:lentes_sol', name: 'Lentes de sol', slot: 'ojos', style: 'lentes_sol', color: '#1C1C1C', color2: '#1C1C1C', lvl: 10 },
        { code: 'free:bufanda_gris', name: 'Bufanda', slot: 'cuello', style: 'bufanda', color: '#7C7F86', color2: '#B0B3BA', lvl: 10 },
        { code: 'free:mate', name: 'Mate', slot: 'accesorio', style: 'mate', color: '#7A4A21', color2: '#C9CED6', lvl: 10 },
        { code: 'free:remera_dorada', name: 'Remera dorada', slot: 'torso', style: 'remera', color: '#D4AF37', color2: '#AA8722', lvl: 30 },
        { code: 'free:campera_dorada', name: 'Campera dorada', slot: 'abrigo', style: 'campera', color: '#D4AF37', color2: '#0A1628', lvl: 30 },
        { code: 'free:laureles', name: 'Laureles dorados', slot: 'cabeza', style: 'laureles', color: '#F3C64F', color2: '#AA8722', lvl: 50, rarity: 'legendario' },
        { code: 'free:bandera_rod', name: 'Bandera de ROD', slot: 'accesorio', style: 'bandera', color: '#0F2342', color2: '#F3C64F', lvl: 50, rarity: 'legendario' },
        { code: 'free:gorro_gris', name: 'Gorro de lana', slot: 'cabeza', style: 'gorro', color: '#5D626B', color2: '#D9DDE3', lvl: 5 },
        { code: 'free:hoodie_gris', name: 'Hoodie gris', slot: 'torso', style: 'buzo', color: '#4A4F58', color2: '#D9DDE3', lvl: 5 },
        { code: 'free:auriculares', name: 'Auriculares', slot: 'cabeza', style: 'auriculares', color: '#2A2A2E', color2: '#6CB4EE', lvl: 10, rarity: 'raro' },
        { code: 'free:capa_roja', name: 'Capa roja', slot: 'espalda', style: 'capa', color: '#B83A3A', color2: '#D4AF37', lvl: 20, rarity: 'raro' },
        { code: 'free:visor_dorado', name: 'Visor dorado', slot: 'ojos', style: 'visor', color: '#111111', color2: '#F3C64F', lvl: 30, rarity: 'epico' },
        { code: 'free:rayada', name: 'Remera a rayas', slot: 'torso', style: 'rayas', color: '#F4F1EA', color2: '#1F4E8C', lvl: 1 },
        { code: 'free:matera', name: 'Remera matera', slot: 'torso', style: 'matera', color: '#2F5D3A', color2: '#E9D9A8', lvl: 1 },
        { code: 'free:solcito', name: 'Remera del Sol', slot: 'torso', style: 'solcito', color: '#6CB4EE', color2: '#F3C64F', lvl: 1 },
        { code: 'free:camisa_roja', name: 'Camisa a cuadros', slot: 'torso', style: 'camisa', color: '#A83232', color2: '#1C1C1C', lvl: 1 },
        { code: 'free:camisa_azul', name: 'Camisa a cuadros azul', slot: 'torso', style: 'camisa', color: '#3E6EA8', color2: '#16263E', lvl: 5 },
        { code: 'free:jean_roto', name: 'Jean roto', slot: 'piernas', style: 'jean_roto', color: '#5B7FB5', color2: '#2A4268', lvl: 1 },
        { code: 'free:jogging', name: 'Jogging', slot: 'piernas', style: 'jogging', color: '#23262E', color2: '#6CB4EE', lvl: 1 },
        { code: 'free:pollera', name: 'Pollera', slot: 'piernas', style: 'pollera', color: '#A83232', color2: '#F4F1EA', lvl: 1 },
        { code: 'free:botitas', name: 'Botitas rojas', slot: 'pies', style: 'altas', color: '#B83A3A', color2: '#F4F1EA', lvl: 1 },
        { code: 'free:piluso', name: 'Piluso', slot: 'cabeza', style: 'piluso', color: '#C9B78A', color2: '#5E4B36', lvl: 1 },
        { code: 'free:vincha', name: 'Vincha celeste', slot: 'cabeza', style: 'vincha', color: '#6CB4EE', color2: '#FFFFFF', lvl: 1 },
        { code: 'free:campera_jean', name: 'Campera de jean', slot: 'abrigo', style: 'jean_campera', color: '#4A6FA5', color2: '#D9A441', lvl: 5 },
        { code: 'free:puffer', name: 'Campera inflable', slot: 'abrigo', style: 'puffer', color: '#D9622B', color2: '#1C1C1C', lvl: 10, rarity: 'raro' },
        { code: 'free:aura_dorada', name: 'Aura dorada', slot: 'efecto', style: 'aura', color: '#F3C64F', color2: '#FFFFFF', lvl: 50, rarity: 'legendario' }
    ];
    const SLOTS = [['cabeza', 'Cabeza'], ['ojos', 'Ojos'], ['cuello', 'Cuello'], ['torso', 'Torso'], ['abrigo', 'Abrigo'], ['piernas', 'Piernas'], ['pies', 'Calzado'], ['conjunto', 'Traje completo'], ['accesorio', 'En la mano'], ['espalda', 'Espalda'], ['efecto', 'Efecto / aura']];
    const STYLES = {
        cabeza: ['sombrero', 'galera', 'gorra', 'boina', 'laureles', 'casco', 'gorro', 'auriculares', 'corona', 'piluso', 'vincha'], ojos: ['lentes', 'lentes_sol', 'visor', 'antifaz'],
        cuello: ['panuelo', 'bufanda', 'bandana', 'cadena'], torso: ['remera', 'camiseta', 'buzo', 'hoodie', 'fundador', 'rayas', 'matera', 'solcito', 'camisa'],
        abrigo: ['poncho', 'chaleco', 'campera', 'levita', 'bomber', 'tactico', 'jean_campera', 'puffer'], piernas: ['pantalon', 'bombacha', 'short', 'cargo', 'jean_roto', 'jogging', 'pollera'],
        pies: ['zapatillas', 'championes', 'botas', 'alpargatas', 'neon', 'altas'], conjunto: ['futbolero', 'vestido', 'ninja', 'astronauta', 'armadura'],
        accesorio: ['mate', 'bandera', 'guitarra', 'tambor', 'pelota', 'trofeo'], espalda: ['mochila', 'capa', 'alas', 'jetpack'], efecto: ['aura', 'chispas'], marco: ['marco']
    };
    const REQUIRED = { torso: 'free:remera_azul', piernas: 'free:jean', pies: 'free:zap_blancas' };
    const DEFAULT_CHAR = { skin: 's3', hair: 'corto', hairColor: 'h1', eyes: 'normal', mouth: 'sonrisa', beard: 'none', bg: 'cielo', pose: 'parado', anim: 'none', equip: Object.assign({}, REQUIRED) };

    function itemByCode(code) {
        if (!code) return null;
        return FREE.find(f => f.code === code) || state.items.find(i => i.code === code) || null;
    }
    function owns(code) {
        if (!code) return false;
        if (code.startsWith('free:')) return true;
        return !!(state.me && (state.me.inventory || []).some(i => i.code === code));
    }
    const level = () => (state.me ? state.me.level : 1);
    function normalizeChar(c) {
        const out = Object.assign({}, DEFAULT_CHAR, c || {});
        out.equip = Object.assign({}, c && c.equip ? c.equip : DEFAULT_CHAR.equip);
        return out;
    }

    // Dibujo del personaje (respaldo SVG si no hay 3D) ------------------
    const SVG_OK = new Set(['sombrero', 'galera', 'gorra', 'boina', 'laureles', 'lentes', 'lentes_sol', 'panuelo', 'bufanda', 'remera', 'camiseta', 'buzo', 'fundador',
        'poncho', 'chaleco', 'campera', 'levita', 'pantalon', 'bombacha', 'short', 'zapatillas', 'championes', 'botas', 'alpargatas', 'futbolero', 'vestido', 'mate', 'bandera', 'mochila']);
    const has3D = () => !!(window.Rod3D && Rod3D.supported && Rod3D.ready);
    // El módulo 3D (three.js + modelo GLB) se carga recién cuando hace falta
    const q3d = () => { try { return localStorage.getItem('rod3d_quality') || 'auto'; } catch (e) { return 'auto'; } };
    let loading3D = null;
    function ensure3D() {
        if (q3d() === 'off') return Promise.resolve(false);
        if (has3D()) return Promise.resolve(true);
        if (!loading3D) loading3D = import('./rod3d.js?v=3')
            .then(() => { Rod3D.setResolver(code => itemByCode(code)); return Rod3D.supported ? Rod3D.load() : null; })
            .then(() => has3D())
            .catch(e => { console.warn('3D no disponible', e); loading3D = null; return false; });
        return loading3D;
    }
    // Imagen del personaje: 3D (se completa después de pintar) o SVG
    function avatarImg(ch, override, w, h, cls) {
        if (!has3D()) return avatarSVG(ch, { w, h, animate: false, equipOverride: override });
        const data = esc(JSON.stringify({ ch: normalizeChar(ch), o: override || null, w, h }));
        return `<img data-snap="${data}" width="${w}" height="${h}" alt="Personaje" class="${cls || ''}" style="width:100%;max-width:${Math.round(w * 1.8)}px;height:auto;aspect-ratio:${w}/${h};display:block;margin:auto;background:linear-gradient(#17315A,#0A1628)">`;
    }
    function fillSnaps(root) {
        if (!has3D() || !root) return;
        const imgs = [...root.querySelectorAll('img[data-snap]')];
        let i = 0;
        (function next() {
            const t0 = performance.now();
            while (i < imgs.length && performance.now() - t0 < 24) {
                const im = imgs[i++];
                try { const d = JSON.parse(im.dataset.snap); im.src = Rod3D.snapshot(d.ch, d.o, d.w * 2, d.h * 2); im.removeAttribute('data-snap'); } catch (e) { }
            }
            if (i < imgs.length) requestAnimationFrame(next);
        })();
    }
    let uidSeq = 0;
    const ARMS = {
        parado: { L: [[68, 124], [60, 158], [58, 190]], R: [[132, 124], [140, 158], [142, 190]] },
        cintura: { L: [[68, 124], [46, 150], [68, 176]], R: [[132, 124], [154, 150], [132, 176]] },
        saludo: { L: [[68, 124], [60, 158], [58, 190]], R: [[132, 124], [156, 102], [152, 66]] },
        festejo: { L: [[68, 124], [52, 94], [48, 60]], R: [[132, 124], [148, 94], [152, 60]] }
    };
    function lerp(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
    function pts(arr) { return arr.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' '); }

    function bgSVG(id, u) {
        switch (id) {
            case 'noche': return `<defs><linearGradient id="${u}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#050B16"/><stop offset="1" stop-color="#17315A"/></linearGradient></defs>
                <rect width="200" height="300" fill="url(#${u}g)"/><circle cx="160" cy="40" r="14" fill="#F5F1D0"/><circle cx="166" cy="36" r="12" fill="#0B1730"/>
                ${[[20, 30], [50, 60], [90, 20], [130, 70], [30, 110], [175, 110], [110, 45]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.6" fill="#fff" opacity=".85"/>`).join('')}
                <rect y="272" width="200" height="28" fill="#0F2342"/>`;
            case 'campo': return `<rect width="200" height="300" fill="#BFE6FF"/><circle cx="160" cy="44" r="16" fill="#FFE27A"/>
                <path d="M0 220 Q60 190 120 215 T200 205 V300 H0Z" fill="#6BA34D"/><path d="M0 250 Q80 225 200 248 V300 H0Z" fill="#4E8A3A"/>`;
            case 'rambla': return `<rect width="200" height="300" fill="#CDEBFF"/><circle cx="40" cy="44" r="15" fill="#FFE27A"/>
                <rect y="196" width="200" height="56" fill="#2E86C1"/><path d="M0 210 Q25 205 50 210 T100 210 T150 210 T200 210" stroke="#AED6F1" stroke-width="2" fill="none"/>
                <rect y="252" width="200" height="48" fill="#E8D7A8"/>`;
            case 'estadio': return `<rect width="200" height="300" fill="#1D2C44"/><rect y="150" width="200" height="150" fill="#3F8F3F"/>
                ${[0, 1, 2, 3, 4].map(k => `<rect y="${150 + k * 30}" width="200" height="15" fill="#4A9E4A"/>`).join('')}
                <ellipse cx="100" cy="250" rx="60" ry="16" fill="none" stroke="#fff" stroke-width="2" opacity=".8"/>
                <circle cx="30" cy="30" r="9" fill="#FFF7C2"/><circle cx="170" cy="30" r="9" fill="#FFF7C2"/>`;
            case 'carnaval': return `<rect width="200" height="300" fill="#2B1240"/>
                ${Array.from({ length: 34 }, (_, k) => `<circle cx="${(k * 53) % 200}" cy="${(k * 37) % 260}" r="${2 + (k % 3)}" fill="${['#F3C64F', '#E74C3C', '#6CB4EE', '#2ECC71', '#F39C12'][k % 5]}" opacity=".85"/>`).join('')}
                <rect y="272" width="200" height="28" fill="#4A2168"/>`;
            case 'sol': return `<defs><radialGradient id="${u}g" cx=".5" cy=".38" r=".7"><stop offset="0" stop-color="#FFF1B0"/><stop offset=".5" stop-color="#F3C64F"/><stop offset="1" stop-color="#AA8722"/></radialGradient></defs>
                <rect width="200" height="300" fill="url(#${u}g)"/>
                <g transform="translate(100 110)" opacity=".45">${Array.from({ length: 16 }, (_, k) => `<path d="M0 -150 L8 -60 L-8 -60Z" fill="#FFF" transform="rotate(${k * 22.5})"/>`).join('')}</g>
                <rect y="272" width="200" height="28" fill="#AA8722" opacity=".6"/>`;
            default: return `<defs><linearGradient id="${u}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8FD0FF"/><stop offset="1" stop-color="#E2F4FF"/></linearGradient></defs>
                <rect width="200" height="300" fill="url(#${u}g)"/><circle cx="162" cy="42" r="16" fill="#FFE27A"/>
                <ellipse cx="45" cy="55" rx="22" ry="8" fill="#fff" opacity=".9"/><rect y="270" width="200" height="30" fill="#7CB36B"/>`;
        }
    }

    function hairBack(style, col) {
        if (style === 'largo') return `<path d="M68 70 Q64 132 76 142 L124 142 Q136 132 132 70 Z" fill="${col}"/>`;
        if (style === 'colita') return `<circle cx="132" cy="64" r="11" fill="${col}"/><path d="M132 66 Q150 84 140 110 Q134 92 128 72Z" fill="${col}"/>`;
        if (style === 'afro') return `<circle cx="100" cy="64" r="44" fill="${col}"/>`;
        return '';
    }
    function hairFront(style, col) {
        switch (style) {
            case 'corto': return `<path d="M70 74 Q68 42 100 42 Q132 42 130 74 Q124 58 100 57 Q78 58 70 74 Z" fill="${col}"/>`;
            case 'rapado': return `<path d="M72 68 Q74 47 100 47 Q126 47 128 68 Q114 56 100 56 Q86 56 72 68 Z" fill="${col}" opacity=".85"/>`;
            case 'rulos': return [[76, 58], [86, 48], [100, 44], [114, 48], [124, 58], [72, 70], [128, 70]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="10" fill="${col}"/>`).join('');
            case 'largo': return `<path d="M70 80 Q66 42 100 42 Q134 42 130 80 Q126 60 112 56 Q96 66 72 80 Z" fill="${col}"/>`;
            case 'colita': return `<path d="M70 72 Q70 42 100 42 Q130 42 130 72 Q122 56 100 55 Q80 56 70 72 Z" fill="${col}"/>`;
            case 'mohicano': return `<path d="M92 58 Q90 28 100 24 Q110 28 108 58 Z" fill="${col}"/>`;
            case 'afro': return `<path d="M72 70 Q76 50 100 50 Q124 50 128 70 Q118 60 100 60 Q82 60 72 70Z" fill="${col}"/>`;
            default: return '';
        }
    }
    function eyesSVG(t) {
        const ink = '#1E1E24';
        if (t === 'feliz') return `<path d="M84 82 Q89 76 94 82" stroke="${ink}" stroke-width="2.6" fill="none" stroke-linecap="round"/><path d="M106 82 Q111 76 116 82" stroke="${ink}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
        if (t === 'grandes') return `<circle cx="89" cy="80" r="6" fill="#fff"/><circle cx="111" cy="80" r="6" fill="#fff"/><circle cx="90" cy="81" r="3.4" fill="${ink}"/><circle cx="112" cy="81" r="3.4" fill="${ink}"/>`;
        if (t === 'guino') return `<circle cx="89" cy="80" r="3.6" fill="${ink}"/><path d="M106 81 Q111 77 116 81" stroke="${ink}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
        return `<circle cx="89" cy="80" r="3.6" fill="${ink}"/><circle cx="111" cy="80" r="3.6" fill="${ink}"/><circle cx="90.2" cy="78.8" r="1.1" fill="#fff"/><circle cx="112.2" cy="78.8" r="1.1" fill="#fff"/>`;
    }
    function mouthSVG(t) {
        if (t === 'seria') return `<path d="M92 98 H108" stroke="#7A3B2E" stroke-width="2.6" stroke-linecap="round"/>`;
        if (t === 'abierta') return `<path d="M90 95 Q100 108 110 95 Z" fill="#7A2E2E"/><path d="M93 97 H107" stroke="#fff" stroke-width="2"/>`;
        if (t === 'lengua') return `<path d="M90 96 Q100 104 110 96" stroke="#7A3B2E" stroke-width="2.6" fill="none" stroke-linecap="round"/><path d="M99 100 Q103 108 107 100Z" fill="#E57373"/>`;
        return `<path d="M90 95 Q100 104 110 95" stroke="#7A3B2E" stroke-width="2.8" fill="none" stroke-linecap="round"/>`;
    }

    function shoesSVG(p) {
        if (!p) return '';
        const c = p.color, c2 = p.color2;
        if (p.style === 'botas') return `<rect x="68" y="232" width="30" height="46" rx="5" fill="${c}"/><rect x="102" y="232" width="30" height="46" rx="5" fill="${c}"/>
            <rect x="68" y="232" width="30" height="7" fill="${c2}"/><rect x="102" y="232" width="30" height="7" fill="${c2}"/><rect x="64" y="270" width="36" height="9" rx="4" fill="${c}"/><rect x="100" y="270" width="36" height="9" rx="4" fill="${c}"/>`;
        if (p.style === 'alpargatas') return `<rect x="65" y="266" width="33" height="11" rx="5" fill="${c}"/><rect x="102" y="266" width="33" height="11" rx="5" fill="${c}"/>
            <rect x="65" y="274" width="33" height="4" rx="2" fill="${c2}"/><rect x="102" y="274" width="33" height="4" rx="2" fill="${c2}"/>`;
        const stripe = p.style === 'championes' ? `<path d="M70 270 L90 266" stroke="${c2}" stroke-width="3"/><path d="M106 266 L126 270" stroke="${c2}" stroke-width="3"/>` : '';
        return `<rect x="63" y="263" width="35" height="15" rx="7" fill="${c}"/><rect x="102" y="263" width="35" height="15" rx="7" fill="${c}"/>
            <rect x="63" y="274" width="35" height="4" rx="2" fill="${c2}"/><rect x="102" y="274" width="35" height="4" rx="2" fill="${c2}"/>${stripe}`;
    }
    function legsSVG(p) {
        if (!p) return '';
        const c = p.color, c2 = p.color2;
        if (p.style === 'short') return `<path d="M68 186 L132 186 L131 228 L104 228 L100 210 L96 228 L69 228 Z" fill="${c}"/><path d="M100 192 V210" stroke="${c2}" stroke-width="1.5"/>`;
        if (p.style === 'bombacha') return `<path d="M64 186 L136 186 Q144 228 132 262 L104 262 L100 214 L96 262 L68 262 Q56 228 64 186 Z" fill="${c}"/>
            <path d="M74 205 Q70 230 76 255 M126 205 Q130 230 124 255 M86 200 Q84 230 88 258 M114 200 Q116 230 112 258" stroke="${c2}" stroke-width="1.4" fill="none" opacity=".7"/>`;
        return `<path d="M68 186 L132 186 L130 268 L104 268 L100 212 L96 268 L70 268 Z" fill="${c}"/><path d="M100 190 V212" stroke="${c2}" stroke-width="1.5"/><rect x="68" y="186" width="64" height="6" fill="${c2}"/>`;
    }
    const TORSO_PATH = 'M64 128 Q66 116 82 113 L118 113 Q134 116 136 128 L133 192 L67 192 Z';
    function torsoSVG(p) {
        if (!p) return '';
        const c = p.color, c2 = p.color2;
        let extra = '';
        if (p.style === 'camiseta') extra = `<path d="M90 113 L100 128 L110 113" stroke="${c2}" stroke-width="4" fill="none"/><circle cx="118" cy="138" r="5" fill="${c2}"/><text x="100" y="172" text-anchor="middle" font-size="20" font-weight="bold" fill="${c2}" font-family="sans-serif">10</text>`;
        else if (p.style === 'buzo') extra = `<path d="M84 113 Q100 104 116 113 Q100 124 84 113Z" fill="${c2}" opacity=".5"/><rect x="80" y="160" width="40" height="18" rx="6" fill="none" stroke="${c2}" stroke-width="1.5" opacity=".7"/><text x="100" y="150" text-anchor="middle" font-size="13" font-weight="bold" fill="${c2}" font-family="Cinzel, serif">ROD</text>`;
        else if (p.style === 'fundador') extra = `<path d="M88 113 Q100 122 112 113" stroke="${c2}" stroke-width="3" fill="none"/><text x="100" y="146" text-anchor="middle" font-size="9" font-weight="bold" fill="${c2}" font-family="sans-serif" letter-spacing="1">FUNDADOR</text>
            <path d="M100 152 l3.5 7 7.6 1-5.5 5.3 1.3 7.6-6.9-3.6-6.9 3.6 1.3-7.6-5.5-5.3 7.6-1z" fill="${c2}"/><text x="100" y="186" text-anchor="middle" font-size="7" fill="${c2}" font-family="sans-serif">ROD</text>`;
        else extra = `<path d="M88 113 Q100 122 112 113" stroke="${c2}" stroke-width="3" fill="none"/>`;
        return `<path d="${TORSO_PATH}" fill="${c}"/>${extra}`;
    }
    function conjuntoSVG(p) {
        if (!p) return '';
        const c = p.color, c2 = p.color2;
        if (p.style === 'vestido') return `<path d="M64 128 Q66 116 82 113 L118 113 Q134 116 136 128 L134 186 L152 248 L48 248 L66 186 Z" fill="${c}"/>
            <path d="M48 248 L152 248 L150 238 L50 238Z" fill="${c2}"/><path d="M66 186 H134" stroke="${c2}" stroke-width="3"/>
            ${[60, 80, 100, 120, 140].map(x => `<circle cx="${x}" cy="243" r="2" fill="${c}"/>`).join('')}<path d="M88 113 Q100 124 112 113" stroke="${c2}" stroke-width="3" fill="none"/>`;
        // futbolero: camiseta + short + medias
        return `<path d="M68 186 L132 186 L131 226 L104 226 L100 210 L96 226 L69 226 Z" fill="${c2}"/>
            <rect x="74" y="236" width="22" height="30" fill="#fff"/><rect x="104" y="236" width="22" height="30" fill="#fff"/><rect x="74" y="236" width="22" height="5" fill="${c}"/><rect x="104" y="236" width="22" height="5" fill="${c}"/>
            <path d="${TORSO_PATH}" fill="${c}"/><path d="M90 113 L100 128 L110 113" stroke="#fff" stroke-width="4" fill="none"/><text x="100" y="170" text-anchor="middle" font-size="20" font-weight="bold" fill="#fff" font-family="sans-serif">10</text>`;
    }
    function abrigoSVG(p) {
        if (!p) return '';
        const c = p.color, c2 = p.color2;
        if (p.style === 'poncho') return `<path d="M56 120 Q100 104 144 120 L162 182 L38 182 Z" fill="${c}"/>
            <path d="M44 164 L156 164 L158 172 L42 172Z" fill="${c2}"/><path d="M50 146 L150 146 L152 150 L48 150Z" fill="${c2}" opacity=".8"/>
            ${Array.from({ length: 21 }, (_, k) => `<path d="M${40 + k * 6} 182 v7" stroke="${c2}" stroke-width="2"/>`).join('')}<path d="M86 112 Q100 122 114 112" stroke="${c2}" stroke-width="3" fill="none"/>`;
        if (p.style === 'chaleco') return `<path d="M66 126 Q68 116 84 114 L95 150 L93 192 L68 192 Z" fill="${c}"/><path d="M134 126 Q132 116 116 114 L105 150 L107 192 L132 192 Z" fill="${c}"/>
            ${[156, 170, 184].map(y => `<circle cx="90" cy="${y}" r="2.2" fill="${c2}"/>`).join('')}`;
        if (p.style === 'levita') return `<path d="M66 126 Q68 116 84 114 L93 152 L88 192 L84 232 L62 224 Z" fill="${c}"/><path d="M134 126 Q132 116 116 114 L107 152 L112 192 L116 232 L138 224 Z" fill="${c}"/>
            <path d="M84 114 L93 152 M116 114 L107 152" stroke="${c2}" stroke-width="3"/>${[160, 174].map(y => `<circle cx="88" cy="${y}" r="2.5" fill="${c2}"/><circle cx="112" cy="${y}" r="2.5" fill="${c2}"/>`).join('')}`;
        // campera
        return `<path d="M64 128 Q66 116 82 113 L97 113 L97 194 L66 194 Z" fill="${c}"/><path d="M136 128 Q134 116 118 113 L103 113 L103 194 L134 194 Z" fill="${c}"/>
            <path d="M84 110 L97 122 L97 113Z M116 110 L103 122 L103 113Z" fill="${c2}"/><path d="M97 116 V194 M103 116 V194" stroke="${c2}" stroke-width="1.5"/><rect x="66" y="188" width="68" height="6" fill="${c2}" opacity=".6"/>`;
    }
    function cuelloSVG(p) {
        if (!p) return '';
        if (p.style === 'bufanda') return `<rect x="82" y="106" width="36" height="12" rx="6" fill="${p.color}"/><rect x="106" y="112" width="11" height="40" rx="3" fill="${p.color}"/>
            <path d="M106 130 H117 M106 140 H117" stroke="${p.color2}" stroke-width="3"/>`;
        return `<path d="M84 110 L116 110 L100 136 Z" fill="${p.color}"/><circle cx="100" cy="114" r="5" fill="${p.color}" stroke="${p.color2}" stroke-width="1"/>`;
    }
    function ojosItemSVG(p) {
        if (!p) return '';
        if (p.style === 'lentes_sol') return `<rect x="80" y="73" width="17" height="12" rx="4" fill="${p.color}"/><rect x="103" y="73" width="17" height="12" rx="4" fill="${p.color}"/><path d="M97 77 H103" stroke="${p.color}" stroke-width="2.5"/>`;
        return `<rect x="81" y="73" width="16" height="13" rx="4" fill="${p.color2}" fill-opacity=".25" stroke="${p.color}" stroke-width="2.4"/><rect x="103" y="73" width="16" height="13" rx="4" fill="${p.color2}" fill-opacity=".25" stroke="${p.color}" stroke-width="2.4"/><path d="M97 78 H103" stroke="${p.color}" stroke-width="2.4"/>`;
    }
    function cabezaSVG(p) {
        if (!p) return '';
        const c = p.color, c2 = p.color2;
        if (p.style === 'galera') return `<rect x="78" y="14" width="44" height="40" rx="3" fill="${c}"/><rect x="78" y="42" width="44" height="7" fill="${c2}"/><ellipse cx="100" cy="54" rx="36" ry="5.5" fill="${c}"/>`;
        if (p.style === 'gorra') return `<path d="M70 62 Q71 36 100 36 Q129 36 130 62 Z" fill="${c}"/><path d="M100 58 L148 60 Q142 68 100 65 Z" fill="${c2}"/><circle cx="100" cy="38" r="3" fill="${c2}"/>`;
        if (p.style === 'boina') return `<ellipse cx="98" cy="52" rx="35" ry="12" fill="${c}"/><circle cx="98" cy="40" r="3" fill="${c}"/>`;
        if (p.style === 'laureles') return `<g fill="${c}" stroke="${c2}" stroke-width=".6">${[0, 1, 2, 3, 4].map(k => `<ellipse cx="${74 + k * 3}" cy="${76 - k * 8}" rx="7" ry="3.5" transform="rotate(${-60 + k * 12} ${74 + k * 3} ${76 - k * 8})"/><ellipse cx="${126 - k * 3}" cy="${76 - k * 8}" rx="7" ry="3.5" transform="rotate(${60 - k * 12} ${126 - k * 3} ${76 - k * 8})"/>`).join('')}</g>`;
        // sombrero gaucho
        return `<ellipse cx="100" cy="55" rx="47" ry="7.5" fill="${c}"/><path d="M76 55 L80 30 Q100 25 120 30 L124 55 Z" fill="${c}"/><rect x="78" y="46" width="44" height="5" fill="${c2}"/>`;
    }
    function accesorioFront(p, hand) {
        if (!p) return '';
        const [x, y] = hand;
        if (p.style === 'mate') return `<g transform="translate(${x + 2} ${y - 4})"><path d="M-2 -18 L4 -34" stroke="${p.color2}" stroke-width="2.4" stroke-linecap="round"/><ellipse cx="0" cy="-4" rx="10" ry="13" fill="${p.color}"/><ellipse cx="0" cy="-15" rx="7" ry="2.6" fill="#6E8B3D"/><path d="M-8 -6 Q0 -2 8 -6" stroke="#5A3517" stroke-width="1.5" fill="none"/></g>`;
        if (p.style === 'bandera') return `<g><path d="M${x} ${y + 10} L${x} ${y - 80}" stroke="#C9CED6" stroke-width="3"/><rect x="${x}" y="${y - 80}" width="44" height="28" fill="${p.color}"/><circle cx="${x + 22}" cy="${y - 66}" r="7" fill="${p.color2}"/></g>`;
        if (p.style === 'mochila') return `<path d="M80 114 V184 M120 114 V184" stroke="${p.color2}" stroke-width="5"/>`;
        return '';
    }

    // ch: personaje · opts: {w,h, equipOverride:{slot:code}, animate}
    function avatarSVG(ch, opts) {
        opts = opts || {};
        const c = normalizeChar(ch);
        const equip = Object.assign({}, c.equip, opts.equipOverride || {});
        if (opts.equipOverride && (opts.equipOverride.torso || opts.equipOverride.piernas)) delete equip.conjunto;
        const get = slot => { const it = itemByCode(equip[slot]); return it && SVG_OK.has(it.style) ? it : null; };
        const u = `rv${++uidSeq}`;
        const skin = SKINS[c.skin] || SKINS.s3;
        const hairCol = (HAIRC.find(h => h[0] === c.hairColor) || HAIRC[0])[1];
        const conj = get('conjunto');
        const torso = conj ? null : (get('torso') || itemByCode(REQUIRED.torso));
        const legs = conj ? null : (get('piernas') || itemByCode(REQUIRED.piernas));
        const feet = get('pies') || itemByCode(REQUIRED.pies);
        const abrigo = get('abrigo');
        const acc = get('accesorio');
        const pose = c.anim === 'saludar' ? 'saludo' : (ARMS[c.pose] ? c.pose : 'parado');
        const arms = ARMS[pose];
        const longSleeve = (abrigo && ['campera', 'levita'].includes(abrigo.style)) || (torso && torso.style === 'buzo');
        const sleeveCol = abrigo && ['campera', 'levita'].includes(abrigo.style) ? abrigo.color : torso ? torso.color : conj ? conj.color : '#2F5D9E';
        function arm(a) {
            const end = longSleeve ? lerp(a[1], a[2], 0.82) : lerp(a[0], a[1], 0.5);
            const sleeve = longSleeve ? [a[0], a[1], end] : [a[0], end];
            return `<polyline points="${pts(a)}" fill="none" stroke="${skin}" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>
                <polyline points="${pts(sleeve)}" fill="none" stroke="${sleeveCol}" stroke-width="17" stroke-linecap="round" stroke-linejoin="round"/>
                <circle cx="${a[2][0]}" cy="${a[2][1]}" r="7.5" fill="${skin}"/>`;
        }
        const anim = opts.animate === false ? 'none' : c.anim;
        const beard = c.beard === 'barba' ? `<path d="M72 86 Q74 114 100 116 Q126 114 128 86 Q122 106 100 108 Q78 106 72 86 Z" fill="${hairCol}"/>`
            : c.beard === 'bigote' ? `<path d="M88 94 Q100 87 112 94 Q100 97 88 94 Z" fill="${hairCol}"/>` : '';
        const w = opts.w || 200, h = opts.h || 300;
        return `<svg viewBox="0 0 200 300" width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg" class="rod-avatar rod-anim-${esc(anim)}" role="img" aria-label="Personaje">
            ${bgSVG(c.bg, u)}
            <ellipse cx="100" cy="281" rx="46" ry="6" fill="#000" opacity=".18"/>
            <g class="rod-body">
                ${acc && acc.style === 'mochila' ? `<rect x="60" y="122" width="80" height="62" rx="12" fill="${acc.color}"/>` : ''}
                ${hairBack(c.hair, hairCol)}
                <rect x="74" y="186" width="22" height="84" fill="${skin}"/><rect x="104" y="186" width="22" height="84" fill="${skin}"/>
                ${legsSVG(legs)}
                ${shoesSVG(feet)}
                <rect x="92" y="98" width="16" height="20" fill="${skin}"/>
                ${conj ? conjuntoSVG(conj) : torsoSVG(torso)}
                <g class="rod-arm-l">${arm(arms.L)}</g>
                <g class="rod-arm-r" style="transform-origin:132px 124px">${arm(arms.R)}</g>
                ${abrigoSVG(abrigo)}
                ${accesorioFront(acc, arms.R[2])}
                ${cuelloSVG(get('cuello'))}
                <circle cx="71" cy="82" r="6" fill="${skin}"/><circle cx="129" cy="82" r="6" fill="${skin}"/>
                <ellipse cx="100" cy="80" rx="29" ry="32" fill="${skin}"/>
                <circle cx="82" cy="92" r="5" fill="#E57373" opacity=".22"/><circle cx="118" cy="92" r="5" fill="#E57373" opacity=".22"/>
                ${hairFront(c.hair, hairCol)}
                <path d="M83 71 Q89 68 95 71 M105 71 Q111 68 117 71" stroke="${hairCol}" stroke-width="2.4" fill="none" stroke-linecap="round"/>
                ${eyesSVG(c.eyes)}
                ${beard}
                ${mouthSVG(c.mouth)}
                ${ojosItemSVG(get('ojos'))}
                ${cabezaSVG(get('cabeza'))}
            </g>
        </svg>`;
    }

    // =================================================================
    // 3. DATOS PROPIOS (nivel, inventario, personaje)
    // =================================================================
    async function loadItems() {
        try { state.items = await rpc('rod_items'); state.installed = true; } catch (e) { state.items = []; }
        if (window.Rod3D) Rod3D.setResolver(code => itemByCode(code));
    }
    async function loadMe() {
        const tok = window.PodUI && PodUI.token;
        state.token = tok || null;
        if (!tok) { state.me = null; loadLocalChar(); return; }
        try {
            state.me = await rpc('rod_me', { p_token: tok });
            state.char = normalizeChar(state.me.character || readLocal());
        } catch (e) {
            state.me = null; loadLocalChar();
        }
    }
    function readLocal() { try { return JSON.parse(localStorage.getItem(CHAR_LOCAL) || 'null'); } catch (e) { return null; } }
    function loadLocalChar() { state.char = normalizeChar(readLocal()); }
    function saveLocal() { try { localStorage.setItem(CHAR_LOCAL, JSON.stringify(state.char)); } catch (e) {} }

    function nextLevelInfo() {
        const xp = state.me ? state.me.xp : 0;
        const lv = level();
        const cur = (lv - 1) * 20, nxt = lv * 20;
        return { xp, lv, pct: Math.min(100, ((xp - cur) / (nxt - cur)) * 100), need: nxt - xp };
    }

    // =================================================================
    // 4. EDITOR DEL PERSONAJE PRIVADO
    // =================================================================
    function optionBtns(list, cur, key, swatch) {
        const lv = level();
        return `<div class="flex flex-wrap gap-2">${list.map(([id, label, min]) => {
            const locked = lv < min;
            const sel = cur === id;
            const sw = swatch ? `<span class="inline-block w-4 h-4 rounded-full border border-white/40 align-middle mr-1" style="background:${swatch(id)}"></span>` : '';
            return `<button type="button" data-opt="${key}" data-val="${esc(id)}" ${locked ? 'disabled' : ''} title="${locked ? `Se desbloquea en el nivel ${min}` : ''}"
                class="px-3 py-1.5 rounded-lg text-xs border ${sel ? 'bg-rod-gold text-rod-navy border-rod-gold font-bold' : locked ? 'border-white/10 text-gray-500 cursor-not-allowed' : 'border-rod-gold/30 text-gray-200 hover:border-rod-goldLight'}">${sw}${esc(label)}${locked ? ` 🔒${min}` : ''}</button>`;
        }).join('')}</div>`;
    }

    function slotChoices(slot) {
        const lv = level();
        const free = FREE.filter(f => f.slot === slot);
        const store = state.items.filter(i => i.slot === slot);
        const cur = state.char.equip[slot] || '';
        const btn = (code, label, extra, locked, cls) => `<button type="button" data-equip="${slot}" data-code="${esc(code)}" ${locked ? 'disabled' : ''}
            class="px-3 py-1.5 rounded-lg text-xs border ${cur === code ? 'bg-rod-gold text-rod-navy border-rod-gold font-bold' : locked ? 'border-white/10 text-gray-500 cursor-not-allowed' : (cls || 'border-rod-gold/30 text-gray-200 hover:border-rod-goldLight')}">${label}${extra || ''}</button>`;
        const parts = [];
        if (!REQUIRED[slot]) parts.push(btn('', 'Nada'));
        free.forEach(f => parts.push(btn(f.code, esc(f.name), lv < f.lvl ? ` 🔒${f.lvl}` : '', lv < f.lvl)));
        store.forEach(i => {
            const mine = owns(i.code);
            parts.push(mine ? btn(i.code, esc(i.name), ' ✓', false, `${rar(i).cls} text-emerald-100 hover:border-emerald-300`)
                : `<button type="button" data-goshop="${esc(i.code)}" class="px-3 py-1.5 rounded-lg text-xs border border-dashed border-rod-gold/30 text-gray-400 hover:text-rod-goldLight">${esc(i.name)} · ${i.exclusive ? 'exclusivo' : fmtPod(i.cost)}</button>`);
        });
        return `<div class="flex flex-wrap gap-2">${parts.join('')}</div>`;
    }

    function renderCharacter() {
        const root = $('rod-character-root');
        if (root) {
            const lvi = nextLevelInfo();
            const ch = state.char || normalizeChar(null);
            const tabs = [['cuerpo', 'Cuerpo y cara'], ['ropa', 'Ropa e inventario'], ['fondo', 'Fondo'], ['pose', 'Poses y animación']];
            let panel = '';
            if (state.charTab === 'cuerpo') {
                panel = `
                    <div class="space-y-1.5"><div class="text-xs font-bold uppercase text-rod-goldLight">Tono de piel</div>${optionBtns(Object.keys(SKINS).map((k, i) => [k, `Tono ${i + 1}`, 1]), ch.skin, 'skin', id => SKINS[id])}</div>
                    <div class="space-y-1.5"><div class="text-xs font-bold uppercase text-rod-goldLight">Cabello</div>${optionBtns(HAIR, ch.hair, 'hair')}</div>
                    <div class="space-y-1.5"><div class="text-xs font-bold uppercase text-rod-goldLight">Color de pelo</div>${optionBtns(HAIRC.map(([k, , m], i) => [k, ['Negro', 'Castaño', 'Cobrizo', 'Rubio', 'Canoso', 'Pelirrojo', 'Celeste', 'Dorado'][i], m]), ch.hairColor, 'hairColor', id => HAIRC.find(h => h[0] === id)[1])}</div>
                    <div class="space-y-1.5"><div class="text-xs font-bold uppercase text-rod-goldLight">Ojos</div>${optionBtns(EYES, ch.eyes, 'eyes')}</div>
                    <div class="space-y-1.5"><div class="text-xs font-bold uppercase text-rod-goldLight">Boca</div>${optionBtns(MOUTH, ch.mouth, 'mouth')}</div>
                    <div class="space-y-1.5"><div class="text-xs font-bold uppercase text-rod-goldLight">Barba</div>${optionBtns(BEARD, ch.beard, 'beard')}</div>
                    <div class="space-y-1.5"><div class="text-xs font-bold uppercase text-rod-goldLight">Altura</div>${optionBtns(HEIGHTS, ch.height || 'medio', 'height')}</div>
                    <div class="space-y-1.5"><div class="text-xs font-bold uppercase text-rod-goldLight">Contextura</div>${optionBtns(BUILDS, ch.build || 'medio', 'build')}</div>`;
            } else if (state.charTab === 'ropa') {
                panel = SLOTS.map(([slot, label]) => `<div class="space-y-1.5"><div class="text-xs font-bold uppercase text-rod-goldLight">${label}</div>${slotChoices(slot)}</div>`).join('')
                    + `<p class="text-[11px] text-gray-400">✓ = en tu inventario (comprada, Fundador o regalo). Las prendas compradas se equipan y se quitan sin volver a pagar. Las punteadas se compran en la <a href="#tienda" class="underline text-rod-goldLight">Tienda</a>.</p>`;
            } else if (state.charTab === 'fondo') {
                panel = `<div class="space-y-1.5"><div class="text-xs font-bold uppercase text-rod-goldLight">Fondo</div>${optionBtns(BGS, ch.bg, 'bg')}</div>`;
            } else {
                panel = `<div class="space-y-1.5"><div class="text-xs font-bold uppercase text-rod-goldLight">Pose</div>${optionBtns(POSES, ch.pose, 'pose')}</div>
                    <div class="space-y-1.5"><div class="text-xs font-bold uppercase text-rod-goldLight">Animación</div>${optionBtns(ANIMS, ch.anim, 'anim')}</div>`;
            }
            const gate = !state.token ? `<div class="bg-amber-500/15 border border-amber-400/40 rounded-xl p-3 text-xs text-amber-100">Podés probar el editor, pero para <strong>guardar tu personaje</strong> y usar tu inventario necesitás <a href="#billetera" class="underline font-bold">activar o vincular tu billetera</a>.</div>`
                : (!state.me && !state.installed ? `<div class="bg-amber-500/15 border border-amber-400/40 rounded-xl p-3 text-xs text-amber-100">El guardado del personaje se está instalando en el servidor. Por ahora se guarda solo en este navegador.</div>` : '');
            root.innerHTML = `
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div class="lg:col-span-5 space-y-4 lg:sticky lg:top-28">
                    <div class="card-glass rounded-2xl p-4 space-y-2">
                        <div class="relative mx-auto rounded-2xl overflow-hidden border-2 border-rod-gold/50 shadow-2xl" style="max-width:340px">${has3D() ? '<div id="rod-3d-slot"></div>' : avatarSVG(ch, { w: 340, h: 476 })}
                            ${!has3D() && q3d() !== 'off' ? '<div class="absolute inset-x-0 bottom-3 flex justify-center"><span class="px-3 py-1.5 rounded-full bg-rod-navy/90 border border-rod-gold/40 text-xs text-rod-goldLight animate-pulse">Cargando modelo 3D…</span></div>' : ''}</div>
                        ${has3D() ? `<div class="flex flex-wrap justify-center gap-1.5">${[['wave', '👋 Saludar'], ['walk', '🚶 Caminar'], ['dance', '💃 Bailar'], ['jump', '⤴ Saltar'], ['turn', '↻ Girar']].map(([a, t]) => `<button type="button" data-play="${a}" class="px-2.5 py-1.5 rounded-lg text-xs border border-rod-gold/30 text-gray-200 hover:border-rod-goldLight">${t}</button>`).join('')}</div>
                        <p class="text-center text-[11px] text-gray-400">↔ Arrastrá para girar tu personaje</p>` : ''}
                        <label class="flex items-center justify-center gap-2 text-[11px] text-gray-400">Calidad
                            <select id="rod-q3d" class="px-2 py-1 rounded-lg bg-rod-navy border border-rod-gold/30 text-xs text-white">
                                ${[['auto', 'Automática'], ['alta', 'Alta'], ['baja', 'Baja (celulares)'], ['off', 'Sin 3D']].map(([k, t]) => `<option value="${k}" ${q3d() === k ? 'selected' : ''}>${t}</option>`).join('')}
                            </select></label>
                    </div>
                    <div class="card-glass rounded-2xl p-4 space-y-2">
                        <div class="flex items-center justify-between text-sm"><span class="font-bold text-white">Nivel ${lvi.lv}</span><span class="font-mono text-xs text-gray-400">${fmt(lvi.xp)} XP · faltan ${fmt(lvi.need)} XP</span></div>
                        <div class="w-full bg-rod-slate rounded-full h-2.5 overflow-hidden"><div class="gold-gradient h-full" style="width:${lvi.pct}%"></div></div>
                        <p class="text-[11px] text-gray-400">Ganás XP con videos, comentarios y desafíos (1 POD ganado = 1 XP). Desbloqueos: nivel 5 prendas · 10 accesorios · 20 animaciones · 30 ropa especial · 50 legendarios.</p>
                    </div>
                    ${dirty() ? '<div class="text-[11px] text-amber-200 text-center">Tenés cambios sin guardar.</div>' : ''}
                    <div class="flex gap-2">
                        <button type="button" id="rod-char-save" class="flex-1 ${btnGold} py-3">Guardar personaje</button>
                        <button type="button" id="rod-char-undo" ${state.history.length ? '' : 'disabled'} class="${btnDark} px-3 py-3 text-sm" title="Deshacer el último cambio">↶</button>
                        <button type="button" id="rod-char-reset" ${dirty() ? '' : 'disabled'} class="${btnDark} px-3 py-3 text-sm">Descartar</button>
                    </div>
                    <p class="text-[11px] text-gray-400 flex gap-1.5"><span>🔒</span><span>Tu personaje es <strong>privado</strong>: solo lo ves vos con tu billetera. No aparece en el padrón ni en el panel de administración.</span></p>
                </div>
                <div class="lg:col-span-7 space-y-4">
                    ${gate}
                    <div class="flex flex-wrap gap-2">${tabs.map(([k, t]) => `<button type="button" data-ctab="${k}" class="px-4 py-2 rounded-xl text-sm border ${state.charTab === k ? 'bg-rod-gold text-rod-navy border-rod-gold font-bold' : 'border-rod-gold/30 text-gray-200 hover:border-rod-goldLight'}">${t}</button>`).join('')}</div>
                    <div class="card-glass rounded-2xl p-5 space-y-4">${panel}</div>
                </div>
            </div>`;
            const slot = $('rod-3d-slot');
            if (slot) {
                if (!state.viewerEl) {
                    state.viewerEl = document.createElement('div');
                    state.viewer = Rod3D.mount(state.viewerEl, ch, { w: 340, h: 476 });
                } else if (state.viewer) state.viewer.setChar(ch);
                slot.replaceWith(state.viewerEl);
            }
            root.querySelectorAll('[data-ctab]').forEach(b => b.addEventListener('click', () => { state.charTab = b.dataset.ctab; renderCharacter(); }));
            root.querySelectorAll('[data-opt]').forEach(b => b.addEventListener('click', () => { remember(); state.char[b.dataset.opt] = b.dataset.val; saveLocal(); renderCharacter(); }));
            root.querySelectorAll('[data-play]').forEach(b => b.addEventListener('click', () => { if (!state.viewer) return; b.dataset.play === 'turn' ? state.viewer.turn() : state.viewer.play(b.dataset.play); }));
            const qs = $('rod-q3d');
            if (qs) qs.addEventListener('change', () => {
                try { qs.value === 'auto' ? localStorage.removeItem('rod3d_quality') : localStorage.setItem('rod3d_quality', qs.value); } catch (e) { }
                if (state.viewer) state.viewer.destroy();
                state.viewerEl = null; state.viewer = null;
                renderCharacter();
                if (qs.value !== 'off') ensure3D().then(ok => ok && renderCharacter());
            });
            const ub = $('rod-char-undo');
            if (ub) ub.addEventListener('click', () => { const prev = state.history.pop(); if (prev) { state.char = normalizeChar(JSON.parse(prev)); saveLocal(); renderCharacter(); } });
            root.querySelectorAll('[data-equip]').forEach(b => b.addEventListener('click', () => equip(b.dataset.equip, b.dataset.code)));
            root.querySelectorAll('[data-goshop]').forEach(b => b.addEventListener('click', () => { state.wardrobeTab = 'vestimenta'; window.navigateTo('tienda'); }));
            $('rod-char-save').addEventListener('click', saveCharacter);
            $('rod-char-reset').addEventListener('click', () => { remember(); state.char = normalizeChar(state.me && state.me.character); saveLocal(); renderCharacter(); });
        }
        renderCharacterMini();
    }

    // Historial para deshacer antes de confirmar
    function remember() {
        state.history.push(JSON.stringify(state.char));
        if (state.history.length > 40) state.history.shift();
    }
    function dirty() {
        const saved = normalizeChar(state.me && state.me.character);
        const strip = c => JSON.stringify(Object.assign({}, c, { model: 0, version: 0 }));
        return !!state.token && strip(saved) !== strip(state.char || saved);
    }
    function equip(slot, code) {
        remember();
        state.char.equip = Object.assign({}, state.char.equip);
        if (code) state.char.equip[slot] = code; else delete state.char.equip[slot];
        if (slot === 'conjunto' && code) { /* el conjunto tapa torso y piernas */ }
        if ((slot === 'torso' || slot === 'piernas') && code) delete state.char.equip.conjunto;
        saveLocal();
        renderCharacter();
    }

    async function saveCharacter() {
        saveLocal();
        if (!state.token) { toast('Guardado en este navegador', 'Activá tu billetera para guardarlo en tu cuenta.'); return; }
        const btn = $('rod-char-save'); if (btn) { btn.disabled = true; btn.textContent = 'Guardando…'; }
        try {
            state.char.model = 'rod-bloques'; state.char.version = 2;
            await rpc('rod_save_character', { p_token: state.token, p_data: state.char });
            if (state.me) state.me.character = JSON.parse(JSON.stringify(state.char));
            state.history = [];
            toast('Personaje guardado', 'Tus cambios quedaron guardados en tu cuenta.');
            renderCharacter();
        } catch (e) {
            toast('No se pudo guardar', errMsg(e), 'error');
        }
        if (btn) { btn.disabled = false; btn.textContent = 'Guardar personaje'; }
    }

    function renderCharacterMini() {
        const box = $('rod-character-mini');
        if (!box) return;
        const lvi = nextLevelInfo();
        box.innerHTML = `
            <div class="flex items-center gap-4">
                <div class="rounded-xl overflow-hidden border border-rod-gold/40 shrink-0">${avatarImg(state.char, null, 96, 144)}</div>
                <div class="space-y-2 min-w-0">
                    <h3 class="font-bold text-lg text-white">Mi personaje</h3>
                    <p class="text-xs text-gray-400">Creá tu oriental digital: cabello, cara, ropa gaucha, celeste o urbana, fondos y animaciones. Solo lo ves vos.</p>
                    <div class="text-xs text-rod-goldLight font-mono">Nivel ${lvi.lv} · ${fmt(lvi.xp)} XP</div>
                    <button type="button" onclick="navigateTo('personaje')" class="${btnGold} px-4 py-2 text-sm">Editar personaje</button>
                </div>
            </div>`;
        fillSnaps(box);
    }

    // =================================================================
    // 5. TIENDA DE VESTIMENTA
    // =================================================================
    function renderWardrobe() {
        const root = $('rod-wardrobe-root');
        if (!root) return;
        const podRoot = $('pod-store-root');
        const tabsHTML = `<div class="flex flex-wrap gap-2">
            ${[['vestimenta', '👕 Vestimenta y marcos'], ['premios', '🏅 Premios e insignias']].map(([k, t]) => `<button type="button" data-wtab="${k}" class="px-4 py-2.5 rounded-xl text-sm border ${state.wardrobeTab === k ? 'bg-rod-gold text-rod-navy border-rod-gold font-bold' : 'border-rod-gold/30 text-gray-200 hover:border-rod-goldLight'}">${t}</button>`).join('')}
        </div>`;
        if (podRoot) podRoot.classList.toggle('hidden', state.wardrobeTab !== 'premios');
        if (state.wardrobeTab !== 'vestimenta') {
            root.innerHTML = tabsHTML;
            bindWardrobe(root);
            return;
        }
        if (!state.items.length) {
            root.innerHTML = tabsHTML + `<div class="card-glass rounded-2xl p-8 text-center space-y-2 border-dashed border-rod-gold/40">
                <div class="text-rod-goldLight font-mono text-xs uppercase tracking-widest">ROD 2.0</div>
                <h3 class="text-lg font-bold text-white">${state.installed ? 'Cargando la tienda de vestimenta…' : 'Tienda de vestimenta en instalación'}</h3>
                <p class="text-sm text-gray-400 max-w-xl mx-auto">Colecciones Gaucha, Celeste, Tradicional, Urbana ROD, Carnaval y más. Volvé en unos minutos.</p></div>`;
            bindWardrobe(root);
            return;
        }
        const cols = ['Todas', ...Array.from(new Set(state.items.map(i => i.collection)))];
        const bal = window.PodUI && PodUI.me ? PodUI.me.balance : null;
        const list = state.items.filter(i => state.wardrobeCol === 'Todas' || i.collection === state.wardrobeCol);
        const groups = {};
        list.forEach(i => { (groups[i.collection] = groups[i.collection] || []).push(i); });
        root.innerHTML = tabsHTML + `
            <div class="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div class="flex flex-wrap gap-1.5">${cols.map(c => `<button type="button" data-wcol="${esc(c)}" class="px-3 py-1.5 rounded-lg text-xs border ${state.wardrobeCol === c ? 'bg-rod-gold/90 text-rod-navy border-rod-gold font-bold' : 'border-rod-gold/25 text-gray-300 hover:border-rod-goldLight'}">${esc(c)}</button>`).join('')}</div>
                <div class="text-sm">${bal !== null ? `Tu saldo: <span class="font-mono font-bold text-rod-goldLight">${fmtPod(bal)}</span>` : '<a href="#billetera" class="underline text-rod-goldLight">Activá tu billetera</a> para comprar'}</div>
            </div>
            ${state.me && state.me.founder ? `<div class="rounded-xl p-3 border border-rod-goldLight/60 bg-rod-gold/10 text-sm text-rod-goldLight">🎖️ Sos uno de los primeros 100: tu <strong>Camiseta Fundador ROD</strong> y el <strong>Marco Fundador</strong> ya están en tu inventario, gratis y para siempre.</div>` : ''}
            ${Object.entries(groups).map(([col, items]) => `
                <div class="space-y-3">
                    <h3 class="font-serif text-xl font-bold text-white flex items-center gap-2"><span class="w-1.5 h-5 bg-rod-gold rounded-full"></span>Colección ${esc(col)}</h3>
                    <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                        ${items.map(i => {
                            const mine = owns(i.code);
                            const isFrame = i.slot === 'marco';
                            const label = mine ? 'Ya es tuya · Equipar' : i.exclusive ? 'Exclusivo Fundador' : bal === null ? 'Ver' : bal < i.cost ? `Faltan ${fmt(i.cost - bal)}` : 'Comprar';
                            const R = rar(i);
                            return `<div class="card-glass rounded-2xl p-3 flex flex-col gap-2 border-2 ${R.cls} ${R.glow} transition hover:-translate-y-0.5">
                                <button type="button" data-preview="${esc(i.code)}" class="relative rounded-xl overflow-hidden flex justify-center bg-rod-navy" title="Previsualizar">
                                    ${isFrame ? frameDemo(i, 'redondo', 140) : avatarImg(state.char, { [i.slot]: i.code }, 130, 182)}
                                    <span class="absolute top-1.5 left-1.5 text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded ${R.chip}">${R.name}</span>
                                    ${mine ? '<span class="absolute top-1.5 right-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-600 text-white">✓ TUYA</span>' : ''}
                                </button>
                                <div class="font-bold text-sm text-white leading-tight">${esc(i.name)}</div>
                                <div class="flex items-center justify-between text-xs"><span class="text-gray-400">${esc((SLOTS.find(s => s[0] === i.slot) || ['', 'Marco de perfil'])[1])}</span><span class="font-mono font-bold text-rod-goldLight">${i.exclusive ? '🎖️' : fmtPod(i.cost)}</span></div>
                                <button type="button" data-buy="${esc(i.code)}" class="w-full py-2 rounded-lg text-xs font-bold ${mine ? 'bg-emerald-600/80 text-white' : i.exclusive ? 'bg-rod-navy text-gray-500 border border-rod-gold/15' : 'gold-gradient text-rod-navy'}">${label}</button>
                            </div>`;
                        }).join('')}
                    </div>
                </div>`).join('')}
            <div class="card-glass rounded-2xl p-4 text-xs text-gray-300 space-y-1">
                <p>• Rarezas: <span class="text-slate-200 font-bold">Común</span> · <span class="text-sky-300 font-bold">Raro</span> · <span class="text-fuchsia-300 font-bold">Épico</span> · <span class="text-amber-300 font-bold">Legendario</span>. Tocá una prenda para verla en 3D sobre tu personaje.</p>
                <p>• La prenda comprada queda <strong>para siempre</strong> en tu inventario: la equipás o la quitás desde <a href="#personaje" class="underline text-rod-goldLight">Mi personaje</a> sin volver a pagar.</p>
                <p>• Cada compra descuenta los POD en el servidor y queda en el historial de tu billetera. Los precios son orientativos y pueden ajustarse.</p>
                <p>• Los marcos se usan en tu perfil público (redondeado o circular).</p>
            </div>`;
        bindWardrobe(root);
    }
    function bindWardrobe(root) {
        fillSnaps(root);
        root.querySelectorAll('[data-wtab]').forEach(b => b.addEventListener('click', () => { state.wardrobeTab = b.dataset.wtab; renderWardrobe(); }));
        root.querySelectorAll('[data-wcol]').forEach(b => b.addEventListener('click', () => { state.wardrobeCol = b.dataset.wcol; renderWardrobe(); }));
        root.querySelectorAll('[data-preview]').forEach(b => b.addEventListener('click', () => previewItem(b.dataset.preview)));
        root.querySelectorAll('[data-buy]').forEach(b => b.addEventListener('click', () => previewItem(b.dataset.buy)));
    }

    function frameDemo(item, shape, size) {
        const s = size || 120;
        const alias = state.me && window.PodUI && PodUI.me ? PodUI.me.alias : 'ROD';
        return `<div class="p-3"><div class="${shape === 'circular' ? 'rounded-full' : 'rounded-3xl'} flex items-center justify-center font-serif font-bold text-rod-goldLight" style="width:${s - 24}px;height:${s - 24}px;background:#0A1628;border:6px solid ${item.color};box-shadow:0 0 0 3px ${item.color2}, 0 0 18px ${item.color}66">
            <span style="font-size:${Math.round(s / 4)}px">${esc(initials(alias))}</span></div></div>`;
    }
    const initials = a => String(a || 'R').replace(/_/g, ' ').trim().slice(0, 2).toUpperCase();

    function previewItem(code) {
        const i = state.items.find(x => x.code === code);
        if (!i) return;
        const mine = owns(code);
        const bal = window.PodUI && PodUI.me ? PodUI.me.balance : null;
        const isFrame = i.slot === 'marco';
        openModal(`
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-5 items-center">
                <div class="flex flex-col items-center gap-1"><div class="rounded-2xl overflow-hidden border-2 ${rar(i).cls}" style="width:260px">${isFrame ? frameDemo(i, 'circular', 220) : has3D() ? '<div id="rod-prev-3d"></div>' : avatarSVG(state.char, { w: 220, h: 330, equipOverride: { [i.slot]: i.code } })}</div>${!isFrame && has3D() ? '<span class="text-[11px] text-gray-400">↔ Arrastrá para girar</span>' : ''}</div>
                <div class="space-y-3">
                    <div class="flex items-center gap-2"><span class="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${rar(i).chip}">${rar(i).name}</span><span class="text-xs uppercase tracking-wider text-rod-goldLight font-bold">Colección ${esc(i.collection)}</span></div>
                    <h3 class="font-serif text-2xl font-bold text-white">${esc(i.name)}</h3>
                    <p class="text-sm text-gray-300">${isFrame ? 'Marco para tu perfil público.' : 'Así se ve en tu personaje.'} ${i.exclusive ? 'Prenda exclusiva: no se compra ni se transfiere.' : ''}</p>
                    ${mine ? `<div class="text-emerald-300 font-bold text-sm">✓ Ya está en tu inventario</div>
                        <button type="button" id="rod-equip-now" class="w-full ${btnGold} py-3">${isFrame ? 'Usar en mi perfil' : 'Equipar en mi personaje'}</button>`
                    : i.exclusive ? `<div class="text-sm text-gray-400">Exclusivo para los primeros 100 ciudadanos.</div>`
                    : !state.token ? `<a href="#billetera" data-close class="block text-center w-full ${btnGold} py-3">Activá tu billetera para comprar</a>`
                    : `<div class="bg-rod-navy/70 rounded-xl p-4 border border-rod-gold/30 text-sm space-y-1">
                            <div class="flex justify-between"><span class="text-gray-400">Tu saldo</span><span class="font-mono text-white">${fmtPod(bal)}</span></div>
                            <div class="flex justify-between"><span class="text-gray-400">Precio</span><span class="font-mono text-red-300">−${fmtPod(i.cost)}</span></div>
                            <div class="flex justify-between border-t border-rod-gold/20 pt-1"><span class="font-bold text-gray-300">Saldo final</span><span class="font-mono font-bold ${bal - i.cost < 0 ? 'text-red-300' : 'text-rod-goldLight'}">${fmtPod(bal - i.cost)}</span></div>
                        </div>
                        <button type="button" id="rod-buy-go" ${bal < i.cost ? 'disabled' : ''} class="w-full ${btnGold} py-3">${bal < i.cost ? 'POD insuficientes' : 'Confirmar compra'}</button>`}
                    <button type="button" data-close class="w-full ${btnDark} py-2.5 text-sm">Cerrar</button>
                </div>
            </div>`);
        const pv = $('rod-prev-3d');
        if (pv) Rod3D.mount(pv, state.char, { w: 260, h: 364, override: { [i.slot]: i.code } });
        const eq = $('rod-equip-now');
        if (eq) eq.addEventListener('click', () => {
            closeModal();
            if (isFrame) openProfile(state.me ? state.me.num : null, code);
            else { equip(i.slot, i.code); saveCharacter(); window.navigateTo('personaje'); }
        });
        const go = $('rod-buy-go');
        if (go) go.addEventListener('click', async () => {
            go.disabled = true; go.textContent = 'Comprando…';
            try {
                const res = await rpc('rod_buy_item', { p_token: state.token, p_code: i.code });
                toast('¡Compra realizada!', `${i.name} ya está en tu inventario. Saldo: ${fmtPod(res.balance)}.`);
                await loadMe();
                if (window.PodUI) await PodUI.refreshAll();
                previewItem(code);
            } catch (e) {
                toast('No se pudo comprar', errMsg(e), 'error');
                go.disabled = false; go.textContent = 'Confirmar compra';
            }
        });
    }

    // =================================================================
    // 6. PERFIL PÚBLICO
    // =================================================================
    async function openProfile(num, preselectFrame) {
        if (!num) { toast('Sin billetera', 'Vinculá tu billetera para editar tu perfil.', 'error'); return; }
        const c = state.citizens.find(x => x.num === num);
        openModal(`<div class="text-center text-gray-300 py-10">Cargando perfil…</div>`);
        let p = null;
        try { p = await rpc('rod_profile', { p_num: num }); }
        catch (e) {
            if (!c) { closeModal(); toast('Perfil', errMsg(e), 'error'); return; }
            const rank = state.citizens.indexOf(c) + 1;
            p = { num, rank, alias: c.alias, dept: c.dept, party: c.party, created_at: c.created_at, level: 1, xp: 0, founder: rank <= 100, frame_shape: 'redondo', badges: [], achievements: rank <= 100 ? ['Fundador'] : [] };
        }
        const mine = window.PodUI && PodUI.me && PodUI.me.num === num;
        const shape = p.frame_shape || 'redondo';
        const frame = p.frame || (p.founder ? null : null);
        const fc = frame ? frame.color : '#D4AF37', fc2 = frame ? frame.color2 : '#0F2342';
        const myFrames = mine ? state.items.filter(i => i.slot === 'marco' && owns(i.code)) : [];
        const curFrame = preselectFrame || (frame ? frame.code : '');
        const admin = isAdmin();
        openModal(`
            <div class="space-y-5">
                <div class="flex flex-col sm:flex-row items-center gap-5">
                    <div class="${shape === 'circular' ? 'rounded-full' : 'rounded-3xl'} w-32 h-32 shrink-0 flex items-center justify-center font-serif font-extrabold text-4xl text-rod-goldLight"
                         style="background:radial-gradient(circle at 30% 25%, #1B3B6F, #0A1628);border:6px solid ${fc};box-shadow:0 0 0 3px ${fc2}, 0 0 24px ${fc}55">${esc(initials(p.alias))}</div>
                    <div class="text-center sm:text-left space-y-1 min-w-0">
                        <div class="font-mono text-rod-goldLight font-bold">${rodId(p.rank || num)}</div>
                        <h3 class="font-mono text-2xl font-extrabold text-white break-all">${esc(p.alias)}</h3>
                        <div class="text-sm text-gray-300">${esc(p.dept)} Digital · ${esc(p.party || 'Independiente')}</div>
                        <div class="flex flex-wrap justify-center sm:justify-start gap-1.5 pt-1">
                            ${p.founder ? '<span class="text-[11px] px-2 py-0.5 rounded-full bg-rod-gold/20 text-rod-goldLight border border-rod-gold/50 font-bold">🎖️ FUNDADOR</span>' : ''}
                            <span class="text-[11px] px-2 py-0.5 rounded-full bg-white/10 text-gray-200">Nivel ${p.level}</span>
                            ${p.created_at ? `<span class="text-[11px] px-2 py-0.5 rounded-full bg-white/10 text-gray-200">Desde ${fmtDate(p.created_at)}</span>` : ''}
                            ${p.balance !== null && p.balance !== undefined ? `<span class="text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-200">${fmtPod(p.balance)}</span>` : ''}
                        </div>
                    </div>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div class="bg-rod-navy/70 rounded-xl p-4 border border-rod-gold/20"><div class="text-xs uppercase font-bold text-rod-goldLight mb-2">Insignias</div>
                        ${p.badges && p.badges.length ? `<div class="flex flex-wrap gap-2">${p.badges.map(b => `<span title="${esc(b.name)}" class="text-2xl">${esc(b.icon)}</span>`).join('')}</div>` : '<div class="text-xs text-gray-400">Sin insignias todavía.</div>'}</div>
                    <div class="bg-rod-navy/70 rounded-xl p-4 border border-rod-gold/20"><div class="text-xs uppercase font-bold text-rod-goldLight mb-2">Logros</div>
                        ${p.achievements && p.achievements.length ? `<div class="flex flex-wrap gap-1.5">${p.achievements.map(a => `<span class="text-[11px] px-2 py-1 rounded-lg bg-rod-gold/15 text-rod-goldLight">🏆 ${esc(a)}</span>`).join('')}</div>` : '<div class="text-xs text-gray-400">Sin logros todavía.</div>'}</div>
                </div>
                ${mine ? `
                <form id="rod-profile-form" class="bg-rod-navy/60 rounded-xl p-4 border border-rod-gold/30 space-y-3">
                    <div class="text-xs uppercase font-bold text-rod-goldLight">Personalizar mi perfil</div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label class="text-xs text-gray-300">Forma del marco
                            <select name="shape" class="${inputCls}"><option value="redondo" ${shape === 'redondo' ? 'selected' : ''}>Redondeado</option><option value="circular" ${shape === 'circular' ? 'selected' : ''}>Circular</option></select></label>
                        <label class="text-xs text-gray-300">Marco
                            <select name="frame" class="${inputCls}"><option value="">Dorado clásico</option>${myFrames.map(f => `<option value="${esc(f.code)}" ${curFrame === f.code ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select></label>
                    </div>
                    <label class="flex items-center gap-2 text-sm text-gray-200"><input type="checkbox" name="show" ${p.balance !== null && p.balance !== undefined ? 'checked' : ''} class="accent-rod-gold"> Mostrar mi saldo POD en el perfil público</label>
                    <p class="text-[11px] text-gray-400">Tu clave, tu personaje y tus datos privados nunca se muestran en el perfil público. Más marcos en la <a href="#tienda" data-close class="underline text-rod-goldLight">Tienda</a>.</p>
                    <button class="w-full ${btnGold} py-2.5">Guardar perfil</button>
                </form>` : ''}
                ${admin ? adminCitizenTools(num, p.alias) : ''}
            </div>`);
        const f = $('rod-profile-form');
        if (f) f.addEventListener('submit', async e => {
            e.preventDefault();
            try {
                await rpc('rod_save_profile', { p_token: state.token, p_shape: f.shape.value, p_frame: f.frame.value || null, p_show_balance: f.show.checked });
                toast('Perfil actualizado', 'Tus cambios ya son visibles.');
                openProfile(num);
            } catch (err) { toast('No se pudo guardar', errMsg(err), 'error'); }
        });
        bindAdminCitizenTools(num, p.alias);
    }

    // =================================================================
    // 7. PARTIDOS POLÍTICOS (apertura a los 250)
    // =================================================================
    async function loadParties() {
        try { state.parties = await rpc('rod_parties', { p_token: state.token }); } catch (e) { state.parties = null; }
    }
    const STATUS = {
        reuniendo: ['Reuniendo apoyos', 'bg-sky-500/15 text-sky-200 border-sky-400/40'],
        pendiente: ['En revisión', 'bg-amber-500/15 text-amber-200 border-amber-400/40'],
        correccion: ['Correcciones pedidas', 'bg-orange-500/15 text-orange-200 border-orange-400/40'],
        aprobado: ['Aprobado', 'bg-emerald-500/15 text-emerald-200 border-emerald-400/40'],
        rechazado: ['Rechazado', 'bg-red-500/15 text-red-200 border-red-400/40']
    };
    function requirementsHTML() {
        return `<div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            <div class="bg-rod-navy/60 rounded-xl p-4 border border-rod-gold/20 space-y-1.5">
                <div class="text-xs uppercase font-bold text-rod-goldLight">Requisitos</div>
                <p class="text-gray-300">• Mínimo <strong>3 ciudadanos fundadores</strong> con billetera activa.</p>
                <p class="text-gray-300">• Mínimo <strong>10 adherentes</strong> que apoyen la solicitud.</p>
                <p class="text-gray-300">• Nombre, sigla, logo y color identificativo.</p>
                <p class="text-gray-300">• Ideología o enfoque, descripción y programa con propuestas.</p>
                <p class="text-gray-300">• Autoridades iniciales y aceptación de las reglas de ROD.</p>
            </div>
            <div class="bg-rod-navy/60 rounded-xl p-4 border border-rod-gold/20 space-y-1.5">
                <div class="text-xs uppercase font-bold text-rod-goldLight">Proceso</div>
                <p class="text-gray-300">Solicitud → apoyos → revisión administrativa → aprobación, corrección o rechazo con motivo → directorio de partidos.</p>
                <p class="text-xs text-gray-400">Llegar a ${PARTY_THRESHOLD} habilita las solicitudes; ningún partido se aprueba automáticamente. No se permiten amenazas, violencia, discriminación, acoso, suplantación ni campañas de hostigamiento.</p>
            </div>
        </div>`;
    }
    function renderPartiesLockOnly() {
        // Antes de tener datos del servidor, mostrar al menos el bloqueo/progreso
        if (!state.parties) renderParties();
    }
    function renderParties() {
        const root = $('rod-parties-root');
        if (!root) return;
        const n = state.parties ? Math.max(state.parties.citizens, state.citizens.length) : state.citizens.length;
        const open = n >= PARTY_THRESHOLD;
        const pct = Math.min(100, n / PARTY_THRESHOLD * 100);
        const list = state.parties ? state.parties.parties : [];
        const approved = list.filter(p => p.status === 'aprobado');
        const inProgress = list.filter(p => p.status !== 'aprobado');
        const admin = isAdmin();
        const myParty = (window.PodUI && PodUI.me && state.citizens.find(c => c.num === PodUI.me.num)) || null;

        const lock = `
            <div class="card-glass rounded-2xl p-6 sm:p-8 space-y-4 ${open ? 'border-emerald-400/50' : 'border-dashed border-rod-gold/40'}">
                <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div class="space-y-1">
                        <div class="font-mono text-xs uppercase tracking-widest ${open ? 'text-emerald-300' : 'text-rod-goldLight'}">${open ? 'Registro de partidos abierto' : 'Registro de partidos cerrado'}</div>
                        <h3 class="text-xl font-bold text-white">${open ? 'Ya podés presentar la solicitud de tu partido' : `Los partidos se habilitan al alcanzar ${PARTY_THRESHOLD} ciudadanos confirmados`}</h3>
                        <p class="text-sm text-gray-400">${open ? 'Reuní 3 fundadores y 10 adherentes; después la administración revisa la solicitud.' : `Faltan <strong class="text-white">${fmt(PARTY_THRESHOLD - n)}</strong> ciudadanos. ¡Invitá a tus amigos a registrarse!`}</p>
                    </div>
                    ${open ? `<button type="button" id="rod-party-new" class="${btnGold} px-5 py-3 shrink-0">Presentar solicitud</button>` : `<div class="text-center bg-rod-navy px-6 py-3 rounded-xl border border-rod-gold/40 shrink-0"><div class="text-3xl font-mono font-extrabold text-rod-goldLight">${fmt(n)}<span class="text-base text-gray-400"> / ${PARTY_THRESHOLD}</span></div><div class="text-[11px] text-gray-400">ciudadanos</div></div>`}
                </div>
                <div class="w-full bg-rod-slate rounded-full h-3 overflow-hidden border border-rod-gold/20"><div class="${open ? 'bg-emerald-500' : 'gold-gradient'} h-full rounded-full transition-all duration-700" style="width:${pct}%"></div></div>
                ${requirementsHTML()}
            </div>`;

        const card = p => {
            const st = STATUS[p.status] || STATUS.reuniendo;
            const founders = p.founders || [];
            const supportable = ['reuniendo', 'pendiente', 'correccion'].includes(p.status);
            return `<div class="card-glass rounded-2xl p-5 space-y-3" style="border-left:6px solid ${esc(p.color)}">
                <div class="flex items-start justify-between gap-3">
                    <div class="flex items-center gap-3 min-w-0">
                        <div class="w-12 h-12 rounded-xl flex items-center justify-center text-2xl shrink-0" style="background:${esc(p.color)}33;border:2px solid ${esc(p.color)}">${esc(p.logo)}</div>
                        <div class="min-w-0"><div class="font-bold text-white text-lg leading-tight">${esc(p.name)}</div><div class="text-xs font-mono text-gray-300">${esc(p.acronym)} · ${esc(p.ideology)}</div></div>
                    </div>
                    <span class="text-[11px] px-2 py-1 rounded-lg border whitespace-nowrap ${st[1]}">${st[0]}</span>
                </div>
                ${p.president || p.vice || p.coalition ? `<div class="flex flex-wrap gap-2 text-xs">
                    ${p.president ? `<span class="bg-rod-gold/15 border border-rod-gold/40 text-rod-goldLight rounded-full px-2.5 py-1">👑 Presidente: <strong class="font-mono">${esc(p.president)}</strong></span>` : ''}
                    ${p.vice ? `<span class="bg-white/10 border border-white/20 text-gray-200 rounded-full px-2.5 py-1">🎖️ Vice: <strong class="font-mono">${esc(p.vice)}</strong></span>` : ''}
                    ${p.coalition ? `<span class="rounded-full px-2.5 py-1 border" style="border-color:${esc(p.coalition.color)};background:${esc(p.coalition.color)}22">🤝 ${esc(p.coalition.name)}</span>` : ''}</div>` : ''}
                <p class="text-sm text-gray-300">${esc(p.description)}</p>
                <details class="text-sm text-gray-300"><summary class="cursor-pointer text-rod-goldLight text-xs font-bold">Programa y autoridades</summary>
                    <div class="mt-2 whitespace-pre-line bg-black/20 rounded-lg p-3 text-xs">${esc(p.program)}</div>
                    <div class="mt-2 text-xs"><strong>Autoridades:</strong> ${esc(p.authorities)}</div></details>
                ${p.status === 'aprobado' ? `<div class="text-xs text-gray-400">${fmt(p.members)} afiliados</div>` : `
                <div class="grid grid-cols-2 gap-2 text-xs">
                    <div class="bg-rod-navy/60 rounded-lg p-2"><div class="text-gray-400">Fundadores</div><div class="font-mono font-bold ${founders.length >= 3 ? 'text-emerald-300' : 'text-white'}">${founders.length} / 3</div><div class="text-[10px] text-gray-400 truncate">${founders.map(esc).join(', ')}</div></div>
                    <div class="bg-rod-navy/60 rounded-lg p-2"><div class="text-gray-400">Adherentes</div><div class="font-mono font-bold ${p.adherents >= 10 ? 'text-emerald-300' : 'text-white'}">${p.adherents} / 10</div></div>
                </div>`}
                ${p.mine && p.reason ? `<div class="text-xs bg-orange-500/10 border border-orange-400/30 rounded-lg p-2 text-orange-100"><strong>Administración:</strong> ${esc(p.reason)}</div>` : ''}
                <div class="flex flex-wrap gap-2">
                    ${supportable && !p.my_role && state.token ? `<button type="button" data-psup="${p.id}" data-role="fundador" class="text-xs px-3 py-1.5 rounded-lg ${btnDark}">Sumarme como fundador</button><button type="button" data-psup="${p.id}" data-role="adherente" class="text-xs px-3 py-1.5 rounded-lg ${btnGold}">Adherir</button>` : ''}
                    ${supportable && p.my_role && !p.mine ? `<span class="text-xs text-emerald-300 self-center">✓ Apoyás como ${esc(p.my_role)}</span><button type="button" data-punsup="${p.id}" class="text-xs px-3 py-1.5 rounded-lg border border-red-400/30 text-red-200">Retirar apoyo</button>` : ''}
                    ${p.mine && ['reuniendo', 'correccion'].includes(p.status) ? `<button type="button" data-pedit="${p.id}" class="text-xs px-3 py-1.5 rounded-lg ${btnDark}">${p.status === 'correccion' ? 'Corregir y reenviar' : 'Editar solicitud'}</button>` : ''}
                    ${p.status === 'aprobado' && state.token ? (myParty && myParty.party === p.name ? `<span class="text-xs text-emerald-300 self-center">✓ Estás afiliado</span><button type="button" data-paff="" class="text-xs px-3 py-1.5 rounded-lg border border-rod-gold/30 text-gray-200">Desafiliarme</button>` : `<button type="button" data-paff="${p.id}" class="text-xs px-3 py-1.5 rounded-lg ${btnGold}">Afiliarme</button>`) : ''}
                    ${admin ? `<span class="w-full"></span><button type="button" data-padmedit="${p.id}" class="text-xs px-3 py-1.5 rounded-lg bg-emerald-700/80 text-white">🔐 Editar · presidente y vice</button>${['aprobado', 'correccion', 'rechazado'].filter(d => d !== p.status).map(d => `<button type="button" data-preview-admin="${p.id}" data-decision="${d}" class="text-xs px-3 py-1.5 rounded-lg ${d === 'aprobado' ? 'bg-emerald-600/80 text-white' : d === 'rechazado' ? 'bg-red-700/70 text-white' : 'bg-orange-600/70 text-white'}">🔐 ${d === 'aprobado' ? 'Aprobar' : d === 'rechazado' ? 'Rechazar' : 'Pedir corrección'}</button>`).join('')}` : ''}
                </div>
            </div>`;
        };

        root.innerHTML = `
            ${lock}
            ${adminPartyBoxHTML()}
            ${presidentPanelHTML(approved)}
            ${approved.length ? `<div class="space-y-3"><h3 class="font-serif text-xl font-bold text-white">Directorio de partidos</h3><div class="grid grid-cols-1 md:grid-cols-2 gap-4">${approved.map(card).join('')}</div></div>` : ''}
            ${inProgress.length ? `<div class="space-y-3"><h3 class="font-serif text-xl font-bold text-white">Solicitudes en curso</h3><div class="grid grid-cols-1 md:grid-cols-2 gap-4">${inProgress.map(card).join('')}</div></div>` : ''}
            ${open && !list.length ? '<p class="text-sm text-gray-400 text-center">Todavía no se presentaron solicitudes. ¡Podés ser el primero!</p>' : ''}`;

        const nb = $('rod-party-new');
        if (nb) nb.addEventListener('click', () => partyForm(null));
        root.querySelectorAll('[data-psup]').forEach(b => b.addEventListener('click', () => partyAction('rod_party_support', { p_party: Number(b.dataset.psup), p_role: b.dataset.role }, '¡Gracias por tu apoyo!')));
        root.querySelectorAll('[data-punsup]').forEach(b => b.addEventListener('click', () => partyAction('rod_party_unsupport', { p_party: Number(b.dataset.punsup) }, 'Apoyo retirado.')));
        root.querySelectorAll('[data-pedit]').forEach(b => b.addEventListener('click', () => partyForm(list.find(p => p.id === Number(b.dataset.pedit)))));
        root.querySelectorAll('[data-paff]').forEach(b => b.addEventListener('click', () => partyAction('rod_party_affiliate', { p_party: b.dataset.paff ? Number(b.dataset.paff) : null }, b.dataset.paff ? 'Afiliación registrada.' : 'Ahora sos independiente.', true)));
        root.querySelectorAll('[data-preview-admin]').forEach(b => b.addEventListener('click', () => adminPartyDecision(Number(b.dataset.previewAdmin), b.dataset.decision)));
        bindPresidentPanel(root);
        bindAdminPartyBox(root);
        root.querySelectorAll('[data-padmedit]').forEach(b => b.addEventListener('click', () => adminPartyForm(list.find(p => p.id === Number(b.dataset.padmedit)))));
    }

    // Caja de administración dentro de Parlamento: partidos y coaliciones a mano
    function adminPartyBoxHTML() {
        if (!isAdmin()) return '';
        const coals = state.gov ? state.gov.coalitions : [];
        return `<div class="card-glass rounded-2xl p-5 space-y-3 border-2 border-emerald-400/50">
            <div class="flex flex-wrap items-center justify-between gap-2">
                <div><div class="text-xs uppercase tracking-widest text-emerald-300 font-bold">🔐 Administración de partidos</div>
                <p class="text-xs text-gray-400">En cada partido tenés «Editar · presidente y vice». Acá creás partidos y coaliciones.</p></div>
                <div class="flex flex-wrap gap-2"><button type="button" id="rod-adm-box-party" class="text-xs px-3 py-2 rounded-lg ${btnGold}">+ Nuevo partido</button><button type="button" id="rod-adm-box-coal" class="text-xs px-3 py-2 rounded-lg ${btnDark}">+ Nueva coalición</button></div>
            </div>
            ${coals.length ? `<div class="flex flex-wrap gap-2">${coals.map(c => `<button type="button" data-admcoal="${c.id}" class="text-xs rounded-lg px-3 py-1.5 border text-white" style="border-color:${esc(c.color)};background:${esc(c.color)}22">🤝 ${esc(c.name)} · ${c.members.map(m => esc(m.acronym)).join(' + ')} · editar</button>`).join('')}</div>` : '<p class="text-xs text-gray-400">No hay coaliciones todavía.</p>'}
        </div>`;
    }
    function bindAdminPartyBox(root) {
        const a = $('rod-adm-box-party'); if (a) a.addEventListener('click', () => adminPartyForm(null));
        const c = $('rod-adm-box-coal'); if (c) c.addEventListener('click', () => adminCoalitionForm(null));
        root.querySelectorAll('[data-admcoal]').forEach(b => b.addEventListener('click', () => adminCoalitionForm(state.gov.coalitions.find(x => x.id === Number(b.dataset.admcoal)))));
    }

    // ---------- Gobierno, presidentes y coaliciones ----------
    async function loadGov() {
        try { state.gov = await rpc('rod_gov'); } catch (e) { state.gov = null; }
    }
    function partyChip(p) {
        return p ? `<span class="inline-flex items-center gap-1 text-xs rounded-full px-2 py-0.5 border" style="border-color:${esc(p.color)};background:${esc(p.color)}22">${esc(p.logo)} ${esc(p.acronym)}</span>` : '';
    }
    function renderGov() {
        const root = $('rod-gov-root');
        if (!root) return;
        const g = state.gov;
        const stat = $('rod-gov-static');
        if (!g) { root.innerHTML = ''; if (stat) stat.classList.remove('hidden'); return; }
        if (stat) stat.classList.add('hidden');
        if (window.RodOficial) RodOficial.refresh();
        const winnerId = window.RodOficial ? RodOficial.WINNER_ID : null;
        const admin = isAdmin();
        root.innerHTML = `
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">${g.offices.map(o => `
                <div class="card-glass rounded-xl p-5 space-y-2 ${o.code === 'presidencia' ? 'border-l-4 border-l-rod-gold' : ''}">
                    <div class="flex justify-between items-center gap-2">
                        <span class="text-xs font-mono text-rod-goldLight uppercase">${esc(o.area)}</span>
                        ${o.alias ? partyChip(o.party) : o.code === 'presidencia' && winnerId ? '<span class="text-[11px] bg-emerald-500/20 text-emerald-200 px-2 py-0.5 rounded">Coalición ganadora</span>' : '<span class="text-[11px] bg-white/10 text-gray-300 px-2 py-0.5 rounded">A designar</span>'}
                    </div>
                    <h3 class="font-bold text-lg text-white">${o.code === 'presidencia' ? '👑 ' : ''}${esc(o.title)}</h3>
                    ${o.alias ? `<button type="button" data-gprof="${esc(o.alias)}" class="font-mono font-bold text-rod-goldLight hover:underline">${esc(o.alias)}</button>` : ''}
                    <p class="text-sm text-gray-300">${esc(o.description)}</p>
                </div>`).join('')}</div>
            <div class="space-y-3">
                <div class="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 class="font-serif text-2xl font-bold text-white">Coaliciones 🤝</h3>
                    <span class="text-xs text-gray-400">Los presidentes de partido las forman desde la sección Parlamento.</span>
                </div>
                ${g.coalitions.length ? `<div class="grid grid-cols-1 md:grid-cols-2 gap-4">${g.coalitions.map(c => `
                    <div class="card-glass rounded-2xl p-5 space-y-3" style="border-left:6px solid ${esc(c.color)}">
                        <div class="flex justify-between gap-2"><h4 class="font-bold text-white text-lg">${c.id === winnerId ? '🏆 ' : ''}${esc(c.name)}${c.id === winnerId ? ' <span class="text-xs text-rod-goldLight whitespace-nowrap">· en el gobierno</span>' : ''}</h4><span class="text-xs text-gray-400">${fmt(c.afiliados)} afiliados</span></div>
                        ${c.description ? `<p class="text-sm text-gray-300">${esc(c.description)}</p>` : ''}
                        <div class="flex flex-wrap gap-2">${c.members.map(m => `<span class="text-xs rounded-lg px-2.5 py-1.5 border" style="border-color:${esc(m.color)};background:${esc(m.color)}22">${esc(m.logo)} <strong>${esc(m.name)}</strong>${m.president ? ` · 👑 ${esc(m.president)}` : ''}</span>`).join('')}</div>
                        ${c.invited.length ? `<div class="text-xs text-gray-400">Invitados: ${c.invited.map(m => esc(m.acronym)).join(', ')}</div>` : ''}
                    </div>`).join('')}</div>` : '<p class="text-sm text-gray-400">Todavía no hay coaliciones.</p>'}
            </div>
            ${admin ? `<button type="button" id="rod-gov-admin" class="text-sm px-4 py-2 rounded-xl bg-emerald-700/70 text-white">🔐 Editar gobierno y coaliciones</button>` : ''}`;
        root.querySelectorAll('[data-gprof]').forEach(b => b.addEventListener('click', () => { const c = state.citizens.find(x => x.alias === b.dataset.gprof); if (c) openProfile(c.num); }));
        const ab = $('rod-gov-admin'); if (ab) ab.addEventListener('click', () => { window.PodUI && PodUI.setAdminTab && PodUI.setAdminTab('gobierno'); window.navigateTo('admin'); });
    }

    function presidentPanelHTML(approved) {
        const mine = approved.find(p => p.i_preside);
        if (!mine || !state.gov) return '';
        const coal = state.gov.coalitions.find(c => c.members.some(m => m.id === mine.id));
        const invites = state.gov.coalitions.filter(c => c.invited.some(m => m.id === mine.id));
        const free = approved.filter(p => p.id !== mine.id && !(coal && (coal.members.concat(coal.invited)).some(m => m.id === p.id)));
        return `<div class="card-glass rounded-2xl p-5 sm:p-6 space-y-4" id="rod-pres-panel" style="border-left:6px solid ${esc(mine.color)}">
            <div><div class="text-xs uppercase tracking-widest text-rod-goldLight font-bold">👑 Panel del presidente</div>
                <h3 class="text-xl font-bold text-white">${esc(mine.logo)} ${esc(mine.name)}</h3></div>
            <div class="rounded-xl bg-rod-navy/60 border border-white/10 p-4 space-y-2">
                <div class="font-bold text-white">🎖️ Vicepresidente del partido</div>
                <p class="text-xs text-gray-400">Elegilo entre los afiliados de tu partido. Hoy: <strong class="text-white font-mono">${esc(mine.vice || 'sin vice')}</strong></p>
                <div class="flex flex-wrap gap-2 items-center">
                    <select id="rod-vice-sel" class="${inputCls} sm:max-w-xs"><option value="">— Sin vicepresidente —</option>${state.citizens.filter(c => c.party === mine.name && c.alias !== mine.president).map(c => `<option value="${esc(c.alias)}" ${c.alias === mine.vice ? 'selected' : ''}>${esc(c.alias)}</option>`).join('')}</select>
                    <button type="button" id="rod-vice-save" class="text-xs px-3 py-2 rounded-lg ${btnGold}">Guardar vice</button>
                </div>
            </div>
            ${invites.map(c => `<div class="rounded-xl bg-amber-500/10 border border-amber-400/40 p-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                <span class="text-amber-100">📩 Te invitan a la coalición <strong>${esc(c.name)}</strong> (${c.members.map(m => esc(m.acronym)).join(', ')})</span>
                <span class="flex gap-2"><button type="button" data-cresp="${c.id}" data-ok="1" class="text-xs px-3 py-1.5 rounded-lg ${btnGold}">Aceptar</button><button type="button" data-cresp="${c.id}" data-ok="0" class="text-xs px-3 py-1.5 rounded-lg border border-red-400/40 text-red-200">Rechazar</button></span></div>`).join('')}
            ${coal ? `<div class="rounded-xl bg-rod-navy/60 border border-white/10 p-4 space-y-3">
                    <div class="text-sm text-gray-200">Tu partido integra la coalición <strong style="color:${esc(coal.color)}">${esc(coal.name)}</strong> junto a ${coal.members.filter(m => m.id !== mine.id).map(m => esc(m.name)).join(', ') || 'nadie más todavía'}.</div>
                    ${free.length ? `<div class="flex flex-wrap gap-2 items-center"><select id="rod-cinv" class="${inputCls} sm:max-w-xs">${free.map(p => `<option value="${p.id}">${esc(p.logo)} ${esc(p.name)}</option>`).join('')}</select><button type="button" data-cinv="${coal.id}" class="text-xs px-3 py-2 rounded-lg ${btnDark}">Invitar a la coalición</button></div>` : ''}
                    <button type="button" data-cleave="${coal.id}" class="text-xs px-3 py-1.5 rounded-lg border border-red-400/40 text-red-200">Salir de la coalición</button>
                </div>`
              : `<form id="rod-coal-form" class="rounded-xl bg-rod-navy/60 border border-white/10 p-4 space-y-3">
                    <div class="font-bold text-white">🤝 Formar una coalición</div>
                    <div class="grid sm:grid-cols-3 gap-3">
                        <label class="text-xs text-gray-300 sm:col-span-2">Nombre<input name="name" required minlength="3" maxlength="60" placeholder="Ej: Coalición Republicana" class="${inputCls}"></label>
                        <label class="text-xs text-gray-300">Color<input name="color" type="color" value="#D4AF37" class="w-full h-10 rounded-lg bg-rod-navy border border-rod-gold/40"></label>
                    </div>
                    <label class="text-xs text-gray-300 block">Para qué se unen<textarea name="description" maxlength="400" rows="2" class="${inputCls}"></textarea></label>
                    <div class="text-xs text-gray-300">Invitar a:</div>
                    <div class="flex flex-wrap gap-2">${free.length ? free.map(p => `<label class="text-xs flex items-center gap-1.5 bg-black/20 rounded-lg px-2.5 py-1.5"><input type="checkbox" name="inv" value="${p.id}" class="accent-rod-gold">${esc(p.logo)} ${esc(p.name)}${p.coalition ? ` <span class="text-gray-500">(en ${esc(p.coalition.name)})</span>` : ''}</label>`).join('') : '<span class="text-xs text-gray-500">No hay otros partidos aprobados todavía.</span>'}</div>
                    <button class="${btnGold} px-5 py-2.5 text-sm">Crear coalición e invitar</button>
                    <p class="text-[11px] text-gray-400">Cada partido invitado decide: su presidente acepta o rechaza.</p>
                </form>`}
        </div>`;
    }
    function bindPresidentPanel(root) {
        const after = async () => { await Promise.all([loadParties(), loadGov()]); renderParties(); renderGov(); };
        const act = async (fn, args, ok) => { try { await rpc(fn, Object.assign({ p_token: state.token }, args)); toast('Listo', ok); await after(); } catch (e) { toast('No se pudo completar', errMsg(e), 'error'); } };
        root.querySelectorAll('[data-cresp]').forEach(b => b.addEventListener('click', () => act('rod_coalition_respond', { p_coalition: Number(b.dataset.cresp), p_accept: b.dataset.ok === '1' }, b.dataset.ok === '1' ? '¡Tu partido se sumó a la coalición!' : 'Invitación rechazada.')));
        root.querySelectorAll('[data-cleave]').forEach(b => b.addEventListener('click', () => { if (confirm('¿Sacar a tu partido de la coalición?')) act('rod_coalition_leave', { p_coalition: Number(b.dataset.cleave) }, 'Tu partido salió de la coalición.'); }));
        root.querySelectorAll('[data-cinv]').forEach(b => b.addEventListener('click', () => act('rod_coalition_invite', { p_coalition: Number(b.dataset.cinv), p_party: Number($('rod-cinv').value) }, 'Invitación enviada.')));
        const vs = $('rod-vice-save');
        if (vs) vs.addEventListener('click', () => act('rod_party_set_vice', { p_alias: $('rod-vice-sel').value }, 'Vicepresidente actualizado.'));
        const f = $('rod-coal-form');
        if (f) f.addEventListener('submit', e => {
            e.preventDefault();
            const inv = [...f.querySelectorAll('[name=inv]:checked')].map(x => Number(x.value));
            act('rod_coalition_create', { p_name: f.name.value, p_color: f.color.value, p_description: f.description.value, p_invite: inv }, '¡Coalición creada! Los partidos invitados tienen que aceptar.');
        });
    }

    // ---------- Administración: partidos, gobierno y coaliciones ----------
    function aliasList(id) { return `<datalist id="${id}">${state.citizens.map(c => `<option value="${esc(c.alias)}">`).join('')}</datalist>`; }
    function adminPartyForm(p) {
        const isNew = !p;
        p = p || { color: '#2E6DB4', logo: '🏛️', status: 'aprobado' };
        openModal(`<form id="rod-adm-party" class="space-y-3">
            <h3 class="font-serif text-2xl font-bold text-white">${isNew ? 'Nuevo partido' : `Editar ${esc(p.name)}`}</h3>
            <div class="grid grid-cols-2 gap-3">
                <label class="text-xs text-gray-300 col-span-2">Nombre<input name="pname" required minlength="3" maxlength="60" value="${esc(p.name || '')}" class="${inputCls}"></label>
                <label class="text-xs text-gray-300">Sigla<input name="acronym" required pattern="[A-Za-zÁÉÍÓÚÑáéíóúñ0-9]{2,8}" value="${esc(p.acronym || '')}" class="${inputCls} uppercase"></label>
                <label class="text-xs text-gray-300">Logo (emoji)<input name="logo" maxlength="8" value="${esc(p.logo || '🏛️')}" class="${inputCls}"></label>
                <label class="text-xs text-gray-300">Color<input name="color" type="color" value="${esc(p.color)}" class="w-full h-10 rounded-lg bg-rod-navy border border-rod-gold/40"></label>
                <label class="text-xs text-gray-300">Estado<select name="status" class="${inputCls}">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${p.status === k ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></label>
                <label class="text-xs text-gray-300">👑 Presidente (apodo; vacío = ninguno)<input name="president" list="rod-adm-aliases" value="${esc(p.president || '')}" class="${inputCls} font-mono uppercase"></label>
                <label class="text-xs text-gray-300">🎖️ Vicepresidente (apodo; vacío = ninguno)<input name="vice" list="rod-adm-aliases" value="${esc(p.vice || '')}" class="${inputCls} font-mono uppercase"></label>
                <label class="text-xs text-gray-300 col-span-2">Ideología o enfoque<input name="ideology" required minlength="3" maxlength="80" value="${esc(p.ideology || '')}" class="${inputCls}"></label>
            </div>
            ${aliasList('rod-adm-aliases')}
            <label class="text-xs text-gray-300 block">Descripción (10 a 600 caracteres)<textarea name="description" required minlength="10" maxlength="600" rows="2" class="${inputCls}">${esc(p.description || '')}</textarea></label>
            <label class="text-xs text-gray-300 block">Programa (10 a 3000 caracteres)<textarea name="program" required minlength="10" maxlength="3000" rows="4" class="${inputCls}">${esc(p.program || '')}</textarea></label>
            <label class="text-xs text-gray-300 block">Autoridades (texto libre)<input name="authorities" required minlength="3" maxlength="300" value="${esc(p.authorities || '')}" class="${inputCls}"></label>
            <div class="flex gap-2"><button class="flex-1 ${btnGold} py-3">${isNew ? 'Crear partido' : 'Guardar cambios'}</button>
            ${isNew ? '' : '<button type="button" id="rod-adm-party-del" class="px-4 rounded-xl border border-red-400/50 text-red-200 text-sm">Borrar partido</button>'}</div>
        </form>`, true);
        const f = $('rod-adm-party');
        f.addEventListener('submit', async e => {
            e.preventDefault();
            const v = n => f.elements[n].value;
            const ok = await adminRpc('rod_admin_party_save', { p_id: isNew ? null : p.id, p_name: v('pname'), p_acronym: v('acronym').toUpperCase(), p_color: v('color'), p_logo: v('logo'),
                p_ideology: v('ideology'), p_description: v('description'), p_program: v('program'), p_authorities: v('authorities'), p_status: v('status'), p_president: v('president') });
            if (ok === null) return;
            const pid = isNew ? Number(ok) : p.id;
            const ok2 = await adminRpc('rod_admin_party_leaders', { p_id: pid, p_president: v('president'), p_vice: v('vice') }, isNew ? 'Partido creado.' : 'Partido actualizado.');
            if (ok2 !== null) { closeModal(); await adminPartiesChanged(); }
        });
        const del = $('rod-adm-party-del');
        if (del) del.addEventListener('click', async () => {
            if (!confirm(`¿Borrar el partido "${p.name}"? Sus afiliados pasan a independientes y sale de su coalición. No se puede deshacer.`)) return;
            const ok = await adminRpc('rod_admin_party_delete', { p_id: p.id }, 'Partido borrado.');
            if (ok !== null) { closeModal(); await adminPartiesChanged(); }
        });
    }
    async function adminPartiesChanged() {
        state.admin.parties = null;
        await Promise.all([loadParties(), loadGov(), loadAdminData()]);
        renderParties(); renderGov(); fillPartySelect(); refreshAdminPanel();
        if (window.loadCitizens) window.loadCitizens();
    }
    function adminOfficeForm(o) {
        const isNew = !o;
        o = o || { area: 'Ministerio', ord: 10 };
        const parties = (state.parties ? state.parties.parties : []).filter(p => p.status === 'aprobado');
        openModal(`<form id="rod-adm-office" class="space-y-3">
            <h3 class="font-serif text-2xl font-bold text-white">${isNew ? 'Nuevo cargo' : `Editar ${esc(o.title)}`}</h3>
            <div class="grid grid-cols-2 gap-3">
                <label class="text-xs text-gray-300 col-span-2">Cargo<input name="otitle" required minlength="3" maxlength="60" value="${esc(o.title || '')}" class="${inputCls}"></label>
                <label class="text-xs text-gray-300">Código<input name="code" required pattern="[a-z_]{2,30}" ${isNew ? '' : 'readonly'} value="${esc(o.code || '')}" placeholder="ej: educacion" class="${inputCls} font-mono"></label>
                <label class="text-xs text-gray-300">Área<input name="area" maxlength="30" value="${esc(o.area || '')}" class="${inputCls}"></label>
                <label class="text-xs text-gray-300">👤 Quién lo ocupa (apodo; vacío = vacante)<input name="alias" list="rod-adm-aliases2" value="${esc(o.alias || '')}" class="${inputCls} font-mono uppercase"></label>
                <label class="text-xs text-gray-300">Partido<select name="party" class="${inputCls}"><option value="">— Independiente —</option>${parties.map(p => `<option value="${p.id}" ${o.party && o.party.id === p.id ? 'selected' : ''}>${esc(p.logo)} ${esc(p.name)}</option>`).join('')}</select></label>
                <label class="text-xs text-gray-300">Orden<input name="ord" type="number" value="${o.ord || 0}" class="${inputCls}"></label>
            </div>
            ${aliasList('rod-adm-aliases2')}
            <label class="text-xs text-gray-300 block">Descripción<textarea name="description" maxlength="300" rows="2" class="${inputCls}">${esc(o.description || '')}</textarea></label>
            <div class="flex gap-2"><button class="flex-1 ${btnGold} py-3">Guardar</button>${isNew ? '' : '<button type="button" id="rod-adm-office-del" class="px-4 rounded-xl border border-red-400/50 text-red-200 text-sm">Quitar cargo</button>'}</div>
        </form>`);
        const f = $('rod-adm-office');
        f.addEventListener('submit', async e => {
            e.preventDefault();
            const v = n => f.elements[n].value;
            const ok = await adminRpc('rod_admin_office_save', { p_code: v('code'), p_title: v('otitle'), p_area: v('area'), p_description: v('description'),
                p_alias: v('alias'), p_party: v('party') ? Number(v('party')) : null, p_ord: Number(v('ord')) || 0 }, 'Cargo guardado.');
            if (ok !== null) { closeModal(); await loadGov(); renderGov(); refreshAdminPanel(); }
        });
        const del = $('rod-adm-office-del');
        if (del) del.addEventListener('click', async () => {
            if (!confirm(`¿Quitar el cargo "${o.title}" del gobierno?`)) return;
            const ok = await adminRpc('rod_admin_office_delete', { p_code: o.code }, 'Cargo quitado.');
            if (ok !== null) { closeModal(); await loadGov(); renderGov(); refreshAdminPanel(); }
        });
    }
    function adminCoalitionForm(c) {
        const isNew = !c;
        c = c || { color: '#D4AF37', members: [] };
        const parties = (state.parties ? state.parties.parties : []).filter(p => p.status === 'aprobado');
        openModal(`<form id="rod-adm-coal" class="space-y-3">
            <h3 class="font-serif text-2xl font-bold text-white">${isNew ? 'Nueva coalición' : `Editar ${esc(c.name)}`}</h3>
            <div class="grid grid-cols-3 gap-3">
                <label class="text-xs text-gray-300 col-span-2">Nombre<input name="cname" required minlength="3" maxlength="60" value="${esc(c.name || '')}" class="${inputCls}"></label>
                <label class="text-xs text-gray-300">Color<input name="color" type="color" value="${esc(c.color)}" class="w-full h-10 rounded-lg bg-rod-navy border border-rod-gold/40"></label>
            </div>
            <label class="text-xs text-gray-300 block">Descripción<textarea name="description" maxlength="400" rows="2" class="${inputCls}">${esc(c.description || '')}</textarea></label>
            <div class="text-xs text-gray-300">Partidos que la integran (si un partido estaba en otra coalición, se pasa a esta):</div>
            <div class="flex flex-wrap gap-2">${parties.map(p => `<label class="text-xs flex items-center gap-1.5 bg-black/20 rounded-lg px-2.5 py-1.5"><input type="checkbox" name="pt" value="${p.id}" ${c.members.some(m => m.id === p.id) ? 'checked' : ''} class="accent-rod-gold">${esc(p.logo)} ${esc(p.name)}</label>`).join('') || '<span class="text-xs text-gray-500">No hay partidos aprobados.</span>'}</div>
            <div class="flex gap-2"><button class="flex-1 ${btnGold} py-3">Guardar coalición</button>${isNew ? '' : '<button type="button" id="rod-adm-coal-del" class="px-4 rounded-xl border border-red-400/50 text-red-200 text-sm">Disolver</button>'}</div>
        </form>`);
        const f = $('rod-adm-coal');
        f.addEventListener('submit', async e => {
            e.preventDefault();
            const pts = [...f.querySelectorAll('[name=pt]:checked')].map(x => Number(x.value));
            const ok = await adminRpc('rod_admin_coalition_save', { p_id: isNew ? null : c.id, p_name: f.elements.cname.value, p_color: f.elements.color.value, p_description: f.elements.description.value, p_parties: pts }, 'Coalición guardada.');
            if (ok !== null) { closeModal(); await adminPartiesChanged(); }
        });
        const del = $('rod-adm-coal-del');
        if (del) del.addEventListener('click', async () => {
            if (!confirm(`¿Disolver la coalición "${c.name}"?`)) return;
            const ok = await adminRpc('rod_admin_coalition_delete', { p_id: c.id }, 'Coalición disuelta.');
            if (ok !== null) { closeModal(); await adminPartiesChanged(); }
        });
    }


    async function partyAction(fn, args, ok, reloadCitizens) {
        if (!state.token) { toast('Billetera necesaria', 'Activá o vinculá tu billetera en Mi Billetera.', 'error'); return; }
        try {
            await rpc(fn, Object.assign({ p_token: state.token }, args));
            toast('Listo', ok);
            await loadParties(); renderParties();
            if (reloadCitizens && window.loadCitizens) window.loadCitizens();
        } catch (e) { toast('No se pudo completar', errMsg(e), 'error'); }
    }

    function partyForm(p) {
        if (!state.token) { toast('Billetera necesaria', 'Para presentar un partido tenés que tener tu billetera vinculada.', 'error'); return; }
        p = p || { color: '#2E6DB4', logo: '🏛️' };
        openModal(`
            <form id="rod-party-form" class="space-y-3">
                <h3 class="font-serif text-2xl font-bold text-white">${p.id ? 'Editar solicitud' : 'Solicitud de creación de partido'}</h3>
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <label class="sm:col-span-2 text-xs text-gray-300">Nombre del partido<input name="name" required minlength="3" maxlength="60" value="${esc(p.name || '')}" class="${inputCls}"></label>
                    <label class="text-xs text-gray-300">Sigla<input name="acronym" required pattern="[A-Za-zÁÉÍÓÚÑáéíóúñ0-9]{2,8}" maxlength="8" value="${esc(p.acronym || '')}" class="${inputCls} uppercase font-mono"></label>
                </div>
                <div class="grid grid-cols-3 gap-3">
                    <label class="text-xs text-gray-300">Logo (emoji)<input name="logo" maxlength="4" value="${esc(p.logo)}" class="${inputCls} text-center text-xl"></label>
                    <label class="text-xs text-gray-300">Color<input name="color" type="color" value="${esc(p.color)}" class="w-full h-10 rounded-lg bg-rod-navy border border-rod-gold/40"></label>
                    <label class="text-xs text-gray-300">Ideología / enfoque<input name="ideology" required minlength="3" maxlength="80" value="${esc(p.ideology || '')}" class="${inputCls}"></label>
                </div>
                <label class="block text-xs text-gray-300">Descripción<textarea name="description" required minlength="10" maxlength="600" rows="2" class="${inputCls}">${esc(p.description || '')}</textarea></label>
                <label class="block text-xs text-gray-300">Programa y propuestas<textarea name="program" required minlength="10" maxlength="3000" rows="5" class="${inputCls}">${esc(p.program || '')}</textarea></label>
                <label class="block text-xs text-gray-300">Autoridades iniciales (apodos y cargos)<input name="authorities" required minlength="3" maxlength="300" value="${esc(p.authorities || '')}" placeholder="Presidencia: APODO · Secretaría: APODO" class="${inputCls}"></label>
                ${p.id ? '' : `<label class="flex items-start gap-2 text-xs text-gray-300"><input type="checkbox" name="accept" required class="mt-0.5 accent-rod-gold"> Acepto las reglas de ROD: sin amenazas, violencia, discriminación, acoso, suplantación ni hostigamiento. Entiendo que es una simulación ficticia.</label>`}
                <p class="text-[11px] text-gray-400">Vos quedás como primer fundador. Compartí el enlace <span class="font-mono">#parlamento</span> para que se sumen 2 fundadores más y 10 adherentes.</p>
                <button class="w-full ${btnGold} py-3">${p.id ? 'Guardar' : 'Presentar solicitud'}</button>
            </form>`);
        $('rod-party-form').addEventListener('submit', async e => {
            e.preventDefault();
            const f = e.target;
            const args = { p_token: state.token, p_name: f.name.value, p_acronym: f.acronym.value.toUpperCase(), p_color: f.color.value, p_logo: f.logo.value,
                p_ideology: f.ideology.value, p_description: f.description.value, p_program: f.program.value, p_authorities: f.authorities.value };
            try {
                if (p.id) await rpc('rod_party_update', Object.assign({ p_party: p.id }, args));
                else await rpc('rod_party_request', Object.assign({ p_accept: f.accept.checked }, args));
                closeModal();
                toast('Solicitud enviada', p.id ? 'Cambios guardados.' : 'Ahora reuní a los fundadores y adherentes.');
                await loadParties(); renderParties();
            } catch (err) { toast('No se pudo enviar', errMsg(err), 'error'); }
        });
    }

    function fillPartySelect() {
        const sel = $('citizen-party');
        if (!sel || !state.parties) return;
        const approved = state.parties.parties.filter(p => p.status === 'aprobado');
        const cur = sel.value;
        sel.innerHTML = `<option value="Independiente (Sin partido aún)">Independiente${state.parties.open ? '' : ` (Apertura de partidos a los ${PARTY_THRESHOLD} ciudadanos)`}</option>`
            + approved.map(p => `<option value="${esc(p.name)}">${esc(p.logo)} ${esc(p.name)} (${esc(p.acronym)})</option>`).join('');
        if ([...sel.options].some(o => o.value === cur)) sel.value = cur;
    }

    // =================================================================
    // 8. BOLETÍN OFICIAL (noticias)
    // =================================================================
    const NEWS_KIND = { comunicado: '📢 Comunicado', decreto: '📜 Decreto', novedad: '✨ Novedad', evento: '🎉 Evento' };
    async function loadNews() { try { state.news = await rpc('rod_news'); } catch (e) { state.news = []; } }
    function renderNews() {
        const root = $('rod-news-root');
        if (!root) return;
        const admin = isAdmin();
        const add = admin ? `<button type="button" id="rod-news-add" class="text-xs px-3 py-1.5 rounded-lg ${btnGold}">🔐 Publicar comunicado</button>` : '';
        if (!state.news.length) {
            root.innerHTML = !admin && window.RodOficial ? '' : `<div class="card-glass rounded-2xl p-8 text-center space-y-2 border-dashed border-rod-gold/40">
                <div class="text-rod-goldLight font-mono text-xs uppercase tracking-widest">Boletín oficial</div>
                <p class="text-sm text-gray-400 max-w-xl mx-auto">Las próximas noticias y decretos van a aparecer acá.</p>${add ? `<div class="pt-2">${add}</div>` : ''}</div>`;
        } else {
            root.innerHTML = `${add ? `<div class="flex justify-end">${add}</div>` : ''}
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">${state.news.map(n => `
                <article class="card-glass rounded-2xl p-5 space-y-2 ${n.pinned ? 'border-rod-goldLight/70' : ''}">
                    <div class="flex items-center justify-between gap-2 text-[11px]"><span class="text-rod-goldLight font-bold uppercase tracking-wider">${n.pinned ? '📌 ' : ''}${NEWS_KIND[n.kind] || 'Comunicado'}</span><span class="text-gray-400">${fmtDate(n.created_at)}</span></div>
                    <h3 class="font-bold text-lg text-white leading-snug">${esc(n.title)}</h3>
                    <p class="text-sm text-gray-300 whitespace-pre-line">${esc(n.body)}</p>
                    ${admin ? `<div class="flex gap-2 pt-1"><button type="button" data-nedit="${n.id}" class="text-xs px-3 py-1 rounded-lg ${btnDark}">🔐 Editar</button><button type="button" data-ndel="${n.id}" class="text-xs px-3 py-1 rounded-lg border border-red-400/40 text-red-200">Borrar</button></div>` : ''}
                </article>`).join('')}</div>`;
        }
        const a = $('rod-news-add'); if (a) a.addEventListener('click', () => newsForm(null));
        root.querySelectorAll('[data-nedit]').forEach(b => b.addEventListener('click', () => newsForm(state.news.find(n => n.id === Number(b.dataset.nedit)))));
        root.querySelectorAll('[data-ndel]').forEach(b => b.addEventListener('click', () => deleteNews(Number(b.dataset.ndel))));
    }
    function newsForm(n) {
        n = n || { kind: 'comunicado', published: true };
        openModal(`
            <form id="rod-news-form" class="space-y-3">
                <h3 class="font-serif text-2xl font-bold text-white">${n.id ? 'Editar publicación' : 'Nueva publicación del boletín'}</h3>
                <label class="block text-xs text-gray-300">Tipo<select name="kind" class="${inputCls}">${Object.entries(NEWS_KIND).map(([k, v]) => `<option value="${k}" ${n.kind === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
                <label class="block text-xs text-gray-300">Título<input name="title" required minlength="3" maxlength="120" value="${esc(n.title || '')}" class="${inputCls}"></label>
                <label class="block text-xs text-gray-300">Texto<textarea name="body" required minlength="3" maxlength="4000" rows="7" class="${inputCls}">${esc(n.body || '')}</textarea></label>
                <div class="flex flex-wrap gap-4 text-sm text-gray-200">
                    <label class="flex items-center gap-2"><input type="checkbox" name="pinned" ${n.pinned ? 'checked' : ''} class="accent-rod-gold"> Fijar arriba</label>
                    <label class="flex items-center gap-2"><input type="checkbox" name="published" ${n.published !== false ? 'checked' : ''} class="accent-rod-gold"> Publicado</label>
                </div>
                <button class="w-full ${btnGold} py-3">${n.id ? 'Guardar' : 'Publicar'}</button>
            </form>`);
        $('rod-news-form').addEventListener('submit', async e => {
            e.preventDefault();
            const f = e.target;
            const ok = await adminRpc('rod_admin_save_news', { p_id: n.id || null, p_title: f.title.value, p_body: f.body.value, p_kind: f.kind.value, p_pinned: f.pinned.checked, p_published: f.published.checked }, n.id ? 'Publicación actualizada.' : 'Publicación enviada al boletín.');
            if (ok !== null) { closeModal(); await loadNews(); renderNews(); refreshAdminPanel(); }
        });
    }
    async function deleteNews(id) {
        if (!confirm('¿Borrar esta publicación del boletín?')) return;
        const ok = await adminRpc('rod_admin_delete_news', { p_id: id }, 'Publicación borrada.');
        if (ok !== null) { await loadNews(); renderNews(); refreshAdminPanel(); }
    }

    // =================================================================
    // 9. MODO ADMINISTRADOR (en la misma página y sesión)
    // =================================================================
    function adminKey() {
        if (window.PodUI && PodUI.adminKey) return PodUI.adminKey;
        try { return sessionStorage.getItem(ADMIN_KEY); } catch (e) { return null; }
    }
    function isAdmin() { return !!state.admin.key; }

    async function adminRpc(name, args, okMsg) {
        try {
            const res = await rpc(name, Object.assign({ p_key: state.admin.key }, args));
            if (okMsg) toast('Listo', okMsg);
            return res === null || res === undefined ? true : res;
        } catch (e) {
            if (errCode(e) === 'admin_invalido') adminLogout();
            toast('Error', errMsg(e), 'error');
            return null;
        }
    }

    function adminLoginModal() {
        if (isAdmin()) { window.navigateTo('admin'); return; }
        openModal(`
            <form id="rod-admin-login" class="space-y-4">
                <div class="text-center space-y-1">
                    <div class="text-4xl">🔐</div>
                    <h3 class="font-serif text-2xl font-bold text-white">Acceso de administración</h3>
                    <p class="text-sm text-gray-400">Ingresá la contraseña del panel. La sesión queda abierta en esta pestaña hasta que salgas o la cierres.</p>
                </div>
                <input type="password" name="key" required autofocus autocomplete="current-password" placeholder="Contraseña de administración" class="${inputCls} text-center">
                <button class="w-full ${btnGold} py-3">Entrar como administrador</button>
            </form>`);
        const f = $('rod-admin-login');
        setTimeout(() => f.key.focus(), 50);
        f.addEventListener('submit', async e => {
            e.preventDefault();
            const btn = f.querySelector('button'); btn.disabled = true; btn.textContent = 'Verificando…';
            const key = f.key.value;
            try {
                try { await rpc('rod_admin_check', { p_key: key }); }
                catch (err) { if (isMissing(err)) await rpc('pod_admin_overview', { p_key: key }); else throw err; }
                if (window.PodUI && PodUI.adminLogin) await PodUI.adminLogin(key);
                else try { sessionStorage.setItem(ADMIN_KEY, key); } catch (x) {}
                closeModal();
                setAdmin(key);
                toast('Modo administrador', 'Tenés las herramientas de administración en toda la página.');
            } catch (err) {
                toast('Acceso denegado', errMsg(err), 'error');
                btn.disabled = false; btn.textContent = 'Entrar como administrador';
            }
        });
    }

    function setAdmin(key) {
        state.admin.key = key || null;
        if (!key) { state.admin.data = null; state.admin.citizens = null; }
        renderAdminChrome();
        renderNews(); renderParties(); renderGov();
        if (typeof window.renderCitizenDirectory === 'function') window.renderCitizenDirectory();
        if (key) loadAdminData();
    }
    function adminLogout() {
        if (window.PodUI && PodUI.adminLogout) PodUI.adminLogout(true);
        try { sessionStorage.removeItem(ADMIN_KEY); } catch (e) {}
        setAdmin(null);
    }

    function renderAdminChrome() {
        document.querySelectorAll('[data-admin-btn]').forEach(b => {
            b.innerHTML = isAdmin() ? '🔐 <span class="text-emerald-300">Admin</span>' : '🔐 Admin';
        });
        let bar = $('rod-admin-bar');
        if (!isAdmin()) { if (bar) bar.remove(); return; }
        if (!bar) {
            bar = document.createElement('div');
            bar.id = 'rod-admin-bar';
            bar.className = 'fixed bottom-4 left-4 z-40 flex items-center gap-1.5 bg-rod-navy/95 border-2 border-emerald-400/60 rounded-2xl shadow-2xl px-2 py-1.5 text-xs';
            document.body.appendChild(bar);
        }
        const pend = state.admin.data ? state.admin.data.stats.parties_pending : 0;
        bar.innerHTML = `<span class="px-2 font-bold text-emerald-300">🔐 MODO ADMIN</span>
            <button type="button" data-ab="admin" class="px-2.5 py-1.5 rounded-lg bg-rod-gold text-rod-navy font-bold">Panel</button>
            <button type="button" data-ab="padron" class="px-2.5 py-1.5 rounded-lg bg-rod-slate text-white hidden sm:inline-block">Padrón</button>
            <button type="button" data-ab="news" class="px-2.5 py-1.5 rounded-lg bg-rod-slate text-white hidden sm:inline-block">+ Noticia</button>
            <button type="button" data-ab="parlamento" class="px-2.5 py-1.5 rounded-lg bg-rod-slate text-white hidden sm:inline-block">Partidos${pend ? ` (${pend})` : ''}</button>
            <button type="button" data-ab="out" class="px-2.5 py-1.5 rounded-lg border border-red-400/40 text-red-200">Salir</button>`;
        bar.querySelectorAll('[data-ab]').forEach(b => b.addEventListener('click', () => {
            const a = b.dataset.ab;
            if (a === 'out') { adminLogout(); toast('Sesión cerrada', 'Saliste del modo administrador.'); }
            else if (a === 'news') newsForm(null);
            else if (a === 'padron') { window.PodUI && PodUI.setAdminTab && PodUI.setAdminTab('padron'); window.navigateTo('admin'); }
            else window.navigateTo(a);
        }));
    }

    async function loadAdminData() {
        if (!isAdmin()) return;
        try { state.admin.data = await rpc('rod_admin_overview', { p_key: state.admin.key }); }
        catch (e) { if (errCode(e) === 'admin_invalido') { adminLogout(); return; } state.admin.data = null; }
        renderAdminChrome();
    }
    async function loadAdminCitizens() {
        try { state.admin.citizens = await rpc('rod_admin_citizens', { p_key: state.admin.key }); }
        catch (e) { state.admin.citizens = null; }
    }

    // Herramientas sobre un ciudadano (perfil, padrón, panel)
    function adminCitizenTools(num, alias) {
        const opts = state.items.map(i => `<option value="${esc(i.code)}">${esc(i.name)}</option>`).join('');
        return `<div class="bg-emerald-950/40 rounded-xl p-4 border border-emerald-400/40 space-y-3">
            <div class="text-xs uppercase font-bold text-emerald-300">🔐 Administración · ${esc(alias)}</div>
            <div class="flex flex-wrap gap-2">
                <button type="button" data-act="edit" class="text-xs px-3 py-1.5 rounded-lg ${btnDark}">Editar apodo / depto.</button>
                <button type="button" data-act="pod" class="text-xs px-3 py-1.5 rounded-lg ${btnDark}">Sumar / quitar POD</button>
                <button type="button" data-act="key" class="text-xs px-3 py-1.5 rounded-lg ${btnDark}">Nueva clave de billetera</button>
                <button type="button" data-act="del" class="text-xs px-3 py-1.5 rounded-lg bg-red-700/80 text-white">Borrar ciudadano</button>
            </div>
            ${opts ? `<div class="flex gap-2"><select id="rod-give-sel" class="${inputCls}">${opts}</select><button type="button" data-act="give" class="text-xs px-3 rounded-lg ${btnGold} whitespace-nowrap">Regalar prenda</button></div>` : ''}
        </div>`;
    }
    function bindAdminCitizenTools(num, alias) {
        document.querySelectorAll('#rod2-modal [data-act]').forEach(b => b.addEventListener('click', () => adminCitizenAction(b.dataset.act, num, alias)));
    }
    async function adminCitizenAction(act, num, alias) {
        const c = state.citizens.find(x => x.num === num) || (state.admin.citizens || []).find(x => x.num === num) || { alias, dept: 'Montevideo' };
        if (act === 'edit') {
            openModal(`<form id="rod-cit-edit" class="space-y-3">
                <h3 class="font-serif text-xl font-bold text-white">Editar ciudadano ${esc(rodId(num))}</h3>
                <label class="block text-xs text-gray-300">Apodo<input name="alias" required maxlength="22" pattern="[A-Za-z0-9_]{3,22}" value="${esc(c.alias)}" class="${inputCls} font-mono uppercase"></label>
                <label class="block text-xs text-gray-300">Departamento<select name="dept" class="${inputCls}">${(window.DEPARTMENTS || []).map(d => `<option ${d === c.dept ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select></label>
                <button class="w-full ${btnGold} py-2.5">Guardar</button></form>`);
            $('rod-cit-edit').addEventListener('submit', async e => {
                e.preventDefault();
                const ok = await adminRpc('rod_admin_edit_citizen', { p_num: num, p_alias: e.target.alias.value.toUpperCase(), p_dept: e.target.dept.value }, 'Ciudadano actualizado.');
                if (ok !== null) { closeModal(); afterCitizenChange(); }
            });
        } else if (act === 'pod') {
            openModal(`<form id="rod-cit-pod" class="space-y-3">
                <h3 class="font-serif text-xl font-bold text-white">Ajustar POD de ${esc(c.alias)}</h3>
                <input name="amount" type="number" required placeholder="Monto (negativo para descontar)" class="${inputCls}">
                <input name="reason" required maxlength="120" placeholder="Motivo (lo ve el ciudadano)" class="${inputCls}">
                <button class="w-full ${btnGold} py-2.5">Aplicar</button></form>`);
            $('rod-cit-pod').addEventListener('submit', async e => {
                e.preventDefault();
                const res = await adminRpc('pod_admin_adjust', { p_alias: c.alias, p_amount: parseInt(e.target.amount.value, 10), p_reason: e.target.reason.value });
                if (res !== null) { closeModal(); toast('Ajuste aplicado', `Nuevo saldo de ${c.alias}: ${fmtPod(res.balance)}.`); afterCitizenChange(); }
            });
        } else if (act === 'key') {
            if (!confirm(`¿Generar una clave nueva para ${c.alias}? La anterior deja de funcionar (el saldo se conserva).`)) return;
            const res = await adminRpc('pod_admin_reset_wallet', { p_alias: c.alias });
            if (res !== null) openModal(`<div class="space-y-3"><h3 class="font-serif text-xl font-bold text-white">Clave nueva de ${esc(res.alias)}</h3>
                <p class="text-sm text-gray-300">Entregásela solo a la persona dueña del apodo.</p>
                <input readonly value="${esc(res.token)}" onclick="this.select()" class="${inputCls} font-mono text-xs text-rod-goldLight"></div>`);
        } else if (act === 'del') {
            const typed = prompt(`Esto borra para siempre a ${c.alias} (${rodId(num)}), su billetera, movimientos, inventario y personaje.\n\nEscribí el apodo para confirmar:`);
            if (!typed) return;
            if (typed.trim().toUpperCase() !== String(c.alias).toUpperCase()) { toast('No se borró', 'El apodo no coincide.', 'error'); return; }
            const ok = await adminRpc('rod_admin_delete_citizen', { p_num: num }, `${c.alias} fue borrado del padrón.`);
            if (ok !== null) { closeModal(); afterCitizenChange(); }
        } else if (act === 'give') {
            const code = $('rod-give-sel').value;
            const ok = await adminRpc('rod_admin_give_item', { p_alias: c.alias, p_code: code }, 'Prenda regalada.');
            if (ok !== null) closeModal();
        }
    }
    async function afterCitizenChange() {
        if (window.loadCitizens) await window.loadCitizens();
        if (state.admin.citizens) await loadAdminCitizens();
        refreshAdminPanel();
    }

    // Botones compactos en cada fila del padrón
    function rowTools(c) {
        if (!isAdmin()) return '';
        return `<span class="inline-flex gap-1 ml-2" onclick="event.stopPropagation()">
            <span role="button" tabindex="0" onclick="Rod2.adminCitizen(${c.num}, 'edit')" title="Editar" class="px-1.5 py-0.5 rounded bg-emerald-700/60 text-[10px]">✏️</span>
            <span role="button" tabindex="0" onclick="Rod2.adminCitizen(${c.num}, 'del')" title="Borrar" class="px-1.5 py-0.5 rounded bg-red-700/60 text-[10px]">🗑️</span></span>`;
    }

    async function adminPartyDecision(id, decision) {
        let reason = null;
        if (decision !== 'aprobado') {
            reason = prompt(decision === 'rechazado' ? 'Motivo del rechazo (lo verá quien presentó la solicitud):' : '¿Qué correcciones pedís?');
            if (reason === null) return;
        } else if (!confirm('¿Aprobar este partido y publicarlo en el directorio?')) return;
        const ok = await adminRpc('rod_admin_party_review', { p_party: id, p_decision: decision, p_reason: reason }, 'Decisión registrada.');
        if (ok !== null) { await loadParties(); renderParties(); fillPartySelect(); await loadAdminData(); refreshAdminPanel(); }
    }

    // ---------- Pestañas extra del panel administrativo ----------
    const ADMIN_TABS = [['padron', 'Padrón'], ['partidos', 'Partidos'], ['gobierno', 'Gobierno y coaliciones'], ['vestimenta', 'Vestimenta'], ['noticias', 'Noticias'], ['fotos', 'Fotos y ciudades'], ['resumen', 'Resumen ROD 2.0']];
    let panelTabEl = null, panelTabKey = null;
    function refreshAdminPanel() { if (panelTabEl && panelTabKey && document.body.contains(panelTabEl)) renderAdminTab(panelTabKey, panelTabEl); }

    async function renderAdminTab(key, el) {
        panelTabEl = el; panelTabKey = key;
        if (!state.admin.key) state.admin.key = adminKey();
        if (!state.admin.data) { el.innerHTML = '<p class="text-sm text-gray-400">Cargando…</p>'; await loadAdminData(); }
        if (!state.admin.data) { el.innerHTML = `<div class="card-glass rounded-2xl p-6 text-sm text-gray-300">Las herramientas de ROD 2.0 se activan cuando se ejecuta <span class="font-mono text-rod-goldLight">supabase-rod2.sql</span> en Supabase.</div>`; return; }
        const d = state.admin.data;
        if (key === 'resumen') {
            el.innerHTML = `<div class="grid grid-cols-2 md:grid-cols-5 gap-3">${[['Ciudadanos', d.stats.citizens], ['Billeteras', d.stats.wallets], ['Prendas vendidas', d.stats.items_sold], ['Personajes creados', d.stats.characters], ['Partidos por revisar', d.stats.parties_pending]].map(([k, v]) => `<div class="card-glass rounded-xl p-4"><div class="text-[11px] uppercase text-rod-goldLight font-bold">${k}</div><div class="text-2xl font-mono font-bold text-white">${fmt(v)}</div></div>`).join('')}</div>
                <p class="text-xs text-gray-400 mt-3">El contenido de los personajes es privado: el panel solo muestra cuántos se crearon.</p>`;
        } else if (key === 'padron') {
            if (!state.admin.citizens) { el.innerHTML = '<p class="text-sm text-gray-400">Cargando padrón…</p>'; await loadAdminCitizens(); }
            const q = state.admin.search.trim().toUpperCase();
            const rows = (state.admin.citizens || []).filter(c => !q || c.alias.includes(q) || String(c.num) === q.replace(/\D/g, '') || c.dept.toUpperCase().includes(q));
            el.innerHTML = `
                <div class="flex flex-col sm:flex-row gap-2 sm:items-center justify-between mb-3">
                    <input id="rod-adm-search" value="${esc(state.admin.search)}" placeholder="Buscar apodo, número o departamento…" class="${inputCls} sm:max-w-sm">
                    <div class="text-xs text-gray-400">${fmt(rows.length)} de ${fmt((state.admin.citizens || []).length)} ciudadanos</div>
                </div>
                <div class="overflow-x-auto rounded-xl border border-rod-gold/20"><table class="w-full text-sm">
                    <thead class="bg-rod-navy text-[11px] uppercase text-rod-goldLight"><tr><th class="text-left p-2">N°</th><th class="text-left p-2">Apodo</th><th class="text-left p-2">Depto.</th><th class="text-left p-2 hidden md:table-cell">Partido</th><th class="text-right p-2">POD</th><th class="text-left p-2 hidden md:table-cell">Alta</th><th class="p-2"></th></tr></thead>
                    <tbody>${rows.map(c => `<tr class="border-t border-rod-gold/10 hover:bg-rod-slate/40">
                        <td class="p-2 font-mono text-xs text-gray-400">${c.num}</td>
                        <td class="p-2 font-mono font-bold text-white">${esc(c.alias)}</td>
                        <td class="p-2 text-gray-300">${esc(c.dept)}</td>
                        <td class="p-2 text-xs text-gray-400 hidden md:table-cell">${esc(c.party)}</td>
                        <td class="p-2 text-right font-mono ${c.wallet ? 'text-rod-goldLight' : 'text-gray-500'}">${c.wallet ? fmt(c.balance) : '—'}</td>
                        <td class="p-2 text-xs text-gray-400 hidden md:table-cell">${fmtDate(c.created_at, true)}</td>
                        <td class="p-2 text-right whitespace-nowrap"><button type="button" data-cprof="${c.num}" class="text-xs px-2 py-1 rounded-lg ${btnDark}">Gestionar</button></td>
                    </tr>`).join('')}</tbody></table></div>`;
            const s = $('rod-adm-search');
            s.addEventListener('input', () => { state.admin.search = s.value; const pos = s.selectionStart; renderAdminTab('padron', el).then(() => { const n = $('rod-adm-search'); n.focus(); n.setSelectionRange(pos, pos); }); });
            el.querySelectorAll('[data-cprof]').forEach(b => b.addEventListener('click', () => openProfile(Number(b.dataset.cprof))));
        } else if (key === 'partidos') {
            if (!state.admin.parties) { el.innerHTML = '<p class="text-sm text-gray-400">Cargando partidos…</p>'; state.admin.parties = await adminRpc('rod_admin_parties', {}); }
            const ps = Array.isArray(state.admin.parties) ? state.admin.parties : [];
            el.innerHTML = `<div class="flex flex-wrap justify-between items-center gap-2 mb-3"><h3 class="font-bold text-white">Partidos (${ps.length})</h3><button type="button" id="rod-adm-party-new" class="text-sm px-4 py-2 ${btnGold}">+ Nuevo partido</button></div>` + (ps.length === 0 ? '<p class="text-sm text-gray-400">Todavía no hay partidos.</p>' : `<div class="space-y-2">${ps.map(p => `
                <div class="px-4 py-3 rounded-xl bg-rod-navy/70 border ${p.status === 'pendiente' ? 'border-amber-400/50' : 'border-rod-gold/15'} space-y-2" style="border-left:5px solid ${esc(p.color)}">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div class="text-sm"><span class="text-xl">${esc(p.logo)}</span> <strong class="text-white">${esc(p.name)}</strong> <span class="font-mono text-xs text-gray-400">${esc(p.acronym)}</span></div>
                        <span class="text-[11px] px-2 py-1 rounded-lg border ${(STATUS[p.status] || STATUS.reuniendo)[1]}">${(STATUS[p.status] || STATUS.reuniendo)[0]}</span>
                    </div>
                    <div class="text-xs text-gray-300">👑 Presidente: <strong class="font-mono text-rod-goldLight">${esc(p.president || 'sin asignar')}</strong> · 🎖️ Vice: <strong class="font-mono">${esc(p.vice || '—')}</strong> · ${fmt(p.members)} afiliados · Creador: <span class="font-mono">${esc(p.creator || 'administración')}</span> · Fundadores: ${(p.founders || []).length}/3 · Adherentes: ${p.adherents}/10</div>
                    <div class="flex flex-wrap gap-2">
                        <button type="button" data-pedadm="${p.id}" class="text-xs px-3 py-1.5 rounded-lg ${btnDark}">✏️ Editar todo / presidente</button>
                        ${p.status !== 'rechazado' ? ['aprobado', 'correccion', 'rechazado'].filter(x => x !== p.status).map(x => `<button type="button" data-pdec="${p.id}" data-d="${x}" class="text-xs px-3 py-1.5 rounded-lg ${x === 'aprobado' ? 'bg-emerald-600/80' : x === 'rechazado' ? 'bg-red-700/70' : 'bg-orange-600/70'} text-white">${x === 'aprobado' ? 'Aprobar' : x === 'rechazado' ? 'Rechazar' : 'Pedir corrección'}</button>`).join('') : ''}
                    </div>
                </div>`).join('')}</div>`);
            $('rod-adm-party-new').addEventListener('click', () => adminPartyForm(null));
            el.querySelectorAll('[data-pedadm]').forEach(b => b.addEventListener('click', () => adminPartyForm(ps.find(p => p.id === Number(b.dataset.pedadm)))));
            el.querySelectorAll('[data-pdec]').forEach(b => b.addEventListener('click', async () => { await adminPartyDecision(Number(b.dataset.pdec), b.dataset.d); state.admin.parties = null; refreshAdminPanel(); }));
        } else if (key === 'gobierno') {
            if (!state.gov) await loadGov();
            if (!state.parties) await loadParties();
            const g = state.gov;
            if (!g) { el.innerHTML = '<div class="card-glass rounded-2xl p-6 text-sm text-gray-300">Esta parte se activa cuando se ejecuta <span class="font-mono text-rod-goldLight">supabase-partidos.sql</span> en Supabase.</div>'; return; }
            el.innerHTML = `
                <div class="flex flex-wrap justify-between items-center gap-2 mb-3"><h3 class="font-bold text-white">Cargos del gobierno</h3><button type="button" id="rod-adm-office-new" class="text-sm px-4 py-2 ${btnGold}">+ Nuevo cargo</button></div>
                <div class="space-y-2">${g.offices.map(o => `
                    <div class="flex flex-wrap items-center gap-3 px-3 py-2.5 rounded-xl bg-rod-navy/70 border border-rod-gold/20">
                        <div class="min-w-0 flex-1"><div class="text-sm text-white">${esc(o.title)} <span class="text-[11px] text-gray-400">· ${esc(o.area)}</span></div>
                        <div class="text-xs ${o.alias ? 'text-rod-goldLight font-mono' : 'text-gray-500'}">${o.alias ? esc(o.alias) : 'Vacante'} ${partyChip(o.party)}</div></div>
                        <button type="button" data-oed="${esc(o.code)}" class="text-xs px-3 py-1.5 rounded-lg ${btnDark}">Asignar / editar</button>
                    </div>`).join('')}</div>
                <div class="flex flex-wrap justify-between items-center gap-2 mt-6 mb-3"><h3 class="font-bold text-white">Coaliciones</h3><button type="button" id="rod-adm-coal-new" class="text-sm px-4 py-2 ${btnGold}">+ Nueva coalición</button></div>
                ${g.coalitions.length ? `<div class="space-y-2">${g.coalitions.map(c => `
                    <div class="flex flex-wrap items-center gap-3 px-3 py-2.5 rounded-xl bg-rod-navy/70 border border-rod-gold/20" style="border-left:5px solid ${esc(c.color)}">
                        <div class="min-w-0 flex-1"><div class="text-sm text-white font-bold">${esc(c.name)}</div><div class="text-xs text-gray-400">${c.members.map(m => esc(m.acronym)).join(' + ') || 'sin partidos'}${c.invited.length ? ` · invitados: ${c.invited.map(m => esc(m.acronym)).join(', ')}` : ''}</div></div>
                        <button type="button" data-ced="${c.id}" class="text-xs px-3 py-1.5 rounded-lg ${btnDark}">Editar</button>
                    </div>`).join('')}</div>` : '<p class="text-sm text-gray-400">No hay coaliciones.</p>'}`;
            $('rod-adm-office-new').addEventListener('click', () => adminOfficeForm(null));
            $('rod-adm-coal-new').addEventListener('click', () => adminCoalitionForm(null));
            el.querySelectorAll('[data-oed]').forEach(b => b.addEventListener('click', () => adminOfficeForm(g.offices.find(o => o.code === b.dataset.oed))));
            el.querySelectorAll('[data-ced]').forEach(b => b.addEventListener('click', () => adminCoalitionForm(g.coalitions.find(c => c.id === Number(b.dataset.ced)))));
        } else if (key === 'fotos') {
            if (window.RodCuenta) RodCuenta.adminTab(el, state.admin.key);
        } else if (key === 'vestimenta') {
            adminItems(el, d);
        } else if (key === 'noticias') {
            el.innerHTML = `<div class="flex justify-between items-center mb-3"><h3 class="font-bold text-white">Boletín oficial</h3><button type="button" id="rod-adm-news-new" class="text-sm px-4 py-2 ${btnGold}">Nueva publicación</button></div>
                ${(d.news || []).length === 0 ? '<p class="text-sm text-gray-400">Sin publicaciones.</p>' : `<div class="space-y-2">${d.news.map(n => `
                <div class="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-rod-navy/70 border ${n.published ? 'border-rod-gold/20' : 'border-white/5 opacity-60'}">
                    <div class="min-w-0 flex-1"><div class="text-sm text-white truncate">${n.pinned ? '📌 ' : ''}${esc(n.title)}</div><div class="text-[11px] text-gray-400">${esc(NEWS_KIND[n.kind] || n.kind)} · ${fmtDate(n.created_at, true)}${n.published ? '' : ' · oculta'}</div></div>
                    <button type="button" data-ne="${n.id}" class="text-xs px-3 py-1.5 rounded-lg ${btnDark}">Editar</button>
                    <button type="button" data-nd="${n.id}" class="text-xs px-3 py-1.5 rounded-lg border border-red-400/40 text-red-200">Borrar</button>
                </div>`).join('')}</div>`}`;
            $('rod-adm-news-new').addEventListener('click', () => newsForm(null));
            el.querySelectorAll('[data-ne]').forEach(b => b.addEventListener('click', () => newsForm(d.news.find(n => n.id === Number(b.dataset.ne)))));
            el.querySelectorAll('[data-nd]').forEach(b => b.addEventListener('click', () => deleteNews(Number(b.dataset.nd))));
        }
    }

    function adminItems(el, d) {
        const editId = state.admin.editItem;
        const it = (editId && d.items.find(x => x.id === editId)) || { slot: 'torso', style: 'remera', color: '#6CB4EE', color2: '#FFFFFF', cost: 300, collection: 'Urbana ROD', active: true, exclusive: false, sort: 100 };
        el.innerHTML = `
            <div class="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                <form id="rod-item-form" class="xl:col-span-5 card-glass rounded-2xl p-5 space-y-3">
                    <h3 class="font-bold text-white">${editId ? `Editar prenda #${editId}` : 'Nueva prenda o marco'}</h3>
                    <div class="flex justify-center"><div id="rod-item-prev" class="rounded-xl overflow-hidden border border-rod-gold/30"></div></div>
                    <div class="grid grid-cols-2 gap-3">
                        <label class="text-xs text-gray-300">Código interno<input name="code" required pattern="[a-z0-9_]{2,40}" ${editId ? 'readonly' : ''} value="${esc(it.code || '')}" placeholder="ej: gorro_rocha" class="${inputCls} font-mono"></label>
                        <label class="text-xs text-gray-300">Nombre<input name="name" required maxlength="60" value="${esc(it.name || '')}" class="${inputCls}"></label>
                        <label class="text-xs text-gray-300">Colección<input name="collection" required maxlength="40" value="${esc(it.collection)}" list="rod-cols" class="${inputCls}"><datalist id="rod-cols">${Array.from(new Set(d.items.map(x => x.collection))).map(c => `<option value="${esc(c)}">`).join('')}</datalist></label>
                        <label class="text-xs text-gray-300">Lugar<select name="slot" class="${inputCls}">${[...SLOTS, ['marco', 'Marco de perfil']].map(([k, t]) => `<option value="${k}" ${it.slot === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
                        <label class="text-xs text-gray-300">Modelo<select name="style" class="${inputCls}"></select></label>
                        <label class="text-xs text-gray-300">Precio (POD)<input name="cost" type="number" min="0" value="${it.cost}" class="${inputCls}"></label>
                        <label class="text-xs text-gray-300">Color principal<input name="color" type="color" value="${esc(it.color)}" class="w-full h-10 rounded-lg bg-rod-navy border border-rod-gold/40"></label>
                        <label class="text-xs text-gray-300">Color secundario<input name="color2" type="color" value="${esc(it.color2)}" class="w-full h-10 rounded-lg bg-rod-navy border border-rod-gold/40"></label>
                        <label class="text-xs text-gray-300">Orden<input name="sort" type="number" value="${it.sort || 0}" class="${inputCls}"></label>
                        <label class="text-xs text-gray-300">Rareza<select name="rarity" class="${inputCls}">${Object.entries(RARITY).map(([k, v]) => `<option value="${k}" ${(it.rarity || 'comun') === k ? 'selected' : ''}>${v.name}</option>`).join('')}</select></label>
                    </div>
                    <label class="flex items-center gap-2 text-sm text-gray-200"><input type="checkbox" name="active" ${it.active ? 'checked' : ''} class="accent-rod-gold"> Visible en la tienda</label>
                    <label class="flex items-center gap-2 text-sm text-gray-200"><input type="checkbox" name="exclusive" ${it.exclusive ? 'checked' : ''} class="accent-rod-gold"> Exclusiva (no se vende; solo regalo)</label>
                    <div class="flex gap-2"><button class="flex-1 ${btnGold} py-2.5">${editId ? 'Guardar cambios' : 'Agregar a la tienda'}</button>${editId ? `<button type="button" id="rod-item-new" class="px-4 rounded-xl ${btnDark} text-sm">Nueva</button>` : ''}</div>
                </form>
                <div class="xl:col-span-7 space-y-2">${d.items.map(x => `
                    <div class="flex items-center gap-3 px-3 py-2 rounded-xl bg-rod-navy/70 border ${x.active ? 'border-rod-gold/20' : 'border-white/5 opacity-60'}">
                        <span class="w-6 h-6 rounded-full shrink-0" style="background:${esc(x.color)};box-shadow:0 0 0 3px ${esc(x.color2)}"></span>
                        <div class="min-w-0 flex-1"><div class="text-sm text-white truncate">${esc(x.name)}</div>
                            <div class="text-[11px] text-gray-400">${esc(x.collection)} · ${esc(x.slot)}/${esc(x.style)} · ${x.exclusive ? 'exclusiva' : fmtPod(x.cost)} · ${fmt(x.owners)} dueños${x.active ? '' : ' · oculta'}</div></div>
                        <button type="button" data-ied="${x.id}" class="text-xs px-3 py-1.5 rounded-lg ${btnDark}">Editar</button>
                    </div>`).join('')}</div>
            </div>`;
        const f = $('rod-item-form');
        const fillStyles = () => { const cur = f.style.value || it.style; f.style.innerHTML = (STYLES[f.slot.value] || []).map(s => `<option ${s === cur ? 'selected' : ''}>${s}</option>`).join(''); };
        const prev = () => {
            const fake = { code: '__prev', name: f.name.value, slot: f.slot.value, style: f.style.value, color: f.color.value, color2: f.color2.value };
            const box = $('rod-item-prev');
            if (fake.slot === 'marco') { box.innerHTML = frameDemo(fake, 'circular', 150); return; }
            state.items.push(fake);
            if (has3D()) { box.innerHTML = `<img width="140" height="196" src="${Rod3D.snapshot(DEFAULT_CHAR, { [fake.slot]: '__prev' }, 280, 392)}">`; }
            else box.innerHTML = avatarSVG(DEFAULT_CHAR, { w: 120, h: 180, animate: false, equipOverride: { [fake.slot]: '__prev' } });
            state.items.pop();
        };
        fillStyles(); prev();
        f.slot.addEventListener('change', () => { f.style.value = ''; fillStyles(); prev(); });
        ['style', 'color', 'color2', 'name'].forEach(n => f[n].addEventListener('input', prev));
        f.style.addEventListener('change', prev);
        const nn = $('rod-item-new'); if (nn) nn.addEventListener('click', () => { state.admin.editItem = null; adminItems(el, d); });
        el.querySelectorAll('[data-ied]').forEach(b => b.addEventListener('click', () => { state.admin.editItem = Number(b.dataset.ied); adminItems(el, d); }));
        f.addEventListener('submit', async e => {
            e.preventDefault();
            const ok = await adminRpc('rod_admin_save_item', {
                p_id: editId || null, p_code: f.code.value, p_name: f.name.value, p_collection: f.collection.value, p_slot: f.slot.value, p_style: f.style.value,
                p_color: f.color.value, p_color2: f.color2.value, p_cost: parseInt(f.cost.value || '0', 10), p_exclusive: f.exclusive.checked, p_active: f.active.checked, p_sort: parseInt(f.sort.value || '0', 10),
                p_rarity: f.rarity.value
            }, editId ? 'Prenda actualizada.' : 'Prenda agregada a la tienda.');
            if (ok !== null) { state.admin.editItem = null; await loadAdminData(); await loadItems(); renderWardrobe(); adminItems(el, state.admin.data); }
        });
    }

    // =================================================================
    // 10. CICLO DE VIDA
    // =================================================================
    let lastToken;
    async function refreshMine() {
        await loadMe();
        renderCharacter(); renderWardrobe();
    }
    function onWallet() {
        const tok = window.PodUI && PodUI.token;
        if (tok !== lastToken) {
            lastToken = tok;
            refreshMine().then(() => loadParties()).then(() => { renderParties(); fillPartySelect(); });
        } else {
            renderWardrobe();
        }
    }
    function onCitizens(list) {
        state.citizens = list || [];
        renderStages();
    }
    function onSection(id) {
        if (id === 'personaje') { refreshMine(); ensure3D(); }
        if (id === 'tienda') { loadItems().then(refreshMine); ensure3D(); }
        if (id === 'parlamento') Promise.all([loadParties(), loadGov()]).then(() => { renderParties(); fillPartySelect(); });
        if (id === 'gobierno') Promise.all([loadParties(), loadGov()]).then(renderGov);
        if (id === 'inicio') loadNews().then(renderNews);
    }

    function injectCSS() {
        const st = document.createElement('style');
        st.textContent = `
            .rod-avatar .rod-body{transform-box:view-box;transform-origin:100px 280px}
            .rod-anim-respirar .rod-body{animation:rodBreath 3.2s ease-in-out infinite}
            .rod-anim-saltar .rod-body{animation:rodJump 1.4s ease-in-out infinite}
            .rod-anim-candombe .rod-body{animation:rodSway 1.1s ease-in-out infinite}
            .rod-anim-saludar .rod-arm-r{animation:rodWave 1s ease-in-out infinite}
            @keyframes rodBreath{0%,100%{transform:scaleY(1)}50%{transform:scaleY(1.018)}}
            @keyframes rodJump{0%,60%,100%{transform:translateY(0)}30%{transform:translateY(-16px)}}
            @keyframes rodSway{0%,100%{transform:rotate(-4deg)}50%{transform:rotate(4deg)}}
            @keyframes rodWave{0%,100%{transform:rotate(0)}50%{transform:rotate(-16deg)}}
            @media (prefers-reduced-motion: reduce){.rod-avatar *{animation:none!important}}`;
        document.head.appendChild(st);
    }

    function on3DReady() {
        if (!window.Rod3D) return;
        Rod3D.setResolver(code => itemByCode(code));
        if (state.viewer) state.viewer.destroy();
        state.viewerEl = null; state.viewer = null;
        renderCharacter(); renderWardrobe();
    }
    window.addEventListener('rod3d-ready', on3DReady);

    async function init() {
        injectCSS();
        loadLocalChar();
        if (/^#(personaje|avatar|tienda|ropa|vestimenta)/.test(location.hash)) ensure3D();
        state.admin.key = adminKey();
        renderAdminChrome();
        renderCharacter(); renderWardrobe(); renderNews(); renderParties();
        lastToken = window.PodUI && PodUI.token;
        await Promise.all([loadItems(), loadNews()]);
        await loadMe();
        await loadParties();
        renderCharacter(); renderWardrobe(); renderNews(); renderParties(); fillPartySelect();
        if (isAdmin()) { setAdmin(state.admin.key); }
    }

    window.Rod2 = {
        _state: state,
        init, onCitizens, onWallet, onSection, renderAdminTab, ADMIN_TABS, rowTools, isAdmin,
        async portrait() { await ensure3D(); return has3D() ? Rod3D.portrait(normalizeChar(state.char)) : null; },
        openProfile, adminLoginModal, setAdmin, avatarSVG,
        adminCitizen(num, act) { const c = state.citizens.find(x => x.num === num); adminCitizenAction(act, num, c ? c.alias : ''); },
        onAdminLogin(key) { if (key !== state.admin.key) setAdmin(key); },
        onAdminLogout() { if (state.admin.key) setAdmin(null); }
    };
})();

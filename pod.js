// =====================================================================
// R.O.D. · Sistema POD: videos y actividades, billetera, movimientos,
// tienda de premios y panel administrativo.
//
// Toda operación que cambia saldos se hace en Supabase con funciones del
// servidor (ver supabase-pod.sql). El navegador solo guarda la clave de
// la billetera del ciudadano; nunca escribe saldos.
// =====================================================================
(function () {
    'use strict';

    const TOKEN_KEY = 'rod_pod_token_v1';
    const ADMIN_KEY = 'rod_pod_admin_v1';

    const state = {
        token: null,
        me: null,
        activities: [],
        rewards: [],
        badges: [],
        ranking: [],
        installed: true,
        filter: 'todos',
        storeCat: 'basica',
        admin: { key: null, data: null, tab: 'actividades' }
    };

    // ---------- Utilidades ----------
    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    }
    function $(id) { return document.getElementById(id); }
    function fmtPod(n) { return `${Number(n || 0).toLocaleString('es-UY')} POD`; }
    function fmtDate(s) {
        try { return new Date(s).toLocaleString('es-UY', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
        catch (e) { return ''; }
    }
    function safeUrl(u) { return /^https:\/\//i.test(u || '') ? u : null; }

    const ERRORS = {
        billetera_invalida: 'La clave de billetera no es válida. Volvé a vincularla.',
        billetera_ya_activada: 'Ese ciudadano ya tiene una billetera activada. Si es tuya, usá tu clave de billetera (o pedí una nueva a la administración).',
        ciudadano_inexistente: 'No existe un ciudadano con ese apodo en el padrón.',
        apodo_repetido: 'Ese seudónimo ya tiene una ciudadanía asignada. Elegí otro apodo ficticio.',
        actividad_invalida: 'Esta actividad ya no está disponible.',
        ya_cobrada: 'Ya cobraste la recompensa de esta actividad.',
        reproduccion_invalida: 'No se encontró el registro de reproducción. Volvé a reproducir el video.',
        reproduccion_incompleta: 'Todavía no pasó el tiempo del video.',
        reproduccion_invalida: 'No se encontró el registro del video. Volvé a abrirlo desde aquí.',
        codigo_incorrecto: 'El código no coincide con el que aparece en el video.',
        limite_diario: 'Llegaste al límite diario de videos con recompensa. ¡Volvé mañana!',
        demasiados_intentos: 'Demasiados intentos en poco tiempo. Esperá un rato.',
        falta_usuario: 'Indicá tu usuario en la plataforma donde comentaste.',
        demasiadas_pendientes: 'Tenés muchas participaciones pendientes de revisión. Esperá a que se revisen.',
        ya_enviada: 'Ya enviaste esta participación.',
        premio_invalido: 'Este premio ya no está disponible.',
        sin_stock: 'Este premio no tiene stock disponible.',
        saldo_insuficiente: 'No tenés POD suficientes.',
        ya_canjeado: 'Ya tenés este premio canjeado.',
        sin_recompensa: 'Esta actividad no entrega POD.',
        admin_invalido: 'Clave de administración incorrecta.',
        video_incompleto: 'Para un video indicá el enlace y la duración (en segundos).',
        revision_invalida: 'Esa participación ya fue revisada.',
        monto_invalido: 'Monto inválido.',
        billetera_inexistente: 'Ese ciudadano todavía no activó su billetera.',
        canje_cancelado: 'Ese canje ya estaba cancelado.'
    };

    function errCode(error) {
        const msg = (error && (error.message || error.details)) || '';
        return msg.split(':')[0].trim();
    }
    function isMissing(error) {
        // La función no existe todavía: el SQL del sistema POD no se ejecutó
        return !!error && (error.code === 'PGRST202' || error.code === '42883' || /Could not find the function/i.test(error.message || ''));
    }
    function errMsg(error) {
        if (isMissing(error)) return 'El sistema POD todavía se está instalando. Volvé a intentar más tarde.';
        return ERRORS[errCode(error)] || 'No se pudo conectar con el servidor. Intentá de nuevo en unos segundos.';
    }

    async function rpc(name, args) {
        if (!window.db) throw { message: 'sin_conexion' };
        const { data, error } = await window.db.rpc(name, args || {});
        if (error) {
            if (isMissing(error)) state.installed = false;
            throw error;
        }
        state.installed = true;
        return data;
    }

    // ---------- Modal genérico ----------
    function openModal(html, onClose) {
        closeModal();
        const wrap = document.createElement('div');
        wrap.id = 'pod-modal';
        wrap.className = 'fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/75 backdrop-blur-sm p-3 overflow-y-auto';
        wrap.innerHTML = `
            <div class="relative w-full max-w-3xl card-glass rounded-2xl p-5 sm:p-7 my-6 bg-rod-blue/95">
                <button type="button" data-close class="absolute top-3 right-3 w-9 h-9 rounded-lg bg-rod-navy/80 border border-rod-gold/30 text-gray-200 hover:text-rod-goldLight" aria-label="Cerrar">✕</button>
                <div id="pod-modal-body">${html}</div>
            </div>`;
        wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('[data-close]')) closeModal(); });
        wrap._onClose = onClose;
        document.body.appendChild(wrap);
        document.body.style.overflow = 'hidden';
        return wrap;
    }
    function closeModal() {
        const m = $('pod-modal');
        if (!m) return;
        if (typeof m._onClose === 'function') { try { m._onClose(); } catch (e) {} }
        m.remove();
        document.body.style.overflow = '';
    }
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });

    // ---------- Billetera ----------
    function loadToken() {
        try { state.token = localStorage.getItem(TOKEN_KEY) || null; } catch (e) { state.token = null; }
    }
    function setToken(tok) {
        state.token = tok || null;
        try { tok ? localStorage.setItem(TOKEN_KEY, tok) : localStorage.removeItem(TOKEN_KEY); } catch (e) {}
    }

    async function refreshMe() {
        if (!state.token) { state.me = null; renderWalletBadge(); return null; }
        try {
            state.me = await rpc('pod_me', { p_token: state.token });
        } catch (error) {
            if (errCode(error) === 'billetera_invalida') {
                setToken(null);
                showToast('Billetera desvinculada', ERRORS.billetera_invalida, 'error');
            }
            state.me = null;
        }
        renderWalletBadge();
        return state.me;
    }

    function renderWalletBadge() {
        const txt = state.me ? fmtPod(state.me.balance) : 'Billetera';
        document.querySelectorAll('[data-pod-balance]').forEach(el => { el.textContent = txt; });
        if (window.RodCuenta) RodCuenta.chrome();
        if (typeof window.renderCedulaExtras === 'function') window.renderCedulaExtras();
    }

    function showTokenModal(token, alias, title) {
        openModal(`
            <div class="space-y-4">
                <div class="text-xs font-bold uppercase tracking-wider text-rod-goldLight">${esc(title || 'Billetera POD activada')}</div>
                <h3 class="font-serif text-2xl font-bold text-white">Guardá tu clave de billetera</h3>
                <p class="text-sm text-gray-300">Ciudadano <span class="font-mono text-rod-goldLight">${esc(alias || '')}</span>. Esta clave es la única forma de usar tu billetera en otro dispositivo o navegador. <strong>No la compartas</strong>: quien la tenga puede gastar tus POD.</p>
                <div class="flex flex-col sm:flex-row gap-2">
                    <input id="pod-token-show" readonly value="${esc(token)}" class="flex-1 px-3 py-2.5 rounded-xl bg-rod-navy border border-rod-gold/40 font-mono text-xs text-rod-goldLight">
                    <button type="button" id="pod-token-copy" class="gold-gradient text-rod-navy font-bold px-4 py-2.5 rounded-xl">Copiar clave</button>
                </div>
                <p class="text-xs text-gray-400">Ya quedó guardada en este navegador. Si la perdés, la administración de ROD puede generarte una nueva conservando tu saldo.</p>
                <button type="button" data-close class="w-full bg-rod-slate border border-rod-gold/40 text-white font-semibold py-3 rounded-xl">Listo, ya la guardé</button>
            </div>`);
        $('pod-token-copy').addEventListener('click', async () => {
            const inp = $('pod-token-show');
            inp.select();
            try { await navigator.clipboard.writeText(inp.value); } catch (e) { document.execCommand && document.execCommand('copy'); }
            showToast('Clave copiada', 'Guardala en un lugar seguro.');
        });
    }

    async function activateWallet(alias) {
        const clean = String(alias || '').trim().toUpperCase().replace(/[^A-Z0-9_]/g, '');
        if (clean.length < 3) { showToast('Apodo inválido', 'Escribí el apodo con el que te registraste.', 'error'); return; }
        try {
            const res = await rpc('pod_activate', { p_alias: clean });
            setToken(res.token);
            try { localStorage.setItem(window.MY_CITIZEN_KEY || 'rod_my_citizen_v2', res.alias); } catch (e) {}
            await refreshAll();
            showTokenModal(res.token, res.alias);
            showToast('¡Billetera activada!', `Recibiste ${fmtPod(res.balance)} de saldo inicial.`);
        } catch (error) {
            showToast('No se pudo activar', errMsg(error), 'error');
        }
    }

    async function linkWallet(token) {
        const tok = String(token || '').trim();
        if (tok.length < 32) { showToast('Clave inválida', 'Pegá la clave completa de tu billetera.', 'error'); return; }
        const prev = state.token;
        setToken(tok);
        try {
            state.me = await rpc('pod_me', { p_token: tok });
            try { localStorage.setItem(window.MY_CITIZEN_KEY || 'rod_my_citizen_v2', state.me.alias); } catch (e) {}
            await refreshAll();
            if (window.RodCuenta) RodCuenta.refresh().then(RodCuenta.linkIfPending);
            showToast('Sesión iniciada', `Hola ${state.me.alias}, tu saldo es ${fmtPod(state.me.balance)}.`);
        } catch (error) {
            setToken(prev);
            showToast('No se pudo vincular', errMsg(error), 'error');
        }
    }

    function logoutWallet() {
        if (window.RodCuenta && RodCuenta._st.installed) { RodCuenta.account(); return; }
        if (!confirm('¿Desvincular la billetera de este navegador? Necesitarás tu clave para volver a usarla aquí.')) return;
        setToken(null);
        state.me = null;
        renderAll();
        showToast('Billetera desvinculada', 'Tu saldo sigue guardado en el servidor.');
    }

    // Formulario reutilizable para activar o vincular la billetera
    function walletGateHTML(context) {
        let myAlias = '';
        try { myAlias = localStorage.getItem(window.MY_CITIZEN_KEY || 'rod_my_citizen_v2') || ''; } catch (e) {}
        return `
            <div class="card-glass rounded-2xl p-5 sm:p-6 space-y-4 border-rod-gold/50">
                <div class="flex items-start gap-3">
                    <div class="text-3xl">👛</div>
                    <div>
                        <h3 class="font-bold text-lg text-white">Activá tu billetera POD</h3>
                        <p class="text-sm text-gray-300">${esc(context || 'Necesitás tu billetera para ganar y canjear Pesos Orientales Digitales.')}</p>
                    </div>
                </div>
                <button type="button" onclick="RodCuenta.open()" class="w-full gold-gradient text-rod-navy font-bold py-3 rounded-xl">Iniciar sesión con mi cuenta o apodo</button>
                <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <form class="pod-activate-form space-y-2 bg-rod-navy/60 rounded-xl p-4 border border-rod-gold/20">
                        <div class="text-xs font-bold uppercase tracking-wider text-rod-goldLight">Ya tengo ciudadanía</div>
                        <input name="alias" value="${esc(myAlias)}" maxlength="22" required placeholder="TU_APODO" class="w-full px-3 py-2.5 rounded-xl bg-rod-navy border border-rod-gold/40 text-white font-mono uppercase placeholder-gray-500 focus:outline-none focus:border-rod-goldLight">
                        <button class="w-full gold-gradient text-rod-navy font-bold py-2.5 rounded-xl">Activar billetera</button>
                        <p class="text-[11px] text-gray-400">Solo para ciudadanos registrados antes del sistema POD. ¿Sin ciudadanía? <a href="#registro" class="text-rod-goldLight underline">Registrate gratis</a>: la billetera se crea sola.</p>
                    </form>
                    <form class="pod-link-form space-y-2 bg-rod-navy/60 rounded-xl p-4 border border-rod-gold/20">
                        <div class="text-xs font-bold uppercase tracking-wider text-rod-goldLight">Ya tengo clave de billetera</div>
                        <input name="token" required placeholder="Pegá tu clave" autocomplete="off" class="w-full px-3 py-2.5 rounded-xl bg-rod-navy border border-rod-gold/40 text-white font-mono text-xs placeholder-gray-500 focus:outline-none focus:border-rod-goldLight">
                        <button class="w-full bg-rod-slate border border-rod-gold/40 text-white font-semibold py-2.5 rounded-xl hover:bg-rod-slate/80">Vincular en este dispositivo</button>
                        <p class="text-[11px] text-gray-400">Usala para entrar desde otro celular o computadora.</p>
                    </form>
                </div>
            </div>`;
    }
    function bindWalletGate(root) {
        root.querySelectorAll('.pod-activate-form').forEach(f => f.addEventListener('submit', e => { e.preventDefault(); activateWallet(f.alias.value); }));
        root.querySelectorAll('.pod-link-form').forEach(f => f.addEventListener('submit', e => { e.preventDefault(); linkWallet(f.token.value); }));
    }

    function notInstalledHTML() {
        return `<div class="card-glass rounded-2xl p-8 text-center space-y-2 border-dashed border-rod-gold/40">
            <div class="text-rod-goldLight font-mono text-xs uppercase tracking-widest">Sistema POD</div>
            <h3 class="text-lg font-bold text-white">En instalación</h3>
            <p class="text-sm text-gray-400 max-w-xl mx-auto">La economía de participación se está habilitando. Volvé a intentar en unos minutos.</p>
        </div>`;
    }

    // ---------- Videos y actividades ----------
    const KIND_LABEL = { video: 'Video', comentario: 'Comentario', desafio: 'Desafío' };
    const PLATFORM_LABEL = { youtube: 'YouTube', tiktok: 'TikTok', otro: 'Web' };

    function activityStatus(a) {
        if (a.done) return { cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40', txt: '✓ Cobrado' };
        if (a.submission_status === 'pendiente') return { cls: 'bg-amber-500/20 text-amber-300 border-amber-400/40', txt: 'En revisión' };
        if (a.submission_status === 'aprobada') return { cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40', txt: '✓ Aprobada' };
        if (a.submission_status === 'rechazada') return { cls: 'bg-red-500/20 text-red-300 border-red-400/40', txt: 'Rechazada · reintentar' };
        return null;
    }

    function thumbFor(a) {
        if (a.platform === 'youtube' && a.video_id) {
            return `<img src="https://i.ytimg.com/vi/${encodeURIComponent(a.video_id)}/hqdefault.jpg" alt="" loading="lazy" class="w-full h-full object-cover">`;
        }
        const icon = a.platform === 'tiktok' ? '🎵' : (a.kind === 'desafio' ? '🏁' : '💬');
        return `<div class="w-full h-full flex items-center justify-center text-5xl bg-gradient-to-br from-rod-slate to-rod-navy">${icon}</div>`;
    }

    function renderVideos() {
        const root = $('pod-videos-root');
        if (!root) return;
        if (!state.installed) { root.innerHTML = notInstalledHTML(); return; }

        const filters = [['todos', 'Todo'], ['youtube', 'YouTube'], ['tiktok', 'TikTok'], ['comentario', 'Comentarios'], ['desafio', 'Desafíos']];
        const list = state.activities.filter(a => {
            if (state.filter === 'todos') return true;
            if (state.filter === 'youtube' || state.filter === 'tiktok') return a.platform === state.filter && a.kind === 'video';
            return a.kind === state.filter;
        });

        root.innerHTML = `
            ${state.token ? '' : walletGateHTML('Para cobrar POD por tus actividades, activá tu billetera. Podés mirar los videos igual.')}
            <div class="flex flex-wrap gap-2">
                ${filters.map(([k, t]) => `<button type="button" data-filter="${k}" class="px-3 py-1.5 rounded-full text-sm border ${state.filter === k ? 'bg-rod-gold text-rod-navy border-rod-gold font-bold' : 'border-rod-gold/30 text-gray-200 hover:border-rod-goldLight'}">${t}</button>`).join('')}
            </div>
            ${list.length === 0 ? `
                <div class="card-glass rounded-2xl p-8 text-center space-y-2 border-dashed border-rod-gold/40">
                    <div class="text-rod-goldLight font-mono text-xs uppercase tracking-widest">Ministerio de Cultura</div>
                    <h3 class="text-lg font-bold text-white">Todavía no hay actividades publicadas aquí</h3>
                    <p class="text-sm text-gray-400 max-w-xl mx-auto">Muy pronto se publicarán videos, comentarios y desafíos para ganar POD.</p>
                </div>` : `
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                ${list.map(a => {
                    const st = activityStatus(a);
                    return `
                    <button type="button" data-activity="${a.id}" class="text-left card-glass rounded-2xl overflow-hidden hover:border-rod-goldLight transition group flex flex-col">
                        <div class="relative aspect-video bg-rod-navy overflow-hidden">
                            ${thumbFor(a)}
                            <span class="absolute top-2 left-2 text-[11px] font-bold px-2 py-0.5 rounded bg-black/70 text-white">${esc(PLATFORM_LABEL[a.platform] || '')} · ${esc(KIND_LABEL[a.kind] || '')}</span>
                            ${a.reward > 0 ? `<span class="absolute top-2 right-2 text-xs font-extrabold px-2 py-0.5 rounded gold-gradient text-rod-navy">+${a.reward} POD</span>` : ''}
                            ${a.kind === 'video' ? '<span class="absolute inset-0 flex items-center justify-center"><span class="w-14 h-14 rounded-full bg-black/60 border-2 border-white/80 flex items-center justify-center text-white text-xl group-hover:scale-110 transition">▶</span></span>' : ''}
                        </div>
                        <div class="p-4 space-y-2 flex-1 flex flex-col">
                            <h3 class="font-bold text-white leading-snug">${esc(a.title)}</h3>
                            <p class="text-xs text-gray-400 line-clamp-2 flex-1">${esc(a.description)}</p>
                            ${st ? `<span class="self-start text-[11px] font-bold px-2 py-0.5 rounded border ${st.cls}">${st.txt}</span>` : ''}
                        </div>
                    </button>`;
                }).join('')}
            </div>`}
            <div class="card-glass rounded-2xl p-5 text-xs text-gray-300 space-y-2">
                <div class="font-bold text-rod-goldLight uppercase tracking-wider">Cómo se valida cada actividad</div>
                <p><strong>Videos de YouTube y TikTok:</strong> tocás «Ver en YouTube/TikTok», mirás el video completo en la app y volvés a ROD. El servidor cuenta el tiempo desde que lo abriste y, si el video tiene código, te pide el código que aparece al final. Se cobra una sola vez por video, con un límite diario.</p>
                <p><strong>Comentarios y desafíos:</strong> se publica un código junto al video. Enviás tu usuario y el código, y la administración revisa la participación antes de acreditar.</p>
                <p class="text-gray-400">Comentá con naturalidad y respetando las normas de YouTube y TikTok: no se premian comentarios repetidos, spam ni interacciones artificiales.</p>
            </div>`;

        bindWalletGate(root);
        root.querySelectorAll('[data-filter]').forEach(b => b.addEventListener('click', () => { state.filter = b.dataset.filter; renderVideos(); }));
        root.querySelectorAll('[data-activity]').forEach(b => b.addEventListener('click', () => {
            const a = state.activities.find(x => String(x.id) === b.dataset.activity);
            if (a) openActivity(a);
        }));
    }

    // --- Reproductor de YouTube con seguimiento de eventos ---
    let ytReady = null;
    function loadYouTubeAPI() {
        if (ytReady) return ytReady;
        ytReady = new Promise(resolve => {
            if (window.YT && window.YT.Player) return resolve(window.YT);
            const prev = window.onYouTubeIframeAPIReady;
            window.onYouTubeIframeAPIReady = function () { if (prev) try { prev(); } catch (e) {} resolve(window.YT); };
            const s = document.createElement('script');
            s.src = 'https://www.youtube.com/iframe_api';
            document.head.appendChild(s);
        });
        return ytReady;
    }

    function tiktokEmbedHTML(a) {
        const url = safeUrl(a.url);
        const id = a.video_id;
        return `
            ${id ? `<div class="flex justify-center"><iframe src="https://www.tiktok.com/embed/v2/${encodeURIComponent(id)}" class="w-full max-w-[340px] rounded-xl bg-black" style="height:600px" allow="encrypted-media; fullscreen" allowfullscreen></iframe></div>` : ''}
            ${url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer" class="block text-center bg-rod-slate border border-rod-gold/40 text-white font-semibold py-2.5 rounded-xl hover:bg-rod-slate/80">Abrir en TikTok ↗</a>` : ''}`;
    }

    function openActivity(a) {
        if (a.kind === 'video') return openExternalVideo(a);
        openSubmission(a);
    }

    // Reproducciones abiertas (se guardan para que el ciudadano pueda ir a la
    // app de TikTok/YouTube y volver aunque la página se recargue)
    const VIEWS_KEY = 'rod_pod_views_v1';
    function loadViews() { try { return JSON.parse(localStorage.getItem(VIEWS_KEY) || '{}'); } catch (e) { return {}; } }
    function saveView(activityId, v) {
        const all = loadViews();
        if (v) all[activityId] = v; else delete all[activityId];
        try { localStorage.setItem(VIEWS_KEY, JSON.stringify(all)); } catch (e) {}
    }
    function getView(a) {
        const v = loadViews()[a.id];
        if (!v || !state.token || v.token !== state.token.slice(0, 8) || Date.now() - v.t > 864e5) return null;
        return v;
    }

    function openExternalVideo(a) {
        const where = PLATFORM_LABEL[a.platform] || 'la plataforma';
        const url = safeUrl(a.url) || (a.platform === 'youtube' && a.video_id ? `https://www.youtube.com/watch?v=${encodeURIComponent(a.video_id)}` : null);
        const needSecs = Math.max(10, Math.floor((a.duration_seconds || 10) * 0.9));
        const canEarn = !!state.token && a.reward > 0 && !a.done;
        const ui = { timer: null, closed: false, starting: false };

        openModal(`
            <div class="space-y-4">
                <div class="flex flex-wrap items-center gap-2">
                    <span class="text-xs font-bold uppercase tracking-wider text-rod-goldLight">${esc(where)} · Video</span>
                    ${a.reward > 0 ? `<span class="text-xs font-extrabold px-2 py-0.5 rounded gold-gradient text-rod-navy">+${a.reward} POD</span>` : ''}
                </div>
                <h3 class="font-serif text-xl sm:text-2xl font-bold text-white pr-8">${esc(a.title)}</h3>
                ${a.description ? `<p class="text-sm text-gray-300 whitespace-pre-line">${esc(a.description)}</p>` : ''}
                ${a.done ? `<p class="text-sm text-emerald-300 font-semibold">✓ Ya cobraste este video. Podés volver a verlo cuando quieras.</p>` : ''}
                ${!state.token && a.reward > 0 ? `<p class="text-sm text-amber-300">Activá tu billetera en la sección <a href="#billetera" class="underline">Billetera</a> para cobrar POD por este video.</p>` : ''}
                <ol class="text-sm text-gray-300 space-y-1 list-decimal list-inside ${canEarn ? '' : 'hidden'}">
                    <li>Tocá <strong>Ver en ${esc(where)}</strong> y miralo completo.</li>
                    ${a.needs_code ? '<li>Anotá el <strong>código</strong> que aparece en el video (el casillero para escribirlo se habilita cuando pase el tiempo).</li>' : ''}
                    <li>Volvé a esta página y tocá <strong>Cobrar</strong>.</li>
                </ol>
                ${url ? `<a id="pod-ext-open" href="${esc(url)}" target="_blank" rel="noopener noreferrer" class="flex items-center justify-center gap-2 w-full ${a.platform === 'tiktok' ? 'bg-black border border-white/30' : 'bg-red-600'} text-white font-bold py-3.5 rounded-xl hover:opacity-90 text-base">▶ Ver en ${esc(where)}</a>`
                      : '<p class="text-sm text-red-300">Este video no tiene enlace cargado.</p>'}
                <div id="pod-ext-claim" class="${canEarn ? '' : 'hidden'} space-y-3 bg-rod-navy/60 rounded-xl p-4 border border-rod-gold/20">
                    <p id="pod-ext-msg" class="text-sm text-gray-300">Cuando abras el video empieza a contar el tiempo (${Math.ceil(needSecs / 60) > 1 ? `unos ${Math.ceil(needSecs / 60)} minutos` : `${needSecs} segundos`}).</p>
                    ${a.needs_code ? `<input id="pod-ext-code" maxlength="40" placeholder="Código del video" class="hidden w-full px-3 py-2.5 rounded-xl bg-rod-navy border border-rod-gold/40 text-white font-mono uppercase placeholder-gray-500 focus:outline-none focus:border-rod-goldLight">` : ''}
                    <button type="button" id="pod-ext-btn" disabled class="w-full py-3 rounded-xl font-bold bg-rod-navy text-gray-500 border border-rod-gold/15 cursor-not-allowed">Primero mirá el video</button>
                </div>
            </div>`, () => { ui.closed = true; clearInterval(ui.timer); });

        if (!canEarn) return;
        const msg = $('pod-ext-msg'), btn = $('pod-ext-btn');
        const setMsg = (t, cls) => { if (msg) { msg.textContent = t; msg.className = `text-sm ${cls || 'text-gray-300'}`; } };
        const enable = (on, label) => {
            btn.disabled = !on;
            btn.textContent = label;
            btn.className = `w-full py-3 rounded-xl font-bold ${on ? 'gold-gradient text-rod-navy hover:opacity-95' : 'bg-rod-navy text-gray-500 border border-rod-gold/15 cursor-not-allowed'}`;
        };
        const fmtLeft = s => s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s} s`;

        function startCountdown() {
            clearInterval(ui.timer);
            const tick = () => {
                const v = getView(a);
                if (!v || ui.closed) return;
                const left = Math.max(0, Math.ceil((v.t + needSecs * 1000 - Date.now()) / 1000));
                if (left > 0) {
                    setMsg(`Mirando el video en ${where}… podés cobrar en ${fmtLeft(left)}.`, 'text-rod-goldLight');
                    enable(false, `Cobrar en ${fmtLeft(left)}`);
                } else {
                    setMsg(a.needs_code ? '¿Terminaste? Escribí el código que aparece en el video y cobrá tus POD.' : '¿Terminaste? Cobrá tus POD.', 'text-emerald-300');
                    const codeEl = $('pod-ext-code');
                    if (codeEl) codeEl.classList.remove('hidden');
                    enable(true, `Ya lo terminé · Cobrar ${a.reward} POD`);
                    clearInterval(ui.timer);
                }
            };
            tick();
            ui.timer = setInterval(tick, 1000);
        }

        if (getView(a)) startCountdown();

        const openLink = $('pod-ext-open');
        if (openLink) openLink.addEventListener('click', async () => {
            // No se cancela el clic: el enlace se abre ya (evita bloqueos de ventanas emergentes)
            if (getView(a) || ui.starting) return;
            ui.starting = true;
            try {
                const r = await rpc('pod_start_video', { p_token: state.token, p_activity: a.id });
                saveView(a.id, { viewId: r.view_id, t: Date.now(), token: state.token.slice(0, 8) });
                startCountdown();
            } catch (error) {
                setMsg(errMsg(error), 'text-red-300');
            }
            ui.starting = false;
        });

        btn.addEventListener('click', async () => {
            const v = getView(a);
            if (!v) return;
            const codeEl = $('pod-ext-code');
            if (codeEl && !codeEl.value.trim()) { setMsg('Escribí el código que aparece en el video.', 'text-amber-300'); codeEl.focus(); return; }
            enable(false, 'Verificando…');
            try {
                const res = await rpc('pod_complete_video', { p_token: state.token, p_activity: a.id, p_view: v.viewId, p_code: codeEl ? codeEl.value : null });
                saveView(a.id, null);
                a.done = true;
                setMsg(`✓ ¡Listo! Se sumaron ${res.amount} POD a tu cuenta. Saldo: ${fmtPod(res.balance)}.`, 'text-emerald-300 font-semibold');
                btn.classList.add('hidden');
                if (codeEl) codeEl.classList.add('hidden');
                showToast('¡POD acreditados!', `+${res.amount} POD por ver «${a.title}».`);
                refreshMe().then(() => { renderVideos(); renderWallet(); });
            } catch (error) {
                const code = errCode(error);
                if (code === 'reproduccion_incompleta') {
                    const secs = parseInt(((error.message || '').split(':')[1] || '10'), 10) || 10;
                    saveView(a.id, Object.assign({}, v, { t: Date.now() + secs * 1000 - needSecs * 1000 }));
                    startCountdown();
                    return;
                }
                if (code === 'reproduccion_invalida') saveView(a.id, null);
                if (code === 'ya_cobrada') { a.done = true; saveView(a.id, null); }
                setMsg(errMsg(error), code === 'ya_cobrada' ? 'text-emerald-300' : 'text-red-300');
                enable(code === 'codigo_incorrecto', `Ya lo terminé · Cobrar ${a.reward} POD`);
                if (code === 'reproduccion_invalida') enable(false, 'Volvé a abrir el video');
            }
        });
    }

    function openSubmission(a) {
        const st = activityStatus(a);
        const url = safeUrl(a.url);
        const isComment = a.kind === 'comentario';
        const where = PLATFORM_LABEL[a.platform] || 'la plataforma';
        const locked = a.done || a.submission_status === 'pendiente' || a.submission_status === 'aprobada';
        let media = '';
        if (a.platform === 'youtube' && a.video_id) {
            media = `<div class="aspect-video w-full rounded-xl overflow-hidden bg-black border border-rod-gold/30"><iframe class="w-full h-full" src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(a.video_id)}?rel=0" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>`;
        } else if (a.platform === 'tiktok') {
            media = tiktokEmbedHTML(a);
        }
        openModal(`
            <div class="space-y-4">
                <div class="flex flex-wrap items-center gap-2">
                    <span class="text-xs font-bold uppercase tracking-wider text-rod-goldLight">${esc(where)} · ${esc(KIND_LABEL[a.kind])}</span>
                    ${a.reward > 0 ? `<span class="text-xs font-extrabold px-2 py-0.5 rounded gold-gradient text-rod-navy">+${a.reward} POD</span>` : ''}
                    ${st ? `<span class="text-[11px] font-bold px-2 py-0.5 rounded border ${st.cls}">${st.txt}</span>` : ''}
                </div>
                <h3 class="font-serif text-xl sm:text-2xl font-bold text-white pr-8">${esc(a.title)}</h3>
                ${a.description ? `<p class="text-sm text-gray-300 whitespace-pre-line">${esc(a.description)}</p>` : ''}
                ${media}
                ${url && a.platform !== 'tiktok' ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer" class="block text-center bg-rod-slate border border-rod-gold/40 text-white font-semibold py-2.5 rounded-xl hover:bg-rod-slate/80">${isComment ? `Ir a comentar en ${esc(where)} ↗` : 'Abrir publicación ↗'}</a>` : ''}
                ${!state.token ? `<p class="text-sm text-amber-300">Activá tu billetera en la sección <a href="#billetera" class="underline">Billetera</a> para enviar tu participación.</p>`
                : locked ? `<p class="text-sm text-emerald-300">${a.done || a.submission_status === 'aprobada' ? '✓ Participación aprobada y acreditada.' : 'Tu participación está en revisión. Te avisaremos con los POD en tu billetera.'}</p>`
                : `
                <form id="pod-submit-form" class="space-y-3 bg-rod-navy/60 rounded-xl p-4 border border-rod-gold/20">
                    <div class="text-xs font-bold uppercase tracking-wider text-rod-goldLight">Enviar participación</div>
                    <div>
                        <label class="block text-xs text-gray-300 mb-1">${isComment ? `Tu usuario en ${esc(where)} *` : 'Tu usuario en redes (opcional)'}</label>
                        <input name="user" maxlength="60" ${isComment ? 'required' : ''} placeholder="@tu_usuario" class="w-full px-3 py-2.5 rounded-xl bg-rod-navy border border-rod-gold/40 text-white placeholder-gray-500 focus:outline-none focus:border-rod-goldLight">
                    </div>
                    ${a.needs_code ? `
                    <div>
                        <label class="block text-xs text-gray-300 mb-1">Código publicado junto al video *</label>
                        <input name="code" maxlength="40" required placeholder="Código" class="w-full px-3 py-2.5 rounded-xl bg-rod-navy border border-rod-gold/40 text-white font-mono uppercase placeholder-gray-500 focus:outline-none focus:border-rod-goldLight">
                    </div>` : ''}
                    <div>
                        <label class="block text-xs text-gray-300 mb-1">${isComment ? 'Enlace o texto de tu comentario (opcional)' : 'Contá o enlazá cómo completaste el desafío'}</label>
                        <textarea name="proof" maxlength="500" rows="3" ${isComment ? '' : 'required'} class="w-full px-3 py-2.5 rounded-xl bg-rod-navy border border-rod-gold/40 text-white placeholder-gray-500 focus:outline-none focus:border-rod-goldLight"></textarea>
                    </div>
                    <p class="text-[11px] text-gray-400">No incluyas datos personales reales. La administración revisa cada participación antes de acreditar los POD.</p>
                    <button class="w-full gold-gradient text-rod-navy font-bold py-3 rounded-xl">Enviar para revisión</button>
                </form>`}
            </div>`);

        const f = $('pod-submit-form');
        if (f) f.addEventListener('submit', async e => {
            e.preventDefault();
            const btn = f.querySelector('button');
            btn.disabled = true; btn.textContent = 'Enviando…';
            try {
                await rpc('pod_submit', {
                    p_token: state.token, p_activity: a.id,
                    p_external_user: f.user.value, p_proof: f.proof.value, p_code: f.code ? f.code.value : null
                });
                a.submission_status = 'pendiente';
                closeModal();
                renderVideos();
                showToast('Participación enviada', 'Quedó pendiente de revisión administrativa.');
            } catch (error) {
                showToast('No se pudo enviar', errMsg(error), 'error');
                btn.disabled = false; btn.textContent = 'Enviar para revisión';
            }
        });
    }

    // ---------- Billetera y movimientos ----------
    const MOVE_LABEL = { bienvenida: 'Bienvenida', video: 'Video', comentario: 'Comentario', desafio: 'Desafío', canje: 'Canje', reembolso: 'Reembolso', ajuste: 'Ajuste', aporte: 'Aporte vecinal' };
    const REDEEM_LABEL = { pendiente: 'Pendiente de entrega', entregado: 'Entregado', cancelado: 'Cancelado (reembolsado)' };

    function renderRanking() {
        if (!state.ranking.length) return '<p class="text-xs text-gray-400">Todavía nadie ganó POD con actividades. ¡Podés ser el primero!</p>';
        return `<ol class="space-y-1.5">${state.ranking.map((r, i) => `
            <li class="flex items-center justify-between gap-2 px-3 py-2 rounded-lg ${i < 3 ? 'bg-rod-gold/10 border border-rod-gold/30' : 'bg-rod-navy/60'}">
                <span class="flex items-center gap-2 min-w-0"><span class="font-mono text-xs text-rod-goldLight w-5">${i + 1}</span><span class="font-mono font-bold text-sm text-white truncate">${esc(r.alias)}</span><span class="text-[11px] text-gray-400 truncate">${esc(r.dept)}</span></span>
                <span class="font-mono text-xs text-rod-goldLight whitespace-nowrap">${fmtPod(r.earned)}</span>
            </li>`).join('')}</ol>`;
    }

    function renderWallet() {
        const root = $('pod-wallet-root');
        if (!root) return;
        if (!state.installed) { root.innerHTML = notInstalledHTML(); return; }
        const rankingCard = `
            <div class="card-glass rounded-2xl p-5 space-y-3">
                <div class="flex items-center justify-between"><h3 class="font-bold text-white">Ranking de participación</h3><span class="text-[11px] text-gray-400">Top 10</span></div>
                ${renderRanking()}
                <p class="text-[11px] text-gray-400">Solo cuentan actividades válidas (no el saldo inicial). Base para los reconocimientos mensuales: Ciudadano del Mes, Mejor Departamento y Personalidad del Año.</p>
            </div>`;

        if (!state.token || !state.me) {
            root.innerHTML = `<div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"><div class="lg:col-span-8">${walletGateHTML()}</div><div class="lg:col-span-4">${rankingCard}</div></div>`;
            bindWalletGate(root);
            return;
        }
        const me = state.me;
        const moves = me.movements || [];
        const reds = me.redemptions || [];
        root.innerHTML = `
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div class="lg:col-span-8 space-y-6">
                    <div class="cedula-card rounded-2xl p-6 sm:p-8 relative overflow-hidden">
                        <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                            <div>
                                <div class="text-xs uppercase tracking-widest text-rod-goldLight font-bold">Mi billetera · ${esc(window.rodIdForNum ? window.rodIdForNum(me.num) : me.num)}</div>
                                <div class="font-mono text-lg text-white mt-1">${esc(me.alias)} <span class="text-xs text-gray-400">· ${esc(me.dept)} Digital</span></div>
                                <div class="text-5xl sm:text-6xl font-extrabold font-mono gold-text mt-3">${Number(me.balance).toLocaleString('es-UY')}</div>
                                <div class="text-sm text-gray-300">Pesos Orientales Digitales disponibles</div>
                            </div>
                            <div class="grid grid-cols-2 gap-3 text-center">
                                <div class="bg-rod-navy/70 rounded-xl px-4 py-3 border border-emerald-400/30"><div class="text-[10px] uppercase text-gray-400">Ganados</div><div class="font-mono font-bold text-emerald-300">+${Number(me.earned).toLocaleString('es-UY')}</div></div>
                                <div class="bg-rod-navy/70 rounded-xl px-4 py-3 border border-red-400/30"><div class="text-[10px] uppercase text-gray-400">Gastados</div><div class="font-mono font-bold text-red-300">−${Number(me.spent).toLocaleString('es-UY')}</div></div>
                            </div>
                        </div>
                        <div class="flex flex-wrap gap-2 mt-5">
                            <button type="button" onclick="navigateTo('videos')" class="gold-gradient text-rod-navy font-bold px-4 py-2 rounded-xl text-sm">Ganar POD</button>
                            <button type="button" onclick="navigateTo('tienda')" class="bg-rod-slate border border-rod-gold/40 text-white font-semibold px-4 py-2 rounded-xl text-sm">Ir a la tienda</button>
                            <button type="button" id="pod-show-key" class="bg-rod-navy border border-rod-gold/30 text-gray-200 px-4 py-2 rounded-xl text-sm">Ver mi clave</button>
                            <button type="button" id="pod-logout" class="bg-rod-navy border border-red-400/30 text-red-200 px-4 py-2 rounded-xl text-sm">Desvincular</button>
                        </div>
                        <p class="text-[11px] text-gray-400 mt-4">Puntos ficticios de juego: no se venden, no se retiran, no se cambian por dinero y no son inversión ni medio de pago.</p>
                    </div>

                    <div class="card-glass rounded-2xl p-5 space-y-3">
                        <h3 class="font-bold text-white text-lg">Movimientos</h3>
                        ${moves.length === 0 ? '<p class="text-sm text-gray-400">Sin movimientos todavía.</p>' : `
                        <div class="max-h-[420px] overflow-y-auto pr-1 space-y-1.5">
                            ${moves.map(m => `
                            <div class="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-rod-navy/70 border border-rod-gold/10">
                                <div class="min-w-0">
                                    <div class="text-sm text-white truncate">${esc(m.description)}</div>
                                    <div class="text-[11px] text-gray-400">${esc(MOVE_LABEL[m.kind] || m.kind)} · ${fmtDate(m.created_at)}</div>
                                </div>
                                <div class="font-mono font-bold whitespace-nowrap ${m.amount > 0 ? 'text-emerald-300' : 'text-red-300'}">${m.amount > 0 ? '+' : '−'}${Math.abs(m.amount).toLocaleString('es-UY')}</div>
                            </div>`).join('')}
                        </div>`}
                    </div>
                </div>
                <div class="lg:col-span-4 space-y-6">
                    <div class="card-glass rounded-2xl p-5 space-y-3">
                        <h3 class="font-bold text-white">Mis premios</h3>
                        ${reds.length === 0 ? '<p class="text-xs text-gray-400">Todavía no canjeaste premios.</p>' : `
                        <div class="space-y-1.5">${reds.map(r => `
                            <div class="flex items-center gap-3 px-3 py-2 rounded-lg bg-rod-navy/70">
                                <span class="text-2xl">${esc(r.icon)}</span>
                                <div class="min-w-0 flex-1"><div class="text-sm text-white truncate">${esc(r.name)}</div><div class="text-[11px] ${r.status === 'cancelado' ? 'text-red-300' : r.status === 'pendiente' ? 'text-amber-300' : 'text-emerald-300'}">${esc(REDEEM_LABEL[r.status] || r.status)} · ${fmtDate(r.created_at)}</div></div>
                            </div>`).join('')}</div>`}
                    </div>
                    ${rankingCard}
                </div>
            </div>`;
        $('pod-show-key').addEventListener('click', () => (window.RodCuenta && RodCuenta._st.status && !RodCuenta._st.status.is_key) ? RodCuenta.account() : showTokenModal(state.token, me.alias, 'Tu clave de billetera'));
        $('pod-logout').addEventListener('click', logoutWallet);
    }

    // ---------- Tienda ----------
    const CAT = { basica: ['Básica', 'Insignias, avatares, marcos y diplomas.'], premium: ['Premium', 'Beneficios VIP, diseños exclusivos y trofeos.'], especial: ['Especial', 'Sorteos, merchandising y premios físicos de eventos.'] };

    function ownedActive(rewardId) {
        if (!state.me) return false;
        return (state.me.redemptions || []).some(r => r.status !== 'cancelado' && r.reward_id === rewardId
            && (r.physical || !r.duration_days || new Date(r.created_at).getTime() + r.duration_days * 864e5 > Date.now()));
    }

    function renderStore() {
        const root = $('pod-store-root');
        if (!root) return;
        if (!state.installed) { root.innerHTML = notInstalledHTML(); return; }
        const items = state.rewards.filter(r => r.category === state.storeCat);
        const bal = state.me ? state.me.balance : null;
        root.innerHTML = `
            <div class="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div class="flex flex-wrap gap-2">
                    ${Object.keys(CAT).map(k => `<button type="button" data-cat="${k}" class="px-4 py-2 rounded-xl text-sm border ${state.storeCat === k ? 'bg-rod-gold text-rod-navy border-rod-gold font-bold' : 'border-rod-gold/30 text-gray-200 hover:border-rod-goldLight'}">${CAT[k][0]}</button>`).join('')}
                </div>
                <div class="text-sm ${state.me ? 'text-white' : 'text-gray-400'}">${state.me ? `Tu saldo: <span class="font-mono font-bold text-rod-goldLight">${fmtPod(bal)}</span>` : '<a href="#billetera" class="underline text-rod-goldLight">Activá tu billetera</a> para canjear'}</div>
            </div>
            <p class="text-xs text-gray-400">${esc(CAT[state.storeCat][1])}</p>
            ${items.length === 0 ? `
                <div class="card-glass rounded-2xl p-8 text-center space-y-2 border-dashed border-rod-gold/40">
                    <h3 class="text-lg font-bold text-white">${state.storeCat === 'especial' ? 'Sin campañas especiales activas' : 'Sin premios en esta categoría'}</h3>
                    <p class="text-sm text-gray-400 max-w-xl mx-auto">${state.storeCat === 'especial' ? 'Los premios físicos (mouse gamer, auriculares, remeras y gorras de ROD) se habilitan en eventos puntuales, con bases, stock y entrega publicados.' : 'Pronto habrá nuevos premios.'}</p>
                </div>` : `
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                ${items.map(r => {
                    const owned = ownedActive(r.id);
                    const noStock = r.stock !== null && r.stock <= 0;
                    const cant = !state.me || bal < r.cost || noStock || owned;
                    const label = owned ? 'Ya lo tenés' : noStock ? 'Sin stock' : !state.me ? 'Activá tu billetera' : bal < r.cost ? `Te faltan ${fmtPod(r.cost - bal)}` : 'Canjear';
                    return `
                    <div class="card-glass rounded-2xl p-5 flex flex-col gap-3 ${r.category === 'premium' ? 'border-rod-goldLight/60' : ''}">
                        <div class="flex items-start justify-between gap-3">
                            <div class="text-5xl leading-none">${esc(r.icon)}</div>
                            <div class="text-right">
                                <div class="font-mono font-extrabold text-xl gold-text">${Number(r.cost).toLocaleString('es-UY')}</div>
                                <div class="text-[10px] text-gray-400 uppercase">POD</div>
                            </div>
                        </div>
                        <h3 class="font-bold text-white text-lg leading-snug">${esc(r.name)}</h3>
                        <p class="text-sm text-gray-300 flex-1">${esc(r.description)}</p>
                        <div class="flex flex-wrap gap-1.5 text-[11px]">
                            ${r.duration_days ? `<span class="px-2 py-0.5 rounded bg-white/10 text-gray-200">${r.duration_days} días</span>` : ''}
                            ${r.physical ? '<span class="px-2 py-0.5 rounded bg-amber-500/20 text-amber-200">Premio físico de evento</span>' : '<span class="px-2 py-0.5 rounded bg-white/10 text-gray-200">Virtual</span>'}
                            ${r.stock !== null ? `<span class="px-2 py-0.5 rounded bg-white/10 text-gray-200">Stock: ${r.stock}</span>` : ''}
                        </div>
                        <button type="button" data-redeem="${r.id}" ${cant ? 'disabled' : ''} class="w-full py-2.5 rounded-xl font-bold ${cant ? 'bg-rod-navy text-gray-500 border border-rod-gold/15 cursor-not-allowed' : 'gold-gradient text-rod-navy hover:opacity-95'}">${label}</button>
                    </div>`;
                }).join('')}
            </div>`}
            <div class="card-glass rounded-2xl p-5 text-xs text-gray-300 space-y-1.5">
                <div class="font-bold text-rod-goldLight uppercase tracking-wider mb-1">Reglas de la tienda</div>
                <p>• Los precios en POD son valores iniciales y pueden ajustarse según la economía ficticia de ROD.</p>
                <p>• Cada canje se registra y descuenta los POD desde el servidor, con historial auditable en tu billetera.</p>
                <p>• Los premios físicos tienen bases, disponibilidad, límites y método de entrega publicados en cada campaña. ROD nunca pide datos personales por la web: la entrega se coordina por los canales oficiales del evento.</p>
                <p>• Los POD no tienen valor monetario, no se venden, no se cambian por dinero y no son medio de pago ni inversión.</p>
            </div>`;

        root.querySelectorAll('[data-cat]').forEach(b => b.addEventListener('click', () => { state.storeCat = b.dataset.cat; renderStore(); }));
        root.querySelectorAll('[data-redeem]').forEach(b => b.addEventListener('click', () => {
            const r = state.rewards.find(x => String(x.id) === b.dataset.redeem);
            if (r) confirmRedeem(r);
        }));
    }

    function confirmRedeem(r) {
        openModal(`
            <div class="space-y-4 text-center">
                <div class="text-6xl">${esc(r.icon)}</div>
                <h3 class="font-serif text-2xl font-bold text-white">${esc(r.name)}</h3>
                <p class="text-sm text-gray-300">${esc(r.description)}</p>
                <div class="bg-rod-navy/70 rounded-xl p-4 border border-rod-gold/30 text-sm">
                    <div class="flex justify-between"><span class="text-gray-400">Tu saldo</span><span class="font-mono text-white">${fmtPod(state.me.balance)}</span></div>
                    <div class="flex justify-between"><span class="text-gray-400">Costo</span><span class="font-mono text-red-300">−${fmtPod(r.cost)}</span></div>
                    <div class="flex justify-between border-t border-rod-gold/20 mt-2 pt-2"><span class="text-gray-300 font-bold">Saldo final</span><span class="font-mono font-bold text-rod-goldLight">${fmtPod(state.me.balance - r.cost)}</span></div>
                </div>
                ${r.physical ? '<p class="text-xs text-amber-200">Premio físico: la entrega se coordina según las bases publicadas del evento.</p>' : ''}
                <div class="grid grid-cols-2 gap-3">
                    <button type="button" data-close class="bg-rod-slate border border-rod-gold/40 text-white font-semibold py-3 rounded-xl">Cancelar</button>
                    <button type="button" id="pod-redeem-go" class="gold-gradient text-rod-navy font-bold py-3 rounded-xl">Confirmar canje</button>
                </div>
            </div>`);
        $('pod-redeem-go').addEventListener('click', async e => {
            const btn = e.currentTarget;
            btn.disabled = true; btn.textContent = 'Canjeando…';
            try {
                const res = await rpc('pod_redeem', { p_token: state.token, p_reward: r.id });
                closeModal();
                showToast('¡Canje realizado!', `${r.name}. Saldo: ${fmtPod(res.balance)}.`);
                await refreshAll();
            } catch (error) {
                showToast('No se pudo canjear', errMsg(error), 'error');
                btn.disabled = false; btn.textContent = 'Confirmar canje';
            }
        });
    }

    // ---------- Insignias en el padrón ----------
    function badgesFor(num) {
        return state.badges.filter(b => b.num === num);
    }

    // ---------- Panel administrativo ----------
    function parseVideoUrl(url) {
        const u = String(url || '').trim();
        let m = u.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{6,20})/);
        if (m) return { platform: 'youtube', id: m[1] };
        m = u.match(/tiktok\.com\/.*\/video\/(\d{8,25})/);
        if (m) return { platform: 'tiktok', id: m[1] };
        return { platform: null, id: null };
    }

    function detectYouTubeDuration(videoId) {
        return loadYouTubeAPI().then(YT => new Promise(resolve => {
            const holder = document.createElement('div');
            holder.style.cssText = 'position:fixed;left:-9999px;top:0;width:320px;height:180px';
            const inner = document.createElement('div');
            holder.appendChild(inner);
            document.body.appendChild(holder);
            let done = false;
            const finish = (val) => { if (done) return; done = true; try { p.destroy(); } catch (e) {} holder.remove(); resolve(val); };
            const p = new YT.Player(inner, {
                videoId, playerVars: { mute: 1, playsinline: 1 },
                events: {
                    onReady: () => {
                        let tries = 0;
                        const t = setInterval(() => {
                            const d = p.getDuration && p.getDuration();
                            if (d > 0) { clearInterval(t); finish(Math.round(d)); }
                            else if (++tries === 3) { try { p.mute(); p.playVideo(); } catch (e) {} }
                            else if (tries > 20) { clearInterval(t); finish(null); }
                        }, 400);
                    },
                    onError: () => finish(null)
                }
            });
            setTimeout(() => finish(null), 12000);
        }));
    }

    async function adminLoad(key) {
        const data = await rpc('pod_admin_overview', { p_key: key });
        state.admin.key = key;
        state.admin.data = data;
        try { sessionStorage.setItem(ADMIN_KEY, key); } catch (e) {}
        if (window.Rod2) Rod2.onAdminLogin(key);
        return data;
    }

    async function adminCall(name, args, okMsg) {
        try {
            const res = await rpc(name, Object.assign({ p_key: state.admin.key }, args));
            if (okMsg) showToast('Listo', okMsg);
            await adminLoad(state.admin.key);
            renderAdmin();
            loadPublicData().then(renderAll);
            return res;
        } catch (error) {
            if (errCode(error) === 'admin_invalido') adminLogout();
            showToast('Error', errMsg(error) + (ERRORS[errCode(error)] || isMissing(error) ? '' : ` (${esc(error.message || '')})`), 'error');
            return null;
        }
    }

    function adminLogout(fromRod2) {
        state.admin.key = null; state.admin.data = null;
        try { sessionStorage.removeItem(ADMIN_KEY); } catch (e) {}
        renderAdmin();
        if (!fromRod2 && window.Rod2) Rod2.onAdminLogout();
    }

    const inputCls = 'w-full px-3 py-2 rounded-lg bg-rod-navy border border-rod-gold/40 text-white text-sm placeholder-gray-500 focus:outline-none focus:border-rod-goldLight';

    function renderAdmin() {
        const root = $('pod-admin-root');
        if (!root) return;
        if (!state.admin.data) {
            root.innerHTML = `
                <form id="pod-admin-login" class="card-glass rounded-2xl p-6 max-w-md space-y-3">
                    <h3 class="font-bold text-lg text-white">🔐 Acceso administrativo</h3>
                    <p class="text-xs text-gray-400">Ingresá la contraseña de administración. La sesión queda abierta en esta pestaña (en toda la página) hasta que salgas o la cierres.</p>
                    <input type="password" name="key" required autocomplete="current-password" placeholder="Contraseña de administración" class="${inputCls}">
                    <button class="w-full gold-gradient text-rod-navy font-bold py-2.5 rounded-xl">Entrar</button>
                </form>`;
            $('pod-admin-login').addEventListener('submit', async e => {
                e.preventDefault();
                const btn = e.target.querySelector('button');
                btn.disabled = true;
                try { await adminLoad(e.target.key.value); renderAdmin(); }
                catch (error) { showToast('Acceso denegado', errMsg(error), 'error'); }
                btn.disabled = false;
            });
            return;
        }
        const d = state.admin.data;
        const tabs = [['actividades', 'Actividades'], ['revisiones', `Revisiones${d.stats.pending ? ` (${d.stats.pending})` : ''}`], ['tienda', 'Premios'], ['canjes', `Canjes${d.stats.to_deliver ? ` (${d.stats.to_deliver})` : ''}`], ['ciudadanos', 'Saldos y claves'], ['ajustes', 'Ajustes']]
            .concat(window.Rod2 ? Rod2.ADMIN_TABS : []);
        root.innerHTML = `
            <div class="grid grid-cols-2 md:grid-cols-4 gap-3">
                ${[['Billeteras', d.stats.wallets], ['POD en circulación', Number(d.stats.circulating).toLocaleString('es-UY')], ['Revisiones pendientes', d.stats.pending], ['Canjes por entregar', d.stats.to_deliver]].map(([k, v]) => `
                <div class="card-glass rounded-xl p-4"><div class="text-[11px] uppercase text-rod-goldLight font-bold">${k}</div><div class="text-2xl font-mono font-bold text-white">${v}</div></div>`).join('')}
            </div>
            <div class="flex flex-wrap items-center gap-2 border-b border-rod-gold/30 pb-2">
                ${tabs.map(([k, t]) => `<button type="button" data-atab="${k}" class="px-3 py-1.5 rounded-lg text-sm ${state.admin.tab === k ? 'bg-rod-gold text-rod-navy font-bold' : 'text-gray-200 hover:text-rod-goldLight'}">${t}</button>`).join('')}
                <button type="button" id="pod-admin-out" class="ml-auto text-xs text-red-300 border border-red-400/30 px-3 py-1.5 rounded-lg">Salir del modo admin</button>
            </div>
            <div id="pod-admin-tab"></div>`;
        root.querySelectorAll('[data-atab]').forEach(b => b.addEventListener('click', () => { state.admin.tab = b.dataset.atab; renderAdmin(); }));
        $('pod-admin-out').addEventListener('click', () => adminLogout());
        const tab = $('pod-admin-tab');
        const native = { actividades: adminActivities, revisiones: adminReviews, tienda: adminRewards, canjes: adminRedemptions, ciudadanos: adminCitizens, ajustes: adminSettings };
        if (native[state.admin.tab]) native[state.admin.tab](tab, d);
        else if (window.Rod2) Rod2.renderAdminTab(state.admin.tab, tab);
    }

    function adminActivities(tab, d) {
        const editId = state.admin.editActivity || null;
        const a = (editId && d.activities.find(x => x.id === editId)) || { kind: 'video', platform: 'youtube', reward: 10, active: true };
        tab.innerHTML = `
            <div class="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                <form id="pod-act-form" class="xl:col-span-5 card-glass rounded-2xl p-5 space-y-3">
                    <h3 class="font-bold text-white">${editId ? `Editar actividad #${editId}` : 'Publicar actividad'}</h3>
                    <div class="grid grid-cols-2 gap-3">
                        <label class="text-xs text-gray-300">Tipo
                            <select name="kind" class="${inputCls}">
                                <option value="video" ${a.kind === 'video' ? 'selected' : ''}>Video (ver)</option>
                                <option value="comentario" ${a.kind === 'comentario' ? 'selected' : ''}>Comentario externo</option>
                                <option value="desafio" ${a.kind === 'desafio' ? 'selected' : ''}>Desafío / actividad especial</option>
                            </select></label>
                        <label class="text-xs text-gray-300">Plataforma
                            <select name="platform" class="${inputCls}">
                                <option value="youtube" ${a.platform === 'youtube' ? 'selected' : ''}>YouTube</option>
                                <option value="tiktok" ${a.platform === 'tiktok' ? 'selected' : ''}>TikTok</option>
                                <option value="otro" ${a.platform === 'otro' ? 'selected' : ''}>Otra / ninguna</option>
                            </select></label>
                    </div>
                    <label class="block text-xs text-gray-300">Enlace del video o publicación
                        <input name="url" value="${esc(a.url || '')}" placeholder="https://www.youtube.com/watch?v=… o https://www.tiktok.com/@rod/video/…" class="${inputCls}"></label>
                    <div class="text-[11px] text-gray-400" id="pod-act-detect">${a.video_id ? `ID detectado: <span class="font-mono">${esc(a.video_id)}</span>` : 'Pegá el enlace y se detecta el ID automáticamente.'}</div>
                    <label class="block text-xs text-gray-300">Título
                        <input name="title" required minlength="3" maxlength="120" value="${esc(a.title || '')}" class="${inputCls}"></label>
                    <label class="block text-xs text-gray-300">Instrucciones / descripción
                        <textarea name="description" rows="3" maxlength="1500" class="${inputCls}">${esc(a.description || '')}</textarea></label>
                    <div class="grid grid-cols-2 gap-3">
                        <label class="text-xs text-gray-300">Recompensa (POD)
                            <input name="reward" type="number" min="0" max="1000" value="${a.reward ?? 0}" class="${inputCls}"></label>
                        <label class="text-xs text-gray-300">Duración (seg.)
                            <div class="flex gap-1"><input name="duration" type="number" min="10" max="36000" value="${a.duration_seconds || ''}" class="${inputCls}"><button type="button" id="pod-act-dur" class="px-2 rounded-lg bg-rod-slate border border-rod-gold/30 text-xs whitespace-nowrap">Detectar</button></div></label>
                    </div>
                    <label class="block text-xs text-gray-300">Código de validación <span class="text-gray-500">(se publica en el video, no en la web)</span>
                        <input name="code" maxlength="40" value="${esc(a.code || '')}" placeholder="Ej: MATE2026" class="${inputCls} font-mono"></label>
                    <label class="flex items-center gap-2 text-sm text-gray-200"><input type="checkbox" name="active" ${a.active ? 'checked' : ''} class="accent-rod-gold"> Visible para los ciudadanos</label>
                    <p class="text-[11px] text-gray-400">Sugerido: video de YouTube completo 10 POD · comentario externo 5 POD (con revisión) · desafío 20 POD. Videos: se cobran al volver a ROD cuando pasó la duración; si cargás un código, mostralo al final del video.</p>
                    <div class="flex gap-2">
                        <button class="flex-1 gold-gradient text-rod-navy font-bold py-2.5 rounded-xl">${editId ? 'Guardar cambios' : 'Publicar'}</button>
                        ${editId ? '<button type="button" id="pod-act-new" class="px-4 rounded-xl bg-rod-slate border border-rod-gold/30 text-sm">Nueva</button>' : ''}
                    </div>
                </form>
                <div class="xl:col-span-7 space-y-2">
                    ${d.activities.length === 0 ? '<p class="text-sm text-gray-400">Todavía no hay actividades.</p>' : d.activities.map(x => `
                    <div class="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-rod-navy/70 border ${x.active ? 'border-rod-gold/20' : 'border-white/5 opacity-60'}">
                        <div class="min-w-0 flex-1">
                            <div class="text-sm text-white truncate">${esc(x.title)}</div>
                            <div class="text-[11px] text-gray-400">#${x.id} · ${esc(PLATFORM_LABEL[x.platform])} · ${esc(KIND_LABEL[x.kind])} · ${x.reward} POD${x.duration_seconds ? ` · ${x.duration_seconds}s` : ''}${x.code ? ` · código <span class="font-mono">${esc(x.code)}</span>` : ''}${x.active ? '' : ' · oculta'}</div>
                        </div>
                        <button type="button" data-edit-act="${x.id}" class="text-xs px-3 py-1.5 rounded-lg bg-rod-slate border border-rod-gold/30">Editar</button>
                    </div>`).join('')}
                </div>
            </div>`;
        const f = $('pod-act-form');
        const detect = () => {
            const p = parseVideoUrl(f.url.value);
            if (p.platform && f.kind.value === 'video') f.platform.value = p.platform;
            $('pod-act-detect').innerHTML = p.id ? `ID detectado (${p.platform}): <span class="font-mono">${esc(p.id)}</span>` : (f.url.value ? 'No se reconoció un video de YouTube o TikTok en el enlace.' : 'Pegá el enlace y se detecta el ID automáticamente.');
            return p;
        };
        f.url.addEventListener('input', detect);
        $('pod-act-dur').addEventListener('click', async () => {
            const p = detect();
            if (p.platform !== 'youtube') { showToast('Duración', 'Solo se detecta en videos de YouTube.', 'error'); return; }
            $('pod-act-dur').textContent = '…';
            const secs = await detectYouTubeDuration(p.id);
            $('pod-act-dur').textContent = 'Detectar';
            if (secs) f.duration.value = secs; else showToast('Duración', 'No se pudo detectar. Escribila a mano (en segundos).', 'error');
        });
        if ($('pod-act-new')) $('pod-act-new').addEventListener('click', () => { state.admin.editActivity = null; renderAdmin(); });
        tab.querySelectorAll('[data-edit-act]').forEach(b => b.addEventListener('click', () => { state.admin.editActivity = Number(b.dataset.editAct); renderAdmin(); }));
        f.addEventListener('submit', async e => {
            e.preventDefault();
            const p = parseVideoUrl(f.url.value);
            const url = f.url.value.trim();
            if (url && !/^https:\/\//i.test(url)) { showToast('Enlace inválido', 'El enlace debe empezar con https://', 'error'); return; }
            const res = await adminCall('pod_admin_save_activity', {
                p_id: editId, p_kind: f.kind.value, p_platform: f.platform.value, p_title: f.title.value,
                p_description: f.description.value, p_url: url || null,
                p_video_id: p.platform === f.platform.value ? p.id : null,
                p_duration: f.duration.value ? parseInt(f.duration.value, 10) : null,
                p_reward: parseInt(f.reward.value || '0', 10), p_code: f.code.value || null, p_active: f.active.checked
            }, editId ? 'Actividad actualizada.' : 'Actividad publicada.');
            if (res) { state.admin.editActivity = null; renderAdmin(); }
        });
    }

    function adminReviews(tab, d) {
        const subs = d.submissions;
        tab.innerHTML = subs.length === 0 ? '<p class="text-sm text-gray-400">No hay participaciones enviadas.</p>' : `
            <div class="space-y-2">${subs.map(s => `
                <div class="px-4 py-3 rounded-xl bg-rod-navy/70 border ${s.status === 'pendiente' ? 'border-amber-400/40' : 'border-rod-gold/10 opacity-75'} space-y-1.5">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div class="text-sm"><span class="font-mono font-bold text-rod-goldLight">${esc(s.alias)}</span> <span class="text-gray-400">→</span> <span class="text-white">${esc(s.title)}</span> <span class="text-[11px] text-gray-400">(${esc(KIND_LABEL[s.kind])} · ${s.reward} POD)</span></div>
                        <span class="text-[11px] text-gray-400">${fmtDate(s.created_at)}</span>
                    </div>
                    <div class="text-xs text-gray-300">Usuario externo: <span class="font-mono text-white">${esc(s.external_user || '—')}</span>
                        ${s.code_ok === null ? '' : s.code_ok ? ' · <span class="text-emerald-300 font-bold">código correcto</span>' : ' · <span class="text-red-300 font-bold">código incorrecto</span>'}
                        ${safeUrl(s.url) ? ` · <a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer" class="underline text-rod-goldLight">ver publicación</a>` : ''}</div>
                    ${s.proof ? `<div class="text-xs text-gray-300 bg-black/20 rounded-lg px-3 py-2 whitespace-pre-line break-words">${esc(s.proof)}</div>` : ''}
                    ${s.status === 'pendiente' ? `
                    <div class="flex gap-2 pt-1">
                        <button type="button" data-review="${s.id}" data-ok="1" class="text-xs px-3 py-1.5 rounded-lg bg-emerald-600/80 text-white font-bold">Aprobar y acreditar</button>
                        <button type="button" data-review="${s.id}" data-ok="0" class="text-xs px-3 py-1.5 rounded-lg bg-red-700/70 text-white">Rechazar</button>
                    </div>` : `<div class="text-[11px] ${s.status === 'aprobada' ? 'text-emerald-300' : 'text-red-300'}">${esc(s.status)}${s.reviewed_at ? ` · ${fmtDate(s.reviewed_at)}` : ''}</div>`}
                </div>`).join('')}</div>`;
        tab.querySelectorAll('[data-review]').forEach(b => b.addEventListener('click', () => {
            b.disabled = true;
            adminCall('pod_admin_review', { p_submission: Number(b.dataset.review), p_approve: b.dataset.ok === '1' }, b.dataset.ok === '1' ? 'Participación aprobada y POD acreditados.' : 'Participación rechazada.');
        }));
    }

    function adminRewards(tab, d) {
        const editId = state.admin.editReward || null;
        const r = (editId && d.rewards.find(x => x.id === editId)) || { category: 'basica', icon: '🏅', active: true, physical: false, sort: 0 };
        tab.innerHTML = `
            <div class="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                <form id="pod-rw-form" class="xl:col-span-5 card-glass rounded-2xl p-5 space-y-3">
                    <h3 class="font-bold text-white">${editId ? `Editar premio #${editId}` : 'Nuevo premio'}</h3>
                    <div class="grid grid-cols-4 gap-3">
                        <label class="text-xs text-gray-300">Ícono<input name="icon" maxlength="8" value="${esc(r.icon)}" class="${inputCls} text-center text-xl"></label>
                        <label class="col-span-3 text-xs text-gray-300">Nombre<input name="name" required minlength="2" maxlength="80" value="${esc(r.name || '')}" class="${inputCls}"></label>
                    </div>
                    <label class="block text-xs text-gray-300">Qué recibe el ciudadano<textarea name="description" rows="2" maxlength="400" class="${inputCls}">${esc(r.description || '')}</textarea></label>
                    <div class="grid grid-cols-3 gap-3">
                        <label class="text-xs text-gray-300">Costo (POD)<input name="cost" type="number" min="1" required value="${r.cost || ''}" class="${inputCls}"></label>
                        <label class="text-xs text-gray-300">Categoría
                            <select name="category" class="${inputCls}">${Object.keys(CAT).map(k => `<option value="${k}" ${r.category === k ? 'selected' : ''}>${CAT[k][0]}</option>`).join('')}</select></label>
                        <label class="text-xs text-gray-300">Orden<input name="sort" type="number" value="${r.sort || 0}" class="${inputCls}"></label>
                    </div>
                    <div class="grid grid-cols-2 gap-3">
                        <label class="text-xs text-gray-300">Stock <span class="text-gray-500">(vacío = ilimitado)</span><input name="stock" type="number" min="0" value="${r.stock ?? ''}" class="${inputCls}"></label>
                        <label class="text-xs text-gray-300">Vigencia en días <span class="text-gray-500">(vacío = permanente)</span><input name="duration" type="number" min="1" value="${r.duration_days ?? ''}" class="${inputCls}"></label>
                    </div>
                    <label class="flex items-center gap-2 text-sm text-gray-200"><input type="checkbox" name="physical" ${r.physical ? 'checked' : ''} class="accent-rod-gold"> Premio físico (requiere entrega manual)</label>
                    <label class="flex items-center gap-2 text-sm text-gray-200"><input type="checkbox" name="active" ${r.active ? 'checked' : ''} class="accent-rod-gold"> Visible en la tienda</label>
                    <div class="flex gap-2">
                        <button class="flex-1 gold-gradient text-rod-navy font-bold py-2.5 rounded-xl">${editId ? 'Guardar cambios' : 'Agregar premio'}</button>
                        ${editId ? '<button type="button" id="pod-rw-new" class="px-4 rounded-xl bg-rod-slate border border-rod-gold/30 text-sm">Nuevo</button>' : ''}
                    </div>
                </form>
                <div class="xl:col-span-7 space-y-2">${d.rewards.map(x => `
                    <div class="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-rod-navy/70 border ${x.active ? 'border-rod-gold/20' : 'border-white/5 opacity-60'}">
                        <span class="text-2xl">${esc(x.icon)}</span>
                        <div class="min-w-0 flex-1">
                            <div class="text-sm text-white truncate">${esc(x.name)}</div>
                            <div class="text-[11px] text-gray-400">${x.cost} POD · ${esc(CAT[x.category][0])}${x.stock !== null ? ` · stock ${x.stock}` : ''}${x.duration_days ? ` · ${x.duration_days} días` : ''}${x.physical ? ' · físico' : ''}${x.active ? '' : ' · oculto'}</div>
                        </div>
                        <button type="button" data-edit-rw="${x.id}" class="text-xs px-3 py-1.5 rounded-lg bg-rod-slate border border-rod-gold/30">Editar</button>
                    </div>`).join('')}</div>
            </div>`;
        if ($('pod-rw-new')) $('pod-rw-new').addEventListener('click', () => { state.admin.editReward = null; renderAdmin(); });
        tab.querySelectorAll('[data-edit-rw]').forEach(b => b.addEventListener('click', () => { state.admin.editReward = Number(b.dataset.editRw); renderAdmin(); }));
        const f = $('pod-rw-form');
        f.addEventListener('submit', async e => {
            e.preventDefault();
            const res = await adminCall('pod_admin_save_reward', {
                p_id: editId, p_name: f.name.value, p_description: f.description.value, p_cost: parseInt(f.cost.value, 10),
                p_category: f.category.value, p_icon: f.icon.value, p_stock: f.stock.value === '' ? null : parseInt(f.stock.value, 10),
                p_physical: f.physical.checked, p_duration_days: f.duration.value === '' ? null : parseInt(f.duration.value, 10),
                p_active: f.active.checked, p_sort: parseInt(f.sort.value || '0', 10)
            }, editId ? 'Premio actualizado.' : 'Premio agregado.');
            if (res) { state.admin.editReward = null; renderAdmin(); }
        });
    }

    function adminRedemptions(tab, d) {
        tab.innerHTML = d.redemptions.length === 0 ? '<p class="text-sm text-gray-400">Todavía no hay canjes.</p>' : `
            <div class="space-y-2">${d.redemptions.map(x => `
                <div class="flex flex-wrap items-center gap-3 px-3 py-2.5 rounded-xl bg-rod-navy/70 border ${x.status === 'pendiente' ? 'border-amber-400/40' : 'border-rod-gold/10'}">
                    <span class="text-2xl">${esc(x.icon)}</span>
                    <div class="min-w-0 flex-1">
                        <div class="text-sm text-white"><span class="font-mono text-rod-goldLight">${esc(x.alias)}</span> · ${esc(x.name)}</div>
                        <div class="text-[11px] text-gray-400">#${x.id} · ${x.cost} POD · ${fmtDate(x.created_at)}${x.physical ? ' · físico' : ''}</div>
                    </div>
                    ${x.status === 'cancelado' ? '<span class="text-xs text-red-300">Cancelado (reembolsado)</span>' : `
                    <select data-red="${x.id}" class="px-2 py-1.5 rounded-lg bg-rod-navy border border-rod-gold/40 text-sm text-white">
                        ${['pendiente', 'entregado', 'cancelado'].map(s => `<option value="${s}" ${x.status === s ? 'selected' : ''}>${s === 'cancelado' ? 'cancelar y reembolsar' : s}</option>`).join('')}
                    </select>`}
                </div>`).join('')}</div>`;
        tab.querySelectorAll('[data-red]').forEach(sel => sel.addEventListener('change', () => {
            if (sel.value === 'cancelado' && !confirm('¿Cancelar el canje y devolver los POD al ciudadano?')) { renderAdmin(); return; }
            adminCall('pod_admin_set_redemption', { p_id: Number(sel.dataset.red), p_status: sel.value }, 'Canje actualizado.');
        }));
    }

    function adminCitizens(tab) {
        tab.innerHTML = `
            <div class="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                <form id="pod-adj-form" class="card-glass rounded-2xl p-5 space-y-3">
                    <h3 class="font-bold text-white">Ajuste manual de saldo</h3>
                    <p class="text-[11px] text-gray-400">Para premios de concursos, ceremonias mensuales o correcciones. Queda registrado en el historial del ciudadano.</p>
                    <input name="alias" required placeholder="APODO" class="${inputCls} font-mono uppercase">
                    <input name="amount" type="number" required placeholder="Monto (negativo para descontar)" class="${inputCls}">
                    <input name="reason" maxlength="120" required placeholder="Motivo (visible para el ciudadano)" class="${inputCls}">
                    <button class="w-full gold-gradient text-rod-navy font-bold py-2.5 rounded-xl">Aplicar ajuste</button>
                </form>
                <form id="pod-reset-form" class="card-glass rounded-2xl p-5 space-y-3">
                    <h3 class="font-bold text-white">Nueva clave de billetera</h3>
                    <p class="text-[11px] text-gray-400">Si un ciudadano perdió su clave (o alguien activó su billetera sin permiso), generá una clave nueva. La anterior deja de funcionar y el saldo se conserva. Entregásela solo a la persona dueña del apodo.</p>
                    <input name="alias" required placeholder="APODO" class="${inputCls} font-mono uppercase">
                    <button class="w-full bg-rod-slate border border-rod-gold/40 text-white font-semibold py-2.5 rounded-xl">Generar clave nueva</button>
                    <div id="pod-reset-out"></div>
                </form>
            </div>`;
        $('pod-adj-form').addEventListener('submit', async e => {
            e.preventDefault();
            const f = e.target;
            const res = await adminCall('pod_admin_adjust', { p_alias: f.alias.value, p_amount: parseInt(f.amount.value, 10), p_reason: f.reason.value });
            if (res) showToast('Ajuste aplicado', `Nuevo saldo de ${f.alias.value.toUpperCase()}: ${fmtPod(res.balance)}.`);
        });
        $('pod-reset-form').addEventListener('submit', async e => {
            e.preventDefault();
            const f = e.target;
            if (!confirm(`¿Generar una clave nueva para ${f.alias.value.toUpperCase()}? La anterior dejará de funcionar.`)) return;
            const alias = f.alias.value;
            const res = await adminCall('pod_admin_reset_wallet', { p_alias: alias });
            if (res) showTokenModal(res.token, res.alias, 'Clave nueva generada');
        });
    }

    function adminSettings(tab, d) {
        tab.innerHTML = `
            <form id="pod-cfg-form" class="card-glass rounded-2xl p-5 space-y-3 max-w-md">
                <h3 class="font-bold text-white">Reglas generales</h3>
                <label class="block text-xs text-gray-300">Saldo inicial al activar la billetera (POD)
                    <input name="welcome" type="number" min="0" max="10000" value="${d.config.welcome_bonus}" class="${inputCls}"></label>
                <label class="block text-xs text-gray-300">Máximo de videos con recompensa por ciudadano y por día
                    <input name="limit" type="number" min="1" max="1000" value="${d.config.daily_video_limit}" class="${inputCls}"></label>
                <p class="text-[11px] text-gray-400">Las recompensas de cada actividad se editan en la pestaña Actividades. Cada actividad paga una sola vez por ciudadano.</p>
                <button class="w-full gold-gradient text-rod-navy font-bold py-2.5 rounded-xl">Guardar</button>
            </form>`;
        $('pod-cfg-form').addEventListener('submit', e => {
            e.preventDefault();
            adminCall('pod_admin_save_config', { p_welcome_bonus: parseInt(e.target.welcome.value, 10), p_daily_video_limit: parseInt(e.target.limit.value, 10) }, 'Reglas guardadas.');
        });
    }

    // ---------- Carga y render ----------
    async function loadPublicData() {
        const [acts, rw, bd, rk] = await Promise.allSettled([
            rpc('pod_activities', { p_token: state.token }),
            rpc('pod_rewards'),
            rpc('pod_badges'),
            rpc('pod_ranking')
        ]);
        if (acts.status === 'fulfilled') state.activities = acts.value || [];
        if (rw.status === 'fulfilled') state.rewards = rw.value || [];
        if (bd.status === 'fulfilled') state.badges = bd.value || [];
        if (rk.status === 'fulfilled') state.ranking = rk.value || [];
    }

    function renderAll() {
        renderWalletBadge();
        renderVideos();
        renderWallet();
        renderStore();
        if (typeof window.renderCitizenDirectory === 'function') window.renderCitizenDirectory();
        if (window.Rod2) Rod2.onWallet();
    }

    async function refreshAll() {
        await refreshMe();
        await loadPublicData();
        renderAll();
    }

    function onSection(id) {
        if (id === 'videos' || id === 'billetera' || id === 'tienda') refreshAll();
        if (id === 'admin') {
            if (!state.admin.data) {
                let k = null;
                try { k = sessionStorage.getItem(ADMIN_KEY); } catch (e) {}
                if (k) adminLoad(k).then(renderAdmin).catch(() => adminLogout());
            }
            renderAdmin();
        }
    }

    function init() {
        loadToken();
        renderAll();
        renderAdmin();
        if (window.db) refreshAll();
    }

    // API pública para index.html
    window.PodUI = {
        init, onSection, refreshAll, badgesFor, esc,
        get me() { return state.me; },
        get token() { return state.token; },
        get adminKey() { return state.admin.key; },
        linkWallet,
        forget() { setToken(null); state.me = null; renderAll(); renderWalletBadge(); },
        async adminLogin(key) { await adminLoad(key); renderAdmin(); },
        adminLogout,
        setAdminTab(t) { state.admin.tab = t; renderAdmin(); },
        onRegistered(res) {
            if (!res || !res.token) return;
            setToken(res.token);
            refreshAll();
            showTokenModal(res.token, res.alias, `¡Ciudadanía emitida! Recibiste ${fmtPod(res.balance)}`);
        }
    };
})();

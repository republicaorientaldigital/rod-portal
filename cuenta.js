// =====================================================================
// R.O.D. · Cuentas y foto de la cédula
// - Entrar con Google, Discord, etc. (solo aparecen los que estén activados
//   en Supabase → Authentication) o con apodo + contraseña.
// - La cuenta abre la ciudadanía de siempre: mismo POD, ropa y personaje.
// - Foto de la cédula: se recorta y achica acá (así pierde ubicación y datos
//   de la cámara). Los demás la ven recién cuando la administración la aprueba.
// Servidor: supabase-cuentas.sql
// =====================================================================
(function () {
    'use strict';
    const PROVIDERS = {
        google: ['Google', '<svg viewBox="0 0 48 48" class="w-5 h-5"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.2C12.4 13.7 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M47 24.6c0-1.6-.1-3.1-.4-4.6H24v9h12.9c-.6 3-2.2 5.5-4.8 7.2l7.7 6C44.3 38 47 31.9 47 24.6z"/><path fill="#FBBC05" d="M10.5 28.6a14.5 14.5 0 010-9.2l-7.9-6.2a24 24 0 000 21.6l7.9-6.2z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.4-4.9 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-7.9 6.2C6.5 42.6 14.6 48 24 48z"/></svg>'],
        discord: ['Discord', '🎮'], facebook: ['Facebook', '📘'], twitch: ['Twitch', '📺'], github: ['GitHub', '🐙'], azure: ['Microsoft', '🪟'],
        apple: ['Apple', '🍎'], twitter: ['X (Twitter)', '✖️'], spotify: ['Spotify', '🎵']
    };
    const PHOTO_LOCAL = 'rod_cedula_photo_v1', PENDING_LINK = 'rod_link_pending_v1';
    const ERR = {
        contrasena_invalida: 'La contraseña tiene que tener al menos 8 caracteres (máximo 72).', contrasena_actual: 'La contraseña actual no es correcta.',
        cuenta_de_otro_ciudadano: 'Esa cuenta ya está vinculada a otro ciudadano.', foto_invalida: 'La foto no se pudo procesar. Probá con otra.',
        foto_limite: 'Llegaste al máximo de 5 fotos por día. Probá mañana.', billetera_invalida: 'Tu sesión venció. Volvé a entrar.', sin_sesion: 'La sesión de la cuenta venció. Probá de nuevo.'
    };
    const st = { status: null, enabled: null, photos: new Map(), installed: true, busy: false };
    const $ = id => document.getElementById(id);
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const token = () => (window.PodUI && PodUI.token) || null;
    const me = () => (window.PodUI && PodUI.me) || null;
    const toast = (t, m, k) => window.showToast && showToast(t, m, k);
    const missing = e => !!e && (e.code === 'PGRST202' || e.code === '42883' || /Could not find the function/i.test(e.message || ''));
    function errMsg(e) {
        if (missing(e)) return 'Esta función todavía se está activando en el servidor. Probá más tarde.';
        const k = Object.keys(ERR).find(k => String((e && e.message) || '').includes(k));
        return k ? ERR[k] : 'No se pudo conectar con el servidor. Intentá de nuevo.';
    }
    async function rpc(name, args) {
        if (!window.db) throw { message: 'sin_conexion' };
        const { data, error } = await db.rpc(name, args || {});
        if (error) { if (missing(error)) st.installed = false; throw error; }
        return data;
    }
    const inp = 'w-full px-4 py-3 rounded-xl bg-rod-navy border border-rod-gold/40 text-white placeholder-gray-500 focus:outline-none focus:border-rod-goldLight';
    const gold = 'gold-gradient text-rod-navy font-bold rounded-xl hover:opacity-95 disabled:opacity-50';
    const dark = 'bg-rod-slate border border-rod-gold/40 text-white font-semibold rounded-xl hover:bg-rod-slate/80 disabled:opacity-50';

    // ---------- Ventana ----------
    function modal(html) {
        close();
        const w = document.createElement('div');
        w.id = 'cta-modal'; w.setAttribute('role', 'dialog'); w.setAttribute('aria-modal', 'true');
        w.className = 'fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/75 backdrop-blur-sm p-3 overflow-y-auto';
        w.innerHTML = `<div class="relative w-full max-w-md card-glass rounded-2xl p-5 sm:p-7 my-6 bg-rod-blue/95">
            <button type="button" data-x class="absolute top-3 right-3 w-9 h-9 rounded-lg bg-rod-navy/80 border border-rod-gold/30 text-gray-200 hover:text-rod-goldLight" aria-label="Cerrar">✕</button>${html}</div>`;
        w.addEventListener('click', e => { if (e.target.closest('[data-x]')) close(); });
        document.body.appendChild(w); document.body.style.overflow = 'hidden';
        return w;
    }
    function close() { const m = $('cta-modal'); if (m) { m.remove(); document.body.style.overflow = ''; } }
    document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });

    // ---------- Proveedores activados ----------
    async function providers() {
        if (st.enabled) return st.enabled;
        try {
            const r = await fetch(`${window.ROD_SB.url}/auth/v1/settings`, { headers: { apikey: window.ROD_SB.key } });
            const ext = (await r.json()).external || {};
            st.enabled = Object.keys(PROVIDERS).filter(p => ext[p]);
        } catch (e) { return []; }
        return st.enabled;
    }
    async function oauth(provider) {
        try { sessionStorage.setItem(PENDING_LINK, provider); } catch (e) { }
        const { error } = await db.auth.signInWithOAuth({ provider, options: { redirectTo: location.origin + location.pathname } });
        if (error) toast('No se pudo entrar', 'Ese método no está disponible ahora.', 'error');
    }
    function providerBtns(list, verb) {
        return list.map(p => `<button type="button" data-oauth="${p}" class="w-full flex items-center justify-center gap-3 py-3 rounded-xl bg-white text-gray-800 font-semibold hover:bg-gray-100"><span class="text-lg leading-none">${PROVIDERS[p][1]}</span>${verb} ${PROVIDERS[p][0]}</button>`).join('');
    }
    const bindOauth = root => root.querySelectorAll('[data-oauth]').forEach(b => b.addEventListener('click', () => oauth(b.dataset.oauth)));

    // ---------- Entrar ----------
    async function open() {
        if (token() && me()) return account();
        const alias = (() => { try { return localStorage.getItem(window.MY_CITIZEN_KEY) || ''; } catch (e) { return ''; } })();
        if (!st.installed) { navigateTo('billetera'); toast('Entrá con tu clave', 'Pegá tu clave de billetera. El acceso con Google y contraseña llega muy pronto.'); return; }
        const m = modal(`<div class="space-y-5">
            <div class="text-center space-y-1"><h3 class="font-serif text-2xl font-bold text-white">Entrá a ROD</h3><p class="text-sm text-gray-300">Tu cédula, tus POD, tu ropa y tu ciudad en cualquier dispositivo.</p></div>
            <div id="cta-prov" class="space-y-2"></div>
            <form id="cta-login" class="space-y-3">
                <label class="block text-sm text-gray-200">Apodo<input name="alias" required maxlength="22" value="${esc(alias)}" autocomplete="username" autocapitalize="characters" class="${inp} mt-1 font-mono uppercase"></label>
                <label class="block text-sm text-gray-200">Contraseña<input name="pass" type="password" required autocomplete="current-password" class="${inp} mt-1"></label>
                <p id="cta-err" role="alert" class="hidden text-sm text-red-300"></p>
                <button class="w-full ${gold} py-3">Entrar</button>
            </form>
            <div class="grid grid-cols-2 gap-2 text-sm">
                <button type="button" id="cta-new" class="${dark} py-2.5">Crear ciudadanía</button>
                <button type="button" id="cta-key" class="${dark} py-2.5">Tengo una clave</button>
            </div>
            <p class="text-xs text-gray-400">¿Ya sos ciudadano y no tenés contraseña? Entrá con tu clave de billetera y creala en «Mi cuenta». ¿Perdiste la clave? Pedile una nueva a la administración. <a href="privacidad.html" class="underline text-rod-goldLight">Cómo cuidamos tus datos</a>.</p></div>`);
        $('cta-new').onclick = () => { close(); navigateTo('ciudadania'); $('citizen-alias').focus(); };
        $('cta-key').onclick = () => { close(); navigateTo('billetera'); };
        const f = $('cta-login');
        f.addEventListener('submit', async e => {
            e.preventDefault();
            const btn = f.querySelector('button'), er = $('cta-err'); btn.disabled = true; er.classList.add('hidden');
            const fail = t => { er.textContent = t; er.classList.remove('hidden'); };
            try {
                const r = await rpc('rod_login', { p_alias: f.alias.value, p_pass: f.pass.value });
                if (r.error) fail(r.error === 'bloqueado' ? 'Demasiados intentos. Esperá 15 minutos y probá de nuevo.' : 'El apodo o la contraseña no coinciden.');
                else { await enter(r); close(); }
            } catch (x) { fail(errMsg(x)); }
            btn.disabled = false;
        });
        const list = await providers();
        if (!$('cta-prov') || !m.isConnected) return;
        if (list.length) { $('cta-prov').innerHTML = providerBtns(list, 'Entrar con') + '<div class="flex items-center gap-3 text-xs text-gray-400 pt-2"><span class="flex-1 h-px bg-white/15"></span>o con tu apodo<span class="flex-1 h-px bg-white/15"></span></div>'; bindOauth(m); }
    }
    async function enter(r) {
        await PodUI.linkWallet(r.token);
        if (window.Rod2) Rod2.onWallet();
        await refresh();
        selectMine();
    }
    function selectMine() {
        const m = me(), c = m && rodCitizensList().find(x => x.num === m.num);
        if (c && window.rodSelectCitizen) rodSelectCitizen(c.id);
    }

    // ---------- Vuelta desde Google y otros ----------
    async function afterOAuth(session) {
        const provider = (session.user.app_metadata && session.user.app_metadata.provider) || 'google';
        const name = (PROVIDERS[provider] || [provider])[0];
        try {
            const r = await rpc('rod_account_login');
            if (r.linked) {
                if (!token() || !me() || me().num !== r.num) await enter(r);
                else rpc('rod_logout', { p_token: r.token }).catch(() => { });
                toast('Sesión iniciada', `Entraste con ${name}.`); return;
            }
            if (token()) {
                await rpc('rod_account_link', { p_token: token(), p_provider: provider });
                await refresh(); toast('Cuenta vinculada', `Desde ahora podés entrar con ${name}.`); return;
            }
            const m = modal(`<div class="space-y-4 text-center"><div class="text-4xl">🪪</div><h3 class="font-serif text-2xl font-bold text-white">Falta tu ciudadanía</h3>
                <p class="text-sm text-gray-300">Tu cuenta de ${esc(name)} está lista. Elegí un apodo para crear tu cédula, o vinculá la que ya tenés. Queda unida a esta cuenta sola.</p>
                <button type="button" id="cta-n" class="w-full ${gold} py-3">Crear mi ciudadanía</button><button type="button" id="cta-h" class="w-full ${dark} py-3">Ya tengo una</button></div>`);
            m.querySelector('#cta-n').onclick = () => { close(); navigateTo('ciudadania'); $('citizen-alias').focus(); };
            m.querySelector('#cta-h').onclick = () => { close(); navigateTo('billetera'); };
        } catch (e) { toast('No se pudo entrar', errMsg(e), 'error'); }
    }
    // Si hay una sesión de Google abierta sin ciudadano, se une apenas haya billetera
    async function linkIfPending() {
        if (!token() || !db) return;
        const { data } = await db.auth.getSession();
        if (!data.session) return;
        const p = (data.session.user.app_metadata || {}).provider || 'google';
        if (st.status && st.status.providers.includes(p)) return;
        try { await rpc('rod_account_link', { p_token: token(), p_provider: p }); await refresh(); toast('Cuenta vinculada', `Desde ahora podés entrar con ${(PROVIDERS[p] || [p])[0]}.`); } catch (e) { }
    }

    // ---------- Mi cuenta ----------
    async function account() {
        await refresh();
        if (!st.installed) { navigateTo('billetera'); return; }
        const s = st.status || { password: false, providers: [], is_key: true }, u = me();
        const m = modal(`<div class="space-y-5">
            <div class="flex items-center gap-4"><div class="w-16 h-16 rounded-xl overflow-hidden bg-rod-navy border-2 border-rod-gold/60 flex items-center justify-center text-2xl shrink-0">${myPhoto() ? `<img src="${esc(myPhoto())}" alt="" class="w-full h-full object-cover">` : '👤'}</div>
                <div class="min-w-0"><h3 class="font-mono text-xl font-bold text-white truncate">${esc(u ? u.alias : '')}</h3><p class="text-sm text-rod-goldLight font-mono">${u ? Number(u.balance).toLocaleString('es-UY') : 0} POD</p></div></div>
            <button type="button" id="cta-photo" class="w-full ${dark} py-2.5">📷 Foto de mi cédula</button>
            <div id="cta-links" class="space-y-2"></div>
            <form id="cta-pass" class="space-y-2 bg-rod-navy/60 rounded-xl p-4 border border-rod-gold/20">
                <div class="font-bold text-white text-sm">${s.password ? 'Cambiar contraseña' : 'Creá una contraseña'}</div>
                <p class="text-xs text-gray-400">${s.password ? 'Al cambiarla se cierran tus otras sesiones.' : 'Para entrar con tu apodo desde otro celular o computadora.'}</p>
                <input type="text" value="${esc(u ? u.alias : '')}" autocomplete="username" class="hidden" readonly>
                ${s.password && !s.is_key ? `<input name="cur" type="password" required autocomplete="current-password" placeholder="Contraseña actual" class="${inp}">` : ''}
                <input name="pass" type="password" required minlength="8" autocomplete="new-password" placeholder="Nueva, mínimo 8 caracteres" class="${inp}">
                <button class="w-full ${gold} py-2.5">Guardar contraseña</button></form>
            <button type="button" id="cta-out" class="w-full py-2.5 rounded-xl border border-red-400/40 text-red-200 hover:bg-red-950/40">Cerrar sesión</button></div>`);
        $('cta-photo').onclick = () => { close(); photoEditor(); };
        $('cta-out').onclick = logout;
        const f = $('cta-pass');
        f.addEventListener('submit', async e => {
            e.preventDefault(); const b = f.querySelector('button'); b.disabled = true;
            try { await rpc('rod_set_password', { p_token: token(), p_pass: f.pass.value, p_current: f.cur ? f.cur.value : null }); close(); toast('Contraseña guardada', 'Ya podés entrar con tu apodo y contraseña.'); refresh(); }
            catch (x) { toast('No se guardó', errMsg(x), 'error'); b.disabled = false; }
        });
        const list = await providers();
        if (!m.isConnected) return;
        const linked = s.providers || [];
        $('cta-links').innerHTML = linked.map(p => `<div class="flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-rod-navy/60 border border-emerald-400/30 text-sm text-gray-100"><span>✓ Entrás con ${esc((PROVIDERS[p] || [p])[0])}</span><button type="button" data-unlink="${esc(p)}" class="text-xs text-gray-300 underline">Desvincular</button></div>`).join('') + providerBtns(list.filter(p => !linked.includes(p)), 'Vincular');
        bindOauth(m);
        m.querySelectorAll('[data-unlink]').forEach(b => b.onclick = async () => {
            try { await rpc('rod_account_unlink', { p_token: token(), p_provider: b.dataset.unlink }); await db.auth.signOut({ scope: 'local' }); account(); } catch (x) { toast('Error', errMsg(x), 'error'); }
        });
    }
    async function logout() {
        const s = st.status || {};
        if (!s.password && !(s.providers || []).length && !confirm('Todavía no tenés contraseña ni cuenta vinculada: para volver a entrar vas a necesitar tu clave de billetera. ¿Cerrar sesión igual?')) return;
        try { await rpc('rod_logout', { p_token: token() }); } catch (e) { }
        try { await db.auth.signOut({ scope: 'local' }); } catch (e) { }
        try { localStorage.removeItem(PHOTO_LOCAL); } catch (e) { }
        st.status = null; PodUI.forget(); if (window.Rod2) Rod2.onWallet(); close(); chrome(); renderPhoto();
        toast('Sesión cerrada', 'Tu ciudadanía sigue guardada.');
    }
    async function refresh() {
        if (!token()) { st.status = null; chrome(); renderPhoto(); return; }
        try {
            st.status = await rpc('rod_account_status', { p_token: token() });
            const local = readLocal(), m = me();
            // foto elegida antes de que el servidor estuviera listo: se manda ahora
            if (!st.status.photo && local && m && local.num === m.num) { try { await rpc('rod_photo_save', { p_token: token(), p_data: local.data }); st.status.photo = { data: local.data, status: 'pendiente' }; localStorage.removeItem(PHOTO_LOCAL); } catch (e) { } }
        } catch (e) { st.status = null; }
        chrome(); renderPhoto();
    }
    function chrome() {
        const m = me();
        document.querySelectorAll('[data-account-btn]').forEach(b => { b.textContent = token() && m ? `👤 ${m.alias}` : 'Iniciar sesión'; });
    }

    // ---------- Foto ----------
    function readLocal() { try { return JSON.parse(localStorage.getItem(PHOTO_LOCAL) || 'null'); } catch (e) { return null; } }
    function myPhoto() {
        const p = st.status && st.status.photo;
        if (p && p.data) return p.data;
        const l = readLocal(), m = me();
        return l && m && l.num === m.num ? l.data : null;
    }
    async function photoOf(num) {
        if (!num) return null;
        const m = me();
        if (m && m.num === num && myPhoto()) return myPhoto();
        if (st.photos.has(num)) return st.photos.get(num);
        try { const d = await rpc('rod_photo', { p_num: num }); const ok = /^data:image\/(jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(d || '') ? d : null; st.photos.set(num, ok); return ok; } catch (e) { return null; }
    }
    async function renderPhoto() {
        const box = $('card-photo'); if (!box) return;
        const c = window.rodSelected && rodSelected(), m = me(), mine = !!(c && m && c.num === m.num);
        const btn = $('card-photo-btn'), note = $('card-photo-note');
        btn.classList.toggle('hidden', !mine);
        const p = mine && st.status && st.status.photo;
        const waiting = mine && myPhoto() && (!p || p.status === 'pendiente');
        note.classList.toggle('hidden', !waiting);
        btn.textContent = mine && myPhoto() ? '📷 Cambiar foto' : '📷 Subir foto';
        const d = c ? await photoOf(c.num) : null;
        const now = window.rodSelected && rodSelected();
        if ((now && now.num) !== (c && c.num)) return;
        let img = box.querySelector('img');
        if (d) { if (!img) { img = document.createElement('img'); img.className = 'absolute inset-0 w-full h-full object-cover'; box.appendChild(img); } img.alt = `Foto de ${c.alias}`; img.src = d; }
        else if (img) img.remove();
    }
    function photoEditor() {
        if (!token() || !me()) { open(); return; }
        const m = modal(`<div class="space-y-4"><h3 class="font-serif text-2xl font-bold text-white">Foto de tu cédula</h3>
            <canvas id="ph-c" width="320" height="320" class="block mx-auto w-64 h-64 rounded-2xl border-4 border-rod-gold bg-rod-navy cursor-grab" style="touch-action:none" aria-label="Vista previa de la foto"></canvas>
            <label class="flex items-center gap-3 text-sm text-gray-200">Zoom<input id="ph-z" type="range" min="1" max="4" step="0.01" value="1" class="flex-1 accent-rod-gold" disabled></label>
            <div class="grid grid-cols-2 gap-2"><label class="${dark} py-2.5 text-center text-sm cursor-pointer">Elegir foto<input id="ph-f" type="file" accept="image/*" class="sr-only"></label>
                <button type="button" id="ph-av" class="${dark} py-2.5 text-sm">Usar mi personaje</button></div>
            <label class="flex gap-2 text-xs text-gray-300"><input id="ph-ok" type="checkbox" class="mt-0.5 accent-rod-gold">La foto es mía o tengo permiso, y no muestra documentos, datos personales ni a menores.</label>
            <button type="button" id="ph-save" disabled class="w-full ${gold} py-3">Guardar foto</button>
            ${myPhoto() ? '<button type="button" id="ph-del" class="w-full text-sm text-red-200 underline">Quitar mi foto</button>' : ''}
            <p class="text-xs text-gray-400">Es opcional. Vos la ves enseguida; el resto, cuando la administración la aprueba. Si preferís no mostrar tu cara, usá tu personaje.</p></div>`);
        const cv = $('ph-c'), x = cv.getContext('2d'); let im = null, z = 1, px = 0, py = 0;
        const save = $('ph-save'), upd = () => { save.disabled = !(im && $('ph-ok').checked); };
        const draw = () => { x.fillStyle = '#0A1628'; x.fillRect(0, 0, 320, 320); if (!im) { x.fillStyle = '#9CA3AF'; x.font = '18px Inter,sans-serif'; x.textAlign = 'center'; x.fillText('Elegí una foto', 160, 165); return; }
            const s = Math.max(320 / im.width, 320 / im.height) * z, w = im.width * s, h = im.height * s; px = Math.min(0, Math.max(320 - w, px)); py = Math.min(0, Math.max(320 - h, py)); x.drawImage(im, px, py, w, h); };
        const use = i => { im = i; z = 1; const s = Math.max(320 / i.width, 320 / i.height); px = (320 - i.width * s) / 2; py = (320 - i.height * s) / 2; $('ph-z').disabled = false; $('ph-z').value = 1; draw(); upd(); };
        const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
        draw();
        $('ph-f').onchange = async e => { const f = e.target.files[0]; if (!f) return; const u = URL.createObjectURL(f); try { use(await load(u)); } catch (x) { toast('Foto', 'Ese archivo no se pudo abrir. Probá con un JPG o PNG.', 'error'); } setTimeout(() => URL.revokeObjectURL(u), 2000); };
        $('ph-av').onclick = async () => { const s = window.Rod2 && await Rod2.portrait(); if (s) { use(await load(s)); $('ph-ok').checked = true; upd(); } else toast('Personaje', 'No se pudo cargar tu personaje en este dispositivo.', 'error'); };
        $('ph-z').oninput = e => { const n = +e.target.value; px = 160 - (160 - px) * n / z; py = 160 - (160 - py) * n / z; z = n; draw(); };
        $('ph-ok').onchange = upd;
        let drag = null; cv.onpointerdown = e => { drag = [e.clientX, e.clientY]; cv.setPointerCapture(e.pointerId); };
        cv.onpointermove = e => { if (!drag || !im) return; const k = 320 / cv.clientWidth; px += (e.clientX - drag[0]) * k; py += (e.clientY - drag[1]) * k; drag = [e.clientX, e.clientY]; draw(); };
        cv.onpointerup = cv.onpointercancel = () => { drag = null; };
        const send = async data => {
            try { const r = await rpc('rod_photo_save', { p_token: token(), p_data: data }); if (st.status) st.status.photo = data ? { data, status: r.status } : null; try { localStorage.removeItem(PHOTO_LOCAL); } catch (e) { } toast(data ? 'Foto guardada' : 'Foto quitada', data ? 'Ya está en tu cédula. El resto la ve cuando se apruebe.' : 'Tu cédula vuelve a mostrar el avatar.'); }
            catch (e) {
                if (!missing(e)) { toast('No se guardó', errMsg(e), 'error'); return false; }
                try { data ? localStorage.setItem(PHOTO_LOCAL, JSON.stringify({ num: me().num, data })) : localStorage.removeItem(PHOTO_LOCAL); } catch (x) { }
                toast('Foto guardada acá', 'Por ahora queda solo en este navegador.');
            }
            close(); renderPhoto(); return true;
        };
        save.onclick = async () => { save.disabled = true; let q = 0.86, d; do { d = cv.toDataURL('image/jpeg', q); q -= 0.1; } while (d.length > 110000 && q > 0.2); if (!await send(d)) save.disabled = false; };
        const del = $('ph-del'); if (del) del.onclick = () => send('');
    }

    // ---------- Administración: fotos y ciudades ----------
    async function adminTab(el, key) {
        el.innerHTML = '<p class="text-sm text-gray-400">Cargando…</p>';
        let d; try { d = await rpc('rod_admin_photos', { p_key: key }); } catch (e) { el.innerHTML = `<div class="card-glass rounded-2xl p-6 text-sm text-gray-300">${missing(e) ? 'Se activa cuando ejecutes <span class="font-mono text-rod-goldLight">supabase-cuentas.sql</span> en Supabase.' : esc(errMsg(e))}</div>`; return; }
        el.innerHTML = `<h3 class="font-bold text-white mb-1">Fotos de cédula · ${d.pending} para revisar</h3><p class="text-xs text-gray-400 mb-3">Rechazá fotos de documentos, de menores, de otra persona o que no correspondan. Al rechazar, la foto se borra.</p>
            <div class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">${d.photos.map(p => `<div class="rounded-xl bg-rod-navy/70 border ${p.status === 'pendiente' ? 'border-amber-400/60' : 'border-rod-gold/20'} p-2 space-y-2"><img src="${esc(p.data)}" alt="Foto de ${esc(p.alias)}" class="w-full aspect-square object-cover rounded-lg"><div class="font-mono text-xs text-white truncate">${esc(p.alias)}</div>
                <div class="flex gap-1">${p.status === 'pendiente' ? `<button type="button" data-ok="${p.num}" class="flex-1 text-xs py-1.5 rounded-lg bg-emerald-600 text-white font-bold">Aprobar</button>` : '<span class="flex-1 text-xs py-1.5 text-emerald-300">Aprobada</span>'}<button type="button" data-no="${p.num}" class="flex-1 text-xs py-1.5 rounded-lg border border-red-400/50 text-red-200">Rechazar</button></div></div>`).join('') || '<p class="text-sm text-gray-400 col-span-full">No hay fotos.</p>'}</div>
            <h3 class="font-bold text-white mt-6 mb-2">Ciudades de ROD GAME</h3><div class="space-y-1.5">${d.cities.map(c => `<div class="flex items-center gap-3 px-3 py-2 rounded-xl bg-rod-navy/70 text-sm ${c.hidden ? 'opacity-50' : ''}"><span class="flex-1 truncate text-white">${esc(c.name)} <span class="text-gray-400">· ${esc(c.alias)} · ${Number(c.pop).toLocaleString('es-UY')} hab.</span></span><button type="button" data-city="${c.num}" data-h="${c.hidden ? '' : 1}" class="text-xs px-3 py-1.5 rounded-lg border border-rod-gold/40 text-gray-200">${c.hidden ? 'Mostrar' : 'Ocultar'}</button></div>`).join('') || '<p class="text-sm text-gray-400">Todavía no hay ciudades guardadas.</p>'}</div>`;
        const act = (sel, fn) => el.querySelectorAll(sel).forEach(b => b.onclick = async () => { b.disabled = true; try { await fn(b); st.photos.clear(); adminTab(el, key); } catch (e) { toast('Error', errMsg(e), 'error'); b.disabled = false; } });
        act('[data-ok]', b => rpc('rod_admin_photo_review', { p_key: key, p_num: +b.dataset.ok, p_ok: true }));
        act('[data-no]', b => rpc('rod_admin_photo_review', { p_key: key, p_num: +b.dataset.no, p_ok: false }));
        act('[data-city]', b => rpc('rod_admin_city_hide', { p_key: key, p_num: +b.dataset.city, p_hidden: !!b.dataset.h }));
    }

    async function onRegistered(pass) {
        if (pass) try { await rpc('rod_set_password', { p_token: token(), p_pass: pass }); } catch (e) { toast('Contraseña', 'Tu ciudadanía se creó, pero la contraseña no se guardó: ' + errMsg(e), 'error'); }
        await refresh(); linkIfPending();
    }
    function init() {
        chrome();
        refresh();
        if (!window.db) return;
        // sin supabase-cuentas.sql no se ofrece nada que vaya a fallar
        rpc('rod_photo', { p_num: 0 }).catch(() => { }).then(() => { if (!st.installed) { const p = $('citizen-pass'); if (p) p.parentElement.classList.add('hidden'); } });
        let returning = null; try { returning = sessionStorage.getItem(PENDING_LINK); } catch (e) { }
        const q = new URLSearchParams(location.search);
        if (q.get('error')) { history.replaceState(null, '', location.pathname); toast('No se inició sesión', 'Se canceló o el método no está disponible.', 'error'); try { sessionStorage.removeItem(PENDING_LINK); } catch (e) { } returning = null; }
        if (returning) db.auth.getSession().then(({ data }) => { try { sessionStorage.removeItem(PENDING_LINK); } catch (e) { } if (data.session) afterOAuth(data.session); });
    }
    window.RodCuenta = { init, open, account, refresh, chrome, renderPhoto, photoOf, photoEditor, adminTab, onRegistered, linkIfPending, _st: st };
})();

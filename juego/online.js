// =====================================================================
// ROD GAME · modo en línea (Supabase Realtime, sin servidor propio)
//
// - Una sala por departamento ("rodgame-z-<n>"): ahí se ven los
//   ciudadanos que están en el mismo departamento. Así cada jugador
//   recibe solo los mensajes de su zona (el plan gratuito de Supabase
//   tiene un límite de mensajes por mes).
// - Una sala general ("rodgame-lobby") solo con presencia: cuenta
//   cuántos hay en línea y dónde.
// - Posición 5 veces por segundo mientras te movés; quieto no manda nada
//   (cada 4 s un aviso de que seguís ahí).
// - Todo lo que llega se valida: nombres filtrados, ropa solo del catálogo
//   gratuito, números dentro del mapa. Nada de esto toca monedas ni POD.
// =====================================================================
const SUPABASE_URL = 'https://rfwrhoktawwtrjioaqiu.supabase.co';
const SUPABASE_KEY = 'sb_publishable_d_tYhrjotBGhkPqH58qB3Q_8ZZYlRK6';
const MAX_AVATARS = 24;          // avatares 3D completos; el resto, figura simple
const ROOM_LIMIT = 40;           // más de esto en un departamento: se abre una sala paralela
const SEND_MS = 200, IDLE_MS = 4000, STALE_MS = 15000;
const BLOCK_KEY = 'rodgame_blocked';

const BAD = ['puto', 'puta', 'mierda', 'concha', 'pija', 'verga', 'culo', 'forro', 'trolo', 'nazi', 'hitler', 'pene', 'sexo', 'porno', 'idiota', 'imbecil', 'pelotudo', 'boludo', 'garca', 'chupa', 'negro de', 'mogolico', 'retrasado', 'fuck', 'shit', 'bitch', 'nigg', 'fag', 'whore', 'cunt'];
export function cleanName(n) {
    n = String(n || '').replace(/[^\p{L}\p{N} _.\-]/gu, '').trim().slice(0, 20);
    const flat = n.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[0@]/g, 'o').replace(/[1!]/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's').replace(/[^a-z ]/g, '');
    if (!n || BAD.some(w => flat.includes(w.replace(/ /g, '')) || flat.replace(/ /g, '').includes(w.replace(/ /g, '')))) return 'Ciudadano';
    return n;
}

export function startOnline(G) {
    const { THREE, Rod3D, world, player, save, FREE_ITEMS, readChar, buildVehicleMesh, nameTag, fallbackAvatar, toast, DEPTS, getDept } = G;
    if (!window.supabase) { setStatus('sin conexión', true); return null; }
    const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { realtime: { params: { eventsPerSecond: 12 } } });
    const myId = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2)).slice(0, 12);
    const myName = cleanName(save.name);
    const look = sanitizeLook(readChar());
    const blocked = new Set((() => { try { return JSON.parse(localStorage.getItem(BLOCK_KEY) || '[]'); } catch (e) { return []; } })());
    const remotes = new Map();      // id -> remoto
    let lobby = null, zone = null, zoneName = '', lobbyCount = 0, deptCounts = {};
    let lastSent = 0, lastState = '', avatarsUsed = 0;

    // ---------------- validación ----------------
    function sanitizeLook(ch) {
        const ok = s => typeof s === 'string' && /^[a-z0-9_]{1,20}$/.test(s);
        const out = {};
        ['skin', 'hair', 'hairColor', 'eyes', 'mouth', 'beard', 'height', 'build'].forEach(k => { if (ok(ch && ch[k])) out[k] = ch[k]; });
        const eq = {};
        if (ch && ch.equip && typeof ch.equip === 'object') Object.entries(ch.equip).slice(0, 12).forEach(([slot, code]) => { if (ok(slot) && FREE_ITEMS[code]) eq[slot] = code; });
        out.equip = Object.keys(eq).length ? eq : { torso: 'game:camiseta_celeste' };
        out.anim = 'none'; out.pose = 'parado';
        return out;
    }
    const num = (v, a, b) => typeof v === 'number' && isFinite(v) ? Math.max(a, Math.min(b, v)) : null;
    const VEH = { auto: 1, moto: 1, omnibus: 1 };
    const COLOR = c => typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c) ? c : '#6CB4EE';

    // ---------------- HUD ----------------
    function setStatus(txt, off) {
        const el = document.getElementById('online');
        if (!el) return;
        el.innerHTML = `<i style="background:${off ? '#9aa6b6' : '#2ECC71'}"></i>${txt}`;
    }
    function updateStatus() {
        const here = [...remotes.values()].filter(r => !r.hidden).length;
        setStatus(`${Math.max(lobbyCount, 1)} en línea${here ? ` · <b>${here}</b> cerca` : ''}`);
        renderList();
    }
    function renderList() {
        const box = document.getElementById('playersList');
        if (!box) return;
        const list = [...remotes.values()];
        box.innerHTML = list.length ? list.map(r => `<div class="pl"><span>${r.blocked ? '🚫 ' : ''}${escapeHtml(r.name)}</span><button data-id="${r.id}">${r.blocked ? 'Mostrar' : 'Ocultar'}</button></div>`).join('')
            : `<div class="pl" style="opacity:.7">No hay otros ciudadanos en ${escapeHtml(getDept()?.name || 'tu departamento')} ahora.</div>`;
        box.querySelectorAll('button').forEach(b => b.onclick = () => {
            const r = remotes.get(b.dataset.id); if (!r) return;
            const key = r.name.toLowerCase();
            if (blocked.has(key)) blocked.delete(key); else blocked.add(key);
            try { localStorage.setItem(BLOCK_KEY, JSON.stringify([...blocked])); } catch (e) { }
            r.blocked = blocked.has(key); r.root.visible = !r.blocked; renderList();
        });
    }
    const escapeHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    // ---------------- remotos ----------------
    function addRemote(id, meta) {
        if (id === myId || remotes.has(id)) return remotes.get(id);
        const name = cleanName(meta && meta.n);
        const r = { id, name, look: sanitizeLook(meta && meta.l), root: new THREE.Group(), body: null, av: null, x: 0, z: 0, y: 0, h: 0, tx: null, tz: 0, ty: 0, th: 0, veh: null, vehType: null, seen: performance.now(), moving: false, hidden: true, blocked: blocked.has(name.toLowerCase()) };
        r.body = new THREE.Group(); r.root.add(r.body);
        r.tag = nameTag(name, '#BFE3FF'); r.body.add(r.tag);
        r.root.visible = false; world.add(r.root);
        remotes.set(id, r);
        if (avatarsUsed < MAX_AVATARS) {
            avatarsUsed++;
            Rod3D.createAvatar(r.look).then(av => { if (!remotes.has(id)) { av.dispose(); return; } r.av = av; r.body.add(av.root); av.play('idle', true); }).catch(() => r.body.add(fallbackAvatar()));
        } else r.body.add(fallbackAvatar());
        return r;
    }
    function removeRemote(id) {
        const r = remotes.get(id); if (!r) return;
        world.remove(r.root);
        if (r.av) { r.av.dispose(); avatarsUsed--; }
        r.tag.material.map.dispose(); r.tag.material.dispose();
        remotes.delete(id);
    }
    function onPos(p) {
        if (!p || typeof p.i !== 'string' || p.i === myId) return;
        const x = num(p.x, -1200, 1200), z = num(p.z, -1200, 1200), y = num(p.y, 0, 20), h = num(p.h, -100, 100);
        if (x === null || z === null || h === null) return;
        const r = remotes.get(p.i) || addRemote(p.i, { n: p.n, l: null });
        if (r.tx === null) { r.x = x; r.z = z; r.h = h; }
        r.tx = x; r.tz = z; r.ty = y || 0; r.th = h; r.seen = performance.now();
        const vt = VEH[p.v] ? p.v : null;
        if (vt !== r.vehType) {
            if (r.veh) { r.root.remove(r.veh.g); r.veh.g.traverse(o => { if (o.geometry) o.geometry.dispose(); }); r.veh = null; }
            r.vehType = vt;
            if (vt) { r.veh = buildVehicleMesh(vt, COLOR(p.c)); r.root.add(r.veh.g); }
            r.body.visible = !vt;
        }
        r.spd = num(p.s, -60, 60) || 0;
        r.hidden = false; r.root.visible = !r.blocked;
    }
    function onEmote(p) {
        const r = p && remotes.get(p.i); if (!r || !r.av || r.vehType) return;
        if (p.e === 'wave') r.av.play('wave');
        else if (p.e === 'jump') r.av.play('jump');
        else if (p.e === 'dance') { r.av.play('dance', true); r.dancing = true; }
    }

    // ---------------- canales ----------------
    function joinLobby() {
        lobby = db.channel('rodgame-lobby', { config: { presence: { key: myId } } });
        lobby.on('presence', { event: 'sync' }, () => {
            const st = lobby.presenceState();
            lobbyCount = Object.keys(st).length;
            deptCounts = {};
            Object.values(st).forEach(arr => { const d = arr[0] && arr[0].d; if (typeof d === 'string') deptCounts[d] = (deptCounts[d] || 0) + 1; });
            updateStatus();
        });
        lobby.subscribe(s => { if (s === 'SUBSCRIBED') trackLobby(); });
    }
    function trackLobby() { lobby && lobby.track({ n: myName, d: getDept()?.name || '' }).catch(() => { }); }

    function joinZone(dept, part = 0) {
        const name = `rodgame-z-${dept.i}${part ? '-' + part : ''}`;
        if (zone) { db.removeChannel(zone); zone = null; }
        [...remotes.keys()].forEach(removeRemote);
        zoneName = name;
        const ch = db.channel(name, { config: { presence: { key: myId }, broadcast: { self: false } } });
        zone = ch;
        ch.on('broadcast', { event: 'p' }, ({ payload }) => onPos(payload));
        ch.on('broadcast', { event: 'e' }, ({ payload }) => onEmote(payload));
        ch.on('presence', { event: 'sync' }, () => {
            if (zone !== ch) return;
            const st = ch.presenceState();
            const ids = Object.keys(st);
            // sala llena: pasar a una paralela (los primeros en entrar se quedan)
            if (ids.length > ROOM_LIMIT && part < 9) {
                const sorted = ids.map(id => [id, st[id][0]?.t || 0]).sort((a, b) => a[1] - b[1]).map(a => a[0]);
                if (sorted.indexOf(myId) >= ROOM_LIMIT) { joinZone(dept, part + 1); return; }
            }
            ids.forEach(id => { if (id !== myId && !remotes.has(id)) addRemote(id, { n: st[id][0]?.n, l: st[id][0]?.l }); });
            [...remotes.keys()].forEach(id => { if (!st[id]) removeRemote(id); });
            updateStatus();
        });
        ch.on('presence', { event: 'join' }, ({ key, newPresences }) => {
            if (zone !== ch || key === myId) return;
            const meta = newPresences && newPresences[0];
            const r = addRemote(key, { n: meta?.n, l: meta?.l });
            if (r && meta) { r.name = cleanName(meta.n); }
            lastSent = 0; lastState = '';     // que el nuevo nos vea enseguida
            updateStatus();
        });
        ch.on('presence', { event: 'leave' }, ({ key }) => { removeRemote(key); updateStatus(); });
        ch.subscribe(s => {
            if (s === 'SUBSCRIBED' && zone === ch) { ch.track({ n: myName, l: look, t: Date.now() }).catch(() => { }); lastSent = 0; lastState = ''; updateStatus(); }
            if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') setStatus('sin conexión', true);
        });
    }

    function myState() {
        const v = player.inVehicle;
        const x = v ? v.x : player.x, z = v ? v.z : player.z, h = v ? v.h : player.h;
        return { i: myId, n: myName, x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, y: Math.round(player.y * 100) / 100, h: Math.round(h * 100) / 100, v: v ? v.type : 0, c: v ? v.color : 0, s: v ? Math.round(v.speed) : 0 };
    }

    // ---------------- bucle ----------------
    let curZoneDept = null;
    function update(dt, t, idle) {
        const d = getDept();
        if (d && d !== curZoneDept) { curZoneDept = d; joinZone(d); trackLobby(); }
        const now = performance.now();
        if (zone && !idle) {
            const st = myState();
            const key = `${st.x},${st.z},${st.y},${st.h},${st.v}`;
            if ((key !== lastState && now - lastSent > SEND_MS) || now - lastSent > IDLE_MS) {
                zone.send({ type: 'broadcast', event: 'p', payload: st }).catch(() => { });
                lastSent = now; lastState = key;
            }
        }
        // interpolar remotos
        const k = Math.min(1, dt * 10);
        remotes.forEach((r, id) => {
            if (r.tx === null) return;
            if (now - r.seen > STALE_MS && !(zone && zone.presenceState()[id])) { removeRemote(id); return; }
            const dx = r.tx - r.x, dz = r.tz - r.z, dist = Math.hypot(dx, dz);
            if (dist > 60) { r.x = r.tx; r.z = r.tz; } else { r.x += dx * k; r.z += dz * k; }
            r.y += (r.ty - r.y) * k;
            let dh = (r.th - r.h) % (Math.PI * 2); if (dh > Math.PI) dh -= Math.PI * 2; if (dh < -Math.PI) dh += Math.PI * 2;
            r.h += dh * k;
            r.root.position.set(r.x, r.vehType ? 0 : r.y, r.z); r.root.rotation.y = r.h;
            if (r.veh) r.veh.wheels.forEach(w => { w.rotation.x += (r.spd || 0) * dt / 0.45; });
            const moving = !r.vehType && dist > 0.15;
            if (r.av) {
                if (moving !== r.moving || (moving && r.dancing)) { r.av.play(moving ? 'walk' : 'idle', true); r.moving = moving; r.dancing = false; }
                if (r.av.current) r.av.current.timeScale = moving ? Math.min(2, 0.8 + dist * 0.6) : 1;
                r.av.update(dt, t);
            }
            // nombre y avatar 3D solo de cerca
            const far = Math.hypot(r.x - player.x, r.z - player.z);
            r.tag.visible = far < 60;
            r.body.visible = !r.vehType && far < 250;
        });
    }

    joinLobby();
    setStatus('conectando…', true);
    addEventListener('beforeunload', () => { try { db.removeAllChannels(); } catch (e) { } });

    return {
        update,
        emote(kind) { if (zone) zone.send({ type: 'broadcast', event: 'e', payload: { i: myId, e: kind } }).catch(() => { }); },
        remotesForMap: () => [...remotes.values()].filter(r => !r.hidden && !r.blocked),
        get count() { return lobbyCount; },
        get deptCounts() { return deptCounts; }
    };
}

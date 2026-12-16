// =====================================================================
// R.O.D. · Visor de avatares 3D (three.js + modelo GLB propio)
//
// Carga avatar/rod-avatar.glb (generado con Blender por
// avatar/build/build_avatar.py): un humanoide con esqueleto, ropa que
// comparte el esqueleto y animaciones (idle, walk, wave, dance, jump, poses).
// Este módulo se importa recién cuando el ciudadano abre su personaje o la
// tienda (no frena la portada). API: window.Rod3D.
// =====================================================================
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const MODEL_URL = new URL('./avatar/rod-avatar.glb?v=1', import.meta.url).href;
const SKINS = { s1: '#F5D7C3', s2: '#EAC0A0', s3: '#D9A27E', s4: '#B97F5A', s5: '#8D5A3B', s6: '#5E3A26' };
const HAIRC = { h1: '#2B1B12', h2: '#5A3A22', h3: '#A0612E', h4: '#D9B25F', h5: '#B5B5B5', h6: '#B03A2E', h7: '#6CB4EE', h8: '#F3C64F' };
const REQUIRED = { torso: 'free:remera_azul', piernas: 'free:jean', pies: 'free:zap_blancas' };
const BG = {
    cielo: { top: '#7CC6FF', bottom: '#E4F5FF', floor: '#6FB35A', rim: '#FFFFFF' },
    noche: { top: '#050B16', bottom: '#1C3560', floor: '#18294A', rim: '#6CB4EE', stars: true },
    campo: { top: '#9BD7FF', bottom: '#E9F7D8', floor: '#4E8A3A', rim: '#F3C64F' },
    rambla: { top: '#8FD0FF', bottom: '#F2E6C4', floor: '#E2CF98', rim: '#2E86C1' },
    estadio: { top: '#0E1A2E', bottom: '#2C5F2D', floor: '#3F8F3F', rim: '#FFFFFF', stars: true },
    carnaval: { top: '#2B1240', bottom: '#6A2C91', floor: '#3D1A57', rim: '#F3C64F', confetti: true },
    sol: { top: '#AA8722', bottom: '#FFF1B0', floor: '#D4AF37', rim: '#FFFFFF', rays: true }
};
// Animación base según pose/animación elegidas
function baseClip(ch) {
    const a = ch.anim || 'none';
    if (a === 'saludar') return 'wave';
    if (a === 'caminar') return 'walk';
    if (a === 'saltar') return 'jump';
    if (a === 'baile' || a === 'candombe') return 'dance';
    if (ch.pose === 'cintura') return 'pose_cintura';
    if (ch.pose === 'festejo') return 'pose_festejo';
    if (ch.pose === 'saludo') return 'wave';
    return 'idle';
}

let resolver = () => null;
const QKEY = 'rod3d_quality';
const supported = (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } })();
function quality() {
    try { const q = localStorage.getItem(QKEY); if (q) return q; } catch (e) { }
    const slow = (navigator.hardwareConcurrency || 4) <= 4 || /Android|iPhone|iPad/i.test(navigator.userAgent);
    return slow ? 'baja' : 'alta';
}

// ---------- Texturas dibujadas ----------
const texCache = new Map();
function canvasTex(key, w, h, draw) {
    if (texCache.has(key)) return texCache.get(key);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData.keep = true;
    texCache.set(key, t); return t;
}
function bgTexture(bg) {
    return canvasTex(`bg:${bg.top}:${bg.bottom}:${!!bg.stars}:${!!bg.confetti}:${!!bg.rays}`, 256, 512, (x, w, h) => {
        const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, bg.top); gr.addColorStop(1, bg.bottom);
        x.fillStyle = gr; x.fillRect(0, 0, w, h);
        if (bg.rays) { x.save(); x.translate(w / 2, h * 0.4); x.fillStyle = 'rgba(255,255,255,.2)'; for (let i = 0; i < 18; i++) { x.rotate(Math.PI / 9); x.beginPath(); x.moveTo(-10, 0); x.lineTo(0, -600); x.lineTo(10, 0); x.fill(); } x.restore(); }
        if (bg.stars) for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(255,255,255,${0.3 + (i % 5) / 7})`; x.fillRect((i * 97) % w, (i * 61) % (h * 0.7), 2, 2); }
        if (bg.confetti) for (let i = 0; i < 80; i++) { x.fillStyle = ['#F3C64F', '#E74C3C', '#6CB4EE', '#2ECC71', '#F39C12'][i % 5]; x.beginPath(); x.arc((i * 53) % w, (i * 37) % h, 2 + (i % 3), 0, 7); x.fill(); }
    });
}
const sunTex = (fg, bg) => canvasTex(`sun:${fg}:${bg}`, 256, 160, (x, w, h) => {
    x.fillStyle = bg; x.fillRect(0, 0, w, h); x.translate(w / 2, h / 2); x.fillStyle = fg;
    for (let i = 0; i < 16; i++) { x.rotate(Math.PI / 8); x.beginPath(); x.moveTo(-8, -26); x.lineTo(0, -62); x.lineTo(8, -26); x.fill(); }
    x.beginPath(); x.arc(0, 0, 26, 0, 7); x.fill();
});
const ballTex = () => canvasTex('ball', 256, 128, (x, w, h) => {
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.fillStyle = '#111';
    [[40, 40], [120, 70], [200, 35], [80, 105], [170, 110], [240, 85], [10, 95]].forEach(([a, b]) => { x.beginPath(); for (let i = 0; i < 5; i++) { const t = i / 5 * Math.PI * 2; x.lineTo(a + Math.cos(t) * 15, b + Math.sin(t) * 15); } x.fill(); });
});

// ---------- Carga del modelo ----------
let gltf = null, loading = null;
const envByRenderer = new WeakMap();   // el entorno de reflejos es propio de cada contexto WebGL
function load() {
    if (gltf) return Promise.resolve(gltf);
    if (loading) return loading;
    const loader = new GLTFLoader();
    const draco = new DRACOLoader();
    draco.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/draco/gltf/');
    loader.setDRACOLoader(draco);
    loading = loader.loadAsync(MODEL_URL).then(g => {
        gltf = g;
        api.ready = true;
        window.dispatchEvent(new Event('rod3d-ready'));
        return g;
    }).catch(e => { loading = null; console.warn('No se pudo cargar el avatar 3D', e); throw e; });
    return loading;
}

// ---------- Instancia de avatar ----------
const GROUP_RE = /^(it_|hair_|eyes_|mouth_|beard_|brows$)/;
class Avatar {
    constructor() {
        this.root = SkeletonUtils.clone(gltf.scene);
        this.nodes = new Map();
        this.meshes = [];
        this.root.traverse(o => {
            if (o.name && !this.nodes.has(o.name)) this.nodes.set(o.name, o);
            if (o.isMesh) {
                const role = o.material.name;
                o.material = o.material.clone();
                o.material.userData.role = role;
                if (role === 'glass') { o.material.transparent = true; o.material.opacity = 0.25; o.material.depthWrite = false; }
                o.castShadow = true;
                o.frustumCulled = false;
                this.meshes.push(o);
            }
        });
        // cada prenda: nodo raíz cuyo nombre empieza por it_/hair_/... (los hijos de primitivas no cuentan)
        const isRoot = o => GROUP_RE.test(o.name) && !(o.parent && GROUP_RE.test(o.parent.name));
        this.groups = [];
        this.root.traverse(o => { if (isRoot(o)) { this.groups.push(o.name); this.nodes.set(o.name, o); } });
        this.groupOf = new Map();
        this.meshes.forEach(m => { let p = m, top = null; while (p) { if (isRoot(p)) top = p.name; p = p.parent; } this.groupOf.set(m, top); });
        this.mixer = new THREE.AnimationMixer(this.root);
        this.clips = Object.fromEntries(gltf.animations.map(c => [c.name, c]));
        this.current = null; this.base = 'idle'; this.blinkAt = 2; this.fx = null;
    }
    show(name, v) { const n = this.nodes.get(name); if (n) n.visible = v; }
    apply(chIn, override) {
        const ch = Object.assign({ skin: 's3', hair: 'corto', hairColor: 'h1', eyes: 'normal', mouth: 'sonrisa', beard: 'none', bg: 'cielo', pose: 'parado', anim: 'none' }, chIn || {});
        const equip = Object.assign({}, REQUIRED, ch.equip || {}, override || {});
        if (override && (override.torso || override.piernas)) delete equip.conjunto;
        const item = s => { const c = equip[s]; const it = c ? resolver(c) : null; return it && it.style ? it : null; };
        const slots = ['cabeza', 'ojos', 'cuello', 'torso', 'abrigo', 'piernas', 'pies', 'conjunto', 'accesorio', 'espalda', 'efecto'];
        const on = {};
        slots.forEach(s => { on[s] = item(s); });
        if (on.conjunto) { on.torso = null; on.piernas = null; }
        if (!on.conjunto && !on.torso) on.torso = resolver(REQUIRED.torso);
        if (!on.conjunto && !on.piernas) on.piernas = resolver(REQUIRED.piernas);
        if (!on.pies) on.pies = resolver(REQUIRED.pies);
        const conj = on.conjunto && on.conjunto.style;
        if (conj === 'astronauta') on.cabeza = null;
        const visible = new Map();
        this.groups.forEach(g => visible.set(g, false));
        const itemOf = new Map();
        Object.values(on).forEach(it => { if (it && it.style && this.nodes.has('it_' + it.style)) { visible.set('it_' + it.style, true); itemOf.set('it_' + it.style, it); } });
        let hair = ch.hair || 'corto';
        if (on.cabeza && ['afro', 'mohicano', 'rulos'].includes(hair)) hair = 'corto';
        if (conj !== 'astronauta' && hair !== 'pelado') visible.set('hair_' + hair, true);
        const eyes = ['normal', 'grandes', 'feliz', 'guino'].includes(ch.eyes) ? ch.eyes : 'normal';
        visible.set(`eyes_${eyes}_L`, true); visible.set(`eyes_${eyes}_R`, true);
        this.eyesOpen = eyes === 'feliz' ? null : eyes;
        const covered = conj === 'ninja' || (on.cuello && on.cuello.style === 'bandana');
        if (!covered) visible.set('mouth_' + (['sonrisa', 'seria', 'abierta', 'lengua'].includes(ch.mouth) ? ch.mouth : 'sonrisa'), true);
        if (!covered && (ch.beard === 'barba' || ch.beard === 'bigote')) visible.set('beard_' + ch.beard, true);
        visible.set('brows', true);
        visible.forEach((v, g) => this.show(g, v));
        // colores según el rol del material
        const skin = new THREE.Color(SKINS[ch.skin] || SKINS.s3), hairC = new THREE.Color(HAIRC[ch.hairColor] || HAIRC.h1);
        const METALLIC = ['corona', 'laureles', 'armadura', 'trofeo', 'cadena'];
        this.meshes.forEach(m => {
            const role = m.material.userData.role, mat = m.material, it = itemOf.get(this.groupOf.get(m));
            if (mat.emissive) mat.emissive.set(0x000000);
            if (role === 'skin') mat.color.copy(skin);
            else if (role === 'hair') mat.color.copy(hairC);
            else if (role === 'primary' && it) mat.color.set(it.color);
            else if (role === 'secondary' && it) mat.color.set(it.color2);
            else if (role === 'metal') mat.color.set(it && METALLIC.includes(it.style) ? it.color : '#C9CED6');
            else if (role === 'glow') { const c = it ? it.color2 : '#00E5FF'; mat.color.set(c); mat.emissive.set(c); mat.emissiveIntensity = 1.6; }
            else if (role === 'flag' && it) { mat.map = sunTex(it.color2, it.color); mat.color.set('#ffffff'); }
            else if (role === 'ball') { mat.map = ballTex(); mat.color.set('#ffffff'); }
            mat.needsUpdate = true;
        });
        // proporciones corporales (la ropa acompaña porque usa el mismo esqueleto)
        this.root.scale.setScalar({ bajo: 0.94, medio: 1, alto: 1.05 }[ch.height] || 1);
        const w = { delgado: 0.93, medio: 1, robusto: 1.09 }[ch.build] || 1;
        ['chest', 'spine'].forEach(b => { const n = this.nodes.get(b); if (n) { n.scale.x = w; n.scale.z = w; } });
        if (this.fx) { this.root.remove(this.fx.group); this.fx.dispose(); this.fx = null; }
        if (on.efecto) this.fx = makeEffect(on.efecto, this.root);
        this.play(baseClip(ch), true);
    }
    play(name, asBase) {
        const clip = this.clips[name] || this.clips.idle;
        if (!clip) return;
        if (asBase) this.base = clip.name;
        const act = this.mixer.clipAction(clip);
        const once = !asBase && ['wave', 'jump'].includes(clip.name);
        if (this.current === act && !once) return;
        act.reset(); act.enabled = true; act.setEffectiveWeight(1);
        act.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
        if (this.current && this.current !== act) act.crossFadeFrom(this.current, 0.25, true);
        act.play();
        this.current = act;
        if (once) {
            const back = e => { if (e.action === act) { this.mixer.removeEventListener('finished', back); this.play(this.base, true); } };
            this.mixer.addEventListener('finished', back);
        }
    }
    update(dt, t) {
        this.mixer.update(dt);
        if (this.eyesOpen) {           // parpadeo
            const closed = t > this.blinkAt && t < this.blinkAt + 0.13;
            if (t > this.blinkAt + 0.13) this.blinkAt = t + 2.5 + Math.random() * 3;
            const wink = this.eyesOpen === 'guino';
            this.show(`eyes_${this.eyesOpen}_L`, !closed);
            this.show('eyes_feliz_L', closed);
            this.show(`eyes_${this.eyesOpen}_R`, wink || !closed);
            this.show('eyes_feliz_R', !wink && closed);
        }
        if (this.fx) this.fx.update(dt, t);
    }
    dispose() {
        this.mixer.stopAllAction();
        this.meshes.forEach(m => m.material.dispose());
        if (this.fx) this.fx.dispose();
    }
}

function makeEffect(it, root) {
    const group = new THREE.Group(); root.add(group);
    const n = it.style === 'chispas' ? 80 : 110;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    const c1 = new THREE.Color(it.color), c2 = new THREE.Color(it.color2);
    for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, r = 0.42 + Math.random() * 0.22;
        pos.set([Math.cos(a) * r, Math.random() * 1.9, Math.sin(a) * r], i * 3);
        const c = i % 2 ? c1 : c2; col.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const pmat = new THREE.PointsMaterial({ size: 0.035, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending });
    const pts = new THREE.Points(geo, pmat);
    const rgeo = new THREE.TorusGeometry(0.5, 0.012, 8, 48), rmat = new THREE.MeshBasicMaterial({ color: c1.clone().multiplyScalar(1.5) });
    const ring = new THREE.Mesh(rgeo, rmat);
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.02;
    group.add(pts, ring);
    const rise = it.style !== 'aura';
    return {
        group,
        update(dt, t) {
            pts.rotation.y = t * 0.6; ring.scale.setScalar(1 + Math.sin(t * 3) * 0.04);
            if (rise) { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { let y = p.getY(i) + dt * 0.5; if (y > 2) y = 0; p.setY(i, y); } p.needsUpdate = true; }
        },
        dispose() { geo.dispose(); pmat.dispose(); rgeo.dispose(); rmat.dispose(); }
    };
}

// ---------- Escena (lobby) ----------
function makeScene(renderer, bgId, q) {
    const bg = BG[bgId] || BG.cielo;
    const scene = new THREE.Scene();
    scene.background = bgTexture(bg);
    let env = envByRenderer.get(renderer);
    if (!env) { const pm = new THREE.PMREMGenerator(renderer); env = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); envByRenderer.set(renderer, env); }
    scene.environment = env;
    const deco = new THREE.Group(); deco.userData.deco = true; scene.add(deco);
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.8, 0.12, 48), new THREE.MeshStandardMaterial({ color: bg.floor, roughness: 0.85 }));
    floor.position.y = -0.06; floor.receiveShadow = true; deco.add(floor);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.77, 0.012, 8, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color(bg.rim).multiplyScalar(1.3) }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.002; deco.add(ring);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.32, 32), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false }));
    disc.rotation.x = -Math.PI / 2; disc.position.y = 0.003; deco.add(disc);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 0.6));
    const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(1.6, 3, 2.4); scene.add(key);
    const rim = new THREE.DirectionalLight(0x9fd0ff, 1.2); rim.position.set(-2, 2, -2.2); scene.add(rim);
    if (q === 'alta') {
        key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0005;
        Object.assign(key.shadow.camera, { left: -1, right: 1, top: 2.2, bottom: -0.2, near: 0.5, far: 8 });
        disc.visible = false;
    }
    scene.userData.bgId = bgId;
    scene.userData.deco = deco;
    return scene;
}
function disposeScene(scene) {
    scene.userData.deco.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
}
function makeCamera(aspect) {
    const cam = new THREE.PerspectiveCamera(26, aspect, 0.1, 30);
    cam.position.set(0, 1.12, 4.6); cam.lookAt(0, 0.95, 0);
    return cam;
}

// ---------- Vista interactiva ----------
function mount(container, ch, opts = {}) {
    if (!supported) return null;
    const q = quality();
    const w = opts.w || 320, h = opts.h || Math.round(w * 1.4);
    const renderer = new THREE.WebGLRenderer({ antialias: q === 'alta', powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(q === 'alta' ? 2 : 1, window.devicePixelRatio || 1));
    renderer.setSize(w, h);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = q === 'alta';
    const el = renderer.domElement;
    el.style.cssText = 'display:block;width:100%;height:auto;touch-action:pan-y;cursor:grab';
    container.innerHTML = ''; container.appendChild(el);
    const cam = makeCamera(w / h);
    let scene = null, av = null, yaw = 0.25, vel = 0, dragging = false, lastX = 0, alive = true, pending = [ch, opts.override];
    const clock = new THREE.Clock();
    function setChar(c, override) {
        pending = [c, override];
        if (!gltf) return;
        const bgId = (c && c.bg) || 'cielo';
        if (!scene || scene.userData.bgId !== bgId) { if (scene) disposeScene(scene); scene = makeScene(renderer, bgId, q); if (av) scene.add(av.root); }
        if (!av) { av = new Avatar(); scene.add(av.root); }
        av.apply(c, override);
        draw(0);
    }
    function draw(dt) {
        if (!scene || !av) return;
        av.root.rotation.y = yaw;
        av.update(dt, clock.elapsedTime);
        renderer.render(scene, cam);
    }
    load().then(() => { if (alive) setChar(...pending); }).catch(() => { });
    el.addEventListener('pointerdown', e => { dragging = true; lastX = e.clientX; el.setPointerCapture(e.pointerId); el.style.cursor = 'grabbing'; });
    el.addEventListener('pointermove', e => { if (!dragging) return; const dx = e.clientX - lastX; lastX = e.clientX; yaw += dx * 0.012; vel = dx * 0.012; });
    const up = () => { dragging = false; el.style.cursor = 'grab'; };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    let attached = false, detachedFrames = 0;
    (function loop() {
        if (!alive) return;
        // se libera solo si estuvo en la página y la sacaron (no mientras se está insertando)
        if (document.body.contains(el)) { attached = true; detachedFrames = 0; }
        else if (attached && ++detachedFrames > 30) { destroy(); return; }
        requestAnimationFrame(loop);
        const dt = Math.min(0.05, clock.getDelta());
        if (el.offsetParent === null) return;      // oculto: no dibujar
        if (!dragging) { yaw += vel; vel *= 0.93; }
        draw(dt);
    })();
    function destroy() { alive = false; if (av) av.dispose(); if (scene) disposeScene(scene); renderer.dispose(); }
    return {
        setChar, destroy,
        play(name) { if (av) av.play(name); },
        turn() { vel = 0.11; }
    };
}

// ---------- Imagen fija (tarjetas de la tienda) ----------
let snapR = null, snapAv = null, snapScene = null;
const snapCache = new Map();
function snapshot(ch, override, w = 260, h = 364, at = null) {
    if (!supported || !gltf) return null;
    const key = JSON.stringify([ch, override, w, h, at, override && Object.values(override).map(c => resolver(c))]);
    if (snapCache.has(key)) return snapCache.get(key);
    if (!snapR) {
        snapR = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
        snapR.outputColorSpace = THREE.SRGBColorSpace; snapR.toneMapping = THREE.ACESFilmicToneMapping; snapR.setPixelRatio(1);
    }
    snapR.setSize(w, h);
    const bgId = (ch && ch.bg) || 'cielo';
    if (!snapScene || snapScene.userData.bgId !== bgId) { if (snapScene) disposeScene(snapScene); snapScene = makeScene(snapR, bgId, 'baja'); if (snapAv) snapScene.add(snapAv.root); }
    if (!snapAv) { snapAv = new Avatar(); snapScene.add(snapAv.root); }
    snapAv.apply(ch, override);
    snapAv.root.rotation.y = at && at.yaw !== undefined ? at.yaw : 0.35;
    if (at && at.clip && snapAv.clips[at.clip]) {      // cuadro exacto de una animación
        snapAv.mixer.stopAllAction(); snapAv.current = null;
        snapAv.mixer.clipAction(snapAv.clips[at.clip]).reset().play();
        snapAv.mixer.setTime(at.time || 0);
    } else snapAv.mixer.setTime(0.6);
    const cam = makeCamera(w / h); cam.fov = 21; cam.position.set(0, 1.08, 4.9); cam.lookAt(0, 0.98, 0); cam.updateProjectionMatrix();
    snapR.render(snapScene, cam);
    const url = snapR.domElement.toDataURL('image/webp', 0.85);
    if (snapCache.size > 150) snapCache.clear();
    snapCache.set(key, url);
    return url;
}

const api = {
    supported, ready: false, load, mount, snapshot, quality,
    // avatar suelto para otras escenas (ROD GAME): { root, play(clip, asBase), update(dt, t), current }
    async createAvatar(ch, override) { await load(); const av = new Avatar(); av.apply(ch, override); return av; },
    setQuality(q) { try { localStorage.setItem(QKEY, q); } catch (e) { } },
    setResolver(fn) { resolver = fn; snapCache.clear(); }
};
window.Rod3D = api;
window.dispatchEvent(new Event('rod3d-module'));

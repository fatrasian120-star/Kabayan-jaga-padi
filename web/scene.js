// "Kabayan Jaga Sawah" (episode 6)
import * as THREE from 'three';
import {surface, kindOf, bladeGeo, foliage, makePost} from './hd.js';

const W = 1080, H = 1920, INK = '#1b1622';
const renderer = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
renderer.setSize(W, H); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const OUT = document.createElement('canvas'); OUT.width = W; OUT.height = H;
const camera = new THREE.PerspectiveCamera(42, W / H, .05, 600);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = k => { k = clamp(k); return k * k * (3 - 2 * k); };
const lerp = (a, b, k) => a + (b - a) * k;
const seg = (t, a, b) => clamp((t - a) / (b - a));
const rnd = s => { const x = Math.sin(s * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const img = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(src)); i.src = src; });

// ---------------------------------------------------------------- bahan
const grad = new THREE.DataTexture(new Uint8Array([70, 140, 232, 255]), 4, 1, THREE.RedFormat); grad.needsUpdate = true;
const MC = new Map();
const mat = (color, o = {}) => { const key = color + JSON.stringify(o); if (!MC.has(key)) MC.set(key, surface(color, kindOf(color), o)); return MC.get(key); };
const inkMat = new THREE.MeshBasicMaterial({color: INK, side: THREE.BackSide});
function mesh(geo, m, parent = scene, x = 0, y = 0, z = 0, cast = true) {
  const o = new THREE.Mesh(geo, typeof m === 'string' ? mat(m) : m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; parent.add(o); return o;
}
const hull = o => o;
function inkHull(o, t) {   // garis tinta: cangkang terbalik
  const g = o.geometry.clone(); g.computeVertexNormals(); const p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * t, p.getY(i) + n.getY(i) * t, p.getZ(i) + n.getZ(i) * t);
  o.add(new THREE.Mesh(g, inkMat)); return o;
}
const box = (w, h, d, m, p, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), m, p, x, y, z);
const cyl = (r0, r1, h, m, p, x, y, z, n = 10) => mesh(new THREE.CylinderGeometry(r0, r1, h, n), m, p, x, y, z);
const ball = (r, m, p, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = mesh(new THREE.SphereGeometry(r, 16, 12), m, p, x, y, z); o.scale.set(sx, sy, sz); return o; };
const group = (p = scene, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };
function rod(a, b, r, m, p) { const d = b.clone().sub(a), o = cyl(r, r, d.length(), m, p, 0, 0, 0, 8); o.position.copy(a).addScaledVector(d, .5); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return o; }
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

// ---------------------------------------------------------------- karakter 3D (bentuk, baju, wajah dari kit)
function profile(im, unitW, unitH, ox, oy) {
  const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, im.width, im.height).data, ppu = im.width / unitW, rows = [];
  for (let y = 0; y < im.height; y++) { let a = -1, b = -1; for (let x = 0; x < im.width; x++) if (d[(y * im.width + x) * 4 + 3] > 140) { if (a < 0) a = x; b = x; }
    if (a >= 0 && b - a > 3) rows.push({y: y / ppu - oy, cx: (a + b) / 2 / ppu - ox, a: (b - a) / 2 / ppu}); }
  const avg = (x, y) => { const i = (Math.round(y) * im.width + Math.round(x)) * 4; return `rgb(${d[i]},${d[i + 1]},${d[i + 2]})`; };
  return {rows, at: (ux, uy) => avg((ux + ox) * ppu, (uy + oy) * ppu)};
}
function loft(rows, depth, unitW, unitH, ox, oy, F) {   // mesh dari siluet: koordinat lokal (x, F - y, z)
  const N = 26, S = 36, pick = [];
  for (let i = 0; i <= N; i++) pick.push(rows[Math.round(i / N * (rows.length - 1))]);
  const pos = [], uv = [], front = [], back = [];
  pick.forEach(r => { for (let s = 0; s <= S; s++) { const th = s / S * Math.PI * 2, x = r.cx + r.a * .97 * Math.cos(th), z = r.a * depth * Math.sin(th);
    pos.push(x, F - r.y, z); uv.push((x + ox) / unitW, 1 - (r.y + oy) / unitH); } });
  for (let i = 0; i < N; i++) for (let s = 0; s < S; s++) { const a = i * (S + 1) + s, b = a + 1, c = a + S + 1, d = c + 1; (s < S / 2 ? front : back).push(a, b, c, b, d, c); }
  for (const i of [0, N]) { const r = pick[i], base = i * (S + 1), ci = pos.length / 3; pos.push(r.cx, F - r.y + (i ? -.06 : .06), 0); uv.push((r.cx + ox) / unitW, 1 - (r.y + oy) / unitH);
    for (let s = 0; s < S; s++) { const t = i ? [ci, base + s, base + s + 1] : [ci, base + s + 1, base + s]; (s < S / 2 ? front : back).push(...t); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex([...front, ...back]); g.addGroup(0, front.length, 0); g.addGroup(front.length, back.length, 1); g.computeVertexNormals();
  const p = g.attributes.position; g.userData.center = V(0, (p.getY(0) + p.getY(p.count - 3)) / 2, 0); return g;
}
function outline(g, t) {
  const c = g.userData.center, o = g.clone(); o.clearGroups(); const p = o.attributes.position;
  for (let i = 0; i < p.count; i++) { const v = V(p.getX(i), p.getY(i), p.getZ(i)).sub(c), l = v.length() || 1; v.multiplyScalar(1 + t / l).add(c); p.setXYZ(i, v.x, v.y, v.z); }
  return new THREE.Mesh(o, inkMat);
}
const EXPR = ['smirk', 'sly', 'laugh', 'grin', 'shock', 'shout', 'rage', 'sad'];
function ik(root, tg, a, b, pole, max = 1.15) {
  const d = tg.clone().sub(root); let L = d.length() || 1e-4; const u = d.clone().divideScalar(L);
  const k = Math.min(Math.max(1, L / (a + b)), max); a *= k; b *= k; if (L > a + b) L = a + b;
  const x = (a * a - b * b + L * L) / (2 * L), h = Math.sqrt(Math.max(0, a * a - x * x));
  const n = pole.clone().addScaledVector(u, -pole.dot(u)).normalize();
  return [root.clone().addScaledVector(u, x).addScaledVector(n, h), root.clone().addScaledVector(u, L)];
}
class Actor {
  static async make(role, H_, seed) {
    const a = new Actor(), d = `assets/${role}/`, m = await (await fetch(d + 'meta.json')).json(), G = m.geom;
    const body = await img(d + 'body.png'), head = await img(d + 'head.png');
    const F = G.feet, u = H_ / (F + 1.05); Object.assign(a, {m, G, F, u, seed, face: {}});
    for (const e of EXPR) for (const v of ['', '_t', '_b']) { const t = new THREE.Texture(await img(`${d}f_${e}${v}.png`)); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; t.anisotropy = 8; a.face[e + v] = t; }
    a.root = group(scene); a.tilt = group(a.root); a.rig = group(a.tilt); a.root.scale.setScalar(u);
    const tex = im => { const t = new THREE.Texture(im); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; t.anisotropy = 8; return t; };
    const toon = o => new THREE.MeshToonMaterial({gradientMap: grad, ...o});
    const emis = t => toon({map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: .07});
    // badan
    const pb = profile(body, m.body.w, m.body.h, m.body.w / 2, m.body.oy);
    const bg = loft(pb.rows, .74, m.body.w, m.body.h, m.body.w / 2, m.body.oy, F);
    { const u_ = bg.attributes.uv, mid = (a.G.bx || 0) / m.body.w + .5; for (let i = 0; i < u_.count; i++) u_.setX(i, mid + (u_.getX(i) - mid) * .86); }
    a.hipY = F - G.hips[1]; a.cx = G.bx || 0;
    a.torso = group(a.rig, 0, a.hipY, 0); const inner = group(a.torso, -a.cx, -a.hipY, 0);
    const bm = new THREE.Mesh(bg, [emis(tex(body)), mat(m.colors.sleeve)]); bm.castShadow = true; inner.add(bm, outline(bg, .07));
    // kepala
    const ph = profile(head, m.head_c, m.head_c, m.head_c / 2, m.head_c / 2);
    const hg = loft(ph.rows, .93, m.head_c, m.head_c, m.head_c / 2, m.head_c / 2, 0);
    const skin = ph.at(.1, .2);
    a.head = group(a.torso, 0, F - G.neck[1] - a.hipY, 0); const hh = group(a.head, -G.neck[0], G.neck[1], 0);
    const skinM = toon({color: skin, emissive: skin, emissiveIntensity: .07}); const hm = new THREE.Mesh(hg, [skinM, skinM]); hm.castShadow = true; hh.add(hm, outline(hg, .075)); a.headMesh = hm;
    const fg = hg.clone(); fg.clearGroups(); fg.setIndex(Array.from(hg.index.array).slice(0, hg.groups[0].count));
    const fp = fg.attributes.position; for (let i = 0; i < fp.count; i++) fp.setXYZ(i, fp.getX(i) * 1.012, fp.getY(i) * 1.012, fp.getZ(i) * 1.02 + .012);
    a.faceMat = new THREE.MeshBasicMaterial({map: a.face.smirk, transparent: true, depthWrite: false, color: '#ffffff'});
    a.faceMesh = new THREE.Mesh(fg, a.faceMat); a.faceMesh.renderOrder = 2; hh.add(a.faceMesh);
    a.headTop = hh; a.skin = skin;
    // tangan & kaki (bertulang, dibentuk ulang tiap frame)
    a.limbs = [0, 1, 2, 3].map(() => { const o = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({color: INK})); o.castShadow = true; o.frustumCulled = false; a.rig.add(o); return o; });
    a.hands = [0, 1].map(() => ball(.17, new THREE.MeshBasicMaterial({color: INK}), a.rig, 0, 0, 0));
    a.feet = [0, 1].map(() => ball(.22, new THREE.MeshBasicMaterial({color: INK}), a.rig, 0, 0, 0, 1.15, .6, 1.6));
    a.joints = Array.from({length: 8}, (_, i) => ball(i < 4 ? .092 : .112, new THREE.MeshBasicMaterial({color: INK}), a.rig, 0, 0, 0));
    return a;
  }
  limb(i, p0, p1, p2, r) {
    const d = p2.clone().sub(p0).normalize(), k = Math.min(p0.distanceTo(p1), p1.distanceTo(p2)) * .25;
    const c = new THREE.CurvePath();
    c.add(new THREE.CubicBezierCurve3(p0, p0.clone().lerp(p1, .4), p1.clone().addScaledVector(d, -k), p1));
    c.add(new THREE.CubicBezierCurve3(p1, p1.clone().addScaledVector(d, k), p2.clone().lerp(p1, .4), p2));
    this.limbs[i].geometry.dispose(); this.limbs[i].geometry = new THREE.TubeGeometry(c, 20, r, 8, false);
  }
  apply(s, t) {
    const G = this.G, F = this.F, ph = this.seed * 1.7;
    this.root.position.set(s.x, s.y, s.z); this.root.rotation.y = s.yaw;
    this.tilt.position.set(0, Math.abs(s.lie), 0); this.tilt.rotation.z = -s.lie * Math.PI / 2;
    const breathe = Math.sin(t * 2.6 + ph), hipY = this.hipY - s.crouch + s.hop;
    this.torso.position.set(s.sway, hipY, 0); this.torso.rotation.set(s.lean, s.twist, s.side + .015 * Math.sin(t * 1.7 + ph));
    this.torso.scale.set(1 - .008 * breathe, 1 + .016 * breathe + s.squash, 1);
    this.head.rotation.set(s.hp + .025 * Math.sin(t * 2.1 + ph), s.hy + .05 * Math.sin(t * .9 + ph), s.hr + .03 * Math.sin(t * 1.4 + ph));
    this.root.updateMatrixWorld(true);
    const toRig = v => this.rig.worldToLocal(this.torso.localToWorld(v));
    const knees = [];
    [[G.hipL, s.fl, -1], [G.hipR, s.fr, 1]].forEach(([hp, f, sg], i) => {
      const p0 = toRig(V(hp[0] - this.cx, .12, 0));
      const tg = V(sg * .44 + f[0], .13 + f[1], f[2]);
      const [kn, ft] = ik(p0, tg, 1.17, 1.12, V(sg * .3, 0, 1));
      knees.push(kn); this.limb(2 + i, p0, kn, ft, .112);
      this.joints[4 + i * 2].position.copy(p0); this.joints[5 + i * 2].position.copy(kn);
      this.feet[i].position.set(ft.x, ft.y - .01, ft.z + .16);
    });
    [[G.shL, s.hl, -1, s.tl, s.wl, s.bl, s.bwl, s.kl], [G.shR, s.hr_, 1, s.tr, s.wr, s.br, s.bwr, s.kr]].forEach(([sh, h, sg, world, w, body_, bw, knee], i) => {
      const base = V(sg * (G.bw * .97 - .03), (F - sh[1]) - this.hipY, 0);   // bahu tepat di sisi badan
      const p0 = toRig(base.clone().add(V(sg * .08, 0, 0)));
      const local = base.clone().add(V(h[0], h[1], h[2]));
      if (Math.abs(local.x) < G.bw + .3 && local.z < .95 && local.y > -.1 && local.y < 1.9) local.z = .95;   // jangan tembus badan
      const tg = toRig(local);
      if (bw > 0) tg.lerp(toRig(V(...body_)), bw);
      if (knee > 0) tg.lerp(knees[i].clone().add(V(0, .05, .14)), knee);
      let max = 1.15; if (w > 0 && world) { tg.lerp(this.rig.worldToLocal(world.clone()), w); max = 1.6; }
      const [el, hd] = ik(p0, tg, .84, .8, V(sg, -.3, -.12), max);
      this.limb(i, p0, el, hd, .092); this.hands[i].position.copy(hd);
      this.joints[i * 2].position.copy(p0); this.joints[i * 2 + 1].position.copy(el);
    });
    let e = s.face, v = '';
    const blink = ((t * 24 + this.seed * 29) % (60 + this.seed % 4 * 11)) < 3;
    if (s.talk) v = s.talk > 1 ? '_t' : ''; else if (blink && !['laugh', 'grin'].includes(e)) v = '_b';
    this.faceMat.map = this.face[e + v]; this.faceMat.color.copy(FACE_TINT);
    this.root.updateMatrixWorld(true);
  }
  hand(i) { return this.hands[i].getWorldPosition(V(0, 0, 0)); }
}
const FACE_TINT = new THREE.Color('#ffffff');

// ---------------------------------------------------------------- pose & lintasan
const BASE = {face: 'smirk', lean: 0, side: 0, twist: 0, sway: 0, crouch: 0, hop: 0, squash: 0, lie: 0, hp: 0, hy: 0, hr: 0,
  hl: [-.35, -1.45, .15], hr_: [.35, -1.45, .15], fl: [0, 0, 0], fr: [0, 0, 0], bl: [-.3, .6, .9], br: [.3, .6, .9], bwl: 0, bwr: 0, kl: 0, kr: 0};
const P = o => ({...BASE, ...o});
function mix(a, b, k) {
  const r = {};
  for (const key in b) r[key] = typeof b[key] === 'number' ? lerp(a[key], b[key], k) : Array.isArray(b[key]) ? b[key].map((v, i) => lerp(a[key][i], v, k)) : (k > .35 ? b[key] : a[key]);
  return r;
}
function poseAt(keys, t) {   // [mulai, pose, lama_transisi]
  let i = 0; while (i < keys.length - 1 && t >= keys[i + 1][0]) i++;
  const [t0, p, d = .28] = keys[i]; if (!i) return {...p};
  const k = seg(t, t0, t0 + d), over = k < 1 ? Math.sin(k * Math.PI) * .12 : 0;
  return mix(keys[i - 1][1], p, clamp(ease(k) + over, 0, 1.12));
}
function pathAt(keys, t) {   // [t, x, z, yaw, y]
  let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const a = keys[i], b = keys[i + 1], k = seg(t, a[0], b[0]), e = ease(k);
  return {x: lerp(a[1], b[1], e), z: lerp(a[2], b[2], e), yaw: lerp(a[3], b[3], ease(clamp(k * 2.5))), y: lerp(a[4] || 0, b[4] || 0, e)};
}


function instanced(geo, material, n, place, cast = false) {
  const m = new THREE.InstancedMesh(geo, material, n), d = new THREE.Object3D(); m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false;
  for (let i = 0; i < n; i++) { place(d, i, m); d.updateMatrix(); m.setMatrixAt(i, d.matrix); }
  scene.add(m); return m;
}
function tuftGeo(blades, h, spread, w) {
  const v = [], c = [];
  for (let b = 0; b < blades; b++) { const a = b * 2.4, r = spread * (b % 3) / 2, x = Math.cos(a) * r, z = Math.sin(a) * r, hh = h * (.7 + .3 * rnd(b)), lx = Math.cos(a) * h * .35, lz = Math.sin(a) * h * .2;
    v.push(x - w, 0, z, x + w, 0, z, x + lx, hh, z + lz); c.push(.55, .55, .55, .55, .55, .55, 1.15, 1.15, 1.15); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(v.map((_, i) => [0, .8, .6][i % 3]), 3)); return g;
}
const leafMat = color => new THREE.MeshStandardMaterial({color, vertexColors: true, side: THREE.DoubleSide, roughness: .72, envMapIntensity: .5, emissive: color, emissiveIntensity: .1});
function frond(len, wid, color, parent) {   // daun melengkung
  const N = 14, v = [], c = [];
  const pt = (i, s) => { const k = i / N, w = wid * Math.sin(Math.PI * Math.min(.96, k * .92 + .04)) * (i % 2 ? 1 : .72); return [k * len, Math.sin(k * 2.4) * len * .28 - k * k * len * .3, s * w]; };
  for (let i = 0; i < N; i++) for (const s of [-1, 1]) { v.push(...pt(i, 0), ...pt(i + 1, 0), ...pt(i, s), ...pt(i, s), ...pt(i + 1, 0), ...pt(i + 1, s)); for (let j = 0; j < 6; j++) { const k = s > 0 ? 1.1 : .82; c.push(k, k, k); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals();
  return mesh(g, leafMat(color), parent);
}
const sway = [];
const sun = new THREE.DirectionalLight(), hemi = new THREE.HemisphereLight('#b8d8ff', '#7a5a34', 1), rim = new THREE.DirectionalLight('#bfe0ff', 1.0);
let post = null;
rim.position.set(6, 4, -8);
const U = {bulbs: [], lights: [], gondolas: []};
const glow = (hex, k = 2.4) => new THREE.MeshBasicMaterial({color: new THREE.Color(hex).multiplyScalar(k)});
const BULB = {};
function bulb(p, x, y, z, hex, r = .06) { const m = BULB[hex] || (BULB[hex] = glow(hex, 2.2)); const o = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), m); o.position.set(x, y, z); p.add(o); return o; }
const COL = ['#ffd24a', '#ff4a5a', '#4ad8ff', '#6aff7a', '#ff7ae0', '#fff2d0'];
function stripes(a, b, n = 12) { const t = canvasTex(256, 64, g => { for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? a : b; g.fillRect(i * 256 / n, 0, 256 / n + 1, 64); } }); t.wrapS = THREE.RepeatWrapping; return new THREE.MeshStandardMaterial({map: t, roughness: .8, side: THREE.DoubleSide}); }
function signTex(text, bg, fg, w = 1024, h = 256, size = 120) { return canvasTex(w, h, g => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = fg; g.lineWidth = 14; g.strokeRect(18, 18, w - 36, h - 36); g.fillStyle = fg; g.font = `900 ${size}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 6); }); }
function sign(p, tex_, w, h, x, y, z) { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({map: tex_, side: THREE.DoubleSide, color: '#e8e8e8'})); o.position.set(x, y, z); p.add(o); return o; }
function deco() { return U.deco || (U.deco = group(scene)); }
const CR = {tex: [], meta: null, cards: [], fw: [], beams: [], swing: null};
let SOFT = null;
const mix3 = (a, b, k) => V(...a).lerp(V(...b), ease(k) * .65 + k * .35);
function person(i, x, z, h = 1.62, o = {}) {
  const ph = h * 7.8 / 5.95, k = i % CR.tex.length, geo = new THREE.PlaneGeometry(ph * 6 / 7.8, ph);
  geo.translate(0, ph * (CR.meta.foot[k] - .5), 0);
  const m = new THREE.MeshBasicMaterial({map: CR.tex[k], alphaTest: .5, side: THREE.DoubleSide});
  const c = new THREE.Mesh(geo, m); (o.parent || scene).add(c); c.position.set(x, o.y || 0, z); if (o.flip) c.scale.x = -1;
  CR.cards.push({c, m, tint: o.tint || '#a890a8', sil: !!o.sil});
  if (!o.parent && !o.y) { const sh = new THREE.Mesh(new THREE.PlaneGeometry(h * .55, h * .35), new THREE.MeshBasicMaterial({map: SOFT, transparent: true, depthWrite: false})); sh.rotation.x = -Math.PI / 2; sh.position.set(x, .03, z); scene.add(sh); }
  return c;
}
function bunting(a, b, n, sag, off = 0) {
  let prev = a;
  for (let i = 1; i <= n; i++) { const k = i / n, p = a.clone().lerp(b, k); p.y -= Math.sin(k * Math.PI) * sag; rod(prev, p, .006, '#d8d0e0', deco()).castShadow = false;
    const mid = prev.clone().add(p).multiplyScalar(.5), d = p.clone().sub(prev), g = new THREE.BufferGeometry(); const hw = d.clone().multiplyScalar(.36);
    g.setFromPoints([mid.clone().sub(hw), mid.clone().add(hw), mid.clone().add(V(0, -.24, 0))]); g.computeVertexNormals();
    mesh(g, mat(COL[(i + off) % COL.length], {side: THREE.DoubleSide, emissive: COL[(i + off) % COL.length], emissiveIntensity: .18}), deco(), 0, 0, 0, false); prev = p; }
}
function accessories() {
  const k = U.kab, a = U.abah;
  // Kabayan: ikat kepala batik + sarung diselempangkan
  const ik_ = group(k.headTop, k.G.neck[0] * 0, 0, 0);
  const band = mesh(new THREE.TorusGeometry(.9, .15, 10, 36), '#5a3418', ik_, 0, .66, 0); band.rotation.x = Math.PI / 2; band.scale.set(1.02, .98, 1.4);
  for (let i = 0; i < 18; i++) { const an = i / 18 * 6.283; ball(.05, '#e8c87a', ik_, Math.cos(an) * 1.05, .66, Math.sin(an) * 1.0); }
  const top = ball(.72, '#6a3e1c', ik_, 0, .8, -.04, 1.12, .48, 1.05); inkHull(top, .05);
  for (const [x, r] of [[.7, -.7], [.95, -1.2]]) { const c = mesh(new THREE.ConeGeometry(.18, .6, 8), '#5a3418', ik_, x, .98, -.45); c.rotation.z = r; }
  const sarungTex = canvasTex(128, 32, g => { g.fillStyle = '#2c6a5a'; g.fillRect(0, 0, 128, 32); g.fillStyle = '#d8c060'; for (let x = 0; x < 128; x += 16) g.fillRect(x, 0, 3, 32); g.fillStyle = '#a83c2c'; g.fillRect(0, 8, 128, 4); g.fillRect(0, 22, 128, 4); });
  sarungTex.wrapS = sarungTex.wrapT = THREE.RepeatWrapping; sarungTex.repeat.set(3, 1);
  const sm = new THREE.MeshToonMaterial({map: sarungTex, gradientMap: grad});
  const sar = mesh(new THREE.TorusGeometry(.54, .13, 10, 40), sm, k.torso, 0, .2, 0); sar.rotation.x = Math.PI / 2; sar.scale.set(1.04, .8, 1.25);   // sarung dililit di pinggang (tidak memotong lengan)
  // Abah: peci hitam + sarung di pinggang
  const pc = group(a.headTop, 0, .98, -.04); inkHull(cyl(.66, .76, .62, '#1c1a24', pc, 0, .08, 0, 28), .05); pc.scale.set(1.08, 1, 1); pc.rotation.z = -.05;
  const s2 = sarungTex.clone(); s2.repeat.set(5, 3); s2.needsUpdate = true;
  const low = mesh(new THREE.CylinderGeometry(.74, .9, 1.25, 26, 1, true), new THREE.MeshToonMaterial({map: s2, gradientMap: grad, side: THREE.DoubleSide, color: '#e8c0a0'}), a.torso, 0, -.45, 0); low.scale.z = .75; inkHull(low, .02);
}
function setPose(a, o, t = 1.3) { a.apply({...BASE, x: 0, y: 0, z: 0, yaw: 0, talk: 0, ...o}, t); }
function toLocal(a, o, w) { a.root.position.set(o.x, o.y, o.z); a.root.rotation.y = o.yaw; a.tilt.rotation.z = 0; a.tilt.position.set(0, 0, 0); a.root.updateMatrixWorld(true); return a.rig.worldToLocal(w.clone()); }
const sets = {}, sways = [];
const std = (color, o = {}) => new THREE.MeshStandardMaterial({color, roughness: .7, ...o});
function ground(g, color, r, y = 0, z = 0) { const m = mesh(new THREE.CircleGeometry(r, 64), color, g, 0, y, z, false); m.rotation.x = -Math.PI / 2; return m; }
function palm(g, x, z, h, lean = .5) { const top = V(x + lean, h, z); rod(V(x, 0, z), top, .15, '#9a7a50', g);
  for (let j = 0; j < 9; j++) { const a = j * .7; const m1 = top.clone().add(V(Math.cos(a), .35, Math.sin(a))), m2 = top.clone().add(V(Math.cos(a) * 2.1, -.45, Math.sin(a) * 2.1)); rod(top, m1, .08, '#3f8a34', g); rod(m1, m2, .06, '#4c9a38', g); foliage(g, m1.x, m1.y - .1, m1.z, .45, '#4c9a38', 14, j * 31 + Math.round(x)); }
  for (let j = 0; j < 4; j++) ball(.17, '#6a8a2a', g, top.x + Math.cos(j * 1.6) * .2, top.y - .2, top.z + Math.sin(j * 1.6) * .2); }
function house(g, x, z, ry, wall, roof, s = 1) { const h = group(g, x, 0, z); h.rotation.y = ry; h.scale.setScalar(s);
  for (const a of [-1.6, 1.6]) for (const b of [-1, 1]) cyl(.13, .15, .45, '#8a8276', h, a, .22, b);
  box(3.8, .18, 2.7, '#8a5c32', h, 0, .52, 0); box(3.5, 1.9, 2.3, wall, h, 0, 1.56, 0); for (let i = 0; i < 12; i++) box(.035, 1.9, .03, '#c09450', h, -1.65 + i * .3, 1.56, 1.16);
  box(.75, 1.4, .08, '#7a4a24', h, 0, 1.3, 1.18); for (const a of [-1.12, 1.12]) { box(.7, .7, .06, '#5a3a20', h, a, 1.72, 1.19); box(.56, .56, .08, '#3a7aa0', h, a, 1.72, 1.2); box(.05, .56, .1, wall, h, a, 1.72, 1.21); }
  const sh = new THREE.Shape(); sh.moveTo(-2.35, 0); sh.lineTo(2.35, 0); sh.lineTo(0, 1.5); sh.closePath(); mesh(new THREE.ExtrudeGeometry(sh, {depth: 3.1, bevelEnabled: false}), roof, h, 0, 2.5, -1.55);
  for (let i = 0; i < 3; i++) box(1.0, .16, .32, '#8a5c32', h, 0, .46 - i * .17, 1.5 + i * .28); }
function water(g, color, y, w, d, seg_, amp) { const geo = new THREE.PlaneGeometry(w, d, seg_, seg_); geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, surface(color, 'water', {roughness: .2, metalness: .15, envMapIntensity: .9})); m.position.y = y; m.receiveShadow = true; g.add(m); const base = geo.attributes.position.array.slice();
  return {m, amp, update(t) { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = base[i * 3], z = base[i * 3 + 2]; p.setY(i, this.amp * (Math.sin(x * .9 + t * 2) * .55 + Math.sin(z * 1.3 - t * 1.6) * .35 + Math.sin((x + z) * 2.3 + t * 3) * .18)); } p.needsUpdate = true; geo.computeVertexNormals(); }}; }
const mouth = (name, s, t) => { if (!LINES[name].some(([a, b]) => t >= a && t < b)) return; const e = ENV[Math.floor(t * 30 + 1e-6)] || 0; s.talk = e > .16 ? (Math.floor(t * 9.6) % 3 ? 2 : 1) : 1; s.hp = (s.hp || 0) + (e - .3) * .12; s.squash = (s.squash || 0) + e * .02; };
const walk = (t, o = {}) => ({fl: [0, .34 * Math.max(0, Math.sin(t * 9)), .36 * Math.cos(t * 9)], fr: [0, .34 * Math.max(0, -Math.sin(t * 9)), -.36 * Math.cos(t * 9)], hl: [-.4, -1.35, -.4 * Math.cos(t * 9)], hr_: [.4, -1.35, .4 * Math.cos(t * 9)], hop: .07 * Math.abs(Math.sin(t * 9)), ...o});
function setRod(o, a, b) { const d = b.clone().sub(a), L = d.length() || .001; o.position.copy(a).addScaledVector(d, .5); o.scale.set(1, L, 1); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.divideScalar(L)); }
// ================================================================ pengisi dunia: detail padat di semua lokasi
function scatter(g, geo, m, n, place, cast = false) { const im = instanced(geo, m, n, place, cast); g.add(im); return im; }
const tintMat = (kind = 'plain', o = {}) => surface('#ffffff', kind, o);
function paint(g, geo, m, n, cols, place, cast = false) { const c = new THREE.Color(); const im = scatter(g, geo, m, n, (d, i, mm) => { d.rotation.set(0, 0, 0); d.scale.set(1, 1, 1); place(d, i); mm.setColorAt(i, c.set(cols[Math.floor(rnd(i * 3.7 + 1) * cols.length)])); }, cast); return im; }
const spread = (i, x0, x1, z0, z1) => [x0 + rnd(i + .13) * (x1 - x0), z0 + rnd(i + 57.7) * (z1 - z0)];
function pebbles(g, n, box_, cols, s = .09, seed = 0) { paint(g, new THREE.DodecahedronGeometry(1, 0), tintMat('stone'), n, cols, (d, i) => { const [x, z] = spread(i + seed, ...box_); d.position.set(x, .015, z); const k = s * (.4 + rnd(i + seed + 3)); d.scale.set(k * 1.3, k * .45, k); d.rotation.y = rnd(i + 9) * 6; }); }
function litter(g, n, box_, cols, s = .09, seed = 0) { const geo = new THREE.CircleGeometry(1, 6); geo.rotateX(-Math.PI / 2); paint(g, geo, tintMat('leaf', {side: THREE.DoubleSide}), n, cols, (d, i) => { const [x, z] = spread(i + seed + 200, ...box_); d.position.set(x, .012 + rnd(i) * .004, z); d.scale.set(s * (1 + rnd(i + 2)), 1, s * .5); d.rotation.y = rnd(i + 4) * 6; }); }
function tufts(g, n, box_, color, h = .3, keep = null, seed = 0) { scatter(g, bladeGeo(6, h, .09, .014), leafMat(color), n, (d, i) => { let [x, z] = spread(i + seed + 400, ...box_); if (keep && keep(x, z)) x = x < 0 ? x - 4.5 : x + 4.5; d.position.set(x, 0, z); d.scale.setScalar(.6 + rnd(i + 5) * .8); d.rotation.set(0, rnd(i + 6) * 6, 0); }); }
function flowers(g, n, box_, keep = null, seed = 0) { const pos = i => { let [x, z] = spread(i + seed + 600, ...box_); if (keep && keep(x, z)) x = x < 0 ? x - 4 : x + 4; return [x, z, .14 + rnd(i + 8) * .16]; };
  scatter(g, new THREE.CylinderGeometry(.008, .012, 1, 5), mat('#4c8a34'), n, (d, i) => { const [x, z, h] = pos(i); d.position.set(x, h / 2, z); d.scale.set(1, h, 1); });
  paint(g, new THREE.IcosahedronGeometry(.05, 0), tintMat('plain'), n, ['#ff4a5a', '#ffd23c', '#ffffff', '#ff7ae0', '#ff8a2a', '#a86ae8'], (d, i) => { const [x, z, h] = pos(i); d.position.set(x, h + .02, z); d.scale.set(1.2, .7, 1.2); }); }
function tree(g, x, z, h, r, color = '#3f8a34', fruit = null, seed = 1) { rod(V(x, 0, z), V(x + .15, h * .65, z), r * .14, '#7a5230', g); for (const a of [-1, 1]) rod(V(x + .1, h * .45, z), V(x + a * r * .7, h * .8, z + a * .2), r * .06, '#7a5230', g);
  [[0, h, 0, 1], [-.75, h - .35, .1, .78], [.8, h - .25, -.1, .8], [.1, h + .55, -.2, .7]].forEach(([dx, y, dz, k], i) => foliage(g, x + dx * r, y, z + dz * r, r * k, i % 2 ? color : '#5aa83c', 46, seed + i * 17));
  if (fruit) for (let i = 0; i < 16; i++) ball(.09, fruit, g, x + (rnd(i + seed) - .5) * r * 2.1, h - .65 + rnd(i + 3) * .8, z + r * .55 + rnd(i + 5) * .4, 1, 1.25, 1); }
function banana(g, x, z, s = 1, seed = 1) { const p = group(g, x, 0, z); p.scale.setScalar(s); cyl(.09, .14, 1.5, '#8aaa4a', p, 0, .75, 0);
  for (let i = 0; i < 8; i++) { const a = group(p, 0, 1.35 + rnd(i + seed) * .25, 0); a.rotation.y = i * .8 + rnd(seed); const f = frond(1.2 + rnd(i) * .5, .28, i % 2 ? '#4ea038' : '#6ab83a', a); f.rotation.z = .35 + rnd(i + seed + 2) * .6; }
  ball(.14, '#e8c832', p, .1, 1.15, .18, 1, 1.7, 1); sways.push({o: p, a: .025, f: 1.3 + rnd(seed)}); }
function bush(g, x, z, r, color = '#3f8a34', bloom = null, seed = 3) { foliage(g, x, r * .65, z, r, color, 40, seed); if (bloom) for (let i = 0; i < 12; i++) ball(.055, bloom, g, x + (rnd(i + seed) - .5) * r * 1.7, r * (.4 + rnd(i + 2) * .9), z + r * .7 + rnd(i + 4) * .12); }
function pot(g, x, z, c, seed) { cyl(.19, .13, .3, '#b8603a', g, x, .15, z); cyl(.21, .21, .05, '#c8704a', g, x, .31, z); bush(g, x, z, .001, '#3f8a34', null, seed); foliage(g, x, .5, z, .22, '#4c9a38', 18, seed); for (let i = 0; i < 6; i++) ball(.05, c, g, x + (rnd(i + seed) - .5) * .32, .52 + rnd(i + 2) * .18, z + .18); }
function flagLine(g, a, b, n, sag, cols = ['#e8242c', '#ffffff']) { let prev = a; for (let i = 1; i <= n; i++) { const k = i / n, p = a.clone().lerp(b, k); p.y -= Math.sin(k * Math.PI) * sag; rod(prev, p, .008, '#e8e0d0', g).castShadow = false; const mid = prev.clone().add(p).multiplyScalar(.5);
    const fl = mesh(new THREE.ConeGeometry(.14, .34, 3), cols[i % cols.length], g, mid.x, mid.y - .19, mid.z); fl.rotation.x = Math.PI; fl.scale.z = .12; sways.push({o: fl, a: .13, f: 2 + rnd(i) * 1.5}); prev = p; } }
function lamps(g, a, b, n, sag) { let prev = a; for (let i = 1; i <= n; i++) { const k = i / n, p = a.clone().lerp(b, k); p.y -= Math.sin(k * Math.PI) * sag; rod(prev, p, .006, '#4a4040', g).castShadow = false; bulb(g, p.x, p.y - .07, p.z, COL[i % COL.length], .06); prev = p; } }
function crate(g, x, z, ry, s = 1) { const c = group(g, x, 0, z); c.rotation.y = ry; c.scale.setScalar(s); box(.55, .42, .45, '#a8743c', c, 0, .21, 0); for (const y of [.06, .36]) box(.59, .06, .49, '#8a5a2c', c, 0, y, 0); }
function basket(g, x, z, n, color) { cyl(.34, .24, .3, '#c9a04e', g, x, .15, z, 16); const r = mesh(new THREE.TorusGeometry(.34, .035, 8, 24), '#a8803c', g, x, .31, z); r.rotation.x = Math.PI / 2; for (let i = 0; i < n; i++) { const f = group(g, x + (rnd(i) - .5) * .35, .33 + rnd(i + 2) * .06, z + (rnd(i + 3) - .5) * .35); f.rotation.y = rnd(i) * 6; ball(.07, color, f, 0, 0, 0, 2, .6, .8); const tl = mesh(new THREE.ConeGeometry(.055, .1, 3), color, f, -.17, 0, 0); tl.rotation.z = -Math.PI / 2; } }
function hills(g, list, seed = 0) { const spots = [];
  for (const [x, z, r, h, c] of list) { const m = mesh(new THREE.SphereGeometry(1, 40, 20, 0, 6.29, 0, 1.571), c, g, x, -.4, z, false); m.scale.set(r, h, r * .6); for (let i = 0; i < 90; i++) { const a = rnd(i + x + seed) * 3.14, q = .25 + .72 * rnd(i + 5 + x); spots.push([x + Math.cos(a) * q * r, Math.sqrt(1 - q * q) * h - .5, z + Math.sin(a) * q * r * .6 + .1, .4 + rnd(i + 9) * .7]); } }
  paint(g, new THREE.ConeGeometry(.55, 1.5, 7), tintMat('leaf'), spots.length, ['#2f6a3a', '#3f7a3a', '#4a8a3a', '#2a5a44'], (d, i) => { const [x, y, z, s] = spots[i]; d.position.set(x, y + s * .6, z); d.scale.setScalar(s); }); }
function crowd(g, list) { for (const [i, x, z, h = 1.5, y = 0] of list) person(i, x, z, h, {parent: g, y, tint: '#f4ece8'}); }
function bigClouds(g, seed) { for (let i = 0; i < 7; i++) { const c = group(g, -52 + i * 17 + rnd(i + seed) * 8, 5 + rnd(i + seed + 1) * 9, -105 - rnd(i + seed + 2) * 20); for (let j = 0; j < 9; j++) ball(3.2 - Math.abs(j - 4) * .5 + rnd(j + i), mat('#ffffff', {emissive: '#a8b4c4'}), c, (j - 4) * 2.3, rnd(i * 9 + j) * 1.8, rnd(j) * 2, 1, .72, .6).castShadow = false; } }
const clear = (x, z) => Math.abs(x) < 3.3 && z > -2.4;


// ================================================================ dunia sawah
let SOFTW = null, ENV = [];
const LINES = {abah: [[4.9, 8.85], [50.5, 53.25], [70.35, 71.25]], kabayan: [[9.4, 11.95], [20.9, 24.1], [28.9, 30.0], [56.6, 63.0], [68.65, 69.85]]};
const flat = () => { const g = new THREE.CircleGeometry(1, 10); g.rotateX(-Math.PI / 2); return g; };
const SAUNG = V(2.75, 0, -1.25), ORANG = V(-.55, 0, -.55);
const inField = (x, z) => !(Math.abs(x - SAUNG.x) < 1.7 && z > -2.9) && !(x > 6.3 && x < 8.7) && !(x < -3.6 && x > -7.4 && z > -5.2);
function pipit() { const b = group(scene); ball(.085, '#8a5a30', b, 0, 0, 0, 1, .9, 1.45); ball(.07, '#f0dcb8', b, 0, -.028, .02, .95, .75, 1.3); const h = group(b, 0, .06, .11); ball(.062, '#6a3e22', h, 0, 0, 0); for (const sg of [-1, 1]) ball(.014, '#14121c', h, sg * .045, .015, .037); const bk = mesh(new THREE.ConeGeometry(.022, .06, 6), '#f0a020', h, 0, -.005, .075, false); bk.rotation.x = Math.PI / 2;
  const wing = [-1, 1].map(sg => { const w = group(b, sg * .06, .02, 0); ball(.09, '#7a4c28', w, sg * .085, 0, -.015, 1.15, .14, .62).castShadow = false; ball(.05, '#4a2e1a', w, sg * .16, 0, -.035, 1.2, .16, .6).castShadow = false; return w; }); const tl = box(.05, .012, .13, '#4a2e1a', b, 0, .01, -.17); tl.rotation.x = .25; return {b, h, wing}; }
function duck(g, c) { const d = group(g); ball(.2, c, d, 0, .08, 0, .85, .75, 1.3); const h = group(d, 0, .24, .2); ball(.095, c, h, 0, .06, 0); rod(V(0, -.1, -.04), V(0, .04, 0), .05, c, h); const bk = mesh(new THREE.ConeGeometry(.045, .13, 8), '#ff9a1a', h, 0, .045, .12); bk.rotation.x = Math.PI / 2; bk.scale.z = .5; for (const sg of [-1, 1]) ball(.017, '#14121c', h, sg * .062, .085, .06); const tl = mesh(new THREE.ConeGeometry(.08, .18, 6), c, d, 0, .14, -.27); tl.rotation.x = -.9; for (const sg of [-1, 1]) ball(.12, c, d, sg * .15, .11, -.03, .35, .55, 1.25); return d; }
function kerbau(g, x, z) { const k = group(g, x, 0, z), c = '#5a5460', d = '#48424e'; k.rotation.y = .75;
  ball(.62, c, k, 0, .95, 0, .95, .92, 1.45); ball(.46, c, k, 0, 1.08, .55, .9, .9, 1); for (const [a, b] of [[-.33, .55], [.33, .55], [-.33, -.55], [.33, -.55]]) { cyl(.14, .1, .72, d, k, a, .36, b); cyl(.12, .14, .13, '#2a262e', k, a, .065, b); }
  const h = group(k, 0, 1.18, .95); ball(.3, c, h, 0, 0, .12, .95, .95, 1.15); ball(.2, '#8a7c84', h, 0, -.12, .42, 1.15, .75, .9); for (const sg of [-1, 1]) { ball(.038, '#14121c', h, sg * .2, .07, .36); ball(.028, '#14121c', h, sg * .09, -.1, .6); const e = ball(.14, d, h, sg * .38, .02, .02, 1.3, .45, .7); e.rotation.z = -sg * .3;
    let p = V(sg * .16, .22, .08); for (let i = 1; i <= 6; i++) { const q = V(sg * (.16 + Math.sin(i / 6 * 2.2) * .62), .22 + Math.pow(i / 6, 2) * .34, .08 - i * .045); rod(p, q, .075 - i * .01, '#e8dcc0', h); p = q; } }
  const tail = group(k, 0, 1.2, -.86); rod(V(0, 0, 0), V(0, -.62, -.14), .03, d, tail); ball(.08, '#2a262e', tail, 0, -.68, -.15, .8, 1.5, .8); U.kerbau = {k, h, tail}; }
function orangan() { const o = group(scene); o.position.copy(ORANG); const p = U.or = {g: o};
  p.frame = group(o); rod(V(0, 0, 0), V(0, 1.75, 0), .055, '#c9a04e', p.frame); rod(V(-.85, 1.2, 0), V(.85, 1.2, 0), .045, '#c9a04e', p.frame);
  p.head = group(o, 0, 1.73, .02); ball(.33, '#e8d0a0', p.head, 0, 0, 0, 1, 1.05, .9); const face = canvasTex(256, 256, g => { g.strokeStyle = '#1b1622'; g.fillStyle = '#1b1622'; g.lineCap = 'round'; g.lineWidth = 12; for (const x of [80, 176]) { g.beginPath(); g.arc(x, 100, 13, 0, 7); g.fill(); g.beginPath(); g.moveTo(x - 30, 66); g.lineTo(x + 30, x < 128 ? 80 : 80); g.stroke(); } g.lineWidth = 22; g.beginPath(); g.moveTo(62, 176); g.quadraticCurveTo(100, 140, 128, 164); g.quadraticCurveTo(156, 140, 194, 176); g.stroke(); g.lineWidth = 9; g.beginPath(); g.moveTo(98, 200); g.lineTo(158, 200); g.stroke(); });
  const fc = new THREE.Mesh(new THREE.PlaneGeometry(.5, .5), new THREE.MeshBasicMaterial({map: face, transparent: true})); fc.position.z = .315; p.head.add(fc);
  for (let i = 0; i < 26; i++) { const a = rnd(i) * 6.283; rod(V(Math.cos(a) * .2, -.24, Math.sin(a) * .18), V(Math.cos(a) * .38, -.38 - rnd(i + 2) * .12, Math.sin(a) * .3), .012, '#e8c84a', p.head); }
  for (const sg of [-1, 1]) for (let i = 0; i < 14; i++) rod(V(sg * .8, 1.2, 0), V(sg * (.98 + rnd(i) * .14), 1.2 + (rnd(i + 3) - .65) * .34, (rnd(i + 5) - .5) * .2), .012, '#e8c84a', p.frame);
  const st = canvasTex(128, 64, g => { g.fillStyle = '#2f6a3a'; g.fillRect(0, 0, 128, 64); g.fillStyle = '#d8c060'; for (let x = 0; x < 128; x += 16) g.fillRect(x, 0, 3, 64); g.fillStyle = '#a83c2c'; for (let y = 6; y < 64; y += 16) g.fillRect(0, y, 128, 4); }); st.wrapS = st.wrapT = THREE.RepeatWrapping; st.repeat.set(3, 1);
  const sm = new THREE.MeshStandardMaterial({map: st, roughness: .85, side: THREE.DoubleSide}); p.sarung = group(o); const sk = mesh(new THREE.CylinderGeometry(.27, .42, .82, 22, 1, true), sm, p.sarung, 0, .68, 0); sk.scale.z = .75;
  cyl(.3, .28, .1, '#8a3a2a', p.sarung, 0, 1.1, 0, 20).scale.z = .75; const bj = box(.6, .34, .3, sm, p.sarung, 0, 1.2, 0);
  p.peci = group(o, 0, 2.04, .0); inkHull(cyl(.23, .265, .23, '#1c1a24', p.peci, 0, .02, 0, 24), .025);
  p.nest = group(o, 0, 2.19, .02); for (let i = 0; i < 46; i++) { const a = rnd(i) * 6.283, a2 = a + .9 + rnd(i + 1), r = .19 + rnd(i + 2) * .08, y = rnd(i + 3) * .1; rod(V(Math.cos(a) * r, y, Math.sin(a) * r), V(Math.cos(a2) * r, y + .03, Math.sin(a2) * r), .013, i % 2 ? '#c8a04a' : '#8a6a30', p.nest); } for (const [x, z] of [[-.07, .02], [.07, .05], [0, -.07]]) ball(.055, '#f4f0e0', p.nest, x, .06, z, 1, 1.25, 1);
  return p; }
function padi() {   // rumpun padi yang bisa habis dimakan
  const P = []; for (let r = 0; r < 34; r++) for (let c = 0; c < 62; c++) { const i = r * 62 + c, x = -13 + c * .43 + (rnd(i) - .5) * .22 + (r % 2) * .2, z = -1.55 - r * .41 + (rnd(i + 1) - .5) * .18; if (inField(x, z) && Math.abs(z + 5.6) > .42 && Math.abs(z + 10.4) > .42) P.push([x, z, .8 + rnd(i + 2) * .4, rnd(i + 3) * 6.28, rnd(i + 4)]); }
  for (let i = 0; i < 420; i++) { const sg = i % 2 ? 1 : -1, x = sg * (3.5 + rnd(i + 70) * 6), z = -1.3 + rnd(i + 71) * 3.9; if (inField(x, z) && !(sg > 0 && x < 4.6)) P.push([x, z, .8 + rnd(i + 72) * .4, rnd(i + 73) * 6, rnd(i + 74)]); }
  for (let i = 0; i < 700; i++) P.push([-9 + rnd(i + 80) * 18, 5.5 + rnd(i + 81) * 4, .5 + rnd(i + 82) * .3, rnd(i + 83) * 6, rnd(i + 84)]);
  const stalk = new THREE.InstancedMesh(bladeGeo(9, .72, .13, .017), leafMat('#b8c03a'), P.length), H = 5;
  const head = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), std('#f0b828', {emissive: '#4a3000'}), P.length * H); for (const m of [stalk, head]) { m.frustumCulled = false; m.receiveShadow = true; scene.add(m); }
  const d = new THREE.Object3D(); let last = -9;
  U.padi = (eat, t) => { const key = Math.round(eat * 600) + Math.round(t * 30) * 1000; if (key === last) return; last = key;
    P.forEach(([x, z, s, a, th], i) => { const gone = th < eat && z < 5, w = .045 * Math.sin(t * 1.8 + x * .8 + z * .6); d.position.set(x, 0, z); d.rotation.set(0, a, 0); d.scale.set(s, gone ? s * .22 : s, s); d.rotation.z = w; d.updateMatrix(); stalk.setMatrixAt(i, d.matrix);
      for (let j = 0; j < H; j++) { const b = a + j * 1.256, rr = .13 + .08 * rnd(i + j); d.position.set(x + Math.cos(b) * rr * s - w * .5, (.56 + .16 * rnd(i * 3 + j)) * s, z + Math.sin(b) * rr * s); d.rotation.set(Math.sin(b) * .8, b, -Math.cos(b) * .8); if (gone) d.scale.setScalar(0); else d.scale.set(.026 * s, .085 * s, .026 * s); d.updateMatrix(); head.setMatrixAt(i * H + j, d.matrix); } });
    stalk.instanceMatrix.needsUpdate = head.instanceMatrix.needsUpdate = true; };
}
function saung(g) { const s = group(g, SAUNG.x, 0, SAUNG.z); for (const x of [-1.25, 1.25]) for (const z of [-.7, .7]) { rod(V(x, 0, z), V(x, 2.75, z), .065, '#c9a04e', s); }
  box(2.75, .12, 1.65, '#a8803c', s, 0, .82, 0); for (let i = 0; i < 17; i++) box(.13, .05, 1.66, i % 2 ? '#c9a04e' : '#b8904a', s, -1.29 + i * .161, .9, 0);
  for (const y of [1.35, 1.65]) rod(V(-1.25, y, -.7), V(1.25, y, -.7), .04, '#a8803c', s); for (let i = 0; i < 9; i++) rod(V(-1.1 + i * .27, .9, -.7), V(-1.1 + i * .27, 1.65, -.7), .025, '#c9a04e', s);
  const rf = group(s, 0, 2.72, 0); for (const sg of [-1, 1]) { const p = box(3.4, .1, 1.35, '#a4803e', rf, 0, .3, sg * .55); p.rotation.x = sg * .5; for (let i = 0; i < 46; i++) rod(V(-1.66 + i * .074, .02, sg * 1.13), V(-1.66 + i * .074 + (rnd(i) - .5) * .05, -.2 - rnd(i + sg) * .12, sg * 1.2), .016, i % 2 ? '#c8a04a' : '#8a6a34', rf); } rod(V(-1.72, .63, 0), V(1.72, .63, 0), .08, '#8a6a34', rf);
  for (let i = 0; i < 3; i++) box(.55, .08, .26, '#8a5c32', s, -.85, .2 + i * .22, 1.2 - i * .17);
  cyl(.14, .1, .26, '#c8603a', s, 1.0, 1.06, -.35); ball(.13, '#6aaa3a', s, .72, 1.05, -.4); for (let i = 0; i < 6; i++) ball(.075, '#ffd23c', s, .55 + rnd(i) * .3, .98, -.1 + rnd(i + 2) * .25, 1, .7, 1.4);
  { const c = mesh(new THREE.ConeGeometry(.36, .17, 20), '#d8b060', s, -1.05, 1.95, -.66); c.rotation.x = 1.45; } }
function buildWorld() {
  scene.add(sun, sun.target, hemi, rim);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, {left: -11, right: 11, top: 12, bottom: -10, near: 1, far: 60}); sun.shadow.bias = -.0003; sun.shadow.normalBias = .03;
  U.sky = new THREE.ShaderMaterial({side: THREE.BackSide, depthWrite: false, fog: false, uniforms: {top: {value: new THREE.Color('#3a86d8')}, hor: {value: new THREE.Color('#d8f0ff')}},
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec3 d; uniform vec3 top,hor; void main(){ float y=max(d.y,0.); gl_FragColor=vec4(mix(hor,top,pow(clamp(y*2.2,0.,1.),.6)),1.);\n#include <colorspace_fragment>\n}'});
  U.skyM = new THREE.Mesh(new THREE.SphereGeometry(280, 32, 24), U.sky); scene.add(U.skyM);
  U.sunball = new THREE.Mesh(new THREE.SphereGeometry(7, 32, 24), glow('#fff2a0', 1.5)); U.sunball.material.fog = false; scene.add(U.sunball);
  U.clouds = group(scene); for (let i = 0; i < 12; i++) { const c = group(U.clouds, -50 + i * 9, 17 + rnd(i) * 16, -75 - rnd(i + 2) * 30); c.scale.setScalar(1 + rnd(i + 4)); for (let j = 0; j < 6; j++) ball(1.3 - Math.abs(j - 2.5) * .24, mat('#ffffff', {emissive: '#8a98a8'}), c, (j - 2.5) * 1.1, rnd(i + j) * .6, 0, 1, .7, 1).castShadow = false; }
  const g = group(scene); ground(g, '#6a8a34', 90, -.06, -20);
  // tanah lapang di tengah (pematang lebar), lumpur sawah, pematang melintang
  const pad = (w, d, c, x, y, z) => { const m = mesh(new THREE.PlaneGeometry(w, d), c, g, x, y, z, false); m.rotation.x = -Math.PI / 2; return m; };
  pad(27, 14.4, '#7a4c2c', 0, -.035, -8.6); pad(7.4, 4.1, '#c49a64', 0, .002, .65); pad(40, 1.0, '#b08455', 0, .004, 2.55); pad(9, 4.6, '#7a4c2c', 0, -.02, 7.4);
  for (const z of [-1.3, -5.6, -10.4]) for (let i = 0; i < 70; i++) { const x = -13 + i * .38; if (z > -2 && Math.abs(x - SAUNG.x) < 1.6) continue; ball(.24, i % 3 ? '#8a6a3c' : '#7a5a34', g, x, -.04, z + (rnd(i + z) - .5) * .1, 1.2, .55, 1); }
  tufts(g, 700, [-12, 12, -1.45, -1.1], '#6aaa3a', .24, (x) => Math.abs(x - SAUNG.x) < 1.5, 3); tufts(g, 500, [-11, 11, -5.8, -5.4], '#6aaa3a', .26, null, 9); tufts(g, 400, [-11, 11, -10.6, -10.2], '#6aaa3a', .3, null, 13);
  // parit di depan, dengan batu, teratai, bebek
  U.water = water(g, '#4a9ab0', .012, 44, 1.75, 90, .012); U.water.m.position.z = 3.9;
  for (const z of [3.04, 4.78]) for (let i = 0; i < 130; i++) mesh(new THREE.DodecahedronGeometry(.07 + rnd(i + z) * .09, 0), ['#8a8a92', '#a89a8a', '#6a6a72'][i % 3], g, -13 + i * .2 + rnd(i) * .1, .02, z + (rnd(i + 3) - .5) * .14);
  tufts(g, 420, [-11, 11, 4.8, 5.4], '#5aa838', .3, null, 21); tufts(g, 160, [-11, 11, 2.86, 3.0], '#7ab84a', .2, (x) => Math.abs(x) < 1.2, 27);
  for (let i = 0; i < 22; i++) { const x = -9 + rnd(i + 5) * 18, z = 3.3 + rnd(i + 6) * 1.2; mesh(flat(), '#3f9a44', g, x, .045, z, false).scale.setScalar(.14 + rnd(i) * .09); if (i % 3 === 0) for (let j = 0; j < 6; j++) ball(.05, '#ff9ac8', g, x + Math.cos(j * 1.05) * .06, .08, z + Math.sin(j * 1.05) * .06, 1.3, .5, 1); }
  U.ducks = ['#fbf6ea', '#c8985a', '#fbf6ea', '#8a6a4a', '#fbf6ea'].map((c, i) => duck(g, c));
  // detail tanah
  pebbles(g, 420, [-3.6, 3.6, -1.0, 2.9], ['#8a7460', '#c8b49a', '#6a5a4a', '#a89078'], .055, 3); litter(g, 300, [-3.6, 3.6, -1.1, 3], ['#c8902a', '#a86a1a', '#8aaa3a', '#e8c84a'], .07, 3);
  tufts(g, 300, [-3.7, 3.7, -1.1, 2.9], '#6aaa3a', .2, (x, z) => Math.abs(x) < 2.0 && z > -.2, 33); flowers(g, 90, [-4, 4, -1.15, 2.9], (x, z) => Math.abs(x) < 2.1 && z > -.3, 5);
  saung(g);
  // sungai kecil di kanan, jembatan bambu, kincir air
  U.river = water(g, '#4a9ab0', .02, 2.2, 22, 40, .016); U.river.m.position.set(7.5, .02, -7);
  for (let i = 0; i < 90; i++) for (const sg of [-1, 1]) if (i % 2 === 0) mesh(new THREE.DodecahedronGeometry(.14 + rnd(i + sg) * .14, 0), '#7a7a82', g, 7.5 + sg * 1.18, .03, 3 - i * .24);
  for (let i = 0; i < 16; i++) box(.17, .06, 1.1, i % 2 ? '#c9a04e' : '#b8904a', g, 6.15 + i * .18, .3 + Math.sin(i / 15 * Math.PI) * .28, -.6);
  for (const z of [-1.12, -.08]) { let p = V(6.15, .9, z); for (let i = 1; i <= 8; i++) { const q = V(6.15 + i * .34, .9 + Math.sin(i / 8 * Math.PI) * .28, z); rod(p, q, .035, '#a8803c', g); rod(V(q.x, q.y - .6, z), q, .025, '#a8803c', g); p = q; } }
  { const stand = group(g, 6.2, 0, -4.2); stand.rotation.y = -.5; const wh = U.wheel = group(stand, 0, 1.25, 0); for (const z of [-.18, .18]) mesh(new THREE.TorusGeometry(1.15, .055, 8, 40), '#c9a04e', wh, 0, 0, z); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, x = Math.cos(a) * 1.15, y = Math.sin(a) * 1.15; rod(V(0, 0, 0), V(x, y, 0), .032, '#a8803c', wh); const t = cyl(.07, .07, .42, '#8ab04a', wh, x, y, 0); t.rotation.x = Math.PI / 2; t.rotation.z = .5; } for (const z of [-.3, .3]) { rod(V(-.6, 0, z), V(0, 1.25, z), .06, '#8a5c32', stand); rod(V(.6, 0, z), V(0, 1.25, z), .06, '#8a5c32', stand); } }
  // lumpur, kerbau, petani
  mesh(flat(), '#6b4125', g, -5.4, .006, -2.9, false).scale.set(1.9, 1, 1.9); kerbau(g, -4.9, -3.1);
  U.farmers = [[2, -6.6, -4.4, 1.45], [9, -2.4, -5.6, 1.35], [14, 4.8, -5.6, 1.4], [21, -8.6, -5.6, 1.4], [6, 1.6, -10.4, 1.4], [17, 9.6, -3.2, 1.45], [3, -3.8, -10.4, 1.4]].map(([i, x, z, h]) => { const c = person(i, x, z, h, {parent: g, y: -.12, tint: '#f4ece8'}); const cap = mesh(new THREE.ConeGeometry(h * .36, h * .2, 20), '#d8b060', c, 0, h * 1.02, .03); return c; });
  // tali pengusir burung: tiang, kain warna-warni, kaleng
  for (const [z, x0, x1, y] of [[-3.3, -9, 1.0, 1.75], [-7.8, -10, 10, 1.9]]) { for (let x = x0; x <= x1; x += (x1 - x0) / 4) rod(V(x, 0, z), V(x, y + .12, z), .04, '#c9a04e', g); for (let k = 0; k < 4; k++) flagLine(g, V(x0 + k * (x1 - x0) / 4, y, z), V(x0 + (k + 1) * (x1 - x0) / 4, y, z), 11, .22, ['#e8424a', '#ffffff', '#ffd23c', '#2f9ad8', '#e8424a']); for (let k = 0; k < 4; k++) { const c = cyl(.07, .07, .15, '#c8d0d8', g, x0 + (k + .5) * (x1 - x0) / 4 + .1, y - .5, z, 12); sways.push({o: c, a: .3, f: 2.4 + k * .4}); } }
  // tepi: pohon, pisang, semak, pagar, rumah
  house(g, -9.6, -3.4, .6, '#e0bc7a', '#b8482c', .95); house(g, 11.6, -5.5, -.6, '#bfe0d0', '#2f7ac8', .95);
  for (const [x, z, h, l] of [[-7.6, -1.4, 5.4, .7], [-11, -9, 6, .5], [9.8, -1.8, 5.6, -.7], [12, -10, 6.4, -.5], [-6.4, 6.2, 4.6, .8], [5.8, -13, 5, .4]]) palm(g, x, z, h, l);
  for (const [x, z, s, i] of [[-6.8, .2, 1.1, 1], [-5.6, 2.0, .9, 2], [5.4, .6, 1, 3], [6.0, 2.1, .85, 4], [9.6, 1.6, 1.2, 5], [-8.8, -6.4, 1.2, 6], [4.6, -3.6, 1.1, 7]]) banana(g, x, z, s, i);
  tree(g, -8.4, -10.8, 3.8, 1.7, '#3f8a34', '#f0a824', 5); tree(g, 10.6, -12.4, 4, 1.8, '#357a30', null, 19); tree(g, 4.9, -2.6, 3.0, 1.2, '#3f8a34', '#d8443c', 29);
  for (const [x, z, r, f] of [[-4.3, -.9, .5, '#ff4a5a'], [-4.6, 1.4, .55, '#ffd23c'], [4.6, 1.5, .5, '#ff7ae0'], [-4.0, 2.6, .35, null], [5.6, -1.6, .6, '#ffffff'], [-6.4, 5.2, .7, '#ff4a5a'], [6.4, 5.4, .7, '#ffd23c']]) bush(g, x, z, r, '#3f8a34', f, Math.round(x * 5 + 50));
  for (let x = -11; x <= -4.4; x += .34) rod(V(x, 0, 1.1), V(x, .75 + rnd(x) * .12, 1.1), .045, '#c9a04e', g); rod(V(-11, .5, 1.15), V(-4.4, .5, 1.15), .032, '#a8803c', g);
  basket(g, 1.55, -.55, 0, '#ffd23c'); for (let i = 0; i < 26; i++) ball(.03, '#f0c030', g, 1.55 + (rnd(i) - .5) * .45, .34 + rnd(i + 2) * .08, -.55 + (rnd(i + 3) - .5) * .45, 1, 1.6, 1);
  crate(g, 3.9, .7, .4, .8); basket(g, -2.9, .1, 0, '#8ab83a'); { const c = mesh(new THREE.ConeGeometry(.42, .2, 20), '#d8b060', g, -2.9, .43, .1); c.rotation.z = .12; }
  for (const [x, z] of [[-4.5, -.95], [-4.15, -.85]]) { rod(V(x, 0, z), V(x + .2, 1.5, z), .025, '#8a5c32', g); box(.34, .09, .05, '#8a8a98', g, x + .2, 1.5, z); }
  // sawah bertingkat, kampung, bukit, gunung
  for (let i = 0; i < 7; i++) { box(90, .38, 2.4, i % 2 ? '#8ab83a' : '#c8c040', g, 0, i * .34, -17.5 - i * 2.4); box(90, .09, .22, '#7a5a34', g, 0, i * .34 + .2, -16.4 - i * 2.4); }
  scatter(g, bladeGeo(5, .46, .1, .015), leafMat('#c8c83a'), 2200, (d, i) => { const r = i % 7; d.position.set(-28 + rnd(i) * 56, r * .34 + .19, -17.5 - r * 2.4 + (rnd(i + 2) - .5) * 1.9); d.scale.setScalar(.8 + rnd(i + 3) * .5); });
  for (let i = 0; i < 9; i++) person(i * 3 + 1, -17 + i * 4.3 + rnd(i) * 2, -17.5 - (i % 3) * 2.4, 1.3, {parent: g, y: (i % 3) * .34 + .1, tint: '#f4ece8'});
  for (let i = 0; i < 26; i++) palm(g, -36 + i * 2.9 + rnd(i) * 1.5, -34 - rnd(i + 1) * 4, 4.5 + rnd(i + 2) * 3, i % 2 ? .6 : -.6);
  for (let i = 0; i < 9; i++) house(g, -24 + i * 6 + rnd(i) * 2, -37 - rnd(i + 1) * 2, (rnd(i + 2) - .5) * .8, ['#f4d890', '#8ad0d8', '#f4c8a0', '#ffffff'][i % 4], ['#c8482c', '#2f7ac8', '#c8682a', '#8a4a80'][(i + 1) % 4], 1.1);
  hills(g, [[-30, -55, 24, 13, '#4a8a5a'], [4, -64, 30, 15, '#3f7a62'], [36, -54, 24, 12, '#5a9a52']], 5);
  mesh(new THREE.ConeGeometry(34, 34, 48), '#5a7ab0', g, -14, 14, -100, false); mesh(new THREE.ConeGeometry(8.6, 8.6, 48), '#e8f0f8', g, -14, 26.8, -99.6, false); mesh(new THREE.ConeGeometry(26, 24, 48), '#6a8aba', g, 34, 9, -104, false);
  bigClouds(g, 7);
  padi(); orangan();
  // hujan dan pelangi
  U.rain = new THREE.InstancedMesh(new THREE.CylinderGeometry(.006, .006, .34, 4), new THREE.MeshBasicMaterial({color: '#d8ecff', transparent: true, opacity: .65, depthWrite: false}), 900); U.rain.frustumCulled = false; scene.add(U.rain);
  U.bow = group(scene, 0, -5, -88); ['#ff4a4a', '#ff9a2a', '#ffe040', '#5ad85a', '#4ab8ff', '#7a5ae8'].forEach((c, i) => { const m = new THREE.Mesh(new THREE.TorusGeometry(34 - i * 1.1, .56, 6, 90, Math.PI), new THREE.MeshBasicMaterial({color: c, transparent: true, opacity: .5, depthWrite: false, fog: false})); U.bow.add(m); });
  U.flock = Array.from({length: 84}, pipit);
}
function updateCrowd(cam, t) {
  const w = V(0, 0, 0), q = new THREE.Quaternion();
  for (const {c, m, tint} of CR.cards) { if (c.userData.y0 === undefined) c.userData.y0 = c.position.y; c.position.y = c.userData.y0 + .03 * Math.max(0, Math.sin(t * 4 + c.id % 17));
    c.getWorldPosition(w); c.parent.getWorldQuaternion(q); c.rotation.set(0, Math.atan2(cam.x - w.x, cam.z - w.z), 0); c.quaternion.premultiply(q.invert()); m.color.set(tint); }
}
// ================================================================ animasi
// titik hinggap di orang-orangan
const PERCH = [[-.8, 1.27], [.78, 1.27], [-.55, 1.27], [.55, 1.27], [-.27, 1.4], [.3, 1.4], [0, 2.26], [-.14, 2.28], [.15, 2.27]];
function birdsAt(t, k) {
  const fly = (o, a, b, u, ph) => { const p = a.clone().lerp(b, ease(u)); p.y += Math.sin(u * Math.PI) * .7; o.b.position.copy(p); o.b.rotation.set(0, Math.atan2(b.x - a.x, b.z - a.z), 0); o.wing.forEach((w, j) => w.rotation.z = (j ? 1 : -1) * .9 * Math.sin(t * 24 + ph)); o.h.rotation.x = 0; };
  const sit = (o, p, i, peck) => { const hop = Math.max(0, Math.sin(t * 6 + i * 2.3)); o.b.position.set(p.x, p.y + .06 + (peck && i % 3 === 0 ? hop * .08 : 0), p.z); o.b.rotation.set(0, Math.sin(i * 7.3 + t * (peck ? .7 : .4)) * 1.6, 0); o.wing.forEach((w, j) => w.rotation.z = (j ? -1 : 1) * .12); o.h.rotation.x = peck ? Math.max(0, Math.sin(t * 9 + i * 1.7)) * .9 : .15 * Math.sin(t * 4 + i); };
  U.flock.forEach((o, i) => {
    o.b.visible = false; o.b.scale.setScalar(1.15);
    const far = V((i % 2 ? 1 : -1) * (6 + rnd(i) * 6), 4 + rnd(i + 1) * 4, -6 - rnd(i + 2) * 8);
    if (t < 12.3) { if (i < 12 && t > 5.6) { o.b.visible = true; const u = (t * .11 + i * .083) % 1; o.b.position.set(9 - u * 18 + rnd(i) * 1.5, 3.3 + rnd(i + 3) * 1.4 + .2 * Math.sin(t * 3 + i), -4.5 - rnd(i + 4) * 3); o.b.rotation.set(0, -1.57, 0); o.wing.forEach((w, j) => w.rotation.z = (j ? 1 : -1) * .9 * Math.sin(t * 22 + i)); o.b.scale.setScalar(1.5); } return; }
    if (t < 35.5) return;
    if (t < 63.7) {
      if (i < 9) { const t0 = 35.8 + i * .34, q = PERCH[i], p = V(ORANG.x + q[0], q[1], ORANG.z + .05); if (t < t0) return; o.b.visible = true; const u = seg(t, t0, t0 + 1.2);
        if (i >= 6 && t < 44.7) p.y = 2.2; if (u < 1) fly(o, far, p, u, i); else sit(o, p, i, false); if (i >= 6 && t >= 44.7) o.b.position.y += .06; return; }
      const t0 = i < 30 ? 37.6 + rnd(i + 5) * 2.6 : 41.3 + rnd(i + 5) * 2.8; if (t < t0) return; o.b.visible = true;
      let p = i % 2 ? V(-3.7 + rnd(i + 6) * 2.4, .72 + rnd(i + 11) * .18, -1.5 - rnd(i + 7) * 1.9) : V(-4.6 + rnd(i + 6) * 7, .75, -1.6 - rnd(i + 7) * 4.6); if (p.x > 1.0 && p.z > -3.2) p.x -= 3; if (t > 47.6) p.y = .16;
      const u = seg(t, t0, t0 + 1.3);
      if (t > 50.4) { const t1 = 50.4 + rnd(i + 9) * 1.2, v = seg(t, t1, t1 + 1.8); if (v > 0) { if (v >= 1) { o.b.visible = false; return; } fly(o, p, far, v, i); return; } }
      if (u < 1) fly(o, far, p, u, i); else sit(o, p, i, true); return; }
    // besoknya: hinggap di Kabayan
    if (i < 11) { o.b.visible = true; const h = k.head.getWorldPosition(V(0, 0, 0)); const q = i < 3 ? V(h.x + (i - 1) * .2, h.y + .72 - (i === 1 ? 0 : .08), h.z) : V(ORANG.x + (i % 2 ? 1 : -1) * (.62 + Math.floor((i - 3) / 2) * .17), 1.56, ORANG.z + .12);
      if (i >= 9) { q.set(2.2 - (i - 9) * .5, .06, .9 + (i - 9) * .2); sit(o, q, i, true); return; } if (t > 70.35 && t < 71.5) { q.y += Math.sin(seg(t, 70.35, 71.5) * Math.PI) * .7; o.wing.forEach((w, j) => w.rotation.z = (j ? 1 : -1) * .9 * Math.sin(t * 24 + i)); o.b.position.copy(q); return; } sit(o, q, i, false); }
  });
}
window.renderAt = t => {
  const k = U.kab, a = U.abah;
  k.root.visible = a.root.visible = true; k.root.rotation.x = a.root.rotation.x = 0;
  for (const o of [U.q, U.bang, U.think, U.lamp, U.bed, U.cloth, U.hat, U.angry, ...U.stars, ...U.drops, ...U.zzz]) o.visible = false;
  const hw = c => c.head.getWorldPosition(V(0, 0, 0));
  const pop = (o, a_, b_, pos, sz) => { if (t < a_ || t >= b_) return; o.visible = true; const g = seg(t, a_, a_ + .2), s_ = sz * (ease(g) + Math.sin(g * 3.14) * .4); o.position.copy(pos); o.scale.set(s_, s_, 1); };
  const spark = (c, n, r, sz) => U.stars.slice(0, n).forEach((o, i) => { const an = i / n * 6.283 + t * 1.6; o.visible = true; o.position.set(c.x + Math.cos(an) * r, c.y + Math.sin(an * 1.3) * r * .7, c.z + Math.sin(an) * .3); o.scale.setScalar(Math.max(.001, sz * Math.abs(Math.sin(t * 5 + i)))); });
  const sweat = c => { const h = hw(c); U.drops.forEach((o, i) => { const age = (t * 1.4 + i / 4) % 1, sg = i % 2 ? 1 : -1; o.visible = true; o.position.set(h.x + sg * (.34 + age * .25), h.y + .22 - age * age * .5, h.z + .34); }); };
  const zzz = () => { const h = hw(k); U.zzz.forEach((z, i) => { const u = (t * .55 + i / 3) % 1; z.visible = true; z.position.set(h.x + .1 + u * .4, h.y + .35 + u * .9, h.z + .2); z.scale.setScalar(.2 + u * .26); }); };
  const think = (pos, obj, sc) => { U.think.visible = true; U.think.position.copy(pos); U.think.scale.setScalar(sc); if (obj) { obj.visible = true; obj.position.copy(pos); obj.scale.setScalar(sc); } };
  let cam, look, fov = 45;
  const shot = (t0, t1, p0, l0, p1, l1, f = 45) => { const u = seg(t, t0, t1); cam = mix3(p0, p1, u); look = mix3(l0, l1, u); fov = f; };

  const eve = t > 47.6 && t < 63.7 ? 1 : 0, dawn = t >= 63.7 ? 1 : t < 5.6 ? 1 - seg(t, 2, 5.6) : 0, wet = seg(t, 31.8, 32.6) * (1 - seg(t, 34.9, 35.7));
  U.sky.uniforms.top.value.set('#2f7ed8').lerp(new THREE.Color('#6a5aa8'), eve * .75).lerp(new THREE.Color('#7a9ac8'), wet * .8).lerp(new THREE.Color('#6a9ad8'), dawn * .5);
  U.sky.uniforms.hor.value.set('#d8f0ff').lerp(new THREE.Color('#ffb070'), eve).lerp(new THREE.Color('#ffe0c0'), dawn).lerp(new THREE.Color('#b0c0d0'), wet);
  sun.color.set('#fff0d0').lerp(new THREE.Color('#ffa050'), eve * .75).lerp(new THREE.Color('#ffd8a8'), dawn * .7); sun.intensity = 3.35 - eve * .45 - wet * 1.6;
  hemi.color.set('#bcd8ff'); hemi.groundColor.set('#8a6a3a'); hemi.intensity = .95 + wet * .25; rim.color.set('#cfe6ff'); rim.intensity = .7; scene.environmentIntensity = .85;
  FACE_TINT.set('#f4ece8').lerp(new THREE.Color('#f0c8b0'), eve * .6).lerp(new THREE.Color('#c8d4e0'), wet * .6);
  U.sunball.visible = wet < .5; U.sunball.position.set(45 - eve * 10, 85 - eve * 62 - dawn * 50, -190); U.clouds.position.x = t * .15 - 6;
  scene.fog = new THREE.Fog(new THREE.Color('#cfe6f6').lerp(new THREE.Color('#f0b890'), eve).lerp(new THREE.Color('#e8e8f0'), dawn).lerp(new THREE.Color('#a8b8c8'), wet), 40 - dawn * 22 - wet * 20, 215 - dawn * 80 - wet * 90);
  // ---------- gerak alam
  U.water.update(t); U.river.update(t); U.wheel.rotation.z = -t * .8;
  sways.forEach((s, i) => s.o.rotation.z = s.a * Math.sin(t * s.f + i));
  U.ducks.forEach((d, i) => { const sp = i % 2 ? .34 : .26, x = ((i * 2.3 + t * sp + 1) % 14) - 7; d.position.set(x, .02 + .015 * Math.sin(t * 4 + i), 3.5 + (i % 3) * .32 + .12 * Math.sin(t * .8 + i)); d.rotation.y = 1.57 + .2 * Math.sin(t * 1.3 + i); d.children[1].rotation.x = Math.max(0, Math.sin(t * 1.7 + i * 2.1) - .6) * 2.2; });
  { const K_ = U.kerbau; K_.h.rotation.x = .22 + .2 * Math.sin(t * .9); K_.h.rotation.y = .15 * Math.sin(t * .5); K_.tail.rotation.z = .5 * Math.sin(t * 2.6); }
  U.padi(t >= 63.7 ? 1 : seg(t, 38.2, 47.4) * 1.001, t);
  { const d = new THREE.Object3D(); U.rain.visible = wet > 0; if (wet > 0) { for (let i = 0; i < 900; i++) { const u = (t * (1.5 + rnd(i) * .5) + rnd(i + 1)) % 1; d.position.set(-8 + rnd(i + 2) * 16 - u * .5, 8 * (1 - u), -8 + rnd(i + 3) * 14); d.rotation.z = -.07; d.scale.setScalar(rnd(i + 4) < wet ? 1 : 0); d.updateMatrix(); U.rain.setMatrixAt(i, d.matrix); } U.rain.instanceMatrix.needsUpdate = true; } }
  U.bow.visible = t > 35.1 && t < 47.6; U.bow.children.forEach(m => m.material.opacity = .55 * seg(t, 35.1, 36.2));
  // ---------- orang-orangan
  const O = U.or, built = t >= 22.2 && t < 63.7;
  O.g.visible = built || t >= 63.7; O.g.position.copy(ORANG); O.g.rotation.set(0, 0, built ? .025 * Math.sin(t * 2.2) : 0);
  const grow = (g_, t0) => { g_.visible = t >= t0 && t < 63.7; const u = seg(t, t0, t0 + .35); g_.scale.setScalar(.01 + ease(u) + Math.sin(u * Math.PI) * .18); };
  O.frame.visible = true; const fu = ease(seg(t, 22.2, 22.8)); O.frame.scale.set(1, t >= 63.7 ? .9 : .05 + .95 * fu, 1);
  grow(O.head, 22.9); grow(O.sarung, 25.6); grow(O.peci, 27.7); O.nest.visible = t >= 44.7 && t < 63.7; { const u = seg(t, 44.7, 46.2); O.nest.scale.setScalar(.01 + ease(u)); }
  U.peciAbah.visible = t < 12.3; U.caping.visible = false;
  // ---------- tokoh
  const A = {x: -.72, z: .95, yaw: .45, face: 'grin'}, K = {x: .72, z: 1.0, yaw: -.45, face: 'grin'};
  if (t < 12.3) {
    if (t < 4.9) { A.face = 'smirk'; A.hl = [-.4, -1.35, .15]; A.hr_ = [.3, -.9, .7]; K.face = 'sly'; K.hr = .1; K.hl = [-.1, -.9, .9]; K.hr_ = [.1, -.9, .9]; }
    else if (t < 9.1) { const pt = ease(seg(t, 5.6, 6.0)); A.face = 'rage'; A.yaw = .5; A.hr_ = [lerp(.35, 1.35, pt), lerp(-1.45, .5, pt), .35]; A.hl = [-.75, -.9, .2]; A.lean = .07; K.face = 'shock'; K.lean = -.1; K.hl = [-.6, -.9, .4]; K.hr_ = [.6, -.9, .4]; }
    else { const s_ = ease(seg(t, 9.15, 9.45)); K.face = 'laugh'; K.hr_ = [lerp(.35, .12, s_), lerp(-1.45, .75, s_), lerp(.15, .85, s_)]; K.hl = t > 10.7 ? [.25, -.4, .95] : [-.35, -1.45, .15]; K.lean = -.1; K.hp = -.08; A.face = 'smirk'; }
    mouth('abah', A, t); if (A.talk) A.face = 'shout';
  } else if (t < 20.8) { a.root.visible = false; const u = ease(seg(t, 12.3, 16.6));
    Object.assign(K, {x: lerp(-3.4, .3, u), z: 1.0, yaw: lerp(1.1, 0, seg(t, 16.0, 16.8)), face: 'sly', hr_: [-.12, .15, .9], hl: [-.1, -1.0, .9], hp: .12, hr: .1}, t < 16.6 ? walk(t * .8, {hr_: [-.12, .15, .9]}) : {});
    if (t >= 18.3) { const st = ease(seg(t, 18.3, 18.9)); Object.assign(K, {face: 'laugh', hr: .2, hp: -.2, lean: -.1 * st, hl: [lerp(-.1, -.8, st), lerp(-1, .9, st), .3], hr_: [lerp(-.1, .8, st), lerp(.15, .9, st), .3]}); }
  } else if (t < 31.6) { a.root.visible = false;
    if (t < 24.4) Object.assign(K, {x: .62, z: .55, yaw: -.5, face: t < 21.95 ? 'shock' : 'grin', hr_: t < 21.95 ? [.5, .55, .6] : [-1.0, .1, .5], hl: t < 21.95 ? [-.5, -.9, .5] : [-.8, -.7, .7], hop: t < 21.95 ? .25 * Math.sin(seg(t, 20.8, 21.4) * Math.PI) : .06 * Math.abs(Math.sin(t * 9))});
    else if (t < 28.7) { const h0 = t < 26.5, u = ease(seg(t, h0 ? 24.9 : 27.0, h0 ? 25.6 : 27.7)); Object.assign(K, {x: .35, z: .15, yaw: -1.05, face: 'grin', hl: [-.2, lerp(-.8, h0 ? -.5 : .55, u), 1.05], hr_: [.2, lerp(-.8, h0 ? -.5 : .55, u), 1.05], lean: .08 * u}); }
    else { const back = ease(seg(t, 28.7, 29.4)); Object.assign(K, {x: lerp(.35, .72, back), z: lerp(.15, .9, back), yaw: lerp(-1.05, -.25, back), face: 'laugh', hr_: [.1, -.45, 1.0], hl: [-.6, -.9, .3], lean: -.1, hop: t > 30.1 ? .08 * Math.abs(Math.sin(t * 11)) : 0}); }
  } else if (t < 53.6) {   // Kabayan di saung
    const bed = {x: SAUNG.x - .95, y: .86, z: SAUNG.z + .15, yaw: 0, lie: .86, face: 'smirk', hl: [.1, -.95, .85], hr_: [-.15, -1.0, .9], fl: [0, .1, .25], fr: [.1, .35, .5], squash: .03 * Math.sin(t * 3.1)};
    if (t < 33.7) { const u = seg(t, 31.6, 32.8), j = seg(t, 32.8, 33.7);
      Object.assign(K, u < 1 ? {x: lerp(.72, 1.6, u), z: lerp(.9, .5, u), yaw: 1.3, face: 'laugh', ...walk(t)} : {...bed, x: lerp(1.6, bed.x, ease(j)), y: lerp(0, bed.y, ease(j)) + Math.sin(j * Math.PI) * .7, z: lerp(.5, bed.z, ease(j)), lie: bed.lie * ease(seg(t, 33.1, 33.7)), yaw: lerp(1.3, 0, j)}); }
    else Object.assign(K, bed);
    A.x = -5; a.root.visible = false;
    if (t >= 47.6) { a.root.visible = true; const u = ease(seg(t, 47.6, 49.7)); Object.assign(A, {x: lerp(-3.6, -.5, u), z: 1.0, yaw: lerp(1.3, .25, seg(t, 49.3, 50.0)), face: 'shock', hl: [-.4, -1.35, .2], hr_: [.4, -1.35, .2]}, t < 49.7 ? walk(t) : {});
      if (t >= 50.25) { const sh = Math.sin(t * 26); Object.assign(A, {face: 'rage', lean: .14, yaw: .7, hl: [-.9, .3 + .12 * sh, .5], hr_: [.9, .3 - .12 * sh, .5], hop: .07 * Math.abs(Math.sin(t * 11))}); }
      mouth('abah', A, t); if (A.talk) A.face = 'shout'; }
  } else if (t < 63.7) {
    a.root.visible = true; const get = seg(t, 55.0, 55.9);
    if (t < 55.0) { const up = ease(seg(t, 53.6, 54.2)), rub = .09 * Math.sin(t * 16); Object.assign(K, {x: SAUNG.x - lerp(.95, .4, up), y: .86 - .4 * up, z: SAUNG.z + .5, yaw: -.3 * up, lie: .86 * (1 - up), crouch: .55 * up, face: 'sad', hl: [-.12 + rub, .15, .95], hr_: [.12 - rub, .15, .95], fl: [0, .1, .5], fr: [0, .1, .5]}); K.face = 'sad'; }
    else { Object.assign(K, {x: lerp(2.35, .78, ease(get)), y: lerp(.46, 0, get) + Math.sin(get * Math.PI) * .55, z: lerp(SAUNG.z + .5, 1.0, ease(get)), yaw: -.45, face: 'grin', hl: [-.4, -1.35, .2], hr_: [.35, -1.45, .15]});
      if (t >= 56.6) { const sw = ease(seg(t, 58.6, 59.4)); Object.assign(K, {hr_: [lerp(.4, 1.1, sw), lerp(-.5, .35, sw), lerp(.9, .5, sw)], hl: [lerp(-.4, -1.1, sw), lerp(-.5, .1, sw), lerp(.9, .5, sw)], face: t > 60 ? 'laugh' : 'grin', hr: .08 * Math.sin(t * 3)}); if (t > 61.65) { K.hl = [-.3, -.4, 1.0]; K.hr_ = [.45, .1, .9]; K.lean = -.1; } } }
    Object.assign(A, {x: -.72, z: .95, yaw: .5, face: t > 57.4 ? (t > 61.65 ? 'rage' : 'shock') : 'rage', hl: [-.8, -.9, .25], hr_: [.8, -.9, .25], hy: t > 58.8 && t < 61.4 ? -.45 : 0, lean: t > 61.65 ? .08 : 0});
    mouth('kabayan', K, t);
  } else {   // besoknya
    a.root.visible = true; const itch = seg(t, 67.6, 68.3) * (1 - seg(t, 70.35, 70.6)), no = t >= 70.35;
    Object.assign(K, {x: ORANG.x, y: .22, z: ORANG.z + .22, yaw: 0, face: t < 67.55 ? 'sad' : no ? (t > 71.3 ? 'sad' : 'shock') : 'sly', hl: [-1.15, .42, .1], hr_: [1.15, .42, .1], fl: [.12, .05, 0], fr: [-.12, .05, 0], hr: .06 * Math.sin(t * 1.4)});
    if (itch > 0) { K.hr_ = [lerp(1.15, -.15, itch), lerp(.42, .42, itch), lerp(.1, 1.0, itch)]; K.hp = .06 * Math.sin(t * 20) * itch; }
    Object.assign(A, {x: 1.05, z: 1.0, yaw: -.7, face: 'smirk', hl: [-.3, -1.2, .4], hr_: [.3, -1.2, .4]});
    if (no) { Object.assign(A, {face: 'rage', lean: .14, yaw: -.55, hr_: [.15, .55, .9], hop: .1 * Math.abs(Math.sin(t * 9)), x: .95}); }
    mouth('abah', A, t); if (A.talk) A.face = 'shout'; mouth('kabayan', K, t);
    U.caping.visible = true;
  }
  if (t < 31.6 || (t >= 9.1 && t < 12.3)) mouth('kabayan', K, t);
  setPose(a, A, t); setPose(k, K, t);
  if (t >= 33.7 && t < 53.6) { k.faceMat.map = k.face[Math.sin(t * 3.1) > .2 ? 'grin_b' : 'smirk_b']; zzz(); }
  // sarung dan peci dibawa ke orang-orangan
  if (t >= 24.4 && t < 25.6) { U.cloth.visible = true; U.cloth.position.copy(k.hand(0).lerp(k.hand(1), .5)); U.cloth.rotation.set(0, -1.0, .1 * Math.sin(t * 8)); }
  if (t >= 26.5 && t < 27.7) { U.hat.visible = true; U.hat.position.copy(k.hand(0).lerp(k.hand(1), .5)); U.hat.position.y += .12; }
  birdsAt(t, k);
  // ---------- kamera
  if (t < 2.0) shot(0, 2.0, [3.5, 6.2, 14], [0, 1.0, -7], [1.2, 3.4, 10.5], [0, 1.3, -2], 46);
  else if (t < 5.6) shot(2.0, 5.6, [.7, 2.5, 8.6], [0, 1.4, 0], [.2, 2.0, 7.0], [0, 1.45, .8], 44);
  else if (t < 9.1) { shot(5.6, 9.1, [-1.0, 1.7, 6.6], [-.1, 1.7, .5], [-.5, 1.9, 7.6], [.1, 1.9, 0], 46); pop(U.bang, 5.0, 6.8, hw(k).add(V(.5, .75, 0)), .4); }
  else if (t < 12.3) { shot(9.1, 12.3, [1.1, 1.7, 5.6], [.3, 1.5, 1], [.8, 1.6, 4.6], [.55, 1.55, 1], 44); if (t > 9.5) spark(hw(k).add(V(0, .15, 0)), 7, .62, .18); }
  else if (t < 18.3) { shot(12.3, 18.3, [-2.0, 2.4, 8.2], [-2.0, 1.6, 0], [.6, 2.1, 7.0], [.3, 1.7, .6], 46); const p = hw(k).add(V(.25, 1.35, 0)); if (t > 13.4 && t < 15.9) { think(p, U.lamp, 0); think(p, null, .8); U.flock[0].b.visible = true; U.flock[0].b.position.copy(p); U.flock[0].b.rotation.set(0, 1.1, 0); U.flock[0].b.scale.setScalar(2.9); } if (t >= 15.9) think(p, U.bed, .8); }
  else if (t < 20.8) { shot(18.3, 20.8, [.7, 2.2, 6.2], [.3, 1.9, 1], [.4, 2.0, 5.4], [.35, 1.9, 1], 44); think(hw(k).add(V(.1, 1.35, -.2)), U.bed, .85); zzz(); }
  else if (t < 24.4) { shot(20.8, 24.4, [1.6, 2.2, 7.4], [-.05, 1.5, 0], [1.0, 1.9, 6.2], [-.05, 1.5, 0], 44); pop(U.lamp, 20.85, 22.1, hw(k).add(V(0, 1.05, .1)), 1); if (t >= 20.85 && t < 22.1) { U.lamp.visible = true; U.lamp.scale.setScalar(ease(seg(t, 20.85, 21.1))); spark(U.lamp.position, 8, .45, .2); } }
  else if (t < 28.7) { shot(24.4, 28.7, [1.9, 1.9, 5.8], [-.15, 1.4, -.1], [1.2, 2.2, 4.8], [-.25, 1.65, -.2], 45); }
  else if (t < 31.6) { shot(28.7, 31.6, [.3, 1.9, 6.6], [0, 1.5, 0], [.1, 1.8, 5.6], [.05, 1.55, 0], 45); if (t > 29) spark(V(ORANG.x, 2.0, ORANG.z + .2), 8, .7, .2); }
  else if (t < 33.7) shot(31.6, 33.7, [-.2, 2.3, 8.4], [1.3, 1.5, -.5], [1.2, 2.2, 7.0], [2.2, 1.5, -.8], 46);
  else if (t < 35.5) shot(33.7, 35.5, [1.9, 2.0, 5.2], [2.7, 1.55, -1.1], [2.4, 1.9, 4.2], [2.75, 1.55, -1.1], 44);
  else if (t < 39.55) { shot(35.5, 39.55, [.4, 2.4, 7.2], [-.45, 1.6, -.7], [-.1, 2.0, 5.2], [-.5, 1.6, -.6], 45); pop(U.q, 38.2, 39.55, V(ORANG.x + .65, 2.55, ORANG.z + .3), .38); }
  else if (t < 41.3) shot(39.55, 41.3, [-2.2, 2.3, 1.4], [-2.5, .75, -2.8], [-2.8, 1.9, .5], [-2.7, .7, -3.0], 46);
  else if (t < 44.7) shot(41.3, 44.7, [2.2, 3.4, 8.8], [-1.0, 1.4, -2.4], [.8, 4.0, 9.6], [-.8, 1.3, -3], 48);
  else if (t < 47.6) shot(44.7, 47.6, [.5, 2.6, 3.4], [-.55, 2.1, -.6], [-.2, 2.45, 2.4], [-.55, 2.18, -.6], 45);
  else if (t < 50.25) shot(47.6, 50.25, [1.6, 3.2, 9.4], [-.4, 1.2, -1.5], [.8, 2.4, 7.8], [-.3, 1.4, -.3], 46);
  else if (t < 53.6) { shot(50.25, 53.6, [.7, 1.8, 5.4], [-.3, 1.55, .8], [-.1, 1.7, 4.2], [-.45, 1.65, .9], 44); pop(U.angry, 50.3, 53.6, hw(a).add(V(.55, .55, .2)), .42); }
  else if (t < 56.1) { shot(53.6, 56.1, [1.4, 2.0, 5.4], [2.0, 1.45, -.6], [.8, 2.0, 6.6], [1.0, 1.45, .2], 45); pop(U.q, 54.4, 55.6, hw(k).add(V(.45, .65, 0)), .36); }
  else if (t < 60) shot(56.1, 60, [.6, 2.0, 6.6], [0, 1.45, .9], [-.2, 1.9, 6.0], [.05, 1.45, .9], 45);
  else if (t < 63.7) { shot(60, 63.4, [.4, 3.0, 8.4], [0, 1.2, -.8], [-.6, 4.6, 11], [0, .9, -2.6], 46); sweat(a); }
  else if (t < 67.55) shot(63.7, 67.55, [-1.0, 3.0, 9.4], [0, 1.3, -.8], [0, 2.2, 7.0], [.15, 1.6, -.1], 46);
  else if (t < 70.1) { shot(67.55, 70.1, [-.1, 2.0, 5.0], [-.5, 1.85, -.3], [-.3, 2.0, 4.0], [-.52, 1.95, -.3], 44); sweat(k); }
  else { shot(70.1, 73.3, [.3, 2.0, 6.2], [.2, 1.75, .2], [-.6, 3.4, 10.4], [0, 1.4, -1.2], 46); if (t < 71.5) pop(U.angry, 70.35, 71.5, hw(a).add(V(-.15, .72, .2)), .46); else sweat(k); }
  for (const [at, amp] of [[5.0, .05], [20.85, .05], [50.3, .1], [70.4, .1]]) if (t > at && t < at + .5) { const f = 1 - (t - at) / .5; cam.x += Math.sin(t * 70) * amp * f; cam.y += Math.cos(t * 60) * amp * f; }
  cam.x += .012 * Math.sin(t * 1.3); cam.y += .008 * Math.sin(t);
  camera.fov = fov; camera.position.copy(cam); camera.lookAt(look); camera.updateProjectionMatrix();
  sun.position.set(look.x - 7, 15, 10); sun.target.position.set(look.x, 0, Math.max(look.z, -6));
  updateCrowd(cam, t);
  post(scene, camera, cam.distanceTo(look), 1.22);
  const g2 = OUT.getContext('2d'); g2.filter = 'contrast(1.09)'; g2.drawImage(renderer.domElement, 0, 0); g2.filter = 'none';
  const vg = g2.createRadialGradient(W / 2, H * .46, H * .28, W / 2, H * .5, H * .66); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(20,12,24,.28)'); g2.fillStyle = vg; g2.fillRect(0, 0, W, H);
  const cut = Math.max(0, 1 - Math.abs(t - 63.7) / .3, 1 - Math.abs(t - 47.6) / .12, 1 - Math.abs(t - 12.3) / .12);
  if (cut > 0) { g2.fillStyle = `rgba(12,8,20,${Math.min(1, cut)})`; g2.fillRect(0, 0, W, H); }
  return OUT.toDataURL('image/jpeg', .94);
};
window.boot = async env => {
  ENV = env || [];
  CR.meta = await (await fetch('assets/crowd/crowd.json')).json();
  for (let i = 0; i < CR.meta.foot.length; i++) { const t = new THREE.Texture(await img(`assets/crowd/c${String(i).padStart(2, '0')}.png`)); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; t.anisotropy = 8; CR.tex.push(t); }
  const soft = rgb => canvasTex(64, 64, g => { const r = g.createRadialGradient(32, 32, 3, 32, 32, 31); r.addColorStop(0, `rgba(${rgb},.55)`); r.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
  SOFT = soft('30,16,4'); SOFTW = soft('250,250,255');
  buildWorld(); post = makePost(renderer, W, H);
  { const es = new THREE.Scene(); es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 24), U.sky)); const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(es, 0, .1, 100).texture; }
  U.kab = await Actor.make('hand2', 1.68, 2); U.abah = await Actor.make('x31', 1.74, 5);
  accessories(); U.peciAbah = U.abah.headTop.children[U.abah.headTop.children.length - 1];
  U.caping = group(U.kab.headTop, 0, 1.12, 0); inkHull(mesh(new THREE.ConeGeometry(1.6, .8, 28), '#d8b060', U.caping, 0, .34, 0), .04);
  U.think = group(scene); for (const [x, y, rr] of [[0, 0, .62], [-.55, .05, .45], [.55, .02, .46], [-.25, .35, .42], [.28, .34, .44], [0, -.3, .45], [-.55, -.75, .13], [-.72, -1.0, .08]]) { const c = ball(rr, new THREE.MeshBasicMaterial({color: '#f4f8ff'}), U.think, x, y, -.45, 1, 1, .2); c.castShadow = false; }
  U.bed = group(scene); { const b = group(U.bed, 0, -.08, 0); box(1.0, .12, .42, '#a8743c', b, 0, -.14, 0); box(.3, .16, .34, '#ffffff', b, -.3, .0, 0); box(.6, .14, .4, '#e8424a', b, .18, -.02, 0); for (const x of [-.46, .46]) box(.08, .3, .4, '#8a5c32', b, x, -.12, 0); }
  U.lamp = group(scene); ball(.2, glow('#ffe860', 1.9), U.lamp, 0, .06, 0); cyl(.09, .09, .14, '#a8b0b8', U.lamp, 0, -.17, 0); for (let i = 0; i < 8; i++) { const an = i / 8 * 6.283; rod(V(Math.cos(an) * .28, .06 + Math.sin(an) * .28, 0), V(Math.cos(an) * .4, .06 + Math.sin(an) * .4, 0), .018, glow('#ffd23c', 1.3), U.lamp); }
  U.cloth = group(scene); mesh(new THREE.CylinderGeometry(.19, .29, .42, 18, 1, true), U.or.sarung.children[0].material, U.cloth, 0, -.08, 0).scale.z = .55; mesh(new THREE.TorusGeometry(.19, .035, 8, 24), '#8a3a2a', U.cloth, 0, .13, 0).rotation.x = Math.PI / 2;
  U.hat = group(scene); inkHull(cyl(.23, .265, .23, '#1c1a24', U.hat, 0, 0, 0, 24), .025);
  const sym = (ch, col = '#ffd83c') => { const o = new THREE.Sprite(new THREE.SpriteMaterial({map: canvasTex(128, 128, g => { g.font = '900 112px sans-serif'; g.textAlign = 'center'; g.lineWidth = 14; g.strokeStyle = INK; g.strokeText(ch, 64, 106); g.fillStyle = col; g.fillText(ch, 64, 106); }), depthTest: false, fog: false})); scene.add(o); o.layers.set(1); return o; };
  U.q = sym('?'); U.bang = sym('!!'); U.stars = Array.from({length: 12}, () => sym('\u2726')); U.zzz = Array.from({length: 3}, () => sym('Z', '#ffffff'));
  U.angry = new THREE.Sprite(new THREE.SpriteMaterial({map: canvasTex(128, 128, g => { g.strokeStyle = '#e8242c'; g.lineWidth = 15; g.lineCap = 'round'; for (const [x, y, a0] of [[36, 36, 0], [92, 36, 1], [92, 92, 2], [36, 92, 3]]) { g.beginPath(); g.arc(x, y, 24, a0 * Math.PI / 2, a0 * Math.PI / 2 + Math.PI / 2); g.stroke(); } }), depthTest: false, fog: false})); scene.add(U.angry); U.angry.layers.set(1);
  U.drops = Array.from({length: 4}, () => { const o = mesh(new THREE.SphereGeometry(.055, 10, 8), new THREE.MeshBasicMaterial({color: '#8ad8ff'}), scene, 0, 0, 0, false); o.scale.set(.8, 1.4, .8); o.layers.set(1); return o; });
};
window.ready = true;

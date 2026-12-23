/* =========================================================
   Ouverture : un réseau vivant en 3D (Three.js).
   Un cœur, 8 nœuds de distribution et 74 sites, comme les 74 casernes
   du SDIS de la Sarthe. Au chargement, les liens se déploient depuis le
   cœur et les sites s'allument un par un (le compteur monte jusqu'à 74).
   Ensuite des paquets circulent en continu sur les liens.
   Survol : le site visé et son chemin jusqu'au cœur s'allument.
   Clic : un « ping » part du cœur vers tous les sites.
   Défilement, sur ordinateur (ScrollTrigger) : le réseau se pose à plat et devient
   la carte de la Sarthe ; les 74 sites s'y rallument au fil du texte.
   Sur téléphone, le réseau reste dans l'ouverture et la carte est un SVG.
   Tout le calcul des paquets se fait dans les shaders : rien à recalculer
   en JavaScript à chaque image.
   ========================================================= */
import * as THREE from 'three';

const canvas = document.querySelector('.stage-3d');
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
const query = new URLSearchParams(location.search);
const root = document.documentElement;
const wide = window.matchMedia('(min-width: 901px)');
const forcedP = query.has('p') ? parseFloat(query.get('p')) : null; // capture d'images : ?p=1 = réseau complet, figé
const countEl = document.querySelector('.net-count b');

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const easeOut = (t) => 1 - Math.pow(1 - clamp01(t), 3);

/* ---------- couleurs (reprises du site : bleu d'accent, vert du voyant « disponible ») ---------- */
// les shaders écrivent directement en sRGB : on garde les valeurs telles qu'affichées
const BLUE = new THREE.Color('#5b8cff').convertLinearToSRGB();
const GREEN = new THREE.Color('#5ee3a0').convertLinearToSRGB();

/* ---------- topologie, toujours la même (tirage pseudo-aléatoire à graine fixe) ---------- */
let seed = 20270901;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const randUnit = (v) => { do { v.set(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1); } while (v.lengthSq() > 1 || v.lengthSq() < 0.05); return v.normalize(); };

function buildTopology() {
  const nodes = []; // { p, kind: 0 cœur | 1 distribution | 2 site, parent, on }
  const links = []; // { a, b, start, dur, owner }
  nodes.push({ p: new THREE.Vector3(0, 0, 0), kind: 0, parent: -1, on: 0.05 });

  const DIST = 8, per = [10, 9, 9, 9, 10, 9, 9, 9]; // 74 sites au total
  const dists = [];
  for (let i = 0; i < DIST; i++) {
    const a = (i / DIST) * Math.PI * 2 + (rnd() - 0.5) * 0.35;
    const p = new THREE.Vector3(Math.cos(a) * 2.0, (rnd() - 0.5) * 1.5, Math.sin(a) * 2.0);
    const start = 0.15 + i * 0.07, dur = 0.42;
    const id = nodes.push({ p, kind: 1, parent: 0, on: start + dur }) - 1;
    links.push({ a: 0, b: id, start, dur, owner: id });
    dists.push(id);
  }
  // anneau de secours entre les nœuds de distribution
  for (let i = 0; i < DIST; i++) {
    const a = dists[i], b = dists[(i + 1) % DIST];
    links.push({ a, b, start: 0.9 + i * 0.04, dur: 0.5, owner: -2 });
  }
  // les sites, groupés autour de leur nœud de distribution
  const tmp = new THREE.Vector3(), dir = new THREE.Vector3();
  let order = 0;
  const leaves = [];
  per.forEach((n, i) => {
    const d = nodes[dists[i]];
    for (let j = 0; j < n; j++) leaves.push({ di: i, d });
  });
  // ordre d'allumage : on alterne les groupes pour que tout le réseau s'éclaire en même temps
  leaves.sort((x, y) => (x.k = x.k ?? rnd()) - (y.k = y.k ?? rnd()));
  leaves.forEach((l) => {
    dir.copy(l.d.p).normalize().addScaledVector(randUnit(tmp), 0.5).normalize();
    const p = dir.multiplyScalar(2.9 + rnd() * 1.0);
    p.y *= 0.8;
    const start = Math.max(l.d.on, 0.55 + order * 0.03) + rnd() * 0.05, dur = 0.32;
    order++;
    const id = nodes.push({ p: p.clone(), kind: 2, parent: dists[l.di], on: start + dur }) - 1;
    links.push({ a: dists[l.di], b: id, start, dur, owner: id });
  });
  // positions sur la carte, lues dans le SVG de la page (contour et casernes)
  const at = (c) => new THREE.Vector3((c.getAttribute('cx') - 150) / 46, (150 - c.getAttribute('cy')) / 46, 0);
  const lm = document.querySelector('.viz-map .lm-dot');
  const hub = lm ? at(lm) : new THREE.Vector3();
  const dots = [...document.querySelectorAll('.viz-map .cas-on')];
  const spots = dots.map(at), names = dots.map((c) => ({ name: c.dataset.n, km: c.dataset.km }));
  let k = 0;
  nodes.forEach((n) => {
    n.m = n.kind === 2 && spots[k] ? spots[k] : hub;
    if (n.kind === 2 && names[k]) n.town = names[k];
    n.ord = n.kind === 2 ? (k++ + 0.5) / 74 : 0;
  });
  links.forEach((l) => { l.ord = nodes[l.b].ord; });
  return { nodes, links };
}

/* ---------- shaders ---------- */
const COMMON = /* glsl */`
uniform float uTime, uFade, uScale, uHi, uHiP, uHiT, uMorph, uDep;
attribute float aOrd;
// chaque site quitte le réseau avec un léger décalage
float morphAt(float o) { return smoothstep(0.0, 1.0, clamp(uMorph * 1.35 - o * 0.35, 0.0, 1.0)); }
float depAt(float o) { return smoothstep(o - 0.02, o + 0.005, uDep); }
float depthFade(float z) { return mix(0.35, 1.0, smoothstep(-6.0, 3.5, z)); }
`;

const nodeVert = COMMON + /* glsl */`
attribute float aKind, aOn, aId;
attribute vec3 aMap;
varying float vOn, vFlash, vHi, vKind, vDepth;
void main() {
  float on = smoothstep(aOn - 0.05, aOn + 0.2, uTime);
  float since = uTime - aOn;
  float flash = since > 0.0 ? exp(-since * 2.2) : 0.0;
  float hi = (abs(aId - uHi) < 0.5 || abs(aId - uHiP) < 0.5) ? uHiT : 0.0;
  float size = aKind < 0.5 ? 5.5 : aKind < 1.5 ? 2.5 : 1.3;
  float m = morphAt(aOrd);
  if (aKind > 1.5) { on *= mix(1.0, 0.3 + 0.7 * depAt(aOrd), m); size = mix(size, 1.75, m); flash += m * exp(-abs(uDep - aOrd) * 34.0) * step(aOrd, uDep) * step(uDep, 0.999); }
  else if (aKind > 0.5) size *= 1.0 - m;
  else size = mix(size, 3.4, m);
  vec4 wp = modelMatrix * vec4(mix(position, aMap, m), 1.0);
  vec4 mv = viewMatrix * wp;
  gl_PointSize = size * (0.3 + 0.7 * on) * (1.0 + flash * 1.1 + hi * 1.3) * uScale / -mv.z;
  gl_Position = projectionMatrix * mv;
  vOn = on; vFlash = flash; vHi = hi; vKind = aKind; vDepth = depthFade(wp.z);
}`;

const nodeFrag = /* glsl */`
uniform float uFade;
uniform vec3 uBlue, uGreen;
varying float vOn, vFlash, vHi, vKind, vDepth;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float dotA = smoothstep(0.2, 0.1, d);
  float glow = exp(-d * d * 20.0) * 0.6;
  vec3 base = vKind < 0.5 ? uBlue * 1.25 : vec3(0.86, 0.91, 0.98);
  vec3 col = mix(vec3(0.3, 0.34, 0.4), base, vOn);
  col = mix(col, uGreen, clamp(vFlash * 1.3 + vHi, 0.0, 1.0));
  float a = (dotA + glow) * (0.18 + 0.82 * vOn) * vDepth * uFade;
  gl_FragColor = vec4(col, a);
}`;

const linkVert = COMMON + /* glsl */`
attribute float aT, aStart, aDur, aOwner;
attribute vec3 aMap;
varying float vT, vP, vHi, vDepth, vRing;
void main() {
  vT = aT;
  vP = clamp((uTime - aStart) / aDur, 0.0, 1.0);
  vHi = (aOwner > -0.5 && (abs(aOwner - uHi) < 0.5 || abs(aOwner - uHiP) < 0.5)) ? uHiT : 0.0;
  vRing = aOwner < -1.5 ? 1.0 : 0.0;
  float m = morphAt(aOrd);
  vec4 wp = modelMatrix * vec4(mix(position, aMap, m), 1.0);
  vDepth = depthFade(wp.z) * mix(1.0, depAt(aOrd) * 0.75, m);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const linkFrag = /* glsl */`
uniform float uFade;
uniform vec3 uBlue, uGreen;
varying float vT, vP, vHi, vDepth, vRing;
void main() {
  if (vT > vP) discard;
  float edge = (1.0 - step(1.0, vP)) * smoothstep(vP - 0.25, vP, vT); // tête lumineuse pendant le déploiement
  float a = mix(0.2, 0.1, vRing) + edge * 0.7 + vHi * 0.75;
  vec3 col = mix(vec3(0.55, 0.64, 0.8), uBlue, edge);
  col = mix(col, uGreen, vHi);
  gl_FragColor = vec4(col, a * vDepth * uFade);
}`;

// paquets : chacun parcourt un lien en boucle ; le « ping » part du cœur vers tous les sites
const packetVert = COMMON + /* glsl */`
uniform float uBurst;
attribute vec3 aB, aMap, aMapB;
attribute float aSpeed, aOff, aReady, aHop, aMode;
varying float vA, vMode;
void main() {
  float f; float a;
  if (aMode < 0.5) {
    f = fract(uTime * aSpeed + aOff);
    a = sin(f * 3.14159) * smoothstep(aReady, aReady + 0.6, uTime);
  } else {
    f = clamp((uTime - uBurst - aHop * 0.5) / 0.5, 0.0, 1.0);
    a = (f > 0.0 && f < 1.0) ? 1.0 : 0.0;
  }
  float m = morphAt(aOrd);
  a *= mix(1.0, depAt(aOrd), m);
  vec3 p = mix(mix(position, aB, f), mix(aMap, aMapB, f), m);
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vec4 mv = viewMatrix * wp;
  gl_PointSize = (aMode < 0.5 ? 0.75 : 1.05) * uScale / -mv.z;
  gl_Position = projectionMatrix * mv;
  vA = a * depthFade(wp.z); vMode = aMode;
}`;

const packetFrag = /* glsl */`
uniform float uFade;
uniform vec3 uBlue, uGreen;
varying float vA, vMode;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = (smoothstep(0.22, 0.08, d) + exp(-d * d * 24.0) * 0.7) * vA * uFade;
  if (a < 0.004) discard;
  vec3 col = vMode < 0.5 ? mix(uBlue, vec3(1.0), 0.35) : uGreen;
  gl_FragColor = vec4(col, a);
}`;

const mapVert = /* glsl */`
void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const mapFrag = /* glsl */`
uniform vec3 uBlue;
uniform float uAlpha;
void main() { gl_FragColor = vec4(uBlue, uAlpha); }`;

/* ---------- image fixe si WebGL est absent, ou si l'économiseur de données est actif ---------- */
function poster() {
  root.classList.add('no-webgl');
  setLive(false);
  canvas.style.display = 'none';
  if (countEl) countEl.textContent = '74';
  window.dispatchEvent(new Event('stage:formed'));
}

// « stage-live » : la scène reste en place pendant que le texte du SDIS défile
function setLive(on) {
  if (root.classList.contains('stage-live') === on) return;
  root.classList.toggle('stage-live', on);
  if (window.ScrollTrigger) window.ScrollTrigger.refresh();
  window.dispatchEvent(new Event('stage:mode'));
}

function start() {
  if (navigator.connection && navigator.connection.saveData && forcedP == null) { poster(); return; }
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: query.has('shot') });
  } catch (e) { poster(); return; }
  if (!renderer.getContext()) { poster(); return; }

  const still = reduce.matches || forcedP != null || !window.gsap;
  setLive(!still && wide.matches);
  wide.addEventListener('change', () => setLive(!still && wide.matches));
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);

  const { nodes, links } = buildTopology();
  const scene = new THREE.Scene();
  const group = new THREE.Group();
  scene.add(group);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);

  const uniforms = {
    uTime: { value: 0 }, uFade: { value: 1 }, uScale: { value: 80 },
    uHi: { value: -9 }, uHiP: { value: -9 }, uHiT: { value: 0 }, uBurst: { value: -99 }, uMorph: { value: 0 }, uDep: { value: 0 },
    uBlue: { value: BLUE }, uGreen: { value: GREEN },
  };
  const mat = (v, f) => new THREE.ShaderMaterial({ vertexShader: v, fragmentShader: f, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });

  // nœuds
  {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(nodes.flatMap((n) => n.p.toArray()), 3));
    g.setAttribute('aMap', new THREE.Float32BufferAttribute(nodes.flatMap((n) => n.m.toArray()), 3));
    g.setAttribute('aOrd', new THREE.Float32BufferAttribute(nodes.map((n) => n.ord), 1));
    g.setAttribute('aKind', new THREE.Float32BufferAttribute(nodes.map((n) => n.kind), 1));
    g.setAttribute('aOn', new THREE.Float32BufferAttribute(nodes.map((n) => n.on), 1));
    g.setAttribute('aId', new THREE.Float32BufferAttribute(nodes.map((_, i) => i), 1));
    const pts = new THREE.Points(g, mat(nodeVert, nodeFrag)); pts.frustumCulled = false; pts.renderOrder = 3;
    group.add(pts);
  }
  // liens
  {
    const pos = [], map = [], ord = [], t = [], st = [], du = [], ow = [];
    links.forEach((l) => {
      pos.push(...nodes[l.a].p.toArray(), ...nodes[l.b].p.toArray());
      map.push(...nodes[l.a].m.toArray(), ...nodes[l.b].m.toArray()); ord.push(l.ord, l.ord);
      t.push(0, 1); st.push(l.start, l.start); du.push(l.dur, l.dur); ow.push(l.owner, l.owner);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aMap', new THREE.Float32BufferAttribute(map, 3));
    g.setAttribute('aOrd', new THREE.Float32BufferAttribute(ord, 1));
    g.setAttribute('aT', new THREE.Float32BufferAttribute(t, 1));
    g.setAttribute('aStart', new THREE.Float32BufferAttribute(st, 1));
    g.setAttribute('aDur', new THREE.Float32BufferAttribute(du, 1));
    g.setAttribute('aOwner', new THREE.Float32BufferAttribute(ow, 1));
    const ls = new THREE.LineSegments(g, mat(linkVert, linkFrag)); ls.frustumCulled = false; ls.renderOrder = 1;
    group.add(ls);
  }
  // paquets : un flux continu (dans les deux sens) + le ping (un paquet par lien du cœur vers les sites)
  {
    const MA = [], MB = [], ord = [], A = [], B = [], sp = [], off = [], ready = [], hop = [], mode = [];
    const tree = links.filter((l) => l.owner >= 0);
    const FLOW = 150;
    for (let i = 0; i < FLOW; i++) {
      const l = links[Math.floor(rnd() * links.length)];
      const up = rnd() < 0.5;
      const a = nodes[up ? l.b : l.a], b = nodes[up ? l.a : l.b];
      A.push(...a.p.toArray()); B.push(...b.p.toArray());
      MA.push(...a.m.toArray()); MB.push(...b.m.toArray()); ord.push(l.ord);
      sp.push(0.25 + rnd() * 0.45); off.push(rnd()); ready.push(l.start + l.dur); hop.push(0); mode.push(0);
    }
    tree.forEach((l) => {
      A.push(...nodes[l.a].p.toArray()); B.push(...nodes[l.b].p.toArray());
      MA.push(...nodes[l.a].m.toArray()); MB.push(...nodes[l.b].m.toArray()); ord.push(l.ord);
      sp.push(0); off.push(0); ready.push(0); hop.push(nodes[l.a].kind === 0 ? 0 : 1); mode.push(1);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(A, 3));
    g.setAttribute('aB', new THREE.Float32BufferAttribute(B, 3));
    g.setAttribute('aMap', new THREE.Float32BufferAttribute(MA, 3));
    g.setAttribute('aMapB', new THREE.Float32BufferAttribute(MB, 3));
    g.setAttribute('aOrd', new THREE.Float32BufferAttribute(ord, 1));
    g.setAttribute('aSpeed', new THREE.Float32BufferAttribute(sp, 1));
    g.setAttribute('aOff', new THREE.Float32BufferAttribute(off, 1));
    g.setAttribute('aReady', new THREE.Float32BufferAttribute(ready, 1));
    g.setAttribute('aHop', new THREE.Float32BufferAttribute(hop, 1));
    g.setAttribute('aMode', new THREE.Float32BufferAttribute(mode, 1));
    const pk = new THREE.Points(g, mat(packetVert, packetFrag)); pk.frustumCulled = false; pk.renderOrder = 2;
    group.add(pk);
  }

  // contour réel du département, visible quand le réseau est posé en carte
  const outline = new THREE.Group();
  const lineU = { uBlue: { value: new THREE.Color('#8fb0ff').convertLinearToSRGB() }, uAlpha: { value: 0 } }, fillU = { uBlue: { value: BLUE }, uAlpha: { value: 0 } };
  const dept = document.querySelector('.viz-map .dept');
  if (dept) {
    const nums = dept.getAttribute('d').match(/[\d.]+/g).map(Number), pts = [];
    for (let i = 0; i < nums.length; i += 2) pts.push(new THREE.Vector2((nums[i] - 150) / 46, (150 - nums[i + 1]) / 46));
    const m = (u) => new THREE.ShaderMaterial({ vertexShader: mapVert, fragmentShader: mapFrag, uniforms: u, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide });
    const fill = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(pts)), m(fillU));
    const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), m(lineU));
    fill.renderOrder = -1; line.renderOrder = 0;
    outline.add(fill, line); outline.visible = false;
    group.add(outline);
  }

  // allumage des sites, pour le compteur
  const leafOn = nodes.filter((n) => n.kind === 2).map((n) => n.on).sort((a, b) => a - b);
  const DEPLOYED = leafOn[leafOn.length - 1] + 0.25;
  let shownCount = -1;
  const setCount = (t) => {
    if (!countEl) return;
    let n = 0;
    if (uniforms.uMorph.value > 0.5) n = Math.round(uniforms.uDep.value * 74);
    else while (n < leafOn.length && leafOn[n] <= t) n++;
    if (n !== shownCount) { shownCount = n; countEl.textContent = String(n); }
  };

  /* ---------- cadrage : le réseau à droite du texte sur ordinateur, en haut sur téléphone ---------- */
  let W = 1, H = 1, baseZ = 11, aspect = 1;
  function layout() {
    W = canvas.clientWidth || window.innerWidth; H = canvas.clientHeight || window.innerHeight;
    renderer.setSize(W, H, false);
    aspect = W / H;
    camera.aspect = aspect;
    const tanH = Math.tan(THREE.MathUtils.degToRad(20));
    if (aspect >= 1.1) { // ordinateur : réseau dans la moitié droite
      baseZ = Math.max(10.5, 4.7 / tanH / Math.min(aspect * 0.62, 1.15));
      camera.setViewOffset(W, H, -W * 0.22, 0, W, H);
    } else { // tablette et téléphone : réseau en haut, le texte est en bas
      baseZ = Math.max(10.5, 4.6 / (tanH * aspect));
      camera.setViewOffset(W, H, 0, H * (aspect < 0.7 ? 0.295 : 0.2), W, H);
    }
    camera.updateProjectionMatrix();
    const s = new THREE.Vector2(); renderer.getDrawingBufferSize(s);
    uniforms.uScale.value = s.y * 0.125 * Math.pow(baseZ / 11, aspect < 1.1 ? 0.75 : 1);
    if (still) draw(0);
  }

  /* ---------- souris : le réseau suit doucement, le site survolé s'allume ; clic = ping ---------- */
  const ptr = { x: 0, y: 0, tx: 0, ty: 0, cx: -1e4, cy: -1e4, moved: false };
  const proj = new THREE.Vector3();
  let hiTarget = 0, hiId = -9;
  function pick() {
    const r = canvas.getBoundingClientRect();
    const onMap = uniforms.uMorph.value > 0.6;
    let best = onMap ? 34 * 34 : 46 * 46, id = -9;
    group.updateMatrixWorld();
    for (let i = 1; i < nodes.length; i++) {
      if (onMap && !nodes[i].town) continue;
      proj.lerpVectors(nodes[i].p, nodes[i].m, uniforms.uMorph.value).applyMatrix4(group.matrixWorld).project(camera);
      const sx = r.left + (proj.x + 1) / 2 * r.width, sy = r.top + (1 - proj.y) / 2 * r.height;
      const d = (sx - ptr.cx) ** 2 + (sy - ptr.cy) ** 2;
      if (d < best) { best = d; id = i; }
    }
    if (id !== -9) { hiId = id; uniforms.uHi.value = id; uniforms.uHiP.value = nodes[id].parent; hiTarget = 1; }
    else hiTarget = 0;
  }
  const onMove = (e) => {
    if (e.pointerType !== 'mouse') return;
    ptr.tx = (e.clientX / window.innerWidth) * 2 - 1; ptr.ty = (e.clientY / window.innerHeight) * 2 - 1;
    ptr.cx = e.clientX; ptr.cy = e.clientY; ptr.moved = true;
  };
  let clock = 0;
  const onDown = (e) => {
    if (e.target.closest && e.target.closest('a, button, .on-dark p, .on-dark li')) return;
    if (!heroInView) return;
    if (e.pointerType !== 'mouse') { ptr.cx = e.clientX; ptr.cy = e.clientY; ptr.moved = true; } // tablette : toucher un point
    if (clock - uniforms.uBurst.value > 1.0) uniforms.uBurst.value = clock;
  };

  /* ---------- défilement : le réseau tourne et s'éloigne en quittant l'ouverture ---------- */
  let scrollP = 0, heroInView = true, morphTo = 0, depTo = 0, turn = 0.6;
  const stageFix = canvas.closest('.stage-fix'), label = document.querySelector('.map-label');
  const town = document.querySelector('.stage-fix .town'), townName = town && town.querySelector('strong'), townKm = town && town.querySelector('span');
  let townId = -9;
  const live = () => root.classList.contains('stage-live');
  if (!still && window.ScrollTrigger) {
    const ST = window.ScrollTrigger;
    // le réseau se pose en carte pendant que l'ouverture sort de l'écran
    ST.create({ trigger: '.sdis', start: 'top 92%', end: 'top 12%', onUpdate: (st) => { morphTo = st.progress; }, onRefresh: (st) => { morphTo = st.progress; } });
    // les casernes s'allument pendant la lecture de « Déployer »
    ST.create({ trigger: '#sdis-deploy', start: 'top 70%', end: 'center 50%', onUpdate: (st) => { depTo = st.progress; }, onRefresh: (st) => { depTo = st.progress; } });
    ST.create({
      trigger: '.hero', start: 'top top', end: 'bottom top',
      onUpdate: (st) => { scrollP = st.progress; },
    });
    ST.create({ trigger: '.stage', start: 'top top', end: 'bottom 40%', onToggle: (st) => { heroInView = st.isActive; } });
  }

  // le parcours envoie un ping à chaque étape franchie
  window.addEventListener('stage:ping', () => { if (live() && clock - uniforms.uBurst.value > 0.8) uniforms.uBurst.value = clock; });

  let told = false, last = 0;
  function draw(time) {
    const t = still ? 8 : time;
    clock = t;
    uniforms.uTime.value = t;
    if (!told && (still || t > 0.45)) { told = true; window.dispatchEvent(new Event('stage:formed')); }

    const onMap = live();
    const dt = Math.min(0.1, Math.max(0, t - last)); last = t;
    const mu = uniforms.uMorph, du = uniforms.uDep;
    mu.value += ((onMap ? morphTo : 0) - mu.value) * (1 - Math.exp(-dt * 6));
    du.value += (depTo - du.value) * (1 - Math.exp(-dt * 7));
    if (Math.abs(depTo - du.value) < 0.004) du.value = depTo;
    setCount(still ? 99 : t);
    const m = mu.value * mu.value * (3 - 2 * mu.value), away = onMap ? 0 : scrollP;

    // arrivée : la caméra recule pendant le déploiement
    const intro = still ? 1 : easeOut(t / 3.2);
    camera.position.set(0, 0.6, baseZ * (0.78 + 0.22 * intro) + away * 5);
    camera.lookAt(0, 0, 0);

    if (!still) {
      ptr.x += (ptr.tx - ptr.x) * 0.04; ptr.y += (ptr.ty - ptr.y) * 0.04;
      if (heroInView && (ptr.moved || hiTarget)) { ptr.moved = false; pick(); } // la carte bouge aussi : on revérifie tant qu'un point est visé
      uniforms.uHiT.value += (hiTarget - uniforms.uHiT.value) * 0.12;
      if (uniforms.uHiT.value < 0.01 && hiTarget === 0) { uniforms.uHi.value = -9; uniforms.uHiP.value = -9; hiId = -9; }
    }
    // tour du réseau, ramené entre -π et π tant que la carte n'est pas engagée
    if (m < 0.001) { const a = still ? 0.6 : t * 0.05 + 0.6 - (1 - intro) * 0.8; turn = a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI; }
    const net = 1 - m;
    group.rotation.set(
      (0.32 + ptr.y * 0.18 + away * 0.4) * net + (-0.42 + ptr.y * 0.07) * m,
      (turn + ptr.x * 0.45 + away * 1.4) * net + (Math.sin(t * 0.25) * 0.05 + ptr.x * 0.14) * m,
      -0.12 * net
    );
    uniforms.uFade.value = 1 - away * 0.75;
    outline.visible = m > 0.02;
    lineU.uAlpha.value = clamp01(m * 1.6 - 0.6) * 0.85;
    fillU.uAlpha.value = clamp01(m * 1.6 - 0.6) * 0.07;
    if (stageFix) stageFix.classList.toggle('is-map', m > 0.6);
    const over = m > 0.6 && hiTarget && hiId > 0 && nodes[hiId].town ? hiId : -9;
    if (town) {
      if (over !== townId) {
        townId = over;
        town.classList.toggle('is-on', over > 0);
        stageFix.classList.toggle('has-town', over > 0);
        if (over > 0) { townName.textContent = nodes[over].town.name; townKm.textContent = `${nodes[over].town.km} km du SDIS à vol d'oiseau`; }
      }
      if (over > 0) {
        group.updateMatrixWorld();
        proj.copy(nodes[over].m).applyMatrix4(group.matrixWorld).project(camera);
        const tx = Math.min((proj.x + 1) / 2 * W + 16, W - town.offsetWidth - 12), ty = (1 - proj.y) / 2 * H - town.offsetHeight - 10;
        town.style.transform = `translate(${tx.toFixed(1)}px,${ty.toFixed(1)}px)`;
      }
    }
    if (label && m > 0.6) {
      group.updateMatrixWorld();
      proj.copy(nodes[0].m).applyMatrix4(group.matrixWorld).project(camera);
      label.style.transform = `translate(${((proj.x + 1) / 2 * W + 12).toFixed(1)}px,${((1 - proj.y) / 2 * H - 26).toFixed(1)}px)`;
    }
    renderer.render(scene, camera);
  }

  layout();
  window.addEventListener('resize', layout);
  if (still) { draw(0); window.__stageReady = true; return; }

  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerdown', onDown, { passive: true });

  const timer = new THREE.Timer(); timer.connect(document);
  const frame = () => { timer.update(); draw(timer.getElapsed()); };
  let running = false, visible = true, paused = false;
  const play = (on) => {
    if (on && !running) { running = true; renderer.setAnimationLoop(frame); }
    if (!on && running) { running = false; renderer.setAnimationLoop(null); }
  };
  const update = () => play(visible && !paused);
  new IntersectionObserver((es) => es.forEach((e) => { visible = e.isIntersecting; update(); }), { threshold: 0 }).observe(canvas);
  // bouton pause : l'animation tourne en continu, on doit pouvoir l'arrêter
  const pauseBtn = document.querySelector('.stage-pause');
  if (pauseBtn) {
    pauseBtn.hidden = false;
    pauseBtn.addEventListener('click', () => {
      paused = !paused;
      pauseBtn.setAttribute('aria-pressed', paused ? 'true' : 'false');
      pauseBtn.textContent = paused ? "Relancer l'animation" : "Arrêter l'animation";
      update();
    });
  }
  window.__stageReady = true;
}

if (canvas) start();

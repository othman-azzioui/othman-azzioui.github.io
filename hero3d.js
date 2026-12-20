/* =========================================================
   Ouverture : une goutte de métal liquide noir sort du sol d'un
   studio sombre et se fige en mes initiales « OA », au chargement.
   Ensuite, la surface ondule là où passe la souris (ou le doigt).
   Rendu par lancer de rayons dans un shader plein écran (Three.js) :
   reflets de boîtes à lumière, sol brillant, contact au sol.
   Quand les lettres sont formées, l'événement « stage:formed » fait apparaître le texte.
   ========================================================= */
import * as THREE from 'three';

const canvas = document.querySelector('.stage-3d');
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
const query = new URLSearchParams(location.search);
const forcedP = query.has('p') ? parseFloat(query.get('p')) : null; // capture d'images
window.__stage = window.__stage || { p: 0 };

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const easeIO = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutBack = (t) => { const c = 1.4; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };

const vert = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const frag = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform vec2 uRes;
uniform float uTime, uMorph, uGrow, uExpo;
uniform vec3 uRo, uTa, uM;
uniform float uMA;

#define FLOOR -1.34

float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float sdSeg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }

// les initiales, dessinées en 2D puis extrudées avec des arêtes arrondies
float letters2(vec2 p) {
  float o = abs(length(p - vec2(-1.1, 0.0)) - 0.76) - 0.15;
  vec2 q = p - vec2(1.13, 0.0);
  float a = min(sdSeg(q, vec2(0.0, 0.93), vec2(-0.8, -0.93)), sdSeg(q, vec2(0.0, 0.93), vec2(0.8, -0.93))) - 0.15;
  a = min(a, sdSeg(q, vec2(-0.43, -0.3), vec2(0.43, -0.3)) - 0.12);
  return min(o, a);
}
float sdLetters(vec3 p) {
  vec2 w = vec2(letters2(p.xy), abs(p.z) - 0.2);
  return min(max(w.x, w.y), 0.0) + length(max(w, 0.0)) - 0.1;
}
// la goutte : plusieurs masses qui se fondent et ondulent
float sdBlob(vec3 p, float t) {
  float d = length(p * vec3(0.9, 1.05, 1.0)) - 1.0;
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    vec3 c = vec3(sin(t * 0.62 + fi * 1.7) * 1.15, cos(t * 0.8 + fi * 2.3) * 0.5, sin(t * 0.55 + fi * 3.1) * 0.45);
    d = smin(d, length(p - c) - 0.48 - 0.07 * fi, 0.8);
  }
  d += 0.055 * sin(3.0 * p.x + t * 1.3) * sin(3.3 * p.y - t) * sin(2.7 * p.z + t * 0.8);
  return d;
}
float mapRaw(vec3 p) {
  float t = uTime;
  p.y -= 0.05 * sin(t * 0.8) * (1.0 - uMorph * 0.6);
  float dl = sdLetters(p) + 0.006 * sin(7.0 * p.x + t * 1.6) * sin(6.0 * p.y - t * 1.2);
  float db = sdBlob(p, t);
  float d = mix(db, dl, uMorph);
  d += sin(uMorph * 3.14159) * 0.09 * sin(4.0 * p.x + t * 2.2) * sin(4.2 * p.y + t * 1.7) * sin(3.0 * p.z + t);
  // onde autour du curseur : des cercles qui partent du point touché
  vec3 dm = p - uM; float r = sqrt(dot(dm.xy, dm.xy) + dm.z * dm.z * 0.3);
  d += uMA * 0.05 * exp(-r * r * 1.6) * sin(r * 11.0 - t * 7.0);
  return d;
}
float map(vec3 p) { float s = max(uGrow, 0.02); vec3 c = vec3(0.0, FLOOR + 0.35, 0.0); return mapRaw((p - c) / s + c) * s; }

vec3 calcNormal(vec3 p) {
  const vec2 k = vec2(1.0, -1.0); const float e = 0.0015;
  return normalize(k.xyy * map(p + k.xyy * e) + k.yyx * map(p + k.yyx * e) + k.yxy * map(p + k.yxy * e) + k.xxx * map(p + k.xxx * e));
}

// le studio : une boîte à lumière au plafond, deux bandes verticales, un contre-jour
float band(float x, float w) { return smoothstep(w, w * 0.45, x); }
vec3 env(vec3 r) {
  float az = atan(r.x, r.z);
  vec3 c = vec3(0.0);
  c += vec3(1.0) * 6.0 * smoothstep(0.42, 0.5, r.y) * band(abs(r.x), 0.62) * smoothstep(-0.9, 0.2, r.z);
  float vy = smoothstep(-0.3, 0.0, r.y) * smoothstep(0.8, 0.5, r.y);
  c += vec3(1.0) * 7.0 * band(abs(az + 0.78), 0.13) * vy;
  c += vec3(0.95, 0.97, 1.0) * 4.0 * band(abs(az - 0.95), 0.07) * vy;
  c += vec3(0.48, 0.64, 1.0) * 2.6 * band(abs(abs(az) - 2.6), 0.25) * vy;  // contre-jour bleuté
  c += vec3(0.42) * band(abs(az), 0.7) * smoothstep(-0.25, 0.55, r.y) * smoothstep(0.9, 0.4, r.y); // grande boîte douce face à l'objet
  c += vec3(0.02) * smoothstep(-0.2, 1.0, r.y);
  return c;
}

bool box(vec3 ro, vec3 rd, out float t0, out float t1) { // sphère englobante : on ne calcule que là où il y a l'objet
  vec3 oc = ro - vec3(0.0, -0.2, 0.0); float R = 3.4 * max(uGrow, 0.3);
  float b = dot(oc, rd), c = dot(oc, oc) - R * R, h = b * b - c;
  if (h < 0.0) return false;
  h = sqrt(h); t0 = max(-b - h, 0.0); t1 = -b + h; return t1 > 0.0;
}
float march(vec3 ro, vec3 rd, int steps) {
  float t0, t1; if (!box(ro, rd, t0, t1)) return -1.0;
  float t = t0;
  for (int i = 0; i < 110; i++) {
    if (i >= steps) break;
    float d = map(ro + rd * t);
    if (d < 0.0007 * t) return t;
    t += d * 0.8;
    if (t > t1) break;
  }
  return -1.0;
}
vec3 shadeObj(vec3 p, vec3 rd) {
  vec3 n = calcNormal(p), r = reflect(rd, n);
  float fre = pow(1.0 - max(dot(n, -rd), 0.0), 5.0);
  vec3 refl = env(r);
  if (r.y < 0.0) refl *= 0.15 + 0.85 * smoothstep(-0.35, 0.0, r.y); // le sol sombre se reflète aussi
  return refl * mix(0.16, 1.0, fre) + vec3(0.002);
}

void main() {
  vec2 frag = vUv * uRes;
  vec2 uv = (2.0 * frag - uRes) / min(uRes.x, uRes.y);
  vec3 ro = uRo, fw = normalize(uTa - ro), rt = normalize(cross(fw, vec3(0.0, 1.0, 0.0))), up = cross(rt, fw);
  vec3 rd = normalize(uv.x * rt + uv.y * up + 2.3 * fw);

  vec3 bg = vec3(0.0022, 0.0025, 0.0034);
  vec3 col = bg;
  float tObj = march(ro, rd, 110);
  float tFl = rd.y < 0.0 ? (FLOOR - ro.y) / rd.y : 1e9;

  if (tObj > 0.0 && tObj < tFl) {
    col = shadeObj(ro + rd * tObj, rd);
  } else if (tFl < 60.0) {
    vec3 p = ro + rd * tFl;
    vec3 fl = vec3(0.0035, 0.0038, 0.0048);
    fl += vec3(0.028) * exp(-dot(p.xz, p.xz) * 0.12);         // halo de la boîte à lumière au sol
    float occ = smoothstep(0.0, 1.1, map(p));                // l'objet assombrit le sol là où il le touche presque
    fl *= 0.25 + 0.75 * occ;
    vec3 rr = reflect(rd, vec3(0.0, 1.0, 0.0));
    float tr = march(p + rr * 0.02, rr, 60);
    float fre = 0.18 + 0.5 * pow(1.0 - max(-rd.y, 0.0), 4.0);
    if (tr > 0.0) fl += shadeObj(p + rr * (0.02 + tr), rr) * fre * exp(-tr * 0.6);
    col = mix(fl, bg, smoothstep(5.0, 15.0, tFl));
  }

  // vignette, exposition, tons doux puis sRGB
  vec2 q = vUv - 0.5;
  col *= 1.0 - 0.55 * dot(q, q) * 1.6;
  col *= uExpo;
  col = col / (1.0 + col);
  col = pow(col, vec3(1.0 / 2.2));
  col += (fract(sin(dot(frag, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0; // grain fin contre les bandes
  gl_FragColor = vec4(col, 1.0);
}
`;

// image fixe à la place de la 3D : appareil peu puissant, économiseur de données, ou WebGL absent
function poster() {
  document.documentElement.classList.add('no-webgl');
  canvas.style.display = 'none';
  window.dispatchEvent(new Event('stage:formed')); // le texte apparaît tout de suite
}
const weak = (navigator.deviceMemory && navigator.deviceMemory <= 2)
  || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2)
  || (navigator.connection && navigator.connection.saveData);

function start() {
  if (weak && forcedP == null) { poster(); return; }
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  } catch (e) {
    poster();
    return;
  }
  const small = window.matchMedia('(max-width: 900px), (pointer: coarse)').matches;
  const still = reduce.matches || forcedP != null || !window.gsap;
  const maxPR = Math.min(window.devicePixelRatio, small ? 1.25 : 1.5);
  let pr = still ? Math.min(window.devicePixelRatio, 2) : maxPR;
  renderer.setPixelRatio(pr);

  const uniforms = {
    uRes: { value: new THREE.Vector2(1, 1) },
    uTime: { value: 0 }, uMorph: { value: 0 }, uGrow: { value: 1 }, uExpo: { value: 1 },
    uRo: { value: new THREE.Vector3() }, uTa: { value: new THREE.Vector3() },
    uM: { value: new THREE.Vector3(0, 0, 9) }, uMA: { value: 0 },
  };
  const scene = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms, depthTest: false }));
  quad.frustumCulled = false;
  scene.add(quad);
  const camera = new THREE.Camera();

  /* cadrages : au début la goutte au centre, à la fin les initiales à droite (en haut sur téléphone) */
  const V = (a) => new THREE.Vector3(...a);
  const SHOTS = {
    wide: { a: { ro: V([0, 0.15, 7.6]), ta: V([0, -0.15, 0]) }, b: { ro: V([-1.9, 0.6, 9.4]), ta: V([-2.75, -0.1, 0]) } },
    mid: { a: { ro: V([0, 0.3, 8.6]), ta: V([0, -0.2, 0]) }, b: { ro: V([0, 0.5, 9.0]), ta: V([0, -3.2, 0]) } },  // tablette
    tall: { a: { ro: V([0, 0.3, 8.6]), ta: V([0, -0.2, 0]) }, b: { ro: V([0, 0.6, 9.4]), ta: V([0, -5.4, 0]) } }, // téléphone : plus haut, le texte prend plus de place
  };
  let shot = SHOTS.wide;

  function layout() {
    const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    const s = new THREE.Vector2(); renderer.getDrawingBufferSize(s); uniforms.uRes.value.copy(s);
    shot = w / h < 0.62 ? SHOTS.tall : w / h < 0.9 ? SHOTS.mid : SHOTS.wide;
    if (still) draw(0);
  }

  /* ----- souris et toucher : léger déplacement de caméra et onde sur le métal ----- */
  const ptr = { x: 0, y: 0, tx: 0, ty: 0 };
  const hit = new THREE.Vector3(0, 0, 9), auto = new THREE.Vector3();
  const fw = new THREE.Vector3(), rt = new THREE.Vector3(), up = new THREE.Vector3(), rd = new THREE.Vector3(), UPY = new THREE.Vector3(0, 1, 0);
  let energy = 0, lastMove = -1e9, lx = 0, ly = 0;
  function toWorld(cx, cy) { // le rayon qui part de la caméra vers le point touché, coupé au plan des lettres
    const b = canvas.getBoundingClientRect(), m = Math.min(b.width, b.height);
    const ux = (2 * (cx - b.left) - b.width) / m, uy = -(2 * (cy - b.top) - b.height) / m;
    const ro = uniforms.uRo.value;
    fw.subVectors(uniforms.uTa.value, ro).normalize(); rt.crossVectors(fw, UPY).normalize(); up.crossVectors(rt, fw);
    rd.copy(rt).multiplyScalar(ux).addScaledVector(up, uy).addScaledVector(fw, 2.3).normalize();
    const k = (0.25 - ro.z) / rd.z;
    if (k > 0) hit.copy(ro).addScaledVector(rd, k);
  }
  const onMove = (e) => {
    if (e.pointerType === 'mouse') { ptr.tx = (e.clientX / window.innerWidth) * 2 - 1; ptr.ty = (e.clientY / window.innerHeight) * 2 - 1; }
    const v = Math.hypot(e.clientX - lx, e.clientY - ly); lx = e.clientX; ly = e.clientY;
    toWorld(e.clientX, e.clientY);
    energy = Math.min(1, energy + (e.type === 'pointerdown' ? 0.8 : v * 0.012));
    lastMove = performance.now();
  };
  if (!still) { window.addEventListener('pointermove', onMove, { passive: true }); window.addEventListener('pointerdown', onMove, { passive: true }); }

  let told = false;
  function draw(time) {
    const t = still ? 6.0 : time;
    // la transformation se joue seule : la goutte monte, ondule, puis se fige en « OA »
    const raw = forcedP != null ? forcedP : still ? 1 : smooth(1.5, 3.4, t);
    const u = query.has('center') ? 0 : easeIO(raw); // ?center : initiales au centre (image de partage)
    if (!told && (still || t > 3.0)) { told = true; window.dispatchEvent(new Event('stage:formed')); }

    uniforms.uTime.value = t;
    uniforms.uMorph.value = smooth(0.04, 0.85, raw);
    // arrivée : la goutte monte du sol et la lumière s'allume
    uniforms.uGrow.value = still ? 1 : easeOutBack(clamp01((t - 0.2) / 1.8));
    uniforms.uExpo.value = still ? 1 : 0.1 + 0.9 * smooth(0, 1.6, t);

    const ro = uniforms.uRo.value, ta = uniforms.uTa.value;
    ro.lerpVectors(shot.a.ro, shot.b.ro, u); ta.lerpVectors(shot.a.ta, shot.b.ta, u);
    if (!still) {
      ptr.x += (ptr.tx - ptr.x) * 0.05; ptr.y += (ptr.ty - ptr.y) * 0.05;
      ro.x += ptr.x * 0.35; ro.y += -ptr.y * 0.2;
      // sans souris depuis un moment (ou sur téléphone), une onde douce se promène d'elle-même
      const idle = performance.now() - lastMove > 2500;
      if (idle) { auto.set(Math.sin(t * 0.45) * 1.7, Math.sin(t * 0.7) * 0.6 - 0.1, 0.25); hit.lerp(auto, 0.03); }
      energy *= 0.965;
      const target = (idle ? 0.32 : energy) * smooth(3.2, 4.2, t);
      uniforms.uMA.value += (target - uniforms.uMA.value) * 0.08;
      uniforms.uM.value.lerp(hit, 0.25);
    }
    renderer.render(scene, camera);
  }

  layout();
  window.addEventListener('resize', layout);
  if (still) { draw(0); window.__stageReady = true; return; }

  // résolution adaptative : si l'ordinateur peine, on baisse un peu la définition plutôt que de saccader
  let acc = 0, n = 0, last = 0;
  const adapt = (time) => {
    if (last) { acc += time - last; n++; }
    last = time;
    if (n >= 40) {
      const avg = acc / n; acc = 0; n = 0;
      if (avg > 0.021 && pr > 0.6) { pr = Math.max(0.6, pr - 0.15); renderer.setPixelRatio(pr); layout(); }
      else if (avg < 0.013 && pr < maxPR) { pr = Math.min(maxPR, pr + 0.1); renderer.setPixelRatio(pr); layout(); }
    }
  };
  const timer = new THREE.Timer(); timer.connect(document);
  // au repos (intro finie, aucun geste depuis 6 s), une image sur deux suffit à l'onde lente : moins de chauffe et de batterie
  let tick = 0;
  const frame = () => {
    timer.update(); const t = timer.getElapsed();
    if (t > 5 && performance.now() - lastMove > 6000) {
      if (tick++ & 1) return;
      last = 0; draw(t); return;
    }
    adapt(t); draw(t);
  };
  let running = false, visible = true, paused = false;
  const play = (on) => {
    if (on && !running) { running = true; last = 0; renderer.setAnimationLoop(frame); }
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

/* Linha de corte 3D da Vanmarte, guiada pelo scroll.
   Tora -> serra dupla (2 costaneiras + miolo) -> reaproveitamento -> multisserra -> tabuas ou viga.
   Three.js fica em assets/vendor e so carrega quando a secao se aproxima da tela. */

import { criarAmbiente, criarChanfro, criarContato, criarQualidade } from './cena-3d.js';

const section = document.querySelector('[data-saw]');

if (section) {
  const stage = section.querySelector('.saw-stage');
  const canvas = section.querySelector('.saw-3d');
  const steps = Array.from(section.querySelectorAll('.saw-steps li'));
  const stepNum = section.querySelector('[data-saw-step]');
  const stepName = section.querySelector('[data-saw-name]');
  const hud = section.querySelector('.saw-hud');
  const labels = Object.fromEntries(Array.from(section.querySelectorAll('[data-label]')).map(el => [el.dataset.label, el]));
  const modeButtons = Array.from(section.querySelectorAll('[data-mode]'));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const STEP_AT = [0, 0.074, 0.248, 0.335, 0.384, 0.521, 0.64, 0.80];
  const LINE_END = 0.62; // fim da linha serra dupla -> multisserra; depois vem destopo e palete
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = t => t * t * (3 - 2 * t);
  const range = (p, a, b) => clamp((p - a) / (b - a), 0, 1);
  const track = (p, keys) => {
    if (p <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      if (p <= keys[i][0]) {
        const [p0, v0] = keys[i - 1]; const [p1, v1] = keys[i];
        return lerp(v0, v1, smooth((p - p0) / (p1 - p0)));
      }
    }
    return keys[keys.length - 1][1];
  };

  let target = reduceMotion ? 1 : 0;
  let mode = 'tabuas';
  let currentStep = -1;

  const readScroll = () => {
    if (reduceMotion) return;
    const rect = section.getBoundingClientRect();
    const total = rect.height - window.innerHeight;
    target = clamp(-rect.top / (total || 1), 0, 1);
  };

  const setStep = p => {
    let idx = 0;
    STEP_AT.forEach((start, i) => { if (p >= start) idx = i; });
    hud.style.setProperty('--p', p.toFixed(3));
    if (idx === currentStep) return;
    currentStep = idx;
    steps.forEach((li, i) => {
      li.classList.toggle('is-active', i === idx);
      li.classList.toggle('is-done', i < idx);
    });
    stepNum.textContent = String(idx + 1).padStart(2, '0');
    stepName.textContent = steps[idx].querySelector('strong').textContent;
  };

  modeButtons.forEach(btn => btn.addEventListener('click', () => {
    mode = btn.dataset.mode;
    modeButtons.forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
    labels.out.textContent = mode === 'viga' ? 'Viga pronta' : 'Tábuas prontas';
  }));

  readScroll();
  setStep(target);
  window.addEventListener('scroll', readScroll, { passive: true });

  const fail = () => {
    stage.classList.add('is-ready');
    canvas.hidden = true;
    section.querySelector('.saw-fallback').hidden = false;
    section.querySelector('.saw-mode').hidden = true;
    let last = -1;
    const loop = () => { if (last !== target) { last = target; setStep(target); } requestAnimationFrame(loop); };
    loop();
  };

  let started = false;
  const start = () => {
    if (started) return;
    started = true;
    import('./assets/vendor/three-0.160.0.module.min.js')
      .then(THREE => buildScene(THREE))
      .catch(fail);
  };

  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) { io.disconnect(); start(); }
    }, { rootMargin: '150% 0px' });
    io.observe(section);
  } else {
    start();
  }

  function buildScene(THREE) {
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    } catch (err) { fail(); return; }

    const HQ = !window.matchMedia('(pointer: coarse)').matches && renderer.capabilities.maxTextureSize >= 4096;
    renderer.setPixelRatio(Math.min(Math.max(window.devicePixelRatio || 1, HQ ? 1.5 : 1), 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const BG = 0x0a1712;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(BG);
    scene.fog = new THREE.Fog(BG, 11, 30);
    scene.environment = criarAmbiente(THREE, renderer, 'galpao');
    const chanfro = criarChanfro(THREE);
    const contato = criarContato(THREE, '2,7,5');
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 80);

    /* ---------- Texturas procedurais ---------- */
    const rand = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
    const makeCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
    const toTexture = (c, repeatX = 1, repeatY = 1) => {
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(repeatX, repeatY);
      t.anisotropy = renderer.capabilities.getMaxAnisotropy();
      return t;
    };

    // Casca de eucalipto: tons acinzentados/marrons com faixas longitudinais e placas descascando.
    const barkTex = (() => {
      const [c, g] = makeCanvas(1024, 256);
      g.fillStyle = '#5b4a3a'; g.fillRect(0, 0, 1024, 256);
      for (let i = 0; i < 2600; i++) {
        const y = rand() * 256; const x = rand() * 1024;
        const shade = rand();
        g.fillStyle = shade > 0.55 ? `rgba(45,32,22,${0.18 + rand() * 0.3})` : `rgba(140,118,95,${0.08 + rand() * 0.16})`;
        g.fillRect(x, y, 30 + rand() * 180, 1 + rand() * 3);
      }
      for (let i = 0; i < 26; i++) {
        g.fillStyle = `rgba(${150 + rand() * 30},${128 + rand() * 24},${100 + rand() * 20},${0.14 + rand() * 0.16})`;
        g.beginPath();
        g.ellipse(rand() * 1024, rand() * 256, 40 + rand() * 120, 4 + rand() * 8, 0, 0, Math.PI * 2);
        g.fill();
      }
      for (let i = 0; i < 260; i++) {
        g.strokeStyle = `rgba(30,20,14,${0.3 + rand() * 0.3})`;
        g.lineWidth = 1 + rand() * 1.5;
        const y = rand() * 256; const x = rand() * 1024;
        g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 40, y + rand() * 6 - 3, x + 90, y + rand() * 6 - 3, x + 130 + rand() * 120, y + rand() * 8 - 4); g.stroke();
      }
      return toTexture(c, 1, 2);
    })();

    // Face serrada: madeira clara rosada do eucalipto com veios e marcas de serra.
    const sawnTex = (() => {
      const [c, g] = makeCanvas(1024, 256);
      const grad = g.createLinearGradient(0, 0, 0, 256);
      grad.addColorStop(0, '#d9b38a'); grad.addColorStop(0.5, '#e4c39c'); grad.addColorStop(1, '#d4a97d');
      g.fillStyle = grad; g.fillRect(0, 0, 1024, 256);
      for (let i = 0; i < 90; i++) {
        const y0 = rand() * 256; const amp = 2 + rand() * 6; const freq = 0.004 + rand() * 0.01;
        g.strokeStyle = rand() > 0.5 ? `rgba(170,110,70,${0.18 + rand() * 0.25})` : `rgba(245,220,190,${0.2 + rand() * 0.2})`;
        g.lineWidth = 0.6 + rand() * 1.6;
        g.beginPath();
        for (let x = 0; x <= 1024; x += 16) { const y = y0 + Math.sin(x * freq + i) * amp; x ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.stroke();
      }
      for (let x = 0; x < 1024; x += 9) { g.fillStyle = 'rgba(120,80,50,0.05)'; g.fillRect(x, 0, 2, 256); }
      for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(110,70,40,${rand() * 0.15})`; g.fillRect(rand() * 1024, rand() * 256, 1.5, 1.5); }
      return toTexture(c, 2, 1);
    })();

    // Topo da tora: aneis de crescimento, alburno claro, medula e borda de casca.
    const endTex = (() => {
      const S = 512; const [c, g] = makeCanvas(S, S); const cx = S / 2; const R = S / 2;
      g.fillStyle = '#3f2f22'; g.fillRect(0, 0, S, S);
      const ring = (r, color, width) => {
        g.strokeStyle = color; g.lineWidth = width; g.beginPath();
        for (let a = 0; a <= Math.PI * 2 + 0.01; a += 0.05) {
          const j = r + Math.sin(a * 3 + r * 0.07) * r * 0.018 + Math.sin(a * 7 + r) * 1.2;
          const x = cx + Math.cos(a) * j; const y = cx + Math.sin(a) * j;
          a ? g.lineTo(x, y) : g.moveTo(x, y);
        }
        g.closePath(); g.stroke();
      };
      g.fillStyle = '#d7ab78'; g.beginPath(); g.arc(cx, cx, R * 0.95, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#e8c99d'; g.beginPath(); g.arc(cx, cx, R * 0.95, 0, Math.PI * 2); g.arc(cx, cx, R * 0.74, 0, Math.PI * 2, true); g.fill();
      for (let r = 6; r < R * 0.93; r += 4 + rand() * 6) ring(r, r < R * 0.74 ? `rgba(160,100,58,${0.35 + rand() * 0.3})` : `rgba(190,140,90,${0.25 + rand() * 0.2})`, 0.8 + rand() * 1.6);
      for (let i = 0; i < 14; i++) {
        const a = rand() * Math.PI * 2; const l = R * (0.15 + rand() * 0.4);
        g.strokeStyle = 'rgba(90,55,30,0.35)'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(cx, cx); g.lineTo(cx + Math.cos(a) * l, cx + Math.sin(a) * l); g.stroke();
      }
      g.fillStyle = '#7a4a26'; g.beginPath(); g.arc(cx, cx, 5, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#2f2219'; g.lineWidth = R * 0.08; g.beginPath(); g.arc(cx, cx, R * 0.985, 0, Math.PI * 2); g.stroke();
      for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(90,60,35,${rand() * 0.12})`; g.fillRect(rand() * S, rand() * S, 1.5, 1.5); }
      const t = toTexture(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
    })();

    // Piso de concreto com grade tecnica sutil.
    const floorTex = (() => {
      const [c, g] = makeCanvas(512, 512);
      g.fillStyle = '#1b2521'; g.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${rand() > 0.5 ? '255,255,255' : '0,0,0'},${rand() * 0.05})`; g.fillRect(rand() * 512, rand() * 512, 2, 2); }
      g.strokeStyle = 'rgba(198,123,56,0.16)'; g.lineWidth = 2;
      g.strokeRect(0, 0, 512, 512);
      g.strokeStyle = 'rgba(255,255,255,0.05)'; g.lineWidth = 1;
      for (let i = 64; i < 512; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.moveTo(0, i); g.lineTo(512, i); g.stroke(); }
      return toTexture(c, 14, 14);
    })();

    const labelTex = text => {
      const [c, g] = makeCanvas(512, 96);
      g.fillStyle = 'rgba(0,0,0,0)'; g.fillRect(0, 0, 512, 96);
      g.font = '700 46px Arial, Helvetica, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = 'rgba(255,255,255,0.85)';
      g.fillText(text.split('').join(String.fromCharCode(8202)), 256, 50);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    };

    /* ---------- Materiais ---------- */
    const mats = {
      bark: new THREE.MeshStandardMaterial({ map: barkTex, bumpMap: barkTex, bumpScale: 0.025, roughness: 0.92, envMapIntensity: 0.55 }),
      sawn: new THREE.MeshStandardMaterial({ map: sawnTex, bumpMap: sawnTex, bumpScale: 0.004, roughness: 0.7, envMapIntensity: 0.5 }),
      end: new THREE.MeshStandardMaterial({ map: endTex, bumpMap: endTex, bumpScale: 0.01, roughness: 0.82, envMapIntensity: 0.5 }),
      steel: new THREE.MeshStandardMaterial({ color: 0xaab2af, metalness: 0.92, roughness: 0.3 }),
      darkSteel: new THREE.MeshStandardMaterial({ color: 0x3a4441, metalness: 0.55, roughness: 0.55, envMapIntensity: 0.5 }),
      blade: new THREE.MeshStandardMaterial({ color: 0xe2e6e4, metalness: 0.8, roughness: 0.28, envMapIntensity: 1.5 }),
      paint: new THREE.MeshPhysicalMaterial({ color: 0x1f5f43, metalness: 0.1, roughness: 0.48, clearcoat: 0.35, clearcoatRoughness: 0.3, envMapIntensity: 0.6 }),
      accent: new THREE.MeshStandardMaterial({ color: 0xc67b38, emissive: 0xc67b38, emissiveIntensity: 1.4 }),
      belt: new THREE.MeshStandardMaterial({ color: 0x20262a, roughness: 0.78, envMapIntensity: 0.7 }),
      floor: new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.6, metalness: 0.05, envMapIntensity: 0.42 }),
      kerf: new THREE.MeshBasicMaterial({ color: 0x1a120c })
    };

    /* ---------- Dimensoes da linha (metros aproximados) ---------- */
    const R = 0.36;           // raio da tora
    const L = 3.2;            // comprimento da tora
    const W = 0.2;            // meia-largura do miolo (corte da serra dupla em z = +-W)
    const BOARDS = 4;         // tabuas cortadas do miolo
    const LOG_Y = R;          // centro da tora (topo dos roletes em y = 0)
    const SAW_X = 0;
    const GANG_X = 8;
    const BELT_Y = -0.78;
    const BELT_Z = 1.15;

    /* ---------- Geometria de secao de tora (regiao do circulo entre z=a e z=b) ---------- */
    const sectionPolygon = (a, b) => {
      const ta = Math.acos(clamp(a / R, -1, 1)); const tb = Math.acos(clamp(b / R, -1, 1));
      const ya = R * Math.sin(ta); const yb = R * Math.sin(tb);
      const pts = []; const seg = 40;
      const n = Math.max(3, Math.ceil(((ta - tb) / Math.PI) * seg));
      if (yb > 1e-4) pts.push([b, -yb, 'sawn']);
      for (let i = 0; i < n; i++) { const t = tb + (ta - tb) * (i / n); pts.push([R * Math.cos(t), R * Math.sin(t), 'bark']); }
      if (ya > 1e-4) pts.push([a, ya, 'sawn']);
      for (let i = 0; i < n; i++) { const t = -ta + (ta - tb) * (i / n); pts.push([R * Math.cos(t), R * Math.sin(t), 'bark']); }
      return pts;
    };

    const buildPiece = (a, b, len = L) => {
      const poly = sectionPolygon(a, b);
      const groups = { bark: [], sawn: [], end: [] };
      const push = (key, verts) => groups[key].push(verts);
      const x0 = -len / 2; const x1 = len / 2;
      let s = 0;
      for (let i = 0; i < poly.length; i++) {
        const [z0, y0, type] = poly[i]; const [z1, y1] = poly[(i + 1) % poly.length];
        const len = Math.hypot(z1 - z0, y1 - y0);
        if (len < 1e-6) continue;
        const flat = [(y1 - y0) / len, -(z1 - z0) / len]; // normal externa (z, y) para poligono anti-horario
        const nrm = (z, y) => type === 'bark' ? [z / R, y / R] : flat;
        const n0 = nrm(z0, y0); const n1 = nrm(z1, y1);
        const vScale = type === 'bark' ? 1 / (2 * Math.PI * R) : 1 / (2 * R);
        const v0 = s * vScale; const v1 = (s + len) * vScale; s += len;
        const uL = len / 1.6;
        const A = { p: [x0, y0, z0], n: [0, n0[1], n0[0]], uv: [0, v0] };
        const B = { p: [x1, y0, z0], n: [0, n0[1], n0[0]], uv: [uL, v0] };
        const C = { p: [x1, y1, z1], n: [0, n1[1], n1[0]], uv: [uL, v1] };
        const D = { p: [x0, y1, z1], n: [0, n1[1], n1[0]], uv: [0, v1] };
        // garante faces apontando para fora
        const e1 = [B.p[0] - A.p[0], B.p[1] - A.p[1], B.p[2] - A.p[2]];
        const e2 = [C.p[0] - A.p[0], C.p[1] - A.p[1], C.p[2] - A.p[2]];
        const cross = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
        const out = cross[1] * flat[1] + cross[2] * flat[0];
        push(type, out >= 0 ? [A, B, C, A, C, D] : [A, C, B, A, D, C]);
      }
      const contour = poly.map(([z, y]) => new THREE.Vector2(z, y));
      const tris = THREE.ShapeUtils.triangulateShape(contour, []);
      [[x1, 1], [x0, -1]].forEach(([x, dir]) => {
        tris.forEach(([i, j, k]) => {
          const vert = idx => ({ p: [x, poly[idx][1], poly[idx][0]], n: [dir, 0, 0], uv: [poly[idx][0] / (2 * R) + 0.5, poly[idx][1] / (2 * R) + 0.5] });
          const A = vert(i); const B = vert(j); const C = vert(k);
          const e1 = [0, B.p[1] - A.p[1], B.p[2] - A.p[2]]; const e2 = [0, C.p[1] - A.p[1], C.p[2] - A.p[2]];
          const cx = e1[1] * e2[2] - e1[2] * e2[1];
          push('end', cx * dir >= 0 ? [A, B, C] : [A, C, B]);
        });
      });
      const pos = []; const nor = []; const uv = []; const geo = new THREE.BufferGeometry();
      let offset = 0;
      ['bark', 'sawn', 'end'].forEach((key, matIndex) => {
        const verts = groups[key].flat();
        verts.forEach(v => { pos.push(...v.p); nor.push(...v.n); uv.push(...v.uv); });
        if (verts.length) geo.addGroup(offset, verts.length, matIndex);
        offset += verts.length;
      });
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      // centroide aproximado da secao para servir de pivo
      let cz = 0; let cy = 0; poly.forEach(([z, y]) => { cz += z; cy += y; });
      cz /= poly.length; cy /= poly.length;
      geo.translate(0, -cy, -cz);
      const mesh = new THREE.Mesh(geo, [mats.bark, mats.sawn, mats.end]);
      mesh.castShadow = true; mesh.receiveShadow = true;
      const pivot = new THREE.Group(); pivot.add(mesh);
      pivot.userData = { cz, cy, thick: b - a };
      scene.add(pivot);
      return pivot;
    };

    const slabL = buildPiece(-R, -W);
    const slabR = buildPiece(W, R);
    const boardW = (2 * W) / BOARDS;
    const boards = Array.from({ length: BOARDS }, (_, i) => buildPiece(-W + i * boardW, -W + (i + 1) * boardW));

    /* ---------- Maquinario ---------- */
    const box = (w, h, d, mat, x, y, z, parent = scene) => {
      const m = new THREE.Mesh(chanfro(w, h, d), mat);
      m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
    };

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), mats.floor);
    floor.rotation.x = -Math.PI / 2; floor.position.y = -1.3; floor.receiveShadow = true; scene.add(floor);
    const noChao = (w, d, x, z, forca) => contato(scene, w, d, x, -1.296, z, forca);

    // Roletes
    const rollers = [];
    const rollerGeo = w => new THREE.CylinderGeometry(0.07, 0.07, w, 20);
    const addRollers = (from, to, step, width) => {
      for (let x = from; x <= to; x += step) {
        const r = new THREE.Mesh(rollerGeo(width), mats.steel);
        r.rotation.x = Math.PI / 2; r.position.set(x, -0.07, 0); r.castShadow = true; r.receiveShadow = true;
        scene.add(r); rollers.push(r);
      }
      box(to - from + 0.4, 0.08, 0.06, mats.darkSteel, (from + to) / 2, -0.1, width / 2 + 0.04);
      box(to - from + 0.4, 0.08, 0.06, mats.darkSteel, (from + to) / 2, -0.1, -width / 2 - 0.04);
      for (let x = from; x <= to + 0.01; x += 1.5) {
        box(0.07, 1.15, 0.07, mats.darkSteel, x, -0.72, width / 2 + 0.04);
        box(0.07, 1.15, 0.07, mats.darkSteel, x, -0.72, -width / 2 - 0.04);
      }
    };
    addRollers(-8, -0.85, 0.42, 1.2);
    addRollers(0.85, GANG_X - 0.85, 0.42, 0.52);
    addRollers(GANG_X + 0.85, GANG_X + 2.2, 0.42, 0.52);

    // Mesa de saida para tabuas
    box(5.6, 0.1, 3.0, mats.darkSteel, GANG_X + 5.4, -0.05, 0);
    for (let i = 0; i < 9; i++) box(5.6, 0.02, 0.04, mats.steel, GANG_X + 5.4, 0.005, -1.35 + i * 0.34);
    [-1.4, 1.4].forEach(z => [GANG_X + 2.8, GANG_X + 8].forEach(x => box(0.08, 1.2, 0.08, mats.darkSteel, x, -0.7, z)));

    // Calhas e esteiras de reaproveitamento
    [-1, 1].forEach(side => {
      const belt = box(5.6, 0.08, 0.7, mats.belt, 3.7, BELT_Y - 0.04, side * BELT_Z);
      belt.receiveShadow = true;
      box(5.6, 0.12, 0.05, mats.darkSteel, 3.7, BELT_Y - 0.02, side * (BELT_Z + 0.37));
      box(5.6, 0.12, 0.05, mats.darkSteel, 3.7, BELT_Y - 0.02, side * (BELT_Z - 0.37));
      box(5.6, 0.025, 0.02, mats.accent, 3.7, BELT_Y + 0.05, side * (BELT_Z + 0.4));
      for (let x = 1.2; x <= 6.2; x += 1.25) box(0.06, 0.45, 0.06, mats.darkSteel, x, BELT_Y - 0.3, side * (BELT_Z + 0.37));
    });
    // Cacamba de cavaco no fim da esteira
    const bin = new THREE.Group(); bin.position.set(7.15, -1.0, BELT_Z); scene.add(bin);
    box(1.2, 0.04, 1.0, mats.paint, 0, -0.28, 0, bin);
    box(1.2, 0.6, 0.05, mats.paint, 0, 0, 0.5, bin); box(1.2, 0.6, 0.05, mats.paint, 0, 0, -0.5, bin);
    box(0.05, 0.6, 1.0, mats.paint, 0.6, 0, 0, bin); box(0.05, 0.6, 1.0, mats.paint, -0.6, 0, 0, bin);
    const chipGeo = new THREE.BoxGeometry(0.07, 0.012, 0.045);
    const chips = new THREE.InstancedMesh(chipGeo, mats.sawn, 520);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 520; i++) {
      const rx = (rand() - 0.5) * 1.08; const rz = (rand() - 0.5) * 0.9;
      const mound = 0.26 * Math.max(0, 1 - (rx * rx) / 0.36 - (rz * rz) / 0.25);
      dummy.position.set(rx, -0.24 + rand() * (0.3 + mound), rz);
      dummy.rotation.set(rand() * 3, rand() * 3, rand() * 3); dummy.updateMatrix();
      chips.setMatrixAt(i, dummy.matrix);
    }
    chips.castShadow = true; bin.add(chips);

    // Sombras de contato sob a linha, as esteiras, a mesa e as cacambas
    noChao(9, 2.6, -4.4, 0, 0.5); noChao(8.4, 1.9, 4, 0, 0.45); noChao(6.8, 4.4, GANG_X + 5.4, 0, 0.6);
    [-1, 1].forEach(side => noChao(6.6, 1.7, 3.7, side * BELT_Z, 0.6));
    noChao(2, 1.8, 7.15, BELT_Z, 0.85); noChao(1.9, 2.5, GANG_X + 8.9, 0, 0.85); noChao(4.3, 5.7, GANG_X + 11.4, -0.9, 0.7);
    [0, GANG_X].forEach(x => [-1, 1].forEach(side => noChao(2.2, 0.9, x, side * 0.78, 0.75)));

    // Lamina circular com dentes
    const bladeGeometry = radius => {
      const shape = new THREE.Shape(); const teeth = 36;
      for (let i = 0; i < teeth; i++) {
        const a0 = (i / teeth) * Math.PI * 2; const a1 = ((i + 0.62) / teeth) * Math.PI * 2; const a2 = ((i + 1) / teeth) * Math.PI * 2;
        const p = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
        if (i === 0) shape.moveTo(...p(a0, radius * 0.93));
        shape.lineTo(...p(a1, radius)); shape.lineTo(...p(a2, radius * 0.93));
      }
      const hole = new THREE.Path(); hole.absarc(0, 0, radius * 0.12, 0, Math.PI * 2, true); shape.holes.push(hole);
      const g = new THREE.ExtrudeGeometry(shape, { depth: 0.012, bevelEnabled: false, curveSegments: 4 });
      g.translate(0, 0, -0.006); return g;
    };
    const makeBlade = (radius, x, y, z) => {
      const g = new THREE.Group(); g.position.set(x, y, z);
      const disc = new THREE.Mesh(bladeGeometry(radius), mats.blade); disc.castShadow = true; g.add(disc);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.2, radius * 0.2, 0.05, 24), mats.darkSteel);
      hub.rotation.x = Math.PI / 2; g.add(hub);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.55, 0.006, 6, 48), mats.steel); g.add(ring);
      scene.add(g); return g;
    };

    // Estacao da serra dupla
    const sawBlades = [-W, W].map(z => makeBlade(0.62, SAW_X, LOG_Y, z));
    const machine = (x, width, name, hoodY) => {
      const m = new THREE.Group(); m.position.x = x; scene.add(m);
      box(1.5, 0.5, width, mats.paint, 0, hoodY + 0.25, 0, m);
      box(1.56, 0.04, width + 0.06, mats.accent, 0, hoodY + 0.02, 0, m);
      [-1, 1].forEach(side => {
        box(0.18, hoodY + 1.3, 0.18, mats.paint, -0.62, (hoodY - 1.3) / 2, side * (width / 2 - 0.09), m);
        box(0.18, hoodY + 1.3, 0.18, mats.paint, 0.62, (hoodY - 1.3) / 2, side * (width / 2 - 0.09), m);
      });
      const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.5, 24), mats.darkSteel);
      motor.rotation.z = Math.PI / 2; motor.position.set(0, hoodY + 0.68, 0); motor.castShadow = true; m.add(motor);
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.24), new THREE.MeshBasicMaterial({ map: labelTex(name), transparent: true }));
      plate.position.set(0, hoodY + 0.27, width / 2 + 0.005); m.add(plate);
      return m;
    };
    machine(SAW_X, 1.9, 'SERRA DUPLA', LOG_Y + R + 0.08);

    // Multisserra: varias laminas no mesmo eixo
    const gangZ = Array.from({ length: BOARDS - 1 }, (_, i) => -W + (i + 1) * boardW);
    const gangBlades = gangZ.map(z => makeBlade(0.5, GANG_X, LOG_Y, z));
    const arbor = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 16), mats.steel);
    arbor.rotation.x = Math.PI / 2; arbor.position.set(GANG_X, LOG_Y, 0); scene.add(arbor);
    machine(GANG_X, 1.5, 'MULTISSERRA', LOG_Y + R + 0.08);

    // Linhas de corte (kerf) que crescem conforme a lamina avanca
    const kerfGeo = new THREE.BoxGeometry(1, 0.008, 0.016);
    const sawKerfs = [-W, W].map(z => { const k = new THREE.Mesh(kerfGeo, mats.kerf); k.position.set(0, LOG_Y + Math.sqrt(R * R - W * W) + 0.003, z); scene.add(k); return k; });
    const gangKerfs = gangZ.map(z => { const k = new THREE.Mesh(kerfGeo, mats.kerf); k.position.set(0, LOG_Y + Math.sqrt(R * R - z * z) + 0.003, z); scene.add(k); return k; });

    /* ---------- Destopo (corte no comprimento) e palete ---------- */
    const EXIT_X = GANG_X + 4.6;
    const START_X = EXIT_X - L / 2;
    const CUT_LEN = 1.2;
    const CUT_XS = [START_X + CUT_LEN, START_X + CUT_LEN * 2];
    const PIECE_LENS = [CUT_LEN, CUT_LEN, L - CUT_LEN * 2];
    const PIECE_OFFS = [CUT_LEN / 2, CUT_LEN * 1.5, CUT_LEN * 2 + (L - CUT_LEN * 2) / 2];
    const PAL_X = GANG_X + 11.4;
    const PAL_Y = -0.86;

    const crossBlades = CUT_XS.map(x => {
      box(0.12, 2.6, 0.12, mats.paint, x, 0, 1.75); box(0.12, 2.6, 0.12, mats.paint, x, 0, -1.75);
      box(0.16, 0.14, 3.7, mats.paint, x, 1.28, 0);
      box(0.17, 0.03, 3.72, mats.accent, x, 1.2, 0);
      const carriage = new THREE.Group(); carriage.position.set(x, 0, -1.9); scene.add(carriage);
      box(0.3, 0.22, 0.34, mats.darkSteel, 0, 1.1, 0, carriage);
      box(0.06, 0.75, 0.06, mats.steel, 0, 0.66, 0, carriage);
      const blade = makeBlade(0.36, 0, 0.3, 0); scene.remove(blade); carriage.add(blade);
      const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.08, 32, 1, false, 0, Math.PI), mats.paint);
      guard.rotation.set(0, 0, Math.PI / 2); guard.rotation.order = 'ZYX'; guard.position.set(0, 0.32, 0);
      carriage.add(guard);
      return { carriage, blade };
    });

    // pecas ja destopadas (1,20 m + sobra) para cada tabua
    const cutPieces = boards.map((_, i) => PIECE_LENS.map(len => {
      const piece = buildPiece(-W + i * boardW, -W + (i + 1) * boardW, len);
      piece.visible = false; return piece;
    }));

    // cacamba de sobras e mesa de montagem
    const scrap = new THREE.Group(); scrap.position.set(GANG_X + 8.9, -1.0, 0); scene.add(scrap);
    box(1.0, 0.04, 1.6, mats.paint, 0, -0.28, 0, scrap);
    box(1.0, 0.6, 0.05, mats.paint, 0, 0, 0.8, scrap); box(1.0, 0.6, 0.05, mats.paint, 0, 0, -0.8, scrap);
    box(0.05, 0.6, 1.6, mats.paint, 0.5, 0, 0, scrap); box(0.05, 0.6, 1.6, mats.paint, -0.5, 0, 0, scrap);
    box(3.2, 0.08, 4.6, mats.darkSteel, PAL_X, PAL_Y - 0.04, -0.9);
    box(3.22, 0.02, 0.03, mats.accent, PAL_X, PAL_Y + 0.01, 1.42);
    [[-1.5, 1.3], [1.5, 1.3], [-1.5, -3.1], [1.5, -3.1]].forEach(([dx, z]) => box(0.08, 0.4, 0.08, mats.darkSteel, PAL_X + dx, -1.1, z));

    // palete estilo PBR: 1,20 m x 1,00 m, montado peca por peca
    const pallet = new THREE.Group(); pallet.position.set(PAL_X, PAL_Y, 0.1); scene.add(pallet);
    const palletParts = [];
    const addPart = (w, h, d, x, y, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats.sawn);
      m.castShadow = true; m.receiveShadow = true; m.visible = false;
      m.userData.home = new THREE.Vector3(x, y, z); pallet.add(m); palletParts.push(m);
    };
    const T = 0.022; const BLOCK = 0.078;
    [-0.45, 0, 0.45].forEach(z => addPart(1.2, T, 0.1, 0, T / 2, z));
    [-0.55, 0, 0.55].forEach(x => [-0.45, 0, 0.45].forEach(z => addPart(0.1, BLOCK, 0.1, x, T + BLOCK / 2, z)));
    [-0.55, 0, 0.55].forEach(x => addPart(0.1, T, 1.0, x, T + BLOCK + T / 2, 0));
    for (let k = 0; k < 7; k++) addPart(1.2, T, 0.1, 0, T * 2.5 + BLOCK, -0.45 + k * 0.15);

    /* ---------- Serragem ---------- */
    const DUST = 900;
    const dustPos = new Float32Array(DUST * 3).fill(-999);
    const dustVel = new Float32Array(DUST * 3);
    const dustLife = new Float32Array(DUST);
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xe9c99c, size: 0.028, transparent: true, opacity: 0.9, depthWrite: false }));
    dust.frustumCulled = false; scene.add(dust);
    let dustCursor = 0;
    const emit = (x, y, z, count, dir) => {
      for (let i = 0; i < count; i++) {
        const k = dustCursor; dustCursor = (dustCursor + 1) % DUST;
        dustPos[k * 3] = x + (Math.random() - 0.5) * 0.06; dustPos[k * 3 + 1] = y; dustPos[k * 3 + 2] = z + (Math.random() - 0.5) * 0.04;
        dustVel[k * 3] = dir * (0.6 + Math.random() * 1.8); dustVel[k * 3 + 1] = 0.6 + Math.random() * 1.8; dustVel[k * 3 + 2] = (Math.random() - 0.5) * 1.2;
        dustLife[k] = 0.6 + Math.random() * 0.8;
      }
    };

    /* ---------- Luzes ---------- */
    scene.add(new THREE.HemisphereLight(0xe4efe8, 0x2a2018, 0.7));
    const sun = new THREE.DirectionalLight(0xffedd2, 2.9);
    sun.castShadow = true;
    sun.shadow.mapSize.set(HQ ? 4096 : 1024, HQ ? 4096 : 1024);
    Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 });
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
    scene.add(sun); scene.add(sun.target);
    const rim = new THREE.DirectionalLight(0x9fd0b8, 0.9); rim.position.set(-6, 4, -6); scene.add(rim);
    const warm = new THREE.PointLight(0xffb36b, 6, 6, 2); warm.position.set(SAW_X, LOG_Y + 1.2, 0.8); scene.add(warm);

    /* ---------- Camera, ponteiro e tamanho ---------- */
    let narrow = false;
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    stage.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse') return;
      const r = stage.getBoundingClientRect();
      pointer.tx = ((e.clientX - r.left) / r.width - 0.5) * 2;
      pointer.ty = ((e.clientY - r.top) / r.height - 0.5) * 2;
    });
    stage.addEventListener('pointerleave', () => { pointer.tx = 0; pointer.ty = 0; });

    const resize = () => {
      const w = stage.clientWidth; const h = stage.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      narrow = camera.aspect < 1.05;
      camera.fov = narrow ? 46 : 33;
      camera.updateProjectionMatrix();
    };
    resize();
    window.addEventListener('resize', resize);

    const ajustarQualidade = criarQualidade(renderer, sun, resize);

    /* ---------- Linha do tempo ---------- */
    const headKeys = [[0, -4.4], [0.12, -0.25], [0.40, L + 0.75], [0.54, GANG_X - 1.4], [0.62, GANG_X - 0.05], [0.84, GANG_X + L + 0.75], [1, GANG_X + L + 1.9]];
    const focusKeys = [[0, -1.6], [0.12, -0.5], [0.40, 1.4], [0.54, 3.0], [0.62, GANG_X - 1.2], [0.84, GANG_X + 1.4], [1, GANG_X + 4.6]];

    const tmp = new THREE.Vector3();
    const placeLabel = (el, on, x, y, z) => {
      el.classList.toggle('is-on', on);
      if (!on) return;
      tmp.set(x, y, z).project(camera);
      const w = stage.clientWidth; const h = stage.clientHeight;
      const sx = (tmp.x * 0.5 + 0.5) * w; const sy = (-tmp.y * 0.5 + 0.5) * h - 18;
      el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -100%)`;
    };

    let shown = reduceMotion ? 1 : target;
    let lastHead = track(shown, headKeys);
    let sawSpin = 0; let gangSpin = 0; let rollerTurn = 0;
    let boardsMix = 0;
    let visible = true; let raf = 0; let last = performance.now();

    const frame = now => {
      raf = visible ? requestAnimationFrame(frame) : 0;
      ajustarQualidade(now - last);
      const dt = Math.min((now - last) / 1000, 0.05); last = now;
      shown += (target - shown) * Math.min(1, dt * 5.5);
      if (Math.abs(target - shown) < 0.0004) shown = target;
      const P = shown;
      const p = clamp(P / LINE_END, 0, 1);
      setStep(P);

      const head = track(p, headKeys);
      const speed = Math.abs(head - lastHead) / Math.max(dt, 0.001);
      rollerTurn += (head - lastHead) / 0.07; lastHead = head;
      const tail = head - L;
      const midX = head - L / 2;

      // Serra dupla: corte acontece quando a lamina esta dentro da tora
      const sawCutting = tail < SAW_X && head > SAW_X;
      const sawCut = clamp(head - SAW_X, 0, L);
      const sawDone = tail > SAW_X + 0.62;
      const gangCutting = mode === 'tabuas' && tail < GANG_X && head > GANG_X;
      const gangCut = clamp(head - GANG_X, 0, L);

      // Costaneiras: andam com o miolo, depois tombam para as calhas e seguem na esteira
      const fall = smooth(range(p, 0.40, 0.47));
      const ride = range(p, 0.47, 0.62);
      [[slabL, -1], [slabR, 1]].forEach(([slab, side]) => {
        const { cz, cy } = slab.userData;
        const fallX = track(0.40, headKeys) - L / 2;
        const baseX = p < 0.40 ? midX : fallX + fall * 0.4 + ride * 1.4;
        const gap = sawDone ? 0.012 * side : 0;
        const arc = Math.sin(fall * Math.PI) * 0.25;
        slab.position.set(baseX, lerp(LOG_Y + cy, BELT_Y + 0.08, fall) + arc, lerp(cz + gap, side * BELT_Z, fall));
        slab.rotation.x = side * fall * (Math.PI / 2);
        slab.visible = p < 0.66;
      });

      // Miolo e tabuas
      const splitT = mode === 'tabuas' ? smooth(range(p, 0.84, 0.95)) : 0;
      boardsMix += ((mode === 'tabuas' ? 1 : 0) - boardsMix) * Math.min(1, dt * 4);
      const exitX = EXIT_X;
      boards.forEach((board, i) => {
        const { cz, cy } = board.userData;
        const spread = (i - (BOARDS - 1) / 2) * 0.86;
        const kerfGap = (gangCut >= L ? 0.01 : 0) * (i - (BOARDS - 1) / 2) * boardsMix;
        const exitT = smooth(range(p, 0.84, 0.95));
        const x = lerp(midX, exitX, exitT);
        const y = lerp(LOG_Y + cy, 0.1, splitT) + (mode === 'viga' ? exitT * 0.1 : 0) + Math.sin(splitT * Math.PI) * 0.18;
        const z = lerp(cz + kerfGap, spread, splitT);
        board.position.set(x, y, z);
        board.rotation.x = splitT * (Math.PI / 2);
      });

      // Destopo: carro da serra atravessa a mesa e corta todas as pecas em 1,20 m
      const sweep = smooth(range(P, 0.66, 0.76));
      const carriageZ = lerp(-1.95, 1.95, sweep);
      const sep = smooth(range(P, 0.76, 0.79));
      const slide = smooth(range(P, 0.78, 0.83));
      let crossCutting = false;
      boards.forEach((board, i) => {
        const bz = board.position.z;
        const half = mode === 'tabuas' ? 0.3 : 0.22;
        if (sweep > 0 && sweep < 1 && carriageZ > bz - half && carriageZ < bz + half) crossCutting = true;
        const cut = P >= 0.66 && carriageZ > bz + half;
        board.visible = !cut;
        cutPieces[i].forEach((piece, j) => {
          piece.visible = cut;
          if (!cut) return;
          let x = START_X + PIECE_OFFS[j] + (j - 1) * 0.07 * sep;
          let y = board.position.y; let z = bz;
          let rx = board.rotation.x;
          if (j === 2) {
            // sobra: escorrega para a cacamba de reaproveitamento
            x += slide * (GANG_X + 8.9 - x);
            y = lerp(y, -0.95, smooth(range(P, 0.81, 0.85))) + Math.sin(slide * Math.PI) * 0.15;
            z = lerp(z, (i - 1.5) * 0.3, slide);
            piece.visible = P < 0.95;
          } else {
            // pecas de 1,20 m vao para a pilha ao lado da montagem do palete
            const k = i * 2 + j;
            const m = smooth(range(P, 0.82 + k * 0.004, 0.87 + k * 0.004));
            const sx = PAL_X; const sz = -1.75 - (k % 2) * 0.62; const sy = PAL_Y + 0.05 + Math.floor(k / 2) * 0.105;
            x = lerp(x, sx, m); y = lerp(y, sy, m) + Math.sin(m * Math.PI) * 0.6; z = lerp(z, sz, m);
            rx = lerp(rx, Math.PI / 2, m);
          }
          piece.position.set(x, y, z);
          piece.rotation.x = rx;
        });
      });
      crossBlades.forEach(({ carriage, blade }) => {
        carriage.position.z = carriageZ;
        blade.rotation.set(0, Math.PI / 2, -now / 1000 * (crossCutting ? 30 : 10));
      });

      // Montagem do palete
      palletParts.forEach((part, k) => {
        const t = smooth(range(P, 0.86 + k * 0.0048, 0.89 + k * 0.0048));
        part.visible = t > 0;
        part.position.copy(part.userData.home); part.position.y += (1 - t) * 0.7;
      });

      // Linhas de corte
      sawKerfs.forEach(k => {
        const len = Math.min(sawCut, L) * (p < 0.40 ? 1 : 0);
        k.visible = len > 0.01;
        k.scale.x = Math.max(len, 0.001); k.position.x = SAW_X + len / 2;
      });
      gangKerfs.forEach(k => {
        const len = mode === 'tabuas' && p < 0.84 ? gangCut : 0;
        k.visible = len > 0.01;
        k.scale.x = Math.max(len, 0.001); k.position.x = GANG_X + len / 2;
      });

      // Laminas, roletes e serragem
      sawSpin += dt * (sawCutting ? 26 : 9);
      gangSpin += dt * (gangCutting ? 24 : mode === 'tabuas' ? 8 : 2);
      sawBlades.forEach(b => { b.rotation.z = -sawSpin; });
      gangBlades.forEach(b => { b.rotation.z = -gangSpin; b.position.y = lerp(LOG_Y + 0.75, LOG_Y, boardsMix); });
      rollers.forEach(r => { r.rotation.y = rollerTurn; });

      if (!reduceMotion) {
        const rate = Math.min(Math.round(speed * 10), 22);
        if (sawCutting && rate > 0) [-W, W].forEach(z => emit(SAW_X - 0.3, LOG_Y + 0.33, z, rate, -1));
        if (gangCutting && rate > 0) gangZ.forEach(z => emit(GANG_X - 0.25, LOG_Y + 0.32, z, Math.ceil(rate / 2), -1));
        if (crossCutting) CUT_XS.forEach(x => emit(x, 0.22, carriageZ + 0.1, 6, 0.4));
      }
      for (let k = 0; k < DUST; k++) {
        if (dustLife[k] <= 0) continue;
        dustLife[k] -= dt;
        if (dustLife[k] <= 0) { dustPos[k * 3 + 1] = -999; continue; }
        dustVel[k * 3 + 1] -= 6 * dt;
        dustPos[k * 3] += dustVel[k * 3] * dt; dustPos[k * 3 + 1] += dustVel[k * 3 + 1] * dt; dustPos[k * 3 + 2] += dustVel[k * 3 + 2] * dt;
        if (dustPos[k * 3 + 1] < -1.28) { dustPos[k * 3 + 1] = -1.28; dustVel[k * 3] = dustVel[k * 3 + 1] = dustVel[k * 3 + 2] = 0; }
      }
      dustGeo.attributes.position.needsUpdate = true;

      // Camera acompanha o processo
      pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt * 3);
      pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt * 3);
      const focus = P <= LINE_END ? track(p, focusKeys)
        : track(P, [[LINE_END, GANG_X + 4.6], [0.70, EXIT_X + 0.3], [0.80, EXIT_X + 0.9], [0.88, PAL_X - 0.7], [1, PAL_X - 0.2]]);
      const close = smooth(range(P, 0.84, 0.95));
      const dist = (narrow ? 8.4 : 7.4) * lerp(1, 0.62, close);
      const zShift = lerp(0, -0.7, close);
      camera.position.set(focus - 1.8 * lerp(1, 0.7, close) + pointer.x * 0.7, (narrow ? 4.7 : 4.2) * lerp(1, 0.72, close) - pointer.y * 0.4, dist + zShift);
      camera.lookAt(focus + 0.3, lerp(narrow ? -0.35 : -0.25, PAL_Y + 0.05, close), zShift);
      sun.position.set(focus + 3, 7, 5); sun.target.position.set(focus, 0, 0);
      warm.position.x = p < 0.5 ? SAW_X : P < LINE_END ? GANG_X : P < 0.84 ? EXIT_X : PAL_X;
      warm.intensity = (sawCutting || gangCutting || crossCutting) ? 9 : 4;

      // Etiquetas presas ao 3D
      const tabuas = mode === 'tabuas';
      placeLabel(labels.saw, p > 0.04 && p < 0.44, SAW_X, LOG_Y + R + 1.1, 0);
      placeLabel(labels.slab, p > 0.42 && p < 0.62, slabR.position.x, BELT_Y + 0.5, BELT_Z);
      placeLabel(labels.cant, p > 0.47 && p < 0.62, midX, LOG_Y + R + 0.15, 0);
      placeLabel(labels.gang, p > 0.55 && p < 0.86 && P < LINE_END, GANG_X, LOG_Y + R + 1.1, 0);
      placeLabel(labels.out, p > 0.9 && P < 0.645, exitX, tabuas ? 0.7 : 1.1, 0);
      placeLabel(labels.cross, P > 0.645 && P < 0.82, (CUT_XS[0] + CUT_XS[1]) / 2, 1.65, 0);
      placeLabel(labels.scrap, P > 0.8 && P < 0.88, GANG_X + 8.9, -0.4, 0);
      placeLabel(labels.pallet, P > 0.9, PAL_X, PAL_Y + 0.55, 0.1);

      renderer.render(scene, camera);
    };

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        if (visible && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
      }, { rootMargin: '80px' }).observe(stage);
    }
    raf = requestAnimationFrame(frame);
    stage.classList.add('is-ready');
  }
}

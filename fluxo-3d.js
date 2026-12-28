/* Fluxo completo da Vanmarte em 3D, guiado pelo scroll:
   floresta -> carregamento -> transporte -> patio -> serraria -> cavaco e po -> pacotes -> expedicao -> cliente.
   Ilustracao representativa: maquinas e layout simplificados. */

import { criarAmbiente, criarChanfro, criarContato, criarQualidade, cupula } from './cena-3d.js';

const section = document.querySelector('[data-flow]');

if (section) {
  const stage = section.querySelector('.flow-stage');
  const canvas = section.querySelector('.flow-3d');
  const steps = Array.from(section.querySelectorAll('.flow-steps li'));
  const stepNum = section.querySelector('[data-flow-step]');
  const stepName = section.querySelector('[data-flow-name]');
  const hud = section.querySelector('.flow-hud');
  const labels = Object.fromEntries(Array.from(section.querySelectorAll('[data-label]')).map(el => [el.dataset.label, el]));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const STEP_AT = [0, 0.09, 0.18, 0.29, 0.37, 0.52, 0.63, 0.73, 0.87];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = t => t * t * (3 - 2 * t);
  const range = (p, a, b) => clamp((p - a) / (b - a), 0, 1);

  let target = 0;
  let currentStep = -1;
  const readScroll = () => {
    const rect = section.getBoundingClientRect();
    const total = rect.height - window.innerHeight;
    target = clamp(-rect.top / (total || 1), 0, 1);
  };
  const setStep = p => {
    let idx = 0;
    STEP_AT.forEach((s, i) => { if (p >= s) idx = i; });
    hud.style.setProperty('--p', p.toFixed(3));
    if (idx === currentStep) return;
    currentStep = idx;
    steps.forEach((li, i) => { li.classList.toggle('is-active', i === idx); li.classList.toggle('is-done', i < idx); });
    stepNum.textContent = String(idx + 1).padStart(2, '0');
    stepName.textContent = steps[idx].querySelector('strong').textContent;
  };
  readScroll(); setStep(target);
  window.addEventListener('scroll', readScroll, { passive: true });

  const fail = () => {
    stage.classList.add('is-ready', 'is-fallback');
    canvas.hidden = true;
    section.querySelector('.flow-fallback').hidden = false;
    const loop = () => { setStep(target); requestAnimationFrame(loop); };
    loop();
  };

  let started = false;
  const start = () => {
    if (started) return; started = true;
    import('./assets/vendor/three-0.160.0.module.min.js').then(build).catch(fail);
  };
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) { io.disconnect(); start(); } }, { rootMargin: '120% 0px' });
    io.observe(section);
  } else start();

  function build(THREE) {
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch (e) { fail(); return; }
    const HQ = !window.matchMedia('(pointer: coarse)').matches && renderer.capabilities.maxTextureSize >= 4096;
    renderer.setPixelRatio(Math.min(Math.max(window.devicePixelRatio || 1, HQ ? 1.5 : 1), 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const SKY = 0xb9c9c0;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(SKY);
    scene.fog = new THREE.Fog(SKY, 26, 70);
    scene.environment = criarAmbiente(THREE, renderer, 'campo');
    const ceu = cupula(THREE, 120, 0x86aec6, SKY, SKY); scene.add(ceu);
    const chanfro = criarChanfro(THREE);
    const contato = criarContato(THREE, '20,16,8');
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 160);

    /* ---------- Texturas procedurais ---------- */
    const rand = (() => { let s = 11; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
    const TS = HQ ? 2 : 1; // texturas em dobro no desktop
    const makeCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w * TS; c.height = h * TS; const g = c.getContext('2d'); g.scale(TS, TS); return [c, g]; };
    const toTex = (c, rx = 1, ry = 1) => {
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
      t.anisotropy = renderer.capabilities.getMaxAnisotropy(); return t;
    };
    const noise = (g, w, h, n, color, a) => { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${color},${rand() * a})`; g.fillRect(rand() * w, rand() * h, 2, 2); } };

    const barkTex = (() => {
      const [c, g] = makeCanvas(512, 256);
      g.fillStyle = '#6b5a48'; g.fillRect(0, 0, 512, 256);
      for (let i = 0; i < 1600; i++) {
        g.fillStyle = rand() > 0.5 ? `rgba(45,32,22,${0.15 + rand() * 0.3})` : `rgba(160,140,115,${0.08 + rand() * 0.18})`;
        g.fillRect(rand() * 512, rand() * 256, 20 + rand() * 120, 1 + rand() * 3);
      }
      return toTex(c, 1, 2);
    })();
    const sawnTex = (() => {
      const [c, g] = makeCanvas(512, 128);
      g.fillStyle = '#e0bd93'; g.fillRect(0, 0, 512, 128);
      for (let i = 0; i < 46; i++) {
        const y0 = rand() * 128; g.strokeStyle = rand() > 0.5 ? `rgba(170,110,70,${0.2 + rand() * 0.25})` : `rgba(245,220,190,${0.25})`;
        g.lineWidth = 0.6 + rand() * 1.4; g.beginPath();
        for (let x = 0; x <= 512; x += 16) { const y = y0 + Math.sin(x * 0.01 + i) * 3; x ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.stroke();
      }
      noise(g, 512, 128, 900, '110,70,40', 0.15);
      return toTex(c, 1, 1);
    })();
    const endTex = (() => {
      const S = 256; const [c, g] = makeCanvas(S, S); const cx = S / 2;
      g.fillStyle = '#3f2f22'; g.fillRect(0, 0, S, S);
      g.fillStyle = '#dcb27f'; g.beginPath(); g.arc(cx, cx, cx * 0.92, 0, Math.PI * 2); g.fill();
      for (let r = 4; r < cx * 0.9; r += 3 + rand() * 4) { g.strokeStyle = `rgba(160,100,58,${0.3 + rand() * 0.3})`; g.lineWidth = 1; g.beginPath(); g.arc(cx, cx, r, 0, Math.PI * 2); g.stroke(); }
      const t = toTex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
    })();
    const grassTex = (() => {
      const [c, g] = makeCanvas(512, 512);
      g.fillStyle = '#4a5f36'; g.fillRect(0, 0, 512, 512);
      noise(g, 512, 512, 14000, '30,45,20', 0.35); noise(g, 512, 512, 8000, '140,150,80', 0.25);
      return toTex(c, 30, 30);
    })();
    const yardTex = (() => {
      const [c, g] = makeCanvas(512, 512);
      g.fillStyle = '#a8957a'; g.fillRect(0, 0, 512, 512);
      noise(g, 512, 512, 16000, '70,55,40', 0.25); noise(g, 512, 512, 6000, '230,220,200', 0.2);
      return toTex(c, 14, 6);
    })();
    const roadTex = (() => {
      const [c, g] = makeCanvas(512, 128);
      g.fillStyle = '#3c3a37'; g.fillRect(0, 0, 512, 128);
      noise(g, 512, 128, 6000, '0,0,0', 0.3); noise(g, 512, 128, 3000, '200,200,200', 0.12);
      g.fillStyle = 'rgba(235,225,190,0.8)'; for (let x = 0; x < 512; x += 64) g.fillRect(x, 62, 34, 4);
      return toTex(c, 36, 1);
    })();
    const chipTex = (() => {
      const [c, g] = makeCanvas(256, 256);
      g.fillStyle = '#c9a272'; g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 2400; i++) { g.fillStyle = `rgba(${rand() > 0.5 ? '120,80,45' : '235,205,160'},${0.3 + rand() * 0.5})`; g.fillRect(rand() * 256, rand() * 256, 3 + rand() * 6, 1 + rand() * 3); }
      return toTex(c, 3, 3);
    })();
    const dustTex = (() => {
      const [c, g] = makeCanvas(256, 256);
      g.fillStyle = '#e3c9a0'; g.fillRect(0, 0, 256, 256);
      noise(g, 256, 256, 9000, '170,130,90', 0.3); noise(g, 256, 256, 5000, '250,235,210', 0.3);
      return toTex(c, 3, 3);
    })();
    const bundleSideTex = (() => {
      const [c, g] = makeCanvas(512, 256);
      g.drawImage(sawnTex.image, 0, 0, 512, 256);
      g.fillStyle = 'rgba(70,45,25,0.55)'; for (let y = 0; y < 256; y += 32) g.fillRect(0, y, 512, 3);
      return toTex(c, 1, 1);
    })();
    const bundleEndTex = (() => {
      const [c, g] = makeCanvas(256, 256);
      g.fillStyle = '#5a3d24'; g.fillRect(0, 0, 256, 256);
      for (let y = 0; y < 8; y++) for (let x = 0; x < 6; x++) {
        g.fillStyle = `hsl(${30 + rand() * 6},${45 + rand() * 10}%,${66 + rand() * 8}%)`;
        g.fillRect(x * 42 + 2, y * 32 + 2, 39, 28);
      }
      return toTex(c, 1, 1);
    })();
    const signTex = (text, bg = '#0c382a', fg = '#f2c27f') => {
      const [c, g] = makeCanvas(512, 128);
      g.fillStyle = bg; g.fillRect(0, 0, 512, 128);
      g.font = '700 58px Arial, Helvetica, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = fg; g.fillText(text, 256, 66);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    };

    // metal reflete o ambiente por inteiro; madeira, terra e folha so um pouco
    const std = o => new THREE.MeshStandardMaterial({ envMapIntensity: o.metalness ? 1 : 0.45, ...o });
    const pintura = cor => new THREE.MeshPhysicalMaterial({ color: cor, metalness: 0.05, roughness: 0.45, clearcoat: 0.4, clearcoatRoughness: 0.25, envMapIntensity: 0.55 });
    const mats = {
      bark: std({ map: barkTex, roughness: 0.95 }),
      sawn: std({ map: sawnTex, roughness: 0.8 }),
      end: std({ map: endTex, roughness: 0.85 }),
      leaf: std({ color: 0x4f7a43, roughness: 0.9, flatShading: true }),
      leafDark: std({ color: 0x3b6435, roughness: 0.9, flatShading: true }),
      trunk: std({ color: 0xb9a68e, roughness: 0.9 }),
      grass: std({ map: grassTex, roughness: 1 }),
      yard: std({ map: yardTex, roughness: 1 }),
      road: std({ map: roadTex, roughness: 0.95 }),
      steel: std({ color: 0xa9b1ae, metalness: 0.9, roughness: 0.32 }),
      dark: std({ color: 0x323a37, metalness: 0.4, roughness: 0.58, envMapIntensity: 0.5 }),
      tire: std({ color: 0x1b1b1b, roughness: 0.9 }),
      green: pintura(0x1f5f43),
      yellow: pintura(0xcf9a2c),
      cabWhite: pintura(0xe6e4dc),
      glass: std({ color: 0x24363b, metalness: 0.9, roughness: 0.08, envMapIntensity: 1.3 }),
      accent: std({ color: 0xc67b38, emissive: 0xc67b38, emissiveIntensity: 0.6 }),
      roof: std({ color: 0x8d9a96, metalness: 0.4, roughness: 0.5, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }),
      wall: std({ color: 0xd8d2c4, roughness: 0.85 }),
      chips: std({ map: chipTex, roughness: 1 }),
      dust: std({ map: dustTex, roughness: 1 }),
      bundleSide: std({ map: bundleSideTex, roughness: 0.85 }),
      bundleEnd: std({ map: bundleEndTex, roughness: 0.85 }),
      blade: std({ color: 0xe2e6e4, metalness: 1, roughness: 0.2 }),
      belt: std({ color: 0x23282b, roughness: 0.9 })
    };

    const add = (mesh, parent = scene) => { mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh; };
    const box = (w, h, d, mat, x, y, z, parent = scene) => { const m = add(new THREE.Mesh(chanfro(w, h, d), mat), parent); m.position.set(x, y, z); return m; };
    const cyl = (rt, rb, h, mat, x, y, z, parent = scene, seg = 18) => { const m = add(new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat), parent); m.position.set(x, y, z); return m; };
    const plane = (w, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; scene.add(m); return m; };

    /* ---------- Mundo ---------- */
    const ROAD_Z = 0.9;
    plane(260, 120, mats.grass, 20, 0, -10);
    const yardPlane = plane(64, 22, mats.yard, 36, 0.01, -8);
    yardPlane.material.map.repeat.set(16, 6);
    const road = plane(150, 3.4, mats.road, 20, 0.02, ROAD_Z);

    const noChao = (w, d, x, z, forca, pai = scene) => contato(pai, w, d, x, 0.035, z, forca);

    // Floresta de eucalipto (instanciada)
    const trees = [];
    const pushTree = (x, z) => {
      if (Math.abs(z - ROAD_Z) < 2.6) return;
      if (z > 3 && x > -44) return; // lado da camera livre
      trees.push({ x, z, h: 7 + rand() * 4, r: 0.12 + rand() * 0.08 });
    };
    for (let x = -60; x <= -27; x += 1.7) for (let z = -16; z <= 12; z += 1.8) {
      const jx = x + (rand() - 0.5) * 0.9; const jz = z + (rand() - 0.5) * 0.9;
      if (jx > -39 && jx < -22 && jz > -5 && jz < 5.5) continue; // clareira da colheita
      pushTree(jx, jz);
    }
    for (let x = -22; x <= 4; x += 3.2) { pushTree(x + rand(), -4.5 - rand() * 6); pushTree(x + rand(), 5.5 + rand() * 6); }
    for (let x = 50; x <= 78; x += 3.5) pushTree(x + rand(), -14 - rand() * 5);
    const trunkGeo = new THREE.CylinderGeometry(0.7, 1, 1, 8); trunkGeo.translate(0, 0.5, 0);
    const crownGeo = new THREE.IcosahedronGeometry(1, 1);
    const trunks = new THREE.InstancedMesh(trunkGeo, mats.trunk, trees.length);
    const crowns = new THREE.InstancedMesh(crownGeo, mats.leaf, trees.length * 2);
    const dummy = new THREE.Object3D();
    trees.forEach((t, i) => {
      dummy.position.set(t.x, 0, t.z); dummy.rotation.set(0, rand() * 3, 0); dummy.scale.set(t.r, t.h, t.r); dummy.updateMatrix(); trunks.setMatrixAt(i, dummy.matrix);
      [[0.78, 1.1], [0.93, 0.8]].forEach(([hf, s], j) => {
        dummy.position.set(t.x + (rand() - 0.5) * 0.4, t.h * hf, t.z + (rand() - 0.5) * 0.4);
        dummy.scale.set(s * (1 + rand() * 0.4), s * 1.7, s * (1 + rand() * 0.4)); dummy.updateMatrix(); crowns.setMatrixAt(i * 2 + j, dummy.matrix);
      });
    });
    trunks.castShadow = crowns.castShadow = true; trunks.receiveShadow = true;
    scene.add(trunks, crowns);
    // tocos (arvores ja colhidas) na clareira
    for (let i = 0; i < 26; i++) {
      const x = -38 + rand() * 15; const z = -4.5 + rand() * 9.5;
      if (Math.abs(z - ROAD_Z) < 2.4) continue;
      cyl(0.18, 0.2, 0.3, mats.trunk, x, 0.15, z, scene, 10);
    }

    /* ---------- Toras ---------- */
    const LOG_R = 0.22; const LOG_L = 3.0;
    const logGeo = new THREE.CylinderGeometry(LOG_R, LOG_R, LOG_L, 22); logGeo.rotateZ(Math.PI / 2);
    const makeLog = () => add(new THREE.Mesh(logGeo, [mats.bark, mats.end, mats.end]));

    /* ---------- Veiculos ---------- */
    const wheel = (parent, x, z, r = 0.45, w = 0.34) => {
      const g = new THREE.Group(); g.position.set(x, r, z); parent.add(g);
      const t = add(new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 20), mats.tire), g); t.rotation.x = Math.PI / 2;
      const hub = add(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.5, r * 0.5, w + 0.02, 12), mats.steel), g); hub.rotation.x = Math.PI / 2;
      return g;
    };
    const makeTruck = (kind, cabMat) => {
      const g = new THREE.Group(); scene.add(g);
      const wheels = [];
      noChao(8.4, 3.5, 0.1, 0, 0.62, g);
      box(6.4, 0.28, 1.4, mats.dark, 0, 0.78, 0, g);
      const cab = new THREE.Group(); cab.position.set(2.65, 0, 0); g.add(cab);
      box(1.4, 1.55, 2.1, cabMat, 0, 1.75, 0, cab);
      box(0.05, 0.6, 1.8, mats.glass, 0.71, 2.05, 0, cab);
      box(1.1, 0.05, 2.12, mats.accent, -0.1, 1.0, 0, cab);
      [[2.4, 1], [-1.0, 1], [-2.0, 1]].forEach(([x]) => [-1, 1].forEach(s => wheels.push(wheel(g, x, s * 0.95))));
      const load = new THREE.Group(); g.add(load);
      if (kind === 'toras') {
        [-2.4, -0.8, 0.8].forEach(x => {
          box(0.16, 0.16, 2.0, mats.dark, x, 1.0, 0, g);
          [-1, 1].forEach(s => box(0.1, 1.4, 0.1, mats.dark, x, 1.75, s * 0.95, g));
        });
        box(0.2, 1.6, 2.1, mats.dark, 1.75, 1.7, 0, g);
      } else if (kind === 'carroceria') {
        box(4.8, 0.14, 2.3, mats.green, -0.5, 1.0, 0, g);
        [-1, 1].forEach(s => box(4.8, 0.3, 0.06, mats.green, -0.5, 1.2, s * 1.13, g));
        box(0.08, 0.9, 2.3, mats.green, 1.86, 1.5, 0, g);
      } else {
        box(4.4, 0.1, 2.2, mats.yellow, -0.6, 1.05, 0, g);
        [-1, 1].forEach(s => box(4.4, 1.1, 0.08, mats.yellow, -0.6, 1.6, s * 1.08, g));
        box(0.08, 1.1, 2.2, mats.yellow, -2.8, 1.6, 0, g); box(0.08, 1.3, 2.2, mats.yellow, 1.6, 1.7, 0, g);
        const heap = add(new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), kind === 'cavaco' ? mats.chips : mats.dust), load);
        heap.scale.set(2.1, 0.001, 1.0); heap.position.set(-0.6, 1.1, 0);
        g.userData.heap = heap;
      }
      g.userData.wheels = wheels; g.userData.load = load;
      return g;
    };
    const driveTruck = (t, x, z) => {
      const dx = x - t.position.x;
      t.position.set(x, 0, z);
      t.userData.wheels.forEach(w => { w.rotation.z -= dx / 0.45; });
    };

    const makeLoader = (withGrapple) => {
      const g = new THREE.Group(); scene.add(g);
      noChao(4.2, 3, -0.2, 0, 0.62, g);
      box(2.6, 0.9, 1.6, mats.yellow, -0.3, 1.1, 0, g);
      box(1.0, 1.1, 1.3, mats.yellow, -0.3, 2.1, 0, g);
      box(0.05, 0.6, 1.1, mats.glass, 0.21, 2.2, 0, g);
      [[0.8, 0.62], [-1.3, 0.62]].forEach(([x, r]) => [-1, 1].forEach(s => wheel(g, x, s * 0.85, r, 0.42)));
      const arm = new THREE.Group(); arm.position.set(0.6, 1.2, 0); g.add(arm);
      [-1, 1].forEach(s => box(1.8, 0.16, 0.14, mats.yellow, 0.9, 0, s * 0.55, arm));
      const tool = new THREE.Group(); tool.position.set(1.85, 0, 0); arm.add(tool);
      if (withGrapple) {
        box(0.12, 0.8, 1.5, mats.dark, 0, -0.1, 0, tool);
        [-0.5, 0, 0.5].forEach(z => box(0.6, 0.08, 0.08, mats.dark, 0.3, -0.45, z, tool));
      } else {
        box(0.08, 0.7, 1.7, mats.dark, 0.35, -0.3, 0, tool); box(0.7, 0.08, 1.7, mats.dark, 0.05, -0.62, 0, tool);
        const fill = add(new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mats.chips), tool);
        fill.scale.set(0.7, 0.6, 1.6); fill.position.set(0.05, -0.58, 0); g.userData.fill = fill;
      }
      g.userData.arm = arm;
      return g;
    };

    const makeForklift = () => {
      const g = new THREE.Group(); scene.add(g);
      noChao(2.8, 2, -0.2, 0, 0.6, g);
      box(1.6, 0.8, 1.1, mats.yellow, -0.3, 0.75, 0, g);
      box(0.9, 0.08, 1.1, mats.dark, -0.4, 2.0, 0, g);
      [-1, 1].forEach(s => box(0.06, 1.2, 0.06, mats.dark, -0.75, 1.4, s * 0.5, g));
      [[0.3, 0.35], [-0.8, 0.35]].forEach(([x, r]) => [-1, 1].forEach(s => wheel(g, x, s * 0.5, r, 0.22)));
      const mast = new THREE.Group(); mast.position.set(0.6, 0, 0); g.add(mast);
      [-1, 1].forEach(s => box(0.08, 2.4, 0.08, mats.dark, 0, 1.2, s * 0.35, mast));
      const carriage = new THREE.Group(); mast.add(carriage);
      [-1, 1].forEach(s => box(1.1, 0.05, 0.12, mats.steel, 0.55, 0.1, s * 0.3, carriage));
      g.userData.carriage = carriage;
      return g;
    };

    const makeBundle = () => {
      const m = add(new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.7, 1.1), [mats.bundleEnd, mats.bundleEnd, mats.bundleSide, mats.bundleSide, mats.bundleSide, mats.bundleSide]));
      [-0.8, 0.8].forEach(x => { const b = box(0.08, 0.72, 1.12, mats.dark, x, 0, 0, m); b.castShadow = false; });
      return m;
    };

    const arcPos = (out, a, b, t, h) => out.set(lerp(a.x, b.x, t), lerp(a.y, b.y, t) + Math.sin(t * Math.PI) * h, lerp(a.z, b.z, t));
    const V = (x, y, z) => new THREE.Vector3(x, y, z);

    /* ---------- 1. Colheita ---------- */
    const harvester = new THREE.Group(); harvester.position.set(-37.2, 0, -2.4); scene.add(harvester);
    [-1, 1].forEach(s => box(3.0, 0.6, 0.5, mats.dark, 0, 0.3, s * 0.8, harvester));
    box(2.4, 0.9, 1.7, mats.yellow, 0, 1.05, 0, harvester);
    box(1.0, 1.0, 1.2, mats.yellow, 0.5, 2.0, 0.1, harvester); box(0.05, 0.6, 1.0, mats.glass, 1.01, 2.1, 0.1, harvester);
    noChao(4.4, 3.4, 0, 0, 0.62, harvester);
    const boom = new THREE.Group(); boom.position.set(0.6, 1.6, -0.3); harvester.add(boom);
    box(2.6, 0.22, 0.22, mats.yellow, 1.3, 0, 0, boom);
    const head = box(0.4, 0.7, 0.5, mats.dark, 2.7, -0.2, 0, boom);

    const TREE_POS = V(-33.6, 0, -2.4);
    const heroTree = new THREE.Group(); heroTree.position.copy(TREE_POS); scene.add(heroTree);
    const heroTrunk = add(new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.24, 9, 14), mats.bark), heroTree); heroTrunk.position.y = 4.5;
    [[7.4, 1.2], [8.6, 0.9]].forEach(([y, s]) => { const c = add(new THREE.Mesh(crownGeo, mats.leafDark), heroTree); c.position.y = y; c.scale.set(s, s * 1.8, s); });

    // toras tracadas da arvore + pilha na beira da estrada
    const forestLogs = [];
    const bucked = [V(-31.9, LOG_R, -2.4), V(-28.7, LOG_R, -2.4), V(-25.5, LOG_R, -2.4)];
    const pile = [V(-27.2, LOG_R, 4.1), V(-27.2, LOG_R, 4.55), V(-27.2, LOG_R * 2.7, 4.32)];
    [...bucked, ...pile].forEach(p => { const l = makeLog(); l.position.copy(p); forestLogs.push({ mesh: l, from: p.clone() }); });
    const LOG_TRUCK_X0 = -27.5;
    const logTruck = makeTruck('toras', mats.cabWhite);
    logTruck.position.set(LOG_TRUCK_X0, 0, ROAD_Z);
    const crane = new THREE.Group(); crane.position.set(1.4, 1.0, 0); logTruck.add(crane);
    cyl(0.14, 0.18, 1.6, mats.yellow, 0, 0.8, 0, crane);
    const craneArm = new THREE.Group(); craneArm.position.y = 1.6; crane.add(craneArm);
    box(3.2, 0.16, 0.16, mats.yellow, -1.6, 0, 0, craneArm);
    const truckSlots = [V(-0.9, 1.3, -0.45), V(-0.9, 1.3, 0), V(-0.9, 1.3, 0.45), V(-0.9, 1.72, -0.22), V(-0.9, 1.72, 0.22), V(-0.9, 2.12, 0)];

    /* ---------- 2/3. Transporte e portao ---------- */
    const gate = new THREE.Group(); gate.position.set(6.5, 0, ROAD_Z); scene.add(gate);
    [-1, 1].forEach(s => box(0.3, 4.2, 0.3, mats.green, 0, 2.1, s * 2.6, gate));
    const gateSign = box(0.2, 0.9, 5.6, mats.green, 0, 4.1, 0, gate);
    const signFace = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.8), new THREE.MeshBasicMaterial({ map: signTex('VANMARTE') }));
    signFace.rotation.y = -Math.PI / 2; signFace.position.set(-0.11, 4.1, 0); gate.add(signFace);
    const signFace2 = signFace.clone(); signFace2.rotation.y = Math.PI / 2; signFace2.position.x = 0.11; gate.add(signFace2);
    gateSign.castShadow = true;

    /* ---------- 4. Patio de toras ---------- */
    const YARD_X = 12;
    const yardSlots = truckSlots.map(s => V(YARD_X + 0.2, s.y - 1.3 + LOG_R + 0.02, -4.6 + s.z * 1.1));
    // pilha existente no patio
    for (let i = 0; i < 7; i++) { const l = makeLog(); l.position.set(YARD_X + 0.2 + (i > 3 ? 0 : 0), LOG_R + (i > 3 ? LOG_R * 1.8 : 0), -6.4 + (i % 4) * 0.46 + (i > 3 ? 0.23 : 0)); }
    const grappleLoader = makeLoader(true); grappleLoader.position.set(YARD_X + 2.5, 0, -2.2); grappleLoader.rotation.y = Math.PI / 2;

    /* ---------- 5. Serraria ---------- */
    const MILL_X0 = 15; const MILL_X1 = 29; const LINE_Z = -5; const LINE_Y = 0.95;
    const shed = new THREE.Group(); scene.add(shed);
    for (let x = MILL_X0; x <= MILL_X1 + 0.01; x += 3.5) [-8.6, -1.6].forEach(z => box(0.22, 5, 0.22, mats.green, x, 2.5, z, shed));
    box(MILL_X1 - MILL_X0 + 0.4, 0.2, 0.2, mats.green, (MILL_X0 + MILL_X1) / 2, 5, -1.6, shed);
    box(MILL_X1 - MILL_X0 + 0.4, 0.2, 0.2, mats.green, (MILL_X0 + MILL_X1) / 2, 5, -8.6, shed);
    box(MILL_X1 - MILL_X0, 3.2, 0.12, mats.wall, (MILL_X0 + MILL_X1) / 2, 1.6, -8.7, shed);
    const roof = new THREE.Mesh(new THREE.PlaneGeometry(MILL_X1 - MILL_X0 + 1, 7.8), mats.roof);
    roof.rotation.x = -Math.PI / 2 + 0.08; roof.position.set((MILL_X0 + MILL_X1) / 2, 5.25, -5.1); scene.add(roof);
    const millSign = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 0.7), new THREE.MeshBasicMaterial({ map: signTex('SERRARIA') }));
    millSign.position.set(MILL_X0 + 1.9, 4.5, -1.48); scene.add(millSign);

    noChao(MILL_X1 - MILL_X0 + 2, 2.2, (MILL_X0 + MILL_X1) / 2, LINE_Z, 0.42);
    noChao(MILL_X1 - MILL_X0 + 2, 2.4, (MILL_X0 + MILL_X1) / 2, -8.2, 0.4);
    // linha de roletes
    for (let x = MILL_X0 + 0.4; x <= MILL_X1 - 0.4; x += 0.45) {
      const r = add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.6, 12), mats.steel)); r.rotation.x = Math.PI / 2; r.position.set(x, LINE_Y - 0.06, LINE_Z);
    }
    [-1, 1].forEach(s => box(MILL_X1 - MILL_X0, 0.08, 0.06, mats.dark, (MILL_X0 + MILL_X1) / 2, LINE_Y - 0.1, LINE_Z + s * 0.34));
    for (let x = MILL_X0 + 0.5; x <= MILL_X1; x += 2) [-1, 1].forEach(s => box(0.07, LINE_Y, 0.07, mats.dark, x, LINE_Y / 2 - 0.05, LINE_Z + s * 0.34));

    const bladeGeo = r => {
      const shape = new THREE.Shape(); const n = 32;
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * Math.PI * 2; const a1 = ((i + 0.6) / n) * Math.PI * 2; const a2 = ((i + 1) / n) * Math.PI * 2;
        if (!i) shape.moveTo(Math.cos(a0) * r * 0.92, Math.sin(a0) * r * 0.92);
        shape.lineTo(Math.cos(a1) * r, Math.sin(a1) * r); shape.lineTo(Math.cos(a2) * r * 0.92, Math.sin(a2) * r * 0.92);
      }
      const g = new THREE.ExtrudeGeometry(shape, { depth: 0.012, bevelEnabled: false }); g.translate(0, 0, -0.006); return g;
    };
    const machine = (x, name, bladeZs, r) => {
      const blades = bladeZs.map(z => { const b = add(new THREE.Mesh(bladeGeo(r), mats.blade)); b.position.set(x, LINE_Y + 0.25, LINE_Z + z); return b; });
      box(1.4, 0.45, 1.4, mats.green, x, LINE_Y + 0.85, LINE_Z);
      [-1, 1].forEach(s => [-1, 1].forEach(t => box(0.12, LINE_Y + 0.65, 0.12, mats.green, x + s * 0.6, (LINE_Y + 0.65) / 2, LINE_Z + t * 0.62)));
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.26), new THREE.MeshBasicMaterial({ map: signTex(name), transparent: true }));
      sign.position.set(x, LINE_Y + 0.85, LINE_Z + 0.71); scene.add(sign);
      return blades;
    };
    const SAW_X = 18.5; const GANG_X = 23.5;
    const MR = 0.25; const MW = 0.13; const NB = 3;
    const sawBlades = machine(SAW_X, 'SERRA DUPLA', [-MW, MW], 0.42);
    const gangBlades = machine(GANG_X, 'MULTISSERRA', Array.from({ length: NB - 1 }, (_, i) => -MW + ((i + 1) * 2 * MW) / NB), 0.36);

    // pecas da tora serrada (secao de circulo)
    const buildPiece = (a, b, len) => {
      const ta = Math.acos(clamp(a / MR, -1, 1)); const tb = Math.acos(clamp(b / MR, -1, 1));
      const ya = MR * Math.sin(ta); const yb = MR * Math.sin(tb); const n = 16; const pts = [];
      if (yb > 1e-4) pts.push([b, -yb]);
      for (let i = 0; i < n; i++) { const t = tb + (ta - tb) * (i / n); pts.push([MR * Math.cos(t), MR * Math.sin(t)]); }
      if (ya > 1e-4) pts.push([a, ya]);
      for (let i = 0; i < n; i++) { const t = -ta + (ta - tb) * (i / n); pts.push([MR * Math.cos(t), MR * Math.sin(t)]); }
      const shape = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
      const geo = new THREE.ExtrudeGeometry(shape, { depth: len, bevelEnabled: false, curveSegments: 1 });
      geo.translate(0, 0, -len / 2); geo.rotateY(Math.PI / 2); // extrusao ao longo de x
      let cz = 0; let cy = 0; pts.forEach(([z, y]) => { cz += z; cy += y; }); cz /= pts.length; cy /= pts.length;
      geo.translate(0, -cy, -cz);
      const m = add(new THREE.Mesh(geo, [mats.sawn, (a <= -MR + 1e-3 || b >= MR - 1e-3) ? mats.bark : mats.sawn]));
      return { mesh: m, cz, cy };
    };
    const millLog = makeLog(); millLog.scale.set(1, MR / LOG_R, MR / LOG_R);
    const slabs = [buildPiece(-MR, -MW, LOG_L), buildPiece(MW, MR, LOG_L)];
    const millBoards = Array.from({ length: NB }, (_, i) => buildPiece(-MW + (i * 2 * MW) / NB, -MW + ((i + 1) * 2 * MW) / NB, LOG_L));

    // esteira de costaneiras ate o picador
    const SLAB_BELT_Z = -7.2; const CHIPPER = V(32.5, 0, -7.2);
    box(CHIPPER.x - SAW_X, 0.08, 0.7, mats.belt, (SAW_X + CHIPPER.x) / 2, 0.42, SLAB_BELT_Z);
    [-1, 1].forEach(s => box(CHIPPER.x - SAW_X, 0.14, 0.05, mats.dark, (SAW_X + CHIPPER.x) / 2, 0.45, SLAB_BELT_Z + s * 0.38));
    box(CHIPPER.x - SAW_X, 0.025, 0.02, mats.accent, (SAW_X + CHIPPER.x) / 2, 0.52, SLAB_BELT_Z + 0.4);

    /* ---------- 6. Cavaco e po de serra ---------- */
    const chipper = new THREE.Group(); chipper.position.copy(CHIPPER); scene.add(chipper);
    noChao(3, 3, 0.9, 0, 0.6, chipper);
    box(1.6, 1.4, 1.6, mats.green, 0.9, 0.7, 0, chipper);
    const hopper = add(new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.6, 0.9, 4, 1, true), mats.green), chipper); hopper.position.set(0.9, 1.85, 0); hopper.rotation.y = Math.PI / 4;
    const chipSign = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.28), new THREE.MeshBasicMaterial({ map: signTex('PICADOR'), transparent: true }));
    chipSign.position.set(0.9, 0.9, 0.81); chipper.add(chipSign);
    const CHIP_PILE = V(36.5, 0, -9.8); const DUST_PILE = V(42.5, 0, -9.8);
    const conveyor = (from, to) => {
      const len = from.distanceTo(to); const mid = from.clone().add(to).multiplyScalar(0.5);
      const g = new THREE.Group(); g.position.copy(mid); g.lookAt(to); scene.add(g);
      box(0.6, 0.08, len, mats.belt, 0, 0, 0, g);
      [-1, 1].forEach(s => box(0.05, 0.16, len, mats.dark, s * 0.32, 0.04, 0, g));
      return g;
    };
    const CHIP_OUT = V(CHIP_PILE.x - 0.4, 3.4, CHIP_PILE.z + 0.4);
    conveyor(V(CHIPPER.x + 1.7, 0.9, CHIPPER.z - 0.5), CHIP_OUT);
    box(0.1, 3.3, 0.1, mats.dark, CHIP_OUT.x - 0.6, 1.65, CHIP_OUT.z + 0.3);
    // duto de po de serra: sai de baixo da serra e vai para a pilha de po
    const DUST_OUT = V(DUST_PILE.x - 0.3, 3.6, DUST_PILE.z + 0.6);
    const ductPts = [V(SAW_X, 0.35, LINE_Z - 0.6), V(SAW_X, 4.4, LINE_Z - 0.6), V(SAW_X + 1, 5.6, -10.6), V(DUST_OUT.x - 1, 5.6, -10.6), DUST_OUT];
    const duct = add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ductPts, false, 'catmullrom', 0.05), 80, 0.16, 10), mats.steel));
    duct.castShadow = false;
    const cyclone = cyl(0.6, 0.15, 1.2, mats.steel, DUST_OUT.x, DUST_OUT.y + 0.3, DUST_OUT.z);
    [-1, 1].forEach(s => box(0.08, DUST_OUT.y, 0.08, mats.dark, DUST_OUT.x + s * 0.5, DUST_OUT.y / 2, DUST_OUT.z));
    const coneGeo = new THREE.ConeGeometry(1, 1, 36, 1, true);
    const chipPile = add(new THREE.Mesh(coneGeo, mats.chips)); chipPile.position.copy(CHIP_PILE);
    const dustPile = add(new THREE.Mesh(coneGeo, mats.dust)); dustPile.position.copy(DUST_PILE);
    const setPile = (m, s) => { m.scale.set(1.4 + s * 1.6, 0.8 + s * 1.9, 1.4 + s * 1.6); m.position.y = m.scale.y / 2; };
    const signPost = (text, x, z) => {
      const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
      box(0.08, 1.6, 0.08, mats.dark, 0, 0.8, 0, g);
      const p = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.45), new THREE.MeshBasicMaterial({ map: signTex(text) })); p.position.set(0, 1.6, 0.05); g.add(p);
    };
    signPost('CAVACO', CHIP_PILE.x + 2.6, CHIP_PILE.z + 2.4);
    signPost('PÓ DE SERRA', DUST_PILE.x + 2.6, DUST_PILE.z + 2.4);

    // particulas: cavaco e po caindo nas pilhas, serragem na serra
    const N = 700;
    const pPos = new Float32Array(N * 3).fill(-999); const pVel = new Float32Array(N * 3); const pLife = new Float32Array(N); const pCol = new Float32Array(N * 3);
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
    const particles = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.07, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false }));
    particles.frustumCulled = false; scene.add(particles);
    let pCursor = 0;
    const emit = (o, n, color, spread, vy) => {
      for (let i = 0; i < n; i++) {
        const k = pCursor; pCursor = (pCursor + 1) % N;
        pPos[k * 3] = o.x + (Math.random() - 0.5) * spread; pPos[k * 3 + 1] = o.y; pPos[k * 3 + 2] = o.z + (Math.random() - 0.5) * spread;
        pVel[k * 3] = (Math.random() - 0.5) * 0.6; pVel[k * 3 + 1] = vy * Math.random(); pVel[k * 3 + 2] = (Math.random() - 0.5) * 0.6;
        pLife[k] = 0.8 + Math.random() * 0.8; pCol[k * 3] = color[0]; pCol[k * 3 + 1] = color[1]; pCol[k * 3 + 2] = color[2];
      }
    };
    const CHIP_C = [0.78, 0.6, 0.4]; const DUST_C = [0.93, 0.84, 0.68];

    /* ---------- 7. Separacao em pacotes ---------- */
    const BUNDLE_X = 32; const BUNDLE_Z = -2.6;
    const bundleSpots = [V(BUNDLE_X, 0.45, BUNDLE_Z), V(BUNDLE_X + 3, 0.45, BUNDLE_Z), V(BUNDLE_X + 6, 0.45, BUNDLE_Z)];
    bundleSpots.forEach(s => [-0.8, 0.8].forEach(dx => box(0.15, 0.1, 1.2, mats.dark, s.x + dx, 0.05, s.z)));
    const bundles = bundleSpots.map(s => { const b = makeBundle(); b.position.copy(s); b.visible = false; return b; });
    const forklift = makeForklift(); forklift.position.set(BUNDLE_X - 2, 0, BUNDLE_Z + 2.4); forklift.rotation.y = Math.PI / 2;

    /* ---------- 8. Expedicao ---------- */
    const flatbed = makeTruck('carroceria', mats.cabWhite);
    const FLAT_X = 36; flatbed.position.set(FLAT_X, 0, ROAD_Z);
    const flatSlots = [V(-1.7, 1.42, 0), V(0.75, 1.42, 0), V(-0.5, 2.12, 0)];
    const chipTruck = makeTruck('cavaco', mats.green); chipTruck.position.set(CHIP_PILE.x - 0.5, 0, -14.6);
    const dustTruck = makeTruck('po', mats.green); dustTruck.position.set(DUST_PILE.x - 0.5, 0, -14.6);
    const shovel = makeLoader(false); shovel.position.set(CHIP_PILE.x + 1.5, 0, -7.6);

    /* ---------- 9. Cliente ---------- */
    const CLIENT_X = 66;
    const client = new THREE.Group(); client.position.set(CLIENT_X, 0, -6); scene.add(client);
    noChao(13, 9.5, 0, 0.6, 0.5, client);
    box(10, 4.2, 6, mats.wall, 0, 2.1, 0, client);
    const cRoof = box(10.6, 0.25, 6.6, mats.dark, 0, 4.3, 0, client); cRoof.castShadow = true;
    box(3.2, 3, 0.1, mats.dark, -2.2, 1.5, 3.02, client);
    box(10, 0.9, 1.6, mats.steel, 0, 0.45, 3.8, client);
    const cSign = new THREE.Mesh(new THREE.PlaneGeometry(4, 0.8), new THREE.MeshBasicMaterial({ map: signTex('CLIENTE', '#e8e6df', '#0c382a') }));
    cSign.position.set(1.8, 3.4, 3.06); client.add(cSign);
    const deliveredBundle = makeBundle(); deliveredBundle.visible = false;

    /* ---------- Luzes ---------- */
    scene.add(new THREE.HemisphereLight(0xdfeaf0, 0x5a5a3a, 0.75));
    const sun = new THREE.DirectionalLight(0xffeccb, 3);
    sun.castShadow = true; sun.shadow.mapSize.set(HQ ? 4096 : 1024, HQ ? 4096 : 1024);
    Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 60 });
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
    scene.add(sun, sun.target);

    /* ---------- Camera ---------- */
    let narrow = false;
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    stage.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse') return;
      const r = stage.getBoundingClientRect();
      pointer.tx = ((e.clientX - r.left) / r.width - 0.5) * 2; pointer.ty = ((e.clientY - r.top) / r.height - 0.5) * 2;
    });
    stage.addEventListener('pointerleave', () => { pointer.tx = pointer.ty = 0; });
    const resize = () => {
      const w = stage.clientWidth; const h = stage.clientHeight; if (!w || !h) return;
      renderer.setSize(w, h, false); camera.aspect = w / h; narrow = camera.aspect < 1.05;
      camera.fov = narrow ? 52 : 38; camera.updateProjectionMatrix();
    };
    resize(); window.addEventListener('resize', resize);

    const ajustarQualidade = criarQualidade(renderer, sun, resize);

    // [progresso, posicao da camera, alvo]; 'truck' e 'flat' seguem os caminhoes
    const SHOTS = [
      [0.00, [-26, 9, 13], [-35, 2.5, -2]],
      [0.05, [-29, 5, 8], [-33.5, 2, -2.4]],
      [0.09, [-24, 6, 10], [-29, 0.8, -1]],
      [0.17, [-21, 6, 10], [-27, 1.2, 1.5]],
      [0.20, 'truck'], [0.27, 'truck'],
      [0.30, [17, 7, 9], [11, 0.8, -2.5]],
      [0.37, [18, 7, 8], [12.5, 0.8, -4]],
      [0.41, [16, 4.5, 3], [19, 1, -5]],
      [0.47, [21, 4.5, 2.5], [22.5, 1, -5]],
      [0.52, [26, 5, 3], [26, 1, -5.5]],
      [0.57, [31, 8, 4], [36, 1.5, -8]],
      [0.63, [37, 8, 4], [40, 1.5, -9]],
      [0.68, [30, 6, 7], [34, 0.6, -2.5]],
      [0.74, [33, 6, 9], [36, 0.8, -1]],
      [0.80, [37, 11, 1], [39.5, 1, -11]],
      [0.87, [37, 6, 9], [37, 1, 0]],
      [0.92, 'flat'], [0.96, 'flat'],
      [1.00, [CLIENT_X - 9, 6, 11], [CLIENT_X - 2, 1.5, -2]]
    ];
    const resolveShot = (shot) => {
      if (shot === 'truck') { const x = logTruck.position.x; return [[x - 7, 5.5, 10], [x + 1, 1.2, ROAD_Z]]; }
      if (shot === 'flat') { const x = flatbed.position.x; return [[x - 7, 5.5, 10], [x + 1, 1.2, ROAD_Z]]; }
      return shot;
    };
    const camPos = new THREE.Vector3(); const camTgt = new THREE.Vector3();
    const placeCamera = p => {
      let i = 1; while (i < SHOTS.length - 1 && p > SHOTS[i][0]) i++;
      const [p0, ...a] = SHOTS[i - 1]; const [p1, ...b] = SHOTS[i];
      const t = smooth(clamp((p - p0) / (p1 - p0 || 1), 0, 1));
      const [aPos, aTgt] = a.length === 1 ? resolveShot(a[0]) : a;
      const [bPos, bTgt] = b.length === 1 ? resolveShot(b[0]) : b;
      camPos.set(lerp(aPos[0], bPos[0], t), lerp(aPos[1], bPos[1], t), lerp(aPos[2], bPos[2], t));
      camTgt.set(lerp(aTgt[0], bTgt[0], t), lerp(aTgt[1], bTgt[1], t), lerp(aTgt[2], bTgt[2], t));
      if (narrow) { const dir = camPos.clone().sub(camTgt); camPos.copy(camTgt).add(dir.multiplyScalar(1.35)); }
      camera.position.set(camPos.x + pointer.x * 0.8, camPos.y - pointer.y * 0.5, camPos.z);
      camera.lookAt(camTgt); ceu.position.copy(camera.position);
      sun.position.set(camTgt.x + 8, 16, camTgt.z + 10); sun.target.position.copy(camTgt);
    };

    /* ---------- Etiquetas ---------- */
    const tmp = new THREE.Vector3();
    const label = (key, on, x, y, z) => {
      const el = labels[key]; if (!el) return;
      el.classList.toggle('is-on', on); if (!on) return;
      tmp.set(x, y, z).project(camera);
      if (tmp.z > 1) { el.classList.remove('is-on'); return; }
      const w = stage.clientWidth; const h = stage.clientHeight;
      el.style.transform = `translate(${((tmp.x * 0.5 + 0.5) * w).toFixed(1)}px, ${((-tmp.y * 0.5 + 0.5) * h - 16).toFixed(1)}px) translate(-50%, -100%)`;
    };

    /* ---------- Quadro a quadro ---------- */
    let shown = reduceMotion ? target : 0;
    let visible = true; let raf = 0; let last = performance.now();
    const v = new THREE.Vector3();

    const frame = now => {
      raf = visible ? requestAnimationFrame(frame) : 0;
      ajustarQualidade(now - last);
      const dt = Math.min((now - last) / 1000, 0.05); last = now;
      shown += (target - shown) * (reduceMotion ? 1 : Math.min(1, dt * 4));
      if (Math.abs(target - shown) < 0.0003) shown = target;
      const P = shown; setStep(P);

      // 1. corte da arvore e tracamento
      const reach = smooth(range(P, 0.0, 0.025));
      boom.rotation.y = lerp(0.5, 0.05, reach);
      const fallT = range(P, 0.025, 0.06);
      heroTree.rotation.z = -Math.pow(fallT, 1.8) * (Math.PI / 2 - 0.05);
      heroTree.visible = P < 0.066;
      head.rotation.z = Math.sin(now / 90) * (P > 0.02 && P < 0.03 ? 0.05 : 0);

      // 2. carregamento com a grua
      const truckX = lerp(LOG_TRUCK_X0, 6 + YARD_X - 1.2, smooth(range(P, 0.185, 0.285)));
      const truckLeave = smooth(range(P, 0.37, 0.42));
      driveTruck(logTruck, truckX + truckLeave * 40, ROAD_Z);
      logTruck.visible = truckLeave < 0.98;
      let craneTarget = null;
      forestLogs.forEach((log, i) => {
        const loadT = smooth(range(P, 0.095 + i * 0.013, 0.108 + i * 0.013));
        const unloadT = smooth(range(P, 0.30 + i * 0.011, 0.312 + i * 0.011));
        log.mesh.visible = P >= 0.066 || i >= 3;
        const slot = truckSlots[i].clone().add(logTruck.position);
        if (unloadT > 0) {
          arcPos(v, slot, yardSlots[i], unloadT, 1.6); log.mesh.position.copy(v);
        } else if (loadT >= 1) {
          log.mesh.position.copy(slot);
        } else {
          arcPos(v, log.from, slot, loadT, 2.2); log.mesh.position.copy(v);
          if (loadT > 0) craneTarget = v.clone();
        }
        log.mesh.visible = log.mesh.visible && !(i === 5 && P > 0.38);
      });
      if (craneTarget) {
        const base = crane.getWorldPosition(new THREE.Vector3());
        crane.rotation.y = Math.atan2(-(craneTarget.z - base.z), craneTarget.x - base.x) + Math.PI;
      }
      grappleLoader.userData.arm.rotation.z = P > 0.3 && P < 0.37 ? 0.25 + Math.sin(P * 300) * 0.15 : 0.1;

      // 5. serraria: a ultima tora do patio entra na linha
      const toLine = smooth(range(P, 0.37, 0.40));
      const headX = lerp(MILL_X0 + 0.2, MILL_X1 + 1.6, smooth(range(P, 0.40, 0.515)));
      const tail = headX - LOG_L;
      const lineStart = V(MILL_X0 + LOG_L / 2 - 1.2, LINE_Y + MR, LINE_Z);
      const sawDone = tail > SAW_X + 0.3;
      const inLine = P >= 0.40;
      millLog.visible = P >= 0.37 && (!inLine || headX < SAW_X + 0.05);
      if (!inLine) { arcPos(v, yardSlots[5], lineStart, toLine, 2.2); millLog.position.copy(v); }
      else millLog.position.set(Math.min(headX, SAW_X + 0.05) - LOG_L / 2, LINE_Y + MR, LINE_Z);
      const cutting = inLine && headX > SAW_X && tail < SAW_X;
      const pastSaw = inLine && headX >= SAW_X;
      const slabFall = smooth(range(tail, SAW_X + 0.2, SAW_X + 1.2));
      const slabRide = range(P, 0.47, 0.56);
      slabs.forEach((s, j) => {
        const side = j ? 1 : -1;
        s.mesh.visible = pastSaw && slabRide < 1;
        const x = slabFall < 1 ? headX - LOG_L / 2 : lerp(SAW_X + LOG_L / 2 + 1.3, CHIPPER.x + 0.8, slabRide);
        s.mesh.position.set(x, lerp(LINE_Y + MR + s.cy, 0.62 + 0.08 * j, slabFall) + Math.sin(slabFall * Math.PI) * 0.3, lerp(LINE_Z + s.cz, SLAB_BELT_Z + side * 0.12, slabFall));
        s.mesh.rotation.x = side * slabFall * (Math.PI / 2);
      });
      const gangCut = headX > GANG_X;
      const boardsOut = smooth(range(P, 0.63, 0.69));
      millBoards.forEach((b, j) => {
        b.mesh.visible = pastSaw && boardsOut < 1;
        const spread = gangCut && tail > GANG_X ? (j - 1) * 0.04 : 0;
        const base = V(headX - LOG_L / 2, LINE_Y + MR + b.cy, LINE_Z + b.cz + spread);
        if (boardsOut > 0) { arcPos(v, base, bundleSpots[0], boardsOut, 2.5); b.mesh.position.copy(v); b.mesh.rotation.x = boardsOut * Math.PI / 2; }
        else { b.mesh.position.copy(base); b.mesh.rotation.x = 0; }
      });
      const spin = now / 1000;
      sawBlades.forEach(b => { b.rotation.z = -spin * (cutting ? 30 : 10); });
      gangBlades.forEach(b => { b.rotation.z = -spin * (gangCut && tail < GANG_X ? 28 : 9); });

      // 6. cavaco e po
      const chipGrow = range(P, 0.52, 0.66); const dustGrow = range(P, 0.43, 0.66);
      const chipLoaded = range(P, 0.75, 0.82); const dustLoaded = range(P, 0.82, 0.87);
      setPile(chipPile, chipGrow * (1 - chipLoaded * 0.35));
      setPile(dustPile, dustGrow * (1 - dustLoaded * 0.35));
      if (!reduceMotion && visible) {
        if (cutting) emit(V(SAW_X - 0.2, LINE_Y + 0.5, LINE_Z), 3, DUST_C, 0.2, 1.4);
        if (P > 0.53 && P < 0.66) emit(CHIP_OUT, 3, CHIP_C, 0.25, -0.5);
        if (P > 0.43 && P < 0.66) emit(DUST_OUT, 2, DUST_C, 0.15, -0.3);
      }
      for (let k = 0; k < N; k++) {
        if (pLife[k] <= 0) continue;
        pLife[k] -= dt; if (pLife[k] <= 0) { pPos[k * 3 + 1] = -999; continue; }
        pVel[k * 3 + 1] -= 7 * dt;
        pPos[k * 3] += pVel[k * 3] * dt; pPos[k * 3 + 1] += pVel[k * 3 + 1] * dt; pPos[k * 3 + 2] += pVel[k * 3 + 2] * dt;
        if (pPos[k * 3 + 1] < 0.05) pLife[k] = 0;
      }
      pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true;

      // 7. pacotes de madeira serrada
      bundles.forEach((b, i) => {
        const grow = smooth(range(P, 0.66 + i * 0.02, 0.69 + i * 0.02));
        b.visible = grow > 0; b.scale.set(1, Math.max(grow, 0.01), 1);
        const loadT = smooth(range(P, 0.74 + i * 0.03, 0.765 + i * 0.03));
        const slot = flatSlots[i].clone().add(flatbed.position);
        if (loadT > 0) { arcPos(v, bundleSpots[i], slot, loadT, 1.0); b.position.copy(v); }
        else b.position.set(bundleSpots[i].x, 0.1 + 0.35 * b.scale.y, bundleSpots[i].z);
      });
      // empilhadeira acompanha o pacote da vez
      const fi = clamp(Math.floor((P - 0.74) / 0.03), 0, 2);
      const fT = smooth(range(P, 0.74 + fi * 0.03, 0.765 + fi * 0.03));
      const fFrom = bundleSpots[fi]; const fTo = flatSlots[fi].clone().add(V(FLAT_X, 0, ROAD_Z));
      forklift.position.set(lerp(fFrom.x, fTo.x, fT) - 1.6, 0, lerp(fFrom.z + 0.05, fTo.z - 2.2, fT));
      forklift.rotation.y = 0;
      forklift.userData.carriage.position.y = P > 0.74 && P < 0.83 ? Math.sin(fT * Math.PI) * 0.8 + 0.2 : 0;
      if (P < 0.74) { forklift.position.set(BUNDLE_X - 3.2, 0, BUNDLE_Z + 0.1); }

      // 8. pa carregadeira enche os caminhoes de cavaco e de po
      const shovelPhase = P < 0.82 ? range(P, 0.75, 0.82) : range(P, 0.82, 0.87);
      const shovelPile = P < 0.82 ? CHIP_PILE : DUST_PILE;
      const shovelTruck = P < 0.82 ? chipTruck : dustTruck;
      const cycle = (shovelPhase * 3) % 1; const toTruck = cycle < 0.5;
      const leg = toTruck ? smooth(cycle * 2) : smooth((cycle - 0.5) * 2);
      const pA = V(shovelPile.x - 3.4, 0, shovelPile.z - 0.6); const pB = V(shovelTruck.position.x - 0.6, 0, shovelTruck.position.z + 2.4);
      if (P > 0.75 && P < 0.87) {
        const from = toTruck ? pA : pB; const to = toTruck ? pB : pA;
        shovel.position.set(lerp(from.x, to.x, leg), 0, lerp(from.z, to.z, leg));
        shovel.rotation.y = Math.atan2(-(pB.z - pA.z), pB.x - pA.x) + (toTruck ? 0 : Math.PI);
        shovel.userData.arm.rotation.z = toTruck ? leg * 0.6 : (1 - leg) * 0.6;
        shovel.userData.fill.visible = toTruck;
        shovel.userData.fill.material = P < 0.82 ? mats.chips : mats.dust;
      } else { shovel.position.set(CHIP_PILE.x - 2.8, 0, CHIP_PILE.z + 2.6); shovel.userData.fill.visible = false; shovel.userData.arm.rotation.z = 0; }
      chipTruck.userData.heap.scale.y = Math.max(chipLoaded * 0.85, 0.001);
      dustTruck.userData.heap.scale.y = Math.max(dustLoaded * 0.85, 0.001);

      // 9. entrega
      const go = smooth(range(P, 0.87, 0.97));
      driveTruck(flatbed, lerp(FLAT_X, CLIENT_X - 3.5, go), ROAD_Z);
      const unload = smooth(range(P, 0.975, 1));
      deliveredBundle.visible = unload > 0;
      if (unload > 0) {
        bundles[2].visible = false;
        arcPos(v, flatSlots[2].clone().add(flatbed.position), V(CLIENT_X - 2.2, 1.25, -2.2), unload, 0.8); deliveredBundle.position.copy(v);
      } else if (P >= 0.74) bundles[2].visible = true;

      // camera e etiquetas
      pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt * 3); pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt * 3);
      placeCamera(P);
      label('harvest', P < 0.085, TREE_POS.x, 5.5, TREE_POS.z);
      label('load', P > 0.09 && P < 0.18, logTruck.position.x, 4, ROAD_Z);
      label('truck', P > 0.19 && P < 0.29, logTruck.position.x + 1, 4, ROAD_Z);
      label('yard', P > 0.29 && P < 0.37, YARD_X, 2.8, -4.6);
      label('saw', P > 0.39 && P < 0.47, SAW_X, LINE_Y + 1.6, LINE_Z);
      label('gang', P > 0.45 && P < 0.53, GANG_X, LINE_Y + 1.6, LINE_Z);
      label('chipper', P > 0.53 && P < 0.6, CHIPPER.x + 0.9, 2.8, CHIPPER.z);
      label('chips', P > 0.56 && P < 0.66, CHIP_PILE.x, chipPile.scale.y + 0.6, CHIP_PILE.z);
      label('dust', P > 0.58 && P < 0.66, DUST_PILE.x, dustPile.scale.y + 0.6, DUST_PILE.z);
      label('bundles', P > 0.66 && P < 0.74, bundleSpots[1].x, 1.6, BUNDLE_Z);
      label('lumber', P > 0.74 && P < 0.8, flatbed.position.x, 3.6, ROAD_Z);
      label('chipTruck', P > 0.76 && P < 0.82, chipTruck.position.x, 3.2, chipTruck.position.z);
      label('dustTruck', P > 0.82 && P < 0.87, dustTruck.position.x, 3.2, dustTruck.position.z);
      label('client', P > 0.93, CLIENT_X, 5.4, -3);

      renderer.render(scene, camera);
    };

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([e]) => {
        visible = e.isIntersecting;
        if (visible && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
      }, { rootMargin: '80px' }).observe(stage);
    }
    raf = requestAnimationFrame(frame);
    stage.classList.add('is-ready');
  }
}

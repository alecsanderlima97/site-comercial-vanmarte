/* Serraria Vanmarte em visao isometrica: setores clicaveis e equipe trabalhando.
   Ilustracao representativa; layout e maquinas simplificados. */

const root = document.querySelector('[data-iso]');

if (root) {
  const stage = root.querySelector('.iso-stage');
  const canvas = root.querySelector('.iso-3d');
  const chips = Array.from(root.querySelectorAll('.iso-chip'));
  const sectorButtons = Array.from(root.querySelectorAll('[data-sector]'));
  const detailTitle = root.querySelector('[data-detail-title]');
  const detailText = root.querySelector('[data-detail-text]');
  const detailKicker = root.querySelector('[data-detail-kicker]');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // c = centro [x, z]; a = canto inicial; b = canto final; h = altura da etiqueta
  const SECTORS = {
    patio: { n: '01', name: 'Pátio de toras', a: [-21.5, -11.5], b: [-8.5, 0], h: 2.6,
      text: 'As toras de eucalipto chegam da floresta e ficam empilhadas no pátio. A carregadeira abastece a linha de corte.' },
    serraria: { n: '02', name: 'Serraria', a: [-6.5, -11.5], b: [8.5, -2.5], h: 4.8,
      text: 'A serra dupla abre a tora e a multisserra divide o miolo em tábuas. A equipe acompanha cada corte.' },
    picador: { n: '03', name: 'Cavaco e pó de serra', a: [10, -11.5], b: [21.5, -2.5], h: 3.6,
      text: 'As costaneiras seguem pela esteira até o picador e viram cavaco. O pó de serra é captado e separado em outra pilha.' },
    estoque: { n: '04', name: 'Separação e estoque', a: [-3, 0], b: [8.5, 9.5], h: 2.4,
      text: 'As peças são conferidas, medidas e organizadas em pacotes de madeira serrada.' },
    expedicao: { n: '05', name: 'Expedição', a: [10, 0], b: [21.5, 10], h: 2.4,
      text: 'Madeira serrada, cavaco ou pó de serra são carregados no caminhão e seguem para o cliente.' },
    escritorio: { n: '06', name: 'Escritório comercial', a: [-21.5, 2], b: [-8.5, 10], h: 3.6,
      text: 'Atendimento, orçamento e programação das entregas. É aqui que o seu pedido começa.' }
  };
  Object.values(SECTORS).forEach(s => { s.c = [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2]; });

  let selected = null;
  let hovered = null;
  let api = null; // preenchido quando a cena 3D carrega

  const select = id => {
    selected = id && SECTORS[id] ? id : null;
    sectorButtons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.sector === selected)));
    const s = selected && SECTORS[selected];
    detailKicker.textContent = s ? `SETOR ${s.n}` : 'VISÃO GERAL';
    detailTitle.textContent = s ? s.name : 'Toda a serraria em um só lugar';
    detailText.textContent = s ? s.text : 'Toque em um setor no mapa ou na lista para ver o que acontece ali.';
    if (api) api.focus(selected);
  };
  sectorButtons.forEach(b => b.addEventListener('click', () => {
    select(selected === b.dataset.sector && b.classList.contains('iso-chip') ? null : b.dataset.sector);
    // no celular a lista fica abaixo do mapa: volta para o mapa ao escolher um setor
    if (!b.classList.contains('iso-chip') && window.matchMedia('(max-width: 860px)').matches) stage.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'end' });
  }));
  root.querySelectorAll('[data-iso-reset]').forEach(b => b.addEventListener('click', () => select(null)));

  const fail = () => {
    stage.classList.add('is-ready', 'is-fallback');
    canvas.hidden = true;
    root.querySelector('.iso-fallback').hidden = false;
  };

  import('./assets/vendor/three-0.160.0.module.min.js').then(THREE => { api = build(THREE); if (!api) fail(); }).catch(fail);

  function build(THREE) {
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch (e) { return null; }
    const HQ = !window.matchMedia('(pointer: coarse)').matches && renderer.capabilities.maxTextureSize >= 4096;
    renderer.setPixelRatio(Math.min(Math.max(window.devicePixelRatio || 1, HQ ? 1.5 : 1), 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.localClippingEnabled = true;

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -200, 400);
    const VIEW_DIR = new THREE.Vector3(1, 0.82, 1).normalize();

    /* ---------- Texturas ---------- */
    const rand = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
    const TS = HQ ? 2 : 1;
    const makeCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w * TS; c.height = h * TS; const g = c.getContext('2d'); g.scale(TS, TS); return [c, g]; };
    const toTex = (c, rx = 1, ry = 1) => {
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = renderer.capabilities.getMaxAnisotropy(); return t;
    };
    const noise = (g, w, h, n, color, a, s = 2) => { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${color},${rand() * a})`; g.fillRect(rand() * w, rand() * h, s, s); } };
    const flatTex = (base, dots, rx, ry) => { const [c, g] = makeCanvas(256, 256); g.fillStyle = base; g.fillRect(0, 0, 256, 256); dots.forEach(([n, col, a]) => noise(g, 256, 256, n, col, a)); return toTex(c, rx, ry); };
    const grassTex = flatTex('#5d7a45', [[5000, '35,55,25', 0.35], [3000, '150,170,90', 0.3]], 10, 7);
    const yardTex = flatTex('#b5a487', [[5000, '80,62,45', 0.25], [2500, '235,225,205', 0.25]], 4, 4);
    const concreteTex = flatTex('#c9c6bd', [[4000, '90,90,85', 0.18], [2000, '255,255,255', 0.2]], 3, 3);
    const chipTex = flatTex('#c49a68', [[5000, '110,72,40', 0.5], [3000, '240,210,165', 0.5]], 2, 2);
    const dustTex = flatTex('#e2cba3', [[4000, '170,130,90', 0.3], [3000, '250,238,215', 0.35]], 2, 2);
    const sawnTex = (() => {
      const [c, g] = makeCanvas(256, 64); g.fillStyle = '#e0bd93'; g.fillRect(0, 0, 256, 64);
      for (let i = 0; i < 22; i++) { g.strokeStyle = `rgba(165,110,70,${0.2 + rand() * 0.25})`; g.lineWidth = 0.8; g.beginPath(); const y = rand() * 64; g.moveTo(0, y); g.bezierCurveTo(80, y + 3, 170, y - 3, 256, y + 1); g.stroke(); }
      return toTex(c);
    })();
    const endTex = (() => {
      const [c, g] = makeCanvas(128, 128); g.fillStyle = '#4a3526'; g.fillRect(0, 0, 128, 128);
      g.fillStyle = '#dcb27f'; g.beginPath(); g.arc(64, 64, 58, 0, Math.PI * 2); g.fill();
      for (let r = 4; r < 56; r += 5) { g.strokeStyle = 'rgba(160,100,58,.45)'; g.beginPath(); g.arc(64, 64, r, 0, Math.PI * 2); g.stroke(); }
      const t = toTex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
    })();
    const barkTex = (() => {
      const [c, g] = makeCanvas(256, 128); g.fillStyle = '#6e5b48'; g.fillRect(0, 0, 256, 128);
      for (let i = 0; i < 500; i++) { g.fillStyle = rand() > 0.5 ? 'rgba(45,32,22,.3)' : 'rgba(170,150,120,.2)'; g.fillRect(rand() * 256, rand() * 128, 15 + rand() * 60, 1 + rand() * 2); }
      return toTex(c, 1, 1);
    })();
    const bundleEndTex = (() => {
      const [c, g] = makeCanvas(128, 128); g.fillStyle = '#5a3d24'; g.fillRect(0, 0, 128, 128);
      for (let y = 0; y < 6; y++) for (let x = 0; x < 4; x++) { g.fillStyle = `hsl(${30 + rand() * 6},50%,${66 + rand() * 8}%)`; g.fillRect(x * 32 + 1, y * 21 + 1, 30, 19); }
      return toTex(c);
    })();
    const signTex = (text, bg = '#0c382a', fg = '#f2c27f') => {
      const [c, g] = makeCanvas(512, 128); g.fillStyle = bg; g.fillRect(0, 0, 512, 128);
      g.font = '700 60px Arial, Helvetica, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = fg; g.fillText(text, 256, 68);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    };

    const std = o => new THREE.MeshStandardMaterial(o);
    const M = {
      grass: std({ map: grassTex, roughness: 1 }), yard: std({ map: yardTex, roughness: 1 }), concrete: std({ map: concreteTex, roughness: 0.95 }),
      soil: std({ color: 0x5b4330, roughness: 1 }), soilDark: std({ color: 0x3d2d21, roughness: 1 }),
      road: std({ color: 0x3d3c39, roughness: 0.95 }), stripe: std({ color: 0xe8dfc4, roughness: 0.8 }),
      wall: std({ color: 0xe4dfd3, roughness: 0.9 }), wallEdge: std({ color: 0xcfc8b8, roughness: 0.9 }),
      green: std({ color: 0x1f5a40, roughness: 0.55, metalness: 0.2 }), greenDark: std({ color: 0x15402e, roughness: 0.6 }),
      yellow: std({ color: 0xd19a2c, roughness: 0.5, metalness: 0.15 }), dark: std({ color: 0x2c3431, roughness: 0.6, metalness: 0.4 }),
      steel: std({ color: 0xa3aba8, roughness: 0.35, metalness: 0.6 }), tire: std({ color: 0x1c1c1c, roughness: 0.9 }),
      white: std({ color: 0xeeece5, roughness: 0.5 }), glass: std({ color: 0x23343a, roughness: 0.15, metalness: 0.5 }),
      accent: std({ color: 0xc67b38, emissive: 0xc67b38, emissiveIntensity: 0.5 }),
      sawn: std({ map: sawnTex, roughness: 0.8 }), end: std({ map: endTex, roughness: 0.85 }), bark: std({ map: barkTex, roughness: 0.95 }),
      bundleEnd: std({ map: bundleEndTex, roughness: 0.85 }), chips: std({ map: chipTex, roughness: 1 }), dust: std({ map: dustTex, roughness: 1 }),
      leaf: std({ color: 0x4f7c43, roughness: 0.9, flatShading: true }), leaf2: std({ color: 0x3e6a38, roughness: 0.9, flatShading: true }),
      trunk: std({ color: 0xb6a48c, roughness: 0.9 }), wood: std({ color: 0x9a6b43, roughness: 0.8 }),
      screen: std({ color: 0x0f2a22, emissive: 0x4fb38a, emissiveIntensity: 0.55 }),
      skin: std({ color: 0xd4a27a, roughness: 0.8 }), skin2: std({ color: 0x9c6b48, roughness: 0.8 }),
      helmet: std({ color: 0xf0c23a, roughness: 0.4 }), helmetW: std({ color: 0xf2f0ea, roughness: 0.4 }),
      vest: std({ color: 0xe8762c, roughness: 0.6 }), jeans: std({ color: 0x2f4157, roughness: 0.85 }),
      shirtG: std({ color: 0x1f5a40, roughness: 0.8 }), shirtW: std({ color: 0xeeeeea, roughness: 0.8 }), shirtB: std({ color: 0x3b5f86, roughness: 0.8 }),
      hair: std({ color: 0x2b1d14, roughness: 0.9 })
    };

    const add = (m, parent = scene, shadow = true) => { m.castShadow = shadow; m.receiveShadow = true; parent.add(m); return m; };
    const box = (w, h, d, mat, x, y, z, parent = scene) => { const m = add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat), parent); m.position.set(x, y, z); return m; };
    const cyl = (rt, rb, h, mat, x, y, z, parent = scene, seg = 16) => { const m = add(new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat), parent); m.position.set(x, y, z); return m; };
    const tile = (x0, z0, x1, z1, mat, y = 0.01) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), mat); m.rotation.x = -Math.PI / 2;
      m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); m.receiveShadow = true; scene.add(m); return m;
    };
    const lerp = (a, b, t) => a + (b - a) * t;
    const smooth = t => t * t * (3 - 2 * t);
    const pingPong = (t, period) => { const u = (t / period) % 1; return u < 0.5 ? u * 2 : 2 - u * 2; };

    /* ---------- Tabuleiro (diorama) ---------- */
    const BW = 46; const BD = 32;
    box(BW, 1.4, BD, M.soil, 0, -0.7, 0);
    box(BW + 0.01, 0.35, BD + 0.01, M.soilDark, 0, -1.25, 0);
    tile(-BW / 2, -BD / 2, BW / 2, BD / 2, M.grass, 0.001);
    tile(-23, 11.2, 23, 13.8, M.road, 0.012);
    for (let x = -22; x < 23; x += 2.4) box(1.2, 0.02, 0.14, M.stripe, x + 0.6, 0.03, 12.5);

    /* ---------- Setores: piso, contorno e area de clique ---------- */
    const floorMat = { patio: M.yard, serraria: M.concrete, picador: M.yard, estoque: M.concrete, expedicao: M.yard, escritorio: M.concrete };
    const hitMeshes = [];
    const outlines = {};
    Object.entries(SECTORS).forEach(([id, s]) => {
      const f = tile(s.a[0], s.a[1], s.b[0], s.b[1], floorMat[id].clone(), 0.02);
      f.userData.sector = id; hitMeshes.push(f); s.floor = f;
      const g = new THREE.Group(); scene.add(g); g.visible = false;
      const w = s.b[0] - s.a[0]; const d = s.b[1] - s.a[1]; const T = 0.16;
      const om = new THREE.MeshBasicMaterial({ color: 0xf2c27f });
      [[w, T, s.c[0], s.a[1]], [w, T, s.c[0], s.b[1]]].forEach(([ww, dd, x, z]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(ww + T, 0.06, dd), om); m.position.set(x, 0.05, z); g.add(m); });
      [[s.a[0]], [s.b[0]]].forEach(([x]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(T, 0.06, d), om); m.position.set(x, 0.05, s.c[1]); g.add(m); });
      outlines[id] = g;
    });

    /* ---------- Construcoes em corte (paredes do fundo inteiras, frente baixa) ---------- */
    const building = (x0, z0, x1, z1, h, sign) => {
      const t = 0.25; const w = x1 - x0; const d = z1 - z0; const cx = (x0 + x1) / 2; const cz = (z0 + z1) / 2;
      box(w, h, t, M.wall, cx, h / 2, z0 + t / 2);
      box(t, h, d, M.wall, x0 + t / 2, h / 2, cz);
      box(w, 0.4, t, M.wallEdge, cx, 0.2, z1 - t / 2);
      box(t, 0.4, d, M.wallEdge, x1 - t / 2, 0.2, cz);
      [[x1, z1], [x1, z0], [x0, z1]].forEach(([x, z]) => box(0.3, h, 0.3, M.green, x - Math.sign(x - cx) * 0.15, h / 2, z - Math.sign(z - cz) * 0.15));
      box(w, 0.25, 0.3, M.green, cx, h, z0 + 0.15); box(0.3, 0.25, d, M.green, x0 + 0.15, h, cz);
      if (sign) { const p = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(w * 0.45, 6), 1.1), new THREE.MeshBasicMaterial({ map: signTex(sign) })); p.position.set(cx, h - 0.9, z0 + t + 0.02); scene.add(p); }
    };

    /* ---------- Bonequinhos ---------- */
    const workers = [];
    const makeWorker = ({ shirt = M.vest, skin = M.skin, hat = M.helmet, pants = M.jeans } = {}) => {
      const g = new THREE.Group(); scene.add(g);
      const hip = new THREE.Group(); hip.position.y = 0.46; g.add(hip);
      const leg = s => { const p = new THREE.Group(); p.position.set(s * 0.085, 0, 0); hip.add(p); box(0.13, 0.46, 0.15, pants, 0, -0.23, 0, p); box(0.14, 0.08, 0.22, M.dark, 0, -0.44, 0.03, p); return p; };
      const legL = leg(-1); const legR = leg(1);
      const body = new THREE.Group(); body.position.y = 0.46; g.add(body);
      box(0.36, 0.44, 0.22, shirt, 0, 0.22, 0, body);
      const arm = s => { const p = new THREE.Group(); p.position.set(s * 0.235, 0.4, 0); body.add(p); box(0.1, 0.4, 0.12, shirt, 0, -0.18, 0, p); box(0.09, 0.08, 0.1, skin, 0, -0.41, 0, p); return p; };
      const armL = arm(-1); const armR = arm(1);
      const head = add(new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), skin), body); head.position.y = 0.6;
      if (hat) {
        const h = add(new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), hat), body); h.position.y = 0.64;
        const brim = cyl(0.17, 0.17, 0.02, hat, 0, 0.645, 0.03, body); brim.scale.z = 1.1;
      } else { const hr = add(new THREE.Mesh(new THREE.SphereGeometry(0.138, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2.2), M.hair), body); hr.position.y = 0.62; }
      const w = { g, hip, body, legL, legR, armL, armR, mode: 'idle', seed: rand() * 10 };
      workers.push(w); return w;
    };
    // caminhada em ida e volta por uma lista de pontos
    const walkPath = (w, pts, speed = 1.1, pause = 1.2) => {
      const segs = []; let total = 0;
      const loop = [...pts, ...pts.slice(1, -1).reverse()];
      for (let i = 0; i < loop.length; i++) { const a = loop[i]; const b = loop[(i + 1) % loop.length]; const len = Math.hypot(b[0] - a[0], b[1] - a[1]); segs.push({ a, b, len, start: total }); total += len / speed + pause; }
      w.path = { segs, total, speed, pause };
    };

    /* ---------- 01 Patio de toras ---------- */
    const logGeo = new THREE.CylinderGeometry(0.28, 0.28, 3.2, 14); logGeo.rotateZ(Math.PI / 2);
    const logMats = [M.bark, M.end, M.end];
    const logPile = (x, z, rows, perRow) => {
      for (let r = 0; r < rows; r++) for (let i = 0; i < perRow - r; i++) {
        const m = add(new THREE.Mesh(logGeo, logMats)); m.position.set(x, 0.3 + r * 0.49, z + (i - (perRow - r - 1) / 2) * 0.58);
      }
    };
    logPile(-18.2, -8.6, 3, 6); logPile(-18.2, -3.4, 3, 5); logPile(-13.4, -9.4, 2, 4);
    // carregadeira com garra
    const loader = new THREE.Group(); scene.add(loader);
    box(2.2, 0.8, 1.4, M.yellow, -0.2, 1.0, 0, loader); box(0.9, 1.0, 1.1, M.yellow, -0.5, 1.9, 0, loader); box(0.05, 0.55, 0.9, M.glass, -0.04, 2.0, 0, loader);
    [[0.6, 0.55], [-1.0, 0.55]].forEach(([x, r]) => [-1, 1].forEach(s => { const t = cyl(r, r, 0.35, M.tire, x, r, s * 0.75, loader); t.rotation.x = Math.PI / 2; }));
    const lArm = new THREE.Group(); lArm.position.set(0.7, 1.1, 0); loader.add(lArm);
    [-1, 1].forEach(s => box(1.5, 0.14, 0.12, M.yellow, 0.75, 0, s * 0.45, lArm));
    box(0.12, 0.6, 1.2, M.dark, 1.5, -0.2, 0, lArm);
    const loaderLog = add(new THREE.Mesh(logGeo, logMats), lArm); loaderLog.rotation.y = Math.PI / 2; loaderLog.position.set(1.75, -0.35, 0);

    /* ---------- 02 Serraria ---------- */
    building(-6.5, -11.5, 8.5, -2.5, 4.2, 'SERRARIA');
    const LINE_Z = -7; const LINE_Y = 0.85;
    box(0.3, 1.7, 1.5, M.dark, -6.37, 0.85, LINE_Z); // abertura de entrada das toras
    for (let x = -6.2; x <= 8.2; x += 0.5) { const r = cyl(0.07, 0.07, 0.8, M.steel, x, LINE_Y - 0.07, LINE_Z, scene, 10); r.rotation.x = Math.PI / 2; }
    [-1, 1].forEach(s => box(14.4, 0.1, 0.08, M.dark, 1, LINE_Y - 0.12, LINE_Z + s * 0.44));
    for (let x = -6; x <= 8; x += 2) [-1, 1].forEach(s => box(0.08, LINE_Y - 0.1, 0.08, M.dark, x, (LINE_Y - 0.1) / 2, LINE_Z + s * 0.44));
    const blades = [];
    const sawMachine = (x, n) => {
      box(1.3, 0.5, 1.5, M.green, x, LINE_Y + 1.05, LINE_Z);
      [-1, 1].forEach(s => [-1, 1].forEach(t => box(0.12, LINE_Y + 0.85, 0.12, M.green, x + s * 0.55, (LINE_Y + 0.85) / 2, LINE_Z + t * 0.68)));
      for (let i = 0; i < n; i++) { const b = cyl(0.46, 0.46, 0.02, M.steel, x, LINE_Y + 0.42, LINE_Z - 0.18 + (n > 1 ? (i / (n - 1)) * 0.36 : 0.18), scene, 24); b.rotation.x = Math.PI / 2; blades.push(b); }
    };
    sawMachine(-1.5, 2); sawMachine(3, 3);
    // toras e tabuas correndo na linha
    const LINE_ITEMS = 4; const LINE_PERIOD = 9;
    const lineItems = Array.from({ length: LINE_ITEMS }, () => {
      const log = add(new THREE.Mesh(logGeo, logMats));
      const boards = new THREE.Group(); scene.add(boards);
      for (let i = 0; i < 3; i++) box(3.0, 0.1, 0.36, M.sawn, 0, 0.06 + i * 0.12, 0, boards);
      return { log, boards };
    });
    // esteira de costaneiras ate o picador (sai pela lateral da serraria)
    const SLAB_Z = -9.8;
    box(17.5, 0.08, 0.6, M.dark, 3.2 + 8.75 - 2.5, 0.48, SLAB_Z);
    [-1, 1].forEach(s => box(17.5, 0.14, 0.05, M.green, 3.2 + 8.75 - 2.5, 0.52, SLAB_Z + s * 0.32));
    const slabGeo = new THREE.CylinderGeometry(0.26, 0.26, 2.4, 12, 1, false, 0, Math.PI); slabGeo.rotateZ(Math.PI / 2);
    const slabs = Array.from({ length: 4 }, () => add(new THREE.Mesh(slabGeo, M.bark)));

    /* ---------- 03 Picador, cavaco e po ---------- */
    const CHIPPER = [13.2, SLAB_Z];
    box(1.8, 1.5, 1.6, M.green, CHIPPER[0] + 0.9, 0.75, CHIPPER[1]);
    const hopper = add(new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.55, 0.9, 4, 1, true), M.green)); hopper.position.set(CHIPPER[0] + 0.9, 1.95, CHIPPER[1]); hopper.rotation.y = Math.PI / 4;
    const CHIP_PILE = [17.6, -8.6]; const DUST_PILE = [19.6, -4.6];
    const conveyorFrom = new THREE.Vector3(CHIPPER[0] + 1.8, 1.0, CHIPPER[1]); const conveyorTo = new THREE.Vector3(CHIP_PILE[0] - 0.4, 3.4, CHIP_PILE[1] - 0.3);
    { const len = conveyorFrom.distanceTo(conveyorTo); const g = new THREE.Group(); g.position.copy(conveyorFrom).add(conveyorTo).multiplyScalar(0.5); g.lookAt(conveyorTo); scene.add(g);
      box(0.55, 0.08, len, M.dark, 0, 0, 0, g); [-1, 1].forEach(s => box(0.05, 0.16, len, M.green, s * 0.3, 0.05, 0, g)); }
    box(0.1, 3.3, 0.1, M.dark, conveyorTo.x - 0.4, 1.65, conveyorTo.z);
    const cone = new THREE.ConeGeometry(1, 1, 32, 1, true);
    const chipPile = add(new THREE.Mesh(cone, M.chips)); chipPile.scale.set(2.3, 2.2, 2.3); chipPile.position.set(CHIP_PILE[0], 1.1, CHIP_PILE[1]);
    const dustPile = add(new THREE.Mesh(cone, M.dust)); dustPile.scale.set(1.7, 1.6, 1.7); dustPile.position.set(DUST_PILE[0], 0.8, DUST_PILE[1]);
    const cyclone = cyl(0.55, 0.12, 1.1, M.steel, DUST_PILE[0], 3.7, DUST_PILE[1]); cyl(0.55, 0.55, 0.7, M.steel, DUST_PILE[0], 4.6, DUST_PILE[1]);
    [-1, 1].forEach(s => box(0.08, 4.2, 0.08, M.dark, DUST_PILE[0] + s * 0.5, 2.1, DUST_PILE[1] - 0.5));
    const ductCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(-1.5, 2.2, -7.6), new THREE.Vector3(-1.5, 4.9, -8.6), new THREE.Vector3(8, 5.2, -8.6), new THREE.Vector3(DUST_PILE[0] - 1.2, 5.2, DUST_PILE[1]), new THREE.Vector3(DUST_PILE[0] - 0.4, 4.6, DUST_PILE[1])]);
    add(new THREE.Mesh(new THREE.TubeGeometry(ductCurve, 60, 0.14, 8), M.steel), scene, false);
    // particulas de cavaco (na esteira) e de po (saindo do ciclone)
    const chipGeo = new THREE.BoxGeometry(0.09, 0.05, 0.12);
    const CHIPS = 46; const chipInst = new THREE.InstancedMesh(chipGeo, M.chips, CHIPS); scene.add(chipInst);
    const DUSTN = 60; const dustPos = new Float32Array(DUSTN * 3); const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dustPts = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xead6b0, size: 0.09, transparent: true, opacity: 0.9 })); dustPts.frustumCulled = false; scene.add(dustPts);

    /* ---------- 04 Separacao e estoque ---------- */
    const bundleGeo = new THREE.BoxGeometry(2.4, 0.7, 1.1);
    const bundleMats = [M.bundleEnd, M.bundleEnd, M.sawn, M.sawn, M.sawn, M.sawn];
    const makeBundle = (parent = scene, mats = bundleMats) => {
      const b = add(new THREE.Mesh(bundleGeo, mats), parent);
      [-0.8, 0.8].forEach(x => { const s = box(0.06, 0.72, 1.12, M.dark, x, 0, 0, b); s.castShadow = false; }); return b;
    };
    [[-0.6, 2.2], [-0.6, 4.6], [2.6, 2.2], [2.6, 4.6], [-0.6, 7.0]].forEach(([x, z], i) => {
      const levels = i === 4 ? 1 : 2 + (i % 2);
      for (let l = 0; l < levels; l++) { const b = makeBundle(); b.position.set(x, 0.42 + l * 0.78, z); [-0.8, 0.8].forEach(dx => box(0.14, 0.08, 1.2, M.wood, x + dx, 0.04 + l * 0.78, z)); }
    });
    // mesa de classificacao
    box(3.2, 0.1, 1.2, M.wood, 5.6, 0.9, 6.8); [-1, 1].forEach(s => [-1, 1].forEach(t => box(0.08, 0.9, 0.08, M.dark, 5.6 + s * 1.5, 0.45, 6.8 + t * 0.5)));
    for (let i = 0; i < 3; i++) box(2.9, 0.06, 0.3, M.sawn, 5.6, 0.98, 6.45 + i * 0.35);

    /* ---------- 05 Expedicao ---------- */
    box(5.5, 0.9, 3.0, M.concrete, 15.6, 0.45, 6.6);
    box(5.5, 0.06, 0.12, M.accent, 15.6, 0.92, 8.08);
    for (let i = 0; i < 2; i++) { const b = makeBundle(); b.position.set(14.2 + i * 2.7, 1.28, 6.2); }
    // caminhao com recorte nas bordas do tabuleiro
    const clipPlanes = [new THREE.Plane(new THREE.Vector3(-1, 0, 0), BW / 2), new THREE.Plane(new THREE.Vector3(1, 0, 0), BW / 2)];
    const clip = m => { const c = m.clone(); c.clippingPlanes = clipPlanes; c.clipShadows = true; return c; };
    const TM = { body: clip(M.green), dark: clip(M.dark), cab: clip(M.white), glass: clip(M.glass), tire: clip(M.tire), steel: clip(M.steel), accent: clip(M.accent), bundle: bundleMats.map(clip) };
    const truck = new THREE.Group(); scene.add(truck);
    box(6.4, 0.28, 1.3, TM.dark, 0, 0.78, 0, truck);
    box(1.4, 1.5, 2.1, TM.cab, -2.65, 1.72, 0, truck); box(0.05, 0.6, 1.8, TM.glass, -3.36, 2.05, 0, truck); box(1.1, 0.05, 2.12, TM.accent, -2.55, 1.0, 0, truck);
    box(4.8, 0.14, 2.3, TM.body, 0.5, 1.0, 0, truck); [-1, 1].forEach(s => box(4.8, 0.3, 0.06, TM.body, 0.5, 1.2, s * 1.13, truck)); box(0.08, 0.9, 2.3, TM.body, -1.86, 1.5, 0, truck);
    const truckWheels = [];
    [[-2.4], [1.0], [2.0]].forEach(([x]) => [-1, 1].forEach(s => { const w = add(new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.34, 18), TM.tire), truck); w.rotation.x = Math.PI / 2; w.position.set(x, 0.45, s * 0.95); truckWheels.push(w); }));
    const truckLoad = [[-0.7, 1.42], [1.8, 1.42], [0.55, 2.13]].map(([x, y]) => { const b = makeBundle(truck, TM.bundle); b.position.set(x, y, 0); b.children.forEach(c => { c.material = TM.dark; }); return b; });
    const TRUCK_Z = 12.5; const TRUCK_STOP = 15.6;
    // empilhadeira
    const fork = new THREE.Group(); scene.add(fork);
    box(1.5, 0.75, 1.0, M.yellow, -0.3, 0.7, 0, fork); box(0.85, 0.07, 1.0, M.dark, -0.4, 1.9, 0, fork);
    [-1, 1].forEach(s => box(0.06, 1.15, 0.06, M.dark, -0.75, 1.3, s * 0.45, fork));
    [[0.25, 0.32], [-0.8, 0.32]].forEach(([x, r]) => [-1, 1].forEach(s => { const t = cyl(r, r, 0.2, M.tire, x, r, s * 0.48, fork); t.rotation.x = Math.PI / 2; }));
    [-1, 1].forEach(s => box(0.08, 2.2, 0.08, M.dark, 0.55, 1.1, s * 0.32, fork));
    const forkCarriage = new THREE.Group(); fork.add(forkCarriage);
    [-1, 1].forEach(s => box(1.0, 0.05, 0.12, M.steel, 1.05, 0.1, s * 0.28, forkCarriage));
    const forkBundle = makeBundle(forkCarriage); forkBundle.position.set(1.05, 0.5, 0); forkBundle.rotation.y = Math.PI / 2; forkBundle.scale.set(0.8, 0.8, 0.8);
    const forkDriver = makeWorker({ shirt: M.vest }); fork.add(forkDriver.g); forkDriver.g.position.set(-0.45, 0.6, 0); forkDriver.g.rotation.y = Math.PI / 2; forkDriver.mode = 'sit';

    /* ---------- 06 Escritorio comercial ---------- */
    building(-21.5, 2, -8.5, 10, 3.2, 'COMERCIAL');
    const desk = (x, z) => {
      box(1.6, 0.08, 0.8, M.wood, x, 0.78, z); [-1, 1].forEach(s => box(0.06, 0.78, 0.7, M.dark, x + s * 0.74, 0.39, z));
      box(0.7, 0.45, 0.04, M.dark, x, 1.08, z - 0.25); const sc = box(0.64, 0.38, 0.01, M.screen, x, 1.08, z - 0.225); sc.castShadow = false;
      box(0.5, 0.45, 0.5, M.dark, x, 0.225, z + 0.75);
    };
    desk(-18.6, 4.4); desk(-15.4, 4.4); desk(-12.2, 4.4);
    box(3.4, 1.0, 0.7, M.green, -12.6, 0.5, 8.6); box(3.4, 0.06, 0.8, M.wood, -12.6, 1.03, 8.6);
    box(1.6, 1.8, 0.6, M.wood, -20.6, 0.9, 8.4);

    /* ---------- Arvores na borda ---------- */
    const treeSpots = [];
    for (let x = -21.5; x <= 21.5; x += 2.6) { treeSpots.push([x + rand() * 0.6, -14.4 - rand() * 0.8]); }
    for (let z = -11; z <= 9; z += 2.8) treeSpots.push([-22.3 + rand() * 0.3, z]);
    treeSpots.push([21.8, 1], [21.6, -1.2], [9.2, 0.6], [-7.6, 1.2], [-7.4, 10.4], [9.2, 10.4], [-2.2, 10.6]);
    const crownGeo = new THREE.IcosahedronGeometry(1, 0);
    treeSpots.forEach(([x, z]) => {
      const h = 1.6 + rand() * 1.2; cyl(0.12, 0.16, h, M.trunk, x, h / 2, z, scene, 8);
      const c = add(new THREE.Mesh(crownGeo, rand() > 0.5 ? M.leaf : M.leaf2)); c.position.set(x, h + 0.7, z); c.scale.set(0.9 + rand() * 0.3, 1.3 + rand() * 0.4, 0.9 + rand() * 0.3); c.rotation.y = rand() * 3;
    });

    /* ---------- Equipe ---------- */
    const place = (w, x, z, ry, mode) => { w.g.position.set(x, 0, z); w.g.rotation.y = ry; w.mode = mode; return w; };
    place(makeWorker(), -1.5, -5.7, Math.PI, 'work');                       // operador da serra dupla
    place(makeWorker(), 3, -5.7, Math.PI, 'work');                           // operador da multisserra
    place(makeWorker({ shirt: M.shirtG }), 7.4, -5.8, Math.PI, 'stack');     // recebe as tabuas
    walkPath(makeWorker({ shirt: M.shirtW, hat: M.helmetW }), [[-5, -4], [6.8, -4]], 0.9, 2);
    walkPath(makeWorker(), [[-15.6, -6], [-15.6, -1.5], [-11, -1.5]], 1, 1.5);   // patio
    place(makeWorker(), CHIPPER[0] + 0.9, CHIPPER[1] + 1.5, Math.PI, 'work');    // picador
    walkPath(makeWorker({ shirt: M.shirtG }), [[12, -4], [18, -3.2]], 0.8, 2.5);
    place(makeWorker({ shirt: M.shirtG }), 5.6, 7.7, Math.PI, 'work');           // classificacao
    walkPath(makeWorker(), [[1, 1.2], [1, 8.4], [4.4, 8.4]], 1, 1.4);
    place(makeWorker({ shirt: M.shirtW, hat: M.helmetW }), 12.4, 9.6, Math.PI * 0.75, 'check'); // conferente
    place(makeWorker({ shirt: M.shirtB, hat: null }), -18.6, 5.15, Math.PI, 'type');
    place(makeWorker({ shirt: M.shirtW, hat: null, skin: M.skin2 }), -15.4, 5.15, Math.PI, 'type');
    place(makeWorker({ shirt: M.shirtG, hat: null }), -12.6, 7.9, 0, 'talk');   // atendimento no balcao
    place(makeWorker({ shirt: M.shirtB, hat: null, skin: M.skin2 }), -12.4, 9.5, Math.PI, 'talk');   // cliente
    walkPath(makeWorker({ shirt: M.shirtW, hat: null }), [[-20, 6.6], [-10.5, 6.6]], 0.8, 2.2);

    /* ---------- Luz ---------- */
    scene.add(new THREE.HemisphereLight(0xf2f4ee, 0x5a5040, 1.35));
    const sun = new THREE.DirectionalLight(0xfff0d8, 2.4);
    sun.position.set(-14, 30, 18); sun.castShadow = true;
    sun.shadow.mapSize.set(HQ ? 4096 : 2048, HQ ? 4096 : 2048);
    Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 1, far: 90 });
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
    scene.add(sun);

    /* ---------- Camera, zoom e arrasto ---------- */
    const target = new THREE.Vector3(); const goal = new THREE.Vector3();
    let zoom = 1; let zoomGoal = 1; let narrow = false;
    const BASE_ZOOM = () => (narrow ? 1.3 : 1);
    const resize = () => {
      const w = stage.clientWidth; const h = stage.clientHeight; if (!w || !h) return;
      renderer.setSize(w, h, false); narrow = w / h < 1;
    };
    resize(); zoom = zoomGoal = BASE_ZOOM();
    window.addEventListener('resize', () => { const was = narrow; resize(); if (was !== narrow && !selected) zoomGoal = BASE_ZOOM(); });
    const updateCamera = () => {
      const w = stage.clientWidth; const h = stage.clientHeight; const aspect = w / h;
      const halfH = Math.max(27 / aspect, 14) / zoom * 0.84;
      camera.left = -halfH * aspect; camera.right = halfH * aspect; camera.top = halfH; camera.bottom = -halfH; camera.updateProjectionMatrix();
      camera.position.copy(target).addScaledVector(VIEW_DIR, 80); camera.lookAt(target);
    };
    const RIGHT = new THREE.Vector3(1, 0, -1).normalize(); const AWAY = new THREE.Vector3(-1, 0, -1).normalize();
    const clampTarget = v => { v.x = Math.max(-20, Math.min(20, v.x)); v.z = Math.max(-13, Math.min(13, v.z)); };
    root.querySelector('[data-iso-zoom="in"]').addEventListener('click', () => { zoomGoal = Math.min(3.2, zoomGoal * 1.3); });
    root.querySelector('[data-iso-zoom="out"]').addEventListener('click', () => { zoomGoal = Math.max(0.8, zoomGoal / 1.3); });

    const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2();
    const pick = e => {
      const r = canvas.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera); const hit = ray.intersectObjects(hitMeshes, false)[0]; return hit ? hit.object.userData.sector : null;
    };
    let drag = null;
    canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, moved: false, mouse: e.pointerType === 'mouse' }; });
    window.addEventListener('pointerup', e => {
      if (!drag) return; const d = drag; drag = null; stage.classList.remove('is-dragging');
      if (!d.moved && e.target === canvas) { const id = pick(e); select(id && id === selected ? null : id); }
    });
    canvas.addEventListener('pointermove', e => {
      if (drag && drag.mouse) {
        const dx = e.clientX - drag.x; const dy = e.clientY - drag.y;
        if (!drag.moved && Math.hypot(dx, dy) > 4) { drag.moved = true; stage.classList.add('is-dragging'); }
        if (drag.moved) {
          const upp = (camera.right - camera.left) / stage.clientWidth;
          target.addScaledVector(RIGHT, -dx * upp).addScaledVector(AWAY, (dy * upp) / VIEW_DIR.y);
          clampTarget(target); goal.copy(target); drag.x = e.clientX; drag.y = e.clientY;
        }
        return;
      }
      if (e.pointerType !== 'mouse') return;
      hovered = pick(e); stage.classList.toggle('is-pointing', !!hovered);
    });
    canvas.addEventListener('pointerleave', () => { hovered = null; stage.classList.remove('is-pointing'); });

    const focus = id => {
      if (id) { const s = SECTORS[id]; goal.set(s.c[0], 0, s.c[1]); zoomGoal = narrow ? 2.6 : 1.9; }
      else { goal.set(0, 0, 0); zoomGoal = BASE_ZOOM(); }
    };

    /* ---------- Animacao ---------- */
    const tmp = new THREE.Vector3(); const dummy = new THREE.Object3D();
    let t = 0; let last = performance.now(); let raf = 0; let visible = true;
    const animateWorker = (w, dt) => {
      const tt = t + w.seed;
      if (w.path) {
        const { segs, total, speed, pause } = w.path; const u = t % total;
        let seg = segs[segs.length - 1]; for (const s of segs) if (u >= s.start) seg = s;
        const walkT = (u - seg.start) * speed; const moving = walkT < seg.len;
        const k = Math.min(walkT / seg.len, 1);
        w.g.position.set(lerp(seg.a[0], seg.b[0], k), 0, lerp(seg.a[1], seg.b[1], k));
        if (seg.len > 0.01) w.g.rotation.y = Math.atan2(seg.b[0] - seg.a[0], seg.b[1] - seg.a[1]);
        w.mode = moving ? 'walk' : 'idle';
      }
      const s = Math.sin(tt * 7.5);
      let lL = 0; let lR = 0; let aL = 0; let aR = 0; let bob = 0;
      if (w.mode === 'walk') { lL = s * 0.55; lR = -s * 0.55; aL = -s * 0.5; aR = s * 0.5; bob = Math.abs(Math.cos(tt * 7.5)) * 0.03; }
      else if (w.mode === 'work') { aL = -1.0 + Math.sin(tt * 3) * 0.35; aR = -1.0 - Math.sin(tt * 3) * 0.35; }
      else if (w.mode === 'stack') { const k = (Math.sin(tt * 2.2) + 1) / 2; aL = aR = -0.3 - k * 1.1; w.body.rotation.x = k * 0.35; }
      else if (w.mode === 'type') { lL = lR = -Math.PI / 2; aL = -1.15 + Math.sin(tt * 14) * 0.08; aR = -1.15 - Math.sin(tt * 13) * 0.08; }
      else if (w.mode === 'sit') { lL = lR = -Math.PI / 2; aL = aR = -0.9; }
      else if (w.mode === 'check') { aL = -1.2; aR = -0.7 + Math.sin(tt * 4) * 0.15; w.body.rotation.y = Math.sin(tt * 0.6) * 0.3; }
      else if (w.mode === 'talk') { aR = -0.4 - (Math.sin(tt * 2.6) + 1) * 0.35; aL = -0.2; w.body.rotation.y = Math.sin(tt * 1.3) * 0.12; }
      else { aL = aR = Math.sin(tt * 1.5) * 0.04; }
      w.legL.rotation.x = lL; w.legR.rotation.x = lR; w.armL.rotation.x = aL; w.armR.rotation.x = aR;
      w.hip.position.y = 0.46 + bob; w.body.position.y = 0.46 + bob;
    };

    const frame = now => {
      raf = visible ? requestAnimationFrame(frame) : 0;
      const dt = Math.min((now - last) / 1000, 0.05); last = now;
      if (!reduceMotion) t += dt;

      // camera
      const k = reduceMotion ? 1 : Math.min(1, dt * 4);
      target.lerp(goal, k); zoom += (zoomGoal - zoom) * k;
      updateCamera();

      // linha de corte
      blades.forEach(b => { b.rotation.y = t * 18; });
      lineItems.forEach((it, i) => {
        const u = ((t / LINE_PERIOD) + i / LINE_ITEMS) % 1;
        it.log.visible = u < 0.42; it.boards.visible = u >= 0.42 && u < 0.92;
        if (it.log.visible) it.log.position.set(lerp(-6.4, -1.5, u / 0.42), LINE_Y + 0.3, LINE_Z);
        if (it.boards.visible) it.boards.position.set(lerp(-1.5, 7.6, (u - 0.42) / 0.5), LINE_Y + 0.02, LINE_Z);
      });
      slabs.forEach((s, i) => { const u = ((t / 7) + i / slabs.length) % 1; s.position.set(lerp(-0.5, CHIPPER[0] + 0.2, u), 0.56, SLAB_Z); s.visible = u < 0.96; });
      for (let i = 0; i < CHIPS; i++) {
        const u = ((t / 3.2) + i / CHIPS) % 1;
        if (u < 0.75) tmp.lerpVectors(conveyorFrom, conveyorTo, u / 0.75).add({ x: 0, y: 0.08, z: 0 });
        else { const f = (u - 0.75) / 0.25; tmp.set(conveyorTo.x + 0.3 * f, conveyorTo.y - f * f * 1.4, conveyorTo.z + Math.sin(i) * 0.25 * f); }
        dummy.position.copy(tmp); dummy.rotation.set(i, i * 2, 0); dummy.updateMatrix(); chipInst.setMatrixAt(i, dummy.matrix);
      }
      chipInst.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < DUSTN; i++) {
        const u = ((t / 1.6) + i / DUSTN) % 1;
        dustPos[i * 3] = DUST_PILE[0] + Math.sin(i * 12.9) * 0.18 * u; dustPos[i * 3 + 1] = 3.15 - u * 1.4; dustPos[i * 3 + 2] = DUST_PILE[1] + Math.cos(i * 7.3) * 0.18 * u;
      }
      dustGeo.attributes.position.needsUpdate = true;

      // carregadeira: pilha -> entrada da linha
      const lp = smooth(pingPong(t, 11));
      loader.position.set(lerp(-14.2, -9.4, lp), 0, lerp(-5.6, -7, lp));
      loader.rotation.y = 0; lArm.rotation.z = 0.15 + Math.sin(lp * Math.PI) * 0.25;
      const goingToLine = ((t / 11) % 1) < 0.5; loaderLog.visible = goingToLine;

      // empilhadeira: estoque -> doca
      const fu = (t / 10) % 1; const fp = smooth(fu < 0.5 ? fu * 2 : 2 - fu * 2); const loaded = fu < 0.5;
      fork.position.set(lerp(5.8, 12.4, fp), 0, lerp(3.2, 5.2, fp));
      fork.rotation.y = loaded ? -0.29 : Math.PI - 0.29;
      forkCarriage.position.y = loaded ? 0.35 : 0.05; forkBundle.visible = loaded;

      // caminhao: chega, carrega, sai
      const cu = (t / 26) % 1; let tx;
      if (cu < 0.18) tx = lerp(32, TRUCK_STOP, smooth(cu / 0.18));
      else if (cu < 0.78) tx = TRUCK_STOP;
      else tx = lerp(TRUCK_STOP, -34, smooth((cu - 0.78) / 0.22));
      const dx = tx - truck.position.x; truck.position.set(tx, 0, TRUCK_Z);
      truckWheels.forEach(w => { w.rotation.y += dx / 0.45; });
      const loadedCount = cu < 0.25 ? 0 : cu < 0.78 ? Math.min(3, 1 + Math.floor((cu - 0.25) / 0.15)) : 3;
      truckLoad.forEach((b, i) => { b.visible = i < loadedCount; });

      workers.forEach(w => animateWorker(w, dt));

      // destaque do setor
      Object.entries(SECTORS).forEach(([id, s]) => {
        const on = id === hovered || id === selected;
        outlines[id].visible = on;
        s.floor.material.emissive.setHex(on ? 0x3a2a12 : 0x000000);
      });

      // etiquetas (botoes) projetadas
      const w = stage.clientWidth; const h = stage.clientHeight;
      chips.forEach(el => {
        const s = SECTORS[el.dataset.sector]; tmp.set(s.c[0], s.h, s.c[1]).project(camera);
        const x = (tmp.x * 0.5 + 0.5) * w; const y = (-tmp.y * 0.5 + 0.5) * h;
        const inside = x > 10 && x < w - 10 && y > 20 && y < h - 10;
        el.classList.toggle('is-off', !inside);
        el.classList.toggle('is-hot', el.dataset.sector === hovered || el.dataset.sector === selected);
        el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      });

      renderer.render(scene, camera);
    };

    document.addEventListener('visibilitychange', () => {
      visible = !document.hidden;
      if (visible && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
    });
    raf = requestAnimationFrame(frame);
    stage.classList.add('is-ready');
    return { focus };
  }
}

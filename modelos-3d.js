/* Modelos e texturas procedurais das cenas 3D: caminhoes, maquinas, eucaliptos, casca e solo.
   Tudo e desenhado por codigo (sem arquivo externo). As pecas fixas de cada modelo sao
   fundidas por material para o detalhe nao pesar na placa de video.
   Convencao: a frente de todo veiculo aponta para +x e o chao fica em y = 0. */

/* ---------- Ruido repetivel, base das texturas ---------- */
export function criarRuido(semente = 7) {
  const tab = new Float32Array(4096); let s = semente;
  for (let i = 0; i < 4096; i++) { s = (s * 16807) % 2147483647; tab[i] = s / 2147483647; }
  const h = (x, y) => tab[(x * 157 + y * 1181 + 13) & 4095];
  // u e v de 0 a 1; px e py = quantas celulas cabem na imagem (a imagem emenda sem marca)
  const valor = (u, v, px, py) => {
    const x = u * px; const y = v * py; const x0 = Math.floor(x); const y0 = Math.floor(y);
    let fx = x - x0; let fy = y - y0; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const xa = ((x0 % px) + px) % px; const xb = (xa + 1) % px; const ya = ((y0 % py) + py) % py; const yb = (ya + 1) % py;
    const a = h(xa, ya); const b = h(xb, ya); const c = h(xa, yb); const d = h(xb, yb);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
  const camadas = (u, v, px, py, n = 4) => {
    let soma = 0; let peso = 0.5; let total = 0;
    for (let i = 0; i < n; i++) { soma += valor(u, v, px << i, py << i) * peso; total += peso; peso *= 0.5; }
    return soma / total;
  };
  const grao = (x, y) => tab[(x * 1619 + y * 31337 + ((x * y) >> 3) * 97) & 4095]; // chuvisco fino, sem trama
  return { valor, camadas, grao };
}

export function criarTexturas(THREE, renderer, HQ) {
  const escala = HQ ? 1 : 0.5;
  const aniso = renderer.capabilities.getMaxAnisotropy();
  const tela = (w, h) => { const c = document.createElement('canvas'); c.width = Math.round(w * escala); c.height = Math.round(h * escala); const g = c.getContext('2d'); g.scale(escala, escala); return [c, g]; };
  const textura = (c, cor = true, rx = 1, ry = 1) => {
    const t = new THREE.CanvasTexture(c); if (cor) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = aniso; return t;
  };
  // fn(u, v, saida) preenche [r, g, b, altura]; devolve o mapa de cor e o de relevo
  const pintar = (w, h, fn, rx, ry) => {
    const [cc, gc] = tela(w, h); const [ch, gh] = tela(w, h); const W = cc.width; const H = cc.height;
    const a = gc.createImageData(W, H); const b = gh.createImageData(W, H); const s = [0, 0, 0, 0];
    for (let y = 0, k = 0; y < H; y++) for (let x = 0; x < W; x++, k += 4) {
      fn(x / W, y / H, s);
      a.data[k] = s[0]; a.data[k + 1] = s[1]; a.data[k + 2] = s[2]; a.data[k + 3] = 255;
      b.data[k] = b.data[k + 1] = b.data[k + 2] = s[3] * 255; b.data[k + 3] = 255;
    }
    gc.putImageData(a, 0, 0); gh.putImageData(b, 0, 0);
    return { map: textura(cc, true, rx, ry), bumpMap: textura(ch, false, rx, ry) };
  };
  const mistura = (s, a, b, t) => { s[0] = a[0] + (b[0] - a[0]) * t; s[1] = a[1] + (b[1] - a[1]) * t; s[2] = a[2] + (b[2] - a[2]) * t; };
  const passo = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const { camadas, grao } = criarRuido(23);

  // Casca de tora: fissuras no sentido do comprimento (vertical na imagem) e placas soltas mais claras.
  const casca = (rx, ry) => pintar(512, 512, (u, v, s) => {
    const fibra = camadas(u, v, 40, 4, 4); const fissura = camadas(u + 0.3, v, 22, 3, 3); const placa = camadas(u, v + 0.4, 9, 4, 4);
    const f = passo(0.36, 0.56, fissura);
    mistura(s, [84, 66, 51], [150, 128, 104], fibra * 0.75 + f * 0.3);
    const p = passo(0.6, 0.78, placa) * 0.38; const [r, g, b] = s;
    mistura(s, [r, g, b], [186, 163, 133], p);
    const esc = 0.6 + 0.4 * f; s[0] *= esc; s[1] *= esc; s[2] *= esc;
    s[3] = f * 0.7 + fibra * 0.3 - p * 0.15;
  }, rx, ry);

  // Tronco de eucalipto em pe: liso, creme e cinza, com tiras de casca soltando e base mais rugosa.
  const eucalipto = () => pintar(256, 1024, (u, v, s) => {
    const mancha = camadas(u, v, 5, 7, 4); const tira = camadas(u + 0.17, v, 11, 4, 4); const fina = camadas(u, v, 30, 20, 3);
    mistura(s, [168, 164, 142], [222, 210, 186], passo(0.3, 0.7, mancha));
    const t = passo(0.58, 0.68, tira) * 0.85; const [r, g, b] = s;
    mistura(s, [r, g, b], [140, 98, 66], t);
    const base = passo(0.8, 1, v + (mancha - 0.5) * 0.2); const [r2, g2, b2] = s;
    mistura(s, [r2, g2, b2], [92, 70, 52], base * 0.85);
    const e = 0.82 + fina * 0.32; s[0] *= e; s[1] *= e; s[2] *= e;
    s[3] = 0.5 - t * 0.3 + fina * 0.2;
  });

  const chao = (escuro, claro, seco, rx, ry, graos = 0.25) => pintar(512, 512, (u, v, s) => {
    const m = camadas(u, v, 5, 5, 5); const g1 = camadas(u, v, 37, 37, 3) * 0.55 + grao(Math.round(u * 512), Math.round(v * 512)) * 0.45; const sec = camadas(u + 0.5, v + 0.2, 3, 3, 4);
    mistura(s, escuro, claro, passo(0.25, 0.75, m * 0.55 + g1 * 0.45));
    const [r, g, b] = s; mistura(s, [r, g, b], seco, passo(0.5, 0.72, sec) * 0.5);
    const e = 1 - graos / 2 + g1 * graos; s[0] *= e; s[1] *= e; s[2] *= e; s[3] = g1 * 0.7 + m * 0.3;
  }, rx, ry);

  // Asfalto com faixa central, bordas gastas, trilha dos pneus e remendos.
  const asfalto = (rx) => {
    const t = pintar(1024, 256, (u, v, s) => {
      const g1 = camadas(u, v, 120, 30, 2) * 0.4 + grao(Math.round(u * 1024), Math.round(v * 256)) * 0.6; const m = camadas(u, v, 8, 2, 4);
      const c = 50 + g1 * 34 + m * 14; const trilha = Math.exp(-Math.pow((Math.abs(v - 0.5) - 0.24) / 0.07, 2)) * 10;
      const borda = passo(0.44, 0.5, Math.abs(v - 0.5) + (m - 0.5) * 0.03) * 60;
      s[0] = c - trilha + borda; s[1] = c - trilha + borda * 0.82 - 1; s[2] = c - trilha + borda * 0.55 - 3; s[3] = g1;
    }, rx, 1);
    const c = t.map.image; const g = c.getContext('2d');
    g.setTransform(escala, 0, 0, escala, 0, 0);
    g.fillStyle = 'rgba(232,222,190,0.78)'; for (let x = 20; x < 1024; x += 256) g.fillRect(x, 125, 140, 7);
    g.fillStyle = 'rgba(225,222,210,0.5)'; g.fillRect(0, 24, 1024, 4); g.fillRect(0, 228, 1024, 4);
    return t;
  };

  // Folhas de eucalipto (lanceoladas e pendentes) ou capim: cor e recorte em imagens separadas.
  const folhagem = tipo => {
    const [cc, gc] = tela(512, 512); const [ca, ga] = tela(512, 512); let sem = tipo === 'capim' ? 5 : 91;
    const r = () => (sem = (sem * 16807) % 2147483647) / 2147483647;
    gc.fillStyle = tipo === 'capim' ? '#5d6b38' : '#48623a'; gc.fillRect(0, 0, 512, 512);
    ga.fillStyle = '#000'; ga.fillRect(0, 0, 512, 512);
    const desenhar = (x, y, comp, larg, ang, cor) => [[gc, cor], [ga, '#fff']].forEach(([g, c]) => {
      g.save(); g.translate(x, y); g.rotate(ang); g.fillStyle = c; g.beginPath(); g.moveTo(0, 0);
      g.bezierCurveTo(larg, comp * 0.25, larg * 0.8, comp * 0.7, 0, comp); g.bezierCurveTo(-larg * 0.5, comp * 0.7, -larg * 0.8, comp * 0.25, 0, 0); g.fill();
      if (g === gc && tipo !== 'capim') { g.strokeStyle = 'rgba(205,215,160,0.35)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, 4); g.lineTo(0, comp * 0.92); g.stroke(); }
      g.restore();
    });
    if (tipo === 'capim') {
      for (let i = 0; i < 90; i++) { const x = 40 + r() * 432; desenhar(x, 512, 170 + r() * 300, 5 + r() * 5, Math.PI + (x - 256) / 620 + (r() - 0.5) * 0.5, `hsl(${66 + r() * 26},${26 + r() * 18}%,${26 + r() * 20}%)`); }
    } else {
      for (let k = 0; k < 15; k++) { // ramos
        const bx = 256 + (r() - 0.5) * 330; const by = 40 + r() * 330;
        for (let i = 0; i < 13; i++) { const d = Math.hypot(bx - 256, by - 256); if (d > 215) continue; desenhar(bx + (r() - 0.5) * 95, by + (r() - 0.5) * 80, 62 + r() * 58, 8 + r() * 7, (r() - 0.5) * 1.9, `hsl(${84 + r() * 30},${24 + r() * 18}%,${22 + r() * 22}%)`); }
      }
    }
    const map = textura(cc); const alphaMap = textura(ca, false);
    [map, alphaMap].forEach(t => { t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; });
    return { map, alphaMap };
  };

  const zebra = () => {
    const [c, g] = tela(256, 32); g.fillStyle = '#e2a52a'; g.fillRect(0, 0, 256, 32); g.fillStyle = '#171a18';
    for (let x = -32; x < 256; x += 32) { g.beginPath(); g.moveTo(x, 32); g.lineTo(x + 32, 0); g.lineTo(x + 48, 0); g.lineTo(x + 16, 32); g.fill(); }
    return textura(c);
  };
  const sulcos = () => {
    const [c, g] = tela(1024, 128); g.fillStyle = '#fff'; g.fillRect(0, 0, 1024, 128); g.fillStyle = '#000';
    for (let x = 0; x < 1024; x += 26) { g.save(); g.translate(x, 0); g.transform(1, 0, 0.18, 1, 0, 0); g.fillRect(0, 30, 10, 30); g.fillRect(6, 68, 10, 30); g.restore(); }
    return textura(c, false);
  };
  // Serras ao fundo, apagadas pela distancia; a base usa a cor da neblina.
  const serras = (neblina, tons) => {
    const c = document.createElement('canvas'); c.width = 2048; c.height = 256; const g = c.getContext('2d');
    tons.forEach(([cor, base, amp, fr], k) => {
      const grad = g.createLinearGradient(0, base - amp, 0, 256); grad.addColorStop(0, cor); grad.addColorStop(1, neblina);
      g.fillStyle = grad; g.beginPath(); g.moveTo(0, 256);
      for (let x = 0; x <= 2048; x += 4) g.lineTo(x, base - camadas(x / 2048, 0.13 + k * 0.31, fr, 4, 5) * amp);
      g.lineTo(2048, 256); g.fill();
    });
    const t = textura(c); t.wrapT = THREE.ClampToEdgeWrapping; return t;
  };
  return { casca, eucalipto, chao, asfalto, folhagem, zebra, sulcos, serras, textura, tela };
}

/* Junta as malhas fixas de um grupo em uma so por material. Quem tem userData.movel fica de fora. */
export function fundir(THREE, raiz) {
  raiz.updateMatrixWorld(true);
  const inversa = raiz.matrixWorld.clone().invert(); const lotes = new Map(); const m4 = new THREE.Matrix4();
  const varrer = o => o.children.slice().forEach(f => {
    if (f.userData.movel) return;
    if (f.isMesh && !f.isInstancedMesh && !Array.isArray(f.material) && !f.material.transparent) {
      if (!lotes.has(f.material)) lotes.set(f.material, []);
      lotes.get(f.material).push(f);
    }
    varrer(f);
  });
  varrer(raiz);
  lotes.forEach((malhas, material) => {
    const partes = malhas.map(m => {
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      return g.applyMatrix4(m4.multiplyMatrices(inversa, m.matrixWorld));
    });
    const total = partes.reduce((n, g) => n + g.attributes.position.count, 0); const geo = new THREE.BufferGeometry();
    [['position', 3], ['normal', 3], ['uv', 2]].forEach(([nome, tam]) => {
      const dados = new Float32Array(total * tam); let i = 0;
      partes.forEach(g => { dados.set(g.attributes[nome].array, i); i += g.attributes[nome].array.length; });
      geo.setAttribute(nome, new THREE.BufferAttribute(dados, tam));
    });
    partes.forEach(g => g.dispose()); malhas.forEach(m => m.removeFromParent());
    const unica = new THREE.Mesh(geo, material); unica.castShadow = unica.receiveShadow = true; raiz.add(unica);
  });
  return raiz;
}

export function criarModelos(THREE, { mats, chanfro, contato, tex, HQ }) {
  const std = o => new THREE.MeshStandardMaterial(o);
  const M = {
    preto: std({ color: 0x15191a, roughness: 0.62, envMapIntensity: 0.6 }),
    aro: std({ color: 0xc3c8c5, metalness: 0.75, roughness: 0.42 }),
    pneu: std({ color: 0x1c1d1d, roughness: 0.92, bumpMap: tex.sulcos(), bumpScale: 0.03, envMapIntensity: 0.4 }),
    farol: std({ color: 0xfff6e0, emissive: 0xfff0cf, emissiveIntensity: 0.75, roughness: 0.2 }),
    lanterna: std({ color: 0xa81c14, emissive: 0xb01a10, emissiveIntensity: 0.55, roughness: 0.35 }),
    pisca: std({ color: 0xe08a24, emissive: 0xe08a24, emissiveIntensity: 0.5, roughness: 0.35 }),
    placa: std({ color: 0xe9e9e4, roughness: 0.6 }),
    zebra: std({ map: tex.zebra(), roughness: 0.6 }),
    chapa: std({ color: 0x3a4240, metalness: 0.4, roughness: 0.55, side: THREE.DoubleSide, envMapIntensity: 0.6 }),
    ...mats
  };
  const grupo = (pai, x = 0, y = 0, z = 0, movel = false) => { const g = new THREE.Group(); g.position.set(x, y, z); g.userData.movel = movel; pai.add(g); return g; };
  const por = (pai, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; pai.add(m); return m; };
  const cx = (pai, w, h, d, mat, x, y, z, rz = 0) => { const m = por(pai, chanfro(w, h, d), mat, x, y, z); m.rotation.z = rz; return m; };
  const cil = (pai, r, comp, mat, x, y, z, eixo = 'y', r2 = r, seg = 18) => {
    const m = por(pai, new THREE.CylinderGeometry(r2, r, comp, seg), mat, x, y, z);
    if (eixo === 'x') m.rotation.z = Math.PI / 2; if (eixo === 'z') m.rotation.x = Math.PI / 2; return m;
  };
  // chapa recortada: contorno no plano x-y com espessura em z
  const perfil = (pai, pts, prof, mat, z = 0, chanfra = 0.025) => {
    const forma = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))); const b = Math.min(chanfra, prof * 0.3);
    const geo = new THREE.ExtrudeGeometry(forma, { depth: prof - b * 2, bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelSegments: 2, curveSegments: 4 });
    geo.translate(0, 0, -(prof / 2 - b)); return por(pai, geo, mat, 0, 0, z);
  };
  const barra = (pai, a, b, r, mat, seg = 10) => { // cilindro entre dois pontos
    const va = new THREE.Vector3(...a); const vb = new THREE.Vector3(...b); const dir = vb.clone().sub(va);
    const m = por(pai, new THREE.CylinderGeometry(r, r, dir.length(), seg), mat); m.position.copy(va).addScaledVector(dir, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()); return m;
  };
  // fita zebrada de seguranca; giro = 0 olha para +z
  const faixa = (pai, comp, alt, x, y, z, giro = 0) => {
    const geo = new THREE.PlaneGeometry(comp, alt); const uv = geo.attributes.uv; for (let i = 0; i < 4; i++) uv.setX(i, uv.getX(i) * comp / (alt * 8));
    const m = por(pai, geo, M.zebra, x, y, z); m.rotation.y = giro; return m;
  };
  const pistao = (pai, a, b, r = 0.055) => {
    const meio = a.map((v, i) => v + (b[i] - v) * 0.6); barra(pai, a, meio, r, M.preto); barra(pai, meio, b, r * 0.55, M.steel);
  };
  const paralama = (pai, r, larg, mat, x, y, z, ini = 0.1, fim = Math.PI - 0.1) => {
    const pts = []; const n = 14; for (let i = 0; i <= n; i++) { const a = ini + (fim - ini) * (i / n); pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
    for (let i = n; i >= 0; i--) { const a = ini + (fim - ini) * (i / n); pts.push([Math.cos(a) * (r - 0.035), Math.sin(a) * (r - 0.035)]); }
    const m = perfil(pai, pts, larg, mat, z, 0); m.position.set(x, y, z); return m;
  };

  /* ---------- Rodas: pneu com ombro e sulcos, aro fundo e parafusos ---------- */
  const rodas = new Map();
  const geoRoda = (r, w) => {
    const chave = `${r}|${w}`; if (rodas.has(chave)) return rodas.get(chave);
    const h = w / 2; const v = l => l.map(([a, b]) => new THREE.Vector2(a * r, b * h)); const seg = HQ ? 36 : 22;
    const lado = [[0.6, 0.7], [0.66, 0.92], [0.8, 1], [0.92, 0.97], [0.975, 0.84], [1, 0.62], [1, 0.12]];
    const pneu = new THREE.LatheGeometry(v([...lado.map(([a, b]) => [a, -b]), ...lado.slice().reverse()]), seg); pneu.rotateX(Math.PI / 2);
    const g = new THREE.Group();
    const face = [[0.001, 0.72], [0.2, 0.72], [0.24, 0.6], [0.28, 0.3], [0.46, 0.34], [0.52, 0.58], [0.6, 0.62], [0.63, 0.78]];
    const aro = por(g, new THREE.LatheGeometry(v([...face.map(([a, b]) => [a, -b]), ...face.slice().reverse()]), seg), M.aro); aro.rotation.x = Math.PI / 2;
    for (let i = 0; i < 8; i++) [-1, 1].forEach(s => { const a = (i / 8) * Math.PI * 2; cil(g, r * 0.035, 0.05, M.aro, Math.cos(a) * r * 0.37, Math.sin(a) * r * 0.37, s * h * 0.36, 'z', r * 0.035, 6); });
    fundir(THREE, g); const res = { pneu, aro: g.children[0].geometry }; rodas.set(chave, res); return res;
  };
  const roda = (pai, x, z, r, w, dupla = false) => {
    const g = grupo(pai, x, r, z, true); const geo = geoRoda(r, w);
    (dupla ? [-w * 0.54, w * 0.54] : [0]).forEach(dz => { por(g, geo.pneu, M.pneu, 0, 0, dz); por(g, geo.aro, M.aro, 0, 0, dz); });
    return g;
  };

  /* ---------- Caminhoes ---------- */
  const cabine = (pai, pintura) => {
    const c = grupo(pai, 2.65); const pts = [[0.36, 0.52], [0.7, 0.52], [0.75, 0.62], [0.75, 1.5], [0.73, 1.62], [0.55, 2.6], [0.43, 2.72], [-0.62, 2.72], [-0.7, 2.62]];
    for (let i = 0; i <= 12; i++) { const a = 2.45 - (2.45 - 0.12) * (i / 12); pts.push([-0.25 + Math.cos(a) * 0.6, 0.45 + Math.sin(a) * 0.6]); }
    perfil(c, pts, 2.1, pintura, 0, 0.045);
    const ang = Math.atan2(0.98, -0.18); // inclinacao do para-brisa
    cx(c, 0.94, 0.02, 1.96, M.preto, 0.692, 2.115, 0, ang); cx(c, 0.82, 0.03, 1.8, M.glass, 0.696, 2.115, 0, ang);
    [-0.5, 0.28].forEach(z => { const l = cx(c, 0.5, 0.02, 0.025, M.preto, 0.742, 1.95, z, ang); l.rotation.y = 0; });
    [-1, 1].forEach(s => {
      perfil(c, [[-0.46, 1.6], [0.62, 1.6], [0.46, 2.5], [-0.46, 2.5]], 0.02, M.preto, s * 1.05, 0.004);
      perfil(c, [[-0.41, 1.65], [0.55, 1.65], [0.42, 2.44], [-0.41, 2.44]], 0.02, M.glass, s * 1.058, 0.004);
      cx(c, 0.012, 1.45, 0.012, M.preto, -0.51, 1.82, s * 1.048); cx(c, 0.012, 0.55, 0.012, M.preto, 0.62, 1.3, s * 1.048); cx(c, 1.13, 0.012, 0.012, M.preto, 0.05, 1.1, s * 1.048);
      cx(c, 0.18, 0.035, 0.03, M.preto, -0.34, 1.48, s * 1.065);
      cx(c, 0.32, 0.04, 0.16, M.steel, 0.5, 0.42, s * 0.98); // degrau
      barra(c, [0.6, 2.45, s * 1.03], [0.74, 2.42, s * 1.24], 0.018, M.preto); barra(c, [0.62, 1.8, s * 1.03], [0.74, 1.85, s * 1.24], 0.018, M.preto);
      cx(c, 0.09, 0.56, 0.2, M.preto, 0.74, 2.14, s * 1.27); cx(c, 0.01, 0.48, 0.16, M.steel, 0.69, 2.14, s * 1.27);
      cx(c, 0.07, 0.24, 0.42, M.preto, 0.785, 0.87, s * 0.77); cx(c, 0.03, 0.16, 0.2, M.farol, 0.82, 0.88, s * 0.7); cx(c, 0.03, 0.16, 0.1, M.pisca, 0.82, 0.88, s * 0.89);
      cil(c, 0.055, 0.03, M.farol, 0.875, 0.55, s * 0.62, 'x');
    });
    cx(c, 0.03, 0.6, 1.46, M.preto, 0.795, 1.27, 0); for (let i = 0; i < 6; i++) cx(c, 0.03, 0.035, 1.38, M.aro, 0.815, 1.05 + i * 0.09, 0);
    cx(c, 0.16, 0.24, 2.12, M.preto, 0.79, 0.55, 0); cx(c, 0.012, 0.12, 0.38, M.placa, 0.877, 0.56, 0);
    cx(c, 0.3, 0.025, 1.94, M.preto, 0.66, 2.68, 0, -0.3); [-0.62, 0, 0.62].forEach(z => cx(c, 0.08, 0.05, 0.14, M.pisca, 0.36, 2.79, z));
    cx(c, 0.2, 1.7, 0.2, M.preto, -0.87, 1.75, 0.78); cil(c, 0.075, 1.9, M.steel, -0.87, 1.85, -0.78); cil(c, 0.11, 0.8, M.aro, -0.87, 1.45, -0.78);
    return c;
  };

  const caminhao = (tipo, pintura) => {
    const g = new THREE.Group(); const eixos = []; contato(g, 8.6, 3.5, 0, 0.035, 0, 0.62);
    [-1, 1].forEach(s => {
      cx(g, 6.3, 0.2, 0.09, M.dark, 0, 0.82, s * 0.4);
      cil(g, 0.27, 1.05, M.aro, 1.15, 0.62, s * 0.8, 'x', 0.27, 24); [-0.3, 0.3].forEach(d => cil(g, 0.28, 0.05, M.preto, 1.15 + d, 0.62, s * 0.8, 'x', 0.28, 24));
      cx(g, 0.62, 0.4, 0.36, M.preto, 0.08, 0.62, s * 0.84);
      [-1.0, -2.02].forEach(x => paralama(g, 0.53, 0.56, M.preto, x, 0.45, s * 0.82));
      cx(g, 0.02, 0.36, 0.56, M.preto, -2.66, 0.46, s * 0.82);
      cx(g, 0.05, 0.12, 0.3, M.lanterna, -3.16, 0.74, s * 0.8); cx(g, 0.05, 0.12, 0.1, M.pisca, -3.16, 0.74, s * 1.0);
      eixos.push(roda(g, 2.4, s * 0.92, 0.45, 0.3)); [-1.0, -2.02].forEach(x => eixos.push(roda(g, x, s * 0.82, 0.45, 0.25, true)));
    });
    for (let x = -2.8; x < 2; x += 0.9) cx(g, 0.1, 0.14, 0.72, M.dark, x, 0.82, 0);
    [2.4, -1.0, -2.02].forEach(x => cil(g, 0.08, 1.5, M.dark, x, 0.45, 0, 'z')); [-1.0, -2.02].forEach(x => cil(g, 0.17, 0.3, M.dark, x, 0.45, 0, 'z'));
    cx(g, 0.08, 0.2, 2.1, M.dark, -3.12, 0.74, 0); cx(g, 0.06, 0.12, 2.0, M.dark, -3.12, 0.44, 0); faixa(g, 1.96, 0.1, -3.155, 0.44, 0, -Math.PI / 2); [-0.6, 0.6].forEach(z => cx(g, 0.05, 0.3, 0.05, M.dark, -3.1, 0.6, z));
    cabine(g, pintura);
    const carga = grupo(g, 0, 0, 0, true);
    if (tipo === 'toras') {
      [-2.4, -0.8, 0.8].forEach(x => { // fueiros
        cx(g, 0.18, 0.2, 2.1, M.dark, x, 1.0, 0);
        [-1, 1].forEach(s => { cil(g, 0.07, 1.45, M.dark, x, 1.75, s * 0.96, 'y', 0.045, 10); cil(g, 0.05, 0.1, M.pisca, x, 2.47, s * 0.96, 'y', 0.05, 10); barra(g, [x, 1.08, s * 0.62], [x, 1.5, s * 0.93], 0.03, M.dark); });
      });
      [-1, 0, 1].forEach(s => cx(g, 0.1, 1.7, 0.1, M.dark, 1.74, 1.72, s * 0.95)); [0.95, 1.7, 2.52].forEach(y => cx(g, 0.1, 0.09, 2.0, M.dark, 1.74, y, 0));
      for (let i = 0; i < 13; i++) cx(g, 0.02, 1.55, 0.025, M.steel, 1.74, 1.74, -0.84 + i * 0.14);
    } else if (tipo === 'carroceria') {
      cx(g, 4.8, 0.1, 2.3, M.dark, -0.5, 0.95, 0); for (let i = 0; i < 9; i++) cx(g, 4.78, 0.05, 0.235, M.sawn, -0.5, 1.045, -1.0 + i * 0.25);
      [-1, 1].forEach(s => { [1.13, 1.28, 1.43].forEach(y => cx(g, 4.8, 0.12, 0.045, M.green, -0.5, y, s * 1.13)); for (let x = -2.8; x <= 1.85; x += 0.77) cx(g, 0.07, 0.5, 0.05, M.dark, x, 1.25, s * 1.17); });
      [-1, 1].forEach(s => cx(g, 0.09, 1.25, 0.09, M.green, 1.86, 1.62, s * 1.05)); [1.2, 1.4, 1.6].forEach(y => cx(g, 0.05, 0.16, 2.1, M.green, 1.86, y, 0));
      cx(g, 0.09, 0.08, 2.2, M.green, 1.86, 2.24, 0); for (let i = 0; i < 9; i++) cx(g, 0.025, 0.5, 0.025, M.steel, 1.86, 1.95, -0.88 + i * 0.22);
      cx(g, 0.05, 0.14, 2.3, M.green, -2.9, 1.1, 0);
    } else {
      cx(g, 4.4, 0.12, 2.16, M.yellow, -0.6, 1.05, 0);
      [-1, 1].forEach(s => {
        cx(g, 4.4, 1.05, 0.06, M.yellow, -0.6, 1.6, s * 1.06); cx(g, 4.5, 0.1, 0.14, M.yellow, -0.6, 2.14, s * 1.08);
        for (let x = -2.7; x <= 1.5; x += 0.52) cx(g, 0.08, 1.0, 0.07, M.yellow, x, 1.6, s * 1.11);
      });
      cx(g, 0.07, 1.05, 2.12, M.yellow, -2.8, 1.6, 0); [-0.7, 0, 0.7].forEach(z => cx(g, 0.07, 1.0, 0.08, M.yellow, -2.86, 1.6, z)); [-0.95, 0.95].forEach(z => cil(g, 0.04, 0.2, M.steel, -2.86, 2.2, z, 'z'));
      cx(g, 0.07, 1.3, 2.12, M.yellow, 1.6, 1.72, 0); cx(g, 0.55, 0.06, 2.1, M.yellow, 1.84, 2.4, 0, 0.1); pistao(g, [1.76, 0.95, 0], [1.72, 2.1, 0], 0.1);
      const monte = por(carga, new THREE.SphereGeometry(1, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), tipo === 'cavaco' ? M.chips : M.dust, -0.6, 1.1, 0);
      monte.scale.set(2.1, 0.001, 1.0); g.userData.heap = monte;
    }
    g.userData.wheels = eixos; g.userData.load = carga; return fundir(THREE, g);
  };

  /* ---------- Grua florestal: duas lancas, extensao telescopica e garra que segue a tora ---------- */
  const grua = (pai, x, y, z) => {
    const L1 = 2.3; const L2 = 2.2; const base = grupo(pai, x, y, z);
    cil(base, 0.2, 0.3, M.dark, 0, 0.05, 0, 'y', 0.2, 20);
    const giro = grupo(base, 0, 0, 0, true); cil(giro, 0.15, 1.6, M.yellow, 0, 0.85, 0, 'y', 0.12); cx(giro, 0.3, 0.34, 0.3, M.yellow, 0, 1.6, 0);
    const lanca = grupo(giro, 0, 1.6, 0, true);
    perfil(lanca, [[-0.1, -0.12], [0.5, -0.17], [L1 + 0.08, -0.08], [L1 + 0.08, 0.08], [0.5, 0.14], [-0.1, 0.12]], 0.18, M.yellow); pistao(lanca, [0.12, -0.3, 0], [1.1, -0.14, 0]); cil(lanca, 0.07, 0.26, M.dark, L1, 0, 0, 'z');
    const braco = grupo(lanca, L1, 0, 0, true);
    cx(braco, 1.7, 0.18, 0.16, M.yellow, 0.75, 0, 0); pistao(braco, [-0.05, 0.2, 0], [0.9, 0.12, 0], 0.045);
    const ext = grupo(braco, 0, 0, 0, true); cx(ext, 1, 0.1, 0.09, M.steel, 0.5, 0, 0);
    const garra = grupo(braco, L2, 0, 0, true); cil(garra, 0.045, 0.2, M.dark, 0, -0.08, 0);
    const pinca = grupo(garra, 0, -0.2, 0, true); cx(pinca, 0.3, 0.16, 0.22, M.dark, 0, 0, 0);
    [-1, 1].forEach(s => [-0.12, 0.12].forEach(dx => { const t = por(pinca, new THREE.TorusGeometry(0.27, 0.032, 8, 14, Math.PI * 0.86), M.dark, dx, -0.36, s * 0.02); t.rotation.set(0, Math.PI / 2, 0); t.rotation.order = 'YZX'; t.rotation.z = s > 0 ? -Math.PI * 0.36 : Math.PI * 0.5; }));
    [giro, lanca, braco, pinca].forEach(g => fundir(THREE, g));
    const atual = new THREE.Vector3(-3.4, 0.1, 0); const alvo = new THREE.Vector3();
    // alvo em coordenadas do veiculo; nulo = posicao de viagem, abaixada sobre a carga
    return (pt, k) => {
      if (pt) alvo.set(pt.x - x, pt.y + 0.58 - y - 1.6, pt.z - z); else alvo.set(-4.15, 0.12, 0);
      atual.lerp(alvo, k);
      const r = Math.max(0.6, Math.hypot(atual.x, atual.z)); const h = atual.y; const d = Math.min(Math.hypot(r, h), 7.2);
      const b = Math.max(L2, d - L1 + 0.06); const lim = v => Math.min(1, Math.max(-1, v));
      const a1 = Math.atan2(h, r) + Math.acos(lim((L1 * L1 + d * d - b * b) / (2 * L1 * d))); const a2 = Math.acos(lim((L1 * L1 + b * b - d * d) / (2 * L1 * b))) - Math.PI;
      giro.rotation.y = Math.atan2(-atual.z, atual.x); lanca.rotation.z = a1; braco.rotation.z = a2;
      ext.scale.x = b; garra.position.x = b; garra.rotation.z = -a1 - a2; pinca.rotation.y = -giro.rotation.y;
    };
  };

  /* ---------- Cabine de maquina: vidro em toda a volta, colunas e teto ---------- */
  const cabineMaquina = (pai, x, y, z, w, h, d) => {
    cx(pai, w - 0.06, h - 0.1, d - 0.06, M.glass, x, y + h / 2, z);
    [-1, 1].forEach(a => [-1, 1].forEach(b => cx(pai, 0.07, h, 0.07, M.preto, x + a * (w / 2 - 0.03), y + h / 2, z + b * (d / 2 - 0.03))));
    cx(pai, w + 0.16, 0.1, d + 0.16, M.yellow, x, y + h + 0.03, z); [-1, 1].forEach(b => cx(pai, 0.06, 0.09, 0.16, M.farol, x + w / 2 + 0.1, y + h + 0.03, z + b * d * 0.33));
    cil(pai, 0.055, 0.12, M.pisca, x - w * 0.25, y + h + 0.14, z + d * 0.3);
  };
  const cacamba = pai => {
    const fora = [[0.02, 0.36], [-0.1, 0.02], [-0.02, -0.42], [0.18, -0.62], [0.8, -0.68]]; const dentro = [[0.8, -0.64], [0.21, -0.55], [0.05, -0.38], [-0.03, 0.02], [0.08, 0.36]];
    perfil(pai, [...fora, ...dentro], 1.8, M.dark, 0, 0.01); [-1, 1].forEach(s => perfil(pai, [...fora, [0.42, 0.1]], 0.05, M.dark, s * 0.89, 0.01));
    for (let i = 0; i < 7; i++) cx(pai, 0.18, 0.05, 0.1, M.steel, 0.86, -0.66, -0.78 + i * 0.26);
  };
  const garfoToras = pai => {
    cx(pai, 0.12, 0.8, 1.5, M.dark, 0, -0.1, 0);
    [-0.5, 0.5].forEach(z => { perfil(pai, [[0, -0.4], [0.5, -0.56], [1.0, -0.5], [1.28, -0.3], [1.24, -0.42], [1.02, -0.62], [0.5, -0.7], [0, -0.55]], 0.09, M.steel, z, 0.01); perfil(pai, [[0, 0.3], [0.5, 0.42], [0.98, 0.2], [1.12, -0.08], [0.9, 0.12], [0.48, 0.28], [0, 0.18]], 0.09, M.dark, z * 0.6, 0.01); });
    pistao(pai, [-0.05, 0.42, 0], [0.6, 0.42, 0], 0.045);
  };

  const carregadeira = comGarra => {
    const g = new THREE.Group(); contato(g, 4.4, 3, -0.2, 0.035, 0, 0.62);
    [0.8, -1.3].forEach(x => [-1, 1].forEach(s => { roda(g, x, s * 0.86, 0.62, 0.44); paralama(g, 0.74, 0.5, M.yellow, x, 0.62, s * 0.86, 0.5, Math.PI - 0.5); }));
    perfil(g, [[-2.0, 0.72], [-0.3, 0.72], [-0.3, 1.52], [-1.0, 1.78], [-1.75, 1.7], [-2.05, 1.4]], 1.16, M.yellow, 0, 0.05); cx(g, 0.34, 0.62, 1.46, M.preto, -2.02, 0.92, 0);
    [-1, 1].forEach(s => { for (let i = 0; i < 6; i++) cx(g, 0.62, 0.035, 0.02, M.preto, -1.4, 1.28 + i * 0.065, s * 0.585); cx(g, 0.04, 0.12, 0.2, M.lanterna, -2.2, 1.12, s * 0.5); cx(g, 0.36, 0.04, 0.24, M.steel, -0.25, 0.62, s * 0.86); cx(g, 0.36, 0.04, 0.24, M.steel, -0.25, 0.95, s * 0.8); barra(g, [-0.55, 1.35, s * 0.62], [-0.55, 2.2, s * 0.66], 0.02, M.preto); });
    for (let i = 0; i < 7; i++) cx(g, 0.02, 0.035, 0.9, M.preto, -2.07, 1.32 + i * 0.05, 0);
    cil(g, 0.2, 0.9, M.dark, 0, 0.9, 0); cx(g, 1.2, 0.5, 0.62, M.yellow, 0.72, 0.88, 0); perfil(g, [[0.35, 1.0], [0.95, 1.0], [0.8, 1.5], [0.45, 1.5]], 0.62, M.yellow);
    cabineMaquina(g, -0.12, 1.5, 0, 0.96, 1.22, 1.1); cil(g, 0.05, 0.6, M.steel, -1.15, 2.02, 0.3); cil(g, 0.08, 0.3, M.preto, -1.45, 1.85, -0.28);
    [-0.45, 0.45].forEach(z => cx(g, 0.05, 0.12, 0.18, M.farol, 1.0, 1.42, z));
    const arm = grupo(g, 0.6, 1.2, 0, true);
    [-1, 1].forEach(s => { perfil(arm, [[-0.1, 0.1], [0.55, 0.3], [1.15, 0.2], [1.92, -0.22], [1.86, -0.4], [1.05, -0.06], [0.5, 0.06], [-0.1, -0.12]], 0.12, M.yellow, s * 0.46); pistao(arm, [0.12, -0.4, s * 0.3], [1.05, 0.02, s * 0.36], 0.06); });
    cil(arm, 0.07, 0.96, M.dark, 1.1, 0.08, 0, 'z'); perfil(arm, [[0.8, 0.1], [0.92, 0.1], [1.0, 0.55], [0.9, 0.58]], 0.12, M.yellow); pistao(arm, [0.0, 0.3, 0], [0.95, 0.54, 0], 0.05); barra(arm, [0.95, 0.54, 0], [1.8, 0.1, 0], 0.035, M.dark);
    const tool = grupo(arm, 1.85, 0, 0);
    if (comGarra) garfoToras(tool); else {
      cacamba(tool); const fill = por(tool, new THREE.SphereGeometry(0.5, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.chips, 0.34, -0.5, 0);
      fill.scale.set(0.8, 0.95, 1.65); fill.userData.movel = true; g.userData.fill = fill;
    }
    fundir(THREE, arm); g.userData.arm = arm; return fundir(THREE, g);
  };

  const empilhadeira = () => {
    const g = new THREE.Group(); contato(g, 3, 2, -0.2, 0.035, 0, 0.6);
    [[0.3, 0.33], [-0.85, 0.28]].forEach(([x, r]) => [-1, 1].forEach(s => roda(g, x, s * 0.5, r, 0.22)));
    perfil(g, [[-1.25, 0.32], [-0.2, 0.32], [-0.2, 0.86], [-0.65, 1.02], [-1.1, 0.98], [-1.28, 0.78]], 1.04, M.yellow, 0, 0.06); cx(g, 0.7, 0.34, 0.98, M.yellow, 0.12, 0.46, 0); cx(g, 0.56, 0.03, 0.9, M.preto, 0.1, 0.65, 0);
    perfil(g, [[0.32, 0.6], [0.5, 0.6], [0.44, 1.14], [0.3, 1.14]], 0.9, M.yellow); barra(g, [0.36, 1.1, 0], [0.12, 1.3, 0], 0.025, M.preto);
    const volante = por(g, new THREE.TorusGeometry(0.15, 0.018, 8, 20), M.preto, 0.12, 1.31, 0); volante.rotation.set(0, Math.PI / 2, 0); volante.rotation.x = -0.8;
    cx(g, 0.46, 0.12, 0.5, M.preto, -0.45, 1.07, 0); cx(g, 0.11, 0.48, 0.48, M.preto, -0.7, 1.32, 0, 0.12); cil(g, 0.16, 0.6, M.aro, -1.0, 1.18, 0, 'z', 0.16, 20);
    [-1, 1].forEach(s => { barra(g, [0.42, 1.1, s * 0.46], [0.2, 2.05, s * 0.46], 0.032, M.preto); barra(g, [-0.95, 1.0, s * 0.46], [-0.72, 2.05, s * 0.46], 0.032, M.preto); cx(g, 0.05, 0.1, 0.1, M.farol, 0.28, 1.98, s * 0.34); });
    for (let i = 0; i < 8; i++) cx(g, 0.035, 0.05, 0.98, M.preto, -0.74 + i * 0.135, 2.06, 0); [-1, 1].forEach(s => cx(g, 1.02, 0.05, 0.05, M.preto, -0.26, 2.06, s * 0.46)); cil(g, 0.05, 0.1, M.pisca, -0.6, 2.14, 0.3);
    const mast = grupo(g, 0.6, 0, 0); [-1, 1].forEach(s => { cx(mast, 0.12, 2.3, 0.07, M.dark, 0, 1.2, s * 0.36); cx(mast, 0.07, 2.2, 0.05, M.steel, 0.02, 1.25, s * 0.28); }); [0.3, 1.3, 2.32].forEach(y => cx(mast, 0.07, 0.09, 0.74, M.dark, -0.02, y, 0)); cil(mast, 0.045, 1.9, M.steel, -0.02, 1.2, 0);
    const garfos = grupo(mast, 0, 0, 0, true); [0.16, 0.5].forEach(y => cx(garfos, 0.05, 0.09, 0.9, M.dark, 0.1, y, 0));
    [-1, 1].forEach(s => { cx(garfos, 0.05, 0.62, 0.12, M.steel, 0.15, 0.36, s * 0.28); cx(garfos, 1.05, 0.045, 0.12, M.steel, 0.65, 0.075, s * 0.28); }); for (let i = 0; i < 6; i++) cx(garfos, 0.03, 0.6, 0.03, M.dark, 0.1, 0.85, -0.4 + i * 0.16); cx(garfos, 0.04, 0.05, 0.9, M.dark, 0.1, 1.15, 0);
    fundir(THREE, garfos); g.userData.carriage = garfos; return fundir(THREE, g);
  };

  /* ---------- Colheitadeira florestal de esteiras ---------- */
  const esteira = (pai, z, comp = 3.1, alt = 0.72, larg = 0.5) => {
    const r = alt / 2; const reto = comp - alt; const pts = [];
    for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + (i / 10) * Math.PI; pts.push([reto / 2 + Math.cos(a) * (r - 0.05), r + Math.sin(a) * (r - 0.05)]); }
    for (let i = 0; i <= 10; i++) { const a = Math.PI / 2 + (i / 10) * Math.PI; pts.push([-reto / 2 + Math.cos(a) * (r - 0.05), r + Math.sin(a) * (r - 0.05)]); }
    perfil(pai, pts, larg - 0.12, M.preto, z, 0.01);
    const volta = reto * 2 + Math.PI * alt; const n = 34;
    for (let i = 0; i < n; i++) { // sapatas
      let d = (i / n) * volta; let x; let y; let a;
      if (d < reto) { x = -reto / 2 + d; y = 0.03; a = 0; } else if ((d -= reto) < Math.PI * r) { const t = -Math.PI / 2 + d / r; x = reto / 2 + Math.cos(t) * (r - 0.03); y = r + Math.sin(t) * (r - 0.03); a = t + Math.PI / 2; }
      else if ((d -= Math.PI * r) < reto) { x = reto / 2 - d; y = alt - 0.03; a = 0; } else { d -= reto; const t = Math.PI / 2 + d / r; x = -reto / 2 + Math.cos(t) * (r - 0.03); y = r + Math.sin(t) * (r - 0.03); a = t + Math.PI / 2; }
      cx(pai, 0.19, 0.055, larg, M.dark, x, y, z, a);
    }
    [-1, 1].forEach(s => { [-reto / 2, reto / 2].forEach(x => { cil(pai, r * 0.62, 0.05, M.dark, x, r, z + s * (larg / 2 - 0.05), 'z', r * 0.62, 20); cil(pai, r * 0.26, 0.09, M.steel, x, r, z + s * (larg / 2 - 0.05), 'z'); }); for (let i = 0; i < 5; i++) cil(pai, 0.1, 0.06, M.steel, -0.8 + i * 0.4, 0.17, z + s * (larg / 2 - 0.05), 'z', 0.1, 12); });
  };
  const colheitadeira = () => {
    const g = new THREE.Group(); contato(g, 4.4, 3.4, 0, 0.035, 0, 0.62); [-1, 1].forEach(s => esteira(g, s * 0.82)); cx(g, 1.8, 0.24, 1.2, M.dark, 0, 0.48, 0); cil(g, 0.55, 0.16, M.dark, 0, 0.68, 0, 'y', 0.55, 28);
    perfil(g, [[-1.35, 0.78], [1.05, 0.78], [1.1, 1.18], [0.1, 1.28], [-0.1, 1.72], [-1.1, 1.72], [-1.42, 1.4]], 1.76, M.yellow, 0, 0.06); cx(g, 0.3, 0.62, 1.7, M.preto, -1.42, 1.1, 0);
    [-1, 1].forEach(s => { for (let i = 0; i < 6; i++) cx(g, 0.7, 0.035, 0.02, M.preto, -0.75, 1.18 + i * 0.075, s * 0.885); barra(g, [-1.1, 1.74, s * 0.78], [-1.1, 2.0, s * 0.78], 0.018, M.preto); barra(g, [-0.2, 1.74, s * 0.78], [-0.2, 2.0, s * 0.78], 0.018, M.preto); barra(g, [-1.1, 2.0, s * 0.78], [-0.2, 2.0, s * 0.78], 0.018, M.preto); });
    cil(g, 0.06, 0.5, M.steel, -0.9, 1.95, -0.4); cabineMaquina(g, 0.56, 1.24, 0.42, 0.96, 1.26, 0.84); for (let i = 0; i < 5; i++) cx(g, 0.025, 1.1, 0.025, M.preto, 1.09, 1.86, 0.12 + i * 0.15);
    const boom = grupo(g, 0.55, 1.35, -0.3, true);
    perfil(boom, [[-0.12, -0.12], [0.2, 0.75], [1.05, 1.34], [1.72, 1.4], [1.78, 1.2], [1.12, 1.06], [0.42, 0.52], [0.14, -0.12]], 0.24, M.yellow);
    perfil(boom, [[1.5, 1.44], [1.72, 1.52], [2.78, 0.62], [2.74, 0.44], [2.62, 0.44], [1.6, 1.14]], 0.2, M.yellow); pistao(boom, [0.5, -0.1, 0], [0.95, 0.96, 0], 0.07); pistao(boom, [0.75, 1.42, 0], [1.55, 1.56, 0], 0.06); cil(boom, 0.08, 0.32, M.dark, 1.68, 1.32, 0, 'z');
    const head = grupo(boom, 2.7, 0.35, 0, true); cil(head, 0.07, 0.24, M.dark, 0, 0.05, 0); cx(head, 0.24, 0.95, 0.44, M.yellow, 0.0, -0.45, 0); cx(head, 0.3, 0.22, 0.56, M.dark, 0.02, -0.98, 0);
    [-1, 1].forEach(s => { cil(head, 0.12, 0.34, M.steel, 0.24, -0.45, s * 0.3, 'y', 0.12, 10); [-0.12, -0.8].forEach(y => { const t = por(head, new THREE.TorusGeometry(0.29, 0.03, 8, 14, Math.PI * 0.62), M.dark, 0.3, y, 0); t.rotation.x = Math.PI / 2; t.rotation.z = s > 0 ? Math.PI * 0.32 : Math.PI * 1.06; }); });
    fundir(THREE, head); fundir(THREE, boom); g.userData = { boom, head }; return fundir(THREE, g);
  };

  /* ---------- Itens de maquina da serraria ---------- */
  const motor = (pai, x, y, z, r, comp, mat = M.dark) => { // motor eletrico com aletas, no eixo x
    cil(pai, r * 0.88, comp, mat, x, y, z, 'x', r * 0.88, 28); const n = 22;
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; const f = por(pai, new THREE.BoxGeometry(comp * 0.74, r * 0.22, r * 0.05), mat, x, y + Math.sin(a) * r * 0.95, z + Math.cos(a) * r * 0.95); f.rotation.x = Math.PI / 2 - a; }
    cil(pai, r * 1.04, comp * 0.2, M.preto, x - comp * 0.52, y, z, 'x', r * 1.04, 28); cil(pai, r * 1.0, comp * 0.08, mat, x + comp * 0.46, y, z, 'x', r, 28); cil(pai, r * 0.18, comp * 0.3, M.steel, x + comp * 0.62, y, z, 'x');
    cx(pai, comp * 0.34, r * 0.42, r * 0.7, M.preto, x, y + r * 1.1, z); [-1, 1].forEach(s => cx(pai, comp * 0.7, r * 0.2, r * 0.3, mat, x, y - r * 1.02, z + s * r * 0.7));
  };
  const painel = (pai, x, y, z, h = 1.5) => { // quadro de comando com a frente em +z
    cx(pai, 0.09, h, 0.09, M.dark, x, y + h / 2, z); cx(pai, 0.3, 0.03, 0.26, M.dark, x, y + 0.015, z); cx(pai, 0.44, 0.56, 0.2, M.placa, x, y + h, z);
    cx(pai, 0.3, 0.13, 0.012, M.preto, x, y + h + 0.15, z + 0.105); [M.lanterna, M.pisca, M.green].forEach((m, i) => cil(pai, 0.028, 0.03, m, x - 0.11 + i * 0.11, y + h - 0.02, z + 0.11, 'z')); cil(pai, 0.05, 0.05, M.lanterna, x, y + h - 0.16, z + 0.115, 'z');
    cil(pai, 0.03, 0.12, M.steel, x, y + h + 0.33, z); cil(pai, 0.045, 0.07, M.pisca, x, y + h + 0.42, z);
  };

  /* ---------- Copa e capim: cartoes de folhas com normal arredondada, para a luz modelar o volume ---------- */
  const copa = (n, semente = 3) => {
    let s = semente; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; const pos = []; const nor = []; const uv = [];
    const c = new THREE.Vector3(); const q = new THREE.Quaternion(); const e = new THREE.Euler(); const v = new THREE.Vector3(); const nn = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const y = 1 - (2 * (i + 0.5)) / n; const a = i * 2.39996; const raio = 0.45 + r() * 0.4; const h = Math.sqrt(1 - y * y);
      c.set(Math.cos(a) * h * raio, y * 0.8, Math.sin(a) * h * raio); e.set((r() - 0.5) * 0.9, r() * Math.PI, (r() - 0.5) * 0.7); q.setFromEuler(e); const t = 0.52 + r() * 0.3;
      const cantos = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, w]) => v.set(x * t, w * t * 0.8, 0).applyQuaternion(q).add(c).clone());
      const face = (ids) => ids.forEach(k => { const p = cantos[k]; nn.copy(p).multiplyScalar(0.8).add(c).setY(p.y + 0.35).normalize(); pos.push(p.x, p.y, p.z); nor.push(nn.x, nn.y, nn.z); uv.push([0, 1, 1, 0][k], [0, 0, 1, 1][k]); });
      face([0, 1, 2, 0, 2, 3]); face([0, 2, 1, 0, 3, 2]);
    }
    return montar(pos, nor, uv);
  };
  const montar = (pos, nor, uv) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return g; };
  const capim = () => {
    const pos = []; const nor = []; const uv = [];
    [0, Math.PI / 3, -Math.PI / 3].forEach(a => { const x = Math.cos(a) / 2; const z = Math.sin(a) / 2; const p = [[-x, 0, -z], [x, 0, z], [x, 1, z], [-x, 1, -z]]; [[0, 1, 2, 0, 2, 3], [0, 2, 1, 0, 3, 2]].forEach(ids => ids.forEach(k => { pos.push(...p[k]); nor.push(0, 1, 0); uv.push([0, 1, 1, 0][k], [0, 0, 1, 1][k]); })); });
    return montar(pos, nor, uv);
  };
  const folha = (t, cor = 0xffffff) => new THREE.MeshStandardMaterial({ ...t, color: cor, alphaTest: 0.4, roughness: 0.85, envMapIntensity: 0.6, emissive: 0x7d8a52, emissiveMap: t.map, emissiveIntensity: 0.3 });

  return { M, faixa, cx, cil, perfil, barra, pistao, grupo, por, roda, caminhao, grua, carregadeira, empilhadeira, colheitadeira, motor, painel, copa, capim, folha };
}

/* Recursos visuais comuns as cenas 3D (processo-3d.js e fluxo-3d.js):
   reflexo de ambiente, caixas chanfradas, sombra de contato e qualidade adaptativa. */

/* Ambiente que o metal, o vidro e a pintura refletem. tipo: 'galpao' ou 'campo'. */
export function criarAmbiente(THREE, renderer, tipo) {
  const env = new THREE.Scene();
  const luz = (cor, forca) => new THREE.MeshBasicMaterial({ color: new THREE.Color(cor).multiplyScalar(forca), side: THREE.DoubleSide });
  const painel = (w, h, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m);
  };
  if (tipo === 'galpao') {
    env.add(new THREE.Mesh(new THREE.BoxGeometry(24, 12, 24), new THREE.MeshBasicMaterial({ color: 0x26332c, side: THREE.BackSide })));
    const teto = luz(0xf3f7f2, 3.4);
    [-6, 0, 6].forEach(z => painel(14, 1.1, teto, 0, 5.8, z));
    painel(5, 7, luz(0xffdfb4, 4), 11.5, 1.5, 5);
    painel(16, 4, luz(0xe9efe9, 1.7), 0, 1, 11.5);
    painel(5, 6, luz(0xbfe0d0, 2.2), -11.5, 1.5, -4);
  } else {
    env.add(cupula(THREE, 20, 0x7fa9c4, 0xe6ece4, 0x6d6a4c));
    painel(5, 5, luz(0xfff0d2, 16), 8, 12, 9);
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  const textura = pmrem.fromScene(env, 0.03).texture;
  pmrem.dispose();
  env.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  return textura;
}

/* Ceu em degrade: topo -> horizonte -> chao. No horizonte deve usar a mesma cor da neblina. */
export function cupula(THREE, raio, topo, horizonte, chao) {
  const geo = new THREE.SphereGeometry(raio, 32, 24);
  const pos = geo.attributes.position; const cores = new Float32Array(pos.count * 3);
  const cTopo = new THREE.Color(topo); const cHor = new THREE.Color(horizonte); const cChao = new THREE.Color(chao); const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / raio;
    if (y >= 0) c.copy(cHor).lerp(cTopo, Math.min(1, Math.pow(y, 0.75) * 1.25)); else c.copy(cHor).lerp(cChao, Math.min(1, -y * 5));
    c.toArray(cores, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cores, 3));
  return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, toneMapped: false, depthWrite: false }));
}

/* Caixa com quina chanfrada: a aresta pega luz e o objeto deixa de parecer um bloco cru. */
export function criarChanfro(THREE) {
  const cache = new Map();
  return (w, h, d) => {
    const chave = `${w}|${h}|${d}`;
    if (cache.has(chave)) return cache.get(chave);
    const menor = Math.min(w, h, d); let geo;
    if (menor < 0.05) geo = new THREE.BoxGeometry(w, h, d);
    else {
      const r = Math.min(0.045, menor * 0.14); const x = w / 2 - r; const y = h / 2 - r;
      const forma = new THREE.Shape([new THREE.Vector2(-x, -y), new THREE.Vector2(x, -y), new THREE.Vector2(x, y), new THREE.Vector2(-x, y)]);
      geo = new THREE.ExtrudeGeometry(forma, { depth: d - r * 2, bevelEnabled: true, bevelSize: r, bevelThickness: r, bevelSegments: 2, curveSegments: 1 });
      geo.translate(0, 0, -(d / 2 - r));
    }
    cache.set(chave, geo);
    return geo;
  };
}

/* Sombra de contato: mancha suave no chao, sob maquinas e veiculos. */
export function criarContato(THREE, cor = '0,0,0') {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const img = g.createImageData(128, 128);
  const [r, v, b] = cor.split(',').map(Number);
  for (let i = 0; i < 128 * 128; i++) {
    const borda = n => { const t = Math.min(1, Math.min(n, 127 - n) / 40); return t * t * (3 - 2 * t); };
    img.data.set([r, v, b, 255 * borda(i % 128) * borda(Math.floor(i / 128))], i * 4);
  }
  g.putImageData(img, 0, 0);
  const mapa = new THREE.CanvasTexture(c); const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
  return (pai, w, d, x, y, z, forca = 0.5) => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: mapa, transparent: true, opacity: forca, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.scale.set(w, 1, d); m.position.set(x, y, z); m.renderOrder = 1; pai.add(m);
    return m;
  };
}

/* Mede os quadros e reduz resolucao e sombra se o aparelho nao acompanhar. */
export const LIMITE_MS = 34;
export function criarQualidade(renderer, sol, redimensionar) {
  let soma = 0; let n = 0; let espera = 20; let nivel = 0;
  return ms => {
    if (nivel >= 3 || ms > 1000) return;
    if (espera > 0) { espera--; return; }
    soma += ms; n++;
    if (n < 40) return;
    const media = soma / n; soma = 0; n = 0;
    if (media <= LIMITE_MS) return;
    nivel++; espera = 20;
    renderer.setPixelRatio(Math.max(0.75, renderer.getPixelRatio() * 0.75));
    if (sol.shadow.mapSize.x > 1024) {
      sol.shadow.mapSize.set(1024, 1024);
      if (sol.shadow.map) { sol.shadow.map.dispose(); sol.shadow.map = null; }
    }
    redimensionar();
  };
}

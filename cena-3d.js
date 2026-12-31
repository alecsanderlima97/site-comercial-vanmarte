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
      geo = new THREE.ExtrudeGeometry(forma, { depth: d - r * 2, bevelEnabled: true, bevelSize: r, bevelThickness: r, bevelSegments: 1, curveSegments: 1 });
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

/* Devolve a vez ao navegador entre as etapas da montagem, para a rolagem nao congelar. */
let vezAte = 0;
export const respiro = () => (performance.now() < vezAte ? null
  : new Promise(ok => requestAnimationFrame(() => setTimeout(ok))).then(() => { vezAte = performance.now() + 7; }));

/* Compila os programas e envia as texturas aos poucos, antes do primeiro quadro. */
export async function aquecer(renderer, scene, camera) {
  await renderer.compileAsync(scene, camera);
  for (const p of renderer.info.programs) { await respiro(); p.getUniforms(); } // um por vez: a primeira leitura espera a placa de video
  const texturas = new Set();
  scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => Object.values(m).forEach(t => { if (t?.isTexture && !t.isRenderTargetTexture) texturas.add(t); })); });
  for (const t of texturas) { await respiro(); renderer.initTexture(t); }
  await respiro();
}

/* Qualidade adaptativa. Comeca leve, sobe uma vez se sobrar folga e desce rapido se o aparelho
   nao acompanhar. Parada, a cena roda na metade dos quadros. Devolve true quando deve desenhar. */
export const LIMITE_MS = 22;
export function criarQualidade(renderer, sol, redimensionar, HQ) {
  const dpr = window.devicePixelRatio || 1; const base = Math.min(dpr, HQ ? 1.5 : 2); const mapa = HQ ? 2048 : 1024;
  // razao de pixels, tamanho da sombra, sombra a cada n quadros, desenha a cada n quadros
  const NIVEIS = [[Math.max(base, HQ ? 1.5 : base), mapa, 2, 1], [base, mapa, 2, 1], [base * 0.82, 1024, 2, 1], [base * 0.68, 1024, 3, 1], [base * 0.6, 512, 3, 2]];
  let nivel = 1; let espera = 10; let janela = []; let soma = 0; let conta = 0; let desenhos = 0; let folga = 0; let travado = false; let desenhou = false;
  const aplicar = n => {
    nivel = n; espera = 6; folga = 0; const [razao, sombra] = NIVEIS[n];
    renderer.setPixelRatio(razao);
    if (sol.shadow.mapSize.x !== sombra) { sol.shadow.mapSize.set(sombra, sombra); sol.shadow.map?.dispose(); sol.shadow.map = null; }
    renderer.shadowMap.needsUpdate = true; redimensionar();
  };
  const avaliar = (mediana, parado) => {
    if (mediana > LIMITE_MS) {
      if (nivel === NIVEIS.length - 1) { // nem no minimo melhorou e esta em ~30 qps: e limite do aparelho (economia de energia)
        travado = true; if (mediana > 30 && mediana < 36) aplicar(2);
      } else aplicar(Math.min(NIVEIS.length - 1, nivel + (mediana > 60 ? 2 : 1)));
      if (nivel > 0) folga = -1e9; // ja precisou descer: nao tenta subir de novo
    } else if (!parado && nivel === 1 && NIVEIS[0][0] > NIVEIS[1][0] && ++folga >= 6) aplicar(0);
  };
  renderer.shadowMap.autoUpdate = false; aplicar(1);
  return (ms, parado) => {
    if (espera > 0) espera -= Math.max(1, ms / 40); // quadro lento conta mais: aparelho fraco nao espera segundos
    else if (desenhou && !travado) { // so conta o tempo que vem depois de um quadro desenhado
      janela.push(ms); soma += Math.min(ms, 1000);
      if (janela.length >= 16 || (janela.length >= 3 && soma > 400)) { const m = janela.sort((a, b) => a - b)[janela.length >> 1]; janela = []; soma = 0; avaliar(m, parado); }
    }
    desenhou = conta++ % (parado ? 2 : NIVEIS[nivel][3]) === 0;
    if (!desenhou) return false;
    if (desenhos++ % NIVEIS[nivel][2] === 0) renderer.shadowMap.needsUpdate = true;
    return true;
  };
}

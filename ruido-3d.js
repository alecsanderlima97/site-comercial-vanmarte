/* Ruido e pintura das texturas das cenas 3D (casca, solo, asfalto).
   Este arquivo tambem roda como worker: a conta pixel a pixel fica fora da pagina
   e a rolagem nao trava enquanto a cena e montada. */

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

const mistura = (s, a, b, t) => { s[0] = a[0] + (b[0] - a[0]) * t; s[1] = a[1] + (b[1] - a[1]) * t; s[2] = a[2] + (b[2] - a[2]) * t; };
const passo = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const { camadas, grao } = criarRuido(23);
const { camadas: camadasBorda } = criarRuido(41);

/* Cada pintor recebe os parametros e devolve fn(u, v, saida), que preenche [r, g, b, relevo]. */
const PINTORES = {
  // Casca de tora: fissuras no sentido do comprimento (vertical na imagem) e placas soltas mais claras.
  casca: () => (u, v, s) => {
    const fibra = camadas(u, v, 40, 4, 4); const fissura = camadas(u + 0.3, v, 22, 3, 3); const placa = camadas(u, v + 0.4, 9, 4, 4);
    const f = passo(0.36, 0.56, fissura);
    mistura(s, [84, 66, 51], [150, 128, 104], fibra * 0.75 + f * 0.3);
    const p = passo(0.6, 0.78, placa) * 0.38; const [r, g, b] = s;
    mistura(s, [r, g, b], [186, 163, 133], p);
    const esc = 0.6 + 0.4 * f; s[0] *= esc; s[1] *= esc; s[2] *= esc;
    s[3] = f * 0.7 + fibra * 0.3 - p * 0.15;
  },

  // Tronco de eucalipto em pe: liso, creme e cinza, com tiras de casca soltando e base mais rugosa.
  eucalipto: () => (u, v, s) => {
    const mancha = camadas(u, v, 5, 7, 4); const tira = camadas(u + 0.17, v, 11, 4, 4); const fina = camadas(u, v, 30, 20, 3);
    mistura(s, [168, 164, 142], [222, 210, 186], passo(0.3, 0.7, mancha));
    const t = passo(0.58, 0.68, tira) * 0.85; const [r, g, b] = s;
    mistura(s, [r, g, b], [140, 98, 66], t);
    const base = passo(0.8, 1, v + (mancha - 0.5) * 0.2); const [r2, g2, b2] = s;
    mistura(s, [r2, g2, b2], [92, 70, 52], base * 0.85);
    const e = 0.82 + fina * 0.32; s[0] *= e; s[1] *= e; s[2] *= e;
    s[3] = 0.5 - t * 0.3 + fina * 0.2;
  },

  chao: (escuro, claro, seco, graos) => (u, v, s) => {
    const m = camadas(u, v, 5, 5, 5); const g1 = camadas(u, v, 37, 37, 3) * 0.55 + grao(Math.round(u * 512), Math.round(v * 512)) * 0.45; const sec = camadas(u + 0.5, v + 0.2, 3, 3, 4);
    mistura(s, escuro, claro, passo(0.25, 0.75, m * 0.55 + g1 * 0.45));
    const [r, g, b] = s; mistura(s, [r, g, b], seco, passo(0.5, 0.72, sec) * 0.5);
    const e = 1 - graos / 2 + g1 * graos; s[0] *= e; s[1] *= e; s[2] *= e; s[3] = g1 * 0.7 + m * 0.3;
  },

  // Asfalto com bordas gastas, trilha dos pneus e remendos (as faixas sao desenhadas depois).
  asfalto: () => (u, v, s) => {
    const g1 = camadas(u, v, 120, 30, 2) * 0.4 + grao(Math.round(u * 1024), Math.round(v * 256)) * 0.6; const m = camadas(u, v, 8, 2, 4);
    const c = 50 + g1 * 34 + m * 14; const trilha = Math.exp(-Math.pow((Math.abs(v - 0.5) - 0.24) / 0.07, 2)) * 10;
    const borda = passo(0.44, 0.5, Math.abs(v - 0.5) + (m - 0.5) * 0.03) * 60;
    s[0] = c - trilha + borda; s[1] = c - trilha + borda * 0.82 - 1; s[2] = c - trilha + borda * 0.55 - 3; s[3] = g1;
  },

  // Borda irregular do patio e do acostamento, para a terra se misturar ao pasto.
  borda: (w, h, mx, my) => (u, v, s) => {
    const n = camadasBorda(u, v, Math.round(w / 12), Math.max(2, Math.round(h / 12)), 3) * 1.5;
    s[0] = s[1] = s[2] = Math.min(1, Math.max(0, Math.min(Math.min(u, 1 - u) / mx, Math.min(v, 1 - v) / my) * 1.6 - n * 0.9)) * 255; s[3] = 0;
  }
};

export function pintarPixels({ nome, W, H, args }) {
  const cor = new Uint8ClampedArray(W * H * 4); const relevo = new Uint8ClampedArray(W * H * 4);
  const fn = PINTORES[nome](...args); const s = [0, 0, 0, 0];
  for (let y = 0, k = 0; y < H; y++) for (let x = 0; x < W; x++, k += 4) {
    fn(x / W, y / H, s);
    cor[k] = s[0]; cor[k + 1] = s[1]; cor[k + 2] = s[2]; cor[k + 3] = 255;
    relevo[k] = relevo[k + 1] = relevo[k + 2] = s[3] * 255; relevo[k + 3] = 255;
  }
  return { cor, relevo };
}

if (typeof document === 'undefined') {
  self.onmessage = ({ data }) => { const r = pintarPixels(data); self.postMessage({ id: data.id, ...r }, [r.cor.buffer, r.relevo.buffer]); };
}

/* Fila de pintura no worker. Sem worker (navegador antigo), faz a conta na propria pagina. */
export function criarPintura() {
  let worker = null; let id = 0; const fila = new Map();
  const local = ({ pedido, ok }) => ok(pintarPixels(pedido));
  const desistir = () => { worker = null; const resto = [...fila.values()]; fila.clear(); resto.forEach(local); };
  try {
    worker = new Worker(new URL('./ruido-3d.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => { const item = fila.get(data.id); fila.delete(data.id); item?.ok(data); };
    worker.onerror = desistir;
  } catch (e) { worker = null; }
  return {
    pintar: (nome, W, H, args) => new Promise(ok => {
      const pedido = { id: id++, nome, W, H, args };
      if (!worker) { local({ pedido, ok }); return; }
      fila.set(pedido.id, { pedido, ok }); worker.postMessage(pedido);
    }),
    fechar: () => { worker?.terminate(); worker = null; }
  };
}

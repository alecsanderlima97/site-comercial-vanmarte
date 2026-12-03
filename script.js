document.documentElement.classList.add('js');

const menuButton = document.querySelector('.menu-button');
const nav = document.querySelector('.nav');

menuButton?.addEventListener('click', () => {
  const isOpen = nav.classList.toggle('is-open');
  menuButton.setAttribute('aria-expanded', String(isOpen));
});

document.querySelectorAll('.nav a').forEach(link => link.addEventListener('click', () => {
  nav.classList.remove('is-open');
  menuButton?.setAttribute('aria-expanded', 'false');
}));

const phoneInput = document.querySelector('input[name="telefone"]');
phoneInput?.addEventListener('input', event => {
  const digits = event.target.value.replace(/\D/g, '').slice(0, 11);
  event.target.value = digits.length <= 10
    ? digits.replace(/(\d{2})(\d)/, '($1) $2').replace(/(\d{4})(\d)/, '$1-$2')
    : digits.replace(/(\d{2})(\d)/, '($1) $2').replace(/(\d{5})(\d)/, '$1-$2');
});

document.querySelector('#quoteForm')?.addEventListener('submit', event => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const lines = [
    'Olá, Vanmarte! Gostaria de solicitar um orçamento.',
    '',
    `Nome: ${data.get('nome')}`,
    `WhatsApp: ${data.get('telefone')}`,
    `Empresa: ${data.get('empresa') || 'Não informado'}`,
    `Cidade: ${data.get('cidade')}`,
    `Produto: ${data.get('produto')}`,
    `Quantidade: ${data.get('quantidade') || 'Não informada'}`,
    `Medidas e detalhes: ${data.get('detalhes')}`
  ];
  window.open(`https://wa.me/5515996297072?text=${encodeURIComponent(lines.join('\n'))}`, '_blank', 'noopener');
});

const carousel = document.querySelector('[data-carousel]');
if (carousel) {
  const slides = Array.from(carousel.querySelectorAll('.gallery-item'));
  const dots = carousel.querySelector('.gallery-dots');
  let index = 0;
  let timer;

  const showSlide = nextIndex => {
    index = (nextIndex + slides.length) % slides.length;
    slides.forEach((slide, slideIndex) => slide.classList.toggle('is-active', slideIndex === index));
    dots.querySelectorAll('button').forEach((dot, dotIndex) => {
      dot.classList.toggle('is-active', dotIndex === index);
      dot.setAttribute('aria-selected', String(dotIndex === index));
    });
  };

  slides.forEach((_, slideIndex) => {
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.setAttribute('role', 'tab');
    dot.setAttribute('aria-label', `Ver imagem ${slideIndex + 1}`);
    dot.addEventListener('click', () => showSlide(slideIndex));
    dots.append(dot);
  });

  carousel.querySelector('.gallery-prev').addEventListener('click', () => showSlide(index - 1));
  carousel.querySelector('.gallery-next').addEventListener('click', () => showSlide(index + 1));
  const stop = () => window.clearInterval(timer);
  const start = () => { stop(); timer = window.setInterval(() => showSlide(index + 1), 6500); };
  carousel.addEventListener('mouseenter', stop);
  carousel.addEventListener('mouseleave', start);
  carousel.addEventListener('focusin', stop);
  carousel.addEventListener('focusout', start);
  showSlide(0);
  start();
}

const revealItems = document.querySelectorAll('.intro,.products,.product-showcase,.visual-gallery,.service-band,.quote-section,.location-section,.about');
revealItems.forEach(item => item.classList.add('scroll-reveal'));

if ('IntersectionObserver' in window) {
  const revealObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        revealObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px' });
  revealItems.forEach(item => revealObserver.observe(item));
} else {
  revealItems.forEach(item => item.classList.add('is-visible'));
}

/* ===== Animacoes imersivas ===== */
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const lerp = (a, b, t) => a + (b - a) * t;

const fitCanvas = (canvas, ctx) => {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const { width, height } = canvas.getBoundingClientRect();
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { width, height };
};

const watchVisibility = (el, onChange) => {
  if (!('IntersectionObserver' in window)) { onChange(true); return; }
  new IntersectionObserver(([entry]) => onChange(entry.isIntersecting), { rootMargin: '100px' }).observe(el);
};

/* Barra de leitura + parallax do hero */
const topbar = document.querySelector('.topbar');
const heroImage = document.querySelector('.hero-image');
const scrollHandlers = [];
let scrollQueued = false;
const runScroll = () => {
  scrollQueued = false;
  const max = document.documentElement.scrollHeight - window.innerHeight;
  topbar?.style.setProperty('--read', max > 0 ? (window.scrollY / max).toFixed(4) : 0);
  if (heroImage && !reduceMotion && window.scrollY < window.innerHeight * 1.2) {
    heroImage.style.setProperty('--hero-shift', `${(window.scrollY * 0.28).toFixed(1)}px`);
  }
  scrollHandlers.forEach(fn => fn());
};
const queueScroll = () => { if (!scrollQueued) { scrollQueued = true; requestAnimationFrame(runScroll); } };
window.addEventListener('scroll', queueScroll, { passive: true });
window.addEventListener('resize', queueScroll);

/* Floresta: lente que revela a folhagem + particulas que fogem do cursor */
const forest = document.querySelector('[data-forest]');
if (forest) {
  const canvas = forest.querySelector('.forest-particles');
  const ctx = canvas.getContext('2d');
  let size = { width: 0, height: 0 };
  let visible = false;
  let raf = 0;
  let lastPointer = -Infinity;
  const lens = { x: 0.5, y: 0.45, tx: 0.5, ty: 0.45, r: 0, tr: 0 };
  const motes = [];

  const resize = () => {
    size = fitCanvas(canvas, ctx);
    const count = reduceMotion ? 0 : Math.round(clamp(size.width / 14, 40, 110));
    motes.length = 0;
    for (let i = 0; i < count; i++) {
      motes.push({ x: Math.random() * size.width, y: Math.random() * size.height, vx: 0, vy: 0,
        s: Math.random() * 2.2 + 0.6, drift: Math.random() * Math.PI * 2, a: Math.random() * 0.5 + 0.25 });
    }
  };

  const setPointer = event => {
    const rect = forest.getBoundingClientRect();
    lens.tx = (event.clientX - rect.left) / rect.width;
    lens.ty = (event.clientY - rect.top) / rect.height;
    lens.tr = clamp(rect.width * 0.14, 110, 190);
    lastPointer = performance.now();
  };
  forest.addEventListener('pointermove', setPointer);
  forest.addEventListener('pointerdown', setPointer);
  forest.addEventListener('pointerleave', () => { lens.tr = 0; lastPointer = -Infinity; });

  const frame = now => {
    raf = visible ? requestAnimationFrame(frame) : 0;
    const idle = now - lastPointer > 2600;
    if (idle) {
      const t = now / 1000;
      lens.tx = 0.62 + Math.sin(t * 0.45) * 0.22;
      lens.ty = 0.42 + Math.sin(t * 0.7) * 0.16;
      lens.tr = clamp(size.width * 0.11, 90, 160);
    }
    lens.x = lerp(lens.x, lens.tx, 0.12);
    lens.y = lerp(lens.y, lens.ty, 0.12);
    lens.r = lerp(lens.r, lens.tr, 0.1);
    const px = (lens.x - 0.5) * -24;
    const py = (lens.y - 0.5) * -16;
    forest.style.setProperty('--x', `${(lens.x * 100).toFixed(2)}%`);
    forest.style.setProperty('--y', `${(lens.y * 100).toFixed(2)}%`);
    forest.style.setProperty('--r', `${lens.r.toFixed(1)}px`);
    forest.style.setProperty('--ring-o', clamp(lens.r / 120, 0, 1).toFixed(2));
    forest.style.setProperty('--px', `${px.toFixed(1)}px`);
    forest.style.setProperty('--py', `${py.toFixed(1)}px`);

    ctx.clearRect(0, 0, size.width, size.height);
    const cx = lens.x * size.width;
    const cy = lens.y * size.height;
    const push = lens.r * 1.25;
    for (const m of motes) {
      m.drift += 0.01;
      m.vx += Math.cos(m.drift) * 0.012;
      m.vy -= 0.006;
      const dx = m.x - cx; const dy = m.y - cy;
      const dist = Math.hypot(dx, dy) || 1;
      if (dist < push) { const f = (1 - dist / push) * 0.9; m.vx += (dx / dist) * f; m.vy += (dy / dist) * f; }
      m.vx *= 0.93; m.vy *= 0.93;
      m.x += m.vx; m.y += m.vy;
      if (m.y < -10) { m.y = size.height + 10; m.x = Math.random() * size.width; }
      if (m.x < -10) m.x = size.width + 10; else if (m.x > size.width + 10) m.x = -10;
      ctx.globalAlpha = m.a;
      ctx.fillStyle = m.s > 2 ? '#f2c27f' : '#eaf3d8';
      ctx.beginPath(); ctx.arc(m.x, m.y, m.s, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  };

  resize();
  window.addEventListener('resize', resize);
  watchVisibility(forest, isVisible => {
    visible = isVisible;
    if (visible && !raf) raf = requestAnimationFrame(frame);
  });
  scrollHandlers.push(() => {
    if (!visible || reduceMotion) return;
    const rect = forest.getBoundingClientRect();
    const rel = (rect.top + rect.height / 2 - window.innerHeight / 2) / window.innerHeight;
    forest.style.setProperty('--fy', `${(rel * 40).toFixed(1)}px`);
  });
}

/* Serra: a tora avanca com o scroll, a lamina gira e solta serragem */
const sawScene = document.querySelector('[data-saw]');
if (sawScene) {
  const stage = sawScene.querySelector('.saw-stage');
  const log = sawScene.querySelector('.saw-log');
  const blade = sawScene.querySelector('.saw-blade');
  const teeth = blade.querySelector('.saw-teeth');
  const canvas = sawScene.querySelector('.saw-dust');
  const ctx = canvas.getContext('2d');
  const readout = sawScene.querySelector('[data-saw-readout]');
  const hud = sawScene.querySelector('.saw-hud');
  const steps = Array.from(sawScene.querySelectorAll('.saw-steps li'));

  const toothCount = 32;
  let teethPath = '';
  for (let i = 0; i < toothCount; i++) {
    const a = (i / toothCount) * Math.PI * 2;
    const b = ((i + 0.55) / toothCount) * Math.PI * 2;
    const c = ((i + 1) / toothCount) * Math.PI * 2;
    const pt = (ang, r) => `${(100 + Math.cos(ang) * r).toFixed(2)} ${(100 + Math.sin(ang) * r).toFixed(2)}`;
    teethPath += `M${pt(a, 80)} L${pt(b, 97)} L${pt(c, 84)} Z `;
  }
  teeth.innerHTML = `<path d="${teethPath}" fill="#9aa4a1"/>`;

  let geo = { w: 0, h: 0, bladeX: 0, logW: 0, logH: 0, logTop: 0, blade: 0 };
  let size = { width: 0, height: 0 };
  let progress = reduceMotion ? 1 : 0;
  let lastCut = 0;
  let cutSpeed = 0;
  let angle = 0;
  let visible = false;
  let raf = 0;
  let last = performance.now();
  const dust = [];

  const measure = () => {
    const w = stage.clientWidth; const h = stage.clientHeight;
    const logH = h * (window.innerWidth <= 760 ? 0.2 : 0.24);
    const bladeD = Math.min(logH * 2.15, w * 0.42, h * 0.8);
    geo = { w, h, bladeX: w * 0.42, logW: log.offsetWidth, logH, logTop: h / 2 - logH / 2, blade: bladeD };
    stage.style.setProperty('--blade', `${bladeD.toFixed(1)}px`);
    size = fitCanvas(canvas, ctx);
    render();
  };

  const render = () => {
    const travel = clamp(progress / 0.82, 0, 1);
    const startX = geo.bladeX + geo.blade * 0.56;
    const endX = geo.bladeX - geo.logW - geo.blade * 0.62;
    const logX = lerp(startX, endX, travel);
    const cut = clamp(geo.bladeX - logX, 0, geo.logW);
    const split = clamp((progress - 0.84) / 0.12, 0, 1);
    log.style.setProperty('--log-x', `${logX.toFixed(1)}px`);
    log.style.setProperty('--cut', `${cut.toFixed(1)}px`);
    log.style.setProperty('--split', split.toFixed(3));
    const pct = Math.round((cut / (geo.logW || 1)) * 100);
    readout.textContent = `${pct}%`;
    hud.style.setProperty('--p', (pct / 100).toFixed(3));
    const active = progress < 0.3 ? 0 : progress < 0.84 ? 1 : 2;
    steps.forEach((step, i) => step.classList.toggle('is-active', i === active));
    const cutting = cut > 0 && cut < geo.logW;
    cutSpeed = Math.max(cutSpeed, cutting ? Math.abs(cut - lastCut) : 0);
    lastCut = cut;
  };

  const updateProgress = () => {
    if (reduceMotion) return;
    const rect = sawScene.getBoundingClientRect();
    const total = rect.height - window.innerHeight;
    progress = clamp(-rect.top / (total || 1), 0, 1);
    render();
  };

  const frame = now => {
    raf = visible ? requestAnimationFrame(frame) : 0;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    const cutting = lastCut > 0 && lastCut < geo.logW;
    const spin = 140 + (cutting ? 420 : 0) + cutSpeed * 90;
    angle = (angle + spin * dt) % 360;
    blade.style.setProperty('--angle', `${angle.toFixed(1)}deg`);

    if (cutting && cutSpeed > 0.2 && dust.length < 420) {
      const amount = Math.min(Math.round(cutSpeed * 1.6), 26);
      const r = geo.blade * 0.47;
      const half = geo.logH / 2;
      const ox = geo.bladeX + Math.sqrt(Math.max(r * r - half * half, 0));
      const oy = geo.logTop + 2;
      for (let i = 0; i < amount; i++) {
        dust.push({ x: ox + (Math.random() - 0.5) * 10, y: oy, vx: 90 + Math.random() * 240, vy: -(120 + Math.random() * 260),
          life: 0, max: 0.7 + Math.random() * 0.9, s: Math.random() * 2.4 + 0.8,
          c: Math.random() > 0.35 ? '#e8b874' : '#f7dcae' });
      }
    }
    cutSpeed *= 0.86;

    ctx.clearRect(0, 0, size.width, size.height);
    for (let i = dust.length - 1; i >= 0; i--) {
      const d = dust[i];
      d.life += dt;
      if (d.life > d.max) { dust.splice(i, 1); continue; }
      d.vy += 520 * dt; d.vx *= 0.985;
      d.x += d.vx * dt; d.y += d.vy * dt;
      ctx.globalAlpha = 1 - d.life / d.max;
      ctx.fillStyle = d.c;
      ctx.fillRect(d.x, d.y, d.s, d.s);
    }
    ctx.globalAlpha = 1;
  };

  measure();
  updateProgress();
  window.addEventListener('resize', measure);
  scrollHandlers.push(updateProgress);
  if (!reduceMotion) {
    watchVisibility(stage, isVisible => {
      visible = isVisible;
      if (visible && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
    });
  }
}

/* Cards com inclinacao 3D seguindo o cursor */
if (finePointer && !reduceMotion) {
  document.querySelectorAll('.product-card').forEach(card => {
    card.addEventListener('pointermove', event => {
      const rect = card.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width;
      const y = (event.clientY - rect.top) / rect.height;
      card.classList.add('is-tilting');
      card.style.setProperty('--ry', `${((x - 0.5) * 10).toFixed(2)}deg`);
      card.style.setProperty('--rx', `${((0.5 - y) * 8).toFixed(2)}deg`);
      card.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
      card.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
    });
    card.addEventListener('pointerleave', () => card.classList.remove('is-tilting'));
  });
}

runScroll();

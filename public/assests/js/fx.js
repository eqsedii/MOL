// Visual effects. Everything here is skipped for people who prefer reduced motion.
export const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

export function ripple(e) {
  const t = e.target.closest(".od,.btn"); if (!t || reduced || t.disabled) return;
  const r = t.getBoundingClientRect(), d = Math.max(r.width, r.height), s = document.createElement("span");
  s.className = "rp"; s.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
  t.appendChild(s); setTimeout(() => s.remove(), 650);
}
addEventListener("pointerdown", ripple, { passive: true });

export function countUp(el, to, { from = 0, ms = 900, fmt = (v) => Math.round(v).toLocaleString() } = {}) {
  if (reduced) { el.textContent = fmt(to); return; }
  const t0 = performance.now();
  const step = (t) => { const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3); el.textContent = fmt(from + (to - from) * e); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

let cv, cx, parts = [], raf;
export function confetti(x = innerWidth / 2, y = innerHeight / 3, n = 110) {
  if (reduced) return;
  if (!cv) { cv = document.createElement("canvas"); cv.id = "fx"; document.body.appendChild(cv); cx = cv.getContext("2d"); }
  cv.width = innerWidth * devicePixelRatio; cv.height = innerHeight * devicePixelRatio; cx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  const cols = ["#f5a623", "#ffd36b", "#fff", "#c9d1dc", "#2bd67b"];
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = 4 + Math.random() * 9;
    parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 5, g: 0.25 + Math.random() * 0.15, s: 4 + Math.random() * 6, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, c: cols[i % cols.length], life: 0 });
  }
  if (!raf) raf = requestAnimationFrame(loop);
}
function loop() {
  cx.clearRect(0, 0, innerWidth, innerHeight);
  parts = parts.filter((p) => p.life < 110 && p.y < innerHeight + 30);
  for (const p of parts) { p.life++; p.vy += p.g; p.x += p.vx; p.y += p.vy; p.vx *= 0.99; p.r += p.vr; cx.save(); cx.translate(p.x, p.y); cx.rotate(p.r); cx.globalAlpha = Math.max(0, 1 - p.life / 110); cx.fillStyle = p.c; cx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); cx.restore(); }
  raf = parts.length ? requestAnimationFrame(loop) : (cx.clearRect(0, 0, innerWidth, innerHeight), null);
}

export function reveal(root = document) {
  const els = [...root.querySelectorAll(".reveal:not(.in)")];
  if (reduced || !("IntersectionObserver" in window)) return els.forEach((e) => e.classList.add("in"));
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: 0.12 });
  els.forEach((e) => io.observe(e));
}

/** drifting gold dust behind the hero */
export function dust(canvas) {
  if (reduced || !canvas) return;
  const c = canvas.getContext("2d"); let w, h, dots = [], run = true;
  const size = () => { w = canvas.width = canvas.clientWidth; h = canvas.height = canvas.clientHeight; };
  size(); addEventListener("resize", size);
  for (let i = 0; i < 38; i++) dots.push({ x: Math.random() * 1000, y: Math.random() * 1000, r: 0.6 + Math.random() * 1.6, v: 0.15 + Math.random() * 0.45, a: Math.random() * 6.28 });
  document.addEventListener("visibilitychange", () => { run = !document.hidden; if (run) tick(); });
  function tick() {
    if (!run) return; c.clearRect(0, 0, w, h);
    for (const d of dots) { d.y -= d.v; d.a += 0.02; if (d.y < -4) { d.y = h + 4; d.x = Math.random() * w; } const x = (d.x % w) + Math.sin(d.a) * 8; c.beginPath(); c.fillStyle = `rgba(255,${190 + Math.sin(d.a) * 30 | 0},90,${0.25 + Math.sin(d.a) * 0.2})`; c.arc(x, d.y, d.r, 0, 6.283); c.fill(); }
    requestAnimationFrame(tick);
  }
  tick();
}

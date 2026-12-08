/* Cinematic quant line chart for the hero.
   A synthetic price series draws itself, then keeps streaming.
   Overlays: 20-period moving average, ±2σ band, live stats (return, σ, Sharpe, z). */
(() => {
  const cv = document.getElementById('chart');
  if (!cv) return;
  const ctx = cv.getContext('2d');
  const stats = {
    ret: document.getElementById('s-ret'), vol: document.getElementById('s-vol'),
    sh: document.getElementById('s-sh'), z: document.getElementById('s-z'), px: document.getElementById('s-px')
  };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const RED = '#FF0B0B', N = 220, W = 20;

  // geometric random walk with gentle drift and volatility regimes
  let p = 100, vol = 0.012;
  const series = [];
  const step = () => {
    if (Math.random() < 0.02) vol = 0.006 + Math.random() * 0.016;
    p *= Math.exp(0.0006 + vol * gauss());
    return p;
  };
  function gauss() { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  for (let i = 0; i < N + W; i++) series.push(step());

  let dpr = 1, w = 0, h = 0;
  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    w = cv.clientWidth; h = cv.clientHeight;
    cv.width = w * dpr; cv.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  addEventListener('resize', () => { resize(); if (reduce) render(); });
  resize();

  const ease = t => 1 - Math.pow(1 - t, 3);
  let drawn = reduce ? 1 : 0;           // 0..1 progress of the intro draw
  let shift = 0;                         // sub-step scroll for streaming
  let last = performance.now();
  let sLo = null, sHi = null;

  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    if (drawn < 1) drawn = Math.min(1, drawn + dt / 3.2);
    else if (!reduce) {
      shift += dt * 2.2;                 // new point roughly every 0.45s
      while (shift >= 1) { shift -= 1; series.push(step()); series.shift(); }
    }
    render();
    if (!reduce) requestAnimationFrame(frame);
  }

  function render() {
    ctx.clearRect(0, 0, w, h);
    const vis = series.slice(W);         // points on screen; first W only seed the MA
    const ma = [], up = [], dn = [];
    for (let i = 0; i < vis.length; i++) {
      const win = series.slice(i + 1, i + W + 1);
      const m = win.reduce((a, b) => a + b, 0) / W;
      const sd = Math.sqrt(win.reduce((a, b) => a + (b - m) ** 2, 0) / W);
      ma.push(m); up.push(m + 2 * sd); dn.push(m - 2 * sd);
    }
    const tLo = Math.min(...dn, ...vis), tHi = Math.max(...up, ...vis);
    if (sLo === null || reduce) { sLo = tLo; sHi = tHi; }
    sLo += (tLo - sLo) * 0.06; sHi += (tHi - sHi) * 0.06;   // ease the y-scale so streaming doesn't jump
    const lo = sLo, hi = sHi;
    const pad = 0.12;
    const x = i => ((i - shift) / (vis.length - 1)) * w;
    const y = v => h - ((v - lo) / (hi - lo)) * h * (1 - 2 * pad) - h * pad;
    const count = Math.max(2, Math.floor(ease(drawn) * vis.length));

    // faint horizontal grid
    ctx.strokeStyle = 'rgba(255,255,255,0.04)'; ctx.lineWidth = 1;
    for (let g = 1; g < 5; g++) { const gy = Math.round((h / 5) * g) + 0.5; ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke(); }

    // ±2σ band
    ctx.beginPath();
    for (let i = 0; i < count; i++) ctx.lineTo(x(i), y(up[i]));
    for (let i = count - 1; i >= 0; i--) ctx.lineTo(x(i), y(dn[i]));
    ctx.closePath(); ctx.fillStyle = 'rgba(255,255,255,0.035)'; ctx.fill();

    // moving average (dashed)
    ctx.setLineDash([4, 6]); ctx.strokeStyle = 'rgba(242,242,242,0.35)'; ctx.lineWidth = 1;
    ctx.beginPath(); for (let i = 0; i < count; i++) ctx.lineTo(x(i), y(ma[i])); ctx.stroke();
    ctx.setLineDash([]);

    // area under price
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(255,11,11,0.18)'); grad.addColorStop(1, 'rgba(255,11,11,0)');
    ctx.beginPath(); ctx.moveTo(x(0), h);
    for (let i = 0; i < count; i++) ctx.lineTo(x(i), y(vis[i]));
    ctx.lineTo(x(count - 1), h); ctx.closePath(); ctx.fillStyle = grad; ctx.fill();

    // price line with glow
    ctx.save();
    ctx.shadowColor = 'rgba(255,11,11,0.8)'; ctx.shadowBlur = 12;
    ctx.strokeStyle = RED; ctx.lineWidth = 1.8; ctx.lineJoin = 'round';
    ctx.beginPath(); for (let i = 0; i < count; i++) ctx.lineTo(x(i), y(vis[i])); ctx.stroke();
    ctx.restore();

    // head marker + crosshair
    const hx = x(count - 1), hy = y(vis[count - 1]);
    ctx.strokeStyle = 'rgba(255,11,11,0.35)'; ctx.setLineDash([2, 4]);
    ctx.beginPath(); ctx.moveTo(0, hy); ctx.lineTo(w, hy); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = RED; ctx.beginPath(); ctx.arc(hx, hy, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,11,11,0.4)'; ctx.beginPath(); ctx.arc(hx, hy, 8 + 3 * Math.sin(performance.now() / 300), 0, Math.PI * 2); ctx.stroke();

    // stats on the visible window up to the head
    const seg = vis.slice(0, count);
    const r = []; for (let i = 1; i < seg.length; i++) r.push(Math.log(seg[i] / seg[i - 1]));
    const mu = r.reduce((a, b) => a + b, 0) / (r.length || 1);
    const sd = Math.sqrt(r.reduce((a, b) => a + (b - mu) ** 2, 0) / (r.length || 1)) || 1e-9;
    const z = (seg[seg.length - 1] - ma[count - 1]) / ((up[count - 1] - ma[count - 1]) / 2 || 1e-9);
    const total = seg[seg.length - 1] / seg[0] - 1;
    if (stats.px) stats.px.textContent = seg[seg.length - 1].toFixed(2);
    if (stats.ret) stats.ret.textContent = (total >= 0 ? '+' : '') + (total * 100).toFixed(1) + '%';
    if (stats.vol) stats.vol.textContent = (sd * Math.sqrt(252) * 100).toFixed(1) + '%';
    if (stats.sh) stats.sh.textContent = (mu / sd * Math.sqrt(252)).toFixed(2);
    if (stats.z) stats.z.textContent = (z >= 0 ? '+' : '') + z.toFixed(2) + 'σ';
  }

  // start when visible
  new IntersectionObserver(([e], o) => { if (e.isIntersecting) { o.disconnect(); last = performance.now(); requestAnimationFrame(frame); } }).observe(cv);
  if (reduce) render();
})();

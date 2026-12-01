/* Member 5 effects: 土 assembling from grains of earth (canvas.dustform) and a falling ginkgo leaf (CSS). */
(() => {
  const PAL = ['#6b4f33', '#8a6a45', '#a8814f', '#c9a24a', '#e0c07a', '#5a4030'];
  const ease = t => 1 - Math.pow(1 - t, 3);
  function run(cv) {
    const W = cv.width, H = cv.height, ctx = cv.getContext('2d'), img = new Image();
    const finalImg = cv.parentElement.querySelector('.dustform-final');
    if (finalImg) finalImg.classList.remove('on');
    cv.style.opacity = 1;
    img.onload = () => {
      const o = document.createElement('canvas'); o.width = W; o.height = H; const oc = o.getContext('2d');
      const s = Math.min(W / img.width, H / img.height) * 0.92, iw = img.width * s, ih = img.height * s;
      oc.drawImage(img, (W - iw) / 2, (H - ih) / 2, iw, ih);
      let d; try { d = oc.getImageData(0, 0, W, H).data; } catch (e) { if (finalImg) finalImg.classList.add('on'); cv.style.opacity = 0; return; }   // file:// taints the canvas: just show the glyph
      const pts = [], STEP = 5;
      for (let y = 0; y < H; y += STEP) for (let x = 0; x < W; x += STEP) if (d[(y * W + x) * 4 + 3] > 120) pts.push([x, y]);
      const P = pts.map(([tx, ty]) => {             // every grain starts in a low heap of earth and rises into the stroke
        const a = Math.random() * Math.PI, r = Math.random() * W * 0.45;
        return { sx: W / 2 + Math.cos(a) * r * (Math.random() < .5 ? -1 : 1), sy: H - 10 - Math.random() * 60 * (1 - r / (W * 0.45)),
                 tx: tx + (Math.random() - .5) * 2, ty: ty + (Math.random() - .5) * 2, dl: Math.random() * 0.9 + (H - ty) / H * 0.5,
                 c: PAL[(Math.random() * PAL.length) | 0], z: 1.2 + Math.random() * 2.2 };
      });
      const T = 3.4, t0 = performance.now();
      const frame = now => {
        if (!cv.closest('.scene').classList.contains('is-active')) return;
        const t = (now - t0) / 1000; ctx.clearRect(0, 0, W, H);
        for (const p of P) {
          const k = ease(Math.max(0, Math.min(1, (t - p.dl) / (T - 1.4))));
          const x = p.sx + (p.tx - p.sx) * k, y = p.sy + (p.ty - p.sy) * k - Math.sin(k * Math.PI) * 60;
          ctx.fillStyle = p.c; ctx.fillRect(x, y, p.z, p.z);
        }
        if (t < T + 0.2) requestAnimationFrame(frame);
        else { if (finalImg) finalImg.classList.add('on'); cv.style.transition = 'opacity 1.6s'; cv.style.opacity = 0; }
      };
      requestAnimationFrame(frame);
    };
    img.src = cv.dataset.src;
  }
  document.addEventListener('deck:scene', e => {
    const sc = e.detail.scene;
    sc.querySelectorAll('canvas.dustform').forEach(cv => { cv.style.transition = 'none'; setTimeout(() => run(cv), +(cv.dataset.delay || 0)); });
  });
})();

/* 土 → تُراب: grains rise into 土, hold, then flow into the Arabic word (canvas.morph). */
(() => {
  const PAL = ['#d9b25e', '#e8c77e', '#f2d899', '#c9a24a', '#b8904a'];
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const sample = (draw, W, H, step) => { const o = document.createElement('canvas'); o.width = W; o.height = H; const c = o.getContext('2d'); draw(c);
    const d = c.getImageData(0, 0, W, H).data, pts = []; for (let y = 0; y < H; y += step) for (let x = 0; x < W; x += step) if (d[(y * W + x) * 4 + 3] > 120) pts.push([x, y]); return pts; };
  const fit = (pts, n) => { const out = []; for (let i = 0; i < n; i++) out.push(pts[Math.floor(i * pts.length / n)]); return out.sort(() => Math.random() - .5); };
  async function run(cv) {
    const W = cv.width, H = cv.height, ctx = cv.getContext('2d');
    const img = await new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.src = cv.dataset.src; });
    try { await document.fonts.load(`700 200px "Scheherazade New"`, cv.dataset.text); } catch (e) {}
    let A, B;
    try {
      A = sample(c => { const s = Math.min(W * .6 / img.width, H * .95 / img.height); c.drawImage(img, W * .5 - img.width * s / 2, H * .5 - img.height * s / 2, img.width * s, img.height * s); }, W, H, 3);
      B = sample(c => { c.fillStyle = '#000'; c.font = `700 ${H * .6}px "Scheherazade New", serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.direction = 'rtl'; c.fillText(cv.dataset.text, W / 2, H * .52); }, W, H, 3);
    } catch (e) { return; }
    const N = Math.max(A.length, B.length); A = fit(A, N); B = fit(B, N);
    const P = A.map((a, i) => ({ sx: W / 2 + (Math.random() - .5) * W * .9, sy: H + 20 + Math.random() * 80, a, b: B[i], d: Math.random() * .7, c: PAL[(Math.random() * PAL.length) | 0], z: 2 + Math.random() * 2.2 }));
    const t0 = performance.now(), T1 = 2.6, HOLD = 1.4, T2 = 2.2;
    const frame = now => {
      if (!cv.closest('.scene').classList.contains('is-active')) return;
      const t = (now - t0) / 1000; ctx.clearRect(0, 0, W, H);
      for (const p of P) {
        let x, y;
        if (t < T1 + HOLD) { const k = ease(Math.max(0, Math.min(1, (t - p.d) / (T1 - .7)))); x = p.sx + (p.a[0] - p.sx) * k; y = p.sy + (p.a[1] - p.sy) * k; }
        else { const k = ease(Math.max(0, Math.min(1, (t - T1 - HOLD - p.d * .5) / (T2 - .4)))); const mx = (p.a[0] + p.b[0]) / 2, my = Math.min(p.a[1], p.b[1]) - 60 - p.d * 80;
          x = (1 - k) * (1 - k) * p.a[0] + 2 * (1 - k) * k * mx + k * k * p.b[0]; y = (1 - k) * (1 - k) * p.a[1] + 2 * (1 - k) * k * my + k * k * p.b[1]; }
        ctx.fillStyle = p.c; ctx.fillRect(x, y, p.z, p.z);
      }
      if (t < T1 + HOLD + T2 + .6) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
  document.addEventListener('deck:scene', e => e.detail.scene.querySelectorAll('canvas.morph').forEach(cv => setTimeout(() => run(cv), +(cv.dataset.delay || 0))));
})();

/* Floating gold dust (canvas.motes): slow particles drifting upward, for the finale. */
(() => {
  function run(cv) {
    const W = cv.width, H = cv.height, ctx = cv.getContext('2d');
    const M = Array.from({ length: 140 }, () => ({ x: Math.random() * W, y: Math.random() * H, r: .6 + Math.random() * 2.4, v: .15 + Math.random() * .5, w: Math.random() * 6.28, a: .25 + Math.random() * .6 }));
    const frame = () => {
      if (!cv.closest('.scene').classList.contains('is-active')) return;
      ctx.clearRect(0, 0, W, H);
      for (const m of M) { m.y -= m.v; m.w += .01; m.x += Math.sin(m.w) * .3; if (m.y < -10) { m.y = H + 10; m.x = Math.random() * W; }
        ctx.globalAlpha = m.a; ctx.fillStyle = '#e6c779'; ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, 6.28); ctx.fill(); }
      ctx.globalAlpha = 1; requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
  document.addEventListener('deck:scene', e => e.detail.scene.querySelectorAll('canvas.motes').forEach(run));
})();

/* Drifting sand (canvas.sand): grains blown across the ground, thicker near the bottom, with soft gusts. */
(() => {
  const COL = ['#c9a24a', '#e6c779', '#b5803f', '#d9b25e', '#8a6a45'];
  function run(cv) {
    const W = cv.width, H = cv.height, ctx = cv.getContext('2d');
    const mk = () => { const y = H * (0.55 + Math.pow(Math.random(), 0.6) * 0.45);
      return { x: Math.random() * W, y, vx: 1.2 + Math.random() * 3.2 * (y / H), vy: -0.2 + Math.random() * 0.4, r: 1 + Math.random() * 2.6, a: 0.35 + Math.random() * 0.55, c: COL[(Math.random() * COL.length) | 0], w: Math.random() * 6.28 }; };
    const P = Array.from({ length: 900 }, mk);
    const S = Array.from({ length: 14 }, () => ({ x: Math.random() * W, y: H * (0.68 + Math.random() * 0.3), l: 160 + Math.random() * 260, v: 4 + Math.random() * 4, a: 0.05 + Math.random() * 0.08 }));
    let t = 0;
    const frame = () => {
      if (!cv.closest('.scene').classList.contains('is-active')) return;
      t += 0.016; const gust = 1 + 0.6 * Math.sin(t * 0.7) + 0.3 * Math.sin(t * 2.3);
      ctx.clearRect(0, 0, W, H);
      for (const q of S) {                                    // soft sand streaks carried by the wind
        q.x += q.v * gust; if (q.x - q.l > W) { q.x = -20; q.y = H * (0.68 + Math.random() * 0.3); }
        const g = ctx.createLinearGradient(q.x - q.l, 0, q.x, 0); g.addColorStop(0, 'rgba(217,178,94,0)'); g.addColorStop(1, `rgba(217,178,94,${q.a})`);
        ctx.fillStyle = g; ctx.fillRect(q.x - q.l, q.y, q.l, 3 + q.a * 30);
      }
      for (const p of P) {
        p.w += 0.05; p.x += p.vx * gust; p.y += p.vy + Math.sin(p.w) * 0.35;
        if (p.x > W + 10 || p.y < H * 0.45 || p.y > H + 10) { Object.assign(p, mk()); p.x = -10; }
        ctx.globalAlpha = p.a; ctx.fillStyle = p.c;
        ctx.fillRect(p.x, p.y, p.r * (1.6 + gust), p.r);      // stretched a little along the wind
      }
      ctx.globalAlpha = 1; requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
  document.addEventListener('deck:scene', e => e.detail.scene.querySelectorAll('canvas.sand').forEach(run));
})();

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

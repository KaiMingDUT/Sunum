/* 土 · Cinematic deck engine — no dependencies, works from file:// */
(() => {
  const stage = document.getElementById('stage');
  const scenes = [...document.querySelectorAll('.scene')];
  const N = scenes.length;
  let cur = -1, step = 0, busy = false;

  // ---------- 16:9 fit
  const fit = () => {
    const s = Math.min(innerWidth / 1920, innerHeight / 1080);
    stage.style.transform = `translate(-50%,-50%) scale(${s})`;
  };
  addEventListener('resize', fit); fit();

  // ---------- Safari / iOS: VP9 alpha unsupported -> use the still brush image with a wipe reveal
  const ua = navigator.userAgent;
  const isSafari = /Safari/.test(ua) && !/Chrome|Chromium|CriOS|Edg|Android/.test(ua) || /iPhone|iPad|iPod/.test(ua);
  if (isSafari) document.querySelectorAll('video[src$="brush_tu.webm"]').forEach(v => {
    const im = document.createElement('img'); im.src = 'assets/img/tu_gold.png'; im.alt = '土';
    im.className = (v.className + ' rv a-wipe-down').trim(); im.setAttribute('style', v.getAttribute('style') || '');
    im.style.setProperty('--t', '2.4s'); im.style.objectFit = 'contain'; v.replaceWith(im);
  });

  // ---------- lighter video variants on phones, small screens or data-saver
  const small = matchMedia('(max-width: 1100px), (pointer: coarse)').matches || !!(navigator.connection && navigator.connection.saveData);
  document.querySelectorAll('video').forEach(v => {
    v.dataset.url = v.dataset.m ? (small ? v.dataset.m : v.dataset.src) : (v.getAttribute('src') || '');
    v.removeAttribute('src'); v.preload = 'none';
  });
  if (small) document.querySelectorAll('img[data-mimg]').forEach(im => { im.src = im.dataset.mimg; });
  const attach = (v, eager) => { if (!v.getAttribute('src') && v.dataset.url) { v.src = v.dataset.url; } if (eager) v.preload = 'auto'; };
  const detach = (v) => { if (v.getAttribute('src')) { v.pause(); v.removeAttribute('src'); try { v.load(); } catch (e) {} } };

  // ---------- split text into characters for .rv-chars
  document.querySelectorAll('.rv-chars').forEach(el => {
    const base = parseFloat(getComputedStyle(el).getPropertyValue('--d')) || 0;
    const gap = parseFloat(el.dataset.gap || 0.06);
    const txt = el.textContent; el.textContent = ''; el.setAttribute('aria-label', txt);
    [...txt].forEach((ch, i) => {
      const s = document.createElement('span'); s.className = 'ch'; s.setAttribute('aria-hidden', 'true');
      s.textContent = ch === ' ' ? ' ' : ch; s.style.setProperty('--cd', (base + i * gap).toFixed(2) + 's');
      el.appendChild(s);
    });
  });

  // ---------- SVG path drawing: measure lengths
  const prepDraw = (root) => root.querySelectorAll('.draw path, .draw line, .draw polyline, .draw ellipse, .draw circle, .draw rect').forEach(p => {
    let L = 1200; try { L = Math.ceil(p.getTotalLength()); } catch (e) {}
    p.style.setProperty('--len', L);
  });
  const drawn = new WeakSet();
  const prepScene = (sc) => { if (!drawn.has(sc)) { prepDraw(sc); drawn.add(sc); } };

  // ---------- group info: fill names / student IDs everywhere from window.TU_GROUP
  const G = window.TU_GROUP || { group: '__', members: [] };
  document.querySelectorAll('[data-group]').forEach(e => { e.textContent = G.group; });
  document.querySelectorAll('[data-name]').forEach(e => { const m = G.members[+e.dataset.name - 1]; if (m) e.textContent = m.name; });
  document.querySelectorAll('[data-id]').forEach(e => { const m = G.members[+e.dataset.id - 1]; if (m) e.textContent = m.id; });
  const badge = document.getElementById('who-badge');
  const NUM = ['壹', '贰', '叁', '肆', '伍'];
  const showBadge = (sc) => {
    const k = +sc.dataset.member;
    if (!badge || !k || sc.classList.contains('chapter') || sc.hasAttribute('data-nobadge')) { badge && badge.classList.remove('on'); return; }
    const m = G.members[k - 1] || { name: '____', id: '________' };
    badge.querySelector('img').src = 'assets/img/seal_' + k + '.png';
    badge.querySelector('.wb-n').textContent = '第' + NUM[k - 1] + '位';
    badge.querySelector('.wb-name').textContent = m.name;
    badge.querySelector('.wb-id').textContent = '学号 ' + m.id;
    badge.classList.add('on');
  };

  // ---------- chapter dots
  const dots = document.getElementById('dots');
  const chapters = [...new Set(scenes.map(s => s.dataset.chapter))];
  const chapterColor = { '识': '#2F5D50', '变': '#9E2B25', '形': '#E8E1D3', '文': '#0E0C0B', '今': '#C9A24A' };
  chapters.forEach(c => {
    const b = document.createElement('button'); b.className = 'dot'; b.dataset.ch = c; b.title = c;
    b.style.setProperty('--c', chapterColor[c] || '#888'); b.textContent = c;
    b.onclick = () => go(scenes.findIndex(s => s.dataset.chapter === c));
    dots.appendChild(b);
  });
  const counter = document.getElementById('counter');
  const notes = document.getElementById('notes');

  // ---------- media control
  const media = (sc, play) => sc.querySelectorAll('video').forEach(v => {
    if (play) { attach(v, true); try { v.currentTime = parseFloat(v.dataset.start || 0); } catch (e) {} v.muted = true; const p = v.play(); if (p) p.catch(() => {}); }
    else v.pause();
  });
  const preload = (i) => { [i, i + 1].forEach(k => { const sc = scenes[k]; if (!sc) return; sc.querySelectorAll('video').forEach(v => attach(v, true)); sc.querySelectorAll('img').forEach(im => { if (im.decode) im.decode().catch(() => {}); }); }); };
  // keep media only for the current scene and its neighbours
  const trim = (i, keep) => scenes.forEach((sc, j) => { if (Math.abs(j - i) > 2 && sc !== keep) sc.querySelectorAll('video').forEach(detach); });

  // ---------- steps
  const stepsOf = (sc) => Math.max(0, ...[...sc.querySelectorAll('[data-step]')].map(e => +e.dataset.step));
  const applySteps = (sc) => {
    sc.querySelectorAll('[data-step]').forEach(e => e.classList.toggle('on', +e.dataset.step <= step));
    sc.querySelectorAll('[data-until]').forEach(e => e.classList.toggle('off', step >= +e.dataset.until));
    sc.dataset.stepNow = step;
  };

  const updateHud = () => {
    const sc = scenes[cur];
    counter.textContent = `${String(cur + 1).padStart(2, '0')} / ${N}`;
    dots.querySelectorAll('.dot').forEach(d => d.classList.toggle('active', d.dataset.ch === sc.dataset.chapter));
    const tpl = sc.querySelector('template.note');
    notes.innerHTML = tpl ? tpl.innerHTML : '';
    document.body.dataset.member = sc.dataset.member || '';
    location.hash = cur + 1;
  };

  // ---------- go to scene
  // members 1–4 (and title/last page): one press shows the whole slide — its steps play by themselves
  const isAuto = sc => sc.dataset.member !== '5' || 'auto' in sc.dataset;
  function autoSteps(sc, i, dir) {
    const n = stepsOf(sc); if (!n || !isAuto(sc) || dir < 0) return;
    step = n;   // the next press goes straight to the next slide
    const gap = +(sc.dataset.autoGap || 2.6) * 1000;
    sc.querySelectorAll('[data-step]').forEach(e => e.classList.remove('on'));
    sc.querySelectorAll('[data-until]').forEach(e => e.classList.remove('off'));
    for (let k = 1; k <= n; k++) setTimeout(() => {
      if (cur !== i) return;
      sc.querySelectorAll('[data-step]').forEach(e => { if (+e.dataset.step <= k) e.classList.add('on'); });
      sc.querySelectorAll('[data-until]').forEach(e => { if (k >= +e.dataset.until) e.classList.add('off'); });
      document.dispatchEvent(new CustomEvent('deck:step', { detail: { scene: sc, step: k, dir: 1 } }));
    }, gap * k);
  }
  let pending = null;   // a key press during a transition is kept and played right after it, instead of being lost
  function go(i, dir = 1) {
    if (busy) { if (i >= 0 && i < N && i !== cur) pending = () => go(i, dir); return; }
    if (i < 0 || i >= N || i === cur) return;
    const prev = scenes[cur], next = scenes[i];
    const tr = (dir > 0 ? next.dataset.transition : (prev && prev.dataset.transition)) || 'fade';
    busy = true;
    stage.dataset.tr = tr; stage.dataset.dir = dir > 0 ? 'fwd' : 'back';
    if (prev) { prev.classList.remove('is-active'); prev.classList.add('is-leaving'); }
    next.classList.remove('is-leaving'); void next.offsetWidth; // restart CSS animations
    next.classList.add('is-active'); prepScene(next);
    cur = i; step = dir > 0 ? 0 : stepsOf(next);
    applySteps(next); media(next, true); updateHud(); showBadge(next);
    autoSteps(next, i, dir);
    document.dispatchEvent(new CustomEvent('deck:scene', { detail: { index: i, scene: next, transition: tr, dir } }));
    preload(i + 1); trim(i, prev);
    setTimeout(() => { if (prev) { prev.classList.remove('is-leaving'); media(prev, false); } busy = false; if (pending) { const f = pending; pending = null; f(); } }, 1100);
  }
  function next() {
    const sc = scenes[cur];
    if (busy) { pending = next; return; }
    if (step < stepsOf(sc)) { step++; applySteps(sc); document.dispatchEvent(new CustomEvent('deck:step', { detail: { scene: sc, step, dir: 1 } })); return; }
    go(cur + 1, 1);
  }
  function prev() {
    if (busy) { pending = prev; return; }
    const sc = scenes[cur];
    if (step > 0) { step--; applySteps(sc); document.dispatchEvent(new CustomEvent('deck:step', { detail: { scene: sc, step, dir: -1 } })); return; }
    go(cur - 1, -1);
  }

  // ---------- input
  addEventListener('keydown', e => {
    if (e.target.closest('input,textarea')) return;
    if (!started) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!btn.disabled) begin(); } return; }
    const k = e.key;
    if (['ArrowRight', 'PageDown', ' ', 'Enter', 'ArrowDown'].includes(k)) { e.preventDefault(); next(); }
    else if (['ArrowLeft', 'PageUp', 'Backspace', 'ArrowUp'].includes(k)) { e.preventDefault(); prev(); }
    else if (k === 'Home') go(0, -1);
    else if (k === 'End') go(N - 1, 1);
    else if (k === 'f' || k === 'F') toggleFS();
    else if (k === 'n' || k === 'N') document.body.classList.toggle('show-notes');
    else if (k === 'b' || k === 'B' || k === '.') document.body.classList.toggle('blackout');
    else if (k === 'g' || k === 'G') document.body.classList.toggle('show-grid');
    else if (/^[1-5]$/.test(k) && e.altKey) { const ch = ['识', '变', '形', '文', '今'][+k - 1]; go(scenes.findIndex(s => s.dataset.chapter === ch)); }
  });
  const toggleFS = () => { try { const r = !document.fullscreenElement ? document.documentElement.requestFullscreen?.() : document.exitFullscreen?.(); r?.catch?.(() => {}); } catch (e) {} };
  document.getElementById('btn-next').onclick = () => started && next();
  document.getElementById('btn-prev').onclick = () => started && prev();
  document.getElementById('btn-fs').onclick = toggleFS;
  document.getElementById('btn-notes').onclick = () => document.body.classList.toggle('show-notes');
  stage.addEventListener('click', e => { if (!started || e.target.closest('a,button,video[controls]')) return; next(); });
  // touch swipe
  let tx = null; addEventListener('touchstart', e => { tx = e.touches[0].clientX; document.body.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => document.body.classList.add('idle'), 3500); }, { passive: true });
  addEventListener('touchend', e => { if (tx == null || !started) return; const dx = e.changedTouches[0].clientX - tx; if (Math.abs(dx) > 50) (dx < 0 ? next : prev)(); tx = null; });

  // ---------- parallax (pointer) + idle cursor
  let idle; const root = document.documentElement;
  addEventListener('mousemove', e => {
    root.style.setProperty('--mx', (e.clientX / innerWidth - 0.5).toFixed(3));
    root.style.setProperty('--my', (e.clientY / innerHeight - 0.5).toFixed(3));
    document.body.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => document.body.classList.add('idle'), 2200);
  });
  // gentle autonomous drift when the mouse is still (projector mode)
  let t0 = performance.now();
  const drift = (t) => {
    if (document.body.classList.contains('idle')) {
      const s = (t - t0) / 1000;
      root.style.setProperty('--mx', (Math.sin(s * 0.13) * 0.35).toFixed(3));
      root.style.setProperty('--my', (Math.cos(s * 0.11) * 0.25).toFixed(3));
    }
    requestAnimationFrame(drift);
  };
  requestAnimationFrame(drift);
  idle = setTimeout(() => document.body.classList.add('idle'), 2200);

  // ---------- start screen: preload, then one tap (unlocks video on iOS, focus, fullscreen)
  let started = false;
  const intro = document.getElementById('intro'), btn = document.getElementById('in-start');
  const fill = document.getElementById('in-fill'), pct = document.getElementById('in-pct');
  const begin = () => {
    if (started) return; started = true;
    if (!matchMedia('(pointer: coarse)').matches) toggleFS();
    // prime every video inside this user gesture so iOS allows later playback
    document.dispatchEvent(new CustomEvent('deck:start'));   // inside the tap: unlocks audio on iOS
    intro.classList.add('gone');
    const h = parseInt(location.hash.slice(1), 10);
    go(Number.isFinite(h) && h >= 1 && h <= N ? h - 1 : 0, 1);
    stage.focus?.();
  };
  btn.addEventListener('click', e => { e.stopPropagation(); begin(); });
  (async () => {
    const jobs = [];
    const fontText = document.body.innerText.slice(0, 4000);
    ['400 40px "Ma Shan Zheng"', '400 40px "Noto Serif SC"', '700 40px "Noto Serif SC"', 'italic 400 40px "Cormorant Garamond"', '400 40px "Noto Naskh Arabic"']
      .forEach(f => jobs.push(document.fonts.load(f, fontText).catch(() => {})));
    // images of the first scenes first, the rest keep loading in the background
    const h0 = parseInt(location.hash.slice(1), 10), first = Number.isFinite(h0) && h0 >= 1 && h0 <= N ? h0 - 1 : 0;
    [first, first + 1].forEach(k => scenes[k] && scenes[k].querySelectorAll('img').forEach(im => jobs.push((im.decode ? im.decode() : Promise.resolve()).catch(() => {}))));
    const firstVid = scenes[first].querySelector('video'); if (firstVid) attach(firstVid, true);
    if (firstVid) jobs.push(new Promise(r => { if (firstVid.readyState >= 3) r(); firstVid.addEventListener('canplay', r, { once: true }); firstVid.addEventListener('error', r, { once: true }); }));
    let done = 0; const total = jobs.length;
    jobs.forEach(j => j.then(() => { done++; const p = Math.round(done / total * 100); fill.style.width = p + '%'; pct.textContent = p + '%'; }));
    await Promise.race([Promise.all(jobs), new Promise(r => setTimeout(r, 15000))]);
    fill.style.width = '100%'; pct.textContent = '准备好了 · Ready'; btn.disabled = false; btn.focus();
  })();
  window.__deck = { go, next, prev, get cur() { return cur; }, get step() { return step; }, N };
})();

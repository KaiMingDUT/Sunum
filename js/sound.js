/* 土 · Sound layer — ambient music + scene/step sound effects.
   Listens to deck events (deck:start, deck:scene, deck:step). M = music on/off, S = effects on/off. */
(() => {
  const A = 'assets/audio/';
  const SFX = ['whoosh', 'whoosh_deep', 'chime', 'brush', 'ink', 'rise', 'taiko', 'stamp', 'gong',
    'pluck0', 'pluck1', 'pluck2', 'pluck3', 'pluck4', 'pluck5', 'pluck6'];
  const MUSIC_VOL = 0.22, SFX_VOL = 0.55;          // music sits well under the speakers' voices
  const store = { get(k, d) { try { const v = localStorage.getItem('tu-' + k); return v == null ? d : v === '1'; } catch (e) { return d; } },
                  set(k, v) { try { localStorage.setItem('tu-' + k, v ? '1' : '0'); } catch (e) {} } };
  let musicOn = store.get('music', true), sfxOn = store.get('sfx', true);
  const httpOK = /^https?:$/.test(location.protocol);   // file:// cannot fetch or route media through Web Audio
  let ctx = null, master, musicGain, sfxGain, buffers = {}, musicEl = null, started = false;
  const fallback = {};                                    // HTMLAudio pools when Web Audio buffers are unavailable

  // fetch effect files right away (http/https), decode once audio is unlocked by the Start tap
  const raw = {};
  if (httpOK && window.fetch) SFX.forEach(n => { raw[n] = fetch(A + n + '.mp3').then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }); });
  window.__sfxLog = [];
  const timers = new Set();
  const later = (ms, fn) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); };
  const clearLater = () => { timers.forEach(clearTimeout); timers.clear(); };

  function init() {
    if (started) return; started = true;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      ctx = new AC();
      master = ctx.createGain(); master.connect(ctx.destination);
      musicGain = ctx.createGain(); musicGain.gain.value = 0; musicGain.connect(master);
      sfxGain = ctx.createGain(); sfxGain.gain.value = sfxOn ? SFX_VOL : 0; sfxGain.connect(master);
      ctx.resume?.();
      // unlock iOS with a silent buffer inside the user gesture
      try { const b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(0); } catch (e) {}
    }
    // music: streamed <audio> (low memory), routed through Web Audio over http(s) so volume works on iOS
    musicEl = new Audio(A + 'music.m4a'); musicEl.loop = true; musicEl.preload = 'auto';
    if (ctx && httpOK) { try { ctx.createMediaElementSource(musicEl).connect(musicGain); } catch (e) {} }
    else musicEl.volume = 0;
    if (musicOn) startMusic();
    // effects: decoded buffers over http(s); plain <audio> elements as a fallback (file://)
    SFX.forEach(n => {
      if (ctx && httpOK) {
        (raw[n] || fetch(A + n + '.mp3').then(r => r.arrayBuffer())).then(b => new Promise((ok, no) => ctx.decodeAudioData(b, ok, no)))
          .then(buf => { buffers[n] = buf; }).catch(() => { fallback[n] = new Audio(A + n + '.mp3'); });
      } else { const el = new Audio(A + n + '.mp3'); el.preload = 'auto'; fallback[n] = el; }
    });
    syncButtons();
  }

  function fadeMusic(target, sec) {
    if (ctx && httpOK) { const g = musicGain.gain, t = ctx.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(target, t + sec); }
    else if (musicEl) { const from = musicEl.volume, t0 = performance.now(); const tick = () => { const k = Math.min(1, (performance.now() - t0) / (sec * 1000)); musicEl.volume = from + (target - from) * k; if (k < 1) requestAnimationFrame(tick); }; tick(); }
  }
  function startMusic() { if (!musicEl) return; const p = musicEl.play(); if (p) p.catch(() => {}); fadeMusic(MUSIC_VOL, 3); }
  function stopMusic() { fadeMusic(0, 0.8); setTimeout(() => { if (!musicOn && musicEl) musicEl.pause(); }, 900); }

  function play(name, vol = 1, delay = 0, rate = 1) {
    if (!sfxOn || !started) return;
    const go = () => {
      window.__sfxLog.push(name);
      if (buffers[name] && ctx) {
        const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buffers[name]; s.playbackRate.value = rate;
        g.gain.value = vol; s.connect(g); g.connect(sfxGain); s.start();
      } else if (fallback[name]) {
        const el = fallback[name].cloneNode(); el.volume = Math.min(1, vol * SFX_VOL); const p = el.play(); if (p) p.catch(() => {});
      }
    };
    delay > 0 ? later(delay * 1000, go) : go();
  }
  const cssTime = (el, prop, d) => { const v = getComputedStyle(el).getPropertyValue(prop).trim(); return v ? parseFloat(v) * (v.endsWith('ms') ? 0.001 : 1) : d; };

  // ---------- scene cues
  const TRANS = { fade: ['whoosh', 0.35], zoom: ['whoosh_deep', 0.55], iris: ['chime', 0.45], wipe: ['brush', 0.55], ink: ['ink', 0.7], rise: ['rise', 0.5] };
  function sceneCues(sc, tr, dir) {
    clearLater();
    const t = TRANS[tr] || TRANS.fade; play(t[0], t[1]);
    if (sc.classList.contains('chapter')) { play('taiko', 0.85, 0.15); [0, 1, 2, 3, 4].forEach((k, i) => play('pluck' + k, 0.35, 0.7 + i * 0.09)); }
    // seal stamps that land with the scene (not those waiting for a step)
    sc.querySelectorAll('.a-stamp').forEach(el => { if (el.closest('[data-step]')) return; play('stamp', 0.7, cssTime(el, '--d', 0) + 0.45); });
    // timeline: one rising zheng note per era
    sc.querySelectorAll('.tl-node').forEach((el, i) => play('pluck' + Math.min(6, i), 0.45, cssTime(el, '--d', 0) + 0.15));
    // the brush writing 土 (video, or its still replacement on Safari): three strokes
    if (sc.querySelector('video[data-url$="brush_tu.webm"], img.a-wipe-down[alt="土"]')) [0.4, 1.5, 2.7].forEach(d => play('brush', 0.5, d + 0.05));
    if (sc === lastScene()) fadeMusic(musicOn ? MUSIC_VOL * 1.6 : 0, 4);
    else if (musicOn) fadeMusic(MUSIC_VOL, 2);
  }
  const lastScene = () => { const all = [...document.querySelectorAll('.scene')]; return all.reverse().find(s => s.dataset.member) || null; };
  function stepCues(sc, step, dir) {
    if (dir < 0) return;
    const shown = [...sc.querySelectorAll('[data-step="' + step + '"]')];
    if (sc === lastScene() && step === 2) { play('gong', 0.8); return; }
    if (shown.some(e => e.querySelector('.a-stamp') || e.classList.contains('a-stamp'))) play('stamp', 0.7, 0.9);
    play('pluck' + (2 + (step % 5)), 0.4);
  }

  document.addEventListener('deck:start', init);
  document.addEventListener('deck:scene', e => started && sceneCues(e.detail.scene, e.detail.transition, e.detail.dir));
  document.addEventListener('deck:step', e => started && stepCues(e.detail.scene, e.detail.step, e.detail.dir));

  // ---------- controls
  function syncButtons() {
    document.querySelectorAll('[data-sound="music"]').forEach(b => { b.classList.toggle('off', !musicOn); b.setAttribute('aria-pressed', musicOn); });
    document.querySelectorAll('[data-sound="sfx"]').forEach(b => { b.classList.toggle('off', !sfxOn); b.setAttribute('aria-pressed', sfxOn); });
  }
  function toggleMusic() { musicOn = !musicOn; store.set('music', musicOn); if (started) (musicOn ? startMusic() : stopMusic()); syncButtons(); }
  function toggleSfx() { sfxOn = !sfxOn; store.set('sfx', sfxOn); if (sfxGain) sfxGain.gain.value = sfxOn ? SFX_VOL : 0; syncButtons(); }
  document.querySelectorAll('[data-sound="music"]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); toggleMusic(); }));
  document.querySelectorAll('[data-sound="sfx"]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); toggleSfx(); }));
  addEventListener('keydown', e => { if (e.target.closest('input,textarea') || e.metaKey || e.ctrlKey) return; if (e.key === 'm' || e.key === 'M') toggleMusic(); if (e.key === 's' || e.key === 'S') toggleSfx(); });
  document.addEventListener('visibilitychange', () => { if (!musicEl || !started) return; if (document.hidden) musicEl.pause(); else if (musicOn) musicEl.play().catch(() => {}); });
  syncButtons();
})();

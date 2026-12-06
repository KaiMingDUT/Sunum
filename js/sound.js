/* 土 · Sound layer — the group's chosen track, cut into parts:
   bed (opening 0–12 s, then a seamless calm loop 12–52 s under the speakers), chapter stingers,
   an Arabic track under member 5's Arabic poem, finale (bright section → climax) and a real Chinese gong on the last line.
   Listens to deck events (deck:start, deck:scene, deck:step). M = music on/off, S = cues on/off. */
(() => {
  const A = 'assets/audio/';
  let arabH = null, finH = null, openPlayed = false;
  const ARAB_POEM = 0.14, ARAB_LOW = 0.10, FIN_LOW = 0.04, PIANO_VOL = 0.22;
  const BED_VOL = 0.22, BED_LOW = 0.06, DUCK = 0.06, CUE_VOL = 0.3, FINALE_VOL = 0.16, FIN_PEAK = 0.21, THANKS_VOL = 0.2, ARAB_VOL = 0.14, ARAB_CARD = 0.24, BED_CARD5 = 0.28, END_VOL = 0.22;
  // one continuous Chinese track: it simply gets louder on the title and each member's card, softer under speech
  // music is loud only on a member's opening card (and the Arabic poem); under speech it stays low   // levels matched by loudness (LUFS)
  const V = '?v=58';   // cache-busting: a new version is fetched after every update
  const store = { get(k, d) { try { const v = localStorage.getItem('tu-' + k); return v == null ? d : v === '1'; } catch (e) { return d; } },
                  set(k, v) { try { localStorage.setItem('tu-' + k, v ? '1' : '0'); } catch (e) {} } };
  let musicOn = store.get('music', true), sfxOn = store.get('sfx', true);
  const httpOK = /^https?:$/.test(location.protocol);   // file:// cannot fetch/decode → plain <audio> fallback
  let ctx = null, master, bedGain, cueGain, started = false, bedSrc = null, mode = 'bed', chapterCount = 0;
  const buf = {}, raw = {}, el = {};
  const FILES = ['bed', 'gong_real', 'arabic', 'whoosh', 'impact', 'boom', 'riser'];
  window.__sfxLog = [];
  window.__snd = () => ({ ctx: ctx && ctx.state, bedPlaying: !!bedSrc, bedVol: bedGain ? +bedGain.gain.value.toFixed(2) : (el.bed ? el.bed.volume : 0), mode, decoded: Object.keys(buf) });
  if (httpOK && window.fetch) FILES.forEach(n => { raw[n] = fetch(A + n + '.m4a' + V).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }); });

  const ramp = (g, v, sec) => { if (!g) return; const t = ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(v, t + sec); };
  const elFade = (a, v, sec) => { if (!a) return; const tok = a._fade = {}; const from = a.volume, t0 = performance.now(); const tick = () => { if (a._fade !== tok) return; const k = Math.min(1, (performance.now() - t0) / (sec * 1000)); a.volume = Math.max(0, Math.min(1, from + (v - from) * k)); if (k < 1) requestAnimationFrame(tick); }; tick(); };

  function init() {
    if (started) return; started = true;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      ctx = new AC();
      master = ctx.createGain(); master.connect(ctx.destination);
      bedGain = ctx.createGain(); bedGain.gain.value = 0; bedGain.connect(master);
      cueGain = ctx.createGain(); cueGain.gain.value = 1; cueGain.connect(master);
      ctx.resume?.();
      try { const b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(0); } catch (e) {}
    }
    const decode = (n, ab) => new Promise((ok, no) => ctx.decodeAudioData(ab, ok, no)).then(d => { buf[n] = d; if (n === 'bed' && musicOn && mode === 'bed') startBed(0); }).catch(() => {});
    if (ctx && httpOK) FILES.forEach(n => (raw[n] || Promise.reject()).then(b => decode(n, b)).catch(() => {}));
    else {
      // file:// (the offline copy): all audio comes embedded and decodes into Web Audio, the same path as online
      const emb = window.SFX_DATA || {};
      if (ctx) Object.keys(emb).forEach((n, k) => setTimeout(() => { const bin = atob(emb[n]), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); decode(n, u.buffer); }, k * 60));
      FILES.forEach(n => { if (ctx && emb[n]) return; const a = new Audio(A + n + '.m4a' + V); a.preload = 'auto'; el[n] = a; });
      if (el.bed) { el.bed.loop = true; el.bed.volume = 0; if (musicOn) startBed(0); }
    }
    syncButtons();
  }

  // ---------- bed: opening, then loop 12–52 s
  const bedBuf = () => !!ctx && (httpOK || !!window.SFX_DATA);     // online and offline both use Web Audio buffers
  function startBed(offset) {
    if (bedBuf()) {
      if (!buf.bed || bedSrc) { if (bedSrc) ramp(bedGain, bedTarget(), 2); return; }
      bedSrc = ctx.createBufferSource(); bedSrc.buffer = buf.bed; bedSrc.loop = true;
      bedSrc.loopStart = 12; bedSrc.loopEnd = Math.min(52, buf.bed.duration);   // the group's Chinese track, calm loop
      bedSrc.connect(bedGain); bedSrc.start(0, offset || 0); ramp(bedGain, bedTarget(), 2.5);
    } else if (el.bed) { const p = el.bed.play(); if (p) p.catch(() => {}); elFade(el.bed, bedTarget(), 2.5); }
  }
  const bedTarget = () => (cur && (cur.classList.contains('chapter') || cur === scenes()[0])) ? BED_VOL : BED_LOW;
  function bedTo(v, sec) { if (bedBuf()) ramp(bedGain, v, sec); else elFade(el.bed, v, sec); }
  function stopBed() { bedTo(0, 1); }

  // ---------- one-shot cues (stingers, finale, gong)
  const live = new Set();
  function cue(name, vol, { music = false, loop = null, fadeIn = 0, offset = 0 } = {}) {
    if (music ? !musicOn : !sfxOn) return null;
    window.__sfxLog.push(name);
    if (ctx && buf[name]) {
      const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf[name];
      if (loop) { s.loop = true; s.loopStart = loop[0]; s.loopEnd = Math.min(loop[1], buf[name].duration); }
      if (fadeIn) { const t = ctx.currentTime; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + fadeIn); } else g.gain.value = vol;
      s.connect(g); g.connect(cueGain); s.start(0, offset); const h = { s, g }; live.add(h); s.onended = () => live.delete(h); return h;
    } else if (el[name]) {
      const a = el[name].cloneNode(); a.loop = !!loop; a.volume = fadeIn ? 0 : Math.min(1, vol); if (offset) a.currentTime = offset; const p = a.play(); if (fadeIn) elFade(a, Math.min(1, vol), fadeIn); if (p) p.catch(() => {}); const h = { a }; live.add(h); a.onended = () => live.delete(h); return h;
    }
    return null;
  }
  function hTo(h, v, sec) {
    if (!h) return;
    if (h.g) { const t = ctx.currentTime; h.g.gain.cancelScheduledValues(t); h.g.gain.setValueAtTime(h.g.gain.value, t); h.g.gain.linearRampToValueAtTime(v, t + sec); }
    else if (h.a) elFade(h.a, v, sec);
  }
  const arabTo = (v, sec) => hTo(arabH, v, sec);
  function stopCues(sec = 1.2) {
    live.forEach(h => {
      if (h.g) { const t = ctx.currentTime; h.g.gain.cancelScheduledValues(t); h.g.gain.setValueAtTime(h.g.gain.value, t); h.g.gain.linearRampToValueAtTime(0, t + sec); try { h.s.stop(t + sec + 0.05); } catch (e) {} }
      else if (h.a) { elFade(h.a, 0, sec); setTimeout(() => h.a.pause(), sec * 1000 + 50); }
    }); live.clear();
  }

  const scenes = () => [...document.querySelectorAll('.scene')];
  const lastPage = () => scenes()[scenes().length - 1];
  
  let cur = null, timers = [];
  const SFX_VOL = { riser: 0.25, gong_real: 0.35, swish: 0.25, whoosh: 0.3, impact: 0.35, boom: 0.4, leaf: 0.6, soil: 0.55 };
  function schedule(sc, els) {
    els.forEach(el => { const t = setTimeout(() => { if (cur === sc) cue(el.dataset.sfx, el.dataset.sfxVol ? +el.dataset.sfxVol : (SFX_VOL[el.dataset.sfx] || 0.5)); }, +(el.dataset.sfxAt || 0)); timers.push(t); });
  }
  let musicTimer = null;
  function onScene(sc) {
    cur = sc; timers.forEach(clearTimeout); timers = [];
    schedule(sc, [...sc.querySelectorAll('[data-sfx]')].filter(el => !el.closest('[data-step]')));
    clearTimeout(musicTimer);
    musicTimer = setTimeout(() => { if (cur === sc) music(sc); }, 450);
  }
  function music(sc) {
    if (sc === lastPage() && !sc.dataset.member) { mode = 'end'; stopCues(3); bedTo(0, 3); return; }
    if (sc.classList.contains('thanks')) {      // same Arabic music: a last lift, then a clean fade — silent ~3 s after the slide appears
      if (mode !== 'thanks') { mode = 'thanks'; const h = finH || arabH;
        if (h) { hTo(h, 0.32, 1.2); const id = setTimeout(() => { if (mode === 'thanks') stopCues(1.8); }, 900); timers.push(id); } }
      return; }      // soft ending music for 谢谢大家
    if (sc.classList.contains('finale')) {                       // finale: Arabic climax, kept low under the closing words
      if (mode !== 'finale') { const was = mode; mode = 'finale'; bedTo(0, 2.5); if (was === 'arabic' && arabH) { finH = arabH; hTo(finH, FINALE_VOL, 2); } else { stopCues(1); finH = arabH = cue('arabic', FINALE_VOL, { music: true, loop: [8, 70], fadeIn: 2.5, offset: 3 }); } }
      else hTo(finH, FINALE_VOL, 1.5);
      return;
    }
    if (sc.classList.contains('arabic')) {   // Arabic culture, poem and meaning: soft Arabic music
      const v = sc.classList.contains('poem-scene') ? ARAB_POEM : (sc.classList.contains('arabic-card') ? ARAB_CARD : ARAB_LOW);
      if (mode === 'arabic') { arabTo(v, 2.5); return; }
      mode = 'arabic'; bedTo(0, 3); stopCues(2); arabH = cue('arabic', v, { music: true, loop: [8, 70], fadeIn: 3, offset: 3 });
      return;
    }
    if (mode !== 'bed') { const was = mode; mode = 'bed'; stopCues(was === 'arabic' ? 3 : 1.5); if (musicOn) { if (bedBuf() && !bedSrc) startBed(12); else if (!bedBuf()) startBed(); } }
    if (!musicOn) return;
    const loud = sc.classList.contains('chapter') || sc === scenes()[0];
    bedTo(loud ? (sc.dataset.member === '5' ? BED_CARD5 : BED_VOL) : BED_LOW, loud ? 1.5 : 2.5);   // no extra cues: same music, only the level changes
  }

  function onStep(sc, step, dir) {
    if (dir > 0) schedule(sc, [...sc.querySelectorAll(`[data-step="${step}"] [data-sfx], [data-step="${step}"][data-sfx]`)]);
    if (!sc.classList.contains('finale')) return;
    if (step === 1) {
      if (dir > 0) {   // three gentle lifts, one per line of the closing sentence, staying under the voice
        [[0, 0.19], [3200, 0.22], [6400, 0.25]].forEach(([t, v]) => { const id = setTimeout(() => { if (cur === sc && mode === 'finale') hTo(finH, v, 1.6); }, t); timers.push(id); });
      } else hTo(finH, FINALE_VOL, 1.5);
    }   // the Arabic music rises with 土地 → 粮食 → 生命 → 文明
    if (step === 0) hTo(finH, FINALE_VOL, 1.5);
  }

  document.addEventListener('deck:start', init);
  document.addEventListener('deck:scene', e => started && onScene(e.detail.scene));
  document.addEventListener('deck:step', e => started && onStep(e.detail.scene, e.detail.step, e.detail.dir));

  // ---------- controls
  function syncButtons() {
    document.querySelectorAll('[data-sound="music"]').forEach(b => { b.classList.toggle('off', !musicOn); b.setAttribute('aria-pressed', musicOn); });
    document.querySelectorAll('[data-sound="sfx"]').forEach(b => { b.classList.toggle('off', !sfxOn); b.setAttribute('aria-pressed', sfxOn); });
  }
  function toggleMusic() {
    musicOn = !musicOn; store.set('music', musicOn);
    if (started) { if (musicOn) { if (mode === 'bed') startBed(12); } else { stopBed(); if (mode === 'finale' || mode === 'arabic') stopCues(1); } }
    syncButtons();
  }
  function toggleSfx() { sfxOn = !sfxOn; store.set('sfx', sfxOn); syncButtons(); }
  document.querySelectorAll('[data-sound="music"]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); toggleMusic(); }));
  document.querySelectorAll('[data-sound="sfx"]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); toggleSfx(); }));
  addEventListener('keydown', e => { if (e.target.closest('input,textarea') || e.metaKey || e.ctrlKey) return; if (e.key === 'm' || e.key === 'M') toggleMusic(); if (e.key === 's' || e.key === 'S') toggleSfx(); });
  document.addEventListener('visibilitychange', () => { if (!started) return; if (ctx) { document.hidden ? ctx.suspend() : ctx.resume(); } if (el.bed && !bedBuf()) { document.hidden ? el.bed.pause() : (musicOn && mode === 'bed' && el.bed.play().catch(() => {})); } });
  syncButtons();
})();

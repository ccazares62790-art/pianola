/* Pianola — motor de sonido
   Piano: Salamander Grand Piano V3 (Yamaha C5) de Alexander Holm, licencia CC BY 3.0.
   - 4 capas de intensidad grabadas (pp, mp, f, ff): tocar suave cambia el timbre, no solo el volumen
   - grabaciones estéreo largas (hasta 11 s en graves) con su resonancia natural
   - apagadores: al soltar, la nota se apaga como en un piano real (más lento en graves;
     las notas más agudas, desde Fa6, no tienen apagador y siguen sonando)
   - ruido mecánico real de la tecla al soltarla
   - sala de concierto (reverberación por convolución)
   Mientras cargan las muestras suena un sintetizador de respaldo. */

let ac = null, master = null, dryBus = null, wetBus = null, convolver = null, comp = null;
const SNAMES = { 0: 'C', 3: 'Ds', 6: 'Fs', 9: 'A' };
const SAMPLE_NOTES = []; // [midi, archivo]
for (let m = 21; m <= 108; m++) if (SNAMES[m % 12] !== undefined) SAMPLE_NOTES.push([m, SNAMES[m % 12] + (Math.floor(m / 12) - 1)]);
// capas: hasta qué velocidad (0–1) se usa cada una
const LAYERS = [{ dir: 'l1', max: 0.32 }, { dir: 'l2', max: 0.55 }, { dir: 'l3', max: 0.8 }, { dir: 'l4', max: 1.01 }];
const banks = LAYERS.map(() => new Map()); // capa -> (midi -> AudioBuffer)
const rels = new Map();
let samplesState = 'idle'; // idle | loading | ready | failed
const SOUND = { quality: store.get('pianola.quality', 'full'), room: store.get('pianola.room', 'hall') };
const ROOMS = { dry: { wet: 0, len: 0.1 }, studio: { wet: 0.14, len: 1.3 }, hall: { wet: 0.26, len: 2.6 } };

function audio() {
  if (!ac) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    // iPhone: que suene aunque el interruptor de silencio esté activado (Safari 17+)
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    try { ac = new C({ latencyHint: 'interactive' }); } catch (e) { ac = new C(); }
    try { const b = ac.createBuffer(1, 1, 22050), s0 = ac.createBufferSource(); s0.buffer = b; s0.connect(ac.destination); s0.start(0); } catch (e) {}
    // limitador suave al final para que los acordes fuertes no saturen
    comp = ac.createDynamicsCompressor();
    comp.threshold.value = -10; comp.knee.value = 8; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    master = ac.createGain(); master.gain.value = 1.15;
    dryBus = ac.createGain(); wetBus = ac.createGain();
    convolver = ac.createConvolver();
    dryBus.connect(master); dryBus.connect(convolver); convolver.connect(wetBus); wetBus.connect(master);
    master.connect(comp); comp.connect(ac.destination);
    setRoom(SOUND.room);
    loadSamples();
  }
  if (ac.state !== 'running') ac.resume().catch(() => {});
  return ac;
}
for (const ev of ['pointerdown', 'keydown', 'touchend']) addEventListener(ev, () => { if (ac && ac.state !== 'running') ac.resume().catch(() => {}); }, { passive: true });

/* reverberación de sala: respuesta al impulso generada (reflexiones tempranas + cola que pierde agudos) */
function makeImpulse(len) {
  const sr = ac.sampleRate, n = Math.max(1, Math.floor(sr * len)), ir = ac.createBuffer(2, n, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch); let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr, env = Math.exp(-t * 6.9 / len);
      const damp = 0.25 + 0.7 * Math.exp(-t * 3 / len); // los agudos se apagan antes
      lp += damp * ((Math.random() * 2 - 1) - lp);
      d[i] = lp * env * (t < 0.012 ? t / 0.012 : 1);
    }
    for (const [at, g] of [[0.011, 0.5], [0.017, 0.35], [0.023, 0.3], [0.031, 0.22], [0.043, 0.18]]) { // reflexiones tempranas
      const k = Math.floor((at + (ch ? 0.0017 : 0)) * sr); if (k < n) d[k] += g * (ch ? -1 : 1);
    }
  }
  return ir;
}
function setRoom(name) {
  SOUND.room = ROOMS[name] ? name : 'hall'; store.set('pianola.room', SOUND.room);
  if (!ac) return;
  const r = ROOMS[SOUND.room];
  try { convolver.buffer = makeImpulse(r.len); } catch (e) {}
  wetBus.gain.value = r.wet; dryBus.gain.value = 1 - r.wet * 0.35;
}
function setQuality(q) { SOUND.quality = q === 'lite' ? 'lite' : 'full'; store.set('pianola.quality', SOUND.quality); if (ac && samplesState === 'ready') loadRest(); }

async function fetchBuf(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(url);
  const ab = await r.arrayBuffer();
  return new Promise((res, rej) => { const p = ac.decodeAudioData(ab, res, rej); if (p && p.then) p.then(res, rej); });
}
function soundEvent(state, pct) { document.dispatchEvent(new CustomEvent('pianola:sound', { detail: { state, pct } })); }
async function loadLayer(i) {
  let ok = 0;
  await Promise.all(SAMPLE_NOTES.map(async ([m, n]) => {
    if (banks[i].has(m)) { ok++; return; }
    try { banks[i].set(m, await fetchBuf(`samples/${LAYERS[i].dir}/${n}.mp3`)); ok++; } catch (e) {}
  }));
  return ok;
}
async function loadSamples() {
  if (samplesState !== 'idle') return;
  samplesState = 'loading'; soundEvent('loading', 0);
  // primero la capa "f" (la más usada) para que suene bien cuanto antes
  const ok = await loadLayer(2);
  samplesState = ok > 20 ? 'ready' : 'failed';
  soundEvent(samplesState, 1);
  if (samplesState === 'ready') loadRest();
}
let restLoading = false;
async function loadRest() {
  if (restLoading) return; restLoading = true;
  try {
    await Promise.all(SAMPLE_NOTES.map(async ([m, n]) => { if (!rels.has(m)) try { rels.set(m, await fetchBuf(`samples/rel/${n}.mp3`)); } catch (e) {} }));
    if (SOUND.quality === 'full') for (const i of [1, 3, 0]) { await loadLayer(i); soundEvent('ready', 1); }
  } finally { restLoading = false; }
  soundEvent('ready', 1);
}

/* ---------- voces ---------- */
const voices = new Map(); // midi -> [{src, g, t0}]
const MAX_VOICES = /iPhone|iPad|iPod|Android/.test(navigator.userAgent) ? 40 : 72;
let voiceCount = 0;
const selfPlayed = new Map(); // notas que suena la app (para que el micrófono no las confunda)

function nearest(bank, m) {
  let best = null, dist = 99;
  for (const [sm] of SAMPLE_NOTES) { const d = Math.abs(sm - m); if (d < dist && bank.has(sm)) { dist = d; best = sm; } }
  return best;
}
function pickLayer(vel) {
  let i = LAYERS.findIndex(l => vel <= l.max); if (i < 0) i = 3;
  // si esa capa aún no carga, la más cercana que sí exista
  for (const j of [i, i + 1, i - 1, 2, 1, 3, 0]) if (j >= 0 && j < 4 && banks[j].size > 20) return j;
  return -1;
}
function damperTau(m) { return m >= 89 ? null : m < 40 ? 0.28 : m < 55 ? 0.18 : m < 72 ? 0.11 : 0.07; }

function stopVoice(v, t, fast) {
  if (v.off && !(fast && v.sched)) return; v.off = true; v.sched = false;
  try {
    v.g.gain.cancelScheduledValues(t);
    v.g.gain.setValueAtTime(v.g.gain.value, t);
    v.g.gain.setTargetAtTime(0, t, fast ? 0.03 : (damperTau(v.m) ?? 0.9));
    v.src.stop(t + (fast ? 0.2 : 2.5));
  } catch (e) {}
}
/* empieza una nota; dur = segundos (o null para mantenerla hasta noteOff) */
function noteOn(m, vel = 0.7, dur = null) {
  const a = audio(); if (!a) return;
  selfPlayed.set(m, performance.now() + Math.min((dur ?? 1) + 0.8, 4) * 700);
  vel = Math.max(0.05, Math.min(1, vel));
  const li = samplesState === 'ready' ? pickLayer(vel) : -1;
  if (li < 0) return synthTone(a, m, dur ?? 0.8, vel);
  const bank = banks[li], sm = nearest(bank, m); if (sm == null) return synthTone(a, m, dur ?? 0.8, vel);
  const t = a.currentTime;
  // volver a tocar la misma tecla: la anterior se apaga rápido (como el apagador al re-ataque)
  (voices.get(m) || []).forEach(v => (!v.off || v.sched) && stopVoice(v, t, true));
  let live = 0; for (const arr of voices.values()) for (const v of arr) if (!v.off || v.sched) live++;
  if (live >= MAX_VOICES) { // polifonía máxima: se apaga la voz más antigua que sigue sonando
    let old = null; for (const arr of voices.values()) for (const v of arr) if ((!v.off || v.sched) && (!old || v.t0 < old.t0)) old = v;
    if (old) stopVoice(old, t, true);
  }
  const src = a.createBufferSource(); src.buffer = bank.get(sm);
  src.playbackRate.value = 2 ** ((m - sm) / 12);
  const g = a.createGain();
  // dentro de la capa, el volumen sigue la fuerza con una curva suave
  const lo = li ? LAYERS[li - 1].max : 0, hi = LAYERS[li].max;
  const within = (vel - lo) / Math.max(0.01, hi - lo);
  g.gain.value = 0.72 + 0.28 * Math.max(0, Math.min(1, within));
  src.connect(g); g.connect(dryBus);
  src.start(t);
  const v = { m, src, g, t0: t, off: false, vel };
  voiceCount++;
  src.onended = () => { voiceCount--; const arr = voices.get(m); if (arr) { const k = arr.indexOf(v); if (k >= 0) arr.splice(k, 1); } };
  if (!voices.has(m)) voices.set(m, []);
  voices.get(m).push(v);
  if (dur != null) { // nota con duración (canciones): se suelta sola
    const end = t + Math.max(0.08, dur);
    g.gain.setValueAtTime(g.gain.value, end);
    const tau = damperTau(m);
    g.gain.setTargetAtTime(0, end, tau ?? 0.9);
    src.stop(end + (tau ? Math.min(2, tau * 8) : 3));
    releaseNoise(m, vel, end);
    v.sched = true; // la suelta ya está programada; noteOff no la toca
  }
  return v;
}
function noteOff(m) {
  if (!ac) return;
  const t = ac.currentTime;
  for (const v of voices.get(m) || []) if (!v.off && !v.sched) { stopVoice(v, t); releaseNoise(m, v.vel, t); }
}
function releaseNoise(m, vel, when) {
  if (damperTau(m) == null || !rels.size) return; // sin apagador no hay ruido de apagador
  const sm = nearest(rels, m); if (sm == null) return;
  const s = ac.createBufferSource(), g = ac.createGain();
  s.buffer = rels.get(sm); g.gain.value = 0.18 + 0.25 * vel;
  s.connect(g); g.connect(dryBus); s.start(Math.max(when, ac.currentTime));
}
/* compatibilidad: nota con duración fija */
function tone(m, dur = 0.8, vel = 0.8) { return noteOn(m, vel, dur); }

function synthTone(a, m, dur, vel) {
  const t = a.currentTime, f = 440 * 2 ** ((m - 69) / 12);
  const g = a.createGain(), lp = a.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = Math.min(9000, f * 7);
  const len = Math.min(Math.max(dur, 0.25) + 0.6, 3.5);
  const peak = 0.22 * vel * (m < 48 ? 1.2 : 1);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + 0.006);
  g.gain.exponentialRampToValueAtTime(peak * 0.35, t + 0.25);
  g.gain.exponentialRampToValueAtTime(0.0008, t + len);
  for (const [mult, type, amp] of [[1, 'triangle', 1], [2, 'sine', 0.35], [3, 'sine', 0.12]]) {
    const o = a.createOscillator(), og = a.createGain();
    o.type = type; o.frequency.value = f * mult; og.gain.value = amp;
    o.connect(og); og.connect(lp); o.start(t); o.stop(t + len + 0.05);
  }
  lp.connect(g); g.connect(dryBus || a.destination);
}

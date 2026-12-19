/* Pianola — lógica principal */

/* ---------- estado ---------- */
const S = {
  song: null, notes: [], dur: 0, time: 0, playing: false,
  speed: 1, view: 3, mode: 'watch', keys: 'big', v3d: false, lesson: null, hands: { R: 'play', L: 'play' }, names: 'es', fingers: true, sheet: false, theme: 'noche',
  lo: 48, hi: 84, playIdx: 0, evalIdx: 0, waitFrom: 0, chord: null, chordErr: false,
  hits: 0, misses: 0, combo: 0, best: 0, points: 0, graded: 0, wrong: [],
  loop: { a: null, b: null, on: false, ramp: true, passErr: 0, passHits: 0 },
  pressed: new Map(), flash: [], pops: []
};
let TH = THEMES.noche.cv;
const GRADE = { perfect: ['¡Perfecto!', 1, 'ok'], good: ['Bien', 0.8, 'ok'], late: ['Tarde', 0.5, 'warn'], early: ['Temprano', 0.5, 'warn'], retry: ['Con error', 0.5, 'warn'], miss: ['Fallo', 0, 'bad'] };
const GCOL = () => ({ ok: '#2fc98a', warn: '#ffb23f', bad: '#ff4d6d' });

/* ---------- temas ---------- */
function applyTheme(name) {
  const t = THEMES[name] || THEMES.noche; S.theme = THEMES[name] ? name : 'noche';
  for (const [k, v] of Object.entries(t.css)) document.documentElement.style.setProperty(k, v);
  document.documentElement.style.colorScheme = name === 'claro' ? 'light' : 'dark';
  TH = { ...t.cv, sheetPaper: t.css['--sheet'], sheetInk: '#1c1526' };
  document.querySelector('meta[name=theme-color]').content = t.css['--bg'];
  $('dotR').style.cssText = `background:${TH.R};box-shadow:0 0 8px ${TH.R}`;
  $('dotL').style.cssText = `background:${TH.L};box-shadow:0 0 8px ${TH.L}`;
  $('themeSeg').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === S.theme));
  drawEmap();
}
$('themeSeg').innerHTML = Object.entries(THEMES).map(([k, t]) =>
  `<button type="button" data-v="${k}"><i style="background:linear-gradient(135deg,${t.cv.R},${t.cv.L}),${t.css['--bg']}"></i>${t.name}</button>`).join('');

/* ---------- cargar canción ---------- */
function setSong(song, keepLesson) {
  if (!keepLesson && S.lesson) leaveLessonState();
  if (REC.on) recStop(true);
  const notes = song.notes.map(n => ({ ...n, done: false, res: null, fx: n.f || 0, f: 0 })).sort((a, b) => a.t - b.t || a.m - b.m);
  assignFingers(notes);
  for (const n of notes) if (n.fx) n.f = n.fx; // las lecciones traen la digitación del maestro
  S.song = song; S.notes = notes; S.flats = !!song.flats;
  S.dur = notes.reduce((x, n) => Math.max(x, n.t + n.d), 0) + 0.5;
  let lo = 127, hi = 0;
  for (const n of notes) { lo = Math.min(lo, n.m); hi = Math.max(hi, n.m); }
  if (!notes.length) { lo = 48; hi = 72; }
  lo -= 2; hi += 2;
  while (hi - lo < 24) { lo--; hi++; }
  lo = Math.max(21, lo); hi = Math.min(108, hi);
  if (isBlack(lo)) lo--; if (isBlack(hi)) hi++;
  S.lo = lo; S.hi = hi;
  $('songName').textContent = song.name;
  S.loop.a = S.loop.b = null; setLoop(false); showAB();
  resetScore(); seekTo(0); pause();
  if (!keepLesson) store.set('pianola.last', song.id);
  loadTake();
  layout();
}
function resetScore() {
  Object.assign(S, { hits: 0, misses: 0, combo: 0, best: 0, points: 0, graded: 0, wrong: [] });
  for (const n of S.notes) n.res = null;
  score(); drawEmap();
}
function seekTo(t) {
  S.time = Math.max(0, Math.min(t, S.dur));
  takeSeek(S.time);
  S.playIdx = S.notes.findIndex(n => n.t >= S.time - 0.0001);
  if (S.playIdx < 0) S.playIdx = S.notes.length;
  S.evalIdx = S.playIdx;
  for (const n of S.notes) if (n.t >= S.time - 0.0001) n.done = false;
  S.waitFrom = S.time; S.chord = null; S.chordErr = false;
  $('waitMsg').style.display = 'none';
}

/* ---------- geometría ---------- */
const cv = $('cv'), cx = cv.getContext('2d');
const sc = $('sheet'), sx = sc.getContext('2d');
let W = 0, H = 0, dpr = 1, kbH = 0, keyX = {}, whiteW = 0, kbW = 0, camX = 0, camSnap = true;
function fit(canvas, ctx) {
  const r = canvas.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.round(r.width * d)); canvas.height = Math.max(1, Math.round(r.height * d));
  ctx.setTransform(d, 0, 0, d, 0, 0);
  return [r.width, r.height, d];
}
function layout() {
  [W, H, dpr] = fit(cv, cx);
  let whites = 0; for (let m = S.lo; m <= S.hi; m++) if (!isBlack(m)) whites++;
  // teclas legibles: en pantallas angostas el teclado es más ancho que la pantalla y la cámara sigue la música
  const minW = W < 520 ? 27 : W < 900 ? 22 : 16;
  whiteW = S.keys === 'all' ? W / Math.max(1, whites) : Math.max(W / Math.max(1, whites), minW);
  kbW = whiteW * whites;
  kbH = Math.max(70, Math.min(H * 0.28, whiteW * 5, 180));
  camSnap = true;
  keyX = {}; let i = 0;
  for (let m = S.lo; m <= S.hi; m++) {
    if (isBlack(m)) keyX[m] = { x: i * whiteW - whiteW * 0.31, w: whiteW * 0.62, black: true };
    else { keyX[m] = { x: i * whiteW, w: whiteW, black: false }; i++; }
  }
  if (S.sheet) { const [w, h] = fit(sc, sx); SH.w = w; SH.h = h; } else SH.w = 0;
  drawEmap();
}
const SH = { w: 0, h: 0 };
const ro = new ResizeObserver(layout); ro.observe(cv); ro.observe(sc);
function keyAt(x, y) {
  const top = H - kbH; if (y < top) return null;
  x += camX;
  if (y < top + kbH * 0.62) for (let m = S.lo; m <= S.hi; m++) { const k = keyX[m]; if (k.black && x >= k.x && x < k.x + k.w) return m; }
  for (let m = S.lo; m <= S.hi; m++) { const k = keyX[m]; if (!k.black && x >= k.x && x < k.x + k.w) return m; }
  return null;
}

/* ---------- cámara del teclado ---------- */
let rotateHinted = false;
function updateCam(dt) {
  const maxX = Math.max(0, kbW - W);
  if (maxX <= 0) { camX = 0; return; }
  // rangos de lo que viene: todo junto y por mano
  const R = { all: [Infinity, -Infinity], R: [Infinity, -Infinity], L: [Infinity, -Infinity] };
  const ahead = Math.min(S.view, 2.2);
  let firstOf = { R: null, L: null };
  for (const n of S.notes) {
    if (n.t > S.time + ahead) break;
    if (n.t + n.d < S.time || S.hands[n.h] === 'off') continue;
    const k = keyX[n.m]; if (!k) continue;
    for (const key of ['all', n.h]) { R[key][0] = Math.min(R[key][0], k.x); R[key][1] = Math.max(R[key][1], k.x + k.w); }
    if (!firstOf[n.h]) firstOf[n.h] = k;
  }
  if (R.all[0] === Infinity) return;
  const fits = ([a, b]) => b - a <= W - whiteW;
  let target;
  if (fits(R.all)) target = (R.all[0] + R.all[1]) / 2 - W / 2;
  else {
    // no cabe todo: seguir la mano que tocas tú; si tocas las dos o ninguna, la melodía (derecha)
    const me = S.hands.R === 'me' && S.hands.L !== 'me' ? 'R' : S.hands.L === 'me' && S.hands.R !== 'me' ? 'L' : 'R';
    const h = R[me][0] !== Infinity ? me : (me === 'R' ? 'L' : 'R');
    target = fits(R[h]) ? (R[h][0] + R[h][1]) / 2 - W / 2 : firstOf[h].x + firstOf[h].w / 2 - W / 2;
    if (!rotateHinted && H > W && S.playing) { rotateHinted = true; toast('Gira el teléfono para ver más teclas'); }
  }
  target = Math.max(0, Math.min(maxX, target));
  if (camSnap) { camX = target; camSnap = false; }
  else camX += (target - camX) * (1 - Math.exp(-dt * 3.5));
}

/* ---------- dibujo ---------- */
function rr(c, x, y, w, h, r) { r = Math.max(0, Math.min(r, w / 2, h / 2)); c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); }
const label = m => S.names === 'es' ? (S.flats ? ESb : ES)[m % 12] : S.names === 'en' ? (S.flats ? ENb : EN)[m % 12] : '';
const col = h => TH[h], col2 = h => TH[h + '2'];
const sparks = [];
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
// iPhone/iPad: menos sombras para que siempre vaya fluido
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let LITE = IOS;
function burst(m, hand, n = 10) {
  const k = keyX[m]; if (!k || reduce || sparks.length > (LITE ? 120 : 320)) return;
  if (LITE) n = Math.ceil(n / 2);
  const top = H - kbH;
  for (let i = 0; i < n; i++) sparks.push({
    x: k.x + k.w / 2 + (Math.random() - 0.5) * k.w * 0.6, y: top - 2,
    vx: (Math.random() - 0.5) * 90, vy: -60 - Math.random() * 160,
    life: 0, max: 0.45 + Math.random() * 0.4, c: Math.random() < 0.5 ? col(hand) : col2(hand), r: 1 + Math.random() * 2
  });
}

function draw(dt) {
  const c = cx, top = H - kbH, pps = top / S.view, now = S.time;
  const bg = c.createLinearGradient(0, 0, 0, top);
  bg.addColorStop(0, TH.stage[0]); bg.addColorStop(1, TH.stage[1]);
  c.fillStyle = bg; c.fillRect(0, 0, W, H);
  // zona de repetición
  if (!S.v3d && S.loop.a != null && S.loop.b != null) {
    const ya = top - (S.loop.a - now) * pps, yb = top - (S.loop.b - now) * pps;
    c.fillStyle = S.loop.on ? TH.L + '14' : TH.L + '08';
    c.fillRect(0, Math.max(0, yb), W, Math.min(top, ya) - Math.max(0, yb));
    c.fillStyle = TH.L + '88';
    if (yb > 0 && yb < top) c.fillRect(0, yb, W, 1);
  }
  c.save(); c.translate(-camX, 0);
  const vx0 = camX - whiteW, vx1 = camX + W + whiteW, vis = k => k && k.x + k.w >= vx0 && k.x <= vx1;
  const offL = [], offR = [];
  const lit = new Map();
  if (S.v3d) { c.restore(); draw3D(c, top, now, lit, offL, offR, vis, vx0); c.save(); c.translate(-camX, 0); }
  else drawNotes2D(c, top, pps, now, lit, offL, offR, vis, vx0);
  // haces de luz
  for (const [m, hnd] of lit) {
    const k = keyX[m]; if (!k) continue;
    const g = c.createLinearGradient(0, top - 90, 0, top);
    g.addColorStop(0, col(hnd) + '00'); g.addColorStop(1, col(hnd) + '66');
    c.fillStyle = g; c.fillRect(k.x, top - 90, k.w, 90);
  }
  // línea de impacto
  const lg = c.createLinearGradient(camX, 0, camX + W, 0);
  TH.line.forEach((cc, i) => lg.addColorStop(i / (TH.line.length - 1), cc));
  c.save(); c.shadowColor = TH.line[1]; c.shadowBlur = LITE ? 0 : 14; c.fillStyle = lg; c.fillRect(camX, top - 3, W, 3); c.restore();
  // teclado
  c.fillStyle = TH.kb; c.fillRect(camX, top, W, kbH);
  for (let m = S.lo; m <= S.hi; m++) {
    const k = keyX[m]; if (k.black || !vis(k)) continue;
    const press = S.pressed.has(m), h = lit.get(m);
    const g = c.createLinearGradient(0, top, 0, H);
    if (h) { g.addColorStop(0, col2(h)); g.addColorStop(1, col(h)); }
    else if (press) { g.addColorStop(0, '#ffe3d6'); g.addColorStop(1, '#f2b9a4'); }
    else { g.addColorStop(0, TH.white[0]); g.addColorStop(0.08, TH.white[1]); g.addColorStop(0.85, TH.white[2]); g.addColorStop(1, TH.white[3]); }
    c.fillStyle = g;
    const down = h || press ? 2 : 0;
    rr(c, k.x + 1, top + down, k.w - 2, kbH - 3 - down, 6); c.fill();
    if (S.names !== 'none' && whiteW > 15) {
      c.fillStyle = h ? '#1a0d12' : m % 12 === 0 ? TH.keyText[0] : TH.keyText[1];
      c.font = `${m % 12 === 0 ? 700 : 500} ${Math.min(13, Math.max(9.5, whiteW * 0.38))}px Inter,system-ui,sans-serif`; c.textAlign = 'center';
      c.fillText(label(m) + (m % 12 === 0 ? Math.floor(m / 12) - 1 : ''), k.x + k.w / 2, H - 12);
    }
  }
  const sg = c.createLinearGradient(0, top, 0, top + 14);
  sg.addColorStop(0, '#000000aa'); sg.addColorStop(1, '#00000000');
  c.fillStyle = sg; c.fillRect(camX, top, W, 14);
  for (let m = S.lo; m <= S.hi; m++) {
    const k = keyX[m]; if (!k.black || !vis(k)) continue;
    const press = S.pressed.has(m), h = lit.get(m);
    const bh = kbH * 0.62, g = c.createLinearGradient(0, top, 0, top + bh);
    if (h) { g.addColorStop(0, col(h)); g.addColorStop(1, col2(h)); }
    else if (press) { g.addColorStop(0, '#5a4470'); g.addColorStop(1, '#7d5f96'); }
    else { g.addColorStop(0, TH.black[0]); g.addColorStop(0.8, TH.black[1]); g.addColorStop(1, TH.black[2]); }
    c.save(); if (!LITE) { c.shadowColor = h ? col(h) : '#000'; c.shadowBlur = h ? 14 : 6; c.shadowOffsetY = h ? 0 : 3; }
    c.fillStyle = g; rr(c, k.x, top - 1, k.w, bh, 4); c.fill(); c.restore();
    if (!h) { c.fillStyle = '#ffffff22'; c.fillRect(k.x + k.w * 0.2, top + bh - 7, k.w * 0.6, 2); }
  }
  // chispas
  c.save(); c.globalCompositeOperation = 'lighter';
  for (let i = sparks.length - 1; i >= 0; i--) {
    const p = sparks[i]; p.life += dt;
    if (p.life > p.max) { sparks.splice(i, 1); continue; }
    p.vy += 260 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.y > top) continue;
    c.globalAlpha = 1 - p.life / p.max; c.fillStyle = p.c;
    c.beginPath(); c.arc(p.x, p.y, p.r, 0, 6.283); c.fill();
  }
  c.restore();
  // destellos y calificaciones flotantes
  const t0 = performance.now(), gc = GCOL();
  S.flash = S.flash.filter(f => t0 - f.at < 450);
  for (const f of S.flash) {
    const k = keyX[f.m]; if (!k) continue;
    c.save(); c.globalAlpha = 1 - (t0 - f.at) / 450; c.fillStyle = f.ok ? gc.ok : gc.bad; c.shadowColor = c.fillStyle; c.shadowBlur = 16;
    rr(c, k.x + 1, top - 10, k.w - 2, 5, 2); c.fill(); c.restore();
  }
  S.pops = S.pops.filter(p => t0 - p.at < 700);
  for (const p of S.pops) {
    const k = keyX[p.m]; if (!k) continue;
    const a = (t0 - p.at) / 700;
    c.save(); c.globalAlpha = 1 - a * a; c.fillStyle = gc[p.c]; c.font = '700 14px Sora,Inter,sans-serif'; c.textAlign = 'center';
    c.shadowColor = '#000'; c.shadowBlur = 6;
    c.fillText(p.text, Math.min(camX + W - 44, Math.max(camX + 44, k.x + k.w / 2)), top - 22 - a * 36); c.restore();
  }
  c.restore();
  // flechas: notas que vienen fuera de la pantalla
  for (const [list, left] of [[offL, true], [offR, false]]) {
    for (const [y, hnd] of list) {
      const x = left ? 4 : W - 4, d = left ? 1 : -1, yy = Math.max(14, y);
      c.fillStyle = col(hnd); c.globalAlpha = 0.9;
      c.beginPath(); c.moveTo(x, yy); c.lineTo(x + 10 * d, yy - 8); c.lineTo(x + 10 * d, yy + 8); c.closePath(); c.fill();
      c.globalAlpha = 1;
    }
  }
  if (kbW > W + 1) { // barra que indica qué parte del teclado se ve
    const bw = W * W / kbW, bx = camX / kbW * W;
    c.fillStyle = '#ffffff22'; c.fillRect(0, H - 3, W, 3);
    c.fillStyle = '#ffffffaa'; c.fillRect(bx, H - 3, bw, 3);
  }
}

function drawNotes2D(c, top, pps, now, lit, offL, offR, vis, vx0) {
  // carriles y octavas
  for (let m = S.lo; m <= S.hi; m++) {
    const k = keyX[m]; if (!vis(k)) continue;
    if (k.black) { c.fillStyle = TH.lane; c.fillRect(k.x, 0, k.w, top); }
    if (m % 12 === 0) { const g = c.createLinearGradient(0, 0, 0, top); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, TH.octave); c.fillStyle = g; c.fillRect(k.x, 0, 1, top); }
  }
  // notas
  for (const n of S.notes) {
    if (n.t > now + S.view + 0.1) break;
    if (n.t + n.d < now - 0.05) continue;
    if (S.hands[n.h] === 'off') continue;
    const k = keyX[n.m]; if (!k) continue;
    const yb = top - (n.t - now) * pps, h = Math.max(8, n.d * pps);
    if (!vis(k)) { if (n.t >= now - 0.05 && !n.done) (k.x < vx0 ? offL : offR).push([Math.min(yb, top - 8), n.h]); continue; }
    const w = k.black ? k.w - 1 : k.w - 4, x = k.black ? k.x + 0.5 : k.x + 2;
    const sounding = n.t <= now && now < n.t + n.d;
    if (sounding) lit.set(n.m, n.h);
    const waiting = S.chord && S.chord.includes(n) && !n.done;
    const y0 = yb - h, y1 = Math.min(yb, top);
    if (y1 - y0 < 1) continue;
    const near = n.t - now < 0.5;
    const g = c.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, col2(n.h)); g.addColorStop(1, col(n.h));
    c.save();
    c.globalAlpha = n.res === 'miss' ? 0.25 : n.done ? 0.35 : (k.black ? 0.92 : 1);
    if (sounding && !n.done && !LITE) { c.shadowColor = col(n.h); c.shadowBlur = 18; }
    else if (near && !n.done && !LITE) { c.shadowColor = col(n.h); c.shadowBlur = 10; }
    c.fillStyle = g; rr(c, x, y0, w, y1 - y0, Math.min(7, w / 3)); c.fill();
    c.restore();
    if (n.res === 'miss') { c.strokeStyle = '#ff4d6d'; c.lineWidth = 1.5; rr(c, x, y0, w, y1 - y0, 6); c.stroke(); }
    c.fillStyle = '#ffffff40'; c.fillRect(x + 2, y0 + 3, Math.max(1, w * 0.12), Math.max(0, y1 - y0 - 6));
    if (waiting) {
      const pulse = 0.6 + 0.4 * Math.sin(performance.now() / 160);
      c.save(); c.strokeStyle = `rgba(255,255,255,${pulse})`; c.lineWidth = 2; c.shadowColor = '#fff'; c.shadowBlur = 12;
      rr(c, x - 1, y0 - 1, w + 2, y1 - y0 + 2, 7); c.stroke(); c.restore();
    }
    let by = y1 - 6;
    const t = label(n.m);
    if (t && h > 16 && w > 12 && yb > 14) {
      let fs = Math.min(13, Math.max(10, w * 0.44));
      c.font = `600 ${fs}px Inter,system-ui,sans-serif`;
      const tw = c.measureText(t).width;
      if (tw > w - 3) { fs = fs * (w - 3) / tw; c.font = `600 ${fs}px Inter,system-ui,sans-serif`; }
      if (fs >= 7.5) {
        c.fillStyle = TH.label; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
        c.fillText(t, x + w / 2, by); by -= fs + 5;
      }
    }
    if (S.fingers && n.f && h > (t ? 38 : 22) && w > 11 && by - 8 > y0) {
      const r = Math.min(9.5, w * 0.45);
      c.fillStyle = '#ffffffee'; c.beginPath(); c.arc(x + w / 2, by - r + 3, r, 0, 6.283); c.fill();
      c.fillStyle = col(n.h); c.font = `700 ${r * 1.3}px Sora,Inter,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(n.f, x + w / 2, by - r + 3.5); c.textBaseline = 'alphabetic';
    }
  }
  // tu toma grabada: contornos punteados
  if (REC.take && REC.show && !REC.on) {
    c.save(); c.setLineDash([4, 3]); c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 1.6;
    for (const n of REC.take.notes) {
      if (n.t > now + S.view + 0.1) break;
      if (n.t + n.d < now - 0.05) continue;
      const k = keyX[n.m]; if (!vis(k)) continue;
      const yb = top - (n.t - now) * pps, h = Math.max(8, n.d * pps), y0 = yb - h, y1 = Math.min(yb, top);
      if (y1 - y0 < 1) continue;
      rr(c, k.black ? k.x + 0.5 : k.x + 2, y0, k.black ? k.w - 1 : k.w - 4, y1 - y0, 6); c.stroke();
    }
    c.restore();
  }
}

/* ---------- vista 3D: pista en perspectiva ---------- */
function draw3D(c, top, now, lit, offL, offR, vis, vx0) {
  // en pantallas angostas la perspectiva es más suave para que las notas lejanas se sigan leyendo
  const narrow = W < 600, hor = Math.max(16, top * 0.05), K = narrow ? 1.6 : 2.4, FAR = 1.12, sFar = narrow ? 0.55 : 0.3, Q1 = 1 - 1 / (1 + K * FAR);
  const q = d => (1 - 1 / (1 + K * Math.max(0, d))) / Q1;
  const Y = d => top - (top - hor) * q(d);
  const Sc = d => 1 - (1 - sFar) * q(d);
  const X = (xw, d) => W / 2 + (xw - camX - W / 2) * Sc(d);
  const v = S.view;
  const x0w = Math.max(0, camX - whiteW * 2), x1w = Math.min(kbW, camX + W + whiteW * 2);
  // suelo de la pista
  const fg = c.createLinearGradient(0, hor, 0, top);
  fg.addColorStop(0, TH.stage[0]); fg.addColorStop(1, TH.stage[1]);
  c.fillStyle = fg; c.beginPath();
  c.moveTo(X(x0w, 0), top); c.lineTo(X(x1w, 0), top); c.lineTo(X(x1w, FAR), Y(FAR)); c.lineTo(X(x0w, FAR), Y(FAR)); c.closePath(); c.fill();
  // carriles de teclas negras y líneas de octava
  for (let m = S.lo; m <= S.hi; m++) {
    const k = keyX[m]; if (!vis(k)) continue;
    if (k.black) {
      c.fillStyle = TH.lane; c.beginPath();
      c.moveTo(X(k.x, 0), top); c.lineTo(X(k.x + k.w, 0), top); c.lineTo(X(k.x + k.w, FAR), Y(FAR)); c.lineTo(X(k.x, FAR), Y(FAR)); c.closePath(); c.fill();
    }
    if (m % 12 === 0) { c.strokeStyle = TH.octave; c.lineWidth = 1; c.beginPath(); c.moveTo(X(k.x, 0), top); c.lineTo(X(k.x, FAR), Y(FAR)); c.stroke(); }
  }
  // líneas de tiempo (cada segundo de la canción)
  for (let t = Math.ceil(now); t < now + v * FAR; t++) {
    const d = (t - now) / v, y = Y(d);
    c.globalAlpha = 0.5 * (1 - q(d)); c.strokeStyle = TH.octave; c.lineWidth = 1;
    c.beginPath(); c.moveTo(X(x0w, d), y); c.lineTo(X(x1w, d), y); c.stroke();
  }
  c.globalAlpha = 1;
  // notas: de la más lejana a la más cercana
  const list = [];
  for (const n of S.notes) {
    if (n.t > now + v * FAR) break;
    if (n.t + n.d < now - 0.05 || S.hands[n.h] === 'off') continue;
    const k = keyX[n.m]; if (!k) continue;
    const sounding = n.t <= now && now < n.t + n.d;
    if (sounding) lit.set(n.m, n.h);
    if (!vis(k)) { if (n.t >= now - 0.05 && !n.done) (k.x < vx0 ? offL : offR).push([Y((n.t - now) / v), n.h]); continue; }
    list.push(n);
  }
  list.reverse();
  const quad = (xa, wa, d0, d1) => {
    c.beginPath();
    c.moveTo(X(xa, d0), Y(d0)); c.lineTo(X(xa + wa, d0), Y(d0)); c.lineTo(X(xa + wa, d1), Y(d1)); c.lineTo(X(xa, d1), Y(d1)); c.closePath();
  };
  for (const n of list) {
    const k = keyX[n.m];
    const d0 = Math.max(0, (n.t - now) / v), d1 = Math.min(FAR, Math.max((n.t + n.d - now) / v, d0 + 0.012));
    if (d1 <= 0) continue;
    const xa = k.black ? k.x + 0.5 : k.x + 2, wa = k.black ? k.w - 1 : k.w - 4;
    const y0 = Y(d0), y1 = Y(d1), sounding = n.t <= now && now < n.t + n.d;
    const g = c.createLinearGradient(0, y1, 0, y0);
    g.addColorStop(0, col2(n.h)); g.addColorStop(1, col(n.h));
    c.save();
    c.globalAlpha = (n.res === 'miss' ? 0.25 : n.done ? 0.35 : 1) * (1 - 0.35 * q(d0));
    if (sounding && !n.done && !LITE) { c.shadowColor = col(n.h); c.shadowBlur = 18; }
    c.fillStyle = g; quad(xa, wa, d0, d1); c.fill();
    c.restore();
    // canto superior para dar volumen
    c.fillStyle = '#ffffff55'; c.beginPath();
    c.moveTo(X(xa, d1), Y(d1)); c.lineTo(X(xa + wa, d1), Y(d1)); c.lineTo(X(xa + wa, d1), Y(d1) + 2); c.lineTo(X(xa, d1), Y(d1) + 2); c.fill();
    if (S.chord && S.chord.includes(n) && !n.done) {
      const pulse = 0.6 + 0.4 * Math.sin(performance.now() / 160);
      c.save(); c.strokeStyle = `rgba(255,255,255,${pulse})`; c.lineWidth = 2; quad(xa - 1, wa + 2, d0, d1); c.stroke(); c.restore();
    }
    const ww = (X(xa + wa, d0) - X(xa, d0)), hh = y0 - y1, cxn = (X(xa, d0) + X(xa + wa, d0)) / 2;
    let by = y0 - 6;
    const t = label(n.m);
    if (t && ww > 12 && hh > 14) {
      let fs = Math.min(13, Math.max(9, ww * 0.44));
      c.font = `600 ${fs}px Inter,system-ui,sans-serif`;
      const tw = c.measureText(t).width; if (tw > ww - 3) { fs *= (ww - 3) / tw; c.font = `600 ${fs}px Inter,system-ui,sans-serif`; }
      if (fs >= 7.5) { c.fillStyle = TH.label; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText(t, cxn, by); by -= fs + 5; }
    }
    if (S.fingers && n.f && ww > 11 && by - 14 > y1) {
      const r = Math.min(9.5, ww * 0.42);
      c.fillStyle = '#ffffffee'; c.beginPath(); c.arc(cxn, by - r + 3, r, 0, 6.283); c.fill();
      c.fillStyle = col(n.h); c.font = `700 ${r * 1.3}px Sora,Inter,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(n.f, cxn, by - r + 3.5); c.textBaseline = 'alphabetic';
    }
  }
  // toma grabada
  if (REC.take && REC.show && !REC.on) {
    c.save(); c.setLineDash([4, 3]); c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 1.5;
    for (const n of REC.take.notes) {
      if (n.t > now + v * FAR) break;
      if (n.t + n.d < now - 0.05) continue;
      const k = keyX[n.m]; if (!vis(k)) continue;
      const d0 = Math.max(0, (n.t - now) / v), d1 = Math.min(FAR, Math.max((n.t + n.d - now) / v, d0 + 0.012));
      quad(k.black ? k.x + 0.5 : k.x + 2, k.black ? k.w - 1 : k.w - 4, d0, d1); c.stroke();
    }
    c.restore();
  }
  // niebla al fondo
  const fog = c.createLinearGradient(0, 0, 0, hor + (top - hor) * 0.35);
  fog.addColorStop(0, TH.stage[0]); fog.addColorStop(1, TH.stage[0] + '00');
  c.fillStyle = fog; c.fillRect(0, 0, W, hor + (top - hor) * 0.35);
}

/* ---------- mapa de errores ---------- */
function drawEmap() {
  for (const [id, tall] of [['emap', false], ['sumMap', true]]) {
    const el = $(id); if (!el || !el.getBoundingClientRect().width) continue;
    const c = el.getContext('2d'); const [w, h] = fit(el, c);
    c.clearRect(0, 0, w, h);
    if (!S.dur) continue;
    const X = t => t / S.dur * w, gc = GCOL();
    if (S.loop.a != null && S.loop.b != null) { c.fillStyle = TH.L + '40'; c.fillRect(X(S.loop.a), 0, X(S.loop.b) - X(S.loop.a), h); }
    for (const n of S.notes) {
      if (!n.res) continue;
      c.fillStyle = gc[GRADE[n.res][2]];
      const bh = n.res === 'miss' ? h : n.res === 'perfect' || n.res === 'good' ? h * 0.45 : h * 0.7;
      c.fillRect(X(n.t), h - bh, Math.max(2, tall ? 3 : 2), bh);
    }
    c.fillStyle = gc.bad;
    for (const t of S.wrong) c.fillRect(X(t), 0, 2, h * 0.35);
  }
}
let emapTimer = 0;
const emapSoon = () => { clearTimeout(emapTimer); emapTimer = setTimeout(drawEmap, 120); };
$('emap').addEventListener('click', e => {
  const r = $('emap').getBoundingClientRect(); seekTo((e.clientX - r.left) / r.width * S.dur);
});

/* ---------- reloj ---------- */
let last = 0;
let frameErrors = 0;
function frame(ts) {
  try { tick(ts); } catch (err) { if (frameErrors++ < 3) console.error(err); }
  requestAnimationFrame(frame);
}
function tick(ts) {
  const dt = last ? Math.min(0.1, (ts - last) / 1000) : 0; last = ts;
  if (S.playing) {
    let next = S.time + dt * S.speed;
    if (S.mode === 'wait') {
      if (!S.chord) { S.chord = nextChord(); S.chordErr = false; }
      if (S.chord) { const ct = S.chord[0].t; if (next >= ct) { next = ct; $('waitMsg').style.display = 'block'; } }
    }
    while (S.playIdx < S.notes.length && S.notes[S.playIdx].t <= next) {
      const n = S.notes[S.playIdx];
      if (S.hands[n.h] === 'play' && REC.listen !== 'take') tone(n.m, (n.sd || n.d) / S.speed, n.v ?? (n.h === 'R' ? 0.72 : 0.56));
      if (S.hands[n.h] !== 'off') burst(n.m, n.h, 8);
      S.playIdx++;
    }
    // notas no tocadas a tiempo (solo en "Ver y escuchar")
    if (S.mode === 'watch') {
      const win = 0.3 * S.speed;
      while (S.evalIdx < S.notes.length && S.notes[S.evalIdx].t + win < next) {
        const n = S.notes[S.evalIdx++];
        if (S.hands[n.h] === 'me' && !n.done) grade(n, 'miss');
      }
    }
    takePlayback(S.time, next);
    S.time = next;
    if (S.loop.on && S.loop.b != null && S.time >= S.loop.b) loopPass();
    else if (S.time >= S.dur) { pause(); S.time = S.dur; finish(); }
  }
  if (!seeking) setRange($('seek'), S.dur ? Math.round(S.time / S.dur * 1000) : 0);
  $('tNow').textContent = fmt(S.time); $('tDur').textContent = fmt(S.dur);
  updateCam(dt);
  draw(dt);
  if (S.sheet && SH.w > 0) drawSheet(sx, SH.w, SH.h, S.notes, S.time, Math.max(2.5, S.view * 1.3), TH, S.hands, S.names, S.flats);
  // ajuste FPS: si va lento, se apagan los efectos caros
  if (dt > 0) { fps = fps * 0.95 + (1 / dt) * 0.05; if (!LITE && fps < 40 && ts > 4000) LITE = true; }
}
let fps = 60;
function nextChord() {
  let first = null;
  for (const n of S.notes) { if (n.t < S.waitFrom - 0.0001 || n.done || S.hands[n.h] !== 'me') continue; first = n; break; }
  if (!first) return null;
  return S.notes.filter(n => !n.done && S.hands[n.h] === 'me' && n.t >= first.t - 0.0001 && n.t <= first.t + 0.07);
}

/* ---------- calificar ---------- */
function grade(n, g) {
  n.res = g; n.done = true;
  const [text, pts, kind] = GRADE[g];
  S.graded++; S.points += pts;
  if (g === 'miss') { S.misses++; S.combo = 0; S.loop.passErr++; }
  else { S.hits++; S.combo++; S.best = Math.max(S.best, S.combo); S.loop.passHits++; if (kind !== 'ok') S.loop.passErr++; burst(n.m, n.h, 16); }
  S.pops.push({ m: n.m, text, c: kind, at: performance.now() });
  score(g !== 'miss'); emapSoon();
}
function press(m, fromMidi, vel = 0.8, mic = false) {
  if (GAME.active) { if (!fromMidi) noteOn(m, vel); GAME.onPress(m, mic); return; }
  if (!fromMidi) noteOn(m, vel); // suena mientras la tecla siga presionada
  S.pressed.set(m, performance.now());
  recPress(m, vel, mic);
  if (mic) setTimeout(() => release(m), 180);
  const mine = S.hands.R === 'me' || S.hands.L === 'me';
  if (!mine) return;
  if (S.mode === 'wait' && S.chord) {
    // vale tocarla mientras ya va bajando, aunque aún no llegue a la línea
    const n = S.chord.find(n => n.m === m && !n.done && n.t - S.time < Math.max(1.2, S.view * 0.8));
    if (n) grade(n, S.chordErr ? 'retry' : 'perfect');
    else if (!mic && !S.chord.some(n => n.m === m)) wrongPress(m);
    if (S.chord.every(n => n.done)) { S.waitFrom = S.chord[0].t + 0.071; S.chord = null; $('waitMsg').style.display = 'none'; }
    return;
  }
  if (!S.playing) return;
  const win = 0.3 * S.speed;
  let best = null;
  for (const n of S.notes) {
    if (n.t > S.time + win) break;
    if (n.m === m && !n.done && S.hands[n.h] === 'me' && Math.abs(n.t - S.time) <= win && (!best || Math.abs(n.t - S.time) < Math.abs(best.t - S.time))) best = n;
  }
  if (best) {
    const d = (S.time - best.t) / S.speed; // segundos reales
    grade(best, Math.abs(d) <= 0.08 ? 'perfect' : Math.abs(d) <= 0.16 ? 'good' : d > 0 ? 'late' : 'early');
  } else if (!mic) wrongPress(m);
}
function wrongPress(m) {
  S.chordErr = true; S.misses++; S.combo = 0; S.loop.passErr++; S.wrong.push(S.time);
  S.flash.push({ m, ok: false, at: performance.now() }); score(false); emapSoon();
}
function release(m) { S.pressed.delete(m); recRelease(m); noteOff(m); if (GAME.active) GAME.pressed.delete(m); }
const accuracy = () => { const den = S.graded + S.wrong.length * 0.5; return den ? S.points / den : null; };
function score(pop) {
  $('sHits').textContent = S.hits; $('sMiss').textContent = S.misses; $('sBest').textContent = S.best;
  $('combo').textContent = S.combo;
  const a = accuracy(); $('acc').textContent = a == null ? '—' : Math.round(a * 100) + '%';
  if (pop) { const c = $('combo'); c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); }
}

/* ---------- repetir una parte ---------- */
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('show'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), 1800); }
function showAB() { $('abA').textContent = S.loop.a == null ? '—' : fmt(S.loop.a); $('abB').textContent = S.loop.b == null ? '—' : fmt(S.loop.b); drawEmap(); }
function setLoop(on) {
  S.loop.on = on && S.loop.a != null && S.loop.b != null && S.loop.b > S.loop.a;
  segOn('loopSeg', S.loop.on ? 'on' : 'off');
  S.loop.passErr = 0; S.loop.passHits = 0;
  if (S.loop.on && (S.time < S.loop.a || S.time > S.loop.b)) seekTo(S.loop.a);
}
function loopPass() {
  const clean = S.loop.passErr === 0 && S.loop.passHits > 0;
  if (S.loop.ramp && clean && S.speed < 1) { setSpeed(Math.min(1, Math.round((S.speed + 0.1) * 100) / 100)); toast(`¡Sin fallos! Ahora a ${Math.round(S.speed * 100)}%`); }
  else if (clean) toast('¡Sin fallos!');
  else if (S.loop.passHits || S.loop.passErr) toast(`Otra vez · ${S.loop.passErr} error${S.loop.passErr === 1 ? '' : 'es'}`);
  for (const n of S.notes) if (n.t >= S.loop.a - 0.001 && n.t < S.loop.b) n.res = null;
  S.loop.passErr = 0; S.loop.passHits = 0;
  seekTo(S.loop.a); emapSoon();
}
$('setA').onclick = () => { S.loop.a = S.time; if (S.loop.b != null && S.loop.b <= S.loop.a) S.loop.b = null; showAB(); };
$('setB').onclick = () => {
  if (S.loop.a == null || S.time <= S.loop.a + 0.5) { toast('Primero marca el inicio, y el fin más adelante'); return; }
  S.loop.b = S.time; showAB(); setLoop(true); toast('Repitiendo esta parte');
};

/* ---------- resumen al terminar ---------- */
function finish() {
  if (REC.on) recStop();
  if (!S.graded) return;
  const a = accuracy(), stars = a >= 0.9 ? 3 : a >= 0.75 ? 2 : a >= 0.5 ? 1 : 0;
  const cnt = k => S.notes.filter(n => n.res === k).length;
  $('sumTitle').textContent = stars === 3 ? '¡Excelente!' : stars === 2 ? '¡Muy bien!' : stars === 1 ? '¡Vas bien!' : 'Sigue practicando';
  $('sumStars').innerHTML = [0, 1, 2].map(i => `<span class="${i < stars ? '' : 'off'}">★</span>`).join('');
  $('sumAcc').textContent = Math.round(a * 100) + '%';
  const items = [['Perfectas', cnt('perfect'), 'var(--ok)'], ['Bien', cnt('good'), 'var(--ok)'], ['A destiempo', cnt('late') + cnt('early') + cnt('retry'), 'var(--warn)'], ['Fallos', cnt('miss') + S.wrong.length, 'var(--bad)'], ['Mejor racha', S.best, 'var(--ink)']];
  $('sumStats').innerHTML = items.map(([l, v, c]) => `<div class="stat"><small>${l}</small><b class="num" style="color:${c}">${v}</b></div>`).join('');
  const hard = hardest();
  $('sumHint').textContent = hard ? `La parte más difícil está entre ${fmt(hard[0])} y ${fmt(hard[1])}.` : 'No encontré una parte con muchos errores. ¡Bien!';
  $('sumHard').style.display = hard ? '' : 'none';
  const st = store.get('pianola.stats', {}), prev = st[S.song.id] || { stars: 0, acc: 0, plays: 0 };
  st[S.song.id] = { stars: Math.max(prev.stars, stars), acc: Math.max(prev.acc, a), plays: prev.plays + 1 };
  store.set('pianola.stats', st);
  const L = S.lesson;
  $('sumNext').hidden = true;
  if (L && L.index != null) {
    const prog = courseProg(), id = LESSONS[L.index].id;
    prog[id] = Math.max(prog[id] || 0, stars); store.set('pianola.course', prog);
    if (stars >= 1 && L.index + 1 < LESSONS.length) {
      $('sumNext').hidden = false; $('sumNext').textContent = 'Siguiente lección: ' + LESSONS[L.index + 1].title;
      $('sumNext').onclick = () => { $('sum').classList.remove('open'); startLesson(L.index + 1); };
    }
    if (stars < 1) $('sumHint').textContent += ' Consigue al menos una estrella (50%) para abrir la siguiente lección.';
  }
  $('sum').classList.add('open'); requestAnimationFrame(drawEmap);
}
function hardest() {
  const ev = [];
  for (const n of S.notes) if (n.res && n.res !== 'perfect' && n.res !== 'good') ev.push([n.t, n.res === 'miss' ? 1 : 0.5]);
  for (const t of S.wrong) ev.push([t, 0.5]);
  if (ev.length < 2) return null;
  const span = Math.min(8, Math.max(4, S.dur / 4));
  let best = 0, bt = 0;
  for (const [t0] of ev) { const s = ev.reduce((a, [t, w]) => a + (t >= t0 && t < t0 + span ? w : 0), 0); if (s > best) { best = s; bt = t0; } }
  return [Math.max(0, bt - 0.6), Math.min(S.dur, bt + span)];
}
$('sumClose').onclick = () => $('sum').classList.remove('open');
$('sumAgain').onclick = () => { $('sum').classList.remove('open'); resetScore(); seekTo(0); play(); };
$('sumHard').onclick = () => {
  const h = hardest(); $('sum').classList.remove('open'); if (!h) return;
  S.loop.a = h[0]; S.loop.b = h[1]; S.loop.ramp = true; segOn('rampSeg', 'on');
  setSpeed(Math.min(S.speed, 0.7)); showAB(); setLoop(true); seekTo(h[0]);
  toast(`Repitiendo ${fmt(h[0])}–${fmt(h[1])} al ${Math.round(S.speed * 100)}%`); play();
};

/* ---------- entrada: pantalla, MIDI ---------- */
const pointers = new Map();
cv.addEventListener('pointerdown', e => {
  const r = cv.getBoundingClientRect(), m = keyAt(e.clientX - r.left, e.clientY - r.top);
  if (m == null) return;
  e.preventDefault();
  try { cv.setPointerCapture(e.pointerId); } catch (_) {}
  pointers.set(e.pointerId, m); press(m, false, touchVel(m, e.clientY - r.top));
});
// como en un piano: tocar más abajo en la tecla suena más fuerte
function touchVel(m, y) { const top = H - kbH, len = kbH * (isBlack(m) ? 0.62 : 1); return 0.3 + 0.62 * Math.max(0, Math.min(1, (y - top) / len)); }
cv.addEventListener('pointermove', e => {
  if (!pointers.has(e.pointerId)) return;
  const r = cv.getBoundingClientRect(), m = keyAt(e.clientX - r.left, e.clientY - r.top);
  const old = pointers.get(e.pointerId);
  if (m != null && m !== old) { release(old); pointers.set(e.pointerId, m); press(m, false, touchVel(m, e.clientY - r.top)); }
});
for (const ev of ['pointerup', 'pointercancel']) cv.addEventListener(ev, e => {
  if (pointers.has(e.pointerId)) { release(pointers.get(e.pointerId)); pointers.delete(e.pointerId); }
});
try {
  if (navigator.requestMIDIAccess) navigator.requestMIDIAccess().then(acc => {
    const hook = () => {
      const names = [];
      acc.inputs.forEach(inp => { names.push(inp.name); inp.onmidimessage = ev => {
        const [st, note, vel] = ev.data, cmd = st & 0xf0;
        if (cmd === 0x90 && vel > 0) press(note, true, vel / 127);
        else if (cmd === 0x80 || (cmd === 0x90 && vel === 0)) release(note);
      }; });
      $('chipMidi').classList.toggle('live', names.length > 0);
      $('midiStatus').textContent = names.length ? '🎹 Piano conectado: ' + names.join(', ') : 'Teclado en pantalla listo. Conecta un piano digital por USB para tocar con él.';
    };
    hook(); acc.onstatechange = hook;
  }).catch(() => {});
} catch (e) {}

/* ---------- teclado de la computadora (Windows/Mac) ----------
   Espacio: tocar/pausa · ←/→: 5 s · Inicio: volver · A W S E D F T G Y H U J K O L P: notas · Z/X: octava */
const KEYMAP = 'awsedftgyhujkolp;'; let kbOct = 0; const held = new Set();
addEventListener('keydown', e => {
  const tag = (e.target.tagName || '').toLowerCase();
  if (tag === 'input' && e.target.type !== 'range' || tag === 'textarea' || e.metaKey || e.ctrlKey || e.altKey) return;
  if ($('lib').classList.contains('open') || $('sum').classList.contains('open')) return;
  if (e.code === 'Space') { if (tag === 'button') return; e.preventDefault(); S.playing ? pause() : play(); return; }
  if (e.key === 'ArrowRight' && tag !== 'input') { e.preventDefault(); seekTo(S.time + 5); return; }
  if (e.key === 'ArrowLeft' && tag !== 'input') { e.preventDefault(); seekTo(S.time - 5); return; }
  if (e.key === 'Home') { seekTo(S.loop.on ? S.loop.a : 0); return; }
  const k = e.key.toLowerCase();
  if (k === 'z') { kbOct = Math.max(-3, kbOct - 1); toast('Teclado de la computadora: Do' + (4 + kbOct)); return; }
  if (k === 'x') { kbOct = Math.min(3, kbOct + 1); toast('Teclado de la computadora: Do' + (4 + kbOct)); return; }
  const i = KEYMAP.indexOf(k);
  if (i >= 0 && !e.repeat) { const m = 60 + kbOct * 12 + i; held.add(k + m); press(m, false); }
});
addEventListener('keyup', e => {
  const k = e.key.toLowerCase(), i = KEYMAP.indexOf(k);
  if (i >= 0) release(60 + kbOct * 12 + i);
});

/* ---------- micrófono: escuchar el piano real ---------- */
const MIC = { on: false, an: null, buf: null, hist: new Map(), timer: 0, sens: 3, last: new Map() };
const MSENS = { 1: ['muy baja', 9, 3.2], 2: ['baja', 7, 2.8], 3: ['media', 5, 2.4], 4: ['alta', 3.6, 2.0], 5: ['muy alta', 2.6, 1.7] };
$('micSens').oninput = () => { MIC.sens = +$('micSens').value; $('micSensV').textContent = MSENS[MIC.sens][0]; };
$('micBtn').onclick = async () => {
  if (MIC.on) { stopMic(); return; }
  const a = audio();
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('nomic');
    try { if (navigator.audioSession) navigator.audioSession.type = 'play-and-record'; } catch (e) {}
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    MIC.stream = stream;
    const srcNode = a.createMediaStreamSource(stream);
    MIC.an = a.createAnalyser(); MIC.an.fftSize = 8192; MIC.an.smoothingTimeConstant = 0;
    srcNode.connect(MIC.an);
    MIC.buf = new Float32Array(MIC.an.frequencyBinCount);
    MIC.td = new Float32Array(MIC.an.fftSize);
    MIC.on = true; MIC.hist.clear(); $('chipMic').classList.add('live');
    $('micBtn').textContent = 'Apagar micrófono'; $('micBtn').classList.add('on');
    $('micHint').textContent = 'Escuchando. Toca una tecla y revisa que "Oigo" muestre la nota correcta.';
    if (S.hands.R !== 'me' && S.hands.L !== 'me') setHand('R', 'me');
    MIC.timer = setInterval(listen, 30);
  } catch (e) {
    $('micHint').textContent = /claude/.test(location.hostname) || location.protocol === 'about:'
      ? 'Aquí dentro de Claude el micrófono está bloqueado. Abre Pianola desde tu link de GitHub Pages.'
      : 'No pude usar el micrófono. Revisa que le diste permiso al navegador (en iPhone: Ajustes > Safari > Micrófono).';
  }
};
function stopMic() {
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
  clearInterval(MIC.timer); MIC.on = false; $('chipMic').classList.remove('live');
  if (MIC.stream) MIC.stream.getTracks().forEach(t => t.stop());
  const s = $('spec'); s.getContext('2d').clearRect(0, 0, s.width, s.height);
  $('micBtn').textContent = 'Activar micrófono'; $('micBtn').classList.remove('on');
  $('heard').textContent = '—'; $('meter').style.width = '0';
}
function noteEnergy(m, mag, binHz) {
  const f0 = 440 * 2 ** ((m - 69) / 12); let e = 0;
  const Wt = [1, 0.8, 0.6, 0.4];
  for (let h = 1; h <= 4; h++) {
    const f = f0 * h; if (f > 5000) break;
    const lo = Math.floor(f * 0.982 / binHz), hi = Math.ceil(f * 1.018 / binHz);
    let mx = 0; for (let b = lo; b <= hi; b++) if (mag[b] > mx) mx = mag[b];
    e += mx * Wt[h - 1];
  }
  return e;
}
function fundamental(m, mag, binHz) {
  const f = 440 * 2 ** ((m - 69) / 12); let mx = 0;
  for (let b = Math.floor(f * 0.982 / binHz); b <= Math.ceil(f * 1.018 / binHz); b++) if (mag[b] > mx) mx = mag[b];
  return mx;
}
function drawSpec(binHz) {
  const el = $('spec'), r = el.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
  if (el.width !== Math.round(r.width * d)) { el.width = Math.round(r.width * d); el.height = Math.round(r.height * d); }
  const c = el.getContext('2d'), w = el.width, h = el.height, N = 48;
  c.clearRect(0, 0, w, h);
  const g = c.createLinearGradient(0, h, 0, 0); g.addColorStop(0, '#1fc98a'); g.addColorStop(0.6, TH.L); g.addColorStop(1, TH.R);
  c.fillStyle = g;
  for (let i = 0; i < N; i++) {
    const f0 = 60 * (4000 / 60) ** (i / N), f1 = 60 * (4000 / 60) ** ((i + 1) / N);
    let mx = -140; for (let b = Math.floor(f0 / binHz); b <= Math.ceil(f1 / binHz); b++) if (MIC.buf[b] > mx) mx = MIC.buf[b];
    const v = Math.max(0, Math.min(1, (mx + 100) / 70)), bw = w / N;
    c.fillRect(i * bw + 1, h - v * h, bw - 2, v * h);
  }
}
function listen() {
  const an = MIC.an; if (!an) return;
  an.getFloatTimeDomainData(MIC.td);
  let rms = 0; for (const v of MIC.td) rms += v * v; rms = Math.sqrt(rms / MIC.td.length);
  $('meter').style.width = Math.min(100, rms * 600) + '%';
  an.getFloatFrequencyData(MIC.buf);
  const binHz = an.context.sampleRate / an.fftSize, mag = MIC.buf.map(db => 10 ** (db / 20));
  drawSpec(binHz);
  const band = Array.from(mag.subarray(Math.floor(80 / binHz), Math.floor(4000 / binHz))).sort((a, b) => a - b);
  const floor = band[band.length >> 1] || 1e-6;
  const [, K, NB] = MSENS[MIC.sens];
  const now = performance.now();
  const watch = new Set(GAME.active ? GAME.expected() : []);
  if (!GAME.active && S.mode === 'wait' && S.chord) S.chord.forEach(n => !n.done && watch.add(n.m));
  if (!GAME.active) for (const n of S.notes) {
    if (n.t > S.time + 0.5) break;
    if (!n.done && S.hands[n.h] === 'me' && n.t > S.time - 0.5) watch.add(n.m);
  }
  let best = null, bestE = 0;
  for (let m = 36; m <= 96; m++) { const e = noteEnergy(m, mag, binHz); if (e > bestE) { bestE = e; best = m; } }
  const strong = best != null && rms > 0.004 && bestE > floor * K * 2.5;
  $('heard').textContent = strong ? ES[best % 12] + (Math.floor(best / 12) - 1) : '—';
  for (const m of watch) {
    const e = noteEnergy(m, mag, binHz);
    const h = MIC.hist.get(m) || []; h.push([now, e]);
    while (h.length && now - h[0][0] > 300) h.shift();
    MIC.hist.set(m, h);
    const minE = Math.min(...h.map(x => x[1]));
    const neigh = Math.max(noteEnergy(m - 1, mag, binHz), noteEnergy(m + 1, mag, binHz));
    const fundOk = m < 48 || fundamental(m, mag, binHz) > floor * K;
    const self = (selfPlayed.get(m) || 0) > now;
    const recent = now - (MIC.last.get(m) || 0) < 250;
    if (!self && !recent && fundOk && e > floor * K * 2.5 && e > neigh * NB && e > minE * 2.2) {
      MIC.last.set(m, now); press(m, true, 0.8, true);
    }
  }
}

/* ---------- controles ---------- */
function play() {
  if (!S.notes.length) return; audio();
  if (S.time >= S.dur - 0.01) { resetScore(); seekTo(S.loop.on ? S.loop.a : 0); }
  if (S.loop.on && (S.time < S.loop.a || S.time > S.loop.b)) seekTo(S.loop.a);
  S.playing = true; $('playIcon').setAttribute('d', 'M7 5h4v14H7zm6 0h4v14h-4z'); $('play').setAttribute('aria-label', 'Pausa');
}
function pause() { S.playing = false; $('playIcon').setAttribute('d', 'M8 5v14l11-7z'); $('play').setAttribute('aria-label', 'Tocar'); $('waitMsg').style.display = 'none'; }
$('play').onclick = () => S.playing ? pause() : play();
$('restart').onclick = () => { seekTo(S.loop.on ? S.loop.a : 0); resetScore(); };
let seeking = false;
$('seek').addEventListener('input', () => { seeking = true; setRange($('seek')); seekTo($('seek').value / 1000 * S.dur); });
$('seek').addEventListener('change', () => { seeking = false; });
function setRange(el, v) { if (v != null) el.value = v; el.style.setProperty('--p', ((el.value - el.min) / (el.max - el.min) * 100) + '%'); }
document.addEventListener('input', e => { if (e.target.type === 'range' && e.target.id !== 'seek') setRange(e.target); });
function setSpeed(v) { S.speed = v; $('speed').value = Math.round(v * 100); setRange($('speed')); $('speedV').textContent = Math.round(v * 100) + '%'; saveSet(); }
$('speed').oninput = () => setSpeed($('speed').value / 100);
$('zoom').oninput = () => { S.view = +$('zoom').value; $('zoomV').textContent = S.view + ' s'; saveSet(); };
function segOn(id, v) { $(id).querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === v)); }
function seg(id, fn) {
  $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; segOn(id, b.dataset.v); fn(b.dataset.v); saveSet(); });
}
const HINTS = { watch: 'La canción avanza sola y califica si tocas a tiempo la mano en "Yo".', wait: 'Se detiene en cada nota de la mano en "Yo" hasta que la tocas.' };
function setMode(v) {
  S.mode = v; segOn('modeSeg', v); $('modeHint').textContent = HINTS[v];
  $('chipMode').classList.add('live'); $('chipMode').lastElementChild.textContent = v === 'wait' ? 'Modo espera' : 'Ver y escuchar';
  seekTo(S.time);
}
seg('modeSeg', v => { setMode(v); if (v === 'wait' && S.hands.R !== 'me' && S.hands.L !== 'me') setHand('R', 'me'); });
function setHand(h, v) { S.hands[h] = v; segOn('hand' + h, v); seekTo(S.time); }
seg('handR', v => setHand('R', v));
seg('handL', v => setHand('L', v));
seg('namesSeg', v => { S.names = v; });
seg('fingSeg', v => { S.fingers = v === 'on'; });
function setSheet(on) { S.sheet = on; segOn('sheetSeg', on ? 'on' : 'off'); $('sheetWrap').classList.toggle('on', on); document.body.classList.toggle('withSheet', on); requestAnimationFrame(layout); }
seg('sheetSeg', v => setSheet(v === 'on'));
seg('loopSeg', v => { setLoop(v === 'on'); if (v === 'on' && !S.loop.on) { segOn('loopSeg', 'off'); toast('Marca primero el inicio y el fin'); } });
seg('rampSeg', v => { S.loop.ramp = v === 'on'; });
seg('keysSeg', v => { S.keys = v; layout(); });
seg('viewSeg', v => { S.v3d = v === '3d'; });
seg('cleanSeg', () => {});
$('themeSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; applyTheme(b.dataset.v); saveSet(); });

function saveSet() { store.set('pianola.set', { v3d: S.v3d, keys: S.keys, speed: S.speed, view: S.view, mode: S.mode, hands: S.hands, names: S.names, fingers: S.fingers, sheet: S.sheet, theme: S.theme, ramp: S.loop.ramp, clean: document.querySelector('#cleanSeg .on')?.dataset.v }); }
function loadSet() {
  const s = store.get('pianola.set', {}) || {};
  applyTheme(s.theme || 'noche');
  if (s.speed) setSpeed(s.speed);
  if (s.view) { S.view = s.view; $('zoom').value = s.view; $('zoomV').textContent = s.view + ' s'; }
  if (s.names) { S.names = s.names; segOn('namesSeg', s.names); }
  if (s.fingers === false) { S.fingers = false; segOn('fingSeg', 'off'); }
  if (s.ramp === false) { S.loop.ramp = false; segOn('rampSeg', 'off'); }
  if (s.clean) segOn('cleanSeg', s.clean);
  if (s.keys) { S.keys = s.keys; segOn('keysSeg', s.keys); }
  S.v3d = !!s.v3d; segOn('viewSeg', S.v3d ? '3d' : '2d');
  setMode(s.mode || 'watch');
  if (s.hands) { setHand('R', s.hands.R || 'play'); setHand('L', s.hands.L || 'play'); }
  setSheet(!!s.sheet);
}

/* sonido: aviso cuando carga el piano grabado */
document.addEventListener('pianola:sound', e => {
  const st = e.detail.state, layers = banks.filter(b => b.size > 20).length;
  $('chipSound').classList.toggle('live', st === 'ready');
  $('chipSound').lastElementChild.textContent = st === 'ready' ? `Piano de cola · ${layers}/4 capas` : st === 'loading' ? 'Cargando piano…' : 'Sonido sintético';
  $('soundState').textContent = st === 'ready'
    ? `Cargadas ${layers} de 4 intensidades${rels.size ? ' y los ruidos de tecla' : ''}.` + (layers < 4 && SOUND.quality === 'full' ? ' Las demás se cargan en segundo plano.' : '')
    : st === 'loading' ? 'Cargando el piano…' : 'No se pudo cargar el piano grabado; se usa el sonido sintético.';
});
seg('roomSeg', v => setRoom(v));
seg('qualSeg', v => setQuality(v));
segOn('roomSeg', SOUND.room); segOn('qualSeg', SOUND.quality);
$('soundTest').onclick = () => { // arpegio de prueba, de suave a fuerte
  audio(); [48, 55, 60, 64, 67, 72, 76, 79, 84].forEach((m, i) => setTimeout(() => tone(m, 2.2 - i * 0.12, 0.25 + i * 0.09), i * 160));
  setTimeout(() => [48, 60, 64, 67, 72].forEach(m => tone(m, 2.5, 0.9)), 9 * 160 + 250);
};

/* ---------- biblioteca ---------- */
const mine = () => store.get('pianola.songs', []);
const starsTxt = id => { const s = store.get('pianola.stats', {})[id]; return s ? '★'.repeat(s.stars) + '☆'.repeat(3 - s.stars) : ''; };
function libItem(name, sub, id, onOpen, onEasy, onDel) {
  const d = document.createElement('div'); d.className = 'item';
  const b = document.createElement('b'); b.textContent = name;
  const meta = document.createElement('small'); meta.textContent = sub;
  const st = starsTxt(id);
  if (st) { const s = document.createElement('span'); s.className = 'stars'; s.textContent = ' ' + st; meta.append(s); }
  b.append(document.createElement('br'), meta); d.append(b);
  const btn = (t, f, aria) => { const x = document.createElement('button'); x.type = 'button'; x.textContent = t; if (aria) x.setAttribute('aria-label', aria); x.onclick = f; d.append(x); };
  btn('Abrir', onOpen);
  if (onEasy) btn('Fácil', onEasy, 'Crear versión fácil de ' + name);
  if (onDel) btn('✕', onDel, 'Borrar ' + name);
  return d;
}
function makeEasy(song) {
  const e = easyVersion(song);
  saveSong(e); setSong(e); closeLib(); toast('Versión fácil lista');
}
function renderLib() {
  const songs = mine(), box = $('mine'); box.innerHTML = '';
  if (!songs.length) box.innerHTML = '<p class="hint" style="margin:0">Aún no agregas canciones.</p>';
  songs.forEach(s => box.append(libItem(s.name, s.notes.length + ' notas', s.id,
    () => { setSong(unpack(s)); closeLib(); },
    /\(fácil\)$/.test(s.name) ? null : () => makeEasy(unpack(s)),
    () => { store.set('pianola.songs', mine().filter(z => z.id !== s.id)); renderLib(); })));
  const dm = $('demos'); dm.innerHTML = '';
  DEMOS.forEach(s => dm.append(libItem(s.name, 'Ejemplo', s.id,
    () => { setSong({ id: s.id, name: s.name, notes: s.build() }); closeLib(); },
    () => makeEasy({ id: s.id, name: s.name, notes: s.build() }))));
}
const pack = s => ({ id: s.id, name: s.name, flats: s.flats || undefined, notes: s.notes.map(n => { const a = [n.m, +n.t.toFixed(3), +n.d.toFixed(3), n.h === 'L' ? 0 : 1, +(n.v ?? 0.8).toFixed(2)]; if (n.sd && n.sd > n.d + 0.01) a.push(+n.sd.toFixed(3)); return a; }) });
const unpack = s => ({ id: s.id, name: s.name, flats: s.flats, notes: s.notes.map(([m, t, d, h, v, sd]) => ({ m, t, d, h: h ? 'R' : 'L', v, sd })) });
function saveSong(song) {
  const list = mine().filter(z => z.id !== song.id); list.unshift(pack(song));
  if (!store.set('pianola.songs', list)) progress(1, 'Lista, pero no se pudo guardar en este navegador (espacio lleno).');
}
function openLib() { renderLib(); $('lib').classList.add('open'); }
function closeLib() { $('lib').classList.remove('open'); }
$('libBtn').onclick = openLib; $('libClose').onclick = closeLib;
for (const id of ['lib', 'sum']) $(id).addEventListener('click', e => { if (e.target.id === id) $(id).classList.remove('open'); });
addEventListener('keydown', e => { if (e.key === 'Escape') { closeLib(); $('sum').classList.remove('open'); } });

function progress(p, txt) { $('prog').style.display = 'block'; $('progFill').style.width = Math.round(p * 100) + '%'; $('progTxt').textContent = txt; }
const baseName = f => f.name.replace(/\.[^.]+$/, '');

$('fMidi').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    progress(0.3, 'Leyendo MIDI…');
    const midi = new MidiLib.Midi(await f.arrayBuffer());
    const tracks = midi.tracks.filter(t => t.notes.length && !(t.instrument && t.instrument.percussion));
    const avg = t => t.notes.reduce((a, n) => a + n.midi, 0) / t.notes.length;
    const two = tracks.length === 2 ? (avg(tracks[0]) >= avg(tracks[1]) ? [tracks[0], tracks[1]] : [tracks[1], tracks[0]]) : null;
    const notes = [];
    // pedal de resonancia (control 64): mientras está abajo, las notas siguen sonando aunque se suelte la tecla
    const pedal = [];
    for (const t of midi.tracks) { let down = null; for (const cc of (t.controlChanges[64] || [])) { if (cc.value >= 0.5 && down == null) down = cc.time; else if (cc.value < 0.5 && down != null) { pedal.push([down, cc.time]); down = null; } } if (down != null) pedal.push([down, 1e9]); }
    const pedalEnd = end => { for (const [a, b] of pedal) if (end >= a && end < b) return b; return end; };
    tracks.forEach(t => t.notes.forEach(n => {
      const d = Math.max(0.05, n.duration), end = pedalEnd(n.time + d);
      notes.push({ m: n.midi, t: n.time, d, sd: Math.min(end - n.time, 12), v: n.velocity, h: two ? (t === two[0] ? 'R' : 'L') : (n.midi >= 60 ? 'R' : 'L') });
    }));
    if (!notes.length) throw new Error('vacío');
    const song = { id: 'm' + Date.now(), name: baseName(f) || 'MIDI', notes };
    saveSong(song); setSong(song); progress(1, `Listo: ${notes.length} notas.`); closeLib();
  } catch (err) { progress(0, 'No pude leer ese archivo MIDI.'); }
});

const SENS = { 1: ['muy baja', 0.7, 0.5], 2: ['baja', 0.6, 0.4], 3: ['media', 0.5, 0.3], 4: ['alta', 0.4, 0.25], 5: ['muy alta', 0.3, 0.2] };
$('sens').oninput = () => { $('sensV').textContent = SENS[$('sens').value][0]; };
function loadScript(src) { return new Promise((ok, bad) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => bad(new Error('No cargó ' + src)); document.head.append(s); }); }
let modelP = null;
async function getModel() {
  if (!modelP) modelP = (async () => {
    if (!window.tf) await loadScript('https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@3.21.0/dist/tf.min.js');
    if (!window.BPLib) await loadScript('bp.js');
    if (!window.BP_MODEL) await loadScript('model.js');
    try { await tf.setBackend('webgl'); } catch (e) { await tf.setBackend('cpu'); }
    await tf.ready();
    const { json, w } = window.BP_MODEL;
    const bin = Uint8Array.from(atob(w), c => c.charCodeAt(0));
    return tf.loadGraphModel(tf.io.fromMemory({ modelTopology: json.modelTopology, weightSpecs: json.weightsManifest[0].weights, weightData: bin.buffer, format: json.format, generatedBy: json.generatedBy, convertedBy: json.convertedBy }));
  })();
  try { return await modelP; } catch (e) { modelP = null; throw e; }
}
function decode(a, ab) { return new Promise((ok, bad) => { const p = a.decodeAudioData(ab, ok, bad); if (p && p.then) p.then(ok, bad); }); }
let busy = false;
$('fAudio').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f || busy) return;
  busy = true;
  try {
    const a = audio();
    progress(0.01, 'Abriendo audio…');
    const buf = await decode(a, await f.arrayBuffer());
    const from = Math.max(0, +$('aFrom').value || 0);
    let to = +$('aTo').value || 0; if (!to || to > buf.duration) to = buf.duration;
    if (to - from < 1) throw new Error('rango');
    progress(0.03, 'Convirtiendo el audio…');
    const len = Math.ceil((to - from) * 22050);
    const off = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(2, len, 22050);
    const src = off.createBufferSource(); src.buffer = buf; src.connect(off.destination); src.start(0, from, to - from);
    const r = await off.startRendering();
    let L = r.getChannelData(0), R = r.getChannelData(1);
    const mode = document.querySelector('#cleanSeg .on')?.dataset.v || 'none';
    let mono;
    if (mode === 'none') { mono = new Float32Array(L.length); for (let i = 0; i < L.length; i++) mono[i] = 0.5 * (L[i] + R[i]); }
    else {
      let voice = mode === 'both';
      if (voice) { // ¿de verdad es estéreo?
        let mid = 0, side = 0; for (let i = 0; i < L.length; i += 7) { mid += (L[i] + R[i]) ** 2; side += (L[i] - R[i]) ** 2; }
        if (buf.numberOfChannels < 2 || side < mid * 0.005) { voice = false; toast('El audio es mono: solo se quitó la batería'); }
      }
      mono = await cleanAudio(L, voice ? R : L, { drums: true, voice }, p => progress(0.04 + p * 0.3, `Limpiando el audio… ${Math.round(p * 100)}%`));
    }
    progress(0.36, 'Preparando el analizador…');
    const model = await getModel();
    const bp = new BPLib.BasicPitch(model);
    const F = [], O = [], C = [];
    await bp.evaluateModel(mono, (fr, on, co) => { F.push(...fr); O.push(...on); C.push(...co); },
      p => progress(0.38 + p * 0.58, `Analizando notas… ${Math.round(p * 100)}%`));
    progress(0.97, 'Ordenando las notas…');
    const [, on, fr] = SENS[$('sens').value];
    const raw = BPLib.noteFramesToTime(BPLib.addPitchBendsToNoteEvents(C, BPLib.outputToNotesPoly(F, O, on, fr, 5)));
    const notes = raw.filter(n => n.pitchMidi >= 21 && n.pitchMidi <= 108)
      .map(n => ({ m: n.pitchMidi, t: n.startTimeSeconds, d: Math.max(0.08, n.durationSeconds), v: Math.min(1, 0.35 + n.amplitude), h: n.pitchMidi >= 60 ? 'R' : 'L' }));
    if (!notes.length) throw new Error('sin notas');
    const song = { id: 'a' + Date.now(), name: baseName(f) + (from || to < buf.duration ? ` (${fmt(from)}–${fmt(to)})` : ''), notes };
    saveSong(song); setSong(song);
    progress(1, `Listo: encontré ${notes.length} notas.`); closeLib();
  } catch (err) {
    const msg = err && err.message === 'rango' ? 'Revisa "Desde" y "Hasta": el tramo es muy corto.'
      : err && err.message === 'sin notas' ? 'No encontré notas. Sube la sensibilidad o prueba otro tramo.'
      : 'No pude analizar ese audio. Prueba con MP3 o WAV.';
    progress(0, msg);
  } finally { busy = false; }
});

/* ---------- instalar como app ---------- */
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
if (standalone) $('installHint').textContent = 'Estás usando Pianola instalada como app.';
else if (!/iPhone|iPad|iPod/.test(navigator.userAgent)) $('installHint').textContent = 'Para tenerla como app: en Chrome, abre el menú y elige "Instalar app". En iPhone: Safari > Compartir > "Agregar a inicio".';
try { if ('serviceWorker' in navigator && location.protocol === 'https:' && !/claude/.test(location.hostname)) navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) {}

if (matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches) $('kbdHint').style.display = 'none';

/* ---------- errores: avisar sin detener la app ---------- */
addEventListener('error', e => { if (e.message && !/ResizeObserver|Script error/.test(e.message)) toast('Algo falló, pero la app sigue funcionando'); });
addEventListener('unhandledrejection', () => {});
document.addEventListener('visibilitychange', () => { if (document.hidden && S.playing) pause(); });

/* ---------- lecciones ---------- */
function startLesson(i, custom) {
  if (!S.lesson) S.savedSet = store.get('pianola.set', {});
  const L = custom ? null : LESSONS[i];
  const cfg = custom || { song: { id: 'lesson-' + L.id, name: 'Lección ' + (i + 1) + ': ' + L.title, notes: L.build() }, mode: L.mode, hands: L.hands, speed: L.speed || 1, title: L.title, tip: L.tip };
  S.lesson = { index: custom ? null : i, cfg };
  setSong(cfg.song, true);
  setMode(cfg.mode); setHand('R', cfg.hands.R); setHand('L', cfg.hands.L); setSpeed(cfg.speed || 1);
  S.fingers = true; segOn('fingSeg', 'on');
  $('lbTitle').textContent = custom ? cfg.title : `Lección ${i + 1} de ${LESSONS.length} · ${cfg.title}`;
  $('lbTip').textContent = cfg.tip; $('lessonBar').hidden = false;
  requestAnimationFrame(layout);
  toast('Lee la instrucción y dale a ▶ cuando estés listo');
}
function leaveLessonState() {
  S.lesson = null; $('lessonBar').hidden = true;
  if (S.savedSet) {
    store.set('pianola.set', { mode: 'watch', hands: { R: 'play', L: 'play' }, speed: 1, ...S.savedSet });
    S.savedSet = null; loadSet();
  }
  requestAnimationFrame(layout);
}
$('lbExit').onclick = () => { leaveLessonState(); loadLastSong(); };
$('lbTip').onclick = () => $('lessonBar').classList.toggle('open');

/* ---------- canción guardada ---------- */
function loadLastSong() {
  const lastId = store.get('pianola.last', 'demo-oda');
  const savedSong = mine().find(x => x.id === lastId);
  const demo = DEMOS.find(d => d.id === lastId) || DEMOS[0];
  setSong(savedSong ? unpack(savedSong) : { id: demo.id, name: demo.name, notes: demo.build() });
}

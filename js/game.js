/* Pianola — juego de lectura a primera vista
   Aparece una nota en el pentagrama y hay que tocarla en el piano (pantalla, MIDI,
   teclado de la computadora o micrófono). 60 segundos, racha y récord por nivel. */

const whitesIn = (a, b) => { const o = []; for (let m = a; m <= b; m++) if (!isBlack(m)) o.push(m); return o; };
const allIn = (a, b) => { const o = []; for (let m = a; m <= b; m++) o.push(m); return o; };
const READ_LEVELS = {
  sol1: { name: 'Clave de sol: Do a Sol', pool: whitesIn(60, 67) },
  sol2: { name: 'Clave de sol completa', pool: whitesIn(60, 81) },
  fa1: { name: 'Clave de fa: Do a Do', pool: whitesIn(48, 60) },
  fa2: { name: 'Clave de fa completa', pool: whitesIn(40, 60) },
  both: { name: 'Las dos claves', pool: whitesIn(45, 77) },
  sharp: { name: 'Con sostenidos', pool: allIn(57, 72) }
};

const GAME = {
  active: false, running: false, level: 'sol1', timed: true, names: false,
  time: 60, score: 0, hits: 0, misses: 0, streak: 0, best: 0, queue: [], done: [], hint: null, wrongs: 0,
  kb: { lo: 57, hi: 79, keyX: {}, whiteW: 0, W: 0, H: 0 }, pressed: new Map(), flash: [], last: 0, t0: 0
};
const gs = $('gStaff'), gsx = gs.getContext('2d'), gk = $('gKb'), gkx = gk.getContext('2d');
const nameOf = m => ES[m % 12] + (Math.floor(m / 12) - 1);

function nextReadNote(prev) {
  const pool = READ_LEVELS[GAME.level].pool;
  let m, tries = 0;
  do {
    if (prev != null && Math.random() < 0.65) { // casi siempre cerca de la anterior: suena a melodía
      const near = pool.filter(x => x !== prev && Math.abs(x - prev) <= 7);
      m = near[Math.floor(Math.random() * near.length)];
    } else m = pool[Math.floor(Math.random() * pool.length)];
  } while ((m == null || m === prev) && ++tries < 20);
  return m ?? pool[0];
}
function gameLayout() {
  const [sw, sh] = fit(gs, gsx); GAME.sw = sw; GAME.sh = sh;
  const [W2, H2] = fit(gk, gkx); const k = GAME.kb; k.W = W2; k.H = H2;
  const pool = READ_LEVELS[GAME.level].pool;
  let lo = Math.min(...pool) - 2, hi = Math.max(...pool) + 2;
  if (isBlack(lo)) lo--; if (isBlack(hi)) hi++;
  k.lo = lo; k.hi = hi; let whites = 0;
  for (let m = lo; m <= hi; m++) if (!isBlack(m)) whites++;
  k.whiteW = W2 / whites; k.keyX = {}; let i = 0;
  for (let m = lo; m <= hi; m++) {
    if (isBlack(m)) k.keyX[m] = { x: i * k.whiteW - k.whiteW * 0.31, w: k.whiteW * 0.62, black: true };
    else { k.keyX[m] = { x: i * k.whiteW, w: k.whiteW, black: false }; i++; }
  }
}
new ResizeObserver(() => { if (GAME.active) gameLayout(); }).observe(gs);

function openGame(level) {
  GAME.level = level || GAME.level; GAME.active = true; GAME.running = false;
  if (S.playing) pause();
  $('game').classList.add('open'); $('gTitle').textContent = READ_LEVELS[GAME.level].name;
  $('gStart').hidden = false; $('gResult').hidden = true;
  const best = store.get('pianola.read', {})[GAME.level];
  $('gBest').textContent = best ? 'Tu récord en este nivel: ' + best + ' puntos' : 'Aún no tienes récord en este nivel.';
  GAME.queue = []; GAME.done = []; GAME.hint = null;
  requestAnimationFrame(() => { gameLayout(); fillQueue(); gameStats(); });
  GAME.last = 0; requestAnimationFrame(gameFrame);
}
function closeGame() { GAME.active = false; GAME.running = false; $('game').classList.remove('open'); }
function fillQueue() { while (GAME.queue.length < 4) GAME.queue.push(nextReadNote(GAME.queue[GAME.queue.length - 1] ?? GAME.done[GAME.done.length - 1]?.m)); }
function startGame() {
  audio();
  Object.assign(GAME, { running: true, time: 60, score: 0, hits: 0, misses: 0, streak: 0, best: 0, queue: [], done: [], hint: null, wrongs: 0, t0: performance.now() });
  fillQueue(); $('gStart').hidden = true; $('gResult').hidden = true;
  gameMsg(GAME.kb.whiteW < 24 && innerHeight > innerWidth ? 'Tip: gira el teléfono para tener teclas más grandes' : '¡Toca la nota marcada!', 'ink'); gameStats();
}
function endGame() {
  GAME.running = false;
  const tot = GAME.hits + GAME.misses, acc = tot ? Math.round(GAME.hits / tot * 100) : 0;
  const mins = (performance.now() - GAME.t0) / 60000;
  const rec = store.get('pianola.read', {}), prevBest = rec[GAME.level] || 0;
  const newRec = GAME.timed && GAME.score > prevBest;
  if (newRec) { rec[GAME.level] = GAME.score; store.set('pianola.read', rec); }
  $('gResTitle').textContent = newRec ? '¡Nuevo récord!' : '¡Tiempo!';
  $('gResStats').innerHTML = [['Puntos', GAME.score], ['Aciertos', GAME.hits], ['Precisión', acc + '%'], ['Notas por minuto', Math.round(GAME.hits / Math.max(mins, 0.1))], ['Mejor racha', GAME.best]]
    .map(([l, v]) => `<div class="stat"><small>${l}</small><b class="num">${v}</b></div>`).join('');
  $('gResult').hidden = false;
}
function gameMsg(t, kind) { const el = $('gMsg'); el.textContent = t; el.style.color = kind === 'ok' ? 'var(--ok)' : kind === 'bad' ? 'var(--bad)' : 'var(--mute)'; }
function gameStats() {
  $('gTime').textContent = GAME.timed ? Math.ceil(GAME.time) : '∞';
  $('gScore').textContent = GAME.score; $('gStreak').textContent = GAME.streak;
}
GAME.onPress = (m, mic) => {
  GAME.pressed.set(m, performance.now());
  if (mic) setTimeout(() => GAME.pressed.delete(m), 200);
  if (!GAME.running) return;
  const target = GAME.queue[0];
  if (m === target) {
    GAME.hits++; GAME.streak++; GAME.best = Math.max(GAME.best, GAME.streak);
    GAME.score += 10 + Math.min(GAME.streak, 10) * 2 - (GAME.wrongs ? 6 : 0);
    GAME.done.push({ m, at: performance.now() }); GAME.queue.shift(); fillQueue();
    GAME.flash.push({ m, ok: true, at: performance.now() });
    gameMsg('¡Bien! Era ' + nameOf(m), 'ok'); GAME.hint = null; GAME.wrongs = 0;
  } else if (!mic) {
    GAME.misses++; GAME.streak = 0; GAME.wrongs++;
    GAME.flash.push({ m, ok: false, at: performance.now() });
    if (GAME.wrongs >= 2) { GAME.hint = target; gameMsg('Pista: es ' + nameOf(target) + ' (marcada en el teclado)', 'bad'); }
    else gameMsg('Esa fue ' + nameOf(m) + '. Intenta otra vez', 'bad');
  }
  gameStats();
};
GAME.expected = () => GAME.running && GAME.queue.length ? [GAME.queue[0]] : [];

function drawGameStaff() {
  const c = gsx, w = GAME.sw, h = GAME.sh; if (!w) return;
  c.fillStyle = TH.sheetPaper; c.fillRect(0, 0, w, h);
  const hs = Math.min(9, h / 34), midY = h / 2, gap = hs * 2.5, ink = TH.sheetInk;
  const y = s => midY - (s - 28) * hs - (s > 28 ? gap : s < 28 ? -gap : 0);
  c.strokeStyle = ink; c.globalAlpha = 0.6; c.lineWidth = 1.2;
  for (const s of [30, 32, 34, 36, 38, 18, 20, 22, 24, 26]) { c.beginPath(); c.moveTo(10, y(s)); c.lineTo(w - 10, y(s)); c.stroke(); }
  c.beginPath(); c.moveTo(10, y(38)); c.lineTo(10, y(18)); c.stroke(); c.globalAlpha = 1;
  c.fillStyle = ink; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  c.font = `${hs * 8.6}px "Noto Music","Apple Symbols","Segoe UI Symbol",serif`; c.fillText('𝄞', 14, y(29.2));
  c.font = `${hs * 6.2}px "Noto Music","Apple Symbols","Segoe UI Symbol",serif`; c.fillText('𝄢', 15, y(21.6));
  const x0 = Math.max(hs * 14, w * 0.3), dx = Math.min(hs * 12, (w - x0) / 4.2);
  const now = performance.now();
  const head = (m, x, colr, big, alpha) => {
    const s = step(m), yy = y(s), rx = hs * (big ? 1.45 : 1.25), ry = hs * (big ? 1.08 : 0.95);
    c.globalAlpha = alpha; c.strokeStyle = ink; c.lineWidth = 1.2;
    const ledger = [];
    if (s >= 40) for (let k = 40; k <= s; k += 2) ledger.push(k);
    if (s <= 16) for (let k = 16; k >= s; k -= 2) ledger.push(k);
    if (s === 28) ledger.push(28);
    for (const k of ledger) { c.beginPath(); c.moveTo(x - rx * 1.8, y(k)); c.lineTo(x + rx * 1.8, y(k)); c.stroke(); }
    c.save(); c.translate(x, yy); c.rotate(-0.35); c.beginPath(); c.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); c.fillStyle = colr; c.fill(); c.restore();
    if (isBlack(m)) { c.fillStyle = colr; c.font = `600 ${hs * 2.8}px "Noto Music","Apple Symbols","Segoe UI Symbol",serif`; c.textAlign = 'center'; c.fillText('♯', x - rx * 2.4, yy + hs); }
    // plica
    c.strokeStyle = colr; c.lineWidth = 1.6; c.beginPath();
    if (s >= 34 || (s < 28 && s >= 22)) { c.moveTo(x - rx * 0.92, yy + 2); c.lineTo(x - rx * 0.92, yy + hs * 7); }
    else { c.moveTo(x + rx * 0.92, yy - 2); c.lineTo(x + rx * 0.92, yy - hs * 7); }
    c.stroke(); c.globalAlpha = 1; return yy;
  };
  // marco de la nota actual
  if (GAME.queue.length) {
    const pulse = 0.5 + 0.5 * Math.sin(now / 220);
    c.fillStyle = TH.R + '22'; c.fillRect(x0 - hs * 4, 8, hs * 8, h - 16);
    c.fillStyle = TH.R; c.globalAlpha = 0.4 + 0.4 * pulse; c.fillRect(x0 - hs * 4, h - 10, hs * 8, 3); c.globalAlpha = 1;
  }
  GAME.queue.forEach((m, i) => head(m, x0 + i * dx, i === 0 ? TH.R : ink, i === 0, i === 0 ? 1 : 0.5 - i * 0.08));
  // las acertadas se van hacia la izquierda con su nombre
  GAME.done = GAME.done.filter(d => now - d.at < 900);
  for (const d of GAME.done) {
    const a = (now - d.at) / 900, x = x0 - a * dx * 1.6;
    const yy = head(d.m, x, '#2fc98a', false, 1 - a);
    c.globalAlpha = 1 - a; c.fillStyle = '#2fc98a'; c.font = `700 ${Math.max(12, hs * 2.2)}px Sora,Inter,sans-serif`; c.textAlign = 'center';
    c.fillText(nameOf(d.m), x, yy - hs * 3); c.globalAlpha = 1;
  }
}
function drawGameKb() {
  const c = gkx, k = GAME.kb, W2 = k.W, H2 = k.H; if (!W2) return;
  c.fillStyle = TH.kb; c.fillRect(0, 0, W2, H2);
  const now = performance.now();
  GAME.flash = GAME.flash.filter(f => now - f.at < 400);
  const fl = new Map(GAME.flash.map(f => [f.m, f.ok]));
  for (const black of [false, true]) {
    for (let m = k.lo; m <= k.hi; m++) {
      const kk = k.keyX[m]; if (kk.black !== black) continue;
      const press = GAME.pressed.has(m), hint = GAME.hint === m, f = fl.get(m);
      const hh = black ? H2 * 0.62 : H2 - 3;
      const g = c.createLinearGradient(0, 0, 0, hh);
      if (f !== undefined) { const cc = f ? '#2fc98a' : '#ff4d6d'; g.addColorStop(0, cc); g.addColorStop(1, cc); }
      else if (hint) { const p = 0.5 + 0.5 * Math.sin(now / 160); g.addColorStop(0, TH.R2); g.addColorStop(1, `rgba(255,122,89,${0.5 + p * 0.5})`); }
      else if (press) { g.addColorStop(0, black ? '#5a4470' : '#ffe3d6'); g.addColorStop(1, black ? '#7d5f96' : '#f2b9a4'); }
      else if (black) { g.addColorStop(0, TH.black[0]); g.addColorStop(0.8, TH.black[1]); g.addColorStop(1, TH.black[2]); }
      else { g.addColorStop(0, TH.white[0]); g.addColorStop(0.08, TH.white[1]); g.addColorStop(0.85, TH.white[2]); g.addColorStop(1, TH.white[3]); }
      c.fillStyle = g; rr(c, kk.x + (black ? 0 : 1), 0, kk.w - (black ? 0 : 2), hh, black ? 4 : 6); c.fill();
      if (!black && (GAME.names || m % 12 === 0)) {
        c.fillStyle = m % 12 === 0 ? TH.keyText[0] : TH.keyText[1];
        c.font = `${m % 12 === 0 ? 700 : 500} ${Math.min(14, Math.max(10, k.whiteW * 0.36))}px Inter,system-ui,sans-serif`; c.textAlign = 'center';
        c.fillText(GAME.names ? ES[m % 12] + (m % 12 === 0 ? Math.floor(m / 12) - 1 : '') : 'Do' + (Math.floor(m / 12) - 1), kk.x + kk.w / 2, H2 - 12);
      }
    }
  }
}
function gameFrame(ts) {
  if (!GAME.active) return;
  try {
    const dt = GAME.last ? Math.min(0.1, (ts - GAME.last) / 1000) : 0; GAME.last = ts;
    if (GAME.running && GAME.timed) { GAME.time -= dt; if (GAME.time <= 0) { GAME.time = 0; endGame(); } gameStats(); }
    drawGameStaff(); drawGameKb();
  } catch (e) { console.error(e); }
  requestAnimationFrame(gameFrame);
}
function gKeyAt(x, y) {
  const k = GAME.kb;
  if (y < k.H * 0.62) for (let m = k.lo; m <= k.hi; m++) { const kk = k.keyX[m]; if (kk.black && x >= kk.x && x < kk.x + kk.w) return m; }
  for (let m = k.lo; m <= k.hi; m++) { const kk = k.keyX[m]; if (!kk.black && x >= kk.x && x < kk.x + kk.w) return m; }
  return null;
}
const gPtr = new Map();
gk.addEventListener('pointerdown', e => {
  const r = gk.getBoundingClientRect(), y = e.clientY - r.top, m = gKeyAt(e.clientX - r.left, y);
  if (m == null) return; e.preventDefault();
  gPtr.set(e.pointerId, m); press(m, false, 0.3 + 0.62 * Math.max(0, Math.min(1, y / (GAME.kb.H * (isBlack(m) ? 0.62 : 1)))));
});
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) gk.addEventListener(ev, e => { const m = gPtr.get(e.pointerId); if (m != null) { gPtr.delete(e.pointerId); release(m); } });
$('gClose').onclick = closeGame;
$('gGo').onclick = startGame; $('gAgain').onclick = startGame;
$('gStop').onclick = () => { if (GAME.running) endGame(); };
$('gTimed').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; GAME.timed = b.dataset.v === 'on'; segOn('gTimed', b.dataset.v); gameStats(); });
$('gNames').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; GAME.names = b.dataset.v === 'on'; segOn('gNames', b.dataset.v); });
$('readLevels').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; closeLearn(); openGame(b.dataset.v); });

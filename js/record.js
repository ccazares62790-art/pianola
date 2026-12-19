/* Pianola — grabar lo que tocas y compararlo con la canción */
const REC = { on: false, notes: [], open: new Map(), speed: 1, take: null, show: true, listen: 'orig', idx: 0 };
const takeKey = () => 'pianola.take.' + (S.song ? S.song.id : 'x');

function loadTake() {
  REC.take = store.get(takeKey(), null); REC.idx = 0;
  renderTake();
}
function recStart() {
  if (!S.notes.length) return;
  REC.on = true; REC.notes = []; REC.open.clear(); REC.speed = S.speed;
  $('recBtn').classList.add('on'); $('recBtn').setAttribute('aria-label', 'Detener grabación');
  toast('Grabando… toca encima de la canción');
  if (!S.playing) play();
}
function recStop(silent) {
  if (!REC.on) return;
  REC.on = false;
  $('recBtn').classList.remove('on'); $('recBtn').setAttribute('aria-label', 'Grabar');
  for (const [m, n] of REC.open) n.d = Math.max(0.08, S.time - n.t);
  REC.open.clear();
  if (REC.notes.length) {
    REC.take = { notes: REC.notes.slice(0, 4000), speed: REC.speed, at: Date.now() };
    store.set(takeKey(), REC.take);
    if (!silent) toast('Toma guardada: ' + REC.notes.length + ' notas');
  } else if (!silent) toast('No se grabó ninguna nota');
  renderTake();
}
// se llama desde press() / release()
function recPress(m, vel, mic) {
  if (!REC.on || !S.playing) return;
  const n = { m, t: +S.time.toFixed(3), d: 0.3, v: +(vel || 0.8).toFixed(2) };
  REC.notes.push(n);
  if (!mic) REC.open.set(m, n);
}
function recRelease(m) {
  const n = REC.open.get(m); if (!n) return;
  n.d = +Math.max(0.08, S.time - n.t).toFixed(3); REC.open.delete(m);
}

/* comparar la toma con la canción */
function compareTake() {
  const t = REC.take; if (!t || !t.notes.length) return null;
  const sp = t.speed || 1, used = new Set();
  let matched = 0, onTime = 0, sum = 0; const offs = [];
  for (const n of t.notes) {
    let best = null, bd = 0.35 * sp;
    for (const o of S.notes) {
      if (o.t > n.t + bd) break;
      if (o.m !== n.m || used.has(o)) continue;
      const d = Math.abs(o.t - n.t); if (d <= bd) { bd = d; best = o; }
    }
    if (best) { used.add(best); matched++; const off = (n.t - best.t) / sp; sum += off; offs.push(off); if (Math.abs(off) <= 0.1) onTime++; }
  }
  const t0 = t.notes[0].t, t1 = t.notes[t.notes.length - 1].t;
  const meHands = S.hands.R === 'me' || S.hands.L === 'me';
  const expected = S.notes.filter(o => o.t >= t0 - 0.2 && o.t <= t1 + 0.2 && (!meHands || S.hands[o.h] === 'me'));
  const missed = expected.filter(o => !used.has(o)).length;
  return { total: t.notes.length, matched, extra: t.notes.length - matched, missed, avg: matched ? sum / matched : 0, onTimePct: matched ? onTime / matched : 0 };
}
function renderTake() {
  const c = compareTake();
  $('takeEmpty').hidden = !!c; $('takeBox').hidden = !c;
  if (!c) return;
  const ms = Math.round(c.avg * 1000);
  $('takeStats').innerHTML = [
    ['A tiempo', Math.round(c.onTimePct * 100) + '%', 'var(--ok)'],
    ['Promedio', ms === 0 ? 'Exacto' : Math.abs(ms) + ' ms ' + (ms > 0 ? 'tarde' : 'antes'), Math.abs(ms) <= 60 ? 'var(--ok)' : 'var(--warn)'],
    ['Notas que faltaron', c.missed, c.missed ? 'var(--bad)' : 'var(--ok)'],
    ['Notas de más', c.extra, c.extra ? 'var(--warn)' : 'var(--ok)']
  ].map(([l, v, col]) => `<div class="stat"><small>${l}</small><b class="num" style="color:${col};font-size:18px">${v}</b></div>`).join('');
  const when = new Date(REC.take.at);
  $('takeWhen').textContent = `Grabada ${when.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })} a las ${when.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })} · ${c.total} notas a ${Math.round((REC.take.speed || 1) * 100)}%.` +
    (Math.abs(ms) > 60 ? (ms > 0 ? ' Tiendes a tocar después de la línea: anticipa un poco.' : ' Tiendes a adelantarte: espera a que la nota llegue a la línea.') : ' Tu tiempo va muy bien.');
}
/* reproducir la toma junto con la canción (llamado desde el reloj) */
function takePlayback(prevT, nextT) {
  if (!REC.take || REC.on || REC.listen === 'orig') return;
  const ns = REC.take.notes;
  while (REC.idx < ns.length && ns[REC.idx].t <= nextT) {
    const n = ns[REC.idx++];
    if (n.t >= prevT - 0.05) tone(n.m, n.d / S.speed, n.v);
  }
}
function takeSeek(t) { if (!REC.take) return; REC.idx = REC.take.notes.findIndex(n => n.t >= t - 0.0001); if (REC.idx < 0) REC.idx = REC.take.notes.length; }

function downloadMidi() {
  if (!REC.take) return;
  try {
    const midi = new MidiLib.Midi(); const tr = midi.addTrack(); tr.name = 'Mi toma';
    for (const n of REC.take.notes) tr.addNote({ midi: n.m, time: n.t / (REC.take.speed || 1), duration: n.d / (REC.take.speed || 1), velocity: n.v || 0.8 });
    const blob = new Blob([midi.toArray()], { type: 'audio/midi' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = (S.song.name || 'toma').replace(/[^\w\sáéíóúñÁÉÍÓÚÑ-]/g, '').trim() + ' - mi toma.mid';
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast('Si no se descarga aquí, hazlo desde tu link de GitHub');
  } catch (e) { toast('No se pudo crear el archivo MIDI'); }
}

$('recBtn').onclick = () => REC.on ? recStop() : recStart();
$('takeDel').onclick = () => { store.set(takeKey(), null); REC.take = null; renderTake(); };
$('takeMidi').onclick = downloadMidi;
$('takeShowSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; REC.show = b.dataset.v === 'on'; segOn('takeShowSeg', b.dataset.v); });
$('takeListenSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; REC.listen = b.dataset.v; segOn('takeListenSeg', b.dataset.v); takeSeek(S.time); });

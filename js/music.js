/* Pianola — dedos sugeridos y versión fácil */

/* Agrupa notas que empiezan casi al mismo tiempo (acordes) */
function clusters(notes, tol = 0.05) {
  const out = []; let cur = null;
  for (const n of notes) {
    if (cur && n.t - cur[0].t <= tol) cur.push(n);
    else { cur = [n]; out.push(cur); }
  }
  return out;
}

/* ---------- dedos sugeridos ----------
   Programación dinámica sobre la nota guía de cada grupo (la más grave en la mano
   derecha, la más aguda en la izquierda). Cada dedo f en la tecla p deja la mano
   en una posición; moverla cuesta, cruzar dedos al revés casi no se permite,
   y el pulgar o el meñique en tecla negra se penalizan. */
const OFF = [0, 2, 4, 5, 7]; // separación natural de los dedos 1..5 (en semitonos)
function fingerCost(f1, p1, f2, p2, gap, p2orig) {
  const a1 = p1 - OFF[f1 - 1], a2 = p2 - OFF[f2 - 1];
  let c = Math.abs(a2 - a1) * 0.8;
  const up = p2 > p1, down = p2 < p1;
  if (p1 === p2) c += f1 === f2 ? 0 : 1.5;
  else if (f1 === f2) c += 4;
  if (up && f2 < f1) c += f2 === 1 && f1 <= 4 ? 1.5 : 10;    // pulgar por debajo
  if (down && f2 > f1) c += f1 === 1 && f2 <= 4 ? 1.5 : 10;  // dedo por encima del pulgar
  if (isBlack(p2orig) && f2 === 1) c += 2.5;
  if (isBlack(p2orig) && f2 === 5) c += 1;
  if (gap > 0.9) c *= 0.35; // con pausa la mano se puede reacomodar
  return c;
}
function assignFingers(notes) {
  for (const hand of ['R', 'L']) {
    const hn = notes.filter(n => n.h === hand);
    if (!hn.length) continue;
    const sign = hand === 'R' ? 1 : -1; // la izquierda se trata como espejo
    const groups = clusters(hn);
    const guide = groups.map(g => g.reduce((a, b) => (sign > 0 ? b.m < a.m : b.m > a.m) ? b : a));
    // Viterbi
    const N = guide.length, cost = [], back = [];
    cost.push([0, 1, 2, 3, 4].map(i => (isBlack(guide[0].m) && i === 0 ? 2.5 : 0) + (i === 0 ? 0 : 0.3 * i)));
    back.push([0, 0, 0, 0, 0]);
    for (let k = 1; k < N; k++) {
      const p1 = sign * guide[k - 1].m, p2 = sign * guide[k].m, gap = guide[k].t - (guide[k - 1].t + guide[k - 1].d);
      const row = [], br = [];
      for (let f2 = 1; f2 <= 5; f2++) {
        let best = 1e9, bi = 0;
        for (let f1 = 1; f1 <= 5; f1++) {
          const c = cost[k - 1][f1 - 1] + fingerCost(f1, p1, f2, p2, gap, guide[k].m);
          if (c < best) { best = c; bi = f1; }
        }
        row.push(best); br.push(bi);
      }
      cost.push(row); back.push(br);
    }
    let f = 1, bestC = 1e9;
    cost[N - 1].forEach((c, i) => { if (c < bestC) { bestC = c; f = i + 1; } });
    for (let k = N - 1; k >= 0; k--) {
      guide[k].f = f;
      // el resto del acorde: dedos hacia afuera según la distancia
      const g = groups[k].slice().sort((a, b) => sign * (a.m - b.m));
      let lastF = f, lastP = guide[k].m;
      for (const n of g) {
        if (n === guide[k]) continue;
        const dist = Math.abs(n.m - lastP);
        let nf = lastF + Math.max(1, Math.round(dist / 2.2));
        n.f = Math.min(5, nf); lastF = n.f; lastP = n.m;
      }
      f = back[k][f - 1];
    }
  }
}

/* ---------- versión fácil ----------
   Derecha: solo la melodía (la nota más aguda de cada grupo), sin adornos rápidos.
   Izquierda: una nota grave de apoyo como máximo cada ~0.9 s. */
function easyVersion(song) {
  const notes = song.notes.slice().sort((a, b) => a.t - b.t);
  const rh = [], lh = [];
  const right = notes.filter(n => n.h === 'R' && n.d >= 0.06);
  const left = notes.filter(n => n.h === 'L');
  let lastT = -9;
  for (const g of clusters(right, 0.06)) {
    const top = g.reduce((a, b) => b.m > a.m ? b : a);
    if (top.t - lastT < 0.15) continue;
    let m = top.m; while (m < 60) m += 12; while (m > 84) m -= 12;
    rh.push({ m, t: top.t, d: Math.max(0.15, top.d), h: 'R', v: top.v });
    lastT = top.t;
  }
  for (let i = 0; i < rh.length - 1; i++) rh[i].d = Math.min(rh[i].d, Math.max(0.12, rh[i + 1].t - rh[i].t - 0.02));
  const src = left.length ? left : notes.filter(n => n.h === 'R');
  lastT = -9;
  for (const g of clusters(src, 0.06)) {
    const low = g.reduce((a, b) => b.m < a.m ? b : a);
    if (low.t - lastT < 0.9) continue;
    let m = low.m; while (m > 59) m -= 12; while (m < 41) m += 12;
    lh.push({ m, t: low.t, d: 0, h: 'L', v: low.v });
    lastT = low.t;
  }
  for (let i = 0; i < lh.length; i++) {
    const next = i + 1 < lh.length ? lh[i + 1].t : lh[i].t + 2;
    lh[i].d = Math.max(0.3, Math.min(2, next - lh[i].t - 0.05));
  }
  return { id: song.id + '-facil', name: song.name.replace(/ \(fácil\)$/, '') + ' (fácil)', notes: [...rh, ...lh] };
}

/* Pianola — vista de partitura (pentagrama doble: clave de sol y clave de fa)
   Las notas aparecen en su línea o espacio real y avanzan hacia la línea de lectura.
   Las cabezas huecas son notas largas; no se dibujan figuras rítmicas exactas. */
const STEP_IN_OCT = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6]; // Do Do# Re Re# Mi Fa Fa# Sol Sol# La La# Si
const step = m => (Math.floor(m / 12) - 1) * 7 + STEP_IN_OCT[m % 12]; // Do4 = 28

function drawSheet(c, w, h, notes, now, view, th, hands, namesMode, flats) {
  const ink = th.sheetInk, paper = th.sheetPaper;
  c.fillStyle = paper; c.fillRect(0, 0, w, h);
  const hs = Math.min(5.2, h / 34);           // medio espacio entre líneas
  const midY = h / 2;                          // Do4
  const gap = hs * 2.5;                        // separación entre las dos claves
  const y = s => midY - (s - 28) * hs - (s > 28 ? gap : s < 28 ? -gap : 0);
  const left = 46, playX = left + (w - left) * 0.18;
  const pps = (w - playX) / view;
  // líneas del pentagrama
  c.strokeStyle = ink; c.globalAlpha = 0.55; c.lineWidth = 1;
  for (const s of [30, 32, 34, 36, 38, 18, 20, 22, 24, 26]) { c.beginPath(); c.moveTo(8, y(s)); c.lineTo(w - 6, y(s)); c.stroke(); }
  c.beginPath(); c.moveTo(8, y(38)); c.lineTo(8, y(18)); c.stroke();
  c.globalAlpha = 1;
  // claves
  c.fillStyle = ink; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  c.font = `${hs * 8.6}px "Noto Music","Apple Symbols","Segoe UI Symbol",serif`;
  c.fillText('𝄞', 12, y(29.2));
  c.font = `${hs * 6.2}px "Noto Music","Apple Symbols","Segoe UI Symbol",serif`;
  c.fillText('𝄢', 13, y(21.6));
  // línea de lectura
  const g = c.createLinearGradient(playX - 18, 0, playX + 18, 0);
  g.addColorStop(0, th.R + '00'); g.addColorStop(0.5, th.R + '33'); g.addColorStop(1, th.R + '00');
  c.fillStyle = g; c.fillRect(playX - 18, 4, 36, h - 8);
  c.fillStyle = th.R; c.fillRect(playX - 1, 4, 2, h - 8);
  // notas
  const rx = hs * 1.25, ry = hs * 0.95;
  for (const n of notes) {
    if (n.t > now + view + 0.2) break;
    if (n.t + n.d < now - 1.2) continue;
    if (hands[n.h] === 'off') continue;
    const x = playX + (n.t - now) * pps;
    if (x < left - 10 || x > w + 10) continue;
    const s = flats && isBlack(n.m) ? step(n.m + 1) : step(n.m), yy = y(s); // Si♭ va en la línea de Si
    // líneas adicionales
    c.strokeStyle = ink; c.lineWidth = 1; c.globalAlpha = 0.6;
    const ledger = [];
    if (s >= 40) for (let k = 40; k <= s; k += 2) ledger.push(k);
    if (s <= 16) for (let k = 16; k >= s; k -= 2) ledger.push(k);
    if (s === 28) ledger.push(28);
    for (const k of ledger) { c.beginPath(); c.moveTo(x - rx * 1.7, y(k)); c.lineTo(x + rx * 1.7, y(k)); c.stroke(); }
    c.globalAlpha = 1;
    const col = n.h === 'R' ? th.R : th.L;
    const active = n.t <= now && now < n.t + n.d;
    const past = n.t + n.d < now;
    c.save();
    c.globalAlpha = past ? 0.35 : 1;
    if (active) { c.shadowColor = col; c.shadowBlur = 12; }
    c.translate(x, yy); c.rotate(-0.35);
    c.beginPath(); c.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    if (n.d >= 0.9) { c.lineWidth = 2.2; c.strokeStyle = col; c.stroke(); }
    else { c.fillStyle = col; c.fill(); }
    c.restore();
    if (isBlack(n.m)) {
      c.fillStyle = col; c.globalAlpha = past ? 0.35 : 1;
      c.font = `600 ${hs * 2.6}px "Noto Music","Apple Symbols","Segoe UI Symbol",serif`; c.textAlign = 'center';
      c.fillText(flats ? '♭' : '♯', x - rx * 2.3, yy + hs * 0.9);
      c.globalAlpha = 1;
    }
    if (namesMode !== 'none' && active) {
      const nm = (namesMode === 'es' ? (flats ? ESb : ES) : (flats ? ENb : EN))[n.m % 12];
      c.fillStyle = col; c.font = `600 ${Math.max(10, hs * 2)}px Inter,system-ui,sans-serif`; c.textAlign = 'center';
      c.fillText(nm, x, n.h === 'R' ? yy - hs * 2.4 : yy + hs * 3.4);
    }
  }
}

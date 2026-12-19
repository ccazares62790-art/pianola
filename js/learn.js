/* Pianola — curso por niveles y entrenador de acordes y escalas
   Las lecciones y ejercicios se cargan en el reproductor principal, así reutilizan
   las notas que caen, la calificación, los dedos y el micrófono. */

/* "60/1:1" = nota MIDI 60 con el dedo 1 durante 1 tiempo; "60/1+64/3:2" = acorde; "r:1" = silencio */
function phrase(str, beat, hand, start = 0) {
  let t = start; const out = [];
  for (const tok of str.trim().split(/\s+/)) {
    const [p, b] = tok.split(':'); const d = parseFloat(b || '1');
    if (p !== 'r') for (const part of p.split('+')) {
      const [m, f] = part.split('/');
      out.push({ m: +m, t: t * beat, d: d * beat * 0.92, h: hand, f: f ? +f : 0 });
    }
    t += d;
  }
  return { notes: out, end: t };
}
const both = (...parts) => parts.flatMap(p => p.notes);

const LEVELS = [
  { n: 1, title: 'Primeros pasos', color: '#2fc98a' },
  { n: 2, title: 'Ritmo', color: '#4fb3ff' },
  { n: 3, title: 'Teclas negras y acordes', color: '#a99bff' },
  { n: 4, title: 'Tus primeras canciones', color: '#ff7a59' }
];

const LESSONS = [
  { id: 'l1', lvl: 1, title: 'Do central con la mano derecha', mode: 'wait', hands: { R: 'me', L: 'off' },
    tip: 'Pon el pulgar (dedo 1) en Do4, justo en el centro del piano. Cada dedo va en una tecla blanca: Do, Re, Mi, Fa, Sol.',
    build: () => phrase('60/1 62/2 64/3 65/4 67/5:2 65/4 64/3 62/2 60/1:2 60/1 62/2 64/3 65/4 67/5:2 65/4 64/3 62/2 60/1:2', 0.6, 'R').notes },
  { id: 'l2', lvl: 1, title: 'La mano izquierda', mode: 'wait', hands: { R: 'off', L: 'me' },
    tip: 'Meñique (dedo 5) en Do3 y pulgar (dedo 1) en Sol3. Ahora la mano izquierda sube y baja.',
    build: () => phrase('48/5 50/4 52/3 53/2 55/1:2 53/2 52/3 50/4 48/5:2 48/5 50/4 52/3 53/2 55/1:2 53/2 52/3 50/4 48/5:2', 0.6, 'L').notes },
  { id: 'l3', lvl: 1, title: 'Pasos y saltos', mode: 'wait', hands: { R: 'me', L: 'off' },
    tip: 'Un paso es la tecla de al lado; un salto se brinca una. Do-Mi-Sol son saltos con los dedos 1, 3 y 5.',
    build: () => phrase('60/1 64/3 67/5:2 64/3 60/1:2 60/1 62/2 64/3 60/1 64/3 67/5:2 65/4 62/2 60/1:2 67/5 64/3 60/1:2', 0.6, 'R').notes },
  { id: 'l4', lvl: 1, title: 'Las dos manos por turnos', mode: 'wait', hands: { R: 'me', L: 'me' },
    tip: 'Primero toca la mano derecha y luego contesta la izquierda. Deja las dos manos en su lugar.',
    build: () => both(phrase('60/1 62/2 64/3:2 r:3 64/3 65/4 67/5:2 r:3 67/5 65/4 64/3 62/2 60/1:2', 0.6, 'R'),
                      phrase('r:3 55/1 53/2 52/3:2 r:3 52/3 50/4 48/5:2 r:4 48/5:2', 0.6, 'L')) },
  { id: 'l5', lvl: 2, title: 'Notas largas y cortas', mode: 'watch', speed: 0.75, hands: { R: 'me', L: 'off' },
    tip: 'Ahora la canción no te espera: toca justo cuando la nota llega a la línea y mantén la tecla todo lo que dura la barra.',
    build: () => phrase('60/1:2 62/2:2 64/3:1 64/3:1 64/3:2 67/5:1 65/4:1 64/3:1 62/2:1 60/1:4', 0.6, 'R').notes },
  { id: 'l6', lvl: 2, title: 'Dos manos al mismo tiempo', mode: 'watch', speed: 0.7, hands: { R: 'me', L: 'me' },
    tip: 'La mano izquierda toca una nota larga mientras la derecha lleva la melodía ("María tenía un corderito").',
    build: () => both(
      phrase('64/3 62/2 60/1 62/2 64/3 64/3 64/3:2 62/2 62/2 62/2:2 64/3 67/5 67/5:2 64/3 62/2 60/1 62/2 64/3 64/3 64/3 64/3 62/2 62/2 64/3 62/2 60/1:4', 0.6, 'R'),
      phrase('48/5:4 48/5:4 55/1:4 48/5:4 48/5:4 48/5:4 55/1:4 48/5:4', 0.6, 'L')) },
  { id: 'l7', lvl: 2, title: 'Estrellita con la mano derecha', mode: 'watch', speed: 0.8, hands: { R: 'me', L: 'play' },
    tip: 'Tu primera canción completa. La app toca la mano izquierda para acompañarte.',
    build: () => DEMOS[1].build() },
  { id: 'l8', lvl: 3, title: 'Teclas negras: los sostenidos', mode: 'wait', hands: { R: 'me', L: 'off' },
    tip: 'Do# (Do sostenido) es la tecla negra justo a la derecha de Do. En las teclas negras usa el dedo 3.',
    build: () => phrase('60/1 61/3 62/1 63/3 64/1 65/2:2 65/2 64/1 63/3 62/1 61/3 60/1:2 60/1 61/3 62/1 63/3 64/1:2', 0.6, 'R').notes },
  { id: 'l9', lvl: 3, title: 'Acordes de Do, Fa y Sol', mode: 'wait', hands: { R: 'me', L: 'off' },
    tip: 'Un acorde son tres notas a la vez. Do = Do-Mi-Sol (dedos 1-3-5), Fa = Do-Fa-La (1-3-5), Sol = Si-Re-Sol (1-2-5).',
    build: () => phrase('60/1+64/3+67/5:2 60/1+65/3+69/5:2 60/1+64/3+67/5:2 59/1+62/2+67/5:2 60/1+64/3+67/5:2 60/1+65/3+69/5:2 59/1+62/2+67/5:2 60/1+64/3+67/5:4', 0.7, 'R').notes },
  { id: 'l10', lvl: 3, title: 'Escala de Do y el paso del pulgar', mode: 'wait', hands: { R: 'me', L: 'off' },
    tip: 'Después de Mi (dedo 3), pasa el pulgar por debajo de la mano para tocar Fa. Al bajar, el dedo 3 cruza por encima del pulgar.',
    build: () => phrase('60/1 62/2 64/3 65/1 67/2 69/3 71/4 72/5:2 71/4 69/3 67/2 65/1 64/3 62/2 60/1:2', 0.6, 'R').notes },
  { id: 'l11', lvl: 4, title: 'Himno a la alegría: mano derecha', mode: 'watch', speed: 0.8, hands: { R: 'me', L: 'play' },
    tip: 'La melodía usa solo cinco notas: Do, Re, Mi, Fa, Sol. La app te acompaña con la izquierda.',
    build: () => DEMOS[0].build() },
  { id: 'l12', lvl: 4, title: 'Himno a la alegría: manos juntas', mode: 'wait', hands: { R: 'me', L: 'me' },
    tip: 'Ahora tú tocas las dos manos. La izquierda solo cambia entre Do y Sol.',
    build: () => DEMOS[0].build() },
  { id: 'l13', lvl: 4, title: 'Para Elisa: mano derecha', mode: 'wait', hands: { R: 'me', L: 'play' },
    tip: 'El famoso Mi-Re#-Mi-Re#-Mi alterna una tecla blanca y una negra con los dedos 5 y 4.',
    build: () => DEMOS[2].build() },
  { id: 'l14', lvl: 4, title: 'Para Elisa: manos juntas', mode: 'wait', hands: { R: 'me', L: 'me' },
    tip: 'La izquierda toca tres notas hacia arriba (La-Mi-La) mientras la derecha descansa. ¡Ya tocas Beethoven!',
    build: () => DEMOS[2].build() }
];

const courseProg = () => store.get('pianola.course', {});
function lessonUnlocked(i) { return i === 0 || LESSONS[i].lvl === 1 || (courseProg()[LESSONS[i - 1].id] || 0) >= 1; }

/* ---------- escalas y acordes ---------- */
const KEYS = [ // nombre, nota MIDI de la tónica (alrededor de Do4)
  ['Do', 60], ['Sol', 55 + 12], ['Re', 62], ['La', 57 + 12], ['Mi', 64], ['Fa', 65], ['Si♭', 58 + 12]
];
const MINOR_KEYS = [['La', 69], ['Mi', 64], ['Re', 62], ['Si', 59 + 12]];
const MAJOR = [0, 2, 4, 5, 7, 9, 11, 12], MINOR = [0, 2, 3, 5, 7, 8, 10, 12];
// digitación de una octava subiendo (mano derecha / izquierda)
const FINGERS = {
  major: { Do: ['12312345', '54321321'], Sol: ['12312345', '54321321'], Re: ['12312345', '54321321'], La: ['12312345', '54321321'],
           Mi: ['12312345', '54321321'], Fa: ['12341234', '54321321'], 'Si♭': ['41231234', '32143213'] },
  minor: { La: ['12312345', '54321321'], Mi: ['12312345', '54321321'], Re: ['12312345', '54321321'], Si: ['12312345', '43214321'] }
};
function scaleNotes(kind, name, root, hand) {
  const iv = kind === 'major' ? MAJOR : MINOR, beat = 0.55;
  const base = hand === 'L' ? root - 12 : root;
  const fing = FINGERS[kind][name][hand === 'L' ? 1 : 0].split('').map(Number);
  const up = iv.map((x, i) => ({ m: base + x, f: fing[i] }));
  const seq = [...up, ...up.slice(0, -1).reverse()];
  return seq.map((n, i) => ({ m: n.m, t: i * beat + (i >= up.length ? beat : 0), d: (i === up.length - 1 || i === seq.length - 1 ? 2 : 1) * beat * 0.92, h: hand, f: n.f }));
}
function chordNotes(kind, root, hand) {
  const third = kind === 'major' ? 4 : 3, beat = 0.7;
  const base = hand === 'L' ? root - 12 : root;
  // posición fundamental, 1.ª inversión, 2.ª inversión, fundamental arriba
  const shapes = [[0, third, 7], [third, 7, 12], [7, 12, 12 + third], [12, 12 + third, 19]];
  const fR = [[1, 3, 5], [1, 2, 5], [1, 3, 5], [1, 3, 5]], fL = [[5, 3, 1], [5, 3, 1], [5, 2, 1], [5, 3, 1]];
  const out = []; let t = 0;
  shapes.forEach((sh, i) => {
    const f = hand === 'L' ? fL[i] : fR[i];
    for (let r = 0; r < 2; r++) { sh.forEach((x, j) => out.push({ m: base + x, t, d: beat * 1.8, h: hand, f: f[j] })); t += beat * 2; }
  });
  // arpegio de subida y bajada
  [0, third, 7, 12, 7, third, 0].forEach((x, i) => { out.push({ m: base + x, t, d: beat * 0.9 * (i === 6 ? 2 : 1), h: hand, f: (hand === 'L' ? [5, 3, 2, 1, 2, 3, 5] : [1, 2, 3, 5, 3, 2, 1])[i] }); t += beat; });
  return out;
}
function buildExercise(type, name, root, hands) {
  const kind = type.endsWith('minor') ? 'minor' : 'major', isScale = type.startsWith('scale');
  const list = hands === 'both' ? ['R', 'L'] : [hands];
  const notes = list.flatMap(h => isScale ? scaleNotes(kind, name, root, h) : chordNotes(kind, root, h));
  const label = (isScale ? 'Escala de ' : 'Acorde de ') + name + (kind === 'major' ? ' mayor' : ' menor');
  // tonalidades con bemoles: se nombran Si♭, Mi♭… en lugar de La#, Re#
  const flats = (kind === 'major' && (name === 'Fa' || name === 'Si♭')) || (kind === 'minor' && (name === 'Re'));
  return { id: `ex-${type}-${name}-${hands}`, name: label, notes, flats };
}

/* ---------- interfaz de "Aprende" ---------- */
const EX = { type: 'scale-major', key: 'Do', hands: 'R' };
function renderLearn() {
  const prog = courseProg();
  const done = LESSONS.filter(l => (prog[l.id] || 0) >= 1).length;
  $('courseBar').style.width = Math.round(done / LESSONS.length * 100) + '%';
  $('courseTxt').textContent = `${done} de ${LESSONS.length} lecciones completadas`;
  const box = $('courseList'); box.innerHTML = '';
  for (const lv of LEVELS) {
    const h = document.createElement('div'); h.className = 'lvl';
    h.innerHTML = `<i style="background:${lv.color}"></i><span>Nivel ${lv.n}</span><b></b>`;
    h.querySelector('b').textContent = lv.title; box.append(h);
    LESSONS.forEach((l, i) => {
      if (l.lvl !== lv.n) return;
      const open = lessonUnlocked(i), st = prog[l.id] || 0;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'lesson' + (open ? '' : ' locked');
      b.innerHTML = `<span class="ln num"></span><span class="lt"><b></b><small></small></span><span class="ls"></span>`;
      b.querySelector('.ln').textContent = open ? i + 1 : '🔒';
      b.querySelector('b').textContent = l.title;
      b.querySelector('small').textContent = open ? (l.mode === 'wait' ? 'Te espera en cada nota' : 'A tiempo') + (l.hands.R === 'me' && l.hands.L === 'me' ? ' · dos manos' : l.hands.L === 'me' ? ' · mano izquierda' : ' · mano derecha') : 'Termina la lección anterior para abrirla';
      b.querySelector('.ls').textContent = st ? '★'.repeat(st) + '☆'.repeat(3 - st) : '';
      b.disabled = !open;
      b.onclick = () => { closeLearn(); startLesson(i); };
      box.append(b);
    });
  }
  // lectura: récords
  document.querySelectorAll('#readLevels button').forEach(b => {
    const best = store.get('pianola.read', {})[b.dataset.v];
    b.querySelector('small').textContent = best ? 'Récord: ' + best : 'Sin récord';
  });
  renderExKeys();
}
function renderExKeys() {
  const minor = EX.type.endsWith('minor');
  const list = minor ? MINOR_KEYS : KEYS;
  if (!list.some(k => k[0] === EX.key)) EX.key = list[0][0];
  $('exKeys').innerHTML = list.map(([n]) => `<button type="button" data-v="${n}" class="${n === EX.key ? 'on' : ''}">${n}</button>`).join('');
}
function openLearn(tab) { renderLearn(); $('learn').classList.add('open'); if (tab) learnTab(tab); }
function closeLearn() { $('learn').classList.remove('open'); }
function learnTab(v) {
  segOn('learnTabs', v);
  for (const id of ['tabCourse', 'tabRead', 'tabEx']) $(id).hidden = id !== { course: 'tabCourse', read: 'tabRead', ex: 'tabEx' }[v];
}
$('learnBtn').onclick = () => openLearn();
$('learnClose').onclick = closeLearn;
$('learn').addEventListener('click', e => { if (e.target.id === 'learn') closeLearn(); });
$('learnTabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) learnTab(b.dataset.v); });
$('exType').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; EX.type = b.dataset.v; segOn('exType', EX.type); renderExKeys(); });
$('exKeys').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; EX.key = b.dataset.v; renderExKeys(); });
$('exHands').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; EX.hands = b.dataset.v; segOn('exHands', EX.hands); });
$('exGo').onclick = () => {
  const minor = EX.type.endsWith('minor');
  const [name, root] = (minor ? MINOR_KEYS : KEYS).find(k => k[0] === EX.key);
  const song = buildExercise(EX.type, name, root, EX.hands);
  closeLearn();
  startLesson(null, {
    song, mode: 'wait', hands: { R: EX.hands === 'L' ? 'off' : 'me', L: EX.hands === 'R' ? 'off' : 'me' },
    title: song.name, tip: EX.type.startsWith('scale')
      ? 'Sigue los números de los dedos. Sube y baja sin ver el teclado cuando ya te salga.'
      : 'Primero el acorde en sus tres posiciones (fundamental, 1.ª y 2.ª inversión) y al final el arpegio: una nota a la vez.'
  });
};

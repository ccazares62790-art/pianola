/* Pianola — utilidades, canciones de ejemplo y temas */
const $ = id => document.getElementById(id);
const ES = ['Do','Do#','Re','Re#','Mi','Fa','Fa#','Sol','Sol#','La','La#','Si'];
const EN = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
// nombres con bemoles, para tonalidades como Fa mayor o Si♭ mayor
const ESb = ['Do','Reb','Re','Mib','Mi','Fa','Solb','Sol','Lab','La','Sib','Si'];
const ENb = ['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
const isBlack = m => [1, 3, 6, 8, 10].includes(((m % 12) + 12) % 12);
const fmt = s => { s = Math.max(0, s); return Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0'); };
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
};
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------- canciones de ejemplo (dominio público) ---------- */
function seq(list, unit, hand) {
  return list.map(([m, t, d]) => ({ m, t: t * unit, d: d * unit, h: hand }));
}
function lineToNotes(str, unit, hand, start = 0) { // "64:1 62:.5 r:1"
  let t = start; const out = [];
  for (const tok of str.trim().split(/\s+/)) {
    const [p, b] = tok.split(':'); const d = parseFloat(b);
    if (p !== 'r') for (const m of p.split('+')) out.push({ m: +m, t: t * unit, d: d * unit * 0.95, h: hand });
    t += d;
  }
  return out;
}
const DEMOS = [
  { id: 'demo-oda', name: 'Himno a la alegría (Beethoven)', build() {
    const q = 0.55;
    const rh = '64:1 64:1 65:1 67:1 67:1 65:1 64:1 62:1 60:1 60:1 62:1 64:1 64:1.5 62:.5 62:2 ' +
               '64:1 64:1 65:1 67:1 67:1 65:1 64:1 62:1 60:1 60:1 62:1 64:1 62:1.5 60:.5 60:2 ' +
               '62:1 62:1 64:1 60:1 62:1 64:.5 65:.5 64:1 60:1 62:1 64:.5 65:.5 64:1 62:1 60:1 62:1 55:2 ' +
               '64:1 64:1 65:1 67:1 67:1 65:1 64:1 62:1 60:1 60:1 62:1 64:1 62:1.5 60:.5 60:2';
    const lh = '48:4 43:4 48:4 43:4 48:4 43:4 48:4 43:2 48:2 43:4 48:4 43:4 43:4 48:4 43:4 48:4 43:2 48:2';
    return [...lineToNotes(rh, q, 'R'), ...lineToNotes(lh, q, 'L')];
  }},
  { id: 'demo-estrellita', name: 'Estrellita, ¿dónde estás? (tradicional)', build() {
    const q = 0.5;
    const rh = '60:1 60:1 67:1 67:1 69:1 69:1 67:2 65:1 65:1 64:1 64:1 62:1 62:1 60:2 ' +
               '67:1 67:1 65:1 65:1 64:1 64:1 62:2 67:1 67:1 65:1 65:1 64:1 64:1 62:2 ' +
               '60:1 60:1 67:1 67:1 69:1 69:1 67:2 65:1 65:1 64:1 64:1 62:1 62:1 60:2';
    const lh = '48:4 41:2 48:2 41:2 48:2 43:2 48:2 48:2 41:2 48:2 43:2 48:2 41:2 48:2 43:2 48:4 41:2 48:2 41:2 48:2 43:2 48:2';
    return [...lineToNotes(rh, q, 'R'), ...lineToNotes(lh, q, 'L')];
  }},
  { id: 'demo-elisa', name: 'Para Elisa, inicio (Beethoven)', build() {
    const u = 0.17;
    const r = [[76,0,1],[75,1,1],[76,2,1],[75,3,1],[76,4,1],[71,5,1],[74,6,1],[72,7,1],
      [69,8,3],[60,11,1],[64,12,1],[69,13,1],[71,14,3],[64,17,1],[68,18,1],[71,19,1],
      [72,20,3],[64,23,1],[76,24,1],[75,25,1],[76,26,1],[75,27,1],[76,28,1],[71,29,1],[74,30,1],[72,31,1],
      [69,32,3],[60,35,1],[64,36,1],[69,37,1],[71,38,3],[64,41,1],[72,42,1],[71,43,1],[69,44,5]];
    const l = [[45,8,3],[52,9,2],[57,10,1],[40,14,3],[52,15,2],[56,16,1],[45,20,3],[52,21,2],[57,22,1],
      [45,32,3],[52,33,2],[57,34,1],[40,38,3],[52,39,2],[56,40,1],[45,44,5],[52,45,4],[57,46,3]];
    return [...seq(r, u, 'R'), ...seq(l, u, 'L')];
  }}
];

/* ---------- temas ----------
   css: variables de la interfaz; cv: colores del lienzo */
const THEMES = {
  noche: { name: 'Noche',
    css: { '--bg': '#0b0812', '--glow': '#2a1640', '--ink': '#f4f0fb', '--mute': '#a99dbd', '--glass': '#ffffff0d', '--glass2': '#ffffff17', '--line': '#ffffff1f', '--a1': '#ff7a59', '--a2': '#ff5a8a', '--well': '#00000040', '--sheet': '#f6f2ea' },
    cv: { stage: ['#0a0711', '#140c22'], R: '#ff7a59', R2: '#ffc36b', L: '#4fb3ff', L2: '#a99bff', line: ['#4fb3ff', '#a99bff', '#ff7a59'], lane: '#00000038', octave: '#ffffff1a',
      white: ['#d9d2e3', '#fbf9fd', '#eee8f4', '#c9c0d6'], black: ['#0d0a12', '#2a2236', '#3a3048'], kb: '#07050b', label: '#1a0d12', keyText: ['#5b4a70', '#9a8eae'] } },
  neon: { name: 'Neón',
    css: { '--bg': '#050914', '--glow': '#0c2a4a', '--ink': '#eaf6ff', '--mute': '#8fa6c2', '--glass': '#7fd8ff0d', '--glass2': '#7fd8ff1a', '--line': '#7fd8ff26', '--a1': '#18d4ff', '--a2': '#b04bff', '--well': '#00000055', '--sheet': '#eaf6ff' },
    cv: { stage: ['#03060f', '#0a1530'], R: '#ff3fb4', R2: '#ff9bdc', L: '#18d4ff', L2: '#8af0ff', line: ['#18d4ff', '#b04bff', '#ff3fb4'], lane: '#00000050', octave: '#7fd8ff22',
      white: ['#c9d6e6', '#f4f9ff', '#e3ecf7', '#b9c7da'], black: ['#060a14', '#18233a', '#24324d'], kb: '#02040a', label: '#071022', keyText: ['#2c4a70', '#7b93b3'] } },
  clasico: { name: 'Clásico',
    css: { '--bg': '#1a120c', '--glow': '#3a2515', '--ink': '#f7efe3', '--mute': '#c2ae96', '--glass': '#ffe9cc0d', '--glass2': '#ffe9cc1a', '--line': '#ffe9cc24', '--a1': '#d9a441', '--a2': '#b8743a', '--well': '#00000045', '--sheet': '#f7efe3' },
    cv: { stage: ['#140d08', '#2a1a0f'], R: '#e0b25a', R2: '#f6dc9a', L: '#7fb38a', L2: '#c3e2b8', line: ['#7fb38a', '#d9a441', '#e0b25a'], lane: '#00000040', octave: '#ffe9cc1c',
      white: ['#e4d8c4', '#fffaf0', '#f4ead8', '#d2c3aa'], black: ['#120b06', '#2c1d12', '#3d2a1b'], kb: '#0d0804', label: '#2a1a0c', keyText: ['#6b4f30', '#a58d70'] } },
  claro: { name: 'Claro',
    css: { '--bg': '#f4f1f8', '--glow': '#e3d8f3', '--ink': '#1c1526', '--mute': '#6a5f7a', '--glass': '#ffffffb3', '--glass2': '#ffffff', '--line': '#1c15261f', '--a1': '#ff6a4a', '--a2': '#ff4f86', '--well': '#1c15260d', '--sheet': '#ffffff' },
    cv: { stage: ['#fbfaff', '#ece6f5'], R: '#ff6a4a', R2: '#ffae6b', L: '#2f8fe8', L2: '#8a7dff', line: ['#2f8fe8', '#8a7dff', '#ff6a4a'], lane: '#1c15260a', octave: '#1c152618',
      white: ['#d9d2e3', '#ffffff', '#f3eff8', '#cfc6dc'], black: ['#1c1526', '#3a3048', '#4a3f5a'], kb: '#2a2236', label: '#ffffff', keyText: ['#5b4a70', '#9a8eae'] } }
};

/* Pianola — limpieza de audio antes del análisis
   - Quitar batería: separación armónico/percusiva (HPSS, Fitzgerald 2010).
     Lo que suena sostenido (piano, voz) se queda; los golpes cortos (batería) se van.
   - Quitar voz: atenúa lo que está al centro de la mezcla estéreo en el rango de la voz.
     Puede quitar también algo de piano si el piano está grabado al centro. */

const NFFT = 2048, HOP = 512;

function makeFFT(n) {
  const levels = Math.log2(n), cos = new Float32Array(n / 2), sin = new Float32Array(n / 2), rev = new Uint32Array(n);
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = Math.sin(2 * Math.PI * i / n); }
  for (let i = 0; i < n; i++) { let r = 0, x = i; for (let j = 0; j < levels; j++) { r = (r << 1) | (x & 1); x >>= 1; } rev[i] = r; }
  return function fft(re, im, inverse) {
    for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let size = 2; size <= n; size <<= 1) {
      const half = size >> 1, step = n / size;
      for (let i = 0; i < n; i += size) {
        for (let j = i, k = 0; j < i + half; j++, k += step) {
          const wr = cos[k], wi = inverse ? sin[k] : -sin[k];
          const l = j + half, tr = re[l] * wr - im[l] * wi, ti = re[l] * wi + im[l] * wr;
          re[l] = re[j] - tr; im[l] = im[j] - ti; re[j] += tr; im[j] += ti;
        }
      }
    }
  };
}

const WIN = (() => { const w = new Float32Array(NFFT); for (let i = 0; i < NFFT; i++) w[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / NFFT); return w; })();
const fft2048 = makeFFT(NFFT);
const BINS = NFFT / 2 + 1;

function stft(x) {
  const frames = Math.max(1, Math.ceil((x.length) / HOP) + 1);
  const RE = [], IM = [];
  const re = new Float32Array(NFFT), im = new Float32Array(NFFT);
  for (let f = 0; f < frames; f++) {
    const start = f * HOP - NFFT / 2;
    for (let i = 0; i < NFFT; i++) { const j = start + i; re[i] = (j >= 0 && j < x.length ? x[j] : 0) * WIN[i]; im[i] = 0; }
    fft2048(re, im, false);
    RE.push(re.slice(0, BINS)); IM.push(im.slice(0, BINS));
  }
  return { RE, IM, len: x.length };
}

function istft(S) {
  const out = new Float32Array(S.len), norm = new Float32Array(S.len);
  const re = new Float32Array(NFFT), im = new Float32Array(NFFT);
  for (let f = 0; f < S.RE.length; f++) {
    const R = S.RE[f], I = S.IM[f];
    for (let k = 0; k < BINS; k++) { re[k] = R[k]; im[k] = I[k]; }
    for (let k = 1; k < NFFT / 2; k++) { re[NFFT - k] = R[k]; im[NFFT - k] = -I[k]; }
    fft2048(re, im, true);
    const start = f * HOP - NFFT / 2;
    for (let i = 0; i < NFFT; i++) {
      const j = start + i; if (j < 0 || j >= S.len) continue;
      out[j] += (re[i] / NFFT) * WIN[i]; norm[j] += WIN[i] * WIN[i];
    }
  }
  for (let i = 0; i < out.length; i++) if (norm[i] > 1e-6) out[i] /= norm[i];
  return out;
}

function median17(a) { // a: arreglo corto; mediana con ordenamiento por inserción
  const b = a.slice().sort((x, y) => x - y); return b[b.length >> 1];
}

/* progress(p) se llama de 0 a 1; devuelve un Float32Array mono a la misma frecuencia */
async function cleanAudio(L, R, opts, progress) {
  const sr = 22050;
  const SL = stft(L); await sleep(0);
  const SR = R && R !== L ? stft(R) : null;
  const F = SL.RE.length;
  // mezcla en mono (en el dominio de la frecuencia)
  const M = { RE: [], IM: [], len: SL.len };
  const loBin = Math.floor(180 / (sr / NFFT)), hiBin = Math.ceil(4500 / (sr / NFFT));
  for (let f = 0; f < F; f++) {
    const re = new Float32Array(BINS), im = new Float32Array(BINS);
    for (let k = 0; k < BINS; k++) {
      if (SR) {
        const lr = SL.RE[f][k], li = SL.IM[f][k], rr = SR.RE[f][k], ri = SR.IM[f][k];
        let g = 1;
        if (opts.voice && k >= loBin && k <= hiBin) {
          // parecido entre canales: 1 = centro exacto
          const cross = Math.hypot(lr * rr + li * ri, li * rr - lr * ri);
          const pow = lr * lr + li * li + rr * rr + ri * ri;
          const sim = pow > 1e-12 ? (2 * cross) / pow : 0;
          g = 1 - sim ** 6;
        }
        re[k] = 0.5 * (lr + rr) * g; im[k] = 0.5 * (li + ri) * g;
      } else { re[k] = SL.RE[f][k]; im[k] = SL.IM[f][k]; }
    }
    M.RE.push(re); M.IM.push(im);
    if (f % 200 === 0) { progress(0.25 * f / F); await sleep(0); }
  }
  if (opts.drums) {
    const mag = M.RE.map((re, f) => { const m = new Float32Array(BINS); const im = M.IM[f]; for (let k = 0; k < BINS; k++) m[k] = Math.hypot(re[k], im[k]); return m; });
    const K = 8, tmp = new Array(2 * K + 1);
    for (let f = 0; f < F; f++) {
      for (let k = 0; k < BINS; k++) {
        // armónico: mediana a lo largo del tiempo; percusivo: a lo largo de la frecuencia
        let c = 0;
        for (let d = -K; d <= K; d++) { const ff = f + d; tmp[c++] = ff >= 0 && ff < F ? mag[ff][k] : 0; }
        const h = median17(tmp);
        c = 0;
        for (let d = -K; d <= K; d++) { const kk = k + d; tmp[c++] = kk >= 0 && kk < BINS ? mag[f][kk] : 0; }
        const p = median17(tmp);
        const mask = (h * h) / (h * h + p * p + 1e-12);
        M.RE[f][k] *= mask; M.IM[f][k] *= mask;
      }
      if (f % 60 === 0) { progress(0.25 + 0.7 * f / F); await sleep(0); }
    }
  }
  progress(0.97);
  const y = istft(M);
  progress(1);
  return y;
}

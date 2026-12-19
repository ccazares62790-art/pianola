/* Pianola — arranque (se carga al final, cuando ya existen todas las piezas) */
loadSet();
document.querySelectorAll('input[type=range]').forEach(el => setRange(el));
loadLastSong();
requestAnimationFrame(frame);

// A drawn short-axis view of a beating heart, in the style of cine MRI. No patient data.
const N = 256, TAU = Math.PI * 2;
export function startHeart(root: HTMLElement) {
  const canvas = root.querySelector('canvas')!, ctx = canvas.getContext('2d')!;
  const slider = root.querySelector<HTMLInputElement>('input[type=range]')!;
  const outlines = root.querySelector<HTMLInputElement>('input[type=checkbox]')!;
  const play = root.querySelector<HTMLButtonElement>('button')!;
  const S = canvas.width / N;
  const scan = document.createElement('canvas'); scan.width = scan.height = N;
  const g = scan.getContext('2d')!;
  const grain = document.createElement('canvas'); grain.width = grain.height = N;
  const gg = grain.getContext('2d')!, px = gg.createImageData(N, N);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < px.data.length; i += 4) { const v = rnd() * 255; px.data[i] = px.data[i + 1] = px.data[i + 2] = v; px.data[i + 3] = 34; }
  gg.putImageData(px, 0, 0);

  const ring = (cx: number, cy: number, r: number, wob: number, k = 1) => {
    const p = new Path2D();
    for (let i = 0; i <= 72; i++) {
      const a = (i / 72) * TAU, q = r * (1 + wob * Math.sin(a * 3 + 0.6) + wob * 0.6 * Math.cos(a * 5));
      p[i ? 'lineTo' : 'moveTo']((cx + q * Math.cos(a)) * k, (cy + q * Math.sin(a)) * k);
    }
    p.closePath(); return p;
  };
  // Right ventricle: a crescent that hugs the outer wall of the left one.
  const crescent = (cx: number, cy: number, r: number, depth: number, k = 1) => {
    const p = new Path2D(), a0 = Math.PI * 0.7, a1 = Math.PI * 1.36;
    for (let i = 0; i <= 40; i++) { const a = a0 + ((a1 - a0) * i) / 40; p[i ? 'lineTo' : 'moveTo']((cx + (r + 2) * Math.cos(a)) * k, (cy + (r + 2) * Math.sin(a)) * k); }
    for (let i = 40; i >= 0; i--) { const t = i / 40, a = a0 + (a1 - a0) * t, q = r + 2 + depth * Math.pow(Math.sin(Math.PI * t), 0.62); p.lineTo((cx + q * Math.cos(a)) * k, (cy + q * Math.sin(a)) * k); }
    p.closePath(); return p;
  };
  const blob = (x: number, y: number, rx: number, ry: number, rot: number, v: number) => { g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); g.fill(); };

  function draw(phase: number) {
    const level = +slider.value / 100;                       // 0 = base, 1 = apex
    const squeeze = phase < 0.38 ? Math.sin((phase / 0.38) * Math.PI / 2) : Math.pow(Math.cos(((phase - 0.38) / 0.62) * Math.PI / 2), 2.2);
    const size = 1 - 0.52 * Math.pow(level, 1.5);
    const cx = 146 + 6 * level, cy = 130 + 8 * level;
    const outer = 47 * size * (1 - 0.05 * squeeze), inner = 33 * size * (1 - 0.1 * level) * (1 - 0.36 * squeeze);
    const depth = 40 * Math.max(0, 1 - 1.05 * Math.pow(level, 1.7)) * (1 - 0.3 * squeeze);

    g.filter = 'none'; g.fillStyle = '#0b0b0d'; g.fillRect(0, 0, N, N);
    g.filter = 'blur(2.2px)';
    blob(128, 132, 132, 106, 0, 118); blob(128, 132, 122, 96, 0, 58);      // chest wall
    blob(208, 118, 44, 66, 0.25, 16); blob(52, 112, 34, 56, -0.2, 16);     // lungs
    blob(66, 212, 70, 34, -0.25, 84); blob(206, 206, 34, 20, 0.4, 96);     // liver, stomach
    blob(150, 226, 17, 13, 0, 42); blob(176, 200, 9, 9, 0, 205);           // spine, aorta
    blob(cx - 14, cy + 2, outer + 34 * (1 - level * 0.6), outer + 13, 0, 112); // fat around the heart
    g.filter = 'blur(1.1px)';
    if (depth > 3) { g.fillStyle = '#4a4a4c'; g.fill(crescent(cx, cy, outer, depth + 4)); g.fillStyle = '#c4c4c6'; g.fill(crescent(cx, cy, outer, depth)); }
    g.fillStyle = '#39393b'; g.fill(ring(cx, cy, outer, 0.012));
    g.fillStyle = '#dededf'; g.fill(ring(cx, cy, inner, 0.035));
    if (level < 0.7) { const q = inner * 0.6; blob(cx + q * 0.75, cy - q * 0.55, inner * 0.17, inner * 0.13, 0.6, 74); blob(cx + q * 0.35, cy + q * 0.9, inner * 0.17, inner * 0.13, -0.3, 74); }
    g.filter = 'none'; g.globalCompositeOperation = 'overlay'; g.drawImage(grain, 0, 0); g.globalCompositeOperation = 'source-over';

    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    // Crop to the heart, as a reader would.
    const Z = 1.42, ox = 128 - N / Z / 2, oy = 128 - N / Z / 2;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(scan, ox, oy, N / Z, N / Z, 0, 0, canvas.width, canvas.height);
    if (!outlines.checked) return;
    ctx.setTransform(Z, 0, 0, Z, -ox * S * Z, -oy * S * Z); ctx.lineJoin = 'round'; ctx.lineWidth = (1.5 * S) / Z * 1.2;
    const line = (p: Path2D, c: string, f: string) => { ctx.fillStyle = f; ctx.fill(p); ctx.strokeStyle = c; ctx.stroke(p); };
    if (depth > 3) line(crescent(cx, cy, outer, depth, S), '#7f9bff', 'rgba(127,155,255,.22)');
    const wall = new Path2D(); wall.addPath(ring(cx, cy, outer, 0.012, S)); wall.addPath(ring(cx, cy, inner, 0.035, S));
    ctx.fillStyle = 'rgba(255,95,158,.26)'; ctx.fill(wall, 'evenodd');
    ctx.strokeStyle = '#ff5f9e'; ctx.stroke(ring(cx, cy, outer, 0.012, S));
    ctx.strokeStyle = '#ffd166'; ctx.stroke(ring(cx, cy, inner, 0.035, S));
  }

  let running = !matchMedia('(prefers-reduced-motion: reduce)').matches, visible = true, phase = 0, last = 0, frame = 0;
  const label = () => (play.textContent = running ? 'Pause' : 'Play');
  const tick = (t: number) => {
    if (!running || !visible) { frame = 0; return; }
    if (t - last > 33) { phase = (phase + Math.min(t - last, 60) / 1100) % 1; last = t; draw(phase); }
    frame = requestAnimationFrame(tick);
  };
  const wake = () => { if (!frame && running && visible) { last = performance.now(); frame = requestAnimationFrame(tick); } };
  play.addEventListener('click', () => { running = !running; label(); wake(); });
  slider.addEventListener('input', () => draw(phase));
  outlines.addEventListener('change', () => draw(phase));
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; wake(); }).observe(root);
  label(); draw(0); wake();
}

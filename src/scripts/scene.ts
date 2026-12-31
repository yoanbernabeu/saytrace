/** Landscape standing in for a game behind the captions. */
export function paintScene(el: HTMLCanvasElement): void {
  const c = el.getContext('2d')!, W = 1600, H = 900;
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const sky = c.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#27323f'); sky.addColorStop(0.38, '#66717a'); sky.addColorStop(0.62, '#c6a587'); sky.addColorStop(1, '#8d8580');
  c.fillStyle = sky; c.fillRect(0, 0, W, H);
  const sun = c.createRadialGradient(1060, 470, 0, 1060, 470, 620);
  sun.addColorStop(0, 'rgba(255,226,178,.95)'); sun.addColorStop(0.05, 'rgba(255,214,160,.55)'); sun.addColorStop(0.3, 'rgba(255,206,152,.22)'); sun.addColorStop(0.62, 'rgba(255,202,150,.06)'); sun.addColorStop(1, 'rgba(255,200,150,0)');
  c.fillStyle = sun; c.fillRect(0, 0, W, H);
  const far = [158, 142, 132], near = [15, 19, 23], N = 7;
  for (let k = 0; k < N; k++) {
    const p = k / (N - 1), base = 440 + p * p * 330 + p * 60, amp = 130 - p * 40, ph = rnd() * 50;
    const ridge = (x: number) => { let y = 0, a = 1, f = 0.0021 + p * 0.0008; for (let o = 0; o < 7; o++) { y += a * (1 - 2 * Math.abs(Math.sin(x * f + ph * (o + 1)))); a *= 0.47; f *= 2.13; } return base - y * amp * 0.5; };
    const mix = (i: number, e: number) => Math.round(far[i] + (near[i] - far[i]) * Math.min(1, Math.pow(p, 0.75) + e));
    const g = c.createLinearGradient(0, base - amp, 0, base + 230);
    g.addColorStop(0, 'rgb(' + [0, 1, 2].map((i) => mix(i, 0.06)) + ')'); g.addColorStop(1, 'rgb(' + [0, 1, 2].map((i) => mix(i, k === N - 1 ? 0 : -0.16)) + ')');
    c.fillStyle = g; c.beginPath(); c.moveTo(0, H);
    for (let x = 0; x <= W; x += 2) c.lineTo(x, ridge(x));
    c.lineTo(W, H); c.fill();
    if (k >= 4) for (let x = 0; x < W; x += 5 + rnd() * (k === 4 ? 6 : 15)) {
      const h = (k - 3) * (9 + rnd() * 20), y = ridge(x) + 4;
      c.beginPath(); c.moveTo(x - h * 0.2, y); c.lineTo(x, y - h); c.lineTo(x + h * 0.2, y); c.fill();
    }
  }
  for (let i = 0; i < 26000; i++) { c.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.05)'; c.fillRect(rnd() * W, rnd() * H, 1.5, 1.5); }
}

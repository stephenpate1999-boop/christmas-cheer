// All the decorations: lights, village, tree, snow, confetti and music.
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const COLORS = ["#d3303f", "#f0bd5a", "#4fa98a", "#7cc0dc", "#fbf0dc"];

export function drawBulbs(el) {
  const W = 1800, span = 225;
  let wire = "M0 6", b = "";
  for (let x = 0, k = 0; x < W; x += span) {
    wire += ` Q${x + span / 2} 66 ${x + span} 6`;
    for (let n = 1; n < 5; n++, k++) {
      const t = n / 5, y = 6 + 2 * t * (1 - t) * 60, c = COLORS[k % 5];
      b += `<g transform="translate(${x + span * t} ${y}) rotate(${(t - 0.5) * -24})"><rect x="-4" y="0" width="8" height="7" rx="1.5" fill="#4d7267"/><g class="b" style="animation-delay:${-((k * 7) % 10) * 0.6}s"><circle cy="17" r="17" fill="${c}" opacity=".22"/><path d="M0 6c7 3 8 12 0 23c-8-11-7-20 0-23z" fill="${c}"/></g></g>`;
    }
  }
  el.innerHTML = `<svg viewBox="0 0 ${W} 76" preserveAspectRatio="xMidYMin slice"><path d="${wire}" fill="none" stroke="#4d7267" stroke-width="2.5"/>${b}</svg>`;
}

export function drawVillage(el) {
  const house = (x, y, w, h, c, chim) => `<g transform="translate(${x} ${y})">${chim ? `<rect x="${w * 0.7}" y="${-h * 0.62}" width="11" height="24" fill="#4b2020"/><rect x="${w * 0.7 - 2}" y="${-h * 0.62 - 4}" width="15" height="6" rx="3" fill="#fbf5e9"/>` : ""}
    <rect width="${w}" height="${h}" fill="${c}"/><path d="M-8 2L${w / 2} ${-h * 0.62}L${w + 8} 2z" fill="#fbf5e9"/><path d="M4 2L${w / 2} ${-h * 0.62 + 14}L${w - 4} 2z" fill="${c}"/>
    <rect x="${w * 0.14}" y="${h * 0.22}" width="${w * 0.22}" height="${h * 0.28}" fill="#ffd880"/><rect x="${w * 0.64}" y="${h * 0.22}" width="${w * 0.22}" height="${h * 0.28}" fill="#ffd880"/><rect x="${w * 0.41}" y="${h * 0.4}" width="${w * 0.18}" height="${h * 0.6}" rx="3" fill="#2a1414"/></g>`;
  const fir = (x, y, s) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0-70l16 26h-8l15 22h-9l16 24h-60l16-24h-9l15-22h-8z" fill="#0f3a31"/>`;
  const firs = [[60, 92, 1], [110, 100, 0.7], [395, 104, 0.9], [560, 112, 0.7], [610, 112, 1.05], [860, 108, 0.75], [1180, 96, 1], [1232, 96, 0.7], [1500, 84, 1.1], [1560, 84, 0.8]].map((f) => fir(...f)).join("");
  el.innerHTML = `<svg viewBox="0 0 1600 150" preserveAspectRatio="xMidYMax slice"><path d="M0 84Q220 40 470 88T980 74T1600 58V150H0z" fill="#cfe0dc" opacity=".35"/>${firs}
    ${house(160, 62, 62, 52, "#7a2a2c", 1)}${house(250, 72, 48, 42, "#24604c")}${house(320, 66, 54, 48, "#8a5a2b", 1)}${house(455, 78, 58, 46, "#7a2a2c")}${house(1290, 58, 60, 52, "#24604c", 1)}${house(1376, 54, 50, 50, "#7a2a2c")}${house(1440, 56, 48, 42, "#8a5a2b", 1)}
    <path d="M0 108Q260 84 560 116T1100 108T1600 92V150H0z" fill="#fbf5e9"/></svg>`;
}

const ROWS = [3, 4, 5, 6, 7, 9];
const SPOTS = ROWS.flatMap((n, r) => {
  const w = [40, 71, 103, 133, 162, 192][r], y = 143 + r * 73;
  return Array.from({ length: n }, (_, k) => { const x = -w + (2 * w * k) / (n - 1); return [x, y + 15 * (1 - (x / w) ** 2)]; });
});
const tier = (r) => {
  const b = 176 + r * 73, w = 78 + r * 32, top = r ? b - 128 : 58, t = r ? w * 0.3 : 0, n = 5 + r, sw = (2 * w) / n;
  let d = `M${-t} ${top}Q${-w * 0.45} ${b - 44} ${-w} ${b}`;
  for (let k = 0; k < n; k++) d += `q${sw / 2} ${17} ${sw} 0`;
  return `<path d="${d}Q${w * 0.45} ${b - 44} ${t} ${top}z" fill="url(#pine)" stroke="#0b2f27" stroke-width="1.5"/><path d="M${-w} ${b}${`q${sw / 2} 17 ${sw} 0`.repeat(n)}" fill="none" stroke="#e8f2ea" stroke-width="5" stroke-linecap="round" opacity=".85"/>`;
};
const TREE = [5, 4, 3, 2, 1, 0].map(tier).join("");
const GARLAND = ROWS.map((_, r) => { const w = [40, 71, 103, 133, 162, 192][r] + 14, y = 141 + r * 73; return `<path d="M${-w} ${y}Q0 ${y + 32} ${w} ${y}" fill="none" stroke="#e8b657" stroke-width="2.5" opacity=".7"/>`; }).join("");
const star = (R, r) => Array.from({ length: 10 }, (_, k) => { const a = (Math.PI * k) / 5 - Math.PI / 2, q = k % 2 ? r : R; return `${(Math.cos(a) * q).toFixed(1)},${(Math.sin(a) * q).toFixed(1)}`; }).join(" ");
const plain = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

export function drawTree(el, items, gifts, full) {
  const orn = items.map((it, k) => {
    const [x, y] = SPOTS[k], c = COLORS[k % 5], dark = k % 5 !== 0;
    const live = it.id ? `class="orn ${it.on ? "on" : ""}" data-orn="${it.id}" tabindex="0" role="button" aria-label="${it.id}. ${plain(it.t)}, ${it.on ? "done" : "not done yet"}"` : `class="orn"`;
    return `<g ${live} transform="translate(${x.toFixed(1)} ${y.toFixed(1)})">${it.id ? `<title>${it.id}. ${plain(it.t)}</title>` : ""}
      ${it.on ? `<circle class="glow" r="29" fill="${c}" opacity=".34" style="animation-delay:${-(k % 7) * 0.7}s"/>` : ""}<rect x="-4" y="-21" width="8" height="7" rx="2" fill="#e8b657"/>
      <circle r="16" fill="${it.on ? c : "#0d3029"}" stroke="${it.on ? "#fff8" : "#a9c4b6"}" stroke-width="1.5"/>${it.on ? `<ellipse cx="-6" cy="-7" rx="4.5" ry="3" fill="#fff" opacity=".7" transform="rotate(-35 -6 -7)"/>` : ""}
      <circle class="ring" r="20"/><text y="4.5" fill="${it.on ? (dark ? "#14322b" : "#fff") : "#d5e5db"}">${it.id || it.n}</text></g>`;
  }).join("");
  const box = (g, k) => {
    const [x, w, h, c] = [[-150, 74, 56, "#b1202e"], [-20, 62, 44, "#7cc0dc"], [88, 70, 62, "#e8b657"]][k];
    return `<g class="orn" data-orn="${g.id}" tabindex="0" role="button" aria-label="Bonus: ${plain(g.t)}, ${g.on ? "done" : "not done yet"}" transform="translate(${x} ${648 - h})"><title>Bonus: ${plain(g.t)}</title>
      <g ${g.on ? "" : `opacity=".55"`}><rect width="${w}" height="${h}" rx="4" fill="${c}"/><rect x="${w / 2 - 6}" width="12" height="${h}" fill="#fbf5e9"/><path d="M${w / 2} 0c-6-20-28-18-24-5c2 6 14 6 24 5c10 1 22 1 24-5c4-13-18-15-24 5z" fill="none" stroke="#fbf5e9" stroke-width="5"/></g>${g.on ? `<polygon points="${star(15, 6.5)}" transform="translate(${w - 6} 6)" fill="#ffe08a" stroke="#8a5a10"/>` : ""}<rect class="ring" x="-4" y="-4" width="${w + 8}" height="${h + 8}" rx="6"/></g>`;
  };
  el.innerHTML = `<svg viewBox="-262 0 524 660" role="group" aria-label="Christmas tree with an ornament for each challenge"><defs><linearGradient id="pine" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0f4335"/><stop offset="1" stop-color="#2b7558"/></linearGradient></defs>
    <ellipse cy="646" rx="230" ry="15" fill="#fbf5e9" opacity=".9"/><path d="M-24 540h48l6 104h-60z" fill="#5b3a22"/>${TREE}${GARLAND}
    <g class="star ${items.some((x) => x.on) ? "on" : ""}" transform="translate(0 50)">${full ? `<circle r="62" fill="#ffe08a" opacity=".3"/>` : ""}<polygon points="${star(37, 16)}" fill="${items.some((x) => x.on) ? "#ffd766" : "#b99a55"}" stroke="#fff3c9" stroke-width="2" stroke-linejoin="round"/></g>${orn}${gifts.map(box).join("")}</svg>`;
}

export function startSnow(cv) {
  const x = cv.getContext("2d");
  let W, H, flakes = [], seen = true, raf = 0;
  const size = () => {
    const r = Math.min(devicePixelRatio || 1, 2);
    W = cv.clientWidth; H = cv.clientHeight; cv.width = W * r; cv.height = H * r; x.setTransform(r, 0, 0, r, 0, 0);
    flakes = Array.from({ length: Math.min(150, Math.round((W * H) / 7500)) }, () => ({ x: Math.random() * W, y: Math.random() * H, r: 0.8 + Math.random() * 2.4, s: Math.random() * 6 }));
    paint(0);
  };
  const paint = (t) => {
    x.clearRect(0, 0, W, H); x.fillStyle = "#fff";
    for (const f of flakes) { x.globalAlpha = 0.3 + f.r / 5; x.beginPath(); x.arc(f.x + Math.sin(t / 1400 + f.s) * 12, f.y, f.r, 0, 7); x.fill(); }
  };
  let last = 0;
  const tick = (t) => {
    raf = 0;
    const dt = Math.min(50, t - last) / 16; last = t;
    for (const f of flakes) { f.y += f.r * 0.38 * dt; if (f.y > H + 5) { f.y = -5; f.x = Math.random() * W; } }
    paint(t); go();
  };
  const go = () => { if (!raf && seen && !calm.matches) raf = requestAnimationFrame(tick); };
  new ResizeObserver(size).observe(cv);
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; go(); }).observe(cv);
  calm.addEventListener("change", go);
}

let bits = [], running = false;
export function burst(n) {
  if (calm.matches) return;
  const cv = document.getElementById("confetti"), x = cv.getContext("2d");
  if (!running) { cv.width = innerWidth; cv.height = innerHeight; }
  for (let k = 0; k < n; k++) {
    const side = k % 2;
    bits.push({ x: side ? cv.width : 0, y: cv.height * 0.75, vx: (side ? -1 : 1) * (3 + Math.random() * 13), vy: -9 - Math.random() * 13, r: 4 + Math.random() * 6, a: Math.random() * 6, va: Math.random() * 0.3 - 0.15, c: COLORS[k % 5], round: k % 3 === 0 });
  }
  if (running) return;
  running = true;
  const tick = () => {
    x.clearRect(0, 0, cv.width, cv.height);
    for (const b of bits) {
      b.x += b.vx; b.y += b.vy; b.vy += 0.33; b.vx *= 0.985; b.a += b.va;
      x.save(); x.translate(b.x, b.y); x.rotate(b.a); x.fillStyle = b.c; x.beginPath();
      if (b.round) x.arc(0, 0, b.r * 0.7, 0, 7); else for (let i = 0; i < 10; i++) { const q = i % 2 ? b.r * 0.45 : b.r, a = (Math.PI * i) / 5; x.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
      x.fill(); x.restore();
    }
    bits = bits.filter((b) => b.y < cv.height + 20);
    if (bits.length) requestAnimationFrame(tick); else { running = false; x.clearRect(0, 0, cv.width, cv.height); }
  };
  requestAnimationFrame(tick);
}

// Jingle Bells (1857, public domain), played on tiny synthesized bells. [note, beats]
const N = { G4: 392, A4: 440, B4: 493.9, C5: 523.3, D5: 587.3, E5: 659.3, F5: 698.5, G5: 784 };
const TUNE = "E5 1 E5 1 E5 2 E5 1 E5 1 E5 2 E5 1 G5 1 C5 1.5 D5 .5 E5 4 F5 1 F5 1 F5 1.5 F5 .5 F5 1 E5 1 E5 1 E5 .5 E5 .5 E5 1 D5 1 D5 1 E5 1 D5 2 G5 2 E5 1 E5 1 E5 2 E5 1 E5 1 E5 2 E5 1 G5 1 C5 1.5 D5 .5 E5 4 F5 1 F5 1 F5 1.5 F5 .5 F5 1 E5 1 E5 1 E5 .5 E5 .5 G5 1 G5 1 F5 1 D5 1 C5 4".split(" ");
let ctx = null, loop = 0;
export function toggleMusic() {
  if (ctx) { clearTimeout(loop); ctx.close(); ctx = null; return false; }
  ctx = new AudioContext(); ctx.resume();
  const beat = 0.3;
  const ring = (f, at, vol) => {
    for (const [m, v, len] of [[1, 1, 1.3], [2, 0.45, 0.8], [3.01, 0.2, 0.45]]) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = f * m; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol * v, at + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
      o.connect(g).connect(ctx.destination); o.start(at); o.stop(at + len);
    }
  };
  const play = () => {
    let t = ctx.currentTime + 0.1; const t0 = t;
    for (let k = 0; k < TUNE.length; k += 2) { ring(N[TUNE[k]], t, 0.13); t += TUNE[k + 1] * beat; }
    for (let q = t0; q < t; q += beat) ring(2637, q, 0.012);
    loop = setTimeout(play, (t - t0 + 0.6) * 1000);
  };
  play();
  return true;
}

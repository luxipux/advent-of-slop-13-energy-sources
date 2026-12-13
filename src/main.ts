import './style.css';
import { FIRST_YEAR, LAST_YEAR, MAX_TOTAL, MOMENTS, SOURCES, TOTALS, YEARS } from './data';

// ---------------------------------------------------------------------------------------------------------------
// Data, flattened for the draw loop.

const NY = LAST_YEAR - FIRST_YEAR + 1;
const NS = SOURCES.length;
const SPAN = LAST_YEAR - FIRST_YEAR;

const VAL = new Float32Array(NY * NS); // power of each source, TW
const CUM = new Float32Array(NY * NS); // power of the sources under it, TW
const TOT = new Float32Array(NY);
for (let y = 0; y < NY; y++) {
  let c = 0;
  for (let s = 0; s < NS; s++) {
    const v = YEARS[y]?.[s] ?? 0;
    VAL[y * NS + s] = v;
    CUM[y * NS + s] = c;
    c += v;
  }
  TOT[y] = TOTALS[y] ?? c;
}

// How likely a particle is born in a year: thin early years get a little more than their share, so the thread
// of 1800 still glows.
const BIRTH = new Float32Array(NY);
for (let y = 0; y < NY; y++) BIRTH[y] = Math.pow(TOT[y]! / MAX_TOTAL, 0.8);

const BIRTH_CUM = new Float32Array(NY);
{
  let c = 0;
  for (let y = 0; y < NY; y++) BIRTH_CUM[y] = c += BIRTH[y]!;
  for (let y = 0; y < NY; y++) BIRTH_CUM[y] = BIRTH_CUM[y]! / c;
}

// Cumulative weight of each source in each year, for choosing a particle's source. Recomputed when one source
// is isolated, so it gets more particles.
const PICK = new Float32Array(NY * NS);
let isolated = -1;
function computePick(): void {
  for (let y = 0; y < NY; y++) {
    let sum = 0;
    for (let s = 0; s < NS; s++) {
      const share = VAL[y * NS + s]! / TOT[y]!;
      let w = share > 0 ? Math.pow(share, 0.85) : 0;
      if (isolated === s && share > 0) w *= 6;
      sum += w;
      PICK[y * NS + s] = sum;
    }
    for (let s = 0; s < NS; s++) PICK[y * NS + s] = PICK[y * NS + s]! / (sum || 1);
  }
}
computePick();

// ---------------------------------------------------------------------------------------------------------------
// Page.

const app = document.querySelector<HTMLElement>('#app');
if (app === null) throw new Error('Missing #app in index.html');

app.innerHTML = `
  <canvas id="bg"></canvas>
  <canvas id="fx"></canvas>
  <div id="stage"></div>
  <header>
    <div class="kicker">World energy, ${FIRST_YEAR} → ${LAST_YEAR}</div>
    <h1>The River <em>of</em> Watts</h1>
    <p class="sub">Every grain of light is power the world used. The river is as wide as the terawatts burning that
    year; the colours say where they came from.</p>
  </header>
  <div id="cursor"></div>
  <div id="readout">
    <div class="year"></div>
    <div class="tw"></div>
    <div class="bulbs"></div>
    <div class="moment"></div>
    <ul></ul>
  </div>
  <div id="caption"></div>
  <div class="tools">
    <button id="replay" type="button">↺ Replay</button>
    <a href="https://ourworldindata.org/energy-production-consumption" target="_blank" rel="noopener">Data</a>
    <div class="credit">Our World in Data · Smil (2017) · Energy Institute (2025)</div>
  </div>
  <nav class="legend"></nav>
`;

const $ = <T extends HTMLElement>(sel: string): T => {
  const el = app.querySelector<T>(sel);
  if (el === null) throw new Error(`Missing ${sel}`);
  return el;
};

const bg = $<HTMLCanvasElement>('#bg');
const fx = $<HTMLCanvasElement>('#fx');
const stage = $<HTMLDivElement>('#stage');
const cursorEl = $<HTMLDivElement>('#cursor');
const readout = $<HTMLDivElement>('#readout');
const caption = $<HTMLDivElement>('#caption');
const legend = $<HTMLElement>('nav.legend');
const header = $<HTMLElement>('header');
const tools = $<HTMLElement>('.tools');

const bgc = bg.getContext('2d');
const fxc = fx.getContext('2d');
if (bgc === null || fxc === null) throw new Error('No 2D canvas');

const rYear = readout.querySelector<HTMLElement>('.year')!;
const rTw = readout.querySelector<HTMLElement>('.tw')!;
const rBulbs = readout.querySelector<HTMLElement>('.bulbs')!;
const rMoment = readout.querySelector<HTMLElement>('.moment')!;
const rList = readout.querySelector<HTMLElement>('ul')!;

const rows = SOURCES.map((src) => {
  const li = document.createElement('li');
  li.innerHTML = `<i style="color:${src.color}"></i><span>${src.name}</span><span></span><span></span>`;
  const spans = li.querySelectorAll('span');
  return { li, tw: spans[1]!, pct: spans[2]! };
});

const chips = SOURCES.map((src, s) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.title = src.note;
  b.innerHTML = `<i style="color:${src.color}"></i>${src.name}`;
  b.addEventListener('click', () => {
    isolated = isolated === s ? -1 : s;
    computePick();
    legend.classList.toggle('iso', isolated >= 0);
    chips.forEach((c, i) => c.classList.toggle('on', i === isolated));
    staticDirty = true;
    showReadout(cursorU);
  });
  legend.append(b);
  return b;
});

// ---------------------------------------------------------------------------------------------------------------
// Layout: where the river runs on screen. Time runs along `u` (0 = 1800, 1 = 2025).

let W = 0;
let H = 0;
let DPR = 1;
let vertical = false;
let t0 = 0; // screen position of 1800 along the time axis
let t1 = 0; // and of 2025
let crossMid = 0; // middle of the river across it
let crossScale = 0; // pixels per terawatt
let meander = 0;

function layout(): void {
  W = window.innerWidth;
  H = window.innerHeight;
  DPR = Math.min(2, window.devicePixelRatio || 1);
  vertical = H > W * 1.1;
  document.body.classList.toggle('vertical', vertical);
  for (const c of [bg, fx]) {
    c.width = Math.round(W * DPR);
    c.height = Math.round(H * DPR);
  }
  const legendH = legend.getBoundingClientRect().height + 30;
  const hb = header.getBoundingClientRect();
  if (vertical) {
    readout.style.top = `${hb.bottom + 10}px`;
    readout.style.left = '12px';
    readout.style.width = '';
    readout.classList.remove('narrow');
    t0 = hb.bottom + 10 + readout.offsetHeight + 36;
    t1 = H - legendH - 24;
    crossMid = W / 2;
    crossScale = (W * 0.84) / MAX_TOTAL;
    meander = W * 0.035;
  } else {
    t0 = Math.max(48, W * 0.06);
    t1 = W - Math.max(40, W * 0.05);
    // The readout sits in the band right of the title, above the river.
    const tb = tools.getBoundingClientRect();
    const rightGap = W - tb.right;
    readout.style.width = `${Math.min(700, Math.max(300, W - hb.right - rightGap - 32))}px`;
    readout.classList.toggle('narrow', readout.offsetWidth < 600);
    readout.style.left = `${W - rightGap - readout.offsetWidth}px`;
    readout.style.top = `${tb.bottom + 14}px`;
    const top = Math.min(Math.max(hb.bottom, readout.getBoundingClientRect().bottom) + 14, H * 0.4);
    const bottom = H - legendH - 62;
    crossMid = (top + bottom) / 2 + (bottom - top) * 0.08;
    crossScale = ((bottom - top) * 0.9) / MAX_TOTAL;
    meander = (bottom - top) * 0.04;
  }
  staticDirty = true;
  resetParticles();
}

/** Centre line of the river across it, at time `u`. It bends gently, like a river, and calms toward the delta. */
const centre = (u: number): number => crossMid + meander * Math.sin(u * Math.PI * 2.3 + 0.7) * (1 - 0.75 * u);
const along = (u: number): number => t0 + u * (t1 - t0);

/** Screen point for time `u` and a position `c` across the river, in terawatts from its middle. */
function point(u: number, c: number, out: { x: number; y: number }): void {
  const a = along(u);
  const b = centre(u) + (vertical ? c : -c) * crossScale;
  if (vertical) {
    out.x = b;
    out.y = a;
  } else {
    out.x = a;
    out.y = b;
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Background layer: night sky, the faint body of the river, the years and the marked moments.

let staticDirty = true;
const stars: { x: number; y: number; r: number; a: number }[] = [];
{
  let seed = 7;
  const rand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 260; i++) stars.push({ x: rand(), y: rand(), r: rand() * 1.1 + 0.2, a: rand() * 0.5 + 0.1 });
}

function drawStatic(reveal: number): void {
  const c = bgc!;
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  c.globalCompositeOperation = 'source-over';
  const g = c.createRadialGradient(W * 0.7, H * 0.55, 0, W * 0.7, H * 0.55, Math.max(W, H) * 0.8);
  g.addColorStop(0, '#0d1024');
  g.addColorStop(1, '#03040a');
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  for (const s of stars) {
    c.fillStyle = `rgba(200,210,255,${s.a * 0.6})`;
    c.beginPath();
    c.arc(s.x * W, s.y * H, s.r, 0, Math.PI * 2);
    c.fill();
  }

  const yMax = Math.floor(reveal * SPAN);
  const p = { x: 0, y: 0 };

  // Body of the river, one lane per source.
  c.globalCompositeOperation = 'lighter';
  for (let s = 0; s < NS; s++) {
    const src = SOURCES[s]!;
    const alpha = isolated < 0 ? 0.13 : isolated === s ? 0.34 : 0.035;
    c.fillStyle = hexA(src.color, alpha);
    c.beginPath();
    for (let y = 0; y <= yMax; y++) {
      const u = y / SPAN;
      point(u, CUM[y * NS + s]! - TOT[y]! / 2, p);
      if (y === 0) c.moveTo(p.x, p.y);
      else c.lineTo(p.x, p.y);
    }
    for (let y = yMax; y >= 0; y--) {
      const u = y / SPAN;
      point(u, CUM[y * NS + s]! + VAL[y * NS + s]! - TOT[y]! / 2, p);
      c.lineTo(p.x, p.y);
    }
    c.closePath();
    c.fill();
  }

  // Banks of the river.
  c.globalCompositeOperation = 'source-over';
  c.strokeStyle = 'rgba(220,228,255,0.22)';
  c.lineWidth = 1;
  for (const side of [-1, 1]) {
    c.beginPath();
    for (let y = 0; y <= yMax; y++) {
      point(y / SPAN, (side * TOT[y]!) / 2, p);
      if (y === 0) c.moveTo(p.x, p.y);
      else c.lineTo(p.x, p.y);
    }
    c.stroke();
  }

  // Years along the river.
  c.font = `500 11px 'Inter Tight', system-ui, sans-serif`;
  c.fillStyle = 'rgba(160,168,210,0.75)';
  c.strokeStyle = 'rgba(160,168,210,0.12)';
  const ticks = [1800, 1850, 1900, 1950, 2000, 2025];
  for (const year of ticks) {
    const u = (year - FIRST_YEAR) / SPAN;
    const a = along(u);
    if (vertical) {
      const x = 12;
      c.textAlign = 'left';
      c.textBaseline = 'middle';
      c.fillText(String(year), x, a);
      c.beginPath();
      c.moveTo(x + 34, a);
      c.lineTo(W - 12, a);
      c.setLineDash([2, 6]);
      c.stroke();
      c.setLineDash([]);
    } else {
      const y = H - legend.getBoundingClientRect().height - 58;
      c.textAlign = 'center';
      c.textBaseline = 'top';
      c.fillText(String(year), a, y + 6);
      c.beginPath();
      c.moveTo(a, crossMid - MAX_TOTAL * crossScale * 0.62);
      c.lineTo(a, y);
      c.setLineDash([2, 6]);
      c.stroke();
      c.setLineDash([]);
    }
  }

  // Scale: how wide 5 terawatts is.
  {
    const len = 5 * crossScale;
    c.strokeStyle = 'rgba(220,228,255,0.55)';
    c.fillStyle = 'rgba(220,228,255,0.7)';
    c.lineWidth = 1;
    c.beginPath();
    if (vertical) {
      const y = t0 - 18;
      const x = W - 16 - len;
      c.moveTo(x, y - 4);
      c.lineTo(x, y);
      c.lineTo(x + len, y);
      c.lineTo(x + len, y - 4);
      c.stroke();
      c.textAlign = 'right';
      c.textBaseline = 'bottom';
      c.fillText('5 TW', x - 6, y + 4);
    } else {
      const x = t0 - 22;
      const y = crossMid + len / 2;
      c.moveTo(x + 4, y);
      c.lineTo(x, y);
      c.lineTo(x, y - len);
      c.lineTo(x + 4, y - len);
      c.stroke();
      c.save();
      c.translate(x - 6, y - len / 2);
      c.rotate(-Math.PI / 2);
      c.textAlign = 'center';
      c.textBaseline = 'bottom';
      c.fillText('5 TW', 0, 0);
      c.restore();
    }
  }

  // Marked moments, as small beacons on the bank.
  for (const m of MOMENTS) {
    if (m.year === LAST_YEAR) continue;
    const y = m.year - FIRST_YEAR;
    if (y > yMax) continue;
    const u = y / SPAN;
    point(u, TOT[y]! / 2, p);
    const q = { x: 0, y: 0 };
    point(u, TOT[y]! / 2 + 22 / crossScale, q);
    c.strokeStyle = 'rgba(255,210,63,0.5)';
    c.beginPath();
    c.moveTo(p.x, p.y);
    c.lineTo(q.x, q.y);
    c.stroke();
    c.fillStyle = '#ffd23f';
    c.shadowColor = '#ffd23f';
    c.shadowBlur = 10;
    c.beginPath();
    c.arc(q.x, q.y, 2.6, 0, Math.PI * 2);
    c.fill();
    c.shadowBlur = 0;
    c.fillStyle = 'rgba(255,210,63,0.85)';
    c.font = `500 10.5px 'Inter Tight', system-ui, sans-serif`;
    if (vertical) {
      const label = String(m.year);
      const right = q.x + 7 + c.measureText(label).width < W - 6;
      c.textAlign = right ? 'left' : 'right';
      c.textBaseline = right ? 'middle' : 'bottom';
      c.fillText(label, right ? q.x + 7 : q.x - 4, right ? q.y : q.y - 5);
    } else {
      c.textAlign = 'center';
      c.textBaseline = 'bottom';
      c.fillText(String(m.year), q.x, q.y - 6);
    }
  }

  // The glowing front of the river while it is being drawn.
  if (reveal < 1) {
    const y = yMax;
    point(y / SPAN, 0, p);
    const r = Math.max(30, TOT[y]! * crossScale * 0.9);
    const gl = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    gl.addColorStop(0, 'rgba(255,240,210,0.35)');
    gl.addColorStop(1, 'rgba(255,240,210,0)');
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = gl;
    c.fillRect(p.x - r, p.y - r, r * 2, r * 2);
    c.globalCompositeOperation = 'source-over';
  }
}

const hexA = (hex: string, a: number): string => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

// ---------------------------------------------------------------------------------------------------------------
// Particles: short-lived grains of light that drift down the river in their source's lane.

let N = 0;
let pu = new Float32Array(0); // time along the river
let pv = new Float32Array(0); // position across its lane, 0 to 1
let ps = new Uint8Array(0); // source
let pl = new Float32Array(0); // age, seconds
let pm = new Float32Array(0); // lifetime, seconds
let pk = new Float32Array(0); // speed, u per second
let px = new Float32Array(0); // last screen position
let py = new Float32Array(0);
let pw = new Float32Array(0); // brightness
let prevLive = 0; // particles active last frame

function resetParticles(): void {
  const area = W * H;
  N = Math.round(Math.min(9000, Math.max(2200, area / 170)));
  pu = new Float32Array(N);
  pv = new Float32Array(N);
  ps = new Uint8Array(N);
  pl = new Float32Array(N);
  pm = new Float32Array(N);
  pk = new Float32Array(N);
  px = new Float32Array(N);
  py = new Float32Array(N);
  pw = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    spawn(i);
    pl[i] = Math.random() * pm[i]!;
  }
  prevLive = reveal >= 1 ? N : 0;
  fxc!.setTransform(1, 0, 0, 1, 0, 0);
  fxc!.clearRect(0, 0, fx.width, fx.height);
}

const tmp = { x: 0, y: 0 };

function spawn(i: number): void {
  let u = 0;
  let y = 0;
  for (let k = 0; k < 24; k++) {
    u = Math.random() * reveal;
    y = Math.round(u * SPAN);
    if (Math.random() < BIRTH[y]!) break;
  }
  const r = Math.random();
  let s = 0;
  while (s < NS - 1 && PICK[y * NS + s]! < r) s++;
  pu[i] = u;
  pv[i] = 0.04 + Math.random() * 0.92;
  ps[i] = s;
  pl[i] = 0;
  pm[i] = 1.4 + Math.random() * 2.6;
  pk[i] = (0.022 + Math.random() * 0.03) * (vertical ? 1.25 : 1);
  pw[i] = 0.55 + Math.random() * 0.45;
  place(i);
  px[i] = tmp.x;
  py[i] = tmp.y;
}

/** Screen position of particle i, in tmp. */
function place(i: number): void {
  const u = pu[i]!;
  const f = u * SPAN;
  const y0 = Math.min(NY - 2, Math.floor(f));
  const t = f - y0;
  const s = ps[i]!;
  const a = y0 * NS + s;
  const b = a + NS;
  const cum = CUM[a]! + (CUM[b]! - CUM[a]!) * t;
  const val = VAL[a]! + (VAL[b]! - VAL[a]!) * t;
  const tot = TOT[y0]! + (TOT[y0 + 1]! - TOT[y0]!) * t;
  point(u, cum + pv[i]! * val - tot / 2, tmp);
}

// Paths for one frame, one per source and brightness step, so the canvas strokes 40 paths, not 9000 lines.
const LEVELS = 4;

function drawParticles(dt: number): void {
  const c = fxc!;
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  c.globalCompositeOperation = 'destination-out';
  c.fillStyle = `rgba(0,0,0,${Math.min(1, dt * 9)})`;
  c.fillRect(0, 0, W, H);
  c.globalCompositeOperation = 'lighter';
  c.lineCap = 'round';

  const paths: Path2D[] = [];
  for (let k = 0; k < NS * LEVELS; k++) paths.push(new Path2D());

  const live = Math.ceil(N * BIRTH_CUM[Math.min(NY - 1, Math.round(reveal * SPAN))]!);
  // Particles that just joined the growing river start fresh somewhere along it.
  for (let i = prevLive; i < live; i++) {
    spawn(i);
    pl[i] = Math.random() * pm[i]! * 0.5;
  }
  prevLive = live;
  for (let i = 0; i < live; i++) {
    pl[i] = pl[i]! + dt;
    pu[i] = pu[i]! + pk[i]! * dt;
    if (pl[i]! >= pm[i]! || pu[i]! > reveal || pu[i]! >= 1) {
      spawn(i);
      continue;
    }
    place(i);
    const life = pl[i]! / pm[i]!;
    const bright = Math.sin(life * Math.PI) * pw[i]!;
    const level = Math.min(LEVELS - 1, Math.floor(bright * LEVELS));
    const path = paths[ps[i]! * LEVELS + level]!;
    path.moveTo(px[i]!, py[i]!);
    path.lineTo(tmp.x, tmp.y);
    px[i] = tmp.x;
    py[i] = tmp.y;
  }

  const width = Math.max(1.1, Math.min(2.2, Math.min(W, H) / 420));
  for (let s = 0; s < NS; s++) {
    const dim = isolated >= 0 && isolated !== s ? 0.12 : 1;
    const col = SOURCES[s]!.color;
    for (let l = 0; l < LEVELS; l++) {
      c.strokeStyle = hexA(col, ((l + 1) / LEVELS) * 0.78 * dim);
      c.lineWidth = width * (0.8 + l * 0.25);
      c.stroke(paths[s * LEVELS + l]!);
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Readout: the year under the cursor and what the world burned in it.

let cursorU = 1;
let shownYear = -1;

const fmtTW = (v: number): string => (v >= 10 ? v.toFixed(1) : v >= 1 ? v.toFixed(2) : v.toFixed(2));
const fmtPct = (v: number): string => (v >= 10 ? `${v.toFixed(0)}%` : v >= 0.1 ? `${v.toFixed(1)}%` : '<0.1%');

function showReadout(u: number): void {
  const y = Math.round(u * SPAN);
  const year = FIRST_YEAR + y;
  const tot = TOT[y]!;
  if (year !== shownYear) {
    shownYear = year;
    rYear.textContent = String(year);
    rTw.innerHTML = `<strong>${fmtTW(tot)} TW</strong> of power`;
    const bulbs = tot * 10; // billions of 100-watt bulbs
    rBulbs.textContent = `≈ ${bulbs >= 10 ? Math.round(bulbs) : bulbs.toFixed(1)} billion 100-watt bulbs, never off`;
    const m = MOMENTS.find((mo) => Math.abs(mo.year - year) <= (mo.year === LAST_YEAR ? 0 : 2));
    rMoment.textContent = m ? `${m.year} · ${m.text}` : '';
  }
  const order = SOURCES.map((_, s) => s).sort((a, b) => VAL[y * NS + b]! - VAL[y * NS + a]!);
  rList.replaceChildren();
  let shown = 0;
  for (const s of order) {
    const v = VAL[y * NS + s]!;
    if (v / tot < 0.0005) continue;
    const row = rows[s]!;
    row.tw.textContent = fmtTW(v);
    row.pct.textContent = fmtPct((v / tot) * 100);
    row.li.classList.toggle('off', isolated >= 0 && isolated !== s);
    row.li.classList.toggle('x4', shown >= 4 && s !== isolated);
    row.li.classList.toggle('x5', shown >= 5 && s !== isolated);
    rList.append(row.li);
    shown++;
  }
  placeReadout(u);
}

function placeReadout(u: number): void {
  const y = Math.round(u * SPAN);
  const half = (TOT[y]! / 2) * crossScale;
  const a = along(u);
  const ctr = centre(u);
  if (vertical) {
    cursorEl.style.left = `${ctr - half - 26}px`;
    cursorEl.style.width = `${half * 2 + 52}px`;
    cursorEl.style.top = `${a}px`;
    cursorEl.style.height = '1px';
  } else {
    const top = ctr - half - 40;
    cursorEl.style.left = `${a}px`;
    cursorEl.style.top = `${top}px`;
    cursorEl.style.height = `${half * 2 + 80}px`;
    cursorEl.style.width = '1px';
  }
}

// ---------------------------------------------------------------------------------------------------------------
// The opening: the river runs from 1800 to 2025 in about ten seconds, and the readout rides its front.

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let reveal = reduced ? 1 : 0;
let intro = !reduced;
const INTRO_SECONDS = 11;
let introClock = 0;
let nextMoment = 0;
let captionTimer = 0;

/** Time of the river at intro progress p: slow through the quiet 1800s, faster once the fuels arrive. */
const easeReveal = (p: number): number => {
  const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
  return Math.min(1, e);
};

function flash(text: string, year: number): void {
  caption.innerHTML = `<b>${year}</b>${text}`;
  caption.classList.add('on');
  window.clearTimeout(captionTimer);
  captionTimer = window.setTimeout(() => caption.classList.remove('on'), 2600);
}

function endIntro(): void {
  intro = false;
  reveal = 1;
  staticDirty = true;
}

function startIntro(): void {
  if (reduced) return;
  intro = true;
  introClock = 0;
  reveal = 0;
  nextMoment = 0;
  cursorU = 0;
  shownYear = -1;
  staticDirty = true;
  resetParticles();
}

$<HTMLButtonElement>('#replay').addEventListener('click', startIntro);

// ---------------------------------------------------------------------------------------------------------------
// Pointer: hover or drag along the river to read any year.

function toU(e: PointerEvent): number {
  const a = vertical ? e.clientY : e.clientX;
  return Math.min(1, Math.max(0, (a - t0) / (t1 - t0)));
}

stage.addEventListener('pointerdown', (e) => {
  if (intro) endIntro();
  stage.setPointerCapture(e.pointerId);
  cursorU = toU(e);
  showReadout(cursorU);
});
stage.addEventListener('pointermove', (e) => {
  if (intro) return;
  if (e.pointerType !== 'mouse' && !stage.hasPointerCapture(e.pointerId)) return;
  cursorU = toU(e);
  showReadout(cursorU);
});
window.addEventListener('keydown', (e) => {
  if (intro) return;
  const step = e.shiftKey ? 10 : 1;
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') cursorU = Math.min(1, cursorU + step / SPAN);
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') cursorU = Math.max(0, cursorU - step / SPAN);
  else return;
  e.preventDefault();
  showReadout(cursorU);
});

// ---------------------------------------------------------------------------------------------------------------
// Loop.

let last = performance.now();

function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  if (intro) {
    introClock += dt;
    const p = introClock / INTRO_SECONDS;
    reveal = Math.max(0.002, easeReveal(p));
    cursorU = reveal;
    const year = FIRST_YEAR + Math.round(reveal * SPAN);
    while (nextMoment < MOMENTS.length && MOMENTS[nextMoment]!.year <= year) {
      const m = MOMENTS[nextMoment]!;
      flash(m.text, m.year);
      nextMoment++;
    }
    staticDirty = true;
    if (p >= 1) endIntro();
    showReadout(cursorU);
  }

  if (staticDirty) {
    drawStatic(reveal);
    staticDirty = false;
  }
  drawParticles(dt);
  requestAnimationFrame(frame);
}

let resizeTimer = 0;
window.addEventListener('resize', () => {
  window.clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(() => {
    layout();
    showReadout(cursorU);
  }, 120);
});

const start = (): void => {
  showReadout(cursorU);
  layout();
  showReadout(cursorU);
  requestAnimationFrame((t) => {
    last = t;
    frame(t);
  });
};

// Wait for the web fonts, so the first layout measures the real title. Give up waiting after a second.
Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1000))]).then(start, start);

// For screenshots and tests: ?year=1950 skips the opening and shows that year; ?iso=solar isolates a source.
{
  const q = new URLSearchParams(location.search);
  const y = Number(q.get('year'));
  if (y >= FIRST_YEAR && y <= LAST_YEAR) {
    intro = false;
    reveal = 1;
    cursorU = (y - FIRST_YEAR) / SPAN;
  }
  const iso = SOURCES.findIndex((s) => s.key === q.get('iso'));
  if (iso >= 0) chips[iso]?.click();
}

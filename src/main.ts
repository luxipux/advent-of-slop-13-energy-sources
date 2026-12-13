import './style.css';
import { FIRST_YEAR, LAST_YEAR, MAX_TOTAL, MOMENTS, SOURCES, TOTALS, YEARS } from './data';

// The Energy Race: every source of the world's energy as a jet of light, sorted by size, from 1800 to 2025.

const NS = SOURCES.length;
const SPAN = LAST_YEAR - FIRST_YEAR;

/** Power of source s at a fractional year, in terawatts. */
const valueAt = (s: number, t: number): number => {
  const f = Math.min(SPAN, Math.max(0, t - FIRST_YEAR));
  const i = Math.min(SPAN - 1, Math.floor(f));
  const k = f - i;
  const a = YEARS[i]?.[s] ?? 0;
  const b = YEARS[i + 1]?.[s] ?? 0;
  return a + (b - a) * k;
};
const totalAt = (t: number): number => {
  const f = Math.min(SPAN, Math.max(0, t - FIRST_YEAR));
  const i = Math.min(SPAN - 1, Math.floor(f));
  const k = f - i;
  return (TOTALS[i] ?? 0) * (1 - k) + (TOTALS[i + 1] ?? 0) * k;
};

// ---------------------------------------------------------------------------------------------------------------
// Events: overtakes and newcomers found in the data, and moments from history.

type RaceEvent = {
  year: number;
  kind: 'overtake' | 'enter' | 'moment' | 'finale';
  title: string;
  text: string;
  color: string;
  source: number; // the source that bursts, or -1
  slow: boolean; // slow the race down around it
};

const ordinal = (n: number): string => (n === 1 ? 'the biggest' : `number ${n}`);

const EVENTS: RaceEvent[] = (() => {
  const out: RaceEvent[] = [];
  let prev: number[] = [];
  const entering: number[] = [];
  for (let y = 0; y <= SPAN; y++) {
    const row = YEARS[y]!;
    const tot = TOTALS[y]!;
    const order = row
      .map((v, s) => [v, s] as const)
      .filter(([v]) => v > 0)
      .sort((a, b) => b[0] - a[0])
      .map(([, s]) => s);
    if (y > 0) {
      entering.length = 0;
      order.forEach((s, i) => {
        const pi = prev.indexOf(s);
        if (pi < 0) {
          entering.push(s);
          return;
        }
        if (pi <= i) return;
        const passed = prev.slice(i, pi).filter((o) => order.indexOf(o) > i);
        const o = passed[passed.length - 1];
        if (o === undefined) return;
        const share = row[s]! / tot;
        out.push({
          year: FIRST_YEAR + y,
          kind: 'overtake',
          title: `${SOURCES[s]!.name} overtakes ${SOURCES[o]!.name.toLowerCase()}`,
          text:
            i === 0
              ? `${SOURCES[s]!.name} is now the world's biggest source of energy`
              : `${SOURCES[s]!.name} is now ${ordinal(i + 1)}, with ${(share * 100).toFixed(share < 0.1 ? 1 : 0)}% of the world's energy`,
          color: SOURCES[s]!.color,
          source: s,
          slow: share > 0.004,
        });
      });
      if (entering.length > 0) {
        const names = entering.map((s) => SOURCES[s]!.name);
        out.push({
          year: FIRST_YEAR + y,
          kind: 'enter',
          title: `New in the race: ${names.join(', ').replace(/, ([^,]*)$/, ' and $1')}`,
          text: entering.map((s) => SOURCES[s]!.note).join(' · '),
          color: SOURCES[entering[0]!]!.color,
          source: entering[0]!,
          slow: false,
        });
      }
    }
    prev = order;
  }
  for (const m of MOMENTS) {
    out.push({ year: m.year, kind: 'moment', title: m.title, text: m.text, color: '#ffd23f', source: -1, slow: true });
  }
  const solar = SOURCES.findIndex((s) => s.key === 'solar');
  const first = TOTALS[0]!;
  const last = TOTALS[SPAN]!;
  out.push({
    year: LAST_YEAR,
    kind: 'finale',
    title: `${last.toFixed(1)} terawatts: ${Math.round(last / first)} times the world of 1800`,
    text: `Solar grew ${Math.round(valueAt(solar, LAST_YEAR) / valueAt(solar, LAST_YEAR - 10))}× in ten years. The race is not over.`,
    color: '#ffd23f',
    source: solar,
    slow: false,
  });
  // Two events in the same year: the overtake or moment first, and a newcomer after.
  out.sort((a, b) => a.year - b.year || (a.kind === 'enter' ? 1 : 0) - (b.kind === 'enter' ? 1 : 0));
  return out;
})();

// ---------------------------------------------------------------------------------------------------------------
// Page.

const app = document.querySelector<HTMLElement>('#app');
if (app === null) throw new Error('Missing #app in index.html');

app.innerHTML = `
  <canvas id="bg"></canvas>
  <canvas id="fx"></canvas>
  <canvas id="ui"></canvas>
  <header>
    <div class="kicker">World energy, ${FIRST_YEAR} → ${LAST_YEAR}</div>
    <h1>The Energy <em>Race</em></h1>
    <p class="sub">Every jet of light is one source of the world's power, as tall as the terawatts it gave that year.</p>
  </header>
  <div id="clock">
    <div class="year">${FIRST_YEAR}</div>
    <div class="total"></div>
    <div class="bulbs"></div>
  </div>
  <div id="caption"><div class="title"></div><div class="text"></div></div>
  <div id="timeline">
    <button id="play" type="button" aria-label="Pause">❚❚</button>
    <button id="scale" type="button" title="Switch between a linear and a logarithmic scale">Linear</button>
    <div id="strip"><canvas></canvas><div class="head"></div></div>
  </div>
  <a class="data" href="https://ourworldindata.org/energy-production-consumption" target="_blank" rel="noopener">Data: Our World in Data</a>
`;

const $ = <T extends HTMLElement>(sel: string): T => {
  const el = app.querySelector<T>(sel);
  if (el === null) throw new Error(`Missing ${sel}`);
  return el;
};

const bg = $<HTMLCanvasElement>('#bg');
const fx = $<HTMLCanvasElement>('#fx');
const ui = $<HTMLCanvasElement>('#ui');
const header = $<HTMLElement>('header');
const clock = $<HTMLDivElement>('#clock');
const cYear = $<HTMLDivElement>('#clock .year');
const cTotal = $<HTMLDivElement>('#clock .total');
const cBulbs = $<HTMLDivElement>('#clock .bulbs');
const caption = $<HTMLDivElement>('#caption');
const capTitle = $<HTMLDivElement>('#caption .title');
const capText = $<HTMLDivElement>('#caption .text');
const playBtn = $<HTMLButtonElement>('#play');
const scaleBtn = $<HTMLButtonElement>('#scale');
const strip = $<HTMLDivElement>('#strip');
const stripCanvas = $<HTMLCanvasElement>('#strip canvas');
const stripHead = $<HTMLDivElement>('#strip .head');

const ctx = (c: HTMLCanvasElement): CanvasRenderingContext2D => {
  const x = c.getContext('2d');
  if (x === null) throw new Error('No 2D canvas');
  return x;
};
const bgc = ctx(bg);
const fxc = ctx(fx);
const uic = ctx(ui);
const stc = ctx(stripCanvas);

const hexA = (hex: string, a: number): string => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

// ---------------------------------------------------------------------------------------------------------------
// Layout. In landscape the jets rise from the floor; on a tall screen they run across, one row each.

let W = 0;
let H = 0;
let DPR = 1;
let tall = false;
let areaA = 0; // start of the area the columns or rows share (x in landscape, y on a tall screen)
let areaB = 0;
let base = 0; // where the jets start (y of the floor in landscape, x of the left edge on a tall screen)
let maxLen = 0; // longest jet, pixels
let slotMax = 0; // largest slot per source, pixels

function layout(): void {
  W = window.innerWidth;
  H = window.innerHeight;
  DPR = Math.min(2, window.devicePixelRatio || 1);
  tall = H > W * 1.1;
  document.body.classList.toggle('tall', tall);
  for (const c of [bg, fx, ui]) {
    c.width = Math.round(W * DPR);
    c.height = Math.round(H * DPR);
  }
  const sr = strip.getBoundingClientRect();
  stripCanvas.width = Math.round(sr.width * DPR);
  stripCanvas.height = Math.round(sr.height * DPR);
  const tl = $<HTMLDivElement>('#timeline').getBoundingClientRect();
  const hb = header.getBoundingClientRect();
  if (tall) {
    const cb = clock.getBoundingClientRect();
    areaA = Math.max(hb.bottom, cb.bottom) + 34;
    areaB = tl.top - 16;
    base = 16;
    maxLen = W - 16 - 96;
    slotMax = 66;
  } else {
    areaA = Math.max(40, W * 0.07);
    areaB = W - Math.max(40, W * 0.07);
    base = tl.top - 56;
    // The biggest jet stands at the left, under the title: its label must clear the title.
    maxLen = base - Math.max(hb.bottom + 72, H * 0.3);
    slotMax = 150;
  }
  drawBackground();
  drawStrip();
  resetParticles();
}

function drawBackground(): void {
  const c = bgc;
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  const g = c.createRadialGradient(W * 0.5, H * 0.85, 0, W * 0.5, H * 0.85, Math.max(W, H) * 0.9);
  g.addColorStop(0, '#11142b');
  g.addColorStop(1, '#03040a');
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  let seed = 11;
  const rand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 240; i++) {
    c.fillStyle = `rgba(200,210,255,${(rand() * 0.5 + 0.08) * 0.6})`;
    c.beginPath();
    c.arc(rand() * W, rand() * H, rand() * 1.1 + 0.2, 0, Math.PI * 2);
    c.fill();
  }
}

/** The whole river of 225 years, small, as the timeline. */
function drawStrip(): void {
  const c = stc;
  const w = stripCanvas.width / DPR;
  const h = stripCanvas.height / DPR;
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  c.clearRect(0, 0, w, h);
  const mid = h / 2;
  const scale = (h * 0.9) / MAX_TOTAL;
  c.globalCompositeOperation = 'lighter';
  for (let s = 0; s < NS; s++) {
    c.fillStyle = hexA(SOURCES[s]!.color, 0.55);
    c.beginPath();
    for (let y = 0; y <= SPAN; y++) {
      let under = 0;
      for (let k = 0; k < s; k++) under += YEARS[y]![k]!;
      const x = (y / SPAN) * w;
      const py = mid + (TOTALS[y]! / 2 - under) * scale;
      if (y === 0) c.moveTo(x, py);
      else c.lineTo(x, py);
    }
    for (let y = SPAN; y >= 0; y--) {
      let under = 0;
      for (let k = 0; k <= s; k++) under += YEARS[y]![k]!;
      c.lineTo((y / SPAN) * w, mid + (TOTALS[y]! / 2 - under) * scale);
    }
    c.closePath();
    c.fill();
  }
  c.globalCompositeOperation = 'source-over';
  c.font = `500 10px 'Inter Tight', system-ui, sans-serif`;
  c.fillStyle = 'rgba(170,178,220,0.7)';
  c.textBaseline = 'top';
  for (const y of [1800, 1850, 1900, 1950, 2000]) {
    const x = ((y - FIRST_YEAR) / SPAN) * w;
    c.textAlign = y === 1800 ? 'left' : 'center';
    c.fillText(String(y), x + (y === 1800 ? 2 : 0), 2);
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Race state.

let t = FIRST_YEAR; // current year, fractional
let playing = true;
let axisMax = 1; // terawatts at the top of the jets, eased so the zoom-out is smooth
let logScale = false;
let logMix = 0; // 0 linear, 1 logarithmic, eased between
const DECADES = 4; // a logarithmic scale shows four powers of ten below the top

/** Length of a jet of v terawatts, as a share of the longest. */
const share = (v: number): number => {
  const lin = v / axisMax;
  if (logMix <= 0) return lin;
  const lg = v > 0 ? Math.max(0, 1 + Math.log10(v / axisMax) / DECADES) : 0;
  return lin + (lg - lin) * logMix;
};
const pos = new Float32Array(NS).fill(-1); // shown slot of each source, eased toward its rank
const alive = new Float32Array(NS); // 0 to 1, fades a source in when it joins
const val = new Float32Array(NS);
let active = 1; // sources in the race now, eased, for the slot size
let rankOf = new Int8Array(NS);

function updateRace(dt: number, snap: boolean): void {
  let n = 0;
  let top = 0;
  for (let s = 0; s < NS; s++) {
    val[s] = valueAt(s, t);
    top = Math.max(top, val[s]!);
  }
  const order = SOURCES.map((_, s) => s).sort((a, b) => val[b]! - val[a]!);
  rankOf = new Int8Array(NS);
  order.forEach((s, i) => {
    rankOf[s] = i;
    if (val[s]! > 0) n++;
  });
  const k = snap ? 1 : 1 - Math.exp(-dt * 7);
  for (let s = 0; s < NS; s++) {
    const on = val[s]! > 0 ? 1 : 0;
    if (pos[s]! < 0 || snap) pos[s] = rankOf[s]!;
    else pos[s] = pos[s]! + (rankOf[s]! - pos[s]!) * k;
    alive[s] = snap ? on : alive[s]! + (on - alive[s]!) * (1 - Math.exp(-dt * 4));
  }
  active = snap ? n : active + (n - active) * (1 - Math.exp(-dt * 3));
  const lt = logScale ? 1 : 0;
  logMix = snap ? lt : logMix + (lt - logMix) * (1 - Math.exp(-dt * 4));
  if (Math.abs(logMix - lt) < 0.001) logMix = lt;
  const target = top * 1.08;
  axisMax = snap ? target : axisMax + (target - axisMax) * (1 - Math.exp(-dt * 3));
}

type Geo = { a: number; len: number; thick: number; slot: number };
const geo: Geo[] = SOURCES.map(() => ({ a: 0, len: 0, thick: 0, slot: 0 }));

/** Where each jet is now: its centre across the slots, its length and thickness. */
function updateGeometry(): void {
  const slot = Math.min(slotMax, (areaB - areaA) / Math.max(1, active));
  const group = slot * Math.max(1, active);
  const start = tall ? areaA : (areaA + areaB) / 2 - group / 2;
  for (let s = 0; s < NS; s++) {
    const g = geo[s]!;
    g.slot = slot;
    g.a = start + (pos[s]! + 0.5) * slot;
    g.len = share(val[s]!) * maxLen;
    g.thick = tall ? Math.min(26, slot * 0.42) : Math.min(64, slot * 0.46);
  }
}

/** Screen point at distance d along jet s and offset o (-0.5 to 0.5) across it. */
function jetPoint(s: number, d: number, o: number, out: { x: number; y: number }): void {
  const g = geo[s]!;
  if (tall) {
    out.x = base + d;
    out.y = g.a + o * g.thick;
  } else {
    out.x = g.a + o * g.thick;
    out.y = base - d;
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Jet particles: grains of light that run from the floor to the tip of their source's jet.

let N = 0;
let ps = new Uint8Array(0);
let pd = new Float32Array(0); // distance along the jet, as a share of its length
let po = new Float32Array(0); // offset across it
let pv = new Float32Array(0); // speed, pixels per second
let pph = new Float32Array(0); // phase of the flicker, and the grain's dither between brightness steps
let px = new Float32Array(0);
let py = new Float32Array(0);
const tmp = { x: 0, y: 0 };

function resetParticles(): void {
  N = Math.round(Math.min(5000, Math.max(1600, (W * H) / 260)));
  ps = new Uint8Array(N);
  pd = new Float32Array(N);
  po = new Float32Array(N);
  pv = new Float32Array(N);
  pph = new Float32Array(N);
  px = new Float32Array(N);
  py = new Float32Array(N);
  updateRace(0, true);
  updateGeometry();
  for (let i = 0; i < N; i++) {
    spawn(i);
    pd[i] = Math.random();
    jetPoint(ps[i]!, pd[i]! * geo[ps[i]!]!.len, po[i]!, tmp);
    px[i] = tmp.x;
    py[i] = tmp.y;
  }
  fxc.setTransform(1, 0, 0, 1, 0, 0);
  fxc.clearRect(0, 0, fx.width, fx.height);
}

const weight = new Float32Array(NS);

function spawn(i: number): void {
  let sum = 0;
  for (let s = 0; s < NS; s++) {
    const g = geo[s]!;
    weight[s] = val[s]! > 0 ? (g.len + 6) * (g.thick + 4) : 0;
    sum += weight[s]!;
  }
  let r = Math.random() * sum;
  let s = 0;
  while (s < NS - 1 && r > weight[s]!) {
    r -= weight[s]!;
    s++;
  }
  ps[i] = s;
  pd[i] = 0;
  // More grains near the middle of the jet than at its edges.
  po[i] = (Math.random() + Math.random() + Math.random()) / 3 - 0.5;
  pv[i] = 90 + Math.random() * 170;
  pph[i] = Math.random() * Math.PI * 2;
  jetPoint(s, 0, po[i]!, tmp);
  px[i] = tmp.x;
  py[i] = tmp.y;
}

const LEVELS = 8;
let clockTime = 0;

function drawJets(dt: number): void {
  const c = fxc;
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  c.globalCompositeOperation = 'destination-out';
  c.fillStyle = `rgba(0,0,0,${Math.min(1, dt * 10)})`;
  c.fillRect(0, 0, W, H);
  c.globalCompositeOperation = 'lighter';
  c.lineCap = 'round';

  const paths: Path2D[] = [];
  for (let k = 0; k < NS * LEVELS; k++) paths.push(new Path2D());

  for (let i = 0; i < N; i++) {
    const s = ps[i]!;
    const g = geo[s]!;
    const len = Math.max(2, g.len);
    pd[i] = pd[i]! + (pv[i]! * dt) / len;
    if (pd[i]! >= 1 || val[s]! <= 0) {
      spawn(i);
      continue;
    }
    const d = pd[i]!;
    // Flames: grains sway and the jet narrows toward its tip.
    const sway = Math.sin(clockTime * 5 + pph[i]! + d * 6) * 0.08 * d;
    jetPoint(s, d * len, po[i]! * (1 - 0.45 * d * d) + sway, tmp);
    const fadeIn = Math.min(1, d * 8);
    const bright = fadeIn * fadeIn * (3 - 2 * fadeIn) * (1 - d * 0.5) * alive[s]!;
    // Each grain rounds its brightness at its own point, so the steps leave no seams across the jet.
    const level = Math.min(LEVELS - 1, Math.floor(bright * (LEVELS - 1) + ((pph[i]! * 7.3) % 1)));
    const path = paths[s * LEVELS + level]!;
    path.moveTo(px[i]!, py[i]!);
    path.lineTo(tmp.x, tmp.y);
    px[i] = tmp.x;
    py[i] = tmp.y;
  }

  const width = Math.max(1.2, Math.min(2.4, Math.min(W, H) / 380));
  for (let s = 0; s < NS; s++) {
    const col = SOURCES[s]!.color;
    for (let l = 0; l < LEVELS; l++) {
      c.strokeStyle = hexA(col, ((l + 0.5) / LEVELS) * 0.85);
      c.lineWidth = width * 1.2;
      c.stroke(paths[s * LEVELS + l]!);
    }
  }

  // Sparks from overtakes and newcomers.
  for (let i = sparks.length - 1; i >= 0; i--) {
    const p = sparks[i]!;
    p.life -= dt;
    if (p.life <= 0) {
      sparks.splice(i, 1);
      continue;
    }
    const ox = p.x;
    const oy = p.y;
    p.vx *= Math.exp(-dt * 2.2);
    p.vy *= Math.exp(-dt * 2.2);
    p.vy += (tall ? 0 : 40) * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    c.strokeStyle = hexA(p.color, Math.min(1, p.life / p.max) * 0.95);
    c.lineWidth = width * 1.4;
    c.beginPath();
    c.moveTo(ox, oy);
    c.lineTo(p.x, p.y);
    c.stroke();
  }
}

type Spark = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string };
const sparks: Spark[] = [];
type Ring = { x: number; y: number; r: number; life: number; color: string };
const rings: Ring[] = [];

function burst(s: number, big: boolean): void {
  const g = geo[s]!;
  jetPoint(s, g.len, 0, tmp);
  const color = SOURCES[s]!.color;
  const count = big ? 160 : 60;
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = (big ? 160 : 90) + Math.random() * (big ? 360 : 160);
    const life = 0.6 + Math.random() * 1.1;
    sparks.push({ x: tmp.x, y: tmp.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, color });
  }
  rings.push({ x: tmp.x, y: tmp.y, r: 0, life: 1, color });
  if (big) rings.push({ x: tmp.x, y: tmp.y, r: 0, life: 1.3, color: '#ffffff' });
}

// ---------------------------------------------------------------------------------------------------------------
// Labels, gridlines, tips: redrawn on the top layer every frame.

const nice = (v: number): number => {
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const m = v / p;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
};
const fmtTW = (v: number): string =>
  v >= 10 ? v.toFixed(1) : v >= 0.01 ? v.toFixed(2) : v >= 0.001 ? v.toFixed(3) : '<0.001';
const fmtPct = (v: number): string => (v >= 10 ? `${v.toFixed(0)}%` : v >= 0.1 ? `${v.toFixed(1)}%` : '<0.1%');

function drawUI(dt: number): void {
  const c = uic;
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  c.clearRect(0, 0, W, H);
  const tot = totalAt(t);

  // Gridlines, which slide as the axis zooms out.
  const lines: number[] = [];
  if (logMix < 1) {
    const step = nice(axisMax / 4);
    for (let v = step; v < axisMax * 1.02; v += step) lines.push(v);
  }
  if (logMix > 0) {
    for (let e = Math.ceil(Math.log10(axisMax) - DECADES); e <= Math.log10(axisMax); e++) lines.push(Math.pow(10, e));
  }
  c.font = `500 10.5px 'Inter Tight', system-ui, sans-serif`;
  c.lineWidth = 1;
  for (const v of lines) {
    const d = share(v) * maxLen;
    if (d < 8) continue;
    const label = `${v >= 1 ? +v.toFixed(2) : +v.toPrecision(1)} TW`;
    c.strokeStyle = 'rgba(170,180,230,0.10)';
    c.fillStyle = 'rgba(170,180,230,0.55)';
    c.beginPath();
    if (tall) {
      c.moveTo(base + d, areaA - 18);
      c.lineTo(base + d, areaB);
      c.textAlign = 'center';
      c.textBaseline = 'bottom';
      c.fillText(label, base + d, areaA - 20);
    } else {
      c.moveTo(areaA - 10, base - d);
      c.lineTo(areaB + 10, base - d);
      c.textAlign = 'left';
      c.textBaseline = 'bottom';
      c.fillText(label, areaA - 10, base - d - 3);
    }
    c.stroke();
  }
  // The floor.
  c.strokeStyle = 'rgba(200,210,255,0.25)';
  c.beginPath();
  if (tall) {
    c.moveTo(base, areaA - 10);
    c.lineTo(base, areaB);
  } else {
    c.moveTo(areaA - 10, base);
    c.lineTo(areaB + 10, base);
  }
  c.stroke();

  // Shock rings.
  c.globalCompositeOperation = 'lighter';
  for (let i = rings.length - 1; i >= 0; i--) {
    const r = rings[i]!;
    r.life -= dt * 0.9;
    r.r += dt * 260;
    if (r.life <= 0) {
      rings.splice(i, 1);
      continue;
    }
    c.strokeStyle = hexA(r.color, r.life * 0.7);
    c.lineWidth = 2.5 * r.life + 0.5;
    c.beginPath();
    c.arc(r.x, r.y, r.r, 0, Math.PI * 2);
    c.stroke();
  }

  // Tips and labels.
  for (let s = 0; s < NS; s++) {
    const al = alive[s]!;
    if (al < 0.01) continue;
    const g = geo[s]!;
    const src = SOURCES[s]!;
    jetPoint(s, g.len, 0, tmp);
    const r = Math.max(10, g.thick * 0.9);
    const glow = c.createRadialGradient(tmp.x, tmp.y, 0, tmp.x, tmp.y, r);
    glow.addColorStop(0, hexA('#ffffff', 0.55 * al));
    glow.addColorStop(0.25, hexA(src.color, 0.45 * al));
    glow.addColorStop(1, hexA(src.color, 0));
    c.fillStyle = glow;
    c.fillRect(tmp.x - r, tmp.y - r, r * 2, r * 2);
  }
  c.globalCompositeOperation = 'source-over';
  for (let s = 0; s < NS; s++) {
    const al = alive[s]!;
    if (al < 0.01) continue;
    const g = geo[s]!;
    const src = SOURCES[s]!;
    const v = val[s]!;
    const pct = fmtPct((v / tot) * 100);
    c.globalAlpha = al;
    if (tall) {
      // Name above the row, value after the tip.
      c.textAlign = 'left';
      c.textBaseline = 'bottom';
      c.font = `600 12.5px 'Inter Tight', system-ui, sans-serif`;
      c.fillStyle = src.color;
      c.fillText(src.name, base, g.a - g.thick / 2 - 3);
      c.font = `600 12px 'Inter Tight', system-ui, sans-serif`;
      c.fillStyle = '#eef0ff';
      c.textBaseline = 'middle';
      const lx = base + g.len + 10;
      c.fillText(`${fmtTW(v)}`, lx, g.a - 6);
      c.font = `500 10.5px 'Inter Tight', system-ui, sans-serif`;
      c.fillStyle = 'rgba(190,196,230,0.75)';
      c.fillText(pct, lx, g.a + 8);
    } else {
      const fs = Math.max(11, Math.min(14, g.slot / 9));
      c.textAlign = 'center';
      c.textBaseline = 'top';
      c.font = `600 ${fs}px 'Inter Tight', system-ui, sans-serif`;
      c.fillStyle = src.color;
      wrapName(src.name, g.a, base + 12, g.slot - 6, fs + 2);
      jetPoint(s, g.len, 0, tmp);
      c.textBaseline = 'bottom';
      c.font = `600 ${fs + 2}px 'Inter Tight', system-ui, sans-serif`;
      c.fillStyle = '#eef0ff';
      c.fillText(`${fmtTW(v)} TW`, g.a, tmp.y - Math.max(12, g.thick * 0.5) - fs - 2);
      c.font = `500 ${fs - 1}px 'Inter Tight', system-ui, sans-serif`;
      c.fillStyle = 'rgba(190,196,230,0.75)';
      c.fillText(pct, g.a, tmp.y - Math.max(12, g.thick * 0.5));
    }
  }
  c.globalAlpha = 1;
}

/** Name under a column, on two lines if the slot is narrow. */
function wrapName(name: string, x: number, y: number, maxW: number, lh: number): void {
  const c = uic;
  if (c.measureText(name).width <= maxW) {
    c.fillText(name, x, y);
    return;
  }
  const words = name.split(' ');
  let line = '';
  let yy = y;
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (c.measureText(next).width > maxW && line) {
      c.fillText(line, x, yy);
      yy += lh;
      line = w;
    } else line = next;
  }
  c.fillText(line, x, yy);
}

// ---------------------------------------------------------------------------------------------------------------
// Clock, captions and timeline.

let shownYear = -1;
function updateClock(): void {
  const y = Math.floor(t + 1e-6);
  const tot = totalAt(t);
  if (y !== shownYear) {
    shownYear = y;
    cYear.textContent = String(y);
  }
  cTotal.innerHTML = `<strong>${fmtTW(tot)}</strong> TW`;
  const bulbs = tot * 10;
  cBulbs.textContent = `≈ ${bulbs >= 10 ? Math.round(bulbs) : bulbs.toFixed(1)} billion 100-W bulbs, never off`;
  stripHead.style.left = `${((t - FIRST_YEAR) / SPAN) * 100}%`;
}

let captionTimer = 0;
function showCaption(e: RaceEvent): void {
  capTitle.textContent = e.kind === 'finale' ? e.title : `${e.year} · ${e.title}`;
  capTitle.style.color = e.color;
  capText.textContent = e.text;
  caption.classList.remove('on');
  void caption.offsetWidth;
  caption.classList.add('on');
  window.clearTimeout(captionTimer);
  if (e.kind !== 'finale') captionTimer = window.setTimeout(() => caption.classList.remove('on'), e.slow ? 3400 : 2400);
}

let nextEvent = 0;
function seekEvents(): void {
  nextEvent = EVENTS.findIndex((e) => e.year > t);
  if (nextEvent < 0) nextEvent = EVENTS.length;
}

/** Years per second: brisk through the quiet 1800s, slower once the modern fuels arrive. */
function pace(year: number): number {
  const base = year < 1860 ? 13 : year < 1950 ? 6.5 : 2.4;
  // Slow motion near the big moments.
  let slow = 1;
  for (let i = Math.max(0, nextEvent - 1); i < Math.min(EVENTS.length, nextEvent + 1); i++) {
    const e = EVENTS[i]!;
    if (!e.slow) continue;
    const d = Math.abs(year - e.year);
    slow = Math.min(slow, 0.18 + 0.82 * Math.min(1, d / 1.4));
  }
  return base * slow;
}

scaleBtn.addEventListener('click', () => {
  logScale = !logScale;
  scaleBtn.textContent = logScale ? 'Log' : 'Linear';
  scaleBtn.classList.toggle('on', logScale);
});

function setPlaying(on: boolean): void {
  playing = on;
  playBtn.textContent = on ? '❚❚' : t >= LAST_YEAR ? '↺' : '▶';
  playBtn.setAttribute('aria-label', on ? 'Pause' : t >= LAST_YEAR ? 'Replay' : 'Play');
}

playBtn.addEventListener('click', () => {
  if (!playing && t >= LAST_YEAR) {
    t = FIRST_YEAR;
    seekEvents();
    caption.classList.remove('on');
    updateRace(0, true);
    resetParticles();
  }
  setPlaying(!playing);
});

function scrubTo(e: PointerEvent): void {
  const r = strip.getBoundingClientRect();
  t = FIRST_YEAR + Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * SPAN;
  seekEvents();
  caption.classList.remove('on');
}
strip.addEventListener('pointerdown', (e) => {
  strip.setPointerCapture(e.pointerId);
  setPlaying(false);
  scrubTo(e);
});
strip.addEventListener('pointermove', (e) => {
  if (strip.hasPointerCapture(e.pointerId)) scrubTo(e);
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'l' || e.key === 'L') {
    scaleBtn.click();
    return;
  }
  if (e.key === ' ') {
    e.preventDefault();
    playBtn.click();
    return;
  }
  const step = e.shiftKey ? 10 : 1;
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') t = Math.min(LAST_YEAR, Math.floor(t) + step);
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') t = Math.max(FIRST_YEAR, Math.ceil(t) - step);
  else return;
  e.preventDefault();
  setPlaying(false);
  seekEvents();
});

// ---------------------------------------------------------------------------------------------------------------
// Loop.

let last = performance.now();

function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  clockTime += dt;

  if (playing) {
    t = Math.min(LAST_YEAR, t + pace(t) * dt);
    while (nextEvent < EVENTS.length && EVENTS[nextEvent]!.year <= t + 1e-6) {
      const e = EVENTS[nextEvent]!;
      nextEvent++;
      updateRace(0, false);
      updateGeometry();
      if (e.source >= 0) burst(e.source, e.kind === 'overtake' && e.slow);
      if (e.kind === 'finale') window.setTimeout(() => showCaption(e), 2600);
      else if (e.kind !== 'overtake' || e.slow) showCaption(e);
    }
    if (t >= LAST_YEAR) setPlaying(false);
  }

  updateRace(dt, false);
  updateGeometry();
  drawJets(dt);
  drawUI(dt);
  updateClock();
  requestAnimationFrame(frame);
}

let resizeTimer = 0;
window.addEventListener('resize', () => {
  window.clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(layout, 120);
});

// For screenshots and tests: ?year=1964 opens paused on that year.
{
  const q = new URLSearchParams(location.search);
  if (q.get('scale') === 'log') scaleBtn.click();
  const y = Number(q.get('year'));
  if (y >= FIRST_YEAR && y <= LAST_YEAR) {
    t = y;
    playing = false;
  }
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches && !(y >= FIRST_YEAR)) {
    t = LAST_YEAR;
    playing = false;
  }
}

const start = (): void => {
  seekEvents();
  setPlaying(playing);
  layout();
  requestAnimationFrame((now) => {
    last = now;
    frame(now);
  });
};

// Wait for the web fonts, so the first layout measures the real title. Give up waiting after a second.
Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1000))]).then(start, start);

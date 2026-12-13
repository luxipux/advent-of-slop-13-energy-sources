import './style.css';

// What charges you? Everyone's energy sources as streams of light: what charges you flows into a glowing core,
// what drains you flows out of it. The whole picture lives in the link, so it can be sent to someone.

// ---------------------------------------------------------------------------------------------------------------
// State, and how it fits in a link.

type Kind = 'charge' | 'drain';
type Item = { id: number; emoji: string; label: string; value: number; kind: Kind };
type State = { name: string; items: Item[] };

const MAX_ITEMS = 14;
let nextId = 1;
const item = (emoji: string, label: string, value: number, kind: Kind): Item => ({ id: nextId++, emoji, label, value, kind });

const EXAMPLE = (): State => ({
  name: '',
  items: [
    item('👨‍👩‍👧', 'Family', 9, 'charge'),
    item('🫂', 'Friends', 7, 'charge'),
    item('😴', 'Sleep', 8, 'charge'),
    item('🌲', 'Nature', 5, 'charge'),
    item('🎲', 'Game night', 6, 'charge'),
    item('🎵', 'Music', 4, 'charge'),
    item('☕', 'Coffee', 3, 'charge'),
    item('📅', 'Meetings', 6, 'drain'),
    item('📱', 'Doomscrolling', 5, 'drain'),
    item('🚗', 'Commute', 4, 'drain'),
    item('🧺', 'Chores', 3, 'drain'),
  ],
});

const IDEAS: { emoji: string; label: string; kind: Kind }[] = [
  { emoji: '💞', label: 'Partner', kind: 'charge' },
  { emoji: '🧒', label: 'Kids', kind: 'charge' },
  { emoji: '🐶', label: 'Pets', kind: 'charge' },
  { emoji: '🏃', label: 'Sport', kind: 'charge' },
  { emoji: '📚', label: 'Reading', kind: 'charge' },
  { emoji: '🎮', label: 'Gaming', kind: 'charge' },
  { emoji: '🍝', label: 'Good food', kind: 'charge' },
  { emoji: '🛠️', label: 'Building things', kind: 'charge' },
  { emoji: '🧘', label: 'Quiet time', kind: 'charge' },
  { emoji: '✈️', label: 'Travel', kind: 'charge' },
  { emoji: '👵', label: 'Grandparents', kind: 'charge' },
  { emoji: '🎄', label: 'Holidays', kind: 'charge' },
  { emoji: '⏰', label: 'Deadlines', kind: 'drain' },
  { emoji: '📧', label: 'Email', kind: 'drain' },
  { emoji: '🗣️', label: 'Small talk', kind: 'drain' },
  { emoji: '💸', label: 'Bills', kind: 'drain' },
  { emoji: '🌧️', label: 'Grey days', kind: 'drain' },
  { emoji: '😬', label: 'Conflict', kind: 'drain' },
  { emoji: '🛒', label: 'Shopping crowds', kind: 'drain' },
];

let state: State = EXAMPLE();

const b64url = {
  encode(text: string): string {
    const bytes = new TextEncoder().encode(text);
    let bin = '';
    for (const b of bytes) bin += String.fromCharCode(b);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  },
  decode(text: string): string {
    const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  },
};

function toHash(s: State): string {
  const data = { v: 1, n: s.name, s: s.items.map((i) => [i.emoji, i.label, i.value, i.kind === 'drain' ? 1 : 0]) };
  return `#e=${b64url.encode(JSON.stringify(data))}`;
}

function fromHash(hash: string): State | null {
  const m = /[#&]e=([A-Za-z0-9_-]+)/.exec(hash);
  if (!m?.[1]) return null;
  try {
    const data: unknown = JSON.parse(b64url.decode(m[1]));
    if (typeof data !== 'object' || data === null) return null;
    const d = data as { n?: unknown; s?: unknown };
    const name = typeof d.n === 'string' ? d.n.slice(0, 40) : '';
    if (!Array.isArray(d.s)) return null;
    const items: Item[] = [];
    for (const row of d.s.slice(0, MAX_ITEMS)) {
      if (!Array.isArray(row)) continue;
      const [e, l, v, k] = row as unknown[];
      if (typeof e !== 'string' || typeof l !== 'string' || typeof v !== 'number') continue;
      items.push(item(e.slice(0, 16), l.slice(0, 32), Math.max(0, Math.min(10, Math.round(v))), k === 1 ? 'drain' : 'charge'));
    }
    return { name, items };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Page.

const app = document.querySelector<HTMLElement>('#app');
if (app === null) throw new Error('Missing #app in index.html');

app.innerHTML = `
  <section id="viz">
    <canvas id="fx"></canvas>
    <canvas id="ui"></canvas>
    <header>
      <div class="kicker">Where do you get your energy from?</div>
      <h1>What charges <em id="who">you</em>?</h1>
      <div id="shared" hidden>
        <span id="sharedText"></span>
        <button id="own" type="button">Make your own</button>
      </div>
    </header>
  </section>
  <aside id="panel">
    <label class="name">
      <span>Whose energy is this?</span>
      <input id="name" type="text" maxlength="40" placeholder="Your name (optional)" autocomplete="off" />
    </label>
    <h2><i class="dot charge"></i>Charges me</h2>
    <ul id="charges"></ul>
    <button class="add" data-kind="charge" type="button">+ Add something that charges you</button>
    <h2><i class="dot drain"></i>Drains me</h2>
    <ul id="drains"></ul>
    <button class="add" data-kind="drain" type="button">+ Add something that drains you</button>
    <div class="ideas-head">Ideas</div>
    <div id="ideas"></div>
    <div id="sharebox">
      <p id="whom"></p>
      <button id="share" type="button">Share my energy</button>
      <button id="reset" type="button" class="quiet">Start from the example</button>
    </div>
  </aside>
`;

const $ = <T extends HTMLElement>(sel: string): T => {
  const el = app.querySelector<T>(sel);
  if (el === null) throw new Error(`Missing ${sel}`);
  return el;
};

const viz = $<HTMLElement>('#viz');
const fx = $<HTMLCanvasElement>('#fx');
const ui = $<HTMLCanvasElement>('#ui');
const who = $<HTMLElement>('#who');
const nameInput = $<HTMLInputElement>('#name');
const chargesList = $<HTMLUListElement>('#charges');
const drainsList = $<HTMLUListElement>('#drains');
const ideasEl = $<HTMLDivElement>('#ideas');
const whom = $<HTMLParagraphElement>('#whom');
const shareBtn = $<HTMLButtonElement>('#share');
const shared = $<HTMLDivElement>('#shared');
const sharedText = $<HTMLSpanElement>('#sharedText');

const ctx = (c: HTMLCanvasElement): CanvasRenderingContext2D => {
  const x = c.getContext('2d');
  if (x === null) throw new Error('No 2D canvas');
  return x;
};
const fxc = ctx(fx);
const uic = ctx(ui);

// ---------------------------------------------------------------------------------------------------------------
// Colours: warm and bright for what charges you, cold and dim for what drains you.

const WARM = ['#ffd23f', '#ff8a3d', '#ff5a8a', '#c77dff', '#4fd1ff', '#5cf2a0', '#ffb3c7', '#9bf6ff', '#f9c74f', '#a3e635'];
const COLD = ['#7c83b8', '#a8627a', '#5f7a9c', '#8d6fa8', '#6b8f8a'];

function colorOf(it: Item): string {
  const same = state.items.filter((i) => i.kind === it.kind);
  const k = Math.max(0, same.indexOf(it));
  const pal = it.kind === 'charge' ? WARM : COLD;
  return pal[k % pal.length]!;
}

const hexA = (hex: string, a: number): string => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

// ---------------------------------------------------------------------------------------------------------------
// Editor.

const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

function renderEditor(): void {
  for (const [list, kind] of [
    [chargesList, 'charge'],
    [drainsList, 'drain'],
  ] as const) {
    list.replaceChildren();
    for (const it of state.items.filter((i) => i.kind === kind)) {
      const li = document.createElement('li');
      li.style.setProperty('--c', colorOf(it));
      li.innerHTML = `
        <input class="emoji" type="text" value="${esc(it.emoji)}" aria-label="Emoji" maxlength="16" />
        <input class="label" type="text" value="${esc(it.label)}" aria-label="Name" maxlength="32" placeholder="What is it?" />
        <input class="value" type="range" min="0" max="10" step="1" value="${it.value}" aria-label="How much" />
        <output>${it.value}</output>
        <button class="flip" type="button" title="${kind === 'charge' ? 'Move to drains' : 'Move to charges'}">⇅</button>
        <button class="del" type="button" title="Remove">×</button>`;
      const [emoji, label, range] = li.querySelectorAll('input');
      const out = li.querySelector('output')!;
      emoji!.addEventListener('input', () => {
        it.emoji = [...emoji!.value].slice(0, 4).join('') || '•';
        changed(false);
      });
      label!.addEventListener('input', () => {
        it.label = label!.value;
        changed(false);
      });
      range!.addEventListener('input', () => {
        it.value = Number(range!.value);
        out.textContent = String(it.value);
        changed(false);
        if (it.value === 10) sparkAt(it.id, 40);
      });
      li.querySelector('.flip')!.addEventListener('click', () => {
        it.kind = it.kind === 'charge' ? 'drain' : 'charge';
        changed(true);
      });
      li.querySelector('.del')!.addEventListener('click', () => {
        state.items = state.items.filter((i) => i !== it);
        changed(true);
      });
      list.append(li);
    }
  }
  ideasEl.replaceChildren();
  const have = new Set(state.items.map((i) => i.label.toLowerCase()));
  for (const idea of IDEAS) {
    if (have.has(idea.label.toLowerCase())) continue;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `idea ${idea.kind}`;
    b.textContent = `${idea.emoji} ${idea.label}`;
    b.addEventListener('click', () => add(idea.emoji, idea.label, idea.kind, 6));
    ideasEl.append(b);
  }
  const full = state.items.length >= MAX_ITEMS;
  for (const b of app!.querySelectorAll<HTMLButtonElement>('button.add, button.idea')) b.disabled = full;
  nameInput.value = state.name;
}

function add(emoji: string, label: string, kind: Kind, value: number): void {
  if (state.items.length >= MAX_ITEMS) return;
  const it = item(emoji, label, value, kind);
  state.items.push(it);
  changed(true);
  sparkAt(it.id, 90);
  if (label === '') {
    const inputs = (kind === 'charge' ? chargesList : drainsList).querySelectorAll<HTMLInputElement>('input.label');
    inputs[inputs.length - 1]?.focus();
  }
}

for (const b of app.querySelectorAll<HTMLButtonElement>('button.add')) {
  const kind: Kind = b.dataset.kind === 'drain' ? 'drain' : 'charge';
  b.addEventListener('click', () => add(kind === 'drain' ? '🌀' : '✨', '', kind, 5));
}

nameInput.addEventListener('input', () => {
  state.name = nameInput.value;
  changed(false);
});

$<HTMLButtonElement>('#reset').addEventListener('click', () => {
  state = EXAMPLE();
  shared.hidden = true;
  changed(true);
  resize();
});

$<HTMLButtonElement>('#own').addEventListener('click', () => {
  state = EXAMPLE();
  shared.hidden = true;
  changed(true);
  resize();
  nameInput.focus();
});

/** After any edit: keep the link, the title and the share line up to date; rebuild the list if its shape changed. */
function changed(structure: boolean, edited = true): void {
  if (structure) renderEditor();
  if (edited) {
    const hash = toHash(state);
    history.replaceState(null, '', hash);
    // Remember that this link is the visitor's own, so a reload does not greet them as a guest.
    try {
      sessionStorage.setItem('mine', hash);
    } catch {
      // Storage can be off; then a reload shows the shared banner, which is harmless.
    }
  }
  const n = state.name.trim();
  who.textContent = n || 'you';
  document.title = n ? `What charges ${n}? · Energy sources` : 'What charges you? · Energy sources';
  const top = state.items.filter((i) => i.kind === 'charge').sort((a, b) => b.value - a.value)[0];
  whom.innerHTML = top
    ? `With whom would you share it first? Your biggest stream is <b>${esc(top.emoji)} ${esc(top.label || 'unnamed')}</b>. Maybe start there.`
    : 'Add something that charges you, then send it to someone who does.';
  layoutNodes();
}

// ---------------------------------------------------------------------------------------------------------------
// Sharing.

shareBtn.addEventListener('click', async () => {
  const url = location.href;
  const n = state.name.trim();
  const title = n ? `What charges ${n}?` : 'What charges me?';
  try {
    if (typeof navigator.share === 'function') {
      await navigator.share({ title, text: 'Where I get my energy from:', url });
      return;
    }
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return;
  }
  try {
    await navigator.clipboard.writeText(url);
    shareBtn.textContent = 'Link copied ✓';
  } catch {
    prompt('Copy this link:', url);
  }
  window.setTimeout(() => (shareBtn.textContent = 'Share my energy'), 2200);
});

// ---------------------------------------------------------------------------------------------------------------
// Geometry: you are the core in the middle; every source sits on a ring around it.

let W = 0;
let H = 0;
let DPR = 1;
let cx = 0;
let cy = 0;
let ring = 0;
let nodeScale = 1; // nodes shrink on small rings
let labelSize = 13;

type Node = { id: number; x: number; y: number; tx: number; ty: number; angle: number; r: number; color: string; item: Item };
let nodes: Node[] = [];
const nodeById = new Map<number, Node>();

function resize(): void {
  const r = viz.getBoundingClientRect();
  W = r.width;
  H = r.height;
  DPR = Math.min(2, window.devicePixelRatio || 1);
  for (const c of [fx, ui]) {
    c.width = Math.round(W * DPR);
    c.height = Math.round(H * DPR);
  }
  const head = $<HTMLElement>('#viz header').getBoundingClientRect();
  const top = head.bottom - r.top + 10;
  cx = W / 2;
  cy = top + (H - top) / 2;
  const small = W < 560;
  ring = Math.max(90, Math.min(W * 0.5 - (small ? 50 : 80), (H - top) * 0.5 - (small ? 50 : 66)));
  nodeScale = Math.max(0.55, Math.min(1, ring / 230));
  labelSize = small ? 12 : 13;
  layoutNodes();
  for (const n of nodes) {
    n.x = n.tx;
    n.y = n.ty;
  }
  fxc.setTransform(1, 0, 0, 1, 0, 0);
  fxc.clearRect(0, 0, fx.width, fx.height);
}

/** Charges around the top of the ring, drains around the bottom, each group centred on its half. */
function layoutNodes(): void {
  const old = new Map(nodes.map((n) => [n.id, n]));
  const charges = state.items.filter((i) => i.kind === 'charge');
  const drains = state.items.filter((i) => i.kind === 'drain');
  const place = (list: Item[], centre: number, span: number): Node[] =>
    list.map((it, k) => {
      const n = list.length;
      const step = n > 1 ? Math.min(span / (n - 1), Math.PI / 4) : 0;
      const angle = centre + (k - (n - 1) / 2) * step;
      const rr = ring * (it.kind === 'drain' ? 0.9 : 1);
      const tx = cx + Math.cos(angle) * rr;
      const ty = cy + Math.sin(angle) * rr;
      const prev = old.get(it.id);
      return {
        id: it.id,
        x: prev ? prev.x : cx + (tx - cx) * 0.25,
        y: prev ? prev.y : cy + (ty - cy) * 0.25,
        tx,
        ty,
        angle,
        r: prev ? prev.r : 4,
        color: colorOf(it),
        item: it,
      };
    });
  const cSpan = drains.length ? Math.PI * 1.05 : Math.PI * 1.7;
  const dSpan = charges.length ? Math.PI * 0.56 : Math.PI * 1.7;
  nodes = [...place(charges, -Math.PI / 2, cSpan), ...place(drains, Math.PI / 2, dSpan)];
  nodeById.clear();
  for (const n of nodes) nodeById.set(n.id, n);
}

/** Point on the stream of node n at s (0 at the node, 1 at the core), offset o across it. Streams swirl in. */
function streamPoint(n: Node, s: number, o: number, out: { x: number; y: number }): void {
  const dx = n.x - cx;
  const dy = n.y - cy;
  const swirl = n.item.kind === 'charge' ? 0.55 : -0.45;
  const c = Math.cos(swirl);
  const sn = Math.sin(swirl);
  const mx = cx + (dx * c - dy * sn) * 0.55;
  const my = cy + (dx * sn + dy * c) * 0.55;
  const u = 1 - s;
  const x = u * u * n.x + 2 * u * s * mx + s * s * cx;
  const y = u * u * n.y + 2 * u * s * my + s * s * cy;
  // Across the stream: the normal of the curve.
  const tx = 2 * u * (mx - n.x) + 2 * s * (cx - mx);
  const ty = 2 * u * (my - n.y) + 2 * s * (cy - my);
  const len = Math.hypot(tx, ty) || 1;
  out.x = x - (ty / len) * o;
  out.y = y + (tx / len) * o;
}

// ---------------------------------------------------------------------------------------------------------------
// Particles.

const N = 2600;
const pn = new Int32Array(N).fill(-1); // node id
const ps = new Float32Array(N); // 0 at the node, 1 at the core
const po = new Float32Array(N); // offset across, -0.5 to 0.5
const pv = new Float32Array(N); // speed
const px = new Float32Array(N);
const py = new Float32Array(N);
const pj = new Float32Array(N); // dither between brightness steps, and phase of the wobble
const tmp = { x: 0, y: 0 };

const weightOf = (n: Node): number => n.item.value * n.item.value + 0.5;

function spawn(i: number): void {
  if (nodes.length === 0) {
    pn[i] = -1;
    return;
  }
  let sum = 0;
  for (const n of nodes) sum += weightOf(n);
  let r = Math.random() * sum;
  let pick = nodes[0]!;
  for (const n of nodes) {
    r -= weightOf(n);
    if (r <= 0) {
      pick = n;
      break;
    }
  }
  pn[i] = pick.id;
  ps[i] = pick.item.kind === 'charge' ? Math.random() * 0.15 : 0.82 + Math.random() * 0.1;
  po[i] = (Math.random() + Math.random() + Math.random()) / 3 - 0.5;
  pv[i] = 0.18 + Math.random() * 0.22;
  pj[i] = Math.random();
  streamPoint(pick, ps[i]!, 0, tmp);
  px[i] = tmp.x;
  py[i] = tmp.y;
}

type Spark = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string };
const sparks: Spark[] = [];

function sparkAt(id: number, count: number): void {
  const n = nodeById.get(id);
  if (!n) return;
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = 60 + Math.random() * 240;
    const life = 0.5 + Math.random() * 0.9;
    sparks.push({ x: n.tx, y: n.ty, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, color: n.color });
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Drawing.

const LEVELS = 6;
let clock = 0;
let corePulse = 0;

function totals(): { charge: number; battery: number } {
  let charge = 0;
  let drain = 0;
  for (const it of state.items) {
    if (it.kind === 'charge') charge += it.value;
    else drain += it.value;
  }
  const battery = charge + drain > 0 ? Math.round((charge / (charge + drain)) * 100) : 50;
  return { charge, battery };
}

function drawParticles(dt: number): void {
  const c = fxc;
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  c.globalCompositeOperation = 'destination-out';
  c.fillStyle = `rgba(0,0,0,${Math.min(1, dt * 9)})`;
  c.fillRect(0, 0, W, H);
  c.globalCompositeOperation = 'lighter';
  c.lineCap = 'round';
  const paths = new Map<string, Path2D>();
  for (let i = 0; i < N; i++) {
    let n = nodeById.get(pn[i]!);
    if (!n) {
      spawn(i);
      n = nodeById.get(pn[i]!);
      if (!n) continue;
    }
    const charging = n.item.kind === 'charge';
    // Charges speed up as they fall into the core; drains slow down as they leave it.
    const s = ps[i]!;
    const speed = pv[i]! * (0.6 + (n.item.value / 10) * 0.8) * (charging ? 0.5 + s * 1.2 : 0.5 + (1 - s) * 0.9);
    ps[i] = s + (charging ? 1 : -1) * speed * dt;
    const done = charging ? ps[i]! >= 0.97 : ps[i]! <= 0.03;
    if (done || n.item.value === 0) {
      if (done && charging) corePulse += 0.004 * n.item.value;
      spawn(i);
      continue;
    }
    const width = (6 + n.item.value * 3.2) * nodeScale * (charging ? 1 - ps[i]! * 0.7 : 1 - ps[i]! * 0.5);
    const wob = Math.sin(clock * 3 + pj[i]! * 20 + ps[i]! * 8) * 2;
    streamPoint(n, ps[i]!, po[i]! * width + wob, tmp);
    const fade = charging ? Math.min(1, ps[i]! * 6) : Math.min(1, (1 - ps[i]!) * 5) * Math.min(1, ps[i]! * 4);
    const bright = fade * (charging ? 1 : 0.55);
    const level = Math.min(LEVELS - 1, Math.floor(bright * (LEVELS - 1) + pj[i]!));
    const key = `${n.color}|${level}`;
    let p = paths.get(key);
    if (!p) paths.set(key, (p = new Path2D()));
    p.moveTo(px[i]!, py[i]!);
    p.lineTo(tmp.x, tmp.y);
    px[i] = tmp.x;
    py[i] = tmp.y;
  }
  const lw = Math.max(1.2, Math.min(2.2, Math.min(W, H) / 380));
  for (const [key, p] of paths) {
    const [col, lv] = key.split('|');
    c.strokeStyle = hexA(col!, ((Number(lv) + 0.5) / LEVELS) * 0.85);
    c.lineWidth = lw;
    c.stroke(p);
  }
  for (let i = sparks.length - 1; i >= 0; i--) {
    const p = sparks[i]!;
    p.life -= dt;
    if (p.life <= 0) {
      sparks.splice(i, 1);
      continue;
    }
    const ox = p.x;
    const oy = p.y;
    p.vx *= Math.exp(-dt * 2.4);
    p.vy *= Math.exp(-dt * 2.4);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    c.strokeStyle = hexA(p.color, (p.life / p.max) * 0.95);
    c.lineWidth = lw * 1.4;
    c.beginPath();
    c.moveTo(ox, oy);
    c.lineTo(p.x, p.y);
    c.stroke();
  }
}

function drawCore(): void {
  const u = uic;
  const { charge, battery } = totals();
  const fill = battery / 100;
  const beat = 1 + Math.sin(clock * 2.4) * 0.03 + Math.min(0.12, corePulse);
  const coreR = (Math.min(ring * 0.34, 30 + Math.sqrt(charge) * 5) + 6) * beat;
  // Warm and bright when charged, red and dim when drained.
  const hot = fill >= 0.5 ? '#ffd27a' : '#ff6a5a';
  u.globalCompositeOperation = 'lighter';
  const halo = u.createRadialGradient(cx, cy, coreR * 0.2, cx, cy, coreR * 3.2);
  halo.addColorStop(0, hexA(hot, 0.35 * (0.4 + fill)));
  halo.addColorStop(1, hexA(hot, 0));
  u.fillStyle = halo;
  u.fillRect(cx - coreR * 3.2, cy - coreR * 3.2, coreR * 6.4, coreR * 6.4);
  u.globalCompositeOperation = 'source-over';
  const body = u.createRadialGradient(cx - coreR * 0.3, cy - coreR * 0.35, coreR * 0.1, cx, cy, coreR);
  body.addColorStop(0, '#ffffff');
  body.addColorStop(0.35, hexA(hot, 0.95));
  body.addColorStop(1, hexA(fill >= 0.5 ? '#ff8a3d' : '#7a1f3d', 0.95));
  u.fillStyle = body;
  u.beginPath();
  u.arc(cx, cy, coreR, 0, Math.PI * 2);
  u.fill();
  // The battery ring around the core.
  u.lineWidth = 3;
  u.strokeStyle = 'rgba(255,255,255,0.14)';
  u.beginPath();
  u.arc(cx, cy, coreR + 9, 0, Math.PI * 2);
  u.stroke();
  const ringColor = fill >= 0.5 ? '#ffe08a' : '#ff6a5a';
  u.strokeStyle = ringColor;
  u.shadowColor = ringColor;
  u.shadowBlur = 12;
  u.beginPath();
  u.arc(cx, cy, coreR + 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * fill);
  u.stroke();
  u.shadowBlur = 0;
  u.fillStyle = '#1a0d05';
  u.textAlign = 'center';
  u.textBaseline = 'middle';
  u.font = `600 ${Math.round(coreR * 0.6)}px 'Inter Tight', system-ui, sans-serif`;
  u.fillText(`${battery}%`, cx, cy - coreR * 0.08);
  u.font = `700 ${Math.max(9, Math.round(coreR * 0.19))}px 'Inter Tight', system-ui, sans-serif`;
  u.fillStyle = 'rgba(26,13,5,0.7)';
  u.fillText(fill >= 0.5 ? 'CHARGED' : 'DRAINED', cx, cy + coreR * 0.42);
}

function drawNodes(): void {
  const u = uic;
  for (const n of nodes) {
    u.globalCompositeOperation = 'lighter';
    const g = u.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r * 2.2);
    g.addColorStop(0, hexA(n.color, n.item.kind === 'charge' ? 0.5 : 0.3));
    g.addColorStop(1, hexA(n.color, 0));
    u.fillStyle = g;
    u.fillRect(n.x - n.r * 2.2, n.y - n.r * 2.2, n.r * 4.4, n.r * 4.4);
    u.globalCompositeOperation = 'source-over';
    u.fillStyle = 'rgba(10,12,26,0.85)';
    u.strokeStyle = hexA(n.color, 0.9);
    u.lineWidth = 2;
    u.beginPath();
    u.arc(n.x, n.y, n.r, 0, Math.PI * 2);
    u.fill();
    u.stroke();
    u.font = `${Math.round(n.r * 1.05)}px 'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif`;
    u.textAlign = 'center';
    u.textBaseline = 'middle';
    u.fillText(n.item.emoji, n.x, n.y + n.r * 0.06);
    // Name and value outside the ring.
    // On small screens labels sit under or over their node, where there is room; elsewhere outside the ring.
    const small = W < 560;
    const ax = small ? 0 : Math.cos(n.angle);
    const ay = small ? (Math.sin(n.angle) < -0.2 ? -1 : 1) : Math.sin(n.angle);
    let lx = n.x + ax * (n.r + 8);
    const ly = n.y + ay * (n.r + (small ? 4 : 8));
    u.textAlign = ax > 0.35 ? 'left' : ax < -0.35 ? 'right' : 'center';
    const base: CanvasTextBaseline = ay > 0.35 ? 'top' : ay < -0.35 ? 'bottom' : 'middle';
    u.textBaseline = base;
    u.font = `600 ${labelSize}px 'Inter Tight', system-ui, sans-serif`;
    // Keep the label on screen.
    const tw = u.measureText(n.item.label || '…').width;
    const left = u.textAlign === 'left' ? lx : u.textAlign === 'right' ? lx - tw : lx - tw / 2;
    if (left < 6) lx += 6 - left;
    if (left + tw > W - 6) lx -= left + tw - (W - 6);
    u.fillStyle = n.item.kind === 'charge' ? '#f4f1ff' : '#b8bbd8';
    const nameY = base === 'bottom' ? ly - labelSize - 1 : ly;
    u.fillText(n.item.label || '…', lx, nameY);
    u.font = `600 ${labelSize - 2}px 'Inter Tight', system-ui, sans-serif`;
    u.fillStyle = hexA(n.color, 0.95);
    const valueY = base === 'bottom' ? ly : ly + labelSize + 2;
    u.fillText(`${n.item.kind === 'charge' ? '+' : '−'}${n.item.value}`, lx, valueY);
  }
}

function frame(dt: number): void {
  clock += dt;
  // Nodes glide to their places and grow with their value.
  const k = 1 - Math.exp(-dt * 6);
  for (const n of nodes) {
    n.x += (n.tx - n.x) * k;
    n.y += (n.ty - n.y) * k;
    n.r += ((12 + n.item.value * 2.1) * nodeScale - n.r) * k;
    n.color = colorOf(n.item);
  }
  drawParticles(dt);
  uic.setTransform(DPR, 0, 0, DPR, 0, 0);
  uic.clearRect(0, 0, W, H);
  corePulse *= Math.exp(-dt * 3);
  drawCore();
  drawNodes();
}

// ---------------------------------------------------------------------------------------------------------------
// Start.

function loadFromHash(): void {
  const s = fromHash(location.hash);
  if (s) {
    state = s;
    let mine = false;
    try {
      mine = sessionStorage.getItem('mine') === location.hash;
    } catch {
      mine = false;
    }
    const n = s.name.trim();
    sharedText.textContent = n ? `This is ${n}'s energy.` : 'Someone shared their energy with you.';
    shared.hidden = mine;
  }
  renderEditor();
  changed(false, false);
  resize();
}

window.addEventListener('hashchange', () => {
  const s = fromHash(location.hash);
  if (s && toHash(s) !== toHash(state)) loadFromHash();
});

let resizeTimer = 0;
window.addEventListener('resize', () => {
  window.clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(resize, 100);
});

let last = 0;
function loop(now: number): void {
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
  last = now;
  frame(dt);
  requestAnimationFrame(loop);
}

const start = (): void => {
  loadFromHash();
  requestAnimationFrame(loop);
};
Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1000))]).then(start, start);

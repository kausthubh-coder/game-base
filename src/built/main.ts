// "How it was built": every T3 thread that made the game, laid out as a loom over time, with what each model did,
// what the tokens would have cost at API prices, and every transcript to read. The data comes from
// tools/build-log/export.ts, served from R2 at ./data/ (server/index.ts); in dev, vite.config.ts serves it from
// .artifacts/build-log/data.
import './built.css';

// ---- data ---------------------------------------------------------------------------------------------------
type Tokens = { input: number; cached: number; cacheWrite: number; output: number; reasoning: number };
type Counts = { fromYou: number; said: number; commands: number; edits: number; searches: number; tools: number; thoughts: number; helpers: number; compactions: number; interrupts: number; linesAdded: number; linesRemoved: number };
type Thread = {
  id: string; title: string; kind: 'started' | 'helper'; parent: string | null; root: string | null;
  provider: string; model: string; effort: string | null; models: string[]; branch: string | null;
  start: number; end: number; agentMs: number; turns: number; tokens: Tokens; cost: number; counts: Counts; files: number;
  brief: string; result: string; spans: [number, number][];
};
type ModelRow = { model: string; provider: string; threads: number; turns: number; tokens: Tokens; cost: number; agentMs: number };
type Day = { date: string; threads: number; turns: number; tokens: number; cost: number; byModel: Record<string, number>; fromYou: number };
type Index = {
  generatedAt: number; range: { start: number; end: number };
  totals: { threads: number; started: number; helpers: number; tokens: Tokens; cost: number; turns: number; agentMs: number; fromYou: number; commands: number; edits: number; searches: number; toolCalls: number; thoughts: number; compactions: number; interrupts: number; linesAdded: number; linesRemoved: number };
  models: ModelRow[]; days: Day[]; threads: Thread[];
};
type Item = { at: number; k: string; [key: string]: any };

// ---- models: a fixed order and colours checked for colour-blind separation on the night surface ----------------
const MODELS: Record<string, { name: string; maker: string; color: string }> = {
  'claude-opus-5-5': { name: 'Opus 5.5', maker: 'Anthropic', color: '#d28e05' },
  'gpt-6.1-sol': { name: 'Sol 6.1', maker: 'OpenAI', color: '#338ced' },
  'claude-fable-5-2': { name: 'Fable 5.2', maker: 'Anthropic', color: '#e76624' },
  'gpt-6-astra': { name: 'Astra 6', maker: 'OpenAI', color: '#00a888' },
  'gpt-6.2-sol': { name: 'Sol 6.2', maker: 'OpenAI', color: '#9887ef' },
  'gpt-6.2-astra': { name: 'Astra 6.2', maker: 'OpenAI', color: '#0aac23' },
};
const ORDER = Object.keys(MODELS);
const modelInfo = (m: string) => MODELS[m] ?? { name: m, maker: '', color: '#8a8a93' };

// ---- helpers ------------------------------------------------------------------------------------------------
type Child = Node | string | null | undefined | false;
function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, any> = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const kid of kids) if (kid != null && kid !== false) el.append(kid);
  return el;
}
const svgNs = 'http://www.w3.org/2000/svg';
function s(tag: string, attrs: Record<string, any> = {}, text?: string): SVGElement {
  const el = document.createElementNS(svgNs, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  if (text) el.textContent = text;
  return el;
}
const diamond = () => h('span', { class: 'diamond', 'aria-hidden': true });
const nf = new Intl.NumberFormat('en-US');
const compact = (n: number): string => {
  if (n >= 1e9) return `${(n / 1e9).toFixed(n >= 1e10 ? 1 : 2)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M`;
  if (n >= 1e4) return `${Math.round(n / 1e3)}K`;
  return nf.format(Math.round(n));
};
const usd = (n: number): string => (n >= 100 ? `$${nf.format(Math.round(n))}` : `$${n.toFixed(2)}`);
const hours = (ms: number): string => (ms >= 3_600_000 ? `${(ms / 3_600_000).toFixed(ms >= 36_000_000 ? 0 : 1)} h` : `${Math.max(1, Math.round(ms / 60_000))} min`);
const dateFmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
const timeFmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const clockFmt = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
const isoDay = (t: number) => new Date(t).toISOString().slice(0, 10);

const tip = h('div', { class: 'tip', role: 'tooltip' });
function showTip(x: number, y: number, ...kids: Child[]): void {
  tip.replaceChildren(...kids.filter((k): k is Node | string => !!k));
  tip.classList.add('on');
  const r = tip.getBoundingClientRect();
  const left = Math.min(window.innerWidth - r.width - 12, Math.max(12, x + 16));
  const top = y + 16 + r.height > window.innerHeight ? y - r.height - 12 : y + 16;
  tip.style.left = `${left}px`;
  tip.style.top = `${Math.max(12, top)}px`;
}
const hideTip = () => tip.classList.remove('on');

// ---- start --------------------------------------------------------------------------------------------------
const app = document.getElementById('app')!;
const DATA = './data/';
let data: Index;
const byId = new Map<string, Thread>();
const kids = new Map<string, Thread[]>();

fetch(`${DATA}index.json`)
  .then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.json(); })
  .then((d: Index) => { data = d; build(); })
  .catch((e) => {
    app.replaceChildren(h('p', { class: 'loading' }, `The threads could not be loaded (${e.message}).`));
  });

function build(): void {
  for (const t of data.threads) byId.set(t.id, t);
  for (const t of data.threads) if (t.parent && byId.has(t.parent)) (kids.get(t.parent) ?? kids.set(t.parent, []).get(t.parent)!).push(t);
  app.removeAttribute('aria-busy');
  app.replaceChildren(
    h('div', { class: 'wrap' }, top(), hero(), loom(), ledger(), list(), footer()),
    tip,
  );
  window.addEventListener('hashchange', route);
  route();
}

function top(): HTMLElement {
  return h('nav', { class: 'top' },
    h('a', { class: 'back', href: '../' }, '← Back to the game'),
    h('span', { class: 'kicker', style: { margin: 0 } }, diamond(), 'The making of The Mark'));
}

function hero(): HTMLElement {
  const t = data.totals;
  const days = Math.round((data.range.end - data.range.start) / 86_400_000) + 1;
  const stat = (n: string, l: string, cls = '', unit = '') => h('div', { class: `stat ${cls}` }, h('div', { class: 'n' }, n, unit && h('small', {}, unit)), h('div', { class: 'l' }, l));
  return h('header', { class: 'hero' },
    h('p', { class: 'kicker' }, diamond(), `${dateFmt.format(data.range.start)} – ${dateFmt.format(data.range.end)} · ${days} days`),
    h('h1', {}, 'Built thread ', h('em', {}, 'by'), ' thread'),
    h('p', { class: 'lede' },
      'Every conversation that made this game, in the open. ', h('b', {}, `${t.started} threads`), ' Kausthubh started, and the ',
      h('b', {}, `${t.helpers} helper agents`), ' they sent off to design, build, draw, test and check. Scrub through time, see which model did what and what it would have cost, and read any thread start to finish.'),
    h('div', { class: 'stats' },
      stat(nf.format(t.threads), 'threads in all'),
      stat(nf.format(t.fromYou), 'messages from Kausthubh'),
      stat(compact(t.tokens.input + t.tokens.output), 'tokens read and written'),
      stat(usd(t.cost), 'at API prices', 'gold'),
      stat(nf.format(Math.round(t.agentMs / 3_600_000)), 'hours of agents working', '', 'h'),
      stat(compact(t.commands), 'commands run'),
      stat(compact(t.linesAdded), `lines added, ${compact(t.linesRemoved)} removed`),
      stat(nf.format(data.models.length), 'models')),
  );
}

// ---- the loom -----------------------------------------------------------------------------------------------
type Strand = { t: Thread; y: number; lane: number; group: number };
function loom(): HTMLElement {
  const canvas = h('canvas', { role: 'img', 'aria-label': 'Every thread over time. Started threads are labelled lines; their helpers hang below them, coloured by model.' });
  const box = h('div', { class: 'loom-box' }, canvas);
  let focus: string | null = null;
  let calendar = false;
  const chips = ORDER.filter((m) => data.models.some((r) => r.model === m)).map((m) => {
    const chip = h('button', { class: 'chip', type: 'button', 'aria-pressed': 'false', onclick: () => {
      focus = focus === m ? null : m;
      for (const c of chips) { c.setAttribute('aria-pressed', String(c.dataset.m === focus)); c.classList.toggle('off', !!focus && c.dataset.m !== focus); }
      paintStatic(); frame();
    } }, h('i', { style: { background: modelInfo(m).color } }), modelInfo(m).name);
    chip.dataset.m = m;
    return chip;
  });
  const when = h('span', { class: 'when' });
  const cThreads = h('b'), cTokens = h('b'), cCost = h('b');
  const play = h('button', { class: 'pill primary', type: 'button' }, '▶ Replay');
  const timeMode = h('button', { class: 'pill', type: 'button', 'aria-pressed': 'false', title: 'Working time squeezes the nights and quiet days so busy hours get the room' }, 'Calendar time');
  const scrub = h('input', { type: 'range', min: 0, max: 1000, value: 1000, 'aria-label': 'Move through time' });

  // Rows: each started thread, then its helpers packed into lanes that never overlap in time.
  const STARTED_H = 26, LANE_H = 5, GROUP_GAP = 10, AXIS = 30;
  const strands: Strand[] = [];
  const laneEnds: number[][] = [];
  let y = AXIS + 8, height = 0;
  const started = data.threads.filter((t) => t.kind === 'started' || !t.parent || !byId.has(t.parent)).sort((a, b) => a.start - b.start);
  const groupTops: number[] = [];
  started.forEach((root, g) => {
    groupTops.push(y);
    strands.push({ t: root, y: y + STARTED_H - 6, lane: -1, group: g });
    y += STARTED_H;
    const all: Thread[] = [];
    const walk = (p: string) => { for (const c of (kids.get(p) ?? []).sort((a, b) => a.start - b.start)) { all.push(c); walk(c.id); } };
    walk(root.id);
    all.sort((a, b) => a.start - b.start);
    const lanes: number[] = [];
    for (const c of all) {
      let lane = lanes.findIndex((end) => end + 20 * 60_000 < c.start);
      if (lane < 0) { lane = lanes.length; lanes.push(0); }
      lanes[lane] = Math.max(c.end, c.start + 60_000);
      strands.push({ t: c, y: y + 4 + lane * LANE_H, lane, group: g });
    }
    laneEnds.push(lanes);
    y += lanes.length * LANE_H + (lanes.length ? 8 : 0) + GROUP_GAP;
  });
  height = y + 4;
  const strandOf = new Map(strands.map((st) => [st.t.id, st]));

  // Time: calendar, or working time where every quiet stretch longer than 40 minutes shrinks to 40 minutes.
  const allSpans = data.threads.flatMap((t) => (t.spans.length ? t.spans : [[t.start, t.end] as [number, number]])).sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const [a, b] of allSpans) { const last = merged.at(-1); if (last && a <= last[1]) last[1] = Math.max(last[1], b); else merged.push([a, b]); }
  const CAP = 40 * 60_000;
  const knots: [number, number][] = [[data.range.start, 0]];
  let w = 0, prev = data.range.start;
  for (const [a, b] of merged) {
    if (a > prev) { w += Math.min(a - prev, CAP); knots.push([a, w]); }
    w += Math.max(0, b - Math.max(a, prev)); prev = Math.max(prev, b); knots.push([prev, w]);
  }
  if (data.range.end > prev) { w += Math.min(data.range.end - prev, CAP); knots.push([data.range.end, w]); }
  const warpTotal = w;
  const warp = (t: number): number => {
    let lo = 0, hi = knots.length - 1;
    if (t <= knots[0][0]) return 0;
    if (t >= knots[hi][0]) return knots[hi][1];
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (knots[mid][0] <= t) lo = mid; else hi = mid; }
    const [t0, w0] = knots[lo], [t1, w1] = knots[hi];
    return w0 + (t1 === t0 ? 0 : ((t - t0) / (t1 - t0)) * (w1 - w0));
  };
  const unwarp = (v: number): number => {
    let lo = 0, hi = knots.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (knots[mid][1] <= v) lo = mid; else hi = mid; }
    const [t0, w0] = knots[lo], [t1, w1] = knots[hi];
    return t0 + (w1 === w0 ? 0 : ((v - w0) / (w1 - w0)) * (t1 - t0));
  };
  const PAD_L = 14, PAD_R = 14;
  let W = 800;
  const frac = (t: number) => (calendar ? (t - data.range.start) / (data.range.end - data.range.start) : warp(t) / warpTotal);
  const X = (t: number) => PAD_L + frac(t) * (W - PAD_L - PAD_R);
  const T = (x: number) => {
    const f = Math.min(1, Math.max(0, (x - PAD_L) / (W - PAD_L - PAD_R)));
    return calendar ? data.range.start + f * (data.range.end - data.range.start) : unwarp(f * warpTotal);
  };

  const stat = document.createElement('canvas');
  const sctx = stat.getContext('2d')!;
  const ctx = canvas.getContext('2d')!;
  let dpr = 1;

  function paintStatic(): void {
    W = box.clientWidth || 800;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    for (const c of [stat, canvas]) { c.width = Math.round(W * dpr); c.height = Math.round(height * dpr); }
    canvas.style.height = `${height}px`;
    const g = sctx;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, height);
    // Day lines and their names.
    g.font = '700 11px Nunito, system-ui, sans-serif';
    g.textBaseline = 'middle';
    let lastLabel = -1e9;
    const d0 = new Date(data.range.start); d0.setHours(0, 0, 0, 0);
    for (let d = d0.getTime(); d <= data.range.end; d += 86_400_000) {
      const day = new Date(d); day.setHours(0, 0, 0, 0);
      const x = X(Math.max(day.getTime(), data.range.start));
      g.strokeStyle = 'rgba(255,255,255,0.05)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(x + 0.5, AXIS - 6); g.lineTo(x + 0.5, height); g.stroke();
      if (x - lastLabel > 46) {
        g.fillStyle = 'rgba(239,232,218,0.55)';
        const label = dateFmt.format(day);
        g.fillText(label, Math.min(x + 4, W - g.measureText(label).width - 6), AXIS / 2);
        lastLabel = x;
      }
    }
    // Group bands.
    started.forEach((_, i) => {
      if (i % 2) return;
      const top = groupTops[i] - 4, bottom = (groupTops[i + 1] ?? height) - 4;
      g.fillStyle = 'rgba(255,255,255,0.018)';
      g.fillRect(0, top, W, bottom - top);
    });
    // Connectors from a parent to each helper, then the strands.
    for (const st of strands) {
      if (!st.t.parent) continue;
      const p = strandOf.get(st.t.parent);
      if (!p) continue;
      const x = X(st.t.start);
      g.strokeStyle = colorFor(st.t, 0.14);
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, p.y); g.bezierCurveTo(x, (p.y + st.y) / 2, x + 6, st.y, x + 10, st.y); g.stroke();
    }
    for (const st of strands) drawStrand(g, st, false);
    // Names of the started threads.
    g.textBaseline = 'alphabetic';
    for (const st of strands) {
      if (st.lane !== -1) continue;
      const x = X(st.t.start);
      g.font = '800 12px Nunito, system-ui, sans-serif';
      const label = st.t.title;
      const wText = g.measureText(label).width;
      const lx = x + wText + 8 > W ? Math.max(4, X(st.t.end) - wText) : x;
      g.fillStyle = focus && !st.t.models.includes(focus) ? 'rgba(239,232,218,0.3)' : 'rgba(246,241,231,0.92)';
      g.fillText(label, lx, st.y - 7);
    }
  }
  function colorFor(t: Thread, alpha: number): string {
    const hex = modelInfo(t.model).color;
    const dim = focus && !t.models.includes(focus);
    const a = dim ? alpha * 0.18 : alpha;
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
  }
  function drawStrand(g: CanvasRenderingContext2D, st: Strand, hot: boolean): void {
    const t = st.t, top = st.lane === -1;
    const x0 = X(t.start), x1 = Math.max(X(t.end), x0 + 2);
    g.lineCap = 'round';
    g.strokeStyle = hot ? 'rgba(246,241,231,0.6)' : colorFor(t, top ? 0.35 : 0.12);
    g.lineWidth = top ? 1.5 : 1;
    g.beginPath(); g.moveTo(x0, st.y); g.lineTo(x1, st.y); g.stroke();
    g.strokeStyle = hot ? '#f6f1e7' : colorFor(t, 1);
    g.lineWidth = top ? 5 : 3;
    const spans = t.spans.length ? t.spans : [[t.start, t.end] as [number, number]];
    g.beginPath();
    for (const [a, b] of spans) { const xa = X(a), xb = Math.max(X(b), xa + 1.5); g.moveTo(xa, st.y); g.lineTo(xb, st.y); }
    g.stroke();
  }

  // The playhead and what had happened by then.
  let playT = data.range.end;
  let hover: Strand | null = null;
  function sumBefore(t: number) {
    let threads = 0, tokens = 0, cost = 0;
    for (const th of data.threads) {
      if (th.start > t) continue;
      threads++;
      const spans = th.spans.length ? th.spans : [[th.start, th.end] as [number, number]];
      let total = 0, before = 0;
      for (const [a, b] of spans) { total += b - a; before += Math.max(0, Math.min(b, t) - a); }
      const f = total > 0 ? before / total : 1;
      tokens += (th.tokens.input + th.tokens.output) * f;
      cost += th.cost * f;
    }
    return { threads, tokens, cost };
  }
  function frame(): void {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const xp = X(playT);
    const full = playT >= data.range.end - 1;
    if (full) ctx.drawImage(stat, 0, 0);
    else {
      ctx.globalAlpha = 0.13; ctx.drawImage(stat, 0, 0); ctx.globalAlpha = 1;
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, xp * dpr, canvas.height); ctx.clip(); ctx.drawImage(stat, 0, 0); ctx.restore();
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (hover) {
      drawStrand(ctx, hover, true);
      const p = hover.t.parent ? strandOf.get(hover.t.parent) : null;
      if (p) drawStrand(ctx, p, true);
    }
    if (!full) {
      ctx.strokeStyle = '#f0d48a'; ctx.lineWidth = 1.5; ctx.shadowColor = 'rgba(240,212,138,0.8)'; ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.moveTo(xp, AXIS - 8); ctx.lineTo(xp, height); ctx.stroke();
      ctx.shadowBlur = 0;
    }
    const sum = sumBefore(playT);
    when.textContent = full ? 'All of it' : timeFmt.format(playT);
    cThreads.textContent = nf.format(sum.threads);
    cTokens.textContent = compact(sum.tokens);
    cCost.textContent = usd(sum.cost);
  }

  // Replay: 26 seconds from the first message to today, in working time so the busy hours take the time.
  let playing = 0, startedAt = 0, from = 0;
  const DURATION = 26_000;
  function step(now: number): void {
    if (!playing) return;
    const f = Math.min(1, from + (now - startedAt) / DURATION);
    playT = calendar ? data.range.start + f * (data.range.end - data.range.start) : unwarp(f * warpTotal);
    scrub.value = String(Math.round(f * 1000));
    frame();
    if (f >= 1) stop(); else playing = requestAnimationFrame(step);
  }
  function stop(): void { cancelAnimationFrame(playing); playing = 0; play.textContent = '▶ Replay'; }
  play.addEventListener('click', () => {
    if (playing) { stop(); return; }
    from = Number(scrub.value) >= 1000 ? 0 : Number(scrub.value) / 1000;
    startedAt = performance.now();
    play.textContent = '❚❚ Pause';
    playing = requestAnimationFrame(step);
  });
  scrub.addEventListener('input', () => {
    stop();
    const f = Number(scrub.value) / 1000;
    playT = calendar ? data.range.start + f * (data.range.end - data.range.start) : unwarp(f * warpTotal);
    frame();
  });
  timeMode.addEventListener('click', () => {
    calendar = !calendar;
    timeMode.setAttribute('aria-pressed', String(calendar));
    paintStatic(); frame();
  });

  // Pointing at a strand names it; a click opens it.
  function pick(ev: MouseEvent): Strand | null {
    const r = canvas.getBoundingClientRect();
    const x = ev.clientX - r.left, yy = ev.clientY - r.top;
    const t = T(x);
    const slack = (T(x + 8) - T(x - 8)) / 2 + 60_000;
    let best: Strand | null = null, bestD = Infinity;
    for (const st of strands) {
      const dy = Math.abs(st.y - yy);
      if (dy > (st.lane === -1 ? 8 : 3)) continue;
      if (t < st.t.start - slack || t > st.t.end + slack) continue;
      const d = dy + (t < st.t.start ? st.t.start - t : t > st.t.end ? t - st.t.end : 0) / 60_000;
      if (d < bestD) { bestD = d; best = st; }
    }
    return best;
  }
  canvas.addEventListener('mousemove', (ev) => {
    const st = pick(ev);
    if (st !== hover) { hover = st; frame(); }
    canvas.style.cursor = st ? 'pointer' : 'crosshair';
    if (st) showTip(ev.clientX, ev.clientY, ...threadTip(st.t)); else hideTip();
  });
  canvas.addEventListener('mouseleave', () => { hover = null; hideTip(); frame(); });
  canvas.addEventListener('click', (ev) => { const st = pick(ev); if (st) openThread(st.t.id); });

  new ResizeObserver(() => { paintStatic(); frame(); }).observe(box);
  document.fonts?.ready.then(() => { paintStatic(); frame(); });

  return h('section', { 'aria-labelledby': 'loom-h' },
    h('h2', { id: 'loom-h' }, diamond(), 'The loom'),
    h('p', { class: 'sub' }, 'Each labelled line is a thread Kausthubh started. The thin strands under it are the helpers it sent off, coloured by model, bright where the agent was working. Quiet nights are squeezed so the busy hours get the room. Press Replay to watch it get built.'),
    h('div', { class: 'loom-bar' },
      h('div', { class: 'legend' }, ...chips),
      h('div', { class: 'clock' }, when,
        h('span', {}, cThreads, ' threads'), h('span', {}, cTokens, ' tokens'), h('span', {}, cCost, ' at API prices')),
      play, timeMode),
    h('div', { class: 'scrub' }, scrub),
    box);
}

function threadTip(t: Thread): Child[] {
  const m = modelInfo(t.model);
  return [
    h('h3', {}, t.title),
    h('div', { class: 'meta' },
      h('span', { style: { color: m.color === '#d28e05' ? '#8a6c36' : undefined } }, `◆ ${m.name}${t.effort ? ` · ${t.effort}` : ''}`),
      h('span', {}, t.kind === 'started' ? 'Started by Kausthubh' : 'Helper'),
      h('span', {}, timeFmt.format(t.start)),
      h('span', {}, `${hours(t.agentMs)} working`),
      h('span', {}, `${compact(t.tokens.input + t.tokens.output)} tokens`),
      h('span', {}, usd(t.cost))),
    t.brief && h('p', {}, t.brief),
    h('div', { class: 'hint' }, 'Click to read the whole thread'),
  ];
}

// ---- the ledger: models, days, where the tokens went ----------------------------------------------------------
function ledger(): HTMLElement {
  const total = data.totals.cost || 1;
  const models = [...data.models].sort((a, b) => ORDER.indexOf(a.model) - ORDER.indexOf(b.model));
  const cards = models.map((m) => {
    const info = modelInfo(m.model);
    return h('article', { class: 'model' },
      h('h3', {}, h('i', { style: { background: info.color } }), info.name),
      h('div', { class: 'who' }, info.maker),
      h('div', { class: 'big' }, usd(m.cost)),
      h('div', { class: 'share', title: `${Math.round((m.cost / total) * 100)}% of the API price` }, h('i', { style: { width: `${(m.cost / total) * 100}%`, background: info.color } })),
      h('dl', {},
        h('dt', {}, 'Threads'), h('dd', {}, nf.format(m.threads)),
        h('dt', {}, 'Turns'), h('dd', {}, nf.format(m.turns)),
        h('dt', {}, 'Tokens in'), h('dd', {}, compact(m.tokens.input)),
        h('dt', {}, 'of them from cache'), h('dd', {}, `${Math.round((m.tokens.cached / Math.max(1, m.tokens.input)) * 100)}%`),
        h('dt', {}, 'Tokens out'), h('dd', {}, compact(m.tokens.output)),
        h('dt', {}, 'Working time'), h('dd', {}, hours(m.agentMs))));
  });
  return h('section', { 'aria-labelledby': 'ledger-h' },
    h('h2', { id: 'ledger-h' }, diamond(), 'Who did the work'),
    h('p', { class: 'sub' }, 'What each model did and what its tokens would have cost on each maker\'s public API price list. The real bill was a flat subscription; this is what the same work would cost by the token.'),
    h('div', { class: 'models' }, ...cards),
    daysChart(models.map((m) => m.model)),
    tokenFlow());
}

function daysChart(order: string[]): HTMLElement {
  const byDate = new Map(data.days.map((d) => [d.date, d]));
  const days: Day[] = [];
  for (let t = Date.parse(`${data.days[0].date}T00:00:00Z`); t <= Date.parse(`${data.days.at(-1)!.date}T00:00:00Z`); t += 86_400_000) {
    const k = isoDay(t);
    days.push(byDate.get(k) ?? { date: k, threads: 0, turns: 0, tokens: 0, cost: 0, byModel: {}, fromYou: 0 });
  }
  const W = 1100, H = 260, L = 48, B = 26, top = 10;
  const max = Math.max(...days.map((d) => d.cost));
  const stepV = max > 1000 ? 500 : max > 400 ? 200 : 100;
  const yMax = Math.ceil(max / stepV) * stepV;
  const Y = (v: number) => top + (H - top - B) * (1 - v / yMax);
  const bw = (W - L) / days.length;
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'API price of each day\'s work, by model' });
  for (let v = 0; v <= yMax; v += stepV) {
    svg.append(s('line', { class: 'grid', x1: L, x2: W, y1: Y(v), y2: Y(v) }));
    svg.append(s('text', { class: 'axis', x: L - 8, y: Y(v) + 4, 'text-anchor': 'end' }, `$${nf.format(v)}`));
  }
  days.forEach((d, i) => {
    const x = L + i * bw + 2, wBar = Math.max(2, bw - 4);
    let acc = 0;
    const parts = order.filter((m) => (d.byModel[m] ?? 0) > 0);
    parts.forEach((m, j) => {
      const v = d.byModel[m];
      const y0 = Y(acc), y1 = Y(acc + v);
      const hgt = Math.max(0, y0 - y1 - (j < parts.length - 1 ? 2 : 0));
      if (hgt > 0) svg.append(s('rect', { x, y: y1 + (j < parts.length - 1 ? 0 : 0), width: wBar, height: hgt, rx: j === parts.length - 1 ? Math.min(4, wBar / 2) : 0, fill: modelInfo(m).color }));
      acc += v;
    });
    if (i % Math.ceil(days.length / 12) === 0) svg.append(s('text', { class: 'axis', x: x + wBar / 2, y: H - 8, 'text-anchor': 'middle' }, dateFmt.format(Date.parse(`${d.date}T12:00:00Z`))));
    const hit = s('rect', { class: 'hit', x: L + i * bw, y: top, width: bw, height: H - top - B });
    hit.addEventListener('mousemove', (ev) => {
      const e = ev as MouseEvent;
      showTip(e.clientX, e.clientY,
        h('h3', {}, dateFmt.format(Date.parse(`${d.date}T12:00:00Z`))),
        h('div', { class: 'meta' }, h('span', {}, `${d.threads} threads began`), h('span', {}, `${compact(d.tokens)} tokens`), h('span', {}, `${d.fromYou} messages from Kausthubh`)),
        ...(d.cost ? order.filter((m) => d.byModel[m]).map((m) => h('div', { style: { display: 'flex', justifyContent: 'space-between', gap: '12px', fontWeight: '700' } },
          h('span', {}, h('span', { style: { display: 'inline-block', width: '9px', height: '9px', borderRadius: '2px', background: modelInfo(m).color, marginRight: '6px' } }), modelInfo(m).name),
          h('span', {}, usd(d.byModel[m])))) : [h('p', {}, 'A quiet day.')]),
        h('div', { class: 'hint' }, `${usd(d.cost)} in all`));
    });
    hit.addEventListener('mouseleave', hideTip);
    svg.append(hit);
  });
  return h('div', { class: 'chart-box' },
    h('h3', { style: { margin: '0 0 4px', font: '600 18px var(--title)', color: 'var(--paper-light)' } }, 'Each day, at API prices'),
    h('p', { class: 'sub', style: { margin: '0 0 12px', fontSize: '14px' } }, 'The first three days were a swarm. After that, rounds: a burst of helpers, a pause to play and judge, another burst.'),
    svg);
}

function tokenFlow(): HTMLElement {
  const t = data.totals.tokens;
  const fresh = Math.max(0, t.input - t.cached - t.cacheWrite);
  const parts = [
    { name: 'Read again from the cache', v: t.cached, color: '#4a5366', note: 'the same files and conversation, re-read each step at a tenth of the price' },
    { name: 'Written to the cache', v: t.cacheWrite, color: '#a6895a', note: 'new context, stored for the next step' },
    { name: 'Fresh input', v: fresh, color: '#d3bc8e', note: 'read once, at full price' },
    { name: 'Written by the models', v: t.output, color: '#f0d48a', note: `code, messages and thinking: ${compact(t.output)} tokens` },
  ];
  const sum = parts.reduce((n, p) => n + p.v, 0) || 1;
  return h('div', { class: 'chart-box' },
    h('h3', { style: { margin: '0 0 4px', font: '600 18px var(--title)', color: 'var(--paper-light)' } }, 'Where the tokens went'),
    h('p', { class: 'sub', style: { margin: 0, fontSize: '14px' } }, `An agent re-reads its whole conversation before every step, so almost everything it reads is the same text again. That is why ${compact(t.input)} tokens read cost ${usd(data.totals.cost)} and not ten times that.`),
    h('div', { class: 'flow', role: 'img', 'aria-label': parts.map((p) => `${p.name} ${compact(p.v)}`).join(', ') },
      ...parts.map((p) => h('div', { style: { flex: `${Math.max(p.v / sum, 0.004)}`, background: p.color }, title: `${p.name}: ${nf.format(p.v)}` }))),
    h('div', { class: 'flow-key' }, ...parts.map((p) => h('div', {}, h('b', {}, `${((p.v / sum) * 100).toFixed(p.v / sum < 0.01 ? 2 : 1)}%`), h('i', { style: { background: p.color } }), p.name, h('br'), h('small', {}, p.note)))));
}

// ---- every thread -------------------------------------------------------------------------------------------
function list(): HTMLElement {
  const search = h('input', { class: 'search', type: 'search', placeholder: 'Search 525 threads by title or brief', 'aria-label': 'Search threads' });
  search.placeholder = `Search ${data.threads.length} threads by title or brief`;
  const kind = h('select', { class: 'pill', 'aria-label': 'Which threads' },
    h('option', { value: 'all' }, 'All threads'), h('option', { value: 'started' }, 'Started by Kausthubh'), h('option', { value: 'helper' }, 'Helpers'));
  const model = h('select', { class: 'pill', 'aria-label': 'Model' }, h('option', { value: '' }, 'Every model'),
    ...ORDER.filter((m) => data.models.some((r) => r.model === m)).map((m) => h('option', { value: m }, modelInfo(m).name)));
  const sort = h('select', { class: 'pill', 'aria-label': 'Sort' },
    h('option', { value: 'start' }, 'Oldest first'), h('option', { value: '-start' }, 'Newest first'), h('option', { value: '-cost' }, 'Most expensive'), h('option', { value: '-agentMs' }, 'Longest working'));
  const rows = h('div', { class: 'rows' });
  const more = h('button', { class: 'pill more', type: 'button' }, 'Show more');
  let shown = 60;
  function render(): void {
    const q = search.value.trim().toLowerCase();
    const key = sort.value.replace('-', '') as 'start' | 'cost' | 'agentMs';
    const dir = sort.value.startsWith('-') ? -1 : 1;
    const found = data.threads
      .filter((t) => (kind.value === 'all' || t.kind === kind.value) && (!model.value || t.models.includes(model.value) || t.model === model.value)
        && (!q || t.title.toLowerCase().includes(q) || t.brief.toLowerCase().includes(q)))
      .sort((a, b) => (a[key] - b[key]) * dir);
    rows.replaceChildren(...found.slice(0, shown).map((t) => {
      const m = modelInfo(t.model);
      return h('button', { class: `row ${t.kind}`, type: 'button', onclick: () => openThread(t.id) },
        h('span', { class: 'd' }, timeFmt.format(t.start)),
        h('span', { class: 't' }, t.kind === 'started' && h('span', { class: 'started-tag', 'aria-label': 'Started by Kausthubh' }, '◆'), t.title, h('small', {}, t.brief.split('\n')[0])),
        h('span', { class: 'm' }, h('i', { style: { background: m.color } }), m.name),
        h('span', { class: 'num' }, hours(t.agentMs)),
        h('span', { class: 'num cost' }, usd(t.cost)));
    }));
    more.hidden = found.length <= shown;
    more.textContent = `Show more (${found.length - shown} left)`;
  }
  for (const c of [kind, model, sort]) c.addEventListener('change', () => { shown = 60; render(); });
  search.addEventListener('input', () => { shown = 60; render(); });
  more.addEventListener('click', () => { shown += 120; render(); });
  render();
  return h('section', { 'aria-labelledby': 'list-h' },
    h('h2', { id: 'list-h' }, diamond(), 'Every thread'),
    h('p', { class: 'sub' }, 'Open any of them to read it as it happened: what Kausthubh asked, what the agent said back, every command it ran and every file it changed.'),
    h('div', { class: 'tools' }, search, kind, model, sort),
    rows, more);
}

function footer(): HTMLElement {
  return h('footer', { class: 'wrap' },
    h('p', {}, `Made from T3 Code's own record of each thread on ${dateFmt.format(data.generatedAt)}. Tokens are what each provider reported per turn; helpers a model started inside its own turn are counted with that turn and priced at its cache rate. Prices are the public per-token rates for each model, including cache reads and writes. Keys, addresses and anything read from a connected account were taken out before publishing; long command output is shortened.`),
    h('p', {}, h('a', { href: '../' }, '← Back to the game')));
}

// ---- the reader ---------------------------------------------------------------------------------------------
const cache = new Map<string, Promise<{ items: Item[] } & Thread>>();
let readerEl: HTMLElement | null = null;
function openThread(id: string): void { location.hash = `t=${id}`; }
function route(): void {
  const m = /^#t=([0-9a-f]{10})$/.exec(location.hash);
  if (m && byId.has(m[1])) showReader(m[1]); else closeReader();
}
function closeReader(): void {
  readerEl?.remove(); readerEl = null;
  document.body.style.overflow = '';
}
function showReader(id: string): void {
  hideTip();
  const t = byId.get(id)!;
  closeReader();
  const close = () => { history.pushState(null, '', location.pathname + location.search); closeReader(); };
  const log = h('div', { class: 'log' }, h('p', { class: 'txt', style: { color: '#6b6f7e' } }, 'Unrolling the thread…'));
  const filters = h('div', { class: 'filters' });
  const parent = t.parent ? byId.get(t.parent) : null;
  const m = modelInfo(t.model);
  const paper = h('div', { class: 'paper', role: 'dialog', 'aria-modal': 'true', 'aria-label': t.title, tabindex: -1 },
    h('div', { class: 'paper-head' },
      h('div', { class: 'row1' }, h('h2', {}, t.title), h('button', { class: 'close', type: 'button', 'aria-label': 'Close', onclick: close }, '✕')),
      h('div', { class: 'facts' },
        h('span', {}, h('b', { style: { color: m.color === '#d28e05' ? '#8a6c36' : m.color } }, `◆ ${m.name}`), t.effort ? ` · ${t.effort}` : ''),
        h('span', {}, t.kind === 'started' ? 'Started by Kausthubh' : 'Helper'),
        parent && h('span', {}, 'from ', h('a', { href: `#t=${parent.id}` }, parent.title)),
        h('span', {}, timeFmt.format(t.start)),
        h('span', {}, h('b', {}, hours(t.agentMs)), ' working'),
        h('span', {}, h('b', {}, nf.format(t.turns)), ' turns'),
        h('span', {}, h('b', {}, compact(t.tokens.input)), ' in · ', h('b', {}, compact(t.tokens.output)), ' out'),
        h('span', {}, h('b', {}, usd(t.cost)), ' at API prices'),
        h('span', {}, h('b', {}, nf.format(t.counts.commands)), ' commands'),
        h('span', {}, h('b', {}, `+${compact(t.counts.linesAdded)} −${compact(t.counts.linesRemoved)}`), ` in ${t.files} files`),
        t.branch && h('span', {}, 'branch ', h('b', {}, t.branch))),
      filters),
    log);
  readerEl = h('div', { class: 'reader' }, h('div', { class: 'shade', onclick: close }), paper);
  document.body.append(readerEl);
  document.body.style.overflow = 'hidden';
  paper.focus();
  readerEl.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });

  if (!cache.has(id)) cache.set(id, fetch(`${DATA}threads/${id}.json`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }));
  cache.get(id)!.then((full) => {
    if (!readerEl?.contains(log)) return;
    const KINDS: [string, string, (i: Item) => boolean][] = [
      ['all', 'Everything', () => true],
      ['talk', 'The conversation', (i) => ['you', 'brief', 'say', 'helper', 'ask'].includes(i.k)],
      ['run', 'Commands', (i) => i.k === 'run'],
      ['edit', 'File changes', (i) => i.k === 'edit'],
      ['think', 'Thinking', (i) => i.k === 'think'],
      ['tool', 'Tools and searches', (i) => i.k === 'tool' || i.k === 'search'],
    ];
    let which = 'all', shown = 0;
    // Everything folds each run of tool calls between two messages into one row, the way T3 Code does. A filter
    // for one kind of call lists those calls as rows; thinking and the conversation show as text.
    let units: HTMLElement[] = [];
    const draw = () => {
      if (!shown) {
        const test = KINDS.find((k) => k[0] === which)![2];
        const items = full.items.filter(test);
        units = which === 'all' ? foldWork(items)
          : which === 'talk' || which === 'think' ? items.map(itemView)
          : items.length ? [h('div', { class: 'wl-flat' }, ...items.map(workRow))] : [];
        shown = 250;
      }
      log.replaceChildren(...units.slice(0, shown));
      if (!units.length) log.append(h('p', { class: 'txt', style: { color: '#6b6f7e' } }, 'Nothing of this kind in this thread.'));
      if (units.length > shown) log.append(h('button', { class: 'pill log-more', type: 'button', onclick: () => { shown += 400; draw(); } }, `Show more (${nf.format(units.length - shown)} left)`));
    };
    filters.replaceChildren(...KINDS.map(([k, label, test]) => {
      const n = full.items.filter(test).length;
      return h('button', { class: 'chip', type: 'button', 'aria-pressed': String(k === which), onclick: (e: Event) => {
        which = k; shown = 0;
        for (const c of filters.children) c.setAttribute('aria-pressed', String(c === e.currentTarget));
        draw();
      } }, `${label} ${nf.format(n)}`);
    }));
    draw();
  }).catch((e) => { log.replaceChildren(h('p', { class: 'txt' }, `This thread could not be loaded (${e.message}).`)); });
}

function pre(text: string, diff = false): HTMLElement {
  const el = h('pre');
  if (!diff) { el.textContent = text; return el; }
  for (const line of text.split('\n')) {
    const cls = line.startsWith('+') && !line.startsWith('+++') ? 'add' : line.startsWith('-') && !line.startsWith('---') ? 'del' : '';
    el.append(cls ? h('span', { class: cls }, line) : line, '\n');
  }
  return el;
}
function itemView(i: Item): HTMLElement {
  const at = h('div', { class: 'at' }, clockFmt.format(i.at));
  switch (i.k) {
    case 'you': return h('div', { class: 'it you' }, h('div', { class: 'body' }, who('Kausthubh', i.at), md(i.text)));
    case 'brief': return h('div', { class: 'it brief' }, h('div', { class: 'body' }, who('The brief', i.at), folded(md(i.text), i.text.length > 900, 'Show the whole brief')));
    case 'say': return h('div', { class: 'it say' }, md(i.text));
    case 'think': return h('div', { class: 'it think' }, md(i.text, 'md thought'));
    case 'ask': return h('div', { class: 'it brief' }, h('div', { class: 'body' }, who('A question for Kausthubh', i.at), md(i.text)));
    case 'run': case 'edit': case 'tool': case 'search': return h('div', { class: 'wl' }, workRow(i));
    case 'helper': {
      const child = i.child ? byId.get(i.child) : null;
      return h('div', { class: 'it helper' }, at, h('div', { class: 'card' },
        h('h4', {}, `◆ Sent a helper: ${i.title}`),
        child && h('p', {}, `${modelInfo(child.model).name} · ${hours(child.agentMs)} working · ${usd(child.cost)}`),
        i.result && h('p', {}, helperResult(i.result)),
        child && h('button', { class: 'pill primary', type: 'button', onclick: () => openThread(child.id) }, 'Read this helper\'s thread →')));
    }
    case 'plan': return h('div', { class: 'it' }, h('ul', { class: 'plan' }, ...i.steps.map((st: { text: string; done: boolean }) => h('li', { class: st.done ? 'done' : '' }, st.text))));
    case 'note': return h('div', { class: 'it note' }, h('div', { class: 'txt' }, diamond(), h('span', { class: 'md' }, ...inline(i.text))));
    default: return h('div');
  }
}

// ---- the work log: tool calls between two messages, folded the way T3 Code folds them -----------------------
// One row says what a run of calls did ("Ran 12 commands and read 4 files"). Open it for one line per call; open a
// line for its input and output. Thinking in the run is counted only when the run is all thinking.
type Action = 'command' | 'edit' | 'read' | 'code-search' | 'search' | 'browser' | 'delegate' | 'wait' | 'other';
const WORK = new Set(['run', 'edit', 'tool', 'search', 'think', 'helper']);

const ICONS: Record<Action | 'think' | 'mixed' | 'image' | 'fail' | 'chev', string> = {
  command: '<polyline points="4 17 10 11 4 5"/><line x1="12" x2="20" y1="19" y2="19"/>',
  edit: '<path d="M21.17 6.81a1 1 0 0 0-3.98-3.99L3.84 16.17a2 2 0 0 0-.5.83l-1.32 4.35a.5.5 0 0 0 .62.62l4.35-1.32a2 2 0 0 0 .83-.5z"/>',
  read: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M8 13h8M8 17h5"/>',
  'code-search': '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  search: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>',
  browser: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="M2 9h20"/>',
  delegate: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  wait: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  other: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
  think: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6M10 22h4"/>',
  mixed: '<path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65M22 12.65l-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
  image: '<rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.09-3.09a2 2 0 0 0-2.82 0L6 21"/>',
  fail: '<path d="M18 6 6 18M6 6l12 12"/>',
  chev: '<path d="m9 18 6-6-6-6"/>',
};
function icon(name: keyof typeof ICONS, cls = 'ico'): HTMLElement {
  const el = h('span', { class: cls, 'aria-hidden': true });
  el.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
  return el;
}

// Codex wraps each command in `/bin/zsh -lc '…'`; the reader shows what ran inside it.
function shownCommand(cmd: string): string {
  const m = /^\/bin\/(?:ba|z)?sh -lc (['"])([\s\S]*)\1$/.exec(cmd.trim());
  return m ? (m[1] === "'" ? m[2].replace(/'"'"'|'\\''/g, "'") : m[2].replace(/\\(["\\$`])/g, '$1')) : cmd.trim();
}
function commandAction(cmd: string): Action {
  const c = shownCommand(cmd).replace(/^(?:cd \S+\s*(?:&&|;)\s*)+/, '');
  const w = c.split(/\s+/)[0];
  if (/^(cat|head|tail|nl|less|bat)$/.test(w) || (w === 'sed' && /\s-n\b/.test(c))) return 'read';
  if (/^(rg|grep|fd|find|ag)$/.test(w) || /^git grep\b/.test(c)) return 'code-search';
  return 'command';
}
const toolBase = (name: string) => name.replace(/^mcp__[^_]+(?:[-\w]*?)__/, '').replace(/^[\w-]+\./, '');
function toolAction(i: Item): Action {
  const n = toolBase(i.name);
  if (n === 'Read' || n === 'view_image') return 'read';
  if (n === 'Grep' || n === 'Glob') return 'code-search';
  if (n === 'WebFetch' || n === 'WebSearch') return 'search';
  if (/^preview_|^browser/.test(n)) return 'browser';
  if (n === 'delegate_task' || n === 'Agent' || n === 'Task') return 'delegate';
  if (n === 't3_background_wait' || n === 't3_thread_wait') return 'wait';
  return 'other';
}
function actionOf(i: Item): Action {
  if (i.k === 'run') return commandAction(i.cmd);
  if (i.k === 'edit') return 'edit';
  if (i.k === 'search') return 'search';
  if (i.k === 'helper') return 'delegate';
  return toolAction(i);
}
const failedCall = (i: Item) => i.k === 'run' && i.exit != null && i.exit !== 0;

// Paths inside a T3 worktree read from the repo's root; the home folder reads as ~.
const shortPath = (p: string) => p.replace(/^(?:~|\/Users\/[^/]+)\/\.claude\/projects\/[^/]+\//, '~/.claude/…/').replace(/^(?:~|\/Users\/[^/]+)\/\.t3\/worktrees\/[^/]+\/[^/]+\//, '').replace(/^\/Users\/[^/]+\//, '~/');
const jsonIn = (i: Item): Record<string, any> => { try { return JSON.parse(i.in) ?? {}; } catch { return {}; } };
const TOOL_LABELS: Record<string, string> = {
  t3_background_wait: 'Waited for background work', t3_thread_wait: 'Waited for a thread', delegate_task: 'Delegated a task',
  t3_thread_read: 'Read a thread', t3_thread_send: 'Sent a message to a thread', t3_thread_launch: 'Started a thread',
  t3_thread_configure: 'Configured a thread', t3_thread_list: 'Listed threads', task_status: 'Checked a task', task_cancel: 'Cancelled a task',
  html_preview: 'Previewed a page', html_render: 'Showed a page', send_to_user: 'Sent a message to Kausthubh',
  orchestrator_capabilities: 'Checked which models can help', t3_pending_request: 'Checked a waiting request',
  ToolSearch: 'Loaded tools', TaskStop: 'Stopped a task', Monitor: 'Watched a command', imagegen: 'Made an image',
};
function rowLabel(i: Item): Child {
  const code = (t: string) => h('code', {}, t);
  switch (i.k) {
    case 'run': return code(shownCommand(i.cmd).split('\n')[0]);
    case 'edit': return h('span', {}, 'Edited ', code(shortPath(i.path)));
    case 'search': return `Searched the web for “${i.q.join('”, “')}”`;
    case 'think': return h('span', { class: 'thought' }, i.text.replace(/\*\*|`/g, '').replace(/\s+/g, ' ').trim() || 'Thought');
    case 'helper': return `Sent a helper: ${i.title}`;
  }
  const n = toolBase(i.name), args = jsonIn(i);
  if (n === 'Read') return h('span', {}, 'Read ', code(shortPath(args.file_path ?? i.title.replace(/^Read /, ''))));
  if (n === 'view_image') return h('span', {}, 'Viewed ', code(shortPath(args.path ?? 'an image')));
  if (n === 'Skill') return h('span', {}, 'Loaded the skill ', code(args.skill ?? i.title.replace(/^Skill: /, '')));
  if (n === 'Grep' || n === 'Glob') return h('span', {}, 'Searched for ', code(args.pattern ?? i.title));
  if (n === 'ToolSearch' && args.query) return h('span', {}, 'Loaded tools ', code(String(args.query).replace(/^select:/, '')));
  if (/^preview_/.test(n)) return `Used the browser: ${n.slice(8).replace(/_/g, ' ')}`;
  const label = TOOL_LABELS[n];
  if (label) return i.title && i.title !== i.name ? `${label}: ${i.title}` : label;
  return i.title || n.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
}
function rowDetail(i: Item): HTMLElement {
  switch (i.k) {
    case 'run': return pre(`$ ${shownCommand(i.cmd)}\n\n${i.out || '(no output)'}${i.exit != null ? `\n\nexit ${i.exit}` : ''}`);
    case 'edit': return pre(i.diff || '(no diff kept)', true);
    case 'think': return md(i.text, 'md thought');
    case 'search': return h('pre', {}, ...i.hits.map((r: { title: string; url: string }) => `${r.title}\n  ${r.url}\n`));
    case 'helper': {
      const child = i.child ? byId.get(i.child) : null;
      return h('div', { class: 'wh' }, folded(md(helperResult(i.result) || 'It sent back no summary.'), (i.result ?? '').length > 1200, 'Show the whole report'),
        child && h('button', { class: 'pill primary', type: 'button', onclick: () => openThread(child.id) }, 'Read this helper\'s thread →'));
    }
    default: return pre(`${i.in}\n\n${i.out}`.trim() || '(nothing kept)');
  }
}

// One call: a line that opens to its input and output, built the first time it opens.
function workRow(i: Item): HTMLElement {
  const failed = failedCall(i);
  const child = i.k === 'helper' && i.child ? byId.get(i.child) : null;
  const trailing = child ? h('span', { class: 'n' }, `${modelInfo(child.model).name} · ${usd(child.cost)}`)
    : i.k === 'edit' ? h('span', { class: 'n' }, h('span', { class: 'add' }, `+${i.add}`), ' ', h('span', { class: 'del' }, `−${i.del}`))
    : i.k === 'search' ? h('span', { class: 'n' }, `${i.hits.length} results`) : null;
  const ico = i.k === 'think' ? 'think' : i.k === 'tool' && toolBase(i.name) === 'view_image' ? 'image' : actionOf(i);
  const d = h('details', { class: `wr${failed ? ' bad' : ''}` },
    h('summary', { title: failed ? `Failed with exit ${i.exit}` : null }, icon(ico), h('span', { class: 'l' }, rowLabel(i)),
      trailing, failed && icon('fail', 'ico fail'), icon('chev', 'ico chev')));
  d.addEventListener('toggle', () => { if (d.open && d.childElementCount === 1) d.append(h('div', { class: 'wd' }, rowDetail(i))); });
  return d;
}

const ACTION_LABEL: Record<Action, (n: number) => string> = {
  command: (n) => `Ran ${n} ${n === 1 ? 'command' : 'commands'}`,
  edit: (n) => `Changed ${n} ${n === 1 ? 'file' : 'files'}`,
  read: (n) => `Read ${n} ${n === 1 ? 'file' : 'files'}`,
  'code-search': (n) => `Searched code ${n} ${n === 1 ? 'time' : 'times'}`,
  search: (n) => `Searched the web ${n} ${n === 1 ? 'time' : 'times'}`,
  browser: (n) => `Used the browser ${n} ${n === 1 ? 'time' : 'times'}`,
  delegate: (n) => `Sent ${n} ${n === 1 ? 'helper' : 'helpers'}`,
  wait: (n) => (n === 1 ? 'Waited for background work' : `Waited for background work ${n} times`),
  other: (n) => `Used ${n} ${n === 1 ? 'tool' : 'tools'}`,
};
// T3 Code's summary: the two weightiest kinds of call in the order they came, then a count of the rest.
// Commands, edits and delegations weigh most, reads and searches next, other tools least.
const WEIGHT: Record<Action, number> = { command: 0, edit: 0, delegate: 0, read: 1, 'code-search': 1, search: 1, browser: 1, wait: 1, other: 2 };
function summarize(items: Item[]): { text: string; icon: keyof typeof ICONS } {
  const calls = items.filter((i) => i.k !== 'think');
  if (!calls.length) return { text: items.length === 1 ? 'Thought' : `Thought (×${items.length})`, icon: 'think' };
  const groups = new Map<Action, Item[]>();
  for (const i of calls) { const a = actionOf(i); groups.set(a, [...(groups.get(a) ?? []), i]); }
  const rows = [...groups].map(([a, list], index) => ({
    a, index, calls: list.length,
    count: a === 'edit' ? new Set(list.map((i) => i.path)).size : list.length,
  }));
  const picked = [...rows].sort((x, y) => WEIGHT[x.a] - WEIGHT[y.a] || x.index - y.index).slice(0, 2).sort((x, y) => x.index - y.index);
  const labels = picked.map((r) => ACTION_LABEL[r.a](r.count));
  const rest = calls.length - picked.reduce((n, r) => n + r.calls, 0);
  if (rest > 0) labels.push(`performed ${rest} other ${rest === 1 ? 'action' : 'actions'}`);
  const words = labels.map((l, k) => (k ? l.charAt(0).toLowerCase() + l.slice(1) : l));
  const text = words.length < 3 ? words.join(' and ') : `${words.slice(0, -1).join(', ')}, and ${words.at(-1)}`;
  return { text, icon: groups.size === 1 ? picked[0].a : 'mixed' };
}

// A run of calls: one row that opens to a short list of its calls. The list scrolls past about twelve lines and
// grows by the height of each call opened inside it, so an opened call never hides the ones around it.
function workGroup(items: Item[]): HTMLElement {
  const calls = items.filter((i) => i.k !== 'think');
  if (items.length === 1 && calls.length === 1) return h('div', { class: 'wl' }, workRow(items[0]));
  const { text, icon: ico } = summarize(items);
  const failed = calls.length > 0 && failedCall(calls.at(-1)!);
  const list = h('div', { class: calls.length ? 'wl-list' : 'wl-thoughts' });
  const d = h('details', { class: `wg${failed ? ' bad' : ''}` },
    h('summary', {}, icon(ico), h('span', { class: 'l' }, text), failed && icon('fail', 'ico fail'),
      h('span', { class: 't' }, clockFmt.format(items[0].at)), icon('chev', 'ico chev')),
    list);
  d.addEventListener('toggle', () => {
    if (!d.open || list.childElementCount) return;
    list.append(...(calls.length ? items.map(workRow) : items.map((i) => md(i.text, 'md thought'))));
  });
  list.addEventListener('toggle', () => {
    let extra = 0;
    for (const open of list.querySelectorAll<HTMLElement>('details.wr[open] > .wd')) extra += open.offsetHeight;
    list.style.maxHeight = extra ? `calc(min(20rem, 50dvh) + ${extra}px)` : '';
  }, true);
  return h('div', { class: 'wl' }, d);
}

function foldWork(items: Item[]): HTMLElement[] {
  const out: HTMLElement[] = [];
  let run: Item[] = [];
  const flush = () => { if (run.length) out.push(workGroup(run)); run = []; };
  items.forEach((i, k) => {
    // T3's delegate_task call is followed by the helper it started; the helper's row stands for both.
    if (i.k === 'tool' && toolBase(i.name) === 'delegate_task' && items[k + 1]?.k === 'helper') return;
    if (WORK.has(i.k)) run.push(i);
    else { flush(); out.push(itemView(i)); }
  });
  flush();
  return out;
}

// Claude's helpers open their report with a tag naming the tools they used; the reader leaves it out.
const helperResult = (text: string | undefined) => (text ?? '').replace(/<tools-used-before-summary>[\s\S]*?<\/tools-used-before-summary>\s*/g, '').trim();

// ---- markdown --------------------------------------------------------------------------------------------------
// The agents write markdown. The reader draws it the way T3 Code does: headings, lists, tables, code, links and
// file references. It builds elements and sets text, never HTML, so nothing in a transcript can run on the page.
const who = (name: string, at: number) => h('div', { class: 'who' }, name, h('span', { class: 'when' }, clockFmt.format(at)));
function folded(body: HTMLElement, long: boolean, label: string): HTMLElement {
  if (!long) return body;
  const box = h('div', { class: 'fold' }, body);
  const more = h('button', { class: 'fold-more', type: 'button', onclick: () => { box.classList.add('open'); more.remove(); } }, label);
  box.append(more);
  return box;
}

const LIST_ITEM = /^(\s*)([-*+]|(\d+)[.)])\s+(.*)$/;
const TABLE_RULE = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
function md(text: string, cls = 'md'): HTMLElement {
  const root = h('div', { class: cls });
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const n = lines.length;
  const isTable = (k: number) => lines[k].includes('|') && k + 1 < n && TABLE_RULE.test(lines[k + 1]);
  const startsBlock = (k: number) => /^\s*(```|~~~|#{1,6}\s|>|([-*_])(\s*\2){2,}\s*$)/.test(lines[k]) || LIST_ITEM.test(lines[k]) || isTable(k);
  const cells = (l: string) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
  let k = 0;
  while (k < n) {
    const l = lines[k];
    let m: RegExpExecArray | null;
    if (!l.trim()) { k++; continue; }
    if ((m = /^\s*(```|~~~)/.exec(l))) {
      const body: string[] = [];
      for (k++; k < n && !lines[k].trim().startsWith(m[1]); k++) body.push(lines[k]);
      k++;
      root.append(h('pre', { class: 'code' }, body.join('\n')));
    } else if ((m = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(l))) {
      root.append(h(m[1].length <= 2 ? 'h3' : 'h4', {}, ...inline(m[2])));
      k++;
    } else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) {
      root.append(h('hr'));
      k++;
    } else if (isTable(k)) {
      const head = cells(l);
      const rows: string[][] = [];
      for (k += 2; k < n && lines[k].includes('|') && lines[k].trim(); k++) rows.push(cells(lines[k]));
      root.append(h('div', { class: 'tbl' }, h('table', {},
        h('thead', {}, h('tr', {}, ...head.map((c) => h('th', {}, ...inline(c))))),
        h('tbody', {}, ...rows.map((r) => h('tr', {}, ...head.map((_, c) => h('td', {}, ...inline(r[c] ?? '')))))))));
    } else if (/^\s*>/.test(l)) {
      const body: string[] = [];
      for (; k < n && /^\s*>/.test(lines[k]); k++) body.push(lines[k].replace(/^\s*>\s?/, ''));
      root.append(h('blockquote', {}, md(body.join('\n'), 'md')));
    } else if (LIST_ITEM.test(l)) {
      const items: { indent: number; ordered: boolean; start: number; text: string }[] = [];
      while (k < n) {
        const li = LIST_ITEM.exec(lines[k]);
        if (li) { items.push({ indent: li[1].length, ordered: li[3] != null, start: Number(li[3] ?? 1), text: li[4] }); k++; }
        else if (lines[k].trim() && /^\s+/.test(lines[k]) && !/^\s*(```|~~~)/.test(lines[k])) { items[items.length - 1].text += ` ${lines[k].trim()}`; k++; }
        else if (!lines[k].trim() && k + 1 < n && LIST_ITEM.test(lines[k + 1])) k++;
        else break;
      }
      root.append(buildList(items, 0, items[0].indent)[0]);
    } else {
      const para: string[] = [l.trim()];
      for (k++; k < n && lines[k].trim() && !startsBlock(k); k++) para.push(lines[k].trim());
      root.append(h('p', {}, ...inline(para.join(' '))));
    }
  }
  return root;
}
function buildList(items: { indent: number; ordered: boolean; start: number; text: string }[], at: number, indent: number): [HTMLElement, number] {
  const first = items[at];
  const list = h(first.ordered ? 'ol' : 'ul', first.ordered && first.start !== 1 ? { start: first.start } : {});
  let i = at;
  while (i < items.length && items[i].indent >= indent) {
    const task = /^\[( |x|X)\]\s+/.exec(items[i].text);
    const li = h('li', task ? { class: task[1] === ' ' ? 'task' : 'task done' } : {}, ...inline(task ? items[i].text.slice(task[0].length) : items[i].text));
    list.append(li);
    i++;
    if (i < items.length && items[i].indent > indent) {
      const [sub, next] = buildList(items, i, items[i].indent);
      li.append(sub);
      i = next;
    }
  }
  return [list, i];
}

// Inline marks: `code`, images and links, **bold**, *italic*, and bare web addresses. A link to a file on the Mac
// mini cannot open here, so it shows as the file's name.
const INLINE = /(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)|!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)|\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)|\*\*(.+?)\*\*|__(.+?)__|(?<![\w*])\*(?!\s)([^*\n]+?)\*(?![\w*])|(?<![\w_])_(?!\s)([^_\n]+?)_(?![\w_])|(https?:\/\/[^\s<>()]*[^\s<>().,;:!?'"*])/g;
const isWeb = (url: string) => /^https?:\/\//.test(url);
const fileName = (path: string) => shortPath(path.replace(/^file:\/\//, '').replace(/[?#].*$/, ''));
function inline(text: string): (Node | string)[] {
  const out: (Node | string)[] = [];
  let last = 0;
  for (const m of text.matchAll(INLINE)) {
    out.push(text.slice(last, m.index));
    last = m.index! + m[0].length;
    if (m[1]) out.push(h('code', {}, m[2]));
    else if (m[4] != null) {
      const label = m[3] || fileName(m[4]).split('/').pop()!;
      out.push(isWeb(m[4]) ? h('a', { class: 'ref', href: m[4], target: '_blank', rel: 'noopener noreferrer' }, icon('image', 'ico'), label)
        : h('span', { class: 'ref', title: fileName(m[4]) }, icon('image', 'ico'), label));
    } else if (m[6] != null) {
      out.push(isWeb(m[6]) ? h('a', { href: m[6], target: '_blank', rel: 'noopener noreferrer' }, ...inline(m[5]))
        : h('span', { class: 'ref', title: fileName(m[6]) }, icon('read', 'ico'), ...inline(m[5].replace(/^`|`$/g, ''))));
    } else if (m[7] ?? m[8]) out.push(h('strong', {}, ...inline((m[7] ?? m[8])!)));
    else if (m[9] ?? m[10]) out.push(h('em', {}, ...inline((m[9] ?? m[10])!)));
    else if (m[11]) out.push(h('a', { href: m[11], target: '_blank', rel: 'noopener noreferrer' }, m[11]));
  }
  out.push(text.slice(last));
  return out.filter((x) => x !== '');
}

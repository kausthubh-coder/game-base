// Reads every T3 Code thread that built the game and writes the "how it was built" data: one index with the
// totals, the days and every thread, and one compact transcript per thread. Secrets are scrubbed on the way out
// and the result is scanned again; a hit stops the export.
//
//   bun tools/build-log/export.ts [--out <dir>]     default .artifacts/build-log/data
//
// Reads ~/.t3/userdata/statev2.sqlite read-only. Prices come from T3's own rate table (LiteLLM's numbers), so the
// cost is what the same tokens would have cost at API prices, not what was paid.
import { Database } from 'bun:sqlite';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { findSecrets, scrub } from './scrub';

const ROOT = resolve(import.meta.dirname, '../..');
const argOut = process.argv.indexOf('--out');
const OUT = resolve(argOut > 0 ? process.argv[argOut + 1] : join(ROOT, '.artifacts/build-log/data'));
const T3 = join(homedir(), '.t3/userdata');
const WORKSPACE = '/Users/dabot/dev/sandbox/game-base';

const db = new Database(join(T3, 'statev2.sqlite'), { readonly: true });
const project = db.query('select project_id from projection_projects where workspace_root = ? and deleted_at is null').get(WORKSPACE) as { project_id: string } | null;
if (!project) throw new Error(`No T3 project for ${WORKSPACE}`);

// ---- prices -------------------------------------------------------------------------------------------------
type Rate = { input: number; output: number; cacheRead: number; cacheWrite: number };
const rateDoc = JSON.parse(readFileSync(join(T3, 'usage-model-rates.json'), 'utf8')).document as Record<string, any>;
function rateFor(model: string): Rate | null {
  const entry = rateDoc[model] ?? rateDoc[model.replace(/-\d{8}$/, '')];
  if (!entry?.input_cost_per_token) return null;
  return {
    input: entry.input_cost_per_token,
    output: entry.output_cost_per_token,
    cacheRead: entry.cache_read_input_token_cost ?? entry.input_cost_per_token,
    cacheWrite: entry.cache_creation_input_token_cost ?? entry.input_cost_per_token,
  };
}

// ---- helpers ------------------------------------------------------------------------------------------------
const shortId = (threadId: string): string => createHash('sha1').update(threadId).digest('hex').slice(0, 10);
const clip = (text: unknown, max: number): string => {
  const s = typeof text === 'string' ? text : text == null ? '' : JSON.stringify(text);
  const clean = scrub(s);
  return clean.length > max ? `${clean.slice(0, max)}\n… (${(clean.length - max).toLocaleString('en-US')} more characters)` : clean;
};
const ms = (iso?: string | null): number | null => (iso ? Date.parse(iso) : null);
const day = (t: number): string => new Date(t).toISOString().slice(0, 10);

type Tokens = { input: number; cached: number; cacheWrite: number; output: number; reasoning: number };
const zero = (): Tokens => ({ input: 0, cached: 0, cacheWrite: 0, output: 0, reasoning: 0 });
const addTokens = (a: Tokens, b: Tokens): void => { for (const k of Object.keys(a) as (keyof Tokens)[]) a[k] += b[k]; };

/** The cost of one provider turn at API prices, and its tokens. Native subagents' usage comes without a cache
 *  split, so it is priced with the main agent's own cache ratio. */
function priceTurn(usage: any, model: string): { tokens: Tokens; cost: number; priced: boolean } {
  const tokens: Tokens = {
    input: usage.inputTokens ?? 0,
    cached: usage.cachedInputTokens ?? 0,
    cacheWrite: usage.cacheCreationTokens ?? 0,
    output: usage.outputTokens ?? 0,
    reasoning: usage.reasoningTokens ?? 0,
  };
  const other = usage.otherUsage ?? { inputTokens: 0, outputTokens: 0 };
  if (other.inputTokens || other.outputTokens) {
    const ratio = tokens.input > 0 ? tokens.cached / tokens.input : 0.9;
    const writeRatio = tokens.input > 0 ? tokens.cacheWrite / tokens.input : 0.05;
    tokens.input += other.inputTokens;
    tokens.cached += Math.round(other.inputTokens * ratio);
    tokens.cacheWrite += Math.round(other.inputTokens * writeRatio);
    tokens.output += other.outputTokens;
  }
  const rate = rateFor(model);
  if (!rate) return { tokens, cost: 0, priced: false };
  const fresh = Math.max(0, tokens.input - tokens.cached - tokens.cacheWrite);
  const cost = fresh * rate.input + tokens.cached * rate.cacheRead + tokens.cacheWrite * rate.cacheWrite + tokens.output * rate.output;
  return { tokens, cost, priced: true };
}

// ---- threads ------------------------------------------------------------------------------------------------
type ThreadRow = { thread_id: string; title: string; default_provider: string; created_at: string; updated_at: string; payload_json: string };
const threadRows = db.query(`select thread_id, title, default_provider, created_at, updated_at, payload_json
  from orchestration_v2_projection_threads where project_id = ? and deleted_at is null order by created_at`).all(project.project_id) as ThreadRow[];
const known = new Set(threadRows.map((t) => t.thread_id));

const turnsQuery = db.query(`select thread_id, started_at, completed_at, payload_json from orchestration_v2_projection_provider_turns where thread_id = ?`);
const itemsQuery = db.query(`select type, payload_json from orchestration_v2_projection_turn_items where thread_id = ?`);

const unpriced = new Map<string, number>();
const totals = { tokens: zero(), cost: 0, turns: 0, agentMs: 0, fromYou: 0, commands: 0, edits: 0, searches: 0, toolCalls: 0, thoughts: 0, compactions: 0, interrupts: 0 };
const models = new Map<string, { model: string; provider: string; threads: Set<string>; turns: number; tokens: Tokens; cost: number; agentMs: number }>();
const days = new Map<string, { date: string; threads: number; turns: number; tokens: number; cost: number; byModel: Record<string, number>; fromYou: number }>();
const dayOf = (d: string) => days.get(d) ?? days.set(d, { date: d, threads: 0, turns: 0, tokens: 0, cost: 0, byModel: {}, fromYou: 0 }).get(d)!;

rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, 'threads'), { recursive: true });

const index: any[] = [];
let scanHits: string[] = [];

for (const row of threadRows) {
  const meta = JSON.parse(row.payload_json);
  const id = shortId(row.thread_id);
  const parentRaw: string | null = meta.lineage?.parentThreadId ?? null;
  const rootRaw: string | null = meta.lineage?.rootThreadId ?? null;
  const parent = parentRaw && known.has(parentRaw) ? shortId(parentRaw) : null;
  const root = rootRaw && known.has(rootRaw) && rootRaw !== row.thread_id ? shortId(rootRaw) : null;
  const threadModel: string = meta.modelSelection?.model ?? 'unknown';
  const provider: string = meta.modelSelection?.instanceId ?? row.default_provider;
  const effort = meta.modelSelection?.options?.find((o: any) => o.id === 'effort' || o.id === 'reasoningEffort')?.value ?? null;

  // Turns: tokens, cost and time.
  const tokens = zero();
  let cost = 0, turns = 0, agentMs = 0;
  const usedModels = new Map<string, number>();
  const spans: [number, number][] = [];
  for (const t of turnsQuery.iterate(row.thread_id) as Iterable<any>) {
    const p = JSON.parse(t.payload_json);
    const start = ms(t.started_at), end = ms(t.completed_at);
    if (start && end && end >= start) { agentMs += end - start; spans.push([start, end]); }
    const usage = p.turnTokenUsage;
    if (!usage) continue;
    turns++;
    const model = p.model ?? usage.models?.[0] ?? threadModel;
    const priced = priceTurn(usage, model);
    if (!priced.priced) unpriced.set(model, (unpriced.get(model) ?? 0) + 1);
    addTokens(tokens, priced.tokens);
    cost += priced.cost;
    usedModels.set(model, (usedModels.get(model) ?? 0) + priced.tokens.input + priced.tokens.output);
    const m = models.get(model) ?? models.set(model, { model, provider: p.nativeTurnRef?.driver ?? provider, threads: new Set(), turns: 0, tokens: zero(), cost: 0, agentMs: 0 }).get(model)!;
    m.threads.add(id); m.turns++; addTokens(m.tokens, priced.tokens); m.cost += priced.cost;
    if (start && end) m.agentMs += end - start;
    const d = dayOf(day(start ?? Date.parse(row.created_at)));
    d.turns++; d.tokens += priced.tokens.input + priced.tokens.output; d.cost += priced.cost;
    d.byModel[model] = (d.byModel[model] ?? 0) + priced.cost;
  }

  // Items: the transcript.
  const raw = (itemsQuery.all(row.thread_id) as { type: string; payload_json: string }[]).map((r) => JSON.parse(r.payload_json));
  raw.sort((a, b) => (Date.parse(a.startedAt ?? a.updatedAt) - Date.parse(b.startedAt ?? b.updatedAt)) || (a.ordinal - b.ordinal));
  const items: any[] = [];
  const counts = { fromYou: 0, said: 0, commands: 0, edits: 0, searches: 0, tools: 0, thoughts: 0, helpers: 0, compactions: 0, interrupts: 0, linesAdded: 0, linesRemoved: 0 };
  let brief = '', result = '';
  const files = new Set<string>();
  for (const it of raw) {
    const at = Date.parse(it.startedAt ?? it.updatedAt);
    const base = { at };
    switch (it.type) {
      case 'user_message': {
        const text = (it.text ?? '').trim();
        if (!text) break;
        const byYou = (it.createdBy ?? 'user') === 'user' && !it.senderThreadId && !parent;
        if (byYou) counts.fromYou++;
        if (!brief) brief = text;
        items.push({ ...base, k: byYou ? 'you' : 'brief', text: clip(text, 12000), files: it.attachments?.length || undefined });
        if (byYou) dayOf(day(at)).fromYou++;
        break;
      }
      case 'assistant_message':
        if (it.streaming || !it.text) break;
        counts.said++;
        result = it.text;
        items.push({ ...base, k: 'say', text: clip(it.text, 12000) });
        break;
      case 'reasoning':
        if (!it.text) break;
        counts.thoughts++;
        items.push({ ...base, k: 'think', text: clip(it.text, 2400) });
        break;
      case 'command_execution':
        counts.commands++;
        items.push({ ...base, k: 'run', cmd: clip(it.input, 1600), out: clip(it.output, 1400), exit: it.exitCode ?? null, ms: it.completedAt ? Date.parse(it.completedAt) - at : null });
        break;
      case 'file_change': {
        counts.edits++;
        const diff: string = it.diffStr ?? '';
        let add = 0, del = 0;
        for (const line of diff.split('\n')) {
          if (line.startsWith('+') && !line.startsWith('+++')) add++;
          else if (line.startsWith('-') && !line.startsWith('---')) del++;
        }
        counts.linesAdded += add; counts.linesRemoved += del;
        const path = scrub(it.fileName ?? it.changes?.[0]?.path ?? '');
        if (path) files.add(path);
        items.push({ ...base, k: 'edit', path, add, del, diff: clip(diff, 3000) });
        break;
      }
      case 'dynamic_tool': {
        counts.tools++;
        // A connected account's tool (mail, drive, calendar) can return private things: keep its name only.
        const personal = it.toolSource?.kind === 'integration';
        items.push({ ...base, k: 'tool', name: it.toolName ?? 'tool', title: clip(it.title ?? '', 300), in: personal ? '' : clip(it.input, 700), out: personal ? '(kept private)' : clip(it.output, 900) });
        break;
      }
      case 'web_search':
        counts.searches++;
        items.push({ ...base, k: 'search', q: (it.patterns ?? []).map((q: string) => clip(q, 300)), hits: (it.results ?? []).slice(0, 6).map((r: any) => ({ title: clip(r.title, 160), url: clip(r.url, 300) })) });
        break;
      case 'subagent': {
        counts.helpers++;
        const child = it.childThreadId && known.has(it.childThreadId) ? shortId(it.childThreadId) : null;
        items.push({ ...base, k: 'helper', title: clip(it.title ?? '', 300), child, model: it.providerInstanceId ?? null, prompt: clip(it.prompt, 1500), result: clip(it.result, 2500) });
        break;
      }
      case 'todo_list':
        items.push({ ...base, k: 'plan', steps: (it.steps ?? []).map((s: any) => ({ text: clip(s.text, 300), done: s.status === 'completed' })) });
        break;
      case 'compaction':
        counts.compactions++;
        items.push({ ...base, k: 'note', text: `Memory compacted: ${it.beforeTokenCount?.toLocaleString('en-US')} → ${it.afterTokenCount?.toLocaleString('en-US')} tokens` });
        break;
      case 'run_interrupt_request':
        counts.interrupts++;
        items.push({ ...base, k: 'note', text: clip(it.message ?? 'Stopped', 300) });
        break;
      case 'error':
        items.push({ ...base, k: 'note', text: clip(`${it.title ?? 'Error'}: ${it.failure?.message ?? ''}`, 600) });
        break;
      case 'system_notice':
        items.push({ ...base, k: 'note', text: clip(it.message ?? it.title ?? '', 400) });
        break;
      case 'user_input_request':
        items.push({ ...base, k: 'ask', text: clip((it.questions ?? []).map((q: any) => q.question).join('\n'), 1500) });
        break;
      default: break; // checkpoints, notifications, secret requests and approvals stay out
    }
  }

  const first = items[0]?.at ?? Date.parse(row.created_at);
  const last = items.at(-1)?.at ?? Date.parse(row.updated_at);
  const kind = parent ? 'helper' : 'started';
  const summary = {
    id, title: scrub(row.title), kind, parent, root,
    provider, model: [...usedModels.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? threadModel, effort,
    models: [...usedModels.keys()],
    branch: meta.branch ?? null,
    start: first, end: Math.max(last, first), agentMs, turns,
    tokens, cost: Math.round(cost * 100) / 100,
    counts, files: files.size,
    brief: clip(brief, 420), result: clip(result, 420),
    // When the thread was working, as [start, end] pairs merged to the minute, for the timeline.
    spans: mergeSpans(spans),
  };
  index.push(summary);

  addTokens(totals.tokens, tokens);
  totals.cost += cost; totals.turns += turns; totals.agentMs += agentMs;
  totals.fromYou += counts.fromYou; totals.commands += counts.commands; totals.edits += counts.edits;
  totals.searches += counts.searches; totals.toolCalls += counts.tools; totals.thoughts += counts.thoughts;
  totals.compactions += counts.compactions; totals.interrupts += counts.interrupts;
  dayOf(day(first)).threads++;

  const transcript = JSON.stringify({ ...summary, items });
  const hits = findSecrets(transcript);
  if (hits.length) scanHits.push(...hits.map((h) => `${id} ${row.title}: ${h}`));
  writeFileSync(join(OUT, 'threads', `${id}.json`), transcript);
}

function mergeSpans(spans: [number, number][]): [number, number][] {
  spans.sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  for (const [s, e] of spans) {
    const lastSpan = out.at(-1);
    if (lastSpan && s - lastSpan[1] < 60_000) lastSpan[1] = Math.max(lastSpan[1], e);
    else out.push([s, e]);
  }
  return out;
}

const indexJson = {
  generatedAt: Date.now(),
  project: 'game-base',
  range: { start: Math.min(...index.map((t) => t.start)), end: Math.max(...index.map((t) => t.end)) },
  totals: {
    threads: index.length,
    started: index.filter((t) => t.kind === 'started').length,
    helpers: index.filter((t) => t.kind === 'helper').length,
    ...totals,
    cost: Math.round(totals.cost * 100) / 100,
    linesAdded: index.reduce((n, t) => n + t.counts.linesAdded, 0),
    linesRemoved: index.reduce((n, t) => n + t.counts.linesRemoved, 0),
  },
  models: [...models.values()].map((m) => ({ ...m, threads: m.threads.size, cost: Math.round(m.cost * 100) / 100 })).sort((a, b) => b.cost - a.cost),
  days: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)),
  threads: index,
};
const indexText = JSON.stringify(indexJson);
scanHits.push(...findSecrets(indexText).map((h) => `index: ${h}`));
writeFileSync(join(OUT, 'index.json'), indexText);

const mb = (n: number) => `${(n / 1e6).toFixed(1)} MB`;
const size = index.reduce((n, t) => n, 0);
console.log(`threads ${indexJson.totals.threads} (${indexJson.totals.started} started, ${indexJson.totals.helpers} helpers), turns ${totals.turns}`);
console.log(`tokens in ${totals.tokens.input.toLocaleString('en-US')} (cached ${totals.tokens.cached.toLocaleString('en-US')}), out ${totals.tokens.output.toLocaleString('en-US')}; API price $${indexJson.totals.cost.toLocaleString('en-US')}`);
for (const m of indexJson.models) console.log(`  ${m.model.padEnd(22)} ${String(m.threads).padStart(4)} threads ${String(m.turns).padStart(6)} turns  $${m.cost.toLocaleString('en-US')}`);
if (unpriced.size) console.log(`no price for: ${[...unpriced.entries()].map(([m, n]) => `${m} (${n} turns)`).join(', ')}`);
console.log(`index ${mb(indexText.length)}; written to ${OUT}${size ? '' : ''}`);
if (scanHits.length) {
  console.error(`\nSECRET SCAN FAILED, ${scanHits.length} hits:\n${scanHits.slice(0, 40).join('\n')}`);
  process.exit(1);
}
console.log('secret scan: clean');

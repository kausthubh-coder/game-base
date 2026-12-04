import { requireBetaHash } from './lib/beta-chain.mjs';
import { flagsAcrossContinue } from './lib/continue-flags.mjs';
// Audits the raw earned exports of tools/play-bench-copper.mjs without changing them: quests 7 and 8 on the farm
// board (docs/round-nov29/farming-campaign.md 2.4, 2.5). bun tools/audit-bench-copper.mjs <run-directory>
// In a beta chain (BETA_PREDECESSOR set) the replay's input must be the preceding greywood output; otherwise the
// input's hash is reported, since no historical greywood save of the farm board's rules is pinned.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const out = resolve(process.argv[2]);
const hashes = {};
const read = (name) => { const raw = readFileSync(resolve(out, name + '.save.json'), 'utf8'); hashes[name] = createHash('sha256').update(raw).digest('hex'); return JSON.parse(raw); };
const flagsOf = (s) => Object.fromEntries(s.game.flags);
const count = (s, id) => s.game.systems.inventory.slots.filter((x) => x?.id === id).reduce((n, x) => n + x.count, 0);

const replay = JSON.parse(readFileSync(resolve(out, 'replay.json'), 'utf8'));
assert.ok(replay.status === 'PASS' || replay.status === 'ASSISTED', 'the replay did not finish: ' + replay.status);
if (process.env.BETA_PREDECESSOR || process.env.BETA_PREDECESSOR_SHA256) requireBetaHash(replay.inputHash, null, 'greywood');

// Continue in the middle of the bench quest gives everything back.
const a = read('middle-bench'), b = read('middle-continued');
for (const key of ['inventory', 'bench', 'placeables', 'settlement', 'quests']) assert.deepEqual(a.game.systems[key], b.game.systems[key], key);
assert.deepEqual(a.world, b.world, 'middle world edits');
assert.ok(flagsAcrossContinue(a.game.flags, b.game.flags).ok, 'middle flags');
const pets = (s) => s.game.systems.pets.pets.map(({ id, trust, bonded }) => ({ id, trust, bonded }));
assert.deepEqual(pets(a), pets(b), 'middle companion identity and bond');

// The quest boundary and what was earned on the way.
const f = read('earned-copper'), flags = flagsOf(f);
assert.equal(flags['quest.bench.done'], true);
assert.equal(flags['quest.copper.done'], true);
assert.equal(flags['quest.count.started'], true);
assert.notEqual(flags['scene.22'], true);
assert.equal(f.game.systems.bench.armor, 2, 'padded jacket');
assert.ok(f.game.systems.bench.made.includes('quill_strip'), 'quill strip made');
assert.ok(f.game.systems.bench.weapons.some((w) => w.tier === 2 && w.fitting === 'padded_grip'), 'copper tool with the padded grip');
assert.ok(Number(flags['farm.quill.got']) >= 1, 'a quill picked up at the post');
assert.ok(Number(flags['farm.seed.made']) >= 1, 'a seed packet from the hedge');
assert.equal(flags['farm.seen.burrower'], true, 'a Burrower seen at the carrot');
assert.ok(Number(flags['farm.copper.got']) >= 3, 'three copper picked up');
assert.equal(flags['choice.burrowers'], 'give');

// Every stage of the earning is in the input record, and any door click is a disclosed canopy click.
const kinds = new Set(replay.inputs.map((i) => i.type));
for (const k of ['walk-goal', 'press', 'mouse-click']) assert.ok(kinds.has(k), 'no ' + k + ' input');
for (const d of replay.inputs.filter((i) => i.type === 'door-click')) assert.equal(d.reason, 'canopy covers the cell');
assert.equal(replay.assisted?.length ?? 0, replay.inputs.filter((i) => i.type === 'door-click').length);
read('earned-pre-choice');

const result = { status: replay.status, source: replay.sha, inputHash: replay.inputHash, hashes, assisted: replay.assisted ?? [], limits: 'Local raw-save audit. Read the replay for input and waiting provenance.' };
writeFileSync(resolve(out, 'audit.json'), JSON.stringify(result, null, 2));
console.log(result.status + ' bench copper audit');

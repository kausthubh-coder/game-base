// What Continue did to the flags: a save's flags must come back as they were. A hint the game was waiting to show
// may show at once after Continue (the gap between hints, src/game/story/index.sim.ts, is not saved), so a new
// `hint.*` flag is allowed and reported. A living farm keeps making goods while the replay waits to save again, so
// a farm's `made` and `got` counts may rise, never fall. Any other change is not allowed. An exact Continue is
// checked with the clock held, in tools/check-farm-land.mjs.
/** A farm's running counts of goods made and picked up. */
const COUNT = /^farm\.[a-z]+\.(made|got)$/;
const asObject = (flags) => (Array.isArray(flags) ? Object.fromEntries(flags) : flags ?? {});

/** Compares flags from before a save with flags after Continue. `ok` is false on any flag lost or changed, or added that is not a hint. */
export function flagsAcrossContinue(before, after) {
  const a = asObject(before), b = asObject(after);
  const lost = [], changed = [], added = [], hints = [], grew = [];
  for (const [k, v] of Object.entries(a)) {
    if (!(k in b)) lost.push(k);
    else if (JSON.stringify(v) === JSON.stringify(b[k])) continue;
    else if (COUNT.test(k) && typeof v === 'number' && typeof b[k] === 'number' && b[k] > v) grew.push([k, v, b[k]]);
    else changed.push([k, v, b[k]]);
  }
  for (const k of Object.keys(b)) {
    if (k in a) continue;
    if (k.startsWith('hint.') && b[k] === true) hints.push(k);
    else if (COUNT.test(k) && typeof b[k] === 'number' && b[k] > 0) grew.push([k, 0, b[k]]);
    else added.push(k);
  }
  return { ok: !lost.length && !changed.length && !added.length, lost, changed, added, hints, grew };
}

/** The reason Continue failed, for a `must`. */
export const continueFlagsWhy = (r) => `flags changed on Continue: ${JSON.stringify({ lost: r.lost, changed: r.changed, added: r.added })}`;

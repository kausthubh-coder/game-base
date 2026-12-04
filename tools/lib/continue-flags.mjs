// What Continue did to the flags: a save's flags must come back as they were. A hint the game was waiting to show
// may show at once after Continue (the gap between hints, src/game/story/index.sim.ts, is not saved), so a new
// `hint.*` flag is allowed and reported; any other change is not.
const asObject = (flags) => (Array.isArray(flags) ? Object.fromEntries(flags) : flags ?? {});

/** Compares flags from before a save with flags after Continue. `ok` is false on any flag lost or changed, or added that is not a hint. */
export function flagsAcrossContinue(before, after) {
  const a = asObject(before), b = asObject(after);
  const lost = [], changed = [], added = [], hints = [];
  for (const [k, v] of Object.entries(a)) {
    if (!(k in b)) lost.push(k);
    else if (JSON.stringify(v) !== JSON.stringify(b[k])) changed.push([k, v, b[k]]);
  }
  for (const k of Object.keys(b)) if (!(k in a)) (k.startsWith('hint.') && b[k] === true ? hints : added).push(k);
  return { ok: !lost.length && !changed.length && !added.length, lost, changed, added, hints };
}

/** The reason Continue failed, for a `must`. */
export const continueFlagsWhy = (r) => `flags changed on Continue: ${JSON.stringify({ lost: r.lost, changed: r.changed, added: r.added })}`;

// What the lab page's guide decides, with no page, so its tests run here: the steps of an unbuilt lesson's first
// farm, which click plays a step, what the player should do once the guide is done, and whether a reload
// restores the saved meadow. The page (`demos/farming-lab/main.ui.ts`) only draws and clicks.
import type { Item, Run } from './state.sim.ts';
import type { Stroke } from './strokes.sim.ts';

/** One guide step: an authored V1 stroke and the page tool that plays it. */
export interface GuideStep {
  tool: string;
  stroke: Stroke;
}

/** The page tool for an authored stroke. */
export const toolFor = (st: Stroke) =>
  st.tool === 'plant' ? st.plant! : st.tool === 'part' ? st.part! : st.tool === 'harvest' || st.tool === 'pickup' ? 'gather' : st.tool;

/** One step for each authored stroke, so a V1 takes as many strokes on the page as in the rules (check 3). */
export const guideSteps = (v1: readonly Stroke[]): GuideStep[] => v1.map((stroke) => ({ tool: toolFor(stroke), stroke }));

/**
 * The stroke a click plays while a step is up: with the step's tool on any tile of its line, the whole authored
 * stroke; anything else, the tool's own one-tile stroke.
 */
export function guidedStroke(step: GuideStep | undefined, tool: string, tile: number, own: Stroke | null) {
  if (step && step.tool === tool && step.stroke.tiles.includes(tile)) return { stroke: step.stroke, step: true };
  return { stroke: own, step: false };
}

/**
 * A click on the board while the guide is up: plays the stroke and says what was used. The feedback names the
 * tool that played the stroke, read before the guide moves the player's hand on to the next step's tool.
 */
export function guidedClick(
  step: GuideStep | undefined,
  tool: { id: string; label: string },
  tile: number,
  own: Stroke | null,
  play: (st: Stroke) => string,
) {
  const { stroke, step: guided } = guidedStroke(step, tool.id, tile, own);
  if (!stroke) return null;
  const why = play(stroke);
  return { advanced: !why && guided, feedback: why || `${tool.label}.` };
}

/** The guide's instruction: the step's own tool, never the one in the player's hand. */
export function guideText(step: GuideStep, left: number, labelOf: (tool: string) => string) {
  const n = step.stroke.tiles.length;
  return `Build the first farm: use ${labelOf(step.tool)} on the gold tile${n > 1 ? `, for its line of ${n}` : ''} (${left} to go).`;
}

/** What to do once the guide is done, when the farm waits on a hand, and the tile to mark gold. */
export interface Hint {
  text: string;
  tool: string;
  tile: number;
}

/** Whether a loose good is one of the lesson's: the Burrower lesson counts both kinds of seed. */
const ofLesson = (item: Item, good: string) => item === good || (good === 'carrot_seeds' && item === 'sunroot_seeds');

/**
 * What waits on the player once the guide is done. Until the first good is in the bag or a chest, a good of the
 * lesson's that lies still on land is the gold tile, to pick up. A wheat farm whose ripe crop waits on the
 * player: behind a shut floodgate, pull the gate; otherwise cut it. A water clock that knocks the gates does it
 * by itself, so it needs no hint. `got` is the lesson's count in the bag or a chest.
 */
export function waitHint(r: Run, good: string, got = 0, name = 'good'): Hint | null {
  if (got === 0)
    for (const g of r.s.goods)
      if (g.at >= 0 && !g.held && !g.rolling && !r.land.water[g.at] && ofLesson(g.item, good))
        return { text: `A ${name} is loose. Use Pick up on the gold tile to take it.`, tool: 'gather', tile: g.at };
  if (good !== 'wheat') return null;
  const { tiles } = r.s;
  let ripe = -1;
  const gates: number[] = [];
  for (const i of r.land.busy) {
    const t = tiles[i];
    if (t.part === 'clock') return null;
    if (t.plant === 'wheat' && t.stage >= 3 && ripe < 0) ripe = i;
    if (t.part === 'gate' && t.timer <= 0) gates.push(i);
  }
  if (ripe < 0) return null;
  // The shut gate at the head of the ripe furrow: the same row first, then the nearest.
  const at = r.g.point(ripe);
  const off = (i: number) => {
    const p = r.g.point(i);
    return Math.abs(p.z - at.z) * r.g.width + Math.abs(p.x - at.x);
  };
  const gate = gates.sort((a, b) => off(a) - off(b))[0] ?? -1;
  if (gate >= 0 && furrowed(r, ripe))
    return { text: 'The wheat is ripe. Use Pull on the gold floodgate to flush it down to the chest.', tool: 'pull', tile: gate };
  return { text: 'The wheat is ripe. Use Pick up on the gold tile to cut it.', tool: 'gather', tile: ripe };
}

/** Sown in a ditch's furrow, where water from a gate carries the cut wheat away. */
const furrowed = (r: Run, i: number) => r.s.tiles[i].surface === 'ditch';

/** What to do once the farm is built and needs nothing: watch it, and load the builds that are still better. */
export function watchText(name: string, build: string) {
  const more = build === 'V3' ? 'This is its best build.' : build === 'V2' ? 'Load V3 to see the best build.' : 'Load V2 or V3 to see the better builds.';
  return `Watch the ${name} come. ${more}`;
}

/** A screen box, in pixels. */
export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const overlaps = (a: Box, b: Box, gap: number) =>
  a.right + gap > b.left && a.left < b.right + gap && a.bottom + gap > b.top && a.top < b.bottom + gap;

/**
 * How far to move each tag up or down so none covers the guide marker. A tag over it moves the short way out,
 * then on past any tag it would land on, in the same direction; a tag that is clear stays. The marker is the next
 * thing to click, so the tags give way to it, never the other way.
 */
export function clearOfMarker(tags: readonly Box[], marker: Box, gap = 2) {
  const at = tags.map((t) => ({ ...t }));
  const dy = tags.map(() => 0);
  const shift = (b: Box, d: number) => {
    b.top += d;
    b.bottom += d;
  };
  for (let i = 0; i < at.length; i++) {
    const b = at[i];
    if (!overlaps(b, marker, 0)) continue;
    const up = marker.top - gap - b.bottom,
      down = marker.bottom + gap - b.top;
    const goUp = -up <= down;
    shift(b, goUp ? up : down);
    // Each pass steps past one tag; a tag it passes is never met again in this direction.
    for (let pass = 0; pass < at.length; pass++) {
      const k = at.findIndex((o, j) => j !== i && overlaps(b, o, gap));
      if (k < 0) break;
      shift(b, goUp ? at[k].top - gap - b.bottom : at[k].bottom + gap - b.top);
    }
    dy[i] = b.top - tags[i].top;
  }
  return dy;
}

/** A saved meadow, as the page keeps it. */
export interface SavedMeadow {
  build?: string;
  guide?: number;
}

/**
 * Whether a fresh page opens the saved meadow: always for a plain address, and for an address that names a build
 * only when the save is that same build. A `skip` address is a replay and always opens fresh.
 */
export function restoreOnLoad(saved: SavedMeadow | null, askedBuild: string | null, skip: boolean) {
  if (!saved || skip) return false;
  if (askedBuild === null) return true;
  return (saved.build ?? 'none') === askedBuild;
}

/** A guide step count from a save, kept inside the steps there are. */
export const savedStep = (saved: SavedMeadow | null, steps: number) =>
  Math.max(0, Math.min(steps, Math.floor(Number(saved?.guide ?? 0)) || 0));

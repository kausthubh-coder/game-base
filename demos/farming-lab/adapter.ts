// Keeps the old Farming Lab page running on the new rules until the page is rebuilt (slice 12 of
// docs/round-nov29/farming-design.md). It shows the new lab in the old page's shapes: old layout names, a tile
// with the old fields, the first Mossling as `mob`, the other creatures as field actors, and the old tools as
// strokes. Nothing here is a rule.
import { cell, hasMoss, point, LIGHT_SUN, WIDTH, DEPTH, type Part } from '../../src/game/farming-lab/board.sim.ts';
import { ripe } from '../../src/game/farming-lab/crops.sim.ts';
import { createLab as createRules } from '../../src/game/farming-lab/lab.sim.ts';
import { MEADOWS, type MeadowId, type Tier } from '../../src/game/farming-lab/meadows.sim.ts';
import { ITEMS, emptyCounts, type Item, type Mood } from '../../src/game/farming-lab/state.sim.ts';
import type { Stroke } from '../../src/game/farming-lab/strokes.sim.ts';

export { WIDTH, DEPTH };
export type Good = Item;
export const goodsNames = ITEMS;

/** The old page's lesson keys, each one of the new meadows. */
const LESSON_MEADOW = {
  terrace: 'wheat',
  bait: 'bait',
  thistle: 'thistle',
  pit: 'gearling',
  hedge: 'fox',
  apiary: 'bees',
  pond: 'pond',
  trap: 'trap',
  roots: 'rootsnare',
  furrow: 'bramble',
  kitchen: 'kitchen',
} as const satisfies Record<string, MeadowId>;
export type Lesson = keyof typeof LESSON_MEADOW;
export function isLesson(name: string): name is Lesson {
  return Object.hasOwn(LESSON_MEADOW, name);
}

export type FieldTool =
  | 'carrot'
  | 'post'
  | 'wheel'
  | 'pusher'
  | 'clapper'
  | 'hedge'
  | 'hive'
  | 'flower'
  | 'thistle'
  | 'lamp'
  | 'stove';
export const fieldLabels: Record<FieldTool, string> = {
  carrot: 'Plant carrot',
  post: 'Scratching post',
  wheel: 'Waterwheel',
  pusher: 'Spring pusher',
  clapper: 'Clapper',
  hedge: 'Berry hedge',
  hive: 'Bee box',
  flower: 'Plant flowers',
  thistle: 'Plant thistles',
  lamp: 'Lamp',
  stove: 'Kitchen stove',
};
export type Tool = 'dig' | 'roof' | 'fence' | 'stone' | 'seed' | 'chest' | 'lower' | 'clear' | 'gather' | FieldTool;

const toolOf = (st: Stroke): Tool =>
  st.tool === 'plant'
    ? (st.plant as Tool)
    : st.tool === 'part'
      ? st.part === 'beebox'
        ? 'hive'
        : (st.part as Tool)
      : st.tool === 'sow'
        ? 'seed'
        : st.tool === 'deepen'
          ? 'lower'
          : st.tool === 'pickup' || st.tool === 'put'
            ? 'gather'
            : (st.tool as Tool);

/** Each lesson: its name, its good, the first stroke of its V1 as the guided tool and tile. */
export const LESSONS = Object.fromEntries(
  (Object.keys(LESSON_MEADOW) as Lesson[]).map((key) => {
    const m = MEADOWS[LESSON_MEADOW[key]];
    const first = m.v1[0];
    const at = point(first.tiles[0]);
    return [
      key,
      {
        name: m.name,
        tool: toolOf(first),
        x: at.x,
        z: at.z,
        item: m.good,
        instruction: `Build its first farm in ${m.v1.length} stroke${m.v1.length > 1 ? 's' : ''}, starting at the marked tile.`,
      },
    ];
  }),
) as Record<Lesson, { name: string; tool: Tool; x: number; z: number; item: Item; instruction: string }>;

export type Layout = 'starter' | 'open' | 'roofed' | 'collector' | 'broken' | Lesson;
const LAYOUTS: Record<Exclude<Layout, Lesson>, [MeadowId, Tier | 'none']> = {
  starter: ['moss', 'none'],
  open: ['moss', 'V1'],
  roofed: ['moss', 'V2'],
  collector: ['moss', 'V3'],
  broken: ['moss', 'none'],
};

type Behavior = 'searching' | 'walking' | 'settling' | 'shedding' | 'resting' | 'startled';
const BEHAVIOR: Record<Mood, Behavior> = {
  seek: 'searching',
  go: 'walking',
  settle: 'settling',
  give: 'shedding',
  rest: 'resting',
  startled: 'startled',
  blocked: 'resting',
};
const SPRITE = {
  thistlehog: 'thistlehog-calmed',
  lanternfly: 'lanternfly-world',
  rootsnare: 'rootsnare-calmed',
  bramble: 'boar-calmed',
} as const;
export interface FieldActor {
  kind: string;
  x: number;
  z: number;
  next: number;
  action: string;
  facing: number;
  /** Goods it carries: Dax's load, a fox's full belly, a bee's nectar. */
  cargo: number;
}
const PART_AS: Partial<Record<Part, string>> = {
  beebox: 'hive',
  gate: 'fence',
  clock: 'wheel',
  den: 'hive',
  jobpost: 'post',
  table: 'stove',
  bridge: 'none',
};

export function createLab(layout: Layout = 'starter') {
  const [id, tier] = isLesson(layout) ? [LESSON_MEADOW[layout], 'none' as const] : LAYOUTS[layout];
  let lab = createRules(id, tier, layout === 'broken' ? (g) => g.part(7, 3, 'fence') : undefined);
  const tile = (x: number, z: number) => {
    const i = cell(x, z),
      t = lab.s.tiles[i],
      land = lab.run.land;
    const fixture = (PART_AS[t.part] ?? t.part) as string;
    return {
      surface: t.surface === 'soil' ? 'grass' : t.surface,
      cover: t.cover === 'hatch' ? 'roof' : t.cover,
      fixture,
      plant: t.plant === 'wheat' || t.plant === 'reeds' ? 'none' : t.plant,
      furrow: t.soil === 'churned',
      height: t.h,
      crop: t.plant === 'wheat' ? t.stage : -1,
      growth: t.grow,
      wet: land.water[i] === 1,
      damp: land.damp[i] === 1,
      shaded: land.light[i] !== LIGHT_SUN,
      lamplit: land.lamp[i] === 1,
      moss: hasMoss(t),
      flow: land.flow[i] >= 0 ? point(land.flow[i]) : null,
      ripe: ripe(t),
    } as const;
  };
  const gotBy = (by: string) => {
    const c = emptyCounts();
    for (const e of lab.s.events) if (e.kind === 'got' && e.by === by) c[e.item] += e.count;
    return c;
  };
  const view = {
    get mob() {
      const m = lab.s.actors.find((a) => a.kind === 'mossling' && a.at >= 0);
      return { x: m?.x ?? 0, z: m?.z ?? 0, state: m ? BEHAVIOR[m.mood] : ('searching' as Behavior) };
    },
    get hasMossling() {
      return lab.s.actors.some((a) => a.kind === 'mossling' && a.at >= 0);
    },
    get actors(): FieldActor[] {
      return lab.s.actors
        .filter((a) => a.kind !== 'mossling' && a.at >= 0)
        .map((a) => ({
          kind: (SPRITE as Record<string, string>)[a.kind] ?? a.kind,
          x: a.x,
          z: a.z,
          next: a.mood === 'go' ? 1 : -1,
          action: BEHAVIOR[a.mood],
          facing: 1,
          cargo: a.kind === 'dax' ? a.marks.length : a.kind === 'fox' || a.kind === 'bee' ? a.n : 0,
        }));
    },
    get drops() {
      return lab.s.goods.map((g) => ({ ...point(g.at), item: g.item, count: g.count, id: g.id }));
    },
    get totals() {
      return { produced: lab.s.made, hand: gotBy('hand'), chest: gotBy('chest'), kitchen: gotBy('table') };
    },
    stored: (x: number, z: number) => lab.s.stores[cell(x, z)] ?? emptyCounts(),
    tile,
    step: () => lab.step(),
    use(tool: Tool, x: number, z: number): string {
      const i = cell(x, z),
        t = lab.s.tiles[i];
      const st: Stroke =
        tool === 'gather'
          ? { tool: lab.s.goods.some((g) => g.at === i) ? 'pickup' : t.part === 'chest' ? 'take' : 'harvest', tiles: [i] }
          : tool === 'seed'
            ? { tool: 'sow', tiles: [i] }
            : tool === 'lower'
              ? { tool: 'deepen', tiles: [i] }
              : tool === 'carrot' || tool === 'hedge' || tool === 'flower' || tool === 'thistle'
                ? { tool: 'plant', plant: tool, tiles: [i] }
                : tool === 'dig' || tool === 'roof' || tool === 'stone' || tool === 'clear'
                  ? { tool, tiles: [i] }
                  : { tool: 'part', part: tool === 'hive' ? 'beebox' : (tool as Exclude<Part, 'none'>), tiles: [i] };
      if (tool === 'pusher' || tool === 'clapper') return 'This part comes in the second pass.';
      return lab.stroke(st) || 'Done.';
    },
    save: () => lab.save(),
    load(data: ReturnType<typeof lab.save>) {
      lab.load(data);
    },
    reset() {
      lab = createRules(id, tier);
    },
  };
  return view;
}

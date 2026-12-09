// Crops on the land (docs/round-nov29/farming-campaign.md 1.3, 1.4 and 5.4 S5). Inside the homestead the board of
// the farms system is the truth for what grows: wheat, carrot and sunroot (the lab's root crop) and the berry hedge
// live in its tiles and grow by the lab's rules, on damp soil in sun, on the day clock. This file is the seam: it
// finds a soil block's tile, sows, reaps and pulls on the board, keeps the can's and the rain's 180 s of damp on it,
// and shows the board's plants to the rest of the game as the crops system always has (`at`, `all`, `soil`).
//
// The board is the farms system's (src/game/farms). It is reached through `landOf(game)`, which is null until the
// farms system's first step and in a game with no farms system; then the old rules run everywhere.
import { blockId } from '../../content/blocks.ts';
import { crops as table, farming, type CropEntry } from '../content/crops.ts';
import type { CropState, Game, Stack } from '../api.sim.ts';
import { landOf } from '../farms/index.sim.ts';
import { splitSkip } from '../farms/land-system.sim.ts';
import type { Board } from '../farms/land.sim.ts';
import type { Plant, Tile } from '../farming-lab/board.sim.ts';
import { cutWheat, rootGrown, wheatYield } from '../farming-lab/crops.sim.ts';
import { giveInto } from '../farming-lab/goods.sim.ts';
import { FOX, WHEAT, steps } from '../farming-lab/numbers.sim.ts';
import { refresh } from '../farming-lab/state.sim.ts';

const TILLED = blockId('tilled_soil');

/** The board's damp list the can and the rain keep, beside each sprinkler's. */
export const CAN_DAMP = 'crops:can';

/** The board's plant for each crop. Sunroot is the lab's root crop too, told apart here. */
const PLANT_OF: Readonly<Record<string, Plant>> = { wheat: 'wheat', carrot: 'carrot', sunroot: 'carrot', berry_bush: 'hedge' };
const byId = new Map<string, CropEntry>(table.map((def) => [def.id, def]));
const WHEAT_DEF = byId.get('wheat')!;
const CARROT_DEF = byId.get('carrot')!;
const SUNROOT_DEF = byId.get('sunroot')!;
const HEDGE_DEF = byId.get('berry_bush')!;

/** A world column as one number, kept across a load whatever the board's bounds. */
const colKey = (x: number, z: number) => (x + 0x8000) * 0x10000 + (z + 0x8000);
const keyX = (k: number) => Math.floor(k / 0x10000) - 0x8000;
const keyZ = (k: number) => (k % 0x10000) - 0x8000;

/** A crop on the land as `all()` shows it. The same object for as long as the tile grows something. */
interface Shown {
  x: number;
  y: number;
  z: number;
  state: CropState;
  /** Its row of the crops table, as the old rules' records carry (replay tools read `def.id`). */
  def: CropEntry;
}
interface ShownSoil {
  x: number;
  y: number;
  z: number;
  wet: number;
}

export interface CropLandSave {
  /** Soil the can or the rain wet: world x, z, seconds left. */
  wet: [number, number, number][];
  /** Root crops on the land that are sunroot, not carrot: world x, z. */
  sunroot: [number, number][];
  /**
   * What grew on the land: x, y, z, crop, stage. The board itself is the farms system's save and comes back at its
   * first step; until then this is what `all()` and `at()` show, so a load shows the field at once.
   */
  shown?: [number, number, number, string, number][];
}

export interface CropLand {
  /** The board while it is there. */
  board(): Board | null;
  /** The tile of the land whose soil block is x, y, z, or -1 off the land, before the board is there, or at another height. */
  tileOf(x: number, y: number, z: number): number;
  /** The soil block's y for a tile: the top block of soil, the bed of a ditch. */
  soilY(b: Board, i: number): number;
  /** Writes the board's soil for a block the hoe just tilled. */
  tilled(x: number, y: number, z: number): void;
  /** Sows a seed's crop on the tile. False when the tile will not take it. */
  sow(i: number, def: CropEntry): boolean;
  /** The crop the board grows on the tile, as the crops table has it, or null. */
  defAt(i: number): CropEntry | null;
  /** The tile's crop state, kept up to date: the same object while the tile grows something. */
  at(i: number): CropState | null;
  /** Before the board is back after a load: the crop the save showed on this soil block, or null. */
  peek(x: number, y: number, z: number): CropState | null;
  /** Hand harvest of a ripe crop into the bag. False, with a toast, when the bag is full. */
  harvest(i: number): boolean;
  /** An arm's cut: the wheat lies on the board as a good. Returns what it cut, which is already on the board. */
  cut(i: number): readonly Stack[] | null;
  /** Pulls the crop out and puts its seed back in the bag. Stubble gives no seed. */
  pull(i: number): boolean;
  /** The soil block was broken or built over: the crop comes out and its seed goes back. */
  uproot(i: number): void;
  /** Wets the tile's soil for `seconds` (180, as the can does). False when the tile is not tilled soil. */
  wet(i: number, seconds?: number): boolean;
  /** Puts a crop the old rules grew onto the board: a save from before the land, or a seed sown before it was there. */
  adopt(i: number, def: CropEntry, stage: number, progress: number): boolean;
  /** One step: the rain, the can's water running out, and the lists brought up to date. */
  step(dt: number, raining: boolean): void;
  /** Skipped time: the can's water grows what it kept damp for as long as it lasts, then runs out (slept) or down. */
  skip(seconds: number, slept: boolean): void;
  /** Every crop on the land, and every soil block that is wet or planted. Kept by `step` and after every change. */
  shown(): readonly Shown[];
  shownSoil(): readonly ShownSoil[];
  save(): CropLandSave;
  load(save: CropLandSave | undefined): void;
}

export function createCropLand(game: Game): CropLand {
  const { world, events } = game;
  /** Seconds of water the can or the rain left on soil, by world column. */
  const canWet = new Map<number, number>();
  /** Root crops that are sunroot, by world column. */
  const sunroot = new Set<number>();
  /** What `all()` and `soil()` show of the land, by tile of the current board. */
  const shownAt = new Map<number, Shown>();
  const soilAt = new Map<number, ShownSoil>();
  const shownList: Shown[] = [];
  const soilList: ShownSoil[] = [];
  /** The save's crops, shown until the board is back. */
  const before: Shown[] = [];
  /** The board's soil tiles, for the rain. */
  const soilTiles: number[] = [];
  let last: Board | null = null;
  /**
   * The board's working-out (`land.derived`) the lists were last made against. Water, damp and shade change only
   * when it moves, so a step on which it did not looks at the busy tiles (every plant is one) and the can's soil
   * alone, not all 6,144 tiles.
   */
  let seenDerived = -1;
  /** An entry came or went from `shownAt` or `soilAt` since the lists were made. */
  let listsStale = true;
  /** Tiles to look at on the next step: the can's water ran out, or a block changed over the soil. Kept, never remade. */
  const touched: number[] = [];
  /** The time of day at the last step: where a skip starts. */
  let lastTime = game.clock.timeOfDay;
  /** The can's list on the board no longer matches `canWet`. */
  let canChanged = true;

  const board = (): Board | null => landOf(game)?.board() ?? null;

  const soilY = (b: Board, i: number) => {
    const t = b.run.s.tiles[i];
    return t.surface === 'ditch' ? t.h - 1 : t.h;
  };
  /** A tile that crops grow on: tilled soil on top, or the tilled bed of a ditch. */
  const plot = (b: Board, i: number) => {
    const t = b.run.s.tiles[i];
    return (t.surface === 'soil' || t.surface === 'ditch') && world.getBlock(b.colX(i), soilY(b, i), b.colZ(i)) === TILLED;
  };

  function tileOf(x: number, y: number, z: number): number {
    const b = board();
    if (!b) return -1;
    const i = b.index(x, z);
    return i >= 0 && soilY(b, i) === y ? i : -1;
  }

  function defOf(b: Board, i: number): CropEntry | null {
    const t = b.run.s.tiles[i];
    if (t.plant === 'wheat') return WHEAT_DEF;
    if (t.plant === 'hedge') return HEDGE_DEF;
    if (t.plant === 'carrot') return sunroot.has(colKey(b.colX(i), b.colZ(i))) ? SUNROOT_DEF : CARROT_DEF;
    return null;
  }

  /** A crop's stage as the crops table counts it, from the board's tile. */
  function stageOf(b: Board, t: Tile, def: CropEntry): number {
    const top = def.stages - 1;
    if (t.plant === 'wheat') return Math.min(top, t.stage);
    if (t.plant === 'hedge') return t.stage >= 1 ? top : 0;
    // A root crop is grown at stage 1; before that its steps of growth are the stages on the way.
    if (t.stage >= 1) return top;
    const step = steps(b.run.profile.rootStep) || 1;
    return Math.min(top - 1, Math.floor(t.grow / step));
  }

  /** Seconds of water the tile's soil shows: the can's, or 180 while a ditch or a sprinkler keeps it damp. */
  function wetOf(b: Board, i: number): number {
    const can = canWet.get(colKey(b.colX(i), b.colZ(i))) ?? 0;
    if (can > 0) return can;
    return b.run.land.damp[i] && !b.run.land.water[i] ? farming.waterSeconds : 0;
  }

  /** Brings one tile's shown crop and soil up to date, and sends `crop.grew` for a stage gained. */
  function show(b: Board, i: number, grew: boolean) {
    const t = b.run.s.tiles[i];
    const isPlot = t.surface === 'soil' || t.surface === 'ditch';
    const def = isPlot ? defOf(b, i) : null;
    const x = b.colX(i),
      z = b.colZ(i),
      y = soilY(b, i);
    let shown = shownAt.get(i);
    if (def) {
      const stage = stageOf(b, t, def);
      const wet = wetOf(b, i);
      if (!shown || shown.state.crop !== def.id || shown.y !== y) {
        shown = { x, y, z, def, state: { crop: def.id, stage, wet, ripe: stage === def.stages - 1 } };
        shownAt.set(i, shown);
        listsStale = true;
      } else {
        const was = shown.state.stage;
        shown.state.stage = stage;
        shown.state.ripe = stage === def.stages - 1;
        shown.state.wet = wet;
        if (grew && stage > was) events.emit('crop.grew', { x, y, z, crop: def.id, stage });
      }
    } else if (shown) {
      shownAt.delete(i);
      listsStale = true;
    }
    const wet = isPlot ? wetOf(b, i) : 0;
    let soil = soilAt.get(i);
    if (isPlot && (def || wet > 0) && world.getBlock(x, y, z) === TILLED) {
      if (!soil || soil.y !== y) {
        soil = { x, y, z, wet };
        soilAt.set(i, soil);
        listsStale = true;
      } else soil.wet = wet;
    } else if (soil) {
      soilAt.delete(i);
      listsStale = true;
    }
  }

  /** A tile whose crop or soil `show` keeps, or one it might start to: the test `showAll` makes of every tile. */
  function watched(b: Board, i: number): boolean {
    const t = b.run.s.tiles[i];
    if (t.plant !== 'none' || shownAt.has(i) || soilAt.has(i)) return true;
    return (t.surface === 'soil' || t.surface === 'ditch') && (b.run.land.damp[i] === 1 || canWet.has(colKey(b.colX(i), b.colZ(i))));
  }

  /** Every tile: the shown lists made again from the board. `grew` sends the events of stages gained. */
  function showAll(b: Board, grew: boolean) {
    const tiles = b.run.s.tiles;
    soilTiles.length = 0;
    for (let i = 0; i < tiles.length; i++) {
      if (tiles[i].surface === 'soil') soilTiles.push(i);
      if (watched(b, i)) show(b, i, grew);
    }
    touched.length = 0;
    seenDerived = b.run.land.derived;
    makeLists(b);
  }

  /**
   * One step's look when the board was not worked out again: only the tiles whose crop or soil can have changed.
   * A plant's tile is busy (board.sim.ts `isBusy`), and a rule that makes a tile busy lists it at once, so the busy
   * tiles hold every stage gained and every plant eaten, cut or washed out; the can's soil dries a little each step.
   * Anything else that changes a tile, the water or the damp works the board out again, and `showAll` runs.
   */
  function showChanged(b: Board) {
    const busy = b.run.land.busy;
    for (let k = 0; k < busy.length; k++) if (watched(b, busy[k])) show(b, busy[k], true);
    canBoard = b;
    canWet.forEach(showCan);
    for (let k = 0; k < touched.length; k++) show(b, touched[k], true);
    touched.length = 0;
    if (listsStale) makeLists(b);
  }
  let canBoard: Board | null = null;
  /** `canWet.forEach`'s callback, made once so a step allocates nothing. */
  const showCan = (_left: number, k: number) => {
    const b = canBoard!;
    const i = b.index(keyX(k), keyZ(k));
    if (i >= 0) show(b, i, true);
  };

  function makeLists(b: Board) {
    listsStale = false;
    shownList.length = 0;
    // A crop under standing water is the board's until the water goes: the cell over it is not open.
    shownAt.forEach((s, i) => {
      if (!b.run.land.water[i]) shownList.push(s);
    });
    soilList.length = 0;
    soilAt.forEach((s) => soilList.push(s));
  }

  let stepDt = 0;
  let dryBoard: Board | null = null;
  /** One step of the can's water running down. Deleting the entry being visited is safe in `Map.forEach`. */
  const dryCan = (left: number, k: number) => {
    if (left - stepDt > 0) {
      canWet.set(k, left - stepDt);
      return;
    }
    canWet.delete(k);
    canChanged = true;
    const i = dryBoard!.index(keyX(k), keyZ(k));
    if (i >= 0) touched.push(i);
  };

  /** Lays the can's damp on the board. Taking damp away works the board out again first, as a sprinkler's does. */
  function applyCan(b: Board) {
    const list: number[] = [];
    for (const k of canWet.keys()) {
      const i = b.index(keyX(k), keyZ(k));
      if (i >= 0) list.push(i);
    }
    const before = b.damp.get(CAN_DAMP);
    const removed = !!before && before.some((i) => !list.includes(i));
    if (list.length) b.damp.set(CAN_DAMP, list);
    else b.damp.delete(CAN_DAMP);
    const { tiles } = b.run.s;
    if (removed) b.run.dirty = true;
    // Added damp counts from the next step, as the board lays its damp lists after every step.
    else for (const i of list) if (tiles[i].surface === 'soil') b.run.land.damp[i] = 1;
    canChanged = false;
  }

  /**
   * Works the board out again and lays every damp list but the can's, so a skip reads the damp that lasts through
   * it. (The board's own skip works it out without the lists when it is dirty: farming-campaign.md 1.6.)
   */
  function settle(b: Board, withCan: boolean) {
    const run = b.run;
    refresh(run);
    for (const [id, list] of b.damp) {
      if (id === CAN_DAMP && !withCan) continue;
      for (const i of list) if (run.s.tiles[i].surface === 'soil') run.land.damp[i] = 1;
    }
  }

  /** Grows a tile's plant by steps of damp sun, as the board's skip does. */
  function growSun(b: Board, i: number, sun: number) {
    const run = b.run;
    const t = run.s.tiles[i];
    if (sun <= 0 || run.land.water[i] || run.land.shade[i]) return;
    if (t.plant === 'wheat') {
      const need = (t.sown ? steps(WHEAT.stepTime) : steps(WHEAT.stubbleRegrow / WHEAT.stages)) * run.cropScale;
      if (t.stage >= WHEAT.stages) return;
      t.grow += sun;
      while (t.stage < WHEAT.stages && t.grow >= need) {
        t.stage++;
        t.grow -= need;
      }
    } else if (t.plant === 'carrot') {
      if (t.stage === 0 && run.profile.rootSteps > 0 && (t.grow += sun) >= rootGrown(run)) Object.assign(t, { stage: 1, grow: 0 });
    } else if (t.plant === 'hedge') {
      if (t.stage === 0 && (t.grow += sun) >= steps(FOX.hedgeRegrow)) Object.assign(t, { stage: 1, grow: 0 });
    }
  }

  /** After a change by hand: the board works out its states at its next step, and the lists show the change now. */
  function changed(b: Board) {
    b.run.dirty = true;
    showAll(b, false);
  }

  function bagAdd(stacks: readonly Stack[], from: { x: number; y: number; z: number }): boolean {
    const bag = game.systems.inventory;
    for (let k = 0; k < stacks.length; k++) {
      const left = bag.add(stacks[k].id, stacks[k].count, from);
      if (left === 0) continue;
      if (left < stacks[k].count) bag.remove(stacks[k].id, stacks[k].count - left);
      for (let j = 0; j < k; j++) bag.remove(stacks[j].id, stacks[j].count);
      events.emit('toast', { text: 'Your bag is full.' });
      return false;
    }
    return true;
  }

  const api: CropLand = {
    board,
    tileOf,
    soilY,

    tilled(x, y, z) {
      const b = board();
      const i = b ? b.index(x, z) : -1;
      if (!b || i < 0) return;
      const t = b.run.s.tiles[i];
      // The sampler reads tilled soil as soil; the hoe sends no block event, so the board learns it here.
      if (t.surface === 'grass' && t.h === y) {
        b.sample(i, { h: t.h, surface: 'soil', cover: t.cover, part: t.part, face: t.face });
        changed(b);
      } else touched.push(i);
    },

    sow(i, def) {
      const b = board();
      if (!b || !plot(b, i)) return false;
      const { s, land } = b.run;
      const t = s.tiles[i];
      if (land.water[i] || t.part !== 'none') return false;
      const plant = PLANT_OF[def.id];
      if (!plant) return false;
      // Wheat may be sown over stubble, as the lab's sow stroke does; anything else wants bare soil.
      const stubble = t.plant === 'wheat' && !t.sown && t.stage < WHEAT.stages;
      if (t.plant !== 'none' && !(plant === 'wheat' && stubble)) return false;
      Object.assign(t, { plant, stage: 0, grow: 0, sown: plant === 'wheat' });
      if (t.soil === 'stubble') t.soil = 'plain';
      const k = colKey(b.colX(i), b.colZ(i));
      if (def.id === 'sunroot') sunroot.add(k);
      else sunroot.delete(k);
      changed(b);
      return true;
    },

    defAt(i) {
      const b = board();
      return b ? defOf(b, i) : null;
    },

    peek(x, y, z) {
      if (!before.length || board()) return null;
      for (const s of before) if (s.x === x && s.y === y && s.z === z) return s.state;
      return null;
    },

    at(i) {
      const b = board();
      if (!b) return null;
      show(b, i, false);
      return shownAt.get(i)?.state ?? null;
    },

    harvest(i) {
      const b = board();
      if (!b) return false;
      const run = b.run;
      const t = run.s.tiles[i];
      const def = defOf(b, i);
      if (!def) return false;
      const x = b.colX(i),
        z = b.colZ(i),
        y = soilY(b, i);
      if (stageOf(b, t, def) !== def.stages - 1) return false;
      const from = { x: x + 0.5, y: y + 1.5, z: z + 0.5 };
      if (t.plant === 'wheat') {
        // Sown wheat gives 2, stubble 1, and churned soil 1 more (lab 3.4). Cut by hand it leaves stubble.
        const count = wheatYield(t);
        if (!bagAdd([{ id: 'wheat', count }], from)) return false;
        const cut = cutWheat(run, i);
        // Made and got by hand on the board, so the field's flags count it. The game's bag holds it, not the lab's.
        giveInto(run, i, 'wheat', cut.count, 'wheat', cut.earned, 'hand');
        run.s.bag.wheat -= cut.count;
        game.flags.add('harvested.wheat', count);
      } else {
        if (!bagAdd(def.gives, from)) return false;
        // A hedge keeps fruiting; a root comes up.
        if (t.plant === 'hedge') Object.assign(t, { stage: 0, grow: 0 });
        else Object.assign(t, { plant: 'none', stage: 0, grow: 0, sown: false });
        for (const give of def.gives) game.flags.add(`harvested.${give.id}`, give.count);
      }
      if (game.random() < def.seedChance) game.systems.inventory.add(def.seed, 1, from);
      changed(b);
      events.emit('crop.harvested', { x, y, z, crop: def.id });
      return true;
    },

    cut(i) {
      const b = board();
      const farms = game.systems.farms;
      if (!b || !farms?.cut) return null;
      const t = b.run.s.tiles[i];
      if (t.plant !== 'wheat' || t.stage < WHEAT.stages) return null;
      const x = b.colX(i),
        z = b.colZ(i);
      // The farms system cuts it: the wheat lies on the board as a good, and its flags count the arm.
      const gave = farms.cut(x, z);
      if (!gave) return null;
      for (const give of gave) game.flags.add(`harvested.${give.id}`, give.count);
      changed(b);
      events.emit('crop.harvested', { x, y: soilY(b, i), z, crop: 'wheat' });
      // What it cut is on the board already: nothing is handed to the caller to drop.
      return [];
    },

    pull(i) {
      const b = board();
      if (!b) return false;
      const t = b.run.s.tiles[i];
      const def = defOf(b, i);
      if (!def) return false;
      // Stubble was never sown: it comes out with no seed.
      const seeded = t.plant !== 'wheat' || t.sown;
      if (seeded && game.systems.inventory.add(def.seed, 1) > 0) return false;
      Object.assign(t, { plant: 'none', stage: 0, grow: 0, sown: false });
      if (t.soil === 'stubble') t.soil = 'plain';
      sunroot.delete(colKey(b.colX(i), b.colZ(i)));
      changed(b);
      return true;
    },

    uproot(i) {
      const b = board();
      if (!b) return;
      const t = b.run.s.tiles[i];
      const def = defOf(b, i);
      const k = colKey(b.colX(i), b.colZ(i));
      if (canWet.delete(k)) canChanged = true;
      // The block over or in place of the soil changed: its soil may show no more.
      touched.push(i);
      if (!def) return;
      if (t.plant !== 'wheat' || t.sown) game.systems.inventory.add(def.seed, 1);
      Object.assign(t, { plant: 'none', stage: 0, grow: 0, sown: false, soil: 'plain' });
      sunroot.delete(k);
      changed(b);
    },

    wet(i, seconds = farming.waterSeconds) {
      const b = board();
      // The can wets soil only (1.3): the board lays no damp of the can on a ditch's bed or on stone.
      if (!b || b.run.s.tiles[i].surface !== 'soil' || !plot(b, i)) return false;
      if (seconds <= 0) return true;
      const k = colKey(b.colX(i), b.colZ(i));
      if (!canWet.has(k)) canChanged = true;
      canWet.set(k, Math.max(canWet.get(k) ?? 0, Math.min(farming.waterSeconds, seconds)));
      if (canChanged) applyCan(b);
      show(b, i, false);
      return true;
    },

    adopt(i, def, stage, progress) {
      const b = board();
      if (!b || !api.sow(i, def)) return false;
      const run = b.run;
      const t = run.s.tiles[i];
      // The old stages are kept; the time toward the next one is carried at the board's pace.
      if (t.plant === 'wheat') {
        t.stage = Math.min(WHEAT.stages, stage);
        t.grow = t.stage < WHEAT.stages ? Math.round((progress / def.secondsPerStage) * steps(WHEAT.stepTime) * run.cropScale) : 0;
      } else if (stage >= def.stages - 1) Object.assign(t, { stage: 1, grow: 0 });
      else if (t.plant === 'carrot') t.grow = Math.round(((stage + progress / def.secondsPerStage) / (def.stages - 1)) * rootGrown(run));
      changed(b);
      return true;
    },

    step(dt, raining) {
      const b = board();
      lastTime = game.clock.timeOfDay;
      if (!b) return;
      if (b !== last) {
        last = b;
        before.length = 0;
        shownAt.clear();
        soilAt.clear();
        canChanged = true;
        showAll(b, false);
      }
      // Rain wets soil under open sky only, never stone, so it grows no moss (1.3).
      if (raining)
        for (const i of soilTiles) {
          const t = b.run.s.tiles[i];
          if (t.cover !== 'none' || t.surface !== 'soil') continue;
          const k = colKey(b.colX(i), b.colZ(i));
          if (!canWet.has(k)) canChanged = true;
          canWet.set(k, farming.waterSeconds);
        }
      stepDt = dt;
      dryBoard = b;
      canWet.forEach(dryCan);
      if (canChanged) applyCan(b);
      if (b.run.land.derived !== seenDerived) showAll(b, true);
      else showChanged(b);
    },

    skip(seconds, slept) {
      const b = board();
      if (!b || seconds <= 0) return;
      // Without the can's list, the board's own skip grows what a ditch or a sprinkler keeps damp. The can's soil
      // grows here, for the light of as long as its water lasts.
      settle(b, false);
      const { land } = b.run;
      for (const [k, left] of canWet) {
        const i = b.index(keyX(k), keyZ(k));
        if (i < 0 || land.damp[i] || b.run.s.tiles[i].surface !== 'soil') continue;
        growSun(b, i, steps(splitSkip(lastTime, Math.min(left, seconds)).light));
      }
      for (const [k, left] of canWet) {
        // A night's sleep dries the can's water by morning; a wait leaves what is left.
        if (!slept && left > seconds) canWet.set(k, left - seconds);
        else canWet.delete(k);
      }
      // The list goes back on the board after its skip (it lays every list once it has stepped the time).
      const list: number[] = [];
      for (const k of canWet.keys()) {
        const i = b.index(keyX(k), keyZ(k));
        if (i >= 0) list.push(i);
      }
      if (list.length) b.damp.set(CAN_DAMP, list);
      else b.damp.delete(CAN_DAMP);
      canChanged = false;
    },

    shown: () => (board() || !before.length ? shownList : before),
    shownSoil: () => soilList,

    save() {
      return {
        wet: [...canWet].map(([k, left]): [number, number, number] => [keyX(k), keyZ(k), left]),
        sunroot: [...sunroot].map((k): [number, number] => [keyX(k), keyZ(k)]),
        shown: (board() ? shownList : before).map((s): [number, number, number, string, number] => [s.x, s.y, s.z, s.state.crop, s.state.stage]),
      };
    },

    load(save) {
      canWet.clear();
      sunroot.clear();
      shownAt.clear();
      soilAt.clear();
      shownList.length = 0;
      soilList.length = 0;
      last = null;
      seenDerived = -1;
      touched.length = 0;
      canChanged = true;
      for (const [x, z, left] of save?.wet ?? []) canWet.set(colKey(x, z), left);
      for (const [x, z] of save?.sunroot ?? []) sunroot.add(colKey(x, z));
      before.length = 0;
      for (const [x, y, z, crop, stage] of save?.shown ?? []) {
        const def = byId.get(crop);
        if (!def) continue;
        const wet = canWet.get(colKey(x, z)) ?? 0;
        before.push({ x, y, z, def, state: { crop, stage, wet, ripe: stage === def.stages - 1 } });
      }
    },
  };
  return api;
}

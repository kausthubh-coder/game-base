// Farming: tilled soil, water, and crops that grow in wet soil. The hoe, seeds, the can and the harvest
// click all come in through one handler on the actions system.
//
// On the land (the homestead's board, docs/round-nov29/farming-campaign.md 1.3 and 5.4 S5) every call reads and
// writes the board through land.sim.ts, and crops grow by the Farming Lab's rules on the day clock. Off the land the
// rules below run as they always have.
import { AIR, blockId } from '../../content/blocks.ts';
import { crops as table, farming, type CropEntry } from '../content/crops.ts';
import type { CropState, CropsApi, Game, ItemId, SimSystem, UseContext } from '../api.sim.ts';
import type { Kernel } from '../kernel.sim.ts';
import { createCropLand, type CropLandSave } from './land.sim.ts';

const GRASS = blockId('grass');
const DIRT = blockId('dirt');
const TILLED = blockId('tilled_soil');

/** Steps of 0.05 seconds do not add up to exactly 45, so a stage is reached within this much. */
const EPSILON = 1e-6;

/** Item ids for the tools, used when the items system does not say what kind of tool an item is. */
const TOOLS: Record<string, string> = { hoe: 'hoe', watering_can: 'can' };

interface Planted {
  x: number;
  y: number;
  z: number;
  /** What the outside sees. The same object for the crop's whole life. */
  state: CropState;
  def: CropEntry;
  /** Seconds grown toward the next stage. */
  progress: number;
}

/** One block of tilled soil that is wet, planted or both. Coordinates are the soil block. */
interface Soil {
  x: number;
  y: number;
  z: number;
  wet: number;
  /** How fast a crop grows in it, 0 to 1: 1 from the can, rain or a ditch, a slow sprinkler's speed from one. */
  rate: number;
  /** A ditch beside it or a sprinkler over it keeps it wet through the night. */
  kept: boolean;
  crop: Planted | null;
}

interface CropsSave {
  /** x, y, z, crop id, stage, progress, seconds of water. */
  crops: [number, number, number, string, number, number, number][];
  /** Wet soil with nothing planted: x, y, z, seconds of water. */
  soil: [number, number, number, number][];
  /** On the land the board saves the crops; this is the can's water and which roots are sunroot. */
  land?: CropLandSave;
}

export interface Crops {
  api: CropsApi;
  system: SimSystem;
  /** The click handler. The system adds it to `game.systems.actions` on its first step. */
  use(context: UseContext): boolean;
}

export function createCrops(game: Game): Crops {
  const { world, events } = game;
  const bySeed = new Map<ItemId, CropEntry>(table.map((def) => [def.seed, def]));
  const byId = new Map<string, CropEntry>(table.map((def) => [def.id, def]));

  const soils = new Map<string, Soil>();
  // The same records as arrays, so a step and all() allocate nothing.
  const soilList: Soil[] = [];
  const planted: Planted[] = [];
  let wired = false;
  let check = 0;
  const land = createCropLand(game);
  /** What `all()` and `soil()` give: the old rules' crops and soil, then the land's. Filled again on each call. */
  const allList: { x: number; y: number; z: number; state: CropState }[] = [];
  const soilOut: { readonly x: number; readonly y: number; readonly z: number; readonly wet: number }[] = [];
  /** The board the old rules' crops on the land were last moved onto. */
  let adoptedBy: unknown = null;

  /** True when the column is on the land and the board is there: then the board grows what is planted in it. */
  const onLand = (x: number, z: number): boolean => {
    const b = land.board();
    return !!b && b.index(x, z) >= 0;
  };

  const keyOf = (x: number, y: number, z: number): string => `${x},${y},${z}`;

  function soilAt(x: number, y: number, z: number): Soil {
    const key = keyOf(x, y, z);
    let soil = soils.get(key);
    if (!soil) {
      soil = { x, y, z, wet: 0, rate: 1, kept: false, crop: null };
      soils.set(key, soil);
      soilList.push(soil);
    }
    return soil;
  }

  function forget(soil: Soil): void {
    soils.delete(keyOf(soil.x, soil.y, soil.z));
    const i = soilList.indexOf(soil);
    soilList[i] = soilList[soilList.length - 1];
    soilList.pop();
  }

  function unplant(soil: Soil): void {
    const crop = soil.crop;
    if (!crop) return;
    planted.splice(planted.indexOf(crop), 1);
    soil.crop = null;
  }

  function wetSoil(x: number, y: number, z: number): Soil {
    const soil = soilAt(x, y, z);
    soil.wet = farming.waterSeconds;
    soil.rate = 1;
    if (soil.crop) soil.crop.state.wet = soil.wet;
    return soil;
  }

  function grow(crop: Planted, stages: number): void {
    const last = crop.def.stages - 1;
    crop.state.stage = Math.min(last, crop.state.stage + stages);
    crop.state.ripe = crop.state.stage === last;
    if (crop.state.ripe) crop.progress = 0;
    events.emit('crop.grew', { x: crop.x, y: crop.y, z: crop.z, crop: crop.def.id, stage: crop.state.stage });
  }

  /** A hedge that was picked, or a crop an arm cut and planted again: it starts from its first stage. */
  function regrow(crop: Planted): void {
    crop.state.stage = 0;
    crop.state.ripe = crop.def.stages <= 1;
    crop.progress = 0;
  }

  /** Grows a crop by this many seconds of wet soil. */
  function growFor(crop: Planted, seconds: number): void {
    if (crop.state.ripe || seconds <= 0) return;
    crop.progress += seconds;
    let stages = 0;
    while (crop.progress + EPSILON >= crop.def.secondsPerStage && crop.state.stage + stages < crop.def.stages - 1) {
      crop.progress -= crop.def.secondsPerStage;
      stages++;
    }
    crop.progress = Math.max(0, crop.progress);
    if (stages > 0) grow(crop, stages);
  }

  const WATER = blockId('water');
  /** Soil with water beside it on the same level: a ditch, a stream, the pond. */
  const besideWater = (x: number, y: number, z: number): boolean =>
    world.getBlock(x + 1, y, z) === WATER || world.getBlock(x - 1, y, z) === WATER || world.getBlock(x, y, z + 1) === WATER || world.getBlock(x, y, z - 1) === WATER;

  /** Keeps wet every planted block beside water or under a working sprinkler, at the sprinkler's speed. */
  function waterFromMachines(): void {
    const machines = game.systems.machines;
    for (let i = 0; i < planted.length; i++) {
      const crop = planted[i];
      const soil = soils.get(keyOf(crop.x, crop.y, crop.z));
      if (!soil) continue;
      const strength = besideWater(crop.x, crop.y, crop.z) ? 1 : (machines?.sprinkled(crop.x, crop.y, crop.z) ?? 0);
      soil.kept = strength > 0;
      if (strength <= 0) continue;
      soil.wet = farming.waterSeconds;
      soil.rate = strength;
      crop.state.wet = soil.wet;
    }
  }

  /** Pulls a crop out of soil that was broken or built over. The seed goes back to the bag. */
  function uproot(soil: Soil): void {
    const crop = soil.crop;
    if (!crop) return;
    unplant(soil);
    game.systems.inventory.add(crop.def.seed, 1);
  }

  const api: CropsApi = {
    defs: () => table,

    till(x, y, z) {
      const id = world.getBlock(x, y, z);
      if (id !== GRASS && id !== DIRT) return false;
      if (game.systems.region?.isProtected(x, y, z)) return false;
      world.setBlock(x, y, z, TILLED);
      if (onLand(x, z)) land.tilled(x, y, z);
      events.emit('soil.tilled', { x, y, z });
      return true;
    },

    plant(x, y, z, seed) {
      const def = bySeed.get(seed);
      if (!def || world.getBlock(x, y, z) !== TILLED || world.getBlock(x, y + 1, z) !== AIR) return false;
      if (game.systems.placeables?.at(x, y + 1, z)) return false;
      if (onLand(x, z)) {
        const i = land.tileOf(x, y, z);
        if (i < 0 || !land.sow(i, def)) return false;
        events.emit('crop.planted', { x, y, z, crop: def.id });
        return true;
      }
      const soil = soilAt(x, y, z);
      if (soil.crop) return false;
      soil.crop = { x, y, z, def, progress: 0, state: { crop: def.id, stage: 0, wet: soil.wet, ripe: def.stages <= 1 } };
      planted.push(soil.crop);
      // Seed beside a ditch or under a sprinkler is wet from the next step.
      check = 0;
      events.emit('crop.planted', { x, y, z, crop: def.id });
      return true;
    },

    water(x, y, z) {
      if (world.getBlock(x, y, z) !== TILLED) return false;
      // One event for one use of the can. It names the soil that was aimed at, or a watered crop beside it when
      // that soil is bare, so a listener that asks which crop was watered gets an answer.
      let ex = x, ez = z, onCrop = false;
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          if (world.getBlock(x + dx, y, z + dz) !== TILLED) continue;
          let crop: boolean;
          if (onLand(x + dx, z + dz)) {
            const i = land.tileOf(x + dx, y, z + dz);
            if (i < 0 || !land.wet(i)) continue;
            crop = land.at(i) !== null;
          } else crop = wetSoil(x + dx, y, z + dz).crop !== null;
          if (!crop || (onCrop && (dx !== 0 || dz !== 0))) continue;
          ex = x + dx;
          ez = z + dz;
          onCrop = true;
        }
      }
      events.emit('crop.watered', { x: ex, y, z: ez });
      return true;
    },

    harvest(x, y, z) {
      const i = land.tileOf(x, y, z);
      if (i >= 0 && land.at(i)) return land.harvest(i);
      const soil = soils.get(keyOf(x, y, z));
      const crop = soil?.crop;
      if (!soil || !crop || !crop.state.ripe) return false;
      const bag = game.systems.inventory;
      const from = { x: x + 0.5, y: y + 1.5, z: z + 0.5 };
      for (let i = 0; i < crop.def.gives.length; i++) {
        const give = crop.def.gives[i];
        const left = bag.add(give.id, give.count, from);
        if (left === 0) continue;
        // No room: take back what went in and leave the crop standing.
        if (left < give.count) bag.remove(give.id, give.count - left);
        for (let j = 0; j < i; j++) bag.remove(crop.def.gives[j].id, crop.def.gives[j].count);
        events.emit('toast', { text: 'Your bag is full.' });
        return false;
      }
      if (game.random() < crop.def.seedChance) bag.add(crop.def.seed, 1, from);
      if (crop.def.keeps) regrow(crop);
      else unplant(soil);
      if (!soil.crop && soil.wet <= 0) forget(soil);
      for (const give of crop.def.gives) game.flags.add(`harvested.${give.id}`, give.count);
      events.emit('crop.harvested', { x, y, z, crop: crop.def.id });
      return true;
    },

    at(x, y, z) {
      const i = land.tileOf(x, y, z);
      return (i >= 0 ? land.at(i) : land.peek(x, y, z)) ?? soils.get(keyOf(x, y, z))?.crop?.state ?? null;
    },
    all() {
      let count = 0;
      for (let i = 0; i < planted.length; i++) allList[count++] = planted[i];
      const shown = land.shown();
      for (let i = 0; i < shown.length; i++) allList[count++] = shown[i];
      allList.length = count;
      return allList;
    },

    soil() {
      let count = 0;
      for (let i = 0; i < soilList.length; i++) soilOut[count++] = soilList[i];
      const shown = land.shownSoil();
      for (let i = 0; i < shown.length; i++) soilOut[count++] = shown[i];
      soilOut.length = count;
      return soilOut;
    },

    wet(x, y, z) {
      if (world.getBlock(x, y, z) !== TILLED) return false;
      if (onLand(x, z)) {
        const i = land.tileOf(x, y, z);
        return i >= 0 && land.wet(i);
      }
      wetSoil(x, y, z);
      return true;
    },

    cut(x, y, z) {
      // On the land the cut wheat lies on the board as a good, so nothing comes back to drop.
      const i = land.tileOf(x, y, z);
      if (i >= 0 && land.at(i)) return land.cut(i);
      const soil = soils.get(keyOf(x, y, z));
      const crop = soil?.crop;
      if (!soil || !crop || !crop.state.ripe) return null;
      const gave = crop.def.gives.map((give) => ({ id: give.id, count: give.count }));
      if (game.random() < crop.def.seedChance) gave.push({ id: crop.def.seed, count: 1 });
      for (const give of crop.def.gives) game.flags.add(`harvested.${give.id}`, give.count);
      // The arm plants the seed again where it cut.
      regrow(crop);
      events.emit('crop.harvested', { x, y, z, crop: crop.def.id });
      return gave;
    },

    pull(x, y, z) {
      const i = land.tileOf(x, y, z);
      if (i >= 0 && land.at(i)) return land.pull(i);
      const soil = soils.get(keyOf(x, y, z));
      const crop = soil?.crop;
      // The seed goes back first: a crop whose seed has no room in the bag stays in the ground.
      if (!soil || !crop || game.systems.inventory.add(crop.def.seed, 1) > 0) return false;
      unplant(soil);
      if (soil.wet <= 0) forget(soil);
      return true;
    },
  };

  /** The tool kind of a held item, from the items system when it is there. */
  function toolOf(id: ItemId): string | undefined {
    return game.systems.items?.get(id)?.tool?.kind ?? TOOLS[id];
  }

  function use(context: UseContext): boolean {
    const hit = context.hit;
    if (!hit) return false;

    if (context.button === 'primary') {
      // The pointer lands on the soil, or on a block beside the crop with the crop in front of it.
      for (const [cx, cy, cz] of [[hit.x, hit.y, hit.z], [hit.x + hit.nx, hit.y + hit.ny - 1, hit.z + hit.nz]]) {
        const i = land.tileOf(cx, cy, cz);
        const state = i >= 0 ? land.at(i) : null;
        if (!state) continue;
        if (!state.ripe) return false;
        api.harvest(cx, cy, cz);
        return true;
      }
      let soil = soils.get(keyOf(hit.x, hit.y, hit.z));
      if (!soil?.crop) soil = soils.get(keyOf(hit.x + hit.nx, hit.y + hit.ny - 1, hit.z + hit.nz));
      if (!soil?.crop?.state.ripe) return false;
      api.harvest(soil.x, soil.y, soil.z);
      return true;
    }

    const held = context.held;
    if (!held) return false;
    const block = world.getBlock(hit.x, hit.y, hit.z);
    const tool = toolOf(held.id);
    if (tool === 'hoe') return api.till(hit.x, hit.y, hit.z);
    if (block !== TILLED) return false;
    if (tool === 'can') return api.water(hit.x, hit.y, hit.z);
    if (bySeed.has(held.id)) {
      if (api.plant(hit.x, hit.y, hit.z, held.id)) game.systems.inventory.remove(held.id, 1);
      return true;
    }
    return false;
  }

  events.on('block.broken', ({ x, y, z }) => {
    const i = land.tileOf(x, y, z);
    if (i >= 0) land.uproot(i);
    const soil = soils.get(keyOf(x, y, z));
    if (!soil) return;
    uproot(soil);
    forget(soil);
  });

  events.on('block.placed', ({ x, y, z, id }) => {
    // A block where the soil was, or a block on top of the crop.
    const there = land.tileOf(x, y, z);
    if (there >= 0 && id !== TILLED) land.uproot(there);
    const under = land.tileOf(x, y - 1, z);
    if (under >= 0 && id !== AIR && land.at(under)) land.uproot(under);
    const here = soils.get(keyOf(x, y, z));
    if (here && id !== TILLED) {
      uproot(here);
      forget(here);
    }
    const below = soils.get(keyOf(x, y - 1, z));
    if (below?.crop && id !== AIR) {
      uproot(below);
      if (below.wet <= 0) forget(below);
    }
  });

  // Skipped time grows kept soil throughout, and can-watered soil for as long as its water lasts.
  // Sleep dries the remaining can water by morning; waiting during the day retains what is left.
  function catchUp(skipped: number, slept: boolean): void {
    waterFromMachines();
    for (let i = soilList.length - 1; i >= 0; i--) {
      const soil = soilList[i];
      const crop = soil.crop;
      if (crop) growFor(crop, (soil.kept ? skipped : Math.min(soil.wet, skipped)) * soil.rate);
      if (!soil.kept) soil.wet = slept ? 0 : Math.max(0, soil.wet - skipped);
      if (crop) crop.state.wet = soil.wet;
      else if (soil.wet <= 0) forget(soil);
    }
  }
  // On the land the can's water grows for the light of as long as it lasts; the board's own skip grows the rest.
  // This runs before the farms system hears the skip, as crops are installed first.
  events.on('slept', ({ skipped }) => {
    catchUp(skipped, true);
    land.skip(skipped, true);
  });
  events.on('waited', ({ skipped }) => {
    catchUp(skipped, false);
    land.skip(skipped, false);
  });

  /**
   * Crops the old rules hold inside the land go onto the board once it is there: a save from before the land, or
   * a seed sown before the farms system's first step. A column the board cannot take keeps the old rules.
   */
  function adopt(): void {
    const b = land.board();
    if (!b || b === adoptedBy) return;
    adoptedBy = b;
    for (let k = soilList.length - 1; k >= 0; k--) {
      const soil = soilList[k];
      if (b.index(soil.x, soil.z) < 0) continue;
      const i = land.tileOf(soil.x, soil.y, soil.z);
      if (i < 0) continue;
      const crop = soil.crop;
      if (crop && !land.adopt(i, crop.def, crop.state.stage, crop.progress)) continue;
      land.wet(i, soil.wet);
      unplant(soil);
      forget(soil);
    }
  }

  const system: SimSystem = {
    step(dt) {
      if (!wired && game.systems.actions) {
        game.systems.actions.addHandler(use);
        wired = true;
      }
      adopt();
      check -= dt;
      if (check <= 0) {
        check = farming.waterCheck;
        waterFromMachines();
      }
      const raining = game.ambient.rain > farming.rainWaters;
      land.step(dt, raining);
      for (let i = soilList.length - 1; i >= 0; i--) {
        const soil = soilList[i];
        if (raining && world.openSky(soil.x, soil.y + 1, soil.z)) {
          soil.wet = farming.waterSeconds;
          soil.rate = 1;
        }
        const crop = soil.crop;
        if (soil.wet > 0) {
          if (crop && !crop.state.ripe) {
            crop.progress += dt * soil.rate;
            if (crop.progress + EPSILON >= crop.def.secondsPerStage) {
              crop.progress = Math.max(0, crop.progress - crop.def.secondsPerStage);
              grow(crop, 1);
            }
          }
          soil.wet = Math.max(0, soil.wet - dt);
        }
        if (crop) crop.state.wet = soil.wet;
        else if (soil.wet <= 0) forget(soil);
      }
    },

    save(): CropsSave {
      const out: CropsSave = { crops: [], soil: [], land: land.save() };
      for (const soil of soilList) {
        const crop = soil.crop;
        if (crop) out.crops.push([soil.x, soil.y, soil.z, crop.def.id, crop.state.stage, crop.progress, soil.wet]);
        else out.soil.push([soil.x, soil.y, soil.z, soil.wet]);
      }
      return out;
    },

    load(data) {
      const save = data as Partial<CropsSave> | null;
      soils.clear();
      soilList.length = 0;
      planted.length = 0;
      adoptedBy = null;
      land.load(save?.land);
      for (const [x, y, z, wet] of save?.soil ?? []) soilAt(x, y, z).wet = wet;
      for (const [x, y, z, id, stage, progress, wet] of save?.crops ?? []) {
        const def = byId.get(id);
        if (!def) continue;
        const soil = soilAt(x, y, z);
        soil.wet = wet;
        soil.crop = { x, y, z, def, progress, state: { crop: id, stage, wet, ripe: stage >= def.stages - 1 } };
        planted.push(soil.crop);
      }
    },
  };

  return { api, system, use };
}

export function install(kernel: Kernel): void {
  const crops = createCrops(kernel.game);
  kernel.add('crops', crops.api, crops.system);
}

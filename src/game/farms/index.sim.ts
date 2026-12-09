// Farms: the land and its farms (docs/round-nov29/farming-campaign.md). Two halves, one system:
//
// - The land (land-system.sim.ts): one board of the Farming Lab's tiles over the homestead, on which the lab's
//   rules run as they are. Creatures, loose goods, ditch water and moss live there; farms are found by counting
//   the goods; the flags of section 2.1 and the events `good.made`, `good.got` and `creature.gave` come from it.
// - The old reader (legacy.sim.ts): each farm read off the ground by its old rule, with its rate, Give or Take,
//   the field book's facts and the quest steps the old rules finish. It stays until the quests (S3) and the
//   Heartstone (S7) read the new flags, so nothing that reads a FarmView breaks in between.
//
// Each FarmView is the old reader's, with the land's best farm of that id laid over it: a farm living on the
// land is living, and `farm.<id>.living` is written from the merged view.
import { FLAG } from '../content/flags.ts';
import { FARM_IDS, type FarmId } from '../content/ids.ts';
import { FARMLAND, type LandBounds } from '../content/farmland.ts';
import type { FarmView, FarmsApi, Game, SimSystem } from '../api.sim.ts';
import type { Kernel } from '../kernel.sim.ts';
import { createLandSystem, type LandSystem, type LandSystemSave } from './land-system.sim.ts';
import { createLegacyFarms, type FarmsSave } from './legacy.sim.ts';

export { farmOfPage } from './legacy.sim.ts';

export interface FarmsSaveV2 {
  version: 2;
  legacy: FarmsSave;
  land: LandSystemSave | null;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** The land of each game, for tests, the scenario and the debug door. */
const LANDS = new WeakMap<Game, LandSystem>();
export const landOf = (game: Game): LandSystem | undefined => LANDS.get(game);

export function createFarms(game: Game, bounds: LandBounds = FARMLAND): { api: FarmsApi; system: SimSystem; land: LandSystem } {
  const legacy = createLegacyFarms(game);
  const land = createLandSystem(game, bounds);
  const { flags } = game;
  LANDS.set(game, land);
  /** The living value last worked out for each farm id. */
  const living = new Map<FarmId, boolean>();

  /** Lays the land's best farm of each id over the old reader's view, and writes the living flag. */
  function merge(view: FarmView) {
    const best = land.best(view.id);
    // On the land only the land's count says a farm lives (farming-campaign.md 1.8): the old reader would call one
    // fence by the pond a living Mossling pen, and set `farm.moss.living` before a stone was ever wet.
    if (!best && view.living && view.at && land.api.inside(Math.floor(view.at.x), Math.floor(view.at.z))) view.living = false;
    if (best) {
      view.living = true;
      view.built = view.built || flags.is(FLAG.farmBuilt(view.id));
      if (!view.at) {
        const b = land.board();
        const i = b ? b.index(best.origin.x, best.origin.z) : -1;
        view.at = { x: best.origin.x + 0.5, y: b && i >= 0 ? b.run.s.tiles[i].h + 1 : 0, z: best.origin.z + 0.5 };
      }
      if (!view.tag) view.tag = `${round1(best.perMinute)} a minute`;
      if (!view.sub) view.sub = `${best.pips} ${best.pips === 1 ? 'pip' : 'pips'}${best.handsFree ? ', hands-free' : ''}`;
    }
    // Written only when the merged value changes, so a flag a quest skip set stays until the farm itself changes.
    const flag = FLAG.farmLiving(view.id);
    const was = living.get(view.id);
    living.set(view.id, view.living);
    if (was === undefined ? view.living && flags.get(flag) === undefined : was !== view.living) flags.set(flag, view.living);
  }

  const api: FarmsApi = {
    ...land.api,
    all: () => legacy.api.all(),
    get: (id: FarmId) => legacy.api.get(id),
    setMode: legacy.api.setMode,
  };

  const system: SimSystem = {
    step(dt) {
      legacy.system.step?.(dt);
      land.step(dt);
      for (const id of FARM_IDS) {
        const view = legacy.api.get(id);
        if (view) merge(view);
      }
    },
    save(): FarmsSaveV2 {
      return { version: 2, legacy: legacy.system.save?.() as FarmsSave, land: land.save() };
    },
    load(data) {
      const save = data as Partial<FarmsSaveV2> | Partial<FarmsSave> | null;
      living.clear();
      if (save && save.version === 2) {
        legacy.system.load?.((save as FarmsSaveV2).legacy);
        land.load((save as FarmsSaveV2).land);
      } else {
        // A save from before the land: the old farms come back, and the land is sampled as it stands.
        legacy.system.load?.(save);
        land.load(null);
      }
    },
  };
  return { api, system, land };
}

export function install(kernel: Kernel): void {
  const { api, system } = createFarms(kernel.game);
  kernel.add('farms', api, system);
}

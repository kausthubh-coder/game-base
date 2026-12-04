// The meadow's scatter, the working homestead, and the city buildings seen from Saltgate and across the valley.
import { PROPS, propDef } from '../../content/props.ts';
import { buildWith } from './build-one.ts';
import type { PropBuilder } from './builders/index.ts';
import * as plants from './builders/plants.ts';
import * as ground from './builders/ground.ts';
import * as wilds from './builders/wilds.ts';
import * as stations from './builders/stations.ts';
import * as clutter from './builders/clutter.ts';
import { awning, bench, chimney, door, fence, gate, lampPost, sign, signpost, stall, townWindow, well } from './builders/town.ts';
import { pastureFence, footbridge, mossStump, wildflowers, hayBale, harvestStall } from './builders/valley.ts';
import { highRoadArch, roadStair, roadPylon, fallenSpan } from './builders/group-1.ts';
import { terraceWall, terraceStair, oldGate, colossus, giantRoot } from './builders/group-2.ts';
import { shrine, waystone, standingStones } from './builders/group-3.ts';
import { pumpHouse, weir, oldMill, jetty } from './builders/group-4.ts';
import { heartstone, hallLamp, homeBench, homeChair } from './builders/hall-hearth.ts';
import { homeBedroll, homeTent, homeFire } from './builders/home-camp.ts';
import { cityCottage, cityFamilyHouse, cityLongHouse, cityTallHouse, cityMerchantRowHouse, cityCornerShop, cityBakery, cityGuildLodge, cityWorkshop, cityGranary, cityWarehouse, cityLampHouse, cityWheelwrightYard, cityTownMill, cityCivicHall, cityCourtyardTenement } from './builders/city-buildings.ts';
import { campfire, tent } from './builders/camp.ts';
import { dawnDome, orderPump, orderEngine, watchPost } from './builders/group-5.ts';

const ready: Record<string, PropBuilder> = {
  ...plants, ...ground, ...wilds, ...stations, ...clutter,
  campfire, tent, homeTent, homeFire, homeBedroll, heartstone, hallLamp, homeBench, homeChair,
  awning, bench, chimney, door, fence, gate, lampPost, sign, signpost, stall, window: townWindow, well,
  pastureFence, footbridge, mossStump, wildflowers, hayBale, harvestStall,
  highRoadArch, roadStair, roadPylon, fallenSpan, terraceWall, terraceStair, oldGate, colossus, giantRoot,
  shrine, waystone, standingStones, pumpHouse, weir, oldMill, jetty, dawnDome, orderPump, orderEngine, watchPost,
  cityCottage, cityFamilyHouse, cityLongHouse, cityTallHouse, cityMerchantRowHouse, cityCornerShop, cityBakery,
  cityGuildLodge, cityWorkshop, cityGranary, cityWarehouse, cityLampHouse, cityWheelwrightYard, cityTownMill,
  cityCivicHall, cityCourtyardTenement,
};
export const buildProp = buildWith(ready);

type Load = () => Promise<Record<string, unknown>>;
const groups = new Map<string, Load>();
function group(names: string, load: Load) {
  for (const name of names.split(' ')) groups.set(name, load);
}

group('oak birch pine', () => import('./builders/trees.ts'));
group('banner lantern stringLights bunting brazier planter noticeBoard rootFountain elderOak', () => import('./builders/hollowmere.ts'));
group('shutDoor gateArch muralSlab ruinPillar plinth', () => import('./builders/ruin.ts'));
group('rockArch boulders fallenGiant stiltHut boardwalk', () => import('./builders/group-8.ts'));
group('galleryMouth caveMouth vaultRoots crystals', () => import('./builders/group-7.ts'));
group('sunkTower forestStair muralWall deadCottage colonnade', () => import('./builders/group-6.ts'));
group('rigLamp rigLampSpent rigSnare rigSnareSpent rigPlate rigPlateSpent rigChannel rigChannelSpent', () => import('./builders/rigs.ts'));
group('homeCarryingChest homeBed homeTable homeLamp homeOven homeKitchen homeSmall homeMapRoom homeSmokehouse homeSeedShed homeBeastYard homeWatchPost homeHeartstone', () => import('./builders/settlement.ts'));
group('hallDoor homeDinnerTable hallCourt hallRill hallRillBridge hallArch hallMural memoryStone custodianPlinth fieldBookStand deadGate hallWall dinnerLanternPole dinnerSpread', () => import('./builders/hall.ts'));
group('forestSnag forestHollowTrunk forestStumps forestRootFan forestMushrooms forestMossMound forestBranch forestRocks forestVines forestBeeComb forestWall forestStatue forestGatePost forestShrineRing greyBrush greyDrift greyDen wrenCamp', () => import('./builders/wilds-forest.ts'));
group('cityStall cityCart cityCrate cityBarrel cityBench cityLamp citySign cityBanner cityWell cityFountain cityPlanter cityFence cityFenceCorner cityPavingEdge cityStringLights cityQuayWall cityQuayCorner cityQuaySteps cityBollard cityDock citySkiff cityCargoBoat cityNetRack cityCrane cityGangplank cityParapet cityJetty', () => import('./builders/city-streets.ts'));
group('chapel', async () => ({ chapel: (await import('./builders/city-chapel.ts')).cityChapel }));
group('cityBridge cityGateway cityLowWall cityStallGoods cityHangingGoods cityBaskets cityTower cityRoofCluster', () => import('./builders/city-2.ts'));

// Farm additions inherit the kit's loader directly from the prop catalog.
const farm = async () => (await import('./builders/farm/index.ts')).FARM_BUILDERS;
const parts = async () => (await import('./builders/parts.ts')).PART_BUILDERS;
const cityParts = () => import('./builders/city-parts.ts');
const rooms = () => import('./builders/rooms.ts');
for (const { builder } of Object.values(PROPS)) {
  if (groups.has(builder)) continue;
  if (builder.startsWith('farm')) groups.set(builder, farm);
  else if (builder.startsWith('part')) groups.set(builder, parts);
  else if (builder.startsWith('cityPart')) groups.set(builder, cityParts);
  else if (builder.startsWith('vault')) groups.set(builder, rooms);
}

// Keep pending placements alive across a lost connection. Programming errors still surface immediately.
async function fetchKit<T>(load: () => Promise<T>): Promise<T> {
  let delay = 1000;
  for (;;) {
    try {
      return await load();
    } catch (error) {
      if (typeof window === 'undefined' || !(error instanceof TypeError) || !/fetch|load.*module|import.*module/i.test(error.message)) throw error;
      if (delay === 1000) console.warn('Could not fetch the prop kit. Retrying.', error);
      await new Promise(resolve => setTimeout(resolve, delay));
      delay = Math.min(15000, delay * 2);
    }
  }
}

export const loadMachineKit = () => fetchKit(() => import('./builders/parts.ts'));

const pending = new Map<Load, Promise<void>>();
/** Undefined means buildProp can run synchronously. Concurrent requests share one import. */
export function preloadProp(kind: string): Promise<void> | undefined {
  const name = propDef(kind).builder;
  if (ready[name]) return;
  const load = groups.get(name);
  if (!load) throw new Error(`no builder group for ${name}`);
  let promise = pending.get(load);
  if (!promise) {
    promise = fetchKit(load).then(module => {
      for (const [key, owner] of groups) {
        if (owner !== load) continue;
        const builder = module[key];
        if (typeof builder !== 'function') throw new Error(`missing prop builder ${key}`);
        ready[key] = builder as PropBuilder;
      }
    }).finally(() => pending.delete(load));
    pending.set(load, promise);
  }
  return promise;
}

export async function loadAllBuilders(): Promise<Readonly<Record<string, PropBuilder>>> {
  await Promise.all(Object.keys(PROPS).map(preloadProp));
  return ready;
}

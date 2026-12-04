// The meadow's scatter, the working homestead, and the city buildings seen from Saltgate and across the valley.
import { PROPS, propDef } from '../../content/props.ts';
import { buildWith } from './build-one.ts';
import type { PropBuilder } from './builders/index.ts';
import * as plants from './builders/plants.ts';
import * as ground from './builders/ground.ts';
import * as wilds from './builders/wilds.ts';
import * as stations from './builders/stations.ts';
import * as clutter from './builders/clutter.ts';
import { fence, signpost } from './builders/town.ts';
import { campfire, tent } from './builders/camp.ts';
import { dawnDome } from './builders/group-5.ts';

const ready: Record<string, PropBuilder> = { ...plants, ...ground, ...wilds, ...stations, ...clutter, campfire, tent, fence, signpost, dawnDome };
export const buildProp = buildWith(ready);

type Load = () => Promise<Record<string, unknown>>;
const groups = new Map<string, Load>();
function group(names: string, load: Load) {
  for (const name of names.split(' ')) groups.set(name, load);
}

group('oak birch pine', () => import('./builders/trees.ts'));
group('door window chimney sign awning stall well gate lampPost bench', async () => {
  const town = await import('./builders/town.ts');
  return { ...town, window: town.townWindow };
});
group('pastureFence footbridge mossStump wildflowers hayBale harvestStall', () => import('./builders/valley.ts'));
group('banner lantern stringLights bunting brazier planter noticeBoard rootFountain elderOak', () => import('./builders/hollowmere.ts'));
group('shutDoor gateArch muralSlab ruinPillar plinth', () => import('./builders/ruin.ts'));
group('rockArch boulders fallenGiant stiltHut boardwalk', () => import('./builders/group-8.ts'));
group('highRoadArch roadStair roadPylon fallenSpan', () => import('./builders/group-1.ts'));
group('terraceWall terraceStair oldGate colossus giantRoot', () => import('./builders/group-2.ts'));
group('galleryMouth caveMouth vaultRoots crystals', () => import('./builders/group-7.ts'));
group('pumpHouse weir oldMill jetty', () => import('./builders/group-4.ts'));
group('orderPump orderEngine watchPost', () => import('./builders/group-5.ts'));
group('sunkTower forestStair muralWall deadCottage colonnade', () => import('./builders/group-6.ts'));
group('shrine waystone standingStones', () => import('./builders/group-3.ts'));
group('rigLamp rigLampSpent rigSnare rigSnareSpent rigPlate rigPlateSpent rigChannel rigChannelSpent', () => import('./builders/rigs.ts'));
group('homeCarryingChest homeTent homeFire homeBedroll homeBed homeTable homeLamp homeOven homeKitchen homeSmall homeMapRoom homeSmokehouse homeSeedShed homeBeastYard homeWatchPost homeHeartstone', () => import('./builders/settlement.ts'));
group('hallDoor heartstone hallLamp homeDinnerTable homeBench homeChair hallCourt hallRill hallRillBridge hallArch hallMural memoryStone custodianPlinth fieldBookStand deadGate hallWall dinnerLanternPole dinnerSpread', () => import('./builders/hall.ts'));
group('forestSnag forestHollowTrunk forestStumps forestRootFan forestMushrooms forestMossMound forestBranch forestRocks forestVines forestBeeComb forestWall forestStatue forestGatePost forestShrineRing greyBrush greyDrift greyDen wrenCamp', () => import('./builders/wilds-forest.ts'));
group('cityCottage cityFamilyHouse cityLongHouse cityTallHouse cityMerchantRowHouse cityCornerShop cityBakery cityGuildLodge cityWorkshop cityGranary cityWarehouse cityLampHouse cityWheelwrightYard cityTownMill cityCivicHall cityCourtyardTenement', () => import('./builders/city-buildings.ts'));
group('cityStall cityCart cityCrate cityBarrel cityBench cityLamp citySign cityBanner cityWell cityFountain cityPlanter cityFence cityFenceCorner cityPavingEdge cityStringLights cityQuayWall cityQuayCorner cityQuaySteps cityBollard cityDock citySkiff cityCargoBoat cityNetRack cityCrane cityGangplank cityParapet cityJetty', () => import('./builders/city-streets.ts'));
group('chapel cityBridge cityGateway cityLowWall cityStallGoods cityHangingGoods cityBaskets cityTower cityRoofCluster', async () => {
  const city = await import('./builders/city-2.ts');
  return { ...city, chapel: city.cityChapel };
});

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

const pending = new Map<Load, Promise<void>>();
/** Undefined means buildProp can run synchronously. Concurrent requests share one import. */
export function preloadProp(kind: string): Promise<void> | undefined {
  const name = propDef(kind).builder;
  if (ready[name]) return;
  const load = groups.get(name);
  if (!load) throw new Error(`no builder group for ${name}`);
  let promise = pending.get(load);
  if (!promise) {
    promise = load().then(module => {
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

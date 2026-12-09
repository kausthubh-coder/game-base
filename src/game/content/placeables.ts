// Stations and furniture the player sets down, as data. `prop` names the prop that draws it.
import type { PlaceableDef } from '../api.sim.ts';
import { HOME_PLACEABLES } from './people.ts';

declare module '../api.sim.ts' {
  interface PlaceableDef {
    /** It fills no cell with a barrier: the player and creatures pass under it, as under a roof panel. */
    open?: boolean;
    /** It stands on water's top, as a wheel does: a click on a ditch sets it over the water. */
    onWater?: boolean;
  }
}

export const PLACEABLES: readonly PlaceableDef[] = [
  { kind: 'workbench', name: 'Workbench', prop: 'workbench', size: [1, 1, 1], prompt: 'Craft', station: 'workbench', backs: true },
  { kind: 'bed', name: 'Bed', prop: 'bed', size: [1, 1, 2], prompt: 'Sleep', station: 'bed' },
  { kind: 'chest', name: 'Chest', prop: 'chest', size: [1, 1, 1], prompt: 'Open', station: 'chest', backs: true },
  // A fence is one post to a cell. The stations view joins it to the fences beside it with rails.
  { kind: 'fence', name: 'Fence', prop: 'fence', size: [1, 1, 1], prompt: null, joins: true },

  // The machine parts and simple builds of handbook chapter 30. The machines system runs them and the machines view
  // draws each with its state (working, starved, backed up) and its moving piece, so the stations view leaves them.
  // `prop` is the part's model in src/content/props.ts, which build mode shows as the ghost.
  { kind: 'waterwheel', name: 'Waterwheel', prop: 'partWheel', size: [1, 1, 1], prompt: null, drawnBy: 'machines' },
  { kind: 'gear_shaft', name: 'Gear shaft', prop: 'partShaft', size: [1, 1, 1], prompt: null, drawnBy: 'machines' },
  { kind: 'lever', name: 'Lever', prop: 'partLever', size: [1, 1, 1], prompt: 'Pull', drawnBy: 'machines' },
  { kind: 'sprinkler', name: 'Sprinkler', prop: 'partSprinkler', size: [1, 1, 1], prompt: null, waters: 1, drawnBy: 'machines' },
  { kind: 'chute', name: 'Chute', prop: 'farmChute', size: [1, 1, 1], prompt: 'Set what it carries', drawnBy: 'machines' },
  { kind: 'collector_chest', name: 'Collector chest', prop: 'farmSmallChest', size: [1, 1, 1], prompt: 'Open', station: 'collector', drawnBy: 'machines', backs: true },
  { kind: 'pusher', name: 'Pusher', prop: 'partPusher', size: [1, 1, 1], prompt: null, drawnBy: 'machines' },
  { kind: 'sensor', name: 'Sensor', prop: 'partSensor', size: [1, 1, 1], prompt: 'Set what it watches', drawnBy: 'machines' },
  { kind: 'switch_lamp', name: 'Switchable lamp', prop: 'partSwitchableLamp', size: [1, 1, 1], prompt: null, drawnBy: 'machines' },
  { kind: 'harvester_arm', name: 'Harvester arm', prop: 'partArm', size: [1, 1, 1], prompt: null, drawnBy: 'machines' },
  { kind: 'saw_arm', name: 'Saw arm', prop: 'partSawArm', size: [1, 1, 1], prompt: null, drawnBy: 'machines' },
  { kind: 'bee_box', name: 'Bee box', prop: 'partBeeBox', size: [1, 1, 1], prompt: null, drawnBy: 'machines' },
  { kind: 'post', name: 'Post', prop: 'partFence', size: [1, 1, 1], prompt: null, drawnBy: 'machines' },
  { kind: 'clapper', name: 'Clapper', prop: 'partClapper', size: [1, 1, 1], prompt: null, drawnBy: 'machines' },
  { kind: 'hatch', name: 'Hatch', prop: 'farmHatch', size: [1, 1, 1], prompt: 'Pull it shut', drawnBy: 'machines' },
  // The campaign's farming parts and the storage module's chests (docs/round-nov29/farming-campaign.md 3.2,
  // storage.md). The farms system's board reads each as a tile's part. Their models are Astra's farm parts
  // (src/features/props/builders/farm), which the machines view draws in one batch with their states.
  { kind: 'roof_panel', name: 'Roof panel', prop: 'farmRoofPanel', size: [1, 1, 1], prompt: null, open: true, drawnBy: 'machines' },
  { kind: 'plank_bridge', name: 'Plank bridge', prop: 'farmPlankBridge', size: [1, 1, 1], prompt: null, open: true, onWater: true, drawnBy: 'machines' },
  { kind: 'floodgate', name: 'Floodgate', prop: 'farmFloodgate', size: [1, 1, 1], prompt: 'Pull it open', onWater: true, drawnBy: 'machines' },
  { kind: 'water_clock', name: 'Water clock', prop: 'farmWaterClock', size: [1, 1, 1], prompt: 'Set its beat', onWater: true, drawnBy: 'machines' },
  { kind: 'job_post', name: 'Job post', prop: 'farmJobPost', size: [1, 1, 1], prompt: null, drawnBy: 'machines' },
  { kind: 'big_chest', name: 'Big chest', prop: 'farmBigChest', size: [1, 1, 1], prompt: 'Open', station: 'collector', backs: true, drawnBy: 'machines' },
  { kind: 'storehouse', name: 'Storehouse', prop: 'farmStorehouse', size: [1, 1, 1], prompt: 'Open', station: 'storehouse', backs: true, drawnBy: 'machines' },
  // The settlement's buildings: the oven, the homes, the dinner table and the rest.
  ...HOME_PLACEABLES,
];

/** The size along x, y and z after turning: an odd number of quarter turns swaps x and z. */
export function footprint(size: readonly [number, number, number], quarterTurns: number): [number, number, number] {
  return quarterTurns & 1 ? [size[2], size[1], size[0]] : [size[0], size[1], size[2]];
}

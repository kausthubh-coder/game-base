import { blankTile, derive, emptyLand, makeGrid } from '../../src/game/farming-lab/board.sim.ts';
import { MOSS, steps } from '../../src/game/farming-lab/numbers.sim.ts';
import type { FarmPartPlacement } from '../../src/features/props/builders/farm/batch.ts';

export const groundStates = ['dry soil', 'damp soil', 'churned', 'stubble', 'dry stone', 'damp stone', 'moss', 'flowing', 'still', 'drop', 'forked drop', 'reach', 'awash'] as const;
export const partStates = {
  'roof clear': ['farmRoofPanel', 0], 'roof occupied': ['farmRoofPanel', 1],
  'bridge': ['farmPlankBridge', 0], 'gate shut': ['farmFloodgate', 0], 'gate open': ['farmFloodgate', 1],
  'clock filling': ['farmWaterClock', .65], 'clock tipping': ['farmWaterClock', 2],
  'hatch shut': ['farmHatch', 0], 'hatch open': ['farmHatch', 1],
  'chest empty': ['farmBigChest', 0], 'chest half': ['farmBigChest', .5], 'chest full': ['farmBigChest', 1],
  'den': ['farmDen', 0], 'job post': ['farmJobPost', 0],
} as const;

export function fixture(name: string) {
  const yard = name === 'homestead';
  const cols = yard ? 16 : name === 'reach' ? 13 : 5;
  const rows = yard ? 8 : 3;
  const grid = { x0: 0, z0: 0, width: cols, depth: rows };
  const lab = makeGrid(cols, rows);
  const tiles = Array.from({ length: lab.size }, blankTile);
  const land = emptyLand(lab);
  const at = (x: number, z: number) => tiles[lab.cell(x,z)]!;
  const parts: FarmPartPlacement[] = [];
  const moss: number[] = [];
  const irrigated: number[] = [];
  function channel(x: number, z: number, length: number, dropAt = Infinity) {
    for (let j = 0; j < length; j++) {
      const tile = at(x+j,z);
      tile.surface = j ? 'ditch' : 'spring';
      tile.h = j < dropAt ? 0 : -1;
      if (j >= dropAt) {
        at(x+j,z-1).h = -1;
        at(x+j,z+1).h = -1;
      }
    }
  }
  if (yard) {
    channel(1,4,14,3);
    for (let x=4; x<12; x++) for (let z=5; z<7; z++) {
      const t = at(x,z);
      t.h = -1;
      t.surface = 'soil';
      t.soil = x<7 ? 'plain' : x<10 ? 'churned' : 'stubble';
    }
    for (let x=4; x<8; x++) {
      at(x,3).h = -1;
      at(x,3).surface = 'stone';
      at(x,3).cover = 'roof';
      moss.push(lab.cell(x,3));
    }
    at(9,4).plant = 'wheat';
    for (const [key,x,z] of [
      ['roof occupied',4,3],['bridge',8,4],['gate open',13,4],['clock filling',12,3],
      ['hatch open',2,3],['chest full',12,6],['den',3,1],['job post',9,2],
    ] as const) {
      const [kind,state] = partStates[key];
      parts.push({kind,state,x:x+.5,z:z+.5,y:at(x,z).h+1});
    }
  } else if (name in partStates) {
    const [kind,state] = partStates[name as keyof typeof partStates];
    parts.push({kind,state,x:2.5,y:1,z:1.5});
  } else if (name === 'reach' || name === 'drop' || name === 'forked drop' || name === 'flowing' || name === 'still' || name === 'awash') {
    const length = name === 'still' ? 2 : name === 'reach' ? 12 : 4;
    channel(0,1,length,name === 'drop' || name === 'forked drop' ? 2 : Infinity);
    if (name === 'forked drop') {
      at(1,2).surface = 'ditch';
      at(1,2).h = -1;
    }
    if (name === 'awash') at(2,1).plant = 'wheat';
  } else {
    const center = at(2,1);
    center.surface = name.includes('stone') || name === 'moss' ? 'stone' : 'soil';
    if (name === 'churned' || name === 'stubble') center.soil = name;
    if (name === 'moss') {
      channel(1,1,1);
      center.cover = 'roof';
      moss.push(lab.cell(2,1));
    } else if (name.startsWith('damp')) irrigated.push(lab.cell(2,1));
  }
  derive(tiles,false,land);
  for (const i of irrigated) land.damp[i] = 1;
  function grow(seconds: number) {
    for (const i of moss) tiles[i]!.moss = Math.min(steps(MOSS.grow), Math.round(seconds*steps(1)));
  }
  return { grid, tiles, land, parts, grow };
}

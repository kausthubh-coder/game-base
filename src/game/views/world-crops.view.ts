// Draws the crops: every crop of `game.systems.crops.all()` stands on its soil block as two crossed quads
// with the tile of its stage from the manifest's `crops` sheet, and wet soil off the land gets a dark patch (on the
// land, world-farmland.view.ts draws damp soil from the board).
// Two draw calls: one for all plants, one for all wet patches.
//
// No event tells a view that a crop is gone or that a save was loaded, so each frame the list is compared
// with what was drawn, slot by slot, and only the rows that differ are written again.
import type * as THREE from 'three';
import { BLOCKS } from '../../content/blocks.ts';
import type { Chunk } from '../../features/world/chunk.sim.ts';
import type { Systems } from '../api.sim.ts';
import type { GameView } from '../shell/view.ts';
import { PLANT_STRIDE, WET_STRIDE, createCropMeshes } from '../worldview/crop-mesh.ts';

/** The patch floats this far above the soil's top. */
const WET_LIFT = 0.012;
/** The wet patches are read again at least this often, in frames. */
const WET_EVERY = 20;
/** A plant looks at the light around it again this often, in frames. */
const LIGHT_EVERY = 45;
const NEVER = -1000;

/** A number from 0 to 1 that depends only on the column, so each plant sways in its own time. */
function own(x: number, z: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(z, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function install(view: GameView): void {
  const { game, assets } = view;
  if (!assets.sheetNames().includes('crops')) {
    console.warn('[crops] the manifest lists no crops sheet, so crops are not drawn.');
    return;
  }
  const sheet = assets.sheet('crops');
  const sim = view.world.sim;
  const meshes = createCropMeshes(sheet.texture, sheet.tile / sheet.pixels.width, sheet.tile / sheet.pixels.height);
  view.scene.add(meshes.plants, meshes.wet);
  const plantUniforms = (meshes.plants.material as THREE.ShaderMaterial).uniforms;
  const wetUniforms = (meshes.wet.material as THREE.ShaderMaterial).uniforms;
  const tilled = BLOCKS.find((block) => block.key === 'tilled_soil')?.id ?? -1;

  /** For each crop: u and v of the tile of each stage. A crop the sheet does not have borrows the first one's tiles. */
  const tiles = new Map<string, Float32Array>();
  function tilesOf(crop: string): Float32Array {
    let found = tiles.get(crop);
    if (!found) {
      const name = sheet.names.includes(crop) ? crop : sheet.names[0];
      if (name !== crop) console.warn(`[crops] the crops sheet has no tiles for ${crop}, so it is drawn as ${name}.`);
      const cells = name === undefined ? [] : sheet.cells(name);
      found = new Float32Array(Math.max(1, cells.length) * 2);
      cells.forEach((cell, i) => { found![i * 2] = cell.uv[0]; found![i * 2 + 1] = cell.uv[1]; });
      tiles.set(crop, found);
    }
    return found;
  }

  // What each slot showed last frame.
  let room = 64;
  let seenAt = new Int32Array(room * 3), seenStage = new Int16Array(room);
  // Each slot's chunk, the look it was found in, and the chunk's rev when the plant's light was read. A chunk's rev
  // moves with every block and light change in it, so a light pass reads again only the plants whose chunk changed:
  // the world's sky light asks canopyAt, which builds a string key a call. Chunks are found again after the hero
  // crosses into another chunk, which is when chunks are loaded and dropped.
  const slotChunk: (Chunk | undefined)[] = [];
  let slotLook = new Int32Array(room).fill(-1), slotRev = new Int32Array(room);
  let looks = 0, heroChunk = 0;
  let drawn = 0, wetCount = 0, frames = 0;

  // Wet soil is drawn from the crops system's own list, crop or no crop. Nothing tells a view that soil dried
  // or that rain or a sprinkler wet it, so the list is counted every frame and read again when the count
  // changes, when something that wets or dries soil was heard, and a few times a second besides.
  let wetStale = true, wetSeen = -1;
  const stale = (): void => { wetStale = true; };
  for (const name of ['crop.watered', 'sprinkler.ran', 'build.applied', 'slept', 'crop.planted', 'crop.harvested', 'block.broken', 'block.placed'] as const) game.events.on(name, stale);

  function writeLight(row: number, x: number, y: number, z: number): boolean {
    const data = meshes.plantData;
    // The cell over the plant's block. Whole numbers: the light reader floors them, and a fraction would be boxed.
    const sky = sim.skyLightAt(x, y + 1, z) / 15, lamp = sim.blockLightAt(x, y + 1, z) / 15;
    if (data[row + 8] === sky && data[row + 9] === lamp) return false;
    data[row + 8] = sky;
    data[row + 9] = lamp;
    return true;
  }

  view.onFrame(() => {
    const crops = (game.systems as Partial<Systems>).crops;
    const farms = (game.systems as Partial<Systems>).farms;
    const list = crops?.all();
    const count = list ? list.length : 0;
    const now = view.settings.graphics.reduceMotion ? 0 : view.ctx.time;
    if (count > room) {
      while (room < count) room *= 2;
      const at = new Int32Array(room * 3), stage = new Int16Array(room);
      const look = new Int32Array(room).fill(-1), rev = new Int32Array(room);
      at.set(seenAt); stage.set(seenStage); look.set(slotLook); rev.set(slotRev);
      seenAt = at; seenStage = stage; slotLook = look; slotRev = rev;
    }
    const soil = crops?.soil?.();
    let wetNow = 0;
    for (let i = 0; soil && i < soil.length; i++) if (soil[i].wet > 0) wetNow++;
    meshes.reserve(count, wetNow);
    const data = meshes.plantData;
    const lightPass = ++frames % LIGHT_EVERY === 0;
    const me = view.playerPosition;
    const hero = (Math.floor(me.x) >> 4) * 4096 + (Math.floor(me.z) >> 4);
    if (hero !== heroChunk) { heroChunk = hero; looks++; }
    let plantsChanged = false;
    const wetChanged = wetStale || wetNow !== wetSeen || frames % WET_EVERY === 0;

    let upright = 0;
    for (let i = 0; list && i < count; i++) {
      const crop = list[i], state = crop.state;
      if (state.crop === 'wheat' && farms?.water?.(crop.x, crop.z)) continue;
      const slot = upright++;
      const row = slot * PLANT_STRIDE;
      const same = slot < drawn && seenAt[slot * 3] === crop.x && seenAt[slot * 3 + 1] === crop.y && seenAt[slot * 3 + 2] === crop.z;
      if (!same || seenStage[slot] !== state.stage) {
        const cells = tilesOf(state.crop);
        const stage = Math.min(Math.max(state.stage, 0), cells.length / 2 - 1);
        data[row] = crop.x + 0.5; data[row + 1] = crop.y + 1; data[row + 2] = crop.z + 0.5; data[row + 3] = own(crop.x, crop.z);
        data[row + 4] = cells[stage * 2]; data[row + 5] = cells[stage * 2 + 1];
        // It pops only when the plant that stood here grew. A plant that just came into the list does not.
        data[row + 6] = same && state.stage > seenStage[slot] ? now : NEVER;
        data[row + 7] = 0;
        writeLight(row, crop.x, crop.y, crop.z);
        const chunk = sim.chunkAt(crop.x >> 4, crop.z >> 4);
        slotChunk[slot] = chunk;
        slotLook[slot] = looks;
        slotRev[slot] = chunk ? chunk.rev : -1;
        plantsChanged = true;
      } else if (lightPass) {
        if (slotLook[slot] !== looks) {
          slotChunk[slot] = sim.chunkAt(crop.x >> 4, crop.z >> 4);
          slotLook[slot] = looks;
          slotRev[slot] = -1;
        }
        const chunk = slotChunk[slot];
        if (chunk && chunk.rev !== slotRev[slot]) {
          slotRev[slot] = chunk.rev;
          if (writeLight(row, crop.x, crop.y, crop.z)) plantsChanged = true;
        }
      }
      seenAt[slot * 3] = crop.x; seenAt[slot * 3 + 1] = crop.y; seenAt[slot * 3 + 2] = crop.z;
      seenStage[slot] = state.stage;
    }
    drawn = upright;

    if (wetChanged) {
      const spots = meshes.wetData;
      wetCount = 0;
      for (let i = 0; soil && i < soil.length; i++) {
        const spot = soil[i];
        // Soil that was dug up or built over since dries by itself within a step. On the land the farmland view draws
        // damp soil from the board, so it is not drawn twice.
        if (spot.wet <= 0 || sim.getBlock(spot.x, spot.y, spot.z) !== tilled || farms?.inside?.(spot.x, spot.z)) continue;
        spots[wetCount * WET_STRIDE] = spot.x + 0.5; spots[wetCount * WET_STRIDE + 1] = spot.y + 1 + WET_LIFT; spots[wetCount * WET_STRIDE + 2] = spot.z + 0.5;
        wetCount++;
      }
      wetStale = false;
      wetSeen = wetNow;
    }

    meshes.commit(upright, wetCount, plantsChanged, wetChanged);
    // What meshes.frame does, written here field by field: its four number arguments would be boxed each frame.
    // The time is the one number a frame still hands three.js.
    const a = view.ctx.ambient, sky = view.sky.look.light;
    plantUniforms.uTime.value = now;
    const wind = plantUniforms.uWind.value as THREE.Vector3;
    wind.x = Math.cos(a.windDir);
    wind.y = Math.sin(a.windDir);
    wind.z = a.wind;
    (plantUniforms.uSky.value as THREE.Color).copy(sky);
    (wetUniforms.uSky.value as THREE.Color).copy(sky);
  });
}

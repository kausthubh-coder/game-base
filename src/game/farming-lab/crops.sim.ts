// Crops and planted things (section 3.4): wheat grows on damp soil in sun, stays ripe, and leaves stubble that
// grows back. A flush washes ripe wheat out as goods and seedlings away. Thistles, hedges and flowers refill.
import { LIGHT_SUN, awash, type Land, type Tile } from './board.sim.ts';
import { give } from './goods.sim.ts';
import { BEE, BRAMBLE, FOX, THISTLEHOG, WHEAT, steps } from './numbers.sim.ts';
import type { Run } from './state.sim.ts';

const sownStep = steps(WHEAT.stepTime),
  stubbleStep = steps(WHEAT.stubbleRegrow / WHEAT.stages),
  thistleBack = steps(THISTLEHOG.thistleRegrow),
  hedgeBack = steps(FOX.hedgeRegrow),
  nectarBack = steps(BEE.flowerRefill),
  grassOver = steps(BRAMBLE.grassOver),
  gift = steps(BEE.growthGift);

/** Steps of damp sun a root crop needs to grow, by the run's profile. */
export const rootGrown = (r: Run) => steps(r.profile.rootStep) * r.profile.rootSteps;

/** Wheat's need on a tile: damp soil in sun, not under water. Asked of the live land and the untouched land. */
export const wheatNeed = (_tiles: readonly Tile[], land: Land, i: number) =>
  land.damp[i] === 1 && land.light[i] === LIGHT_SUN && !land.water[i];
/** Wheat would not have grown on this tile of the untouched land. */
export const wheatEarned = (r: Run, i: number) =>
  !wheatNeed(r.pristine.tiles, r.land.night ? r.pristine.night : r.pristine.day, i);
export const wheatYield = (t: Tile) =>
  (t.sown ? WHEAT.sownYield : WHEAT.stubbleYield) + (t.soil === 'churned' ? WHEAT.churnedBonus : 0);
export const ripe = (t: Tile) => t.plant === 'wheat' && t.stage >= WHEAT.stages;
/** Growing wheat that was sown: Wren turns back at it. */
export const growingSown = (t: Tile) => t.plant === 'wheat' && t.sown && t.stage < WHEAT.stages;

/** Steps since this wheat was cut and left as stubble; 0 for anything else. `scale` is the run's crop scale. */
export const stubbleAge = (t: Tile, scale = 1) =>
  t.plant === 'wheat' && !t.sown && t.stage < WHEAT.stages ? t.stage * stubbleStep * scale + t.grow : 0;

/** Cuts the wheat on tile `i`, leaving stubble. Returns what it gives. */
export function cutWheat(r: Run, i: number) {
  const t = r.s.tiles[i];
  const count = wheatYield(t),
    earned = wheatEarned(r, i);
  Object.assign(t, { stage: 0, grow: 0, sown: false, soil: 'stubble' });
  return { count, earned };
}

/** Flowers and thistles in flower that a bee can take nectar from now. */
export const inNectar = (t: Tile) =>
  (t.plant === 'flower' || t.plant === 'thistle') && t.stage === 1 && t.timer === 0;

/** A bee's visit to a flower: the flower empties and the crops and hedges beside it gain growth. */
export function visitFlower(r: Run, i: number) {
  const t = r.s.tiles[i];
  t.timer = nectarBack;
  for (const j of r.g.neighbors[i]) {
    const n = r.s.tiles[j];
    if (n.plant === 'wheat' && n.stage < WHEAT.stages) n.grow += gift;
    else if (n.plant === 'hedge' && n.stage === 0) n.grow += gift;
  }
}

export function stepCrops(r: Run) {
  const { s, land } = r;
  for (const i of land.busy) {
    const t = s.tiles[i];
    switch (t.plant) {
      case 'none':
        if (t.soil === 'churned' && t.part === 'none') {
          if (++t.churnAge >= grassOver) Object.assign(t, { surface: 'grass', soil: 'plain', churnAge: 0 });
        }
        break;
      case 'wheat': {
        if (awash(s.tiles, land, i)) {
          if (t.stage >= WHEAT.stages) {
            const count = wheatYield(t);
            if (give(r, i, 'wheat', count, 'wheat', wheatEarned(r, i)))
              Object.assign(t, { stage: 0, grow: 0, sown: false, soil: 'stubble' });
          } else if (t.sown && t.stage === 0) Object.assign(t, { plant: 'none', grow: 0, sown: false });
          break;
        }
        if (t.stage >= WHEAT.stages || !wheatNeed(s.tiles, land, i)) break;
        const need = (t.sown ? sownStep : stubbleStep) * r.cropScale;
        // Growth a bee gave past this step carries into the next.
        if (++t.grow >= need) {
          t.stage++;
          t.grow -= need;
        }
        break;
      }
      case 'carrot':
        // In the campaign a root crop grows in steps of damp sun; in the lab it is planted grown.
        if (t.stage === 0 && r.profile.rootSteps > 0 && wheatNeed(s.tiles, land, i) && ++t.grow >= rootGrown(r))
          Object.assign(t, { stage: 1, grow: 0 });
        break;
      case 'thistle':
        if (t.timer > 0) t.timer--;
        if (t.stage === 0 && ++t.grow >= thistleBack) Object.assign(t, { stage: 1, grow: 0 });
        break;
      case 'hedge':
        if (!(land.damp[i] && land.light[i] === LIGHT_SUN)) {
          t.stage = 0;
          break;
        }
        if (t.stage === 0 && ++t.grow >= hedgeBack) Object.assign(t, { stage: 1, grow: t.grow - hedgeBack });
        break;
      case 'flower':
        if (!(land.damp[i] && land.light[i] === LIGHT_SUN)) {
          t.stage = 0;
          break;
        }
        t.stage = 1;
        if (t.timer > 0) t.timer--;
        break;
    }
  }
}

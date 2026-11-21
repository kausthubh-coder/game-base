// Goods retain their birthplace as they move. Count supply once, then record its actual destination.
import { STEP } from '../kernel.sim.ts';
import { cell, point, inside } from './board.sim.ts';

export type Good = 'moss_fiber' | 'wheat';
export type OutcomeKind = 'produced' | 'hand' | 'chest';
export interface Outcome {
  tick: number;
  kind: OutcomeKind;
  item: Good;
  count: number;
  origin: number;
  at: number;
  id: number;
  tended: boolean;
}

export const recentTicks = Math.round(120 / STEP);
export const emptyCounts = () => ({ moss_fiber: 0, wheat: 0 });
export const emptyTotals = () => ({
  produced: emptyCounts(),
  hand: emptyCounts(),
  chest: emptyCounts(),
});

// Group nearby birthplaces with repeat production during the rolling interval.
// Pickup and delivery never turn a remote chest or the player's bag into another producing site.
export function clusters(events: readonly Outcome[]) {
  const sources = new Map<number, { count: number; goods: ReturnType<typeof emptyCounts> }>();
  for (const e of events) {
    if (e.kind !== 'produced') continue;
    const source = sources.get(e.origin) ?? { count: 0, goods: emptyCounts() };
    source.count++;
    source.goods[e.item] += e.count;
    sources.set(e.origin, source);
  }
  const result = [];
  for (const origin of sources.keys()) {
    const queue = [origin],
      goods = emptyCounts();
    let count = 0;
    for (let i = 0; i < queue.length; i++) {
      const at = queue[i],
        p = point(at),
        source = sources.get(at)!;
      sources.delete(at);
      count += source.count;
      goods.moss_fiber += source.goods.moss_fiber;
      goods.wheat += source.goods.wheat;
      for (let dz = -2; dz <= 2; dz++)
        for (let dx = -2; dx <= 2; dx++) {
          const x = p.x + dx,
            z = p.z + dz;
          if (Math.abs(dx) + Math.abs(dz) > 2 || !inside(x, z)) continue;
          const near = cell(x, z);
          if (sources.has(near) && !queue.includes(near)) queue.push(near);
        }
    }
    if (count >= 2) result.push({ origins: queue, goods, events: count });
  }
  return result;
}

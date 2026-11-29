// Goods retain their birthplace as they move. Count supply once, then record its actual destination.
import { STEP } from '../../kernel.sim.ts';
import { cell, point, inside } from './board.sim.ts';

import { goodsNames } from './meadows.sim.ts';
export type Good = keyof typeof goodsNames;
export type OutcomeKind = 'produced' | 'hand' | 'chest' | 'kitchen';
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
export const emptyCounts = () =>
  Object.fromEntries(Object.keys(goodsNames).map((item) => [item, 0])) as Record<Good, number>;
export const emptyTotals = () => ({
  produced: emptyCounts(),
  hand: emptyCounts(),
  chest: emptyCounts(),
  kitchen: emptyCounts(),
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
      for (const key of Object.keys(goods) as Good[]) goods[key] += source.goods[key];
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

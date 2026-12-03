// docs/bugs/round-breakfast-no-marker.md: once Hobb has woken the hero, the tracker reads "Eat Hobb's breakfast"
// and the waypoint stands at the porridge on the kitchen table.
import { expect, test } from 'bun:test';
import { FLAG } from '../content/flags.ts';
import { newPlay } from '../play/harness.sim.ts';

test('the breakfast step has a waypoint at Hobb\'s porridge', () => {
  const p = newPlay();
  p.game.flags.set(FLAG.opening, true);
  p.game.flags.set(FLAG.scene(1), true);
  p.advance(0.5);
  const step = p.sys.quests.tracked()?.steps.find((s) => !s.done);
  expect(step?.id).toBe('breakfast');
  const porridge = p.sys.region.place('saltgate.kitchen').at;
  expect(step?.at, 'the step has no waypoint').toBeDefined();
  expect(Math.hypot(step!.at!.x - porridge.x, step!.at!.z - porridge.z)).toBeLessThan(1);
});

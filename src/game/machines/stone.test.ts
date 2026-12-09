// The two stone scenarios of stone.sim.ts, played headless as `bun tools/sim.ts scenarios` would play them.
import { expect, test } from 'bun:test';
import { runScenario } from '../play/scenario.sim.ts';
import { stoneByQuest5, stoneByQuest8 } from './stone.sim.ts';

test.each([stoneByQuest5, stoneByQuest8].map((s) => [s.name, s] as const))('%s', (_, scenario) => {
  const outcome = runScenario(scenario);
  expect(outcome.reason, scenario.about).toBe('');
  expect(outcome.inputs).toBe(scenario.inputs.length);
}, 60_000);

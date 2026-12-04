import { expect, test } from 'bun:test';
import { flagsAcrossContinue } from './continue-flags.mjs';

test('the same flags pass', () => {
  expect(flagsAcrossContinue({ a: 1, b: true }, { b: true, a: 1 }).ok).toBe(true);
});
test('a hint shown at once after Continue passes and is reported', () => {
  const r = flagsAcrossContinue([['a', 1]], { a: 1, 'hint.gather': true });
  expect(r.ok).toBe(true);
  expect(r.hints).toEqual(['hint.gather']);
});
test('a flag lost, changed or added that is not a hint fails', () => {
  expect(flagsAcrossContinue({ a: 1 }, {}).lost).toEqual(['a']);
  expect(flagsAcrossContinue({ a: 1 }, { a: 2 }).ok).toBe(false);
  expect(flagsAcrossContinue({}, { 'farm.moss.living': true }).ok).toBe(false);
  expect(flagsAcrossContinue({ 'hint.gather': true }, {}).ok).toBe(false);
});
test('a farm making goods while the replay waits may raise its counts, never lower them', () => {
  const r = flagsAcrossContinue({ 'farm.moss.made': 2, 'farm.moss.got': 1 }, { 'farm.moss.made': 4, 'farm.moss.got': 2, 'farm.quill.made': 1 });
  expect(r.ok).toBe(true);
  expect(r.grew.length).toBe(3);
  expect(flagsAcrossContinue({ 'farm.moss.made': 4 }, { 'farm.moss.made': 2 }).ok).toBe(false);
  expect(flagsAcrossContinue({ 'farm.living': 1 }, { 'farm.living': 2 }).ok).toBe(false);
});

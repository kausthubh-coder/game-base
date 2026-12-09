import { test, expect } from 'bun:test';
import { farmRecords, farmRecord, cropRows } from './farm-save.mjs';
const wrap = (systems) => ({ game: { systems } });
test('farm records read the board save and the old one alike', () => {
  const rec = { id: 'moss', mode: 'give', away: 0, best: 1 };
  expect(farmRecords(wrap({ farms: { version: 2, legacy: { farms: [rec] }, land: {} } }))).toEqual([rec]);
  expect(farmRecords(wrap({ farms: { farms: [rec] } }))).toEqual([rec]);
  expect(farmRecord(wrap({ farms: { version: 2, legacy: { farms: [rec] } } }), 'moss')).toEqual(rec);
  expect(farmRecords(wrap({}))).toEqual([]);
});
test('crop rows join the crops off the land and on it', () => {
  const s = wrap({ crops: { crops: [[1, 2, 3, 'wheat', 0]], soil: [], land: { wet: [], sunroot: [], shown: [[4, 5, 6, 'carrot', 1]] } } });
  expect(cropRows(s).map((c) => c[3])).toEqual(['wheat', 'carrot']);
});

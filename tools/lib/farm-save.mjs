// Readers for the farm and crop records of a raw save, across the farm board's change (FC-S2, FC-S5).
// Since FC-S2 the farms save is { version: 2, legacy: { farms }, land }; before, it was { farms }. Since FC-S5 a crop
// on the land is in crops.land.shown, and crops.crops keeps only the crops off the land. Both rows are
// [x, y, z, crop, stage].

/** A raw save's systems; the readers take a save or its systems. */
const systemsOf = (save) => (save?.game ? save.game.systems : save);
/** Each farm's old record: { id, mode, away, best }. */
export const farmRecords = (save) => {
  const farms = systemsOf(save)?.farms;
  return (farms?.legacy ?? farms)?.farms ?? [];
};
/** One farm's old record, or undefined. */
export const farmRecord = (save, id) => farmRecords(save).find((f) => f.id === id);
/** Every crop of the save, off the land and on it, as [x, y, z, crop, stage]. */
export const cropRows = (save) => {
  const crops = systemsOf(save)?.crops;
  return [...(crops?.crops ?? []), ...(crops?.land?.shown ?? [])];
};

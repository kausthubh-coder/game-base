// Crafting: which recipes the player can reach, and making one from the bag.
import { LEARNED_BY, recipes, stationReach } from '../content/recipes.ts';
import type { CraftingApi, Game, ItemId, Recipe } from '../api.sim.ts';
import type { Kernel } from '../kernel.sim.ts';

export function createCrafting(game: Game): CraftingApi {
  const byId = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  // Reused by available(), so asking every frame allocates nothing.
  const open: Recipe[] = [];
  /** The storehouses near the player pay what the bag lacks (docs/round-nov29/farming-campaign.md 3.2). */
  const store = () => game.systems.machines?.store;
  const have = (id: ItemId): number => game.systems.inventory.count(id) + (store()?.stocked(id) ?? 0);

  /** Known, and at a station within reach. A part's family is learned in its vault. */
  const reachable = (recipe: Recipe): boolean => {
    const learned = LEARNED_BY[recipe.id];
    if (learned && !game.flags.is(learned)) return false;
    return recipe.station === 'hand' || game.systems.placeables.near(recipe.station, game.player.pos, stationReach);
  };

  const api: CraftingApi = {
    recipes: () => recipes,

    available() {
      open.length = 0;
      for (const recipe of recipes) if (reachable(recipe)) open.push(recipe);
      return open;
    },

    canMake(id) {
      const recipe = byId.get(id);
      if (!recipe || !reachable(recipe)) return false;
      for (const need of recipe.needs) if (have(need.id) < need.count) return false;
      return true;
    },

    make(id) {
      const recipe = byId.get(id);
      if (!recipe || !api.canMake(id)) return false;
      const bag = game.systems.inventory;
      // The bag pays first, then the chests of a storehouse near the bench.
      const fromStore = recipe.needs.map((need) => {
        const own = Math.min(bag.count(need.id), need.count);
        if (own > 0) bag.remove(need.id, own);
        return need.count - own > 0 ? (store()?.spend(need.id, need.count - own) ?? 0) : 0;
      });
      const left = bag.add(recipe.makes.id, recipe.makes.count);
      if (left > 0) {
        // No room for what was made: put the bag and the store back as they were.
        if (left < recipe.makes.count) bag.remove(recipe.makes.id, recipe.makes.count - left);
        recipe.needs.forEach((need, i) => {
          if (need.count - fromStore[i] > 0) bag.add(need.id, need.count - fromStore[i]);
          if (fromStore[i] > 0) store()?.refund(need.id, fromStore[i]);
        });
        game.events.emit('toast', { text: 'Your bag is full.' });
        return false;
      }
      game.events.emit('item.crafted', { id: recipe.makes.id, count: recipe.makes.count, station: recipe.station });
      return true;
    },
  };
  return api;
}

export function install(kernel: Kernel): void {
  kernel.add('crafting', createCrafting(kernel.game), {});
}

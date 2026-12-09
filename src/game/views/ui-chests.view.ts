// The storehouse and chute panels (src/game/uiview/storage.ts), installed with the other views. Views install in the
// order of their names: this one comes before ui-panels.view.ts, so its Esc closes its panel before the pause menu
// takes the key.
export { install } from '../uiview/storage.ts';

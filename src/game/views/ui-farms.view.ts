// The farms' interface, in the Gilded Hearth look (docs/ui-look.md) and from the approved sheets in
// assets-src/concept/interface: `ratetag`, `bench` and `kit`. The field book's creature pages are the Almanac's.
//
// - The rate tag hangs over each farm the land found by counting its goods (farming-campaign.md 1.8): the good's
//   picture, one number (goods a minute), its pips, and a mark when it runs hands-free. E beside the farm opens its
//   panel: the rule, the rate and pips, how to make it better one press further ("Why?"), and Give or Take.
// - A chest's use opens what it holds, out of what it holds at most, with Take all.
// - The Workbench: the four steps, the sword, the bow, the staff and the armour, the recipe, the two fittings, Make.
//   It opens from the Make panel's gold pill, or from the Road kit's tab.
// - The Road kit (K): the three slots and every kit thing in the bag, a detail card, Equip.
//
// Panels pause the game while open and take Esc before the pause menu does.
import type { BenchMake, FarmsApi, FoundFarm, Systems } from '../api.sim.ts';
import type { Board } from '../farms/land.sim.ts';
import { landOf } from '../farms/index.sim.ts';
import { farmDef } from '../content/farms.ts';
import { FITTINGS, FITTING_ICONS, GEAR_ICONS, GEAR_STEPS, KIT, type FittingId, type GearTier, type WeaponKind } from '../content/gear.ts';
import { FARM_IDS, KIT_IDS, type FarmId, type KitId } from '../content/ids.ts';
import type { GameView } from '../shell/view.ts';
import { type LabelBox, worldLabelLayout } from './world-label-layout.ts';
import { bookOf } from '../uiview/book.ts';
import { addStyle } from '../uiview/theme.ts';

/** Within this many blocks of a farm its tag shows. */
const TAG_NEAR = 14;
const PAUSE = 'farms-panel';

const STYLE = /* css */ `
/* ---- the rate tag: night glass pills over the world ---- */
.ui-book .fm-tag { position: absolute; left: 0; top: 0; display: grid; justify-items: center; gap: 6px; pointer-events: none; will-change: transform;
  transform-origin: 50% 100%; }
.ui-book .fm-leader { position: absolute; height: 1px; background: var(--ui-gold); opacity: 0.7; transform-origin: 0 50%; pointer-events: none; }
.ui-book .fm-pill { display: inline-flex; align-items: center; gap: 10px; max-width: min(520px, 86vw); padding: 7px 22px 7px 16px; border-radius: 999px;
  color: var(--ui-glass-ink); background: var(--ui-glass); box-shadow: inset 0 0 0 1px var(--ui-glass-line), var(--ui-glass-shadow);
  font: 700 16px/1.25 var(--ui-font); white-space: nowrap; text-shadow: 0 1px 2px rgb(10 12 20 / 0.6); }
.ui-book .fm-pill b { font: 650 19px/1.2 var(--ui-display); color: var(--ui-paper-light); }
.ui-book .fm-pill i { font-style: normal; color: var(--ui-glass-ink-2); }
.ui-book .fm-pill.fm-sym { padding: 6px 18px 6px 14px; font-size: 14px; white-space: normal; text-align: left; }
.ui-book .fm-dia { flex: none; width: 10px; height: 10px; rotate: 45deg; background: var(--ui-gold-bright); box-shadow: 0 0 6px rgb(240 212 138 / 0.7); }
.ui-book .fm-dia.is-done { background: var(--ui-done-light); box-shadow: 0 0 6px rgb(169 208 138 / 0.7); }
.ui-book .fm-dia.is-new { background: var(--ui-new); }
.ui-book .fm-tag-good { flex: none; width: 32px; height: 32px; margin: -4px 0; image-rendering: pixelated; }
.ui-book .fm-tag-good > .ui-cell { display: block; width: 100%; height: 100%; }
.ui-book .fm-pips { display: inline-flex; gap: 5px; align-items: center; }
.ui-book .fm-pips > .fm-dia.is-off { background: transparent; box-shadow: inset 0 0 0 1.5px var(--ui-gold); }
.ui-book .fm-free { padding: 1px 8px; border-radius: 999px; font: 800 11px/16px var(--ui-font); letter-spacing: 0.04em; text-transform: uppercase;
  color: var(--ui-night); background: var(--ui-done-light); }

@media (max-width: 640px) {
  .ui-book .fm-tag { max-width: calc(100vw - 16px); gap: 4px; }
  .ui-book .fm-pill { max-width: calc(100vw - 16px); box-sizing: border-box; gap: 6px; padding: 6px 12px; font-size: 12px; white-space: normal; }
  .ui-book .fm-pill b { font-size: 15px; }
  .ui-book .fm-pill.fm-sym { font-size: 12px; padding: 6px 12px; }
  .ui-book .fm-pill i { min-width: 0; }
}
/* ---- a panel: paper in a gold frame ---- */
.ui-book .fm-stage { position: absolute; inset: 0; display: grid; place-items: center; padding: 16px; pointer-events: auto; z-index: 30;
  background: radial-gradient(120% 90% at 50% 45%, rgb(20 24 36 / 0.45), rgb(10 12 20 / 0.82)); font-family: var(--ui-font); }
.ui-book .fm-panel { position: relative; display: flex; flex-direction: column; gap: 14px; width: min(980px, 100%); max-height: 100%; overflow: auto;
  padding: 30px 40px 34px; color: var(--ui-ink); border-radius: 16px;
  background: radial-gradient(140% 100% at 20% 0%, var(--ui-paper-light), var(--ui-paper) 60%);
  box-shadow: inset 0 0 0 1.5px var(--ui-gold), inset 0 0 0 6px var(--ui-paper), inset 0 0 0 7px rgb(166 137 90 / 0.5), var(--ui-lift);
  animation: fm-in 160ms var(--ui-ease); }
.ui-book.ui-kit .fm-panel { border: 56px solid transparent; border-image: var(--kit-panel) 112 fill / 56px stretch; background: none; box-shadow: var(--ui-lift); padding: 0; border-radius: 0; }
@keyframes fm-in { from { transform: scale(0.97) translateY(6px); } }
@media (prefers-reduced-motion: reduce) { .ui-book .fm-panel, .ui-book .fm-screen { animation: none; } }
.ui-book .fm-small { width: min(620px, 100%); }
.ui-book .fm-head { position: relative; display: grid; justify-items: center; gap: 2px; padding-bottom: 12px; }
.ui-book .fm-head::after { content: ''; position: absolute; left: 18%; right: 18%; bottom: 0; height: 1px; background: linear-gradient(90deg, transparent, var(--ui-gold) 20%, var(--ui-gold) 80%, transparent); }
.ui-book .fm-head h2 { margin: 0; font: 650 34px/1.1 var(--ui-display); letter-spacing: 0.005em; }
.ui-book .fm-head small { font: 700 14px/1.2 var(--ui-font); color: var(--ui-ink-2); letter-spacing: 0.04em; text-transform: uppercase; }
.ui-book .fm-close { position: absolute; top: 0; right: 0; display: grid; place-items: center; width: 40px; height: 40px; padding: 0; border: 0; border-radius: 50%;
  color: var(--ui-ink); background: var(--ui-paper-light); box-shadow: inset 0 0 0 1.5px var(--ui-gold), 0 1px 3px rgb(10 12 20 / 0.2); font: 600 22px/1 var(--ui-font); cursor: pointer; }
.ui-book.ui-kit .fm-close { color: transparent; background: var(--kit-close) center / 100% 100% no-repeat; box-shadow: none; }
.ui-book .fm-btn { display: inline-flex; align-items: center; justify-content: center; gap: 10px; min-height: 46px; padding: 0 24px; border: 0; border-radius: 999px; cursor: pointer;
  color: var(--ui-paper-light); background: linear-gradient(180deg, #56607a, #4a5366 55%, #424a5c); font: 700 16px/1 var(--ui-font); white-space: nowrap;
  box-shadow: inset 0 0 0 1px rgb(211 188 142 / 0.55), inset 0 1px 0 rgb(255 255 255 / 0.14), 0 2px 6px rgb(10 12 20 / 0.22); transition: transform 80ms var(--ui-ease), filter 120ms var(--ui-ease); }
.ui-book .fm-btn:hover { filter: brightness(1.12); }
.ui-book .fm-btn:active { transform: scale(0.97); }
.ui-book .fm-btn.is-gold { color: var(--ui-night); background: linear-gradient(180deg, #f6dfa0, #e2c07a 55%, #cfa863);
  box-shadow: inset 0 0 0 1px rgb(255 247 220 / 0.7), 0 0 0 1px var(--ui-bronze), 0 2px 10px rgb(201 162 94 / 0.45); font: 650 22px/1 var(--ui-display); min-height: 54px; min-width: 300px; }
.ui-book .fm-btn:disabled { color: var(--ui-ink-2); background: var(--ui-paper-2); box-shadow: inset 0 0 0 1px var(--ui-line-strong); cursor: default; filter: none; transform: none; }
.ui-book .fm-strip { display: inline-flex; gap: 4px; padding: 4px; border-radius: 999px; background: var(--ui-paper-3); box-shadow: inset 0 1px 2px rgb(10 12 20 / 0.15); }
.ui-book .fm-strip button { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 20px; border: 0; border-radius: 999px; cursor: pointer;
  color: var(--ui-ink); background: transparent; font: 700 15px/1 var(--ui-font); }
.ui-book .fm-strip button .fm-dia { background: transparent; box-shadow: inset 0 0 0 2px var(--ui-bronze); }
.ui-book .fm-strip button[aria-pressed='true'] .fm-dia { background: var(--ui-gold-bright); box-shadow: 0 0 6px rgb(240 212 138 / 0.7); }
.ui-book .fm-strip button[aria-pressed='true'] { color: var(--ui-paper-light); background: linear-gradient(180deg, #56607a, #4a5366); box-shadow: inset 0 0 0 1px rgb(211 188 142 / 0.55); }
.ui-book .fm-strip button:disabled { opacity: 0.5; cursor: default; }
.ui-book .fm-rule { margin: 0; font: 600 15px/1.45 var(--ui-font); color: var(--ui-ink-2); text-align: center; }

/* ---- the farm panel ---- */
.ui-book .fm-rate { display: grid; justify-items: center; gap: 4px; }
.ui-book .fm-rate strong { font: 650 40px/1.05 var(--ui-display); }
.ui-book .fm-rate span { font: 700 15px/1.2 var(--ui-font); color: var(--ui-ink-2); }
.ui-book .fm-lines { display: grid; gap: 0; margin: 0; padding: 0; list-style: none; }
.ui-book .fm-lines li { display: grid; grid-template-columns: 110px 1fr; gap: 14px; align-items: baseline; padding: 10px 2px; border-bottom: 1px solid var(--ui-line); }
.ui-book .fm-lines li > b { font: 650 17px/1.2 var(--ui-display); color: var(--ui-bronze); }
.ui-book .fm-lines li > span { font: 650 16px/1.4 var(--ui-font); }
.ui-book .fm-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 12px; }
.ui-book .fm-take { font: 700 14px/1.2 var(--ui-font); color: var(--ui-ink-2); }

/* ---- night wells for icons ---- */
.ui-book .fm-well { position: relative; display: grid; place-items: center; flex: none; width: 56px; height: 56px; border-radius: 12px;
  background: radial-gradient(circle at 50% 35%, var(--ui-night-2), var(--ui-night)); box-shadow: inset 0 0 0 1.5px var(--ui-bronze), 0 2px 4px rgb(10 12 20 / 0.25); }
.ui-book .fm-well > .ui-cell { display: block; width: 64%; height: 64%; image-rendering: pixelated; }
.ui-book .fm-well > b { position: absolute; right: -4px; bottom: -4px; min-width: 20px; padding: 1px 5px; border-radius: 8px; font: 800 12px/16px var(--ui-font);
  color: var(--ui-ink); background: var(--ui-paper-light); box-shadow: 0 1px 2px rgb(10 12 20 / 0.35); text-align: center; }
.ui-book .fm-goods { display: flex; flex-wrap: wrap; gap: 12px; justify-content: center; min-height: 60px; }
.ui-book .fm-empty { font: 600 16px/1.4 var(--ui-font); color: var(--ui-ink-2); text-align: center; }

/* ---- the Workbench ---- */
.ui-book .fm-steps { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
.ui-book .fm-steps button { display: inline-flex; align-items: center; justify-content: center; gap: 10px; min-height: 48px; padding: 0 12px; border: 0; border-radius: 999px; cursor: pointer;
  color: var(--ui-paper-light); background: linear-gradient(180deg, #56607a, #4a5366 55%, #424a5c); font: 700 17px/1 var(--ui-font);
  box-shadow: inset 0 0 0 1px rgb(211 188 142 / 0.55), 0 2px 6px rgb(10 12 20 / 0.22); }
.ui-book .fm-steps button[aria-pressed='true'] { color: var(--ui-night); background: linear-gradient(180deg, #f6dfa0, #e2c07a 55%, #cfa863); box-shadow: inset 0 0 0 1px rgb(255 247 220 / 0.7), 0 0 0 1px var(--ui-bronze); }
.ui-book .fm-steps button.is-locked { opacity: 0.55; }
.ui-book .fm-steps .fm-dia { background: currentColor; box-shadow: none; width: 9px; height: 9px; }
.ui-book .fm-kinds { display: flex; justify-content: center; gap: 14px; }
.ui-book .fm-kinds button { width: 72px; height: 72px; padding: 0; border: 0; border-radius: 12px; cursor: pointer;
  background: radial-gradient(circle at 50% 35%, var(--ui-night-2), var(--ui-night)); box-shadow: inset 0 0 0 1.5px var(--ui-bronze); display: grid; place-items: center; }
.ui-book .fm-kinds button[aria-pressed='true'] { box-shadow: inset 0 0 0 2.5px var(--ui-gold-bright), 0 0 14px rgb(240 212 138 / 0.65); }
.ui-book .fm-kinds button > .ui-cell { display: block; width: 64%; height: 64%; image-rendering: pixelated; }
.ui-book .fm-make { display: grid; grid-template-columns: 210px minmax(0, 1fr) minmax(0, 1.2fr); gap: 22px; align-items: start; }
.ui-book .fm-big { display: grid; place-items: center; aspect-ratio: 1; border-radius: 14px; background: radial-gradient(circle at 50% 35%, var(--ui-night-2), var(--ui-night));
  box-shadow: inset 0 0 0 2px var(--ui-bronze), 0 3px 8px rgb(10 12 20 / 0.3); }
.ui-book .fm-big > .ui-cell { display: block; width: 72%; height: 72%; image-rendering: pixelated; }
.ui-book .fm-make h3 { margin: 6px 0 10px; font: 650 26px/1.15 var(--ui-display); }
.ui-book .fm-make h4 { margin: 0 0 8px; font: 700 15px/1.2 var(--ui-font); color: var(--ui-ink-2); }
.ui-book .fm-needs { display: grid; gap: 8px; }
.ui-book .fm-need { display: flex; align-items: center; gap: 12px; padding: 6px 12px 6px 6px; border-radius: 12px; background: var(--ui-paper-light); box-shadow: inset 0 0 0 1px var(--ui-line); font: 650 16px/1.2 var(--ui-font); }
.ui-book .fm-need .fm-well { width: 44px; height: 44px; border-radius: 10px; }
.ui-book .fm-need em { margin-left: auto; font-style: normal; font: 800 14px/1 var(--ui-font); color: var(--ui-done); }
.ui-book .fm-need.is-short em { color: #b0542f; }
.ui-book .fm-fits { display: grid; gap: 12px; padding-left: 22px; border-left: 1px solid var(--ui-line-strong); }
.ui-book .fm-fits h3 { margin: 0 0 4px; font: 650 22px/1.2 var(--ui-display); }
.ui-book .fm-fit { display: grid; grid-template-columns: 20px 56px 1fr; gap: 14px; align-items: center; padding: 12px 16px; border: 0; border-radius: 14px; cursor: pointer; text-align: left;
  color: var(--ui-ink); background: var(--ui-paper-light); box-shadow: inset 0 0 0 1px var(--ui-line-strong); font: inherit; }
.ui-book .fm-fit[aria-pressed='true'] { background: linear-gradient(180deg, #fbf1d6, #f1dfb2); box-shadow: inset 0 0 0 2px var(--ui-gold), 0 0 14px rgb(240 212 138 / 0.45); }
.ui-book .fm-fit .fm-dia { background: transparent; box-shadow: inset 0 0 0 2px var(--ui-bronze); width: 13px; height: 13px; }
.ui-book .fm-fit[aria-pressed='true'] .fm-dia { background: var(--ui-gold-bright); box-shadow: inset 0 0 0 2px var(--ui-bronze); }
.ui-book .fm-fit strong { display: block; font: 650 20px/1.2 var(--ui-display); }
.ui-book .fm-fit small { display: block; font: 700 14px/1.3 var(--ui-font); color: var(--ui-ink-2); }
.ui-book .fm-fit span { display: block; font: 600 14px/1.35 var(--ui-font); }
.ui-book .fm-why { min-height: 20px; margin: 0; font: 700 15px/1.3 var(--ui-font); color: #9b4d2a; text-align: center; }
.ui-book .fm-owned { font: 700 14px/1.3 var(--ui-font); color: var(--ui-ink-2); text-align: center; }

/* ---- the Road kit: a full-screen menu ---- */
.ui-book .fm-screen { position: absolute; inset: 0; z-index: 30; display: grid; grid-template-rows: auto minmax(0, 1fr) auto; pointer-events: auto; font-family: var(--ui-font); color: var(--ui-paper-light);
  background: radial-gradient(120% 85% at 50% 0%, rgb(46 54 84 / 0.95), rgb(24 28 43 / 0.97) 55%, rgb(12 14 22 / 0.98)); animation: fm-up 200ms var(--ui-ease); }
.ui-book.ui-kit .fm-screen { background: var(--kit-stars) 0 0 / 384px 384px repeat, radial-gradient(120% 85% at 50% 0%, rgb(46 54 84 / 0.95), rgb(24 28 43 / 0.97) 55%, rgb(12 14 22 / 0.98)); }
@keyframes fm-up { from { transform: translateY(12px); } }
.ui-book .fm-rail { position: relative; display: flex; align-items: center; gap: 18px; min-height: 76px; padding: 0 28px; }
.ui-book .fm-rail::after { content: ''; position: absolute; left: 0; right: 0; bottom: 8px; height: 1px; background: linear-gradient(90deg, transparent, rgb(211 188 142 / 0.6) 15%, rgb(211 188 142 / 0.6) 85%, transparent); }
.ui-book .fm-rail h2 { margin: 0; font: 650 32px/1 var(--ui-display); text-shadow: 0 2px 8px rgb(0 0 0 / 0.5); }
.ui-book .fm-tabs { display: flex; gap: 12px; margin: 0 auto; }
.ui-book .fm-tabs button { min-height: 44px; padding: 0 20px; border: 0; border-radius: 999px; cursor: pointer; color: var(--ui-paper-light); font: 700 15px/1 var(--ui-font);
  background: rgb(22 26 38 / 0.7); box-shadow: inset 0 0 0 1px rgb(211 188 142 / 0.55); }
.ui-book .fm-tabs button[aria-pressed='true'] { box-shadow: inset 0 0 0 2px var(--ui-gold-bright), 0 0 12px rgb(240 212 138 / 0.5); }
.ui-book .fm-screen .fm-close { position: static; }
.ui-book .fm-kitbody { display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: 28px; align-items: start; width: min(1100px, 100%); margin: 0 auto; padding: 18px 32px; overflow: auto; }
.ui-book .fm-kitbox { display: grid; gap: 14px; padding: 22px 26px 26px; border-radius: 16px; background: rgb(14 17 27 / 0.55); box-shadow: inset 0 0 0 1px rgb(211 188 142 / 0.5); }
.ui-book .fm-kitbox h3 { display: flex; align-items: center; gap: 14px; margin: 0; font: 650 22px/1.2 var(--ui-display); }
.ui-book .fm-kitbox h3::after { content: ''; flex: 1; height: 1px; background: linear-gradient(90deg, rgb(211 188 142 / 0.6), transparent); }
.ui-book .fm-slots, .ui-book .fm-reserve { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
.ui-book .fm-card { position: relative; display: grid; justify-items: center; align-content: center; gap: 8px; min-height: 150px; padding: 14px 10px; border: 0; border-radius: 14px; cursor: pointer;
  color: var(--ui-paper-light); background: radial-gradient(circle at 50% 30%, var(--ui-night-2), var(--ui-night)); box-shadow: inset 0 0 0 1.5px rgb(166 137 90 / 0.8); font: 700 16px/1.2 var(--ui-font); }
.ui-book.ui-kit .fm-card { background: var(--kit-card) center / 100% 100% no-repeat; align-content: start; padding-top: 22px; }
/* On the painted card the name sits on its cream band at the foot, in ink. */
.ui-book.ui-kit .fm-card:not(.is-empty) > .fm-name { position: absolute; left: 8%; right: 8%; bottom: 9%; color: var(--ui-ink); text-shadow: none; font-size: 15px; }
.ui-book.ui-kit .fm-card:not(.is-empty) .fm-count { bottom: auto; top: 10px; }
.ui-book .fm-reserve .fm-card { min-height: 112px; }
.ui-book .fm-card > .ui-cell { display: block; width: 64px; height: 64px; image-rendering: pixelated; }
.ui-book .fm-card[aria-pressed='true'] { box-shadow: inset 0 0 0 2.5px var(--ui-gold-bright), 0 0 18px rgb(240 212 138 / 0.55); }
.ui-book .fm-card.is-empty { color: var(--ui-glass-ink-2); box-shadow: inset 0 0 0 1.5px rgb(211 188 142 / 0.3); background: rgb(14 17 27 / 0.4); }
.ui-book .fm-card.is-none { opacity: 0.45; }
.ui-book .fm-card .fm-num { position: absolute; left: 10px; top: 10px; display: grid; place-items: center; width: 28px; height: 28px; rotate: 45deg; border-radius: 4px;
  background: linear-gradient(180deg, #f6dfa0, #cfa863); box-shadow: 0 0 0 1px var(--ui-bronze); }
.ui-book .fm-card .fm-num > i { rotate: -45deg; font: 800 14px/1 var(--ui-font); font-style: normal; color: var(--ui-night); }
.ui-book .fm-card .fm-count { position: absolute; right: 10px; bottom: 10px; padding: 2px 8px; border-radius: 8px; font: 800 13px/1.2 var(--ui-font); color: var(--ui-ink); background: var(--ui-paper-light); }
.ui-book .fm-detail { display: grid; justify-items: center; gap: 12px; padding: 30px 26px; border-radius: 16px; color: var(--ui-ink);
  background: radial-gradient(140% 100% at 20% 0%, var(--ui-paper-light), var(--ui-paper) 60%); box-shadow: inset 0 0 0 1.5px var(--ui-gold), var(--ui-lift); }
.ui-book.ui-kit .fm-detail { background: var(--kit-detail) center / 100% 100% no-repeat; box-shadow: 0 10px 30px rgb(0 0 0 / 0.4); }
.ui-book .fm-detail > .ui-cell { display: block; width: 112px; height: 112px; image-rendering: pixelated; }
.ui-book .fm-detail h3 { margin: 0; font: 650 30px/1.1 var(--ui-display); text-align: center; }
.ui-book .fm-detail ul { display: grid; gap: 10px; width: 100%; margin: 4px 0 8px; padding: 12px 0 0; list-style: none; border-top: 1px solid var(--ui-gold); }
.ui-book .fm-detail li { display: grid; grid-template-columns: 14px 1fr; gap: 12px; align-items: baseline; font: 650 15px/1.35 var(--ui-font); }
.ui-book .fm-detail li::before { content: ''; width: 9px; height: 9px; rotate: 45deg; background: var(--ui-gold); }
.ui-book .fm-cues { display: flex; justify-content: flex-end; align-items: center; gap: 18px; min-height: 56px; padding: 0 28px; }
.ui-book .fm-cues span { display: inline-flex; align-items: center; gap: 8px; font: 700 15px/1 var(--ui-font); }
.ui-book .fm-cues kbd { padding: 4px 9px; border-radius: 7px; font: 800 13px/1 var(--ui-font); color: var(--ui-ink); background: var(--ui-paper-light); box-shadow: inset 0 -2px 0 var(--ui-paper-3); }
.ui-book .fm-pillbtn { position: absolute; z-index: 31; right: 24px; bottom: 24px; pointer-events: auto; min-width: 0; font-size: 18px; }

@media (max-width: 760px) {
  .ui-book .fm-make { grid-template-columns: 1fr; }
  .ui-book .fm-fits { padding-left: 0; border-left: 0; }
  .ui-book .fm-steps { grid-template-columns: repeat(2, 1fr); }
  .ui-book .fm-kitbody { grid-template-columns: 1fr; padding: 12px 16px; }
  .ui-book .fm-panel { padding: 20px 18px 24px; }
  .ui-book .fm-btn.is-gold { min-width: 0; width: 100%; }
}
`;

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...kids: (Node | string | null)[]): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else node.setAttribute(k, v);
  }
  for (const kid of kids) if (kid !== null) node.append(kid);
  return node;
};
const dia = (state = ''): HTMLElement => el('i', { class: `fm-dia${state ? ` is-${state}` : ''}`, 'aria-hidden': 'true' });

export function install(view: GameView): void {
  const { game } = view;
  const sys = game.systems as Partial<Systems>;
  const book = bookOf(view);
  const art = book.art;
  addStyle(view.root, 'farms', STYLE);

  const icon = (name: string): HTMLElement | null => art.iconElement(name);
  const itemName = (id: string): string => sys.items?.get(id as never)?.name ?? id;
  const itemIcon = (id: string): string => sys.items?.get(id as never)?.icon ?? '';
  const well = (item: string, count?: number): HTMLElement => el('span', { class: 'fm-well' }, icon(itemIcon(item)), count !== undefined ? el('b', {}, String(count)) : null);

  // ---------------------------------------------------------------- the panels' one stage
  let open: { name: string; root: HTMLElement; redraw: () => void } | null = null;

  function show(name: string, root: HTMLElement, redraw: () => void): void {
    close();
    open = { name, root, redraw };
    view.root.append(root);
    view.setPaused(PAUSE, true);
    game.player.busy = true;
    document.exitPointerLock?.();
    redraw();
    game.events.emit('ui.sound', { sound: 'open' });
  }

  function close(): void {
    if (!open) return;
    open.root.remove();
    open = null;
    view.setPaused(PAUSE, false);
    game.player.busy = false;
    book.settle();
    game.events.emit('ui.sound', { sound: 'close' });
  }

  const closeButton = (): HTMLElement => {
    const button = el('button', { class: 'fm-close', type: 'button', 'aria-label': 'Close' }, '×');
    button.addEventListener('click', close);
    return button;
  };

  // ---------------------------------------------------------------- the land's farms
  /** Goods a minute as one short number. */
  const rate = (n: number): string => (n >= 10 ? String(Math.round(n)) : n.toFixed(1));
  /** Three diamonds, gold for each pip. */
  const pips = (n: number): HTMLElement[] => [0, 1, 2].map((k) => el('i', { class: `fm-dia${k < n ? '' : ' is-off'}`, 'aria-hidden': 'true' }));
  /** The best farm of this id the land found, or null. */
  const bestFound = (id: FarmId): FoundFarm | null => {
    let best: FoundFarm | null = null;
    for (const f of sys.farms?.found?.() ?? []) if (f.id === id && (!best || f.pips > best.pips || (f.pips === best.pips && f.perMinute > best.perMinute))) best = f;
    return best;
  };

  // ---------------------------------------------------------------- the farm panel
  function farmPanel(id: FarmId): void {
    const def = farmDef(id);
    const stage = el('div', { class: 'fm-stage', 'data-panel': 'farm' });
    const panel = el('section', { class: 'fm-panel fm-small', role: 'dialog', 'aria-label': def.name });
    stage.append(panel);
    stage.addEventListener('click', (e) => { if (e.target === stage) close(); });
    let why = false;
    const redraw = (): void => {
      const farm = sys.farms?.get(id);
      if (!farm) return;
      // The land's best farm of this kind, found by counting what it made.
      const found = bestFound(id);
      const now = found
        ? `${rate(found.perMinute)} ${def.id === 'field' ? 'wheat' : 'goods'} a minute, ${found.pips} of 3 pips${found.handsFree ? ', hands-free' : ''}`
        : 'Nothing made here yet.';
      const lines = el('ul', { class: 'fm-lines' },
        el('li', {}, el('b', {}, 'Rule'), el('span', {}, def.rule)),
        el('li', {}, el('b', {}, 'Now'), el('span', { 'data-key': 'symptom' }, found ? `${now}${found.living ? '' : ' Not living yet: it needs goods in two different minutes.'}` : now)),
        why ? el('li', {}, el('b', {}, 'Better'), el('span', { 'data-key': 'fix' }, def.route)) : null,
      );
      const whyButton = el('button', { class: 'fm-btn', type: 'button', 'data-key': 'why' }, why ? 'Hide the fix' : 'Why?');
      whyButton.addEventListener('click', () => { why = !why; redraw(); });
      const row = el('div', { class: 'fm-row' }, whyButton);
      if (def.takes) {
        const strip = el('div', { class: 'fm-strip', role: 'group', 'aria-label': 'Give or take' });
        for (const mode of ['give', 'take'] as const) {
          const b = el('button', { type: 'button', 'aria-pressed': String(farm.mode === mode), 'data-key': mode }, dia(), mode === 'give' ? 'Give' : 'Take');
          if (mode === 'take' && (farm.away > 0 || farm.take <= 0) && farm.mode !== 'take') b.setAttribute('disabled', '');
          b.addEventListener('click', () => {
            (sys.farms as FarmsApi | undefined)?.setMode?.(id, mode);
            redraw();
          });
          strip.append(b);
        }
        row.append(strip);
        row.append(el('span', { class: 'fm-take' }, farm.away > 0 ? `Quiet for ${farm.away} more ${farm.away === 1 ? 'day' : 'days'}` : `Take: ${farm.take} now · quiet 3 days`));
      }
      panel.replaceChildren(
        el('header', { class: 'fm-head' }, el('small', {}, def.kind === 'wild' ? 'Wild farm' : def.kind === 'beast' ? 'Beast farm' : 'Crop farm'), el('h2', {}, def.name), closeButton()),
        el('div', { class: 'fm-rate' }, el('strong', { 'data-key': 'rate' }, found ? `${rate(found.perMinute)} a minute` : farm.at ? 'No goods counted yet' : 'Not built yet'),
          found ? el('span', { class: 'fm-pips', 'aria-label': `${found.pips} of 3 pips` }, ...pips(found.pips)) : el('span', {}, '')),
        lines,
        row,
        el('p', { class: 'fm-rule' }, def.choice),
      );
    };
    show('farm', stage, redraw);
  }

  // ---------------------------------------------------------------- a collector chest
  function chestPanel(id: string): void {
    const placed = sys.placeables?.all().find((p) => p.id === id);
    const name = (placed && sys.placeables?.defs().find((d) => d.kind === placed.kind)?.name) ?? 'Chest';
    const stage = el('div', { class: 'fm-stage', 'data-panel': 'collector' });
    const panel = el('section', { class: 'fm-panel fm-small', role: 'dialog', 'aria-label': name });
    stage.append(panel);
    stage.addEventListener('click', (e) => { if (e.target === stage) close(); });
    const redraw = (): void => {
      const stacks = sys.machines?.chest(id) ?? [];
      const held = stacks.reduce((n, s) => n + s.count, 0);
      // What this chest holds at most: 40 for a small chest, 400 for a big one (the storage module's sizes).
      const holds = sys.machines?.store?.holds(id) || sys.machines?.chestSize || 40;
      const take = el('button', { class: 'fm-btn is-gold', type: 'button', 'data-key': 'take-all' }, 'Take all');
      if (!held) take.setAttribute('disabled', '');
      take.addEventListener('click', () => { sys.machines?.empty(id); redraw(); });
      panel.replaceChildren(
        el('header', { class: 'fm-head' }, el('small', {}, `${held} of ${holds}`), el('h2', {}, name), closeButton()),
        held ? el('div', { class: 'fm-goods' }, ...stacks.map((s) => well(s.id, s.count))) : el('p', { class: 'fm-empty' }, 'Empty. Goods come in by its mouth, the side it faces, by a chute, or from your hand.'),
        el('div', { class: 'fm-row' }, take),
      );
    };
    show('collector', stage, redraw);
  }

  // ---------------------------------------------------------------- the Workbench
  type Pick = WeaponKind | 'armor';
  const benchState: { tier: GearTier; pick: Pick; fitting: FittingId | null } = { tier: 2, pick: 'sword', fitting: null };

  function benchPanel(): void {
    const bench = sys.bench;
    if (!bench) return;
    const gear = bench.gear();
    benchState.pick = gear.weapon;
    // Open on the next step the weapon in hand can take.
    benchState.tier = Math.min(4, gear.tier + 1) as GearTier;
    benchState.fitting = null;
    const stage = el('div', { class: 'fm-stage', 'data-panel': 'bench' });
    const panel = el('section', { class: 'fm-panel', role: 'dialog', 'aria-label': 'Workbench' });
    stage.append(panel);
    stage.addEventListener('click', (e) => { if (e.target === stage) close(); });
    const redraw = (): void => {
      const step = GEAR_STEPS[benchState.tier - 1];
      const pick = benchState.pick;
      const fits = step.fittings;
      if (benchState.fitting && !fits.includes(benchState.fitting)) benchState.fitting = null;
      if (!benchState.fitting && fits.length) benchState.fitting = fits[0];
      const make: BenchMake | null = benchState.tier === 1 ? null : pick === 'armor' ? { what: 'armor', tier: benchState.tier } : { what: pick, tier: benchState.tier, fitting: benchState.fitting as FittingId };
      const steps = el('div', { class: 'fm-steps', role: 'group', 'aria-label': 'Step' });
      for (const s of GEAR_STEPS) {
        const b = el('button', { type: 'button', 'aria-pressed': String(s.tier === benchState.tier), 'data-key': `step-${s.tier}` }, dia(), s.name.replace(' and ', ' & '));
        b.addEventListener('click', () => { benchState.tier = s.tier; redraw(); });
        steps.append(b);
      }
      const kinds = el('div', { class: 'fm-kinds', role: 'group', 'aria-label': 'What to make' });
      for (const k of ['sword', 'bow', 'staff', 'armor'] as const) {
        const b = el('button', { type: 'button', 'aria-pressed': String(k === pick), 'aria-label': k, 'data-key': k }, icon(GEAR_ICONS[k][benchState.tier - 1]));
        b.addEventListener('click', () => { benchState.pick = k; redraw(); });
        kinds.append(b);
      }
      const name = pick === 'armor' ? step.armor : step.weapons[pick];
      const needs = el('div', { class: 'fm-needs' });
      for (const need of make ? bench.cost(make) : []) {
        const have = sys.inventory?.count(need.id) ?? 0;
        needs.append(el('div', { class: `fm-need${have < need.count ? ' is-short' : ''}` }, well(need.id), el('span', {}, itemName(need.id)), el('em', {}, `${Math.min(have, need.count)} / ${need.count}`)));
      }
      if (!make) needs.append(el('p', { class: 'fm-empty' }, 'A loan from the guild. Everything better, you make.'));
      const fitsBox = el('div', { class: 'fm-fits' }, el('h3', {}, pick === 'armor' || !fits.length ? 'No fitting at this step.' : 'Choose one fitting.'));
      if (pick !== 'armor') {
        for (const f of fits) {
          const fit = FITTINGS[f];
          const b = el('button', { class: 'fm-fit', type: 'button', 'aria-pressed': String(f === benchState.fitting), 'data-key': f },
            dia(), el('span', { class: 'fm-well' }, icon(FITTING_ICONS[f])),
            el('span', {}, el('strong', {}, fit.name), el('small', {}, fit.needs.map(itemName).join(' and ')), el('span', {}, fit.does)));
          b.addEventListener('click', () => { benchState.fitting = f; redraw(); });
          fitsBox.append(b);
        }
      }
      const reason = make ? bench.why(make) : 'The guild issue is a loan, not made.';
      const makeButton = el('button', { class: 'fm-btn is-gold', type: 'button', 'data-key': 'make' }, 'Make');
      if (reason) makeButton.setAttribute('disabled', '');
      makeButton.addEventListener('click', () => {
        if (!make || !bench.make(make)) return;
        game.events.emit('toast', { text: `Made: ${name}${make.what !== 'armor' ? `, with the ${FITTINGS[make.fitting].name.toLowerCase()}` : ''}.`, icon: GEAR_ICONS[pick][benchState.tier - 1] });
        redraw();
      });
      const owned = bench.weapons().map((w) => `${GEAR_STEPS[w.tier - 1].weapons[w.weapon]}${w.fitting ? ` (${FITTINGS[w.fitting].name.toLowerCase()})` : ''}`).join(', ');
      panel.replaceChildren(
        el('header', { class: 'fm-head' }, el('h2', {}, 'Workbench'), closeButton()),
        steps,
        kinds,
        el('div', { class: 'fm-make' },
          el('div', { class: 'fm-big' }, icon(GEAR_ICONS[pick][benchState.tier - 1])),
          el('div', {}, el('h3', {}, name), el('h4', {}, 'Recipe'), needs),
          fitsBox),
        el('p', { class: 'fm-why', 'data-key': 'why' }, reason && make ? reason : ''),
        el('div', { class: 'fm-row' }, makeButton),
        el('p', { class: 'fm-owned' }, `In hand: ${GEAR_STEPS[bench.gear().tier - 1].weapons[bench.gear().weapon]}. You own: ${owned}. Armour: ${GEAR_STEPS[bench.gear().armor - 1].armor}.`),
      );
    };
    show('bench', stage, redraw);
  }

  // ---------------------------------------------------------------- the Road kit
  const kitState: { slot: 0 | 1 | 2; shown: KitId | null } = { slot: 0, shown: null };
  function kitPanel(): void {
    const bench = sys.bench;
    if (!bench) return;
    const screen = el('div', { class: 'fm-screen', role: 'dialog', 'aria-label': 'Road kit', 'data-panel': 'kit' });
    const redraw = (): void => {
      const gear = bench.gear();
      const count = (id: KitId): number => sys.inventory?.count(id) ?? 0;
      const slots = el('div', { class: 'fm-slots' });
      gear.kit.forEach((kit, i) => {
        const b = el('button', { class: `fm-card${kit ? '' : ' is-empty'}`, type: 'button', 'aria-pressed': String(i === kitState.slot), 'data-key': `slot-${i + 1}` },
          el('span', { class: 'fm-num' }, el('i', {}, String(i + 1))),
          kit ? icon(itemIcon(kit)) : null, el('span', { class: 'fm-name' }, kit ? KIT[kit].name : 'Empty'), kit ? el('span', { class: 'fm-count' }, `×${count(kit)}`) : null);
        b.addEventListener('click', () => { kitState.slot = i as 0 | 1 | 2; if (kit) kitState.shown = kit; redraw(); });
        slots.append(b);
      });
      const reserve = el('div', { class: 'fm-reserve' });
      for (const id of KIT_IDS) {
        const b = el('button', { class: `fm-card${count(id) ? '' : ' is-none'}`, type: 'button', 'aria-pressed': String(id === kitState.shown), 'data-key': id },
          icon(itemIcon(id)), el('span', { class: 'fm-name' }, KIT[id].name), count(id) ? el('span', { class: 'fm-count' }, `×${count(id)}`) : null);
        b.addEventListener('click', () => { kitState.shown = id; redraw(); });
        reserve.append(b);
      }
      const shown = kitState.shown ?? gear.kit.find((k) => k !== null) ?? KIT_IDS[0];
      const equip = el('button', { class: 'fm-btn is-gold', type: 'button', 'data-key': 'equip' }, gear.kit.includes(shown) ? 'Take out' : 'Equip');
      if (!gear.kit.includes(shown) && count(shown) <= 0) equip.setAttribute('disabled', '');
      equip.addEventListener('click', () => {
        const at = gear.kit.indexOf(shown);
        if (at >= 0) bench.equip(at as 0 | 1 | 2, null);
        else bench.equip(kitState.slot, shown);
        redraw();
      });
      const things = KIT[shown].needs.map(itemName).join(' and ');
      screen.replaceChildren(
        el('header', { class: 'fm-rail' }, el('h2', {}, 'Road kit'), tabs('kit'), closeButton()),
        el('div', { class: 'fm-kitbody' },
          el('div', { class: 'fm-kitbox' }, el('h3', {}, `Equipped (${gear.kit.filter(Boolean).length}/3)`), slots, el('h3', {}, `Reserve (${KIT_IDS.reduce((n, id) => n + count(id), 0)})`), reserve),
          el('aside', { class: 'fm-detail', 'data-key': 'detail' }, icon(itemIcon(shown)), el('h3', {}, KIT[shown].name),
            el('ul', {}, el('li', {}, `${things[0].toUpperCase()}${things.slice(1)}. Made at the workbench.`), el('li', {}, KIT[shown].does), el('li', {}, 'Used up when it works.')),
            equip)),
        el('footer', { class: 'fm-cues' }, el('span', {}, el('kbd', {}, '1-3'), 'Slot'), el('span', {}, el('kbd', {}, 'K'), 'Close'), el('span', {}, el('kbd', {}, 'Esc'), 'Close')),
      );
    };
    show('kit', screen, redraw);
  }

  function tabs(on: 'kit' | 'bench'): HTMLElement {
    const box = el('nav', { class: 'fm-tabs' });
    for (const [name, label] of [['kit', 'Road kit'], ['bench', 'Workbench']] as const) {
      const b = el('button', { type: 'button', 'aria-pressed': String(name === on) }, label);
      b.addEventListener('click', () => (name === 'kit' ? kitPanel() : benchPanel()));
      box.append(b);
    }
    return box;
  }

  // ---------------------------------------------------------------- the gold pill on the Make panel
  const pill = el('button', { class: 'fm-btn is-gold fm-pillbtn', type: 'button', 'data-key': 'open-bench' }, 'Workbench: gear and fittings');
  pill.style.display = 'none';
  pill.addEventListener('click', () => {
    book.ui.close();
    benchPanel();
  });
  view.root.append(pill);
  book.onPanel((panel) => { pill.style.display = panel === 'make' ? '' : 'none'; });

  // ---------------------------------------------------------------- what the rules ask to open
  game.events.on('ui.open', ({ panel, detail }) => {
    if (panel === 'farm' && detail) farmPanel(detail as FarmId);
    else if (panel === 'collector' && detail) chestPanel(detail);
    else if (panel === 'bench') benchPanel();
    else if (panel === 'kit') kitPanel();
  });

  window.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
    if (open && (event.code === 'Escape' || (event.code === 'KeyK' && (open.name === 'kit' || open.name === 'bench')))) {
      event.preventDefault();
      event.stopImmediatePropagation();
      close();
      return;
    }
    if (open?.name === 'kit' && /^Digit[123]$/.test(event.code)) {
      kitState.slot = (Number(event.code.slice(5)) - 1) as 0 | 1 | 2;
      event.stopImmediatePropagation();
      open.redraw();
      return;
    }
    if (!open && event.code === 'KeyK' && view.started && !book.menuOpen && book.panel === null && !(sys.talk?.active ?? false)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      kitPanel();
    }
  }, { capture: true });

  // ---------------------------------------------------------------- the rate tags over the world
  // One tag a farm the land found: the good's picture, the farm's name, one number, pips, and hands-free.
  // The leader's left, top, width and turn as last written, in hundredths: the page is written only when one moves.
  interface Tag { leader: HTMLElement; root: HTMLElement; good: HTMLElement; title: HTMLElement; sub: HTMLElement; pips: HTMLElement[]; free: HTMLElement; farmId?: string | null; good0: string; tenths: number; pip: number; handsFree: boolean; seen: number; alive: number; shown: boolean; line: Int32Array; place: (x: number, y: number, reach?: number, box?: LabelBox, plot?: readonly LabelBox[]) => boolean }
  const tags = new Map<number, Tag>();
  const spareTags: Tag[] = [];
  const layout = worldLabelLayout(view.root);
  const point = { x: 0, y: 0 };
  const placedBox: LabelBox = { x: 0, y: 0, w: 0, h: 0 };
  const feet = { x: 0, y: 0 }, head = { x: 0, y: 0 };
  const ordered: FoundFarm[] = [];
  let pass = 0;
  const tagOrder = { pass: 0 };
  const keyOf = (f: FoundFarm): number => {
    const legacy = sites.indexOf(f);
    return legacy < 0 ? f.origin.x * 65536 + f.origin.z : Number.MIN_SAFE_INTEGER + legacy;
  };
  function tagFor(farm: FoundFarm): Tag {
    const key = keyOf(farm);
    let tag = tags.get(key);
    if (!tag && spareTags.length) {
      tag = spareTags.pop()!;
      tag.root.dataset.farm = farm.id ?? '';
      tag.good0 = '';
      tags.set(key, tag);
    }
    if (!tag) {
      const good = el('span', { class: 'fm-tag-good', 'aria-hidden': 'true' });
      const title = el('b');
      const sub = el('i');
      const dots = pips(0);
      const free = el('span', { class: 'fm-free' }, 'hands-free');
      const root = el('div', { class: 'fm-tag', 'data-farm': farm.id ?? '' },
        el('div', { class: 'fm-pill' }, good, title, sub, el('span', { class: 'fm-pips' }, ...dots), free));
      const leader = el('span', { class: 'fm-leader', 'aria-hidden': 'true' });
      root.append(leader);
      view.root.append(root);
      tag = { leader, root, good, title, sub, pips: dots, free, good0: '', tenths: -1, pip: -1, handsFree: false, seen: 0, alive: 0, shown: true, line: new Int32Array(4).fill(-1 << 30), place: layout.register(root, tagOrder) };
      tags.set(key, tag);
    }
    return tag;
  }
  /** The interactable the hero faces, `farm:<id>` when it is a farm. */
  let active = '';
  /** True for the farm the hero faces: compared in place, so no id is cut out of `active`. */
  const isActive = (f: FoundFarm): boolean =>
    !!f.id && active.length === f.id.length + 5 && active.startsWith('farm:') && active.endsWith(f.id);
  /** Each of `ordered`'s distance from the hero, in the same order; the faced farm counts as nearest. */
  let orderedBy = new Float64Array(16);
  // An old site's interaction still exists before the new board has counted its first good.
  // Until then its measured rate and pips are both zero, as in the panel.
  const sites = FARM_IDS.map((id): FoundFarm => ({
    id, good: farmDef(id).gives[0], origin: { x: 0, z: 0 },
    perMinute: 0, pips: 0, living: false, handsFree: false,
  }));
  const candidates: FoundFarm[] = [];
  view.onSimStep(() => {
    const found = sys.farms?.found?.();
    let count = 0;
    if (found) for (let i = 0; i < found.length; i++) candidates[count++] = found[i];
    for (let i = 0; i < sites.length; i++) {
      const site = sites[i], old = sys.farms?.get?.(FARM_IDS[i]);
      if (!old?.at) continue;
      site.origin.x = Math.floor(old.at.x);
      site.origin.z = Math.floor(old.at.z);
      let counted = false;
      if (found) for (let j = 0; j < found.length; j++) {
        if (found[j].id === site.id) { counted = true; break; }
      }
      if (!counted) candidates[count++] = site;
    }
    if (count > orderedBy.length) orderedBy = new Float64Array(count * 2);
    const me = view.playerPosition;
    active = book.ui.promptTarget;
    for (let i = 0; i < count; i++) {
      const farm = candidates[i];
      const dx = farm.origin.x + 0.5 - me.x, dz = farm.origin.z + 0.5 - me.z;
      const d = isActive(farm) ? -1 : Math.sqrt(dx * dx + dz * dz);
      let k = i;
      while (k > 0 && orderedBy[k - 1] > d) {
        ordered[k] = ordered[k - 1];
        orderedBy[k] = orderedBy[k - 1];
        k--;
      }
      ordered[k] = farm;
      orderedBy[k] = d;
    }
    ordered.length = count;
  });

  // A diagonal ditch leaves room alongside it that a single bounding box would cover.
  const plotBands = Array.from({ length: 8 }, (): LabelBox => ({ x: 0, y: 0, w: 0, h: 0 }));
  const corner = { x: 0, y: 0 };
  function includeTile(board: Board, i: number, height: number, bandWidth: number) {
    const x = board.colX(i) + .5, z = board.colZ(i) + .5, y = board.run.s.tiles[i].h + 1;
    if (!view.project(x, y, z, corner)) return;
    const left = corner.x - 22, right = corner.x + 22, bottom = corner.y + 16;
    const top = view.project(x, y + height, z, corner) ? corner.y - 12 : 0;
    const first = Math.max(0, Math.floor(left / bandWidth));
    const last = Math.min(plotBands.length - 1, Math.floor(right / bandWidth));
    for (let n = first; n <= last; n++) {
      const band = plotBands[n];
      band.x = Math.min(band.x, Math.max(left, n * bandWidth));
      band.y = Math.min(band.y, top);
      band.w = Math.max(band.w, Math.min(right, (n + 1) * bandWidth));
      band.h = Math.max(band.h, bottom);
    }
  }
  function protectPlot(board: Board, x: number, z: number) {
    const bandWidth = Math.max(1, view.root.clientWidth / plotBands.length);
    for (let n = 0; n < plotBands.length; n++) {
      const band = plotBands[n];
      band.x = band.y = Infinity; band.w = band.h = -Infinity;
    }
    const { busy, wet } = board.run.land, actors = board.run.s.actors;
    for (let n = 0; n < busy.length + wet.length + actors.length; n++) {
      const bed = n < busy.length, water = n - busy.length < wet.length;
      const i = bed ? busy[n] : water ? wet[n - busy.length] : actors[n - busy.length - wet.length].at;
      if (i < 0 || Math.abs(board.colX(i) + .5 - x) > 12 || Math.abs(board.colZ(i) + .5 - z) > 12) continue;
      includeTile(board, i, bed ? 1.5 : water ? .2 : 2, bandWidth);
    }
    for (let n = 0; n < plotBands.length; n++) {
      const band = plotBands[n];
      band.w -= band.x; band.h -= band.y;
    }
    return plotBands;
  }
  /** Hides a tag no longer found, and keeps it for the next farm; one only out of reach is hidden. */
  function sweep(tag: Tag, key: number): void {
    if (tag.seen === pass) return;
    hide(tag);
    if (tag.alive !== pass) {
      spareTags.push(tag);
      tags.delete(key);
    }
  }
  function hide(tag: Tag): void {
    if (!tag.shown) return;
    tag.shown = false;
    tag.root.style.display = 'none';
  }
  view.onFrame(() => {
    if (!ordered.length && !tags.size) return;
    const board = landOf(game)?.board() ?? null;
    const me = view.playerPosition;
    const hidden = !view.started || open !== null || book.covered || book.menuOpen || game.player.busy;
    let heroProtected = false;
    tagOrder.pass = ++pass;
    for (let k = 0; k < ordered.length; k++) {
      const tag = tags.get(keyOf(ordered[k]));
      if (tag) tag.alive = pass;
    }
    let shown = 0;
    for (let k = 0; k < ordered.length; k++) {
      const farm = ordered[k];
      const x = farm.origin.x + 0.5, z = farm.origin.z + 0.5;
      const i = board ? board.index(farm.origin.x, farm.origin.z) : -1;
      const y = board && i >= 0 ? board.run.s.tiles[i].h + 1 : me.y;
      const dx = x - me.x, dz = z - me.z;
      const near = !hidden && dx * dx + dz * dz <= TAG_NEAR * TAG_NEAR;
      const oldSite = sites.includes(farm) && farm.id ? sys.farms?.get(farm.id)?.at : null;
      const on = near ? view.project(oldSite?.x ?? x, oldSite?.y ?? (y + 1.1 + view.lift(x, y, z)), oldSite?.z ?? z, point) : null;
      if (!on) continue;
      const tag = tagFor(farm);
      tag.seen = pass;
      if (!tag.shown) {
        tag.shown = true;
        tag.root.style.display = '';
      }
      const tenths = Math.round(farm.perMinute * 10);
      if (tag.farmId !== farm.id || tag.good0 !== farm.good || tag.tenths !== tenths || tag.pip !== farm.pips || tag.handsFree !== farm.handsFree) {
        const name = farm.id ? farmDef(farm.id).name : itemName(farm.good);
        if (tag.farmId !== farm.id || tag.good0 !== farm.good) {
          tag.root.dataset.farm = farm.id ?? '';
          tag.title.textContent = name;
        }
        if (tag.good0 !== farm.good) {
          const picture = icon(itemIcon(farm.good));
          if (picture) tag.good.replaceChildren(picture);
        }
        if (tag.tenths !== tenths) tag.sub.textContent = `· ${rate(farm.perMinute)} a min`;
        if (tag.pip !== farm.pips)
          for (let k = 0; k < tag.pips.length; k++) tag.pips[k].className = k < farm.pips ? 'fm-dia' : 'fm-dia is-off';
        // A new tag also needs the correct initial display when both values are false.
        if (tag.pip < 0 || tag.handsFree !== farm.handsFree) tag.free.style.display = farm.handsFree ? '' : 'none';
        tag.farmId = farm.id;
        tag.good0 = farm.good;
        tag.tenths = tenths;
        tag.pip = farm.pips;
        tag.handsFree = farm.handsFree;
        tag.root.setAttribute('aria-label', `${name}: ${rate(farm.perMinute)} ${itemName(farm.good)} a minute, ${farm.pips} of 3 pips${farm.handsFree ? ', hands-free' : ''}`);
      }
      if (!heroProtected) {
        layout.protectHero(view.project(me.x, me.y, me.z, feet), view.project(me.x, me.y + 2, me.z, head));
        heroProtected = true;
      }
      const plot = !oldSite && board && i >= 0 ? protectPlot(board, x, z) : undefined;
      const placed = tag.place(on.x, on.y, shown === 0 ? Infinity : 240, placedBox, plot);
      if (placed) {
        shown++;
        const rect = placedBox;
        const lx = Math.max(0, Math.min(rect.w, on.x - rect.x));
        const ly = on.y >= rect.y + rect.h ? rect.h : on.y <= rect.y ? 0 : on.y - rect.y;
        const dx = on.x - rect.x - lx, dy = on.y - rect.y - ly;
        // In hundredths of a pixel and of a radian: each style is written, and its words built, only when it moves.
        const line = tag.line;
        const left = Math.round(lx * 100), top = Math.round(ly * 100);
        const width = Math.round(Math.sqrt(dx * dx + dy * dy) * 100), turn = Math.round(Math.atan2(dy, dx) * 100);
        if (line[0] !== left) { line[0] = left; tag.leader.style.left = `${left / 100}px`; }
        if (line[1] !== top) { line[1] = top; tag.leader.style.top = `${top / 100}px`; }
        if (line[2] !== width) { line[2] = width; tag.leader.style.width = `${width / 100}px`; }
        if (line[3] !== turn) { line[3] = turn; tag.leader.style.transform = `rotate(${turn / 100}rad)`; }
      } // place() keeps an obstructed tag hidden until a position opens up.
    }
    // A farm no longer found loses its tag; one out of reach only hides it.
    tags.forEach(sweep);
  });
}

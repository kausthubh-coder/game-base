// The title screen, the pause menu, Settings and the end card.

import { add, h, keycaps } from './dom.ui.ts';
import { DEFAULT_KEYS, QUALITIES, SIZES } from './logic.ui.ts';
import type { PanelView, Quality, UiContext, VolumeChannel } from './types.ui.ts';

const button = (label: string, onclick: () => void, extra: Record<string, string | boolean | null> = {}): HTMLButtonElement =>
  h('button', { class: 'gu-btn', type: 'button', onclick, ...extra }, label);

/** A menu button with a line icon before its label, when the options give one. */
const iconButton = (ctx: UiContext, icon: string, label: string, onclick: () => void, extra: Record<string, string | boolean | null> = {}): HTMLButtonElement => {
  const element = button(label, onclick, extra);
  const art = ctx.options.ornament?.(icon);
  if (art) {
    element.classList.add('gu-btn-icon');
    element.prepend(h('span', { class: 'gu-btn-ornament', 'aria-hidden': true }, art));
  }
  return element;
};

/**
 * The title: one button, Begin, because a browser holds sound back until the first press and the film begins with
 * Hobb's voice. With nothing saved, Begin starts a new game and its film. With a save, Begin carries on from it, and a
 * quieter New game under it starts over, after asking. Settings and Account are small round buttons at the foot.
 * `account` is true when a view has given the interface an Account panel: signing in there brings a save from
 * another device.
 */
export function titlePanel(ctx: UiContext, account: boolean): PanelView {
  const body = h('div', { class: 'gu-plate' });
  /** True while New game waits for a second click, because a save would be replaced. */
  let asking = false;
  const start = (): void => {
    ctx.sound('click');
    ctx.options.newGame();
    ctx.ui.close();
  };
  const carryOn = (): void => {
    ctx.sound('click');
    ctx.options.continueGame();
    ctx.ui.close();
  };
  /** A small round button with a line icon and a name for the ear and the pointer. */
  const round = (icon: string, label: string, onclick: () => void, key: string): HTMLButtonElement =>
    h('button', { class: 'gu-title-round', type: 'button', 'aria-label': label, title: label, 'data-key': key, onclick },
      ctx.options.ornament?.(icon) ?? h('span', { 'aria-hidden': true }, label[0]));
  const view: PanelView = {
    title: 'The Mark',
    className: 'gu-panel-plate',
    framed: false,
    body,
    render() {
      const saved = ctx.options.hasSave();
      const menu = h('div', { class: 'gu-menu' });
      if (asking) {
        menu.append(
          h('p', { class: 'gu-menu-note' }, 'A new game replaces the one you saved.'),
          button('Start a new game', start, { 'data-key': 'title:replace' }),
          button('Keep my save', () => { asking = false; view.render(); body.querySelector<HTMLElement>('[data-key="title:continue"]')?.focus(); }, { 'data-key': 'title:keep', class: 'gu-btn gu-primary' }),
        );
      } else {
        add(menu,
          saved
            ? button('Begin', carryOn, { 'data-key': 'title:continue', class: 'gu-btn gu-primary gu-title-begin' })
            : button('Begin', start, { 'data-key': 'title:new', class: 'gu-btn gu-primary gu-title-begin' }),
          h('p', { class: 'gu-menu-note gu-title-note' }, saved ? 'Carries on from your save.' : 'With sound. Hold any key to skip the film.'),
          saved && button('New game', () => {
            asking = true;
            view.render();
            body.querySelector<HTMLElement>('[data-key="title:keep"]')?.focus();
          }, { 'data-key': 'title:new', class: 'gu-btn gu-title-quiet' }),
        );
      }
      const foot = h('div', { class: 'gu-title-foot' });
      add(foot,
        round('settings', 'Settings', () => ctx.ui.open('settings'), 'title:settings'),
        account && round('account', 'Account', () => ctx.ui.open('account'), 'title:account'),
        // The page with every thread that made the game (built/index.html), in a new tab so the title stays.
        h('a', { class: 'gu-title-made', href: './built/', target: '_blank', rel: 'noopener', 'data-key': 'title:built' },
          h('span', { class: 'gu-title-made-mark', 'aria-hidden': true }), 'See how it was built'),
      );
      body.replaceChildren(h('h1', { class: 'gu-chapter gu-title-name' }, h('small', { class: 'gu-title-act' }, 'Act 1 · First-half beta'), 'The Mark'), menu);
      if (!asking) body.append(h('p', { class: 'gu-menu-note' }, 'This beta covers the story through the Lamp Gallery. Later chapters are unfinished.'), foot);
    },
  };
  return view;
}

/** `account` is true when a view has given the interface an Account panel to open. */
export function pausePanel(ctx: UiContext, account: boolean): PanelView {
  const body = h('div', { class: 'gu-pause' });
  /** A large tile that leaves the pause menu for another screen: its icon, its name and its key. */
  const tile = (icon: string, label: string, key: string, onclick: () => void): HTMLElement =>
    h('button', { class: 'gu-tile', type: 'button', 'data-key': `pause:${icon}`, onclick: () => { ctx.sound('click'); onclick(); } },
      h('span', { class: 'gu-tile-icon', 'aria-hidden': true }, ctx.options.ornament?.(icon) ?? null),
      h('span', { class: 'gu-tile-name' }, label),
      h('kbd', { 'aria-hidden': true }, key),
    );
  return {
    title: 'Paused',
    className: 'gu-panel-pause',
    body,
    render() {
      const tiles = h('nav', { class: 'gu-tiles', 'aria-label': 'Go to' });
      add(tiles,
        tile('bag', 'Bag', 'B', () => ctx.ui.open('bag')),
        ctx.options.hasAlmanac?.() && tile('almanac', 'Almanac', 'Tab', () => ctx.ui.open('almanac')),
        tile('quests', 'Quests', 'J', () => ctx.ui.open('quests')),
        ctx.options.openMap && tile('map', 'Map', 'M', () => { ctx.ui.close(); ctx.options.openMap?.(); }),
      );
      const menu = h('div', { class: 'gu-menu' });
      add(menu,
        iconButton(ctx, 'resume', 'Resume', () => ctx.ui.close(), { class: 'gu-btn gu-primary' }),
        iconButton(ctx, 'settings', 'Settings', () => ctx.ui.open('settings')),
        account && iconButton(ctx, 'account', 'Account', () => ctx.ui.open('account'), { 'data-key': 'pause:account' }),
        iconButton(ctx, 'save-quit', 'Save and return to title', () => { ctx.sound('click'); ctx.options.saveAndQuit(); ctx.ui.open('title'); }),
      );
      body.replaceChildren(tiles, menu);
    },
  };
}

const QUALITY_NAMES: Record<Quality, string> = { low: 'Low', medium: 'Medium', high: 'High', auto: 'Automatic' };
const SIZE_NAMES = ['Small', 'Normal', 'Large'];
const VOLUMES: readonly { channel: VolumeChannel; label: string }[] = [
  { channel: 'music', label: 'Music' },
  { channel: 'ambience', label: 'Ambience' },
  { channel: 'effects', label: 'Effects' },
  { channel: 'voice', label: 'Voice' },
];

/** A row of choices where one is picked: radio buttons drawn as a strip. */
function choices<T extends string | number>(name: string, legend: string, values: readonly T[], labels: readonly string[], current: T, pick: (value: T) => void): HTMLElement {
  const set = h('fieldset', { class: 'gu-choices' }, h('legend', { class: 'gu-label' }, legend));
  const strip = h('div', { class: 'gu-strip' });
  values.forEach((value, i) => {
    strip.append(
      h('label', { class: 'gu-choice' },
        h('input', { type: 'radio', name: `gu-${name}`, value: String(value), checked: value === current, onchange: () => pick(value) }),
        h('span', null, labels[i]),
      ),
    );
  });
  set.append(strip);
  return set;
}

function graphicsControls(ctx: UiContext): HTMLElement {
  // The Picture section comes first in settings: quality, then the overrides the graphics settings offer.
  const section = h('section', { class: 'gu-section gu-settings-picture', 'data-key': 'settings:picture' }, h('h3', { class: 'gu-label' }, 'Picture'));
  section.append(choices('quality', 'Quality', QUALITIES, QUALITIES.map(q => QUALITY_NAMES[q]), ctx.settings.quality, value => ctx.setSetting('quality', value)));
  const api = ctx.options.graphics;
  if (!api) return section;
  const g = api.get();
  section.append(choices('shadows', 'Shadows', ['preset','off','soft','sharp'], ['Preset','Off','Soft','Sharp'], g.shadows, value => api.set({shadows: value as typeof g.shadows})));
  for (const [key,label,min,max,step,fallback] of [
    ['shadowDistance','Shadow distance',20,90,5,40],
    ['plantDensity','Grass and flowers density',0,1,.1,1],
    ['viewDistance','View distance',.5,1.5,.1,1],
  ] as const) {
    const id = 'gu-' + key;
    const output = h('output', {class:'gu-num',for:id}, g[key] === null ? 'Preset' : String(g[key]));
    section.append(h('div',{class:'gu-slider'}, h('label',{for:id},label), h('input',{id,type:'range',min,max,step,value:g[key] ?? fallback,oninput:(event: Event) => {const value = Number((event.target as HTMLInputElement).value);api.set({[key]:value});output.textContent=String(value);}}),output));
  }
  for (const [key,label] of [['bloom','Bloom'],['cloudShadows','Cloud shadows'],['weatherParticles','Weather particles']] as const) {
    section.append(choices(key,label,['preset','on','off'],['Preset','On','Off'],g[key] === null ? 'preset' : g[key] ? 'on' : 'off', value => api.set({[key]:value === 'preset' ? null : value === 'on'})));
  }
  section.append(choices('reduceMotion','Reduce motion',['off','on'],['Off','On'],g.reduceMotion ? 'on' : 'off',value => api.set({reduceMotion:value === 'on'})));
  section.append(button('Reset graphics overrides',()=>{api.set({shadows:'preset',shadowDistance:null,plantDensity:null,viewDistance:null,bloom:null,cloudShadows:null,weatherParticles:null,reduceMotion:false});section.replaceWith(graphicsControls(ctx));}));
  return section;
}

/**
 * The View section, right after Picture: how the camera stands, how the mouse turns the free camera, where the 2.5D
 * camera rests after a drag. The game stores them all.
 */
function viewControls(ctx: UiContext): HTMLElement | null {
  const view = ctx.options.view;
  if (!view) return null;
  return h('section', { class: 'gu-section gu-settings-view', 'data-key': 'settings:view' }, h('h3', { class: 'gu-label' }, 'View'),
    choices('camera', 'Camera', ['tilt', 'free', 'first'] as const, ['2.5D', 'Free', 'First person'], view.camera(), (mode) => view.setCamera(mode)),
    choices('mouse', 'Mouse', ['drag', 'lock'] as const, ['Drag to turn', 'Lock to turn'], view.mouse(), (style) => view.setMouse(style)),
    choices('tiltTurn', '2.5D turning', ['quarter', 'smooth'] as const, ['Quarter turns', 'Smooth'], view.tiltTurn(), (turn) => view.setTiltTurn(turn)),
  );
}

/** The Debug section, last on its side: each overlay in the top left, on or off. */
function debugControls(ctx: UiContext): HTMLElement | null {
  const debug = ctx.options.debug;
  if (!debug) return null;
  const show = debug.get();
  const onOff = (name: 'fps' | 'meter' | 'info', legend: string): HTMLElement =>
    choices(`debug-${name}`, legend, ['off', 'on'] as const, ['Off', 'On'], show[name] ? 'on' : 'off', (value) => debug.set({ [name]: value === 'on' }));
  return h('section', { class: 'gu-section gu-settings-debug', 'data-key': 'settings:debug' }, h('h3', { class: 'gu-label' }, 'Debug'),
    onOff('fps', 'Frame rate'),
    onOff('meter', 'Performance meter'),
    onOff('info', 'Debug panel'),
  );
}

export function settingsPanel(ctx: UiContext): PanelView {
  const body = h('div', { class: 'gu-settings' });
  return {
    title: 'Settings',
    className: 'gu-panel-settings',
    body,
    render() {
      const sound = h('section', { class: 'gu-section' }, h('h3', { class: 'gu-label' }, 'Sound'));
      for (const { channel, label } of VOLUMES) {
        const id = `gu-volume-${channel}`;
        const percent = (value: number): string => `${Math.round(value * 100)}%`;
        const out = h('output', { class: 'gu-num', for: id }, percent(ctx.settings[channel]));
        sound.append(
          h('div', { class: 'gu-slider' },
            h('label', { for: id }, label),
            h('input', {
              id, type: 'range', min: 0, max: 100, step: 5, value: Math.round(ctx.settings[channel] * 100),
              oninput: (event: Event) => {
                const value = Number((event.target as HTMLInputElement).value) / 100;
                out.textContent = percent(value);
                ctx.setSetting(channel, value);
              },
            }),
            out,
          ),
        );
      }
      const keys = h('dl', { class: 'gu-keylist' });
      for (const hint of ctx.options.keys ?? DEFAULT_KEYS) keys.append(h('dt', null, hint.action), h('dd', null, keycaps(hint.keys, hint.action === 'Move' ? '' : 'or')));
      body.replaceChildren(
        h('div', { class: 'gu-settings-side' },
          graphicsControls(ctx),
          viewControls(ctx),
          sound,
          h('section', { class: 'gu-section' }, h('h3', { class: 'gu-label' }, 'Interface'), choices('size', 'Size', SIZES, SIZE_NAMES, ctx.settings.size, (value) => ctx.setSetting('size', value))),
          debugControls(ctx),
        ),
        h('section', { class: 'gu-section' }, h('h3', { class: 'gu-label' }, 'Keys'), keys),
      );
    },
  };
}

export function endPanel(ctx: UiContext): PanelView {
  const body = h('div', { class: 'gu-end' });
  return {
    title: 'End of act 1',
    className: 'gu-panel-end',
    framed: false,
    body,
    render() {
      const stats = ctx.options.stats();
      const stat = (value: number, label: string): HTMLElement => h('div', { class: 'gu-stat' }, h('dt', null, label), h('dd', { class: 'gu-num' }, String(value)));
      body.replaceChildren(
        // Chapter 22's end card.
        h('h1', { class: 'gu-end-title' }, 'End of act 1. The Mark.'),
        h('dl', { class: 'gu-stats' },
          stat(stats.days, stats.days === 1 ? 'day played' : 'days played'),
          stat(stats.wheat, 'wheat grown'),
          stat(stats.blocks, stats.blocks === 1 ? 'block placed' : 'blocks placed'),
          stat(stats.pages, stats.pages === 1 ? 'field book page complete' : 'field book pages complete'),
        ),
        h('p', { class: 'gu-end-line' }, 'Act 2 is not built yet. You can keep playing.'),
        button('Keep playing', () => ctx.ui.close(), { class: 'gu-btn gu-primary' }),
      );
    },
  };
}

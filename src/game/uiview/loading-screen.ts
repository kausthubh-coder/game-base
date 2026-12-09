// The loading screen once the game's code runs. index.html draws it at the first paint and counts the game's
// files while the code downloads; this takes over from where that left the bar, runs the stages boot reports
// (src/game/uiview/loading.ts holds their shares), and steps aside only once the title takes input.
//
// The title's picture fades in behind the bar as soon as it is decoded, so the title opens on the same picture.
// No progress for a while offers Retry beside the bar; a failure says so, with Retry. Retry reloads the page:
// boot is never run twice over half-made systems, and the save is in local storage, untouched.
import titleArt from '../../../demos/opening/art/title.webp?url';
import { createLoadProgress, lineOf, PAINTING_LINE, type LoadStage } from './loading.ts';

/** No progress for this long offers Retry, while loading goes on. */
const STALL_MS = 20_000;
/** The title shows without its picture after this long, rather than wait for it. */
const ART_WAIT_MS = 3_000;
/** How long the screen takes to fade off the title. */
const FADE_MS = 240;

export interface LoadingScreen {
  /** A stage and how far into it, 0 to 1. `detail` names the view being installed, for its own line. */
  report(stage: LoadStage, fraction: number, detail?: string): void;
  /** Boot is done and the first frame asked for: waits for it and the title's picture, fills the bar, steps aside. */
  finish(): Promise<void>;
  /** The game did not start: says so, with Retry. */
  fail(error: unknown): void;
}

const nextFrame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()));
const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

export function createLoadingScreen(el: HTMLElement | null): LoadingScreen {
  if (!el) return { report() {}, finish: async () => {}, fail() {} };
  el.dataset.main = '1';
  const bar = el.querySelector<HTMLElement>('.ld-bar');
  const pct = el.querySelector<HTMLElement>('.ld-pct');
  const line = el.querySelector<HTMLElement>('.ld-line');
  const why = el.querySelector<HTMLElement>('.ld-why');
  const retry = el.querySelector<HTMLButtonElement>('.ld-retry');
  const art = el.querySelector<HTMLElement>('.ld-art');

  // Where the page's own count left the bar. Whatever it showed (a stall while the code was slow), the code is here.
  const start = Number.parseFloat(el.style.getPropertyValue('--ld')) || 0;
  const progress = createLoadProgress(start, 'files');
  el.removeAttribute('data-stalled');
  el.removeAttribute('data-failed');

  let said = '';
  let shown = -1;
  let moved = performance.now();
  let stalled = false;
  let over = false;
  let lastStage: LoadStage | null = null;

  function say(text: string): void {
    if (text === said || !line) return;
    said = text;
    line.textContent = text;
  }
  function draw(text: string): void {
    const v = progress.value;
    if (v !== shown) {
      if (stalled) unstall();
      shown = v;
      moved = performance.now();
      el!.style.setProperty('--ld', String(v));
      const whole = Math.floor(v * 100);
      bar?.setAttribute('aria-valuenow', String(whole));
      if (pct) pct.textContent = `${whole}%`;
    }
    if (!stalled) say(text);
  }
  function unstall(): void {
    stalled = false;
    el!.removeAttribute('data-stalled');
    if (why) why.hidden = true;
    if (retry) retry.hidden = true;
  }
  function offerRetry(text: string, detail: string, failed: boolean): void {
    say(text);
    if (why) { why.textContent = detail; why.hidden = !detail; }
    if (retry) retry.hidden = false;
    el!.toggleAttribute('data-failed', failed);
    el!.toggleAttribute('data-stalled', !failed);
  }

  // The title's picture: the same file the title shows, asked for now so the title opens with it.
  const picture = new Image();
  picture.src = titleArt;
  const artReady = picture.decode().then(
    () => {
      performance.mark('loading:title-picture');
      el.style.setProperty('--ld-art', `url("${titleArt}")`);
      art?.classList.add('on');
    },
    () => undefined,
  );

  const watch = window.setInterval(() => {
    if (over) return window.clearInterval(watch);
    if (!stalled && performance.now() - moved > STALL_MS) {
      stalled = true;
      offerRetry('Still loading, slower than usual.', 'You can wait, or retry.', false);
    }
  }, 1000);

  draw(lineOf(progress.stage));

  const screen: LoadingScreen = {
    report(stage, fraction, detail) {
      if (over) return;
      progress.report(stage, fraction);
      if (stage !== lastStage) {
        lastStage = stage;
        performance.mark(`loading:${stage}`);
      }
      // A stall clears only when the bar moves. A line change alone is not progress.
      const text = detail === 'world-painted' ? PAINTING_LINE : lineOf(progress.stage);
      draw(text);
    },
    async finish() {
      if (over) return;
      screen.report('frame', 0);
      // Boot asked for the first frame. Two frames on, the game has drawn one: its shaders are made and the title is up.
      await nextFrame();
      await nextFrame();
      screen.report('frame', 0.6);
      await Promise.race([artReady, sleep(ART_WAIT_MS)]);
      over = true;
      window.clearInterval(watch);
      progress.done();
      draw('Ready');
      performance.mark('loading:title-ready');
      // The title takes input from here: the screen lets clicks through while it fades.
      el.classList.add('ld-out');
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      await sleep(still ? 0 : FADE_MS);
      el.remove();
    },
    fail(error) {
      over = true;
      window.clearInterval(watch);
      const detail = error instanceof Error ? error.message : String(error);
      offerRetry('The game did not load.', detail.length > 160 ? `${detail.slice(0, 157)}…` : detail, true);
      retry?.focus();
    },
  };
  return screen;
}

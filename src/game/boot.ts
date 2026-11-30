// Starts the game: makes the shell, installs every view, opens the debug door and draws the first frame.
//
// A view is a file in src/game/views/ named `<something>.view.ts` that exports `install(view)`. They are
// found with a glob and installed in the order of their file names, so adding one needs no edit here or
// anywhere else. A view that throws is logged and skipped, and the game still starts.
import { createDoor, type DebugDoor } from './shell/door.ts';
import { createShell } from './shell/game.ts';
import { takeAfterReload } from './shell/save.ts';
import type { GameView, ViewModule } from './shell/view.ts';
import type { LoadStage } from './uiview/loading.ts';

const views = import.meta.glob<ViewModule>('./views/*.view.ts', { eager: true });

declare global {
  interface Window {
    __game?: DebugDoor;
  }
}

export interface BootOptions {
  canvas: HTMLCanvasElement;
  /** The element over the canvas that views put their HTML in. */
  root: HTMLElement;
  /** How far start-up is: a stage, 0 to 1 into it, and for `views` the file being installed. */
  report?: (stage: LoadStage, fraction: number, detail?: string) => void;
}

/**
 * A view's share of the views stage. The painted land waits for its pictures: about a tenth of the stage when the
 * built page has preloaded them (measured), longer on the dev server, which does not.
 */
const weightOf = (path: string): number => (path.endsWith('/world-painted.view.ts') ? 4 : 1);

/** Lets the page paint the loading bar once in a while during long runs of work that never awaits. */
function breather(): () => Promise<void> {
  let last = performance.now();
  return async () => {
    if (performance.now() - last < 50) return;
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    last = performance.now();
  };
}

export async function boot(options: BootOptions): Promise<GameView> {
  const report = options.report ?? (() => {});
  const shell = await createShell(options);
  const view = shell.view;

  const paths = Object.keys(views).sort();
  const total = paths.reduce((sum, path) => sum + weightOf(path), 0);
  const breathe = breather();
  let installed = 0;
  report('views', 0);
  for (const path of paths) {
    const name = path.slice(path.lastIndexOf('/') + 1);
    report('views', installed / total, name.replace('.view.ts', ''));
    try {
      const install = views[path]?.install;
      if (install) await install(view);
      else console.warn(`[game] ${name} exports no install(view), so it was skipped.`);
    } catch (error) {
      console.error(`[game] the view ${name} threw while installing and was skipped:`, error);
    }
    installed += weightOf(path);
    report('views', installed / total);
    await breathe();
  }

  for (const left of shell.systems.leftOut) console.info(`[game] the ${left.name} system is left out: ${left.why}.`);
  window.__game = createDoor(shell);

  // A page that reloaded to start over does what it reloaded for. Otherwise the game starts by itself
  // unless a title screen, or `?hold` in the address, asked to do it.
  const after = takeAfterReload();
  if (after === 'new') view.newGame();
  else if (after === 'continue') view.continueGame() || view.newGame();
  else if (!shell.holdsStart) view.continueGame() || view.newGame();

  shell.run();
  return view;
}

// The game's entry: the page's canvas and overlay go to boot, which wires everything else. The loading screen
// index.html drew at the first paint shows boot's stages, and steps aside once the title takes input.
import { boot } from './game/boot.ts';
import { createLoadingScreen } from './game/uiview/loading-screen.ts';

const canvas = document.querySelector<HTMLCanvasElement>('#view');
const root = document.querySelector<HTMLElement>('#ui');
const loading = createLoadingScreen(document.querySelector<HTMLElement>('#loading'));

if (canvas && root) {
  boot({ canvas, root, report: loading.report }).then(
    () => loading.finish(),
    (error: unknown) => {
      console.error('[game] the game did not start:', error);
      loading.fail(error);
    },
  );
}

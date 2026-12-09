// This module runs from index.html. No cache registration or audio list download precedes the picture.
export const afterFirstFrame: Promise<void> = typeof document === 'undefined' ? Promise.resolve() : new Promise(resolve => {
  const wait = (): void => {
    if (document.querySelector('#loading')) { requestAnimationFrame(wait); return; }
    requestAnimationFrame(() => resolve());
  };
  requestAnimationFrame(wait);
});

// Input on the title screen may unlock audio before a game is running.
export const afterGameFrame: Promise<void> = typeof document === 'undefined' ? Promise.resolve() : afterFirstFrame.then(() => new Promise(resolve => {
  const wait = (): void => {
    if (!(window as Window & { __game?: { readonly started: boolean } }).__game?.started) { requestAnimationFrame(wait); return; }
    requestAnimationFrame(() => resolve());
  };
  requestAnimationFrame(wait);
}));

// Something the player is waiting on (the opening film's first shots) can hold the game's own background
// downloads, the recorded sounds, so they do not share the line with it. A hold lets go after 15 s at most.
let held: Promise<unknown> = Promise.resolve();
export function holdBackgroundLoads(until: Promise<unknown>, maxMs = 15_000): void {
  const capped = Promise.race([until, new Promise(resolve => setTimeout(resolve, maxMs))]).catch(() => undefined);
  held = Promise.all([held, capped]);
}
/** Settles once nothing holds the background downloads. */
export const backgroundLoadsFree = (): Promise<unknown> => held;

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const params = new URLSearchParams(location.search);
  const disabled = params.has('nosw') || (navigator.webdriver && !params.has('sw'));
  if (disabled) {
    void navigator.serviceWorker.getRegistrations().then(async registrations => {
      for (const r of registrations) if (r.active?.scriptURL.includes('/asset-worker.js')) await r.unregister();
      for (const key of await caches.keys()) if (key.startsWith('game-assets-')) await caches.delete(key);
    });
  } else {
    void afterFirstFrame.then(async () => {
      const registration = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}asset-worker.js`, {updateViaCache:'none'});
      await registration.update();
      await navigator.serviceWorker.ready;
      const remember = (): void => navigator.serviceWorker.controller?.postMessage({type:'remember', urls:performance.getEntriesByType('resource').map(r=>r.name)});
      if(navigator.serviceWorker.controller) remember();
      else navigator.serviceWorker.addEventListener('controllerchange',remember,{once:true});
    }).catch(error => console.warn('[game] asset cache unavailable:',error));
  }
}

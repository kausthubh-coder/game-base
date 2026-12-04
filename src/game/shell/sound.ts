// Starts the sound engine on the first click or key, since a browser will not let a page make sound
// before that, and keeps the volumes from before it started. What each game event sounds like is in
// src/game/views/core-sound.view.ts.
//
// The engine's code (src/features/audio and the palettes, about 150 KB) is not in the game's first script: it is
// fetched beside it when the shell starts, as nothing can sound before the first click. A start or a prepare that
// comes before it has arrived is kept and done when it does.
import type { AudioSystem, BusName, createAudio } from '../../features/audio/index.ts';
import type { greenhollowPalettes } from '../../content/palettes/index.ts';

/** The sound engine's code. */
export interface SoundEngine {
  createAudio: typeof createAudio;
  palettes: typeof greenhollowPalettes;
}

/** Fetches the engine's code as its own chunk. */
export async function loadSoundEngine(): Promise<SoundEngine> {
  const [audio, palettes] = await Promise.all([import('../../features/audio/index.ts'), import('../../content/palettes/index.ts')]);
  return { createAudio: audio.createAudio, palettes: palettes.greenhollowPalettes };
}

export const BUSES: readonly BusName[] = ['master', 'music', 'ambience', 'effects', 'voice'];
export const DEFAULT_VOLUMES: Readonly<Record<BusName, number>> = { master: 0.9, music: 0.8, ambience: 0.7, effects: 0.8, voice: 0.8 };

export interface Sound {
  /** Null until the first click or key. */
  readonly audio: AudioSystem | null;
  /** Runs `fn` when the engine starts, or at once when it already has. */
  onStart(fn: (audio: AudioSystem) => void): void;
  volume(bus: BusName): number;
  setVolume(bus: BusName, value: number): void;
  /** Temporarily silences the world for a film without changing the player's volumes. */
  setMuted(reason: string, muted: boolean): void;
  /** Starts the engine now. The first click or key does this by itself. */
  start(): AudioSystem | null;
  /**
   * Makes the engine now and keeps it silent until the first click or key. Making it takes a fifth of a second
   * on a fast laptop (the context, a long bed of noise, the rooms' echoes), so the shell does it while the title
   * waits, and that click only switches the sound on.
   */
  prepare(): void;
  dispose(): void;
}

/** `engine` is the code itself in a test, or the promise of it in the game. */
export function createSound(volumes: Record<BusName, number>, engine: SoundEngine | Promise<SoundEngine> = loadSoundEngine()): Sound {
  const stop = new AbortController();
  let code: SoundEngine | null = engine instanceof Promise ? null : engine;
  /** A start or a prepare came before the code: make the engine when it arrives. */
  let makeWhenLoaded = false;
  if (engine instanceof Promise)
    engine.then(
      (loaded) => {
        code = loaded;
        if (makeWhenLoaded && !audio && !stop.signal.aborted) make();
      },
      (error) => console.warn('[game] the sound engine did not load:', error),
    );
  const waiting: ((audio: AudioSystem) => void)[] = [];
  let context: AudioContext | null = null;
  let audio: AudioSystem | null = null;
  let output: GainNode | null = null;
  /** True once a click, a key or the game asked for sound. Until then a prepared engine stays suspended. */
  let wanted = false;
  const mutedBy = new Set<string>();
  const effectiveVolume = (bus: BusName): number => bus === 'master' && mutedBy.size > 0 ? 0 : volumes[bus];

  function start(): AudioSystem | null {
    wanted = true;
    if (audio) return audio;
    return make();
  }

  function make(): AudioSystem | null {
    if (!code) {
      makeWhenLoaded = true;
      return null;
    }
    try {
      context = new AudioContext();
      // Greenhollow's regions, each with its music: src/game/views/core-sound.view.ts says where the hero is.
      output = context.createGain();
      output.gain.value = mutedBy.size ? 0 : 1;
      output.connect(context.destination);
      audio = code.createAudio(context, { palettes: code.palettes, destination: output });
      for (const bus of BUSES) audio.setVolume(bus, effectiveVolume(bus));
      audio.start();
      // A page the browser lets play sound at once would start it here: a prepared engine waits for the click.
      void (wanted ? context.resume() : context.suspend()).catch(() => undefined);
    } catch (error) {
      // No sound is not a reason to stop the game.
      console.warn('[game] the sound engine did not start:', error);
      audio = null;
      return null;
    }
    for (const fn of waiting.splice(0)) fn(audio);
    return audio;
  }

  const first = (): void => {
    start();
    // A context made before the gesture counted stays suspended until it is resumed in one.
    if (context && context.state === 'suspended') void context.resume().catch(() => undefined);
  };
  window.addEventListener('pointerdown', first, { capture: true, signal: stop.signal });
  window.addEventListener('keydown', first, { capture: true, signal: stop.signal });
  // A hidden tab draws no frames, so nothing would schedule the music: pause it and pick it up again.
  document.addEventListener('visibilitychange', () => {
    if (!context || !wanted) return;
    if (document.hidden) void context.suspend().catch(() => undefined);
    else void context.resume().catch(() => undefined);
  }, { signal: stop.signal });

  return {
    get audio() { return audio; },

    onStart(fn) {
      if (audio) fn(audio);
      else waiting.push(fn);
    },

    volume: (bus) => volumes[bus],

    setVolume(bus, value) {
      volumes[bus] = Math.min(1, Math.max(0, value));
      audio?.setVolume(bus, effectiveVolume(bus));
    },

    setMuted(reason, muted) {
      if (muted) mutedBy.add(reason);
      else mutedBy.delete(reason);
      audio?.setVolume('master', effectiveVolume('master'));
      // Ownership silence is immediate; the mixer's volume glide can retain a quiet tail.
      if (output) output.gain.value = mutedBy.size ? 0 : 1;
    },

    start,

    prepare() {
      if (!audio && !stop.signal.aborted) make();
    },

    dispose() {
      stop.abort();
      audio?.dispose();
      output?.disconnect();
      output = null;
      void context?.close().catch(() => undefined);
      audio = null;
      context = null;
    },
  };
}

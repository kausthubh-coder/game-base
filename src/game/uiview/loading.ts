// The loading bar's arithmetic: the start-up's stages in order, each with its share of the bar.
//
// The shares follow how long each stage took on a cold load at 10 Mbps on this Mac (files 4.5 s, art 0.2, world
// 0.2, views 1.0, first frame 0.35; docs/round-nov29/loading.md), so the bar
// moves at about one speed. A stage reports how far it is, 0 to 1. The bar never goes back, and it reaches 1 only
// through done(), which the page calls once the title takes input: the last stage alone tops out below its end.
//
// A stage begins where the bar stands when it is entered, not where the table says it should. So a stage that
// ended early (the files were in the cache) or late (main.ts took over while pictures were still arriving)
// never makes the bar jump: the next stage spreads over what is left of its own range.

export type LoadStage = 'files' | 'art' | 'world' | 'views' | 'frame';

export interface StageInfo {
  readonly id: LoadStage;
  /** Its part of the bar. The shares add up to 1. */
  readonly share: number;
  /** The words under the bar while it runs. */
  readonly line: string;
}

/**
 * In order. `files` is counted by the page itself (index.html) while the game's code downloads: the code and every
 * file the built page preloads. The rest are reported by boot through main.ts.
 */
export const STAGES: readonly StageInfo[] = [
  { id: 'files', share: 0.7, line: 'Loading the game files' },
  { id: 'art', share: 0.03, line: 'Unpacking the art' },
  { id: 'world', share: 0.04, line: 'Building the world' },
  { id: 'views', share: 0.17, line: 'Setting up the world' },
  { id: 'frame', share: 0.06, line: 'Lighting the first frame' },
];

/** The line while the painted land's own pictures load, inside `views`. */
export const PAINTING_LINE = 'Painting the land';

/** The last stage stops here, short of its end, until done(). */
const LAST_CAP = 0.9;

export interface LoadProgress {
  /** Moves to a stage (only forward) and says how far into it the work is, 0 to 1. Earlier stages count as done. */
  report(stage: LoadStage, fraction: number): void;
  /** The title takes input: the bar is full. */
  done(): void;
  /** Where the bar stands, 0 to 1. */
  readonly value: number;
  readonly stage: LoadStage;
}

/** `start`: where the bar already stands, e.g. what the page showed before the game's code ran. */
export function createLoadProgress(start = 0, startStage: LoadStage = 'files'): LoadProgress {
  const index = (id: LoadStage): number => STAGES.findIndex((s) => s.id === id);
  const endOf = (i: number): number => STAGES.slice(0, i + 1).reduce((sum, s) => sum + s.share, 0);
  let at = index(startStage);
  let from = Math.min(Math.max(0, start), endOf(at));
  let value = from;
  let finished = false;
  return {
    report(stage, fraction) {
      if (finished) return;
      const i = index(stage);
      if (i < 0 || i < at) return;
      if (i > at) {
        at = i;
        from = value;
      }
      const end = at === STAGES.length - 1 ? from + (endOf(at) - from) * LAST_CAP : endOf(at);
      const f = Number.isFinite(fraction) ? Math.min(1, Math.max(0, fraction)) : 0;
      value = Math.max(value, Math.min(end, from + (endOf(at) - from) * f));
    },
    done() {
      finished = true;
      value = 1;
    },
    get value() { return value; },
    get stage() { return (STAGES[at] as StageInfo).id; },
  };
}

/** The line for a stage. */
export function lineOf(stage: LoadStage): string {
  return STAGES.find((s) => s.id === stage)?.line ?? '';
}

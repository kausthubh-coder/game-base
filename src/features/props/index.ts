// Synchronous API for the handbook, previews and offline tools. The game imports runtime.ts.
import type { ViewContext } from '../../engine/system.ts';
import { buildProp } from './build.ts';
import { createProps as createPlacedProps, type PropsOptions } from './props.view.ts';

export function createProps(ctx: ViewContext, options?: PropsOptions) {
  return createPlacedProps(ctx, options, buildProp);
}

export { CELL, type Props, type PropsOptions, type PropLight, type PropsStats } from './props.view.ts';
export { scatter, type Scatter, type ScatterArea, type ScatterOptions, type ScatteredProp, type TreeTop } from './scatter.sim.ts';
export { buildProp, propExtras } from './build.ts';
export { darkness } from './light.sim.ts';
export { jitterAt, type Jitter } from './jitter.sim.ts';

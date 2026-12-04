// Synchronous entry for tools that build arbitrary props (including the no-browser rasterizer).
import { BUILDERS } from './builders/index.ts';
import { buildWith } from './build-one.ts';

export const buildProp = buildWith(BUILDERS);
export { extrasOf as propExtras } from './shape.ts';

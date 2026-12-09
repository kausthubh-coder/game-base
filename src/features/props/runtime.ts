// Game entry. Preload a builder before building synchronously, or place it through createProps.
export { createProps, CELL, type Props, type PropsOptions, type PropLight, type PropsStats } from './props.view.ts';
export { scatter, type Scatter, type ScatterArea, type ScatterOptions, type ScatteredProp, type TreeTop } from './scatter.sim.ts';
export { buildProp, preloadProp, loadAllBuilders, loadMachineKit } from './stream.ts';
export { extrasOf as propExtras } from './shape.ts';
export { darkness } from './light.sim.ts';
export { jitterAt, type Jitter } from './jitter.sim.ts';

// Both the streaming world and the offline rasterizer use the same variant checks and own the geometry they build.
import type { PropBuilder } from './builders/index.ts';
import { propDef } from '../../content/props.ts';

export function buildWith(builders: Readonly<Record<string, PropBuilder>>) {
  return (kind: string, variant: number, detail = 1) => {
    const def = propDef(kind);
    if (!Number.isInteger(variant) || variant < 0 || variant >= def.variants.length) throw new Error(`prop ${kind} has no variant ${variant}`);
    const builder = builders[def.builder];
    if (!builder) throw new Error(`builder ${def.builder} for prop ${kind} is not loaded`);
    return builder(variant, def, detail);
  };
}

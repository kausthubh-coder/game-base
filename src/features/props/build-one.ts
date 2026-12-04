// Both the streaming world and the offline rasterizer use the same variant checks and own the geometry they build.
import type { PropBuilder } from './builders/index.ts';
import { propDef, type PropDef } from '../../content/props.ts';

export function checkVariant(kind: string, variant: number, def: PropDef): void {
  if (!Number.isInteger(variant) || variant < 0 || variant >= def.variants.length) throw new Error(`prop ${kind} has no variant ${variant}`);
}

export function buildWith(builders: Readonly<Record<string, PropBuilder>>) {
  return (kind: string, variant: number, detail = 1) => {
    const def = propDef(kind);
    checkVariant(kind, variant, def);
    const builder = builders[def.builder];
    if (!builder) throw new Error(`builder ${def.builder} for prop ${kind} is not loaded`);
    return builder(variant, def, detail);
  };
}

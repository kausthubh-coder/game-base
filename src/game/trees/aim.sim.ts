import { AIR, blockId } from '../../content/blocks.ts';
import type { Vec3 } from '../../engine/types.ts';
import type { RayHit, World } from '../../features/world/world.sim.ts';
import type { Systems } from '../api.sim.ts';

const ROOT = blockId('barrier');

/** Model-tree rays name the trunk cell. A direct click in empty foliage can also name the leaves. */
export function treeAtHit(trees: Systems['trees'] | undefined, hit: Pick<RayHit, 'x' | 'y' | 'z' | 'id'>) {
  if (hit.id !== ROOT && hit.id !== AIR) return null;
  const tree = trees?.at(hit.x, hit.y, hit.z);
  if (tree && (hit.id === AIR || (tree.x === hit.x && tree.z === hit.z))) return tree;
  return null;
}

/** Ground tools use the first solid block. Other hands can pick a model tree in front of it. */
export function pickAim(
  world: World, systems: Partial<Systems>, origin: Vec3, ray: Vec3, max: number, hit: RayHit,
  skip?: (x: number, y: number, z: number) => boolean,
): 'block' | 'tree' | null {
  const block = world.raycast(origin.x, origin.y, origin.z, ray.x, ray.y, ray.z, max, hit, skip);
  const held = systems.inventory?.held();
  const item = held && systems.items?.get(held.id);
  const tool = item?.tool?.kind;
  const ground = tool === 'shovel' || tool === 'hoe' || tool === 'can'
    || item?.seed !== undefined || item?.placeable !== undefined || item?.block !== undefined;
  if (ground && block && treeAtHit(systems.trees, hit)) return 'tree';
  if (!ground && systems.trees?.raycast(origin, ray, block ? hit.distance : max, hit)) return 'tree';
  return block ? 'block' : null;
}

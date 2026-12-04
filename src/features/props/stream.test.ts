import { expect, test } from 'bun:test';
import * as THREE from 'three';
import { PROPS } from '../../content/props.ts';
import type { ViewContext } from '../../engine/system.ts';
import { calmNoon } from '../../engine/types.ts';
import { flatWorld } from '../../engine/world-query.ts';
import { BUILDERS } from './builders/index.ts';
import { createProps } from './props.view.ts';
import { preloadProp, loadAllBuilders } from './stream.ts';

test('an arriving kit builds live placements and respects removal, clear and disposal during the fetch', async () => {
  const ctx: ViewContext = { scene: new THREE.Scene(), renderer: undefined as unknown as THREE.WebGLRenderer,
    camera: new THREE.PerspectiveCamera(), ambient: calmNoon(), world: flatWorld, quality: 'low', time: 0 };
  const make = () => createProps(ctx, { skins: null });
  const live = make(), cleared = make(), disposed = make();
  const loading = preloadProp('cityPartWall');
  expect(loading).toBeInstanceOf(Promise);
  expect(preloadProp('cityPartRoof')).toBe(loading);
  const at = { x: 2, y: 0, z: 1 };
  expect(() => live.place('cityPartWall', -1, at)).toThrow('no variant');
  live.remove(live.place('cityPartWall', 0, at));
  const handle = live.place('cityPartRoof', 0, at);
  cleared.place('cityPartWall', 0, at);
  cleared.clear();
  disposed.place('cityPartRoof', 0, at);
  disposed.dispose();
  await loading;
  expect(live.stats().placed).toBe(1);
  expect(cleared.stats().placed).toBe(0);
  expect(disposed.stats().placed).toBe(0);
  live.remove(handle);
  expect(live.stats().placed).toBe(0);
  live.dispose();
  cleared.dispose();
});

test('every streamed prop uses exactly the same builder as the synchronous rasterizer', async () => {
  const streamed = await loadAllBuilders();
  for (const { builder } of Object.values(PROPS)) expect(streamed[builder]).toBe(BUILDERS[builder]);
});

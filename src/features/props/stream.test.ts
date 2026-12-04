import { expect, test } from 'bun:test';
import { PROPS } from '../../content/props.ts';
import { BUILDERS } from './builders/index.ts';
import { loadAllBuilders } from './stream.ts';

test('every streamed prop uses exactly the same builder as the synchronous rasterizer', async () => {
  const streamed = await loadAllBuilders();
  for (const { builder } of Object.values(PROPS)) expect(streamed[builder]).toBe(BUILDERS[builder]);
});

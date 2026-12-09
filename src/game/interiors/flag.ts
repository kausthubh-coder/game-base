// Which look the rooms behind doors have. 3D is the game's look (Kausthubh's call, 2026-11-30); the page's address
// can ask for the painted 2D look with `?interiors=2d`, or for no rooms at all with `?interiors=off`.

export type InteriorLook = '3d' | '2d';

export function interiorLook(search: string = globalThis.location?.search ?? ''): InteriorLook | null {
  const asked = /[?&]interiors=([a-z0-9]+)/.exec(search)?.[1];
  if (asked === 'off') return null;
  return asked === '2d' ? '2d' : '3d';
}

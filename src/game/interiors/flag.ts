// Which look the rooms behind doors have, from the page's address: `?interiors=3d` or `?interiors=2d`.
// Without it there are no rooms and the game is as it was.

export type InteriorLook = '3d' | '2d';

export function interiorLook(search: string = globalThis.location?.search ?? ''): InteriorLook | null {
  const asked = /[?&]interiors=([a-z0-9]+)/.exec(search)?.[1];
  return asked === '3d' || asked === '2d' ? asked : null;
}

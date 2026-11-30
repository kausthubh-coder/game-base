import * as THREE from 'three';
/** A creature or person as a sprite: its sheet's name, where it is, whether it moves, what it carries. */
export interface FieldActor {
  kind: string;
  x: number;
  z: number;
  next: number;
  action: string;
  facing: number;
  cargo: number;
}

// These are the same idle, walk and action strips used by campaign characters.
// Only species present in the current meadow request a sprite sheet.
export function fieldActors(scene: THREE.Scene) {
  // As many sprites of a kind as stand on the board at once. Each frames its own strip of the sheet, so each
  // loads its own texture; the browser fetches the picture once.
  const pools = new Map<string, THREE.Sprite[]>();
  const used = new Map<string, number>();
  function sprite(kind: string) {
    const pool = pools.get(kind) ?? [];
    pools.set(kind, pool);
    const n = used.get(kind) ?? 0;
    used.set(kind, n + 1);
    if (!pool[n]) {
      const own = new THREE.TextureLoader().load('./assets/sprites/' + kind + '.png');
      own.colorSpace = THREE.SRGBColorSpace;
      own.magFilter = THREE.NearestFilter;
      own.minFilter = THREE.NearestFilter;
      const s = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: own, transparent: true, alphaTest: 0.12, toneMapped: false }),
      );
      s.center.set(0.5, 0.09);
      scene.add(s);
      pool[n] = s;
    }
    return pool[n];
  }
  function draw(
    actors: readonly FieldActor[],
    time: number,
    height: (x: number, z: number) => number,
  ) {
    for (const pool of pools.values()) for (const s of pool) s.visible = false;
    used.clear();
    for (const a of actors) {
      const s = sprite(a.kind);
      const moving = a.next >= 0;
      const rows = a.kind === 'burrower' ? 12 : a.kind === 'frog' ? 9 : 6;
      const map = s.material.map!;
      const row =
        a.kind === 'burrower' && a.action.startsWith('Surfacing')
          ? 6
          : a.kind === 'frog' && a.action.startsWith('Catching')
            ? 6
            : moving
              ? 5
              : 0;
      const frames =
        moving || ['bee', 'frog', 'burrower', 'lanternfly-world'].includes(a.kind) ? 4 : 2;
      const frame = Math.floor(time * (moving ? 8 : 4)) % frames;
      map.repeat.set(a.facing / 4, 1 / rows);
      map.offset.set((frame + (a.facing < 0 ? 1 : 0)) / 4, 1 - (row + 1) / rows);
      const size =
        a.kind === 'boar-calmed'
          ? 1.75
          : ['hobb', 'dax', 'wren', 'rootsnare-calmed'].includes(a.kind)
            ? 1.55
            : 1.22;
      const fly = a.kind === 'bee' || a.kind === 'lanternfly-world';
      s.visible = true;
      s.scale.set(size, size * (a.kind === 'burrower' && moving ? 0.6 : 1), 1);
      s.position.set(
        a.x,
        height(Math.round(a.x), Math.round(a.z)) +
          0.07 +
          (fly ? 0.5 + Math.sin(time * 5) * 0.07 : 0),
        a.z,
      );
    }
  }
  return {
    draw,
    dispose() {
      for (const pool of pools.values())
        for (const s of pool) {
          s.material.map?.dispose();
          s.material.dispose();
          scene.remove(s);
        }
    },
  };
}

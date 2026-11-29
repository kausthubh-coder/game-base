import * as THREE from 'three';
import type { FieldActor } from '../../src/game/farming-lab/legacy/wildlife.sim.ts';

// These are the same idle, walk and action strips used by campaign characters.
// Only species present in the current meadow request a sprite sheet.
export function fieldActors(scene: THREE.Scene) {
  const sprites = new Map<FieldActor['kind'], THREE.Sprite>();
  function draw(
    actors: readonly FieldActor[],
    time: number,
    height: (x: number, z: number) => number,
  ) {
    for (const s of sprites.values()) s.visible = false;
    for (const a of actors) {
      let s = sprites.get(a.kind);
      if (!s) {
        const map = new THREE.TextureLoader().load('./assets/sprites/' + a.kind + '.png');
        map.colorSpace = THREE.SRGBColorSpace;
        map.magFilter = THREE.NearestFilter;
        map.minFilter = THREE.NearestFilter;
        s = new THREE.Sprite(
          new THREE.SpriteMaterial({ map, transparent: true, alphaTest: 0.12, toneMapped: false }),
        );
        s.center.set(0.5, 0.09);
        scene.add(s);
        sprites.set(a.kind, s);
      }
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
      for (const s of sprites.values()) {
        s.material.map?.dispose();
        s.material.dispose();
        scene.remove(s);
      }
    },
  };
}

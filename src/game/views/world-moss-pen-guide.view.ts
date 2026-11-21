import * as THREE from 'three';
import type { QuestStepView } from '../api.sim.ts';
import { FIRST_MOSS_PEN } from '../content/region.ts';
import type { GameView } from '../shell/view.ts';
import { bookOf } from '../uiview/book.ts';

export function install(view: GameView): void {
  const { x, y, z } = FIRST_MOSS_PEN;
  const geometry = new THREE.RingGeometry(0.38 * Math.SQRT2, 0.49 * Math.SQRT2, 4, 1, Math.PI / 4);
  geometry.rotateX(-Math.PI / 2);
  const square = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    color: 0xf0d48a, fog: false, toneMapped: false,
  }));
  square.name = 'moss-pen-fence-spot';
  square.position.set(x, y + 0.06, z);
  square.visible = false;
  view.scene.add(square);

  const book = bookOf(view);
  view.onFrame(() => {
    const { game, playerPosition } = view;
    const quest = game.systems.quests?.tracked();
    square.visible = view.started && !view.paused && !game.player.busy && !book.menuOpen && !book.covered
      && !view.root.classList.contains('sf-on')
      && Math.abs(playerPosition.x - x) < 14 && Math.abs(playerPosition.z - z) < 14
      && quest?.id === 'kitchen' && quest.steps.some(isMarkedPenStep);
  });
}

function isMarkedPenStep(step: QuestStepView): boolean {
  return step.id === 'pen' && step.at === FIRST_MOSS_PEN;
}

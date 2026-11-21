import * as THREE from 'three';
import type { QuestStepView } from '../api.sim.ts';
import { MOSS_PEN_APPROACH } from '../content/region.ts';
import type { GameView, ScreenPoint } from '../shell/view.ts';
import { bookOf } from '../uiview/book.ts';
import { addStyle } from '../uiview/theme.ts';
import { worldLabelLayout } from './world-label-layout.ts';

const STYLE = /* css */ `
.ui-book .ui-moss-pen-label {
  position: absolute; left: 0; top: 0; pointer-events: none; white-space: nowrap;
  color: var(--ui-gold-bright); font: 800 14px/1.4 var(--ui-font); text-shadow: var(--ui-text-shadow);
}
`;

export function install(view: GameView): void {
  const { x, y, z } = MOSS_PEN_APPROACH;
  const geometry = new THREE.RingGeometry(0.62, 0.76, 24);
  geometry.rotateX(-Math.PI / 2);
  const ring = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    color: 0xf0d48a, fog: false, toneMapped: false,
  }));
  ring.name = 'moss-pen-approach';
  ring.position.set(x, y + 0.06, z);
  ring.visible = false;
  view.scene.add(ring);

  const book = bookOf(view);
  addStyle(view.root, 'moss-pen-guide', STYLE);
  const label = document.createElement('span');
  label.className = 'ui-moss-pen-label';
  label.textContent = '◆ Mossling pen';
  label.hidden = true;
  view.root.append(label);
  const layout = worldLabelLayout(view.root), place = layout.register(label);
  const target: ScreenPoint = { x: 0, y: 0 }, feet: ScreenPoint = { x: 0, y: 0 }, head: ScreenPoint = { x: 0, y: 0 };

  view.onFrame(() => {
    const { game, playerPosition } = view;
    const quest = game.systems.quests?.tracked();
    const distance = Math.hypot(playerPosition.x - x, playerPosition.z - z);
    ring.visible = view.started && !view.paused && !game.player.busy && !book.menuOpen && !book.covered
      && !view.root.classList.contains('sf-on')
      && distance < 16
      && quest?.id === 'kitchen' && quest.steps.some(isMarkedPenStep);
    const at = ring.visible && distance > 1.25 ? view.project(x, y + 1.25, z, target) : null;
    label.hidden = !at;
    if (!at) return;
    const { x: px, y: py, z: pz } = playerPosition;
    layout.protectHero(view.project(px, py, pz, feet), view.project(px, py + 1.7, pz, head));
    place(at.x, at.y, 24);
  });
}

function isMarkedPenStep(step: QuestStepView): boolean {
  return step.id === 'pen' && step.at === MOSS_PEN_APPROACH;
}

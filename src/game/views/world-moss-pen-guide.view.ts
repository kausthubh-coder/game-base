import * as THREE from 'three';
import { buildProp } from '../../features/props/runtime.ts';
import type { QuestStepView } from '../api.sim.ts';
import { MOSS_PEN_DIRECTIONS } from '../content/quests.ts';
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
  const geometry = new THREE.RingGeometry(0.62, 0.76, 24);
  geometry.rotateX(-Math.PI / 2);
  const ring = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    color: 0xf0d48a, fog: false, toneMapped: false,
  }));
  ring.name = 'moss-pen-placement-ring';
  ring.visible = false;
  view.scene.add(ring);
  const fence = new THREE.Mesh(buildProp('fence', 0), new THREE.MeshBasicMaterial({
    color: 0xffdf92, transparent: true, opacity: 0.52, depthWrite: false, fog: false, toneMapped: false,
  }));
  fence.name = 'moss-pen-ghost-fence';
  fence.renderOrder = 8;
  fence.visible = false;
  view.scene.add(fence);

  const book = bookOf(view);
  addStyle(view.root, 'moss-pen-guide', STYLE);
  const label = document.createElement('span');
  label.className = 'ui-moss-pen-label';
  label.textContent = '◆ Place Fence here';
  label.hidden = true;
  view.root.append(label);
  const layout = worldLabelLayout(view.root), place = layout.register(label);
  const target: ScreenPoint = { x: 0, y: 0 }, feet: ScreenPoint = { x: 0, y: 0 }, head: ScreenPoint = { x: 0, y: 0 };

  view.onFrame(() => {
    const { game, playerPosition } = view;
    const quest = game.systems.quests?.tracked();
    const site = quest?.id === 'kitchen' ? quest.steps.find(isMarkedPenStep)?.at : undefined;
    if (!site || !view.started || view.paused || game.player.busy || book.menuOpen || book.covered
      || view.root.classList.contains('sf-on') || Math.hypot(playerPosition.x - site.x, playerPosition.z - site.z) >= 16) {
      ring.visible = fence.visible = false;
      label.hidden = true;
      return;
    }
    const { x, y, z } = site;
    // Remove the guide on the same frame the real fence appears.
    ring.visible = fence.visible = !game.systems.placeables?.at(x, y, z);
    ring.position.set(x, y + 0.06, z);
    fence.position.set(x, y, z);
    const at = fence.visible ? view.project(x, y + 1.35, z, target) : null;
    label.hidden = !at;
    if (!at) return;
    const { x: px, y: py, z: pz } = playerPosition;
    layout.protectHero(view.project(px, py, pz, feet), view.project(px, py + 1.7, pz, head));
    place(at.x, at.y, 24);
  });
}

function isMarkedPenStep(step: QuestStepView): boolean {
  return step.id === 'pen' && !step.done && step.text === MOSS_PEN_DIRECTIONS.place.text;
}

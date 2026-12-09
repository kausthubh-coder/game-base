// Rooms behind doors: 3D unless the address asks for `?interiors=2d`; `?interiors=off` installs nothing.
//
// It adds the rules (src/game/interiors/interiors.sim.ts) to the kernel, then does the picture's part:
// - the fade: a black sheet over the page, as dark as the rules' `fade()`;
// - inside, the lens sees only the room's layer, so the world draws nothing; the room hangs high over the door
//   (ROOM_HEIGHT), far from anything the world puts on the page;
// - the hero's world body waits on the doorstep: `hero.drive` takes the keys, walks the room's grid with them and
//   gives the body nothing; the clicks are claimed so nothing in the world is broken or built;
// - the room's own sprites (the hero, the keeper) on the room's layer, lit by the room's lamp light;
// - leaving puts the body back where it was, facing as it was.
// `window.__interiors` is the rules' api, for checks.
import * as THREE from 'three';
import type { WorldQuery } from '../../engine/world-query.ts';
import { createSprites, type SpriteHandle } from '../../features/sprites/index.ts';
import type { HeroBody, HeroInput } from '../../features/hero/index.ts';
import { interiorLook } from '../interiors/flag.ts';
import { install as installRules, type InteriorsApi } from '../interiors/interiors.sim.ts';
import { ROOMS, sizeOf, type RoomId } from '../interiors/rooms.sim.ts';
import { HERO_STEP } from '../shell/player.ts';
import type { GameView } from '../shell/view.ts';
import { buildRoom2d } from './interior-2d.ts';
import { buildRoom3d } from './interior-3d.ts';

/** The camera layer the rooms are drawn on. The world is on layer 0. */
export const ROOM_LAYER = 7;
/** How far above its door a room hangs. Nothing of the world stands within the lens's sight of it. */
export const ROOM_HEIGHT = 1000;
/** The dark round a room. */
const OUTSIDE = new THREE.Color(0x0d0b0a);

/**
 * How the lens looks at a room, by look: how far it looks down (degrees), how much room it leaves round the walls
 * (blocks), how far it is drawn toward the hero (0 holds still), and how many blocks south of the room's middle it
 * aims, which raises the room on the page clear of the quick slots. 3d looks in over the low south wall; 2d looks
 * down steeply on the painted floor, still, like a picture.
 */
const FRAMING = {
  '3d': { pitch: 52, margin: 1.4, follow: 0.25, raise: 1.1 },
  '2d': { pitch: 64, margin: 1.0, follow: 0, raise: 0.9 },
} as const;
const RAD = Math.PI / 180;

export function install(view: GameView): void {
  const look = interiorLook();
  if (!look) return;
  const rooms = installRules(view.kernel);
  (window as unknown as { __interiors?: InteriorsApi }).__interiors = rooms;

  const lens = view.ctx.camera;
  const root = new THREE.Group();
  root.name = 'interior';
  root.visible = false;
  view.scene.add(root);
  view.perf.costs.tag(root, 'interior');

  // ---------------------------------------------------------------- the room's sprites, lit by the room
  let roomLight = 13;
  let floorY = 0;
  const roomWorld: WorldQuery & { skyLightAt(x: number, y: number, z: number): number; blockLightAt(x: number, y: number, z: number): number } = {
    heightAt: () => floorY,
    surfaceAt: () => 'wood' as ReturnType<WorldQuery['surfaceAt']>,
    openSky: () => false,
    lightAt: () => roomLight,
    skyLightAt: () => 0,
    blockLightAt: () => roomLight,
  } as unknown as WorldQuery & { skyLightAt(x: number, y: number, z: number): number; blockLightAt(x: number, y: number, z: number): number };
  // The live frame context, with the room's world, and a scene that is the room's group.
  const roomCtx = Object.create(view.ctx, {
    world: { value: roomWorld },
    scene: { value: root as unknown as THREE.Scene },
  }) as typeof view.ctx;
  const sprites = createSprites(roomCtx, { assets: view.assets, capacity: 8 });
  const hero: SpriteHandle = sprites.add('hero', { visible: false });
  let keeper: SpriteHandle | null = null;
  let keeperOf: RoomId | null = null;

  // ---------------------------------------------------------------- the room being shown
  let shown: { id: RoomId; origin: THREE.Vector3; dispose(): void; update(time: number): void } | null = null;
  let savedLayers = 0;
  let savedBackground: THREE.Scene['background'] = null;

  function show(id: RoomId): void {
    const room = ROOMS[id];
    const door = rooms.doorAt(id);
    const origin = new THREE.Vector3(Math.floor(door.x), door.y + ROOM_HEIGHT, Math.floor(door.z));
    const built: { group: THREE.Group; dispose(): void; update?(time: number): void } = look === '3d' ? buildRoom3d(room) : buildRoom2d(room);
    built.group.position.copy(origin);
    root.add(built.group);
    roomLight = room.light;
    floorY = origin.y;
    if (keeperOf !== id) {
      keeper?.remove();
      keeper = room.keeper ? sprites.add(room.keeper.sprite, { visible: false, facing: room.keeper.facing }) : null;
      keeperOf = id;
    }
    root.traverse((o) => o.layers.set(ROOM_LAYER));
    root.visible = true;
    hero.setVisible(true);
    savedLayers = lens.layers.mask;
    lens.layers.set(ROOM_LAYER);
    savedBackground = view.scene.background;
    view.scene.background = OUTSIDE;
    view.claim('interiors', ['use']);
    view.root.classList.add('gb-interior');
    shown = { id, origin, dispose: built.dispose, update: (time) => built.update?.(time) };
  }

  function hide(): void {
    if (!shown) return;
    shown.dispose();
    shown = null;
    root.visible = false;
    hero.setVisible(false);
    keeper?.setVisible(false);
    lens.layers.mask = savedLayers;
    view.scene.background = savedBackground;
    view.claim('interiors', null);
    view.root.classList.remove('gb-interior');
  }

  // ---------------------------------------------------------------- the keys walk the room, not the body
  let before: GameView['hero']['drive'] = null;
  const drive = (input: HeroInput, _body: HeroBody): void => {
    // The lens looks north in a room, so W is north and D is east.
    if (rooms.inside()) rooms.walk(view.keys.right, -view.keys.forward, HERO_STEP, view.keys.soft);
    input.moveX = 0;
    input.moveZ = 0;
    input.jump = false;
  };
  // Through the fade after leaving too, so the hero is seen standing where they went in before they walk on.
  const away = (): boolean => rooms.inside() !== null || rooms.fading();

  view.onSimStep(() => {
    // Going in or out, or inside: the body stands still on the doorstep.
    if (away() && view.hero.drive !== drive) { before = view.hero.drive; view.hero.drive = drive; }
    else if (!away() && view.hero.drive === drive) { view.hero.drive = before; before = null; }
    const back = rooms.takeReturn();
    if (back) view.hero.teleport(back.x, back.y, back.z, back.facing);
  });

  // ---------------------------------------------------------------- what the world puts on the page
  // The waypoint's arrow points at the world, which is not there inside: hidden while `gb-interior` is on the root.
  const style = document.createElement('style');
  style.textContent = '.gb-interior .gb-beacon { display: none !important; }';
  document.head.append(style);

  // ---------------------------------------------------------------- the fade
  const sheet = document.createElement('div');
  sheet.style.cssText = 'position:absolute;inset:0;background:#000;opacity:0;pointer-events:none;z-index:40;';
  view.root.append(sheet);
  let dark = 0;

  // ---------------------------------------------------------------- each frame
  const target = new THREE.Vector3();
  const eye = new THREE.Vector3();
  function frame(dt: number): void {
    const inside = rooms.inside();
    if (inside && shown?.id !== inside.room) { hide(); show(inside.room); }
    else if (!inside && shown) hide();

    // The sheet follows the rules' fade, eased between their steps.
    const want = rooms.fade();
    dark += (want - dark) * Math.min(1, dt * 30);
    if (Math.abs(want - dark) < 0.01) dark = want;
    sheet.style.opacity = dark.toFixed(3);

    if (!inside || !shown) return;
    const room = ROOMS[inside.room];
    const { w, d } = sizeOf(room);
    const o = shown.origin;
    hero.setPosition(o.x + inside.x, o.y, o.z + inside.z, o.y);
    hero.setFacing(inside.facing);
    hero.play(inside.moving ? 'walk' : 'idle');
    if (keeper && room.keeper) {
      keeper.setVisible(rooms.keeperHome(room.id));
      keeper.setPosition(o.x + room.keeper.x, o.y, o.z + room.keeper.z, o.y);
    }
    shown.update(view.ctx.time);

    // The lens: far enough back that the whole room fits, over its middle, drawn a little toward the hero in 3d.
    const f = FRAMING[look!];
    const vfov = (lens as THREE.PerspectiveCamera).fov * RAD || 40 * RAD;
    const aspect = (lens as THREE.PerspectiveCamera).aspect || 16 / 9;
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * aspect);
    const pitch = f.pitch * RAD;
    const across = (w / 2 + f.margin) / Math.tan(hfov / 2);
    const deep = ((d * Math.sin(pitch) + (look === '3d' ? 2 : 0) * Math.cos(pitch)) / 2 + f.margin) / Math.tan(vfov / 2);
    const far = Math.max(across, deep);
    target.set(o.x + w / 2 + (inside.x - w / 2) * f.follow, o.y + 0.5, o.z + d / 2 + f.raise + (inside.z - d / 2) * f.follow);
    eye.set(target.x, target.y + far * Math.sin(pitch), target.z + far * Math.cos(pitch));
    lens.position.copy(eye);
    lens.lookAt(target);
    lens.updateMatrixWorld();
    sprites.update(dt, roomCtx);
  }

  // Registered on the first frame, so it runs after every other view's frame: a scene or a conversation that
  // moves the lens in the world does not move it in a room.
  let registered = false;
  view.onFrame(() => {
    if (registered) return;
    registered = true;
    view.onFrame(frame);
  });
}

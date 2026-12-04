import { updateMachineBounds } from './machine-bounds.ts';
// Draws the machines: every part the machines system runs, from its `part*` model in src/features/props/builders/
// parts.ts, in the variant of its state (working, starved, backed up; a part switched off is drawn still, as
// starved), with its moving piece turning at its shaft's speed: a wheel about its axle, a sprinkler's head, a
// shaft along itself, a pusher's plate, an arm's sweep. A spade's hole is drawn as the pit model, a ditch as the
// ditch model. Loose goods lie on the ground as their icons, which the hero walks over to pick up.
//
// The farm's parts (docs/round-nov29/farming-campaign.md 5.4 S6, src/features/props/builders/farm/README.md) are
// Astra's models in one batch: the small and big chest with their lids by how full they are, chutes with their inlet
// and the filter sign on a line's first tile, the hatch's slats, the floodgate's board, the water clock's trough as
// it fills and tips, the roof panel faded while something stands under it, the plank bridge, job post, storehouse
// and den. The batch is built again only when the layout, a filter or the detail level changes.
//
// Stationary pieces share one geometry rebuilt when their placements or models change. Moving or
// wind-deformed pieces keep one instanced mesh per model and variant, on the same props material.
import * as THREE from 'three';
import { FARMLAND } from '../content/farmland.ts';
import { createFarmLampBlocks } from '../../features/props/builders/farm/lamp-blocks.ts';
import { QUALITY } from '../../content/quality.ts';
import { createFarmPartBatch, type FarmPartPlacement } from '../../features/props/builders/farm/batch.ts';
import type { FarmPart } from '../../features/props/builders/farm/index.ts';
import { gateOpen, hatchShut } from '../farming-lab/board.sim.ts';
import { steps } from '../farming-lab/numbers.sim.ts';
import type { Board } from '../farms/land.sim.ts';
import { landOf } from '../farms/index.sim.ts';
import { darkness, loadMachineKit } from '../../features/props/runtime.ts';
import type { PartKind } from '../../features/props/builders/parts.ts';
import { createPropMaterial, paintedLightLive } from '../../features/props/material.view.ts';
import type { LooseGood, MachinePart, MachineState, Placed, Systems } from '../api.sim.ts';
import type { GameView } from '../shell/view.ts';
import { createUiArt } from '../uiview/art.ts';
import { addStyle } from '../uiview/theme.ts';
import { createMachineStationaryBatch } from './machine-stationary.ts';

/** The model of each part, by its kind. */
const MODEL: Readonly<Record<string, PartKind | 'post'>> = {
  waterwheel: 'partWheel', gear_shaft: 'partShaft', lever: 'partLever', sprinkler: 'partSprinkler',
  pusher: 'partPusher', sensor: 'partSensor', switch_lamp: 'partSwitchableLamp',
  harvester_arm: 'partArm', saw_arm: 'partSawArm', bee_box: 'partBeeBox', post: 'post', clapper: 'partClapper',
};
/** The placed kinds drawn as Astra's farm parts, and the model of each. */
const FARM: Readonly<Record<string, FarmPart>> = {
  collector_chest: 'farmSmallChest', big_chest: 'farmBigChest', chute: 'farmChute', hatch: 'farmHatch', roof_panel: 'farmRoofPanel',
  plank_bridge: 'farmPlankBridge', floodgate: 'farmFloodgate', water_clock: 'farmWaterClock', job_post: 'farmJobPost',
  storehouse: 'farmStorehouse', den: 'farmDen',
};
/** A chute filter's sign: everything, only these, everything else. */
const SIGN = { all: 0, only: 1, else: 2 } as const;
/** Seconds a gate's board, a hatch's slats or a lid take to move most of the way. */
const SWING = 0.18;
/** A state's variant: 0 working, 1 starved, 2 backed up. A part switched off is drawn still, as starved. */
const VARIANT: Readonly<Record<MachineState, number>> = { working: 0, starved: 1, 'backed up': 2, off: 1 };
/** Loose goods drawn at most, the nearest first, and how far from the hero. */
const GOODS = 24, GOODS_FAR = 22;
/** How far from the hero parts are drawn. */
const FAR = 72;

const STYLE = /* css */ `
.ui-book .fm-good { position: absolute; left: 0; top: 0; width: 26px; height: 26px; margin: -26px 0 0 -13px; pointer-events: none;
  image-rendering: pixelated; filter: drop-shadow(0 2px 2px rgb(10 12 20 / 0.55)); will-change: transform; }
.ui-book .fm-good > .ui-cell { position: absolute; inset: 0; display: block; }
.ui-book .fm-good b { position: absolute; right: -8px; bottom: -4px; min-width: 14px; padding: 0 3px; border-radius: 7px; font: 800 11px/14px var(--ui-font);
  color: var(--ui-ink); background: var(--ui-paper-light); box-shadow: 0 1px 2px rgb(10 12 20 / 0.4); text-align: center; }
@media (prefers-reduced-motion: no-preference) { .ui-book .fm-good { animation: fm-bob 1.6s ease-in-out infinite alternate; } }
@keyframes fm-bob { from { translate: 0 0; } to { translate: 0 -3px; } }
`;

interface Batch {
  mesh: THREE.InstancedMesh;
  capacity: number;
  count: number;
}

interface Model {
  stationary: THREE.BufferGeometry;
  moving: THREE.BufferGeometry | null;
  pivot: THREE.Vector3;
  /** The moving piece's resting turn about x, by the variant. */
  rest: number;
  /** The pivot's place then the rest's turn, as one matrix. */
  hang?: THREE.Matrix4;
}

export function install(view: GameView): void {
  const { game, scene } = view;
  const sys = game.systems as Partial<Systems>;
  const { material, uniforms } = createPropMaterial();
  // Shader compilation retains this uniform object. Give its value a numeric field separate from texture uniforms.
  class ClockUniform { value = 0.5; }
  const propTime = new ClockUniform();
  propTime.value = game.clock.seconds;
  uniforms.uPropTime = propTime;
  const group = new THREE.Group();
  group.name = 'machines';
  scene.add(group);
  view.perf.costs.tag(group, 'machines');
  addStyle(view.root, 'machines', STYLE);
  const art = createUiArt(view.assets);

  const stationary = createMachineStationaryBatch(material);
  group.add(stationary.mesh);
  const models = new Map<string, Model>();
  const batches = new Map<string, Batch>();
  /** The same batches as a list, walked each frame without a Map iterator. */
  const batchList: Batch[] = [];
  /** How far each part's moving piece has turned or travelled: its slot by id, and the turn by slot. */
  const phaseSlot = new Map<string, number>();
  let phases = new Float64Array(64);
  /**
   * The names a model and its batches go by, `key:variant`, `key:variant:s` and `key:variant:m`, made once a key:
   * three a variant, for variants 0 to 2.
   */
  const names = new Map<string, string[]>();
  function nameOf(key: string, variant: number, which: number): string {
    let list = names.get(key);
    if (!list) {
      list = [];
      for (let v = 0; v < 3; v++) list.push(`${key}:${v}`, `${key}:${v}:s`, `${key}:${v}:m`);
      names.set(key, list);
    }
    return list[variant * 3 + which];
  }
  /** Fractional numbers a frame hands between functions, kept here and not passed as arguments V8 would box. */
  const frameNumbers = new Float64Array(4);
  const DT = 0, TIME = 1, DAY = 2, NIGHT = 3;
  frameNumbers[DAY] = frameNumbers[NIGHT] = Number.NaN;
  /** What `farmTarget` found. */
  const goal = new Float64Array(1);

  type PartKit = typeof import('../../features/props/builders/parts.ts');
  let kit: PartKit | undefined;
  let loading: Promise<void> | undefined;
  function nearPart(x: number, z: number): PartKit | undefined {
    const p = view.playerPosition;
    const distance = Math.max(Math.abs(x - p.x), Math.abs(z - p.z));
    if (!kit && distance <= FAR + 48) {
      loading ??= loadMachineKit().then(module => { kit = module; }).finally(() => { loading = undefined; });
    }
    return distance <= FAR ? kit : undefined;
  }

  function modelOf(kit: PartKit, key: PartKind | 'post', variant: number): Model {
    const name = nameOf(key, variant, 0);
    let model = models.get(name);
    if (!model) {
      if (key === 'post') {
        model = { stationary: kit.farmFenceEnd(), moving: null, pivot: new THREE.Vector3(), rest: 0 };
      } else {
        const parts = kit.farmPartParts(key, variant);
        const empty = !parts.moving.attributes.position || parts.moving.attributes.position.count === 0;
        model = { stationary: parts.stationary, moving: empty ? null : parts.moving, pivot: new THREE.Vector3(...parts.pivot), rest: parts.pose.rx };
      }
      // The moving piece hangs from its pivot, turned to its variant's rest: worked out once, not each frame.
      model.hang = new THREE.Matrix4().makeTranslation(model.pivot.x, model.pivot.y, model.pivot.z).multiply(new THREE.Matrix4().makeRotationX(model.rest));
      models.set(name, model);
    }
    return model;
  }

  function batchOf(name: string, geometry: THREE.BufferGeometry): Batch {
    let batch = batches.get(name);
    if (!batch) {
      const mesh = new THREE.InstancedMesh(geometry, material, 8);
      mesh.name = `machines:${name}`;
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
      batch = { mesh, capacity: 8, count: 0 };
      batches.set(name, batch);
      batchList.push(batch);
    }
    return batch;
  }

  function add(name: string, geometry: THREE.BufferGeometry, matrix: THREE.Matrix4): void {
    if (name.endsWith(':s') && stationary.add(geometry, matrix)) return;
    let batch = batchOf(name, geometry);
    if (batch.count >= batch.capacity) {
      // More copies than it holds: a bigger mesh, once, never every frame.
      const capacity = batch.capacity * 2;
      const mesh = new THREE.InstancedMesh(geometry, material, capacity);
      mesh.name = batch.mesh.name;
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      for (let i = 0; i < batch.count; i++) {
        batch.mesh.getMatrixAt(i, _grow);
        mesh.setMatrixAt(i, _grow);
      }
      group.remove(batch.mesh);
      batch.mesh.dispose();
      group.add(mesh);
      batch.mesh = mesh;
      batch.capacity = capacity;
    }
    batch.mesh.setMatrixAt(batch.count++, matrix);
  }

  const _m = new THREE.Matrix4();
  const _grow = new THREE.Matrix4();
  const _station = new THREE.Matrix4();
  const _piece = new THREE.Matrix4();
  const _turn = new THREE.Matrix4();

  /** True when a shaft or wheel lies along a shaft it joins, east or west of it; a wheel's axle runs across the stream. */
  function alongShaft(part: MachinePart, parts: readonly MachinePart[]): boolean {
    for (let k = 0; k < parts.length; k++) {
      const o = parts[k];
      if (o !== part && o.shaft === part.shaft && o.y === part.y && o.z === part.z && Math.abs(o.x - part.x) === 1) return true;
    }
    return false;
  }
  /**
   * Sets `_station` to a part standing on its block, turned about y: a station's front faces north at no turns, a
   * model's faces south at none. Written straight into the matrix, so no number is handed to three.js. The caller
   * adds its model's height to element 13.
   */
  function stand(part: MachinePart, parts: readonly MachinePart[]): void {
    let turn: number;
    if (part.kind === 'gear_shaft' || part.kind === 'waterwheel') {
      const along = alongShaft(part, parts);
      turn = part.kind === 'gear_shaft' ? (along ? 0 : Math.PI / 2) : along ? Math.PI / 2 : 0;
    } else turn = Math.PI - (part.quarterTurns * Math.PI) / 2;
    const c = Math.cos(turn), s = Math.sin(turn), e = _station.elements;
    e[0] = c; e[1] = 0; e[2] = -s; e[3] = 0;
    e[4] = 0; e[5] = 1; e[6] = 0; e[7] = 0;
    e[8] = s; e[9] = 0; e[10] = c; e[11] = 0;
    e[12] = part.x + 0.5; e[13] = part.y; e[14] = part.z + 0.5; e[15] = 1;
  }

  /** Where the moving piece is now, by its model: a turn about its axis, or a push along z, into `_turn`. */
  function motion(key: PartKind | 'post', part: MachinePart): void {
    const running = part.state === 'working' || (part.state === 'starved' && part.speed > 0);
    const speed = running ? Math.max(0.15, part.speed) : 0;
    let slot = phaseSlot.get(part.id);
    if (slot === undefined) {
      slot = phaseSlot.size;
      phaseSlot.set(part.id, slot);
      if (slot >= phases.length) {
        const more = new Float64Array(phases.length * 2);
        more.set(phases);
        phases = more;
      }
    }
    const p = (phases[slot] += frameNumbers[DT] * speed);
    // Each case writes its turn or push straight into the matrix's elements, which start as the identity.
    const e = _turn.identity().elements;
    let angle = 0, axis = -1;
    switch (key) {
      case 'partWheel': angle = -p * 1.4; axis = 2; break;
      case 'partSprinkler': angle = p * 3; axis = 1; break;
      case 'partShaft': angle = p * 4; axis = 0; break;
      case 'partPusher': e[14] = speed ? Math.max(0, Math.sin(p * Math.PI)) * 0.18 : 0; break;
      case 'partArm': angle = speed ? Math.sin(p * 1.6) * 0.7 : 0; axis = 1; break;
      case 'partSawArm': e[14] = speed ? Math.sin(p * 9) * 0.08 : 0; break;
      case 'partClapper': angle = speed ? -Math.max(0, Math.sin(frameNumbers[TIME] * 3)) * 0.5 : 0; axis = 0; break;
      default: break;
    }
    if (axis < 0) return;
    const c = Math.cos(angle), s = Math.sin(angle);
    if (axis === 0) { e[5] = c; e[6] = s; e[9] = -s; e[10] = c; }
    else if (axis === 1) { e[0] = c; e[2] = -s; e[8] = s; e[10] = c; }
    else { e[0] = c; e[1] = s; e[4] = -s; e[5] = c; }
  }

  // ---------------------------------------------------------------- loose goods, as icons on the ground
  const goodEls: { el: HTMLElement; icon: string; count: HTMLElement; shown: boolean }[] = [];
  const point = { x: 0, y: 0 };
  function goodEl(i: number): (typeof goodEls)[number] {
    let g = goodEls[i];
    if (!g) {
      const el = document.createElement('div');
      el.className = 'fm-good';
      const count = document.createElement('b');
      el.append(count);
      view.root.append(el);
      g = { el, icon: '', count, shown: true };
      goodEls.push(g);
    }
    return g;
  }
  const near: LooseGood[] = [];
  /** Each of `near`'s distance from the hero, in the same order. */
  const nearBy = new Float64Array(GOODS);
  /** What each icon was last moved to, in tenths of a pixel, and the count it shows: the page is written on change. */
  const iconAt = new Int32Array(2 * GOODS).fill(-1 << 30), iconCount = new Int32Array(GOODS).fill(-1);

  // ---------------------------------------------------------------- the farm's parts, in Astra's batch
  interface FarmPlaced { id: string; kind: string; x: number; z: number }
  let farmBatch: ReturnType<typeof createFarmPartBatch> | null = null;
  let farmList: FarmPlaced[] = [];
  const movingParts: THREE.InstancedMesh[] = [];
  let farmQuality: string | undefined;
  const layout: { part: Placed; y: number; filter: string | undefined; inlet: string | undefined }[] = [];
  const dens: number[] = [];
  const lamps = createFarmLampBlocks(view.world.sim, FARMLAND);
  view.world.prepareMeshBlocks = lamps.maskSnapshot;
  let checkLayout = true;
  view.onSimStep(() => { checkLayout = true; });
  let boardAtBuild: Board | null = null;
  /** Each placement's state as drawn: eased toward its target, so lids, boards and slats swing. */
  let farmState = new Float32Array(0);
  const stateAt = (i: number): number => farmState[i];
  function baseY(p: Placed, board: Board | null) {
    if (board && (p.kind === 'floodgate' || p.kind === 'water_clock')) {
      const i = board.index(p.x, p.z);
      if (i >= 0 && board.run.s.tiles[i].surface === 'ditch') return board.run.s.tiles[i].h;
    }
    return p.y;
  }
  /** Compare actual placements: Continue may restore a new chest at the same coordinates. */
  function layoutChanged(list: readonly Placed[], board: Board | null) {
    let n = 0;
    for (let k = 0; k < list.length; k++) {
      const p = list[k];
      if (!FARM[p.kind]) continue;
      const line = p.kind === 'chute' ? sys.machines?.store?.lineOf(p.id) : null;
      const inlet = line?.tiles[line.tiles.indexOf(p.id) - 1];
      const was = layout[n++];
      if (was?.part !== p || was.y !== baseY(p, board) || was.filter !== line?.filter.mode || was.inlet !== inlet) return true;
    }
    if (layout.length !== n || board !== boardAtBuild) return true;
    n = 0;
    if (board) for (let k = 0; k < board.run.land.busy.length; k++) {
      const i = board.run.land.busy[k];
      const t = board.run.s.tiles[i];
      if (t.part !== 'den') continue;
      if (dens[n] !== i || dens[n + 1] !== t.h || dens[n + 2] !== t.face) return true;
      n += 3;
    }
    return dens.length !== n;
  }
  function buildFarm(list: readonly Placed[], detail: number, board: Board | null) {
    boardAtBuild = board;
    layout.length = dens.length = 0;
    movingParts.length = 0;
    farmBatch?.dispose();
    farmBatch = null;
    const store = sys.machines?.store;
    const byId = new Map<string, Placed>();
    for (const p of list) if (FARM[p.kind]) byId.set(p.id, p);
    const placements: FarmPartPlacement[] = [];
    farmList = [];
    for (const p of byId.values()) {
      const kind = FARM[p.kind] as FarmPart;
      const turn = Math.PI - (p.quarterTurns * Math.PI) / 2;
      const y = baseY(p, board);
      const line = p.kind === 'chute' ? store?.lineOf(p.id) : null;
      const k = line ? line.tiles.indexOf(p.id) : -1;
      layout.push({ part: p, y, filter: line?.filter.mode, inlet: line?.tiles[k - 1] });
      let variant = 0;
      if (line) {
        // The inlet is the tile before it on its line: behind it, or at its left or right.
        const prev = k > 0 ? byId.get(line.tiles[k - 1]) : undefined;
        if (prev) {
          const wx = prev.x - p.x, wz = prev.z - p.z;
          const lx = wx * Math.cos(turn) - wz * Math.sin(turn);
          variant = lx < -0.5 ? 1 : lx > 0.5 ? 2 : 0;
        }
        if (k === 0) {
          placements.push({ kind: 'farmChuteFilter', x: p.x + 0.5, y, z: p.z + 0.5, turn, variant: SIGN[line.filter.mode] });
          farmList.push({ id: p.id, kind: 'sign', x: p.x, z: p.z });
        }
      }
      placements.push({ kind, x: p.x + 0.5, y, z: p.z + 0.5, turn, variant });
      farmList.push({ id: p.id, kind: p.kind, x: p.x, z: p.z });
    }
    // A wild den belongs to the board, independently of the player’s placed parts.
    if (board) for (const i of board.run.land.busy) {
      const t = board.run.s.tiles[i];
      if (t.part !== 'den') continue;
      dens.push(i, t.h, t.face);
      const x = board.colX(i), z = board.colZ(i);
      if (list.some(p => p.kind === 'den' && p.x === x && p.z === z)) continue;
      placements.push({ kind: 'farmDen', x: x + 0.5, y: t.h + 1, z: z + 0.5, turn: (1 - t.face) * Math.PI / 2 });
      farmList.push({ id: '', kind: 'den', x, z });
    }
    lamps.appendTo(placements);
    farmState = new Float32Array(farmList.length);
    for (let i = 0; i < farmList.length; i++) {
      farmTarget(farmList[i], board);
      farmState[i] = goal[0];
    }
    farmBatch = createFarmPartBatch(placements, detail, material);
    const shadows = QUALITY[view.ctx.quality].propShadows;
    farmBatch.group.traverse((o) => {
      o.castShadow = shadows; o.receiveShadow = true;
      if (o instanceof THREE.InstancedMesh) movingParts.push(o);
    });
    group.add(farmBatch.group);
    view.perf.costs.tag(farmBatch.group, 'farm parts');
    farmBatch.update(stateAt);
    for (const mesh of movingParts) if (mesh.visible) updateMachineBounds(mesh);
  }
  /** The state a farm part should show now, read off the board and the store, into `goal[0]`. */
  function farmTarget(f: FarmPlaced, board: Board | null): void {
    const machines = sys.machines;
    goal[0] = 0;
    switch (f.kind) {
      case 'collector_chest':
      case 'big_chest': {
        const store = machines?.store;
        if (!store) return;
        const holds = store.holds(f.id);
        if (holds <= 0) return;
        const stacks = store.contents(f.id);
        let held = 0;
        for (let k = 0; k < stacks.length; k++) held += stacks[k].count;
        goal[0] = Math.min(1, held / holds);
        return;
      }
      case 'hatch': {
        const i = board?.index(f.x, f.z) ?? -1;
        goal[0] = board && i >= 0 ? Number(!hatchShut(board.run.s.tiles[i])) : Number(!!machines?.hatchOpen(f.id));
        return;
      }
      case 'floodgate':
      case 'water_clock':
      case 'roof_panel': {
        const i = board ? board.index(f.x, f.z) : -1;
        if (!board || i < 0) return;
        const t = board.run.s.tiles[i];
        if (f.kind === 'floodgate') { goal[0] = Number(gateOpen(t)); return; }
        if (f.kind === 'water_clock') {
          // The trough fills over its beat, then tips and drains in the half second after it knocks.
          if (board.run.land.flow[i] < 0) return;
          const beat = steps(t.set || 12);
          goal[0] = t.timer < 10 ? 1 + t.timer / 10 : Math.min(1, t.timer / beat);
          return;
        }
        // Faded while a creature or the hero stands under it, so the roof never hides what is under it.
        const me = game.player.pos;
        if (Math.floor(me.x) === f.x && Math.floor(me.z) === f.z) { goal[0] = 1; return; }
        const actors = board.run.s.actors;
        for (let k = 0; k < actors.length; k++) if (actors[k].at === i) { goal[0] = 1; return; }
        return;
      }
      default:
        return;
    }
  }
  function drawFarm() {
    const list = sys.placeables?.all();
    if (!list) return;
    const board = landOf(game)?.board() ?? null;
    const lampsChanged = checkLayout && lamps.changed(sys.machines?.parts());
    if (farmQuality !== view.ctx.quality || lampsChanged || (checkLayout && layoutChanged(list, board))) {
      farmQuality = view.ctx.quality;
      buildFarm(list, QUALITY[view.ctx.quality].propDetail, board);
    }
    checkLayout = false;
    if (!farmBatch) return;
    const k = 1 - Math.exp(-Math.max(0, frameNumbers[DT]) / SWING);
    let changed = false;
    for (let i = 0; i < farmList.length; i++) {
      const f = farmList[i];
      farmTarget(f, board);
      const target = goal[0];
      const was = farmState[i];
      // The clock's tip runs on its own count; a roof's fade and the rest swing toward their state.
      const next = f.kind === 'water_clock' || f.kind === 'roof_panel' ? target : Math.abs(target - was) < 0.002 ? target : was + (target - was) * k;
      farmState[i] = next;
      if (farmState[i] !== was) changed = true;
    }
    if (!changed) return;
    farmBatch.update(stateAt);
    for (let i = 0; i < movingParts.length; i++) if (movingParts[i].visible) updateMachineBounds(movingParts[i]);
  }

  function updateMaterial() {
    const t = game.clock.seconds;
    frameNumbers[TIME] = t;
    propTime.value = t;
    // The night tint is worked out again only when the day has moved a little.
    const day = game.clock.timeOfDay;
    if (!(Math.abs(day - frameNumbers[DAY]) < 1 / 2048)) {
      frameNumbers[DAY] = day;
      const night = darkness(day);
      if (night !== frameNumbers[NIGHT]) frameNumbers[NIGHT] = uniforms.uPropNight.value = night;
    }
    uniforms.uPropPaint.value = paintedLightLive() ? 1 : 0;
  }

  function drawMachines() {
    const machines = sys.machines;
    stationary.begin();
    for (let i = 0; i < batchList.length; i++) batchList[i].count = 0;
    if (machines && view.started) {
      const parts = machines.parts();
      for (let i = 0; i < parts.length; i++) {
        const part = parts[i];
        if (part.kind === 'switch_lamp' && lamps.inside(part.x, part.z)) continue;
        const key = MODEL[part.kind];
        if (!key) continue;
        const kit = nearPart(part.x, part.z);
        if (!kit) continue;
        let variant = VARIANT[part.state];
        if (part.kind === 'hatch') variant = machines.hatchOpen(part.id) ? 0 : 1;
        if (part.kind === 'switch_lamp' || part.kind === 'sensor') variant = part.state === 'working' ? 0 : 1;
        const model = modelOf(kit, key, variant);
        stand(part, parts);
        _station.elements[13] += key === 'post' ? 0 : (kit.PART_PLACEMENT as Record<string, number>)[key] ?? 0;
        add(nameOf(key, variant, 1), model.stationary, _station);
        if (!model.moving || !model.hang) continue;
        motion(key, part);
        // The piece hangs from its pivot, turned to its variant's rest and then by its motion.
        _piece.multiplyMatrices(model.hang, _turn);
        add(nameOf(key, variant, 2), model.moving, _m.multiplyMatrices(_station, _piece));
      }
      // A filled hole has a real water block. Its bed and banks follow the
      // excavation, including elbows and junctions. Only dry pits need a prop.
      const holes = machines.holes();
      for (let i = 0; i < holes.length; i++) {
        const hole = holes[i];
        if (hole.wet) continue;
        const kit = nearPart(hole.x, hole.z);
        if (!kit) continue;
        const key: PartKind = 'partPit';
        const model = modelOf(kit, key, 0);
        const e = _station.identity().elements;
        e[12] = hole.x + 0.5; e[13] = hole.y + 1 + kit.PART_PLACEMENT[key]; e[14] = hole.z + 0.5;
        add(nameOf(key, 0, 1), model.stationary, _station);
      }
    }
    for (let i = 0; i < batchList.length; i++) {
      const batch = batchList[i];
      batch.mesh.count = batch.count;
      batch.mesh.visible = batch.count > 0;
      if (batch.count > 0) {
        batch.mesh.instanceMatrix.needsUpdate = true;
        updateMachineBounds(batch.mesh);
      }
    }

    stationary.finish();
  }

  function drawLoose() {
    const machines = sys.machines;
    // The nearest loose goods, as icons where they lie: kept nearest first by insertion, as they are few.
    let shown = 0;
    if (machines && view.started) {
      const me = view.playerPosition, loose = machines.loose();
      for (let i = 0; i < loose.length; i++) {
        const good = loose[i];
        const d = Math.abs(good.x - me.x) + Math.abs(good.z - me.z);
        if (d > GOODS_FAR) continue;
        if (shown === GOODS && d >= nearBy[GOODS - 1]) continue;
        let k = Math.min(shown, GOODS - 1);
        if (shown < GOODS) shown++;
        while (k > 0 && nearBy[k - 1] > d) {
          near[k] = near[k - 1];
          nearBy[k] = nearBy[k - 1];
          k--;
        }
        near[k] = good;
        nearBy[k] = d;
      }
    }
    if (near.length > shown) near.length = shown;
    for (let i = 0; i < Math.max(shown, goodEls.length); i++) {
      const g = goodEl(i);
      const good = i < shown ? near[i] : null;
      const on = good ? view.project(good.x, good.y + 0.3 + view.lift(good.x, good.y, good.z), good.z, point) : null;
      if (!good || !on) {
        if (g.shown) { g.el.style.display = 'none'; g.shown = false; }
        continue;
      }
      if (!g.shown) { g.el.style.display = ''; g.shown = true; }
      const iconName = sys.items?.get(good.item).icon ?? '';
      if (g.icon !== iconName) {
        g.icon = iconName;
        g.el.querySelector('.ui-cell')?.remove();
        const icon = art.iconElement(iconName);
        if (icon) g.el.prepend(icon);
      }
      // The count and the place are written only when they change, so no string is built for a still frame.
      const count = good.count > 1 ? good.count : 0;
      if (iconCount[i] !== count) {
        iconCount[i] = count;
        g.count.textContent = count ? String(count) : '';
        g.count.style.display = count ? '' : 'none';
      }
      const tx = Math.round(on.x * 10), ty = Math.round(on.y * 10);
      if (iconAt[i * 2] !== tx || iconAt[i * 2 + 1] !== ty) {
        iconAt[i * 2] = tx;
        iconAt[i * 2 + 1] = ty;
        g.el.style.transform = `translate(${tx / 10}px, ${ty / 10}px)`;
      }
    }
  }

  view.onFrame(dt => {
    frameNumbers[DT] = dt;
    if (view.started) drawFarm();
    updateMaterial();
    drawMachines();
    drawLoose();
  });
}

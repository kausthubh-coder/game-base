// Shared placement for home and production tags. Caller-owned rectangles are reused.
export interface LabelBox {
  x: number;
  y: number;
  w: number;
  h: number;
}
export function overlaps(a: LabelBox, b: LabelBox, gap = 8): boolean {
  return (
    a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y
  );
}
/** False means there is no clear position. Never return a colliding fallback. */
export function fitLabel(
  box: LabelBox,
  anchorX: number,
  anchorY: number,
  width: number,
  height: number,
  blockers: readonly LabelBox[],
  count = blockers.length,
  reach = Infinity,
): boolean {
  const wantedX = Math.max(8, Math.min(width - box.w - 8, anchorX - box.w / 2));
  const wantedY = Math.max(72, Math.min(height - box.h - 100, anchorY - box.h));
  box.x = wantedX;
  box.y = wantedY;
  let clear = true;
  for (let i = 0; i < count; i++)
    if (overlaps(box, blockers[i])) {
      clear = false;
      break;
    }
  if (clear && box.x + box.w <= width - 8 && box.y + box.h <= height - 8) return true;
  let best = Infinity,
    bestX = wantedX,
    bestY = wantedY;
  // The closest clear box either keeps a wanted coordinate or touches a blocker's margin.
  // Search those edges so a large protected plot costs the same at every screen resolution.
  for (let col = -1; col < count * 2; col++) {
    const obstacle = blockers[col >> 1];
    const x = col < 0 ? wantedX : col % 2 ? obstacle.x + obstacle.w + 8 : obstacle.x - box.w - 8;
    if (x < 8 || x > width - box.w - 8 || Math.abs(x - wantedX) > reach) continue;
    for (let row = -1; row < count * 2; row++) {
      const edge = blockers[row >> 1];
      const y = row < 0 ? wantedY : row % 2 ? edge.y + edge.h + 8 : edge.y - box.h - 8;
      if (y < 72 || y > height - box.h - 100 || Math.abs(y - wantedY) > reach) continue;
      const cost = (x - wantedX) ** 2 + (y - wantedY) ** 2;
      if (cost >= best) continue;
      box.x = x;
      box.y = y;
      let clear = true;
      for (let i = 0; i < count; i++)
        if (overlaps(box, blockers[i])) {
          clear = false;
          break;
        }
      if (clear) {
        best = cost;
        bestX = x;
        bestY = y;
      }
    }
  }
  box.x = bestX;
  box.y = bestY;
  return best !== Infinity;
}
interface Entry extends LabelBox {
  node: HTMLElement;
  order?: { pass: number };
  pass: number;
}
const layouts = new WeakMap<HTMLElement, ReturnType<typeof makeLayout>>();
const HUD =
  '.gu-note,.gu-hint,.ui-bookbtn,.gb-hud-quest,.ui-day,.ui-pips,.ui-heart,.gb-minimap,.gb-hud-slots,.gu-prompt,.gb-beacon-chip,.gb-beacon-arrow,.gu-toasts';
function makeLayout(root: HTMLElement) {
  const entries: Entry[] = [],
    blockers: LabelBox[] = [];
  const hero: LabelBox = { x: -10000, y: -10000, w: 0, h: 0 };
  // These collections follow insertions, removals and class changes without observing every text or label mutation.
  const collections = HUD.split(',').map(selector => root.getElementsByClassName(selector.slice(1)));
  const hud: HTMLElement[] = [];
  const hudBoxes: LabelBox[] = [];
  let hudCount = 0, dirty = true;
  const moving = new Set<Element>();
  const invalidate = () => { dirty = true; };
  const sizes = new ResizeObserver(invalidate);
  const styles = new MutationObserver(invalidate);
  function syncHud() {
    let count = 0, changed = false;
    for (let i = 0; i < collections.length; i++) {
      const nodes = collections[i];
      for (let j = 0; j < nodes.length; j++) {
        const node = nodes[j] as HTMLElement;
        if (node !== hud[count]) {
          hud[count] = node;
          changed = true;
        }
        count++;
      }
    }
    if (changed || hud.length !== count) {
      hud.length = count;
      for (const node of moving) if (!root.contains(node)) moving.delete(node);
      sizes.disconnect();
      styles.disconnect();
      for (let i = 0; i < hud.length; i++) {
        for (let p: HTMLElement | null = hud[i]; p; p = p.parentElement) {
          sizes.observe(p);
          styles.observe(p, { attributes: true, attributeFilter: ['style', 'class', 'hidden'] });
        }
      }
      dirty = true;
    }
  }
  function refreshHud() {
    hudCount = 0;
    for (let i = 0; i < hud.length; i++) {
      const target = hud[i], rect = target.getBoundingClientRect();
      if (!rect.width || !rect.height || getComputedStyle(target).visibility === 'hidden') continue;
      const box = hudBoxes[hudCount] ??= { x: 0, y: 0, w: 0, h: 0 };
      box.x = rect.x; box.y = rect.y; box.w = rect.width; box.h = rect.height;
      hudCount++;
    }
    dirty = false;
  }
  function motion(event: Event) {
    if (!(event.target instanceof Element) || !event.target.matches(HUD)) return;
    if (event.type === 'animationstart' || event.type === 'transitionrun') moving.add(event.target);
    else if (!event.target.getAnimations().some(animation => animation.playState === 'running' || animation.pending)) moving.delete(event.target);
    dirty = true;
  }
  for (const event of ['animationstart', 'animationend', 'animationcancel', 'transitionrun', 'transitionend', 'transitioncancel'])
    root.addEventListener(event, motion);
  window.addEventListener('resize', invalidate);
  window.addEventListener('scroll', invalidate, true);
  return {
    protectHero(feet: { x: number; y: number } | null, head: { x: number; y: number } | null) {
      hero.x = feet && head ? Math.min(feet.x, head.x) - 28 : -10000;
      hero.y = feet && head ? Math.min(feet.y, head.y) - 10 : -10000;
      hero.w = feet && head ? Math.abs(feet.x - head.x) + 56 : 0;
      hero.h = feet && head ? Math.abs(feet.y - head.y) + 20 : 0;
    },
    register(node: HTMLElement, order?: { pass: number }) {
      const entry: Entry = { node, order, pass: 0, x: 0, y: 0, w: 0, h: 0 };
      entries.push(entry);
      let translatedX = NaN, translatedY = NaN;
      return (x: number, y: number, reach = Infinity, placed?: LabelBox, plot?: readonly LabelBox[]): boolean => {
        if (order) entry.pass = order.pass;
        entry.w = node.offsetWidth;
        entry.h = node.offsetHeight;
        syncHud();
        if (dirty || moving.size) refreshHud();
        let count = 0;
        for (let i = 0; i < hudCount; i++) blockers[count++] = hudBoxes[i];
        for (let i = 0; i < entries.length; i++) {
          const other = entries[i];
          if (
            other === entry ||
            (order && other.order === order && other.pass !== order.pass) ||
            other.node.hidden ||
            other.node.style.display === 'none' ||
            other.node.style.visibility === 'hidden'
          )
            continue;
          blockers[count++] = other;
        }
        blockers[count++] = hero;
        if (plot) for (let i = 0; i < plot.length; i++) if (plot[i].w > 0) blockers[count++] = plot[i];
        const clear = fitLabel(
          entry,
          x,
          y,
          root.clientWidth,
          root.clientHeight,
          blockers,
          count,
          reach,
        );
        const visibility = clear ? '' : 'hidden';
        if (node.style.visibility !== visibility) node.style.visibility = visibility;
        const tx = Math.round(entry.x), ty = Math.round(entry.y);
        if (tx !== translatedX || ty !== translatedY) {
          translatedX = tx; translatedY = ty;
          node.style.transform = `translate(${tx}px, ${ty}px)`;
        }
        if (placed) {
          placed.x = tx; placed.y = ty; placed.w = entry.w; placed.h = entry.h;
        }
        return clear;
      };
    },
  };
}
export function worldLabelLayout(root: HTMLElement) {
  let layout = layouts.get(root);
  if (!layout) {
    layout = makeLayout(root);
    layouts.set(root, layout);
  }
  return layout;
}

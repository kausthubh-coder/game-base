/** Rates can span several tiles when a farm is hands-free. Keep the chest counts
 * at their projected positions and move a rate just far enough to clear them. */
export function rateTagLayout() {
  const boxes: { left: number; right: number; top: number; bottom: number }[] = [];
  return (
    tags: HTMLElement[],
    firstChest: number,
    firstRate: number,
    end: number,
    viewport: DOMRect,
  ) => {
    if (firstRate === end) return;
    for (let i = firstChest; i < end; i++) {
      const rect = tags[i].getBoundingClientRect();
      const box = boxes[i] ?? (boxes[i] = { left: 0, right: 0, top: 0, bottom: 0 });
      box.left = rect.left;
      box.right = rect.right;
      box.top = rect.top;
      box.bottom = rect.bottom;
    }
    const gap = 3;
    for (let i = firstRate; i < end; i++) {
      const rate = boxes[i],
        w = rate.right - rate.left,
        h = rate.bottom - rate.top;
      rate.left = Math.max(viewport.left, Math.min(viewport.right - w, rate.left));
      rate.right = rate.left + w;
      let above = rate.top,
        below = rate.top;
      // Moving past one label can reach the next. Each pass clears at least one.
      for (let pass = firstChest; pass < i; pass++) {
        const oldAbove = above,
          oldBelow = below;
        for (let k = firstChest; k < i; k++) {
          const b = boxes[k];
          if (rate.right + gap <= b.left || rate.left >= b.right + gap) continue;
          if (above + h + gap > b.top && above < b.bottom + gap) above = b.top - gap - h;
          if (below + h + gap > b.top && below < b.bottom + gap) below = b.bottom + gap;
        }
        if (above === oldAbove && below === oldBelow) break;
      }
      rate.top =
        above >= viewport.top &&
        (below + h > viewport.bottom || rate.top - above <= below - rate.top)
          ? above
          : below;
      rate.bottom = rate.top + h;
      tags[i].style.left = rate.left + w / 2 - viewport.left + 'px';
      tags[i].style.top = rate.bottom - viewport.top + 'px';
    }
  };
}

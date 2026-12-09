// Runs in the game page through locator.evaluateAll. Layout checks and farm plays read the same visible pills.
export const farmTagSelector = '.fm-tag[data-farm]';

export function readFarmTags(elements) {
  return elements.filter((el) => el.getBoundingClientRect().width && getComputedStyle(el).visibility !== 'hidden').map((el) => {
    const pill = el.querySelector('.fm-pill');
    const dots = [...el.querySelectorAll('.fm-pips > .fm-dia')];
    const free = el.querySelector('.fm-free');
    return {
      id: el.dataset.farm,
      name: pill?.querySelector('b')?.textContent ?? '',
      sub: pill?.querySelector(':scope > i')?.textContent ?? '',
      icon: !!el.querySelector('.fm-tag-good > .ui-cell'),
      pips: dots.filter((dot) => !dot.classList.contains('is-off')).length,
      totalPips: dots.length,
      handsFree: !!free && getComputedStyle(free).display !== 'none',
      label: el.getAttribute('aria-label') ?? '',
    };
  });
}

export function farmTagIssues(tags) {
  return tags.flatMap((tag) => {
    const rate = /^· (\d+(?:\.\d+)?) a min$/.exec(tag.sub)?.[1];
    const valid = tag.name && tag.icon && rate && tag.totalPips === 3 &&
      tag.label.startsWith(tag.name + ': ' + rate + ' ') &&
      tag.label.endsWith(tag.pips + ' of 3 pips' + (tag.handsFree ? ', hands-free' : ''));
    return valid ? [] : ['Incomplete farm tag ' + JSON.stringify(tag)];
  });
}

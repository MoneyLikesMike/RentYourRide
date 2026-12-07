/**
 * Keyboard behaviour for every `role="radiogroup"` in the app (Segmented, filter chips, make list):
 * one tab stop per group, arrow keys / Home / End move and select, like native radio buttons.
 * Installed once from main.tsx; nothing to wire per component.
 */
const GROUP = '[role="radiogroup"]';
const RADIO = '[role="radio"]';

function radios(group: Element): HTMLElement[] {
  return Array.from(group.querySelectorAll<HTMLElement>(RADIO)).filter((el) => !(el as HTMLButtonElement).disabled && el.getAttribute('aria-disabled') !== 'true');
}

function syncGroup(group: Element) {
  const items = radios(group);
  const current = items.find((el) => el.getAttribute('aria-checked') === 'true') ?? items[0];
  items.forEach((el) => {
    const want = el === current ? '0' : '-1';
    if (el.getAttribute('tabindex') !== want) el.setAttribute('tabindex', want);
  });
}

function syncAll(root: ParentNode = document) {
  root.querySelectorAll(GROUP).forEach(syncGroup);
}

export function installRadioGroups(): void {
  if (typeof document === 'undefined') return;
  let queued = false;
  const schedule = () => {
    if (queued) return;
    queued = true;
    window.requestAnimationFrame(() => {
      queued = false;
      syncAll();
    });
  };
  new MutationObserver(schedule).observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['aria-checked', 'disabled'],
  });
  schedule();

  document.addEventListener('keydown', (e) => {
    const target = e.target as HTMLElement | null;
    if (!target?.matches?.(RADIO)) return;
    const group = target.closest(GROUP);
    if (!group) return;
    const forward = e.key === 'ArrowRight' || e.key === 'ArrowDown';
    const back = e.key === 'ArrowLeft' || e.key === 'ArrowUp';
    if (!forward && !back && e.key !== 'Home' && e.key !== 'End') return;
    const items = radios(group);
    if (items.length === 0) return;
    e.preventDefault();
    const i = items.indexOf(target);
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (i + (forward ? 1 : -1) + items.length) % items.length;
    items[next].click();
    window.requestAnimationFrame(() => {
      const again = radios(group)[next];
      again?.focus();
    });
  });
}

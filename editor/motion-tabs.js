/**
 * Tabs for the animation tray (ARIA tabs pattern): one panel shows at a time, Left/Right/Home/End
 * move between tabs, and only the selected tab is in the Tab order.
 */

/**
 * @param {object} config
 * @param {HTMLElement} config.tablist  Holds [role=tab] buttons; each names its panel with aria-controls.
 * @param {string} [config.selected]  data-tab of the tab to show first.
 * @param {(name: string) => void} [config.onChange]
 * @returns {{select: (name: string, options?: {focus?: boolean}) => void, selected: () => string}}
 */
export function initMotionTabs({ tablist, selected, onChange = () => {} }) {
  const tabs = [...tablist.querySelectorAll('[role=tab]')];
  const panelOf = (tab) => document.getElementById(tab.getAttribute('aria-controls'));
  let current = '';

  function select(name, { focus = false } = {}) {
    const target = tabs.find((tab) => tab.dataset.tab === name) ?? tabs[0];
    for (const tab of tabs) {
      const on = tab === target;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
      panelOf(tab).hidden = !on;
    }
    if (focus) target.focus({ preventScroll: true });
    if (current !== target.dataset.tab) {
      current = target.dataset.tab;
      onChange(current);
    }
  }

  for (const tab of tabs) tab.addEventListener('click', () => select(tab.dataset.tab));
  tablist.addEventListener('keydown', (event) => {
    const index = tabs.indexOf(document.activeElement);
    if (index < 0) return;
    const last = tabs.length - 1;
    const next = { ArrowRight: index === last ? 0 : index + 1, ArrowLeft: index === 0 ? last : index - 1, Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    select(tabs[next].dataset.tab, { focus: true });
  });

  select(selected ?? tabs[0].dataset.tab);
  return { select, selected: () => current };
}

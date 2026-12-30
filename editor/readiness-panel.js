// The Download dialog's readiness panel: a status line, a table of facts (some with a bar), the player
// in use, the limits that apply, and any notices or problems. Callers pass plain data; this builds the markup.
import { t } from '../i18n/catalog.js';

const STATUS_MARKS = {ready: '✓', warning: '!', blocked: '✕'};
const PERCENT = 100;

export const percentOf = (value, limit) => Math.round((value / limit) * PERCENT);

export const countText = (value, unit) => `${value.toLocaleString('en-US')} ${unit}`;

function element(doc, tag, className, text) {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function factRow(doc, {label, value, meter}) {
  const row = element(doc, 'div', 'readiness-fact');
  row.append(element(doc, 'dt', '', label));
  const detail = element(doc, 'dd');
  detail.append(element(doc, 'span', 'readiness-value', value));
  if (meter) {
    const bar = element(doc, 'progress', meter.value > meter.max ? 'readiness-meter over' : 'readiness-meter');
    bar.max = meter.max;
    bar.value = Math.min(meter.value, meter.max);
    bar.setAttribute('aria-label', label);
    bar.setAttribute('aria-valuetext', meter.text);
    detail.append(bar);
  }
  row.append(detail);
  return row;
}

/**
 * model: {status: 'ready'|'warning'|'blocked', heading, summary, facts: [{label, value, meter?: {value, max, text}}],
 * player?: {name, description}, limits: [string], notices: [string], issues: [string]}.
 * Buttons or other nodes the caller wants under the panel are appended afterwards by the caller.
 */
export function renderReadiness(panel, model) {
  const doc = panel.ownerDocument;
  panel.replaceChildren();
  panel.dataset.status = model.status;
  const heading = element(doc, 'strong', 'readiness-heading');
  heading.append(element(doc, 'span', 'readiness-mark', STATUS_MARKS[model.status]), doc.createTextNode(model.heading));
  heading.firstChild.setAttribute('aria-hidden', 'true');
  panel.append(heading);
  if (model.summary) panel.append(element(doc, 'p', 'readiness-summary', model.summary));
  if (model.facts?.length) {
    const list = element(doc, 'dl', 'readiness-facts');
    for (const fact of model.facts) list.append(factRow(doc, fact));
    panel.append(list);
  }
  if (model.player) {
    const section = element(doc, 'section', 'readiness-section');
    const paragraph = element(doc, 'p');
    paragraph.append(element(doc, 'strong', '', model.player.name), doc.createTextNode(' ' + model.player.description));
    section.append(element(doc, 'h4', '', t('ui', 'readiness.player')), paragraph);
    panel.append(section);
  }
  if (model.limits?.length) {
    const section = element(doc, 'section', 'readiness-section');
    const list = element(doc, 'ul', 'readiness-limits');
    for (const limit of model.limits) list.append(element(doc, 'li', '', limit));
    section.append(element(doc, 'h4', '', t('ui', 'readiness.limits')), list);
    panel.append(section);
  }
  for (const notice of model.notices ?? []) panel.append(element(doc, 'p', 'readiness-notice', notice));
  for (const issue of model.issues ?? []) {
    const paragraph = element(doc, 'p', 'readiness-issue', issue);
    paragraph.dataset.testid = 'readiness-issue';
    panel.append(paragraph);
  }
}

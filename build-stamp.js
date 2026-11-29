/** Project-menu line for the published build. Kept separate from the app version. */

export function buildStampLabel(info) {
  if (!info || info.published !== true || !info.sha || !info.utc) return 'Not a published build';
  return 'Published ' + info.utc + ' · ' + info.sha;
}

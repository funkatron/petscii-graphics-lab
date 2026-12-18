/** Project-menu line for the published build. Kept separate from the app version. */

/** The word a staged app build adds to its stamp (scripts/stage-app.mjs). Web builds add none. */
export const CHANNEL_WORDS = Object.freeze({desktop: 'Desktop', ipad: 'iPad'});

export function buildStampLabel(info) {
  if (!info || info.published !== true || !info.sha || !info.utc) return 'Not a published build';
  const label = 'Published ' + info.utc + ' · ' + info.sha;
  const word = Object.hasOwn(CHANNEL_WORDS, info.channel) ? CHANNEL_WORDS[info.channel] : '';
  return word ? label + ' · ' + word : label;
}

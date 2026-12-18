/**
 * The text of a published build-info.js. Shared by the GitHub Pages stamp
 * (stamp-published-build.mjs) and the app staging script (stage-app.mjs).
 */

/** A commit id as the build stamp shows it: the first seven hex digits. */
export const SHORT_SHA_PATTERN = /^[0-9a-f]{7}$/;

/** UTC time to the second, as the build stamp shows it: 2026-12-18T17:30:00Z. */
export function utcStamp(date) {
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/** The module source for build-info.js. `info` is written as given. */
export function buildInfoSource(info, comment) {
  return ['/** ' + comment + ' */', 'export const BUILD_INFO = ' + JSON.stringify(info) + ';', ''].join('\n');
}

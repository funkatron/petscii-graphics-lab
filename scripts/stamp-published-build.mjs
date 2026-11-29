/**
 * Rewrite build-info.js for a GitHub Pages publish.
 * The committed file stays unpublished. Pages runs this before uploading the site.
 */
import {writeFileSync} from 'node:fs';

const sha = (process.env.GITHUB_SHA || '').slice(0, 7);
if (!/^[0-9a-f]{7}$/.test(sha)) {
  console.error('GITHUB_SHA must be a commit id');
  process.exit(1);
}
const utc = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
const body = [
  '/** Injected by .github/workflows/pages.yml when the site is published. */',
  'export const BUILD_INFO = ' + JSON.stringify({published: true, sha, utc}) + ';',
  '',
].join('\n');
writeFileSync(new URL('../build-info.js', import.meta.url), body);

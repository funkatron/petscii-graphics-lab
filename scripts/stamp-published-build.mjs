/**
 * Rewrite build-info.js for a GitHub Pages publish.
 * The committed file stays unpublished. Pages runs this before uploading the site.
 */
import {writeFileSync} from 'node:fs';
import {SHORT_SHA_PATTERN, buildInfoSource, utcStamp} from './build-info-file.mjs';

const sha = (process.env.GITHUB_SHA || '').slice(0, 7);
if (!SHORT_SHA_PATTERN.test(sha)) {
  console.error('GITHUB_SHA must be a commit id');
  process.exit(1);
}
const body = buildInfoSource(
  {published: true, sha, utc: utcStamp(new Date())},
  'Injected by .github/workflows/pages.yml when the site is published.',
);
writeFileSync(new URL('../build-info.js', import.meta.url), body);

/**
 * Copy exactly the files the editor needs into one folder, for an app shell to bundle.
 *
 *   node scripts/stage-app.mjs --out <folder> --channel <web|desktop|ipad>
 *
 * <folder> is relative to the repository root, wherever the command is run from.
 * The website still deploys from the repository root; this never touches the committed
 * build-info.js. See docs/app-builds.md.
 */
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {SHORT_SHA_PATTERN, buildInfoSource, utcStamp} from './build-info-file.mjs';

/** Files and folders the editor loads at run time, relative to the repository root. */
export const APP_ENTRIES = Object.freeze(['index.html', 'LICENSE', 'editor', 'i18n', 'platform', 'styles', 'assets', 'vendor']);
/** Plus every ES module in the repository root (app-version.js, c64-export.js, …). */
export const ROOT_MODULE_PATTERN = /^[a-z0-9-]+\.js$/;
/** Which build this is. The build stamp names desktop and iPad builds. */
export const CHANNELS = Object.freeze(['web', 'desktop', 'ipad']);
/**
 * Written into every staged folder. A folder that already holds files is replaced only
 * if it has this marker, so a mistyped --out can never delete real work.
 */
export const STAGED_MARKER = '.staged-app';

const REPOSITORY_ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));

function isInside(child, parent) {
  const relative = path.relative(parent, child);
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
}

/** Every path stageApp copies, relative to root, in a stable order. */
export function appEntries(root) {
  const modules = fs.readdirSync(root, {withFileTypes: true})
    .filter(entry => entry.isFile() && ROOT_MODULE_PATTERN.test(entry.name))
    .map(entry => entry.name)
    .sort();
  return [...APP_ENTRIES, ...modules];
}

/** Throws unless `out` is a folder this script may delete and refill. */
export function checkOut(root, out) {
  if (!isInside(out, root)) throw new Error('--out must be a folder inside the repository, not the repository itself: ' + out);
  for (const entry of APP_ENTRIES) {
    const source = path.join(root, entry);
    if (out === source || isInside(out, source) || isInside(source, out))
      throw new Error('--out must not overlap the editor files (' + entry + '): ' + out);
  }
  if (!fs.existsSync(out)) return;
  if (!fs.statSync(out).isDirectory()) throw new Error('--out is a file, not a folder: ' + out);
  if (fs.readdirSync(out).length && !fs.existsSync(path.join(out, STAGED_MARKER)))
    throw new Error('--out already holds files that this script did not stage; choose an empty folder: ' + out);
}

/**
 * Stage the editor into `out`. `sha` is a seven-digit commit id; `now` is the build time.
 * Returns the BUILD_INFO written into the staged build-info.js.
 */
export function stageApp({root = REPOSITORY_ROOT, out, channel, sha, now = new Date()}) {
  root = path.resolve(root);
  out = path.resolve(root, out ?? '');
  if (!CHANNELS.includes(channel)) throw new Error('--channel must be one of ' + CHANNELS.join(', ') + ': ' + channel);
  if (!SHORT_SHA_PATTERN.test(sha ?? '')) throw new Error('sha must be a seven-digit commit id: ' + sha);
  checkOut(root, out);
  fs.rmSync(out, {recursive: true, force: true});
  fs.mkdirSync(out, {recursive: true});
  fs.writeFileSync(path.join(out, STAGED_MARKER), 'Made by scripts/stage-app.mjs. Safe to delete.\n');
  for (const entry of appEntries(root))
    fs.cpSync(path.join(root, entry), path.join(out, entry), {recursive: true});
  const info = {published: true, sha, utc: utcStamp(now), channel};
  fs.writeFileSync(path.join(out, 'build-info.js'), buildInfoSource(info, 'Written by scripts/stage-app.mjs for the ' + channel + ' build.'));
  return info;
}

/** The commit being staged: GITHUB_SHA in CI, otherwise the checked-out commit. */
export function currentSha(root = REPOSITORY_ROOT, env = process.env) {
  if (env.GITHUB_SHA) return env.GITHUB_SHA.slice(0, 7);
  return execFileSync('git', ['rev-parse', '--short=7', 'HEAD'], {cwd: root, encoding: 'utf8'}).trim();
}

function parseArguments(argv) {
  const options = {};
  for (let i = 0; i < argv.length; i += 2) {
    const name = argv[i], value = argv[i + 1];
    if ((name !== '--out' && name !== '--channel') || value === undefined)
      throw new Error('Usage: node scripts/stage-app.mjs --out <folder> --channel <' + CHANNELS.join('|') + '>');
    options[name.slice(2)] = value;
  }
  return options;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const {out, channel} = parseArguments(process.argv.slice(2));
    const info = stageApp({out, channel, sha: currentSha()});
    console.log('Staged the ' + info.channel + ' build of ' + info.sha + ' into ' + path.resolve(REPOSITORY_ROOT, out));
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}

// One way to save a file, for every build of the editor (packaging plan, step 3.1).
//
// Website and desktop: a temporary download link, exactly as the editor always did.
// iPad app: the file is written into the app's cache folder in pieces, then handed to the
// system share sheet, where people choose Save to Files or Save Image.
import {BUILD_INFO} from '../build-info.js';
import {reason} from '../i18n/catalog.js';

/** How long a link's own object URL stays alive after the click. */
export const REVOKE_DELAY_MS = 60000;
/** Bytes read per piece on the iPad. A multiple of 3, so the base64 pieces join cleanly. */
export const CHUNK_BYTES = 3 * 1024 * 1024;
/** The iPad cache subfolder for files waiting in the share sheet. Emptied at startup. */
export const EXPORTS_FOLDER = 'exports';
/** Capacitor's name for the app's cache directory. */
export const CACHE_DIRECTORY = 'CACHE';
/** What saveFile resolves to. */
export const SAVE_RESULT = Object.freeze({requested: 'requested', shared: 'shared', canceled: 'canceled'});

const IPAD_CHANNEL = 'ipad';
const BASE64_PIECE = 32768;

function base64(bytes) {
  let binary = '';
  for (let start = 0; start < bytes.length; start += BASE64_PIECE)
    binary += String.fromCharCode(...bytes.subarray(start, start + BASE64_PIECE));
  return btoa(binary);
}

/**
 * The two native plugins the iPad app saves with. The app shell puts them on
 * Capacitor.Plugins; registerPlugin reaches them if a build does not.
 */
export function capacitorPlugins(capacitor = globalThis.Capacitor) {
  if (!capacitor) return undefined;
  const plugin = name => capacitor.Plugins?.[name] ?? capacitor.registerPlugin?.(name);
  return {Filesystem: plugin('Filesystem'), Share: plugin('Share')};
}

function filePlugins(plugins) {
  if (!plugins?.Filesystem || !plugins?.Share) throw new Error(reason('appShare'));
  return plugins;
}

/**
 * Returns saveFile({name, blob, url}): give it a Blob, or a blob: or data: URL.
 * `urls` and `schedule` stand in for URL and setTimeout; `fetchFile` for fetch.
 */
export function createSaver({channel, doc, plugins, urls = globalThis.URL, schedule = globalThis.setTimeout, fetchFile = globalThis.fetch}) {
  function saveWithLink({name, blob, url}) {
    const href = url || urls.createObjectURL(blob);
    const link = doc.createElement('a');
    link.href = href;
    link.download = name;
    // A self-contained data: URL in a new tab survives Safari's deferred download handoff.
    if (href.startsWith('data:')) {
      link.target = '_blank';
      link.rel = 'noopener';
    }
    doc.body.append(link);
    link.click();
    link.remove();
    if (!url) schedule(() => urls.revokeObjectURL(href), REVOKE_DELAY_MS);
    return SAVE_RESULT.requested;
  }

  async function saveWithShareSheet({name, blob, url}) {
    const {Filesystem, Share} = filePlugins(plugins);
    const file = blob || await (await fetchFile(url)).blob();
    const path = EXPORTS_FOLDER + '/' + name;
    for (let start = 0; start === 0 || start < file.size; start += CHUNK_BYTES) {
      const data = base64(new Uint8Array(await file.slice(start, start + CHUNK_BYTES).arrayBuffer()));
      if (start === 0) await Filesystem.writeFile({path, data, directory: CACHE_DIRECTORY, recursive: true});
      else await Filesystem.appendFile({path, data, directory: CACHE_DIRECTORY});
    }
    const {uri} = await Filesystem.getUri({path, directory: CACHE_DIRECTORY});
    try {
      await Share.share({files: [uri]});
    } catch (error) {
      if (/cancel/i.test(error?.message || '')) return SAVE_RESULT.canceled;
      throw error;
    }
    return SAVE_RESULT.shared;
  }

  // Async, but the link branch clicks before its first await, so a click handler's
  // permission to start a download still applies.
  return async function saveFile(request) {
    return channel === IPAD_CHANNEL ? saveWithShareSheet(request) : saveWithLink(request);
  };
}

/** Saves with this build's channel, the page's document and, in the iPad app, its plugins. */
export function saveFile(request) {
  return createSaver({channel: BUILD_INFO.channel, doc: document, plugins: capacitorPlugins()})(request);
}

/** On the iPad, removes files left in the cache by earlier share sheets. Elsewhere does nothing. */
export async function clearExports({channel = BUILD_INFO.channel, plugins = capacitorPlugins()} = {}) {
  if (channel !== IPAD_CHANNEL) return false;
  try {
    await filePlugins(plugins).Filesystem.rmdir({path: EXPORTS_FOLDER, directory: CACHE_DIRECTORY, recursive: true});
  } catch (error) {
    if (!/not exist/i.test(error?.message || '')) throw error;
  }
  return true;
}

// A second copy of the autosaved drawing, for the iPad app only (packaging plan, step 3.4).
//
// iPadOS may clear a web view's local storage when the device runs short of space. The app also
// writes each autosave to a file in its Library folder, and reads it back at startup when local
// storage has nothing.
import {BUILD_INFO} from '../build-info.js';
import {capacitorPlugins} from './save-file.js';
import {reason} from '../i18n/catalog.js';

/** Where the copy lives, inside Capacitor's LIBRARY directory. */
export const DRAFT_PATH = 'draft/petscii-graphics-project-v3.json';
export const LIBRARY_DIRECTORY = 'LIBRARY';

const IPAD_CHANNEL = 'ipad';
const MISSING_FILE = /not exist|no such file/i;

function filesystem(plugins) {
  if (!plugins?.Filesystem) throw new Error(reason('appFiles'));
  return plugins.Filesystem;
}

/**
 * Returns {backup(json), restore()}. backup resolves to true once the newest JSON is written
 * (false outside the iPad app); restore resolves to the saved JSON text or null.
 * Saves that arrive while one is being written are folded into one write of the newest.
 */
export function createDraftBackup({channel, plugins}) {
  const active = channel === IPAD_CHANNEL;
  let newest = null, writing = null;

  async function writeNewest() {
    try {
      while (newest !== null) {
        const data = newest;
        newest = null;
        await filesystem(plugins).writeFile({path: DRAFT_PATH, data, directory: LIBRARY_DIRECTORY, encoding: 'utf8', recursive: true});
      }
      return true;
    } finally {
      writing = null;
    }
  }

  return {
    backup(json) {
      if (!active) return Promise.resolve(false);
      newest = json;
      writing ??= writeNewest();
      return writing;
    },
    async restore() {
      if (!active) return null;
      try {
        const {data} = await filesystem(plugins).readFile({path: DRAFT_PATH, directory: LIBRARY_DIRECTORY, encoding: 'utf8'});
        return data;
      } catch (error) {
        if (MISSING_FILE.test(error?.message || '')) return null;
        throw error;
      }
    },
  };
}

let shared;
function sharedBackup() {
  shared ??= createDraftBackup({channel: BUILD_INFO.channel, plugins: capacitorPlugins()});
  return shared;
}

/** Writes this autosave's JSON to the iPad app's draft file. Does nothing elsewhere. */
export const backupDraft = json => sharedBackup().backup(json);
/** The iPad app's draft file as JSON text, or null. Always null elsewhere. */
export const restoreDraft = () => sharedBackup().restore();

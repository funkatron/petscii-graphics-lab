# Set up the tests on your computer

This guide sets up every automated check this project has, for a person or a coding agent. It covers what to install, which command runs which check, and what a passing run looks like.

Start with steps 1 to 3. They cover the checks that run on every pull request. Add the later steps only when your change needs them.

## What you need

| Tool | Why | Needed for |
| --- | --- | --- |
| Node.js 22 or later, with npm | Runs Playwright and the unit tests | Everything |
| Python 3.10 or later | Serves the editor to the browser; runs the 6502 emulator | Everything |
| `py65` 1.2.0 | A 6502 CPU emulator in Python. It runs downloaded C64, C128 and Plus/4 programs | C64, C128 and Plus/4 checks |
| FFmpeg with `ffprobe` | Decodes downloaded videos independently of the browser | Video checks |
| Playwright Chromium | The browser for the three projects that run on every pull request | Browser tests |
| Playwright WebKit | The browser engine behind Safari, for the two iPad WebKit projects | iPad WebKit checks |
| VICE `x64sc` and ROM files | A full Commodore emulator, for checks on real chips and disk loading | Emulator checks only |

`pngjs`, `omggif` and `adm-zip` need no separate step. They are npm development packages that `npm ci` installs. The tests use them to read downloaded files:

| Package | Reads |
| --- | --- |
| `pngjs` | PNG images, pixel by pixel |
| `omggif` | GIF animations, frame by frame |
| `adm-zip` | ZIP downloads, such as PNG frame sets |

## 1. Install the packages

Run these from the repository folder:

```sh
npm ci
npx playwright install --with-deps chromium webkit
python3 -m pip install py65==1.2.0
```

Then install FFmpeg with your system's package manager, for example `sudo apt-get install -y ffmpeg` on Ubuntu or `brew install ffmpeg` on macOS.

If `pip` refuses to install into the system Python, make a virtual environment first, then install `py65` into it:

```sh
python3 -m venv ~/pgl-venv
source ~/pgl-venv/bin/activate
python3 -m pip install py65==1.2.0
```

Keep the environment active while you run the tests. The tests start `python3` and expect `import py65` to work.

**Check:** `python3 -c "import py65"` prints nothing, and `ffprobe -version` prints a version line.

## 2. Run the unit tests

```sh
node --test tests/*.unit.mjs
```

These run in Node.js without a browser. They cover export bytes, the expanded-memory players (in `py65`), CI test selection and other pure logic. They take about half a minute.

**Check:** the summary ends with `# fail 0`.

## 3. Run the browser tests

Playwright starts its own web server (`python3 -m http.server` on port 8765), so you do not need to start one.

Run the three projects that CI runs on every pull request:

```sh
npx playwright test --project=chromium --project=chromium-ipad --project=chromium-ipad-portrait
```

| Project | What it is |
| --- | --- |
| `chromium` | Desktop Chrome |
| `chromium-ipad` | iPad landscape size, with touch, in Chromium |
| `chromium-ipad-portrait` | iPad portrait size, with touch, in Chromium |
| `ipad-touch` | iPad landscape size in WebKit |
| `ipad-portrait` | iPad portrait size in WebKit |

To run one file, name it: `npx playwright test tests/colors.spec.cjs --project=chromium`.

`npm test` with nothing after it runs **all five** projects, WebKit included. That takes much longer than CI's usual run.

**Check:** the last line reports passed tests and no failures.

### Use a Chromium that is already installed

If your machine has a Chromium that Playwright did not download, point the tests at it:

```sh
CHROMIUM_EXECUTABLE_PATH=/path/to/chromium npx playwright test --project=chromium
```

## 4. Run the iPad WebKit checks

Do this when your change touches canvas drawing, touch or pointer input, file saving and sharing, or image, GIF and video export. The pull request then also needs the `ci: webkit` label.

CI runs a focused list of spec files on WebKit. To run the same list:

```sh
npx playwright test --project=ipad-touch --project=ipad-portrait \
  $(node -e "console.log(require('./scripts/ci-select-tests.cjs').WEBKIT_SPECS.join(' '))")
```

WebKit on Linux is not iPad Safari. A pass here catches engine differences, but a real iPad is still the final check; see the [physical device checklist](physical-device-checklist.md).

## 5. Run the drawing-agent checks

Do this when you change `agents/petscii-preview/`, or the `index.html` functions that `pgl-shared.mjs` mirrors (frames, colors, native export).

```sh
agents/petscii-preview/setup-venv.sh
cd agents/petscii-preview
.venv/bin/python -m unittest discover -s tests
.venv/bin/python smoke/editor_parity.py
```

The parity check opens the editor in Chromium and compares its output with the agent's. Add `CHROMIUM_EXECUTABLE_PATH=...` in front if you use your own Chromium.

**Check:** the unit tests end with `OK`, and the parity check reports no mismatches.

## 6. Run the emulator checks

Do this when you change a C64, C128 or Plus/4 player. These checks run real ROM code and chips in VICE, so they find problems `py65` cannot, such as disk loading and raster timing.

Follow [Get VICE running on Ubuntu](vice-validation.md#get-vice-running-on-ubuntu), then:

```sh
export VICE_EXECUTABLE=/usr/bin/x64sc
export VICE_DATA_DIR=$HOME/vice-data/vice-3.7.1/data
xvfb-run -a npm run test:vice
xvfb-run -a npm run test:vice:hosts
xvfb-run -a npm run test:vice:expanded
```

| Command | Checks |
| --- | --- |
| `test:vice` | C64 stills and animations on PAL and NTSC, from PRG and D64 |
| `test:vice:hosts` | One Plus/4 and one C128 80-column still |
| `test:vice:expanded` | C64 + REU, C128 extra RAM, and Plus/4 + 256 KB |

**Rule: never commit ROM files**, for any reason. Keep the VICE data folder outside the repository. `.gitignore` blocks the usual folder names as a backstop.

CI does not run the emulator checks. Report their results in the pull request when you run them.

## Which checks to run

| You changed | Run |
| --- | --- |
| Documentation only | Nothing. CI skips tests for documentation-only changes |
| Editor layout, controls or drawing | Steps 2 and 3, and step 4 for touch or canvas changes |
| Image, GIF or video export | Steps 2, 3 and 4 |
| A native player or C64 export | Steps 2, 3 and 6 |
| The drawing agent or mirrored functions | Steps 2, 3 and 5 |

CI chooses its own focused set from the files you changed; see [CI environment](maintainer-reference.md#ci-environment) in the maintainer reference. Add the label `ci: full` to a pull request to run everything.

## If something goes wrong

| Problem | Try |
| --- | --- |
| `ModuleNotFoundError: No module named 'py65'` | Install `py65` into the Python that `python3` starts, or activate your virtual environment |
| `Executable doesn't exist` for a browser | Run `npx playwright install --with-deps chromium webkit` again |
| Port 8765 is already in use | Stop the other server, or let Playwright reuse it if it serves this repository |
| Video tests fail with `ffprobe` not found | Install FFmpeg and check `ffprobe -version` |
| A VICE test says the configuration is missing | Set both `VICE_EXECUTABLE` and `VICE_DATA_DIR` to absolute paths |
| VICE cannot open a display | Run the command through `xvfb-run -a` |

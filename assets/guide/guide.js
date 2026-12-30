'use strict';
const $ = (id) => document.getElementById(id);
const plates = Array.from({ length: 14 }, (_, i) => 'plate-' + (i + 1) + '.png');
const photos = {
  0: ['real'],
  1: ['projectPanel', 'commandSheet', 'glyphPicker', 'tray'],
  5: ['c64', 'c128', 'c128-80', 'plus4'],
  6: ['monitor', 'tv', 'green', 'amber'],
  8: ['Colorcycle', 'Rainbowwave', 'Warmglow', 'Plasmafield'],
  9: ['still', 'wave', 'data'],
  10: ['overlay', 'traced'],
  11: ['Scroll', 'Parallax', 'Rotating', 'Wave'],
  13: ['ramnone', 'ramreu'],
};
for (const list of Object.values(photos)) for (let i = 0; i < list.length; i++) list[i] += '.png';
const cells = [
  288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288,
  288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288,
  288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288,
  288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288,
  288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 349, 349, 288, 288, 288, 288,
  288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 482, 482, 482, 288, 288,
  288, 288, 288, 482, 482, 482, 482, 482, 482, 482, 288, 288, 288, 349, 349, 288, 288, 288, 482, 482, 482,
  482, 482, 482, 482, 288, 288, 288, 288, 288, 482, 482, 482, 288, 288, 320, 320, 288, 482, 482, 320, 320,
  320, 320, 320, 320, 320, 320, 320, 320, 320, 320, 320, 320, 320, 320, 320, 320, 320, 320, 320, 320, 320,
  320, 320, 320, 320, 320, 482, 482, 288, 320, 320, 288, 320, 320, 320, 320, 320, 320, 320, 482, 482, 482,
  482, 320, 320, 320, 320, 320, 320, 349, 482, 349, 349, 288, 349, 320, 320, 320, 320, 320, 320, 482, 482,
  482, 482, 320, 320, 320, 320, 320, 320, 320, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288,
  288, 288, 288, 288, 288, 349, 288, 349, 349, 288, 349, 288, 482, 288, 288, 288, 288, 288, 288, 288, 288,
  288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288,
  288, 288, 288, 349, 349, 349, 349, 349, 349, 482, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288,
  288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 482, 482, 482, 482, 288, 288, 288, 288, 288, 482,
  349, 349, 482, 349, 349, 482, 349, 349, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288,
  288, 288, 288, 482, 482, 482, 288, 288, 288, 288, 288, 288, 288, 482, 482, 482, 349, 349, 349, 288, 349,
  288, 349, 349, 482, 349, 482, 349, 349, 349, 482, 482, 482, 482, 482, 482, 482, 482, 482, 482, 482, 482,
  482, 288, 288, 482, 482, 482, 349, 349, 349, 349, 349, 349, 349, 349, 349, 288, 288, 288, 349, 349, 349,
  349, 349, 349, 288, 288, 288, 349, 349, 349, 349, 349, 349, 349, 349, 349, 288, 288, 288, 288, 288, 288,
  288, 349, 349, 349, 349, 349, 349, 482, 482, 482, 288, 482, 482, 482, 482, 482, 482, 349, 349, 349, 349,
  482, 482, 482, 482, 482, 482, 288, 288, 482, 288, 349, 349, 349, 349, 349, 349, 288, 288, 349, 349, 349,
  349, 349, 349, 349, 349, 349, 349, 349, 349, 349, 349, 349, 349, 349, 349, 349, 349, 349, 349, 349, 349,
  349, 349, 349, 349, 349, 349, 349, 349, 349, 349, 349, 349, 349, 349, 349, 349, 288, 288, 349, 349, 349,
  349, 349, 349, 288, 288, 288, 482, 482, 482, 482, 482, 482, 482, 349, 349, 349, 349, 288, 288, 288, 288,
  288, 288, 288, 288, 288, 288, 349, 349, 349, 349, 349, 349, 288, 288, 288, 288, 288, 288, 288, 349, 349,
  349, 349, 349, 349, 349, 349, 349, 482, 288, 288, 349, 349, 349, 349, 349, 349, 288, 288, 288, 349, 349,
  349, 349, 349, 349, 349, 349, 349, 288, 288, 288, 288, 288, 482, 482, 482, 482, 482, 482, 482, 482, 482,
  482, 482, 288, 288, 349, 349, 349, 288, 349, 288, 349, 349, 288, 349, 288, 349, 349, 349, 288, 288, 288,
  288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288,
  288, 288, 288, 288, 288, 349, 349, 482, 349, 349, 288, 349, 349, 288, 482, 482, 482, 482, 482, 482, 482,
  482, 482, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 482, 482, 482, 288, 288,
  288, 482, 288, 482, 349, 349, 349, 349, 349, 349, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288,
  288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 482, 288, 288, 288, 288, 288, 288, 482,
  482, 482, 349, 288, 349, 349, 288, 349, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288,
  288, 288, 288, 288, 320, 320, 320, 320, 320, 320, 320, 482, 482, 482, 482, 320, 320, 320, 320, 320, 320,
  349, 288, 349, 349, 288, 349, 320, 320, 320, 320, 320, 320, 482, 482, 482, 482, 320, 320, 320, 320, 320,
  320, 320, 288, 320, 320, 288, 482, 482, 320, 320, 320, 320, 320, 320, 320, 320, 320, 320, 320, 320, 320,
  320, 320, 320, 320, 320, 320, 320, 320, 320, 320, 320, 320, 320, 320, 320, 482, 482, 288, 320, 320, 288,
  288, 482, 482, 482, 288, 288, 288, 288, 288, 482, 482, 482, 482, 482, 482, 482, 288, 288, 288, 349, 349,
  288, 288, 288, 482, 482, 482, 482, 482, 482, 482, 288, 288, 288, 288, 288, 482, 482, 482, 288, 288, 288,
  288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 349, 349, 288, 288,
  288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288,
  288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288,
  288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288,
  288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288,
  288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288, 288,
];
const palette = ['#000', '#fff'],
  bg = 0;
let snapshot, glyphs;
function button(parent, text, click) {
  const b = document.createElement('button');
  b.textContent = text;
  b.onclick = click;
  parent.append(b);
  return b;
}
function bitmap(c, g, x, y, s, color) {
  c.fillStyle = color;
  glyphs[g].forEach((row, j) => {
    for (let i = 0; i < 8; i++) if (row & (128 >> i)) c.fillRect(x + i * s, y + j * s, s, s);
  });
}
const namesGuide = [
  'The workspace',
  'Inside the editor',
  'Drawing controls',
  'Glyph families',
  'Inside a cell',
  'Machine modes',
  'Screen looks',
  'Anatomy of a loop',
  'Color in motion',
  'Download artwork',
  'Trace a reference',
  'Movement studies',
  'Animation areas',
  'Native memory',
];
const keywords = [
  'rail dock tools',
  'commands settings',
  'zoom symmetry select',
  'characters lines corners',
  'grid ink bits inspector',
  'c128 80 columns plus4',
  'green amber television',
  'timing wave',
  'rainbow cycle',
  'png svg gif disk prg',
  'import overlay',
  'parallax scroll cube',
  'part box brush',
  'reu ram disk',
];
let page = 0,
  originalPlate = false,
  selected = 0;
function enableZoom(image, toggle) {
  image.tabIndex = 0;
  image.setAttribute('role', 'button');
  image.setAttribute('aria-label', 'Zoom ' + image.alt);
  image.onclick = toggle;
  image.onkeydown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      toggle();
    }
  };
}
function arrowMove(e, x, y, maxX, maxY, move) {
  const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!delta) return;
  e.preventDefault();
  move(Math.min(maxX, Math.max(0, x + delta[0])), Math.min(maxY, Math.max(0, y + delta[1])));
}
function chapter() {
  const [title, labels, notes] = {
    0: [
      'FIND YOUR WAY',
      ['Tools', 'Canvas', 'Dock', 'Commands'],
      [
        'Choose a tool on the left. Open Drawing controls to try a mirrored stroke.',
        'The drawing occupies the center. Open Inside a cell to inspect the bitmap under a point.',
        'The bottom strip holds glyphs and colors. Open Glyph families to browse the character set.',
        'Open Commands at the top left to reach workspace settings.',
      ],
    ],
    1: [
      'UNDER THE HOOD',
      ['Project', 'Commands', 'Glyph picker', 'Animation'],
      [
        'Save a project copy to keep editing later. Download artwork produces output for viewing or playback.',
        'Find a setting by typing its name in the search field. Try “canvas size” or “zoom”.',
        'Pick a glyph by shape. The same bitmap can appear in different ink colors.',
        'Choose an effect in Animation, then Change to try another. Use + Add to layer up to four movements and four color effects in separate areas.',
      ],
    ],
    2: [
      'DOUBLE TAKE',
      ['Single', 'Mirror', 'Clear'],
      [
        'Drag across the grid. Each mark fills one cell.',
        'Draw on either side. The reflected column is 15 minus the original column.',
        '',
      ],
    ],
    5: [
      '40 / 80',
      ['C64', '128 · 40', '128 · 80', 'Plus/4'],
      [
        'Commodore 64. This example uses 40 columns and 25 rows.',
        'Commodore 128 in 40-column mode. Compare the same drawing across the four editor captures.',
        'In Commands, find Computer and choose Commodore 128 (80-col). This 40 × 25 drawing stays 40 × 25. To widen it, open Canvas size, set Columns to 80 and apply the resize.',
        'Plus/4 uses a different palette. Switching computers can remap colors and glyphs, and a narrower limit can crop a wide drawing.',
      ],
    ],
    9: [
      'SEND TO…',
      ['Still picture', 'Animation', 'Commodore'],
      [
        'Choose Image for a PNG or SVG. Save a separate project copy if you want to keep editing.',
        'Choose Animation to render a sequence. Check the preview and duration before downloading.',
        'Choose Native program (PRG) for a runnable program. Check the target computer and memory report before downloading.',
      ],
    ],
    10: [
      'TRACE / PROOF',
      ['Overlay', 'Split', 'Result'],
      [
        'The imported reference sits over the drawing.',
        'Drag the divider to compare the reference overlay on the left with the applied result on the right.',
        'The reference is approximated with glyphs and ink colors. Look at the fine lines near the edges.',
      ],
    ],
  }[page];
  spread.innerHTML =
    '<div class="sheet exhibit ex' +
    page +
    '"><div class="overline">PGL / ' +
    namesGuide[page] +
    '<span>№ ' +
    String(page + 1).padStart(2, '0') +
    '</span></div><h2>' +
    title +
    '</h2><div id="options"></div><div id="stage"></div><p id="explain"></p><div id="related"></div></div>';
  const stage = $('stage'),
    controls = $('options'),
    note = $('explain');
  let marks = new Set(),
    mode = page === 2 || page === 10 ? 1 : page === 5 ? 2 : 0;
  const picture = (i, alt) => {
    let im = new Image();
    im.src = photos[page][i];
    im.alt = alt;
    stage.append(im);
    return im;
  };
  let seed = true;
  function show(i) {
    if (page === 2 && i === 2) marks.clear();
    else mode = i;
    Array.from(controls.children).forEach((b, j) => b.setAttribute('aria-pressed', j === mode));
    stage.replaceChildren();
    note.textContent = notes[mode];
    if (page === 0) {
      picture(0, 'PETSCII Graphics Lab workspace');
      const [x, y, w, h] = [
        [0, 6, 7, 79],
        [11, 6, 78, 79],
        [0, 85, 100, 15],
        [0, 0, 13, 6],
      ][mode];
      const mark = document.createElement('div');
      mark.style.cssText =
        'position:absolute;box-shadow:0 0 0 2000px #13203899;outline:3px solid #ff4010;outline-offset:-3px;left:' +
        x +
        '%;top:' +
        y +
        '%;width:' +
        w +
        '%;height:' +
        h +
        '%';
      stage.append(mark);
      $('related').replaceChildren();
      const dest = [2, 4, 3, 1][mode];
      button($('related'), namesGuide[dest] + ' →', () => go(dest));
    } else if (page === 2) {
      const a = document.createElement('canvas');
      a.width = 800;
      a.height = 350;
      stage.append(a);
      let column = 0,
        row = 0;
      a.tabIndex = 0;
      a.setAttribute('aria-label', 'Drawing practice. Move with arrows and press Space to draw.');
      a.onkeydown = (e) => {
        arrowMove(e, column, row, 15, 6, (x, y) => {
          column = x;
          row = y;
          paint();
        });
        if (e.key === ' ') {
          e.preventDefault();
          dot(column, row);
          paint();
        }
      };
      a.onfocus = a.onblur = () => paint();
      const c = a.getContext('2d');
      function paint() {
        c.clearRect(0, 0, a.width, a.height);
        for (let j = 0; j < 112; j++) {
          c.fillStyle = marks.has(j) ? '#fffae3' : '#32225b';
          c.fillRect((j % 16) * 50 + 1, Math.floor(j / 16) * 50 + 1, 48, 48);
        }
        if (mode) {
          c.fillStyle = '#fffd3c';
          c.fillRect(398, 0, 4, 350);
        }
        if (document.activeElement === a) {
          c.strokeStyle = '#ff4633';
          c.lineWidth = 5;
          c.strokeRect(column * 50 + 4, row * 50 + 4, 42, 42);
        }
      }
      function dot(x, y) {
        marks.add(y * 16 + x);
        if (mode) marks.add(y * 16 + 15 - x);
      }
      if (seed) {
        seed = false;
        for (let j = 0; j < 7; j++) {
          dot(2 + Math.abs(3 - j), j);
          dot(6, j);
        }
      }
      let last;
      function draw(e) {
        const r = a.getBoundingClientRect(),
          x = Math.floor(((e.clientX - r.left) * 16) / r.width),
          y = Math.floor(((e.clientY - r.top) * 7) / r.height);
        if (x < 0 || y < 0 || x > 15 || y > 6) return;
        const [u, v] = last || [x, y],
          n = Math.max(1, Math.abs(x - u), Math.abs(y - v));
        for (let k = 1; k <= n; k++)
          dot(Math.round(u + ((x - u) * k) / n), Math.round(v + ((y - v) * k) / n));
        last = [x, y];
        paint();
      }
      a.onpointerdown = (e) => {
        last = null;
        a.setPointerCapture(e.pointerId);
        draw(e);
      };
      a.onpointermove = (e) => {
        if (a.hasPointerCapture(e.pointerId)) draw(e);
      };
      paint();
    } else if (page === 10) {
      picture(1, 'Applied trace');
      let top = picture(0, 'Reference overlay');
      top.style.cssText = 'position:absolute;inset:0;height:100%';
      const line = document.createElement('div');
      line.style.cssText = 'position:absolute;top:0;bottom:0;width:3px;background:#fff900';
      stage.append(line);
      const slider = document.createElement('input');
      slider.type = 'range';
      slider.setAttribute('aria-label', 'Reference coverage');
      slider.value = [100, 50, 0][mode];
      slider.style.cssText = 'width:100%;height:44px;accent-color:#fa451c';
      $('related').replaceChildren(slider);
      slider.oninput = () => {
        mode = +slider.value === 100 ? 0 : +slider.value === 0 ? 2 : 1;
        note.textContent = notes[mode];
        Array.from(controls.children).forEach((b, j) => b.setAttribute('aria-pressed', j === mode));
        top.style.clipPath = 'inset(0 ' + (100 - slider.value) + '% 0 0)';
        line.style.left = slider.value + '%';
      };
      slider.oninput();
    } else {
      const im = picture(mode, labels[mode]);
      enableZoom(im, () => stage.classList.toggle('detail'));
      stage.classList.remove('detail');
    }
  }
  labels.forEach((name, i) => button(controls, name, () => show(i)));
  show(mode);
}
let studyTimer;
function atlas() {
  spread.innerHTML =
    '<div class="sheet atlas"><div class="overline">C64 / Uppercase + graphics <span>8 × 8</span></div><h2>GLYPH INDEX</h2><div class="duo"><div><canvas width="384" height="384" id="single"></canvas><div id="code"></div></div><div><div id="banks"></div><div id="matrix"></div></div></div><p>Choose a screen code to see its bitmap. Switch banks to compare the same position in each set of 64.</p></div>';
  let g = 81;
  function draw() {
    $('matrix').replaceChildren();
    $('banks').replaceChildren();
    for (let i = 0; i < 256; i += 64) {
      const b = button($('banks'), i + '–' + (i + 63), () => {
        g = i + (g % 64);
        draw();
        $('banks').children[i / 64].focus({ preventScroll: true });
      });
      b.classList.toggle('on', i === g - (g % 64));
    }
    for (let i = g - (g % 64); i < g - (g % 64) + 64; i++) {
      const b = button($('matrix'), '', () => {
        g = i;
        draw();
        $('matrix').children[i % 64].focus({ preventScroll: true });
      });
      b.setAttribute('aria-label', 'Screen code ' + i);
      b.classList.toggle('on', i === g);
      let a = document.createElement('canvas');
      a.width = a.height = 32;
      b.append(a);
      bitmap(a.getContext('2d'), i, 0, 0, 4, i === g ? 'white' : '#231542');
    }
    const c = $('single').getContext('2d');
    c.fillStyle = '#231542';
    c.fillRect(0, 0, 384, 384);
    bitmap(c, g, 0, 0, 48, '#ffed50');
    c.fillStyle = '#776b8e';
    for (let j = 1; j < 8; j++) {
      c.fillRect(j * 48, 0, 1, 384);
      c.fillRect(0, j * 48, 384, 1);
    }
    $('code').textContent =
      'SC ' + String(g).padStart(3, '0') + ' / $' + g.toString(16).toUpperCase().padStart(2, '0');
  }
  draw();
}
function reel(region) {
  spread.innerHTML =
    '<div class="sheet reel ' +
    (region ? 'zone' : '') +
    '"><div class="overline">C64 / Interactive study <span>40 × 25</span></div><h2>' +
    (region ? 'LOCAL MOTION' : 'THE LOOP') +
    '</h2><div class="duo"><canvas id="film" width="640" height="400"></canvas><div><div id="frameNo"></div><div id="frames"></div><div id="transport"></div></div></div><p>' +
    (region
      ? 'Tap the drawing to move the 12 × 8 window. Only the ink inside it cycles. In Animation, choose an effect and tap Edit area to change its boundary.'
      : 'Follow one stripe through eight frames. Each step moves the color sequence one column. Frame 8 leads back to frame 1.') +
    ' This preview leaves your drawing unchanged.</p></div>';
  let t = 0,
    x = 14,
    y = 8,
    ms = 250;
  const film = $('film'),
    c = film.getContext('2d'),
    colors = region
      ? ['#ff6136', '#ffab35', '#fff38a', '#fff', '#88e0ff', '#4585ff', '#b194ff', '#ff83bc']
      : ['#51ede6', '#72a5ff', '#8d74ff', '#fe72be', '#ff7047', '#ffc561', '#fbffbd', '#fff'];
  function draw() {
    c.fillStyle = palette[bg];
    c.fillRect(0, 0, 640, 400);
    cells.forEach((v, i) => {
      let a = i % 40,
        b = Math.floor(i / 40);
      bitmap(
        c,
        v & 255,
        a * 16,
        b * 16,
        2,
        !region || (a >= x && a < x + 12 && b >= y && b < y + 8) ? colors[(a - t + 8) % 8] : palette[v >> 8],
      );
    });
    if (region) {
      c.strokeStyle = '#ff6329';
      c.lineWidth = 4;
      c.strokeRect(x * 16, y * 16, 192, 128);
    }
    $('frameNo').textContent = region
      ? 'X ' + String(x).padStart(2, '0') + '  Y ' + String(y).padStart(2, '0')
      : '0' + (t + 1) + ' / 08';
    Array.from($('frames').children).forEach((b, i) => b.classList.toggle('on', i === t));
  }
  function stop() {
    clearInterval(studyTimer);
    studyTimer = null;
    play.textContent = 'Play';
  }
  for (let i = 0; i < 8; i++) {
    let b = button($('frames'), String(i + 1), () => {
      stop();
      t = i;
      draw();
    });
    b.style.borderTop = '8px solid ' + colors[i];
  }
  const play = button($('transport'), 'Play', () => {
    if (studyTimer) return stop();
    play.textContent = 'Pause';
    studyTimer = setInterval(() => {
      t = (t + 1) % 8;
      draw();
    }, ms);
  });
  button($('transport'), 'Step →', () => {
    stop();
    t = (t + 1) % 8;
    draw();
  });
  if (region) {
    film.tabIndex = 0;
    film.setAttribute('aria-label', 'Move the animation window with the arrow keys');
    film.onkeydown = (e) =>
      arrowMove(e, x, y, 28, 17, (u, v) => {
        x = u;
        y = v;
        draw();
      });
  }
  if (region)
    film.onclick = (e) => {
      let r = film.getBoundingClientRect();
      x = Math.max(0, Math.min(28, Math.floor(((e.clientX - r.left) * 40) / r.width) - 6));
      y = Math.max(0, Math.min(17, Math.floor(((e.clientY - r.top) * 25) / r.height) - 4));
      draw();
    };
  draw();
}
document.addEventListener(
  'error',
  (e) => {
    if (e.target instanceof HTMLImageElement) {
      const message = document.createElement('p');
      message.textContent = 'Could not load ' + e.target.alt + '. Reopen this chapter to retry.';
      message.setAttribute('role', 'status');
      e.target.replaceWith(message);
    }
  },
  true,
);
const book = $('book'),
  spread = $('spread');
window.openGuide = (data) => {
  snapshot = data;
  glyphs = Array.from({ length: 256 }, (_, i) => data.c64.subarray(i * 8, i * 8 + 8));
  selected = Math.max(
    0,
    data.grid.findIndex((g) => typeof g === 'number'),
  );
  book.hidden = false;
  $('search').value = '';
  go(page);
  $('return').focus();
};
function leave() {
  clearInterval(studyTimer);
  window.frameElement.dispatchEvent(new Event('guideclose'));
}
$('return').onclick = leave;
document.addEventListener('keydown', (e) => {
  if (!book.hidden && e.key === 'Escape') {
    e.preventDefault();
    leave();
  }
});
$('toggleIndex').onclick = () => $('list').classList.toggle('open');
function listTopics() {
  $('links').replaceChildren();
  namesGuide.forEach((name, i) => {
    if (!(name + ' ' + keywords[i]).toLowerCase().includes($('search').value.trim().toLowerCase())) return;
    let b = button($('links'), name, () => go(i));
    b.insertAdjacentHTML('afterbegin', '<em>' + String(i + 1).padStart(2, '0') + '</em>');
    b.classList.toggle('active', page === i);
  });
  if (!$('links').children.length) $('links').textContent = 'No matching topics';
}
$('search').oninput = listTopics;
$('prev').onclick = () => go(page - 1);
$('next').onclick = () => go(page + 1);
$('plateBtn').onclick = () => {
  originalPlate = !originalPlate;
  render();
};
function go(n) {
  page = n;
  originalPlate = false;
  $('list').classList.remove('open');
  listTopics();
  render();
}
function render() {
  clearInterval(studyTimer);
  studyTimer = null;
  spread.scrollTo(0, 0);
  $('caption').textContent = page + 1 + ' / 14   ' + namesGuide[page];
  $('prev').disabled = !page;
  $('next').disabled = page === 13;

  $('plateBtn').textContent = originalPlate ? 'Study view' : 'Original plate';
  if (originalPlate) {
    spread.innerHTML = '<img class="plate" alt="' + namesGuide[page] + '" src="' + plates[page] + '">';
    const img = spread.firstChild;
    enableZoom(img, () => {
      img.classList.toggle('zoomed');
    });
    return;
  }

  if ([0, 1, 2, 5, 9, 10].includes(page)) return chapter();
  if (page === 3) return atlas();
  if (page === 7 || page === 12) return reel(page === 12);
  if (page === 4) {
    cellStudy();
    return;
  }
  const [style, title, copy, items] = {
    6: [
      'blue',
      'Screen looks',
      'Compare the same drawing under four display settings. Find them in Commands → Picture.',
      ['Monitor', 'Television', 'Green', 'Amber'],
    ],
    8: [
      'scene',
      'Color in motion',
      'In Animation, tap + Add under Color to choose an effect. To replace one, select its row and tap Change. Press Play to preview.',
      ['Color cycle', 'Rainbow wave', 'Warm glow', 'Plasma field'],
    ],
    11: [
      'pink',
      'Make it move',
      'In Animation, select a movement and tap Change to try another. Use + Add for a movement in a separate area.',
      ['Scroll', 'Parallax', 'Rotating cube', 'Wave rows / columns'],
    ],
    13: [
      '',
      'Memory check',
      'One C64 wave loop, 24 frames. These figures measure different kinds of memory.',
      ['Standard C64', 'C64 + REU'],
    ],
  }[page];
  spread.innerHTML =
    '<div class="sheet ' +
    style +
    '"><div class="overline">C64 / ' +
    namesGuide[page] +
    '</div><h2>' +
    title +
    '</h2><p>' +
    copy +
    '</p><div class="' +
    (page === 13 ? 'compare' : 'gallery') +
    '"></div></div>';
  items.forEach((name, i) => {
    let item = document.createElement(page === 13 ? 'div' : 'figure');
    item.innerHTML =
      (page === 13
        ? '<strong>' +
          ['9,490', '10,601'][i] +
          '</strong>' +
          ['Program bytes', 'REU bytes'][i] +
          '<p>' +
          name +
          '</p>'
        : '<figcaption>' + name + '</figcaption>') +
      '<img alt="' +
      name +
      '" src="' +
      photos[page][i] +
      '">';
    spread.firstChild.lastChild.append(item);
  });
  spread.querySelectorAll('img').forEach((im) => {
    const group = im.parentElement.parentElement;
    im.tabIndex = 0;
    im.setAttribute('role', 'button');
    im.style.cursor = 'zoom-in';
    im.onclick = () => {
      const full = group.dataset.full !== 'yes';
      group.dataset.full = full ? 'yes' : 'no';
      for (const el of group.children) el.style.display = full && el !== im.parentElement ? 'none' : '';
      group.style.gridTemplateColumns = full ? '1fr' : '';
      im.style.cursor = full ? 'zoom-out' : 'zoom-in';
      im.setAttribute('aria-expanded', String(full));
      if (full) im.parentElement.scrollIntoView({ block: 'nearest' });
    };
    im.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        im.click();
      }
    };
  });
}
function cellStudy() {
  spread.innerHTML =
    '<div class="sheet"><div class="overline">YOUR DRAWING <span>' +
    snapshot.w +
    ' × ' +
    snapshot.h +
    '</span></div><div class="cellview"><div><h2>Inside a cell</h2><p>Touch the drawing to inspect a cell. White squares in the bitmap below the cell number represent ink.</p><canvas id="probe" width="1280" height="800"></canvas><div class="row" id="step"></div><p id="formula"></p></div><div id="readout"><span>CELL INDEX</span><strong id="number"></strong><canvas id="bits" width="160" height="160"></canvas><section id="values"></section></div></div></div>';
  const probe = $('probe');
  const { w, h, grid, inks, rom, preview, labels, background } = snapshot;
  probe.width = preview.width;
  probe.height = preview.height;
  const first = selected;
  function paintProbe() {
    const c = probe.getContext('2d'),
      x = selected % w,
      y = Math.floor(selected / w),
      g = grid[selected];
    c.drawImage(preview, 0, 0);
    c.strokeStyle = '#ff5211';
    c.lineWidth = 1;
    c.strokeRect(x * 8 + 0.5, y * 8 + 0.5, 7, 7);
    $('number').textContent = selected;
    $('formula').textContent =
      'Row ' + y + ' × ' + w + ' + column ' + x + ' = ' + selected + ' (counting from zero).';
    const bits = $('bits').getContext('2d');
    const empty = typeof g !== 'number';
    for (let j = 0; j < 8; j++)
      for (let i = 0; i < 8; i++) {
        bits.fillStyle = !empty && rom[g * 8 + j] & (128 >> i) ? 'white' : 'black';
        bits.fillRect(i * 20, j * 20, 19, 19);
      }
    const values = [
      ['Glyph ID', empty ? 'Empty' : g],
      ['Ink', empty ? '—' : labels[inks[selected]]],
      ['Background', labels[background]],
      ['Screen code', empty ? '—' : '$' + (g % 256).toString(16).padStart(2, '0').toUpperCase()],
    ];
    $('values').replaceChildren();
    for (const [key, value] of values) {
      const row = document.createElement('div'),
        label = document.createElement('span');
      label.textContent = value;
      row.append(key, label);
      $('values').append(row);
    }
  }
  function hit(e) {
    const r = probe.getBoundingClientRect();
    const x = Math.max(0, Math.min(w - 1, Math.floor(((e.clientX - r.left) * w) / r.width)));
    const y = Math.max(0, Math.min(h - 1, Math.floor(((e.clientY - r.top) * h) / r.height)));
    selected = y * w + x;
    paintProbe();
  }
  probe.onpointerdown = (e) => {
    probe.setPointerCapture(e.pointerId);
    hit(e);
  };
  probe.onpointermove = (e) => {
    if (e.buttons) hit(e);
  };
  for (const [name, dx, dy] of [
    ['←', -1, 0],
    ['↑', 0, -1],
    ['↓', 0, 1],
    ['→', 1, 0],
    ['Reset', 0, 0],
  ]) {
    button($('step'), name, () => {
      const x = Math.min(w - 1, Math.max(0, (selected % w) + dx));
      const y = Math.min(h - 1, Math.max(0, Math.floor(selected / w) + dy));
      selected = dx || dy ? y * w + x : first;
      paintProbe();
    });
  }
  paintProbe();
}
window.stopGuide = () => {
  clearInterval(studyTimer);
  snapshot = null;
  spread.replaceChildren();
};

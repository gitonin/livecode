'use strict';
// UI layer — pads, sequencer, code display, animations

// ── Code snippets per sound ──
const CODE_SNIPPETS = {
  kick:        [`$kick: s("bd*4")`, `.gain(1).dist("1:.8")`, `.duck("3:4:6")`],
  clap:        [`$clap: s("cp ~ ~ cp").fast(1)`, `.room(.4).gain(.9)`],
  hihat_c:     [`$hh: s("hh*8").gain(.6)`, `.pan(rand).dist(.2)`],
  hihat_o:     [`$hh_o: s("oh ~ oh ~")`, `.gain(.7).room(.3)`],
  snare:       [`$snare: s("~ sd ~ sd")`, `.gain(.85).orbit(2)`],
  perc:        [`$perc: s("perc*3 ~").fast(2)`, `.lpf(800).gain(.7)`],
  ride:        [`$ride: s("ride*2").slow(2)`, `.room(.6).gain(.5)`],
  tom:         [`$tom: s("tom ~ ~ tom ~")`, `.gain(.8).dist(.1)`],
  bass_root:   [`$BASS: n("0").sc()`, `.s("supersaw").o(2)`, `.struct("1 ~ 1 ~")*16`],
  bass_5th:    [`$BASS: n("7").sc()`, `.s("supersaw").o(2)`, `.acidenv(.5)`],
  bass_oct:    [`$BASS: n("0 12 0 0").sc()`, `.s("supersaw").struct(bstruct)`],
  bass_acid:   [`$BASS: n(bline.sub("14")).clip(.8)`, `.sc().struct(bstruct)`, `.acidenv(slider(● 0.386))`],
  sub:         [`$SUB: n("0").sc().s("sine")`, `.o(1).gain(.9).slow(2)`],
  bass_walk:   [`$WALK: n("<0 7 5 3>").sc()`, `.s("supersaw").o(2)`, `.lpf(600).gain(.8)`],
  bass_pluck:  [`$PLUCK: n("0 ~ 5 ~").sc()`, `.s("pluck").decay(.3)`],
  bass_drone:  [`$DRONE: n("0").sc()`, `.s("supersaw").o(1).slow(4)`, `.room(.5).gain(.6)`],
  lead:        [`_$LEAD: n(`, `  "<[0,6] [[0,7] _ _]>"`, `).sc().notearp("< <- -> 0 1@2>"`, `  )*16`],
  supersaw:    [`$SYNTH: s("supersaw,white:0:.4")`, `.o(5).pg(.7).asym("1:.9")`, `.detune(.6).unison(5)`],
  pad_atmo:    [`$PAD: s("pad").room(.8).slow(4)`, `.gain(.5).lpf(1200)`, `.spread(rand)`],
  arp:         [`$ARP: n("0 3 5 7 9 7 5 3")`, `.sc().s("tri").fast(2)`, `.dist(.2).room(.3)`],
  stab:        [`$STAB: n("[0,4,7]*2").sc()`, `.s("supersaw").fast(2)`, `.decay(.1).gain(.8)`],
  fm_bell:     [`$BELL: n("0 ~ 5 ~").sc()`, `.s("fm").fmwave("bell")`, `.room(.7).pan(rand)`],
  noise_sweep: [`$SWEEP: s("pink").lpf(`, `  sine.range(200,4000).slow(4)`, `).gain(.4).room(.5)`],
  chord:       [`$CHORD: n("[0,4,7,11]").sc()`, `.s("supersaw").slow(2)`, `.room(.4).spread(.3)`],
  riser:       [`-- riser ~`, `s("pink").hpf(`, `  line.range(200,6000).slow(3)`, `)`],
  drop:        [`-- drop !! transient(.1)`, `s("sine").freq(`, `  line.range(880,20).exp(3)`, `)`],
  crash:       [`$CRASH: s("crash")`, `.room(.8).gain(.7).slow(2)`],
  fx_glitch:   [`-- glitch`, `s("bd cp hh").stutter(8)`, `.dist(1).crush(4)`],
  fx_reverse:  [`-- reverse`, `s("pad").reverse(1).room(.9)`, `.slow(2)`],
  fx_stutter:  [`-- stutter`, `s("hh").stutter(8).fast(4)`, `.dist(.5)`],
  silence:     [`-- mute all`, `setcps(0)`, `-- silence`],
  fx_vinyl:    [`-- vinyl`, `s("pink").lpf(800).gain(.15)`, `.room(.2).slow(2)`]
};

const PAD_DEFAULTS = {
  kick:        [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
  clap:        [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
  hihat_c:     [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
  hihat_o:     [0,0,1,0, 0,0,1,0, 0,0,1,0, 0,0,0,1],
  snare:       [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
  bass_root:   [1,0,0,0, 0,0,1,0, 1,0,0,0, 0,0,0,0],
  bass_acid:   [1,0,1,0, 0,1,0,0, 1,0,0,1, 0,0,0,0],
  lead:        [1,0,0,1, 0,0,1,0, 1,0,0,0, 1,0,1,0],
};

function boolArr(arr) {
  return arr ? arr.map(v => !!v) : Array(16).fill(false);
}

// ── Code rain background ──
function initCodeRain() {
  const container = document.getElementById('code-rain');
  const snippets = Object.values(CODE_SNIPPETS).flat();
  const cols = Math.floor(window.innerWidth / 180);

  for (let i = 0; i < cols; i++) {
    const col = document.createElement('div');
    col.className = 'rain-col';
    col.style.left = (i / cols * 100) + '%';
    const duration = 8 + Math.random() * 14;
    col.style.animationDuration = duration + 's';
    col.style.animationDelay = (-Math.random() * duration) + 's';

    const lines = [];
    for (let j = 0; j < 18; j++) {
      lines.push(snippets[Math.floor(Math.random() * snippets.length)]);
    }
    col.textContent = lines.join('\n');
    container.appendChild(col);
  }
}

// ── Code display panel ──
const codeLines = [];
const MAX_CODE_LINES = 60;
let codeScrollInterval = null;

function colorize(line) {
  return line
    .replace(/("([^"]*)")/g, '<span class="code-string">$1</span>')
    .replace(/\b(\d+\.?\d*)\b/g, '<span class="code-number">$1</span>')
    .replace(/\.(fast|slow|gain|dist|room|pan|lpf|hpf|orbit|struct|sc|o|pg|asym|detune|unison|spread|decay|clip|acidenv|notearp|stutter|crush|reverse|duck|fmwave|sub|freq|range|exp|line|sine|rand|struct)\b/g, '<span class="code-method">.$1</span>')
    .replace(/(--.*$)/g, '<span class="code-comment">$1</span>')
    .replace(/(\$\w+|_\$\w+)/g, '<span class="code-active">$1</span>');
}

function appendCodeLines(sound) {
  const lines = CODE_SNIPPETS[sound] || [`-- ${sound}`];
  codeLines.push('');
  lines.forEach(l => codeLines.push(l));
  if (codeLines.length > MAX_CODE_LINES) codeLines.splice(0, codeLines.length - MAX_CODE_LINES);
  renderCode();
}

function renderCode() {
  const el = document.getElementById('code-display');
  el.innerHTML = codeLines.map((l, i) => {
    const isRecent = i >= codeLines.length - 4;
    return `<span class="code-line${isRecent ? ' highlight' : ''}">${colorize(l)}</span>`;
  }).join('\n') + '<span class="code-cursor"></span>';
  el.scrollTop = el.scrollHeight;
}

// Seed with some default code
function seedCode() {
  const seed = [
    'setScale("1:minor")',
    'const bline = "<[3 5@15] [3@12 0@4]>"',
    '',
    '-- ready to vibe code',
    '-- tap a pad to begin'
  ];
  seed.forEach(l => codeLines.push(l));
  renderCode();
}

// ── Clock ──
let startTime = null;
function updateClock() {
  if (!startTime) return;
  const elapsed = Math.floor((Date.now() - startTime) / 1000);
  const h = String(Math.floor(elapsed / 3600)).padStart(2, '0');
  const m = String(Math.floor((elapsed % 3600) / 60)).padStart(2, '0');
  const s = String(elapsed % 60).padStart(2, '0');
  document.getElementById('code-clock').textContent = `${h}:${m}:${s}`;
}
setInterval(updateClock, 1000);

// ── Status bar ──
function setStatus(msg) {
  document.getElementById('status-text').textContent = `// ${msg}`;
}

// ── VU meter animation ──
function animateVU() {
  const bars = document.querySelectorAll('.vu-bar');
  setInterval(() => {
    bars.forEach(bar => {
      const h = Engine.isRunning()
        ? (4 + Math.random() * 16) + 'px'
        : '4px';
      bar.style.height = h;
    });
  }, 80);
}

// ── Beat indicator ──
Engine.onStep(step => {
  const beat = step % 4;
  document.querySelectorAll('.beat-dot').forEach((d, i) => {
    d.classList.toggle('active', i === beat);
  });
  updateSeqHighlight(step);
});

// ── Sequencer UI ──
function buildSequencer() {
  const container = document.getElementById('sequencer');
  container.innerHTML = '';
  const tracks = Engine.getTracks();

  for (const [name, track] of Object.entries(tracks)) {
    const row = document.createElement('div');
    row.className = 'seq-row';
    row.dataset.track = name;

    const label = document.createElement('span');
    label.className = 'seq-row-label';
    label.textContent = track.label;
    row.appendChild(label);

    const steps = document.createElement('div');
    steps.className = 'seq-steps';

    for (let i = 0; i < 16; i++) {
      const step = document.createElement('div');
      step.className = 'seq-step' + (track.steps[i] ? ' on' : '');
      step.dataset.step = i;
      step.style.setProperty('--step-c', `var(--${track.color})`);
      step.addEventListener('click', () => {
        Engine.toggleStep(name, i);
        step.classList.toggle('on', Engine.getStep(name, i));
      });
      steps.appendChild(step);
    }
    row.appendChild(steps);
    container.appendChild(row);
  }

  updateActiveTracks();
}

function updateSeqHighlight(step) {
  document.querySelectorAll('.seq-steps').forEach(row => {
    const steps = row.querySelectorAll('.seq-step');
    steps.forEach((s, i) => {
      s.classList.toggle('playing', i === step && Engine.isRunning());
    });
  });
}

function updateActiveTracks() {
  const container = document.getElementById('active-tracks');
  container.innerHTML = '';
  for (const [name, track] of Object.entries(Engine.getTracks())) {
    const chip = document.createElement('span');
    chip.className = 'track-chip';
    chip.textContent = track.label;
    chip.style.color = `var(--${track.color})`;
    chip.style.borderColor = `var(--${track.color})`;
    container.appendChild(chip);
  }
}

// ── Pad interaction ──
const padColorMap = {
  kick: 'red', clap: 'orange', hihat_c: 'yellow', hihat_o: 'yellow',
  snare: 'orange', perc: 'cyan', ride: 'cyan', tom: 'magenta',
  bass_root: 'red', bass_5th: 'orange', bass_oct: 'yellow', bass_acid: 'green',
  sub: 'magenta', bass_walk: 'cyan', bass_pluck: 'orange', bass_drone: 'red',
  lead: 'cyan', supersaw: 'magenta', pad_atmo: 'blue', arp: 'green',
  stab: 'yellow', fm_bell: 'cyan', noise_sweep: 'orange', chord: 'magenta',
  riser: 'cyan', drop: 'red', crash: 'yellow', fx_glitch: 'green',
  fx_reverse: 'magenta', fx_stutter: 'orange', silence: 'gray', fx_vinyl: 'cyan'
};

const padLabelMap = {
  kick: 'KICK', clap: 'CLAP', hihat_c: 'HH-C', hihat_o: 'HH-O',
  snare: 'SNARE', perc: 'PERC', ride: 'RIDE', tom: 'TOM',
  bass_root: 'ROOT', bass_5th: '5TH', bass_oct: 'OCT', bass_acid: 'ACID',
  sub: 'SUB', bass_walk: 'WALK', bass_pluck: 'PLUCK', bass_drone: 'DRONE',
  lead: 'LEAD', supersaw: 'SSAW', pad_atmo: 'PAD', arp: 'ARP',
  stab: 'STAB', fm_bell: 'BELL', noise_sweep: 'SWEP', chord: 'CHRD',
  riser: 'RISE', drop: 'DROP', crash: 'CRSH', fx_glitch: 'GLCH',
  fx_reverse: 'RVRS', fx_stutter: 'STTR', silence: 'MUTE', fx_vinyl: 'VNYL'
};

function triggerPad(padEl) {
  const sound = padEl.dataset.sound;
  if (!sound) return;

  Engine.trigger(sound);
  appendCodeLines(sound);
  setStatus(`triggered: ${sound}`);

  padEl.classList.add('triggered');
  setTimeout(() => padEl.classList.remove('triggered'), 120);

  if (!startTime) startTime = Date.now();

  // Toggle sequencer track on long press simulation (double-click)
  const isActive = Engine.hasTrack(sound);
  padEl.classList.toggle('active', isActive);
}

function setupPads() {
  document.querySelectorAll('.pad').forEach(pad => {
    pad.addEventListener('pointerdown', e => {
      e.preventDefault();
      triggerPad(pad);
    });

    // Double-click to add/remove from sequencer
    pad.addEventListener('dblclick', e => {
      e.preventDefault();
      const sound = pad.dataset.sound;
      if (Engine.hasTrack(sound)) {
        Engine.removeTrack(sound);
        pad.classList.remove('active');
        setStatus(`removed from sequencer: ${sound}`);
      } else {
        const color = padColorMap[sound] || 'cyan';
        const label = padLabelMap[sound] || sound;
        Engine.addTrack(sound, color, label, boolArr(PAD_DEFAULTS[sound]));
        pad.classList.add('active');
        setStatus(`added to sequencer: ${sound} — double-click to remove`);
      }
      buildSequencer();
    });
  });
}

// ── Keyboard shortcuts ──
const keyMap = {
  'q': null, 'w': null, 'e': null, 'r': null,
  'a': null, 's': null, 'd': null, 'f': null
};

function updateKeyMap() {
  const activeGroup = document.querySelector('.pad-group.active-group');
  if (!activeGroup) return;
  const pads = activeGroup.querySelectorAll('.pad');
  const keys = ['q', 'w', 'e', 'r', 'a', 's', 'd', 'f'];
  keys.forEach((k, i) => {
    keyMap[k] = pads[i] || null;
  });
}

document.addEventListener('keydown', e => {
  if (e.repeat) return;
  const key = e.key.toLowerCase();

  if (key === ' ') {
    e.preventDefault();
    document.getElementById('btn-play').click();
    return;
  }

  const pad = keyMap[key];
  if (pad) {
    e.preventDefault();
    triggerPad(pad);
    pad.classList.add('triggered');
    setTimeout(() => pad.classList.remove('triggered'), 120);
  }
});

// ── Category tabs ──
function setupTabs() {
  document.querySelectorAll('.cat-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.cat-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      const cat = tab.dataset.cat;
      document.querySelectorAll('.pad-group').forEach(g => {
        g.classList.toggle('active-group', g.dataset.cat === cat);
      });
      updateKeyMap();
    });
  });
}

// ── Transport ──
function setupTransport() {
  const btn = document.getElementById('btn-play');
  btn.addEventListener('click', async () => {
    if (Engine.isRunning()) {
      Engine.stopSequencer();
      btn.textContent = '▶ PLAY';
      btn.classList.remove('playing');
      setStatus('stopped');
      document.querySelectorAll('.beat-dot').forEach(d => d.classList.remove('active'));
    } else {
      Engine.startSequencer();
      btn.textContent = '■ STOP';
      btn.classList.add('playing');
      if (!startTime) startTime = Date.now();
      setStatus('playing — double-click pads to add to sequencer');
    }
  });

  const bpmSlider = document.getElementById('bpm-slider');
  const bpmValue  = document.getElementById('bpm-value');
  Engine.setBPM(128);
  bpmSlider.addEventListener('input', () => {
    const bpm = parseInt(bpmSlider.value);
    bpmValue.textContent = bpm;
    Engine.setBPM(bpm);
    appendCodeLines._bpmLine = `setcps(${bpm}/120/2)`;
    codeLines.push(`setcps(${(bpm/120/2).toFixed(3)})`);
    if (codeLines.length > MAX_CODE_LINES) codeLines.splice(0, codeLines.length - MAX_CODE_LINES);
    renderCode();
  });
}

// ── Init ──
function init() {
  initCodeRain();
  seedCode();
  setupPads();
  setupTabs();
  setupTransport();
  updateKeyMap();
  animateVU();
  buildSequencer();
}

document.addEventListener('DOMContentLoaded', init);

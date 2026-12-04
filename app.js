'use strict';
// ═══════════════════════════════════════════════
//  SHADOWHAND — dark wave hand synthesizer
// ═══════════════════════════════════════════════

// ── A minor pentatonic + passing tones, 2 octaves
// Index 0 = top of screen (highest), last = bottom (lowest)
const SCALE = ['C4','A3','G3','E3','D3','C3','B2','A2','G2','E2','D2','C2','A1'];

// ── State ──
let handVisible = false;
let handX = 0.5, handY = 0.5;
let prevFolded = { index: false, middle: false, ring: false, pinky: false };
let curFolded  = { index: false, middle: false, ring: false, pinky: false };
let bassOn = false, leadOn = false, padOn = false, noiseOn = false;
let lastPadNote = null;
let currentNote = '—';
let currentFX   = '—';
let audioReady  = false;
let canvas, ctx;

// Synth refs
let _bass, _lead, _pad, _stab, _noise, _noiseFilter;
let _reverb, _delay, _dist;

// ════════════════════════════════
//  AUDIO ENGINE (Tone.js)
// ════════════════════════════════
async function initAudio() {
  await Tone.start();
  Tone.Destination.volume.value = 0;

  // Chain: synths → masterGain → dist → reverb → delay → out
  _delay = new Tone.FeedbackDelay({ delayTime: '8n', feedback: 0.35 });
  _delay.wet.value = 0.1;
  _delay.connect(Tone.Destination);

  _reverb = new Tone.Reverb({ decay: 3.5 });
  _reverb.connect(_delay);
  await _reverb.generate();
  _reverb.wet.value = 0.2;

  _dist = new Tone.Distortion(0.5);
  _dist.wet.value = 0;
  _dist.connect(_reverb);

  const masterGain = new Tone.Gain(0.8).connect(_dist);

  // ── BASS — Moog sawtooth ──
  _bass = new Tone.MonoSynth({
    oscillator: { type: 'sawtooth' },
    filter: { Q: 10, type: 'lowpass', rolloff: -24 },
    filterEnvelope: { attack: 0.02, decay: 0.2, sustain: 0.5, release: 0.5, baseFrequency: 80, octaves: 2.5 },
    envelope: { attack: 0.02, decay: 0.1, sustain: 0.9, release: 0.6 }
  }).connect(masterGain);
  _bass.portamento = 0.07;
  _bass.volume.value = -3;

  // ── LEAD — Juno square, octave up ──
  _lead = new Tone.MonoSynth({
    oscillator: { type: 'square' },
    filter: { Q: 6, type: 'lowpass', rolloff: -24 },
    filterEnvelope: { attack: 0.02, decay: 0.4, sustain: 0.65, release: 0.5, baseFrequency: 600, octaves: 3 },
    envelope: { attack: 0.03, decay: 0.1, sustain: 0.85, release: 0.5 }
  }).connect(masterGain);
  _lead.portamento = 0.04;
  _lead.volume.value = -10;

  // ── PAD — slow triangle chord ──
  const padVerb = new Tone.Reverb({ decay: 6 });
  padVerb.connect(masterGain);
  await padVerb.generate();
  padVerb.wet.value = 0.75;

  _pad = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: 'triangle' },
    envelope: { attack: 0.8, decay: 0.3, sustain: 0.95, release: 2.5 }
  }).connect(padVerb);
  _pad.volume.value = -13;

  // ── STAB — sharp sawtooth stab ──
  _stab = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: 'sawtooth' },
    envelope: { attack: 0.001, decay: 0.22, sustain: 0.05, release: 0.15 }
  }).connect(masterGain);
  _stab.volume.value = -6;

  // ── NOISE — industrial bandpass ──
  _noiseFilter = new Tone.Filter({ type: 'bandpass', Q: 4, frequency: 400 });
  _noiseFilter.connect(masterGain);

  _noise = new Tone.NoiseSynth({
    noise: { type: 'white' },
    envelope: { attack: 0.02, decay: 0.1, sustain: 1.0, release: 0.5 }
  }).connect(_noiseFilter);
  _noise.volume.value = -18;

  audioReady = true;
}

function yToNote(y) {
  const idx = Math.round(y * (SCALE.length - 1));
  return SCALE[Math.max(0, Math.min(SCALE.length - 1, idx))];
}

function noteUp(note, semitones) {
  return Tone.Frequency(note).transpose(semitones).toNote();
}

function updateAudio() {
  if (!audioReady || !handVisible) return;

  const note = yToNote(handY);
  currentNote = note;
  const freq  = Tone.Frequency(note).toFrequency();

  // ── X → effects ──
  const x = handX; // 0=left,1=right (after mirror)
  const distAmt = x < 0.22 ? (1 - x / 0.22) * 0.85 : 0;
  const revAmt  = x > 0.47 ? Math.min((x - 0.47) / 0.3, 1) * 0.65 : 0;
  const echoAmt = x > 0.72 ? Math.min((x - 0.72) / 0.28, 1) * 0.55 : 0;

  _dist.wet.rampTo(distAmt, 0.12);
  _reverb.wet.rampTo(0.1 + revAmt, 0.12);
  _delay.wet.rampTo(echoAmt, 0.12);

  if      (x < 0.22) currentFX = 'DIST';
  else if (x < 0.47) currentFX = 'DRY';
  else if (x < 0.72) currentFX = 'VERB';
  else                currentFX = 'ECHO';

  // ── BASS (always on when hand visible) ──
  if (!bassOn) {
    _bass.triggerAttack(note);
    bassOn = true;
  } else {
    _bass.frequency.rampTo(freq, 0.06);
  }

  // ── LEAD (index) — octave up ──
  if (curFolded.index) {
    const leadNote = noteUp(note, 12);
    if (!leadOn) {
      _lead.triggerAttack(leadNote);
      leadOn = true;
    } else {
      _lead.frequency.rampTo(Tone.Frequency(leadNote).toFrequency(), 0.04);
    }
  } else if (leadOn) {
    _lead.triggerRelease();
    leadOn = false;
  }

  // ── PAD (middle) — minor chord ──
  if (curFolded.middle) {
    if (!padOn || note !== lastPadNote) {
      if (padOn) _pad.releaseAll();
      const chord = [note, noteUp(note, 3), noteUp(note, 7)];
      _pad.triggerAttack(chord);
      padOn = true;
      lastPadNote = note;
    }
  } else if (padOn) {
    _pad.releaseAll();
    padOn = false;
    lastPadNote = null;
  }

  // ── STAB (ring) — edge triggered on each fold ──
  if (curFolded.ring && !prevFolded.ring) {
    const stabNotes = [note, noteUp(note, 7)];
    _stab.triggerAttackRelease(stabNotes, '8n');
  }

  // ── NOISE (pinky) — continuous, filter tracks Y ──
  if (curFolded.pinky) {
    _noiseFilter.frequency.rampTo(freq * 3, 0.05);
    if (!noiseOn) {
      _noise.triggerAttack();
      noiseOn = true;
    }
  } else if (noiseOn) {
    _noise.triggerRelease();
    noiseOn = false;
  }
}

function stopAll() {
  if (!audioReady) return;
  if (bassOn)  { _bass.triggerRelease();  bassOn  = false; }
  if (leadOn)  { _lead.triggerRelease();  leadOn  = false; }
  if (padOn)   { _pad.releaseAll();       padOn   = false; lastPadNote = null; }
  if (noiseOn) { _noise.triggerRelease(); noiseOn = false; }
}

// ════════════════════════════════
//  FINGER DETECTION
// ════════════════════════════════
// Landmarks: index tip=8, pip=6; middle tip=12, pip=10; ring tip=16, pip=14; pinky tip=20, pip=18
// A finger is curled if its tip is *below* (greater y) than its PIP joint
// (works for hand held upright, fingers pointing up)
function isCurled(lm, tip, pip) {
  return lm[tip].y > lm[pip].y;
}

function processHand(lm) {
  // Palm center: average of wrist(0) and middle-MCP(9)
  handX = Math.max(0, Math.min(1, (lm[0].x + lm[9].x) / 2));
  handY = Math.max(0, Math.min(1, (lm[0].y + lm[9].y) / 2));

  prevFolded = { ...curFolded };
  curFolded.index  = isCurled(lm, 8,  6);
  curFolded.middle = isCurled(lm, 12, 10);
  curFolded.ring   = isCurled(lm, 16, 14);
  curFolded.pinky  = isCurled(lm, 20, 18);

  updateAudio();
  updateVoiceUI();
}

// ════════════════════════════════
//  CANVAS RENDERING
// ════════════════════════════════
const CONNECTIONS = [
  [0,1],[1,2],[2,3],[3,4],
  [0,5],[5,6],[6,7],[7,8],
  [0,9],[9,10],[10,11],[11,12],
  [0,13],[13,14],[14,15],[15,16],
  [0,17],[17,18],[18,19],[19,20],
  [5,9],[9,13],[13,17]
];
const TIPS = [4, 8, 12, 16, 20];

// Voice colors for canvas (must match CSS)
const VOICE_COLORS = { bass:'#ff2244', lead:'#ff00cc', pad:'#00eeff', stab:'#ffe000', noise:'#00ff88' };

function drawGrid(W, H) {
  // Dark background
  ctx.fillStyle = '#040407';
  ctx.fillRect(0, 0, W, H);

  // Horizontal note lines
  for (let i = 0; i < SCALE.length; i++) {
    const y = (i / (SCALE.length - 1)) * H;
    const octave = SCALE[i].endsWith('1') || SCALE[i].endsWith('4');
    ctx.strokeStyle = octave ? 'rgba(80,0,120,0.5)' : 'rgba(30,0,50,0.5)';
    ctx.lineWidth   = octave ? 1 : 0.5;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();

    // Note label
    if (octave) {
      ctx.fillStyle = 'rgba(100,0,160,0.7)';
      ctx.font = '10px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(SCALE[i], 8, y - 4);
    }
  }

  // Vertical FX zone dividers
  const zones = [0.22, 0.47, 0.72];
  const zoneLabels = ['DIST', 'DRY', 'VERB', 'ECHO'];
  ctx.setLineDash([3, 10]);
  zones.forEach(xn => {
    ctx.strokeStyle = 'rgba(0,100,120,0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(xn * W, 0); ctx.lineTo(xn * W, H); ctx.stroke();
  });
  ctx.setLineDash([]);

  if (!handVisible) {
    // Idle: show "awaiting hand" text
    ctx.fillStyle = 'rgba(60,0,80,0.6)';
    ctx.font = '11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('— SHOW YOUR HAND —', W / 2, H / 2);
  }
}

function drawHand(lm, W, H) {
  const px = p => ({ x: p.x * W, y: p.y * H });

  // Active note row highlight
  const ny = handY * H;
  ctx.fillStyle = 'rgba(255,0,204,0.07)';
  ctx.fillRect(0, ny - 24, W, 48);

  // Crosshair at palm center
  const cx = handX * W, cy = handY * H;
  ctx.strokeStyle = 'rgba(255,0,204,0.3)';
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 6]);
  ctx.beginPath(); ctx.moveTo(cx, 0); ctx.lineTo(cx, H); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(W, cy); ctx.stroke();
  ctx.setLineDash([]);

  // Connections
  CONNECTIONS.forEach(([a, b]) => {
    const pa = px(lm[a]), pb = px(lm[b]);
    ctx.strokeStyle = 'rgba(0,220,255,0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
  });

  // Landmarks
  lm.forEach((p, i) => {
    const pp = px(p);
    const isTip = TIPS.includes(i);
    const r = isTip ? 5 : 3;

    ctx.beginPath();
    ctx.arc(pp.x, pp.y, r, 0, Math.PI * 2);
    ctx.fillStyle = isTip ? '#ff00cc' : '#00ddff';
    if (isTip) {
      ctx.shadowColor = '#ff00cc'; ctx.shadowBlur = 14;
    }
    ctx.fill();
    ctx.shadowBlur = 0;
  });

  // Palm cursor ring
  ctx.beginPath();
  ctx.arc(cx, cy, 14, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,0,204,0.7)';
  ctx.lineWidth = 2;
  ctx.shadowColor = '#ff00cc'; ctx.shadowBlur = 20;
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Note label at hand
  ctx.fillStyle = '#ffe000';
  ctx.font = 'bold 13px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(currentNote, cx + 20, cy + 5);
}

function render(lm) {
  if (!canvas) return;
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  drawGrid(W, H);
  if (lm) drawHand(lm, W, H);
  updateHUD();
}

// ════════════════════════════════
//  UI UPDATES
// ════════════════════════════════
function updateHUD() {
  const noteEl = document.getElementById('hud-note');
  const fxEl   = document.getElementById('hud-fx');
  if (noteEl) noteEl.textContent = currentNote;
  if (fxEl)   fxEl.textContent = currentFX;
}

function updateVoiceUI() {
  const states = {
    'v-bass':  handVisible,
    'v-lead':  curFolded.index,
    'v-pad':   curFolded.middle,
    'v-stab':  curFolded.ring,
    'v-noise': curFolded.pinky,
  };
  for (const [id, on] of Object.entries(states)) {
    document.getElementById(id)?.classList.toggle('active', on);
  }

  // Flash STAB on edge
  if (curFolded.ring && !prevFolded.ring) {
    const el = document.getElementById('v-stab');
    el?.classList.add('flash');
    setTimeout(() => el?.classList.remove('flash'), 200);
  }
}

function setLoadStatus(msg) {
  const el = document.getElementById('load-status');
  if (el) el.textContent = msg;
}

// ════════════════════════════════
//  MEDIAPIPE HANDS + CAMERA
// ════════════════════════════════
async function initCamera() {
  const video = document.getElementById('video');

  const hands = new Hands({
    locateFile: file => `https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4/${file}`
  });

  hands.setOptions({
    maxNumHands: 1,
    modelComplexity: 1,
    minDetectionConfidence: 0.7,
    minTrackingConfidence: 0.5,
    selfieMode: true      // mirrors X for natural feel
  });

  hands.onResults(results => {
    if (!results.multiHandLandmarks?.length) {
      if (handVisible) {
        handVisible = false;
        stopAll();
        currentNote = '—';
        currentFX   = '—';
        updateVoiceUI();
        render(null);
      } else {
        render(null);
      }
      return;
    }
    handVisible = true;
    const lm = results.multiHandLandmarks[0];
    processHand(lm);
    render(lm);
  });

  const camera = new Camera(video, {
    onFrame: async () => { await hands.send({ image: video }); },
    width: 640, height: 480,
    facingMode: 'user'
  });

  setLoadStatus('DÉMARRAGE CAMÉRA...');
  await camera.start();
  setLoadStatus('SYSTÈME ACTIF — MONTREZ VOTRE MAIN');
}

// ════════════════════════════════
//  INIT
// ════════════════════════════════
async function init() {
  canvas = document.getElementById('canvas');
  ctx    = canvas.getContext('2d');

  function resize() {
    canvas.width  = window.innerWidth;
    canvas.height = window.innerHeight;
    render(null);
  }
  resize();
  window.addEventListener('resize', resize);

  document.getElementById('start-btn').addEventListener('click', async () => {
    document.getElementById('loading').style.display = 'none';
    document.getElementById('app').classList.remove('hidden');

    canvas.width  = window.innerWidth;
    canvas.height = window.innerHeight;
    render(null);

    setLoadStatus('CHARGEMENT AUDIO...');
    await initAudio();

    setLoadStatus('CHARGEMENT DÉTECTION...');
    await initCamera();
  });
}

document.addEventListener('DOMContentLoaded', init);

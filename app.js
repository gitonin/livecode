'use strict';
// FLEURISTE — dessinez des fleurs avec vos mains

// ── Config ──────────────────────────────────────────────────────────
const PINCH_START     = 0.045;  // normalized dist: begin pinch
const PINCH_RELEASE   = 0.072;  // normalized dist: end pinch (hysteresis)
const GROW_RATE       = 28;     // px per second
const MIN_SIZE        = 15;
const MAX_SIZE        = 90;
const BLOOM_DURATION  = 0.85;   // seconds
const BLOOM_SCALE     = 1.6;    // multiplier applied on release
const DRIFT_DURATION  = 16;     // seconds to fully fade out
const HUE_STEP        = 137.5;  // golden angle, ensures varied colors

// ── Globals ──────────────────────────────────────────────────────────
let canvas, ctx, video;
let W = 0, H = 0;
let lastTime = 0;
let hue = 40;

const handState = [0, 1].map(() => ({
  present:  false,
  pinching: false,
  flower:   null,
}));

const releasedFlowers = [];
const particles       = [];
let   landmarks       = [];  // latest from MediaPipe, used by render loop

// ════════════════════════════════════════════════════════════════════
//  Coordinate conversion  (normalized → canvas, with object-fit cover)
// ════════════════════════════════════════════════════════════════════
function toCanvas(nx, ny) {
  const vW = video.videoWidth  || 640;
  const vH = video.videoHeight || 480;
  const vAR = vW / vH;
  const cAR = W  / H;
  let sx, sy, ox = 0, oy = 0;
  if (cAR > vAR) { sx = W;  sy = W / vAR; oy = (H - sy) / 2; }
  else            { sy = H;  sx = H * vAR; ox = (W - sx) / 2; }
  return { x: nx * sx + ox, y: ny * sy + oy };
}

// ════════════════════════════════════════════════════════════════════
//  Particle helpers
// ════════════════════════════════════════════════════════════════════
function burst(x, y, h, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 1.2 + Math.random() * 3;
    particles.push({
      x, y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s - 1,
      sz: 1.5 + Math.random() * 3,
      hue: h + (Math.random() - 0.5) * 50,
      alpha: 1,
      decay: 0.015 + Math.random() * 0.025,
    });
  }
}

// ════════════════════════════════════════════════════════════════════
//  Flower class
// ════════════════════════════════════════════════════════════════════
class Flower {
  constructor(x, y, h) {
    this.x       = x;
    this.y       = y;
    this.hue     = h;
    this.petals  = 5 + Math.floor(Math.random() * 4);
    this.rot     = Math.random() * Math.PI * 2;
    this.rotSpd  = (Math.random() - 0.5) * 0.0018;
    this.size    = MIN_SIZE;
    this.state   = 'growing';  // 'growing' | 'blooming' | 'drifting'
    this.alpha   = 1;
    this.bloomT  = 0;
    this.bloomSz = MIN_SIZE;
    this.vx = 0;
    this.vy = 0;
  }

  get openness() {
    return Math.min(1, this.size / (MAX_SIZE * 0.85));
  }

  release() {
    this.state  = 'blooming';
    this.bloomT = 0;
    this.bloomSz = this.size;
    this.vy = -0.4 - Math.random() * 0.5;
    this.vx = (Math.random() - 0.5) * 0.6;
    burst(this.x, this.y, this.hue, 28);
  }

  update(dt) {
    this.rot += this.rotSpd;

    if (this.state === 'blooming') {
      this.bloomT = Math.min(1, this.bloomT + dt / BLOOM_DURATION);
      const t = 1 - Math.pow(2, -10 * this.bloomT); // ease-out expo
      this.size = this.bloomSz * (1 + (BLOOM_SCALE - 1) * t);
      this.x   += this.vx;
      this.y   += this.vy;
      if (this.bloomT >= 1) {
        this.state = 'drifting';
        burst(this.x, this.y, this.hue, 14);
      }
    }

    if (this.state === 'drifting') {
      this.vy  = Math.max(this.vy - 0.022, -1.3);
      this.vx *= 0.985;
      this.x  += this.vx;
      this.y  += this.vy;
      this.alpha = Math.max(0, this.alpha - dt / DRIFT_DURATION);
    }
  }

  draw() {
    if (this.alpha <= 0.01) return;
    const { x, y, size: s, hue: h, openness: o, rot, alpha, petals } = this;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.globalAlpha = alpha;

    const oLen = s * (0.4 + 0.52 * o);
    const oW   = s * (0.03 + 0.37 * o);

    // ── Outer petals ──
    ctx.shadowColor = `hsl(${h}, 80%, 68%)`;
    ctx.shadowBlur  = s * 0.55;

    for (let i = 0; i < petals; i++) {
      ctx.save();
      ctx.rotate((i / petals) * Math.PI * 2);

      const g = ctx.createLinearGradient(0, 0, 0, oLen);
      g.addColorStop(0,    `hsla(${h},     88%, 83%, 0.95)`);
      g.addColorStop(0.55, `hsla(${h+12},  84%, 68%, 0.9)`);
      g.addColorStop(1,    `hsla(${h+24},  78%, 52%, 0.85)`);

      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo( oW * 0.9, oLen * 0.25,  oW,       oLen * 0.65, 0, oLen);
      ctx.bezierCurveTo(-oW,       oLen * 0.65, -oW * 0.9, oLen * 0.25, 0, 0);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.restore();
    }

    // ── Inner petals ──
    if (o > 0.35) {
      const iLen = s * 0.5 * o;
      const iW   = s * 0.17 * o;
      const iOff = Math.PI / petals;

      ctx.shadowColor = `hsl(${h + 55}, 90%, 80%)`;
      ctx.shadowBlur  = s * 0.25;

      for (let i = 0; i < petals; i++) {
        ctx.save();
        ctx.rotate((i / petals) * Math.PI * 2 + iOff);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo( iW * 0.9, iLen * 0.3,  iW,       iLen * 0.7, 0, iLen);
        ctx.bezierCurveTo(-iW,       iLen * 0.7, -iW * 0.9, iLen * 0.3, 0, 0);
        ctx.fillStyle = `hsla(${h + 50}, 92%, 78%, ${0.72 * o})`;
        ctx.fill();
        ctx.restore();
      }
    }

    // ── Center ──
    const cr = Math.max(3, s * 0.19 * o + 2);
    ctx.shadowColor = `hsl(${h + 45}, 100%, 90%)`;
    ctx.shadowBlur  = cr * 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, cr, 0, Math.PI * 2);
    ctx.fillStyle = `hsl(${h + 45}, 95%, 72%)`;
    ctx.fill();

    // ── Stamens ──
    if (o > 0.55) {
      ctx.shadowBlur  = 4;
      ctx.shadowColor = `hsl(${h + 65}, 100%, 90%)`;
      const stR = s * 0.09;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * stR, Math.sin(a) * stR, 2.5, 0, Math.PI * 2);
        ctx.fillStyle = `hsl(${h + 65}, 100%, 86%)`;
        ctx.fill();
      }
    }

    ctx.restore();
  }
}

// ════════════════════════════════════════════════════════════════════
//  Pinch detection
// ════════════════════════════════════════════════════════════════════
function pinchDist(lm) {
  const dx = lm[4].x - lm[8].x;
  const dy = lm[4].y - lm[8].y;
  return Math.sqrt(dx * dx + dy * dy);
}

function pinchCenter(lm) {
  return toCanvas((lm[4].x + lm[8].x) / 2, (lm[4].y + lm[8].y) / 2);
}

// ════════════════════════════════════════════════════════════════════
//  MediaPipe hand results
// ════════════════════════════════════════════════════════════════════
function onResults(results) {
  const detected = results.multiHandLandmarks || [];
  landmarks = detected;

  const seen = new Set();

  detected.forEach((lm, i) => {
    if (i >= 2) return;
    seen.add(i);

    const hs   = handState[i];
    const dist = pinchDist(lm);
    const pt   = pinchCenter(lm);
    const wasP = hs.pinching;
    const nowP = wasP ? dist < PINCH_RELEASE : dist < PINCH_START;

    hs.present = true;

    if (nowP && !wasP) {
      hue = (hue + HUE_STEP) % 360;
      hs.flower = new Flower(pt.x, pt.y, hue);

    } else if (!nowP && wasP && hs.flower) {
      hs.flower.release();
      releasedFlowers.push(hs.flower);
      hs.flower = null;

    } else if (nowP && hs.flower) {
      hs.flower.x    += (pt.x - hs.flower.x) * 0.35;
      hs.flower.y    += (pt.y - hs.flower.y) * 0.35;
      hs.flower.size  = Math.min(hs.flower.size + GROW_RATE / 30, MAX_SIZE);
    }

    hs.pinching = nowP;
  });

  // Hands that left frame: cancel in-progress flower
  for (let i = 0; i < 2; i++) {
    if (!seen.has(i) && handState[i].present) {
      handState[i].present  = false;
      handState[i].pinching = false;
      handState[i].flower   = null;
    }
  }
}

// ════════════════════════════════════════════════════════════════════
//  Pinch indicator (dots + dashed line between thumb & index)
// ════════════════════════════════════════════════════════════════════
function drawIndicators() {
  landmarks.forEach((lm, i) => {
    if (i >= 2) return;
    const dist  = pinchDist(lm);
    const thumb = toCanvas(lm[4].x, lm[4].y);
    const index = toCanvas(lm[8].x, lm[8].y);
    const p     = Math.max(0, 1 - dist / PINCH_START);
    const h     = hue;

    ctx.save();
    ctx.globalAlpha = 0.7;

    ctx.setLineDash([3, 6]);
    ctx.strokeStyle = `hsla(${h}, 80%, 76%, ${0.18 + p * 0.55})`;
    ctx.lineWidth   = 1.5;
    ctx.beginPath();
    ctx.moveTo(thumb.x, thumb.y);
    ctx.lineTo(index.x, index.y);
    ctx.stroke();
    ctx.setLineDash([]);

    [thumb, index].forEach(pt => {
      const r = 5 + p * 4;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fillStyle   = p > 0.45 ? `hsla(${h}, 90%, 76%, 0.9)` : 'rgba(255,255,255,0.35)';
      ctx.shadowColor = `hsl(${h}, 90%, 70%)`;
      ctx.shadowBlur  = 10 * p;
      ctx.fill();
      ctx.shadowBlur  = 0;
    });

    ctx.restore();
  });
}

// ════════════════════════════════════════════════════════════════════
//  Render loop (rAF)
// ════════════════════════════════════════════════════════════════════
function frame(ts) {
  requestAnimationFrame(frame);

  const dt = Math.min((ts - lastTime) / 1000, 0.05);
  lastTime = ts;

  ctx.clearRect(0, 0, W, H);

  // Released flowers (blooming / drifting)
  for (let i = releasedFlowers.length - 1; i >= 0; i--) {
    const f = releasedFlowers[i];
    f.update(dt);
    f.draw();
    if (f.alpha <= 0) releasedFlowers.splice(i, 1);
  }

  // Growing flowers (attached to hands)
  for (const hs of handState) {
    if (hs.flower) {
      hs.flower.update(dt);
      hs.flower.draw();
    }
  }

  // Particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x    += p.vx;
    p.y    += p.vy;
    p.vy   += 0.09;
    p.vx   *= 0.97;
    p.alpha -= p.decay;
    if (p.alpha <= 0) { particles.splice(i, 1); continue; }
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.sz, 0, Math.PI * 2);
    ctx.fillStyle   = `hsla(${p.hue}, 90%, 78%, ${p.alpha})`;
    ctx.shadowColor = `hsl(${p.hue}, 80%, 70%)`;
    ctx.shadowBlur  = 7;
    ctx.fill();
    ctx.shadowBlur  = 0;
  }

  drawIndicators();
}

// ════════════════════════════════════════════════════════════════════
//  MediaPipe + Camera init
// ════════════════════════════════════════════════════════════════════
let modelReady = false;

async function startCamera() {
  const mp = new Hands({
    locateFile: f => `https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4/${f}`
  });

  mp.setOptions({
    maxNumHands: 2,
    modelComplexity: 1,
    minDetectionConfidence: 0.75,
    minTrackingConfidence: 0.60,
    selfieMode: true,
  });

  mp.onResults(results => {
    if (!modelReady) {
      modelReady = true;
      const hint = document.getElementById('hint');
      if (hint) {
        setTimeout(() => {
          hint.style.opacity = '0';
          setTimeout(() => hint.remove(), 1000);
        }, 4000);
      }
    }
    onResults(results);
  });

  const cam = new Camera(video, {
    onFrame: async () => { await mp.send({ image: video }); },
    width: 640, height: 480,
    facingMode: 'user',
  });

  await cam.start();
}

// ════════════════════════════════════════════════════════════════════
//  Bootstrap
// ════════════════════════════════════════════════════════════════════
function resize() {
  W = canvas.width  = window.innerWidth;
  H = canvas.height = window.innerHeight;
}

async function init() {
  canvas = document.getElementById('canvas');
  ctx    = canvas.getContext('2d');
  video  = document.getElementById('video');

  resize();
  window.addEventListener('resize', resize);

  document.getElementById('start-btn').addEventListener('click', async () => {
    document.getElementById('app').classList.remove('hidden');
    resize();

    const loading = document.getElementById('loading');
    loading.style.opacity = '0';
    loading.style.pointerEvents = 'none';

    await startCamera();

    lastTime = performance.now();
    requestAnimationFrame(frame);

    setTimeout(() => loading.remove(), 700);
  });
}

document.addEventListener('DOMContentLoaded', init);

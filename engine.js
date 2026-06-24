'use strict';
// Audio engine — Tone.js synthesis for all pads

const Engine = (() => {
  let started = false;

  // ── Shared effects chain ──
  const masterVol = new Tone.Volume(-6).toDestination();
  const masterReverb = new Tone.Reverb({ decay: 1.5, wet: 0.12 }).connect(masterVol);
  const masterDelay  = new Tone.FeedbackDelay("8n", 0.2).connect(masterReverb);
  masterDelay.wet.value = 0;

  async function ensureStarted() {
    if (!started) {
      await Tone.start();
      started = true;
    }
  }

  // ── Instrument factories ──

  function makeKick() {
    const env = new Tone.AmplitudeEnvelope({ attack: 0.001, decay: 0.4, sustain: 0, release: 0.1 }).connect(masterVol);
    const osc = new Tone.Oscillator({ frequency: 55, type: 'sine' }).connect(env);
    const pitchEnv = new Tone.FrequencyEnvelope({ attack: 0.001, decay: 0.08, sustain: 0, release: 0.1, baseFrequency: 55, octaves: 3 });
    pitchEnv.connect(osc.frequency);
    return {
      trigger() {
        osc.start();
        env.triggerAttackRelease(0.3);
        pitchEnv.triggerAttackRelease(0.08);
        setTimeout(() => osc.stop(), 600);
      }
    };
  }

  function makeClap() {
    return {
      trigger() {
        const noise = new Tone.NoiseSynth({
          noise: { type: 'white' },
          envelope: { attack: 0.001, decay: 0.12, sustain: 0, release: 0.05 }
        }).connect(masterVol);
        const filter = new Tone.Filter(2000, 'highpass').connect(masterVol);
        noise.connect(filter);
        noise.triggerAttackRelease('32n');
        setTimeout(() => { noise.dispose(); filter.dispose(); }, 500);
      }
    };
  }

  function makeHihatClosed() {
    return {
      trigger() {
        const metal = new Tone.MetalSynth({
          frequency: 400, envelope: { attack: 0.001, decay: 0.06, release: 0.01 },
          harmonicity: 5.1, modulationIndex: 32, resonance: 4000, octaves: 1.5
        }).connect(masterVol);
        metal.triggerAttackRelease('32n');
        setTimeout(() => metal.dispose(), 300);
      }
    };
  }

  function makeHihatOpen() {
    return {
      trigger() {
        const metal = new Tone.MetalSynth({
          frequency: 400, envelope: { attack: 0.001, decay: 0.35, release: 0.1 },
          harmonicity: 5.1, modulationIndex: 32, resonance: 4000, octaves: 1.5
        }).connect(masterVol);
        metal.triggerAttackRelease('8n');
        setTimeout(() => metal.dispose(), 800);
      }
    };
  }

  function makeSnare() {
    return {
      trigger() {
        const noise = new Tone.NoiseSynth({
          noise: { type: 'white' },
          envelope: { attack: 0.001, decay: 0.15, sustain: 0.01, release: 0.1 }
        }).connect(masterVol);
        const body = new Tone.Synth({
          oscillator: { type: 'triangle' },
          envelope: { attack: 0.001, decay: 0.1, sustain: 0, release: 0.1 },
          frequency: 180
        }).connect(masterVol);
        noise.triggerAttackRelease('8n');
        body.triggerAttackRelease(180, '16n');
        setTimeout(() => { noise.dispose(); body.dispose(); }, 600);
      }
    };
  }

  function makePerc() {
    return {
      trigger() {
        const synth = new Tone.MembraneSynth({
          pitchDecay: 0.04, octaves: 4,
          envelope: { attack: 0.001, decay: 0.12, sustain: 0, release: 0.1 }
        }).connect(masterVol);
        synth.triggerAttackRelease('G2', '16n');
        setTimeout(() => synth.dispose(), 500);
      }
    };
  }

  function makeRide() {
    return {
      trigger() {
        const metal = new Tone.MetalSynth({
          frequency: 250, envelope: { attack: 0.001, decay: 0.6, release: 0.2 },
          harmonicity: 8.5, modulationIndex: 40, resonance: 3000, octaves: 1.5
        }).connect(masterVol);
        metal.triggerAttackRelease('4n');
        setTimeout(() => metal.dispose(), 1200);
      }
    };
  }

  function makeTom() {
    return {
      trigger() {
        const synth = new Tone.MembraneSynth({
          pitchDecay: 0.06, octaves: 5,
          envelope: { attack: 0.001, decay: 0.22, sustain: 0, release: 0.1 }
        }).connect(masterVol);
        synth.triggerAttackRelease('A2', '8n');
        setTimeout(() => synth.dispose(), 700);
      }
    };
  }

  // ── Bass instruments ──

  function makeBassRoot() {
    const synth = new Tone.MonoSynth({
      oscillator: { type: 'sawtooth' },
      filter: { Q: 6, type: 'lowpass', rolloff: -24 },
      envelope: { attack: 0.01, decay: 0.2, sustain: 0.6, release: 0.2 },
      filterEnvelope: { attack: 0.01, decay: 0.1, sustain: 0.5, release: 0.2, baseFrequency: 80, octaves: 2 }
    }).connect(masterVol);
    return { trigger() { synth.triggerAttackRelease('A1', '8n'); } };
  }

  function makeBass5th() {
    const synth = new Tone.MonoSynth({
      oscillator: { type: 'sawtooth' },
      filter: { Q: 4, type: 'lowpass', rolloff: -24 },
      envelope: { attack: 0.01, decay: 0.2, sustain: 0.5, release: 0.2 },
      filterEnvelope: { attack: 0.01, decay: 0.15, sustain: 0.4, release: 0.2, baseFrequency: 100, octaves: 2 }
    }).connect(masterVol);
    return { trigger() { synth.triggerAttackRelease('E2', '8n'); } };
  }

  function makeBassOct() {
    const synth = new Tone.MonoSynth({
      oscillator: { type: 'sawtooth' },
      filter: { Q: 4, type: 'lowpass', rolloff: -24 },
      envelope: { attack: 0.005, decay: 0.15, sustain: 0.4, release: 0.15 },
      filterEnvelope: { attack: 0.005, decay: 0.1, sustain: 0.3, release: 0.15, baseFrequency: 150, octaves: 2.5 }
    }).connect(masterVol);
    return { trigger() { synth.triggerAttackRelease('A2', '8n'); } };
  }

  function makeBassAcid() {
    const synth = new Tone.MonoSynth({
      oscillator: { type: 'sawtooth' },
      filter: { Q: 18, type: 'lowpass', rolloff: -24 },
      envelope: { attack: 0.001, decay: 0.08, sustain: 0.3, release: 0.1 },
      filterEnvelope: { attack: 0.001, decay: 0.3, sustain: 0.1, release: 0.1, baseFrequency: 80, octaves: 4 }
    }).connect(masterVol);
    const notes = ['A1', 'A1', 'C2', 'D2', 'E2', 'A1', 'C2', 'G1'];
    let i = 0;
    return { trigger() { synth.triggerAttackRelease(notes[i++ % notes.length], '16n'); } };
  }

  function makeSub() {
    const synth = new Tone.Synth({
      oscillator: { type: 'sine' },
      envelope: { attack: 0.02, decay: 0.5, sustain: 0.8, release: 0.5 }
    }).connect(masterVol);
    return { trigger() { synth.triggerAttackRelease('A0', '4n'); } };
  }

  function makeBassWalk() {
    const synth = new Tone.MonoSynth({
      oscillator: { type: 'sawtooth' },
      filter: { Q: 3, type: 'lowpass', rolloff: -24 },
      envelope: { attack: 0.01, decay: 0.25, sustain: 0.5, release: 0.2 },
      filterEnvelope: { attack: 0.01, decay: 0.2, sustain: 0.3, release: 0.2, baseFrequency: 80, octaves: 2 }
    }).connect(masterVol);
    const walk = ['A1', 'C2', 'E2', 'G1', 'A1', 'D2', 'F2', 'E2'];
    let i = 0;
    return { trigger() { synth.triggerAttackRelease(walk[i++ % walk.length], '8n'); } };
  }

  function makeBassPluck() {
    return {
      trigger() {
        const synth = new Tone.PluckSynth({ attackNoise: 2, dampening: 3200, resonance: 0.92 }).connect(masterVol);
        synth.triggerAttack('A2');
        setTimeout(() => synth.dispose(), 2000);
      }
    };
  }

  function makeBassDrone() {
    const synth = new Tone.Synth({
      oscillator: { type: 'sawtooth' },
      envelope: { attack: 0.5, decay: 0.1, sustain: 1, release: 1 }
    }).connect(masterVol);
    let on = false;
    return {
      trigger() {
        if (!on) { synth.triggerAttack('A1'); on = true; }
        else { synth.triggerRelease(); on = false; }
      }
    };
  }

  // ── Synth instruments ──

  function makeLead() {
    const synth = new Tone.Synth({
      oscillator: { type: 'sawtooth' },
      envelope: { attack: 0.02, decay: 0.1, sustain: 0.6, release: 0.3 }
    }).connect(masterReverb);
    const filter = new Tone.Filter(2000, 'lowpass').connect(masterReverb);
    synth.connect(filter);
    const melody = ['A4', 'C5', 'D5', 'E5', 'G4', 'A4', 'C5', 'E4'];
    let i = 0;
    return { trigger() { synth.triggerAttackRelease(melody[i++ % melody.length], '8n'); } };
  }

  function makeSupersaw() {
    const synths = Array.from({ length: 5 }, (_, k) => {
      const s = new Tone.Synth({
        oscillator: { type: 'sawtooth' },
        envelope: { attack: 0.05, decay: 0.1, sustain: 0.8, release: 0.5 }
      }).connect(masterReverb);
      s.detune.value = (k - 2) * 14;
      return s;
    });
    return {
      trigger() {
        synths.forEach(s => s.triggerAttackRelease('A4', '4n'));
      }
    };
  }

  function makePadAtmo() {
    const synth = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'sine' },
      envelope: { attack: 0.8, decay: 0.5, sustain: 0.9, release: 2 }
    }).connect(masterReverb);
    return {
      trigger() {
        synth.triggerAttackRelease(['A3', 'C4', 'E4', 'G4'], '2n');
      }
    };
  }

  function makeArp() {
    const synth = new Tone.Synth({
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.01, decay: 0.08, sustain: 0.3, release: 0.2 }
    }).connect(masterReverb);
    const arpNotes = ['A4', 'C5', 'E5', 'G5', 'A5', 'G5', 'E5', 'C5'];
    let i = 0;
    return { trigger() { synth.triggerAttackRelease(arpNotes[i++ % arpNotes.length], '16n'); } };
  }

  function makeStab() {
    const synth = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'sawtooth' },
      envelope: { attack: 0.001, decay: 0.12, sustain: 0, release: 0.1 }
    }).connect(masterVol);
    return {
      trigger() {
        synth.triggerAttackRelease(['A3', 'C4', 'E4'], '16n');
      }
    };
  }

  function makeFmBell() {
    const synth = new Tone.FMSynth({
      harmonicity: 8, modulationIndex: 6,
      envelope: { attack: 0.001, decay: 0.6, sustain: 0.1, release: 1 },
      modulationEnvelope: { attack: 0.001, decay: 0.3, sustain: 0.1, release: 0.5 }
    }).connect(masterReverb);
    const bells = ['A5', 'E5', 'C5', 'G5'];
    let i = 0;
    return { trigger() { synth.triggerAttackRelease(bells[i++ % bells.length], '8n'); } };
  }

  function makeNoiseSweep() {
    return {
      trigger() {
        const noise = new Tone.NoiseSynth({
          noise: { type: 'pink' },
          envelope: { attack: 1.5, decay: 0.5, sustain: 0, release: 0.3 }
        }).connect(masterReverb);
        const filter = new Tone.AutoFilter({ frequency: '4n', baseFrequency: 100, octaves: 4 }).connect(masterReverb);
        noise.connect(filter);
        filter.start();
        noise.triggerAttackRelease('2n');
        setTimeout(() => { noise.dispose(); filter.dispose(); }, 3000);
      }
    };
  }

  function makeChord() {
    const synth = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'sawtooth' },
      envelope: { attack: 0.05, decay: 0.3, sustain: 0.5, release: 0.8 }
    }).connect(masterReverb);
    return {
      trigger() {
        synth.triggerAttackRelease(['A3', 'C4', 'E4', 'G4'], '4n');
      }
    };
  }

  // ── FX ──

  function makeRiser() {
    return {
      trigger() {
        const noise = new Tone.NoiseSynth({
          noise: { type: 'white' },
          envelope: { attack: 2, decay: 0.2, sustain: 0.8, release: 0.5 }
        }).connect(masterReverb);
        const filter = new Tone.Filter({ type: 'highpass', frequency: 200 }).connect(masterReverb);
        noise.connect(filter);
        const now = Tone.now();
        filter.frequency.setValueAtTime(200, now);
        filter.frequency.exponentialRampToValueAtTime(6000, now + 3);
        noise.triggerAttackRelease('4n');
        setTimeout(() => { noise.dispose(); filter.dispose(); }, 4000);
      }
    };
  }

  function makeDrop() {
    return {
      trigger() {
        const synth = new Tone.Synth({
          oscillator: { type: 'sine' },
          envelope: { attack: 0.001, decay: 1.5, sustain: 0, release: 0.3 }
        }).connect(masterVol);
        const now = Tone.now();
        synth.frequency.setValueAtTime(880, now);
        synth.frequency.exponentialRampToValueAtTime(30, now + 1.5);
        synth.triggerAttackRelease(880, 1.5);
        setTimeout(() => synth.dispose(), 2500);
      }
    };
  }

  function makeCrash() {
    return {
      trigger() {
        const metal = new Tone.MetalSynth({
          frequency: 200, envelope: { attack: 0.001, decay: 1.2, release: 0.5 },
          harmonicity: 5.1, modulationIndex: 32, resonance: 3500, octaves: 2
        }).connect(masterReverb);
        metal.triggerAttackRelease('2n');
        setTimeout(() => metal.dispose(), 3000);
      }
    };
  }

  function makeGlitch() {
    return {
      trigger() {
        const count = 8 + Math.floor(Math.random() * 8);
        for (let i = 0; i < count; i++) {
          setTimeout(() => {
            const noise = new Tone.NoiseSynth({
              noise: { type: 'white' },
              envelope: { attack: 0.001, decay: 0.02, sustain: 0, release: 0.01 }
            }).connect(masterVol);
            noise.triggerAttackRelease('32n');
            setTimeout(() => noise.dispose(), 100);
          }, i * (30 + Math.random() * 60));
        }
      }
    };
  }

  function makeReverse() {
    return {
      trigger() {
        const synth = new Tone.Synth({
          oscillator: { type: 'sawtooth' },
          envelope: { attack: 0.5, decay: 0.1, sustain: 0.8, release: 0.001 }
        }).connect(masterReverb);
        synth.triggerAttackRelease('A3', '4n');
        setTimeout(() => synth.dispose(), 1500);
      }
    };
  }

  function makeStutter() {
    return {
      trigger() {
        for (let i = 0; i < 8; i++) {
          setTimeout(() => {
            const synth = new Tone.Synth({
              oscillator: { type: 'sawtooth' },
              envelope: { attack: 0.001, decay: 0.04, sustain: 0.3, release: 0.05 }
            }).connect(masterVol);
            synth.triggerAttackRelease('A3', '32n');
            setTimeout(() => synth.dispose(), 200);
          }, i * 60);
        }
      }
    };
  }

  function makeSilence() {
    return { trigger() { masterVol.mute = !masterVol.mute; } };
  }

  function makeVinyl() {
    return {
      trigger() {
        const noise = new Tone.NoiseSynth({
          noise: { type: 'pink' },
          envelope: { attack: 0.1, decay: 0.1, sustain: 0.6, release: 0.8 }
        }).connect(masterVol);
        const filter = new Tone.Filter(800, 'lowpass').connect(masterVol);
        noise.connect(filter);
        noise.volume.value = -24;
        noise.triggerAttackRelease('2n');
        setTimeout(() => { noise.dispose(); filter.dispose(); }, 3000);
      }
    };
  }

  // ── Instrument registry ──
  const instruments = {
    kick:        makeKick(),
    clap:        makeClap(),
    hihat_c:     makeHihatClosed(),
    hihat_o:     makeHihatOpen(),
    snare:       makeSnare(),
    perc:        makePerc(),
    ride:        makeRide(),
    tom:         makeTom(),
    bass_root:   makeBassRoot(),
    bass_5th:    makeBass5th(),
    bass_oct:    makeBassOct(),
    bass_acid:   makeBassAcid(),
    sub:         makeSub(),
    bass_walk:   makeBassWalk(),
    bass_pluck:  makeBassPluck(),
    bass_drone:  makeBassDrone(),
    lead:        makeLead(),
    supersaw:    makeSupersaw(),
    pad_atmo:    makePadAtmo(),
    arp:         makeArp(),
    stab:        makeStab(),
    fm_bell:     makeFmBell(),
    noise_sweep: makeNoiseSweep(),
    chord:       makeChord(),
    riser:       makeRiser(),
    drop:        makeDrop(),
    crash:       makeCrash(),
    fx_glitch:   makeGlitch(),
    fx_reverse:  makeReverse(),
    fx_stutter:  makeStutter(),
    silence:     makeSilence(),
    fx_vinyl:    makeVinyl()
  };

  async function trigger(name) {
    await ensureStarted();
    instruments[name]?.trigger();
  }

  // ── Sequencer ──
  const activeTracks = {};    // name -> { steps: bool[16], color, label }
  let currentStep = 0;
  let sequencerRunning = false;
  let stepCallbacks = [];

  const loop = new Tone.Sequence((time, step) => {
    currentStep = step;
    stepCallbacks.forEach(fn => fn(step));
    for (const [name, track] of Object.entries(activeTracks)) {
      if (track.steps[step]) {
        Tone.getDraw().schedule(() => {}, time);
        instruments[name]?.trigger();
      }
    }
  }, [...Array(16).keys()], '16n');

  function startSequencer() {
    Tone.getTransport().start();
    sequencerRunning = true;
    loop.start(0);
  }

  function stopSequencer() {
    Tone.getTransport().stop();
    sequencerRunning = false;
    loop.stop();
    currentStep = 0;
  }

  function setBPM(bpm) {
    Tone.getTransport().bpm.value = bpm;
  }

  function addTrack(name, color, label, defaultPattern) {
    activeTracks[name] = {
      steps: defaultPattern || Array(16).fill(false),
      color,
      label
    };
  }

  function removeTrack(name) {
    delete activeTracks[name];
  }

  function hasTrack(name) {
    return !!activeTracks[name];
  }

  function toggleStep(name, step) {
    if (activeTracks[name]) activeTracks[name].steps[step] = !activeTracks[name].steps[step];
  }

  function getStep(name, step) {
    return activeTracks[name]?.steps[step] ?? false;
  }

  function onStep(fn) {
    stepCallbacks.push(fn);
  }

  function isRunning() { return sequencerRunning; }
  function getCurrentStep() { return currentStep; }
  function getTracks() { return activeTracks; }

  return {
    trigger,
    startSequencer, stopSequencer, setBPM,
    addTrack, removeTrack, hasTrack, toggleStep, getStep, onStep,
    isRunning, getCurrentStep, getTracks
  };
})();

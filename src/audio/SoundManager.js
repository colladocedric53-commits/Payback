// Upgraded Procedural Web Audio API Sound Synthesizer
// Self-contained: zero external audio files, instant loading, 100% offline.
// Features a master bus (compressor), procedural reverb send, layered gunshots
// with pitch variation and echo tails, noise-grit engine synthesis, panned
// footsteps and LFO-modulated tire screech.

class SoundManager {
  constructor() {
    this.ctx = null;
    this.isMuted = false;
    this.initialized = false;

    // Master bus
    this.master = null;
    this.reverbSend = null;

    // Engine synth state
    this.engineGain = null;
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineOscSub = null;
    this.engineNoise = null;
    this.engineNoiseGain = null;
    this.engineFilter = null;

    // Siren synth state
    this.sirenGain = null;
    this.sirenOsc = null;
    this.sirenLFO = null;
    this.sirenActive = false;

    // Footstep timer
    this.lastFootstepTime = 0;
    this.footstepFlip = false;

    // Shared noise buffer
    this.noiseBuffer = null;

    const initAudio = () => {
      if (!this.initialized) {
        this.init();
        window.removeEventListener('pointerdown', initAudio);
        window.removeEventListener('keydown', initAudio);
        window.removeEventListener('touchstart', initAudio);
      }
    };
    window.addEventListener('pointerdown', initAudio);
    window.addEventListener('keydown', initAudio);
    window.addEventListener('touchstart', initAudio);
  }

  init() {
    if (this.initialized) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        if (this.ctx.state === 'suspended') {
          this.ctx.resume();
        }
        this.initialized = true;
        this.setupMasterBus();
        this.setupContinuousAudio();
      }
    } catch (e) {
      console.warn('Web Audio initialization error:', e);
    }
  }

  ensureContext() {
    if (!this.ctx) this.init();
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  setupMasterBus() {
    // Master limiter: keeps layered sounds punchy without clipping
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.9;

    const compressor = this.ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 22;
    compressor.ratio.value = 8;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.16;

    this.master.connect(compressor);
    compressor.connect(this.ctx.destination);

    // Procedural reverb (generated impulse response) with a send bus
    this.reverbSend = this.ctx.createGain();
    this.reverbSend.gain.value = 1.0;

    const convolver = this.ctx.createConvolver();
    convolver.buffer = this.createImpulseResponse(1.9, 3.2);

    const reverbLevel = this.ctx.createGain();
    reverbLevel.gain.value = 0.32;

    this.reverbSend.connect(convolver);
    convolver.connect(reverbLevel);
    reverbLevel.connect(this.master);
  }

  createImpulseResponse(duration, decay) {
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * duration);
    const impulse = this.ctx.createBuffer(2, length, sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
      }
    }
    return impulse;
  }

  // Route a node to the master bus, optionally with a reverb send
  connectOut(node, reverbAmount = 0) {
    node.connect(this.master);
    if (reverbAmount > 0) {
      const send = this.ctx.createGain();
      send.gain.value = reverbAmount;
      node.connect(send);
      send.connect(this.reverbSend);
    }
  }

  getNoiseBuffer() {
    if (!this.noiseBuffer) {
      const length = Math.floor(this.ctx.sampleRate * 2);
      this.noiseBuffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }
    return this.noiseBuffer;
  }

  toggleMute() {
    this.isMuted = !this.isMuted;
    if (this.master) {
      this.master.gain.setTargetAtTime(this.isMuted ? 0 : 0.9, this.ctx?.currentTime || 0, 0.05);
    }
    return this.isMuted;
  }

  setupContinuousAudio() {
    if (!this.ctx) return;

    // --- High-Fidelity Multi-Harmonic Engine Synth ---
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;

    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 350;
    this.engineFilter.Q.value = 2.0;

    // Main cylinder pulses (sawtooth)
    this.engineOsc1 = this.ctx.createOscillator();
    this.engineOsc1.type = 'sawtooth';
    this.engineOsc1.frequency.value = 38;

    // High harmonic grit (triangle)
    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'triangle';
    this.engineOsc2.frequency.value = 76;

    // Sub-bass rumble (sine)
    this.engineOscSub = this.ctx.createOscillator();
    this.engineOscSub.type = 'sine';
    this.engineOscSub.frequency.value = 19;

    // Mechanical combustion noise layer
    this.engineNoise = this.ctx.createBufferSource();
    this.engineNoise.buffer = this.getNoiseBuffer();
    this.engineNoise.loop = true;
    const engineNoiseFilter = this.ctx.createBiquadFilter();
    engineNoiseFilter.type = 'bandpass';
    engineNoiseFilter.frequency.value = 320;
    engineNoiseFilter.Q.value = 0.8;
    this.engineNoiseGain = this.ctx.createGain();
    this.engineNoiseGain.gain.value = 0.35;

    // Filter wobble adds a mechanical "chug" feel
    this.engineWobble = this.ctx.createOscillator();
    this.engineWobble.type = 'sine';
    this.engineWobble.frequency.value = 27;
    const wobbleGain = this.ctx.createGain();
    wobbleGain.gain.value = 45;
    this.engineWobble.connect(wobbleGain);
    wobbleGain.connect(this.engineFilter.frequency);

    this.engineOsc1.connect(this.engineFilter);
    this.engineOsc2.connect(this.engineFilter);
    this.engineOscSub.connect(this.engineFilter);
    this.engineNoise.connect(engineNoiseFilter);
    engineNoiseFilter.connect(this.engineNoiseGain);
    this.engineNoiseGain.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.connectOut(this.engineGain, 0.06);

    this.engineOsc1.start();
    this.engineOsc2.start();
    this.engineOscSub.start();
    this.engineNoise.start();
    this.engineWobble.start();

    // --- Police Siren Synth ---
    this.sirenGain = this.ctx.createGain();
    this.sirenGain.gain.value = 0;

    this.sirenOsc = this.ctx.createOscillator();
    this.sirenOsc.type = 'sawtooth';
    this.sirenOsc.frequency.value = 700;

    // Second harmonic for a fuller wail
    const sirenOsc2 = this.ctx.createOscillator();
    sirenOsc2.type = 'square';
    sirenOsc2.frequency.value = 1400;
    const siren2Gain = this.ctx.createGain();
    siren2Gain.gain.value = 0.18;

    this.sirenLFO = this.ctx.createOscillator();
    this.sirenLFO.type = 'sine';
    this.sirenLFO.frequency.value = 1.35; // 1.35 Hz wail

    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 280; // Sweeps 420Hz - 980Hz

    this.sirenLFO.connect(lfoGain);
    lfoGain.connect(this.sirenOsc.frequency);
    lfoGain.connect(sirenOsc2.frequency);

    const sirenFilter = this.ctx.createBiquadFilter();
    sirenFilter.type = 'lowpass';
    sirenFilter.frequency.value = 1600;

    this.sirenOsc.connect(sirenFilter);
    sirenOsc2.connect(siren2Gain);
    siren2Gain.connect(sirenFilter);
    sirenFilter.connect(this.sirenGain);
    this.connectOut(this.sirenGain, 0.25);

    this.sirenOsc.start();
    sirenOsc2.start();
    this.sirenLFO.start();
  }

  // Update vehicle engine sound pitch and volume with gear shift dynamics
  updateEngineSound(speedRatio, isPlane = false, isPlayer = false, isNitro = false) {
    if (!this.ctx || this.isMuted || !isPlayer) {
      if (this.engineGain) this.engineGain.gain.setValueAtTime(0, this.ctx?.currentTime || 0);
      return;
    }
    const t = this.ctx.currentTime;
    const ratio = Math.max(0, Math.min(1.5, speedRatio));

    if (isPlane) {
      // Aircraft twin-propeller turbine drone
      const baseFreq = 65 + ratio * 160;
      this.engineOsc1.frequency.setTargetAtTime(baseFreq, t, 0.05);
      this.engineOsc2.frequency.setTargetAtTime(baseFreq * 2.02, t, 0.05);
      this.engineOscSub.frequency.setTargetAtTime(baseFreq * 0.5, t, 0.05);
      this.engineFilter.frequency.setTargetAtTime(700 + ratio * 1800, t, 0.08);
      this.engineNoiseGain.gain.setTargetAtTime(0.5 + ratio * 0.4, t, 0.08);
      this.engineGain.gain.setTargetAtTime(0.24 + ratio * 0.16, t, 0.05);
    } else {
      // Car Engine with multi-gear rev simulation
      // Simulate 4 gears across ratio 0 to 1
      let gearRatio = (ratio * 3.8) % 1.0;
      if (ratio > 0.95) gearRatio = 0.95;
      const baseFreq = 34 + (gearRatio * 72) + (isNitro ? 25 : 0);

      this.engineOsc1.frequency.setTargetAtTime(baseFreq, t, 0.04);
      this.engineOsc2.frequency.setTargetAtTime(baseFreq * 2.0, t, 0.04);
      this.engineOscSub.frequency.setTargetAtTime(baseFreq * 0.5, t, 0.04);
      this.engineFilter.frequency.setTargetAtTime(280 + gearRatio * 950 + (isNitro ? 500 : 0), t, 0.06);
      this.engineNoiseGain.gain.setTargetAtTime(0.3 + gearRatio * 0.5, t, 0.06);
      this.engineGain.gain.setTargetAtTime(0.20 + ratio * 0.16, t, 0.04);
    }
  }

  stopEngine() {
    if (!this.ctx || !this.engineGain) return;
    this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
  }

  // Set Police Siren state with steep quadratic distance falloff (silent past 40m)
  setSiren(active, distance = Infinity) {
    if (!this.ctx || !this.sirenGain || this.isMuted) return;
    const maxHearDist = 42.0; // Strictly silent beyond 42 meters

    if (!active || distance >= maxHearDist) {
      this.sirenGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2);
      this.sirenActive = false;
      return;
    }

    // Steep quadratic distance falloff: loud when right next to player, drops rapidly
    const factor = Math.max(0, 1.0 - distance / maxHearDist);
    const targetVol = factor * factor * 0.24;

    this.sirenGain.gain.setTargetAtTime(targetVol, this.ctx.currentTime, 0.15);
    this.sirenActive = true;
  }

  // Realistic walking & running footsteps on pavement (alternating L/R pan)
  playFootstep(isRunning = false) {
    if (this.isMuted) return;
    this.ensureContext();
    if (!this.ctx) return;

    const now = performance.now();
    const interval = isRunning ? 260 : 420;
    if (now - this.lastFootstepTime < interval) return;
    this.lastFootstepTime = now;

    this.footstepFlip = !this.footstepFlip;
    const panValue = this.footstepFlip ? -0.28 : 0.28;
    const pitchVar = 0.85 + Math.random() * 0.3;

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    const panner = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;

    osc.type = 'triangle';
    osc.frequency.setValueAtTime((140 + Math.random() * 40) * pitchVar, t);
    osc.frequency.exponentialRampToValueAtTime(35, t + 0.06);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(400 + Math.random() * 160, t);

    gain.gain.setValueAtTime(isRunning ? 0.18 : 0.11, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);

    let tail = filter;
    if (panner) {
      panner.pan.value = panValue;
      filter.connect(panner);
      tail = panner;
    }

    osc.connect(filter);
    tail.connect(this.master);

    osc.start(t);
    osc.stop(t + 0.06);

    // Subtle shoe scuff noise
    this.synthesizeNoiseBurst(0.04, 800, 2400, isRunning ? 0.08 : 0.05);
  }

  // Gunshots & Weapons (layered, with per-shot variation and reverb tails)
  playGunshot(type = 'pistol') {
    if (this.isMuted) return;
    this.ensureContext();
    if (!this.ctx) return;

    const v = () => 0.9 + Math.random() * 0.2; // per-shot volume variation

    switch (type) {
      case 'bat':
        // Heavy blunt swing & thud
        this.synthesizeWhoosh(0.18, 0.3);
        this.synthesizeThump(120, 30, 0.15, 0.4, 0.2);
        break;
      case 'pistol':
        // Punchy 9mm snap + sub kick + short tail
        this.synthesizeNoiseBurst(0.12, 1200 * v(), 4500, 0.45, false, 0.35);
        this.synthesizeThump(220, 50, 0.12, 0.5, 0.3);
        this.synthesizeEchoTail(0.09, 900, 0.1, 0.12);
        break;
      case 'dual_smg':
        // Snappy rapid crack
        this.synthesizeNoiseBurst(0.07, 1500 * v(), 6000, 0.35, false, 0.3);
        this.synthesizeThump(260, 70, 0.07, 0.35, 0.2);
        break;
      case 'shotgun':
        // Thunderous boom + mechanical pump click
        this.synthesizeNoiseBurst(0.35, 300, 1800, 0.7, false, 0.5);
        this.synthesizeThump(130, 20, 0.38, 0.85, 0.35);
        setTimeout(() => this.synthesizeNoiseBurst(0.06, 2000, 5000, 0.2), 220); // pump sound
        break;
      case 'rifle':
        // M4 rifle crack + chest thump + tail
        this.synthesizeNoiseBurst(0.11, 900 * v(), 4200, 0.42, false, 0.45);
        this.synthesizeThump(180, 45, 0.11, 0.5, 0.3);
        this.synthesizeEchoTail(0.14, 700, 0.16, 0.16);
        break;
      case 'sniper':
        // High-caliber supersonic crack + long canyon reverb tail
        this.synthesizeNoiseBurst(0.4, 600 * v(), 5000, 0.8, false, 0.7);
        this.synthesizeThump(220, 25, 0.45, 0.9, 0.4);
        this.synthesizeEchoTail(0.5, 400, 0.42, 0.3);
        setTimeout(() => this.synthesizeEchoTail(0.4, 300, 0.3, 0.18), 260);
        break;
      case 'minigun':
        // Rapid buzz saw blast
        this.synthesizeNoiseBurst(0.05, 1200 * v(), 5500, 0.32, false, 0.25);
        this.synthesizeThump(190, 60, 0.06, 0.35, 0.15);
        break;
      case 'rpg':
        // Propellant rocket hiss followed by heavy whoosh
        this.synthesizeWhoosh(0.5, 0.6);
        this.synthesizeThump(80, 20, 0.5, 0.8, 0.3);
        break;
      case 'grenade':
        // Pin pull and throw swoosh
        this.synthesizeNoiseBurst(0.06, 3000, 7000, 0.2);
        this.synthesizeWhoosh(0.25, 0.3);
        break;
      case 'punch':
      default:
        // Soft melee air whoosh (no gunfire alarm!)
        this.synthesizeWhoosh(0.12, 0.2);
        break;
    }
  }

  // Delayed quieter echo of a gunshot (city canyon reflections)
  synthesizeEchoTail(duration, freq, volume, reverbAmount = 0.2) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.11 + Math.random() * 0.03;
    const bufferSize = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 2.2);
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    noise.connect(filter);
    filter.connect(gain);
    this.connectOut(gain, reverbAmount);

    noise.start(t);
  }

  // Melee hit impact on target
  playMeleeHit() {
    if (this.isMuted) return;
    this.ensureContext();
    if (!this.ctx) return;
    this.synthesizeThump(130, 30, 0.14, 0.6, 0.15);
    this.synthesizeNoiseBurst(0.08, 400, 1600, 0.3);
  }

  // Nitro Boost Sound
  playNitro() {
    if (this.isMuted) return;
    this.ensureContext();
    if (!this.ctx) return;
    this.synthesizeWhoosh(0.6, 0.5);
    this.synthesizeNoiseBurst(0.5, 800, 3500, 0.4);
  }

  // Explosions (sub-bass drop + crackle + big reverb)
  playExplosion(size = 1.0) {
    if (this.isMuted) return;
    this.ensureContext();
    if (!this.ctx) return;

    const duration = 0.9 * size;
    this.synthesizeThump(95, 15, duration, 0.9 * size, 0.55);
    this.synthesizeNoiseBurst(duration, 120, 750, 0.8 * size, true, 0.5);

    setTimeout(() => {
      this.synthesizeNoiseBurst(0.35, 250, 1500, 0.35, false, 0.4);
    }, 100);

    // Debris crackle tail
    setTimeout(() => {
      for (let i = 0; i < 3; i++) {
        setTimeout(() => {
          this.synthesizeNoiseBurst(0.09, 900 + Math.random() * 1200, 4000, 0.12, false, 0.5);
        }, i * 130);
      }
    }, 260);
  }

  // Tire Screech / Drift (LFO-wobbled bandpass squeal)
  playTireScreech() {
    if (this.isMuted) return;
    this.ensureContext();
    if (!this.ctx) return;

    const t = this.ctx.currentTime;
    const duration = 0.24;

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer();
    noise.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400 + Math.random() * 500, t);
    filter.Q.value = 6.0;

    const wobble = this.ctx.createOscillator();
    wobble.type = 'sine';
    wobble.frequency.value = 11 + Math.random() * 5;
    const wobbleGain = this.ctx.createGain();
    wobbleGain.gain.value = 320;
    wobble.connect(wobbleGain);
    wobbleGain.connect(filter.frequency);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.24, t + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    noise.connect(filter);
    filter.connect(gain);
    this.connectOut(gain, 0.12);

    noise.start(t);
    wobble.start(t);
    noise.stop(t + duration);
    wobble.stop(t + duration);
  }

  // Car Horn (dual-tone with detune shimmer)
  playHorn() {
    if (this.isMuted) return;
    this.ensureContext();
    if (!this.ctx) return;

    const t = this.ctx.currentTime;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const osc3 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc1.type = 'sawtooth';
    osc1.frequency.value = 420;
    osc2.type = 'sawtooth';
    osc2.frequency.value = 525;
    osc3.type = 'sawtooth';
    osc3.frequency.value = 423; // Slight detune for a metallic shimmer

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1800;

    gain.gain.setValueAtTime(0.24, t);
    gain.gain.setValueAtTime(0.24, t + 0.22);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.35);

    osc1.connect(filter);
    osc2.connect(filter);
    osc3.connect(filter);
    filter.connect(gain);
    this.connectOut(gain, 0.2);

    osc1.start(t);
    osc2.start(t);
    osc3.start(t);
    osc1.stop(t + 0.35);
    osc2.stop(t + 0.35);
    osc3.stop(t + 0.35);
  }

  // Pedestrian Panic Scream (varied pitch)
  playScream() {
    if (this.isMuted) return;
    this.ensureContext();
    if (!this.ctx) return;

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    const startPitch = 520 + Math.random() * 320;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(startPitch, t);
    osc.frequency.exponentialRampToValueAtTime(startPitch * 1.25, t + 0.12);
    osc.frequency.exponentialRampToValueAtTime(190 + Math.random() * 60, t + 0.38);

    gain.gain.setValueAtTime(0.16, t);
    gain.gain.linearRampToValueAtTime(0.01, t + 0.38);

    osc.connect(gain);
    this.connectOut(gain, 0.25);

    osc.start(t);
    osc.stop(t + 0.38);
  }

  // Bullet hit marker
  playHit() {
    if (this.isMuted) return;
    this.ensureContext();
    if (!this.ctx) return;
    this.synthesizeThump(320, 110, 0.05, 0.28, 0.08);
  }

  // Cash / Weapon pickup chime
  playCash() {
    if (this.isMuted) return;
    this.ensureContext();
    if (!this.ctx) return;

    const t = this.ctx.currentTime;
    const freqs = [523.25, 659.25, 783.99, 1046.5];
    freqs.forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f * (0.98 + Math.random() * 0.04);

      const startTime = t + i * 0.045;
      gain.gain.setValueAtTime(0.16, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.24);

      osc.connect(gain);
      this.connectOut(gain, 0.3);

      osc.start(startTime);
      osc.stop(startTime + 0.24);
    });
  }

  // Wanted level star gained sound
  playWanted() {
    if (this.isMuted) return;
    this.ensureContext();
    if (!this.ctx) return;

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(440, t);
    osc.frequency.setValueAtTime(880, t + 0.09);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1400;

    gain.gain.setValueAtTime(0.2, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.28);

    osc.connect(filter);
    filter.connect(gain);
    this.connectOut(gain, 0.25);

    osc.start(t);
    osc.stop(t + 0.28);
  }

  synthesizeThump(startFreq, endFreq, duration, volume, reverbAmount = 0) {
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq * (0.92 + Math.random() * 0.16), t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(10, endFreq), t + duration);

    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    osc.connect(gain);
    this.connectOut(gain, reverbAmount);

    osc.start(t);
    osc.stop(t + duration);
  }

  synthesizeNoiseBurst(duration, lowFreq, highFreq, volume, isRumble = false, reverbAmount = 0) {
    const t = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer();
    noise.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = isRumble ? 'lowpass' : 'bandpass';
    filter.frequency.setValueAtTime(lowFreq, t);
    if (!isRumble) {
      filter.Q.value = 1.6;
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, highFreq * 0.4), t + duration);
    } else {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, highFreq), t + duration);
    }

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    noise.connect(filter);
    filter.connect(gain);
    this.connectOut(gain, reverbAmount);

    noise.start(t, Math.random() * 1.5);
    noise.stop(t + duration + 0.05);
  }

  synthesizeWhoosh(duration, volume) {
    const t = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer();
    noise.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(220, t);
    filter.frequency.exponentialRampToValueAtTime(1600, t + duration * 0.5);
    filter.frequency.exponentialRampToValueAtTime(320, t + duration);
    filter.Q.value = 2.2;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    noise.connect(filter);
    filter.connect(gain);
    this.connectOut(gain, 0.1);

    noise.start(t, Math.random() * 1.5);
    noise.stop(t + duration + 0.05);
  }
}

export const soundManager = new SoundManager();

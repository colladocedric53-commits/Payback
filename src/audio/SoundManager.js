// Upgraded Procedural Web Audio API Sound Synthesizer
// Completely self-contained: zero external audio files, instant loading, 100% offline

class SoundManager {
  constructor() {
    this.ctx = null;
    this.isMuted = false;
    this.initialized = false;

    // Engine synth state
    this.engineGain = null;
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineOscSub = null;
    this.engineFilter = null;
    this.engineDistortion = null;

    // Siren synth state
    this.sirenGain = null;
    this.sirenOsc = null;
    this.sirenLFO = null;
    this.sirenActive = false;

    // Footstep timer
    this.lastFootstepTime = 0;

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

  toggleMute() {
    this.isMuted = !this.isMuted;
    if (this.isMuted) {
      if (this.engineGain) this.engineGain.gain.setValueAtTime(0, this.ctx?.currentTime || 0);
      if (this.sirenGain) this.sirenGain.gain.setValueAtTime(0, this.ctx?.currentTime || 0);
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

    this.engineOsc1.connect(this.engineFilter);
    this.engineOsc2.connect(this.engineFilter);
    this.engineOscSub.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.ctx.destination);

    this.engineOsc1.start();
    this.engineOsc2.start();
    this.engineOscSub.start();

    // --- Police Siren Synth ---
    this.sirenGain = this.ctx.createGain();
    this.sirenGain.gain.value = 0;

    this.sirenOsc = this.ctx.createOscillator();
    this.sirenOsc.type = 'sawtooth';
    this.sirenOsc.frequency.value = 700;

    this.sirenLFO = this.ctx.createOscillator();
    this.sirenLFO.type = 'sine';
    this.sirenLFO.frequency.value = 1.35; // 1.35 Hz wail

    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 280; // Sweeps 420Hz - 980Hz

    this.sirenLFO.connect(lfoGain);
    lfoGain.connect(this.sirenOsc.frequency);

    const sirenFilter = this.ctx.createBiquadFilter();
    sirenFilter.type = 'lowpass';
    sirenFilter.frequency.value = 1600;

    this.sirenOsc.connect(sirenFilter);
    sirenFilter.connect(this.sirenGain);
    this.sirenGain.connect(this.ctx.destination);

    this.sirenOsc.start();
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

  // Realistic walking & running footsteps on pavement
  playFootstep(isRunning = false) {
    if (this.isMuted) return;
    this.ensureContext();
    if (!this.ctx) return;

    const now = performance.now();
    const interval = isRunning ? 260 : 420;
    if (now - this.lastFootstepTime < interval) return;
    this.lastFootstepTime = now;

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140 + Math.random() * 40, t);
    osc.frequency.exponentialRampToValueAtTime(35, t + 0.06);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(450, t);

    gain.gain.setValueAtTime(isRunning ? 0.18 : 0.11, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(t);
    osc.stop(t + 0.06);

    // Subtle shoe scuff noise
    this.synthesizeNoiseBurst(0.04, 800, 2400, isRunning ? 0.08 : 0.05);
  }

  // Gunshots & Weapons
  playGunshot(type = 'pistol') {
    if (this.isMuted) return;
    this.ensureContext();
    if (!this.ctx) return;

    switch (type) {
      case 'bat':
        // Heavy blunt swing & thud
        this.synthesizeWhoosh(0.18, 0.3);
        this.synthesizeThump(120, 30, 0.15, 0.4);
        break;
      case 'pistol':
        // Punchy 9mm snap + sub kick
        this.synthesizeNoiseBurst(0.12, 1200, 4500, 0.45);
        this.synthesizeThump(220, 50, 0.12, 0.5);
        break;
      case 'dual_smg':
        // Snappy rapid crack
        this.synthesizeNoiseBurst(0.07, 1500, 6000, 0.35);
        this.synthesizeThump(260, 70, 0.07, 0.35);
        break;
      case 'shotgun':
        // Thunderous boom + mechanical pump click
        this.synthesizeNoiseBurst(0.35, 300, 1800, 0.7);
        this.synthesizeThump(130, 20, 0.38, 0.85);
        setTimeout(() => this.synthesizeNoiseBurst(0.06, 2000, 5000, 0.2), 220); // pump sound
        break;
      case 'rifle':
        // M4 rifle crack + chest thump
        this.synthesizeNoiseBurst(0.11, 900, 4200, 0.42);
        this.synthesizeThump(180, 45, 0.11, 0.5);
        break;
      case 'sniper':
        // High-caliber supersonic crack + long reverb tail
        this.synthesizeNoiseBurst(0.4, 600, 5000, 0.8);
        this.synthesizeThump(220, 25, 0.45, 0.9);
        break;
      case 'minigun':
        // Rapid buzz saw blast
        this.synthesizeNoiseBurst(0.05, 1200, 5500, 0.32);
        this.synthesizeThump(190, 60, 0.06, 0.35);
        break;
      case 'rpg':
        // Propellant rocket hiss followed by heavy whoosh
        this.synthesizeWhoosh(0.5, 0.6);
        this.synthesizeThump(80, 20, 0.5, 0.8);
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

  // Melee hit impact on target
  playMeleeHit() {
    if (this.isMuted) return;
    this.ensureContext();
    if (!this.ctx) return;
    this.synthesizeThump(130, 30, 0.14, 0.6);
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

  // Explosions
  playExplosion(size = 1.0) {
    if (this.isMuted) return;
    this.ensureContext();
    if (!this.ctx) return;

    const duration = 0.9 * size;
    this.synthesizeThump(95, 15, duration, 0.9 * size);
    this.synthesizeNoiseBurst(duration, 120, 750, 0.8 * size, true);

    setTimeout(() => {
      this.synthesizeNoiseBurst(0.35, 250, 1500, 0.35);
    }, 100);
  }

  // Tire Screech / Drift
  playTireScreech() {
    if (this.isMuted) return;
    this.ensureContext();
    if (!this.ctx) return;
    this.synthesizeNoiseBurst(0.18, 1400, 3200, 0.22, false);
  }

  // Car Horn
  playHorn() {
    if (this.isMuted) return;
    this.ensureContext();
    if (!this.ctx) return;

    const t = this.ctx.currentTime;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc1.type = 'sawtooth';
    osc1.frequency.value = 420;
    osc2.type = 'sawtooth';
    osc2.frequency.value = 525;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1800;

    gain.gain.setValueAtTime(0.24, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.35);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);

    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + 0.35);
    osc2.stop(t + 0.35);
  }

  // Pedestrian Panic Scream
  playScream() {
    if (this.isMuted) return;
    this.ensureContext();
    if (!this.ctx) return;

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(580 + Math.random() * 220, t);
    osc.frequency.exponentialRampToValueAtTime(210, t + 0.38);

    gain.gain.setValueAtTime(0.18, t);
    gain.gain.linearRampToValueAtTime(0.01, t + 0.38);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(t);
    osc.stop(t + 0.38);
  }

  // Bullet hit marker
  playHit() {
    if (this.isMuted) return;
    this.ensureContext();
    if (!this.ctx) return;
    this.synthesizeThump(320, 110, 0.05, 0.28);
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
      osc.frequency.value = f;

      const startTime = t + i * 0.045;
      gain.gain.setValueAtTime(0.16, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.24);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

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
    gain.connect(this.ctx.destination);

    osc.start(t);
    osc.stop(t + 0.28);
  }

  synthesizeThump(startFreq, endFreq, duration, volume) {
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(10, endFreq), t + duration);

    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(t);
    osc.stop(t + duration);
  }

  synthesizeNoiseBurst(duration, lowFreq, highFreq, volume, isRumble = false) {
    const t = this.ctx.currentTime;
    const bufferSize = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = isRumble ? 'lowpass' : 'bandpass';
    filter.frequency.setValueAtTime(lowFreq, t);
    if (!isRumble) {
      filter.Q.value = 1.6;
    } else {
      filter.frequency.exponentialRampToValueAtTime(highFreq, t + duration);
    }

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);

    noise.start(t);
  }

  synthesizeWhoosh(duration, volume) {
    const t = this.ctx.currentTime;
    const bufferSize = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(220, t);
    filter.frequency.exponentialRampToValueAtTime(1600, t + duration * 0.5);
    filter.frequency.exponentialRampToValueAtTime(320, t + duration);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);

    noise.start(t);
  }
}

export const soundManager = new SoundManager();

// Procedural Web Audio API Sound Effects Synthesizer
// Completely self-contained: zero external audio files, instant loading, works offline in Android WebView

class SoundManager {
  constructor() {
    this.ctx = null;
    this.isMuted = false;
    this.initialized = false;

    // Engine sound state
    this.engineGain = null;
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineFilter = null;
    this.engineType = null; // 'car' or 'plane'

    // Siren state
    this.sirenGain = null;
    this.sirenOsc = null;
    this.sirenLFO = null;
    this.sirenActive = false;

    // Bind interaction listener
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

    // Continuous Engine Synth
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;

    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 400;

    this.engineOsc1 = this.ctx.createOscillator();
    this.engineOsc1.type = 'sawtooth';
    this.engineOsc1.frequency.value = 45;

    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'triangle';
    this.engineOsc2.frequency.value = 90;

    this.engineOsc1.connect(this.engineFilter);
    this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.ctx.destination);

    this.engineOsc1.start();
    this.engineOsc2.start();

    // Continuous Police Siren Synth
    this.sirenGain = this.ctx.createGain();
    this.sirenGain.gain.value = 0;

    this.sirenOsc = this.ctx.createOscillator();
    this.sirenOsc.type = 'sawtooth';
    this.sirenOsc.frequency.value = 750;

    // Siren LFO for pitch modulation
    this.sirenLFO = this.ctx.createOscillator();
    this.sirenLFO.type = 'sine';
    this.sirenLFO.frequency.value = 1.2; // 1.2 Hz wail

    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 250; // Sweeps between 500Hz and 1000Hz

    this.sirenLFO.connect(lfoGain);
    lfoGain.connect(this.sirenOsc.frequency);

    const sirenFilter = this.ctx.createBiquadFilter();
    sirenFilter.type = 'lowpass';
    sirenFilter.frequency.value = 1800;

    this.sirenOsc.connect(sirenFilter);
    sirenFilter.connect(this.sirenGain);
    this.sirenGain.connect(this.ctx.destination);

    this.sirenOsc.start();
    this.sirenLFO.start();
  }

  // Update vehicle engine sound pitch and volume
  updateEngineSound(speedRatio, isPlane = false, isPlayer = false) {
    if (!this.ctx || this.isMuted || !isPlayer) {
      if (this.engineGain) this.engineGain.gain.setValueAtTime(0, this.ctx?.currentTime || 0);
      return;
    }
    const t = this.ctx.currentTime;
    const ratio = Math.max(0, Math.min(1, speedRatio));

    if (isPlane) {
      // Airplane engine: faster prop drone
      const baseFreq = 70 + ratio * 140;
      this.engineOsc1.frequency.setTargetAtTime(baseFreq, t, 0.05);
      this.engineOsc2.frequency.setTargetAtTime(baseFreq * 2.05, t, 0.05); // slight detune beat
      this.engineFilter.frequency.setTargetAtTime(600 + ratio * 1500, t, 0.08);
      this.engineGain.gain.setTargetAtTime(0.22 + ratio * 0.18, t, 0.05);
    } else {
      // Car engine: low idle, revs up with speed
      const baseFreq = 42 + ratio * 85;
      this.engineOsc1.frequency.setTargetAtTime(baseFreq, t, 0.05);
      this.engineOsc2.frequency.setTargetAtTime(baseFreq * 1.5, t, 0.05);
      this.engineFilter.frequency.setTargetAtTime(320 + ratio * 900, t, 0.08);
      this.engineGain.gain.setTargetAtTime(0.18 + ratio * 0.15, t, 0.05);
    }
  }

  stopEngine() {
    if (!this.ctx || !this.engineGain) return;
    this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1);
  }

  // Set Police Siren state (flashing lights + sound)
  setSiren(active, distanceRatio = 1.0) {
    if (!this.ctx || !this.sirenGain || this.isMuted) return;
    const targetVol = active ? Math.max(0, Math.min(0.25, 0.25 * distanceRatio)) : 0;
    this.sirenGain.gain.setTargetAtTime(targetVol, this.ctx.currentTime, 0.2);
    this.sirenActive = active;
  }

  // Gunshots
  playGunshot(type = 'pistol') {
    if (this.isMuted) return;
    this.ensureContext();
    if (!this.ctx) return;

    const t = this.ctx.currentTime;

    switch (type) {
      case 'shotgun':
        this.synthesizeNoiseBurst(0.25, 400, 1200, 0.5);
        this.synthesizeThump(120, 30, 0.28, 0.6);
        break;
      case 'smg':
      case 'rifle':
        this.synthesizeNoiseBurst(0.09, 800, 3000, 0.35);
        this.synthesizeThump(160, 50, 0.1, 0.4);
        break;
      case 'rpg':
        // Rocket launch whoosh
        this.synthesizeWhoosh(0.4, 0.5);
        this.synthesizeThump(90, 25, 0.4, 0.7);
        break;
      case 'punch':
        this.synthesizeThump(110, 35, 0.12, 0.4);
        break;
      case 'pistol':
      default:
        this.synthesizeNoiseBurst(0.12, 600, 2200, 0.4);
        this.synthesizeThump(180, 45, 0.14, 0.45);
        break;
    }
  }

  // Explosions
  playExplosion(size = 1.0) {
    if (this.isMuted) return;
    this.ensureContext();
    if (!this.ctx) return;

    const duration = 0.8 * size;
    // Deep Sub Bass Thud
    this.synthesizeThump(90, 18, duration, 0.8 * size);

    // Rumble Noise Tail
    this.synthesizeNoiseBurst(duration, 150, 600, 0.7 * size, true);

    // Crackle Debris
    setTimeout(() => {
      this.synthesizeNoiseBurst(0.3, 300, 1200, 0.3);
    }, 120);
  }

  // Tire Screech / Drift
  playTireScreech() {
    if (this.isMuted) return;
    this.ensureContext();
    if (!this.ctx) return;
    this.synthesizeNoiseBurst(0.2, 1200, 2600, 0.18, false);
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
    osc1.frequency.value = 410; // G#4
    osc2.type = 'sawtooth';
    osc2.frequency.value = 515; // C5

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1600;

    gain.gain.setValueAtTime(0.25, t);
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

  // Pedestrian Scream / Hurt
  playScream() {
    if (this.isMuted) return;
    this.ensureContext();
    if (!this.ctx) return;

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    // Pitch drops from 600Hz down to 250Hz (panicked scream)
    osc.frequency.setValueAtTime(600 + Math.random() * 200, t);
    osc.frequency.exponentialRampToValueAtTime(220, t + 0.35);

    gain.gain.setValueAtTime(0.2, t);
    gain.gain.linearRampToValueAtTime(0.01, t + 0.35);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(t);
    osc.stop(t + 0.35);
  }

  // Bullet hit impact
  playHit() {
    if (this.isMuted) return;
    this.ensureContext();
    if (!this.ctx) return;
    this.synthesizeThump(300, 100, 0.05, 0.25);
  }

  // Cash / Weapon pickup chime
  playCash() {
    if (this.isMuted) return;
    this.ensureContext();
    if (!this.ctx) return;

    const t = this.ctx.currentTime;
    const freqs = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
    freqs.forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;

      const startTime = t + i * 0.05;
      gain.gain.setValueAtTime(0.18, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.25);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(startTime);
      osc.stop(startTime + 0.25);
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
    osc.frequency.setValueAtTime(880, t + 0.1);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1500;

    gain.gain.setValueAtTime(0.2, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.3);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(t);
    osc.stop(t + 0.3);
  }

  // Helper: Low frequency pitch drop (Thump)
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

  // Helper: Filtered White Noise burst
  synthesizeNoiseBurst(duration, lowFreq, highFreq, volume, isRumble = false) {
    const t = this.ctx.currentTime;
    const bufferSize = this.ctx.sampleRate * duration;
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
      filter.Q.value = 1.5;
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

  // Helper: Whoosh for rockets / fast pass
  synthesizeWhoosh(duration, volume) {
    const t = this.ctx.currentTime;
    const bufferSize = this.ctx.sampleRate * duration;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(200, t);
    filter.frequency.exponentialRampToValueAtTime(1400, t + duration * 0.5);
    filter.frequency.exponentialRampToValueAtTime(300, t + duration);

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

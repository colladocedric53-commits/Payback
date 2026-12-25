import { soundManager } from '../audio/SoundManager.js';

export class MobileControls {
  constructor(game) {
    this.game = game;

    this.keysDown = new Set();
    this.touchInput = {
      moveX: 0,
      moveZ: 0,
      driveThrottle: 0,
      driveSteer: 0,
      sprint: false,
      nitro: false,
      handbrake: false,
      shoot: false,
      planePitch: 0,
      planeThrottleUp: false,
      planeThrottleDown: false,
      planeFire: false,
      planeBomb: false
    };

    this.input = {
      moveX: 0,
      moveZ: 0,
      sprint: false,
      handbrake: false,
      shoot: false,
      nitro: false,
      driveThrottle: 0,
      driveSteer: 0,
      planePitch: 0,
      planeThrottleUp: false,
      planeThrottleDown: false,
      planeFire: false,
      planeBomb: false,
      aimAngle: undefined,
      isAiming: false
    };

    this.joystick = {
      active: false,
      touchId: null,
      startX: 0,
      startY: 0,
      maxDist: 48
    };

    this.cameraTouch = {
      active: false,
      touchId: null,
      lastX: 0,
      lastY: 0
    };

    this.toastTimer = null;
    this.createDOM();
    this.bindEvents();
  }

  // Recomputes merged keyboard + touch input cleanly (eliminates sticky keys & Shift+Handbrake conflicts!)
  syncInputs() {
    const k = this.keysDown;
    const t = this.touchInput;
    const state = this.game.player?.state || 'on_foot';

    const kbX = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    const kbZ = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0);

    this.input.moveX = kbX !== 0 ? kbX : t.moveX;
    this.input.moveZ = kbZ !== 0 ? kbZ : t.moveZ;

    // Driving: keyboard W/S or touch GAS/BRAKE (or joystick fallback inside Vehicle.js)
    const kbThrottle = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    this.input.driveThrottle = kbThrottle !== 0 ? kbThrottle : t.driveThrottle;
    this.input.driveSteer = kbX !== 0 ? kbX : t.driveSteer;

    // Shift = Sprint (on foot) / Nitro (in car) — NEVER slams handbrake!
    const shiftDown = k.has('ShiftLeft') || k.has('ShiftRight');
    const spaceDown = k.has('Space');
    this.input.sprint = shiftDown || t.sprint;
    this.input.nitro = shiftDown || t.nitro;
    this.input.handbrake = (state === 'in_car' && spaceDown) || t.handbrake;

    // Shooting & Airplane controls
    this.input.shoot = (state === 'on_foot' && spaceDown) || this.mouseFire || t.shoot;
    this.input.planeFire = (state === 'in_plane' && (spaceDown || this.mouseFire)) || t.planeFire;
    this.input.planeBomb = k.has('KeyB') || k.has('KeyG') || t.planeBomb;
    this.input.planeThrottleUp = k.has('KeyW') || t.planeThrottleUp;
    this.input.planeThrottleDown = k.has('KeyS') || t.planeThrottleDown;

    const kbPitch = (k.has('ArrowDown') ? -1 : 0) + (k.has('ArrowUp') ? 1 : 0);
    this.input.planePitch = kbPitch !== 0 ? kbPitch : t.planePitch;
  }

  showToast(text, accent = '#00adb5') {
    if (!this.toastEl) return;
    this.toastEl.textContent = text;
    this.toastEl.style.borderColor = accent;
    this.toastEl.style.color = '#ffffff';
    this.toastEl.style.opacity = '1';
    this.toastEl.style.transform = 'translate(-50%, 0)';
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toastEl.style.opacity = '0';
      this.toastEl.style.transform = 'translate(-50%, -8px)';
    }, 2200);
  }

  createDOM() {
    const hudContainer = document.createElement('div');
    hudContainer.id = 'hud-container';
    hudContainer.innerHTML = `
      <style>
        * { box-sizing: border-box; user-select: none; -webkit-user-select: none; }
        #hud-container {
          position: absolute;
          top: 0; left: 0; width: 100%; height: 100%;
          pointer-events: none;
          font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
          color: #ffffff;
          overflow: hidden;
          z-index: 100;
        }

        .top-hud {
          position: absolute;
          top: 10px; left: 10px; right: 10px;
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          pointer-events: none;
        }

        .left-hud {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          gap: 5px;
          pointer-events: auto;
        }
        .weapon-badge {
          background: rgba(14, 18, 26, 0.88);
          padding: 5px 11px;
          border-radius: 16px;
          border: 1px solid rgba(255, 255, 255, 0.22);
          font-size: 11px;
          font-weight: 800;
          display: flex;
          gap: 6px;
          align-items: center;
          cursor: pointer;
          backdrop-filter: blur(6px);
          box-shadow: 0 4px 12px rgba(0,0,0,0.45);
        }
        .district-pill {
          background: rgba(14, 18, 26, 0.78);
          padding: 3px 9px;
          border-radius: 10px;
          border-left: 3px solid #00e5ff;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 0.6px;
          text-transform: uppercase;
          color: #dbeafe;
        }
        .vehicle-hud {
          display: none;
          flex-direction: column;
          gap: 3px;
          background: rgba(14, 18, 26, 0.88);
          padding: 6px 10px;
          border-radius: 10px;
          border: 1px solid rgba(255, 255, 255, 0.18);
          min-width: 140px;
          backdrop-filter: blur(6px);
        }
        .veh-top {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 10px;
          font-size: 11px;
          font-weight: 900;
        }
        .veh-name { color: #facc15; }
        .veh-speed { color: #ffffff; }
        .veh-bars { display: flex; flex-direction: column; gap: 3px; }
        .veh-bar-row { display: flex; align-items: center; gap: 5px; font-size: 8px; font-weight: 800; color: #94a3b8; }
        .veh-bar-bg { flex: 1; height: 5px; background: rgba(255,255,255,0.16); border-radius: 3px; overflow: hidden; }
        .nitro-fill { height: 100%; background: linear-gradient(90deg, #0ea5e9, #f97316); width: 100%; }
        .veh-hp-fill { height: 100%; background: linear-gradient(90deg, #ef4444, #22c55e); width: 100%; }

        .top-right-group {
          display: flex;
          align-items: flex-start;
          gap: 6px;
          pointer-events: auto;
        }
        .player-status {
          display: flex;
          flex-direction: column;
          gap: 3px;
          background: rgba(14, 18, 26, 0.88);
          padding: 5px 8px;
          border-radius: 8px;
          border: 1px solid rgba(255, 255, 255, 0.18);
          backdrop-filter: blur(6px);
          box-shadow: 0 4px 14px rgba(0,0,0,0.55);
        }
        .bar-container {
          display: flex;
          align-items: center;
          gap: 4px;
          font-size: 9px;
          font-weight: 800;
        }
        .bar-label { width: 24px; text-transform: uppercase; color: #a4abb5; }
        .bar-bg {
          width: 66px; height: 6px;
          background: rgba(255, 255, 255, 0.15);
          border-radius: 3px;
          overflow: hidden;
        }
        .bar-fill {
          height: 100%; width: 100%;
          transition: width 0.16s ease-out;
          border-radius: 4px;
        }
        .health-fill { background: linear-gradient(90deg, #e74c3c, #2ecc71); }
        .armor-fill { background: linear-gradient(90deg, #2980b9, #00d2d3); }

        .cash-stars {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-top: 2px;
          gap: 8px;
        }
        .cash-text {
          color: #2ecc71;
          font-size: 12px;
          font-weight: 900;
          text-shadow: 0 2px 4px rgba(0,0,0,0.8);
        }
        .wanted-stars {
          display: flex;
          gap: 1px;
          font-size: 11px;
          color: #4a5568;
        }
        .star-active {
          color: #f1c40f;
          text-shadow: 0 0 8px #f39c12;
          animation: starPulse 0.75s infinite alternate;
        }
        @keyframes starPulse {
          from { transform: scale(1.0); }
          to { transform: scale(1.18); }
        }

        #radar-canvas {
          position: relative;
          flex-shrink: 0;
          width: 82px; height: 82px;
          border-radius: 50%;
          background: rgba(10, 15, 24, 0.94);
          border: 2px solid #00adb5;
          box-shadow: 0 4px 16px rgba(0,0,0,0.65);
        }
        .icon-stack {
          display: flex;
          flex-direction: column;
          gap: 5px;
        }
        .mini-btn {
          background: rgba(14, 18, 26, 0.88);
          border: 1px solid rgba(255, 255, 255, 0.22);
          color: #fff;
          border-radius: 50%;
          width: 32px; height: 32px;
          font-size: 15px;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 3px 10px rgba(0,0,0,0.45);
        }

        /* Toast & Interact Prompt */
        #hud-toast {
          position: absolute;
          top: 66px;
          left: 50%;
          transform: translate(-50%, -8px);
          background: rgba(12, 16, 26, 0.9);
          border: 1px solid #00adb5;
          border-radius: 18px;
          padding: 5px 14px;
          font-size: 12px;
          font-weight: 800;
          letter-spacing: 0.4px;
          opacity: 0;
          transition: opacity 0.25s, transform 0.25s;
          pointer-events: none;
          white-space: nowrap;
        }
        #interact-prompt {
          position: absolute;
          bottom: 112px;
          left: 50%;
          transform: translateX(-50%);
          background: rgba(12, 18, 28, 0.88);
          border: 1px solid rgba(250, 204, 21, 0.65);
          color: #fef08a;
          border-radius: 16px;
          padding: 5px 14px;
          font-size: 11px;
          font-weight: 800;
          display: none;
          pointer-events: none;
          box-shadow: 0 4px 14px rgba(0,0,0,0.5);
        }

        /* Virtual Joystick */
        #joystick-zone {
          position: absolute;
          bottom: 20px; left: 20px;
          width: 130px; height: 130px;
          pointer-events: auto;
        }
        #joystick-base {
          position: absolute;
          width: 110px; height: 110px;
          left: 10px; top: 10px;
          background: rgba(255, 255, 255, 0.08);
          border: 2px solid rgba(255, 255, 255, 0.26);
          border-radius: 50%;
        }
        #joystick-thumb {
          position: absolute;
          width: 48px; height: 48px;
          background: rgba(0, 173, 181, 0.85);
          border: 2px solid #ffffff;
          border-radius: 50%;
          box-shadow: 0 0 10px rgba(0, 173, 181, 0.8);
          left: 31px; top: 31px;
        }

        /* Action Buttons */
        .action-buttons {
          position: absolute;
          bottom: 20px; right: 20px;
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          gap: 10px;
          pointer-events: auto;
        }
        .action-row { display: flex; gap: 10px; align-items: center; }
        .touch-btn {
          width: 62px; height: 62px;
          border-radius: 50%;
          background: rgba(14, 20, 30, 0.85);
          border: 2px solid rgba(255, 255, 255, 0.35);
          color: #ffffff;
          font-size: 20px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          backdrop-filter: blur(4px);
          box-shadow: 0 4px 12px rgba(0,0,0,0.5);
          transition: transform 0.08s, background 0.08s;
        }
        .touch-btn:active { transform: scale(0.92); background: rgba(0, 173, 181, 0.8); }
        .btn-shoot {
          width: 74px; height: 74px;
          background: rgba(231, 76, 60, 0.88);
          border-color: #ff7675;
          font-size: 26px;
        }
        .btn-label { font-size: 9px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.4px; margin-top: -1px; }

        #driving-controls, #plane-touch-controls { display: none; gap: 10px; align-items: center; }
        .btn-gas { background: rgba(46, 204, 113, 0.85); border-color: #55efc4; }
        .btn-nitro { background: rgba(230, 126, 34, 0.85); border-color: #f39c12; }

        #crosshair {
          position: absolute;
          top: 50%; left: 50%;
          transform: translate(-50%, -50%);
          width: 18px; height: 18px;
          pointer-events: none;
          opacity: 0.72;
        }
        #crosshair::before, #crosshair::after { content: ''; position: absolute; background: #00e5ff; }
        #crosshair::before { top: 8px; left: 0; width: 18px; height: 2px; }
        #crosshair::after { top: 0; left: 8px; width: 2px; height: 18px; }

        #death-modal {
          position: absolute;
          top: 0; left: 0; width: 100%; height: 100%;
          background: rgba(110, 10, 10, 0.86);
          display: none;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          pointer-events: auto;
          backdrop-filter: blur(8px);
        }
        .death-title {
          font-size: 50px; font-weight: 900; letter-spacing: 4px;
          text-transform: uppercase; color: #ffffff;
          text-shadow: 0 4px 16px rgba(0,0,0,0.8);
          margin-bottom: 20px;
        }
        .respawn-btn {
          background: #2ecc71; color: #ffffff; border: none;
          padding: 14px 34px; font-size: 18px; font-weight: 900;
          border-radius: 30px; cursor: pointer;
          box-shadow: 0 4px 16px rgba(46, 204, 113, 0.6);
        }
      </style>

      <div class="top-hud">
        <div class="left-hud">
          <div id="weapon-btn" class="weapon-badge" title="Switch Weapon (E or 1-0)">
            <span id="weapon-icon">🔫</span>
            <span id="weapon-name">9mm Pistol</span>
            <span id="ammo-count">96</span>
          </div>
          <div id="district-pill" class="district-pill">Downtown Core</div>
          <div id="vehicle-hud" class="vehicle-hud">
            <div class="veh-top">
              <span id="veh-name" class="veh-name">Apex GT</span>
              <span id="veh-speed" class="veh-speed">0 KM/H</span>
            </div>
            <div class="veh-bars">
              <div class="veh-bar-row"><span>NOS</span><div class="veh-bar-bg"><div id="nitro-bar" class="nitro-fill"></div></div></div>
              <div class="veh-bar-row"><span>CAR</span><div class="veh-bar-bg"><div id="veh-hp-bar" class="veh-hp-fill"></div></div></div>
            </div>
          </div>
        </div>

        <div class="top-right-group">
          <div class="player-status">
            <div class="bar-container">
              <span class="bar-label">HP</span>
              <div class="bar-bg"><div id="health-bar" class="bar-fill health-fill"></div></div>
            </div>
            <div class="bar-container">
              <span class="bar-label">ARM</span>
              <div class="bar-bg"><div id="armor-bar" class="bar-fill armor-fill"></div></div>
            </div>
            <div class="cash-stars">
              <span id="cash-display" class="cash-text">$500</span>
              <div id="stars-container" class="wanted-stars">
                <span>★</span><span>★</span><span>★</span><span>★</span><span>★</span>
              </div>
            </div>
          </div>
          <canvas id="radar-canvas" width="82" height="82"></canvas>
          <div class="icon-stack">
            <button id="mute-btn" class="mini-btn" title="Toggle Sound">🔊</button>
            <button id="time-btn" class="mini-btn" title="Cycle Time of Day (T)">☀️</button>
          </div>
        </div>
      </div>

      <div id="hud-toast"></div>
      <div id="interact-prompt"></div>
      <div id="crosshair"></div>

      <div id="joystick-zone">
        <div id="joystick-base"><div id="joystick-thumb"></div></div>
      </div>

      <div class="action-buttons">
        <div id="driving-controls" class="action-row">
          <button id="btn-nitro" class="touch-btn btn-nitro"><span>🔥</span><span class="btn-label">NITRO</span></button>
          <button id="btn-horn" class="touch-btn"><span>📢</span><span class="btn-label">HORN</span></button>
          <button id="btn-brake" class="touch-btn"><span>▼</span><span class="btn-label">BRAKE</span></button>
          <button id="btn-gas" class="touch-btn btn-gas"><span>▲</span><span class="btn-label">GAS</span></button>
        </div>

        <div id="plane-touch-controls" class="action-row">
          <button id="btn-throttle-up" class="touch-btn"><span>▲</span><span class="btn-label">GAS</span></button>
          <button id="btn-throttle-down" class="touch-btn"><span>▼</span><span class="btn-label">BRAKE</span></button>
          <button id="btn-pitch-up" class="touch-btn"><span>⤹</span><span class="btn-label">CLIMB</span></button>
          <button id="btn-pitch-down" class="touch-btn"><span>⤸</span><span class="btn-label">DIVE</span></button>
          <button id="btn-bomb" class="touch-btn"><span>💣</span><span class="btn-label">BOMB</span></button>
        </div>

        <div class="action-row">
          <button id="btn-cam" class="touch-btn" title="Switch Camera (C)"><span>📷</span><span class="btn-label">VIEW</span></button>
          <button id="btn-vehicle" class="touch-btn" title="Enter/Exit Vehicle (F)">
            <span id="vehicle-btn-icon">🚗</span>
            <span id="vehicle-btn-label" class="btn-label">ENTER</span>
          </button>
          <button id="btn-handbrake" class="touch-btn" title="Sprint / Drift">
            <span>⚡</span>
            <span id="sprint-btn-label" class="btn-label">SPRINT</span>
          </button>
          <button id="btn-shoot" class="touch-btn btn-shoot" title="Fire / Attack">
            <span>🎯</span>
            <span class="btn-label">ATTACK</span>
          </button>
        </div>
      </div>

      <div id="death-modal">
        <div class="death-title">WASTED</div>
        <button id="respawn-btn" class="respawn-btn">RESPAWN</button>
      </div>
    `;
    document.body.appendChild(hudContainer);

    this.healthBar = document.getElementById('health-bar');
    this.armorBar = document.getElementById('armor-bar');
    this.cashDisplay = document.getElementById('cash-display');
    this.starsContainer = document.getElementById('stars-container');
    this.weaponBtn = document.getElementById('weapon-btn');
    this.weaponName = document.getElementById('weapon-name');
    this.weaponIcon = document.getElementById('weapon-icon');
    this.ammoCount = document.getElementById('ammo-count');
    this.districtPill = document.getElementById('district-pill');
    this.vehicleHud = document.getElementById('vehicle-hud');
    this.vehName = document.getElementById('veh-name');
    this.vehSpeed = document.getElementById('veh-speed');
    this.nitroBar = document.getElementById('nitro-bar');
    this.vehHpBar = document.getElementById('veh-hp-bar');
    this.radarCanvas = document.getElementById('radar-canvas');
    this.radarCtx = this.radarCanvas?.getContext('2d');
    this.muteBtn = document.getElementById('mute-btn');
    this.timeBtn = document.getElementById('time-btn');
    this.toastEl = document.getElementById('hud-toast');
    this.interactPrompt = document.getElementById('interact-prompt');
    this.deathModal = document.getElementById('death-modal');
    this.respawnBtn = document.getElementById('respawn-btn');
    this.vehicleBtn = document.getElementById('btn-vehicle');
    this.vehicleBtnIcon = document.getElementById('vehicle-btn-icon');
    this.vehicleBtnLabel = document.getElementById('vehicle-btn-label');
    this.sprintBtnLabel = document.getElementById('sprint-btn-label');
    this.shootBtn = document.getElementById('btn-shoot');
    this.handbrakeBtn = document.getElementById('btn-handbrake');
    this.camBtn = document.getElementById('btn-cam');
    this.drivingControls = document.getElementById('driving-controls');
    this.planeControls = document.getElementById('plane-touch-controls');
    this.crosshair = document.getElementById('crosshair');

    this.joystickZone = document.getElementById('joystick-zone');
    this.joystickBase = document.getElementById('joystick-base');
    this.joystickThumb = document.getElementById('joystick-thumb');
  }

  bindEvents() {
    // Virtual Joystick
    this.joystickZone.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const touch = e.changedTouches[0];
      this.joystick.active = true;
      this.joystick.touchId = touch.identifier;
      const rect = this.joystickBase.getBoundingClientRect();
      this.joystick.startX = rect.left + rect.width / 2;
      this.joystick.startY = rect.top + rect.height / 2;
    }, { passive: false });

    window.addEventListener('touchmove', (e) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        const touch = e.changedTouches[i];
        if (this.joystick.active && touch.identifier === this.joystick.touchId) {
          const dx = touch.clientX - this.joystick.startX;
          const dy = touch.clientY - this.joystick.startY;
          const dist = Math.hypot(dx, dy);
          const angle = Math.atan2(dy, dx);
          const clamped = Math.min(dist, this.joystick.maxDist);

          this.touchInput.moveX = Math.cos(angle) * (clamped / this.joystick.maxDist);
          this.touchInput.moveZ = Math.sin(angle) * (clamped / this.joystick.maxDist);
          this.syncInputs();

          this.joystickThumb.style.transform = `translate(${Math.cos(angle) * clamped}px, ${Math.sin(angle) * clamped}px)`;
        } else if (this.cameraTouch.active && touch.identifier === this.cameraTouch.touchId) {
          const deltaX = touch.clientX - this.cameraTouch.lastX;
          const deltaY = touch.clientY - this.cameraTouch.lastY;
          this.cameraTouch.lastX = touch.clientX;
          this.cameraTouch.lastY = touch.clientY;
          this.game.rotateCamera(-deltaX * 0.008, -deltaY * 0.005);
        }
      }
    }, { passive: false });

    const endTouch = (e) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        const touch = e.changedTouches[i];
        if (this.joystick.active && touch.identifier === this.joystick.touchId) {
          this.joystick.active = false;
          this.joystick.touchId = null;
          this.touchInput.moveX = 0;
          this.touchInput.moveZ = 0;
          this.syncInputs();
          this.joystickThumb.style.transform = 'translate(0px, 0px)';
        }
        if (this.cameraTouch.active && touch.identifier === this.cameraTouch.touchId) {
          this.cameraTouch.active = false;
          this.cameraTouch.touchId = null;
        }
      }
    };
    window.addEventListener('touchend', endTouch);
    window.addEventListener('touchcancel', endTouch);

    window.addEventListener('touchstart', (e) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        const touch = e.changedTouches[i];
        if (touch.clientX > window.innerWidth * 0.35 && !this.cameraTouch.active) {
          const target = document.elementFromPoint(touch.clientX, touch.clientY);
          if (!target || !target.closest('.action-buttons, .top-hud, #death-modal')) {
            this.cameraTouch.active = true;
            this.cameraTouch.touchId = touch.identifier;
            this.cameraTouch.lastX = touch.clientX;
            this.cameraTouch.lastY = touch.clientY;
          }
        }
      }
    });

    const bindBtn = (btn, onPress, onRelease) => {
      if (!btn) return;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        onPress();
        this.syncInputs();
      });
      const rel = (e) => {
        e.preventDefault();
        if (onRelease) {
          onRelease();
          this.syncInputs();
        }
      };
      btn.addEventListener('pointerup', rel);
      btn.addEventListener('pointerleave', () => {
        if (onRelease) {
          onRelease();
          this.syncInputs();
        }
      });
    };

    bindBtn(this.shootBtn, () => { this.touchInput.shoot = true; this.touchInput.planeFire = true; }, () => { this.touchInput.shoot = false; this.touchInput.planeFire = false; });
    bindBtn(this.handbrakeBtn, () => { this.touchInput.handbrake = true; this.touchInput.sprint = true; }, () => { this.touchInput.handbrake = false; this.touchInput.sprint = false; });
    bindBtn(this.vehicleBtn, () => this.game.toggleVehicleEntry());
    bindBtn(this.camBtn, () => this.game.toggleCameraView());
    bindBtn(this.weaponBtn, () => this.game.player.switchWeapon());

    bindBtn(this.muteBtn, () => {
      const isMuted = soundManager.toggleMute();
      this.muteBtn.textContent = isMuted ? '🔇' : '🔊';
    });

    bindBtn(this.timeBtn, () => {
      const mode = this.game.cycleTimeOfDay();
      const icons = { day: '☀️', sunset: '🌅', night: '🌙', auto: '🔄' };
      this.timeBtn.textContent = icons[mode] || '☀️';
    });

    bindBtn(this.respawnBtn, () => {
      this.game.respawnPlayer();
      this.deathModal.style.display = 'none';
    });

    // Dedicated Driving Buttons
    bindBtn(document.getElementById('btn-gas'), () => (this.touchInput.driveThrottle = 1.0), () => (this.touchInput.driveThrottle = 0));
    bindBtn(document.getElementById('btn-brake'), () => (this.touchInput.driveThrottle = -1.0), () => (this.touchInput.driveThrottle = 0));
    bindBtn(document.getElementById('btn-nitro'), () => (this.touchInput.nitro = true), () => (this.touchInput.nitro = false));
    bindBtn(document.getElementById('btn-horn'), () => soundManager.playHorn());

    // Airplane Touch Controls
    bindBtn(document.getElementById('btn-throttle-up'), () => (this.touchInput.planeThrottleUp = true), () => (this.touchInput.planeThrottleUp = false));
    bindBtn(document.getElementById('btn-throttle-down'), () => (this.touchInput.planeThrottleDown = true), () => (this.touchInput.planeThrottleDown = false));
    bindBtn(document.getElementById('btn-pitch-up'), () => (this.touchInput.planePitch = -1), () => (this.touchInput.planePitch = 0));
    bindBtn(document.getElementById('btn-pitch-down'), () => (this.touchInput.planePitch = 1), () => (this.touchInput.planePitch = 0));
    bindBtn(document.getElementById('btn-bomb'), () => {
      this.touchInput.planeBomb = true;
      setTimeout(() => { this.touchInput.planeBomb = false; this.syncInputs(); }, 220);
    });

    // Desktop Keyboard (clean Set tracking — zero sticky keys!)
    window.addEventListener('keydown', (e) => {
      if (e.repeat && ['KeyF', 'Enter', 'KeyC', 'KeyV', 'KeyE', 'KeyT', 'KeyH'].includes(e.code)) return;
      this.keysDown.add(e.code);

      if (e.code === 'KeyF' || e.code === 'Enter') {
        this.game.toggleVehicleEntry();
      } else if (e.code === 'KeyC' || e.code === 'KeyV') {
        this.game.toggleCameraView();
      } else if (e.code === 'KeyE') {
        this.game.player.switchWeapon();
      } else if (e.code === 'KeyT') {
        const mode = this.game.cycleTimeOfDay();
        const icons = { day: '☀️', sunset: '🌅', night: '🌙', auto: '🔄' };
        this.timeBtn.textContent = icons[mode] || '☀️';
      } else if (e.code === 'KeyH') {
        soundManager.playHorn();
      } else if (/^Digit[0-9]$/.test(e.code)) {
        const digit = parseInt(e.code.replace('Digit', ''), 10);
        this.game.player.switchWeapon(digit === 0 ? 9 : digit - 1);
      }
      this.syncInputs();
    });

    window.addEventListener('keyup', (e) => {
      this.keysDown.delete(e.code);
      this.syncInputs();
    });

    window.addEventListener('blur', () => {
      this.keysDown.clear();
      this.mouseFire = false;
      this.syncInputs();
    });

    // Mouse Look & Fire (ignores clicks on HUD buttons!)
    let isDraggingCam = false;
    window.addEventListener('mousedown', (e) => {
      if (e.target.closest('#hud-container button, .weapon-badge, #joystick-zone, #death-modal')) return;
      if (e.button === 0) {
        this.mouseFire = true;
        isDraggingCam = true;
        this.syncInputs();
      } else if (e.button === 2) {
        isDraggingCam = true;
      }
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) {
        this.mouseFire = false;
        this.syncInputs();
      }
      isDraggingCam = false;
    });
    window.addEventListener('mousemove', (e) => {
      if (isDraggingCam) {
        this.game.rotateCamera(-e.movementX * 0.005, -e.movementY * 0.003);
      }
    });
    window.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  updateHUD(player) {
    this.healthBar.style.width = `${Math.max(0, (player.health / player.maxHealth) * 100)}%`;
    this.armorBar.style.width = `${Math.max(0, (player.armor / player.maxArmor) * 100)}%`;
    this.cashDisplay.textContent = `$${player.cash}`;

    if (this.districtPill && this.game.currentDistrict) {
      this.districtPill.textContent = this.game.currentDistrict;
    }

    const stars = this.starsContainer.children;
    for (let i = 0; i < 5; i++) {
      stars[i].className = i < player.wantedLevel ? 'star-active' : '';
    }

    const wep = player.getCurrentWeapon();
    if (wep) {
      this.weaponName.textContent = wep.name;
      this.ammoCount.textContent = wep.ammo === Infinity ? '∞' : wep.ammo;
      const icons = {
        fists: '👊', bat: '🏏', pistol: '🔫', dual_smg: '⚡', shotgun: '💥',
        rifle: '🎯', sniper: '🔭', minigun: '🌪️', rpg: '🚀', grenade: '💣'
      };
      this.weaponIcon.textContent = icons[wep.id] || '🔫';
    }

    // Mode-specific HUD & controls
    if (player.state === 'in_car' && player.currentVehicle) {
      const car = player.currentVehicle;
      this.vehicleBtnIcon.textContent = '🚪';
      this.vehicleBtnLabel.textContent = 'EXIT';
      this.sprintBtnLabel.textContent = 'DRIFT';
      this.vehicleHud.style.display = 'flex';
      this.vehName.textContent = car.specs.name;
      this.vehSpeed.textContent = `${Math.round(Math.abs(car.speed) * 3.6)} KM/H${car.isBoosting ? ' 🔥' : ''}`;
      this.nitroBar.style.width = `${Math.max(0, (car.nitro / car.maxNitro) * 100)}%`;
      this.vehHpBar.style.width = `${Math.max(0, (car.health / car.maxHealth) * 100)}%`;
      this.drivingControls.style.display = 'flex';
      this.planeControls.style.display = 'none';
      this.crosshair.style.opacity = '0.25';
      this.interactPrompt.style.display = 'none';
    } else if (player.state === 'in_plane' && player.currentVehicle) {
      const plane = player.currentVehicle;
      this.vehicleBtnIcon.textContent = '🪂';
      this.vehicleBtnLabel.textContent = 'EJECT';
      this.sprintBtnLabel.textContent = 'BOOST';
      this.vehicleHud.style.display = 'flex';
      this.vehName.textContent = plane.specs.name;
      this.vehSpeed.textContent = `${Math.round(Math.abs(plane.speed) * 3.6)} KM/H · ${Math.round(plane.position.y)}M`;
      this.nitroBar.style.width = `${Math.round(plane.throttle * 100)}%`;
      this.vehHpBar.style.width = `${Math.max(0, (plane.health / plane.maxHealth) * 100)}%`;
      this.drivingControls.style.display = 'none';
      this.planeControls.style.display = 'flex';
      this.crosshair.style.opacity = '0.85';
      this.interactPrompt.style.display = 'none';
    } else {
      this.vehicleBtnIcon.textContent = '🚗';
      this.vehicleBtnLabel.textContent = 'ENTER';
      this.sprintBtnLabel.textContent = 'SPRINT';
      this.vehicleHud.style.display = 'none';
      this.drivingControls.style.display = 'none';
      this.planeControls.style.display = 'none';
      this.crosshair.style.opacity = '0.72';

      // Show vehicle entry prompt when standing next to a car or plane
      const near = this.game.getNearestInteractable();
      if (near && !player.isDead) {
        this.interactPrompt.style.display = 'block';
        this.interactPrompt.textContent = `Press F / 🚗 to enter ${near.name}`;
      } else {
        this.interactPrompt.style.display = 'none';
      }
    }

    if (player.isDead) {
      this.deathModal.style.display = 'flex';
    }

    this.renderMinimap(player);
  }

  renderMinimap(player) {
    if (!this.radarCtx || !this.radarCanvas) return;
    const ctx = this.radarCtx;
    const w = this.radarCanvas.width;
    const h = this.radarCanvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const range = 210;
    const scale = (cx - 4) / range;

    ctx.clearRect(0, 0, w, h);

    // Clip to circular radar dish
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, cx - 2, 0, Math.PI * 2);
    ctx.clip();

    // Base city background
    ctx.fillStyle = '#0d1420';
    ctx.fillRect(0, 0, w, h);

    const toRadar = (wx, wz) => ({
      x: cx + (wx - player.position.x) * scale,
      y: cy + (wz - player.position.z) * scale
    });

    // Draw Central Park green zone
    const parkTL = toRadar(10, 10);
    ctx.fillStyle = 'rgba(46, 160, 67, 0.45)';
    ctx.fillRect(parkTL.x, parkTL.y, 180 * scale, 80 * scale);

    // Draw Airport tarmac & runway
    const airTL = toRadar(-485, 115);
    ctx.fillStyle = 'rgba(71, 85, 105, 0.55)';
    ctx.fillRect(airTL.x, airTL.y, 370 * scale, 370 * scale);
    const rwTL = toRadar(-238, 130);
    ctx.fillStyle = 'rgba(226, 232, 240, 0.45)';
    ctx.fillRect(rwTL.x, rwTL.y, 36 * scale, 340 * scale);

    // Draw City Road Grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = Math.max(1.5, 20 * scale);
    const coords = this.game.city?.roadCoords || [];
    for (let i = 0; i < coords.length; i++) {
      const r = coords[i];
      // Horizontal road
      const hStart = r > 100 ? -100 : -500;
      const p1 = toRadar(hStart, r);
      const p2 = toRadar(500, r);
      ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();

      // Vertical road
      const vEnd = r < -100 ? 100 : 500;
      const v1 = toRadar(r, -500);
      const v2 = toRadar(r, vEnd);
      ctx.beginPath(); ctx.moveTo(v1.x, v1.y); ctx.lineTo(v2.x, v2.y); ctx.stroke();
    }

    // Draw Pickups (Health/Armor)
    const pickups = this.game.npcManager?.pickups || [];
    for (let i = 0; i < pickups.length; i++) {
      const pk = pickups[i];
      if (pk.type === 'health' || pk.type === 'armor') {
        const p = toRadar(pk.mesh.position.x, pk.mesh.position.z);
        ctx.fillStyle = pk.type === 'health' ? '#22c55e' : '#38bdf8';
        ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
      }
    }

    // Draw All Vehicles (civilian + flashing police cruisers!)
    const flashBlue = Math.floor(performance.now() / 220) % 2 === 0;
    const allCars = this.game.getAllVehicles();
    for (let i = 0; i < allCars.length; i++) {
      const v = allCars[i];
      if (v.isDestroyed || v.isDrivenByPlayer) continue;
      const p = toRadar(v.position.x, v.position.z);
      if (v.isPolice) {
        ctx.fillStyle = flashBlue ? '#3b82f6' : '#ef4444';
        ctx.fillRect(p.x - 2.5, p.y - 2.5, 5, 5);
      } else {
        ctx.fillStyle = v.isParked ? '#facc15' : '#60a5fa';
        ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
      }
    }

    // Draw Airplanes
    const planes = this.game.airplanes || [];
    for (let i = 0; i < planes.length; i++) {
      const a = planes[i];
      if (a.isDestroyed) continue;
      const p = toRadar(a.position.x, a.position.z);
      ctx.fillStyle = '#00ffff';
      ctx.beginPath(); ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2); ctx.fill();
    }

    // Draw Police Officers
    const cops = this.game.policeSystem?.policeOfficers || [];
    for (let i = 0; i < cops.length; i++) {
      const cop = cops[i];
      if (cop.isDead) continue;
      const p = toRadar(cop.position.x, cop.position.z);
      ctx.fillStyle = '#ff1744';
      ctx.beginPath(); ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2); ctx.fill();
    }

    // Player Direction Arrow (FIXED: -player.rotation matches world +X/+Z!)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-player.rotation);
    ctx.fillStyle = '#2ecc71';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.lineTo(-4, -4.5);
    ctx.lineTo(4, -4.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();

    // Radar Rim
    ctx.strokeStyle = '#00adb5';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, cx - 1.5, 0, Math.PI * 2);
    ctx.stroke();
  }
}

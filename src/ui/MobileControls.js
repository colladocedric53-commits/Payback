import { soundManager } from '../audio/SoundManager.js';

export class MobileControls {
  constructor(game) {
    this.game = game;

    // Input state
    this.input = {
      moveX: 0,
      moveZ: 0,
      sprint: false,
      handbrake: false,
      shoot: false,
      enterVehicle: false,
      aimAngle: undefined,
      isAiming: false,
      planePitch: 0,
      planeThrottleUp: false,
      planeThrottleDown: false,
      planeFire: false,
      planeBomb: false
    };

    // Virtual Joystick state
    this.joystick = {
      active: false,
      touchId: null,
      startX: 0,
      startY: 0,
      currX: 0,
      currY: 0,
      maxDist: 50
    };

    // Camera swipe state
    this.cameraTouch = {
      active: false,
      touchId: null,
      lastX: 0,
      lastY: 0
    };

    this.createDOM();
    this.bindEvents();
  }

  createDOM() {
    // Inject mobile HUD & touch controls stylesheet and elements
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

        /* Top Bar: Health, Armor, Cash, Stars, Minimap */
        .top-hud {
          position: absolute;
          top: 12px; left: 14px; right: 14px;
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          pointer-events: auto;
        }
        .player-status {
          display: flex;
          flex-direction: column;
          gap: 6px;
          background: rgba(16, 20, 28, 0.85);
          padding: 10px 14px;
          border-radius: 10px;
          border: 1px solid rgba(255, 255, 255, 0.15);
          backdrop-filter: blur(4px);
          box-shadow: 0 4px 12px rgba(0,0,0,0.5);
        }
        .bar-container {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 13px;
          font-weight: 700;
        }
        .bar-label { width: 44px; text-transform: uppercase; letter-spacing: 0.5px; }
        .bar-bg {
          width: 140px; height: 12px;
          background: rgba(255, 255, 255, 0.15);
          border-radius: 6px;
          overflow: hidden;
        }
        .bar-fill {
          height: 100%;
          width: 100%;
          transition: width 0.2s ease-out;
          border-radius: 6px;
        }
        .health-fill { background: linear-gradient(90deg, #e74c3c, #2ecc71); }
        .armor-fill { background: linear-gradient(90deg, #2980b9, #3498db); }

        .cash-stars {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-top: 4px;
        }
        .cash-text {
          color: #2ecc71;
          font-size: 20px;
          font-weight: 800;
          text-shadow: 0 2px 4px rgba(0,0,0,0.8);
        }
        .wanted-stars {
          display: flex;
          gap: 2px;
          font-size: 18px;
          color: #555555;
        }
        .star-active {
          color: #f1c40f;
          text-shadow: 0 0 8px #f39c12;
          animation: starPulse 0.8s infinite alternate;
        }
        @keyframes starPulse {
          from { transform: scale(1.0); }
          to { transform: scale(1.15); }
        }

        /* Top Right: Minimap and Audio */
        .top-right-group {
          display: flex;
          align-items: flex-start;
          gap: 10px;
        }
        #radar-canvas {
          width: 110px; height: 110px;
          border-radius: 50%;
          background: rgba(14, 18, 24, 0.88);
          border: 2px solid #00adb5;
          box-shadow: 0 4px 14px rgba(0,0,0,0.6);
        }
        .audio-btn {
          background: rgba(16, 20, 28, 0.85);
          border: 1px solid rgba(255, 255, 255, 0.2);
          color: #fff;
          border-radius: 50%;
          width: 40px; height: 40px;
          font-size: 18px;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        /* Weapon & Speedometer Center HUD */
        .center-hud {
          position: absolute;
          top: 14px;
          left: 50%;
          transform: translateX(-50%);
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 4px;
          pointer-events: auto;
        }
        .weapon-badge {
          background: rgba(16, 20, 28, 0.85);
          padding: 6px 14px;
          border-radius: 20px;
          border: 1px solid rgba(255, 255, 255, 0.2);
          font-size: 14px;
          font-weight: 700;
          display: flex;
          gap: 8px;
          align-items: center;
          cursor: pointer;
        }
        .speedometer {
          background: rgba(231, 76, 60, 0.85);
          padding: 4px 12px;
          border-radius: 12px;
          font-size: 13px;
          font-weight: 800;
          display: none;
        }

        /* Touch Virtual Joystick */
        #joystick-zone {
          position: absolute;
          bottom: 20px;
          left: 20px;
          width: 140px;
          height: 140px;
          pointer-events: auto;
        }
        #joystick-base {
          position: absolute;
          width: 120px; height: 120px;
          left: 10px; top: 10px;
          background: rgba(255, 255, 255, 0.12);
          border: 2px solid rgba(255, 255, 255, 0.3);
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        #joystick-thumb {
          position: absolute;
          width: 52px; height: 52px;
          background: rgba(0, 173, 181, 0.85);
          border: 2px solid #ffffff;
          border-radius: 50%;
          box-shadow: 0 0 10px rgba(0, 173, 181, 0.8);
          left: 34px; top: 34px;
          transform: translate(0, 0);
        }

        /* Touch Action Buttons (Right Hand) */
        .action-buttons {
          position: absolute;
          bottom: 24px;
          right: 20px;
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          gap: 12px;
          pointer-events: auto;
        }
        .action-row {
          display: flex;
          gap: 12px;
          align-items: center;
        }
        .touch-btn {
          width: 68px;
          height: 68px;
          border-radius: 50%;
          background: rgba(16, 22, 32, 0.82);
          border: 2px solid rgba(255, 255, 255, 0.35);
          color: #ffffff;
          font-size: 24px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          backdrop-filter: blur(4px);
          box-shadow: 0 4px 12px rgba(0,0,0,0.5);
          transition: transform 0.08s, background 0.08s;
        }
        .touch-btn:active {
          transform: scale(0.92);
          background: rgba(0, 173, 181, 0.8);
        }
        .btn-shoot {
          width: 82px; height: 82px;
          background: rgba(231, 76, 60, 0.85);
          border-color: #ff7675;
          font-size: 32px;
        }
        .btn-shoot:active {
          background: #d63031;
        }
        .btn-label {
          font-size: 10px;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          margin-top: -2px;
        }

        /* Airplane Touch Overlay */
        #plane-touch-controls {
          display: none;
          gap: 10px;
          align-items: center;
        }

        /* Crosshair */
        #crosshair {
          position: absolute;
          top: 50%; left: 50%;
          transform: translate(-50%, -50%);
          width: 24px; height: 24px;
          pointer-events: none;
          opacity: 0.8;
        }
        #crosshair::before, #crosshair::after {
          content: ''; position: absolute; background: #00adb5;
        }
        #crosshair::before { top: 11px; left: 0; width: 24px; height: 2px; }
        #crosshair::after { top: 0; left: 11px; width: 2px; height: 24px; }

        /* Wasted / Busted Modal */
        #death-modal {
          position: absolute;
          top: 0; left: 0; width: 100%; height: 100%;
          background: rgba(120, 10, 10, 0.85);
          display: none;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          pointer-events: auto;
          backdrop-filter: blur(8px);
        }
        .death-title {
          font-size: 54px;
          font-weight: 900;
          letter-spacing: 4px;
          text-transform: uppercase;
          color: #ffffff;
          text-shadow: 0 4px 16px rgba(0,0,0,0.8);
          margin-bottom: 20px;
        }
        .respawn-btn {
          background: #2ecc71;
          color: #ffffff;
          border: none;
          padding: 14px 36px;
          font-size: 20px;
          font-weight: 800;
          border-radius: 30px;
          cursor: pointer;
          box-shadow: 0 4px 16px rgba(46, 204, 113, 0.6);
        }

        /* Controls Help Banner (Dismissible) */
        #help-banner {
          position: absolute;
          bottom: 12px;
          left: 50%;
          transform: translateX(-50%);
          background: rgba(16, 20, 28, 0.85);
          padding: 6px 16px;
          border-radius: 12px;
          border: 1px solid rgba(255, 255, 255, 0.2);
          font-size: 11px;
          color: #a4abb5;
          text-align: center;
          pointer-events: auto;
          cursor: pointer;
        }
      </style>

      <div class="top-hud">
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
            <span id="cash-display" class="cash-text">$350</span>
            <div id="stars-container" class="wanted-stars">
              <span>★</span><span>★</span><span>★</span><span>★</span><span>★</span>
            </div>
          </div>
        </div>

        <div class="center-hud">
          <div id="weapon-btn" class="weapon-badge">
            <span id="weapon-icon">🔫</span>
            <span id="weapon-name">Pistol</span>
            <span id="ammo-count">96</span>
          </div>
          <div id="speedo" class="speedometer">0 KM/H</div>
        </div>

        <div class="top-right-group">
          <canvas id="radar-canvas" width="120" height="120"></canvas>
          <button id="mute-btn" class="audio-btn" title="Toggle Sound">🔊</button>
        </div>
      </div>

      <div id="crosshair"></div>

      <!-- Touch Virtual Joystick -->
      <div id="joystick-zone">
        <div id="joystick-base">
          <div id="joystick-thumb"></div>
        </div>
      </div>

      <!-- Touch Action Buttons -->
      <div class="action-buttons">
        <div id="plane-touch-controls" class="action-row">
          <button id="btn-throttle-up" class="touch-btn"><span>▲</span><span class="btn-label">GAS</span></button>
          <button id="btn-throttle-down" class="touch-btn"><span>▼</span><span class="btn-label">BRAKE</span></button>
          <button id="btn-pitch-up" class="touch-btn"><span>⤹</span><span class="btn-label">CLIMB</span></button>
          <button id="btn-pitch-down" class="touch-btn"><span>⤸</span><span class="btn-label">DIVE</span></button>
          <button id="btn-bomb" class="touch-btn"><span>💣</span><span class="btn-label">BOMB</span></button>
        </div>

        <div class="action-row">
          <button id="btn-vehicle" class="touch-btn" title="Enter/Exit Car or Plane">
            <span id="vehicle-btn-icon">🚗</span>
            <span class="btn-label">ENTER</span>
          </button>
          <button id="btn-handbrake" class="touch-btn" title="Handbrake / Sprint">
            <span>⚡</span>
            <span class="btn-label">DRIFT</span>
          </button>
          <button id="btn-shoot" class="touch-btn btn-shoot" title="Fire Weapon">
            <span>🎯</span>
            <span class="btn-label">FIRE</span>
          </button>
        </div>
      </div>

      <!-- Wasted / Busted Screen -->
      <div id="death-modal">
        <div class="death-title" id="death-title">WASTED</div>
        <button id="respawn-btn" class="respawn-btn">RESPAWN</button>
      </div>

      <!-- Help Instructions -->
      <div id="help-banner" title="Click to hide">
        WASD/Stick: Move • Right Touch/Mouse: Aim • Space/Fire: Shoot • F/Car: Enter • E: Weapon
      </div>
    `;
    document.body.appendChild(hudContainer);

    // Cache elements
    this.healthBar = document.getElementById('health-bar');
    this.armorBar = document.getElementById('armor-bar');
    this.cashDisplay = document.getElementById('cash-display');
    this.starsContainer = document.getElementById('stars-container');
    this.weaponBtn = document.getElementById('weapon-btn');
    this.weaponName = document.getElementById('weapon-name');
    this.weaponIcon = document.getElementById('weapon-icon');
    this.ammoCount = document.getElementById('ammo-count');
    this.speedo = document.getElementById('speedo');
    this.radarCanvas = document.getElementById('radar-canvas');
    this.radarCtx = this.radarCanvas.getContext('2d');
    this.muteBtn = document.getElementById('mute-btn');
    this.deathModal = document.getElementById('death-modal');
    this.respawnBtn = document.getElementById('respawn-btn');
    this.vehicleBtn = document.getElementById('btn-vehicle');
    this.vehicleBtnIcon = document.getElementById('vehicle-btn-icon');
    this.shootBtn = document.getElementById('btn-shoot');
    this.handbrakeBtn = document.getElementById('btn-handbrake');
    this.planeControls = document.getElementById('plane-touch-controls');

    this.joystickZone = document.getElementById('joystick-zone');
    this.joystickBase = document.getElementById('joystick-base');
    this.joystickThumb = document.getElementById('joystick-thumb');

    document.getElementById('help-banner').onclick = (e) => (e.target.style.display = 'none');
  }

  bindEvents() {
    // 1. Virtual Joystick Touch Events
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
          const dist = Math.sqrt(dx * dx + dy * dy);
          const angle = Math.atan2(dy, dx);

          const clampedDist = Math.min(dist, this.joystick.maxDist);
          const moveX = Math.cos(angle) * (clampedDist / this.joystick.maxDist);
          const moveY = Math.sin(angle) * (clampedDist / this.joystick.maxDist);

          this.input.moveX = moveX;
          this.input.moveZ = moveY;

          this.joystickThumb.style.transform = `translate(${Math.cos(angle) * clampedDist}px, ${Math.sin(angle) * clampedDist}px)`;
        } else if (this.cameraTouch.active && touch.identifier === this.cameraTouch.touchId) {
          // Camera swipe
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
          this.input.moveX = 0;
          this.input.moveZ = 0;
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

    // Camera swipe area (Right half of screen)
    window.addEventListener('touchstart', (e) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        const touch = e.changedTouches[i];
        if (touch.clientX > window.innerWidth * 0.4 && !this.cameraTouch.active) {
          // Check target is not an action button
          const target = document.elementFromPoint(touch.clientX, touch.clientY);
          if (!target || !target.closest('.action-buttons, .top-hud')) {
            this.cameraTouch.active = true;
            this.cameraTouch.touchId = touch.identifier;
            this.cameraTouch.lastX = touch.clientX;
            this.cameraTouch.lastY = touch.clientY;
          }
        }
      }
    });

    // Action Buttons
    const bindBtn = (btn, onPress, onRelease) => {
      if (!btn) return;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        onPress();
      });
      btn.addEventListener('pointerup', (e) => {
        e.preventDefault();
        if (onRelease) onRelease();
      });
      btn.addEventListener('pointerleave', (e) => {
        if (onRelease) onRelease();
      });
    };

    bindBtn(this.shootBtn, () => {
      this.input.shoot = true;
      this.input.planeFire = true;
    }, () => {
      this.input.shoot = false;
      this.input.planeFire = false;
    });

    bindBtn(this.handbrakeBtn, () => {
      this.input.handbrake = true;
      this.input.sprint = true;
    }, () => {
      this.input.handbrake = false;
      this.input.sprint = false;
    });

    bindBtn(this.vehicleBtn, () => {
      this.game.toggleVehicleEntry();
    });

    bindBtn(this.weaponBtn, () => {
      this.game.player.switchWeapon();
    });

    bindBtn(this.muteBtn, () => {
      const isMuted = soundManager.toggleMute();
      this.muteBtn.textContent = isMuted ? '🔇' : '🔊';
    });

    bindBtn(this.respawnBtn, () => {
      this.game.respawnPlayer();
      this.deathModal.style.display = 'none';
    });

    // Airplane touch buttons
    bindBtn(document.getElementById('btn-throttle-up'), () => (this.input.planeThrottleUp = true), () => (this.input.planeThrottleUp = false));
    bindBtn(document.getElementById('btn-throttle-down'), () => (this.input.planeThrottleDown = true), () => (this.input.planeThrottleDown = false));
    bindBtn(document.getElementById('btn-pitch-up'), () => (this.input.planePitch = -1), () => (this.input.planePitch = 0));
    bindBtn(document.getElementById('btn-pitch-down'), () => (this.input.planePitch = 1), () => (this.input.planePitch = 0));
    bindBtn(document.getElementById('btn-bomb'), () => { this.input.planeBomb = true; setTimeout(() => (this.input.planeBomb = false), 200); });

    // 2. Keyboard & Mouse Events (Desktop)
    window.addEventListener('keydown', (e) => {
      switch (e.code) {
        case 'KeyW':
        case 'ArrowUp':
          this.input.moveZ = -1;
          this.input.planePitch = 1; // Dive
          break;
        case 'KeyS':
        case 'ArrowDown':
          this.input.moveZ = 1;
          this.input.planePitch = -1; // Climb
          break;
        case 'KeyA':
        case 'ArrowLeft':
          this.input.moveX = -1;
          break;
        case 'KeyD':
        case 'ArrowRight':
          this.input.moveX = 1;
          break;
        case 'ShiftLeft':
        case 'ShiftRight':
          this.input.sprint = true;
          this.input.handbrake = true;
          break;
        case 'Space':
          this.input.shoot = true;
          this.input.planeFire = true;
          this.input.planeBomb = true;
          break;
        case 'KeyF':
        case 'Enter':
          this.game.toggleVehicleEntry();
          break;
        case 'KeyE':
        case 'Digit1':
        case 'Digit2':
        case 'Digit3':
        case 'Digit4':
        case 'Digit5':
          if (e.code === 'KeyE') {
            this.game.player.switchWeapon();
          } else {
            const idx = parseInt(e.code.replace('Digit', '')) - 1;
            this.game.player.switchWeapon(idx);
          }
          break;
        case 'KeyH':
          soundManager.playHorn();
          break;
      }
    });

    window.addEventListener('keyup', (e) => {
      switch (e.code) {
        case 'KeyW':
        case 'KeyS':
        case 'ArrowUp':
        case 'ArrowDown':
          this.input.moveZ = 0;
          this.input.planePitch = 0;
          break;
        case 'KeyA':
        case 'KeyD':
        case 'ArrowLeft':
        case 'ArrowRight':
          this.input.moveX = 0;
          break;
        case 'ShiftLeft':
        case 'ShiftRight':
          this.input.sprint = false;
          this.input.handbrake = false;
          break;
        case 'Space':
          this.input.shoot = false;
          this.input.planeFire = false;
          this.input.planeBomb = false;
          break;
      }
    });

    window.addEventListener('mousedown', (e) => {
      if (e.button === 0) {
        this.input.shoot = true;
      }
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) {
        this.input.shoot = false;
      }
    });

    // Mouse drag camera look
    let isMouseDown = false;
    window.addEventListener('mousedown', (e) => {
      if (e.button === 2 || e.button === 0) isMouseDown = true;
    });
    window.addEventListener('mouseup', () => (isMouseDown = false));
    window.addEventListener('mousemove', (e) => {
      if (isMouseDown && !e.target.closest('#hud-container button')) {
        this.game.rotateCamera(-e.movementX * 0.005, -e.movementY * 0.003);
      }
    });
    window.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  updateHUD(player) {
    // Health & Armor Bars
    this.healthBar.style.width = `${Math.max(0, (player.health / player.maxHealth) * 100)}%`;
    this.armorBar.style.width = `${Math.max(0, (player.armor / player.maxArmor) * 100)}%`;

    // Cash Display
    this.cashDisplay.textContent = `$${player.cash}`;

    // Wanted Level Stars (0 to 5)
    const stars = this.starsContainer.children;
    for (let i = 0; i < 5; i++) {
      if (i < player.wantedLevel) {
        stars[i].className = 'star-active';
      } else {
        stars[i].className = '';
      }
    }

    // Active Weapon
    const wep = player.getCurrentWeapon();
    if (wep) {
      this.weaponName.textContent = wep.name;
      this.ammoCount.textContent = wep.ammo === Infinity ? '∞' : wep.ammo;
      const icons = { fists: '👊', pistol: '🔫', shotgun: '💥', rifle: '⚡', rpg: '🚀' };
      this.weaponIcon.textContent = icons[wep.id] || '🔫';
    }

    // Vehicle Context Button & Speedometer
    if (player.state === 'in_car') {
      const car = player.currentVehicle;
      this.vehicleBtnIcon.textContent = '🚪';
      this.speedo.style.display = 'block';
      this.speedo.textContent = `${Math.round(Math.abs(car?.speed || 0) * 3.6)} KM/H`;
      this.planeControls.style.display = 'none';
    } else if (player.state === 'in_plane') {
      const plane = player.currentVehicle;
      this.vehicleBtnIcon.textContent = '🪂';
      this.speedo.style.display = 'block';
      this.speedo.textContent = `${Math.round(Math.abs(plane?.speed || 0) * 3.6)} KM/H [ALT: ${Math.round(plane?.position.y || 0)}M]`;
      this.planeControls.style.display = 'flex';
    } else {
      this.vehicleBtnIcon.textContent = '🚗';
      this.speedo.style.display = 'none';
      this.planeControls.style.display = 'none';
    }

    // Death Modal
    if (player.isDead) {
      this.deathModal.style.display = 'flex';
    }

    // Render Minimap Radar
    this.renderMinimap(player);
  }

  renderMinimap(player) {
    if (!this.radarCtx || !this.radarCanvas) return;
    const ctx = this.radarCtx;
    const w = this.radarCanvas.width;
    const h = this.radarCanvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const range = 180; // radar range in meters

    ctx.clearRect(0, 0, w, h);

    // Outer Radar Ring
    ctx.strokeStyle = '#00adb5';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, cx - 2, 0, Math.PI * 2);
    ctx.stroke();

    // Crosshairs
    ctx.strokeStyle = 'rgba(0, 173, 181, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, 0); ctx.lineTo(cx, h);
    ctx.moveTo(0, cy); ctx.lineTo(w, cy);
    ctx.stroke();

    // Map world coords to radar coords relative to player
    const toRadar = (worldX, worldZ) => {
      const dx = worldX - player.position.x;
      const dz = worldZ - player.position.z;
      const scale = (cx - 4) / range;
      return {
        x: cx + dx * scale,
        y: cy + dz * scale
      };
    };

    // Draw Vehicles
    if (this.game.vehicles) {
      this.game.vehicles.forEach((v) => {
        if (v.isDestroyed) return;
        const p = toRadar(v.position.x, v.position.z);
        if (Math.hypot(p.x - cx, p.y - cy) < cx - 4) {
          ctx.fillStyle = v.type === 'police' ? '#e74c3c' : '#3498db';
          ctx.fillRect(p.x - 2.5, p.y - 2.5, 5, 5);
        }
      });
    }

    // Draw Airplanes
    if (this.game.airplanes) {
      this.game.airplanes.forEach((a) => {
        if (a.isDestroyed) return;
        const p = toRadar(a.position.x, a.position.z);
        if (Math.hypot(p.x - cx, p.y - cy) < cx - 4) {
          ctx.fillStyle = '#00adb5';
          ctx.beginPath();
          ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    }

    // Draw Police Officers
    if (this.game.policeSystem?.policeOfficers) {
      this.game.policeSystem.policeOfficers.forEach((cop) => {
        if (cop.isDead) return;
        const p = toRadar(cop.position.x, cop.position.z);
        if (Math.hypot(p.x - cx, p.y - cy) < cx - 4) {
          ctx.fillStyle = '#e74c3c';
          ctx.beginPath();
          ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    }

    // Draw Player Triangle at center
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(player.rotation);
    ctx.fillStyle = '#2ecc71';
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.lineTo(-4, -5);
    ctx.lineTo(4, -5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

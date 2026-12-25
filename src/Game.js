import * as THREE from 'three';
import { CityBuilder } from './world/CityBuilder.js';
import { TrafficManager } from './world/TrafficManager.js';
import { modelLibrary } from './world/ModelLibrary.js';
import { Player } from './entities/Player.js';
import { Airplane } from './entities/Airplane.js';
import { NPCManager } from './entities/NPCManager.js';
import { PoliceSystem } from './entities/PoliceSystem.js';
import { MobileControls } from './ui/MobileControls.js';
import { soundManager } from './audio/SoundManager.js';

export class Game {
  constructor() {
    this.container = document.body;

    // High-performance WebGLRenderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.container.appendChild(this.renderer.domElement);

    // Scene & Fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x87ceeb);
    this.scene.fog = new THREE.FogExp2(0xaed9f2, 0.0018);

    // Camera setup
    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.3, 1400);
    this.cameraYaw = Math.PI; // Look down the street past Central Park & Downtown skyline
    this.cameraPitch = 0.34;
    this.cameraDistance = 8.5;
    this.cameraViewMode = 0; // 0: Close Action, 1: Far Chase, 2: Classic Payback Top-Down
    this.cameraTarget = new THREE.Vector3();
    this.manualCamCooldown = 0;
    this.screenShake = 0;

    // Day / Sunset / Night Cycle State
    this.timeMode = 'day'; // 'day' | 'sunset' | 'night' | 'auto'
    this.timeOfDay = 0.35; // 0..1 (0.0=midnight, 0.25=sunrise, 0.35=day, 0.75=sunset, 0.92=night)
    this.nightFactor = 0;
    this.currentDistrict = '';

    // Shared FX geometries (prevents GPU memory leaks!)
    this.sharedGeos = {
      spark: new THREE.BoxGeometry(0.14, 0.14, 0.14),
      blood: new THREE.BoxGeometry(0.14, 0.14, 0.14),
      smoke: new THREE.DodecahedronGeometry(0.55, 0),
      blast: new THREE.SphereGeometry(1.0, 10, 10),
      ring: new THREE.RingGeometry(0.6, 1.0, 20),
      rocket: new THREE.CylinderGeometry(0.1, 0.1, 0.95, 6).rotateX(Math.PI / 2),
      grenade: new THREE.SphereGeometry(0.22, 8, 8),
      bomb: new THREE.SphereGeometry(0.45, 8, 8)
    };
    this.sharedGeos.ring.rotateX(-Math.PI / 2);

    // Dynamic explosion flash light
    this.blastLight = new THREE.PointLight(0xff8822, 0, 48);
    this.scene.add(this.blastLight);

    // Entities & FX containers
    this.vehicles = [];
    this.airplanes = [];
    this.rockets = [];
    this.bombs = [];
    this.grenades = [];
    this.particles = [];
    this.tracers = [];
    this.allVehiclesCache = [];

    this.setupLighting();
    this.createSkyDomeAndClouds();

    this.clock = new THREE.Clock();
    this.started = false;
    window.addEventListener('resize', () => this.onWindowResize());
  }

  async init(onProgress) {
    // 1. Load all 121 CC0 3D models BEFORE building the city so there's zero pop-in & full mesh batching
    await modelLibrary.init(onProgress);

    // 2. Build the 6-district 1000m city with batched Kenney + Quaternius models
    this.city = new CityBuilder(this.scene);
    this.city.buildCity();

    // 3. Spawn Player on main downtown avenue facing Central Park & skyline
    this.player = new Player(this.scene, this.city);
    this.player.position.copy(this.city.spawnPoints.player);
    this.cameraTarget.copy(this.player.position).add(new THREE.Vector3(0, 1.6, 0));

    // 4. Spawn Traffic, Showcase Rides & Airplanes
    this.trafficManager = new TrafficManager(this.scene, this.city, this.vehicles);
    this.trafficManager.spawnInitialFleet();

    this.city.spawnPoints.airplanes.forEach((spawn) => {
      const plane = new Airplane(this.scene, this.city, spawn);
      this.airplanes.push(plane);
    });

    // 5. Spawn Citizens & Police System
    this.npcManager = new NPCManager(this.scene, this.city);
    this.policeSystem = new PoliceSystem(this.scene, this.city);

    // 6. Initialize HUD & Controls
    this.controls = new MobileControls(this);
    this.applyAtmosphere(0);

    this.started = true;
    this.clock.start();
    this.animate();
  }

  // Unified vehicle list (civilian + parked + police cruisers) for combat, collisions & hijacking!
  getAllVehicles() {
    this.allVehiclesCache.length = 0;
    for (let i = 0; i < this.vehicles.length; i++) this.allVehiclesCache.push(this.vehicles[i]);
    if (this.policeSystem) {
      const pCars = this.policeSystem.policeCars;
      for (let i = 0; i < pCars.length; i++) this.allVehiclesCache.push(pCars[i]);
    }
    return this.allVehiclesCache;
  }

  setupLighting() {
    this.hemiLight = new THREE.HemisphereLight(0xeef6ff, 0x475569, 0.85);
    this.hemiLight.position.set(0, 260, 0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff6e5, 1.35);
    this.sunLight.position.set(160, 240, 120);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    this.sunLight.shadow.camera.near = 15;
    this.sunLight.shadow.camera.far = 520;
    const d = 105;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
  }

  createSkyDomeAndClouds() {
    // Procedural Gradient Sky Shader Dome (follows camera seamlessly)
    this.skyUniforms = {
      topColor: { value: new THREE.Color(0x2b7de9) },
      horizonColor: { value: new THREE.Color(0xbce3fa) },
      sunDir: { value: new THREE.Vector3(0.45, 0.72, 0.35).normalize() },
      sunColor: { value: new THREE.Color(0xfff5d6) }
    };

    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 sunDir;
        uniform vec3 sunColor;
        varying vec3 vWorldDir;
        void main() {
          float h = clamp(vWorldDir.y, 0.0, 1.0);
          vec3 col = mix(horizonColor, topColor, pow(h, 0.55));
          float sunDot = max(dot(normalize(vWorldDir), normalize(sunDir)), 0.0);
          col += sunColor * pow(sunDot, 22.0) * 0.45;
          col += sunColor * smoothstep(0.996, 0.999, sunDot) * 1.1;
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(1100, 20, 14), skyMat);
    this.scene.add(this.skyDome);

    // Night Starfield
    const starPositions = [];
    for (let i = 0; i < 420; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.46;
      const r = 980;
      starPositions.push(
        r * Math.sin(phi) * Math.cos(theta),
        r * Math.cos(phi),
        r * Math.sin(phi) * Math.sin(theta)
      );
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
    this.starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 3.5, transparent: true, opacity: 0 });
    this.stars = new THREE.Points(starGeo, this.starMat);
    this.scene.add(this.stars);

    // Fluffy drifting clouds
    this.clouds = new THREE.Group();
    this.cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.88 });
    const puffGeo = new THREE.DodecahedronGeometry(14, 1);

    for (let i = 0; i < 24; i++) {
      const cloud = new THREE.Group();
      const count = 4 + (i % 4);
      for (let j = 0; j < count; j++) {
        const puff = new THREE.Mesh(puffGeo, this.cloudMat);
        puff.scale.set(0.8 + Math.random() * 0.8, 0.5 + Math.random() * 0.35, 0.8 + Math.random() * 0.7);
        puff.position.set((Math.random() - 0.5) * 34, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 20);
        cloud.add(puff);
      }
      cloud.position.set((Math.random() - 0.5) * 950, 155 + Math.random() * 45, (Math.random() - 0.5) * 950);
      this.clouds.add(cloud);
    }
    this.scene.add(this.clouds);
  }

  cycleTimeOfDay() {
    const order = ['day', 'sunset', 'night', 'auto'];
    const idx = (order.indexOf(this.timeMode) + 1) % order.length;
    this.timeMode = order[idx];
    const labels = { day: '☀️ Daylight', sunset: '🌅 Golden Sunset', night: '🌙 Neon Night', auto: '🔄 Auto Day/Night' };
    this.controls?.showToast(labels[this.timeMode], '#38bdf8');
    return this.timeMode;
  }

  applyAtmosphere(dt) {
    if (this.timeMode === 'day') this.timeOfDay = 0.35;
    else if (this.timeMode === 'sunset') this.timeOfDay = 0.76;
    else if (this.timeMode === 'night') this.timeOfDay = 0.96;
    else this.timeOfDay = (this.timeOfDay + dt * 0.0045) % 1.0;

    // Sun angle & elevation
    const angle = (this.timeOfDay - 0.25) * Math.PI * 2;
    const sunY = Math.sin(angle);
    const sunX = Math.cos(angle);
    this.skyUniforms.sunDir.value.set(sunX, Math.max(0.08, sunY), 0.35).normalize();

    // Compute smooth blend weights: day, sunset, night
    const night = THREE.MathUtils.clamp((-sunY + 0.15) * 1.4, 0, 1);
    const sunset = THREE.MathUtils.clamp(1.0 - Math.abs(sunY - 0.08) * 3.8, 0, 1) * (1 - night * 0.6);
    this.nightFactor = night;

    // Sky & Fog colors
    const dayTop = new THREE.Color(0x2878e0);
    const dayHor = new THREE.Color(0xb8e2fa);
    const setTop = new THREE.Color(0x3a2d6b);
    const setHor = new THREE.Color(0xff8c42);
    const ngtTop = new THREE.Color(0x0a152b);
    const ngtHor = new THREE.Color(0x22385c);

    const topCol = dayTop.clone().lerp(setTop, sunset).lerp(ngtTop, night);
    const horCol = dayHor.clone().lerp(setHor, sunset).lerp(ngtHor, night);

    this.skyUniforms.topColor.value.copy(topCol);
    this.skyUniforms.horizonColor.value.copy(horCol);
    this.skyUniforms.sunColor.value.set(0xfff5d6).lerp(new THREE.Color(0xff6b2b), sunset).lerp(new THREE.Color(0x9bc4ff), night);
    this.scene.fog.color.copy(horCol);
    this.scene.fog.density = 0.0016 + night * 0.00035;

    // Lighting intensities (keeps night streets dramatic & crisp instead of crushed black)
    this.sunLight.intensity = Math.max(0.62, 1.38 * (1 - night * 0.56));
    this.sunLight.color.set(0xfff7e6).lerp(new THREE.Color(0xff9a52), sunset).lerp(new THREE.Color(0xa6c8ff), night);
    this.hemiLight.intensity = 0.88 - night * 0.28;
    this.hemiLight.color.copy(horCol);

    if (!this.nightFillLight) {
      this.nightFillLight = new THREE.PointLight(0xffdfa8, 0, 52);
      this.scene.add(this.nightFillLight);
    }
    this.nightFillLight.intensity = night * 2.2;
    this.nightFillLight.position.set(this.cameraTarget.x, this.cameraTarget.y + 8, this.cameraTarget.z);

    this.starMat.opacity = Math.max(0, (night - 0.3) * 1.4);
    this.cloudMat.color.set(0xffffff).lerp(new THREE.Color(0xffb584), sunset).lerp(new THREE.Color(0x3a4d6b), night);
    this.cloudMat.opacity = 0.86 - night * 0.35;
  }

  toggleCameraView() {
    this.cameraViewMode = (this.cameraViewMode + 1) % 3;
    const names = ['Close Action Cam', 'Far Chase Cam', 'Top-Down Classic Cam'];
    this.controls?.showToast(names[this.cameraViewMode], '#00adb5');
  }

  rotateCamera(deltaYaw, deltaPitch) {
    this.cameraYaw += deltaYaw;
    this.cameraPitch = Math.max(0.14, Math.min(1.22, this.cameraPitch + deltaPitch));
    this.manualCamCooldown = 2.2;
  }

  onWindowResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  // Finds closest enterable vehicle or airplane for HUD interaction prompt & entry
  getNearestInteractable() {
    if (!this.player || this.player.state !== 'on_foot') return null;
    let nearest = null;
    let bestDist = 6.2;

    for (let i = 0; i < this.airplanes.length; i++) {
      const p = this.airplanes[i];
      if (p.isDestroyed) continue;
      const d = this.player.position.distanceTo(p.position);
      if (d < bestDist) {
        bestDist = d;
        nearest = { kind: 'plane', entity: p, name: p.specs.name };
      }
    }

    const cars = this.getAllVehicles();
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      if (c.isDestroyed) continue;
      const d = this.player.position.distanceTo(c.position);
      if (d < Math.min(bestDist, 5.2)) {
        bestDist = d;
        nearest = { kind: 'car', entity: c, name: c.specs.name };
      }
    }
    return nearest;
  }

  // Find a collision-free spot beside a vehicle when exiting (never teleports inside buildings!)
  findSafeExitPosition(origin, yaw, lateralDist = 2.6) {
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const candidates = [
      origin.clone().addScaledVector(right, -lateralDist),
      origin.clone().addScaledVector(right, lateralDist),
      origin.clone().addScaledVector(fwd, -lateralDist - 1.2),
      origin.clone().addScaledVector(fwd, lateralDist + 1.2)
    ];
    for (let i = 0; i < candidates.length; i++) {
      candidates[i].y = 0.1;
      if (!this.city.checkCollision(candidates[i], this.player.radius + 0.15)) {
        return candidates[i];
      }
    }
    return origin.clone().add(new THREE.Vector3(0, 0.2, 0));
  }

  toggleVehicleEntry() {
    if (this.player.isDead) return;

    if (this.player.state === 'in_car') {
      const car = this.player.currentVehicle;
      car.isDrivenByPlayer = false;
      car.driver = null;
      car.isBoosting = false;

      this.player.state = 'on_foot';
      this.player.currentVehicle = null;
      this.player.position.copy(this.findSafeExitPosition(car.position, car.rotation, car.radius + 0.9));
      this.player.velocity.set(0, 0, 0);
      soundManager.stopEngine();
      return;
    }

    if (this.player.state === 'in_plane') {
      const plane = this.player.currentVehicle;
      plane.isPilotedByPlayer = false;
      plane.pilot = null;

      this.player.state = 'on_foot';
      this.player.currentVehicle = null;
      this.player.position.copy(this.findSafeExitPosition(plane.position, plane.rotation.y, 4.0));
      this.player.position.y = 0;
      this.player.velocity.set(0, 0, 0);
      soundManager.stopEngine();
      return;
    }

    const nearest = this.getNearestInteractable();
    if (!nearest) return;

    if (nearest.kind === 'plane') {
      const plane = nearest.entity;
      this.player.state = 'in_plane';
      this.player.currentVehicle = plane;
      plane.isPilotedByPlayer = true;
      plane.pilot = this.player;
      soundManager.playHorn();
      this.controls?.showToast(`Piloting ${plane.specs.name}`, '#38bdf8');
    } else {
      const car = nearest.entity;
      this.player.state = 'in_car';
      this.player.currentVehicle = car;
      car.isDrivenByPlayer = true;
      car.isTraffic = false;
      car.isParked = false;
      car.isPoliceChasing = false;
      car.driver = this.player;
      soundManager.playHorn();
      this.controls?.showToast(`Entered ${car.specs.name}`, '#facc15');
      // Stealing an active police cruiser raises wanted heat!
      if (car.isPolice && this.player.wantedLevel === 0) {
        this.player.increaseWantedLevel(1);
      }
    }
  }

  respawnPlayer() {
    this.player.respawn();
    soundManager.stopEngine();
    this.controls?.showToast('Respawned at Downtown Core', '#2ecc71');
  }

  triggerGunfirePanic(origin) {
    this.npcManager.alertNearbyNPCs(origin, 32);
  }

  handleMeleeHit(origin, direction, damage, range, attacker) {
    let hitAnything = false;

    this.npcManager.npcs.forEach((npc) => {
      if (npc.isDead) return;
      if (npc.position.distanceTo(origin) <= range) {
        const toNpc = npc.position.clone().sub(origin).normalize();
        if (direction.dot(toNpc) > 0.35) {
          npc.takeDamage(damage, attacker, this);
          this.createBlood(npc.position.clone().add(new THREE.Vector3(0, 1.2, 0)));
          soundManager.playMeleeHit();
          hitAnything = true;
        }
      }
    });

    this.policeSystem.policeOfficers.forEach((cop) => {
      if (cop.isDead) return;
      if (cop.position.distanceTo(origin) <= range) {
        const toCop = cop.position.clone().sub(origin).normalize();
        if (direction.dot(toCop) > 0.35) {
          cop.takeDamage(damage, attacker, this);
          this.createBlood(cop.position.clone().add(new THREE.Vector3(0, 1.2, 0)));
          soundManager.playMeleeHit();
          hitAnything = true;
        }
      }
    });

    const allCars = this.getAllVehicles();
    for (let i = 0; i < allCars.length; i++) {
      const v = allCars[i];
      if (v.isDestroyed) continue;
      if (v.position.distanceTo(origin) <= range + v.radius * 0.7) {
        v.takeDamage(damage * 0.55, this);
        this.createSparks(v.position.clone().add(new THREE.Vector3(0, 0.9, 0)));
        soundManager.playMeleeHit();
        hitAnything = true;
      }
    }

    if (!hitAnything) soundManager.playGunshot('punch');
  }

  // Accurate closest-hit raycast across buildings, all vehicles (including police!), airplanes, NPCs, cops & player
  handleBulletShot(origin, direction, damage, range, shooter) {
    const dir = direction.clone().normalize();
    const ray = new THREE.Ray(origin, dir);
    let bestDist = range;
    let bestPoint = origin.clone().addScaledVector(dir, range);
    let hitTarget = null; // { kind, entity }

    // 1. Static Buildings & Obstacles (spatial grid raycast)
    const bHit = this.city.raycastColliders(ray, bestDist);
    if (bHit) {
      bestDist = bHit.distance;
      bestPoint.copy(bHit.point);
      hitTarget = { kind: 'world' };
    }

    const tmp = new THREE.Vector3();
    const testSphere = (center, radius, kind, entity) => {
      const sphere = new THREE.Sphere(center, radius);
      if (ray.intersectSphere(sphere, tmp)) {
        const d = origin.distanceTo(tmp);
        if (d < bestDist) {
          bestDist = d;
          bestPoint.copy(tmp);
          hitTarget = { kind, entity };
        }
      }
    };

    // 2. All Vehicles (civilian + police!)
    const allCars = this.getAllVehicles();
    for (let i = 0; i < allCars.length; i++) {
      const v = allCars[i];
      if (v.isDestroyed) continue;
      testSphere(new THREE.Vector3(v.position.x, v.position.y + 0.9, v.position.z), v.radius * 0.92, 'vehicle', v);
    }

    // 3. Airplanes
    for (let i = 0; i < this.airplanes.length; i++) {
      const p = this.airplanes[i];
      if (p.isDestroyed || p.pilot === shooter) continue;
      testSphere(p.position, p.radius, 'airplane', p);
    }

    // 4. NPCs
    const npcs = this.npcManager.npcs;
    for (let i = 0; i < npcs.length; i++) {
      const npc = npcs[i];
      if (npc.isDead) continue;
      testSphere(new THREE.Vector3(npc.position.x, npc.position.y + 1.05, npc.position.z), npc.radius + 0.2, 'npc', npc);
    }

    // 5. Police Officers
    const cops = this.policeSystem.policeOfficers;
    for (let i = 0; i < cops.length; i++) {
      const cop = cops[i];
      if (cop.isDead || cop === shooter) continue;
      testSphere(new THREE.Vector3(cop.position.x, cop.position.y + 1.05, cop.position.z), cop.radius + 0.2, 'cop', cop);
    }

    // 6. Player (when fired by police)
    if (shooter !== this.player && !this.player.isDead) {
      testSphere(new THREE.Vector3(this.player.position.x, this.player.position.y + 1.1, this.player.position.z), this.player.radius + 0.25, 'player', this.player);
    }

    // Apply damage ONLY to the closest hit!
    if (hitTarget) {
      if (hitTarget.kind === 'world') {
        this.createSparks(bestPoint);
      } else if (hitTarget.kind === 'vehicle') {
        hitTarget.entity.takeDamage(damage, this);
        this.createSparks(bestPoint);
        if (hitTarget.entity.isPolice && shooter === this.player) {
          this.player.increaseWantedLevel(1);
        }
      } else if (hitTarget.kind === 'airplane') {
        hitTarget.entity.takeDamage(damage, this);
        this.createSparks(bestPoint);
      } else if (hitTarget.kind === 'npc' || hitTarget.kind === 'cop') {
        hitTarget.entity.takeDamage(damage, shooter, this);
        this.createBlood(bestPoint);
      } else if (hitTarget.kind === 'player') {
        this.player.takeDamage(damage);
        this.createBlood(bestPoint);
      }
    }

    this.createTracer(origin, bestPoint);
  }

  createTracer(start, end) {
    const geo = new THREE.BufferGeometry().setFromPoints([start, end]);
    const mat = new THREE.LineBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.9 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ mesh: line, life: 0.075 });
  }

  spawnRocket(origin, direction, shooter) {
    const mat = new THREE.MeshBasicMaterial({ color: 0x222222 });
    const mesh = new THREE.Mesh(this.sharedGeos.rocket, mat);
    mesh.position.copy(origin);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), direction.clone().normalize());
    this.scene.add(mesh);

    this.rockets.push({
      mesh,
      velocity: direction.clone().normalize().multiplyScalar(50.0),
      life: 2.8,
      smokeTimer: 0,
      shooter
    });
  }

  spawnGrenade(origin, forward, shooter) {
    const mat = new THREE.MeshLambertMaterial({ color: 0x2e402b });
    const mesh = new THREE.Mesh(this.sharedGeos.grenade, mat);
    mesh.position.copy(origin);
    this.scene.add(mesh);

    const throwVel = forward.clone().multiplyScalar(19.0);
    throwVel.y = 8.5;
    this.grenades.push({ mesh, velocity: throwVel, fuse: 2.0, shooter });
  }

  spawnBomb(origin, shooter) {
    const mat = new THREE.MeshLambertMaterial({ color: 0x111111 });
    const mesh = new THREE.Mesh(this.sharedGeos.bomb, mat);
    mesh.position.copy(origin);
    this.scene.add(mesh);
    this.bombs.push({ mesh, velocity: new THREE.Vector3(0, -24.0, 0), shooter });
  }

  createExplosion(pos, radius = 14, damage = 260) {
    soundManager.playExplosion(1.15);
    this.screenShake = Math.min(1.0, this.screenShake + 0.65);

    // Dynamic flash light
    this.blastLight.position.copy(pos).add(new THREE.Vector3(0, 2.5, 0));
    this.blastLight.intensity = 10.0;

    // 1. Bright additive flash core
    const coreMesh = new THREE.Mesh(
      this.sharedGeos.blast,
      new THREE.MeshBasicMaterial({ color: 0xfff3b0, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    coreMesh.position.copy(pos).add(new THREE.Vector3(0, 0.8, 0));
    coreMesh.scale.setScalar(1.4);
    this.scene.add(coreMesh);
    this.particles.push({ mesh: coreMesh, scaleSpeed: 8.5, fadeSpeed: 3.4, opacity: 0.95 });

    // 2. Staggered expanding orange-red fireball puffs
    const fireColors = [0xff6b00, 0xff922b, 0xff4500, 0xffc300];
    for (let f = 0; f < 8; f++) {
      const ang = (f / 8) * Math.PI * 2 + Math.random() * 0.4;
      const puff = new THREE.Mesh(
        this.sharedGeos.smoke,
        new THREE.MeshBasicMaterial({
          color: fireColors[f % fireColors.length],
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      puff.position.copy(pos).add(new THREE.Vector3(Math.cos(ang) * 0.8, 0.6 + Math.random() * 1.2, Math.sin(ang) * 0.8));
      puff.scale.setScalar(1.2 + Math.random() * 0.9);
      this.scene.add(puff);
      this.particles.push({
        mesh: puff,
        vel: new THREE.Vector3(Math.cos(ang) * (4 + Math.random() * 4), 2.5 + Math.random() * 4.5, Math.sin(ang) * (4 + Math.random() * 4)),
        gravity: -2.0,
        scaleSpeed: 3.2,
        fadeSpeed: 2.1,
        opacity: 0.92
      });
    }

    // 3. Thin glowing ground shockwave ring
    const ringMesh = new THREE.Mesh(
      this.sharedGeos.ring,
      new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.78, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    ringMesh.position.set(pos.x, Math.max(0.28, pos.y), pos.z);
    ringMesh.scale.setScalar(1.0);
    this.scene.add(ringMesh);
    this.particles.push({ mesh: ringMesh, scaleSpeed: 20, fadeSpeed: 2.8, opacity: 0.78 });

    // 3. Rising smoke clouds & flying sparks
    for (let i = 0; i < 6; i++) {
      this.createSmoke(
        pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, 0.5 + Math.random() * 2, (Math.random() - 0.5) * 3)),
        i % 2 === 0 ? 0x262626 : 0x525252,
        1.6
      );
    }
    this.createSparks(pos, 10);

    // 4. Blast damage across ALL vehicles (including police!), NPCs, cops & player
    const allCars = this.getAllVehicles();
    for (let i = 0; i < allCars.length; i++) {
      const v = allCars[i];
      if (!v.isDestroyed && v.position.distanceTo(pos) < radius) {
        v.takeDamage(damage, this);
      }
    }
    this.npcManager.npcs.forEach((npc) => {
      if (!npc.isDead && npc.position.distanceTo(pos) < radius) {
        npc.takeDamage(damage, this.player, this);
      }
    });
    this.policeSystem.policeOfficers.forEach((cop) => {
      if (!cop.isDead && cop.position.distanceTo(pos) < radius) {
        cop.takeDamage(damage, this.player, this);
      }
    });
    if (this.player.position.distanceTo(pos) < radius) {
      this.player.takeDamage(damage * 0.45);
    }
    this.triggerGunfirePanic(pos);
  }

  createSmoke(pos, color = 0x555555, size = 1.0) {
    if (this.particles.length > 160) return;
    const mesh = new THREE.Mesh(
      this.sharedGeos.smoke,
      new THREE.MeshLambertMaterial({ color, transparent: true, opacity: 0.7 })
    );
    mesh.position.copy(pos);
    mesh.scale.setScalar(size * 0.7);
    this.scene.add(mesh);
    this.particles.push({
      mesh,
      vel: new THREE.Vector3((Math.random() - 0.5) * 1.8, 2.8 + Math.random() * 2.2, (Math.random() - 0.5) * 1.8),
      gravity: 0.4,
      scaleSpeed: 1.4,
      fadeSpeed: 0.85,
      opacity: 0.7
    });
  }

  createNitroFlame(pos) {
    if (this.particles.length > 160) return;
    const color = Math.random() > 0.4 ? 0x38bdf8 : 0xff922b;
    const mesh = new THREE.Mesh(
      this.sharedGeos.spark,
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 })
    );
    mesh.position.copy(pos);
    mesh.scale.setScalar(1.9);
    this.scene.add(mesh);
    this.particles.push({
      mesh,
      vel: new THREE.Vector3((Math.random() - 0.5) * 2, 0.8 + Math.random() * 1.2, (Math.random() - 0.5) * 2),
      gravity: 0,
      scaleSpeed: -1.5,
      fadeSpeed: 5.5,
      opacity: 0.95
    });
  }

  createSparks(pos, count = 4) {
    if (this.particles.length > 160) return;
    for (let i = 0; i < count; i++) {
      const dot = new THREE.Mesh(
        this.sharedGeos.spark,
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xffd43b : 0xff7b00, transparent: true, opacity: 1.0 })
      );
      dot.position.copy(pos);
      this.scene.add(dot);
      this.particles.push({
        mesh: dot,
        vel: new THREE.Vector3((Math.random() - 0.5) * 8, 2 + Math.random() * 6, (Math.random() - 0.5) * 8),
        gravity: -18,
        fadeSpeed: 3.4,
        opacity: 1.0
      });
    }
  }

  createBlood(pos) {
    if (this.particles.length > 160) return;
    for (let i = 0; i < 4; i++) {
      const dot = new THREE.Mesh(
        this.sharedGeos.blood,
        new THREE.MeshBasicMaterial({ color: 0xb71c1c, transparent: true, opacity: 1.0 })
      );
      dot.position.copy(pos);
      this.scene.add(dot);
      this.particles.push({
        mesh: dot,
        vel: new THREE.Vector3((Math.random() - 0.5) * 4.5, 1 + Math.random() * 3.5, (Math.random() - 0.5) * 4.5),
        gravity: -16,
        fadeSpeed: 2.8,
        opacity: 1.0
      });
    }
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    if (!this.started) return;

    const dt = Math.min(this.clock.getDelta(), 0.08);
    const input = this.controls.input;

    // 1. Atmosphere, Sky, Clouds & City Traffic Lights
    this.applyAtmosphere(dt);
    this.city.update(dt, this.nightFactor);

    if (this.clouds) {
      this.clouds.children.forEach((c) => {
        c.position.x += dt * 3.2;
        if (c.position.x > 520) c.position.x = -520;
      });
    }

    // 2. Player & Combat
    if (input.shoot && this.player.state === 'on_foot') {
      this.player.shoot(this);
    }
    this.player.update(dt, input, this.cameraYaw, this);

    // Detect District Change & show toast
    const district = this.city.getDistrictAt(this.player.position.x, this.player.position.z);
    if (district !== this.currentDistrict) {
      if (this.currentDistrict) {
        this.controls.showToast(district, '#00e5ff');
      }
      this.currentDistrict = district;
    }

    // 3. Traffic Streaming & Vehicle Physics
    this.trafficManager.update(dt, this.player);
    for (let i = 0; i < this.vehicles.length; i++) {
      this.vehicles[i].update(dt, input, this);
    }

    // 4. Airplanes
    for (let i = 0; i < this.airplanes.length; i++) {
      this.airplanes[i].update(dt, input, this);
    }

    // 5. NPCs, Pickups & Police
    this.npcManager.update(dt, this.player, this);
    this.policeSystem.update(dt, this.player, this);

    // 6. Rockets
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      r.mesh.position.addScaledVector(r.velocity, dt);
      r.life -= dt;
      r.smokeTimer += dt;
      if (r.smokeTimer > 0.04) {
        r.smokeTimer = 0;
        this.createSmoke(r.mesh.position, 0xd1d5db, 0.45);
      }

      // Check direct rocket hit on vehicles too
      let hitCar = false;
      const allCars = this.getAllVehicles();
      for (let c = 0; c < allCars.length; c++) {
        if (!allCars[c].isDestroyed && allCars[c].position.distanceTo(r.mesh.position) < allCars[c].radius + 0.6) {
          hitCar = true;
          break;
        }
      }

      const col = this.city.checkCollision(r.mesh.position, 0.7);
      if (col || hitCar || r.mesh.position.y <= 0.25 || r.life <= 0) {
        this.createExplosion(r.mesh.position.clone(), 15, 320);
        r.mesh.material.dispose();
        this.scene.remove(r.mesh);
        this.rockets.splice(i, 1);
      }
    }

    // 7. Grenades
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.velocity.y -= 19.6 * dt;
      g.mesh.position.addScaledVector(g.velocity, dt);
      g.fuse -= dt;

      if (g.mesh.position.y <= 0.25) {
        g.mesh.position.y = 0.25;
        g.velocity.y = -g.velocity.y * 0.45;
        g.velocity.x *= 0.7;
        g.velocity.z *= 0.7;
      }
      if (g.fuse <= 0) {
        this.createExplosion(g.mesh.position.clone(), 13, 290);
        g.mesh.material.dispose();
        this.scene.remove(g.mesh);
        this.grenades.splice(i, 1);
      }
    }

    // 8. Airplane Bombs
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i];
      b.mesh.position.addScaledVector(b.velocity, dt);
      if (b.mesh.position.y <= 0.25) {
        this.createExplosion(b.mesh.position.clone(), 20, 380);
        b.mesh.material.dispose();
        this.scene.remove(b.mesh);
        this.bombs.splice(i, 1);
      }
    }

    // 9. Tracers (properly disposed)
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.life -= dt;
      if (tr.life <= 0) {
        tr.mesh.geometry.dispose();
        tr.mesh.material.dispose();
        this.scene.remove(tr.mesh);
        this.tracers.splice(i, 1);
      }
    }

    // 10. Particles (properly disposed)
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      if (p.vel) {
        p.vel.y += (p.gravity || 0) * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
      }
      if (p.scaleSpeed) {
        const nextScale = Math.max(0.05, p.mesh.scale.x + p.scaleSpeed * dt);
        p.mesh.scale.setScalar(nextScale);
      }
      p.opacity -= p.fadeSpeed * dt;
      if (p.mesh.material) p.mesh.material.opacity = Math.max(0, p.opacity);
      if (p.opacity <= 0) {
        p.mesh.material.dispose();
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
      }
    }

    // Blast light decay
    if (this.blastLight.intensity > 0) {
      this.blastLight.intensity = Math.max(0, this.blastLight.intensity - dt * 26);
    }

    this.updateCamera(dt);
    this.controls.updateHUD(this.player);
    this.renderer.render(this.scene, this.camera);
  }

  updateCamera(dt) {
    if (this.manualCamCooldown > 0) this.manualCamCooldown -= dt;

    const focusPos = this.player.position.clone();
    let targetDist = 8.0;
    let targetFov = 62;

    if (this.player.state === 'in_car' && this.player.currentVehicle) {
      const car = this.player.currentVehicle;
      focusPos.copy(car.position);
      targetDist = this.cameraViewMode === 0 ? 10.5 : (this.cameraViewMode === 1 ? 15.5 : 24.0);
      const speedRatio = Math.min(1, Math.abs(car.speed) / car.specs.topSpeed);
      targetFov = 62 + speedRatio * 9 + (car.isBoosting ? 6 : 0);

      // Gently auto-follow behind the car when driving forward and not manually orbiting
      if (this.manualCamCooldown <= 0 && Math.abs(car.speed) > 2.5 && this.cameraViewMode !== 2) {
        const desiredYaw = car.rotation + (car.speed >= 0 ? Math.PI : 0);
        let diff = desiredYaw - this.cameraYaw;
        while (diff < -Math.PI) diff += Math.PI * 2;
        while (diff > Math.PI) diff -= Math.PI * 2;
        this.cameraYaw += diff * Math.min(1, dt * 3.8);
      }
    } else if (this.player.state === 'in_plane' && this.player.currentVehicle) {
      const plane = this.player.currentVehicle;
      focusPos.copy(plane.position);
      targetDist = 20.0;
      targetFov = 66 + (plane.speed / plane.maxSpeed) * 10;
      if (this.manualCamCooldown <= 0) {
        const desiredYaw = plane.rotation.y + Math.PI;
        let diff = desiredYaw - this.cameraYaw;
        while (diff < -Math.PI) diff += Math.PI * 2;
        while (diff > Math.PI) diff -= Math.PI * 2;
        this.cameraYaw += diff * Math.min(1, dt * 3.2);
      }
    } else {
      targetDist = this.cameraViewMode === 0 ? 7.5 : (this.cameraViewMode === 1 ? 12.5 : 21.0);
    }

    // Smooth dynamic FOV
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6);
      this.camera.updateProjectionMatrix();
    }

    this.cameraTarget.lerp(focusPos.add(new THREE.Vector3(0, 1.55, 0)), Math.min(1, dt * 10));

    let offsetX, offsetY, offsetZ;
    if (this.cameraViewMode === 2) {
      offsetX = Math.sin(this.cameraYaw) * 6.0;
      offsetY = targetDist * 1.4;
      offsetZ = Math.cos(this.cameraYaw) * 6.0;
    } else {
      offsetX = Math.sin(this.cameraYaw) * Math.cos(this.cameraPitch) * targetDist;
      offsetY = Math.sin(this.cameraPitch) * targetDist;
      offsetZ = Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch) * targetDist;
    }

    const desiredCamPos = new THREE.Vector3(
      this.cameraTarget.x + offsetX,
      Math.max(1.2, this.cameraTarget.y + offsetY),
      this.cameraTarget.z + offsetZ
    );

    // Camera wall pull-in so skyscrapers never block your view of the player
    if (this.cameraViewMode !== 2) {
      const toCam = desiredCamPos.clone().sub(this.cameraTarget);
      const dist = toCam.length();
      if (dist > 0.5) {
        const ray = new THREE.Ray(this.cameraTarget, toCam.normalize());
        const hit = this.city.raycastColliders(ray, dist);
        if (hit && hit.distance > 1.8) {
          desiredCamPos.copy(this.cameraTarget).addScaledVector(ray.direction, hit.distance - 0.6);
        }
      }
    }

    this.camera.position.copy(desiredCamPos);

    if (this.screenShake > 0) {
      this.camera.position.x += (Math.random() - 0.5) * this.screenShake;
      this.camera.position.y += (Math.random() - 0.5) * this.screenShake;
      this.screenShake = Math.max(0, this.screenShake - dt * 2.4);
    }

    this.camera.lookAt(this.cameraTarget);

    // Keep SkyDome, Stars & Sunlight centered around player
    this.skyDome.position.copy(this.camera.position);
    this.stars.position.copy(this.camera.position);

    const sDir = this.skyUniforms.sunDir.value;
    this.sunLight.position.set(
      this.cameraTarget.x + sDir.x * 240,
      Math.max(90, sDir.y * 260),
      this.cameraTarget.z + sDir.z * 240
    );
    this.sunLight.target.position.copy(this.cameraTarget);
    this.sunLight.target.updateMatrixWorld();
  }
}

import * as THREE from 'three';
import { CityBuilder } from './world/CityBuilder.js';
import { modelLibrary } from './world/ModelLibrary.js';
import { Player } from './entities/Player.js';
import { Vehicle } from './entities/Vehicle.js';
import { Airplane } from './entities/Airplane.js';
import { NPCManager } from './entities/NPCManager.js';
import { PoliceSystem } from './entities/PoliceSystem.js';
import { MobileControls } from './ui/MobileControls.js';
import { soundManager } from './audio/SoundManager.js';

export class Game {
  constructor() {
    this.container = document.body;

    // High performance WebGLRenderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.container.appendChild(this.renderer.domElement);

    // Scene & Fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x87ceeb); // Sky blue
    this.scene.fog = new THREE.FogExp2(0xb0d8f0, 0.0022); // Atmospheric horizon haze

    // Camera setup
    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.3, 1200);
    this.cameraYaw = 0;
    this.cameraPitch = 0.38;
    this.cameraDistance = 8.5;
    this.cameraViewMode = 0; // 0: Close Behind, 1: Far Behind, 2: Top-Down Isometric (Payback 2 classic)
    this.cameraTarget = new THREE.Vector3();
    this.screenShake = 0;

    // Setup Sky, Sun & Lighting
    this.setupLighting();
    this.createSkyDomeAndClouds();

    // World & Entities
    this.city = new CityBuilder(this.scene);
    this.city.buildCity();

    // Load free CC0 3D models (buildings, cars, characters, street props)
    // and upgrade the procedural world with them once ready
    modelLibrary.init()
      .then(() => this.city.applyModelUpgrades())
      .catch(() => {});

    // Player starts safely in center of open street
    this.player = new Player(this.scene, this.city);
    this.player.position.set(0, 0, 0);

    this.vehicles = [];
    this.airplanes = [];
    this.spawnInitialVehicles();

    this.npcManager = new NPCManager(this.scene, this.city);
    this.policeSystem = new PoliceSystem(this.scene, this.city);

    // Projectiles & Particles
    this.rockets = [];
    this.bombs = [];
    this.grenades = [];
    this.particles = [];
    this.tracers = [];

    // Mobile & Desktop Controls
    this.controls = new MobileControls(this);

    // Clock
    this.clock = new THREE.Clock();

    window.addEventListener('resize', () => this.onWindowResize());

    this.animate();
  }

  setupLighting() {
    const hemiLight = new THREE.HemisphereLight(0xe8f4f8, 0x475569, 0.75);
    hemiLight.position.set(0, 250, 0);
    this.scene.add(hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff8e7, 1.25);
    this.sunLight.position.set(160, 240, 120);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 500;
    const d = 95;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0004;
    this.scene.add(this.sunLight);
  }

  createSkyDomeAndClouds() {
    // Beautiful Sky Hemisphere Dome
    const skyGeo = new THREE.SphereGeometry(950, 16, 16);
    const skyMat = new THREE.MeshBasicMaterial({
      color: 0x64b5f6,
      side: THREE.BackSide
    });
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(skyDome);

    // Floating procedural clouds
    this.clouds = new THREE.Group();
    const cloudMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.88
    });

    for (let i = 0; i < 28; i++) {
      const cloud = new THREE.Group();
      const puffCount = 5 + Math.floor(Math.random() * 4);
      for (let j = 0; j < puffCount; j++) {
        const puff = new THREE.Mesh(
          new THREE.DodecahedronGeometry(12 + Math.random() * 10, 1),
          cloudMat
        );
        puff.position.set(
          (Math.random() - 0.5) * 36,
          (Math.random() - 0.5) * 8,
          (Math.random() - 0.5) * 24
        );
        cloud.add(puff);
      }
      cloud.position.set(
        (Math.random() - 0.5) * 900,
        140 + Math.random() * 40,
        (Math.random() - 0.5) * 900
      );
      this.clouds.add(cloud);
    }
    this.scene.add(this.clouds);
  }

  spawnInitialVehicles() {
    const types = ['sports', 'muscle', 'taxi', 'truck', 'sedan'];

    // Spawn civilian cars on roads
    for (let r = -300; r <= 300; r += 100) {
      if (r === 0) continue;
      const type = types[Math.abs(r / 100) % types.length];
      const car = new Vehicle(this.scene, this.city, type, new THREE.Vector3(r, 0.4, 30));
      this.vehicles.push(car);
    }

    // Fast sports car right next to player spawn
    const playerSportsCar = new Vehicle(this.scene, this.city, 'sports', new THREE.Vector3(6, 0.4, 12));
    this.vehicles.push(playerSportsCar);

    // Parked Airplanes at Airport Runway & Apron
    this.city.spawnPoints.airplanes.forEach((spawn) => {
      const plane = new Airplane(this.scene, this.city, spawn);
      this.airplanes.push(plane);
    });
  }

  toggleCameraView() {
    this.cameraViewMode = (this.cameraViewMode + 1) % 3;
  }

  rotateCamera(deltaYaw, deltaPitch) {
    this.cameraYaw += deltaYaw;
    this.cameraPitch = Math.max(0.12, Math.min(1.25, this.cameraPitch + deltaPitch));
  }

  onWindowResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  toggleVehicleEntry() {
    if (this.player.state === 'in_car') {
      const car = this.player.currentVehicle;
      car.isDrivenByPlayer = false;
      car.driver = null;

      this.player.state = 'on_foot';
      this.player.currentVehicle = null;
      this.player.position.copy(car.position).add(new THREE.Vector3(2.4, 0, 0));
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
      this.player.position.copy(plane.position).add(new THREE.Vector3(3.8, 0, 0));
      this.player.velocity.set(0, 0, 0);

      soundManager.stopEngine();
      return;
    }

    // Enter Airplane
    let nearestPlane = null;
    let minDistP = 6.0;
    this.airplanes.forEach((plane) => {
      if (plane.isDestroyed) return;
      const d = this.player.position.distanceTo(plane.position);
      if (d < minDistP) {
        minDistP = d;
        nearestPlane = plane;
      }
    });

    if (nearestPlane) {
      this.player.state = 'in_plane';
      this.player.currentVehicle = nearestPlane;
      nearestPlane.isPilotedByPlayer = true;
      nearestPlane.pilot = this.player;
      soundManager.playHorn();
      return;
    }

    // Enter Car
    let nearestCar = null;
    let minDistC = 4.8;
    this.vehicles.forEach((car) => {
      if (car.isDestroyed) return;
      const d = this.player.position.distanceTo(car.position);
      if (d < minDistC) {
        minDistC = d;
        nearestCar = car;
      }
    });

    if (nearestCar) {
      this.player.state = 'in_car';
      this.player.currentVehicle = nearestCar;
      nearestCar.isDrivenByPlayer = true;
      nearestCar.driver = this.player;
      soundManager.playHorn();
    }
  }

  respawnPlayer() {
    this.player.respawn();
    soundManager.stopEngine();
  }

  // Gunfire panic: alerts pedestrians ONLY (never awards unfair wanted stars!)
  triggerGunfirePanic(origin) {
    this.npcManager.alertNearbyNPCs(origin, 28);
  }

  // Melee Attack (Fists or Baseball Bat)
  handleMeleeHit(origin, direction, damage, range, attacker) {
    let hitAnything = false;

    // Check NPCs
    this.npcManager.npcs.forEach((npc) => {
      if (npc.isDead) return;
      const d = npc.position.distanceTo(origin);
      if (d <= range) {
        const toNpc = npc.position.clone().sub(origin).normalize();
        if (direction.dot(toNpc) > 0.4) {
          npc.takeDamage(damage, attacker, this);
          this.createBlood(npc.position.clone().add(new THREE.Vector3(0, 1.2, 0)));
          soundManager.playMeleeHit();
          hitAnything = true;
        }
      }
    });

    // Check Police
    this.policeSystem.policeOfficers.forEach((cop) => {
      if (cop.isDead) return;
      const d = cop.position.distanceTo(origin);
      if (d <= range) {
        const toCop = cop.position.clone().sub(origin).normalize();
        if (direction.dot(toCop) > 0.4) {
          cop.takeDamage(damage, attacker, this);
          this.createBlood(cop.position.clone().add(new THREE.Vector3(0, 1.2, 0)));
          soundManager.playMeleeHit();
          hitAnything = true;
        }
      }
    });

    // Check Vehicles
    this.vehicles.forEach((v) => {
      if (v.isDestroyed) return;
      const d = v.position.distanceTo(origin);
      if (d <= range + 1.2) {
        v.takeDamage(damage * 0.5);
        this.createSparks(v.position.clone().add(new THREE.Vector3(0, 0.8, 0)));
        soundManager.playMeleeHit();
        hitAnything = true;
      }
    });

    if (!hitAnything) {
      soundManager.playGunshot('punch'); // Air swing whoosh
    }
  }

  // Bullet Raycast Hit Detection
  handleBulletShot(origin, direction, damage, range, shooter) {
    const ray = new THREE.Ray(origin, direction.clone().normalize());
    let hitPoint = origin.clone().addScaledVector(direction, range);

    // 1. Buildings & Obstacles
    for (let i = 0; i < this.city.colliders.length; i++) {
      const box = this.city.colliders[i];
      const target = new THREE.Vector3();
      if (ray.intersectBox(box, target)) {
        if (origin.distanceTo(target) < origin.distanceTo(hitPoint)) {
          hitPoint.copy(target);
          this.createSparks(hitPoint);
        }
      }
    }

    // 2. Vehicles
    this.vehicles.forEach((v) => {
      if (v.isDestroyed) return;
      const sphere = new THREE.Sphere(v.position.clone().add(new THREE.Vector3(0, 0.8, 0)), v.radius);
      const target = new THREE.Vector3();
      if (ray.intersectSphere(sphere, target)) {
        if (origin.distanceTo(target) < origin.distanceTo(hitPoint)) {
          hitPoint.copy(target);
          v.takeDamage(damage);
          this.createSparks(hitPoint);
        }
      }
    });

    // 3. NPCs
    this.npcManager.npcs.forEach((npc) => {
      if (npc.isDead) return;
      const sphere = new THREE.Sphere(npc.position.clone().add(new THREE.Vector3(0, 1.2, 0)), npc.radius);
      const target = new THREE.Vector3();
      if (ray.intersectSphere(sphere, target)) {
        if (origin.distanceTo(target) < origin.distanceTo(hitPoint)) {
          hitPoint.copy(target);
          npc.takeDamage(damage, shooter, this);
          this.createBlood(hitPoint);
        }
      }
    });

    // 4. Police Officers
    this.policeSystem.policeOfficers.forEach((cop) => {
      if (cop.isDead) return;
      const sphere = new THREE.Sphere(cop.position.clone().add(new THREE.Vector3(0, 1.2, 0)), cop.radius);
      const target = new THREE.Vector3();
      if (ray.intersectSphere(sphere, target)) {
        if (origin.distanceTo(target) < origin.distanceTo(hitPoint)) {
          hitPoint.copy(target);
          cop.takeDamage(damage, shooter, this);
          this.createBlood(hitPoint);
        }
      }
    });

    // 5. Player (if shooter is a cop)
    if (shooter !== this.player) {
      const sphere = new THREE.Sphere(this.player.position.clone().add(new THREE.Vector3(0, 1.2, 0)), this.player.radius);
      const target = new THREE.Vector3();
      if (ray.intersectSphere(sphere, target)) {
        if (origin.distanceTo(target) < origin.distanceTo(hitPoint)) {
          hitPoint.copy(target);
          this.player.takeDamage(damage, shooter);
          this.createBlood(hitPoint);
        }
      }
    }

    this.createTracer(origin, hitPoint);
  }

  createTracer(start, end) {
    const geo = new THREE.BufferGeometry().setFromPoints([start, end]);
    const mat = new THREE.LineBasicMaterial({ color: 0xffd700, transparent: true, opacity: 0.92 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ mesh: line, life: 0.08 });
  }

  spawnRocket(origin, direction, shooter) {
    const geo = new THREE.CylinderGeometry(0.1, 0.1, 0.9, 6);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: 0x222222 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(origin);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), direction.clone().normalize());
    this.scene.add(mesh);

    this.rockets.push({
      mesh: mesh,
      velocity: direction.clone().normalize().multiplyScalar(46.0),
      life: 2.8,
      shooter: shooter
    });
  }

  spawnGrenade(origin, forward, shooter) {
    const geo = new THREE.SphereGeometry(0.24, 8, 8);
    const mat = new THREE.MeshLambertMaterial({ color: 0x2e402b }); // Olive drab
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(origin);
    this.scene.add(mesh);

    const throwVel = forward.clone().multiplyScalar(18.0);
    throwVel.y = 8.0; // Upward arc

    this.grenades.push({
      mesh: mesh,
      velocity: throwVel,
      fuse: 2.0,
      shooter: shooter
    });
  }

  spawnBomb(origin, shooter) {
    const geo = new THREE.SphereGeometry(0.45, 8, 8);
    const mat = new THREE.MeshLambertMaterial({ color: 0x111111 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(origin);
    this.scene.add(mesh);

    this.bombs.push({
      mesh: mesh,
      velocity: new THREE.Vector3(0, -22.0, 0),
      shooter: shooter
    });
  }

  createExplosion(pos, radius = 13, damage = 260) {
    soundManager.playExplosion(1.1);
    this.screenShake = 0.65;

    const sphereGeo = new THREE.SphereGeometry(radius * 0.42, 8, 8);
    const sphereMat = new THREE.MeshBasicMaterial({ color: 0xffaa00, transparent: true, opacity: 0.88 });
    const blastMesh = new THREE.Mesh(sphereGeo, sphereMat);
    blastMesh.position.copy(pos);
    this.scene.add(blastMesh);

    this.particles.push({
      mesh: blastMesh,
      scaleSpeed: 26,
      fadeSpeed: 2.2,
      opacity: 0.88
    });

    // Damage all entities in blast radius
    this.vehicles.forEach((v) => {
      if (v.position.distanceTo(pos) < radius) {
        v.takeDamage(damage);
      }
    });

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
      this.player.takeDamage(damage * 0.5, null);
    }
  }

  createSparks(pos) {
    for (let i = 0; i < 4; i++) {
      const dot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshBasicMaterial({ color: 0xffd700 }));
      dot.position.copy(pos);
      this.scene.add(dot);
      this.particles.push({
        mesh: dot,
        vel: new THREE.Vector3((Math.random() - 0.5) * 6, Math.random() * 6, (Math.random() - 0.5) * 6),
        gravity: -18,
        fadeSpeed: 3.6,
        opacity: 1.0
      });
    }
  }

  createBlood(pos) {
    for (let i = 0; i < 4; i++) {
      const dot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), new THREE.MeshBasicMaterial({ color: 0xb71c1c }));
      dot.position.copy(pos);
      this.scene.add(dot);
      this.particles.push({
        mesh: dot,
        vel: new THREE.Vector3((Math.random() - 0.5) * 4, Math.random() * 4, (Math.random() - 0.5) * 4),
        gravity: -16,
        fadeSpeed: 3.0,
        opacity: 1.0
      });
    }
  }

  animate() {
    requestAnimationFrame(() => this.animate());

    const dt = Math.min(this.clock.getDelta(), 0.08);
    const input = this.controls.input;

    // Drifting clouds in the sky
    if (this.clouds) {
      this.clouds.children.forEach((c) => {
        c.position.x += dt * 3.5;
        if (c.position.x > 500) c.position.x = -500;
      });
    }

    // Player Shooting
    if (input.shoot) {
      this.player.shoot(this);
    }

    this.player.update(dt, input, this.cameraYaw);

    // Update Vehicles
    this.vehicles.forEach((v) => v.update(dt, input, this));

    // Update Airplanes
    this.airplanes.forEach((p) => p.update(dt, input, this));

    // Update NPCs & Pickups
    this.npcManager.update(dt, this.player, this);

    // Update Police System
    this.policeSystem.update(dt, this.player, this);

    // Update Rockets
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      r.mesh.position.addScaledVector(r.velocity, dt);
      r.life -= dt;

      const col = this.city.checkCollision(r.mesh.position, 0.8);
      if (col || r.mesh.position.y <= 0.2 || r.life <= 0) {
        this.createExplosion(r.mesh.position, 14, 300);
        this.scene.remove(r.mesh);
        this.rockets.splice(i, 1);
      }
    }

    // Update Grenades
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.velocity.y -= 19.6 * dt; // Gravity
      g.mesh.position.addScaledVector(g.velocity, dt);
      g.fuse -= dt;

      // Bounce off ground
      if (g.mesh.position.y <= 0.25) {
        g.mesh.position.y = 0.25;
        g.velocity.y = -g.velocity.y * 0.45;
        g.velocity.x *= 0.7;
        g.velocity.z *= 0.7;
      }

      if (g.fuse <= 0) {
        this.createExplosion(g.mesh.position, 13, 280);
        this.scene.remove(g.mesh);
        this.grenades.splice(i, 1);
      }
    }

    // Update Airplane Bombs
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i];
      b.mesh.position.addScaledVector(b.velocity, dt);
      if (b.mesh.position.y <= 0.2) {
        this.createExplosion(b.mesh.position, 20, 380);
        this.scene.remove(b.mesh);
        this.bombs.splice(i, 1);
      }
    }

    // Update Tracers
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.life -= dt;
      if (tr.life <= 0) {
        this.scene.remove(tr.mesh);
        this.tracers.splice(i, 1);
      }
    }

    // Update Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      if (p.vel) {
        p.vel.y += p.gravity * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
      }
      if (p.scaleSpeed) {
        p.mesh.scale.addScalar(p.scaleSpeed * dt);
      }
      p.opacity -= p.fadeSpeed * dt;
      if (p.mesh.material) {
        p.mesh.material.opacity = Math.max(0, p.opacity);
      }
      if (p.opacity <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
      }
    }

    this.updateCamera(dt);
    this.controls.updateHUD(this.player);
    this.renderer.render(this.scene, this.camera);
  }

  updateCamera(dt) {
    let focusPos = this.player.position.clone();
    let targetDist = this.cameraDistance;

    if (this.player.state === 'in_car' && this.player.currentVehicle) {
      focusPos.copy(this.player.currentVehicle.position);
      targetDist = this.cameraViewMode === 0 ? 11.5 : (this.cameraViewMode === 1 ? 16.0 : 22.0);
    } else if (this.player.state === 'in_plane' && this.player.currentVehicle) {
      focusPos.copy(this.player.currentVehicle.position);
      targetDist = 22.0;
    } else {
      targetDist = this.cameraViewMode === 0 ? 8.0 : (this.cameraViewMode === 1 ? 13.0 : 20.0);
    }

    this.cameraTarget.lerp(focusPos.add(new THREE.Vector3(0, 1.4, 0)), dt * 9);

    let offsetX, offsetY, offsetZ;

    if (this.cameraViewMode === 2) {
      // Payback 2 Classic Top-Down Isometric Camera
      offsetX = Math.sin(this.cameraYaw) * 6.0;
      offsetY = targetDist * 1.35;
      offsetZ = Math.cos(this.cameraYaw) * 6.0;
    } else {
      // Standard Third Person Action View
      offsetX = Math.sin(this.cameraYaw) * Math.cos(this.cameraPitch) * targetDist;
      offsetY = Math.sin(this.cameraPitch) * targetDist;
      offsetZ = Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch) * targetDist;
    }

    this.camera.position.set(
      this.cameraTarget.x + offsetX,
      this.cameraTarget.y + offsetY,
      this.cameraTarget.z + offsetZ
    );

    if (this.screenShake > 0) {
      this.camera.position.x += (Math.random() - 0.5) * this.screenShake;
      this.camera.position.y += (Math.random() - 0.5) * this.screenShake;
      this.screenShake = Math.max(0, this.screenShake - dt * 2.2);
    }

    this.camera.lookAt(this.cameraTarget);

    // Keep sunlight tracking player
    this.sunLight.position.set(this.cameraTarget.x + 130, 240, this.cameraTarget.z + 90);
    this.sunLight.target.position.copy(this.cameraTarget);
    this.sunLight.target.updateMatrixWorld();
  }
}

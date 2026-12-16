import * as THREE from 'three';
import { CityBuilder } from './world/CityBuilder.js';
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

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance'
    });
    // Oppo A5s has 720x1520 display; clamp pixel ratio to 1.5 to guarantee solid 60 FPS
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.container.appendChild(this.renderer.domElement);

    // Scene & Fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x99ccff); // Sunny sky
    this.scene.fog = new THREE.FogExp2(0x99ccff, 0.0035);

    // Camera
    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.2, 800);
    this.cameraYaw = 0;
    this.cameraPitch = 0.35;
    this.cameraDistance = 9.0;
    this.cameraTarget = new THREE.Vector3();
    this.screenShake = 0;

    // Setup Lighting
    this.setupLighting();

    // World & Entities
    this.city = new CityBuilder(this.scene);
    this.city.buildCity();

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
    this.particles = [];
    this.tracers = [];

    // Controls
    this.controls = new MobileControls(this);

    // Timing
    this.clock = new THREE.Clock();

    // Resize handler
    window.addEventListener('resize', () => this.onWindowResize());

    // Start loop
    this.animate();
  }

  setupLighting() {
    // Ambient / Hemisphere Light
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0x444455, 0.65);
    hemiLight.position.set(0, 200, 0);
    this.scene.add(hemiLight);

    // Main Sunlight
    this.sunLight = new THREE.DirectionalLight(0xfff4e0, 1.1);
    this.sunLight.position.set(120, 180, 90);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 400;
    const d = 80;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
  }

  spawnInitialVehicles() {
    // Spawn sports cars, muscle cars, taxis, trucks on roads
    const types = ['sports', 'muscle', 'taxi', 'truck', 'sedan'];
    const carSpawns = this.city.spawnPoints.cars;

    carSpawns.forEach((spawn, idx) => {
      const type = types[idx % types.length];
      const car = new Vehicle(this.scene, this.city, type, spawn);
      this.vehicles.push(car);
    });

    // Also spawn a fast sports car near player start
    const playerSportsCar = new Vehicle(this.scene, this.city, 'sports', new THREE.Vector3(6, 0.4, 8));
    this.vehicles.push(playerSportsCar);

    // Spawn Airplanes at Airport Runway
    this.city.spawnPoints.airplanes.forEach((spawn) => {
      const plane = new Airplane(this.scene, this.city, spawn);
      this.airplanes.push(plane);
    });
  }

  rotateCamera(deltaYaw, deltaPitch) {
    this.cameraYaw += deltaYaw;
    this.cameraPitch = Math.max(0.1, Math.min(1.2, this.cameraPitch + deltaPitch));
  }

  onWindowResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  toggleVehicleEntry() {
    if (this.player.state === 'in_car') {
      // Exit Car
      const car = this.player.currentVehicle;
      car.isDrivenByPlayer = false;
      car.driver = null;

      this.player.state = 'on_foot';
      this.player.currentVehicle = null;
      this.player.position.copy(car.position).add(new THREE.Vector3(2.2, 0, 0));
      this.player.velocity.set(0, 0, 0);

      soundManager.stopEngine();
      return;
    }

    if (this.player.state === 'in_plane') {
      // Exit Airplane
      const plane = this.player.currentVehicle;
      plane.isPilotedByPlayer = false;
      plane.pilot = null;

      this.player.state = 'on_foot';
      this.player.currentVehicle = null;
      this.player.position.copy(plane.position).add(new THREE.Vector3(3.5, 0, 0));
      this.player.velocity.set(0, 0, 0);

      soundManager.stopEngine();
      return;
    }

    // Try Enter Nearest Airplane
    let nearestPlane = null;
    let minDistP = 5.5;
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
      soundManager.playHorn(); // pilot ready chime
      return;
    }

    // Try Enter Nearest Car
    let nearestCar = null;
    let minDistC = 4.5;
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

  // Gunfire Alert: scares pedestrians and alerts police
  triggerGunfireAlert(origin) {
    this.npcManager.alertNearbyNPCs(origin, 30);

    // If firing weapon near police or repeatedly, gain wanted star
    if (Math.random() > 0.4) {
      this.policeSystem.alertCrime(origin, 1, this.player);
    }
  }

  // Bullet hit detection against NPCs, police, vehicles, and player
  handleBulletShot(origin, direction, damage, range, shooter) {
    const ray = new THREE.Ray(origin, direction.clone().normalize());

    // Tracer line visual
    let hitPoint = origin.clone().addScaledVector(direction, range);

    // 1. Check Buildings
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

    // 2. Check Vehicles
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

    // 3. Check NPCs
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

    // 4. Check Police Officers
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

    // 5. Check Player (if shooter is cop)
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

    // Spawn visible bullet tracer beam
    this.createTracer(origin, hitPoint);
  }

  createTracer(start, end) {
    const geo = new THREE.BufferGeometry().setFromPoints([start, end]);
    const mat = new THREE.LineBasicMaterial({ color: 0xffe600, transparent: true, opacity: 0.9 });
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
      velocity: direction.clone().normalize().multiplyScalar(42.0),
      life: 2.5,
      shooter: shooter
    });
  }

  spawnBomb(origin, shooter) {
    const geo = new THREE.SphereGeometry(0.4, 8, 8);
    const mat = new THREE.MeshLambertMaterial({ color: 0x111111 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(origin);
    this.scene.add(mesh);

    this.bombs.push({
      mesh: mesh,
      velocity: new THREE.Vector3(0, -18.0, 0),
      shooter: shooter
    });
  }

  createExplosion(pos, radius = 12, damage = 220) {
    soundManager.playExplosion(1.0);
    this.screenShake = 0.6;

    // Fireball Mesh
    const sphereGeo = new THREE.SphereGeometry(radius * 0.4, 8, 8);
    const sphereMat = new THREE.MeshBasicMaterial({ color: 0xffaa00, transparent: true, opacity: 0.85 });
    const blastMesh = new THREE.Mesh(sphereGeo, sphereMat);
    blastMesh.position.copy(pos);
    this.scene.add(blastMesh);

    this.particles.push({
      mesh: blastMesh,
      scaleSpeed: 24,
      fadeSpeed: 2.2,
      opacity: 0.85
    });

    // Damage all nearby entities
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
      const dot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshBasicMaterial({ color: 0xffcc00 }));
      dot.position.copy(pos);
      this.scene.add(dot);
      this.particles.push({
        mesh: dot,
        vel: new THREE.Vector3((Math.random() - 0.5) * 6, Math.random() * 6, (Math.random() - 0.5) * 6),
        gravity: -18,
        fadeSpeed: 3.5,
        opacity: 1.0
      });
    }
  }

  createBlood(pos) {
    for (let i = 0; i < 4; i++) {
      const dot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), new THREE.MeshBasicMaterial({ color: 0xaa1111 }));
      dot.position.copy(pos);
      this.scene.add(dot);
      this.particles.push({
        mesh: dot,
        vel: new THREE.Vector3((Math.random() - 0.5) * 4, Math.random() * 4, (Math.random() - 0.5) * 4),
        gravity: -16,
        fadeSpeed: 2.8,
        opacity: 1.0
      });
    }
  }

  animate() {
    requestAnimationFrame(() => this.animate());

    const dt = Math.min(this.clock.getDelta(), 0.08); // Prevent large delta spikes on background tabs

    // Update Player & Controls
    const input = this.controls.input;

    // Player Shooting
    if (input.shoot) {
      this.player.shoot(this);
    }

    this.player.update(dt, input, this.cameraYaw);

    // Update Vehicles
    this.vehicles.forEach((v) => v.update(dt, input));

    // Update Airplanes
    this.airplanes.forEach((p) => p.update(dt, input, this));

    // Update NPCs & Pickups
    this.npcManager.update(dt, this.player, this);

    // Update Police
    this.policeSystem.update(dt, this.player, this);

    // Update Rockets
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      r.mesh.position.addScaledVector(r.velocity, dt);
      r.life -= dt;

      // Check impact with buildings or ground
      const col = this.city.checkCollision(r.mesh.position, 0.8);
      if (col || r.mesh.position.y <= 0.2 || r.life <= 0) {
        this.createExplosion(r.mesh.position, 12, 260);
        this.scene.remove(r.mesh);
        this.rockets.splice(i, 1);
      }
    }

    // Update Bombs
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i];
      b.mesh.position.addScaledVector(b.velocity, dt);
      if (b.mesh.position.y <= 0.2) {
        this.createExplosion(b.mesh.position, 18, 350);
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

    // Update Camera
    this.updateCamera(dt);

    // Update Mobile HUD
    this.controls.updateHUD(this.player);

    // Render Scene
    this.renderer.render(this.scene, this.camera);
  }

  updateCamera(dt) {
    let focusPos = this.player.position.clone();
    let targetDist = this.cameraDistance;

    if (this.player.state === 'in_car' && this.player.currentVehicle) {
      focusPos.copy(this.player.currentVehicle.position);
      targetDist = 13.0;
    } else if (this.player.state === 'in_plane' && this.player.currentVehicle) {
      focusPos.copy(this.player.currentVehicle.position);
      targetDist = 20.0;
    }

    // Smooth target follow
    this.cameraTarget.lerp(focusPos.add(new THREE.Vector3(0, 1.4, 0)), dt * 8);

    // Spherical coords for camera offset
    const offsetX = Math.sin(this.cameraYaw) * Math.cos(this.cameraPitch) * targetDist;
    const offsetY = Math.sin(this.cameraPitch) * targetDist;
    const offsetZ = Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch) * targetDist;

    this.camera.position.set(
      this.cameraTarget.x + offsetX,
      this.cameraTarget.y + offsetY,
      this.cameraTarget.z + offsetZ
    );

    // Screen shake
    if (this.screenShake > 0) {
      this.camera.position.x += (Math.random() - 0.5) * this.screenShake;
      this.camera.position.y += (Math.random() - 0.5) * this.screenShake;
      this.screenShake = Math.max(0, this.screenShake - dt * 2.0);
    }

    this.camera.lookAt(this.cameraTarget);

    // Sunlight follows player to keep shadow map focused
    this.sunLight.position.set(this.cameraTarget.x + 100, 180, this.cameraTarget.z + 80);
    this.sunLight.target.position.copy(this.cameraTarget);
    this.sunLight.target.updateMatrixWorld();
  }
}

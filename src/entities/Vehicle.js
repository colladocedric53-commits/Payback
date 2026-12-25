import * as THREE from 'three';
import { soundManager } from '../audio/SoundManager.js';
import { modelLibrary } from '../world/ModelLibrary.js';

export const VEHICLE_CATALOG = {
  supercar: {
    name: 'Apex GT',
    models: ['k_car_race_future'],
    length: 4.7,
    topSpeed: 44.0,
    boostSpeed: 56.0,
    accel: 30.0,
    brake: 38.0,
    turnSpeed: 3.6,
    driftFriction: 0.90,
    maxHealth: 130,
    mass: 1.1,
    radius: 2.1,
    color: 0xff2a55
  },
  racecar: {
    name: 'Track Formula',
    models: ['k_car_race'],
    length: 4.5,
    topSpeed: 42.0,
    boostSpeed: 54.0,
    accel: 29.0,
    brake: 36.0,
    turnSpeed: 3.8,
    driftFriction: 0.89,
    maxHealth: 115,
    mass: 0.95,
    radius: 2.0,
    color: 0xe62020
  },
  sports: {
    name: 'Super GT Coupe',
    models: ['car_coupe'],
    length: 4.6,
    topSpeed: 39.0,
    boostSpeed: 50.0,
    accel: 25.0,
    brake: 32.0,
    turnSpeed: 3.5,
    driftFriction: 0.87,
    maxHealth: 135,
    mass: 1.25,
    radius: 2.1,
    color: 0xe62020
  },
  sport_sedan: {
    name: 'Turbo RS',
    models: ['k_car_sedan_sports'],
    length: 4.5,
    topSpeed: 36.0,
    boostSpeed: 46.0,
    accel: 23.0,
    brake: 30.0,
    turnSpeed: 3.3,
    driftFriction: 0.88,
    maxHealth: 140,
    mass: 1.3,
    radius: 2.05,
    color: 0x00bcd4
  },
  hatch_sport: {
    name: 'Rally Hatch',
    models: ['k_car_hatchback_sports'],
    length: 4.3,
    topSpeed: 34.0,
    boostSpeed: 44.0,
    accel: 23.0,
    brake: 29.0,
    turnSpeed: 3.6,
    driftFriction: 0.85,
    maxHealth: 130,
    mass: 1.15,
    radius: 2.0,
    color: 0xff6d00
  },
  muscle: {
    name: 'V8 Wagon',
    models: ['car_wagon'],
    length: 4.7,
    topSpeed: 34.0,
    boostSpeed: 44.0,
    accel: 23.0,
    brake: 27.0,
    turnSpeed: 3.0,
    driftFriction: 0.82,
    maxHealth: 155,
    mass: 1.5,
    radius: 2.15,
    color: 0xf4c430
  },
  sedan: {
    name: 'City Sedan',
    models: ['k_car_sedan', 'car_hatchback_red', 'car_hatchback_blue'],
    length: 4.4,
    topSpeed: 29.0,
    boostSpeed: 38.0,
    accel: 18.0,
    brake: 25.0,
    turnSpeed: 3.0,
    driftFriction: 0.91,
    maxHealth: 140,
    mass: 1.35,
    radius: 2.0,
    color: 0x4a7c59
  },
  suv: {
    name: 'Urban SUV',
    models: ['k_car_suv'],
    length: 4.7,
    topSpeed: 28.0,
    boostSpeed: 36.0,
    accel: 17.0,
    brake: 24.0,
    turnSpeed: 2.8,
    driftFriction: 0.92,
    maxHealth: 180,
    mass: 1.8,
    radius: 2.2,
    color: 0x3b82f6
  },
  luxury: {
    name: 'Executive SUV',
    models: ['k_car_suv_luxury'],
    length: 4.9,
    topSpeed: 32.0,
    boostSpeed: 41.0,
    accel: 20.0,
    brake: 27.0,
    turnSpeed: 2.9,
    driftFriction: 0.91,
    maxHealth: 190,
    mass: 1.9,
    radius: 2.25,
    color: 0x1e293b
  },
  taxi: {
    name: 'Metro Taxi',
    models: ['k_car_taxi', 'car_hatchback_yellow'],
    length: 4.5,
    topSpeed: 30.0,
    boostSpeed: 39.0,
    accel: 19.0,
    brake: 26.0,
    turnSpeed: 3.1,
    driftFriction: 0.91,
    maxHealth: 145,
    mass: 1.4,
    radius: 2.05,
    color: 0xffcc00
  },
  van: {
    name: 'Cargo Van',
    models: ['k_car_van'],
    length: 4.9,
    topSpeed: 25.0,
    boostSpeed: 32.0,
    accel: 14.0,
    brake: 22.0,
    turnSpeed: 2.5,
    driftFriction: 0.94,
    maxHealth: 200,
    mass: 2.1,
    radius: 2.3,
    color: 0xe2e8f0
  },
  delivery: {
    name: 'Box Truck',
    models: ['k_car_delivery'],
    length: 5.5,
    topSpeed: 23.0,
    boostSpeed: 30.0,
    accel: 12.5,
    brake: 20.0,
    turnSpeed: 2.3,
    driftFriction: 0.95,
    maxHealth: 240,
    mass: 2.6,
    radius: 2.55,
    color: 0xd97706
  },
  pickup: {
    name: 'Utility Pickup',
    models: ['k_car_truck', 'k_car_truck_flat'],
    length: 5.0,
    topSpeed: 27.0,
    boostSpeed: 35.0,
    accel: 16.0,
    brake: 23.0,
    turnSpeed: 2.7,
    driftFriction: 0.92,
    maxHealth: 210,
    mass: 2.0,
    radius: 2.3,
    color: 0x2b5c8f
  },
  garbage: {
    name: 'Garbage Truck',
    models: ['k_car_garbage_truck'],
    length: 6.0,
    topSpeed: 20.0,
    boostSpeed: 26.0,
    accel: 10.5,
    brake: 18.0,
    turnSpeed: 2.0,
    driftFriction: 0.96,
    maxHealth: 340,
    mass: 3.6,
    radius: 2.7,
    color: 0x2e7d32
  },
  ambulance: {
    name: 'EMS Ambulance',
    models: ['k_car_ambulance'],
    length: 5.4,
    topSpeed: 31.0,
    boostSpeed: 40.0,
    accel: 19.0,
    brake: 26.0,
    turnSpeed: 2.7,
    driftFriction: 0.93,
    maxHealth: 220,
    mass: 2.3,
    radius: 2.45,
    color: 0xf8fafc,
    emergency: 'ems'
  },
  firetruck: {
    name: 'Fire Engine',
    models: ['k_car_firetruck'],
    length: 6.2,
    topSpeed: 26.0,
    boostSpeed: 34.0,
    accel: 14.0,
    brake: 21.0,
    turnSpeed: 2.2,
    driftFriction: 0.95,
    maxHealth: 360,
    mass: 3.8,
    radius: 2.75,
    color: 0xdc2626,
    emergency: 'fire'
  },
  police: {
    name: 'Police Interceptor',
    models: ['k_car_police'],
    length: 4.8,
    topSpeed: 36.0,
    boostSpeed: 46.0,
    accel: 23.0,
    brake: 30.0,
    turnSpeed: 3.3,
    driftFriction: 0.90,
    maxHealth: 185,
    mass: 1.65,
    radius: 2.15,
    color: 0x111827,
    emergency: 'police'
  },
  swat_van: {
    name: 'SWAT Enforcer',
    models: ['k_car_tractor_police'],
    length: 5.4,
    topSpeed: 30.0,
    boostSpeed: 38.0,
    accel: 18.0,
    brake: 24.0,
    turnSpeed: 2.6,
    driftFriction: 0.93,
    maxHealth: 350,
    mass: 3.4,
    radius: 2.55,
    color: 0x0f172a,
    emergency: 'police'
  },
  // Legacy alias
  truck: null
};
VEHICLE_CATALOG.truck = VEHICLE_CATALOG.delivery;

export class Vehicle {
  constructor(scene, city, type = 'sedan', position = new THREE.Vector3(), options = {}) {
    this.scene = scene;
    this.city = city;
    this.type = VEHICLE_CATALOG[type] ? type : 'sedan';
    this.specs = VEHICLE_CATALOG[this.type];

    // Locomotion & Physics (y = 0 grounded!)
    this.position = new THREE.Vector3(position.x, 0, position.z);
    this.velocity = new THREE.Vector3();
    this.forward = new THREE.Vector3(0, 0, 1);
    this.rotation = options.yaw !== undefined ? options.yaw : 0;
    this.steering = 0;
    this.speed = 0;
    this.prevSpeed = 0;

    // Suspension visual tilt
    this.bodyPitch = 0;
    this.bodyRoll = 0;

    // Nitro Boost System
    this.nitro = 100;
    this.maxNitro = 100;
    this.isBoosting = false;
    this.isBraking = false;

    // Health & Damage
    this.maxHealth = this.specs.maxHealth;
    this.health = this.maxHealth;
    this.isDestroyed = false;
    this.destroyedTimer = 0;
    this.smokeTimer = 0;

    // Role / State
    this.isDrivenByPlayer = false;
    this.isPolice = this.type === 'police' || this.type === 'swat_van';
    this.isTraffic = !!options.isTraffic;
    this.isParked = !!options.isParked;
    this.isPoliceChasing = false;
    this.driver = null;
    this.targetPlayer = null;

    // Traffic Lane Navigation State
    this.laneAxis = options.laneAxis || 'z';
    this.laneDir = options.laneDir || 1;
    this.roadCoord = options.roadCoord !== undefined ? options.roadCoord : 0;
    this.cruiseSpeed = (options.cruiseSpeed || (9.5 + Math.random() * 5.0));
    this.lastIntersectionKey = '';
    this.honkCooldown = 0;

    // Police AI state
    this.copsDisembarked = false;
    this.disembarkTimer = 0;
    this.stuckTimer = 0;
    this.reverseTimer = 0;

    // Lights
    this.sirenTimer = Math.random() * 6;
    this.headlightMat = null;
    this.taillightMat = null;
    this.redLightMat = null;
    this.blueLightMat = null;

    // Visual Hierarchy: mesh -> bodyGroup -> 3D model + lights
    this.mesh = new THREE.Group();
    this.bodyGroup = new THREE.Group();
    this.mesh.add(this.bodyGroup);
    this.wheels = [];
    this.radius = this.specs.radius;

    this.buildVisuals();

    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.rotation;
    this.scene.add(this.mesh);
  }

  buildVisuals() {
    // Pick an available 3D model from catalog
    const available = (this.specs.models || []).filter((m) => modelLibrary.has(m));
    if (available.length > 0) {
      const modelName = available[Math.floor(Math.random() * available.length)];
      const inst = modelLibrary.instance(modelName, { length: this.specs.length });
      if (inst) {
        this.bodyGroup.add(inst);
        this.setupModelWheels(inst);
        this.attachVehicleLights(inst);
        return;
      }
    }
    // Procedural fallback if a model isn't loaded
    this.buildProceduralMesh();
  }

  setupModelWheels(inst) {
    this.wheels = [];
    const rawWheels = modelLibrary.collectWheels(inst);
    const localBox = new THREE.Box3();
    const center = new THREE.Vector3();

    rawWheels.forEach((w) => {
      const isFront = /_F|front/i.test(w.name);
      // Wrap each wheel in a steering pivot right at its local center
      const parent = w.parent;
      if (!parent) return;

      const pivot = new THREE.Group();
      if (w.position.lengthSq() > 0.0001) {
        pivot.position.copy(w.position);
        w.position.set(0, 0, 0);
      } else if (w.isMesh && w.geometry) {
        w.geometry = w.geometry.clone();
        w.geometry.computeBoundingBox();
        localBox.copy(w.geometry.boundingBox);
        localBox.getCenter(center);
        w.geometry.translate(-center.x, -center.y, -center.z);
        pivot.position.copy(center);
      }
      parent.add(pivot);
      pivot.add(w);

      this.wheels.push({ hub: pivot, mesh: w, isFront });
    });
  }

  attachVehicleLights(inst) {
    inst.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(inst);
    const size = new THREE.Vector3();
    box.getSize(size);
    const halfW = size.x * 0.34;
    const frontZ = box.max.z + 0.03;
    const rearZ = box.min.z - 0.03;
    const lightY = Math.max(0.45, size.y * 0.36);

    // Headlight glow lenses + subtle ground beam planes (visible at dusk/night)
    this.headlightMat = new THREE.MeshBasicMaterial({ color: 0xfff8dc });
    const hlGeo = new THREE.BoxGeometry(0.28, 0.14, 0.05);
    [-halfW, halfW].forEach((lx) => {
      const hl = new THREE.Mesh(hlGeo, this.headlightMat);
      hl.position.set(lx, lightY, frontZ);
      this.bodyGroup.add(hl);
    });

    // Soft conical gradient headlight beam for night driving (AdditiveBlending)
    if (!Vehicle._headlightTex) {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, 128, 128);
      const drawBeam = (cx) => {
        const grad = ctx.createRadialGradient(cx, 124, 2, cx, 64, 72);
        grad.addColorStop(0, 'rgba(255, 248, 210, 0.85)');
        grad.addColorStop(0.45, 'rgba(255, 240, 175, 0.35)');
        grad.addColorStop(1, 'rgba(255, 240, 175, 0.0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(cx - 12, 128);
        ctx.lineTo(cx - 46, 0);
        ctx.lineTo(cx + 46, 0);
        ctx.lineTo(cx + 12, 128);
        ctx.closePath();
        ctx.fill();
      };
      drawBeam(38);
      drawBeam(90);
      Vehicle._headlightTex = new THREE.CanvasTexture(c);
    }

    this.beamMat = new THREE.MeshBasicMaterial({
      map: Vehicle._headlightTex,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const beamGeo = new THREE.PlaneGeometry(size.x * 2.1, 10.5);
    beamGeo.rotateX(-Math.PI / 2);
    this.headlightBeam = new THREE.Mesh(beamGeo, this.beamMat);
    this.headlightBeam.position.set(0, 0.09, frontZ + 5.1);
    this.bodyGroup.add(this.headlightBeam);

    // Taillights / Brake lights
    this.taillightMat = new THREE.MeshBasicMaterial({ color: 0x881111 });
    const tlGeo = new THREE.BoxGeometry(0.32, 0.14, 0.05);
    [-halfW, halfW].forEach((lx) => {
      const tl = new THREE.Mesh(tlGeo, this.taillightMat);
      tl.position.set(lx, lightY, rearZ);
      this.bodyGroup.add(tl);
    });

    // Emergency Roof Lightbar for Police / SWAT / Ambulance / Firetruck
    if (this.specs.emergency) {
      const barY = box.max.y + 0.08;
      const barZ = this.type === 'firetruck' ? box.max.z * 0.45 : 0.05;

      const base = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 0.12, 0.28),
        new THREE.MeshLambertMaterial({ color: 0x18181b })
      );
      base.position.set(0, barY, barZ);
      this.bodyGroup.add(base);

      const isPoliceBar = this.specs.emergency === 'police';
      this.redLightMat = new THREE.MeshBasicMaterial({ color: 0xff1111 });
      this.blueLightMat = new THREE.MeshBasicMaterial({ color: isPoliceBar ? 0x1177ff : 0xffffff });

      const leftL = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.16, 0.26), this.redLightMat);
      leftL.position.set(-0.32, barY + 0.08, barZ);
      this.bodyGroup.add(leftL);

      const rightL = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.16, 0.26), this.blueLightMat);
      rightL.position.set(0.32, barY + 0.08, barZ);
      this.bodyGroup.add(rightL);
    }

    // Taxi roof sign if rally yellow model was picked
    if (this.type === 'taxi' && inst.userData.modelName === 'car_hatchback_yellow') {
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(0.75, 0.22, 0.28),
        new THREE.MeshBasicMaterial({ color: 0xffe066 })
      );
      sign.position.set(0, box.max.y + 0.12, -0.05);
      this.bodyGroup.add(sign);
    }
  }

  buildProceduralMesh() {
    const bodyMat = new THREE.MeshLambertMaterial({ color: this.specs.color });
    const darkMat = new THREE.MeshLambertMaterial({ color: 0x1a1a1a });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x1a2634, roughness: 0.15, metalness: 0.8 });
    const len = this.specs.length;
    const width = 2.0;
    const height = 0.85;

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(width, height, len), bodyMat);
    chassis.position.y = height / 2 + 0.35;
    chassis.castShadow = true;
    this.bodyGroup.add(chassis);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(width * 0.82, 0.65, len * 0.52), glassMat);
    cabin.position.set(0, height + 0.65, -0.1);
    this.bodyGroup.add(cabin);

    const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.25, 10);
    wheelGeo.rotateZ(Math.PI / 2);
    [
      { x: -1.04, z: len * 0.32, isFront: true },
      { x: 1.04, z: len * 0.32, isFront: true },
      { x: -1.04, z: -len * 0.32, isFront: false },
      { x: 1.04, z: -len * 0.32, isFront: false }
    ].forEach((off) => {
      const hub = new THREE.Group();
      hub.position.set(off.x, 0.38, off.z);
      const wMesh = new THREE.Mesh(wheelGeo, darkMat);
      hub.add(wMesh);
      this.bodyGroup.add(hub);
      this.wheels.push({ hub, mesh: wMesh, isFront: off.isFront });
    });

    this.attachVehicleLights(this.bodyGroup);
  }

  update(dt, input = {}, worldGame) {
    if (this.isDestroyed) {
      this.destroyedTimer += dt;
      // Smoldering wreckage smoke
      this.smokeTimer += dt;
      if (this.smokeTimer > 0.35 && this.destroyedTimer < 16 && worldGame) {
        this.smokeTimer = 0;
        worldGame.createSmoke(this.position.clone().add(new THREE.Vector3(0, 1.0, 0)), 0x1a1a1a, 1.4);
      }
      return;
    }

    this.prevSpeed = this.speed;
    this.isBraking = false;
    if (this.honkCooldown > 0) this.honkCooldown -= dt;

    // Emergency flashing lightbars
    if (this.redLightMat && this.blueLightMat) {
      const lightsOn = this.isPoliceChasing || this.isDrivenByPlayer || this.specs.emergency !== 'police';
      if (lightsOn) {
        this.sirenTimer += dt * 10.0;
        const flip = Math.sin(this.sirenTimer) > 0;
        const isPoliceBar = this.specs.emergency === 'police';
        this.redLightMat.color.setHex(flip ? 0xff1111 : 0x330505);
        this.blueLightMat.color.setHex(flip ? (isPoliceBar ? 0x061533 : 0x333333) : (isPoliceBar ? 0x1199ff : 0xffffff));
      } else {
        this.redLightMat.color.setHex(0x440808);
        this.blueLightMat.color.setHex(0x081a44);
      }
    }

    // Update Headlight Beam for Night
    const night = worldGame?.nightFactor || 0;
    if (this.beamMat) {
      const active = !this.isParked || this.isDrivenByPlayer;
      this.beamMat.opacity = active ? Math.max(0, (night - 0.2) * 0.34) : 0;
    }

    // Behavior dispatch
    if (this.isDrivenByPlayer) {
      this.isParked = false;
      this.handlePlayerDriving(dt, input, worldGame);
    } else if (this.isPolice && this.isPoliceChasing) {
      this.isParked = false;
      this.handlePoliceAI(dt, worldGame);
    } else if (this.isTraffic && !this.isParked) {
      this.handleTrafficAI(dt, worldGame);
    } else {
      // Parked vehicle rolls to a halt
      this.speed *= Math.pow(0.85, dt * 60);
      if (Math.abs(this.speed) < 0.1) this.speed = 0;
      if (Math.abs(this.speed) > 0.1) {
        const nextPos = this.position.clone().addScaledVector(this.forward, this.speed * dt);
        if (!this.city.checkCollision(nextPos, this.radius)) this.position.copy(nextPos);
        else this.speed = 0;
      }
    }

    // Brake light brightness
    if (this.taillightMat) {
      const bright = this.isBraking || this.speed < -0.5;
      this.taillightMat.color.setHex(bright ? 0xff2211 : (night > 0.35 ? 0xaa1111 : 0x551010));
    }

    // Engine Audio for Player Driver
    if (this.isDrivenByPlayer) {
      const speedRatio = Math.abs(this.speed) / this.specs.topSpeed;
      soundManager.updateEngineSound(speedRatio, false, true, this.isBoosting);
    }

    // Damage smoke & fire
    const hpRatio = this.health / this.maxHealth;
    if (hpRatio < 0.45 && worldGame) {
      this.smokeTimer += dt;
      if (this.smokeTimer > (hpRatio < 0.2 ? 0.14 : 0.28)) {
        this.smokeTimer = 0;
        const hoodPos = this.position.clone().add(
          new THREE.Vector3(0, 1.15, this.specs.length * 0.32).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.rotation)
        );
        worldGame.createSmoke(hoodPos, hpRatio < 0.2 ? 0x222222 : 0x6b7280, 0.9);
        if (hpRatio < 0.2) {
          worldGame.createSparks(hoodPos);
          this.health -= dt * 5; // Slowly burns down when critically damaged
          if (this.health <= 0) this.explode(worldGame);
        }
      }
    }

    // Suspension pitch & roll feel
    const accelVal = dt > 0.001 ? (this.speed - this.prevSpeed) / dt : 0;
    const targetPitch = Math.max(-0.06, Math.min(0.06, -accelVal * 0.0022));
    const targetRoll = Math.max(-0.08, Math.min(0.08, -this.steering * (this.speed / this.specs.topSpeed) * 0.14));
    this.bodyPitch += (targetPitch - this.bodyPitch) * Math.min(1, dt * 8);
    this.bodyRoll += (targetRoll - this.bodyRoll) * Math.min(1, dt * 8);
    this.bodyGroup.rotation.x = this.bodyPitch;
    this.bodyGroup.rotation.z = this.bodyRoll;

    // Wheel Animation (accurate spinning + front steering!)
    this.wheels.forEach((w) => {
      w.mesh.rotation.x += (this.speed / 0.36) * dt;
      if (w.isFront && w.hub) {
        w.hub.rotation.y = this.steering;
      }
    });

    // Check vehicle vs NPC / Police collisions when moving fast
    if (Math.abs(this.speed) > 5.5 && worldGame) {
      this.checkPedestrianHits(worldGame);
    }

    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.rotation;
  }

  handlePlayerDriving(dt, input, worldGame) {
    // Combine dedicated pedals AND virtual joystick / WASD seamlessly!
    const rawThrottle = Math.abs(input.driveThrottle || 0) > 0.02
      ? input.driveThrottle
      : (input.moveZ !== undefined ? -input.moveZ : 0);

    const rawSteer = Math.abs(input.driveSteer || 0) > 0.02
      ? input.driveSteer
      : (input.moveX || 0);

    const handbrake = !!input.handbrake;
    const nitroPressed = !!input.nitro;

    // Nitro Boost
    if (nitroPressed && this.nitro > 1 && rawThrottle > 0.1 && !handbrake) {
      this.isBoosting = true;
      this.nitro = Math.max(0, this.nitro - dt * 32);
      soundManager.playNitro();

      if (worldGame && Math.random() > 0.25) {
        const exhaustPos = this.position.clone().add(
          new THREE.Vector3((Math.random() - 0.5) * 0.6, 0.35, -this.specs.length * 0.48)
            .applyAxisAngle(new THREE.Vector3(0, 1, 0), this.rotation)
        );
        worldGame.createNitroFlame(exhaustPos);
      }
    } else {
      this.isBoosting = false;
      this.nitro = Math.min(this.maxNitro, this.nitro + dt * 14);
    }

    const currentMaxSpeed = this.isBoosting ? this.specs.boostSpeed : this.specs.topSpeed;
    const currentAccel = this.isBoosting ? this.specs.accel * 1.75 : this.specs.accel;

    // Speed-sensitive steering (drifting gives sharper rotation!)
    const speedNorm = Math.min(1, Math.abs(this.speed) / this.specs.topSpeed);
    const speedFactor = Math.max(0.38, 1.0 - speedNorm * 0.42);
    const driftBonus = handbrake ? 1.38 : 1.0;
    const targetSteer = -rawSteer * 0.58 * speedFactor;
    this.steering += (targetSteer - this.steering) * Math.min(1, dt * 13);

    if (Math.abs(this.speed) > 0.35) {
      const turnDir = this.speed >= 0 ? 1 : -1;
      const steerAuth = Math.min(1, Math.abs(this.speed) / 6.0);
      this.rotation += this.steering * (this.specs.turnSpeed * driftBonus * turnDir) * steerAuth * dt;
    }

    this.forward.set(Math.sin(this.rotation), 0, Math.cos(this.rotation)).normalize();

    // Acceleration & Braking
    if (rawThrottle > 0.05) {
      if (this.speed < -0.5) {
        this.isBraking = true;
        this.speed += this.specs.brake * rawThrottle * dt;
      } else {
        this.speed += currentAccel * rawThrottle * dt;
        if (this.speed > currentMaxSpeed) this.speed = currentMaxSpeed;
      }
    } else if (rawThrottle < -0.05) {
      if (this.speed > 0.5) {
        this.isBraking = true;
        this.speed -= this.specs.brake * Math.abs(rawThrottle) * dt;
      } else {
        this.speed -= this.specs.accel * 0.65 * Math.abs(rawThrottle) * dt;
        if (this.speed < -this.specs.topSpeed * 0.42) this.speed = -this.specs.topSpeed * 0.42;
      }
    } else {
      this.speed *= Math.pow(0.92, dt * 60);
      if (Math.abs(this.speed) < 0.15) this.speed = 0;
    }

    // Handbrake Drifting
    if (handbrake && Math.abs(this.speed) > 3.5) {
      this.isBraking = true;
      this.speed *= Math.pow(this.specs.driftFriction, dt * 60);
      soundManager.playTireScreech();
      if (worldGame && Math.random() > 0.45) {
        const tirePos = this.position.clone().add(
          new THREE.Vector3((Math.random() > 0.5 ? 0.8 : -0.8), 0.15, -this.specs.length * 0.32)
            .applyAxisAngle(new THREE.Vector3(0, 1, 0), this.rotation)
        );
        worldGame.createSmoke(tirePos, 0xd1d5db, 0.55);
      }
    }

    // Move with smooth wall sliding & vehicle collisions
    this.moveWithCollisions(dt, worldGame, true);
  }

  moveWithCollisions(dt, worldGame, isPlayer) {
    const step = this.speed * dt;
    const nextPos = this.position.clone().addScaledVector(this.forward, step);

    // 1. Building / Wall Collision (try X and Z separately for smooth wall sliding)
    const colFull = this.city.checkCollision(nextPos, this.radius * 0.88);
    if (colFull) {
      const impact = Math.abs(this.speed);
      const tryX = new THREE.Vector3(nextPos.x, 0, this.position.z);
      const tryZ = new THREE.Vector3(this.position.x, 0, nextPos.z);
      const canX = !this.city.checkCollision(tryX, this.radius * 0.88);
      const canZ = !this.city.checkCollision(tryZ, this.radius * 0.88);

      if (canX && !canZ) {
        this.position.x = tryX.x;
        this.speed *= 0.72;
      } else if (canZ && !canX) {
        this.position.z = tryZ.z;
        this.speed *= 0.72;
      } else {
        this.speed = -this.speed * 0.35;
      }

      if (impact > 9.0 && isPlayer) {
        soundManager.playExplosion(0.32);
        this.takeDamage(impact * 1.1, worldGame);
        if (worldGame) {
          worldGame.screenShake = Math.max(worldGame.screenShake, Math.min(0.5, impact * 0.015));
          worldGame.createSparks(nextPos.clone().add(new THREE.Vector3(0, 0.8, 0)));
        }
      }
      return;
    }

    // 2. Vehicle-to-Vehicle Collision with Mass-Based Momentum Transfer
    if (worldGame) {
      const allVehicles = worldGame.getAllVehicles();
      for (let i = 0; i < allVehicles.length; i++) {
        const other = allVehicles[i];
        if (other === this || other.isDestroyed) continue;
        const dx = nextPos.x - other.position.x;
        const dz = nextPos.z - other.position.z;
        const minDist = (this.radius + other.radius) * 0.82;
        const distSq = dx * dx + dz * dz;
        if (distSq < minDist * minDist && distSq > 0.0001) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const nz = dz / dist;
          const overlap = minDist - dist;

          const m1 = this.specs.mass || 1.4;
          const m2 = other.specs.mass || 1.4;
          const totalM = m1 + m2;

          // Separate vehicles proportionally by inverse mass
          nextPos.x += nx * overlap * (m2 / totalM);
          nextPos.z += nz * overlap * (m2 / totalM);
          const otherPush = new THREE.Vector3(
            other.position.x - nx * overlap * (m1 / totalM),
            0,
            other.position.z - nz * overlap * (m1 / totalM)
          );
          if (!this.city.checkCollision(otherPush, other.radius * 0.85)) {
            other.position.copy(otherPush);
          }

          const relSpeed = Math.abs(this.speed) + Math.abs(other.speed);
          if (relSpeed > 7.0) {
            if (isPlayer) {
              soundManager.playExplosion(0.26);
              worldGame.screenShake = Math.max(worldGame.screenShake, Math.min(0.4, relSpeed * 0.012));
              // Ramming a police car raises wanted level!
              if (other.isPolice && this.driver) {
                this.driver.increaseWantedLevel(1);
              }
            }
            const mid = nextPos.clone().lerp(other.position, 0.5).add(new THREE.Vector3(0, 0.8, 0));
            worldGame.createSparks(mid);
            this.takeDamage(relSpeed * 0.45 * (m2 / m1), worldGame);
            other.takeDamage(relSpeed * 0.75 * (m1 / m2), worldGame);
            other.isParked = false;
            other.speed = Math.max(other.speed, this.speed * 0.45 * (m1 / m2));
            this.speed *= 0.55;
          } else {
            this.speed *= 0.4;
          }
          break;
        }
      }
    }

    this.position.copy(nextPos);
  }

  checkPedestrianHits(worldGame) {
    const impactSpeed = Math.abs(this.speed);
    const dmg = impactSpeed * 6.5;
    const hitRadius = this.radius + 0.55;
    const attacker = this.isDrivenByPlayer ? worldGame.player : null;

    // Check Civilian NPCs
    const npcs = worldGame.npcManager?.npcs || [];
    for (let i = 0; i < npcs.length; i++) {
      const npc = npcs[i];
      if (npc.isDead) continue;
      if (this.position.distanceTo(npc.position) < hitRadius) {
        npc.takeDamage(dmg, attacker, worldGame);
        worldGame.createBlood(npc.position.clone().add(new THREE.Vector3(0, 1.0, 0)));
        if (this.isDrivenByPlayer) soundManager.playMeleeHit();
      }
    }

    // Check Police Officers (only if player is driving)
    if (this.isDrivenByPlayer) {
      const cops = worldGame.policeSystem?.policeOfficers || [];
      for (let i = 0; i < cops.length; i++) {
        const cop = cops[i];
        if (cop.isDead) continue;
        if (this.position.distanceTo(cop.position) < hitRadius) {
          cop.takeDamage(dmg, attacker, worldGame);
          worldGame.createBlood(cop.position.clone().add(new THREE.Vector3(0, 1.0, 0)));
          soundManager.playMeleeHit();
        }
      }
    }
  }

  // ==================== SMART LANE-FOLLOWING TRAFFIC AI ====================
  handleTrafficAI(dt, worldGame) {
    const laneOffset = this.city.laneOffset;
    const forwardX = this.laneAxis === 'x' ? this.laneDir : 0;
    const forwardZ = this.laneAxis === 'z' ? this.laneDir : 0;

    // 1. Check upcoming intersection
    const posAlong = this.laneAxis === 'x' ? this.position.x : this.position.z;
    const nextGrid = this.laneDir > 0
      ? Math.ceil(posAlong / 100) * 100
      : Math.floor(posAlong / 100) * 100;
    const distToInter = Math.abs(nextGrid - posAlong);

    let desiredSpeed = this.cruiseSpeed;

    // 2. Stop at red/yellow traffic light before entering intersection
    if (distToInter > 11.5 && distToInter < 21.0 && Math.abs(nextGrid) <= 300 && Math.abs(this.roadCoord) <= 300) {
      if ((Math.abs(nextGrid) + Math.abs(this.roadCoord)) % 200 === 0) {
        if (this.city.isLightRedForAxis(this.laneAxis)) {
          desiredSpeed = 0;
          this.isBraking = true;
        }
      }
    }

    // 3. Turn decision right at intersection center
    if (distToInter < 6.0 && Math.abs(nextGrid) <= 400) {
      const ix = this.laneAxis === 'x' ? nextGrid : this.roadCoord;
      const iz = this.laneAxis === 'z' ? nextGrid : this.roadCoord;
      const key = `${ix},${iz}`;
      if (key !== this.lastIntersectionKey) {
        this.lastIntersectionKey = key;
        this.chooseNextLaneAtIntersection(ix, iz);
      }
    }

    // 4. Obstacle & Forward Vehicle Braking Check
    if (worldGame && desiredSpeed > 0) {
      const allVehicles = worldGame.getAllVehicles();
      for (let i = 0; i < allVehicles.length; i++) {
        const other = allVehicles[i];
        if (other === this) continue;
        const dx = other.position.x - this.position.x;
        const dz = other.position.z - this.position.z;
        const fwdDot = dx * this.forward.x + dz * this.forward.z;
        if (fwdDot > 0 && fwdDot < 12.5) {
          const sideDist = Math.abs(dx * -this.forward.z + dz * this.forward.x);
          if (sideDist < 2.6) {
            desiredSpeed = fwdDot < 6.5 ? 0 : Math.min(desiredSpeed, Math.max(0, other.speed * 0.8));
            this.isBraking = true;
            if (other.isDrivenByPlayer && fwdDot < 9 && this.honkCooldown <= 0) {
              this.honkCooldown = 4.5;
              if (this.position.distanceTo(worldGame.player.position) < 30) {
                soundManager.playHorn();
              }
            }
            break;
          }
        }
      }

      // Brake for on-foot player crossing the road
      if (worldGame.player.state === 'on_foot' && desiredSpeed > 0) {
        const dx = worldGame.player.position.x - this.position.x;
        const dz = worldGame.player.position.z - this.position.z;
        const fwdDot = dx * this.forward.x + dz * this.forward.z;
        const sideDist = Math.abs(dx * -this.forward.z + dz * this.forward.x);
        if (fwdDot > 0 && fwdDot < 9.5 && sideDist < 2.4) {
          desiredSpeed = 0;
          this.isBraking = true;
        }
      }
    }

    // 5. Steer smoothly toward target lane center
    let targetX = this.position.x + forwardX * 14;
    let targetZ = this.position.z + forwardZ * 14;
    if (this.laneAxis === 'x') {
      targetZ = this.roadCoord + (this.laneDir > 0 ? laneOffset : -laneOffset);
    } else {
      targetX = this.roadCoord + (this.laneDir > 0 ? -laneOffset : laneOffset);
    }

    const targetAngle = Math.atan2(targetX - this.position.x, targetZ - this.position.z);
    let diff = targetAngle - this.rotation;
    while (diff < -Math.PI) diff += Math.PI * 2;
    while (diff > Math.PI) diff -= Math.PI * 2;

    this.steering = Math.max(-0.5, Math.min(0.5, diff));
    this.rotation += Math.sign(diff) * Math.min(Math.abs(diff), 3.2 * dt);
    this.forward.set(Math.sin(this.rotation), 0, Math.cos(this.rotation)).normalize();

    // Smooth accel/braking
    const rate = desiredSpeed < this.speed ? 14.0 : 5.5;
    this.speed += (desiredSpeed - this.speed) * Math.min(1, dt * rate);

    const nextPos = this.position.clone().addScaledVector(this.forward, this.speed * dt);
    const col = this.city.checkCollision(nextPos, this.radius * 0.9);
    if (!col && Math.abs(nextPos.x) < 475 && Math.abs(nextPos.z) < 475 && !this.city.isInAirport(nextPos.x, nextPos.z)) {
      this.position.copy(nextPos);
    } else {
      // Turn around cleanly if hitting perimeter/obstacle
      this.laneDir = -this.laneDir;
      this.rotation += Math.PI;
      this.speed = 2.0;
    }
  }

  chooseNextLaneAtIntersection(ix, iz) {
    const candidates = [
      { axis: 'x', dir: 1, nx: ix + 50, nz: iz },
      { axis: 'x', dir: -1, nx: ix - 50, nz: iz },
      { axis: 'z', dir: 1, nx: ix, nz: iz + 50 },
      { axis: 'z', dir: -1, nx: ix, nz: iz - 50 }
    ].filter((c) => {
      // Avoid immediate U-turn unless dead end
      if (c.axis === this.laneAxis && c.dir === -this.laneDir) return false;
      if (Math.abs(c.nx) > 460 || Math.abs(c.nz) > 460) return false;
      if (this.city.isRoadSegmentInAirport(c.nx, c.nz)) return false;
      return true;
    });

    if (!candidates.length) {
      this.laneDir = -this.laneDir;
      return;
    }

    // Prefer going straight ~58% of the time for realistic traffic flow
    const straight = candidates.find((c) => c.axis === this.laneAxis && c.dir === this.laneDir);
    const chosen = (straight && Math.random() < 0.58)
      ? straight
      : candidates[Math.floor(Math.random() * candidates.length)];

    this.laneAxis = chosen.axis;
    this.laneDir = chosen.dir;
    this.roadCoord = chosen.axis === 'x' ? iz : ix;
  }

  // ==================== SMART WALL-AVOIDING POLICE PURSUIT AI ====================
  handlePoliceAI(dt, worldGame) {
    if (!this.targetPlayer) return;

    const toTarget = this.targetPlayer.position.clone().sub(this.position);
    toTarget.y = 0;
    const dist = toTarget.length();

    // Disembark officers/SWAT when close to player (find collision-free door spot)
    if (dist < 22.0 && !this.copsDisembarked && worldGame?.policeSystem) {
      this.disembarkTimer += dt;
      if (this.disembarkTimer > 0.9) {
        this.copsDisembarked = true;
        const rightVec = new THREE.Vector3(Math.cos(this.rotation), 0, -Math.sin(this.rotation));
        const count = worldGame.player.wantedLevel >= 3 ? 2 : 1;
        for (let k = 0; k < count; k++) {
          const side = k === 0 ? 1 : -1;
          const spawnPos = this.position.clone().addScaledVector(rightVec, side * 2.8);
          if (!this.city.checkCollision(spawnPos, 0.7)) {
            worldGame.policeSystem.spawnPoliceOfficer(spawnPos, worldGame.player.wantedLevel >= 3);
          }
        }
      }
    }

    // Reverse maneuver if briefly wedged
    if (this.reverseTimer > 0) {
      this.reverseTimer -= dt;
      this.speed = -9.0;
      this.rotation += 2.2 * dt;
      this.forward.set(Math.sin(this.rotation), 0, Math.cos(this.rotation)).normalize();
      const nextPos = this.position.clone().addScaledVector(this.forward, this.speed * dt);
      if (!this.city.checkCollision(nextPos, this.radius * 0.85)) this.position.copy(nextPos);
      return;
    }

    // Desired heading toward player + whisker obstacle avoidance
    let targetAngle = Math.atan2(toTarget.x, toTarget.z);
    const probeDist = 11.0;
    const fwdProbe = this.position.clone().add(new THREE.Vector3(Math.sin(this.rotation) * probeDist, 0, Math.cos(this.rotation) * probeDist));
    if (this.city.checkCollision(fwdProbe, this.radius)) {
      const leftAngle = this.rotation + 0.75;
      const rightAngle = this.rotation - 0.75;
      const leftProbe = this.position.clone().add(new THREE.Vector3(Math.sin(leftAngle) * probeDist, 0, Math.cos(leftAngle) * probeDist));
      const rightProbe = this.position.clone().add(new THREE.Vector3(Math.sin(rightAngle) * probeDist, 0, Math.cos(rightAngle) * probeDist));
      const leftBlocked = !!this.city.checkCollision(leftProbe, this.radius);
      const rightBlocked = !!this.city.checkCollision(rightProbe, this.radius);
      if (!leftBlocked && rightBlocked) targetAngle = leftAngle;
      else if (!rightBlocked && leftBlocked) targetAngle = rightAngle;
      else targetAngle = this.rotation + 1.1;
    }

    let diff = targetAngle - this.rotation;
    while (diff < -Math.PI) diff += Math.PI * 2;
    while (diff > Math.PI) diff -= Math.PI * 2;

    this.steering = Math.max(-0.55, Math.min(0.55, diff));
    this.rotation += Math.sign(diff) * Math.min(Math.abs(diff), this.specs.turnSpeed * dt);
    this.forward.set(Math.sin(this.rotation), 0, Math.cos(this.rotation)).normalize();

    const desiredSpeed = dist > 15.0 ? this.specs.topSpeed * 0.88 : (dist > 7.5 ? 10.0 : 3.5);
    this.speed += (desiredSpeed - this.speed) * Math.min(1, dt * 3.5);

    const prevPos = this.position.clone();
    this.moveWithCollisions(dt, worldGame, false);

    // Stuck detection -> reverse and turn out cleanly
    if (this.position.distanceTo(prevPos) < 0.04 && dist > 10) {
      this.stuckTimer += dt;
      if (this.stuckTimer > 0.7) {
        this.stuckTimer = 0;
        this.reverseTimer = 0.85;
      }
    } else {
      this.stuckTimer = 0;
    }

    // Ram on-foot player
    if (this.targetPlayer.state === 'on_foot' && dist < 3.4 && Math.abs(this.speed) > 6.0) {
      this.targetPlayer.takeDamage(20, this);
      this.speed *= 0.25;
    }
  }

  takeDamage(amount, worldGame) {
    if (this.isDestroyed) return;
    this.health -= amount;
    if (this.health <= 0) {
      this.explode(worldGame);
    }
  }

  explode(worldGame) {
    if (this.isDestroyed) return;
    this.isDestroyed = true;
    this.health = 0;
    this.speed = 0;

    if (worldGame) {
      worldGame.createExplosion(this.position.clone().add(new THREE.Vector3(0, 1.0, 0)), 13, 210);
    } else {
      soundManager.playExplosion(1.3);
    }

    const charMat = new THREE.MeshLambertMaterial({ color: 0x161616 });
    this.mesh.traverse((child) => {
      if (child.isMesh) child.material = charMat;
    });
    if (this.beamMat) this.beamMat.opacity = 0;

    if (this.isDrivenByPlayer && this.driver) {
      const drv = this.driver;
      this.isDrivenByPlayer = false;
      this.driver = null;
      drv.state = 'on_foot';
      drv.currentVehicle = null;
      drv.position.copy(this.position).add(new THREE.Vector3(2.8, 0, 0));
      drv.takeDamage(65, this);
      soundManager.stopEngine();
    }
  }
}

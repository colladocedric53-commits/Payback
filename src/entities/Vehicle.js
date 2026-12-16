import * as THREE from 'three';
import { soundManager } from '../audio/SoundManager.js';
import { modelLibrary } from '../world/ModelLibrary.js';

const CAR_MODEL_MAP = {
  sedan: 'car_hatchback_red',
  sports: 'car_coupe',
  taxi: 'car_hatchback_yellow',
  muscle: 'car_wagon'
};

export class Vehicle {
  constructor(scene, city, type = 'sedan', position = new THREE.Vector3()) {
    this.scene = scene;
    this.city = city;
    this.type = type; // 'sports', 'police', 'muscle', 'truck', 'taxi', 'sedan'

    // Locomotion & Physics
    this.position = position.clone();
    this.velocity = new THREE.Vector3();
    this.forward = new THREE.Vector3(0, 0, 1);
    this.rotation = 0; // Yaw
    this.steering = 0;
    this.speed = 0;

    // Nitro Boost System
    this.nitro = 100; // 0 to 100
    this.maxNitro = 100;
    this.isBoosting = false;

    // Tuning specs
    this.specs = this.getVehicleSpecs(type);
    this.health = this.specs.maxHealth;
    this.isDestroyed = false;

    // State
    this.isDrivenByPlayer = false;
    this.isPolice = type === 'police';
    this.driver = null;

    // Police pursuit state
    this.copsDisembarked = false;
    this.disembarkTimer = 0;

    // Lights
    this.sirenTimer = 0;
    this.headlights = [];

    // Visual Mesh
    this.mesh = this.createVehicleMesh();
    this.mesh.position.copy(this.position);
    this.scene.add(this.mesh);

    this.radius = this.specs.radius;

    // Upgrade to detailed 3D car model once models finish loading
    modelLibrary.onReady(() => this.upgradeToModelMesh());
  }

  upgradeToModelMesh() {
    const modelName = CAR_MODEL_MAP[this.type];
    if (!modelName || this.isDestroyed || !modelLibrary.has(modelName)) return;

    const inst = modelLibrary.instance(modelName, { length: this.type === 'sports' ? 4.6 : 4.4 });
    if (!inst) return;

    while (this.mesh.children.length) {
      this.mesh.remove(this.mesh.children[0]);
    }
    this.mesh.add(inst);

    const wheels = modelLibrary.collectWheels(inst);
    if (wheels.length) {
      this.wheels = wheels.map((w) => ({
        hub: null,
        mesh: w,
        isFront: /_F/i.test(w.name)
      }));
    }

    if (this.type === 'taxi') {
      const box = new THREE.Box3().setFromObject(inst);
      const signMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.8, 0.2, 0.3),
        new THREE.MeshLambertMaterial({ color: 0xffcc00 })
      );
      signMesh.position.set(0, box.max.y + 0.1, -0.1);
      this.mesh.add(signMesh);
    }
  }

  getVehicleSpecs(type) {
    switch (type) {
      case 'sports':
        return {
          name: 'Super GT',
          topSpeed: 38.0,
          boostSpeed: 48.0,
          accel: 24.0,
          brake: 30.0,
          turnSpeed: 3.4,
          driftFriction: 0.88,
          maxHealth: 120,
          radius: 2.1,
          color: 0xe62020 // Racing Red
        };
      case 'police':
        return {
          name: 'Police Cruiser',
          topSpeed: 33.0,
          boostSpeed: 42.0,
          accel: 21.0,
          brake: 28.0,
          turnSpeed: 3.1,
          driftFriction: 0.91,
          maxHealth: 160,
          radius: 2.1,
          color: 0x111111 // Black & White
        };
      case 'muscle':
        return {
          name: 'Muscle 70',
          topSpeed: 32.0,
          boostSpeed: 42.0,
          accel: 22.0,
          brake: 25.0,
          turnSpeed: 2.9,
          driftFriction: 0.83,
          maxHealth: 140,
          radius: 2.1,
          color: 0xf4c430 // Amber Gold
        };
      case 'taxi':
        return {
          name: 'City Taxi',
          topSpeed: 28.0,
          boostSpeed: 36.0,
          accel: 17.0,
          brake: 24.0,
          turnSpeed: 2.9,
          driftFriction: 0.92,
          maxHealth: 130,
          radius: 2.0,
          color: 0xffcc00 // Taxi Yellow
        };
      case 'truck':
        return {
          name: 'Heavy Transport',
          topSpeed: 22.0,
          boostSpeed: 28.0,
          accel: 12.0,
          brake: 19.0,
          turnSpeed: 2.2,
          driftFriction: 0.95,
          maxHealth: 250,
          radius: 2.6,
          color: 0x2b5c8f // Industrial Blue
        };
      case 'sedan':
      default:
        return {
          name: 'Sedan Cruiser',
          topSpeed: 27.0,
          boostSpeed: 35.0,
          accel: 16.0,
          brake: 23.0,
          turnSpeed: 2.9,
          driftFriction: 0.92,
          maxHealth: 130,
          radius: 2.0,
          color: 0x4a7c59 // Emerald Green
        };
    }
  }

  createVehicleMesh() {
    const group = new THREE.Group();
    const specs = this.specs;

    const bodyMat = new THREE.MeshLambertMaterial({ color: specs.color });
    const darkMat = new THREE.MeshLambertMaterial({ color: 0x1a1a1a });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x1a2634, roughness: 0.1, metalness: 0.85 });

    const isTruck = this.type === 'truck';
    const isSports = this.type === 'sports';

    const length = isTruck ? 5.6 : 4.4;
    const width = isTruck ? 2.3 : 2.0;
    const height = isTruck ? 1.9 : 0.85;

    // Chassis Base
    const chassisGeo = new THREE.BoxGeometry(width, height, length);
    const chassis = new THREE.Mesh(chassisGeo, bodyMat);
    chassis.position.y = height / 2 + 0.35;
    chassis.castShadow = true;
    group.add(chassis);

    // Cabin / Roof
    if (!isTruck) {
      const roofLength = isSports ? 2.1 : 2.3;
      const roofHeight = 0.65;
      const roofGeo = new THREE.BoxGeometry(width * 0.82, roofHeight, roofLength);
      const cabin = new THREE.Mesh(roofGeo, glassMat);
      cabin.position.set(0, height + roofHeight / 2 + 0.32, isSports ? -0.2 : -0.1);
      group.add(cabin);

      const capGeo = new THREE.BoxGeometry(width * 0.8, 0.08, roofLength * 0.85);
      const cap = new THREE.Mesh(capGeo, bodyMat);
      cap.position.set(0, height + roofHeight + 0.34, isSports ? -0.2 : -0.1);
      group.add(cap);

      // Sports Car Spoiler
      if (isSports) {
        const spoiler = new THREE.Mesh(new THREE.BoxGeometry(width * 0.9, 0.08, 0.4), darkMat);
        spoiler.position.set(0, height + 0.65, -length / 2 + 0.2);
        group.add(spoiler);
      }
    } else {
      // Truck Cargo Box
      const cargoGeo = new THREE.BoxGeometry(width, height * 1.35, length * 0.65);
      const cargo = new THREE.Mesh(cargoGeo, new THREE.MeshLambertMaterial({ color: 0xdddddd }));
      cargo.position.set(0, height * 0.95 + 0.4, -length * 0.15);
      group.add(cargo);
    }

    // 4 Wheels
    this.wheels = [];
    const wheelRadius = isTruck ? 0.46 : 0.38;
    const wheelGeo = new THREE.CylinderGeometry(wheelRadius, wheelRadius, 0.25, 12);
    wheelGeo.rotateZ(Math.PI / 2);

    const wheelOffsets = [
      { x: -width / 2 - 0.06, z: length / 3, isFront: true },
      { x: width / 2 + 0.06, z: length / 3, isFront: true },
      { x: -width / 2 - 0.06, z: -length / 3, isFront: false },
      { x: width / 2 + 0.06, z: -length / 3, isFront: false }
    ];

    wheelOffsets.forEach((off) => {
      const wheelHub = new THREE.Group();
      wheelHub.position.set(off.x, wheelRadius, off.z);

      const wMesh = new THREE.Mesh(wheelGeo, darkMat);
      wMesh.castShadow = true;
      wheelHub.add(wMesh);

      group.add(wheelHub);
      this.wheels.push({ hub: wheelHub, mesh: wMesh, isFront: off.isFront });
    });

    // Police Cruiser: White Doors + Emergency Lightbar
    if (this.type === 'police') {
      const doorMesh = new THREE.Mesh(
        new THREE.BoxGeometry(width + 0.02, height * 0.72, 1.5),
        new THREE.MeshLambertMaterial({ color: 0xeeeeee })
      );
      doorMesh.position.set(0, height / 2 + 0.35, 0);
      group.add(doorMesh);

      const barMesh = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.18, 0.32), darkMat);
      barMesh.position.set(0, height + 1.0, -0.1);
      group.add(barMesh);

      const redLight = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.15, 0.25), new THREE.MeshBasicMaterial({ color: 0xff0000 }));
      redLight.position.set(-0.3, height + 1.1, -0.1);
      group.add(redLight);

      const blueLight = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.15, 0.25), new THREE.MeshBasicMaterial({ color: 0x0066ff }));
      blueLight.position.set(0.3, height + 1.1, -0.1);
      group.add(blueLight);

      this.redLightMat = redLight.material;
      this.blueLightMat = blueLight.material;
    }

    // Taxi Roof Sign
    if (this.type === 'taxi') {
      const signMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.8, 0.2, 0.3),
        new THREE.MeshLambertMaterial({ color: 0xffffff })
      );
      signMesh.position.set(0, height + 1.02, -0.1);
      group.add(signMesh);
    }

    // Twin Headlights
    const hlMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const hlLeft = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.16, 0.05), hlMat);
    hlLeft.position.set(-width / 3, height / 2 + 0.35, length / 2 + 0.02);
    group.add(hlLeft);

    const hlRight = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.16, 0.05), hlMat);
    hlRight.position.set(width / 3, height / 2 + 0.35, length / 2 + 0.02);
    group.add(hlRight);

    // Twin Taillights
    const tlMat = new THREE.MeshBasicMaterial({ color: 0xff2211 });
    const tlLeft = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.14, 0.05), tlMat);
    tlLeft.position.set(-width / 3, height / 2 + 0.35, -length / 2 - 0.02);
    group.add(tlLeft);

    const tlRight = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.14, 0.05), tlMat);
    tlRight.position.set(width / 3, height / 2 + 0.35, -length / 2 - 0.02);
    group.add(tlRight);

    return group;
  }

  update(dt, input = {}, worldGame) {
    if (this.isDestroyed) return;

    // Siren Lights
    if (this.type === 'police' && (this.isPoliceChasing || this.isDrivenByPlayer)) {
      this.sirenTimer += dt * 8.0;
      const isRed = Math.sin(this.sirenTimer) > 0;
      if (this.redLightMat && this.blueLightMat) {
        this.redLightMat.color.setHex(isRed ? 0xff0000 : 0x330000);
        this.blueLightMat.color.setHex(isRed ? 0x001133 : 0x00aaff);
      }
    }

    if (this.isDrivenByPlayer) {
      this.handlePlayerDriving(dt, input, worldGame);
    } else if (this.isPolice && this.isPoliceChasing) {
      this.handlePoliceAI(dt, worldGame);
    } else {
      this.handleTrafficAI(dt);
    }

    // Engine Audio for Player Driver
    if (this.isDrivenByPlayer) {
      const speedRatio = Math.abs(this.speed) / this.specs.topSpeed;
      soundManager.updateEngineSound(speedRatio, false, true, this.isBoosting);
    }

    // Wheel Animation
    this.wheels.forEach((w) => {
      w.mesh.rotation.x += (this.speed / 0.38) * dt;
      if (w.isFront && w.hub) {
        w.hub.rotation.y = this.steering;
      }
    });

    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.rotation;
  }

  handlePlayerDriving(dt, input, worldGame) {
    // Throttle: W / Up or dedicated Drive Gas pedal
    const throttle = input.driveThrottle !== undefined
      ? input.driveThrottle
      : (input.moveZ !== undefined ? -input.moveZ : 0);

    // Steering: A / D or Left/Right buttons or Joystick
    const steer = input.driveSteer !== undefined
      ? input.driveSteer
      : (input.moveX || 0);

    const handbrake = input.handbrake || false;
    const nitroPressed = input.nitro || false;

    // Nitro Boost
    if (nitroPressed && this.nitro > 0 && throttle > 0.1) {
      this.isBoosting = true;
      this.nitro = Math.max(0, this.nitro - dt * 35);
      soundManager.playNitro();

      // Emit exhaust flame particles
      if (worldGame && Math.random() > 0.3) {
        const exhaustPos = this.position.clone().add(
          new THREE.Vector3(0, 0.35, -2.2).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.rotation)
        );
        worldGame.createSparks(exhaustPos);
      }
    } else {
      this.isBoosting = false;
      this.nitro = Math.min(this.maxNitro, this.nitro + dt * 15);
    }

    const currentMaxSpeed = this.isBoosting ? this.specs.boostSpeed : this.specs.topSpeed;
    const currentAccel = this.isBoosting ? this.specs.accel * 1.8 : this.specs.accel;

    // Steering with speed sensitivity
    const speedFactor = Math.max(0.3, 1.0 - (Math.abs(this.speed) / this.specs.topSpeed) * 0.45);
    const targetSteer = -steer * 0.58 * speedFactor;
    this.steering += (targetSteer - this.steering) * Math.min(1, dt * 12);

    if (Math.abs(this.speed) > 0.4) {
      const turnDir = this.speed >= 0 ? 1 : -1;
      this.rotation += this.steering * (this.specs.turnSpeed * turnDir) * (Math.abs(this.speed) / this.specs.topSpeed) * dt;
    }

    this.forward.set(Math.sin(this.rotation), 0, Math.cos(this.rotation)).normalize();

    // Acceleration & Braking
    if (throttle > 0.05) {
      this.speed += currentAccel * throttle * dt;
      if (this.speed > currentMaxSpeed) this.speed = currentMaxSpeed;
    } else if (throttle < -0.05) {
      if (this.speed > 0.5) {
        this.speed -= this.specs.brake * Math.abs(throttle) * dt;
      } else {
        this.speed -= this.specs.accel * 0.65 * Math.abs(throttle) * dt;
        if (this.speed < -this.specs.topSpeed * 0.45) this.speed = -this.specs.topSpeed * 0.45;
      }
    } else {
      this.speed *= Math.pow(0.89, dt * 60);
      if (Math.abs(this.speed) < 0.2) this.speed = 0;
    }

    // Handbrake Drifting
    if (handbrake) {
      this.speed *= Math.pow(this.specs.driftFriction, dt * 60);
      soundManager.playTireScreech();
    }

    // Move along forward vector
    const nextPos = this.position.clone().addScaledVector(this.forward, this.speed * dt);

    // Collision check against city buildings and walls
    const col = this.city.checkCollision(nextPos, this.radius);
    if (col) {
      const impact = Math.abs(this.speed);
      if (impact > 8.0) {
        soundManager.playExplosion(0.35);
        this.takeDamage(impact * 1.6);
      }
      this.speed = -this.speed * 0.35;
    } else {
      this.position.copy(nextPos);
    }
  }

  handlePoliceAI(dt, worldGame) {
    if (!this.targetPlayer) return;

    const toTarget = this.targetPlayer.position.clone().sub(this.position);
    const dist = toTarget.length();

    // Disembark police officers when arriving close to player!
    if (dist < 18.0 && !this.copsDisembarked && worldGame?.policeSystem) {
      this.disembarkTimer += dt;
      if (this.disembarkTimer > 1.2) {
        this.copsDisembarked = true;
        // Deploy 1 or 2 armed police officers
        worldGame.policeSystem.spawnPoliceOfficer(this.position.clone().add(new THREE.Vector3(2.5, 0, 0)));
        if (worldGame.player.wantedLevel >= 3) {
          worldGame.policeSystem.spawnPoliceOfficer(this.position.clone().add(new THREE.Vector3(-2.5, 0, 0)));
        }
      }
    }

    // Orient towards target
    const targetAngle = Math.atan2(toTarget.x, toTarget.z);
    let diff = targetAngle - this.rotation;
    while (diff < -Math.PI) diff += Math.PI * 2;
    while (diff > Math.PI) diff -= Math.PI * 2;

    this.rotation += Math.sign(diff) * Math.min(Math.abs(diff), this.specs.turnSpeed * dt);
    this.forward.set(Math.sin(this.rotation), 0, Math.cos(this.rotation)).normalize();

    // Pursuit speed: slow down if arrived to disembark, else pursue
    const desiredSpeed = dist > 14.0 ? this.specs.topSpeed * 0.9 : 4.0;
    this.speed += (desiredSpeed - this.speed) * Math.min(1, dt * 3);

    const nextPos = this.position.clone().addScaledVector(this.forward, this.speed * dt);
    const col = this.city.checkCollision(nextPos, this.radius);
    if (!col) {
      this.position.copy(nextPos);
    } else {
      this.speed = -4.0;
    }

    // Ram player
    if (dist < 3.4 && Math.abs(this.speed) > 5.0) {
      this.targetPlayer.takeDamage(22, this);
      this.speed = 0;
    }
  }

  handleTrafficAI(dt) {
    const cruiseSpeed = 9.5;
    this.speed += (cruiseSpeed - this.speed) * Math.min(1, dt * 2);

    this.forward.set(Math.sin(this.rotation), 0, Math.cos(this.rotation)).normalize();
    const nextPos = this.position.clone().addScaledVector(this.forward, this.speed * dt);

    const col = this.city.checkCollision(nextPos, this.radius);
    if (col) {
      this.rotation += Math.PI / 2;
      this.speed = 2.0;
    } else {
      this.position.copy(nextPos);
    }
  }

  takeDamage(amount) {
    if (this.isDestroyed) return;
    this.health -= amount;

    if (this.health <= 0) {
      this.explode();
    }
  }

  explode() {
    if (this.isDestroyed) return;
    this.isDestroyed = true;
    this.health = 0;
    this.speed = 0;

    soundManager.playExplosion(1.3);

    const charMat = new THREE.MeshLambertMaterial({ color: 0x111111 });
    this.mesh.traverse((child) => {
      if (child.isMesh) child.material = charMat;
    });

    if (this.isDrivenByPlayer && this.driver) {
      this.driver.takeDamage(80, this);
      this.driver.state = 'on_foot';
      this.driver.currentVehicle = null;
      this.driver.position.add(new THREE.Vector3(2.5, 0.5, 0));
      this.isDrivenByPlayer = false;
      this.driver = null;
    }
  }
}

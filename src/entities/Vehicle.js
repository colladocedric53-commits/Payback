import * as THREE from 'three';
import { soundManager } from '../audio/SoundManager.js';

export class Vehicle {
  constructor(scene, city, type = 'sedan', position = new THREE.Vector3()) {
    this.scene = scene;
    this.city = city;
    this.type = type; // 'sports', 'police', 'muscle', 'truck', 'taxi', 'sedan'

    // Physics
    this.position = position.clone();
    this.velocity = new THREE.Vector3();
    this.forward = new THREE.Vector3(0, 0, 1);
    this.rotation = 0; // Yaw
    this.steering = 0;
    this.speed = 0; // Forward speed in m/s

    // Tuning specs per vehicle type
    this.specs = this.getVehicleSpecs(type);
    this.health = this.specs.maxHealth;
    this.isDestroyed = false;

    // State
    this.isDrivenByPlayer = false;
    this.isPolice = type === 'police';
    this.driver = null; // NPC or Player

    // Lights
    this.headlights = [];
    this.sirenLight = null;
    this.sirenTimer = 0;

    // Visual Mesh
    this.mesh = this.createVehicleMesh();
    this.mesh.position.copy(this.position);
    this.scene.add(this.mesh);

    // Collision box
    this.radius = this.specs.radius;
  }

  getVehicleSpecs(type) {
    switch (type) {
      case 'sports':
        return {
          name: 'Super GT',
          topSpeed: 34.0,
          accel: 22.0,
          brake: 28.0,
          turnSpeed: 3.2,
          driftFriction: 0.88,
          maxHealth: 110,
          radius: 1.8,
          color: 0xe62020 // Racing Red
        };
      case 'police':
        return {
          name: 'Police Cruiser',
          topSpeed: 31.0,
          accel: 19.0,
          brake: 26.0,
          turnSpeed: 3.0,
          driftFriction: 0.91,
          maxHealth: 140,
          radius: 1.8,
          color: 0x111111 // Black & White
        };
      case 'muscle':
        return {
          name: 'Muscle 70',
          topSpeed: 29.0,
          accel: 20.0,
          brake: 24.0,
          turnSpeed: 2.8,
          driftFriction: 0.84,
          maxHealth: 130,
          radius: 1.9,
          color: 0xf4c430 // Amber Gold
        };
      case 'taxi':
        return {
          name: 'City Taxi',
          topSpeed: 26.0,
          accel: 16.0,
          brake: 22.0,
          turnSpeed: 2.9,
          driftFriction: 0.92,
          maxHealth: 120,
          radius: 1.8,
          color: 0xffcc00 // Taxi Yellow
        };
      case 'truck':
        return {
          name: 'Heavy Transport',
          topSpeed: 20.0,
          accel: 11.0,
          brake: 18.0,
          turnSpeed: 2.1,
          driftFriction: 0.95,
          maxHealth: 220,
          radius: 2.4,
          color: 0x2b5c8f // Industrial Blue
        };
      case 'sedan':
      default:
        return {
          name: 'Sedan Cruiser',
          topSpeed: 25.0,
          accel: 15.0,
          brake: 22.0,
          turnSpeed: 2.9,
          driftFriction: 0.92,
          maxHealth: 120,
          radius: 1.8,
          color: 0x4a7c59 // Emerald Green
        };
    }
  }

  createVehicleMesh() {
    const group = new THREE.Group();
    const specs = this.specs;

    const bodyMat = new THREE.MeshLambertMaterial({ color: specs.color });
    const darkMat = new THREE.MeshLambertMaterial({ color: 0x1a1a1a });
    const glassMat = new THREE.MeshLambertMaterial({ color: 0x223344 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xcccccc, metalness: 0.8, roughness: 0.2 });

    const isTruck = this.type === 'truck';
    const isSports = this.type === 'sports';

    // Lower Chassis
    const length = isTruck ? 5.2 : 4.2;
    const width = isTruck ? 2.2 : 1.9;
    const height = isTruck ? 1.8 : 0.8;

    const chassisGeo = new THREE.BoxGeometry(width, height, length);
    const chassis = new THREE.Mesh(chassisGeo, bodyMat);
    chassis.position.y = height / 2 + 0.35;
    chassis.castShadow = true;
    group.add(chassis);

    // Cabin / Roof / Windows
    if (!isTruck) {
      const roofLength = isSports ? 2.0 : 2.2;
      const roofHeight = 0.6;
      const roofGeo = new THREE.BoxGeometry(width * 0.82, roofHeight, roofLength);
      const cabin = new THREE.Mesh(roofGeo, glassMat);
      cabin.position.set(0, height + roofHeight / 2 + 0.3, isSports ? -0.2 : -0.1);
      group.add(cabin);

      // Roof cover
      const capGeo = new THREE.BoxGeometry(width * 0.8, 0.08, roofLength * 0.85);
      const cap = new THREE.Mesh(capGeo, bodyMat);
      cap.position.set(0, height + roofHeight + 0.32, isSports ? -0.2 : -0.1);
      group.add(cap);

      // Sports Car Rear Spoiler
      if (isSports) {
        const spoilerGeo = new THREE.BoxGeometry(width * 0.9, 0.08, 0.4);
        const spoiler = new THREE.Mesh(spoilerGeo, darkMat);
        spoiler.position.set(0, height + 0.6, -length / 2 + 0.2);
        group.add(spoiler);
      }
    } else {
      // Truck cargo container
      const cargoGeo = new THREE.BoxGeometry(width, height * 1.3, length * 0.65);
      const cargo = new THREE.Mesh(cargoGeo, new THREE.MeshLambertMaterial({ color: 0xdddddd }));
      cargo.position.set(0, height * 0.9 + 0.4, -length * 0.15);
      group.add(cargo);
    }

    // Wheels (4 wheels)
    this.wheels = [];
    const wheelRadius = isTruck ? 0.45 : 0.38;
    const wheelWidth = 0.25;
    const wheelGeo = new THREE.CylinderGeometry(wheelRadius, wheelRadius, wheelWidth, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelMat = darkMat;

    const wheelOffsets = [
      { x: -width / 2 - 0.05, z: length / 3, isFront: true },
      { x: width / 2 + 0.05, z: length / 3, isFront: true },
      { x: -width / 2 - 0.05, z: -length / 3, isFront: false },
      { x: width / 2 + 0.05, z: -length / 3, isFront: false }
    ];

    wheelOffsets.forEach((off) => {
      const wheelHub = new THREE.Group();
      wheelHub.position.set(off.x, wheelRadius, off.z);

      const wMesh = new THREE.Mesh(wheelGeo, wheelMat);
      wMesh.castShadow = true;
      wheelHub.add(wMesh);

      group.add(wheelHub);
      this.wheels.push({ hub: wheelHub, mesh: wMesh, isFront: off.isFront });
    });

    // Police Cruiser: White Doors + Lightbar
    if (this.type === 'police') {
      // White doors panel
      const doorGeo = new THREE.BoxGeometry(width + 0.02, height * 0.7, 1.4);
      const doorMesh = new THREE.Mesh(doorGeo, new THREE.MeshLambertMaterial({ color: 0xeeeeee }));
      doorMesh.position.set(0, height / 2 + 0.35, 0);
      group.add(doorMesh);

      // Lightbar on roof
      const barGeo = new THREE.BoxGeometry(1.2, 0.18, 0.3);
      const barMesh = new THREE.Mesh(barGeo, darkMat);
      barMesh.position.set(0, height + 0.95, -0.1);
      group.add(barMesh);

      // Red & Blue flashing lights
      const redLight = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.15, 0.25), new THREE.MeshBasicMaterial({ color: 0xff0000 }));
      redLight.position.set(-0.3, height + 1.05, -0.1);
      group.add(redLight);

      const blueLight = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.15, 0.25), new THREE.MeshBasicMaterial({ color: 0x0066ff }));
      blueLight.position.set(0.3, height + 1.05, -0.1);
      group.add(blueLight);

      this.redLightMat = redLight.material;
      this.blueLightMat = blueLight.material;
    }

    // Taxi Roof Sign
    if (this.type === 'taxi') {
      const signGeo = new THREE.BoxGeometry(0.8, 0.2, 0.3);
      const signMesh = new THREE.Mesh(signGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }));
      signMesh.position.set(0, height + 1.0, -0.1);
      group.add(signMesh);
    }

    // Headlights (Twin forward-facing light cones)
    const hlMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const hlGeo = new THREE.BoxGeometry(0.25, 0.15, 0.05);

    const hlLeft = new THREE.Mesh(hlGeo, hlMat);
    hlLeft.position.set(-width / 3, height / 2 + 0.35, length / 2 + 0.02);
    group.add(hlLeft);

    const hlRight = new THREE.Mesh(hlGeo, hlMat);
    hlRight.position.set(width / 3, height / 2 + 0.35, length / 2 + 0.02);
    group.add(hlRight);

    // Taillights
    const tlMat = new THREE.MeshBasicMaterial({ color: 0xff2211 });
    const tlGeo = new THREE.BoxGeometry(0.25, 0.12, 0.05);

    const tlLeft = new THREE.Mesh(tlGeo, tlMat);
    tlLeft.position.set(-width / 3, height / 2 + 0.35, -length / 2 - 0.02);
    group.add(tlLeft);

    const tlRight = new THREE.Mesh(tlGeo, tlMat);
    tlRight.position.set(width / 3, height / 2 + 0.35, -length / 2 - 0.02);
    group.add(tlRight);

    return group;
  }

  update(dt, input = {}) {
    if (this.isDestroyed) return;

    // Siren Animation for Police
    if (this.type === 'police' && (this.isPoliceChasing || this.isDrivenByPlayer)) {
      this.sirenTimer += dt * 8.0;
      const isRed = Math.sin(this.sirenTimer) > 0;
      if (this.redLightMat && this.blueLightMat) {
        this.redLightMat.color.setHex(isRed ? 0xff0000 : 0x440000);
        this.blueLightMat.color.setHex(isRed ? 0x001144 : 0x0088ff);
      }
    }

    if (this.isDrivenByPlayer) {
      this.handlePlayerDriving(dt, input);
    } else if (this.isPolice && this.isPoliceChasing) {
      this.handlePoliceAI(dt);
    } else {
      this.handleTrafficAI(dt);
    }

    // Engine Audio for Player
    if (this.isDrivenByPlayer) {
      const speedRatio = Math.abs(this.speed) / this.specs.topSpeed;
      soundManager.updateEngineSound(speedRatio, false, true);
    }

    // Wheel animation
    this.wheels.forEach((w) => {
      // Rotate wheel along rolling axis
      w.mesh.rotation.x += (this.speed / 0.4) * dt;
      // Steer front wheels
      if (w.isFront) {
        w.hub.rotation.y = this.steering;
      }
    });

    // Update Mesh
    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.rotation;
  }

  handlePlayerDriving(dt, input) {
    const throttle = input.moveZ !== undefined ? -input.moveZ : 0; // W = forward, S = reverse
    const steer = input.moveX || 0; // A = left, D = right
    const handbrake = input.handbrake || false;

    // Steering
    const targetSteer = -steer * 0.55;
    this.steering += (targetSteer - this.steering) * Math.min(1, dt * 10);

    // Turn vehicle only when moving
    if (Math.abs(this.speed) > 0.5) {
      const turnDir = this.speed >= 0 ? 1 : -1;
      this.rotation += this.steering * (this.specs.turnSpeed * turnDir) * (Math.abs(this.speed) / this.specs.topSpeed) * dt;
    }

    // Forward direction
    this.forward.set(Math.sin(this.rotation), 0, Math.cos(this.rotation)).normalize();

    // Acceleration & Braking
    if (throttle > 0.1) {
      // Forward
      this.speed += this.specs.accel * throttle * dt;
      if (this.speed > this.specs.topSpeed) this.speed = this.specs.topSpeed;
    } else if (throttle < -0.1) {
      // Reverse or Brake
      if (this.speed > 0.5) {
        this.speed -= this.specs.brake * Math.abs(throttle) * dt;
      } else {
        this.speed -= this.specs.accel * 0.6 * Math.abs(throttle) * dt;
        if (this.speed < -this.specs.topSpeed * 0.4) this.speed = -this.specs.topSpeed * 0.4;
      }
    } else {
      // Natural rolling friction
      this.speed *= Math.pow(0.88, dt * 60);
      if (Math.abs(this.speed) < 0.2) this.speed = 0;
    }

    // Handbrake Drifting
    if (handbrake) {
      this.speed *= Math.pow(this.specs.driftFriction, dt * 60);
      soundManager.playTireScreech();
    }

    // Move along forward vector
    const nextPos = this.position.clone().addScaledVector(this.forward, this.speed * dt);

    // Check city building collision
    const col = this.city.checkCollision(nextPos, this.radius);
    if (col) {
      // Bounce back & take damage on hard impact
      const impactSpeed = Math.abs(this.speed);
      if (impactSpeed > 8.0) {
        soundManager.playExplosion(0.4);
        this.takeDamage(impactSpeed * 1.5);
      }
      this.speed = -this.speed * 0.35;
    } else {
      this.position.copy(nextPos);
    }
  }

  handlePoliceAI(dt) {
    if (!this.targetPlayer) return;

    const toTarget = this.targetPlayer.position.clone().sub(this.position);
    const dist = toTarget.length();

    // Orient towards target
    const targetAngle = Math.atan2(toTarget.x, toTarget.z);
    let diff = targetAngle - this.rotation;
    while (diff < -Math.PI) diff += Math.PI * 2;
    while (diff > Math.PI) diff -= Math.PI * 2;

    this.rotation += Math.sign(diff) * Math.min(Math.abs(diff), this.specs.turnSpeed * dt);
    this.forward.set(Math.sin(this.rotation), 0, Math.cos(this.rotation)).normalize();

    // Accelerate to ram or intercept
    const desiredSpeed = dist > 6.0 ? this.specs.topSpeed * 0.85 : 0;
    this.speed += (desiredSpeed - this.speed) * Math.min(1, dt * 3);

    const nextPos = this.position.clone().addScaledVector(this.forward, this.speed * dt);
    const col = this.city.checkCollision(nextPos, this.radius);
    if (!col) {
      this.position.copy(nextPos);
    } else {
      this.speed = -4.0; // Back up on hitting obstacle
    }

    // Ramming player
    if (dist < 3.2 && Math.abs(this.speed) > 6.0) {
      this.targetPlayer.takeDamage(20, this);
      this.speed = 0;
    }
  }

  handleTrafficAI(dt) {
    // Ambient civilian traffic cruises forward at safe speed
    const cruiseSpeed = 9.0;
    this.speed += (cruiseSpeed - this.speed) * Math.min(1, dt * 2);

    this.forward.set(Math.sin(this.rotation), 0, Math.cos(this.rotation)).normalize();
    const nextPos = this.position.clone().addScaledVector(this.forward, this.speed * dt);

    const col = this.city.checkCollision(nextPos, this.radius);
    if (col) {
      // Turn 90 degrees at dead end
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

    soundManager.playExplosion(1.2);

    // Charred blackened material
    const charMat = new THREE.MeshLambertMaterial({ color: 0x111111 });
    this.mesh.traverse((child) => {
      if (child.isMesh) child.material = charMat;
    });

    // If player is inside, eject & damage player!
    if (this.isDrivenByPlayer && this.driver) {
      this.driver.takeDamage(75, this);
      this.driver.state = 'on_foot';
      this.driver.currentVehicle = null;
      this.driver.position.add(new THREE.Vector3(2.5, 0.5, 0));
      this.isDrivenByPlayer = false;
      this.driver = null;
    }
  }
}

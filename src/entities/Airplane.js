import * as THREE from 'three';
import { soundManager } from '../audio/SoundManager.js';

export class Airplane {
  constructor(scene, city, position = new THREE.Vector3(-180, 0.8, 80)) {
    this.scene = scene;
    this.city = city;

    // Flight physics
    this.position = position.clone();
    this.velocity = new THREE.Vector3();
    this.rotation = new THREE.Euler(0, 0, 0, 'YXZ'); // yaw, pitch, roll
    this.forward = new THREE.Vector3(0, 0, 1);
    this.up = new THREE.Vector3(0, 1, 0);

    this.throttle = 0; // 0 to 1
    this.speed = 0; // Current airspeed (m/s)
    this.maxSpeed = 48.0; // Fast cruising speed
    this.takeoffSpeed = 16.0;
    this.altitude = position.y;
    this.isAirborne = false;

    // Health
    this.maxHealth = 200;
    this.health = 200;
    this.isDestroyed = false;

    // State
    this.isPilotedByPlayer = false;
    this.pilot = null;

    // Weapons
    this.lastGunShot = 0;
    this.lastBombDrop = 0;

    // Visual Mesh
    this.mesh = this.createAirplaneMesh();
    this.mesh.position.copy(this.position);
    this.scene.add(this.mesh);

    this.radius = 3.5;
  }

  createAirplaneMesh() {
    const group = new THREE.Group();

    // Palette: Stunt Fighter Aircraft (White, Red racing stripes, Dark Gray cockpit)
    const bodyMat = new THREE.MeshLambertMaterial({ color: 0xf5f5f7 });
    const stripeMat = new THREE.MeshLambertMaterial({ color: 0xd92027 }); // Crimson
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x112233, roughness: 0.1, metalness: 0.85 });
    const propMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
    const metalMat = new THREE.MeshLambertMaterial({ color: 0x444444 });

    // Fuselage
    const fuseGeo = new THREE.CylinderGeometry(0.8, 0.5, 9.0, 10);
    fuseGeo.rotateX(Math.PI / 2);
    const fuse = new THREE.Mesh(fuseGeo, bodyMat);
    fuse.position.y = 1.2;
    fuse.castShadow = true;
    group.add(fuse);

    // Red racing stripe along fuselage
    const stripeGeo = new THREE.CylinderGeometry(0.82, 0.52, 2.5, 10);
    stripeGeo.rotateX(Math.PI / 2);
    const stripe = new THREE.Mesh(stripeGeo, stripeMat);
    stripe.position.set(0, 1.2, 0);
    group.add(stripe);

    // Nose Cone
    const noseGeo = new THREE.ConeGeometry(0.8, 1.8, 10);
    noseGeo.rotateX(Math.PI / 2);
    const nose = new THREE.Mesh(noseGeo, stripeMat);
    nose.position.set(0, 1.2, 4.8);
    group.add(nose);

    // Cockpit Canopy
    const canopyGeo = new THREE.SphereGeometry(0.65, 8, 8);
    canopyGeo.scale(1.0, 0.8, 2.2);
    const canopy = new THREE.Mesh(canopyGeo, canopyMat);
    canopy.position.set(0, 1.85, 0.8);
    group.add(canopy);

    // Main Wings (Wide swept wings)
    const wingSpan = 11.0;
    const wingGeo = new THREE.BoxGeometry(wingSpan, 0.14, 2.2);
    const wings = new THREE.Mesh(wingGeo, bodyMat);
    wings.position.set(0, 1.1, 0.6);
    wings.castShadow = true;
    group.add(wings);

    // Wingtip Missile / Gun pods
    const podGeo = new THREE.CylinderGeometry(0.12, 0.12, 1.2, 6);
    podGeo.rotateX(Math.PI / 2);

    const leftPod = new THREE.Mesh(podGeo, metalMat);
    leftPod.position.set(-wingSpan / 2 + 0.5, 1.0, 0.6);
    group.add(leftPod);

    const rightPod = new THREE.Mesh(podGeo, metalMat);
    rightPod.position.set(wingSpan / 2 - 0.5, 1.0, 0.6);
    group.add(rightPod);

    // Tail Vertical Stabilizer (Fin)
    const finGeo = new THREE.BoxGeometry(0.15, 2.2, 1.8);
    const fin = new THREE.Mesh(finGeo, stripeMat);
    fin.position.set(0, 2.1, -4.0);
    group.add(fin);

    // Tail Horizontal Stabilizers
    const hTailGeo = new THREE.BoxGeometry(4.0, 0.12, 1.2);
    const hTail = new THREE.Mesh(hTailGeo, bodyMat);
    hTail.position.set(0, 1.4, -4.0);
    group.add(hTail);

    // Propeller Hub & Blades
    this.propHub = new THREE.Group();
    this.propHub.position.set(0, 1.2, 5.7);

    const bladeGeo = new THREE.BoxGeometry(2.4, 0.22, 0.05);
    const blade1 = new THREE.Mesh(bladeGeo, propMat);
    const blade2 = new THREE.Mesh(bladeGeo, propMat);
    blade2.rotation.z = Math.PI / 2;

    this.propHub.add(blade1);
    this.propHub.add(blade2);
    group.add(this.propHub);

    // Landing Gear (Tricycle gear: 1 nose wheel, 2 main wheels)
    const gearMat = metalMat;
    const wheelMat = new THREE.MeshLambertMaterial({ color: 0x111111 });

    const createGear = (x, z) => {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.0, 6), gearMat);
      strut.position.set(x, 0.5, z);
      group.add(strut);

      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.16, 8), wheelMat);
      wheel.rotateZ(Math.PI / 2);
      wheel.position.set(x, 0.28, z);
      group.add(wheel);
    };

    createGear(0, 3.2); // Nose gear
    createGear(-1.8, -0.2); // Left main gear
    createGear(1.8, -0.2); // Right main gear

    return group;
  }

  update(dt, input = {}, worldGame) {
    if (this.isDestroyed) return;

    if (this.isPilotedByPlayer) {
      this.handleFlightControls(dt, input, worldGame);
    } else {
      // Parked
      this.speed = 0;
    }

    // Spin propeller based on throttle/speed
    const propSpeed = 15.0 + this.speed * 2.0;
    this.propHub.rotation.z += propSpeed * dt;

    // Engine Audio
    if (this.isPilotedByPlayer) {
      soundManager.updateEngineSound(this.speed / this.maxSpeed, true, true);
    }

    // Update transform
    this.mesh.position.copy(this.position);
    this.mesh.rotation.copy(this.rotation);
  }

  handleFlightControls(dt, input, worldGame) {
    // Throttle controls
    if (input.planeThrottleUp) {
      this.throttle = Math.min(1.0, this.throttle + dt * 0.8);
    } else if (input.planeThrottleDown) {
      this.throttle = Math.max(0.0, this.throttle - dt * 1.0);
    } else if (input.moveZ !== undefined && input.moveZ < -0.1) {
      // W key accelerates plane
      this.throttle = Math.min(1.0, this.throttle + dt * 0.8);
    } else if (input.moveZ !== undefined && input.moveZ > 0.1) {
      // S key brakes plane
      this.throttle = Math.max(0.0, this.throttle - dt * 1.0);
    }

    // Target airspeed based on throttle
    const targetSpeed = this.throttle * this.maxSpeed;
    this.speed += (targetSpeed - this.speed) * Math.min(1, dt * 2.5);

    // Is airborne?
    this.isAirborne = this.position.y > 1.2 || this.speed > this.takeoffSpeed;

    // Pitch & Roll Inputs
    const pitchInput = input.planePitch !== undefined ? input.planePitch : (input.arrowY || 0); // Up/Down
    const rollInput = input.moveX || 0; // Left/Right bank

    if (this.isAirborne) {
      // Pitch (climbing / diving)
      this.rotation.x += -pitchInput * 1.6 * dt;
      // Clamp pitch between -70 and +70 degrees
      this.rotation.x = Math.max(-1.2, Math.min(1.2, this.rotation.x));

      // Roll (banking turns)
      this.rotation.z += -rollInput * 2.2 * dt;
      this.rotation.z = Math.max(-0.9, Math.min(0.9, this.rotation.z));

      // Yaw follows bank angle naturally
      this.rotation.y += -this.rotation.z * 1.5 * dt;

      // Self-leveling roll when no roll input
      if (Math.abs(rollInput) < 0.1) {
        this.rotation.z *= Math.pow(0.85, dt * 60);
      }
    } else {
      // On ground: taxiing rudder steering
      this.rotation.y += -rollInput * 1.8 * dt;
      this.rotation.x = 0;
      this.rotation.z = 0;

      // Allow pitch up if fast enough to take off
      if (this.speed > this.takeoffSpeed && pitchInput < -0.2) {
        this.position.y += 0.5;
        this.isAirborne = true;
      }
    }

    // Compute forward vector from Euler angles
    const q = new THREE.Quaternion().setFromEuler(this.rotation);
    this.forward.set(0, 0, 1).applyQuaternion(q).normalize();

    // Aerodynamic Lift vs Gravity
    const liftRatio = Math.min(1.0, this.speed / this.takeoffSpeed);
    const verticalForce = (this.forward.y * this.speed) + (liftRatio > 0.85 ? 0 : -9.8 * (1 - liftRatio) * dt);

    // Move along flight vector
    this.velocity.copy(this.forward).multiplyScalar(this.speed);
    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;
    this.position.y += (this.velocity.y + verticalForce) * dt;

    // Ground clamping & landing
    if (this.position.y <= 0.8) {
      this.position.y = 0.8;
      this.isAirborne = false;
      this.rotation.x *= 0.5;
      this.rotation.z *= 0.5;
    }

    // Collision check against tall buildings
    const col = this.city.checkCollision(this.position, this.radius);
    if (col) {
      this.explode();
    }

    // Weapons: Machine Guns (Shoot button)
    if (input.planeFire && worldGame) {
      const now = performance.now() / 1000;
      if (now - this.lastGunShot > 0.12) {
        this.lastGunShot = now;
        soundManager.playGunshot('rifle');

        // Fire from left and right wing pods
        const leftOrigin = this.position.clone().add(new THREE.Vector3(-4.5, 0, 0).applyQuaternion(q));
        const rightOrigin = this.position.clone().add(new THREE.Vector3(4.5, 0, 0).applyQuaternion(q));

        worldGame.handleBulletShot(leftOrigin, this.forward, 35, 120, this.pilot);
        worldGame.handleBulletShot(rightOrigin, this.forward, 35, 120, this.pilot);
      }
    }

    // Weapons: Bomb Drop
    if (input.planeBomb && worldGame) {
      const now = performance.now() / 1000;
      if (now - this.lastBombDrop > 1.5) {
        this.lastBombDrop = now;
        worldGame.spawnBomb(this.position.clone().add(new THREE.Vector3(0, -1.0, 0)), this.pilot);
      }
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

    soundManager.playExplosion(1.6);

    const charMat = new THREE.MeshLambertMaterial({ color: 0x111111 });
    this.mesh.traverse((c) => {
      if (c.isMesh) c.material = charMat;
    });

    if (this.isPilotedByPlayer && this.pilot) {
      this.pilot.takeDamage(100, this);
      this.pilot.state = 'on_foot';
      this.pilot.currentVehicle = null;
      this.isPilotedByPlayer = false;
      this.pilot = null;
    }
  }
}

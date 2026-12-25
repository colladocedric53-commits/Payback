import * as THREE from 'three';
import { soundManager } from '../audio/SoundManager.js';

export class Airplane {
  constructor(scene, city, position = new THREE.Vector3(-220, 0.8, 180)) {
    this.scene = scene;
    this.city = city;
    this.specs = { name: 'Stunt Fighter' };

    this.position = position.clone();
    this.velocity = new THREE.Vector3();
    this.rotation = new THREE.Euler(0, 0, 0, 'YXZ');
    this.forward = new THREE.Vector3(0, 0, 1);

    this.throttle = 0;
    this.speed = 0;
    this.maxSpeed = 52.0;
    this.takeoffSpeed = 16.0;
    this.isAirborne = false;

    this.maxHealth = 220;
    this.health = 220;
    this.isDestroyed = false;

    this.isPilotedByPlayer = false;
    this.pilot = null;

    this.lastGunShot = 0;
    this.lastBombDrop = 0;

    this.mesh = this.createAirplaneMesh();
    this.mesh.position.copy(this.position);
    this.scene.add(this.mesh);
    this.radius = 3.5;
  }

  createAirplaneMesh() {
    const group = new THREE.Group();

    const bodyMat = new THREE.MeshLambertMaterial({ color: 0xf5f5f7 });
    const stripeMat = new THREE.MeshLambertMaterial({ color: 0xd92027 });
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x112233, roughness: 0.1, metalness: 0.85 });
    const propMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
    const metalMat = new THREE.MeshLambertMaterial({ color: 0x444444 });

    const fuseGeo = new THREE.CylinderGeometry(0.8, 0.5, 9.0, 10);
    fuseGeo.rotateX(Math.PI / 2);
    const fuse = new THREE.Mesh(fuseGeo, bodyMat);
    fuse.position.y = 1.2;
    fuse.castShadow = true;
    group.add(fuse);

    const stripeGeo = new THREE.CylinderGeometry(0.82, 0.52, 2.5, 10);
    stripeGeo.rotateX(Math.PI / 2);
    const stripe = new THREE.Mesh(stripeGeo, stripeMat);
    stripe.position.set(0, 1.2, 0);
    group.add(stripe);

    const noseGeo = new THREE.ConeGeometry(0.8, 1.8, 10);
    noseGeo.rotateX(Math.PI / 2);
    const nose = new THREE.Mesh(noseGeo, stripeMat);
    nose.position.set(0, 1.2, 4.8);
    group.add(nose);

    const canopyGeo = new THREE.SphereGeometry(0.65, 8, 8);
    canopyGeo.scale(1.0, 0.8, 2.2);
    const canopy = new THREE.Mesh(canopyGeo, canopyMat);
    canopy.position.set(0, 1.85, 0.8);
    group.add(canopy);

    const wingSpan = 11.2;
    const wings = new THREE.Mesh(new THREE.BoxGeometry(wingSpan, 0.14, 2.2), bodyMat);
    wings.position.set(0, 1.1, 0.6);
    wings.castShadow = true;
    group.add(wings);

    const podGeo = new THREE.CylinderGeometry(0.12, 0.12, 1.2, 6);
    podGeo.rotateX(Math.PI / 2);
    const leftPod = new THREE.Mesh(podGeo, metalMat);
    leftPod.position.set(-wingSpan / 2 + 0.5, 1.0, 0.6);
    group.add(leftPod);
    const rightPod = new THREE.Mesh(podGeo, metalMat);
    rightPod.position.set(wingSpan / 2 - 0.5, 1.0, 0.6);
    group.add(rightPod);

    // Wingtip navigation lights (red port, green starboard)
    const navRed = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 6), new THREE.MeshBasicMaterial({ color: 0xff2222 }));
    navRed.position.set(wingSpan / 2, 1.12, 0.6);
    group.add(navRed);
    const navGreen = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 6), new THREE.MeshBasicMaterial({ color: 0x00ff66 }));
    navGreen.position.set(-wingSpan / 2, 1.12, 0.6);
    group.add(navGreen);

    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.15, 2.2, 1.8), stripeMat);
    fin.position.set(0, 2.1, -4.0);
    group.add(fin);

    const hTail = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.12, 1.2), bodyMat);
    hTail.position.set(0, 1.4, -4.0);
    group.add(hTail);

    this.propHub = new THREE.Group();
    this.propHub.position.set(0, 1.2, 5.7);
    const bladeGeo = new THREE.BoxGeometry(2.4, 0.22, 0.05);
    const blade1 = new THREE.Mesh(bladeGeo, propMat);
    const blade2 = new THREE.Mesh(bladeGeo, propMat);
    blade2.rotation.z = Math.PI / 2;
    this.propHub.add(blade1, blade2);
    group.add(this.propHub);

    const wheelMat = new THREE.MeshLambertMaterial({ color: 0x111111 });
    const createGear = (x, z) => {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.0, 6), metalMat);
      strut.position.set(x, 0.5, z);
      group.add(strut);
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.16, 8), wheelMat);
      wheel.rotateZ(Math.PI / 2);
      wheel.position.set(x, 0.28, z);
      group.add(wheel);
    };
    createGear(0, 3.2);
    createGear(-1.8, -0.2);
    createGear(1.8, -0.2);

    return group;
  }

  update(dt, input = {}, worldGame) {
    if (this.isDestroyed) return;

    if (this.isPilotedByPlayer) {
      this.handleFlightControls(dt, input, worldGame);
    } else {
      this.speed *= Math.pow(0.9, dt * 60);
      if (this.position.y > 0.8) {
        this.position.y = Math.max(0.8, this.position.y - 9.8 * dt);
      }
    }

    const propSpeed = this.isPilotedByPlayer ? (16.0 + this.speed * 2.2) : 2.0;
    this.propHub.rotation.z += propSpeed * dt;

    if (this.isPilotedByPlayer) {
      soundManager.updateEngineSound(this.speed / this.maxSpeed, true, true);
    }

    this.mesh.position.copy(this.position);
    this.mesh.rotation.copy(this.rotation);
  }

  handleFlightControls(dt, input, worldGame) {
    // Throttle: Gas button or W key builds speed smoothly
    if (input.planeThrottleUp || (input.moveZ !== undefined && input.moveZ < -0.1)) {
      this.throttle = Math.min(1.0, this.throttle + dt * 0.75);
    } else if (input.planeThrottleDown || (input.moveZ !== undefined && input.moveZ > 0.1)) {
      this.throttle = Math.max(0.0, this.throttle - dt * 0.85);
    }

    const targetSpeed = this.throttle * this.maxSpeed;
    this.speed += (targetSpeed - this.speed) * Math.min(1, dt * 2.4);

    this.isAirborne = this.position.y > 1.2;

    const pitchInput = input.planePitch || 0; // -1 climb, +1 dive
    const rollInput = input.moveX || 0;

    if (this.isAirborne) {
      // Smooth pitch & bank
      this.rotation.x += pitchInput * 1.45 * dt;
      this.rotation.x = Math.max(-0.95, Math.min(0.95, this.rotation.x));

      this.rotation.z += -rollInput * 2.2 * dt;
      this.rotation.z = Math.max(-0.85, Math.min(0.85, this.rotation.z));
      this.rotation.y += -this.rotation.z * 1.6 * dt;

      if (Math.abs(rollInput) < 0.1) {
        this.rotation.z *= Math.pow(0.88, dt * 60);
      }
      if (Math.abs(pitchInput) < 0.1) {
        this.rotation.x *= Math.pow(0.96, dt * 60);
      }
    } else {
      // Ground taxi & automatic smooth takeoff once airspeed reaches takeoffSpeed!
      this.rotation.y += -rollInput * 1.8 * dt;
      this.rotation.z *= 0.8;
      if (this.speed > this.takeoffSpeed && (pitchInput < -0.1 || this.throttle > 0.7)) {
        this.rotation.x = Math.max(-0.32, this.rotation.x - 0.9 * dt);
        this.position.y += 4.5 * dt;
        this.isAirborne = true;
      } else {
        this.rotation.x *= 0.8;
      }
    }

    // Compute forward flight vector and single vertical velocity (fixes double-Y bug!)
    const q = new THREE.Quaternion().setFromEuler(this.rotation);
    this.forward.set(0, 0, 1).applyQuaternion(q).normalize();

    const liftRatio = Math.min(1.0, this.speed / this.takeoffSpeed);
    const gravitySink = this.isAirborne ? Math.max(0, 1.0 - liftRatio) * 11.0 : 0;

    this.velocity.copy(this.forward).multiplyScalar(this.speed);
    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;
    this.position.y += (this.velocity.y - gravitySink) * dt;

    // Ceiling & Ground clamping
    if (this.position.y > 220) {
      this.position.y = 220;
      if (this.rotation.x < 0) this.rotation.x = 0;
    }
    if (this.position.y <= 0.8) {
      this.position.y = 0.8;
      this.isAirborne = false;
      this.rotation.x *= 0.5;
      this.rotation.z *= 0.5;
    }

    // Keep within extended airspace
    const maxAir = 650;
    if (Math.abs(this.position.x) > maxAir || Math.abs(this.position.z) > maxAir) {
      this.position.x = Math.max(-maxAir, Math.min(maxAir, this.position.x));
      this.position.z = Math.max(-maxAir, Math.min(maxAir, this.position.z));
      this.rotation.y += Math.PI * 0.5 * dt;
    }

    // Building collision
    if (this.city.checkCollision(this.position, this.radius)) {
      this.explode(worldGame);
      return;
    }

    // Wing-mounted Machine Guns
    if (input.planeFire && worldGame) {
      const now = performance.now() / 1000;
      if (now - this.lastGunShot > 0.11) {
        this.lastGunShot = now;
        soundManager.playGunshot('rifle');
        const leftOrigin = this.position.clone().add(new THREE.Vector3(-4.5, 0.2, 1.2).applyQuaternion(q));
        const rightOrigin = this.position.clone().add(new THREE.Vector3(4.5, 0.2, 1.2).applyQuaternion(q));
        worldGame.handleBulletShot(leftOrigin, this.forward, 38, 140, this.pilot);
        worldGame.handleBulletShot(rightOrigin, this.forward, 38, 140, this.pilot);
      }
    }

    // Bomb Bay
    if (input.planeBomb && worldGame && this.isAirborne) {
      const now = performance.now() / 1000;
      if (now - this.lastBombDrop > 1.4) {
        this.lastBombDrop = now;
        worldGame.spawnBomb(this.position.clone().add(new THREE.Vector3(0, -1.2, 0)), this.pilot);
      }
    }
  }

  takeDamage(amount, worldGame) {
    if (this.isDestroyed) return;
    this.health -= amount;
    if (this.health <= 0) this.explode(worldGame);
  }

  explode(worldGame) {
    if (this.isDestroyed) return;
    this.isDestroyed = true;
    this.health = 0;
    this.speed = 0;

    if (worldGame) {
      worldGame.createExplosion(this.position.clone(), 18, 280);
    } else {
      soundManager.playExplosion(1.6);
    }

    const charMat = new THREE.MeshLambertMaterial({ color: 0x111111 });
    this.mesh.traverse((c) => {
      if (c.isMesh) c.material = charMat;
    });

    if (this.isPilotedByPlayer && this.pilot) {
      const p = this.pilot;
      this.isPilotedByPlayer = false;
      this.pilot = null;
      p.state = 'on_foot';
      p.currentVehicle = null;
      p.takeDamage(100, this);
      soundManager.stopEngine();
    }
  }
}

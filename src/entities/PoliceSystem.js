import * as THREE from 'three';
import { Vehicle } from './Vehicle.js';
import { soundManager } from '../audio/SoundManager.js';

export class PoliceSystem {
  constructor(scene, city) {
    this.scene = scene;
    this.city = city;

    this.policeCars = [];
    this.policeOfficers = [];
    this.maxPoliceCars = 4;
    this.spawnTimer = 0;
  }

  update(dt, player, worldGame) {
    const wanted = player.wantedLevel;

    // Siren sound management based on nearest police cruiser
    let nearestDist = Infinity;
    this.policeCars.forEach((car) => {
      const d = car.position.distanceTo(player.position);
      if (d < nearestDist) nearestDist = d;
    });

    if (wanted > 0 && nearestDist < 120) {
      const distRatio = Math.max(0, 1.0 - nearestDist / 120);
      soundManager.setSiren(true, distRatio);
    } else {
      soundManager.setSiren(false);
    }

    // Police Dispatch Logic
    if (wanted > 0) {
      this.spawnTimer += dt;
      const targetCars = Math.min(this.maxPoliceCars, Math.ceil(wanted * 0.8));

      if (this.policeCars.length < targetCars && this.spawnTimer > 3.0) {
        this.spawnTimer = 0;
        this.dispatchPoliceCruiser(player);
      }
    } else {
      // Clear or disengage police if wanted level is 0
      this.policeCars.forEach((c) => (c.isPoliceChasing = false));
    }

    // Update Cruisers
    for (let i = this.policeCars.length - 1; i >= 0; i--) {
      const car = this.policeCars[i];
      car.targetPlayer = player;
      car.isPoliceChasing = wanted > 0;
      car.update(dt);

      if (car.isDestroyed) {
        this.policeCars.splice(i, 1);
      }
    }

    // Update Officers
    for (let i = this.policeOfficers.length - 1; i >= 0; i--) {
      const cop = this.policeOfficers[i];
      cop.update(dt, player, worldGame);

      if (cop.isDead && cop.despawnTimer > 8.0) {
        this.scene.remove(cop.mesh);
        this.policeOfficers.splice(i, 1);
      }
    }
  }

  dispatchPoliceCruiser(player) {
    // Spawn cruiser around 60m away from player along a road
    const angle = Math.random() * Math.PI * 2;
    const spawnPos = player.position.clone().add(
      new THREE.Vector3(Math.sin(angle) * 55, 0.4, Math.cos(angle) * 55)
    );

    const cruiser = new Vehicle(this.scene, this.city, 'police', spawnPos);
    cruiser.isPoliceChasing = true;
    cruiser.targetPlayer = player;
    this.policeCars.push(cruiser);

    // Also spawn 1 armed police officer next to car if wanted >= 3
    if (player.wantedLevel >= 3 && this.policeOfficers.length < 4) {
      const cop = new PoliceOfficer(this.scene, this.city, spawnPos.clone().add(new THREE.Vector3(2, 0, 0)));
      this.policeOfficers.push(cop);
    }
  }

  alertCrime(origin, severity = 1, player) {
    player.increaseWantedLevel(severity);
  }
}

export class PoliceOfficer {
  constructor(scene, city, position) {
    this.scene = scene;
    this.city = city;

    this.position = position.clone();
    this.rotation = 0;
    this.speed = 5.5;
    this.health = 70;
    this.isDead = false;
    this.despawnTimer = 0;

    this.lastShotTime = 0;
    this.fireRate = 1.0;
    this.range = 35.0;

    this.walkCycle = 0;
    this.radius = 0.45;

    this.mesh = this.createOfficerMesh();
    this.mesh.position.copy(this.position);
    this.scene.add(this.mesh);
  }

  createOfficerMesh() {
    const group = new THREE.Group();

    // Blue police uniform
    const uniformMat = new THREE.MeshLambertMaterial({ color: 0x1b263b });
    const skinMat = new THREE.MeshLambertMaterial({ color: 0xe0a880 });
    const capMat = new THREE.MeshLambertMaterial({ color: 0x0d1b2a });
    const badgeMat = new THREE.MeshBasicMaterial({ color: 0xf4d03f });

    // Torso
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.7, 0.3), uniformMat);
    torso.position.y = 1.15;
    torso.castShadow = true;
    group.add(torso);

    // Gold Police Badge on chest
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.05), badgeMat);
    badge.position.set(0.14, 1.3, 0.16);
    group.add(badge);

    // Head
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.35, 0.32), skinMat);
    head.position.y = 1.68;
    head.castShadow = true;
    group.add(head);

    // Police Cap
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.42), capMat);
    cap.position.set(0, 1.88, 0.04);
    group.add(cap);

    // Legs
    const legGeo = new THREE.BoxGeometry(0.2, 0.65, 0.2);
    legGeo.translate(0, -0.325, 0);

    this.leftLeg = new THREE.Mesh(legGeo, uniformMat);
    this.leftLeg.position.set(-0.15, 0.8, 0);
    group.add(this.leftLeg);

    this.rightLeg = new THREE.Mesh(legGeo, uniformMat);
    this.rightLeg.position.set(0.15, 0.8, 0);
    group.add(this.rightLeg);

    // Arms
    const armGeo = new THREE.BoxGeometry(0.16, 0.55, 0.16);
    armGeo.translate(0, -0.275, 0);

    this.leftArm = new THREE.Mesh(armGeo, uniformMat);
    this.leftArm.position.set(-0.35, 1.45, 0);
    group.add(this.leftArm);

    this.rightArm = new THREE.Mesh(armGeo, uniformMat);
    this.rightArm.position.set(0.35, 1.45, 0);
    group.add(this.rightArm);

    // Service Handgun
    const gun = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.3), new THREE.MeshLambertMaterial({ color: 0x111111 }));
    gun.position.set(0, -0.55, 0.15);
    this.rightArm.add(gun);

    return group;
  }

  update(dt, player, worldGame) {
    if (this.isDead) {
      this.despawnTimer += dt;
      return;
    }

    const toPlayer = player.position.clone().sub(this.position);
    const dist = toPlayer.length();

    // Aim towards player
    this.rotation = Math.atan2(toPlayer.x, toPlayer.z);

    // Approach player if too far
    if (dist > 12.0) {
      const forward = new THREE.Vector3(Math.sin(this.rotation), 0, Math.cos(this.rotation));
      const nextPos = this.position.clone().addScaledVector(forward, this.speed * dt);
      const col = this.city.checkCollision(nextPos, this.radius);
      if (!col) this.position.copy(nextPos);

      // Walk animation
      this.walkCycle += dt * 12;
      this.leftLeg.rotation.x = Math.sin(this.walkCycle) * 0.6;
      this.rightLeg.rotation.x = -Math.sin(this.walkCycle) * 0.6;
    } else {
      this.leftLeg.rotation.x = 0;
      this.rightLeg.rotation.x = 0;
    }

    // Aim pose with pistol
    this.rightArm.rotation.x = -Math.PI / 2;

    // Shoot at player
    const now = performance.now() / 1000;
    if (dist <= this.range && now - this.lastShotTime > this.fireRate) {
      this.lastShotTime = now;
      soundManager.playGunshot('pistol');

      const shootDir = toPlayer.clone().normalize();
      const origin = this.position.clone().add(new THREE.Vector3(0, 1.4, 0));
      worldGame.handleBulletShot(origin, shootDir, 16, this.range, this);
    }

    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.rotation;
  }

  takeDamage(amount, attacker, worldGame) {
    if (this.isDead) return;
    this.health -= amount;

    soundManager.playHit();

    if (this.health <= 0) {
      this.die(attacker, worldGame);
    }
  }

  die(killer, worldGame) {
    if (this.isDead) return;
    this.isDead = true;
    this.health = 0;

    soundManager.playScream();

    this.mesh.rotation.x = Math.PI / 2;
    this.mesh.position.y = 0.2;

    if (worldGame?.npcManager) {
      worldGame.npcManager.spawnCashPickup(this.position, 80);
    }

    if (killer && killer.increaseWantedLevel) {
      killer.increaseWantedLevel(2); // Killing police officer grants 2 wanted stars
    }
  }
}

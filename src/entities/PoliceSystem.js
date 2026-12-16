import * as THREE from 'three';
import { Vehicle } from './Vehicle.js';
import { soundManager } from '../audio/SoundManager.js';
import { modelLibrary } from '../world/ModelLibrary.js';

export class PoliceSystem {
  constructor(scene, city) {
    this.scene = scene;
    this.city = city;

    this.policeCars = [];
    this.policeOfficers = [];
    this.maxPoliceCars = 4;
    this.maxPoliceOfficers = 6;
    this.spawnTimer = 0;
  }

  update(dt, player, worldGame) {
    const wanted = player.wantedLevel;

    // Siren audio falloff: only hearable if active police cruiser is within 42 meters
    let nearestDist = Infinity;
    this.policeCars.forEach((car) => {
      if (!car.isDestroyed && car.isPoliceChasing) {
        const d = car.position.distanceTo(player.position);
        if (d < nearestDist) nearestDist = d;
      }
    });

    if (wanted > 0 && nearestDist < 42.0) {
      soundManager.setSiren(true, nearestDist);
    } else {
      soundManager.setSiren(false);
    }

    // Police Cruiser Dispatch
    if (wanted > 0) {
      this.spawnTimer += dt;
      const targetCars = Math.min(this.maxPoliceCars, Math.max(1, Math.ceil(wanted * 0.8)));

      if (this.policeCars.length < targetCars && this.spawnTimer > 3.5) {
        this.spawnTimer = 0;
        this.dispatchPoliceCruiser(player);
      }
    } else {
      this.policeCars.forEach((c) => (c.isPoliceChasing = false));
    }

    // Update Cruisers
    for (let i = this.policeCars.length - 1; i >= 0; i--) {
      const car = this.policeCars[i];
      car.targetPlayer = player;
      car.isPoliceChasing = wanted > 0;
      car.update(dt, {}, worldGame);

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
    const angle = Math.random() * Math.PI * 2;
    // Spawn along road approx 65m away
    const spawnPos = player.position.clone().add(
      new THREE.Vector3(Math.sin(angle) * 65, 0.4, Math.cos(angle) * 65)
    );

    const cruiser = new Vehicle(this.scene, this.city, 'police', spawnPos);
    cruiser.isPoliceChasing = true;
    cruiser.targetPlayer = player;
    this.policeCars.push(cruiser);
  }

  spawnPoliceOfficer(position) {
    if (this.policeOfficers.length >= this.maxPoliceOfficers) return;
    const cop = new PoliceOfficer(this.scene, this.city, position);
    this.policeOfficers.push(cop);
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
    this.speed = 5.8;
    this.health = 80;
    this.isDead = false;
    this.despawnTimer = 0;

    this.lastShotTime = 0;
    this.fireRate = 1.1;
    this.range = 35.0;

    this.walkCycle = 0;
    this.radius = 0.5;

    this.hasCharacterModel = false;
    this.rig = null;

    this.mesh = this.createOfficerMesh();
    this.mesh.position.copy(this.position);
    this.scene.add(this.mesh);

    // Upgrade to rigged SWAT character model once models finish loading
    modelLibrary.onReady(() => this.applySwatModel());
  }

  applySwatModel() {
    if (!modelLibrary.has('npc_swat') || this.isDead) return;
    const inst = modelLibrary.instance('npc_swat', { height: 1.8 });
    if (!inst) return;

    while (this.mesh.children.length) {
      this.mesh.remove(this.mesh.children[0]);
    }
    this.mesh.add(inst);

    this.rig = modelLibrary.extractRig(inst);
    this.hasCharacterModel = true;
  }

  createOfficerMesh() {
    const group = new THREE.Group();

    const uniformMat = new THREE.MeshLambertMaterial({ color: 0x1a2e40 });
    const skinMat = new THREE.MeshLambertMaterial({ color: 0xdeb887 });
    const capMat = new THREE.MeshLambertMaterial({ color: 0x0f1c28 });
    const badgeMat = new THREE.MeshBasicMaterial({ color: 0xf1c40f });

    // Torso
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.72, 0.32), uniformMat);
    torso.position.y = 1.18;
    torso.castShadow = true;
    group.add(torso);

    // Gold Badge
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.05), badgeMat);
    badge.position.set(0.15, 1.34, 0.17);
    group.add(badge);

    // Head
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.36, 0.34), skinMat);
    head.position.y = 1.72;
    head.castShadow = true;
    group.add(head);

    // Police Cap
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.12, 0.44), capMat);
    cap.position.set(0, 1.92, 0.04);
    group.add(cap);

    // Legs
    const legGeo = new THREE.BoxGeometry(0.22, 0.7, 0.22);
    legGeo.translate(0, -0.35, 0);

    this.leftLeg = new THREE.Mesh(legGeo, uniformMat);
    this.leftLeg.position.set(-0.16, 0.82, 0);
    group.add(this.leftLeg);

    this.rightLeg = new THREE.Mesh(legGeo, uniformMat);
    this.rightLeg.position.set(0.16, 0.82, 0);
    group.add(this.rightLeg);

    // Arms
    const armGeo = new THREE.BoxGeometry(0.18, 0.6, 0.18);
    armGeo.translate(0, -0.3, 0);

    this.leftArm = new THREE.Mesh(armGeo, uniformMat);
    this.leftArm.position.set(-0.38, 1.48, 0);
    group.add(this.leftArm);

    this.rightArm = new THREE.Mesh(armGeo, uniformMat);
    this.rightArm.position.set(0.38, 1.48, 0);
    group.add(this.rightArm);

    // Handgun
    const gun = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.32), new THREE.MeshLambertMaterial({ color: 0x111111 }));
    gun.position.set(0, -0.6, 0.16);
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

    this.rotation = Math.atan2(toPlayer.x, toPlayer.z);

    // Pursue player on foot if within search range
    if (dist > 10.0 && dist < 120.0) {
      const forward = new THREE.Vector3(Math.sin(this.rotation), 0, Math.cos(this.rotation));
      const nextX = this.position.x + forward.x * this.speed * dt;
      const colX = this.city.checkCollision(new THREE.Vector3(nextX, 0, this.position.z), this.radius);
      if (!colX) this.position.x = nextX;

      const nextZ = this.position.z + forward.z * this.speed * dt;
      const colZ = this.city.checkCollision(new THREE.Vector3(this.position.x, 0, nextZ), this.radius);
      if (!colZ) this.position.z = nextZ;

      this.walkCycle += dt * 12;

      if (this.hasCharacterModel && this.rig) {
        const swing = Math.sin(this.walkCycle);
        this.rig.leftLeg.rotation.x = swing * 0.7;
        this.rig.rightLeg.rotation.x = -swing * 0.7;
        this.rig.leftLowerLeg.rotation.x = Math.max(0, -swing) * 0.9;
        this.rig.rightLowerLeg.rotation.x = Math.max(0, swing) * 0.9;
        this.rig.leftArm.rotation.x = -swing * 0.5;
      } else {
        this.leftLeg.rotation.x = Math.sin(this.walkCycle) * 0.65;
        this.rightLeg.rotation.x = -Math.sin(this.walkCycle) * 0.65;
      }
    } else if (!this.hasCharacterModel) {
      this.leftLeg.rotation.x = 0;
      this.rightLeg.rotation.x = 0;
    }

    // Aim pose
    if (this.hasCharacterModel && this.rig) {
      this.rig.rightArm.rotation.x = -Math.PI / 2;
    } else {
      this.rightArm.rotation.x = -Math.PI / 2;
    }

    // Fire weapon at player
    const now = performance.now() / 1000;
    if (dist <= this.range && now - this.lastShotTime > this.fireRate && !player.isDead) {
      this.lastShotTime = now;
      soundManager.playGunshot('pistol');

      const shootDir = toPlayer.clone().normalize();
      const origin = this.position.clone().add(new THREE.Vector3(0, 1.4, 0));
      worldGame.handleBulletShot(origin, shootDir, 14, this.range, this);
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
      worldGame.npcManager.spawnCashPickup(this.position, 100);
      worldGame.npcManager.spawnAmmoPickup(this.position);
    }

    if (killer && killer.increaseWantedLevel) {
      killer.increaseWantedLevel(2); // Killing an officer grants 2 wanted stars
    }
  }
}

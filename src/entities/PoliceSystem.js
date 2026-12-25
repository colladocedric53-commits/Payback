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
    this.maxPoliceCars = 5;
    this.maxPoliceOfficers = 8;
    this.spawnTimer = 0;
  }

  // Returns true if any active police unit is close enough to keep wanted heat alive
  hasActivePursuitNear(pos, radius = 58) {
    for (let i = 0; i < this.policeCars.length; i++) {
      const c = this.policeCars[i];
      if (!c.isDestroyed && c.position.distanceTo(pos) < radius) return true;
    }
    for (let i = 0; i < this.policeOfficers.length; i++) {
      const o = this.policeOfficers[i];
      if (!o.isDead && o.position.distanceTo(pos) < radius) return true;
    }
    return false;
  }

  update(dt, player, worldGame) {
    const wanted = player.wantedLevel;

    // Siren audio falloff: only hearable if active police cruiser is within 50m
    let nearestDist = Infinity;
    for (let i = 0; i < this.policeCars.length; i++) {
      const car = this.policeCars[i];
      if (!car.isDestroyed && (car.isPoliceChasing || car.isDrivenByPlayer)) {
        const d = car.position.distanceTo(player.position);
        if (d < nearestDist) nearestDist = d;
      }
    }

    if ((wanted > 0 || player.currentVehicle?.isPolice) && nearestDist < 50.0) {
      soundManager.setSiren(true, nearestDist);
    } else {
      soundManager.setSiren(false);
    }

    // Escalating Police Cruiser & SWAT Enforcer Dispatch
    if (wanted > 0) {
      this.spawnTimer += dt;
      const targetCars = Math.min(this.maxPoliceCars, wanted);
      const spawnInterval = Math.max(2.2, 4.5 - wanted * 0.45);

      if (this.policeCars.length < targetCars && this.spawnTimer > spawnInterval) {
        this.spawnTimer = 0;
        const useSwat = wanted >= 4 && Math.random() < 0.45;
        this.dispatchPoliceCruiser(player, useSwat ? 'swat_van' : 'police');
      }
    } else {
      this.policeCars.forEach((c) => {
        c.isPoliceChasing = false;
        c.isTraffic = true;
      });
    }

    // Update Cruisers (transfer to worldGame.vehicles if player hijacks one!)
    for (let i = this.policeCars.length - 1; i >= 0; i--) {
      const car = this.policeCars[i];
      if (car.isDrivenByPlayer) {
        // Player stole the cruiser! Hand ownership to main vehicles list
        this.policeCars.splice(i, 1);
        worldGame.vehicles.push(car);
        continue;
      }

      car.targetPlayer = player;
      car.isPoliceChasing = wanted > 0;
      car.update(dt, {}, worldGame);

      if (car.isDestroyed && car.destroyedTimer > 18.0) {
        this.scene.remove(car.mesh);
        this.policeCars.splice(i, 1);
      } else if (!car.isPoliceChasing && car.position.distanceTo(player.position) > 220) {
        this.scene.remove(car.mesh);
        this.policeCars.splice(i, 1);
      }
    }

    // Update Officers
    for (let i = this.policeOfficers.length - 1; i >= 0; i--) {
      const cop = this.policeOfficers[i];
      cop.update(dt, player, worldGame);

      if (cop.isDead && cop.despawnTimer > 8.5) {
        this.scene.remove(cop.mesh);
        this.policeOfficers.splice(i, 1);
      } else if (wanted === 0 && cop.position.distanceTo(player.position) > 130) {
        this.scene.remove(cop.mesh);
        this.policeOfficers.splice(i, 1);
      }
    }
  }

  dispatchPoliceCruiser(player, vehicleType = 'police') {
    // Filter nearby road waypoints (45m..125m from player) so cruisers ALWAYS dispatch reliably
    const nearby = this.city.trafficWaypoints.filter((wp) => {
      const d = wp.pos.distanceTo(player.position);
      return d >= 45 && d <= 125 && !this.city.checkCollision(wp.pos, 2.6);
    });

    let spawnPos = null;
    let yaw = 0;
    if (nearby.length > 0) {
      const chosen = nearby[Math.floor(Math.random() * nearby.length)];
      spawnPos = chosen.pos.clone();
      yaw = Math.atan2(player.position.x - spawnPos.x, player.position.z - spawnPos.z);
    } else {
      const angle = Math.random() * Math.PI * 2;
      spawnPos = player.position.clone().add(new THREE.Vector3(Math.sin(angle) * 65, 0, Math.cos(angle) * 65));
      if (this.city.checkCollision(spawnPos, 2.6)) return;
      yaw = Math.atan2(player.position.x - spawnPos.x, player.position.z - spawnPos.z);
    }

    const cruiser = new Vehicle(this.scene, this.city, vehicleType, spawnPos, { yaw });
    cruiser.isPoliceChasing = true;
    cruiser.targetPlayer = player;
    this.policeCars.push(cruiser);
  }

  spawnPoliceOfficer(position, isSwat = false) {
    if (this.policeOfficers.length >= this.maxPoliceOfficers) return;
    const cop = new PoliceOfficer(this.scene, this.city, position, isSwat);
    this.policeOfficers.push(cop);
  }

  alertCrime(origin, severity = 1, player) {
    player.increaseWantedLevel(severity);
  }
}

export class PoliceOfficer {
  constructor(scene, city, position, isSwat = false) {
    this.scene = scene;
    this.city = city;
    this.isSwat = isSwat;

    this.position = new THREE.Vector3(position.x, 0.22, position.z);
    this.rotation = 0;
    this.speed = isSwat ? 6.4 : 5.6;
    this.health = isSwat ? 135 : 80;
    this.isDead = false;
    this.despawnTimer = 0;

    this.lastShotTime = 0;
    this.fireRate = isSwat ? 0.45 : 1.05;
    this.damage = isSwat ? 16 : 12;
    this.range = isSwat ? 44.0 : 34.0;

    this.walkCycle = 0;
    this.radius = 0.5;
    this.hasCharacterModel = false;
    this.rig = null;

    this.mesh = this.createOfficerMesh();
    this.mesh.position.copy(this.position);
    this.scene.add(this.mesh);
  }

  createOfficerMesh() {
    const group = new THREE.Group();

    if (modelLibrary.has('npc_swat')) {
      const inst = modelLibrary.instance('npc_swat', { height: this.isSwat ? 1.9 : 1.8 });
      if (inst) {
        group.add(inst);
        this.rig = modelLibrary.extractRig(inst);
        this.hasCharacterModel = true;
        return group;
      }
    }

    // Procedural fallback officer
    const uniformMat = new THREE.MeshLambertMaterial({ color: this.isSwat ? 0x111827 : 0x1a2e40 });
    const skinMat = new THREE.MeshLambertMaterial({ color: 0xdeb887 });
    const capMat = new THREE.MeshLambertMaterial({ color: 0x0f1c28 });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.72, 0.32), uniformMat);
    torso.position.y = 1.18;
    torso.castShadow = true;
    group.add(torso);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.36, 0.34), skinMat);
    head.position.y = 1.72;
    group.add(head);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, 0.44), capMat);
    cap.position.set(0, 1.92, 0.04);
    group.add(cap);

    const legGeo = new THREE.BoxGeometry(0.22, 0.7, 0.22);
    legGeo.translate(0, -0.35, 0);
    this.leftLeg = new THREE.Mesh(legGeo, uniformMat);
    this.leftLeg.position.set(-0.16, 0.82, 0);
    group.add(this.leftLeg);
    this.rightLeg = new THREE.Mesh(legGeo, uniformMat);
    this.rightLeg.position.set(0.16, 0.82, 0);
    group.add(this.rightLeg);

    const armGeo = new THREE.BoxGeometry(0.18, 0.6, 0.18);
    armGeo.translate(0, -0.3, 0);
    this.leftArm = new THREE.Mesh(armGeo, uniformMat);
    this.leftArm.position.set(-0.38, 1.48, 0);
    group.add(this.leftArm);
    this.rightArm = new THREE.Mesh(armGeo, uniformMat);
    this.rightArm.position.set(0.38, 1.48, 0);
    group.add(this.rightArm);

    const gun = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.36), new THREE.MeshLambertMaterial({ color: 0x111111 }));
    gun.position.set(0, -0.58, 0.18);
    this.rightArm.add(gun);

    return group;
  }

  update(dt, player, worldGame) {
    if (this.isDead) {
      this.despawnTimer += dt;
      return;
    }

    if (player.wantedLevel === 0) {
      if (this.hasCharacterModel && this.rig) {
        modelLibrary.poseRig(this.rig, { legSwing: 0, aimRight: false });
      }
      return;
    }

    const toPlayer = player.position.clone().sub(this.position);
    toPlayer.y = 0;
    const dist = toPlayer.length();
    this.rotation = Math.atan2(toPlayer.x, toPlayer.z);

    let moving = false;
    // Pursue player on foot
    if (dist > 11.0 && dist < 130.0) {
      moving = true;
      const fx = Math.sin(this.rotation);
      const fz = Math.cos(this.rotation);
      const nextX = this.position.x + fx * this.speed * dt;
      if (!this.city.checkCollision(new THREE.Vector3(nextX, 0.2, this.position.z), this.radius)) {
        this.position.x = nextX;
      }
      const nextZ = this.position.z + fz * this.speed * dt;
      if (!this.city.checkCollision(new THREE.Vector3(this.position.x, 0.2, nextZ), this.radius)) {
        this.position.z = nextZ;
      }
      this.walkCycle += dt * 12;
    }

    const swing = moving ? Math.sin(this.walkCycle) : 0;
    if (this.hasCharacterModel && this.rig) {
      modelLibrary.poseRig(this.rig, { legSwing: swing, aimRight: true });
    } else if (this.leftLeg) {
      this.leftLeg.rotation.x = swing * 0.65;
      this.rightLeg.rotation.x = -swing * 0.65;
      if (this.rightArm) this.rightArm.rotation.x = -Math.PI / 2;
    }

    // Fire only with clear line of sight (no shooting through skyscrapers!)
    const now = performance.now() / 1000;
    if (dist <= this.range && now - this.lastShotTime > this.fireRate && !player.isDead) {
      const origin = this.position.clone().add(new THREE.Vector3(0, 1.4, 0));
      const shootDir = toPlayer.clone().normalize();
      const wallHit = this.city.raycastColliders(new THREE.Ray(origin, shootDir), dist - 0.8);
      if (!wallHit) {
        this.lastShotTime = now;
        soundManager.playGunshot(this.isSwat ? 'rifle' : 'pistol');
        // Slight inaccuracy so combat feels fair & action-packed
        const spread = (Math.random() - 0.5) * 0.09;
        shootDir.applyAxisAngle(new THREE.Vector3(0, 1, 0), spread);
        worldGame.handleBulletShot(origin, shootDir, this.damage, this.range, this);
      }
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
    this.mesh.position.y = 0.25;

    if (worldGame?.npcManager) {
      worldGame.npcManager.spawnCashPickup(this.position, this.isSwat ? 160 : 100);
      worldGame.npcManager.spawnAmmoPickup(this.position.clone().add(new THREE.Vector3(0.7, 0, 0)));
      if (this.isSwat && Math.random() < 0.45) {
        worldGame.npcManager.spawnArmorPickup(this.position.clone().add(new THREE.Vector3(-0.7, 0, 0)));
      }
    }

    if (killer && killer.increaseWantedLevel) {
      killer.increaseWantedLevel(1);
    }
  }
}

import * as THREE from 'three';
import { soundManager } from '../audio/SoundManager.js';
import { modelLibrary } from '../world/ModelLibrary.js';

const NPC_MODEL_POOL = ['npc_man_casual', 'npc_man_punk', 'npc_woman_casual'];

export class NPCManager {
  constructor(scene, city) {
    this.scene = scene;
    this.city = city;
    this.npcs = [];
    this.pickups = [];

    this.maxNPCs = 32;

    this.initNPCs();
  }

  initNPCs() {
    const waypoints = this.city.sidewalkWaypoints;
    if (waypoints.length === 0) return;

    for (let i = 0; i < this.maxNPCs; i++) {
      const wp = waypoints[Math.floor(Math.random() * waypoints.length)];
      this.spawnNPC(wp.clone());
    }
  }

  spawnNPC(position) {
    const npc = new NPC(this.scene, this.city, position);
    this.npcs.push(npc);
    return npc;
  }

  update(dt, player, worldGame) {
    for (let i = this.npcs.length - 1; i >= 0; i--) {
      const npc = this.npcs[i];
      npc.update(dt, player);

      if (npc.isDead && npc.despawnTimer > 7.0) {
        this.scene.remove(npc.mesh);
        this.npcs.splice(i, 1);

        if (this.city.sidewalkWaypoints.length > 0) {
          const wp = this.city.sidewalkWaypoints[Math.floor(Math.random() * this.city.sidewalkWaypoints.length)];
          if (wp.distanceTo(player.position) > 45) {
            this.spawnNPC(wp.clone());
          }
        }
      }
    }

    // Pickups rotation & collection
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.mesh.rotation.y += dt * 3.2;

      if (p.mesh.position.distanceTo(player.position) < 2.0) {
        if (p.type === 'cash') {
          player.addCash(p.amount);
        } else if (p.type === 'ammo') {
          const wep = player.getCurrentWeapon();
          if (wep && wep.ammo !== Infinity) {
            wep.ammo = Math.min(wep.maxAmmo, wep.ammo + 30);
            soundManager.playCash();
          }
        }
        this.scene.remove(p.mesh);
        this.pickups.splice(i, 1);
      }
    }
  }

  spawnCashPickup(position, amount = 60) {
    const pickupGroup = new THREE.Group();
    pickupGroup.position.copy(position).add(new THREE.Vector3(0, 0.45, 0));

    const noteGeo = new THREE.BoxGeometry(0.85, 0.05, 0.45);
    const noteMat = new THREE.MeshBasicMaterial({ color: 0x00e676 });
    const note = new THREE.Mesh(noteGeo, noteMat);
    pickupGroup.add(note);

    this.scene.add(pickupGroup);
    this.pickups.push({ mesh: pickupGroup, type: 'cash', amount: amount });
  }

  spawnAmmoPickup(position) {
    const pickupGroup = new THREE.Group();
    pickupGroup.position.copy(position).add(new THREE.Vector3(0, 0.45, 0));

    const boxGeo = new THREE.BoxGeometry(0.5, 0.4, 0.5);
    const boxMat = new THREE.MeshLambertMaterial({ color: 0xffab00 });
    const box = new THREE.Mesh(boxGeo, boxMat);
    pickupGroup.add(box);

    this.scene.add(pickupGroup);
    this.pickups.push({ mesh: pickupGroup, type: 'ammo' });
  }

  alertNearbyNPCs(origin, radius = 28) {
    this.npcs.forEach((npc) => {
      if (!npc.isDead && npc.position.distanceTo(origin) < radius) {
        npc.triggerPanic(origin);
      }
    });
  }
}

class NPC {
  constructor(scene, city, position) {
    this.scene = scene;
    this.city = city;

    this.position = position.clone();
    this.velocity = new THREE.Vector3();
    this.rotation = Math.random() * Math.PI * 2;
    this.speed = 2.4;
    this.panicSpeed = 6.4;

    this.health = 50;
    this.isDead = false;
    this.state = 'wandering';
    this.panicTimer = 0;
    this.despawnTimer = 0;
    this.walkCycle = Math.random() * Math.PI;

    this.hasCharacterModel = false;
    this.rig = null;

    this.mesh = this.createNPCMesh();
    this.mesh.position.copy(this.position);
    this.scene.add(this.mesh);

    // Swap in a detailed rigged character model once models finish loading
    modelLibrary.onReady(() => {
      this.applyCharacterModel(this.mesh);
    });

    this.radius = 0.5;
  }

  createNPCMesh() {
    const group = new THREE.Group();

    if (modelLibrary.has('npc_man_casual')) {
      this.applyCharacterModel(group);
      return group;
    }

    const shirtColors = [0x1e88e5, 0xe53935, 0x43a047, 0xfb8c00, 0x8e24aa, 0x00acc1, 0x546e7a, 0xf4511e];
    const skinColors = [0xf5d0b5, 0xdfa37a, 0xba8058, 0x8d5b4c];

    const shirtMat = new THREE.MeshLambertMaterial({ color: shirtColors[Math.floor(Math.random() * shirtColors.length)] });
    const skinMat = new THREE.MeshLambertMaterial({ color: skinColors[Math.floor(Math.random() * skinColors.length)] });
    const pantsMat = new THREE.MeshLambertMaterial({ color: 0x263238 });

    // Torso
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.72, 0.32), shirtMat);
    torso.position.y = 1.18;
    torso.castShadow = true;
    group.add(torso);

    // Head
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.36, 0.34), skinMat);
    head.position.y = 1.72;
    head.castShadow = true;
    group.add(head);

    // Legs
    const legGeo = new THREE.BoxGeometry(0.22, 0.7, 0.22);
    legGeo.translate(0, -0.35, 0);

    this.leftLeg = new THREE.Mesh(legGeo, pantsMat);
    this.leftLeg.position.set(-0.16, 0.82, 0);
    group.add(this.leftLeg);

    this.rightLeg = new THREE.Mesh(legGeo, pantsMat);
    this.rightLeg.position.set(0.16, 0.82, 0);
    group.add(this.rightLeg);

    // Arms
    const armGeo = new THREE.BoxGeometry(0.18, 0.6, 0.18);
    armGeo.translate(0, -0.3, 0);

    this.leftArm = new THREE.Mesh(armGeo, shirtMat);
    this.leftArm.position.set(-0.38, 1.48, 0);
    group.add(this.leftArm);

    this.rightArm = new THREE.Mesh(armGeo, shirtMat);
    this.rightArm.position.set(0.38, 1.48, 0);
    group.add(this.rightArm);

    return group;
  }

  applyCharacterModel(group) {
    const names = NPC_MODEL_POOL.filter((n) => modelLibrary.has(n));
    if (!names.length) return false;

    const name = names[Math.floor(Math.random() * names.length)];
    const inst = modelLibrary.instance(name, { height: 1.8 });
    if (!inst) return false;

    while (group.children.length) {
      group.remove(group.children[0]);
    }
    group.add(inst);

    this.rig = modelLibrary.extractRig(inst);
    this.hasCharacterModel = true;
    return true;
  }

  update(dt, player) {
    if (this.isDead) {
      this.despawnTimer += dt;
      return;
    }

    if (this.state === 'panicking') {
      this.panicTimer -= dt;
      if (this.panicTimer <= 0) {
        this.state = 'wandering';
      }
      if (!this.hasCharacterModel && this.leftArm) {
        this.leftArm.rotation.x = -2.8;
        this.rightArm.rotation.x = -2.8;
      }
    }

    const currSpeed = this.state === 'panicking' ? this.panicSpeed : this.speed;
    const forward = new THREE.Vector3(Math.sin(this.rotation), 0, Math.cos(this.rotation));

    // Collision check against buildings (Never pass through buildings!)
    const nextX = this.position.x + forward.x * currSpeed * dt;
    const colX = this.city.checkCollision(new THREE.Vector3(nextX, 0, this.position.z), this.radius);

    const nextZ = this.position.z + forward.z * currSpeed * dt;
    const colZ = this.city.checkCollision(new THREE.Vector3(this.position.x, 0, nextZ), this.radius);

    if (colX || colZ) {
      // Pick new random heading on hitting walls
      this.rotation += Math.PI * (0.6 + Math.random() * 0.8);
    } else {
      this.position.x = nextX;
      this.position.z = nextZ;
    }

    // Walk animation
    this.walkCycle += dt * (this.state === 'panicking' ? 16 : 8);

    if (this.hasCharacterModel && this.rig) {
      const swing = Math.sin(this.walkCycle);
      this.rig.leftLeg.rotation.x = swing * 0.75;
      this.rig.rightLeg.rotation.x = -swing * 0.75;
      this.rig.leftLowerLeg.rotation.x = Math.max(0, -swing) * 0.9;
      this.rig.rightLowerLeg.rotation.x = Math.max(0, swing) * 0.9;

      if (this.state === 'panicking') {
        this.rig.leftArm.rotation.x = -2.8;
        this.rig.rightArm.rotation.x = -2.8;
      } else {
        this.rig.leftArm.rotation.x = -swing * 0.55;
        this.rig.rightArm.rotation.x = swing * 0.55;
      }
    } else {
      this.leftLeg.rotation.x = Math.sin(this.walkCycle) * 0.65;
      this.rightLeg.rotation.x = -Math.sin(this.walkCycle) * 0.65;

      if (this.state !== 'panicking') {
        this.leftArm.rotation.x = -Math.sin(this.walkCycle) * 0.5;
        this.rightArm.rotation.x = Math.sin(this.walkCycle) * 0.5;
      }
    }

    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.rotation;
  }

  triggerPanic(dangerOrigin) {
    if (this.isDead) return;
    this.state = 'panicking';
    this.panicTimer = 6.0;

    const away = this.position.clone().sub(dangerOrigin).normalize();
    this.rotation = Math.atan2(away.x, away.z);

    if (Math.random() > 0.6) {
      soundManager.playScream();
    }
  }

  takeDamage(amount, attacker, worldGame) {
    if (this.isDead) return;
    this.health -= amount;

    soundManager.playHit();
    this.triggerPanic(attacker?.position || this.position);

    if (this.health <= 0) {
      this.die(attacker, worldGame);
    } else {
      // Injuring a civilian awards 1 wanted star
      if (attacker && attacker.increaseWantedLevel) {
        attacker.increaseWantedLevel(1);
      }
    }
  }

  die(killer, worldGame) {
    if (this.isDead) return;
    this.isDead = true;
    this.health = 0;
    this.state = 'dead';

    soundManager.playScream();

    this.mesh.rotation.x = Math.PI / 2;
    this.mesh.position.y = 0.2;

    if (worldGame?.npcManager) {
      worldGame.npcManager.spawnCashPickup(this.position, 35 + Math.floor(Math.random() * 65));
      if (Math.random() > 0.5) {
        worldGame.npcManager.spawnAmmoPickup(this.position);
      }
    }

    if (killer && killer.increaseWantedLevel) {
      killer.increaseWantedLevel(1);
    }
  }
}

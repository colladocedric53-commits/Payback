import * as THREE from 'three';
import { soundManager } from '../audio/SoundManager.js';

export class NPCManager {
  constructor(scene, city) {
    this.scene = scene;
    this.city = city;
    this.npcs = [];
    this.pickups = [];

    // Max active NPCs for optimal 60 FPS on Oppo A5s PowerVR GE8320
    this.maxNPCs = 24;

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
    // Update NPCs
    for (let i = this.npcs.length - 1; i >= 0; i--) {
      const npc = this.npcs[i];
      npc.update(dt, player);

      if (npc.isDead && npc.despawnTimer > 8.0) {
        this.scene.remove(npc.mesh);
        this.npcs.splice(i, 1);

        // Respawn replacement NPC in distance
        if (this.city.sidewalkWaypoints.length > 0) {
          const wp = this.city.sidewalkWaypoints[Math.floor(Math.random() * this.city.sidewalkWaypoints.length)];
          if (wp.distanceTo(player.position) > 40) {
            this.spawnNPC(wp.clone());
          }
        }
      }
    }

    // Update Pickups
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.mesh.rotation.y += dt * 3.0;

      // Check player collection
      if (p.mesh.position.distanceTo(player.position) < 1.8) {
        if (p.type === 'cash') {
          player.addCash(p.amount);
        } else if (p.type === 'ammo') {
          const wep = player.getCurrentWeapon();
          if (wep && wep.ammo !== Infinity) {
            wep.ammo = Math.min(wep.maxAmmo, wep.ammo + 20);
            soundManager.playCash();
          }
        }
        this.scene.remove(p.mesh);
        this.pickups.splice(i, 1);
      }
    }
  }

  spawnCashPickup(position, amount = 50) {
    const pickupGroup = new THREE.Group();
    pickupGroup.position.copy(position).add(new THREE.Vector3(0, 0.4, 0));

    // Green banknote mesh
    const noteGeo = new THREE.BoxGeometry(0.8, 0.05, 0.4);
    const noteMat = new THREE.MeshBasicMaterial({ color: 0x22bb33 });
    const note = new THREE.Mesh(noteGeo, noteMat);
    pickupGroup.add(note);

    this.scene.add(pickupGroup);
    this.pickups.push({ mesh: pickupGroup, type: 'cash', amount: amount });
  }

  alertNearbyNPCs(origin, radius = 25) {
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
    this.speed = 2.2;
    this.panicSpeed = 6.2;

    this.health = 50;
    this.isDead = false;
    this.state = 'wandering'; // 'wandering', 'panicking', 'dead'
    this.panicTimer = 0;
    this.despawnTimer = 0;
    this.walkCycle = Math.random() * Math.PI;

    // Visual Mesh
    this.mesh = this.createNPCMesh();
    this.mesh.position.copy(this.position);
    this.scene.add(this.mesh);

    this.radius = 0.45;
  }

  createNPCMesh() {
    const group = new THREE.Group();

    // Random colors for diversity
    const shirtColors = [0x3498db, 0xe74c3c, 0x2ecc71, 0xf39c12, 0x9b59b6, 0x1abc9c, 0xecf0f1];
    const skinColors = [0xf3c5a5, 0xdfa37a, 0xba8058, 0x8a5538];

    const shirtMat = new THREE.MeshLambertMaterial({ color: shirtColors[Math.floor(Math.random() * shirtColors.length)] });
    const skinMat = new THREE.MeshLambertMaterial({ color: skinColors[Math.floor(Math.random() * skinColors.length)] });
    const pantsMat = new THREE.MeshLambertMaterial({ color: 0x2c3e50 });

    // Torso
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.7, 0.3), shirtMat);
    torso.position.y = 1.15;
    torso.castShadow = true;
    group.add(torso);

    // Head
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.35, 0.32), skinMat);
    head.position.y = 1.68;
    head.castShadow = true;
    group.add(head);

    // Limbs
    const legGeo = new THREE.BoxGeometry(0.2, 0.65, 0.2);
    legGeo.translate(0, -0.325, 0);

    this.leftLeg = new THREE.Mesh(legGeo, pantsMat);
    this.leftLeg.position.set(-0.15, 0.8, 0);
    group.add(this.leftLeg);

    this.rightLeg = new THREE.Mesh(legGeo, pantsMat);
    this.rightLeg.position.set(0.15, 0.8, 0);
    group.add(this.rightLeg);

    const armGeo = new THREE.BoxGeometry(0.16, 0.55, 0.16);
    armGeo.translate(0, -0.275, 0);

    this.leftArm = new THREE.Mesh(armGeo, shirtMat);
    this.leftArm.position.set(-0.35, 1.45, 0);
    group.add(this.leftArm);

    this.rightArm = new THREE.Mesh(armGeo, shirtMat);
    this.rightArm.position.set(0.35, 1.45, 0);
    group.add(this.rightArm);

    return group;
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

      // Hands up in panic
      this.leftArm.rotation.x = -2.8;
      this.rightArm.rotation.x = -2.8;
    }

    // Move forward in current direction
    const currSpeed = this.state === 'panicking' ? this.panicSpeed : this.speed;
    const forward = new THREE.Vector3(Math.sin(this.rotation), 0, Math.cos(this.rotation));

    const nextPos = this.position.clone().addScaledVector(forward, currSpeed * dt);
    const col = this.city.checkCollision(nextPos, this.radius);

    if (col) {
      // Pick new random heading
      this.rotation += Math.PI * (0.5 + Math.random() * 0.5);
    } else {
      this.position.copy(nextPos);
    }

    // Walking animation
    this.walkCycle += dt * (this.state === 'panicking' ? 16 : 8);
    this.leftLeg.rotation.x = Math.sin(this.walkCycle) * 0.6;
    this.rightLeg.rotation.x = -Math.sin(this.walkCycle) * 0.6;

    if (this.state !== 'panicking') {
      this.leftArm.rotation.x = -Math.sin(this.walkCycle) * 0.5;
      this.rightArm.rotation.x = Math.sin(this.walkCycle) * 0.5;
    }

    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.rotation;
  }

  triggerPanic(dangerOrigin) {
    if (this.isDead) return;
    this.state = 'panicking';
    this.panicTimer = 6.0;

    // Run away from danger
    const away = this.position.clone().sub(dangerOrigin).normalize();
    this.rotation = Math.atan2(away.x, away.z);

    // Scream sound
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
    }
  }

  die(killer, worldGame) {
    if (this.isDead) return;
    this.isDead = true;
    this.health = 0;
    this.state = 'dead';

    soundManager.playScream();

    // Knock down to ground
    this.mesh.rotation.x = Math.PI / 2;
    this.mesh.position.y = 0.2;

    // Drop cash or ammo
    if (worldGame?.npcManager) {
      worldGame.npcManager.spawnCashPickup(this.position, 25 + Math.floor(Math.random() * 50));
    }

    // Killing civilian grants wanted star
    if (killer && killer.increaseWantedLevel) {
      killer.increaseWantedLevel(1);
    }
  }
}

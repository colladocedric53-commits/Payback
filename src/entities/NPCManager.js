import * as THREE from 'three';
import { soundManager } from '../audio/SoundManager.js';
import { modelLibrary } from '../world/ModelLibrary.js';

const QUATERNIUS_NPCS = ['npc_man_casual', 'npc_man_punk', 'npc_woman_casual'];
const EXCLUDED_KENNEY_SKINS = new Set(['k_chr_character_b', 'k_chr_character_l']);
const OUTFIT_COLORS = [
  0x2563eb, 0xdc2626, 0x059669, 0xd97706, 0x7c3aed, 0x0891b2,
  0xe11d48, 0x334155, 0x4f46e5, 0x16a34a, 0xea580c, 0x9333ea,
  0xf59e0b, 0x0d9488, 0x475569, 0xbe123c
];
const PANTS_COLORS = [0x1e293b, 0x27272a, 0x1d4ed8, 0x3f3f46, 0x44403c, 0x334155];

export class NPCManager {
  constructor(scene, city) {
    this.scene = scene;
    this.city = city;
    this.npcs = [];
    this.pickups = [];

    this.maxNPCs = 46;
    this.spawnTimer = 0;

    // Combined pool: realistic Quaternius rigged humans (with 16+ outfit variations) + clean human Kenney characters
    this.kenneyPool = modelLibrary.list('k_chr_character_').filter((n) => !EXCLUDED_KENNEY_SKINS.has(n));
    this.quaterniusPool = QUATERNIUS_NPCS.filter((n) => modelLibrary.has(n));

    this.initNPCs(new THREE.Vector3(0, 0, 8));
    this.spawnWorldPickups();
  }

  initNPCs(center) {
    for (let i = 0; i < this.maxNPCs; i++) {
      this.trySpawnNear(center, 14, 165);
    }
  }

  // Place helpful tactical health, armor & ammo pickups around key city spots
  spawnWorldPickups() {
    const spots = [
      { pos: new THREE.Vector3(50, 0.3, 62), type: 'health' },   // Central Park Plaza
      { pos: new THREE.Vector3(150, 0.3, 62), type: 'armor' },   // Central Park East
      { pos: new THREE.Vector3(-40, 0.3, -40), type: 'ammo' },   // Downtown Plaza
      { pos: new THREE.Vector3(40, 0.3, -140), type: 'armor' },  // Midtown Neon Strip
      { pos: new THREE.Vector3(160, 0.3, -140), type: 'ammo' },  // Industrial Docks
      { pos: new THREE.Vector3(-230, 0.3, 210), type: 'health' } // International Airport
    ];
    spots.forEach((s) => {
      if (s.type === 'health') this.spawnHealthPickup(s.pos);
      else if (s.type === 'armor') this.spawnArmorPickup(s.pos);
      else this.spawnAmmoPickup(s.pos);
    });
  }

  trySpawnNear(center, minDist = 42, maxDist = 165) {
    const segs = this.city.sidewalkSegments;
    const wps = this.city.sidewalkWaypoints;
    if (!segs.length && !wps.length) return false;

    for (let tries = 0; tries < 12; tries++) {
      let spawnPos;
      let targetPos = null;
      if (segs.length) {
        const seg = segs[Math.floor(Math.random() * segs.length)];
        const t = Math.random();
        spawnPos = seg.a.clone().lerp(seg.b, t);
        targetPos = Math.random() > 0.5 ? seg.b.clone() : seg.a.clone();
      } else {
        spawnPos = wps[Math.floor(Math.random() * wps.length)].clone();
      }

      const d = spawnPos.distanceTo(center);
      if (d < minDist || d > maxDist) continue;
      if (this.city.checkCollision(spawnPos, 0.65)) continue;

      const npc = new NPC(this.scene, this.city, spawnPos, targetPos, this.kenneyPool, this.quaterniusPool);
      this.npcs.push(npc);
      return true;
    }
    return false;
  }

  update(dt, player, worldGame) {
    const vehicles = worldGame ? worldGame.getAllVehicles() : [];

    for (let i = this.npcs.length - 1; i >= 0; i--) {
      const npc = this.npcs[i];
      npc.update(dt, player, vehicles);

      const dist = npc.position.distanceTo(player.position);
      if ((npc.isDead && npc.despawnTimer > 7.5) || (!npc.isDead && dist > 195)) {
        this.scene.remove(npc.mesh);
        this.npcs.splice(i, 1);
      }
    }

    // Stream fresh diverse pedestrians around the player
    this.spawnTimer += dt;
    if (this.npcs.length < this.maxNPCs && this.spawnTimer > 0.25) {
      this.spawnTimer = 0;
      this.trySpawnNear(player.position, 48, 165);
    }

    // Pickups bob, rotate & collect
    const time = performance.now() * 0.003;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.mesh.rotation.y += dt * 3.0;
      p.mesh.position.y = p.baseY + Math.sin(time + i) * 0.12;

      if (p.mesh.position.distanceTo(player.position) < 2.2) {
        let collected = true;
        if (p.type === 'cash') {
          player.addCash(p.amount);
          worldGame?.controls?.showToast(`+$${p.amount} Cash`, '#2ecc71');
        } else if (p.type === 'ammo') {
          const wep = player.getCurrentWeapon();
          if (wep && wep.ammo !== Infinity) {
            wep.ammo = Math.min(wep.maxAmmo, wep.ammo + Math.max(20, Math.round(wep.maxAmmo * 0.25)));
          } else {
            // Refill a firearm if player currently holds melee
            const gun = player.weapons.find((w) => w.ammo !== Infinity && w.ammo < w.maxAmmo);
            if (gun) gun.ammo = Math.min(gun.maxAmmo, gun.ammo + 30);
          }
          soundManager.playCash();
          worldGame?.controls?.showToast('+Ammo Restocked', '#f59e0b');
        } else if (p.type === 'health') {
          if (player.health < player.maxHealth) {
            player.health = Math.min(player.maxHealth, player.health + 40);
            soundManager.playCash();
            worldGame?.controls?.showToast('+40 Health', '#22c55e');
          } else {
            collected = false;
          }
        } else if (p.type === 'armor') {
          if (player.armor < player.maxArmor) {
            player.armor = Math.min(player.maxArmor, player.armor + 45);
            soundManager.playCash();
            worldGame?.controls?.showToast('+45 Body Armor', '#38bdf8');
          } else {
            collected = false;
          }
        }

        if (collected) {
          this.scene.remove(p.mesh);
          this.pickups.splice(i, 1);
        }
      }
    }
  }

  spawnCashPickup(position, amount = 60) {
    const group = new THREE.Group();
    const baseY = 0.55;
    group.position.set(position.x, baseY, position.z);
    const note = new THREE.Mesh(
      new THREE.BoxGeometry(0.8, 0.08, 0.42),
      new THREE.MeshBasicMaterial({ color: 0x00e676 })
    );
    group.add(note);
    this.scene.add(group);
    this.pickups.push({ mesh: group, baseY, type: 'cash', amount });
  }

  spawnAmmoPickup(position) {
    const group = new THREE.Group();
    const baseY = 0.55;
    group.position.set(position.x, baseY, position.z);
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.52, 0.38, 0.52),
      new THREE.MeshLambertMaterial({ color: 0xffab00 })
    );
    group.add(box);
    this.scene.add(group);
    this.pickups.push({ mesh: group, baseY, type: 'ammo' });
  }

  spawnHealthPickup(position) {
    const group = new THREE.Group();
    const baseY = 0.65;
    group.position.set(position.x, baseY, position.z);
    const caseMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.48, 0.28),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    group.add(caseMesh);
    const crossMat = new THREE.MeshBasicMaterial({ color: 0x16a34a });
    group.add(new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.31), crossMat));
    group.add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.36, 0.31), crossMat));
    this.scene.add(group);
    this.pickups.push({ mesh: group, baseY, type: 'health' });
  }

  spawnArmorPickup(position) {
    const group = new THREE.Group();
    const baseY = 0.65;
    group.position.set(position.x, baseY, position.z);
    const vest = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.42, 0),
      new THREE.MeshBasicMaterial({ color: 0x0ea5e9 })
    );
    group.add(vest);
    this.scene.add(group);
    this.pickups.push({ mesh: group, baseY, type: 'armor' });
  }

  alertNearbyNPCs(origin, radius = 32) {
    for (let i = 0; i < this.npcs.length; i++) {
      const npc = this.npcs[i];
      if (!npc.isDead && npc.position.distanceTo(origin) < radius) {
        npc.triggerPanic(origin);
      }
    }
  }
}

class NPC {
  constructor(scene, city, position, initialTarget, kenneyPool, quaterniusPool) {
    this.scene = scene;
    this.city = city;

    this.position = position.clone();
    this.position.y = 0.22;
    this.rotation = Math.random() * Math.PI * 2;
    this.targetPos = initialTarget;

    // Citizen persona: regular walker (82%) or brisk jogger (18%)
    this.isJogger = Math.random() < 0.18;
    this.walkSpeed = this.isJogger ? 4.0 : (1.9 + Math.random() * 1.0);
    this.panicSpeed = 6.2 + Math.random() * 1.0;

    this.health = 50;
    this.isDead = false;
    this.state = 'walking'; // 'walking', 'idling', 'panicking', 'dead'
    this.idleTimer = 0;
    this.panicTimer = 0;
    this.despawnTimer = 0;
    this.walkCycle = Math.random() * Math.PI * 2;
    this.radius = 0.45;

    // Animation state (Kenney AnimationMixer OR Quaternius bone rig)
    this.mixer = null;
    this.actions = {};
    this.currentAction = null;
    this.rig = null;
    this.modelKind = 'procedural';

    this.mesh = this.createMesh(kenneyPool, quaterniusPool);
    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.rotation;
    this.scene.add(this.mesh);
  }

  createMesh(kenneyPool, quaterniusPool) {
    const group = new THREE.Group();

    // 75% Realistic Quaternius rigged humans with 16+ randomized outfit color palettes
    // 25% Stylized Kenney human characters with AnimationMixer clips
    const useQuaternius = quaterniusPool.length > 0 && (Math.random() < 0.75 || kenneyPool.length === 0);

    if (useQuaternius) {
      const name = quaterniusPool[Math.floor(Math.random() * quaterniusPool.length)];
      const inst = modelLibrary.instance(name, { height: 1.72 + Math.random() * 0.16 });
      if (inst) {
        // Tint clothing materials (never skin/eyes/hair) for rich citizen variety!
        const topCol = OUTFIT_COLORS[Math.floor(Math.random() * OUTFIT_COLORS.length)];
        const pantsCol = PANTS_COLORS[Math.floor(Math.random() * PANTS_COLORS.length)];
        inst.traverse((child) => {
          if (!child.isMesh || !child.material) return;
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          const cloned = mats.map((m) => {
            const mn = m.name || '';
            if (/^(Purple|Orange|Red|Red_Dark|White)$/i.test(mn)) {
              const c = m.clone();
              c.color.setHex(topCol);
              return c;
            }
            if (/^(LightBlue|Grey|Brown)$/i.test(mn)) {
              const c = m.clone();
              c.color.setHex(pantsCol);
              return c;
            }
            return m;
          });
          child.material = Array.isArray(child.material) ? cloned : cloned[0];
        });
        group.add(inst);
        this.rig = modelLibrary.extractRig(inst);
        this.modelKind = 'quaternius';
        return group;
      }
    }

    if (kenneyPool.length > 0) {
      const name = kenneyPool[Math.floor(Math.random() * kenneyPool.length)];
      const inst = modelLibrary.instance(name, { height: 1.72 + Math.random() * 0.14 });
      if (inst) {
        group.add(inst);
        const clips = modelLibrary.getAnimations(name);
        if (clips.length) {
          this.mixer = new THREE.AnimationMixer(inst);
          clips.forEach((clip) => {
            this.actions[clip.name] = this.mixer.clipAction(clip);
          });
          this.playClip('walk', false, this.isJogger ? 1.75 : 1.0);
        }
        this.modelKind = 'kenney';
        return group;
      }
    }

    // Procedural fallback
    const shirtMat = new THREE.MeshLambertMaterial({ color: OUTFIT_COLORS[Math.floor(Math.random() * OUTFIT_COLORS.length)] });
    const skinMat = new THREE.MeshLambertMaterial({ color: 0xe6b89c });
    const pantsMat = new THREE.MeshLambertMaterial({ color: 0x263238 });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.7, 0.3), shirtMat);
    torso.position.y = 1.15;
    group.add(torso);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.32), skinMat);
    head.position.y = 1.7;
    group.add(head);

    const legGeo = new THREE.BoxGeometry(0.2, 0.68, 0.2);
    legGeo.translate(0, -0.34, 0);
    this.leftLeg = new THREE.Mesh(legGeo, pantsMat);
    this.leftLeg.position.set(-0.15, 0.8, 0);
    group.add(this.leftLeg);
    this.rightLeg = new THREE.Mesh(legGeo, pantsMat);
    this.rightLeg.position.set(0.15, 0.8, 0);
    group.add(this.rightLeg);

    const armGeo = new THREE.BoxGeometry(0.16, 0.58, 0.16);
    armGeo.translate(0, -0.29, 0);
    this.leftArm = new THREE.Mesh(armGeo, shirtMat);
    this.leftArm.position.set(-0.35, 1.45, 0);
    group.add(this.leftArm);
    this.rightArm = new THREE.Mesh(armGeo, shirtMat);
    this.rightArm.position.set(0.35, 1.45, 0);
    group.add(this.rightArm);

    return group;
  }

  playClip(name, loopOnce = false, speed = 1.0) {
    if (!this.mixer) return;
    // Use sped-up 'walk' instead of 'sprint' so Kenney characters stay upright instead of leaning 45 deg
    const resolved = name === 'sprint' ? 'walk' : name;
    const rate = name === 'sprint' ? 1.9 : speed;
    const next = this.actions[resolved] || this.actions.idle || this.actions.walk;
    if (!next) return;
    next.timeScale = rate;
    if (next === this.currentAction) return;
    if (loopOnce) {
      next.setLoop(THREE.LoopOnce, 1);
      next.clampWhenFinished = true;
    } else {
      next.setLoop(THREE.LoopRepeat, Infinity);
    }
    next.reset().play();
    if (this.currentAction) {
      next.crossFadeFrom(this.currentAction, 0.18, false);
    }
    this.currentAction = next;
  }

  pickNextSidewalkTarget() {
    const wps = this.city.sidewalkWaypoints;
    if (!wps.length) return;
    // Prefer a nearby sidewalk corner (18m..90m away) for natural block walking
    let best = null;
    for (let i = 0; i < 10; i++) {
      const wp = wps[Math.floor(Math.random() * wps.length)];
      const d = wp.distanceTo(this.position);
      if (d > 14 && d < 95) {
        best = wp;
        break;
      }
    }
    this.targetPos = (best || wps[Math.floor(Math.random() * wps.length)]).clone();
  }

  update(dt, player, vehicles) {
    if (this.mixer) this.mixer.update(dt);

    if (this.isDead) {
      this.despawnTimer += dt;
      return;
    }

    // Dodge oncoming fast vehicles!
    if (this.state !== 'panicking' && vehicles && vehicles.length) {
      for (let i = 0; i < vehicles.length; i++) {
        const v = vehicles[i];
        if (v.isDestroyed || Math.abs(v.speed) < 6.0) continue;
        const dist = this.position.distanceTo(v.position);
        if (dist < 10.0) {
          this.triggerPanic(v.position);
          break;
        }
      }
    }

    // State machine
    let moveSpeed = 0;
    if (this.state === 'panicking') {
      this.panicTimer -= dt;
      if (this.panicTimer <= 0) {
        this.state = 'walking';
        this.pickNextSidewalkTarget();
      }
      moveSpeed = this.panicSpeed;
      if (this.modelKind === 'kenney') this.playClip('sprint');
    } else if (this.state === 'idling') {
      this.idleTimer -= dt;
      if (this.idleTimer <= 0) {
        this.state = 'walking';
        this.pickNextSidewalkTarget();
      }
      if (this.modelKind === 'kenney') this.playClip('idle');
    } else {
      // Walking along sidewalk toward targetPos
      if (!this.targetPos || this.position.distanceTo(this.targetPos) < 2.2) {
        if (!this.isJogger && Math.random() < 0.22) {
          this.state = 'idling';
          this.idleTimer = 2.0 + Math.random() * 2.5;
          if (this.modelKind === 'kenney') {
            this.playClip(Math.random() < 0.35 ? 'emote-yes' : 'idle');
          }
        } else {
          this.pickNextSidewalkTarget();
        }
      } else {
        const toT = this.targetPos.clone().sub(this.position);
        const desiredRot = Math.atan2(toT.x, toT.z);
        let diff = desiredRot - this.rotation;
        while (diff < -Math.PI) diff += Math.PI * 2;
        while (diff > Math.PI) diff -= Math.PI * 2;
        this.rotation += diff * Math.min(1, dt * 6);
      }
      moveSpeed = this.walkSpeed;
      if (this.modelKind === 'kenney') this.playClip(this.isJogger ? 'sprint' : 'walk');
    }

    // Apply Movement with Building Collision Avoidance
    if (moveSpeed > 0.05) {
      const fx = Math.sin(this.rotation);
      const fz = Math.cos(this.rotation);
      const nextX = this.position.x + fx * moveSpeed * dt;
      const nextZ = this.position.z + fz * moveSpeed * dt;
      const colX = this.city.checkCollision(new THREE.Vector3(nextX, 0.2, this.position.z), this.radius);
      const colZ = this.city.checkCollision(new THREE.Vector3(this.position.x, 0.2, nextZ), this.radius);

      if (colX && colZ) {
        this.rotation += Math.PI * (0.65 + Math.random() * 0.6);
        this.targetPos = null;
      } else {
        if (!colX) this.position.x = nextX;
        if (!colZ) this.position.z = nextZ;
      }
    }

    // Procedural bone animation for Quaternius & fallback characters
    if (this.modelKind !== 'kenney') {
      const animRate = this.state === 'panicking' ? 15 : (this.isJogger ? 12 : 8);
      if (moveSpeed > 0.05) this.walkCycle += dt * animRate;
      const swing = moveSpeed > 0.05 ? Math.sin(this.walkCycle) : 0;

      if (this.rig) {
        modelLibrary.poseRig(this.rig, {
          legSwing: swing,
          panic: this.state === 'panicking'
        });
      } else if (this.leftLeg) {
        this.leftLeg.rotation.x = swing * 0.65;
        this.rightLeg.rotation.x = -swing * 0.65;
        if (this.state === 'panicking') {
          this.leftArm.rotation.x = -2.7;
          this.rightArm.rotation.x = -2.7;
        } else {
          this.leftArm.rotation.x = -swing * 0.5;
          this.rightArm.rotation.x = swing * 0.5;
        }
      }
    }

    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.rotation;
  }

  triggerPanic(dangerOrigin) {
    if (this.isDead) return;
    this.state = 'panicking';
    this.panicTimer = 5.5 + Math.random() * 2.0;

    const away = this.position.clone().sub(dangerOrigin);
    away.y = 0;
    if (away.lengthSq() < 0.01) away.set(Math.random() - 0.5, 0, Math.random() - 0.5);
    away.normalize();
    this.rotation = Math.atan2(away.x, away.z);

    if (Math.random() > 0.65) soundManager.playScream();
  }

  takeDamage(amount, attacker, worldGame) {
    if (this.isDead) return;
    this.health -= amount;
    soundManager.playHit();
    this.triggerPanic(attacker?.position || this.position);

    if (this.health <= 0) {
      this.die(attacker, worldGame);
    } else if (attacker && attacker.increaseWantedLevel) {
      attacker.increaseWantedLevel(1);
    }
  }

  die(killer, worldGame) {
    if (this.isDead) return;
    this.isDead = true;
    this.health = 0;
    this.state = 'dead';
    soundManager.playScream();

    if (this.modelKind === 'kenney' && this.actions.die) {
      this.playClip('die', true);
    } else {
      this.mesh.rotation.x = Math.PI / 2;
      this.mesh.position.y = 0.25;
    }

    if (worldGame?.npcManager) {
      worldGame.npcManager.spawnCashPickup(this.position, 40 + Math.floor(Math.random() * 75));
      const r = Math.random();
      if (r < 0.3) worldGame.npcManager.spawnAmmoPickup(this.position.clone().add(new THREE.Vector3(0.8, 0, 0)));
      else if (r < 0.42) worldGame.npcManager.spawnHealthPickup(this.position.clone().add(new THREE.Vector3(0.8, 0, 0)));
    }

    if (killer && killer.increaseWantedLevel) {
      killer.increaseWantedLevel(1);
    }
  }
}

import * as THREE from 'three';
import { soundManager } from '../audio/SoundManager.js';
import { modelLibrary } from '../world/ModelLibrary.js';

export class Player {
  constructor(scene, city) {
    this.scene = scene;
    this.city = city;

    // Stats
    this.maxHealth = 100;
    this.health = 100;
    this.maxArmor = 100;
    this.armor = 100;
    this.cash = 500;
    this.wantedLevel = 0;
    this.wantedDecayTimer = 0;

    // Locomotion & Physics
    this.position = new THREE.Vector3(0, 0, 8);
    this.velocity = new THREE.Vector3();
    this.rotation = 0;
    this.walkSpeed = 5.4;
    this.runSpeed = 9.6;
    this.isSprinting = false;
    this.radius = 0.52;

    // State
    this.state = 'on_foot'; // 'on_foot', 'in_car', 'in_plane', 'dead'
    this.currentVehicle = null;
    this.isDead = false;

    // 10-Weapon Arsenal
    this.weapons = [
      { id: 'fists', name: 'Fists', ammo: Infinity, maxAmmo: Infinity, damage: 28, fireRate: 0.35, range: 2.8, spread: 0, isMelee: true },
      { id: 'bat', name: 'Baseball Bat', ammo: Infinity, maxAmmo: Infinity, damage: 60, fireRate: 0.52, range: 3.5, spread: 0, isMelee: true },
      { id: 'pistol', name: '9mm Pistol', ammo: 96, maxAmmo: 150, damage: 38, fireRate: 0.26, range: 55, spread: 0.025 },
      { id: 'dual_smg', name: 'Dual SMG', ammo: 180, maxAmmo: 300, damage: 20, fireRate: 0.08, range: 48, spread: 0.08, dual: true },
      { id: 'shotgun', name: 'Combat Shotgun', ammo: 36, maxAmmo: 60, damage: 17, fireRate: 0.72, range: 30, spread: 0.16, pellets: 8 },
      { id: 'rifle', name: 'M4A1 Carbine', ammo: 210, maxAmmo: 360, damage: 30, fireRate: 0.11, range: 70, spread: 0.035 },
      { id: 'sniper', name: 'Heavy Sniper', ammo: 20, maxAmmo: 40, damage: 175, fireRate: 1.3, range: 130, spread: 0.008 },
      { id: 'minigun', name: 'Rotary Minigun', ammo: 400, maxAmmo: 600, damage: 24, fireRate: 0.06, range: 80, spread: 0.075 },
      { id: 'rpg', name: 'RPG-7 Launcher', ammo: 8, maxAmmo: 15, damage: 340, fireRate: 1.45, range: 90, spread: 0.02, isRocket: true },
      { id: 'grenade', name: 'Frag Grenade', ammo: 10, maxAmmo: 20, damage: 300, fireRate: 1.05, range: 35, spread: 0.04, isGrenade: true }
    ];
    this.weaponIndex = 2; // 9mm Pistol
    this.lastShotTime = 0;

    // Animation State
    this.walkCycle = 0;
    this.recoil = 0;
    this.shootAnimTimer = 0;
    this.mixer = null;
    this.actions = {};
    this.currentAction = null;
    this.rig = null;
    this.modelKind = 'procedural';
    this.weaponMount = null;
    this.weaponMesh = null;

    this.mesh = this.createCharacterMesh();
    this.mesh.position.copy(this.position);
    this.scene.add(this.mesh);
    this.refreshWeaponVisual();

    // Dynamic muzzle flash light
    this.muzzleLight = new THREE.PointLight(0xffaa22, 0, 15);
    this.scene.add(this.muzzleLight);
  }

  createCharacterMesh() {
    const group = new THREE.Group();

    // Use realistic rigged action-hero model (leather jacket punk hero)
    const heroModel = modelLibrary.has('npc_man_punk')
      ? 'npc_man_punk'
      : (modelLibrary.has('npc_man_casual') ? 'npc_man_casual' : null);

    if (heroModel) {
      const inst = modelLibrary.instance(heroModel, { height: 1.86 });
      if (inst) {
        group.add(inst);
        this.rig = modelLibrary.extractRig(inst);
        const handNode = modelLibrary.findNode(inst, /^Hand[._]?R$/i) || modelLibrary.findNode(inst, /^LowerArm[._]?R$/i);
        this.weaponMount = new THREE.Group();
        if (handNode) {
          handNode.add(this.weaponMount);
          this.weaponMount.position.set(0, 0.08, 0.04);
          // Counteract bone scale so weapon renders at real-world size
          inst.updateMatrixWorld(true);
          const worldScale = new THREE.Vector3();
          handNode.getWorldScale(worldScale);
          const inv = 1 / Math.max(0.01, worldScale.y);
          this.weaponMount.scale.setScalar(inv);
          this.weaponMount.rotation.x = Math.PI / 2;
        } else {
          group.add(this.weaponMount);
          this.weaponMount.position.set(-0.32, 1.25, 0.35);
        }
        this.modelKind = 'quaternius';
        return group;
      }
    }

    // Procedural fallback hero
    const skinMat = new THREE.MeshLambertMaterial({ color: 0xdeb887 });
    const jacketMat = new THREE.MeshLambertMaterial({ color: 0x1f2937 });
    const shirtMat = new THREE.MeshLambertMaterial({ color: 0xd92027 });
    const pantsMat = new THREE.MeshLambertMaterial({ color: 0x2b3e50 });
    const hairMat = new THREE.MeshLambertMaterial({ color: 0x2c1d11 });

    this.torso = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.78, 0.36), jacketMat);
    this.torso.position.y = 1.25;
    this.torso.castShadow = true;
    group.add(this.torso);

    const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.37), shirtMat);
    shirt.position.set(0, 1.35, 0.01);
    group.add(shirt);

    this.head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 0.38), skinMat);
    this.head.position.y = 1.88;
    this.head.castShadow = true;
    group.add(this.head);

    const hair = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.42), hairMat);
    hair.position.set(0, 2.08, -0.02);
    group.add(hair);

    const legGeo = new THREE.BoxGeometry(0.24, 0.78, 0.24);
    legGeo.translate(0, -0.39, 0);
    this.leftLeg = new THREE.Mesh(legGeo, pantsMat);
    this.leftLeg.position.set(-0.18, 0.86, 0);
    group.add(this.leftLeg);
    this.rightLeg = new THREE.Mesh(legGeo, pantsMat);
    this.rightLeg.position.set(0.18, 0.86, 0);
    group.add(this.rightLeg);

    const armGeo = new THREE.BoxGeometry(0.2, 0.68, 0.2);
    armGeo.translate(0, -0.34, 0);
    this.leftArm = new THREE.Mesh(armGeo, jacketMat);
    this.leftArm.position.set(-0.44, 1.58, 0);
    group.add(this.leftArm);
    this.rightArm = new THREE.Mesh(armGeo, jacketMat);
    this.rightArm.position.set(0.44, 1.58, 0);
    group.add(this.rightArm);

    this.weaponMount = new THREE.Group();
    this.weaponMount.position.set(0, -0.66, 0.24);
    this.rightArm.add(this.weaponMount);

    return group;
  }

  refreshWeaponVisual() {
    if (!this.weaponMount) return;
    while (this.weaponMount.children.length) {
      this.weaponMount.remove(this.weaponMount.children[0]);
    }

    const wep = this.getCurrentWeapon();
    if (!wep || wep.id === 'fists') return;

    const g = new THREE.Group();
    const dark = new THREE.MeshLambertMaterial({ color: 0x1e2229 });
    const steel = new THREE.MeshLambertMaterial({ color: 0x64748b });
    const wood = new THREE.MeshLambertMaterial({ color: 0x8b5a2b });
    const olive = new THREE.MeshLambertMaterial({ color: 0x3f6212 });

    if (wep.id === 'bat') {
      const bat = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.03, 0.85, 8), wood);
      bat.rotation.x = Math.PI / 3;
      bat.position.set(0, 0.15, 0.25);
      g.add(bat);
    } else if (wep.id === 'grenade') {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), olive);
      ball.position.set(0, 0, 0.08);
      g.add(ball);
    } else if (wep.id === 'rpg') {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1.2, 8), olive);
      tube.rotation.x = Math.PI / 2;
      tube.position.set(0, 0.05, 0.25);
      g.add(tube);
      const warhead = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 8), dark);
      warhead.rotation.x = Math.PI / 2;
      warhead.position.set(0, 0.05, 0.92);
      g.add(warhead);
    } else if (wep.id === 'minigun') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.45), dark);
      body.position.set(0, 0, 0.15);
      g.add(body);
      const barrels = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.72, 8), steel);
      barrels.rotation.x = Math.PI / 2;
      barrels.position.set(0, 0, 0.65);
      g.add(barrels);
    } else if (wep.id === 'sniper' || wep.id === 'rifle' || wep.id === 'shotgun') {
      const len = wep.id === 'sniper' ? 1.05 : (wep.id === 'rifle' ? 0.78 : 0.72);
      const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.11, len), dark);
      barrel.position.set(0, 0.02, len * 0.4);
      g.add(barrel);
      const stock = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.14, 0.28), wep.id === 'shotgun' ? wood : dark);
      stock.position.set(0, -0.02, -0.1);
      g.add(stock);
      if (wep.id === 'sniper') {
        const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 6), steel);
        scope.rotation.x = Math.PI / 2;
        scope.position.set(0, 0.12, 0.25);
        g.add(scope);
      }
    } else {
      // Pistol / Dual SMG
      const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.11, wep.id === 'dual_smg' ? 0.44 : 0.32), dark);
      barrel.position.set(0, 0.02, 0.14);
      g.add(barrel);
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.08), dark);
      grip.position.set(0, -0.08, 0.02);
      g.add(grip);
    }

    this.weaponMount.add(g);
    this.weaponMesh = g;
  }

  playClip(name, loopOnce = false) {
    if (!this.mixer) return;
    const next = this.actions[name] || this.actions.idle;
    if (!next || next === this.currentAction) return;
    if (loopOnce) {
      next.setLoop(THREE.LoopOnce, 1);
      next.clampWhenFinished = true;
    } else {
      next.setLoop(THREE.LoopRepeat, Infinity);
    }
    next.reset().play();
    if (this.currentAction) {
      next.crossFadeFrom(this.currentAction, 0.14, false);
    }
    this.currentAction = next;
  }

  update(dt, input, cameraYaw, worldGame) {
    if (this.mixer) this.mixer.update(dt);
    if (this.isDead) return;

    // Wanted star cooldown only ticks when player evades close police pursuit
    if (this.wantedLevel > 0) {
      const underHeat = worldGame?.policeSystem?.hasActivePursuitNear(this.position, 55);
      if (!underHeat) {
        this.wantedDecayTimer += dt;
        if (this.wantedDecayTimer > 16.0) {
          this.wantedLevel = Math.max(0, this.wantedLevel - 1);
          this.wantedDecayTimer = 0;
          if (this.wantedLevel === 0) {
            worldGame?.controls?.showToast('Wanted Level Cleared!', '#38bdf8');
          }
        }
      } else {
        this.wantedDecayTimer = Math.max(0, this.wantedDecayTimer - dt * 0.5);
      }
    }

    if (this.state === 'in_car' || this.state === 'in_plane') {
      if (this.currentVehicle) {
        this.position.copy(this.currentVehicle.position);
        this.rotation = this.currentVehicle.rotation.y !== undefined
          ? this.currentVehicle.rotation.y
          : this.currentVehicle.rotation;
        this.mesh.visible = false;
      }
      this.muzzleLight.intensity = 0;
      return;
    }

    this.mesh.visible = true;
    if (this.shootAnimTimer > 0) this.shootAnimTimer -= dt;

    // On-Foot Movement
    const moveX = input.moveX || 0;
    const moveZ = input.moveZ || 0;
    const moveMag = Math.hypot(moveX, moveZ);
    const isMoving = moveMag > 0.05;

    this.isSprinting = !!input.sprint;
    const targetSpeed = this.isSprinting ? this.runSpeed : this.walkSpeed;

    if (isMoving) {
      const forward = new THREE.Vector3(-Math.sin(cameraYaw), 0, -Math.cos(cameraYaw));
      const right = new THREE.Vector3(Math.cos(cameraYaw), 0, -Math.sin(cameraYaw));
      const dir = new THREE.Vector3()
        .addScaledVector(right, moveX)
        .addScaledVector(forward, -moveZ)
        .normalize();

      const scale = Math.min(1, moveMag);
      this.velocity.x = dir.x * targetSpeed * scale;
      this.velocity.z = dir.z * targetSpeed * scale;

      if (!input.isAiming && this.shootAnimTimer <= 0) {
        const targetRot = Math.atan2(dir.x, dir.z);
        let diff = targetRot - this.rotation;
        while (diff < -Math.PI) diff += Math.PI * 2;
        while (diff > Math.PI) diff -= Math.PI * 2;
        this.rotation += diff * Math.min(1, dt * 14);
      }

      soundManager.playFootstep(this.isSprinting);
    } else {
      this.velocity.x = 0;
      this.velocity.z = 0;
    }

    // Face camera forward while actively firing so shots go where the player looks!
    if (input.shoot && this.state === 'on_foot') {
      const aimYaw = cameraYaw + Math.PI;
      let diff = aimYaw - this.rotation;
      while (diff < -Math.PI) diff += Math.PI * 2;
      while (diff > Math.PI) diff -= Math.PI * 2;
      this.rotation += diff * Math.min(1, dt * 20);
    }

    // Animations
    const wep = this.getCurrentWeapon();
    if (this.modelKind === 'quaternius' && this.rig) {
      if (isMoving) {
        this.walkCycle += dt * (this.isSprinting ? 14 : 9.5);
      }
      const swing = isMoving ? Math.sin(this.walkCycle) : 0;
      const aimRight = wep.id !== 'fists' || this.shootAnimTimer > 0;
      modelLibrary.poseRig(this.rig, { legSwing: swing, aimRight, recoil: this.recoil });
    } else if (this.modelKind === 'kenney') {
      if (this.shootAnimTimer > 0) {
        this.playClip(wep.isMelee ? 'attack-melee-right' : 'holding-right-shoot');
      } else if (isMoving) {
        this.playClip(this.isSprinting ? 'sprint' : 'walk');
      } else {
        this.playClip(wep.id === 'fists' ? 'idle' : 'holding-right');
      }
    } else if (this.leftLeg) {
      if (isMoving) {
        this.walkCycle += dt * (this.isSprinting ? 18 : 12);
        const s = Math.sin(this.walkCycle);
        this.leftLeg.rotation.x = s * 0.72;
        this.rightLeg.rotation.x = -s * 0.72;
        this.leftArm.rotation.x = -s * 0.6;
        if (wep.id === 'fists' && this.shootAnimTimer <= 0) {
          this.rightArm.rotation.x = s * 0.6;
        }
      } else {
        this.leftLeg.rotation.x *= 0.8;
        this.rightLeg.rotation.x *= 0.8;
        this.leftArm.rotation.x *= 0.8;
      }
      if (wep.id !== 'fists' || this.shootAnimTimer > 0) {
        this.rightArm.rotation.x = -Math.PI / 2 + this.recoil * 0.35;
      }
    }

    // Smooth Building & Boundary Collision
    const nextX = this.position.x + this.velocity.x * dt;
    if (!this.city.checkCollision(new THREE.Vector3(nextX, 0.2, this.position.z), this.radius)) {
      this.position.x = nextX;
    }
    const nextZ = this.position.z + this.velocity.z * dt;
    if (!this.city.checkCollision(new THREE.Vector3(this.position.x, 0.2, nextZ), this.radius)) {
      this.position.z = nextZ;
    }

    // Step slightly onto raised sidewalks
    const onRoadX = this.city.roadCoords.some((r) => Math.abs(this.position.x - r) < 10);
    const onRoadZ = this.city.roadCoords.some((r) => Math.abs(this.position.z - r) < 10);
    const inAirport = this.city.isInAirport(this.position.x, this.position.z);
    const targetY = (onRoadX || onRoadZ || inAirport) ? 0.04 : 0.22;
    this.position.y += (targetY - this.position.y) * Math.min(1, dt * 18);

    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.rotation;

    this.recoil = Math.max(0, this.recoil - dt * 6);
    this.muzzleLight.intensity = Math.max(0, this.muzzleLight.intensity - dt * 35);
  }

  switchWeapon(index) {
    if (index !== undefined) {
      this.weaponIndex = (index + this.weapons.length) % this.weapons.length;
    } else {
      this.weaponIndex = (this.weaponIndex + 1) % this.weapons.length;
    }
    this.refreshWeaponVisual();
    soundManager.playGunshot('punch');
    return this.weapons[this.weaponIndex];
  }

  getCurrentWeapon() {
    return this.weapons[this.weaponIndex];
  }

  shoot(worldGame) {
    // Only shoot handheld weapons while on foot (planes use planeFire!)
    if (this.state !== 'on_foot' || this.isDead) return null;

    const now = performance.now() / 1000;
    const weapon = this.getCurrentWeapon();
    if (now - this.lastShotTime < weapon.fireRate) return null;

    if (weapon.ammo <= 0 && weapon.ammo !== Infinity) {
      soundManager.playHit();
      return null;
    }

    this.lastShotTime = now;
    if (weapon.ammo !== Infinity) weapon.ammo--;
    this.recoil = 1.0;
    this.shootAnimTimer = Math.max(0.24, Math.min(0.45, weapon.fireRate));

    // Align facing direction immediately toward camera forward when firing
    if (worldGame) {
      this.rotation = worldGame.cameraYaw + Math.PI;
      this.mesh.rotation.y = this.rotation;
    }

    soundManager.playGunshot(weapon.id);

    const forward = new THREE.Vector3(Math.sin(this.rotation), 0, Math.cos(this.rotation));
    const origin = this.position.clone().add(new THREE.Vector3(0, 1.38, 0)).addScaledVector(forward, 0.85);

    if (!weapon.isMelee) {
      this.muzzleLight.position.copy(origin);
      this.muzzleLight.intensity = 3.2;
    }

    if (weapon.isRocket) {
      worldGame.spawnRocket(origin, forward, this);
    } else if (weapon.isGrenade) {
      worldGame.spawnGrenade(origin, forward, this);
    } else if (weapon.isMelee) {
      worldGame.handleMeleeHit(origin, forward, weapon.damage, weapon.range, this);
    } else {
      const pellets = weapon.pellets || 1;
      for (let p = 0; p < pellets; p++) {
        const spreadAngle = (Math.random() - 0.5) * weapon.spread;
        const shotDir = forward.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), spreadAngle);
        worldGame.handleBulletShot(origin, shotDir, weapon.damage, weapon.range, this);
      }
    }

    if (!weapon.isMelee) {
      worldGame.triggerGunfirePanic(this.position);
    }

    return weapon;
  }

  takeDamage(amount) {
    if (this.isDead) return;
    soundManager.playHit();

    if (this.armor > 0) {
      const armorDmg = Math.min(this.armor, amount * 0.72);
      this.armor -= armorDmg;
      amount -= armorDmg;
    }

    this.health = Math.max(0, this.health - amount);
    if (this.health <= 0) this.die();
  }

  die() {
    if (this.isDead) return;
    this.isDead = true;
    this.health = 0;
    soundManager.playExplosion(0.8);

    if (this.modelKind === 'kenney' && this.actions.die) {
      this.playClip('die', true);
    } else {
      this.mesh.rotation.x = Math.PI / 2;
      this.mesh.position.y = 0.3;
    }
  }

  respawn() {
    this.health = this.maxHealth;
    this.armor = this.maxArmor;
    this.isDead = false;
    this.wantedLevel = 0;
    this.wantedDecayTimer = 0;
    this.mesh.rotation.x = 0;
    this.position.set(0, 0, 8);
    this.mesh.position.copy(this.position);
    this.state = 'on_foot';
    this.currentVehicle = null;
    this.mesh.visible = true;
    if (this.modelKind === 'kenney') this.playClip('idle');
  }

  addCash(amount) {
    this.cash += amount;
    soundManager.playCash();
  }

  increaseWantedLevel(stars = 1) {
    const prev = this.wantedLevel;
    this.wantedLevel = Math.min(5, this.wantedLevel + stars);
    this.wantedDecayTimer = 0;
    if (this.wantedLevel > prev) {
      soundManager.playWanted();
    }
  }
}

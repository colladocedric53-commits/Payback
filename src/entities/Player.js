import * as THREE from 'three';
import { soundManager } from '../audio/SoundManager.js';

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
    this.wantedLevel = 0; // 0 to 5 stars
    this.wantedDecayTimer = 0;

    // Locomotion & Physics
    this.position = new THREE.Vector3(0, 0, 0); // Open center road
    this.velocity = new THREE.Vector3();
    this.rotation = 0; // Yaw in radians
    this.speed = 0;
    this.walkSpeed = 5.2;
    this.runSpeed = 9.2;
    this.isSprinting = false;
    this.radius = 0.55;

    // State
    this.state = 'on_foot'; // 'on_foot', 'in_car', 'in_plane', 'dead'
    this.currentVehicle = null;
    this.isDead = false;

    // Expanded 10-Weapon Arsenal
    this.weapons = [
      { id: 'fists', name: 'Fists', ammo: Infinity, maxAmmo: Infinity, damage: 25, fireRate: 0.35, range: 2.8, spread: 0, isMelee: true },
      { id: 'bat', name: 'Baseball Bat', ammo: Infinity, maxAmmo: Infinity, damage: 55, fireRate: 0.55, range: 3.4, spread: 0, isMelee: true },
      { id: 'pistol', name: '9mm Pistol', ammo: 96, maxAmmo: 150, damage: 36, fireRate: 0.28, range: 50, spread: 0.03 },
      { id: 'dual_smg', name: 'Dual SMG', ammo: 180, maxAmmo: 300, damage: 18, fireRate: 0.08, range: 45, spread: 0.09, dual: true },
      { id: 'shotgun', name: 'Combat Shotgun', ammo: 36, maxAmmo: 60, damage: 16, fireRate: 0.75, range: 28, spread: 0.16, pellets: 8 },
      { id: 'rifle', name: 'M4A1 Carbine', ammo: 210, maxAmmo: 360, damage: 28, fireRate: 0.11, range: 65, spread: 0.04 },
      { id: 'sniper', name: 'Heavy Sniper', ammo: 20, maxAmmo: 40, damage: 160, fireRate: 1.35, range: 120, spread: 0.01 },
      { id: 'minigun', name: 'Rotary Minigun', ammo: 400, maxAmmo: 600, damage: 22, fireRate: 0.065, range: 75, spread: 0.08 },
      { id: 'rpg', name: 'RPG-7 Launcher', ammo: 8, maxAmmo: 15, damage: 320, fireRate: 1.5, range: 85, spread: 0.02, isRocket: true },
      { id: 'grenade', name: 'Frag Grenade', ammo: 10, maxAmmo: 20, damage: 280, fireRate: 1.1, range: 35, spread: 0.04, isGrenade: true }
    ];
    this.weaponIndex = 2; // Default to 9mm pistol
    this.lastShotTime = 0;

    // Animations & Recoil
    this.walkCycle = 0;
    this.recoil = 0;
    this.footstepTimer = 0;

    // Visual Mesh
    this.mesh = this.createCharacterMesh();
    this.scene.add(this.mesh);

    // Muzzle flash dynamic light
    this.muzzleLight = new THREE.PointLight(0xffaa22, 0, 14);
    this.scene.add(this.muzzleLight);
  }

  createCharacterMesh() {
    const group = new THREE.Group();

    // Palette: Action hero outfit
    const skinMat = new THREE.MeshLambertMaterial({ color: 0xdeb887 });
    const jacketMat = new THREE.MeshLambertMaterial({ color: 0x1f2937 }); // Kevlar action jacket
    const shirtMat = new THREE.MeshLambertMaterial({ color: 0xd92027 });  // Crimson inner shirt
    const pantsMat = new THREE.MeshLambertMaterial({ color: 0x2b3e50 });  // Tactical blue cargo
    const bootsMat = new THREE.MeshLambertMaterial({ color: 0x111111 });
    const hairMat = new THREE.MeshLambertMaterial({ color: 0x2c1d11 });

    // Torso
    const torsoGeo = new THREE.BoxGeometry(0.68, 0.78, 0.36);
    this.torso = new THREE.Mesh(torsoGeo, jacketMat);
    this.torso.position.y = 1.25;
    this.torso.castShadow = true;
    group.add(this.torso);

    // Shirt trim
    const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.37), shirtMat);
    shirt.position.set(0, 1.35, 0.01);
    group.add(shirt);

    // Head
    this.head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 0.38), skinMat);
    this.head.position.y = 1.88;
    this.head.castShadow = true;
    group.add(this.head);

    // Hair
    const hair = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.42), hairMat);
    hair.position.set(0, 2.08, -0.02);
    group.add(hair);

    // Legs
    const legGeo = new THREE.BoxGeometry(0.24, 0.78, 0.24);
    legGeo.translate(0, -0.39, 0);

    this.leftLeg = new THREE.Mesh(legGeo, pantsMat);
    this.leftLeg.position.set(-0.18, 0.86, 0);
    this.leftLeg.castShadow = true;
    group.add(this.leftLeg);

    this.rightLeg = new THREE.Mesh(legGeo, pantsMat);
    this.rightLeg.position.set(0.18, 0.86, 0);
    this.rightLeg.castShadow = true;
    group.add(this.rightLeg);

    // Arms
    const armGeo = new THREE.BoxGeometry(0.2, 0.68, 0.2);
    armGeo.translate(0, -0.34, 0);

    this.leftArm = new THREE.Mesh(armGeo, jacketMat);
    this.leftArm.position.set(-0.44, 1.58, 0);
    this.leftArm.castShadow = true;
    group.add(this.leftArm);

    this.rightArm = new THREE.Mesh(armGeo, jacketMat);
    this.rightArm.position.set(0.44, 1.58, 0);
    this.rightArm.castShadow = true;
    group.add(this.rightArm);

    // Gun Model attached to right hand
    this.gunMesh = this.createGunMesh();
    this.rightArm.add(this.gunMesh);
    this.gunMesh.position.set(0, -0.68, 0.25);

    return group;
  }

  createGunMesh() {
    const gunGroup = new THREE.Group();
    const gunMat = new THREE.MeshLambertMaterial({ color: 0x181a1b });

    const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.42), gunMat);
    barrel.position.set(0, 0, 0.16);
    gunGroup.add(barrel);

    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.18, 0.1), gunMat);
    handle.position.set(0, -0.1, 0);
    handle.rotation.x = 0.22;
    gunGroup.add(handle);

    return gunGroup;
  }

  update(dt, input, cameraYaw) {
    if (this.isDead) return;

    // Decay wanted stars if evading police
    if (this.wantedLevel > 0) {
      this.wantedDecayTimer += dt;
      if (this.wantedDecayTimer > 25.0) {
        this.wantedLevel = Math.max(0, this.wantedLevel - 1);
        this.wantedDecayTimer = 0;
      }
    }

    if (this.state === 'in_car' || this.state === 'in_plane') {
      if (this.currentVehicle) {
        this.position.copy(this.currentVehicle.position);
        this.mesh.visible = false;
      }
      return;
    }

    this.mesh.visible = true;

    // On-Foot Locomotion
    const moveX = input.moveX || 0;
    const moveZ = input.moveZ || 0;
    const isMoving = Math.hypot(moveX, moveZ) > 0.05;

    this.isSprinting = input.sprint || false;
    const targetSpeed = this.isSprinting ? this.runSpeed : this.walkSpeed;

    if (isMoving) {
      const forward = new THREE.Vector3(-Math.sin(cameraYaw), 0, -Math.cos(cameraYaw));
      const right = new THREE.Vector3(Math.cos(cameraYaw), 0, -Math.sin(cameraYaw));

      const dir = new THREE.Vector3()
        .addScaledVector(right, moveX)
        .addScaledVector(forward, -moveZ)
        .normalize();

      this.velocity.x = dir.x * targetSpeed;
      this.velocity.z = dir.z * targetSpeed;

      if (!input.isAiming) {
        const targetRot = Math.atan2(dir.x, dir.z);
        let diff = targetRot - this.rotation;
        while (diff < -Math.PI) diff += Math.PI * 2;
        while (diff > Math.PI) diff -= Math.PI * 2;
        this.rotation += diff * Math.min(1, dt * 14);
      }

      // Animate walk/run cycle
      const cycleSpeed = this.isSprinting ? 18 : 12;
      this.walkCycle += dt * cycleSpeed;
      this.leftLeg.rotation.x = Math.sin(this.walkCycle) * 0.72;
      this.rightLeg.rotation.x = -Math.sin(this.walkCycle) * 0.72;
      this.leftArm.rotation.x = -Math.sin(this.walkCycle) * 0.6;
      this.rightArm.rotation.x = Math.sin(this.walkCycle) * 0.6;

      // Realistic Footstep Sound on foot plant
      soundManager.playFootstep(this.isSprinting);
    } else {
      this.velocity.x = 0;
      this.velocity.z = 0;

      this.leftLeg.rotation.x *= 0.8;
      this.rightLeg.rotation.x *= 0.8;
      this.leftArm.rotation.x *= 0.8;
      this.rightArm.rotation.x = -0.38;
    }

    if (input.aimAngle !== undefined && input.isAiming) {
      this.rotation = input.aimAngle;
    }

    // Aim / recoil pose
    this.rightArm.rotation.x = -Math.PI / 2 + (this.recoil * 0.35);

    // Collision detection against buildings and world obstacles
    const nextX = this.position.x + this.velocity.x * dt;
    const colX = this.city.checkCollision(new THREE.Vector3(nextX, 0, this.position.z), this.radius);
    if (!colX) {
      this.position.x = nextX;
    }

    const nextZ = this.position.z + this.velocity.z * dt;
    const colZ = this.city.checkCollision(new THREE.Vector3(this.position.x, 0, nextZ), this.radius);
    if (!colZ) {
      this.position.z = nextZ;
    }

    this.position.y = 0;

    // Update Mesh transform
    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.rotation;

    // Smooth recoil and muzzle flash decay
    this.recoil = Math.max(0, this.recoil - dt * 6);
    this.muzzleLight.intensity = Math.max(0, this.muzzleLight.intensity - dt * 35);
  }

  switchWeapon(index) {
    if (index !== undefined) {
      this.weaponIndex = (index + this.weapons.length) % this.weapons.length;
    } else {
      this.weaponIndex = (this.weaponIndex + 1) % this.weapons.length;
    }
    soundManager.playGunshot('punch');
    return this.weapons[this.weaponIndex];
  }

  getCurrentWeapon() {
    return this.weapons[this.weaponIndex];
  }

  shoot(worldGame) {
    if (this.state !== 'on_foot' && this.state !== 'in_plane') return null;
    const now = performance.now() / 1000;
    const weapon = this.getCurrentWeapon();

    if (now - this.lastShotTime < weapon.fireRate) return null;
    if (weapon.ammo <= 0 && weapon.ammo !== Infinity) {
      soundManager.playHit(); // empty magazine click
      return null;
    }

    this.lastShotTime = now;
    if (weapon.ammo !== Infinity) weapon.ammo--;
    this.recoil = 1.0;

    // Sound effect
    soundManager.playGunshot(weapon.id);

    // Muzzle origin
    const forward = new THREE.Vector3(Math.sin(this.rotation), 0, Math.cos(this.rotation));
    const origin = this.position.clone().add(new THREE.Vector3(0, 1.4, 0)).addScaledVector(forward, 0.85);

    // Flash light (for firearms only)
    if (!weapon.isMelee) {
      this.muzzleLight.position.copy(origin);
      this.muzzleLight.intensity = 2.8;
    }

    // Launch Projectiles / Raycasts
    if (weapon.isRocket) {
      worldGame.spawnRocket(origin, forward, this);
    } else if (weapon.isGrenade) {
      worldGame.spawnGrenade(origin, forward, this);
    } else if (weapon.isMelee) {
      // Melee Punch / Bat swing check
      worldGame.handleMeleeHit(origin, forward, weapon.damage, weapon.range, this);
    } else {
      // Instant Raycast Bullet
      const pellets = weapon.pellets || 1;
      for (let p = 0; p < pellets; p++) {
        const spreadAngle = (Math.random() - 0.5) * weapon.spread;
        const shotDir = forward.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), spreadAngle);
        worldGame.handleBulletShot(origin, shotDir, weapon.damage, weapon.range, this);
      }
    }

    // Gunfire scares nearby pedestrians (Fists DO NOT alert anyone)
    if (!weapon.isMelee) {
      worldGame.triggerGunfirePanic(this.position);
    }

    return weapon;
  }

  takeDamage(amount, attacker) {
    if (this.isDead) return;

    soundManager.playHit();

    if (this.armor > 0) {
      const armorDmg = Math.min(this.armor, amount * 0.7);
      this.armor -= armorDmg;
      amount -= armorDmg;
    }

    this.health = Math.max(0, this.health - amount);

    if (this.health <= 0) {
      this.die();
    }
  }

  die() {
    if (this.isDead) return;
    this.isDead = true;
    this.health = 0;
    soundManager.playExplosion(0.8);
    this.mesh.rotation.x = Math.PI / 2;
    this.mesh.position.y = 0.3;
  }

  respawn() {
    this.health = this.maxHealth;
    this.armor = this.maxArmor;
    this.isDead = false;
    this.wantedLevel = 0;
    this.mesh.rotation.x = 0;
    this.position.set(0, 0, 0);
    this.mesh.position.copy(this.position);
    this.state = 'on_foot';
    this.currentVehicle = null;
    this.mesh.visible = true;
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

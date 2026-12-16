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
    this.cash = 350;
    this.wantedLevel = 0; // 0 to 5 stars
    this.wantedDecayTimer = 0;

    // Movement & Physics
    this.position = new THREE.Vector3(0, 1.2, 0);
    this.velocity = new THREE.Vector3();
    this.rotation = 0; // Yaw in radians
    this.speed = 0;
    this.walkSpeed = 5.0;
    this.runSpeed = 8.5;
    this.isSprinting = false;
    this.radius = 0.5;

    // State
    this.state = 'on_foot'; // 'on_foot', 'in_car', 'in_plane', 'dead'
    this.currentVehicle = null;
    this.isDead = false;

    // Weapons
    this.weapons = [
      { id: 'fists', name: 'Fists', ammo: Infinity, maxAmmo: Infinity, damage: 25, fireRate: 0.4, range: 2.5, spread: 0 },
      { id: 'pistol', name: 'Pistol', ammo: 96, maxAmmo: 120, damage: 35, fireRate: 0.28, range: 45, spread: 0.04 },
      { id: 'shotgun', name: 'Shotgun', ammo: 32, maxAmmo: 48, damage: 18, fireRate: 0.75, range: 25, spread: 0.16, pellets: 6 },
      { id: 'rifle', name: 'Assault Rifle', ammo: 180, maxAmmo: 240, damage: 24, fireRate: 0.11, range: 55, spread: 0.05 },
      { id: 'rpg', name: 'RPG-7', ammo: 8, maxAmmo: 12, damage: 260, fireRate: 1.2, range: 70, spread: 0.02, isRocket: true }
    ];
    this.weaponIndex = 1; // Default to pistol
    this.lastShotTime = 0;

    // Animation variables
    this.walkCycle = 0;
    this.recoil = 0;

    // Mesh
    this.mesh = this.createCharacterMesh();
    this.scene.add(this.mesh);

    // Muzzle flash light
    this.muzzleLight = new THREE.PointLight(0xffaa22, 0, 12);
    this.scene.add(this.muzzleLight);
  }

  createCharacterMesh() {
    const group = new THREE.Group();

    // Palette
    const skinMat = new THREE.MeshLambertMaterial({ color: 0xe0a880 });
    const jacketMat = new THREE.MeshLambertMaterial({ color: 0x1f2421 }); // Dark action jacket
    const shirtMat = new THREE.MeshLambertMaterial({ color: 0xcc292b });  // Red crewneck
    const pantsMat = new THREE.MeshLambertMaterial({ color: 0x274060 });  // Dark blue jeans
    const bootsMat = new THREE.MeshLambertMaterial({ color: 0x111111 });
    const hairMat = new THREE.MeshLambertMaterial({ color: 0x221100 });

    // Torso
    const torsoGeo = new THREE.BoxGeometry(0.65, 0.75, 0.35);
    this.torso = new THREE.Mesh(torsoGeo, jacketMat);
    this.torso.position.y = 1.25;
    this.torso.castShadow = true;
    group.add(this.torso);

    // Inner Shirt trim
    const shirtGeo = new THREE.BoxGeometry(0.3, 0.4, 0.36);
    const shirt = new THREE.Mesh(shirtGeo, shirtMat);
    shirt.position.set(0, 1.35, 0.01);
    group.add(shirt);

    // Head
    const headGeo = new THREE.BoxGeometry(0.38, 0.42, 0.38);
    this.head = new THREE.Mesh(headGeo, skinMat);
    this.head.position.y = 1.85;
    this.head.castShadow = true;
    group.add(this.head);

    // Hair
    const hairGeo = new THREE.BoxGeometry(0.42, 0.18, 0.42);
    const hair = new THREE.Mesh(hairGeo, hairMat);
    hair.position.set(0, 2.05, -0.02);
    group.add(hair);

    // Limbs
    const legGeo = new THREE.BoxGeometry(0.24, 0.75, 0.24);
    legGeo.translate(0, -0.375, 0); // Pivot at hip

    this.leftLeg = new THREE.Mesh(legGeo, pantsMat);
    this.leftLeg.position.set(-0.18, 0.85, 0);
    this.leftLeg.castShadow = true;
    group.add(this.leftLeg);

    this.rightLeg = new THREE.Mesh(legGeo, pantsMat);
    this.rightLeg.position.set(0.18, 0.85, 0);
    this.rightLeg.castShadow = true;
    group.add(this.rightLeg);

    const armGeo = new THREE.BoxGeometry(0.2, 0.65, 0.2);
    armGeo.translate(0, -0.325, 0); // Pivot at shoulder

    this.leftArm = new THREE.Mesh(armGeo, jacketMat);
    this.leftArm.position.set(-0.42, 1.55, 0);
    this.leftArm.castShadow = true;
    group.add(this.leftArm);

    this.rightArm = new THREE.Mesh(armGeo, jacketMat);
    this.rightArm.position.set(0.42, 1.55, 0);
    this.rightArm.castShadow = true;
    group.add(this.rightArm);

    // Weapon Gun Mesh attached to right hand
    this.gunMesh = this.createGunMesh();
    this.rightArm.add(this.gunMesh);
    this.gunMesh.position.set(0, -0.65, 0.25);

    return group;
  }

  createGunMesh() {
    const gunGroup = new THREE.Group();
    const gunMat = new THREE.MeshLambertMaterial({ color: 0x15181c });

    // Barrel
    const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.4), gunMat);
    barrel.position.set(0, 0, 0.15);
    gunGroup.add(barrel);

    // Handle
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.18, 0.1), gunMat);
    handle.position.set(0, -0.1, 0);
    handle.rotation.x = 0.2;
    gunGroup.add(handle);

    return gunGroup;
  }

  update(dt, input, cameraYaw) {
    if (this.isDead) return;

    // Decay wanted stars if not being pursued directly
    if (this.wantedLevel > 0) {
      this.wantedDecayTimer += dt;
      if (this.wantedDecayTimer > 20.0) {
        this.wantedLevel = Math.max(0, this.wantedLevel - 1);
        this.wantedDecayTimer = 0;
      }
    }

    if (this.state === 'in_car' || this.state === 'in_plane') {
      // Position is pinned to vehicle
      if (this.currentVehicle) {
        this.position.copy(this.currentVehicle.position);
        this.mesh.visible = false;
      }
      return;
    }

    this.mesh.visible = true;

    // On-Foot Movement Handling
    const moveX = input.moveX || 0;
    const moveZ = input.moveZ || 0;
    const isMoving = Math.abs(moveX) > 0.05 || Math.abs(moveZ) > 0.05;

    this.isSprinting = input.sprint || false;
    const targetSpeed = this.isSprinting ? this.runSpeed : this.walkSpeed;

    if (isMoving) {
      // Calculate movement vector relative to camera angle
      const forward = new THREE.Vector3(-Math.sin(cameraYaw), 0, -Math.cos(cameraYaw));
      const right = new THREE.Vector3(Math.cos(cameraYaw), 0, -Math.sin(cameraYaw));

      const dir = new THREE.Vector3()
        .addScaledVector(right, moveX)
        .addScaledVector(forward, -moveZ)
        .normalize();

      this.velocity.x = dir.x * targetSpeed;
      this.velocity.z = dir.z * targetSpeed;

      // Smooth rotate towards movement direction unless aiming
      if (!input.isAiming) {
        const targetRot = Math.atan2(dir.x, dir.z);
        // Shortest angle lerp
        let diff = targetRot - this.rotation;
        while (diff < -Math.PI) diff += Math.PI * 2;
        while (diff > Math.PI) diff -= Math.PI * 2;
        this.rotation += diff * Math.min(1, dt * 14);
      }

      // Animate walk cycle
      this.walkCycle += dt * (this.isSprinting ? 18 : 12);
      this.leftLeg.rotation.x = Math.sin(this.walkCycle) * 0.7;
      this.rightLeg.rotation.x = -Math.sin(this.walkCycle) * 0.7;
      this.leftArm.rotation.x = -Math.sin(this.walkCycle) * 0.6;
      this.rightArm.rotation.x = Math.sin(this.walkCycle) * 0.6;
    } else {
      this.velocity.x = 0;
      this.velocity.z = 0;

      // Idle pose
      this.leftLeg.rotation.x *= 0.8;
      this.rightLeg.rotation.x *= 0.8;
      this.leftArm.rotation.x *= 0.8;
      this.rightArm.rotation.x = -0.4; // Ready weapon pose
    }

    // Aim override (e.g. touch aim or mouse)
    if (input.aimAngle !== undefined && input.isAiming) {
      this.rotation = input.aimAngle;
    }

    // Weapon Aiming pose
    this.rightArm.rotation.x = -Math.PI / 2 + (this.recoil * 0.3);

    // Apply movement with collision check
    const nextPos = this.position.clone().addScaledVector(this.velocity, dt);
    
    // Check X axis collision
    const colX = this.city.checkCollision(new THREE.Vector3(nextPos.x, this.position.y, this.position.z), this.radius);
    if (!colX) {
      this.position.x = nextPos.x;
    }
    // Check Z axis collision
    const colZ = this.city.checkCollision(new THREE.Vector3(this.position.x, this.position.y, nextPos.z), this.radius);
    if (!colZ) {
      this.position.z = nextPos.z;
    }

    // Keep grounded
    this.position.y = 0;

    // Update Mesh transform
    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.rotation;

    // Recoil recovery
    this.recoil = Math.max(0, this.recoil - dt * 6);
    this.muzzleLight.intensity = Math.max(0, this.muzzleLight.intensity - dt * 35);
  }

  switchWeapon(index) {
    if (index !== undefined) {
      this.weaponIndex = (index + this.weapons.length) % this.weapons.length;
    } else {
      this.weaponIndex = (this.weaponIndex + 1) % this.weapons.length;
    }
    soundManager.playGunshot('punch'); // quick weapon switch sound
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
      soundManager.playHit(); // dry fire click
      return null;
    }

    this.lastShotTime = now;
    if (weapon.ammo !== Infinity) weapon.ammo--;
    this.recoil = 1.0;

    // Sound effect
    soundManager.playGunshot(weapon.id);

    // Firing origin (gun barrel in world coords)
    const forward = new THREE.Vector3(Math.sin(this.rotation), 0, Math.cos(this.rotation));
    const origin = this.position.clone().add(new THREE.Vector3(0, 1.4, 0)).addScaledVector(forward, 0.8);

    // Muzzle Flash Light
    this.muzzleLight.position.copy(origin);
    this.muzzleLight.intensity = 2.5;

    // Create Projectile or Bullet Tracers
    if (weapon.isRocket) {
      // Spawn Rocket Projectile
      worldGame.spawnRocket(origin, forward, this);
    } else {
      // Instant Raycast / Bullet Trace
      const pellets = weapon.pellets || 1;
      for (let p = 0; p < pellets; p++) {
        const spreadAngle = (Math.random() - 0.5) * weapon.spread;
        const shotDir = forward.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), spreadAngle);
        worldGame.handleBulletShot(origin, shotDir, weapon.damage, weapon.range, this);
      }
    }

    // Firing gun alerts nearby police and civilians!
    worldGame.triggerGunfireAlert(this.position);

    return weapon;
  }

  takeDamage(amount, attacker) {
    if (this.isDead) return;

    soundManager.playHit();

    // Armor absorbs 70% of damage first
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
    // Knockdown angle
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

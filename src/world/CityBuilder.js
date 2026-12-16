import * as THREE from 'three';
import { modelLibrary } from './ModelLibrary.js';

export class CityBuilder {
  constructor(scene) {
    this.scene = scene;
    this.colliders = []; // Array of THREE.Box3 for static collision
    this.buildings = [];
    this.roads = [];
    this.pendingModelUpgrades = [];
    this.upgradeMeshes = new Map();
    this.upgradeKeyCounter = 0;
    this.spawnPoints = {
      player: new THREE.Vector3(0, 0, 0), // Centered on clear open road
      cars: [],
      airplanes: [],
      npcs: [],
      police: []
    };

    // City Dimensions (Expanded to 1000m x 1000m)
    this.citySize = 1000;
    this.blockSize = 100;
    this.roadWidth = 20;
    this.lotSize = 80; // 100 - 20 = 80m

    // Traffic and Pedestrian Waypoints
    this.trafficWaypoints = [];
    this.sidewalkWaypoints = [];

    // Shared procedural materials
    this.materials = {};
    this.initProceduralTextures();
  }

  initProceduralTextures() {
    // 1. Skyscraper Windows Texture (High detail)
    const winCanvas = document.createElement('canvas');
    winCanvas.width = 256;
    winCanvas.height = 512;
    const ctx = winCanvas.getContext('2d');
    ctx.fillStyle = '#181e28';
    ctx.fillRect(0, 0, 256, 512);

    for (let y = 12; y < 512; y += 28) {
      for (let x = 12; x < 256; x += 28) {
        const isLit = Math.random() > 0.4;
        ctx.fillStyle = isLit ? (Math.random() > 0.35 ? '#fff275' : '#4deeea') : '#0b0f16';
        ctx.fillRect(x, y, 16, 18);
        ctx.fillStyle = '#06080d';
        ctx.strokeRect(x, y, 16, 18);
      }
    }
    const windowTex = new THREE.CanvasTexture(winCanvas);
    windowTex.wrapS = THREE.RepeatWrapping;
    windowTex.wrapT = THREE.RepeatWrapping;

    // 2. Commercial / Retail Storefront Texture
    const shopCanvas = document.createElement('canvas');
    shopCanvas.width = 256;
    shopCanvas.height = 256;
    const sCtx = shopCanvas.getContext('2d');
    sCtx.fillStyle = '#c5a059';
    sCtx.fillRect(0, 0, 256, 256);
    // Lower storefront windows
    sCtx.fillStyle = '#0a192f';
    sCtx.fillRect(16, 140, 224, 100);
    sCtx.fillStyle = '#e6af2e';
    sCtx.fillRect(16, 120, 224, 20); // Store Awning
    const shopTex = new THREE.CanvasTexture(shopCanvas);
    shopTex.wrapS = THREE.RepeatWrapping;
    shopTex.wrapT = THREE.RepeatWrapping;

    // 3. Road Texture (Longitudinal: stripes along length)
    const roadCanvas = document.createElement('canvas');
    roadCanvas.width = 256;
    roadCanvas.height = 256;
    const rCtx = roadCanvas.getContext('2d');
    rCtx.fillStyle = '#22252c';
    rCtx.fillRect(0, 0, 256, 256);

    // Double yellow center divider
    rCtx.strokeStyle = '#f5b041';
    rCtx.lineWidth = 4;
    rCtx.setLineDash([28, 20]);
    rCtx.beginPath();
    rCtx.moveTo(125, 0); rCtx.lineTo(125, 256);
    rCtx.moveTo(131, 0); rCtx.lineTo(131, 256);
    rCtx.stroke();

    // White dashed lane dividers (4 lanes total)
    rCtx.strokeStyle = '#f0f3f4';
    rCtx.lineWidth = 3;
    rCtx.setLineDash([20, 24]);
    rCtx.beginPath();
    rCtx.moveTo(64, 0); rCtx.lineTo(64, 256);
    rCtx.moveTo(192, 0); rCtx.lineTo(192, 256);
    rCtx.stroke();

    // Outer solid curb lines
    rCtx.setLineDash([]);
    rCtx.lineWidth = 5;
    rCtx.beginPath();
    rCtx.moveTo(8, 0); rCtx.lineTo(8, 256);
    rCtx.moveTo(248, 0); rCtx.lineTo(248, 256);
    rCtx.stroke();

    const roadTex = new THREE.CanvasTexture(roadCanvas);
    roadTex.wrapS = THREE.RepeatWrapping;
    roadTex.wrapT = THREE.RepeatWrapping;

    // 4. Horizontal Road Texture (Rotated 90 deg so stripes run along X axis)
    const roadHCanvas = document.createElement('canvas');
    roadHCanvas.width = 256;
    roadHCanvas.height = 256;
    const rhCtx = roadHCanvas.getContext('2d');
    rhCtx.fillStyle = '#22252c';
    rhCtx.fillRect(0, 0, 256, 256);

    rhCtx.strokeStyle = '#f5b041';
    rhCtx.lineWidth = 4;
    rhCtx.setLineDash([28, 20]);
    rhCtx.beginPath();
    rhCtx.moveTo(0, 125); rhCtx.lineTo(256, 125);
    rhCtx.moveTo(0, 131); rhCtx.lineTo(256, 131);
    rhCtx.stroke();

    rhCtx.strokeStyle = '#f0f3f4';
    rhCtx.lineWidth = 3;
    rhCtx.setLineDash([20, 24]);
    rhCtx.beginPath();
    rhCtx.moveTo(0, 64); rhCtx.lineTo(256, 64);
    rhCtx.moveTo(0, 192); rhCtx.lineTo(256, 192);
    rhCtx.stroke();

    rhCtx.setLineDash([]);
    rhCtx.lineWidth = 5;
    rhCtx.beginPath();
    rhCtx.moveTo(0, 8); rhCtx.lineTo(256, 8);
    rhCtx.moveTo(0, 248); rhCtx.lineTo(256, 248);
    rhCtx.stroke();

    const roadHTex = new THREE.CanvasTexture(roadHCanvas);
    roadHTex.wrapS = THREE.RepeatWrapping;
    roadHTex.wrapT = THREE.RepeatWrapping;

    // 5. Intersection Texture (Zebra crosswalks on all 4 borders)
    const intCanvas = document.createElement('canvas');
    intCanvas.width = 256;
    intCanvas.height = 256;
    const iCtx = intCanvas.getContext('2d');
    iCtx.fillStyle = '#22252c';
    iCtx.fillRect(0, 0, 256, 256);

    // Crosswalk zebra stripes
    iCtx.fillStyle = '#ffffff';
    for (let p = 20; p < 240; p += 24) {
      iCtx.fillRect(p, 6, 14, 28);   // North crosswalk
      iCtx.fillRect(p, 222, 14, 28); // South crosswalk
      iCtx.fillRect(6, p, 28, 14);   // West crosswalk
      iCtx.fillRect(222, p, 28, 14); // East crosswalk
    }
    const intTex = new THREE.CanvasTexture(intCanvas);

    // 6. Airport Runway Texture
    const runwayCanvas = document.createElement('canvas');
    runwayCanvas.width = 256;
    runwayCanvas.height = 512;
    const rwCtx = runwayCanvas.getContext('2d');
    rwCtx.fillStyle = '#1c1e24';
    rwCtx.fillRect(0, 0, 256, 512);

    rwCtx.strokeStyle = '#ffffff';
    rwCtx.lineWidth = 10;
    rwCtx.setLineDash([48, 36]);
    rwCtx.beginPath();
    rwCtx.moveTo(128, 0); rwCtx.lineTo(128, 512);
    rwCtx.stroke();

    // Threshold markings
    rwCtx.setLineDash([]);
    rwCtx.fillStyle = '#ffffff';
    for (let i = 20; i < 240; i += 22) {
      rwCtx.fillRect(i, 16, 12, 65);
      rwCtx.fillRect(i, 431, 12, 65);
    }
    // "09" and "27" runway numbers
    rwCtx.font = 'bold 36px monospace';
    rwCtx.textAlign = 'center';
    rwCtx.fillText('09', 128, 125);
    rwCtx.fillText('27', 128, 410);

    const runwayTex = new THREE.CanvasTexture(runwayCanvas);
    runwayTex.wrapS = THREE.RepeatWrapping;
    runwayTex.wrapT = THREE.RepeatWrapping;

    // Materials
    this.materials = {
      window: new THREE.MeshLambertMaterial({ map: windowTex }),
      shop: new THREE.MeshLambertMaterial({ map: shopTex }),
      concrete: new THREE.MeshLambertMaterial({ color: 0x8a939e }),
      glassTower: new THREE.MeshStandardMaterial({
        color: 0x1a334d,
        roughness: 0.1,
        metalness: 0.85
      }),
      darkRoof: new THREE.MeshLambertMaterial({ color: 0x1b1d22 }),
      roadV: new THREE.MeshLambertMaterial({ map: roadTex }),
      roadH: new THREE.MeshLambertMaterial({ map: roadHTex }),
      intersection: new THREE.MeshLambertMaterial({ map: intTex }),
      runway: new THREE.MeshLambertMaterial({ map: runwayTex }),
      sidewalk: new THREE.MeshLambertMaterial({ color: 0x9aa2ac }),
      grass: new THREE.MeshLambertMaterial({ color: 0x3d6628 }),
      treeFoliage: new THREE.MeshLambertMaterial({ color: 0x245a27 }),
      treeTrunk: new THREE.MeshLambertMaterial({ color: 0x4d3319 }),
      lampPole: new THREE.MeshLambertMaterial({ color: 0x2b303a }),
      lampLight: new THREE.MeshBasicMaterial({ color: 0xfff099 }),
      neonRed: new THREE.MeshBasicMaterial({ color: 0xff1744 }),
      neonBlue: new THREE.MeshBasicMaterial({ color: 0x00e5ff }),
      neonGold: new THREE.MeshBasicMaterial({ color: 0xffd700 })
    };
  }

  buildCity() {
    const group = new THREE.Group();
    group.name = 'City';

    // Base Terrain Ground
    const groundGeo = new THREE.PlaneGeometry(this.citySize + 200, this.citySize + 200);
    const ground = new THREE.Mesh(groundGeo, this.materials.grass);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.05;
    ground.receiveShadow = true;
    group.add(ground);

    // City Perimeter Ocean & Barrier
    this.buildPerimeter(group);

    // Build Road Network (Strictly aligned on road coordinates)
    this.buildRoads(group);

    // Build Blocks (Strictly centered on block coordinates, NEVER on roads)
    const half = this.citySize / 2;

    for (let bx = -half + this.blockSize / 2; bx < half; bx += this.blockSize) {
      for (let bz = -half + this.blockSize / 2; bz < half; bz += this.blockSize) {
        // Dedicate the South-West Sector to the International Airport
        // (bx <= -150 and bz >= 150)
        const isAirport = bx <= -150 && bz >= 150;
        if (isAirport) continue;

        this.buildCityBlock(group, bx, bz);
      }
    }

    // Build Expanded Airport
    this.buildAirport(group);

    this.scene.add(group);
    return group;
  }

  buildPerimeter(parent) {
    const size = this.citySize;
    const borderThickness = 16;
    const height = 5;
    const borderMat = new THREE.MeshLambertMaterial({ color: 0x2b303a });

    const createWall = (w, d, px, pz) => {
      const geo = new THREE.BoxGeometry(w, height, d);
      const mesh = new THREE.Mesh(geo, borderMat);
      mesh.position.set(px, height / 2, pz);
      parent.add(mesh);

      // Explicit collider
      this.colliders.push(new THREE.Box3(
        new THREE.Vector3(px - w / 2, 0, pz - d / 2),
        new THREE.Vector3(px + w / 2, height, pz + d / 2)
      ));
    };

    createWall(size + borderThickness * 2, borderThickness, 0, size / 2 + borderThickness / 2);
    createWall(size + borderThickness * 2, borderThickness, 0, -size / 2 - borderThickness / 2);
    createWall(borderThickness, size, size / 2 + borderThickness / 2, 0);
    createWall(borderThickness, size, -size / 2 - borderThickness / 2, 0);
  }

  buildRoads(parent) {
    const half = this.citySize / 2;

    // Road grid lines run at multiples of blockSize: -400, -300, -200, -100, 0, 100, 200, 300, 400
    for (let r = -half + this.blockSize; r < half; r += this.blockSize) {
      // 1. Horizontal Road (runs along X, centered at z = r)
      const hGeo = new THREE.PlaneGeometry(this.citySize, this.roadWidth);
      const hMat = this.materials.roadH.clone();
      hMat.map = this.materials.roadH.map.clone();
      hMat.map.repeat.set(this.citySize / 20, 1);
      const hRoad = new THREE.Mesh(hGeo, hMat);
      hRoad.rotation.x = -Math.PI / 2;
      hRoad.position.set(0, 0.02, r);
      hRoad.receiveShadow = true;
      parent.add(hRoad);

      // 2. Vertical Road (runs along Z, centered at x = r)
      const vGeo = new THREE.PlaneGeometry(this.roadWidth, this.citySize);
      const vMat = this.materials.roadV.clone();
      vMat.map = this.materials.roadV.map.clone();
      vMat.map.repeat.set(1, this.citySize / 20);
      const vRoad = new THREE.Mesh(vGeo, vMat);
      vRoad.rotation.x = -Math.PI / 2;
      vRoad.position.set(r, 0.02, 0);
      vRoad.receiveShadow = true;
      parent.add(vRoad);

      // 3. Traffic Waypoints along road lanes (East-West & North-South)
      const laneOffset = 5.0; // Left and Right lanes
      for (let p = -half + 50; p < half - 50; p += 100) {
        // Horizontal road lanes
        this.trafficWaypoints.push({
          pos: new THREE.Vector3(p, 0.2, r + laneOffset),
          dir: new THREE.Vector3(1, 0, 0)
        });
        this.trafficWaypoints.push({
          pos: new THREE.Vector3(p, 0.2, r - laneOffset),
          dir: new THREE.Vector3(-1, 0, 0)
        });

        // Vertical road lanes
        this.trafficWaypoints.push({
          pos: new THREE.Vector3(r + laneOffset, 0.2, p),
          dir: new THREE.Vector3(0, 0, 1)
        });
        this.trafficWaypoints.push({
          pos: new THREE.Vector3(r - laneOffset, 0.2, p),
          dir: new THREE.Vector3(0, 0, -1)
        });
      }

      // 4. Intersections at every grid junction (rX, rZ)
      for (let c = -half + this.blockSize; c < half; c += this.blockSize) {
        const intGeo = new THREE.PlaneGeometry(this.roadWidth, this.roadWidth);
        const intMesh = new THREE.Mesh(intGeo, this.materials.intersection);
        intMesh.rotation.x = -Math.PI / 2;
        intMesh.position.set(c, 0.03, r);
        intMesh.receiveShadow = true;
        parent.add(intMesh);
      }
    }
  }

  buildCityBlock(parent, bx, bz) {
    // Each block is lotSize x lotSize (80m x 80m), centered at (bx, bz)
    // Sidewalk Base
    const swGeo = new THREE.BoxGeometry(this.lotSize, 0.25, this.lotSize);
    const swMesh = new THREE.Mesh(swGeo, this.materials.sidewalk);
    swMesh.position.set(bx, 0.125, bz);
    swMesh.receiveShadow = true;
    parent.add(swMesh);

    // Pedestrian Navigation Waypoints (along sidewalk edges)
    const swEdge = this.lotSize / 2 - 2.5;
    this.sidewalkWaypoints.push(
      new THREE.Vector3(bx - swEdge, 0.25, bz - swEdge),
      new THREE.Vector3(bx + swEdge, 0.25, bz - swEdge),
      new THREE.Vector3(bx + swEdge, 0.25, bz + swEdge),
      new THREE.Vector3(bx - swEdge, 0.25, bz + swEdge)
    );

    // Sidewalk Props: Trees and Street Lamps strictly positioned on the sidewalk
    // (distance 36m from block center, leaving 4m sidewalk border clear of roads!)
    const propDist = this.lotSize / 2 - 3.2;

    const lampGroups = [
      this.createStreetLamp(parent, bx - propDist, bz - propDist),
      this.createStreetLamp(parent, bx + propDist, bz + propDist)
    ];

    this.createTree(parent, bx + propDist, bz - propDist);
    this.createTree(parent, bx - propDist, bz + propDist);

    if (Math.random() > 0.5) {
      this.createHydrant(parent, bx - propDist, bz);
    }

    // Upgrade to 3D street models (streetlight, traffic light, stop sign) once loaded
    if (this.hasBuildingModels() || !modelLibrary.ready) {
      const propKey = 'p' + (this.upgradeKeyCounter++);
      this.upgradeMeshes.set(propKey, lampGroups.filter(Boolean));
      this.pendingModelUpgrades.push({
        parent,
        key: propKey,
        build: () => this.buildBlockProps(parent, bx, bz, propDist)
      });
    }

    // Determine district architecture based on distance from center
    const distFromCenter = Math.hypot(bx, bz);
    const colliderRangeStart = this.colliders.length;

    if (distFromCenter < 180) {
      // 1. Downtown Financial District: Mega Glass & Steel Skyscrapers
      this.buildSkyscraperBlock(parent, bx, bz);
    } else if (bx > 120 && bz < -100) {
      // 2. Industrial District: Warehouses, Fuel Tanks & Shipping Containers
      this.buildIndustrialBlock(parent, bx, bz);
    } else if (bz < -120) {
      // 3. Midtown Commercial: Shopping Malls, Theaters & Neon Stores
      this.buildCommercialBlock(parent, bx, bz);
    } else {
      // 4. Residential Suburbs: Luxury Apartments & Villas
      this.buildResidentialBlock(parent, bx, bz);
    }

    // Colliders pushed by the district builders; removed when the block
    // upgrades to 3D models (tree colliders are kept)
    const colliderRangeEnd = this.colliders.length;
    this.pendingModelUpgrades.forEach((upgrade) => {
      if (upgrade.parent === parent && upgrade.colliderRange === undefined) {
        upgrade.colliderRange = [colliderRangeStart, colliderRangeEnd];
      }
    });
  }

  buildSkyscraperBlock(parent, bx, bz) {
    const size = this.lotSize - 16; // 64m footprint
    const design = Math.floor(Math.random() * 3);

    if (design === 0) {
      // Classic single glass tower
      const height = 55 + Math.random() * 55;
      this.addTowerBox(parent, bx, bz, size, height, 0);
      this.addRooftop(parent, bx, bz, size * 0.45, height + 4);
      this.addAntenna(parent, bx, bz, height + 4, 16);
    } else if (design === 1) {
      // Stepped art-deco setback tower
      const h1 = 38 + Math.random() * 22;
      const h2 = h1 * (0.55 + Math.random() * 0.2);
      const h3 = h2 * (0.5 + Math.random() * 0.2);
      this.addTowerBox(parent, bx, bz, size, h1, 0);
      this.addTowerBox(parent, bx, bz, size * 0.72, h2, h1);
      this.addTowerBox(parent, bx, bz, size * 0.45, h3, h1 + h2);
      this.addAntenna(parent, bx, bz, h1 + h2 + h3, 12);
    } else {
      // Twin towers with a skybridge
      const hA = 48 + Math.random() * 40;
      const hB = hA * (0.55 + Math.random() * 0.35);
      const off = size * 0.24;
      const sub = size * 0.46;
      this.addTowerBox(parent, bx - off, bz - off * 0.4, sub, hA, 0);
      this.addTowerBox(parent, bx + off, bz + off * 0.4, sub, hB, 0);

      const bridgeH = Math.min(hA, hB) * 0.62;
      const bridge = new THREE.Mesh(
        new THREE.BoxGeometry(off * 2, 3.2, sub * 0.5),
        this.materials.glassTower
      );
      bridge.position.set(bx, bridgeH, bz);
      parent.add(bridge);
      this.buildings.push(bridge);

      if (Math.random() > 0.5) this.addAntenna(parent, bx - off, bz - off * 0.4, hA, 14);
    }
  }

  addTowerBox(parent, cx, cz, size, height, baseY) {
    const winMat = this.materials.window.clone();
    winMat.map = this.materials.window.map.clone();
    winMat.map.repeat.set(size / 8, height / 10);

    const materials = [
      winMat, winMat,
      this.materials.darkRoof, this.materials.darkRoof,
      winMat, winMat
    ];

    const tower = new THREE.Mesh(new THREE.BoxGeometry(size, height, size), materials);
    tower.position.set(cx, baseY + height / 2 + 0.25, cz);
    tower.castShadow = true;
    tower.receiveShadow = true;
    parent.add(tower);
    this.buildings.push(tower);

    this.colliders.push(new THREE.Box3(
      new THREE.Vector3(cx - size / 2, 0, cz - size / 2),
      new THREE.Vector3(cx + size / 2, baseY + height, cz + size / 2)
    ));
    return tower;
  }

  addRooftop(parent, cx, cz, size, topY) {
    const roofMesh = new THREE.Mesh(new THREE.BoxGeometry(size, 4, size), this.materials.concrete);
    roofMesh.position.set(cx, topY - 2, cz);
    parent.add(roofMesh);
  }

  addAntenna(parent, cx, cz, baseY, spireHeight) {
    const spireGeo = new THREE.CylinderGeometry(0.3, 0.9, spireHeight, 6);
    const spire = new THREE.Mesh(spireGeo, this.materials.lampPole);
    spire.position.set(cx, baseY + spireHeight / 2, cz);
    parent.add(spire);

    const beaconGeo = new THREE.SphereGeometry(0.8, 6, 6);
    const beacon = new THREE.Mesh(beaconGeo, new THREE.MeshBasicMaterial({ color: 0xff0000 }));
    beacon.position.set(cx, baseY + spireHeight + 0.8, cz);
    parent.add(beacon);
  }

  buildCommercialBlock(parent, bx, bz) {
    if (this.hasBuildingModels()) {
      this.buildModelCommercialBlock(parent, bx, bz);
      return;
    }

    const key = 'u' + (this.upgradeKeyCounter++);
    const collector = [];
    this.upgradeMeshes.set(key, collector);
    this.buildProceduralCommercialBlock(parent, bx, bz, collector);
    this.pendingModelUpgrades.push({
      parent,
      key,
      build: () => this.buildModelCommercialBlock(parent, bx, bz)
    });
  }

  buildProceduralCommercialBlock(parent, bx, bz, collector = null) {
    // 2 Mid-rise boutique buildings with neon signage & awnings
    const subSize = (this.lotSize - 20) / 2; // 30m each
    const offsets = [
      { dx: -subSize / 2 - 3, dz: -subSize / 2 - 3 },
      { dx: subSize / 2 + 3, dz: subSize / 2 + 3 }
    ];

    offsets.forEach((off, idx) => {
      const h = 22 + Math.random() * 26;
      const bGeo = new THREE.BoxGeometry(subSize, h, subSize);
      const bMesh = new THREE.Mesh(bGeo, this.materials.shop);
      bMesh.position.set(bx + off.dx, h / 2 + 0.25, bz + off.dz);
      bMesh.castShadow = true;
      parent.add(bMesh);
      if (collector) collector.push(bMesh);

      // Rooftop Neon Billboard
      const signGeo = new THREE.BoxGeometry(subSize * 0.7, 5, 0.8);
      const neonMat = idx === 0 ? this.materials.neonRed : this.materials.neonBlue;
      const sign = new THREE.Mesh(signGeo, neonMat);
      sign.position.set(bx + off.dx, h + 3, bz + off.dz);
      parent.add(sign);
      if (collector) collector.push(sign);

      this.colliders.push(new THREE.Box3(
        new THREE.Vector3(bx + off.dx - subSize / 2, 0, bz + off.dz - subSize / 2),
        new THREE.Vector3(bx + off.dx + subSize / 2, h + 6, bz + off.dz + subSize / 2)
      ));
      this.buildings.push(bMesh);
    });

    // Spawn parked car in driveway
    this.spawnPoints.cars.push(new THREE.Vector3(bx + subSize / 2, 0.4, bz - subSize / 2));
  }

  buildModelCommercialBlock(parent, bx, bz) {
    const subSize = (this.lotSize - 20) / 2; // 30m each
    const pool = ['bldg_4story', 'bldg_3story_slim', 'bldg_6story', 'bldg_3story_balcony'];
    const offsets = [
      { dx: -subSize / 2 - 3, dz: -subSize / 2 - 3 },
      { dx: subSize / 2 + 3, dz: subSize / 2 + 3 }
    ];

    offsets.forEach((off, idx) => {
      const name = pool[Math.floor(Math.random() * pool.length)];
      const inst = modelLibrary.instance(name, { width: subSize, depth: subSize, height: 34, yaw: this.randomYaw() });
      if (!inst) {
        if (idx === 0) this.buildProceduralCommercialBlock(parent, bx, bz);
        return;
      }
      inst.position.set(bx + off.dx, 0.25, bz + off.dz);
      parent.add(inst);

      const instBox = new THREE.Box3().setFromObject(inst);
      const instSize = new THREE.Vector3();
      instBox.getSize(instSize);

      const signGeo = new THREE.BoxGeometry(instSize.x * 0.7, 5, 0.8);
      const neonMat = idx === 0 ? this.materials.neonRed : this.materials.neonBlue;
      const sign = new THREE.Mesh(signGeo, neonMat);
      sign.position.set(bx + off.dx, instBox.max.y + 2.5, bz + off.dz);
      parent.add(sign);

      this.colliders.push(new THREE.Box3(
        new THREE.Vector3(bx + off.dx - instSize.x / 2, 0, bz + off.dz - instSize.z / 2),
        new THREE.Vector3(bx + off.dx + instSize.x / 2, instBox.max.y, bz + off.dz + instSize.z / 2)
      ));
    });

    this.spawnPoints.cars.push(new THREE.Vector3(bx + subSize / 2, 0.4, bz - subSize / 2));
  }

  buildResidentialBlock(parent, bx, bz) {
    if (this.hasBuildingModels()) {
      this.buildModelResidentialBlock(parent, bx, bz);
      return;
    }

    const key = 'u' + (this.upgradeKeyCounter++);
    const collector = [];
    this.upgradeMeshes.set(key, collector);
    this.buildProceduralResidentialBlock(parent, bx, bz, collector);
    this.pendingModelUpgrades.push({
      parent,
      key,
      build: () => this.buildModelResidentialBlock(parent, bx, bz)
    });
  }

  buildProceduralResidentialBlock(parent, bx, bz, collector = null) {
    // 4 Modern Apartments / Townhouses
    const quadSize = 26;
    const quads = [
      { x: -16, z: -16 },
      { x: 16, z: -16 },
      { x: -16, z: 16 },
      { x: 16, z: 16 }
    ];

    const colors = [0xc48259, 0xd5c3a5, 0x8a9ba8, 0x937059];

    quads.forEach((q, idx) => {
      const h = 14 + Math.random() * 12;
      const bGeo = new THREE.BoxGeometry(quadSize, h, quadSize);
      const bMat = new THREE.MeshLambertMaterial({ color: colors[idx % colors.length] });
      const bMesh = new THREE.Mesh(bGeo, bMat);
      bMesh.position.set(bx + q.x, h / 2 + 0.25, bz + q.z);
      bMesh.castShadow = true;
      parent.add(bMesh);
      if (collector) collector.push(bMesh);

      // Balcony trims
      const balGeo = new THREE.BoxGeometry(quadSize * 0.6, 1.2, 2.5);
      const bal = new THREE.Mesh(balGeo, this.materials.concrete);
      bal.position.set(bx + q.x, h * 0.6, bz + q.z + quadSize / 2 + 1.2);
      parent.add(bal);
      if (collector) collector.push(bal);

      this.colliders.push(new THREE.Box3(
        new THREE.Vector3(bx + q.x - quadSize / 2, 0, bz + q.z - quadSize / 2),
        new THREE.Vector3(bx + q.x + quadSize / 2, h + 2, bz + q.z + quadSize / 2)
      ));
      this.buildings.push(bMesh);
    });
  }

  buildModelResidentialBlock(parent, bx, bz) {
    const pool = ['bldg_2story_balcony', 'bldg_3story_small', 'bldg_3story_balcony', 'bldg_3story_slim'];
    const quads = [
      { x: -16, z: -16 },
      { x: 16, z: -16 },
      { x: -16, z: 16 },
      { x: 16, z: 16 }
    ];

    quads.forEach((q) => {
      if (Math.random() > 0.85) return; // Occasional courtyard gap
      const name = pool[Math.floor(Math.random() * pool.length)];
      const inst = modelLibrary.instance(name, { width: 26, depth: 26, height: 20, yaw: this.randomYaw() });
      if (!inst) return;
      inst.position.set(bx + q.x, 0.25, bz + q.z);
      parent.add(inst);

      const instBox = new THREE.Box3().setFromObject(inst);
      const instSize = new THREE.Vector3();
      instBox.getSize(instSize);

      this.colliders.push(new THREE.Box3(
        new THREE.Vector3(bx + q.x - instSize.x / 2, 0, bz + q.z - instSize.z / 2),
        new THREE.Vector3(bx + q.x + instSize.x / 2, instBox.max.y, bz + q.z + instSize.z / 2)
      ));
    });
  }

  buildIndustrialBlock(parent, bx, bz) {
    if (this.hasBuildingModels() && Math.random() > 0.35) {
      this.buildModelIndustrialBlock(parent, bx, bz);
      return;
    }

    const key = 'u' + (this.upgradeKeyCounter++);
    const collector = [];
    this.upgradeMeshes.set(key, collector);
    this.buildProceduralIndustrialBlock(parent, bx, bz, collector);
    this.pendingModelUpgrades.push({
      parent,
      key,
      build: () => {
        if (Math.random() > 0.35) this.buildModelIndustrialBlock(parent, bx, bz);
        else this.buildProceduralIndustrialBlock(parent, bx, bz);
      }
    });
  }

  buildProceduralIndustrialBlock(parent, bx, bz, collector = null) {
    // Wide industrial warehouse
    const wWidth = 68;
    const wDepth = 42;
    const h = 14;

    const wGeo = new THREE.BoxGeometry(wWidth, h, wDepth);
    const wMesh = new THREE.Mesh(wGeo, new THREE.MeshLambertMaterial({ color: 0x47525e }));
    wMesh.position.set(bx, h / 2 + 0.25, bz);
    wMesh.castShadow = true;
    parent.add(wMesh);
    if (collector) collector.push(wMesh);

    this.colliders.push(new THREE.Box3(
      new THREE.Vector3(bx - wWidth / 2, 0, bz - wDepth / 2),
      new THREE.Vector3(bx + wWidth / 2, h, bz + wDepth / 2)
    ));
    this.buildings.push(wMesh);

    // Stacks of Shipping Containers
    const containerColors = [0xd32f2f, 0x1976d2, 0xfbc02d, 0x388e3c];
    for (let i = 0; i < 4; i++) {
      const cGeo = new THREE.BoxGeometry(7, 3.2, 16);
      const cMat = new THREE.MeshLambertMaterial({ color: containerColors[i % containerColors.length] });
      const cMesh = new THREE.Mesh(cGeo, cMat);
      cMesh.position.set(bx - 24 + i * 8, 1.6 + (i >= 2 ? 3.2 : 0), bz + 26);
      parent.add(cMesh);

      this.colliders.push(new THREE.Box3(
        new THREE.Vector3(bx - 24 + i * 8 - 3.5, 0, bz + 26 - 8),
        new THREE.Vector3(bx - 24 + i * 8 + 3.5, 8, bz + 26 + 8)
      ));
    }
  }

  buildModelIndustrialBlock(parent, bx, bz) {
    const name = Math.random() > 0.5 ? 'bldg_tower_a' : 'bldg_tower_b';
    const inst = modelLibrary.instance(name, { width: 64, depth: 44, height: 26, yaw: this.randomYaw() });
    if (!inst) {
      this.buildProceduralIndustrialBlock(parent, bx, bz);
      return;
    }
    inst.position.set(bx, 0.25, bz);
    parent.add(inst);

    const instBox = new THREE.Box3().setFromObject(inst);
    const instSize = new THREE.Vector3();
    instBox.getSize(instSize);

    this.colliders.push(new THREE.Box3(
      new THREE.Vector3(bx - instSize.x / 2, 0, bz - instSize.z / 2),
      new THREE.Vector3(bx + instSize.x / 2, instBox.max.y, bz + instSize.z / 2)
    ));

    // Shipping container stacks beside the model building
    const containerColors = [0xd32f2f, 0x1976d2, 0xfbc02d, 0x388e3c];
    for (let i = 0; i < 4; i++) {
      const cMesh = new THREE.Mesh(
        new THREE.BoxGeometry(7, 3.2, 16),
        new THREE.MeshLambertMaterial({ color: containerColors[i % containerColors.length] })
      );
      cMesh.position.set(bx - 24 + i * 8, 1.6 + (i >= 2 ? 3.2 : 0), bz + 28);
      parent.add(cMesh);
    }
  }

  hasBuildingModels() {
    return modelLibrary.ready && modelLibrary.has('bldg_4story');
  }

  randomYaw() {
    return Math.floor(Math.random() * 4) * (Math.PI / 2);
  }

  applyModelUpgrades() {
    const upgrades = this.pendingModelUpgrades;
    this.pendingModelUpgrades = [];

    // Drop procedural building colliders (trees keep theirs) before rebuilding
    upgrades.forEach((upgrade) => {
      if (!upgrade.colliderRange) return;
      for (let i = upgrade.colliderRange[0]; i < upgrade.colliderRange[1]; i++) {
        const box = this.colliders[i];
        if (box && !box.isTree) box._upgradeRemove = true;
      }
    });
    this.colliders = this.colliders.filter((box) => !box._upgradeRemove);

    upgrades.forEach((upgrade) => {
      try {
        const meshes = this.upgradeMeshes.get(upgrade.key);
        if (meshes) {
          meshes.forEach((mesh) => upgrade.parent.remove(mesh));
          this.upgradeMeshes.delete(upgrade.key);
        }
        upgrade.build();
      } catch (e) {
        // Keep the procedural block if the model upgrade fails
      }
    });
  }

  buildAirport(parent) {
    // South-West International Airport (350m x 450m tarmac area)
    const airportCenter = new THREE.Vector3(-300, 0, 300);
    const airportWidth = 320;
    const airportLength = 420;

    // Tarmac Ground
    const tarmacGeo = new THREE.PlaneGeometry(airportWidth, airportLength);
    const tarmacMat = new THREE.MeshLambertMaterial({ color: 0x272930 });
    const tarmac = new THREE.Mesh(tarmacGeo, tarmacMat);
    tarmac.rotation.x = -Math.PI / 2;
    tarmac.position.set(airportCenter.x, 0.05, airportCenter.z);
    tarmac.receiveShadow = true;
    parent.add(tarmac);

    // Long Runway (36m wide x 380m long)
    const runwayGeo = new THREE.PlaneGeometry(38, 380);
    const runwayMat = this.materials.runway.clone();
    runwayMat.map = this.materials.runway.map.clone();
    runwayMat.map.repeat.set(1, 14);
    const runway = new THREE.Mesh(runwayGeo, runwayMat);
    runway.rotation.x = -Math.PI / 2;
    runway.position.set(airportCenter.x + 50, 0.08, airportCenter.z);
    runway.receiveShadow = true;
    parent.add(runway);

    // Runway Edge Lights
    const rLamps = new THREE.Group();
    for (let rz = -180; rz <= 180; rz += 25) {
      const l1 = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.4, 0.6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      l1.position.set(airportCenter.x + 50 - 21, 0.2, airportCenter.z + rz);
      rLamps.add(l1);

      const l2 = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.4, 0.6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      l2.position.set(airportCenter.x + 50 + 21, 0.2, airportCenter.z + rz);
      rLamps.add(l2);
    }
    parent.add(rLamps);

    // Airport Passenger Terminal
    const termGeo = new THREE.BoxGeometry(85, 18, 55);
    const term = new THREE.Mesh(termGeo, this.materials.glassTower);
    term.position.set(airportCenter.x - 70, 9, airportCenter.z - 110);
    term.castShadow = true;
    parent.add(term);
    this.colliders.push(new THREE.Box3(
      new THREE.Vector3(airportCenter.x - 70 - 43, 0, airportCenter.z - 110 - 28),
      new THREE.Vector3(airportCenter.x - 70 + 43, 20, airportCenter.z - 110 + 28)
    ));

    // Control Tower
    const towerGeo = new THREE.CylinderGeometry(4.5, 6, 42, 12);
    const tower = new THREE.Mesh(towerGeo, this.materials.concrete);
    tower.position.set(airportCenter.x - 90, 21, airportCenter.z - 30);
    parent.add(tower);

    const cabGeo = new THREE.CylinderGeometry(9, 7, 8, 12);
    const cab = new THREE.Mesh(cabGeo, this.materials.glassTower);
    cab.position.set(airportCenter.x - 90, 44, airportCenter.z - 30);
    parent.add(cab);

    this.colliders.push(new THREE.Box3(
      new THREE.Vector3(airportCenter.x - 90 - 7, 0, airportCenter.z - 30 - 7),
      new THREE.Vector3(airportCenter.x - 90 + 7, 50, airportCenter.z - 30 + 7)
    ));

    // 2 Aircraft Hangars
    [-50, 70].forEach((oz) => {
      const hGeo = new THREE.BoxGeometry(60, 18, 55);
      const hangar = new THREE.Mesh(hGeo, new THREE.MeshLambertMaterial({ color: 0x475569 }));
      hangar.position.set(airportCenter.x - 70, 9, airportCenter.z + oz);
      parent.add(hangar);

      this.colliders.push(new THREE.Box3(
        new THREE.Vector3(airportCenter.x - 70 - 30, 0, airportCenter.z + oz - 28),
        new THREE.Vector3(airportCenter.x - 70 + 30, 20, airportCenter.z + oz + 28)
      ));
    });

    // Parked Airplanes on Runway & Apron ready for takeoff!
    this.spawnPoints.airplanes.push(
      new THREE.Vector3(airportCenter.x + 50, 0.8, airportCenter.z - 120), // Runway takeoff position
      new THREE.Vector3(airportCenter.x - 15, 0.8, airportCenter.z + 10),   // Apron position
      new THREE.Vector3(airportCenter.x - 15, 0.8, airportCenter.z + 90)   // Second hangar position
    );

    // Fast sports cars at airport parking
    this.spawnPoints.cars.push(
      new THREE.Vector3(airportCenter.x - 70, 0.4, airportCenter.z - 150)
    );
  }

  buildBlockProps(parent, bx, bz, propDist) {
    this.createStreetLamp(parent, bx - propDist, bz - propDist);
    this.createStreetLamp(parent, bx + propDist, bz + propDist);

    if (Math.random() > 0.5) {
      this.createStopSign(parent, bx - propDist, bz + propDist, Math.PI);
    }
    if (Math.random() > 0.4) {
      this.createTrafficLight(parent, bx + propDist, bz - propDist, Math.PI);
    }
  }

  createStreetLamp(parent, x, z) {
    const lampGroup = new THREE.Group();
    lampGroup.position.set(x, 0, z);

    if (modelLibrary.has('prop_streetlight')) {
      const inst = modelLibrary.instance('prop_streetlight', { height: 6.5, yaw: Math.random() > 0.5 ? 0 : Math.PI });
      if (inst) {
        lampGroup.add(inst);
        parent.add(lampGroup);
        return lampGroup;
      }
    }

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 6.5, 6), this.materials.lampPole);
    pole.position.y = 3.25;
    lampGroup.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 0.12), this.materials.lampPole);
    arm.position.set(0.65, 6.4, 0);
    lampGroup.add(arm);

    const head = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.35, 6), this.materials.lampLight);
    head.position.set(1.4, 6.2, 0);
    head.rotation.x = Math.PI;
    lampGroup.add(head);

    parent.add(lampGroup);
  }

  createTrafficLight(parent, x, z, yaw = 0) {
    if (!modelLibrary.has('prop_trafficlight')) return;
    const inst = modelLibrary.instance('prop_trafficlight', { height: 5.2, yaw });
    if (!inst) return;
    inst.position.set(x, 0.25, z);
    parent.add(inst);
  }

  createStopSign(parent, x, z, yaw = 0) {
    if (!modelLibrary.has('prop_sign_stop')) return;
    const inst = modelLibrary.instance('prop_sign_stop', { height: 2.6, yaw });
    if (!inst) return;
    inst.position.set(x, 0.25, z);
    parent.add(inst);
  }

  createTree(parent, x, z) {
    const tree = new THREE.Group();
    tree.position.set(x, 0, z);

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.4, 4.5, 6), this.materials.treeTrunk);
    trunk.position.y = 2.25;
    tree.add(trunk);

    const foliage = new THREE.Mesh(new THREE.DodecahedronGeometry(2.4, 0), this.materials.treeFoliage);
    foliage.position.y = 5.2;
    foliage.rotation.y = Math.random() * Math.PI;
    tree.add(foliage);

    parent.add(tree);

    // Explicit collider strictly at (x, z)
    const treeBox = new THREE.Box3(
      new THREE.Vector3(x - 0.45, 0, z - 0.45),
      new THREE.Vector3(x + 0.45, 4.5, z + 0.45)
    );
    treeBox.isTree = true;
    this.colliders.push(treeBox);
  }

  createHydrant(parent, x, z) {
    const hyd = new THREE.Group();
    hyd.position.set(x, 0, z);

    const hydMat = new THREE.MeshLambertMaterial({ color: 0xdd2c00 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.8, 8), hydMat);
    body.position.y = 0.4;
    hyd.add(body);

    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), hydMat);
    cap.position.y = 0.8;
    hyd.add(cap);

    parent.add(hyd);
  }

  // Reliable 3D collision check against all buildings and static obstacles
  checkCollision(position, radius = 0.5) {
    const p = position;
    for (let i = 0; i < this.colliders.length; i++) {
      const box = this.colliders[i];
      if (
        p.x >= box.min.x - radius &&
        p.x <= box.max.x + radius &&
        p.z >= box.min.z - radius &&
        p.z <= box.max.z + radius &&
        p.y <= box.max.y + 0.5 &&
        p.y >= box.min.y - 1.0 // Ensures player at ground level y=0 collides with buildings starting at y=0
      ) {
        return box;
      }
    }
    return null;
  }
}

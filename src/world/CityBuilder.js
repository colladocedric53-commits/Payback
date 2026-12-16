import * as THREE from 'three';

export class CityBuilder {
  constructor(scene) {
    this.scene = scene;
    this.colliders = []; // Array of THREE.Box3 for static collision
    this.buildings = [];
    this.roads = [];
    this.spawnPoints = {
      player: new THREE.Vector3(0, 1.5, 4),
      cars: [],
      airplanes: [],
      npcs: [],
      police: []
    };

    // City Dimensions
    this.citySize = 640; // 640 x 640 meters
    this.blockSize = 80;
    this.roadWidth = 16;
    this.sidewalkWidth = 3.5;

    // Road lanes for traffic navigation
    this.trafficWaypoints = [];
    this.sidewalkWaypoints = [];

    // Shared procedural materials
    this.materials = {};
    this.initProceduralTextures();
  }

  initProceduralTextures() {
    // 1. Building Windows Texture
    const winCanvas = document.createElement('canvas');
    winCanvas.width = 256;
    winCanvas.height = 512;
    const ctx = winCanvas.getContext('2d');
    ctx.fillStyle = '#222831';
    ctx.fillRect(0, 0, 256, 512);

    for (let y = 16; y < 512; y += 32) {
      for (let x = 16; x < 256; x += 32) {
        const isLit = Math.random() > 0.45;
        ctx.fillStyle = isLit ? (Math.random() > 0.3 ? '#f9ed69' : '#00adb5') : '#11141a';
        ctx.fillRect(x, y, 18, 20);
        ctx.fillStyle = '#11141a';
        ctx.strokeRect(x, y, 18, 20);
      }
    }
    const windowTex = new THREE.CanvasTexture(winCanvas);
    windowTex.wrapS = THREE.RepeatWrapping;
    windowTex.wrapT = THREE.RepeatWrapping;

    // 2. Road Texture (Asphalt with yellow dashed centerline)
    const roadCanvas = document.createElement('canvas');
    roadCanvas.width = 256;
    roadCanvas.height = 256;
    const rCtx = roadCanvas.getContext('2d');
    rCtx.fillStyle = '#2b2e38'; // Dark asphalt
    rCtx.fillRect(0, 0, 256, 256);

    // Yellow dashed center line
    rCtx.strokeStyle = '#f4c542';
    rCtx.lineWidth = 8;
    rCtx.setLineDash([32, 24]);
    rCtx.beginPath();
    rCtx.moveTo(128, 0);
    rCtx.lineTo(128, 256);
    rCtx.stroke();

    // White outer edge lines
    rCtx.setLineDash([]);
    rCtx.strokeStyle = '#ffffff';
    rCtx.lineWidth = 4;
    rCtx.beginPath();
    rCtx.moveTo(14, 0);
    rCtx.lineTo(14, 256);
    rCtx.moveTo(242, 0);
    rCtx.lineTo(242, 256);
    rCtx.stroke();

    const roadTex = new THREE.CanvasTexture(roadCanvas);
    roadTex.wrapS = THREE.RepeatWrapping;
    roadTex.wrapT = THREE.RepeatWrapping;

    // 3. Runway Texture
    const runwayCanvas = document.createElement('canvas');
    runwayCanvas.width = 256;
    runwayCanvas.height = 512;
    const rwCtx = runwayCanvas.getContext('2d');
    rwCtx.fillStyle = '#1e2026';
    rwCtx.fillRect(0, 0, 256, 512);

    // Center dash
    rwCtx.strokeStyle = '#ffffff';
    rwCtx.lineWidth = 10;
    rwCtx.setLineDash([48, 32]);
    rwCtx.beginPath();
    rwCtx.moveTo(128, 0);
    rwCtx.lineTo(128, 512);
    rwCtx.stroke();

    // Threshold stripes
    rwCtx.setLineDash([]);
    rwCtx.fillStyle = '#ffffff';
    for (let i = 24; i < 232; i += 24) {
      rwCtx.fillRect(i, 20, 12, 60);
      rwCtx.fillRect(i, 432, 12, 60);
    }

    const runwayTex = new THREE.CanvasTexture(runwayCanvas);
    runwayTex.wrapS = THREE.RepeatWrapping;
    runwayTex.wrapT = THREE.RepeatWrapping;

    // Materials
    this.materials = {
      window: new THREE.MeshLambertMaterial({ map: windowTex }),
      concrete: new THREE.MeshLambertMaterial({ color: 0x8a939e }),
      glassTower: new THREE.MeshStandardMaterial({
        color: 0x1a2634,
        roughness: 0.15,
        metalness: 0.85
      }),
      darkRoof: new THREE.MeshLambertMaterial({ color: 0x22242a }),
      road: new THREE.MeshLambertMaterial({ map: roadTex }),
      runway: new THREE.MeshLambertMaterial({ map: runwayTex }),
      sidewalk: new THREE.MeshLambertMaterial({ color: 0xa4abb5 }),
      grass: new THREE.MeshLambertMaterial({ color: 0x476930 }),
      curb: new THREE.MeshLambertMaterial({ color: 0x5a6069 }),
      treeFoliage: new THREE.MeshLambertMaterial({ color: 0x2d6a2e }),
      treeTrunk: new THREE.MeshLambertMaterial({ color: 0x5c4033 }),
      lampPole: new THREE.MeshLambertMaterial({ color: 0x333940 }),
      lampLight: new THREE.MeshBasicMaterial({ color: 0xfff3a0 })
    };
  }

  buildCity() {
    const group = new THREE.Group();
    group.name = 'City';

    // Base Terrain (Grass/Ground)
    const groundGeo = new THREE.PlaneGeometry(this.citySize + 100, this.citySize + 100);
    const ground = new THREE.Mesh(groundGeo, this.materials.grass);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.05;
    ground.receiveShadow = true;
    group.add(ground);

    // Build Perimeter Ocean/Water or Fence
    this.buildPerimeter(group);

    // Grid Coordinates
    const half = this.citySize / 2;

    for (let x = -half + this.blockSize / 2; x < half; x += this.blockSize) {
      for (let z = -half + this.blockSize / 2; z < half; z += this.blockSize) {
        // Dedicate the South-West sector to Airport
        const isAirport = x <= -120 && z >= 40;
        if (isAirport) continue;

        this.buildCityBlock(group, x, z);
      }
    }

    // Build Airport
    this.buildAirport(group);

    // Build Road Network
    this.buildRoads(group);

    // Build Street Props (Streetlights, Trees, Hydrants)
    this.buildStreetProps(group);

    this.scene.add(group);
    return group;
  }

  buildPerimeter(parent) {
    const size = this.citySize;
    const borderThickness = 12;
    const height = 4;
    const borderMat = new THREE.MeshLambertMaterial({ color: 0x333b42 });

    const createWall = (w, d, px, pz) => {
      const geo = new THREE.BoxGeometry(w, height, d);
      const mesh = new THREE.Mesh(geo, borderMat);
      mesh.position.set(px, height / 2, pz);
      parent.add(mesh);
      mesh.updateMatrixWorld(true);
      this.colliders.push(new THREE.Box3().setFromObject(mesh));
    };

    createWall(size + borderThickness * 2, borderThickness, 0, size / 2 + borderThickness / 2);
    createWall(size + borderThickness * 2, borderThickness, 0, -size / 2 - borderThickness / 2);
    createWall(borderThickness, size, size / 2 + borderThickness / 2, 0);
    createWall(borderThickness, size, -size / 2 - borderThickness / 2, 0);
  }

  buildCityBlock(parent, centerX, centerZ) {
    const lotSize = this.blockSize - this.roadWidth; // 64m
    const sidewalkSize = lotSize;

    // Sidewalk Base
    const swGeo = new THREE.BoxGeometry(sidewalkSize, 0.35, sidewalkSize);
    const swMesh = new THREE.Mesh(swGeo, this.materials.sidewalk);
    swMesh.position.set(centerX, 0.175, centerZ);
    swMesh.receiveShadow = true;
    parent.add(swMesh);

    // Sidewalk navigation waypoints (for pedestrian wandering)
    const offset = sidewalkSize / 2 - 1.2;
    this.sidewalkWaypoints.push(
      new THREE.Vector3(centerX - offset, 0.35, centerZ - offset),
      new THREE.Vector3(centerX + offset, 0.35, centerZ - offset),
      new THREE.Vector3(centerX + offset, 0.35, centerZ + offset),
      new THREE.Vector3(centerX - offset, 0.35, centerZ + offset)
    );

    const distFromCenter = Math.sqrt(centerX * centerX + centerZ * centerZ);

    if (distFromCenter < 140) {
      // Skyscraper Block
      this.buildSkyscraper(parent, centerX, centerZ, lotSize - 8);
    } else if (centerX > 100) {
      // Industrial Zone
      this.buildIndustrialBlock(parent, centerX, centerZ, lotSize - 8);
    } else {
      // Commercial / Residential
      this.buildMidRiseBlock(parent, centerX, centerZ, lotSize - 8);
    }
  }

  buildSkyscraper(parent, x, z, size) {
    const height = 45 + Math.random() * 45;
    const towerGeo = new THREE.BoxGeometry(size, height, size);
    
    const winMat = this.materials.window.clone();
    winMat.map = this.materials.window.map.clone();
    winMat.map.repeat.set(size / 8, height / 10);
    winMat.map.needsUpdate = true;

    const materials = [
      winMat, winMat,
      this.materials.darkRoof, this.materials.darkRoof,
      winMat, winMat
    ];

    const tower = new THREE.Mesh(towerGeo, materials);
    tower.position.set(x, height / 2 + 0.35, z);
    tower.castShadow = true;
    tower.receiveShadow = true;
    parent.add(tower);
    tower.updateMatrixWorld(true);

    // Helipad or rooftop unit
    const roofUnitHeight = 4;
    const roofGeo = new THREE.BoxGeometry(size * 0.4, roofUnitHeight, size * 0.4);
    const roofMesh = new THREE.Mesh(roofGeo, this.materials.concrete);
    roofMesh.position.set(x, height + roofUnitHeight / 2 + 0.35, z);
    parent.add(roofMesh);

    // Spire
    if (height > 65) {
      const spireGeo = new THREE.CylinderGeometry(0.3, 0.8, 12, 6);
      const spireMesh = new THREE.Mesh(spireGeo, this.materials.lampPole);
      spireMesh.position.set(x, height + roofUnitHeight + 6 + 0.35, z);
      parent.add(spireMesh);

      const beaconGeo = new THREE.SphereGeometry(0.6, 6, 6);
      const beaconMesh = new THREE.Mesh(beaconGeo, new THREE.MeshBasicMaterial({ color: 0xff1100 }));
      beaconMesh.position.set(x, height + roofUnitHeight + 12 + 0.35, z);
      parent.add(beaconMesh);
    }

    this.colliders.push(new THREE.Box3().setFromObject(tower));
    this.buildings.push(tower);
  }

  buildMidRiseBlock(parent, x, z, size) {
    const subSize = (size - 4) / 2;
    const offsets = [
      { dx: -subSize / 2 - 1, dz: -subSize / 2 - 1 },
      { dx: subSize / 2 + 1, dz: subSize / 2 + 1 }
    ];

    offsets.forEach((off, idx) => {
      const h = 18 + Math.random() * 22;
      const bGeo = new THREE.BoxGeometry(subSize, h, subSize);
      
      const bColor = [0x9ea8b3, 0xbf8e72, 0xd4c2a5, 0x768fa3][idx % 4];
      const mat = new THREE.MeshLambertMaterial({ color: bColor });

      const bMesh = new THREE.Mesh(bGeo, mat);
      bMesh.position.set(x + off.dx, h / 2 + 0.35, z + off.dz);
      bMesh.castShadow = true;
      bMesh.receiveShadow = true;
      parent.add(bMesh);
      bMesh.updateMatrixWorld(true);

      this.colliders.push(new THREE.Box3().setFromObject(bMesh));
      this.buildings.push(bMesh);
    });

    this.spawnPoints.cars.push(new THREE.Vector3(x + subSize / 2, 0.5, z - subSize / 2));
  }

  buildIndustrialBlock(parent, x, z, size) {
    const h = 12 + Math.random() * 8;
    const wGeo = new THREE.BoxGeometry(size, h, size * 0.7);
    const wMat = new THREE.MeshLambertMaterial({ color: 0x54626f });
    const warehouse = new THREE.Mesh(wGeo, wMat);
    warehouse.position.set(x, h / 2 + 0.35, z);
    warehouse.castShadow = true;
    warehouse.receiveShadow = true;
    parent.add(warehouse);
    warehouse.updateMatrixWorld(true);

    this.colliders.push(new THREE.Box3().setFromObject(warehouse));
    this.buildings.push(warehouse);

    const containerColors = [0xcc292b, 0x1f5c99, 0xd48817, 0x2e8540];
    for (let i = 0; i < 3; i++) {
      const cGeo = new THREE.BoxGeometry(6, 3, 14);
      const cMat = new THREE.MeshLambertMaterial({ color: containerColors[i % containerColors.length] });
      const cMesh = new THREE.Mesh(cGeo, cMat);
      cMesh.position.set(x - size / 2 + 6 + i * 7, 1.5 + (i === 2 ? 3 : 0), z + size / 2 - 8);
      parent.add(cMesh);
      cMesh.updateMatrixWorld(true);
      this.colliders.push(new THREE.Box3().setFromObject(cMesh));
    }
  }

  buildAirport(parent) {
    const airportCenter = new THREE.Vector3(-210, 0, 170);
    const airportWidth = 220;
    const airportLength = 300;

    // Airport Tarmac Ground
    const tarmacGeo = new THREE.PlaneGeometry(airportWidth, airportLength);
    const tarmacMat = new THREE.MeshLambertMaterial({ color: 0x31343c });
    const tarmac = new THREE.Mesh(tarmacGeo, tarmacMat);
    tarmac.rotation.x = -Math.PI / 2;
    tarmac.position.set(airportCenter.x, 0.05, airportCenter.z);
    tarmac.receiveShadow = true;
    parent.add(tarmac);

    // Runway
    const runwayGeo = new THREE.PlaneGeometry(32, 270);
    const runwayMat = this.materials.runway.clone();
    runwayMat.map = this.materials.runway.map.clone();
    runwayMat.map.repeat.set(1, 10);
    const runway = new THREE.Mesh(runwayGeo, runwayMat);
    runway.rotation.x = -Math.PI / 2;
    runway.position.set(airportCenter.x + 30, 0.08, airportCenter.z);
    runway.receiveShadow = true;
    parent.add(runway);

    // Runway Lights
    const rLamps = new THREE.Group();
    for (let rz = -130; rz <= 130; rz += 20) {
      const l1 = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.5), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      l1.position.set(airportCenter.x + 30 - 17, 0.2, airportCenter.z + rz);
      rLamps.add(l1);

      const l2 = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.5), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      l2.position.set(airportCenter.x + 30 + 17, 0.2, airportCenter.z + rz);
      rLamps.add(l2);
    }
    parent.add(rLamps);

    // Airport Terminal Building
    const termGeo = new THREE.BoxGeometry(60, 14, 40);
    const term = new THREE.Mesh(termGeo, this.materials.glassTower);
    term.position.set(airportCenter.x - 50, 7, airportCenter.z - 80);
    term.castShadow = true;
    parent.add(term);
    term.updateMatrixWorld(true);
    this.colliders.push(new THREE.Box3().setFromObject(term));

    // Control Tower
    const towerPillarGeo = new THREE.CylinderGeometry(3.5, 4.5, 32, 12);
    const towerPillar = new THREE.Mesh(towerPillarGeo, this.materials.concrete);
    towerPillar.position.set(airportCenter.x - 70, 16, airportCenter.z - 30);
    parent.add(towerPillar);
    towerPillar.updateMatrixWorld(true);

    const cabGeo = new THREE.CylinderGeometry(7, 5, 6, 12);
    const cabMat = new THREE.MeshStandardMaterial({ color: 0x112233, roughness: 0.1, metalness: 0.9 });
    const cab = new THREE.Mesh(cabGeo, cabMat);
    cab.position.set(airportCenter.x - 70, 34, airportCenter.z - 30);
    parent.add(cab);

    this.colliders.push(new THREE.Box3().setFromObject(towerPillar));

    // Airport Hangar
    const hangarGeo = new THREE.BoxGeometry(45, 16, 50);
    const hangarMat = new THREE.MeshLambertMaterial({ color: 0x48525e });
    const hangar = new THREE.Mesh(hangarGeo, hangarMat);
    hangar.position.set(airportCenter.x - 55, 8, airportCenter.z + 50);
    parent.add(hangar);
    hangar.updateMatrixWorld(true);
    this.colliders.push(new THREE.Box3().setFromObject(hangar));

    // Airplanes spawns
    this.spawnPoints.airplanes.push(
      new THREE.Vector3(airportCenter.x + 30, 0.8, airportCenter.z - 90),
      new THREE.Vector3(airportCenter.x - 20, 0.8, airportCenter.z + 40)
    );

    this.spawnPoints.cars.push(
      new THREE.Vector3(airportCenter.x - 50, 0.5, airportCenter.z - 110)
    );
  }

  buildRoads(parent) {
    const half = this.citySize / 2;
    const roadMat = this.materials.road;

    for (let coord = -half + this.blockSize; coord < half; coord += this.blockSize) {
      // Horizontal Road
      const hGeo = new THREE.PlaneGeometry(this.citySize, this.roadWidth);
      const hMat = roadMat.clone();
      hMat.map = roadMat.map.clone();
      hMat.map.repeat.set(this.citySize / 16, 1);
      const hRoad = new THREE.Mesh(hGeo, hMat);
      hRoad.rotation.x = -Math.PI / 2;
      hRoad.rotation.z = Math.PI / 2;
      hRoad.position.set(0, 0.02, coord - this.roadWidth / 2);
      hRoad.receiveShadow = true;
      parent.add(hRoad);

      // Vertical Road
      const vGeo = new THREE.PlaneGeometry(this.roadWidth, this.citySize);
      const vMat = roadMat.clone();
      vMat.map = roadMat.map.clone();
      vMat.map.repeat.set(1, this.citySize / 16);
      const vRoad = new THREE.Mesh(vGeo, vMat);
      vRoad.rotation.x = -Math.PI / 2;
      vRoad.position.set(coord - this.roadWidth / 2, 0.02, 0);
      vRoad.receiveShadow = true;
      parent.add(vRoad);

      const laneOffset = 4.0;
      for (let p = -half + 40; p < half - 40; p += 80) {
        this.trafficWaypoints.push({
          pos: new THREE.Vector3(p, 0.2, (coord - this.roadWidth / 2) + laneOffset),
          dir: new THREE.Vector3(1, 0, 0)
        });
        this.trafficWaypoints.push({
          pos: new THREE.Vector3(p, 0.2, (coord - this.roadWidth / 2) - laneOffset),
          dir: new THREE.Vector3(-1, 0, 0)
        });

        this.trafficWaypoints.push({
          pos: new THREE.Vector3((coord - this.roadWidth / 2) + laneOffset, 0.2, p),
          dir: new THREE.Vector3(0, 0, 1)
        });
        this.trafficWaypoints.push({
          pos: new THREE.Vector3((coord - this.roadWidth / 2) - laneOffset, 0.2, p),
          dir: new THREE.Vector3(0, 0, -1)
        });
      }
    }
  }

  buildStreetProps(parent) {
    const half = this.citySize / 2;

    for (let x = -half + this.blockSize; x < half; x += this.blockSize) {
      for (let z = -half + this.blockSize; z < half; z += this.blockSize) {
        if (x <= -120 && z >= 40) continue;

        const posX = x - this.roadWidth / 2;
        const posZ = z - this.roadWidth / 2;

        this.createStreetLamp(parent, posX - 9.5, posZ - 9.5);
        this.createStreetLamp(parent, posX + 9.5, posZ + 9.5);

        this.createTree(parent, posX + 9.5, posZ - 9.5);
        this.createTree(parent, posX - 9.5, posZ + 9.5);

        if (Math.random() > 0.5) {
          this.createHydrant(parent, posX - 9.5, posZ - 12.0);
        }

        if (Math.random() > 0.4) {
          this.spawnPoints.cars.push(new THREE.Vector3(posX + 4, 0.4, posZ + 20));
        }

        this.spawnPoints.npcs.push(
          new THREE.Vector3(posX - 9.5, 0.4, posZ + 15),
          new THREE.Vector3(posX + 9.5, 0.4, posZ - 15)
        );
      }
    }
  }

  createStreetLamp(parent, x, z) {
    const lampGroup = new THREE.Group();
    lampGroup.position.set(x, 0, z);

    const poleGeo = new THREE.CylinderGeometry(0.12, 0.18, 6.5, 6);
    const pole = new THREE.Mesh(poleGeo, this.materials.lampPole);
    pole.position.y = 3.25;
    lampGroup.add(pole);

    const armGeo = new THREE.BoxGeometry(1.5, 0.12, 0.12);
    const arm = new THREE.Mesh(armGeo, this.materials.lampPole);
    arm.position.set(0.6, 6.4, 0);
    lampGroup.add(arm);

    const headGeo = new THREE.ConeGeometry(0.35, 0.35, 6);
    const head = new THREE.Mesh(headGeo, this.materials.lampLight);
    head.position.set(1.3, 6.2, 0);
    head.rotation.x = Math.PI;
    lampGroup.add(head);

    parent.add(lampGroup);
  }

  createTree(parent, x, z) {
    const tree = new THREE.Group();
    tree.position.set(x, 0, z);

    const trunkGeo = new THREE.CylinderGeometry(0.25, 0.4, 4.5, 6);
    const trunk = new THREE.Mesh(trunkGeo, this.materials.treeTrunk);
    trunk.position.y = 2.25;
    tree.add(trunk);

    const folGeo = new THREE.DodecahedronGeometry(2.4, 0);
    const foliage = new THREE.Mesh(folGeo, this.materials.treeFoliage);
    foliage.position.y = 5.2;
    foliage.rotation.y = Math.random() * Math.PI;
    tree.add(foliage);

    parent.add(tree);

    // Explicit world-space bounding box for tree trunk
    const trunkBox = new THREE.Box3(
      new THREE.Vector3(x - 0.45, 0, z - 0.45),
      new THREE.Vector3(x + 0.45, 4.5, z + 0.45)
    );
    this.colliders.push(trunkBox);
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

  checkCollision(position, radius = 0.5) {
    const p = position;
    for (let i = 0; i < this.colliders.length; i++) {
      const box = this.colliders[i];
      if (
        p.x >= box.min.x - radius &&
        p.x <= box.max.x + radius &&
        p.z >= box.min.z - radius &&
        p.z <= box.max.z + radius &&
        p.y >= box.min.y &&
        p.y <= box.max.y + 1.0
      ) {
        return box;
      }
    }
    return null;
  }
}

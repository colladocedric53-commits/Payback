import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { modelLibrary } from './ModelLibrary.js';

// Deterministic Mulberry32 PRNG so the city layout is rich and reproducible
function createRNG(seed = 20261225) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Convert a geometry to clean non-indexed Float32 (position, normal, uv) for merging
function normalizeForMerge(rawGeo, matrix) {
  const geo = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
  const pos = geo.getAttribute('position');
  if (!pos) return null;

  geo.applyMatrix4(matrix);
  if (!geo.getAttribute('normal')) {
    geo.computeVertexNormals();
  }

  // Ensure uniform attribute set: position, normal, uv
  const count = geo.getAttribute('position').count;
  if (!geo.getAttribute('uv')) {
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }

  const keep = new Set(['position', 'normal', 'uv']);
  for (const attrName of Object.keys(geo.attributes)) {
    if (!keep.has(attrName)) geo.deleteAttribute(attrName);
  }

  // Ensure plain Float32Array for every attribute
  for (const attrName of ['position', 'normal', 'uv']) {
    const a = geo.getAttribute(attrName);
    if (!(a.array instanceof Float32Array) || a.normalized || a.isInterleavedBufferAttribute) {
      const arr = new Float32Array(a.count * a.itemSize);
      for (let i = 0; i < a.count; i++) {
        arr[i * a.itemSize] = a.getX(i);
        if (a.itemSize > 1) arr[i * a.itemSize + 1] = a.getY(i);
        if (a.itemSize > 2) arr[i * a.itemSize + 2] = a.getZ(i);
      }
      geo.setAttribute(attrName, new THREE.BufferAttribute(arr, a.itemSize));
    }
  }
  return geo;
}

export class CityBuilder {
  constructor(scene) {
    this.scene = scene;
    this.colliders = [];
    this.spatialGrid = new Map();
    this.gridCellSize = 50;

    this.buildings = [];
    this.roads = [];
    this.trafficLights = []; // { x, z, nsLights, ewLights }
    this.trafficPhase = 0;   // 0: NS green, 1: NS yellow, 2: EW green, 3: EW yellow
    this.trafficTimer = 0;

    this.nightGlowMaterials = [];
    this.windowEmissiveMaterials = [];
    this.lampLightMeshes = [];
    this.animatedProps = []; // Rotating radar dishes, beacons, water shimmer

    this.spawnPoints = {
      player: new THREE.Vector3(0, 0, 8),
      cars: [],        // { pos, yaw, type }
      airplanes: [],   // Vector3
      npcs: [],
      police: []
    };

    // City Dimensions (1000m x 1000m)
    this.citySize = 1000;
    this.blockSize = 100;
    this.roadWidth = 20;
    this.lotSize = 80;
    this.roadCoords = [-400, -300, -200, -100, 0, 100, 200, 300, 400];
    this.laneOffset = 4.8;

    // Navigation Graphs
    this.trafficWaypoints = [];
    this.sidewalkWaypoints = [];
    this.sidewalkSegments = [];

    this.rng = createRNG(421337);
    this.materials = {};
    this.kitMaterials = new Map();
    this.mergeBuckets = new Map(); // key -> { material, geos: [], castShadow, receiveShadow }

    this.initProceduralTextures();
  }

  rand() {
    return this.rng();
  }

  pick(arr) {
    return arr[Math.floor(this.rand() * arr.length)];
  }

  // Airport spans South-West blocks (bx <= -150, bz >= 150) => x < -110 && z > 110
  isInAirport(x, z) {
    return x < -110 && z > 110;
  }

  isParkBlock(bx, bz) {
    return (bx === 50 && bz === 50) || (bx === 150 && bz === 50);
  }

  getDistrictAt(x, z) {
    if (this.isInAirport(x, z)) return 'International Airport';
    if (x >= 10 && x <= 190 && z >= 10 && z <= 90) return 'Central Park';
    const d = Math.hypot(x, z);
    if (d < 190) return 'Downtown Core';
    if (x > 110 && z < 10) return 'Industrial Docks';
    if (z < -110 && x <= 110) return 'Midtown Neon Strip';
    return 'Suburban Heights';
  }

  // Register collider into both list and 2D spatial hash grid
  addCollider(minX, minY, minZ, maxX, maxY, maxZ, tag = 'building') {
    const box = new THREE.Box3(
      new THREE.Vector3(minX, minY, minZ),
      new THREE.Vector3(maxX, maxY, maxZ)
    );
    box.tag = tag;
    box.isTree = tag === 'tree';
    this.colliders.push(box);

    const cs = this.gridCellSize;
    const gx0 = Math.floor(minX / cs);
    const gx1 = Math.floor(maxX / cs);
    const gz0 = Math.floor(minZ / cs);
    const gz1 = Math.floor(maxZ / cs);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const key = `${gx},${gz}`;
        let list = this.spatialGrid.get(key);
        if (!list) {
          list = [];
          this.spatialGrid.set(key, list);
        }
        list.push(box);
      }
    }
    return box;
  }

  // Fast spatial-grid 3D collision check
  checkCollision(position, radius = 0.5) {
    const p = position;
    const cs = this.gridCellSize;
    const gx0 = Math.floor((p.x - radius) / cs);
    const gx1 = Math.floor((p.x + radius) / cs);
    const gz0 = Math.floor((p.z - radius) / cs);
    const gz1 = Math.floor((p.z + radius) / cs);

    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const list = this.spatialGrid.get(`${gx},${gz}`);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const box = list[i];
          if (
            p.x >= box.min.x - radius &&
            p.x <= box.max.x + radius &&
            p.z >= box.min.z - radius &&
            p.z <= box.max.z + radius &&
            p.y <= box.max.y + 0.5 &&
            p.y >= box.min.y - 1.0
          ) {
            return box;
          }
        }
      }
    }
    return null;
  }

  // Fast raycast against building colliders
  raycastColliders(ray, maxDist) {
    let bestDist = maxDist;
    let bestPoint = null;
    const tmp = new THREE.Vector3();

    // Walk cells along ray footprint (simple DDA-like bounding sweep)
    const endX = ray.origin.x + ray.direction.x * maxDist;
    const endZ = ray.origin.z + ray.direction.z * maxDist;
    const cs = this.gridCellSize;
    const minGx = Math.floor(Math.min(ray.origin.x, endX) / cs);
    const maxGx = Math.floor(Math.max(ray.origin.x, endX) / cs);
    const minGz = Math.floor(Math.min(ray.origin.z, endZ) / cs);
    const maxGz = Math.floor(Math.max(ray.origin.z, endZ) / cs);

    const tested = new Set();
    for (let gx = minGx; gx <= maxGx; gx++) {
      for (let gz = minGz; gz <= maxGz; gz++) {
        const list = this.spatialGrid.get(`${gx},${gz}`);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const box = list[i];
          if (tested.has(box)) continue;
          tested.add(box);
          if (ray.intersectBox(box, tmp)) {
            const d = ray.origin.distanceTo(tmp);
            if (d < bestDist) {
              bestDist = d;
              if (!bestPoint) bestPoint = new THREE.Vector3();
              bestPoint.copy(tmp);
            }
          }
        }
      }
    }
    return bestPoint ? { point: bestPoint, distance: bestDist } : null;
  }

  initProceduralTextures() {
    // 1. Skyscraper Glass & Lit Windows Texture (3 architectural palettes)
    const makeWindowTex = (baseHex, warmHex, coolHex, frameHex) => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 512;
      const ctx = c.getContext('2d');
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, 256, 512);

      // Horizontal floor spandrel bands
      ctx.fillStyle = frameHex;
      for (let y = 0; y < 512; y += 32) {
        ctx.fillRect(0, y, 256, 7);
      }

      const rng = createRNG(baseHex.charCodeAt(1) * 997);
      for (let y = 10; y < 512; y += 32) {
        for (let x = 8; x < 256; x += 24) {
          const r = rng();
          if (r > 0.55) {
            ctx.fillStyle = r > 0.78 ? warmHex : coolHex;
          } else {
            ctx.fillStyle = '#0d1522';
          }
          ctx.fillRect(x, y, 16, 18);
          ctx.fillStyle = 'rgba(255,255,255,0.08)';
          ctx.fillRect(x, y, 16, 5);
        }
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };

    const winTexBlue = makeWindowTex('#16263b', '#ffea94', '#7ce8ff', '#0c1624');
    const winTexWarm = makeWindowTex('#272b33', '#ffd580', '#b5d8f0', '#17191e');
    const winTexTeal = makeWindowTex('#153038', '#ffe9a6', '#56f0d8', '#0c1f24');

    // 2. Road Asphalt Texture with subtle grain & crisp markings
    const makeRoadTex = (horizontal) => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#434957';
      ctx.fillRect(0, 0, 256, 256);

      // Subtle asphalt speckle
      const rng = createRNG(horizontal ? 101 : 202);
      for (let i = 0; i < 650; i++) {
        const v = 56 + Math.floor(rng() * 28);
        ctx.fillStyle = `rgb(${v},${v + 4},${v + 10})`;
        ctx.fillRect(rng() * 256, rng() * 256, 2, 2);
      }

      if (horizontal) {
        ctx.save();
        ctx.translate(128, 128);
        ctx.rotate(Math.PI / 2);
        ctx.translate(-128, -128);
      }

      // Double solid yellow center line
      ctx.fillStyle = '#f5b841';
      ctx.fillRect(123, 0, 3.5, 256);
      ctx.fillRect(129.5, 0, 3.5, 256);

      // White dashed lane dividers (4 lanes)
      ctx.strokeStyle = 'rgba(240,245,250,0.85)';
      ctx.lineWidth = 3;
      ctx.setLineDash([22, 24]);
      ctx.beginPath();
      ctx.moveTo(64, 0); ctx.lineTo(64, 256);
      ctx.moveTo(192, 0); ctx.lineTo(192, 256);
      ctx.stroke();

      // Solid outer road edge lines
      ctx.setLineDash([]);
      ctx.fillStyle = '#d8dee9';
      ctx.fillRect(6, 0, 4, 256);
      ctx.fillRect(246, 0, 4, 256);

      if (horizontal) ctx.restore();

      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      return tex;
    };

    const roadVTex = makeRoadTex(false);
    roadVTex.repeat.set(1, 5);
    const roadHTex = makeRoadTex(true);
    roadHTex.repeat.set(5, 1);

    // 3. Intersection Texture with Zebra Crosswalks & Stop Lines
    const intCanvas = document.createElement('canvas');
    intCanvas.width = 256;
    intCanvas.height = 256;
    const iCtx = intCanvas.getContext('2d');
    iCtx.fillStyle = '#434957';
    iCtx.fillRect(0, 0, 256, 256);

    // Stop bars
    iCtx.fillStyle = '#e5e9f0';
    iCtx.fillRect(16, 36, 108, 4);
    iCtx.fillRect(132, 216, 108, 4);
    iCtx.fillRect(36, 132, 4, 108);
    iCtx.fillRect(216, 16, 4, 108);

    // Crosswalk zebra stripes
    iCtx.fillStyle = '#f8fafc';
    for (let p = 24; p < 232; p += 20) {
      iCtx.fillRect(p, 5, 11, 26);
      iCtx.fillRect(p, 225, 11, 26);
      iCtx.fillRect(5, p, 26, 11);
      iCtx.fillRect(225, p, 26, 11);
    }
    const intTex = new THREE.CanvasTexture(intCanvas);
    intTex.colorSpace = THREE.SRGBColorSpace;
    intTex.anisotropy = 4;

    // 4. Sidewalk Paving Tiles Texture
    const swCanvas = document.createElement('canvas');
    swCanvas.width = 128;
    swCanvas.height = 128;
    const swCtx = swCanvas.getContext('2d');
    swCtx.fillStyle = '#a4acb6';
    swCtx.fillRect(0, 0, 128, 128);
    swCtx.strokeStyle = '#8b939e';
    swCtx.lineWidth = 2;
    for (let p = 0; p <= 128; p += 32) {
      swCtx.beginPath(); swCtx.moveTo(p, 0); swCtx.lineTo(p, 128); swCtx.stroke();
      swCtx.beginPath(); swCtx.moveTo(0, p); swCtx.lineTo(128, p); swCtx.stroke();
    }
    const swTex = new THREE.CanvasTexture(swCanvas);
    swTex.wrapS = THREE.RepeatWrapping;
    swTex.wrapT = THREE.RepeatWrapping;
    swTex.repeat.set(16, 16);
    swTex.colorSpace = THREE.SRGBColorSpace;

    // 5. Airport Runway Texture
    const rwCanvas = document.createElement('canvas');
    rwCanvas.width = 256;
    rwCanvas.height = 512;
    const rwCtx = rwCanvas.getContext('2d');
    rwCtx.fillStyle = '#1d2028';
    rwCtx.fillRect(0, 0, 256, 512);
    // Edge stripes
    rwCtx.fillStyle = '#e5e7eb';
    rwCtx.fillRect(10, 0, 6, 512);
    rwCtx.fillRect(240, 0, 6, 512);
    // Dashed centerline
    rwCtx.strokeStyle = '#ffffff';
    rwCtx.lineWidth = 10;
    rwCtx.setLineDash([44, 34]);
    rwCtx.beginPath();
    rwCtx.moveTo(128, 0); rwCtx.lineTo(128, 512);
    rwCtx.stroke();
    // Piano key thresholds
    rwCtx.setLineDash([]);
    rwCtx.fillStyle = '#ffffff';
    for (let x = 24; x < 236; x += 22) {
      rwCtx.fillRect(x, 12, 12, 54);
      rwCtx.fillRect(x, 446, 12, 54);
    }
    rwCtx.font = 'bold 34px monospace';
    rwCtx.textAlign = 'center';
    rwCtx.fillText('09', 128, 112);
    rwCtx.fillText('27', 128, 422);
    const runwayTex = new THREE.CanvasTexture(rwCanvas);
    runwayTex.wrapS = THREE.RepeatWrapping;
    runwayTex.wrapT = THREE.RepeatWrapping;
    runwayTex.colorSpace = THREE.SRGBColorSpace;

    // 6. Helipad Texture
    const heliCanvas = document.createElement('canvas');
    heliCanvas.width = 128;
    heliCanvas.height = 128;
    const hCtx = heliCanvas.getContext('2d');
    hCtx.fillStyle = '#2c313a';
    hCtx.fillRect(0, 0, 128, 128);
    hCtx.strokeStyle = '#facc15';
    hCtx.lineWidth = 8;
    hCtx.beginPath();
    hCtx.arc(64, 64, 52, 0, Math.PI * 2);
    hCtx.stroke();
    hCtx.fillStyle = '#facc15';
    hCtx.font = 'bold 64px sans-serif';
    hCtx.textAlign = 'center';
    hCtx.textBaseline = 'middle';
    hCtx.fillText('H', 64, 66);
    const heliTex = new THREE.CanvasTexture(heliCanvas);
    heliTex.colorSpace = THREE.SRGBColorSpace;

    // 7. Neon Billboard Textures
    const makeBillboardMat = (text, bg, glow) => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 64;
      const ctx = c.getContext('2d');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 256, 64);
      ctx.strokeStyle = glow;
      ctx.lineWidth = 5;
      ctx.strokeRect(4, 4, 248, 56);
      ctx.fillStyle = glow;
      ctx.font = '900 30px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 128, 34);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.MeshBasicMaterial({ map: tex });
      return mat;
    };

    const windowMatBlue = new THREE.MeshStandardMaterial({
      map: winTexBlue,
      roughness: 0.25,
      metalness: 0.6,
      emissive: new THREE.Color(0x1a2638),
      emissiveMap: winTexBlue,
      emissiveIntensity: 0.2
    });
    const windowMatWarm = new THREE.MeshStandardMaterial({
      map: winTexWarm,
      roughness: 0.35,
      metalness: 0.35,
      emissive: new THREE.Color(0x2d2415),
      emissiveMap: winTexWarm,
      emissiveIntensity: 0.2
    });
    const windowMatTeal = new THREE.MeshStandardMaterial({
      map: winTexTeal,
      roughness: 0.2,
      metalness: 0.7,
      emissive: new THREE.Color(0x102c30),
      emissiveMap: winTexTeal,
      emissiveIntensity: 0.2
    });
    this.windowEmissiveMaterials.push(windowMatBlue, windowMatWarm, windowMatTeal);

    this.materials = {
      winBlue: windowMatBlue,
      winWarm: windowMatWarm,
      winTeal: windowMatTeal,
      concrete: new THREE.MeshLambertMaterial({ color: 0x8f97a3 }),
      darkMetal: new THREE.MeshLambertMaterial({ color: 0x262c36 }),
      glassTower: new THREE.MeshStandardMaterial({
        color: 0x1a3752,
        roughness: 0.14,
        metalness: 0.8
      }),
      darkRoof: new THREE.MeshLambertMaterial({ color: 0x1d2028 }),
      helipad: new THREE.MeshLambertMaterial({ map: heliTex }),
      roadV: new THREE.MeshLambertMaterial({ map: roadVTex }),
      roadH: new THREE.MeshLambertMaterial({ map: roadHTex }),
      intersection: new THREE.MeshLambertMaterial({ map: intTex }),
      runway: new THREE.MeshLambertMaterial({ map: runwayTex }),
      sidewalk: new THREE.MeshLambertMaterial({ map: swTex }),
      parkGrass: new THREE.MeshLambertMaterial({ color: 0x467c32 }),
      lawnGrass: new THREE.MeshLambertMaterial({ color: 0x4d8438 }),
      parkPath: new THREE.MeshLambertMaterial({ color: 0xc2b9a5 }),
      water: new THREE.MeshStandardMaterial({
        color: 0x1c7ed6,
        roughness: 0.12,
        metalness: 0.55
      }),
      ocean: new THREE.MeshStandardMaterial({
        color: 0x124e78,
        roughness: 0.22,
        metalness: 0.45
      }),
      treeFoliage: new THREE.MeshLambertMaterial({ color: 0x2a6a2e }),
      treeTrunk: new THREE.MeshLambertMaterial({ color: 0x52361c }),
      lampPole: new THREE.MeshLambertMaterial({ color: 0x2a303a }),
      lampBulb: new THREE.MeshBasicMaterial({ color: 0xfff3b0 }),
      benchWood: new THREE.MeshLambertMaterial({ color: 0x7c4a26 }),
      billboards: [
        makeBillboardMat('PAYBACK PLAZA', '#0d1324', '#00e5ff'),
        makeBillboardMat('NEON ARCADE', '#1b0b24', '#ff2a85'),
        makeBillboardMat('24/7 DINER', '#22140a', '#ffd43b'),
        makeBillboardMat('APEX MOTORS', '#190c0c', '#ff4d4f'),
        makeBillboardMat('SKYLINE HOTEL', '#0b1c26', '#38ef7d'),
        makeBillboardMat('METRO CLUB', '#140c29', '#b197fc')
      ]
    };
    this.nightGlowMaterials.push(this.materials.lampBulb);
  }

  // Extract a shared canonical material for a Kenney kit so every building in that kit merges into 1 draw call!
  getKitMaterial(kitPrefix, sampleModelName) {
    if (this.kitMaterials.has(kitPrefix)) return this.kitMaterials.get(kitPrefix);
    const entry = modelLibrary.cache.get(sampleModelName);
    if (!entry) return null;
    let found = null;
    entry.scene.traverse((child) => {
      if (!found && child.isMesh && child.material) {
        const src = Array.isArray(child.material) ? child.material[0] : child.material;
        found = src.clone();
        if (found.roughness !== undefined) found.roughness = Math.max(found.roughness, 0.72);
        if (found.metalness !== undefined) found.metalness = Math.min(found.metalness, 0.12);
      }
    });
    if (found) this.kitMaterials.set(kitPrefix, found);
    return found;
  }

  // Queue a Kenney model instance into a merged static geometry bucket (1 draw call per kit!)
  placeMergedModel(modelName, kitPrefix, opts, posX, posY, posZ, castShadow = true) {
    const inst = modelLibrary.instance(modelName, { ...opts, shadows: castShadow });
    if (!inst) return null;

    inst.position.set(posX, posY, posZ);
    inst.updateMatrixWorld(true);

    const bbox = new THREE.Box3().setFromObject(inst);
    const mat = this.getKitMaterial(kitPrefix, modelName);

    if (mat) {
      const bucketKey = `${kitPrefix}_${castShadow ? 'cs' : 'ns'}`;
      let bucket = this.mergeBuckets.get(bucketKey);
      if (!bucket) {
        bucket = { material: mat, geos: [], castShadow, receiveShadow: true };
        this.mergeBuckets.set(bucketKey, bucket);
      }
      inst.traverse((child) => {
        if (child.isMesh && child.geometry) {
          const g = normalizeForMerge(child.geometry, child.matrixWorld);
          if (g) bucket.geos.push(g);
        }
      });
      return { bbox, merged: true };
    }

    return { bbox, group: inst, merged: false };
  }

  flushMergedBuckets(parent) {
    for (const [, bucket] of this.mergeBuckets) {
      if (!bucket.geos.length) continue;
      try {
        const merged = mergeGeometries(bucket.geos, false);
        bucket.geos.forEach((g) => g.dispose());
        if (merged) {
          const mesh = new THREE.Mesh(merged, bucket.material);
          mesh.castShadow = bucket.castShadow;
          mesh.receiveShadow = bucket.receiveShadow;
          parent.add(mesh);
          this.buildings.push(mesh);
        }
      } catch (err) {
        console.warn('Static mesh merge fallback:', err);
      }
    }
    this.mergeBuckets.clear();
  }

  buildCity() {
    const group = new THREE.Group();
    group.name = 'City';

    // 1. Surrounding Ocean & Base City Island Slab
    const oceanGeo = new THREE.PlaneGeometry(3400, 3400);
    const ocean = new THREE.Mesh(oceanGeo, this.materials.ocean);
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.y = -2.2;
    group.add(ocean);

    const groundGeo = new THREE.PlaneGeometry(this.citySize + 24, this.citySize + 24);
    const ground = new THREE.Mesh(groundGeo, this.materials.lawnGrass);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.06;
    ground.receiveShadow = true;
    group.add(ground);

    // 2. City Seawall Perimeter
    this.buildPerimeter(group);

    // 3. Road Network (Cleanly respects Airport Perimeter — zero road overlap!)
    this.buildRoads(group);

    // 4. Build City Blocks across 6 districts
    const half = this.citySize / 2;
    for (let bx = -half + this.blockSize / 2; bx < half; bx += this.blockSize) {
      for (let bz = -half + this.blockSize / 2; bz < half; bz += this.blockSize) {
        if (bx <= -150 && bz >= 150) continue; // Dedicated to International Airport
        this.buildCityBlock(group, bx, bz);
      }
    }

    // 5. International Airport (South-West sector)
    this.buildAirport(group);

    // 6. Flush all batched Kenney building/prop geometries into ultra-fast draw calls
    this.flushMergedBuckets(group);

    this.scene.add(group);
    return group;
  }

  buildPerimeter(parent) {
    const size = this.citySize;
    const borderThickness = 14;
    const height = 4.2;
    const wallMat = new THREE.MeshLambertMaterial({ color: 0x3b4252 });
    const railMat = new THREE.MeshLambertMaterial({ color: 0xe5e9f0 });

    const createWall = (w, d, px, pz) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, height, d), wallMat);
      mesh.position.set(px, height / 2 - 1.5, pz);
      parent.add(mesh);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(w, 0.45, d + 0.4), railMat);
      cap.position.set(px, height - 1.3, pz);
      parent.add(cap);

      this.addCollider(px - w / 2, 0, pz - d / 2, px + w / 2, height + 2, pz + d / 2, 'wall');
    };

    createWall(size + borderThickness * 2, borderThickness, 0, size / 2 + borderThickness / 2);
    createWall(size + borderThickness * 2, borderThickness, 0, -size / 2 - borderThickness / 2);
    createWall(borderThickness, size, size / 2 + borderThickness / 2, 0);
    createWall(borderThickness, size, -size / 2 - borderThickness / 2, 0);
  }

  // Helper: check if road segment midpoint is inside airport cutout
  isRoadSegmentInAirport(x, z) {
    return x < -105 && z > 105;
  }

  buildRoads(parent) {
    const half = this.citySize / 2;
    const segLen = this.blockSize - this.roadWidth; // 80m between intersections

    // Build discrete road segments between intersections (skips airport tarmac cleanly!)
    const hRoadGeos = [];
    const vRoadGeos = [];
    const intGeos = [];
    const hSegGeo = new THREE.PlaneGeometry(segLen, this.roadWidth);
    hSegGeo.rotateX(-Math.PI / 2);
    // Repeat UVs for 80m length (4 repeats of 20m tile)
    const hUv = hSegGeo.getAttribute('uv');
    for (let i = 0; i < hUv.count; i++) hUv.setX(i, hUv.getX(i) * 4);

    const vSegGeo = new THREE.PlaneGeometry(this.roadWidth, segLen);
    vSegGeo.rotateX(-Math.PI / 2);
    const vUv = vSegGeo.getAttribute('uv');
    for (let i = 0; i < vUv.count; i++) vUv.setY(i, vUv.getY(i) * 4);

    const intBaseGeo = new THREE.PlaneGeometry(this.roadWidth, this.roadWidth);
    intBaseGeo.rotateX(-Math.PI / 2);

    // Override shared road texture repeat to 1x1 since UVs carry tiling
    this.materials.roadH.map.repeat.set(1, 1);
    this.materials.roadV.map.repeat.set(1, 1);

    const m = new THREE.Matrix4();

    // Horizontal segments along each z = r
    for (const r of this.roadCoords) {
      for (let cx = -half + 50; cx < half; cx += this.blockSize) {
        if (this.isRoadSegmentInAirport(cx, r)) continue;
        m.makeTranslation(cx, 0.02, r);
        const g = hSegGeo.clone();
        g.applyMatrix4(m);
        hRoadGeos.push(g);

        // Right-hand lanes: +X uses z = r + laneOffset, -X uses z = r - laneOffset
        this.trafficWaypoints.push(
          { pos: new THREE.Vector3(cx, 0, r + this.laneOffset), dir: new THREE.Vector3(1, 0, 0), axis: 'x', coord: r },
          { pos: new THREE.Vector3(cx, 0, r - this.laneOffset), dir: new THREE.Vector3(-1, 0, 0), axis: 'x', coord: r }
        );
      }

      // Vertical segments along each x = r
      for (let cz = -half + 50; cz < half; cz += this.blockSize) {
        if (this.isRoadSegmentInAirport(r, cz)) continue;
        m.makeTranslation(r, 0.02, cz);
        const g = vSegGeo.clone();
        g.applyMatrix4(m);
        vRoadGeos.push(g);

        // Right-hand lanes: +Z uses x = r - laneOffset, -Z uses x = r + laneOffset
        this.trafficWaypoints.push(
          { pos: new THREE.Vector3(r - this.laneOffset, 0, cz), dir: new THREE.Vector3(0, 0, 1), axis: 'z', coord: r },
          { pos: new THREE.Vector3(r + this.laneOffset, 0, cz), dir: new THREE.Vector3(0, 0, -1), axis: 'z', coord: r }
        );
      }

      // Intersections
      for (const c of this.roadCoords) {
        if (this.isRoadSegmentInAirport(c, r)) continue;
        m.makeTranslation(c, 0.03, r);
        const g = intBaseGeo.clone();
        g.applyMatrix4(m);
        intGeos.push(g);

        // Place live cycling traffic lights at central & midtown intersections
        if (Math.abs(c) <= 300 && Math.abs(r) <= 300 && (Math.abs(c) + Math.abs(r)) % 200 === 0) {
          this.createIntersectionSignals(parent, c, r);
        }
      }
    }

    hSegGeo.dispose();
    vSegGeo.dispose();
    intBaseGeo.dispose();

    const addRoadBatch = (geos, mat) => {
      if (!geos.length) return;
      const merged = mergeGeometries(geos, false);
      geos.forEach((g) => g.dispose());
      const mesh = new THREE.Mesh(merged, mat);
      mesh.receiveShadow = true;
      parent.add(mesh);
      this.roads.push(mesh);
    };

    addRoadBatch(hRoadGeos, this.materials.roadH);
    addRoadBatch(vRoadGeos, this.materials.roadV);
    addRoadBatch(intGeos, this.materials.intersection);
  }

  createIntersectionSignals(parent, ix, iz) {
    const cornerOff = this.roadWidth / 2 + 1.4;
    const nsLights = [];
    const ewLights = [];

    const corners = [
      { dx: cornerOff, dz: cornerOff, yaw: Math.PI, axis: 'ns' },
      { dx: -cornerOff, dz: -cornerOff, yaw: 0, axis: 'ns' },
      { dx: cornerOff, dz: -cornerOff, yaw: -Math.PI / 2, axis: 'ew' },
      { dx: -cornerOff, dz: cornerOff, yaw: Math.PI / 2, axis: 'ew' }
    ];

    corners.forEach((co) => {
      const px = ix + co.dx;
      const pz = iz + co.dz;
      if (this.isInAirport(px, pz)) return;

      const poleGroup = new THREE.Group();
      poleGroup.position.set(px, 0.22, pz);
      poleGroup.rotation.y = co.yaw;

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 5.2, 6), this.materials.lampPole);
      pole.position.y = 2.6;
      poleGroup.add(pole);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 2.2), this.materials.lampPole);
      arm.position.set(0, 5.05, 1.0);
      poleGroup.add(arm);

      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.96, 0.28), this.materials.darkMetal);
      housing.position.set(0, 4.7, 1.85);
      poleGroup.add(housing);

      const redMat = new THREE.MeshBasicMaterial({ color: 0x330000 });
      const yellowMat = new THREE.MeshBasicMaterial({ color: 0x332200 });
      const greenMat = new THREE.MeshBasicMaterial({ color: 0x00ff66 });

      const mkBulb = (y, mat) => {
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.32), mat);
        b.position.set(0, 4.7 + y, 1.85);
        poleGroup.add(b);
      };
      mkBulb(0.28, redMat);
      mkBulb(0, yellowMat);
      mkBulb(-0.28, greenMat);

      parent.add(poleGroup);
      const entry = { redMat, yellowMat, greenMat };
      if (co.axis === 'ns') nsLights.push(entry);
      else ewLights.push(entry);
    });

    this.trafficLights.push({ x: ix, z: iz, nsLights, ewLights });
  }

  // Called every frame from Game.js to cycle traffic lights & animate beacons/radar
  update(dt, nightFactor = 0) {
    // 1. Traffic light cycle: 11s green, 2.5s yellow, 11s green, 2.5s yellow
    const durations = [11.0, 2.5, 11.0, 2.5];
    this.trafficTimer += dt;
    if (this.trafficTimer >= durations[this.trafficPhase]) {
      this.trafficTimer = 0;
      this.trafficPhase = (this.trafficPhase + 1) % 4;
      this.syncTrafficLightColors();
    }

    // 2. Animated city props (airport radar, rooftop beacons)
    for (let i = 0; i < this.animatedProps.length; i++) {
      const item = this.animatedProps[i];
      if (item.type === 'spin') {
        item.mesh.rotation.y += item.speed * dt;
      } else if (item.type === 'blink') {
        item.t = (item.t || 0) + dt * item.speed;
        const on = Math.sin(item.t) > 0;
        item.mesh.material.color.setHex(on ? 0xff2222 : 0x3a0808);
      }
    }

    // 3. Night glow on skyscraper windows & streetlamp bulbs
    const winEmissive = 0.14 + nightFactor * 0.85;
    for (let i = 0; i < this.windowEmissiveMaterials.length; i++) {
      this.windowEmissiveMaterials[i].emissiveIntensity = winEmissive;
    }
    if (this.materials.lampBulb) {
      this.materials.lampBulb.color.setHex(nightFactor > 0.35 ? 0xffe680 : 0xd8dce3);
    }
  }

  syncTrafficLightColors() {
    const phase = this.trafficPhase;
    // phase 0: NS green, EW red
    // phase 1: NS yellow, EW red
    // phase 2: NS red, EW green
    // phase 3: NS red, EW yellow
    for (let i = 0; i < this.trafficLights.length; i++) {
      const tl = this.trafficLights[i];
      tl.nsLights.forEach((l) => {
        l.greenMat.color.setHex(phase === 0 ? 0x00ff66 : 0x062410);
        l.yellowMat.color.setHex(phase === 1 ? 0xffcc00 : 0x261d00);
        l.redMat.color.setHex(phase >= 2 ? 0xff2222 : 0x2a0606);
      });
      tl.ewLights.forEach((l) => {
        l.greenMat.color.setHex(phase === 2 ? 0x00ff66 : 0x062410);
        l.yellowMat.color.setHex(phase === 3 ? 0xffcc00 : 0x261d00);
        l.redMat.color.setHex(phase <= 1 ? 0xff2222 : 0x2a0606);
      });
    }
  }

  // Returns true if traffic moving along `axis` ('x' = EW, 'z' = NS) faces a red/yellow light
  isLightRedForAxis(axis) {
    if (axis === 'z') return this.trafficPhase >= 1; // NS stops on yellow & red
    return this.trafficPhase === 0 || this.trafficPhase === 1 || this.trafficPhase === 3;
  }

  buildCityBlock(parent, bx, bz) {
    const isPark = this.isParkBlock(bx, bz);

    // Sidewalk Base (batched into 1 merged draw call!)
    this.queueMergedPrimitive(
      'sidewalks',
      this.materials.sidewalk,
      new THREE.BoxGeometry(this.lotSize, 0.22, this.lotSize),
      new THREE.Matrix4().makeTranslation(bx, 0.11, bz),
      false
    );

    // Pedestrian Sidewalk Loop Waypoints (around the 37.5m outer sidewalk ring)
    const swEdge = this.lotSize / 2 - 2.6;
    const corners = [
      new THREE.Vector3(bx - swEdge, 0.22, bz - swEdge),
      new THREE.Vector3(bx + swEdge, 0.22, bz - swEdge),
      new THREE.Vector3(bx + swEdge, 0.22, bz + swEdge),
      new THREE.Vector3(bx - swEdge, 0.22, bz + swEdge)
    ];
    corners.forEach((c) => this.sidewalkWaypoints.push(c));
    for (let i = 0; i < 4; i++) {
      this.sidewalkSegments.push({ a: corners[i], b: corners[(i + 1) % 4] });
    }

    // Street Furniture on sidewalk corners (strictly inside sidewalk)
    const propDist = this.lotSize / 2 - 2.9;
    this.createStreetLamp(parent, bx - propDist, bz - propDist, Math.PI / 4);
    this.createStreetLamp(parent, bx + propDist, bz + propDist, -3 * Math.PI / 4);

    if (!isPark) {
      this.placeTree(parent, bx + propDist, bz - propDist, true);
      this.placeTree(parent, bx - propDist, bz + propDist, false);
      if (this.rand() > 0.55) {
        this.createHydrant(parent, bx - propDist, bz + 8);
      }
      if (this.rand() > 0.6 && modelLibrary.has('prop_sign_stop')) {
        const stop = modelLibrary.instance('prop_sign_stop', { height: 2.5, yaw: Math.PI });
        if (stop) {
          stop.position.set(bx - propDist, 0.22, bz + propDist - 4);
          parent.add(stop);
        }
      }
    }

    // District Architecture
    const distFromCenter = Math.hypot(bx, bz);
    if (isPark) {
      this.buildParkBlock(parent, bx, bz);
    } else if (distFromCenter < 185) {
      this.buildDowntownBlock(parent, bx, bz);
    } else if (bx > 110 && bz < 10) {
      this.buildIndustrialBlock(parent, bx, bz);
    } else if (bz < -110 && bx <= 110) {
      this.buildCommercialBlock(parent, bx, bz);
    } else {
      this.buildResidentialBlock(parent, bx, bz);
    }
  }

  // ==================== DISTRICT 1: CENTRAL PARK ====================
  buildParkBlock(parent, bx, bz) {
    // Lush lawn inset inside the sidewalk border
    const lawn = new THREE.Mesh(
      new THREE.BoxGeometry(this.lotSize - 10, 0.08, this.lotSize - 10),
      this.materials.parkGrass
    );
    lawn.position.set(bx, 0.24, bz);
    lawn.receiveShadow = true;
    parent.add(lawn);

    // Cross walking paths
    const path1 = new THREE.Mesh(new THREE.BoxGeometry(this.lotSize - 8, 0.1, 6), this.materials.parkPath);
    path1.position.set(bx, 0.26, bz);
    path1.receiveShadow = true;
    parent.add(path1);

    const path2 = new THREE.Mesh(new THREE.BoxGeometry(6, 0.1, this.lotSize - 8), this.materials.parkPath);
    path2.position.set(bx, 0.26, bz);
    path2.receiveShadow = true;
    parent.add(path2);

    // Central Plaza & Fountain (block 50,50) or Pond (block 150,50)
    const plaza = new THREE.Mesh(new THREE.CylinderGeometry(13, 13.5, 0.14, 24), this.materials.sidewalk);
    plaza.position.set(bx, 0.27, bz);
    plaza.receiveShadow = true;
    parent.add(plaza);

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.6, 0.9, 20), this.materials.concrete);
    rim.position.set(bx, 0.65, bz);
    parent.add(rim);

    const water = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 6.5, 0.75, 20), this.materials.water);
    water.position.set(bx, 0.78, bz);
    parent.add(water);

    if (bx === 50) {
      // Sculpted tiered fountain centerpiece
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.4, 3.6, 12), this.materials.concrete);
      pillar.position.set(bx, 2.2, bz);
      parent.add(pillar);
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 1.6, 0.6, 16), this.materials.concrete);
      bowl.position.set(bx, 3.8, bz);
      parent.add(bowl);
      const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.7, 2.4, 10), this.materials.water);
      jet.position.set(bx, 5.0, bz);
      parent.add(jet);
    }

    this.addCollider(bx - 7.4, 0, bz - 7.4, bx + 7.4, 2.5, bz + 7.4, 'fountain');

    // Park Benches around the plaza
    [0, Math.PI / 2, Math.PI, -Math.PI / 2].forEach((ang) => {
      const bGroup = new THREE.Group();
      const bx2 = bx + Math.cos(ang + Math.PI / 4) * 10.5;
      const bz2 = bz + Math.sin(ang + Math.PI / 4) * 10.5;
      bGroup.position.set(bx2, 0.34, bz2);
      bGroup.rotation.y = -(ang + Math.PI / 4) + Math.PI / 2;
      const seat = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.14, 0.7), this.materials.benchWood);
      seat.position.y = 0.45;
      bGroup.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.55, 0.12), this.materials.benchWood);
      back.position.set(0, 0.78, -0.3);
      bGroup.add(back);
      parent.add(bGroup);
    });

    // Trees & Planters across all 4 quadrants of the park
    const quadrants = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
    quadrants.forEach(([qx, qz]) => {
      this.placeTree(parent, bx + qx * 18, bz + qz * 18, true);
      this.placeTree(parent, bx + qx * 27, bz + qz * 14, false);
      this.placeTree(parent, bx + qx * 14, bz + qz * 27, false);
      if (modelLibrary.has('k_sub_planter')) {
        this.placeMergedModel('k_sub_planter', 'k_sub', { height: 1.2 }, bx + qx * 10, 0.28, bz + qz * 22, false);
      }
    });

    // Add extra pedestrian waypoints inside the park so citizens stroll around the fountain!
    this.sidewalkWaypoints.push(
      new THREE.Vector3(bx + 11, 0.3, bz),
      new THREE.Vector3(bx - 11, 0.3, bz),
      new THREE.Vector3(bx, 0.3, bz + 11),
      new THREE.Vector3(bx, 0.3, bz - 11)
    );
  }

  // ==================== DISTRICT 2: DOWNTOWN FINANCIAL CORE ====================
  buildDowntownBlock(parent, bx, bz) {
    const skyscrapers = modelLibrary.list('k_com_building_skyscraper_');
    const style = Math.floor(this.rand() * 4);

    if (style <= 1 && skyscrapers.length > 0) {
      // Cluster of 2-4 detailed Kenney skyscrapers on a downtown plaza!
      const layout = style === 0
        ? [
            { dx: -16, dz: -16, w: 28, h: 68 + this.rand() * 34 },
            { dx: 16, dz: -16, w: 26, h: 48 + this.rand() * 28 },
            { dx: -16, dz: 16, w: 26, h: 52 + this.rand() * 26 },
            { dx: 16, dz: 16, w: 28, h: 60 + this.rand() * 38 }
          ]
        : [
            { dx: 0, dz: -10, w: 46, h: 86 + this.rand() * 40 },
            { dx: -18, dz: 20, w: 24, h: 36 + this.rand() * 18 },
            { dx: 18, dz: 20, w: 24, h: 40 + this.rand() * 22 }
          ];

      layout.forEach((slot) => {
        const model = this.pick(skyscrapers);
        const placed = this.placeMergedModel(
          model,
          'k_com',
          { width: slot.w, depth: slot.w, height: slot.h, yaw: this.randomYaw() },
          bx + slot.dx,
          0.22,
          bz + slot.dz,
          true
        );
        if (placed) {
          if (placed.group) parent.add(placed.group);
          const b = placed.bbox;
          this.addCollider(b.min.x, 0, b.min.z, b.max.x, b.max.y, b.max.z, 'building');
          if (b.max.y > 55 && this.rand() > 0.45) {
            this.addAntenna(parent, (b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2, b.max.y, 12 + this.rand() * 10);
          }
        }
      });

      // Add a cool billboard on one facade
      if (this.rand() > 0.35) {
        const sign = new THREE.Mesh(new THREE.BoxGeometry(16, 4.2, 0.6), this.pick(this.materials.billboards));
        sign.position.set(bx, 18, bz + 33);
        parent.add(sign);
      }
      return;
    }

    // Architectural Glass & Steel Landmark Skyscrapers (Stepped Art-Deco or Twin Towers with Helipad)
    const size = 56;
    const winMat = this.pick([this.materials.winBlue, this.materials.winWarm, this.materials.winTeal]);
    if (style === 2) {
      const h1 = 44 + this.rand() * 24;
      const h2 = 24 + this.rand() * 18;
      const h3 = 14 + this.rand() * 12;
      this.addTowerBox(parent, bx, bz, size, h1, 0, winMat);
      this.addTowerBox(parent, bx, bz, size * 0.72, h2, h1, winMat);
      this.addTowerBox(parent, bx, bz, size * 0.46, h3, h1 + h2, winMat);
      this.addHelipad(parent, bx, bz, size * 0.42, h1 + h2 + h3 + 0.3);
      this.addAntenna(parent, bx + size * 0.14, bz - size * 0.14, h1 + h2 + h3, 16);
    } else {
      const hA = 54 + this.rand() * 38;
      const hB = hA * (0.68 + this.rand() * 0.25);
      const off = 15;
      const sub = 26;
      this.addTowerBox(parent, bx - off, bz - 4, sub, hA, 0, winMat);
      this.addTowerBox(parent, bx + off, bz + 4, sub, hB, 0, winMat);

      const bridgeH = Math.min(hA, hB) * 0.62;
      const bridge = new THREE.Mesh(
        new THREE.BoxGeometry(off * 2, 4.0, 10),
        this.materials.glassTower
      );
      bridge.position.set(bx, bridgeH, bz);
      parent.add(bridge);
      this.addAntenna(parent, bx - off, bz - 4, hA, 15);
      this.addHelipad(parent, bx + off, bz + 4, sub * 0.85, hB + 0.3);
    }
  }

  addTowerBox(parent, cx, cz, size, height, baseY, winMat) {
    const materials = [
      winMat, winMat,
      this.materials.darkRoof, this.materials.darkRoof,
      winMat, winMat
    ];
    const geo = new THREE.BoxGeometry(size, height, size);
    // Scale wall UVs proportionally to tower dimensions so windows never stretch!
    const uv = geo.getAttribute('uv');
    const uRep = Math.max(1, Math.round(size / 14));
    const vRep = Math.max(1, Math.round(height / 18));
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * uRep, uv.getY(i) * vRep);
    }

    const tower = new THREE.Mesh(geo, materials);
    tower.position.set(cx, baseY + height / 2 + 0.22, cz);
    tower.castShadow = true;
    tower.receiveShadow = true;
    parent.add(tower);
    this.buildings.push(tower);

    // Metallic parapet trim at roof edge
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(size + 0.8, 1.0, size + 0.8),
      this.materials.darkMetal
    );
    trim.position.set(cx, baseY + height + 0.5, cz);
    parent.add(trim);

    this.addCollider(cx - size / 2, 0, cz - size / 2, cx + size / 2, baseY + height + 0.5, cz + size / 2, 'building');
    return tower;
  }

  addHelipad(parent, cx, cz, size, topY) {
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(size, size), this.materials.helipad);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(cx, topY, cz);
    parent.add(pad);
  }

  addAntenna(parent, cx, cz, baseY, spireHeight) {
    const spire = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.75, spireHeight, 6),
      this.materials.lampPole
    );
    spire.position.set(cx, baseY + spireHeight / 2, cz);
    parent.add(spire);

    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.65, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xff2222 })
    );
    beacon.position.set(cx, baseY + spireHeight + 0.6, cz);
    parent.add(beacon);
    this.animatedProps.push({ type: 'blink', mesh: beacon, speed: 3.5 + this.rand() * 2, t: this.rand() * 6 });
  }

  // ==================== DISTRICT 3: MIDTOWN COMMERCIAL & NEON STRIP ====================
  buildCommercialBlock(parent, bx, bz) {
    const kCom = modelLibrary.list('k_com_building_').filter((n) => !n.includes('skyscraper'));
    const qCom = ['bldg_4story', 'bldg_6story', 'bldg_3story_balcony', 'bldg_3story_slim'].filter((n) => modelLibrary.has(n));

    // 4-slot urban retail block with alleyways and cafe parasols
    const slots = [
      { dx: -17, dz: -17 },
      { dx: 17, dz: -17 },
      { dx: -17, dz: 17 },
      { dx: 17, dz: 17 }
    ];

    slots.forEach((slot, idx) => {
      // Leave one slot occasionally as a paved parking lot with a parked car!
      if (idx === 3 && this.rand() > 0.62) {
        const lot = new THREE.Mesh(new THREE.PlaneGeometry(28, 28), this.materials.darkRoof);
        lot.rotation.x = -Math.PI / 2;
        lot.position.set(bx + slot.dx, 0.24, bz + slot.dz);
        parent.add(lot);
        this.spawnPoints.cars.push({
          pos: new THREE.Vector3(bx + slot.dx, 0, bz + slot.dz),
          yaw: this.randomYaw(),
          type: this.pick(['sports', 'sport_sedan', 'hatch_sport', 'taxi', 'suv', 'luxury'])
        });
        return;
      }

      const useKenney = kCom.length > 0 && (this.rand() > 0.25 || qCom.length === 0);
      let bbox = null;
      if (useKenney) {
        const name = this.pick(kCom);
        const placed = this.placeMergedModel(
          name,
          'k_com',
          { width: 28, depth: 28, height: 32, yaw: this.randomYaw() },
          bx + slot.dx,
          0.22,
          bz + slot.dz,
          true
        );
        if (placed) {
          if (placed.group) parent.add(placed.group);
          bbox = placed.bbox;
        }
      } else if (qCom.length > 0) {
        const name = this.pick(qCom);
        const inst = modelLibrary.instance(name, { width: 27, depth: 27, height: 30, yaw: this.randomYaw() });
        if (inst) {
          inst.position.set(bx + slot.dx, 0.22, bz + slot.dz);
          parent.add(inst);
          bbox = new THREE.Box3().setFromObject(inst);
        }
      }

      if (bbox) {
        this.addCollider(bbox.min.x, 0, bbox.min.z, bbox.max.x, bbox.max.y, bbox.max.z, 'building');
        // Rooftop glowing neon billboard
        if (idx < 2 && this.rand() > 0.45) {
          const sign = new THREE.Mesh(
            new THREE.BoxGeometry(14, 3.6, 0.6),
            this.pick(this.materials.billboards)
          );
          sign.position.set(bx + slot.dx, bbox.max.y + 2.0, bz + slot.dz);
          sign.rotation.y = (idx % 2) * (Math.PI / 2);
          parent.add(sign);
        }
      }
    });

    // Sidewalk cafe parasols
    if (modelLibrary.has('k_com_detail_parasol_a') && this.rand() > 0.45) {
      this.placeMergedModel('k_com_detail_parasol_a', 'k_com', { height: 2.8 }, bx, 0.22, bz + 33, false);
      this.placeMergedModel('k_com_detail_parasol_a', 'k_com', { height: 2.8 }, bx + 5, 0.22, bz + 33, false);
    }
  }

  // ==================== DISTRICT 4: INDUSTRIAL & HARBOR DOCKS ====================
  buildIndustrialBlock(parent, bx, bz) {
    const kInd = modelLibrary.list('k_ind_building_');
    const chimneys = modelLibrary.list('k_ind_chimney_');

    // Main factory/warehouse complex (2 large structures)
    const slots = [
      { dx: -15, dz: -12, w: 34, d: 34, h: 24 },
      { dx: 18, dz: -12, w: 30, d: 34, h: 22 }
    ];

    slots.forEach((slot) => {
      let bbox = null;
      if (kInd.length > 0) {
        const placed = this.placeMergedModel(
          this.pick(kInd),
          'k_ind',
          { width: slot.w, depth: slot.d, height: slot.h, yaw: this.randomYaw() },
          bx + slot.dx,
          0.22,
          bz + slot.dz,
          true
        );
        if (placed) {
          if (placed.group) parent.add(placed.group);
          bbox = placed.bbox;
        }
      } else {
        const mesh = new THREE.Mesh(
          new THREE.BoxGeometry(slot.w - 4, 14, slot.d - 4),
          new THREE.MeshLambertMaterial({ color: 0x4b5563 })
        );
        mesh.position.set(bx + slot.dx, 7.22, bz + slot.dz);
        mesh.castShadow = true;
        parent.add(mesh);
        bbox = new THREE.Box3().setFromObject(mesh);
      }
      if (bbox) {
        this.addCollider(bbox.min.x, 0, bbox.min.z, bbox.max.x, bbox.max.y, bbox.max.z, 'building');
      }
    });

    // Smokestack chimney + Industrial Storage Tanks
    if (chimneys.length > 0) {
      const ch = this.placeMergedModel(this.pick(chimneys), 'k_ind', { height: 28 }, bx - 26, 0.22, bz + 16, true);
      if (ch) this.addCollider(ch.bbox.min.x, 0, ch.bbox.min.z, ch.bbox.max.x, ch.bbox.max.y, ch.bbox.max.z, 'building');
    }
    if (modelLibrary.has('k_ind_detail_tank')) {
      for (let t = 0; t < 2; t++) {
        const tk = this.placeMergedModel('k_ind_detail_tank', 'k_ind', { height: 6.5 }, bx - 12 + t * 11, 0.22, bz + 20, true);
        if (tk) this.addCollider(tk.bbox.min.x, 0, tk.bbox.min.z, tk.bbox.max.x, tk.bbox.max.y, tk.bbox.max.z, 'building');
      }
    }

    // Shipping Container Yard (with accurate colliders!)
    const containerColors = [0xc62828, 0x1565c0, 0xf9a825, 0x2e7d32, 0xd84315];
    for (let i = 0; i < 3; i++) {
      const cx = bx + 12 + i * 7.6;
      const cz = bz + 20;
      const stacked = i === 1;
      const cGeo = new THREE.BoxGeometry(6.2, 3.0, 14.0);
      const cMesh = new THREE.Mesh(cGeo, new THREE.MeshLambertMaterial({ color: this.pick(containerColors) }));
      cMesh.position.set(cx, 1.72, cz);
      cMesh.castShadow = true;
      parent.add(cMesh);

      if (stacked) {
        const cTop = new THREE.Mesh(cGeo, new THREE.MeshLambertMaterial({ color: this.pick(containerColors) }));
        cTop.position.set(cx, 4.72, cz);
        cTop.castShadow = true;
        parent.add(cTop);
      }
      this.addCollider(cx - 3.1, 0, cz - 7.0, cx + 3.1, stacked ? 6.4 : 3.4, cz + 7.0, 'container');
    }

    // Traffic cones & cargo crates
    if (modelLibrary.has('k_car_cone')) {
      this.placeMergedModel('k_car_cone', 'k_car', { height: 0.9 }, bx + 2, 0.22, bz + 30, false);
      this.placeMergedModel('k_car_cone', 'k_car', { height: 0.9 }, bx + 5, 0.22, bz + 30, false);
    }

    // Spawn parked work trucks in industrial yard
    if (this.rand() > 0.45) {
      this.spawnPoints.cars.push({
        pos: new THREE.Vector3(bx + 2, 0, bz + 14),
        yaw: 0,
        type: this.pick(['delivery', 'van', 'pickup', 'garbage', 'firetruck'])
      });
    }
  }

  // ==================== DISTRICT 5: SUBURBAN HEIGHTS / RESIDENTIAL ====================
  buildResidentialBlock(parent, bx, bz) {
    const kSub = modelLibrary.list('k_sub_building_type_');
    const qRes = ['bldg_2story_balcony', 'bldg_3story_small', 'bldg_3story_balcony'].filter((n) => modelLibrary.has(n));

    // Green residential yard pad inside sidewalk
    const lawn = new THREE.Mesh(
      new THREE.BoxGeometry(this.lotSize - 8, 0.06, this.lotSize - 8),
      this.materials.lawnGrass
    );
    lawn.position.set(bx, 0.23, bz);
    lawn.receiveShadow = true;
    parent.add(lawn);

    const quads = [
      { x: -17, z: -17, yaw: Math.PI },
      { x: 17, z: -17, yaw: Math.PI },
      { x: -17, z: 17, yaw: 0 },
      { x: 17, z: 17, yaw: 0 }
    ];

    quads.forEach((q, idx) => {
      // Occasional community garden courtyard
      if (idx === 2 && this.rand() > 0.82) {
        this.placeTree(parent, bx + q.x, bz + q.z, true);
        this.placeTree(parent, bx + q.x - 7, bz + q.z + 6, false);
        return;
      }

      const useKenney = kSub.length > 0 && (this.rand() > 0.18 || qRes.length === 0);
      let bbox = null;
      if (useKenney) {
        const name = this.pick(kSub);
        const placed = this.placeMergedModel(
          name,
          'k_sub',
          { width: 24, depth: 24, height: 15, yaw: q.yaw },
          bx + q.x,
          0.25,
          bz + q.z,
          true
        );
        if (placed) {
          if (placed.group) parent.add(placed.group);
          bbox = placed.bbox;
        }
      } else if (qRes.length > 0) {
        const name = this.pick(qRes);
        const inst = modelLibrary.instance(name, { width: 24, depth: 24, height: 18, yaw: q.yaw });
        if (inst) {
          inst.position.set(bx + q.x, 0.25, bz + q.z);
          parent.add(inst);
          bbox = new THREE.Box3().setFromObject(inst);
        }
      }

      if (bbox) {
        this.addCollider(bbox.min.x, 0, bbox.min.z, bbox.max.x, bbox.max.y, bbox.max.z, 'building');
      }

      // Decorative backyard fence
      if (modelLibrary.has('k_sub_fence_low') && this.rand() > 0.5) {
        this.placeMergedModel('k_sub_fence_low', 'k_sub', { width: 8, yaw: 0 }, bx + q.x, 0.25, bz + (q.z > 0 ? 1 : -1), false);
      }
    });

    // Parked neighborhood car on select residential blocks
    if (this.rand() > 0.68) {
      this.spawnPoints.cars.push({
        pos: new THREE.Vector3(bx, 0, bz + 33),
        yaw: Math.PI / 2,
        type: this.pick(['sedan', 'suv', 'luxury', 'muscle', 'pickup', 'ambulance'])
      });
    }
  }

  // ==================== DISTRICT 6: INTERNATIONAL AIRPORT ====================
  buildAirport(parent) {
    // Spans x in [-485, -115], z in [115, 485] (centered at -300, 300)
    const cx = -300;
    const cz = 300;

    // Tarmac Apron
    const tarmac = new THREE.Mesh(
      new THREE.PlaneGeometry(370, 370),
      new THREE.MeshLambertMaterial({ color: 0x262932 })
    );
    tarmac.rotation.x = -Math.PI / 2;
    tarmac.position.set(cx, 0.04, cz);
    tarmac.receiveShadow = true;
    parent.add(tarmac);

    // Connector Driveway from east avenue (x = -100) into airport apron
    const entryRoad = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 24),
      new THREE.MeshLambertMaterial({ color: 0x2a2e38 })
    );
    entryRoad.rotation.x = -Math.PI / 2;
    entryRoad.position.set(-115, 0.05, 160);
    parent.add(entryRoad);

    // Main Runway (36m wide x 340m long)
    const rwMat = this.materials.runway.clone();
    rwMat.map = this.materials.runway.map.clone();
    rwMat.map.repeat.set(1, 10);
    const runway = new THREE.Mesh(new THREE.PlaneGeometry(36, 340), rwMat);
    runway.rotation.x = -Math.PI / 2;
    runway.position.set(cx + 80, 0.07, cz);
    runway.receiveShadow = true;
    parent.add(runway);

    // Taxiway parallel to runway
    const taxiway = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 300),
      new THREE.MeshLambertMaterial({ color: 0x333845 })
    );
    taxiway.rotation.x = -Math.PI / 2;
    taxiway.position.set(cx + 22, 0.06, cz);
    parent.add(taxiway);

    // Runway Edge & Threshold Lights
    const edgeWhite = new THREE.MeshBasicMaterial({ color: 0xfff8dc });
    const endGreen = new THREE.MeshBasicMaterial({ color: 0x00ff88 });
    const lightGeo = new THREE.BoxGeometry(0.65, 0.45, 0.65);
    for (let rz = -160; rz <= 160; rz += 24) {
      const mat = Math.abs(rz) >= 150 ? endGreen : edgeWhite;
      const l1 = new THREE.Mesh(lightGeo, mat);
      l1.position.set(cx + 80 - 20, 0.25, cz + rz);
      parent.add(l1);
      const l2 = new THREE.Mesh(lightGeo, mat);
      l2.position.set(cx + 80 + 20, 0.25, cz + rz);
      parent.add(l2);
    }

    // Modern Passenger Terminal
    const term = new THREE.Mesh(new THREE.BoxGeometry(92, 16, 46), this.materials.glassTower);
    term.position.set(cx - 75, 8, cz - 110);
    term.castShadow = true;
    term.receiveShadow = true;
    parent.add(term);

    const roofWave = new THREE.Mesh(new THREE.BoxGeometry(98, 2.2, 52), this.materials.concrete);
    roofWave.position.set(cx - 75, 17, cz - 110);
    parent.add(roofWave);

    const airportSign = new THREE.Mesh(
      new THREE.BoxGeometry(36, 4.5, 0.8),
      this.materials.billboards[4]
    );
    airportSign.position.set(cx - 75, 20.5, cz - 85);
    parent.add(airportSign);

    this.addCollider(cx - 75 - 46, 0, cz - 110 - 24, cx - 75 + 46, 20, cz - 110 + 24, 'building');

    // ATC Control Tower with Rotating Radar Dish
    const tx = cx - 95;
    const tz = cz - 25;
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 6.2, 42, 12), this.materials.concrete);
    tower.position.set(tx, 21, tz);
    tower.castShadow = true;
    parent.add(tower);

    const cab = new THREE.Mesh(new THREE.CylinderGeometry(9.2, 7.0, 7.5, 12), this.materials.glassTower);
    cab.position.set(tx, 44, tz);
    parent.add(cab);

    const radarGroup = new THREE.Group();
    radarGroup.position.set(tx, 49.5, tz);
    const radarBar = new THREE.Mesh(new THREE.BoxGeometry(7.5, 1.2, 0.5), this.materials.lampBulb);
    radarGroup.add(radarBar);
    parent.add(radarGroup);
    this.animatedProps.push({ type: 'spin', mesh: radarGroup, speed: 1.8 });

    this.addCollider(tx - 7, 0, tz - 7, tx + 7, 50, tz + 7, 'building');

    // 2 Curved-Roof Aircraft Hangars
    [45, 125].forEach((oz) => {
      const hx = cx - 80;
      const hz = cz + oz;
      const hMesh = new THREE.Mesh(
        new THREE.BoxGeometry(58, 16, 48),
        new THREE.MeshLambertMaterial({ color: 0x475569 })
      );
      hMesh.position.set(hx, 8, hz);
      hMesh.castShadow = true;
      parent.add(hMesh);
      const arch = new THREE.Mesh(
        new THREE.CylinderGeometry(24, 24, 58, 12, 1, false, 0, Math.PI),
        this.materials.concrete
      );
      arch.rotation.z = Math.PI / 2;
      arch.rotation.y = Math.PI / 2;
      arch.position.set(hx, 15.5, hz);
      parent.add(arch);
      this.addCollider(hx - 29, 0, hz - 24, hx + 29, 24, hz + 24, 'building');
    });

    // Fuel Depot Tanks
    if (modelLibrary.has('k_ind_detail_tank')) {
      for (let i = 0; i < 3; i++) {
        const tk = this.placeMergedModel('k_ind_detail_tank', 'k_ind', { height: 7 }, cx - 140, 0.05, cz - 20 + i * 16, true);
        if (tk) this.addCollider(tk.bbox.min.x, 0, tk.bbox.min.z, tk.bbox.max.x, tk.bbox.max.y, tk.bbox.max.z, 'building');
      }
    }

    // Parked Airplanes ready for takeoff!
    this.spawnPoints.airplanes.push(
      new THREE.Vector3(cx + 80, 0.8, cz - 125), // On Runway heading +Z
      new THREE.Vector3(cx + 22, 0.8, cz + 25),  // On Taxiway
      new THREE.Vector3(cx - 10, 0.8, cz + 110)  // By Hangar 2
    );

    // Airport Ground Vehicles (Fire Engine + Supercars)
    this.spawnPoints.cars.push(
      { pos: new THREE.Vector3(cx - 20, 0, cz - 75), yaw: Math.PI / 2, type: 'firetruck' },
      { pos: new THREE.Vector3(cx - 20, 0, cz - 95), yaw: Math.PI / 2, type: 'supercar' },
      { pos: new THREE.Vector3(cx - 20, 0, cz - 115), yaw: Math.PI / 2, type: 'racecar' }
    );
  }

  queueMergedPrimitive(bucketKey, material, geo, matrix, castShadow = false) {
    let bucket = this.mergeBuckets.get(bucketKey);
    if (!bucket) {
      bucket = { material, geos: [], castShadow, receiveShadow: true };
      this.mergeBuckets.set(bucketKey, bucket);
    }
    const g = normalizeForMerge(geo, matrix);
    geo.dispose();
    if (g) bucket.geos.push(g);
  }

  // ==================== STREET PROPS ====================
  createStreetLamp(parent, x, z, yaw = 0) {
    const baseM = new THREE.Matrix4()
      .makeTranslation(x, 0.22, z)
      .multiply(new THREE.Matrix4().makeRotationY(yaw));

    this.queueMergedPrimitive(
      'lamp_poles',
      this.materials.lampPole,
      new THREE.CylinderGeometry(0.1, 0.16, 6.2, 6),
      baseM.clone().multiply(new THREE.Matrix4().makeTranslation(0, 3.1, 0)),
      false
    );
    this.queueMergedPrimitive(
      'lamp_poles',
      this.materials.lampPole,
      new THREE.BoxGeometry(1.5, 0.12, 0.12),
      baseM.clone().multiply(new THREE.Matrix4().makeTranslation(0.68, 6.1, 0)),
      false
    );
    this.queueMergedPrimitive(
      'lamp_bulbs',
      this.materials.lampBulb,
      new THREE.BoxGeometry(0.55, 0.16, 0.28),
      baseM.clone().multiply(new THREE.Matrix4().makeTranslation(1.3, 6.0, 0)),
      false
    );
  }

  placeTree(parent, x, z, large = true) {
    const modelName = large ? 'k_sub_tree_large' : 'k_sub_tree_small';
    if (modelLibrary.has(modelName)) {
      const h = large ? 7.2 + this.rand() * 2.4 : 4.8 + this.rand() * 1.6;
      const placed = this.placeMergedModel(modelName, 'k_sub', { height: h, yaw: this.rand() * Math.PI * 2 }, x, 0.22, z, false);
      if (placed) {
        if (placed.group) parent.add(placed.group);
        this.addCollider(x - 0.5, 0, z - 0.5, x + 0.5, 4.5, z + 0.5, 'tree');
        return;
      }
    }

    // Procedural fallback tree
    const tree = new THREE.Group();
    tree.position.set(x, 0.22, z);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.38, 4.2, 6), this.materials.treeTrunk);
    trunk.position.y = 2.1;
    tree.add(trunk);
    const foliage = new THREE.Mesh(new THREE.DodecahedronGeometry(2.3, 0), this.materials.treeFoliage);
    foliage.position.y = 4.9;
    tree.add(foliage);
    parent.add(tree);
    this.addCollider(x - 0.5, 0, z - 0.5, x + 0.5, 4.5, z + 0.5, 'tree');
  }

  createHydrant(parent, x, z) {
    if (!this.materials.hydrant) {
      this.materials.hydrant = new THREE.MeshLambertMaterial({ color: 0xe53935 });
    }
    this.queueMergedPrimitive(
      'hydrants',
      this.materials.hydrant,
      new THREE.CylinderGeometry(0.2, 0.22, 0.78, 8),
      new THREE.Matrix4().makeTranslation(x, 0.61, z),
      false
    );
    this.queueMergedPrimitive(
      'hydrants',
      this.materials.hydrant,
      new THREE.SphereGeometry(0.2, 8, 6),
      new THREE.Matrix4().makeTranslation(x, 1.0, z),
      false
    );
  }

  randomYaw() {
    return Math.floor(this.rand() * 4) * (Math.PI / 2);
  }

  // Kept as no-op for backwards compatibility since models now load before buildCity()
  applyModelUpgrades() {}
}

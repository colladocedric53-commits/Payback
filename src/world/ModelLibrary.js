import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

import bldg2story from '../assets/models/bldg_2story_balcony.glb?url';
import bldg3storyBalcony from '../assets/models/bldg_3story_balcony.glb?url';
import bldg3storySlim from '../assets/models/bldg_3story_slim.glb?url';
import bldg3storySmall from '../assets/models/bldg_3story_small.glb?url';
import bldg4story from '../assets/models/bldg_4story_center.glb?url';
import bldg6story from '../assets/models/bldg_6story_stack.glb?url';
import bldgTowerA from '../assets/models/bldg_tower_a.glb?url';
import bldgTowerB from '../assets/models/bldg_tower_b.glb?url';
import carHatchbackRed from '../assets/models/car_hatchback_red.glb?url';
import carHatchbackBlue from '../assets/models/car_hatchback_blue.glb?url';
import carCoupe from '../assets/models/car_coupe.glb?url';
import carHatchbackYellow from '../assets/models/car_hatchback_yellow.glb?url';
import carWagon from '../assets/models/car_wagon.glb?url';
import npcManCasual from '../assets/models/npc_man_casual.glb?url';
import npcManPunk from '../assets/models/npc_man_punk.glb?url';
import npcWomanCasual from '../assets/models/npc_woman_casual.glb?url';
import npcSwat from '../assets/models/npc_swat.glb?url';
import propStreetlight from '../assets/models/prop_streetlight.glb?url';
import propTrafficlight from '../assets/models/prop_trafficlight.glb?url';
import propSignStop from '../assets/models/prop_sign_stop.glb?url';

// Free CC0 Kenney kits (cars, commercial/suburban/industrial buildings, animated
// blocky characters). Fetched + meshopt-compressed by scripts/fetch-assets.sh
const KENNEY_URLS = import.meta.glob('../assets/models/kenney/*.glb', {
  query: '?url',
  import: 'default',
  eager: true
});

const MODEL_URLS = {
  bldg_2story_balcony: bldg2story,
  bldg_3story_balcony: bldg3storyBalcony,
  bldg_3story_slim: bldg3storySlim,
  bldg_3story_small: bldg3storySmall,
  bldg_4story: bldg4story,
  bldg_6story: bldg6story,
  bldg_tower_a: bldgTowerA,
  bldg_tower_b: bldgTowerB,
  car_hatchback_red: carHatchbackRed,
  car_hatchback_blue: carHatchbackBlue,
  car_coupe: carCoupe,
  car_hatchback_yellow: carHatchbackYellow,
  car_wagon: carWagon,
  npc_man_casual: npcManCasual,
  npc_man_punk: npcManPunk,
  npc_woman_casual: npcWomanCasual,
  npc_swat: npcSwat,
  prop_streetlight: propStreetlight,
  prop_trafficlight: propTrafficlight,
  prop_sign_stop: propSignStop
};

// "../assets/models/kenney/car_police.glb" -> "k_car_police"
for (const [path, url] of Object.entries(KENNEY_URLS)) {
  const file = path.split('/').pop().replace('.glb', '').replace(/-/g, '_');
  MODEL_URLS['k_' + file] = url;
}

// Meshopt-quantized attributes (Int16/Int8, normalized) can't be merged or
// re-transformed safely, so static geometry is expanded to Float32 once.
const FLOAT_ATTRS = ['position', 'normal', 'uv', 'uv1', 'tangent'];
function expandGeometry(geometry) {
  if (!geometry || geometry.userData.expanded) return geometry;
  for (const name of FLOAT_ATTRS) {
    const attr = geometry.getAttribute(name);
    if (!attr || (attr.array instanceof Float32Array && !attr.normalized && !attr.isInterleavedBufferAttribute)) continue;
    const count = attr.count;
    const size = attr.itemSize;
    const out = new Float32Array(count * size);
    for (let i = 0; i < count; i++) {
      out[i * size] = attr.getX(i);
      if (size > 1) out[i * size + 1] = attr.getY(i);
      if (size > 2) out[i * size + 2] = attr.getZ(i);
      if (size > 3) out[i * size + 3] = attr.getW(i);
    }
    geometry.setAttribute(name, new THREE.BufferAttribute(out, size));
  }
  geometry.userData.expanded = true;
  return geometry;
}

class ModelLibrary {
  constructor() {
    this.cache = new Map();
    this.ready = false;
    this.readyCallbacks = [];
    this.loadedCount = 0;
    this.totalCount = Object.keys(MODEL_URLS).length;
  }

  async init(onProgress) {
    if (this.ready) return;

    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const entries = Object.entries(MODEL_URLS);

    await Promise.allSettled(entries.map(async ([name, url]) => {
      try {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`Failed to fetch model ${name}`);
        const buffer = await response.arrayBuffer();
        const gltf = await loader.parseAsync(buffer, '');

        const scene = gltf.scene;
        scene.traverse((child) => {
          if (child.isMesh && !child.isSkinnedMesh) {
            expandGeometry(child.geometry);
          }
        });
        scene.updateMatrixWorld(true);
        const bbox = new THREE.Box3().setFromObject(scene);
        const size = new THREE.Vector3();
        bbox.getSize(size);

        this.cache.set(name, {
          scene,
          animations: gltf.animations || [],
          bbox,
          size
        });
      } finally {
        this.loadedCount++;
        if (onProgress) onProgress(this.loadedCount, this.totalCount);
      }
    }));

    this.ready = true;
    const callbacks = this.readyCallbacks;
    this.readyCallbacks = [];
    callbacks.forEach((cb) => cb());
  }

  onReady(cb) {
    if (this.ready) cb();
    else this.readyCallbacks.push(cb);
  }

  has(name) {
    return this.cache.has(name);
  }

  // Lists cached model names starting with a prefix (e.g. "k_sub_building")
  list(prefix) {
    const out = [];
    for (const key of this.cache.keys()) {
      if (key.startsWith(prefix)) out.push(key);
    }
    return out.sort();
  }

  getAnimations(name) {
    return this.cache.get(name)?.animations || [];
  }

  getSize(name) {
    return this.cache.get(name)?.size || null;
  }

  clone(name) {
    const entry = this.cache.get(name);
    if (!entry) return null;
    return SkeletonUtils.clone(entry.scene);
  }

  // Returns a Group wrapping a fresh clone, normalized so:
  // - ground sits at y = 0
  // - centered on X/Z
  // - scaled so it fits all provided constraints (in meters)
  // `scale` forces an exact uniform scale instead of constraint fitting.
  instance(name, { length, width, depth, height, yaw = 0, scale: forcedScale, shadows = true } = {}) {
    const entry = this.cache.get(name);
    if (!entry) return null;

    const clone = SkeletonUtils.clone(entry.scene);
    const bbox = entry.bbox;
    const size = entry.size;

    const constraints = [];
    if (length) constraints.push(length / Math.max(size.z, 0.0001));
    if (width) constraints.push(width / Math.max(size.x, 0.0001));
    if (depth) constraints.push(depth / Math.max(size.z, 0.0001));
    if (height) constraints.push(height / Math.max(size.y, 0.0001));
    let scale = constraints.length ? Math.min(...constraints) : 1;
    if (forcedScale) scale = forcedScale;

    const group = new THREE.Group();
    group.add(clone);

    clone.position.set(
      -(bbox.min.x + size.x / 2) * scale,
      -bbox.min.y * scale,
      -(bbox.min.z + size.z / 2) * scale
    );
    clone.scale.setScalar(scale);

    if (yaw) group.rotation.y = yaw;

    clone.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = shadows;
        child.receiveShadow = shadows;
      }
    });

    group.userData.modelName = name;
    group.userData.modelScale = scale;
    group.userData.footprint = { x: size.x * scale, y: size.y * scale, z: size.z * scale };
    return group;
  }

  // Finds standard Quaternius rig bones on a cloned character model, recording
  // each bone's exact bind-pose quaternion and character-space pitch/roll axes
  // so animation never clobbers FBX2glTF bind rotations (no T-pose / no leg splits!).
  extractRig(root) {
    root.updateMatrixWorld(true);
    const rootWorldQ = new THREE.Quaternion();
    root.getWorldQuaternion(rootWorldQ);

    const find = (pattern) => {
      let found = null;
      root.traverse((obj) => {
        if (!found && obj.isBone && pattern.test(obj.name)) found = obj;
      });
      return found;
    };

    const makeJoint = (bone) => {
      if (!bone || !bone.parent) return null;
      const parentWorldQ = new THREE.Quaternion();
      bone.parent.getWorldQuaternion(parentWorldQ);
      const invParentQ = parentWorldQ.clone().invert();
      const pitchAxis = new THREE.Vector3(1, 0, 0).applyQuaternion(rootWorldQ).applyQuaternion(invParentQ).normalize();
      const rollAxis = new THREE.Vector3(0, 0, 1).applyQuaternion(rootWorldQ).applyQuaternion(invParentQ).normalize();
      return {
        bone,
        restQ: bone.quaternion.clone(),
        pitchAxis,
        rollAxis
      };
    };

    const rig = {
      leftLeg: makeJoint(find(/^UpperLeg[._]?L$/)),
      rightLeg: makeJoint(find(/^UpperLeg[._]?R$/)),
      leftLowerLeg: makeJoint(find(/^LowerLeg[._]?L$/)),
      rightLowerLeg: makeJoint(find(/^LowerLeg[._]?R$/)),
      leftArm: makeJoint(find(/^UpperArm[._]?L$/)),
      rightArm: makeJoint(find(/^UpperArm[._]?R$/))
    };

    return (rig.leftLeg && rig.rightLeg && rig.leftLowerLeg && rig.rightLowerLeg && rig.leftArm && rig.rightArm)
      ? rig
      : null;
  }

  // Applies clean character-space limb poses relative to each bone's bind pose
  poseRig(rig, { legSwing = 0, aimRight = false, recoil = 0, panic = false } = {}) {
    if (!rig) return;
    const q1 = new THREE.Quaternion();
    const q2 = new THREE.Quaternion();

    const applyJoint = (joint, pitchRad = 0, rollRad = 0) => {
      if (!joint) return;
      q1.setFromAxisAngle(joint.pitchAxis, pitchRad);
      if (rollRad !== 0) {
        q2.setFromAxisAngle(joint.rollAxis, rollRad);
        q1.multiply(q2);
      }
      joint.bone.quaternion.copy(q1).multiply(joint.restQ);
    };

    // Legs swing cleanly forward/backward + realistic knee bend
    applyJoint(rig.leftLeg, -legSwing * 0.65, 0);
    applyJoint(rig.rightLeg, legSwing * 0.65, 0);
    applyJoint(rig.leftLowerLeg, Math.max(0, legSwing) * 0.75, 0);
    applyJoint(rig.rightLowerLeg, Math.max(0, -legSwing) * 0.75, 0);

    // Arms: lower from T-pose (~1.18 rad) down to natural sides, or raise for aim/panic
    if (panic) {
      applyJoint(rig.leftArm, -0.4, 0.95);
      applyJoint(rig.rightArm, -0.4, -0.95);
    } else {
      applyJoint(rig.leftArm, legSwing * 0.45, -1.18);
      if (aimRight) {
        applyJoint(rig.rightArm, -Math.PI * 0.46 + recoil * 0.25, 1.18);
      } else {
        applyJoint(rig.rightArm, -legSwing * 0.45, 1.18);
      }
    }
  }

  // Finds wheel nodes on rally (Wheel_FL) or Kenney (wheel-front-left) cars.
  collectWheels(root) {
    const wheels = [];
    root.traverse((obj) => {
      if (/wheel/i.test(obj.name) && (obj.isMesh || obj.children.length)) {
        // Avoid adding both a wheel node and its mesh child
        if (obj.parent && /wheel/i.test(obj.parent.name)) return;
        wheels.push(obj);
      }
    });
    return wheels;
  }

  findNode(root, pattern) {
    let found = null;
    root.traverse((obj) => {
      if (!found && pattern.test(obj.name)) found = obj;
    });
    return found;
  }
}

export const modelLibrary = new ModelLibrary();

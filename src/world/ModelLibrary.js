import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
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

class ModelLibrary {
  constructor() {
    this.cache = new Map();
    this.ready = false;
    this.readyCallbacks = [];
  }

  async init() {
    if (this.ready) return;

    const loader = new GLTFLoader();
    const entries = Object.entries(MODEL_URLS);

    await Promise.allSettled(entries.map(async ([name, url]) => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Failed to fetch model ${name}`);
      const buffer = await response.arrayBuffer();
      const gltf = await loader.parseAsync(buffer, '');

      const scene = gltf.scene;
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

  clone(name) {
    const entry = this.cache.get(name);
    if (!entry) return null;
    return SkeletonUtils.clone(entry.scene);
  }

  // Returns a Group wrapping a fresh clone, normalized so:
  // - ground sits at y = 0
  // - centered on X/Z
  // - scaled so it fits all provided constraints (in meters)
  instance(name, { length, width, depth, height, yaw = 0 } = {}) {
    const entry = this.cache.get(name);
    if (!entry) return null;

    const clone = SkeletonUtils.clone(entry.scene);
    clone.updateMatrixWorld(true);

    const bbox = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    bbox.getSize(size);

    const constraints = [];
    if (length) constraints.push(length / Math.max(size.z, 0.0001));
    if (width) constraints.push(width / Math.max(size.x, 0.0001));
    if (depth) constraints.push(depth / Math.max(size.z, 0.0001));
    if (height) constraints.push(height / Math.max(size.y, 0.0001));
    const scale = constraints.length ? Math.min(...constraints) : 1;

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
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });

    return group;
  }

  // Finds standard Quaternius rig bones on a cloned character model.
  // GLTFLoader sanitizes names ("UpperLeg.L" -> "UpperLegL"), so match both forms.
  extractRig(root) {
    const find = (pattern) => {
      let found = null;
      root.traverse((obj) => {
        if (!found && obj.isBone && pattern.test(obj.name)) found = obj;
      });
      return found;
    };

    const rig = {
      leftLeg: find(/^UpperLeg[._]?L$/),
      rightLeg: find(/^UpperLeg[._]?R$/),
      leftLowerLeg: find(/^LowerLeg[._]?L$/),
      rightLowerLeg: find(/^LowerLeg[._]?R$/),
      leftArm: find(/^UpperArm[._]?L$/),
      rightArm: find(/^UpperArm[._]?R$/)
    };

    return (rig.leftLeg && rig.rightLeg && rig.leftLowerLeg && rig.rightLowerLeg && rig.leftArm && rig.rightArm)
      ? rig
      : null;
  }

  collectWheels(root) {
    const wheels = [];
    root.traverse((obj) => {
      if (/wheel/i.test(obj.name) && obj.isMesh) {
        wheels.push(obj);
      }
    });
    return wheels;
  }
}

export const modelLibrary = new ModelLibrary();

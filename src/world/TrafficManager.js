import * as THREE from 'three';
import { Vehicle } from '../entities/Vehicle.js';

const TRAFFIC_POOL_BY_DISTRICT = {
  'Downtown Core': ['sedan', 'taxi', 'taxi', 'sport_sedan', 'sports', 'luxury', 'suv', 'supercar', 'ambulance'],
  'Central Park': ['sedan', 'taxi', 'suv', 'hatch_sport', 'luxury', 'sports'],
  'Midtown Neon Strip': ['sports', 'sport_sedan', 'hatch_sport', 'muscle', 'taxi', 'supercar', 'racecar', 'sedan'],
  'Industrial Docks': ['delivery', 'van', 'pickup', 'garbage', 'truck', 'firetruck', 'sedan'],
  'Suburban Heights': ['sedan', 'suv', 'luxury', 'muscle', 'pickup', 'van', 'hatch_sport', 'ambulance'],
  'International Airport': ['taxi', 'van', 'suv', 'luxury', 'firetruck', 'sports']
};

export class TrafficManager {
  constructor(scene, city, vehiclesArray) {
    this.scene = scene;
    this.city = city;
    this.vehicles = vehiclesArray;
    this.maxTrafficVehicles = 24;
    this.spawnCooldown = 0;
  }

  spawnInitialFleet() {
    // 1. Showcase vehicles near player spawn so player immediately sees variety & can steal cool rides!
    const showcase = [
      { type: 'supercar', pos: new THREE.Vector3(6.5, 0, 14), yaw: 0 },
      { type: 'sports', pos: new THREE.Vector3(-6.5, 0, -14), yaw: Math.PI },
      { type: 'racecar', pos: new THREE.Vector3(24, 0, 5.2), yaw: Math.PI / 2 },
      { type: 'firetruck', pos: new THREE.Vector3(-32, 0, -5.2), yaw: -Math.PI / 2 },
      { type: 'ambulance', pos: new THREE.Vector3(5.2, 0, -34), yaw: Math.PI },
      { type: 'muscle', pos: new THREE.Vector3(-5.2, 0, 40), yaw: 0 }
    ];
    showcase.forEach((s) => {
      if (!this.city.checkCollision(s.pos, 2.2)) {
        const car = new Vehicle(this.scene, this.city, s.type, s.pos, { yaw: s.yaw, isParked: true });
        this.vehicles.push(car);
      }
    });

    // 2. Spawn parked cars at district spawn points (commercial lots, industrial yards, airport, suburbs)
    const maxParked = Math.min(18, this.city.spawnPoints.cars.length);
    for (let i = 0; i < maxParked; i++) {
      const sp = this.city.spawnPoints.cars[i];
      if (!sp || !sp.pos) continue;
      if (this.isSpotClear(sp.pos, 6.0)) {
        const car = new Vehicle(this.scene, this.city, sp.type || 'sedan', sp.pos, {
          yaw: sp.yaw || 0,
          isParked: true
        });
        this.vehicles.push(car);
      }
    }

    // 3. Populate active lane-following traffic around player spawn
    const origin = new THREE.Vector3(0, 0, 0);
    for (let i = 0; i < this.maxTrafficVehicles; i++) {
      this.trySpawnTrafficAround(origin, 28, 220);
    }
  }

  isSpotClear(pos, minDist = 11.0) {
    if (this.city.checkCollision(pos, 2.4)) return false;
    for (let i = 0; i < this.vehicles.length; i++) {
      if (this.vehicles[i].position.distanceTo(pos) < minDist) return false;
    }
    return true;
  }

  trySpawnTrafficAround(center, minR = 75, maxR = 230) {
    const waypoints = this.city.trafficWaypoints;
    if (!waypoints.length) return false;

    for (let tries = 0; tries < 14; tries++) {
      const wp = waypoints[Math.floor(Math.random() * waypoints.length)];
      const d = wp.pos.distanceTo(center);
      if (d < minR || d > maxR) continue;
      if (!this.isSpotClear(wp.pos, 15.0)) continue;

      const district = this.city.getDistrictAt(wp.pos.x, wp.pos.z);
      const pool = TRAFFIC_POOL_BY_DISTRICT[district] || TRAFFIC_POOL_BY_DISTRICT['Suburban Heights'];
      const type = pool[Math.floor(Math.random() * pool.length)];
      const yaw = Math.atan2(wp.dir.x, wp.dir.z);
      const laneDir = wp.axis === 'x' ? (wp.dir.x >= 0 ? 1 : -1) : (wp.dir.z >= 0 ? 1 : -1);

      const car = new Vehicle(this.scene, this.city, type, wp.pos, {
        yaw,
        isTraffic: true,
        laneAxis: wp.axis,
        laneDir,
        roadCoord: wp.coord
      });
      this.vehicles.push(car);
      return true;
    }
    return false;
  }

  update(dt, player) {
    let activeTraffic = 0;

    // Despawn far-away empty traffic cars and old wrecks to keep streets bustling near the player
    for (let i = this.vehicles.length - 1; i >= 0; i--) {
      const v = this.vehicles[i];
      if (v.isDrivenByPlayer || v.isPolice) continue;

      const dist = v.position.distanceTo(player.position);
      if (v.isDestroyed && v.destroyedTimer > 22.0 && dist > 35) {
        this.scene.remove(v.mesh);
        this.vehicles.splice(i, 1);
        continue;
      }

      if (v.isTraffic) {
        if (dist > 265) {
          this.scene.remove(v.mesh);
          this.vehicles.splice(i, 1);
          continue;
        }
        activeTraffic++;
      }
    }

    // Stream fresh traffic vehicles ahead of the player
    this.spawnCooldown -= dt;
    if (activeTraffic < this.maxTrafficVehicles && this.spawnCooldown <= 0) {
      this.spawnCooldown = 0.45;
      this.trySpawnTrafficAround(player.position, 85, 235);
    }
  }
}

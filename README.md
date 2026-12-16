# Payback 2 - 3D Open World Mobile & Web Action Game

An action-packed 3D open-world sandbox game inspired by **Payback 2**, optimized for the **Oppo A5s** smartphone and playable directly in modern web browsers.

[![Build Payback 2 Android APK](https://github.com/colladocedric53-commits/Payback/actions/workflows/build-apk.yml/badge.svg)](https://github.com/colladocedric53-commits/Payback/actions/workflows/build-apk.yml)

---

## 📱 How to Download the APK via GitHub Actions

You can download the compiled Android APK directly from GitHub Actions without installing developer tools:

1. **Open the Actions Tab:**  
   Navigate to [GitHub Actions for this repository](https://github.com/colladocedric53-commits/Payback/actions).
2. **Select the Latest Run:**  
   Click on the most recent workflow run named **"Build Payback 2 Android APK"**.
3. **Download Artifact:**  
   Scroll down to the **Artifacts** section at the bottom of the page.
4. **Click `Payback2-OppoA5s-v1.0-APK`:**  
   This downloads a `.zip` archive containing `Payback2-OppoA5s-v1.0.apk`.
5. **Install on Oppo A5s:**  
   - Transfer or open the `.apk` on your Oppo A5s.
   - If prompted, allow *"Install unknown apps"* in **Settings > Security**.
   - Tap **Install** and launch **Payback 2**!

---

## 🎮 What's New & Upgraded

### 🗺️ Massive 1,000m × 1,000m Open World
- **Expanded Metropolis:** 10 city blocks featuring multiple distinct architectural zones:
  - **Downtown Financial District:** 110m-tall glass & steel skyscrapers with illuminated floor plates, rooftop helipads, and blinking antenna beacons.
  - **Midtown Commercial Zone:** Multi-story shopping malls with storefront glass, awnings, and vibrant rooftop neon signage (Hotel, Bank, Burger, Club).
  - **Residential Suburbs:** Multi-unit brick apartments with balconies, townhouses, and residential streets.
  - **Industrial District:** Heavy warehouses, stacks of colorful shipping containers, fuel tanks, and gantry cranes.
  - **Expanded International Airport:** 400m lighted runway with 09/27 threshold markings, terminal building, dual aircraft hangars, and panoramic control tower.
- **Fixed Road Grid & Clear Streets:**
  - 4-lane avenues with double-yellow center dividers and white dashed lane lines.
  - Road striping aligned longitudinally along each avenue.
  - Zebra-striped pedestrian crosswalks on all 4 approaches at every intersection.
  - Zero trees, buildings, or obstacles in roads. Sidewalk trees, lamps, and fire hydrants are strictly positioned within sidewalk planter zones.

### 🚗 Enhanced Driving Mechanics & Controls
- **Dedicated Touch Driving Controls:**
  - **GAS Pedal (▲):** Smooth, responsive acceleration.
  - **BRAKE / REVERSE Pedal (▼):** Powerful braking and reverse.
  - **NITRO BOOST (🔥):** Unleash a surge of high speed with exhaust flame particles and audio roar.
  - **HANDBRAKE / DRIFT (⚡):** Power-slide around tight city corners with realistic tire screech sounds.
  - **CAR HORN (📢):** Dual-tone horn to clear traffic.
  - **CAMERA VIEW (📷):** Toggle between Behind-Close, Behind-Far, and Top-Down Isometric view (classic Payback 2 view).

### 🔫 10-Weapon Arsenal
1. **Fists (👊):** Quick melee punch combos with knockback (no gunfire alerts).
2. **Baseball Bat (🏏):** Heavy blunt melee weapon that sends targets flying.
3. **9mm Pistol (🔫):** Accurate semi-automatic sidearm.
4. **Dual SMG (⚡):** Akimbo rapid-fire submachine guns with bullet storm spray.
5. **Combat Shotgun (💥):** 8 heavy buckshot pellets with close-range stopping power.
6. **M4A1 Carbine (🎯):** Military-grade automatic assault rifle with high-velocity tracers.
7. **Heavy Sniper (🔭):** Long-range anti-material sniper rifle with high stopping power.
8. **Rotary Minigun (🌪️):** Devastating high-rate rotary cannon.
9. **RPG-7 Launcher (🚀):** Propels explosive rockets with smoke trails causing massive destruction.
10. **Frag Grenade (💣):** Throwable bouncing explosive with a 2-second fuse.

### 🚓 Realistic Police Pursuit AI
- **Cops Exit Cars:** When police cruisers corner the player or arrive within 16 meters, uniformed officers exit their vehicles, draw weapons, take tactical aim, and pursue on foot!
- **Realistic Siren Falloff:** Sirens use quadratic distance attenuation and are inaudible beyond 42 meters.
- **Fair Wanted System:** Firing into empty air or punching does **not** grant random wanted stars. Wanted stars are only earned by committing crimes (hitting NPCs/cops, carjacking, causing explosions).

### 🏙️ Real Free 3D Models (CC0)
- **8 Unique Building Models:** Residential blocks, commercial mid-rises, and industrial buildings now use detailed Quaternius CC0 models with random rotation and layout per block, alongside three procedural downtown skyscraper designs (classic tower, stepped art-deco setback, twin towers with skybridge).
- **5 Detailed Car Models:** Sedan, sports coupe, taxi (with roof sign) and muscle wagon use textured low-poly car models with spinning wheels; trucks and police cruisers keep their specialized procedural builds.
- **Rigged Character Models:** 32 pedestrians use animated rigged Quaternius characters (casual men & women, punk) with real bone-based walk and panic animations; police officers use a rigged SWAT model with an aiming pose.
- **3D Street Furniture:** Model streetlights, traffic lights, and stop signs line the sidewalks and intersections.
- **Zero-Break Fallback:** Every entity keeps its procedural mesh and swaps to the 3D model the moment assets finish loading, so the game always works.

### ⛅ Realistic Sky & Sound Design
- **Atmospheric Sky & Drifting Clouds:** Atmospheric blue zenith fading into warm horizon haze, with 3D volumetric fluffy clouds floating across the sky.
- **High-Fidelity Audio:**
  - Master audio bus with a limiter compressor and procedural city reverb (echo tails on gunshots and explosions).
  - Multi-harmonic engine with combustion noise grit, filter "chug" wobble, simulated gear shifts and nitro boost.
  - Layered gunshots with per-shot pitch variation: pistol snap, shotgun boom with pump, sniper crack with canyon echo, minigun buzz.
  - Alternating left/right panned footsteps with surface variation.
  - LFO-wobbled tire screech, dual-tone horn with detune shimmer, varied panic screams, debris-crackle explosions.

### 📱 Compact, Overlap-Free Mobile HUD
- **Health Bar Beside the Map:** Slim HP and Armor meters (plus Cash and Wanted Stars) sit in a compact panel directly beside the minimap — no more overlap on small screens.
- **Crisp Minimap Radar:** 70px circular glassmorphism radar with compass reticle, civilian cars (blue), police (red), airplanes (cyan), and player heading.
- **Left Weapon Cluster:** Weapon badge and speedometer moved to the top-left so the top strip stays clean on 19:9 screens like the Oppo A5s.

---

## 🕹️ Controls Guide

### Mobile Touch Controls (Oppo A5s)
| Control | On Foot | In Car | In Airplane |
|---|---|---|---|
| **Left Virtual Joystick** | Move / Run | Steering | Rudder / Pitch / Roll |
| **Right Screen Swipe** | Aim & Look | Aim & Look | Camera View |
| **ATTACK (🎯)** | Shoot / Punch | Shoot | Fire Wing Guns |
| **ENTER (🚗 / 🪂)** | Enter Vehicle | Exit Car | Exit Plane |
| **GAS / BRAKE (▲ / ▼)** | — | Drive / Reverse | Throttle Up / Down |
| **NITRO (🔥)** | — | Nitro Boost | — |
| **DRIFT / SPRINT (⚡)** | Sprint | Handbrake Drift | — |
| **HORN (📢)** | — | Car Horn | — |
| **BOMB (💣)** | — | — | Drop Bomb |
| **WEAPON Badge** | Tap to cycle 10 weapons | Tap to cycle | Tap to cycle |
| **VIEW (📷)** | Toggle Camera Mode | Toggle Camera Mode | Toggle Camera Mode |

### Desktop Keyboard & Mouse
| Key | Action |
|---|---|
| **W, A, S, D / Arrow Keys** | Move / Steer / Drive / Fly |
| **Mouse Drag / Move** | Aim & Rotate Camera |
| **Left Click / Space** | Attack / Shoot / Bomb |
| **Shift** | Sprint / Nitro Boost / Drift |
| **F / Enter** | Enter / Exit Vehicle |
| **C / V** | Toggle Camera View |
| **E / Numbers 1–0** | Cycle / Select Weapon (1: Fists, 2: Bat, 3: Pistol, 4: SMG, 5: Shotgun, 6: M4, 7: Sniper, 8: Minigun, 9: RPG, 0: Grenade) |
| **H** | Car Horn / Siren |

---

## 🛠️ Building & Running from Source

```bash
# Web development server with live preview
npm run dev

# Production build
npm run build

# Compile native Android APK
./gradlew assembleDebug
```

---

## 📄 License

This project is licensed under the MIT License.

# Payback 2 - 3D Open World Mobile & Web Action Game

An action-packed 3D open-world sandbox game inspired by **Payback 2**, optimized for the **Oppo A5s** smartphone and playable directly in web browsers.

[![Build Payback 2 Android APK](https://github.com/colladocedric53-commits/Payback/actions/workflows/build-apk.yml/badge.svg)](https://github.com/colladocedric53-commits/Payback/actions/workflows/build-apk.yml)

---

## 📱 How to Download the APK via GitHub Actions

You can download the compiled Android APK directly from GitHub Actions without installing any developer tools:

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

## 🎮 Game Features

### 🌆 3D Open World
- **Massive City:** A sprawling 3D metropolis featuring high-rise downtown skyscrapers, commercial avenues with shops and storefronts, industrial warehouse districts with shipping containers, and an international airport.
- **Airport District:** Complete with a 270-meter lighted asphalt runway (markings 09/27), airport passenger terminal, aircraft hangars, and a panoramic air traffic control tower.
- **Street Life:** Asphalt roads with dashed centerlines, pedestrian crosswalks, sidewalks, palm trees, streetlights, fire hydrants, and perimeter barriers.
- **Dynamic Minimap Radar:** Real-time circular radar HUD in the top corner displaying player heading, roads, civilian vehicles (blue), police cars (red), armed officers, and airplanes (cyan).

### 🏃 My Character (Player)
- Stylized 3D action character with full procedural skeletal locomotion (idle, walk, run, shoot, drive, pilot).
- **Health & Armor Bars:** Dual-layer protection with visual HUD meters.
- **Cash & Score ($):** Collect money dropped by defeated NPCs or found around the city.
- **Wanted Level System (0–5 Stars):** Committing crimes increases police attention. Stars decay over time if you evade the police.

### 🚗 Cars & Vehicles
- **Diverse Vehicle Lineup:**
  - **Super GT Sports Car:** High acceleration, top speed, and aerodynamic spoiler.
  - **Police Cruiser:** Black-and-white pursuit vehicle with flashing emergency lightbars and wailing sirens.
  - **Muscle 70:** Heavy torque and drift-ready handling.
  - **Heavy Transport Truck:** Massive chassis that pushes obstacles aside.
  - **City Taxi:** Iconic yellow cab with roof signage.
  - **Sedan Cruiser:** Reliable civilian street vehicle.
- **Realistic Driving Mechanics:** Throttle, reverse, realistic steering, braking, drifting with tire screech sound, front wheel turning, twin headlights, and car health.
- **Destruction Physics:** Smoke pours from damaged engines; wrecks catch fire and explode into fireballs!

### ✈️ Airplanes (Aircraft)
- **Stunt / Fighter Aircraft:** Stationed directly on the airport runway ready for takeoff.
- **Flight Simulation:**
  - Taxi down the runway, reach liftoff speed, and pull back on the stick to climb into the sky!
  - Full 3D aerodynamic flight: pitch (climb/dive), roll/bank, yaw (rudder), and variable throttle.
  - Fly up to high altitudes overlooking the entire 3D city and skyscrapers.
- **Aerial Weapons:**
  - **Twin Wing-Mounted Machine Guns:** High-rate strafing fire onto targets below.
  - **Bomb Drops:** Release explosive payloads that whistle down and detonate on the streets.

### 👥 NPCs (Pedestrians)
- Diverse pedestrians with varied clothing, hair, and skin tones walking along sidewalks.
- **Panic AI:** React dynamically to gunfire, explosions, or reckless driving by screaming, throwing their hands in the air, and fleeing in terror!
- **Drop System:** When defeated, pedestrians drop spinning green cash banknotes ($) and ammo crates.

### 🚓 Police System
- **Escalating Response:**
  - **1 Star:** Patrolling cruisers investigate crimes.
  - **2–3 Stars:** Police cruisers pursue your vehicle, attempting to ram and pit-stop you.
  - **4–5 Stars:** Maximum tactical response with multiple cruisers and armed officers.
- **Police Officers (On Foot):** Uniformed officers with badges and caps armed with service weapons who pursue and fire at the player.

### 🔫 Weapons & Arsenal
- **Fists:** Melee attack with knockback.
- **Pistol (9mm):** Accurate semi-automatic sidearm.
- **Shotgun:** Heavy pump-action with 6-pellet spread.
- **Assault Rifle:** Rapid automatic fire with yellow bullet tracers.
- **RPG-7 Rocket Launcher:** Launches explosive rockets with smoke trails that cause massive area-of-effect destruction.

### 🔊 Procedural Sound Effects Engine
- Built with the **Web Audio API**—100% mathematical and procedural, requiring zero external audio files and loading instantaneously:
  - Gunshots (pistol, shotgun blast, rifle burst, rocket launch swoosh)
  - Deep sub-bass explosions with debris noise
  - Dynamic vehicle engine revving (pitch-shifted based on RPM/speed)
  - Airplane propeller / turbine roar
  - Tire screeches when drifting or braking
  - Police sirens with LFO frequency modulation
  - Dual-tone car horns
  - Pedestrian screams and hurt voice formants
  - Bullet impacts and hitmarkers
  - Cash pickup chimes

---

## 📱 Oppo A5s Compatibility Optimizations

The **Oppo A5s** (MediaTek Helio P35 MT6765, PowerVR GE8320 GPU, 2GB/3GB/4GB RAM, 720 x 1520 display, Android 8.1 Oreo) runs the game at a smooth 60 FPS thanks to dedicated architectural optimizations:

1. **Renderer Resolution Clamping:** `devicePixelRatio` is capped at `1.5` to avoid heavy 3x supersampling on the PowerVR GE8320 GPU.
2. **Efficient Draw Calls & Spatial Partitioning:** City colliders and building meshes are optimized for O(1) collision checks.
3. **Android Hardware Acceleration:** `android:hardwareAccelerated="true"` and `android:largeHeap="true"` are configured in `AndroidManifest.xml`.
4. **Android OS Support:** `minSdkVersion` is set to **21** (Android 5.0+) and `targetSdkVersion` to **34**, ensuring full native compatibility with Android 8.1 Oreo (API 27).
5. **Ergonomic Touch UI:** Multi-touch virtual thumbstick, camera swipe zones, and translucent buttons designed for comfortable two-thumb play on the 19:9 display.

---

## 🕹️ Controls Guide

### Mobile Touch Controls (Oppo A5s)
| Control | Action |
|---|---|
| **Left Virtual Joystick** | Walk, Run, Steer Car, Pitch/Bank Airplane |
| **Right Screen Swipe** | Rotate Camera & Aim |
| **FIRE Button (🎯)** | Shoot weapon / Fire airplane machine guns |
| **ENTER Button (🚗 / 🪂)** | Enter / Exit nearby Car or Airplane |
| **WEAPON Badge (🔫)** | Tap to cycle through weapons |
| **DRIFT / SPRINT Button (⚡)** | Handbrake drift in car / Sprint on foot |
| **CLIMB / DIVE (⤹ / ⤸)** | Control airplane altitude |
| **GAS / BRAKE (▲ / ▼)** | Control airplane throttle |
| **BOMB Button (💣)** | Drop explosive payload from airplane |

### Desktop Keyboard & Mouse
| Key | Action |
|---|---|
| **W, A, S, D / Arrow Keys** | Move / Steer / Airplane controls |
| **Mouse Drag / Move** | Aim & Rotate Camera |
| **Left Click / Space** | Fire Weapon / Drop Bomb |
| **F / Enter** | Enter / Exit Car or Airplane |
| **E / Number Keys 1–5** | Switch Weapon |
| **Left Shift** | Sprint on foot / Handbrake drift |
| **H** | Honk Car Horn / Siren |

---

## 🛠️ Building & Running from Source

### Web Development Server
```bash
# Install dependencies
npm install

# Run local development server with live preview
npm run dev

# Build production bundle
npm run build
```

### Building the Android APK with Gradle
```bash
# Compile debug APK
./gradlew assembleDebug

# Output APK location:
# app/build/outputs/apk/debug/app-debug.apk
```

---

## 📂 Project Structure

```
Payback/
├── .github/workflows/
│   └── build-apk.yml           # GitHub Actions APK build & artifact upload workflow
├── app/
│   ├── src/main/
│   │   ├── AndroidManifest.xml # Fullscreen landscape, hardware acceleration
│   │   ├── assets/www/         # Bundled offline WebGL game
│   │   ├── java/com/arena/payback/
│   │   │   └── MainActivity.java # Immersive Android WebView container
│   │   └── res/                # App icons, strings, colors, styles
│   ├── build.gradle            # App Gradle config (minSdk 21, targetSdk 34)
│   └── proguard-rules.pro
├── src/
│   ├── audio/
│   │   └── SoundManager.js     # Web Audio API sound effects synthesizer
│   ├── entities/
│   │   ├── Airplane.js         # Airport aircraft flight physics & weapons
│   │   ├── NPCManager.js       # Pedestrians, panic AI & cash/ammo pickups
│   │   ├── Player.js           # 3D character, locomotion, health, weapons
│   │   ├── PoliceSystem.js     # Wanted stars, police cruisers & officers
│   │   └── Vehicle.js          # Cars (sports, police, muscle, taxi, truck)
│   ├── ui/
│   │   └── MobileControls.js   # Virtual joystick, action buttons, HUD & radar
│   ├── world/
│   │   └── CityBuilder.js      # Procedural city, skyscrapers, roads & airport
│   ├── Game.js                 # Main 3D orchestrator & physics loop
│   └── main.js                 # App entry point
├── build.gradle                # Root Gradle configuration
├── gradlew                     # Gradle wrapper script
├── index.html                  # HTML5 Canvas viewport
├── package.json                # Three.js & Vite configuration
└── vite.config.js              # Relative path bundler config
```

---

## 📄 License

This project is licensed under the MIT License.

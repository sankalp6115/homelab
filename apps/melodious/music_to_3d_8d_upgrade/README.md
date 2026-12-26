# AURA 3D // Pro Audio Spatial Enhancer & Plugin Rack

An immersive, modular 3D audio enhancement application built with the **Web Audio API**. Designed from the ground up with the acoustic principles of binaural psychoacoustics, HRTF spatialization, procedural room impulse synthesis, and modular DSP routing.

---

## ⬆️ v2: what makes it sound like real 8D

- **Realistic motion**: one lap every ~14 s by default (YouTube-style 8D is 10-20 s; the old 3 s/lap sounds like a washing machine). Driven by the audio clock, scheduled ahead, so it keeps rotating when the tab is in the background.
- **Bass stays centred** below 140 Hz (Linkwitz-Riley crossover), so the kick/sub don't wander and the mix keeps its punch.
- **Rear cues**: sounds behind you get a low-pass "head shadow" + slight level dip, which fixes HRTF's front/back confusion.
- **Correct stereo orientation**: the virtual speaker pair rotates rigidly (L is on your left when in front; the old build had it mirrored in front).
- **Two modes**: *Full Rotation* (whole mix orbits) and *Center Orbit* (vocals/drums circle you, wide stereo stays as an ambient bed).
- **Auto level-match + safety limiter**: processed audio stays as loud as the original (fair A/B) and never clips.
- **Reverb v2**: highs decay faster than lows, low-cut on the reverb input, click-free decay changes.
- **Fixed AudioRack bug**: reordering the first plugin used to leave a stale parallel signal path.
- **Chorus/pitch** now run on audio-rate LFOs (no zipper noise, no tab-freeze comb filtering).

### Drop it into another player

```js
import { Aura3D } from './audio/Aura3D.js';
const ctx = new AudioContext();
const aura = new Aura3D(ctx);
audioEl.crossOrigin = 'anonymous';          // required for CDN-hosted audio, else silence
aura.attachMediaElement(audioEl);           // or sourceNode.connect(aura.input)
aura.output.connect(ctx.destination);
aura.setPreset('classic8d');                // see js/audio/presets.js
aura.setEnabled(false);                     // instant A/B
document.addEventListener('click', () => ctx.resume(), { once: true });
```

Best on headphones. On speakers 8D mostly collapses to ordinary panning.

---

## 🎧 Quick Start

To launch the application in your browser:

### Option 1: Using Node.js (Built-in Server)
```bash
node server.js
```
Then open your browser at: **`http://localhost:3000`**

### Option 2: Using Python
```bash
python -m http.server 3000
```
Then navigate to: **`http://localhost:3000`**

> **Important Audio Tip**: For the full 3D binaural effect (hearing sounds move above your head, below your chin, and circling 360° around you), **wear headphones or earphones**.

---

## 🎛️ Architecture & Audio Engine Design

```
+---------------------------------------------------------------------------------------+
|                                    AUDIO TRANSPORT                                    |
|   Procedural Synth Song (OfflineAudioContext)  OR  Custom Local Audio File (MP3/WAV)   |
+------------------------------------------+--------------------------------------------+
                                           |
                                           v
+---------------------------------------------------------------------------------------+
|                                   AUDIO RACK BUS                                      |
|                                                                                       |
|   Dynamic Signal Routing (Order can be changed in real-time via UI ▲/▼):              |
|                                                                                       |
|   [ Rack Input ]                                                                      |
|         │                                                                             |
|         ├───> [1. 3D Tone Shaper & Air Exciter] (Sub-Bass + 11kHz Overhead Air)       |
|         │                                                                             |
|         ├───> [2. Pitch Shifter & Dimensional Chorus] (Dual-Delay Hann Windowing)     |
|         │                                                                             |
|         ├───> [3. 3D Spatial Orbit & Binaural HRTF] (Dual-Panner Stereo Preservation) |
|         │                                                                             |
|         ├───> [4. Spatial Ping-Pong Delay] (Stereo Cross-Feedback + Analog Damping)   |
|         │                                                                             |
|         ├───> [5. 3D Spatial Acoustic Reverb] (Procedural Room Impulse Synthesizer)   |
|         │                                                                             |
|         └───> [6. Mastering Dynamics Glue] (Transparent Glue Compressor / Limiter)    |
|                     │                                                                 |
|                     v                                                                 |
|               [ Rack Output ]                                                         |
+---------------------+-----------------------------------------------------------------+
                      |
                      v
+---------------------------------------------------------------------------------------+
|                                 MASTER OUT & ANALYSER                                 |
|      Master Gain -> AnalyserNode (FFT Spectrum) -> AudioContext.destination           |
+---------------------------------------------------------------------------------------+
```

---

## 🌟 Sound Engineering & Acoustic Innovations

### 1. Dual-Panner Stereo Preservation (Solving Web Audio's Mono Downmix)
Standard Web Audio `PannerNode` downmixes stereo music into a mono point source before applying HRTF filtering. This collapses backing vocals, wide synths, and spatial mixes.
- **Our Solution**: `Spatial3DPlugin` splits Left and Right stereo channels (`ChannelSplitterNode`), spatializes them via dual HRTF panners separated by an angular stereophonic aperture, and merges them back. The music's original width is retained while rotating and soaring across 3D space.

### 2. Full 3D Coordinate Trajectory Engine
Supports continuous sound movement along all 3 Cartesian axes:
- **X-Axis**: Left (-X) to Right (+X)
- **Y-Axis**: Bottom / Floor (-Y) to Top / Ceiling (+Y)
- **Z-Axis**: In-Front (-Z) to Behind (+Z)
- **Trajectory Modes**: 
  - `360° Horizontal Orbit`
  - `3D Helical Spiral (Top <-> Bottom)`
  - `Figure-8 Infinity Path`
  - `Vertical Fly-Over (Floor <-> Ceiling)`
  - `Manual XYZ Coordinates`

### 3. Procedural Algorithmic Room Impulse Response (No External WAVs)
The `ReverbPlugin` synthesizes physically inspired room impulse responses directly into memory:
- Early reflection tap cluster simulating room boundary reflections.
- Exponential late diffuse decay ($RT_{60}$ 0.3s to 8s).
- Frequency-dependent air damping (high frequencies absorb faster over time).
- Stereo decorrelation for wide spatial depth without comb filtering.

### 4. Real-time Pitch Shifting & Dimensional Chorus
- Two delay lines modulated in anti-phase ($180^\circ$) with Hann-windowed equal-power crossfading to eliminate discontinuity clicks.
- Chromatic semitone transpose, fine detune, and multi-voice dimensional stereo chorus.

### 5. Master A/B Comparison Switch
Instant toggle between `3D SOUND ENHANCED` and `ORIGINAL DIRECT SOUND` allowing instant acoustic verification of the spatial enhancement.

---

## 📁 File Structure

```
music_to_3d/
├── index.html                     # Responsive studio dashboard & radar UI
├── css/
│   └── style.css                  # Studio dark glassmorphism styling
├── js/
│   ├── app.js                     # Application lifecycle & Web Audio bootstrap
│   ├── audio/
│   │   ├── BaseAudioPlugin.js     # Abstract plugin base class with dry/wet & bypass
│   │   ├── Aura3D.js              # Drop-in facade (rack + plugins + presets)
│   │   ├── presets.js             # All presets
│   │   ├── AudioRack.js           # Chain sequence manager & routing rebuild engine
│   │   ├── DemoSongGenerator.js   # Procedural electronic synth song (OfflineAudioContext)
│   │   └── plugins/
│   │       ├── Spatial3DPlugin.js       # Binaural HRTF dual-panner 3D spatializer
│   │       ├── ReverbPlugin.js          # Procedural impulse response convolver
│   │       ├── PingPongDelayPlugin.js   # Stereo cross-feedback delay
│   │       ├── PitchModulatorPlugin.js  # Dual-delay pitch shifter & chorus
│   │       ├── ToneShaperPlugin.js      # 3D EQ & overhead air exciter
│   │       └── DynamicsGluePlugin.js    # Mastering glue compressor & limiter
│   └── ui/
│       ├── RadarVisualizer.js     # 3D perspective radar & spectrum aura canvas
│       └── UIController.js        # DOM bindings, presets, and rack reordering
├── package.json                   # Project metadata
├── server.js                      # Native zero-dependency HTTP server
└── README.md                      # Documentation
```


import { BaseAudioPlugin } from '../BaseAudioPlugin.js';

/**
 * Spatial3DPlugin - Immersive 3D Binaural Spatializer & Orbit Engine
 *
 * Uses Web Audio API HRTF (Head-Related Transfer Function) spatialization with:
 * - True Dual-Panner Stereo Binaural Sum (both L and R HRTF outputs preserved in stereo)
 * - Sub-Bass Anchor Crossover (keeps <120Hz punchy & centered while mids/highs orbit in 3D)
 * - Distance-compensated loudness & subtle rear-head air absorption filtering
 */
export class Spatial3DPlugin extends BaseAudioPlugin {
    constructor(audioCtx, id = 'spatial3d', name = '3D Spatial Orbit & Binaural HRTF') {
        super(audioCtx, id, name, 'Spatial');

        // Sub-bass anchor crossover (keeps low-end solid and phase-coherent)
        this.bassLowpass = this.ctx.createBiquadFilter();
        this.bassLowpass.type = 'lowpass';
        this.bassLowpass.frequency.value = 120;
        this.bassLowpass.Q.value = 0.707;

        this.bassAnchorGain = this.ctx.createGain();
        this.bassAnchorGain.gain.value = 1.0;

        this.spatialHighpass = this.ctx.createBiquadFilter();
        this.spatialHighpass.type = 'highpass';
        this.spatialHighpass.frequency.value = 120;
        this.spatialHighpass.Q.value = 0.707;

        // Dual Panner Nodes for Stereo Preservation (each outputs 2ch binaural stereo)
        this.pannerL = this.ctx.createPanner();
        this.pannerR = this.ctx.createPanner();
        this._configurePanner(this.pannerL);
        this._configurePanner(this.pannerR);
        this._configureListener();

        // Channel splitter (splits stereo into L=0, R=1)
        this.splitter = this.ctx.createChannelSplitter(2);

        // Stereo sum bus + subtle rear-head air absorption filter
        this.spatialSumGain = this.ctx.createGain();
        this.spatialSumGain.gain.value = 0.9;

        this.airFilter = this.ctx.createBiquadFilter();
        this.airFilter.type = 'lowpass';
        this.airFilter.frequency.value = 18000;
        this.airFilter.Q.value = 0.5;

        // Internal routing:
        // 1) Centered Sub-Bass Anchor:
        //    effectInput -> bassLowpass -> bassAnchorGain -> effectOutput
        this.effectInput.connect(this.bassLowpass);
        this.bassLowpass.connect(this.bassAnchorGain);
        this.bassAnchorGain.connect(this.effectOutput);

        // 2) 3D Spatialized Mids/Highs (full 2ch binaural output from each panner summed in stereo):
        //    effectInput -> spatialHighpass -> splitter
        //    splitter[0] -> pannerL -> spatialSumGain -> airFilter -> effectOutput
        //    splitter[1] -> pannerR -> spatialSumGain
        this.effectInput.connect(this.spatialHighpass);
        this.spatialHighpass.connect(this.splitter);
        this.splitter.connect(this.pannerL, 0);
        this.splitter.connect(this.pannerR, 1);

        this.pannerL.connect(this.spatialSumGain);
        this.pannerR.connect(this.spatialSumGain);
        this.spatialSumGain.connect(this.airFilter);
        this.airFilter.connect(this.effectOutput);

        // Register parameters
        this.registerParam('mode', {
            name: '3D Trajectory',
            type: 'select',
            defaultValue: 'orbit',
            options: [
                { value: 'orbit', label: '360° Horizontal Orbit (Classic 8D)' },
                { value: 'ambient_drift', label: 'Organic Ambient Drift (Smooth 3D)' },
                { value: 'spiral', label: '3D Helical Spiral (Top <-> Bottom)' },
                { value: 'figure8', label: 'Figure-8 Infinity Path' },
                { value: 'elevation_sweep', label: 'Vertical Fly-Over (Floor <-> Ceiling)' },
                { value: 'manual', label: 'Manual XYZ Coordinates' }
            ]
        });

        this.registerParam('orbitSpeed', {
            name: 'Orbit Speed',
            min: 0.03,
            max: 1.5,
            step: 0.01,
            defaultValue: 0.12,
            unit: 'Hz'
        });

        this.registerParam('radius', {
            name: 'Orbit Radius / Distance',
            min: 0.8,
            max: 6.0,
            step: 0.1,
            defaultValue: 2.2,
            unit: 'm'
        });

        this.registerParam('elevationRange', {
            name: 'Vertical Height Swing (Top/Bottom)',
            min: 0.0,
            max: 3.5,
            step: 0.1,
            defaultValue: 0.9,
            unit: 'm'
        });

        this.registerParam('stereoSpread', {
            name: 'Stereo Soundstage Width',
            min: 0.2,
            max: 2.2,
            step: 0.05,
            defaultValue: 1.05,
            unit: 'rad'
        });

        this.registerParam('bassAnchorFreq', {
            name: 'Sub-Bass Center Anchor (0 = Off)',
            min: 0,
            max: 220,
            step: 10,
            defaultValue: 120,
            unit: 'Hz'
        });

        this.registerParam('manualX', {
            name: 'Position X (Left <-> Right)',
            min: -5.0,
            max: 5.0,
            step: 0.1,
            defaultValue: 0.0,
            unit: 'm'
        });

        this.registerParam('manualY', {
            name: 'Position Y (Bottom <-> Top)',
            min: -5.0,
            max: 5.0,
            step: 0.1,
            defaultValue: 0.0,
            unit: 'm'
        });

        this.registerParam('manualZ', {
            name: 'Position Z (Behind <-> Front)',
            min: -5.0,
            max: 5.0,
            step: 0.1,
            defaultValue: -2.0,
            unit: 'm'
        });

        // Current trajectory state for visualizers and engine
        this.currentCoords = {
            center: { x: 0, y: 0, z: -2.2 },
            left: { x: -1.0, y: 0, z: -1.9 },
            right: { x: 1.0, y: 0, z: -1.9 },
            azimuthDeg: 180,
            elevationDeg: 0,
            distance: 2.2
        };

        this.angle = Math.PI; // Start in front of listener (-Z)
        this.lastTime = performance.now();
        this._isDestroyed = false;

        this._updateBassAnchor(this.params.bassAnchorFreq, 0.01);
        this._updatePannerPositions(0, 0, -2.2, 0.01);

        // Start animation / positioning loop
        this._tick = this._tick.bind(this);
        requestAnimationFrame(this._tick);
    }

    _configurePanner(panner) {
        panner.panningModel = 'HRTF';
        panner.distanceModel = 'inverse';
        panner.refDistance = 1.6;
        panner.maxDistance = 10000;
        // Gentle rolloff preserves perceived loudness while still giving depth cues
        panner.rolloffFactor = 0.35;
        panner.coneInnerAngle = 360;
        panner.coneOuterAngle = 0;
        panner.coneOuterGain = 0;
    }

    _configureListener() {
        const listener = this.ctx.listener;
        const now = this.ctx.currentTime;
        if (listener.positionX) {
            listener.positionX.setValueAtTime(0, now);
            listener.positionY.setValueAtTime(0, now);
            listener.positionZ.setValueAtTime(0, now);
            listener.forwardX.setValueAtTime(0, now);
            listener.forwardY.setValueAtTime(0, now);
            listener.forwardZ.setValueAtTime(-1, now);
            listener.upX.setValueAtTime(0, now);
            listener.upY.setValueAtTime(1, now);
            listener.upZ.setValueAtTime(0, now);
        } else if (listener.setOrientation) {
            listener.setPosition(0, 0, 0);
            listener.setOrientation(0, 0, -1, 0, 1, 0);
        }
    }

    _updateBassAnchor(freq, rampTime = 0.03) {
        const now = this.ctx.currentTime;
        if (freq <= 25) {
            // Bypass sub-bass crossover: send full range to 3D panners
            this.bassAnchorGain.gain.setTargetAtTime(0.0, now, rampTime);
            this.spatialHighpass.frequency.setTargetAtTime(15, now, rampTime);
        } else {
            this.bassAnchorGain.gain.setTargetAtTime(1.0, now, rampTime);
            this.bassLowpass.frequency.setTargetAtTime(freq, now, rampTime);
            this.spatialHighpass.frequency.setTargetAtTime(freq, now, rampTime);
        }
    }

    onParamChange(key, value, rampTime) {
        if (key === 'bassAnchorFreq') {
            this._updateBassAnchor(value, rampTime);
        } else if (this.params.mode === 'manual') {
            this._updatePannerPositions(
                this.params.manualX,
                this.params.manualY,
                this.params.manualZ,
                rampTime
            );
        }
    }

    _tick(currentTime) {
        if (this._isDestroyed) return;

        const dt = Math.min(0.1, (currentTime - this.lastTime) / 1000);
        this.lastTime = currentTime;

        if (this.enabled) {
            const mode = this.params.mode;
            const speed = this.params.orbitSpeed * Math.PI * 2; // rad/sec
            const radius = this.params.radius;
            const elevRange = this.params.elevationRange;

            let x = 0, y = 0, z = 0;

            if (mode === 'orbit') {
                this.angle += speed * dt;
                x = Math.sin(this.angle) * radius;
                z = Math.cos(this.angle) * radius;
                y = Math.sin(this.angle * 0.5) * (elevRange * 0.45);
            } else if (mode === 'ambient_drift') {
                // Organic non-repetitive Lissajous drift for relaxing 3D immersion
                this.angle += speed * dt;
                x = Math.sin(this.angle) * radius * (0.85 + 0.15 * Math.cos(this.angle * 0.37));
                z = Math.cos(this.angle * 0.83) * radius;
                y = Math.sin(this.angle * 0.41) * (elevRange * 0.65);
            } else if (mode === 'spiral') {
                this.angle += speed * dt;
                x = Math.sin(this.angle) * radius;
                z = Math.cos(this.angle) * radius;
                y = Math.sin(this.angle * 0.35) * elevRange;
            } else if (mode === 'figure8') {
                this.angle += speed * dt;
                x = Math.sin(this.angle) * radius;
                z = Math.sin(this.angle * 2) * (radius * 0.65);
                y = Math.cos(this.angle) * (elevRange * 0.6);
            } else if (mode === 'elevation_sweep') {
                this.angle += speed * dt;
                x = Math.sin(this.angle * 0.35) * (radius * 0.45);
                y = Math.sin(this.angle) * elevRange;
                z = Math.cos(this.angle) * radius;
            } else if (mode === 'manual') {
                x = this.params.manualX;
                y = this.params.manualY;
                z = this.params.manualZ;
            }

            this._updatePannerPositions(x, y, z, 0.025);
        }

        requestAnimationFrame(this._tick);
    }

    _updatePannerPositions(centerX, centerY, centerZ, rampTime = 0.025) {
        const spread = this.params.stereoSpread;
        const now = this.ctx.currentTime;

        const currentAzimuth = Math.atan2(centerX, centerZ);
        const horizDist = Math.hypot(centerX, centerZ) || 0.001;

        const angleL = currentAzimuth - spread * 0.5;
        const angleR = currentAzimuth + spread * 0.5;

        const xL = Math.sin(angleL) * horizDist;
        const zL = Math.cos(angleL) * horizDist;
        const yL = centerY;

        const xR = Math.sin(angleR) * horizDist;
        const zR = Math.cos(angleR) * horizDist;
        const yR = centerY;

        if (this.pannerL.positionX) {
            this.pannerL.positionX.setTargetAtTime(xL, now, rampTime);
            this.pannerL.positionY.setTargetAtTime(yL, now, rampTime);
            this.pannerL.positionZ.setTargetAtTime(zL, now, rampTime);

            this.pannerR.positionX.setTargetAtTime(xR, now, rampTime);
            this.pannerR.positionY.setTargetAtTime(yR, now, rampTime);
            this.pannerR.positionZ.setTargetAtTime(zR, now, rampTime);
        } else {
            this.pannerL.setPosition(xL, yL, zL);
            this.pannerR.setPosition(xR, yR, zR);
        }

        // Subtle rear-head air absorption: when z > 0 (behind head), gently warm highs
        const totalDist = Math.hypot(centerX, centerY, centerZ);
        const behindFactor = Math.max(0, centerZ / (horizDist || 1)); // 0 in front, 1 directly behind
        const targetCutoff = Math.max(8500, 18500 - behindFactor * 5500 - Math.max(0, totalDist - 2) * 600);
        this.airFilter.frequency.setTargetAtTime(targetCutoff, now, 0.04);

        this.currentCoords = {
            center: { x: centerX, y: centerY, z: centerZ },
            left: { x: xL, y: yL, z: zL },
            right: { x: xR, y: yR, z: zR },
            azimuthDeg: ((currentAzimuth * 180 / Math.PI) + 360) % 360,
            elevationDeg: Math.atan2(centerY, horizDist) * 180 / Math.PI,
            distance: totalDist
        };
    }

    getCurrentCoords() {
        return this.currentCoords;
    }

    destroy() {
        this._isDestroyed = true;
        super.destroy();
        this.bassLowpass.disconnect();
        this.bassAnchorGain.disconnect();
        this.spatialHighpass.disconnect();
        this.splitter.disconnect();
        this.pannerL.disconnect();
        this.pannerR.disconnect();
        this.spatialSumGain.disconnect();
        this.airFilter.disconnect();
    }
}

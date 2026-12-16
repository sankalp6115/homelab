import { BaseAudioPlugin } from '../BaseAudioPlugin.js';

/**
 * Spatial3DPlugin - Immersive 3D Binaural Spatializer & Orbit Engine
 * 
 * Uses Web Audio API HRTF (Head-Related Transfer Function) spatialization.
 * 
 * PRO AUDIO FEATURE:
 * Standard Web Audio PannerNode downmixes stereo music into a mono point source.
 * This plugin implements a Dual-Panner Stereo Preservation Engine:
 * It splits stereo channels (L/R) and applies an angular stereo separation offset
 * so the song's original stereo depth, backing vocals, and width are preserved
 * while dynamically revolving, climbing (top), diving (bottom), and orbiting the listener!
 */
export class Spatial3DPlugin extends BaseAudioPlugin {
    constructor(audioCtx, id = 'spatial3d', name = '3D Spatial Orbit & Binaural HRTF') {
        super(audioCtx, id, name, 'Spatial');

        // Dual Panner Nodes for Stereo Preservation
        this.pannerL = this.ctx.createPanner();
        this.pannerR = this.ctx.createPanner();
        this._configurePanner(this.pannerL);
        this._configurePanner(this.pannerR);
        this._configureListener();

        // Channel splitter & merger
        this.splitter = this.ctx.createChannelSplitter(2);
        this.merger = this.ctx.createChannelMerger(2);

        // Internal routing:
        // effectInput -> splitter -> [L -> pannerL -> merger L]
        //                         -> [R -> pannerR -> merger R] -> effectOutput
        this.effectInput.connect(this.splitter);
        this.splitter.connect(this.pannerL, 0);
        this.splitter.connect(this.pannerR, 1);

        this.pannerL.connect(this.merger, 0, 0);
        this.pannerR.connect(this.merger, 0, 1);
        this.merger.connect(this.effectOutput);

        // Register parameters
        this.registerParam('mode', {
            name: '3D Trajectory',
            type: 'select',
            defaultValue: 'orbit',
            options: [
                { value: 'orbit', label: '360° Horizontal Orbit' },
                { value: 'spiral', label: '3D Helical Spiral (Top <-> Bottom)' },
                { value: 'figure8', label: 'Figure-8 Infinity Path' },
                { value: 'elevation_sweep', label: 'Vertical Fly-Over (Floor <-> Ceiling)' },
                { value: 'manual', label: 'Manual XYZ Coordinates' }
            ]
        });

        this.registerParam('orbitSpeed', {
            name: 'Orbit Speed',
            min: 0.05,
            max: 2.0,
            step: 0.01,
            defaultValue: 0.35,
            unit: 'Hz'
        });

        this.registerParam('radius', {
            name: 'Orbit Radius / Distance',
            min: 0.5,
            max: 8.0,
            step: 0.1,
            defaultValue: 2.5,
            unit: 'm'
        });

        this.registerParam('elevationRange', {
            name: 'Vertical Height Swing (Top/Bottom)',
            min: 0.0,
            max: 4.0,
            step: 0.1,
            defaultValue: 1.5,
            unit: 'm'
        });

        this.registerParam('stereoSpread', {
            name: 'Stereo Soundstage Width',
            min: 0.1,
            max: 1.5,
            step: 0.05,
            defaultValue: 0.7,
            unit: 'rad'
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
            defaultValue: 2.0,
            unit: 'm'
        });

        // Current trajectory state for visualizers and engine
        this.currentCoords = {
            center: { x: 0, y: 0, z: 2 },
            left: { x: -0.5, y: 0, z: 2 },
            right: { x: 0.5, y: 0, z: 2 },
            azimuthDeg: 0,
            elevationDeg: 0,
            distance: 2
        };

        this.angle = 0;
        this.lastTime = performance.now();
        this._isDestroyed = false;

        // Start animation / positioning loop
        this._tick = this._tick.bind(this);
        requestAnimationFrame(this._tick);
    }

    _configurePanner(panner) {
        panner.panningModel = 'HRTF'; // Head-Related Transfer Function for binaural realism
        panner.distanceModel = 'inverse';
        panner.refDistance = 1.0;
        panner.maxDistance = 10000;
        panner.rolloffFactor = 1.0;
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

    onParamChange(key, value, rampTime) {
        // Immediate handling if manual mode coordinates change
        if (this.params.mode === 'manual') {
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

        const dt = (currentTime - this.lastTime) / 1000;
        this.lastTime = currentTime;

        if (this.enabled) {
            const mode = this.params.mode;
            const speed = this.params.orbitSpeed * Math.PI * 2; // rad/sec
            const radius = this.params.radius;
            const elevRange = this.params.elevationRange;

            let x = 0, y = 0, z = 0;

            if (mode === 'orbit') {
                // Smooth 360-degree rotation on horizontal plane with subtle height tilt
                this.angle += speed * dt;
                x = Math.sin(this.angle) * radius;
                z = Math.cos(this.angle) * radius;
                y = Math.sin(this.angle * 0.5) * (elevRange * 0.5);
            } else if (mode === 'spiral') {
                // Helical spiral ascending to top ceiling and descending to floor
                this.angle += speed * dt;
                x = Math.sin(this.angle) * radius;
                z = Math.cos(this.angle) * radius;
                // Vertical cycle oscillating between -elevRange and +elevRange
                y = Math.sin(this.angle * 0.3) * elevRange;
            } else if (mode === 'figure8') {
                // Lemniscate 3D trajectory
                this.angle += speed * dt;
                x = Math.sin(this.angle) * radius;
                z = Math.sin(this.angle * 2) * (radius * 0.6);
                y = Math.cos(this.angle) * (elevRange * 0.7);
            } else if (mode === 'elevation_sweep') {
                // Dramatic top to bottom fly-over (above head down to feet)
                this.angle += speed * dt;
                x = Math.sin(this.angle * 0.3) * (radius * 0.4);
                y = Math.sin(this.angle) * elevRange;
                z = Math.cos(this.angle) * radius;
            } else if (mode === 'manual') {
                x = this.params.manualX;
                y = this.params.manualY;
                z = this.params.manualZ;
            }

            this._updatePannerPositions(x, y, z, 0.02);
        }

        requestAnimationFrame(this._tick);
    }

    _updatePannerPositions(centerX, centerY, centerZ, rampTime = 0.02) {
        const spread = this.params.stereoSpread; // angular stereo width in radians
        const now = this.ctx.currentTime;

        // Current polar angle in horizontal plane
        const currentAzimuth = Math.atan2(centerX, centerZ);
        const distance = Math.hypot(centerX, centerZ) || 0.001;

        // Left channel panner offset by -spread/2, Right channel by +spread/2
        const angleL = currentAzimuth - spread * 0.5;
        const angleR = currentAzimuth + spread * 0.5;

        const xL = Math.sin(angleL) * distance;
        const zL = Math.cos(angleL) * distance;
        const yL = centerY;

        const xR = Math.sin(angleR) * distance;
        const zR = Math.cos(angleR) * distance;
        const yR = centerY;

        // Web Audio Panner position update (with AudioParam ramp if available, or direct fallback)
        if (this.pannerL.positionX) {
            this.pannerL.positionX.setTargetAtTime(xL, now, rampTime);
            this.pannerL.positionY.setTargetAtTime(yL, now, rampTime);
            this.pannerL.positionZ.setTargetAtTime(zL, now, rampTime);

            this.pannerR.positionX.setTargetAtTime(xR, now, rampTime);
            this.pannerR.positionY.setTargetAtTime(yR, now, rampTime);
            this.pannerR.positionZ.setTargetAtTime(zR, now, rampTime);
        } else {
            // Older browser fallback
            this.pannerL.setPosition(xL, yL, zL);
            this.pannerR.setPosition(xR, yR, zR);
        }

        // Store positions for radar visualizer
        this.currentCoords = {
            center: { x: centerX, y: centerY, z: centerZ },
            left: { x: xL, y: yL, z: zL },
            right: { x: xR, y: yR, z: zR },
            azimuthDeg: ((currentAzimuth * 180 / Math.PI) + 360) % 360,
            elevationDeg: Math.atan2(centerY, Math.hypot(centerX, centerZ)) * 180 / Math.PI,
            distance: Math.hypot(centerX, centerY, centerZ)
        };
    }

    /**
     * Get current 3D coordinates for external radar visualizers
     */
    getCurrentCoords() {
        return this.currentCoords;
    }

    destroy() {
        this._isDestroyed = true;
        super.destroy();
        this.splitter.disconnect();
        this.pannerL.disconnect();
        this.pannerR.disconnect();
        this.merger.disconnect();
    }
}

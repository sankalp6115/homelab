import { BaseAudioPlugin } from '../BaseAudioPlugin.js';

const DEG = Math.PI / 180;
const TWO_PI = Math.PI * 2;
const STEP = 0.025;        // control-rate step (25 ms)
const LOOKAHEAD = 0.4;     // schedule this far ahead on the audio clock
const TICK_MS = 50;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/**
 * Spatial3DPlugin v2 - 8D / binaural orbit engine
 *
 * What makes it sound like "real" 8D (vs. a plain HRTF panner):
 *  1. Slow, musical motion (one lap every ~10-20 s) driven by the AUDIO clock,
 *     scheduled ahead of time -> smooth, and keeps rotating in background tabs.
 *  2. Bass management: everything below `bassKeep` Hz stays centred (sub never wanders).
 *  3. Rear cues: HRTF alone is weak at front/back, so sources behind get a
 *     low-pass "head shadow" + slight level dip.
 *  4. Correct stereo orientation: the virtual speaker pair rotates rigidly, with
 *     L on your left when in front.
 *  5. Two stereo modes: 'full' (whole mix revolves) or 'center' (vocals/drums circle you,
 *     wide stereo content stays put as an ambient bed - no phasey dry/wet mixing).
 *  6. HRTF latency is measured and the un-spatialised paths are delay-matched.
 *
 * Coordinates: azimuth 0 = front, +90 = right, 180 = behind. Front is -Z (Web Audio).
 */
export class Spatial3DPlugin extends BaseAudioPlugin {
    constructor(audioCtx, id = 'spatial3d', name = '3D Spatial Orbit & Binaural HRTF') {
        super(audioCtx, id, name, 'Spatial');
        const c = this.ctx;

        // ---------- Parameters ----------
        this.registerParam('mode', {
            name: '3D Trajectory', type: 'select', defaultValue: 'orbit',
            options: [
                { value: 'orbit', label: '360° Horizontal Orbit' },
                { value: 'spiral', label: '3D Helical Spiral (Top <-> Bottom)' },
                { value: 'figure8', label: 'Front Figure-8 Sweep' },
                { value: 'flyover', label: 'Vertical Fly-Over (Front > Top > Back)' },
                { value: 'manual', label: 'Fixed Position (Azimuth / Elevation)' }
            ]
        });
        this.registerParam('imageMode', {
            name: 'Stereo Handling', type: 'select', defaultValue: 'full',
            options: [
                { value: 'full', label: 'Full Rotation (whole mix revolves)' },
                { value: 'center', label: 'Center Orbit (vocals/drums circle, wide bed stays)' }
            ]
        });
        this.registerParam('direction', {
            name: 'Direction', type: 'select', defaultValue: 'cw',
            options: [{ value: 'cw', label: 'Clockwise' }, { value: 'ccw', label: 'Counter-clockwise' }]
        });
        this.registerParam('orbitPeriod', { name: 'Time per Lap', min: 3, max: 40, step: 0.5, defaultValue: 14, unit: 's' });
        this.registerParam('radius', { name: 'Distance', min: 1, max: 8, step: 0.1, defaultValue: 2.5, unit: 'm' });
        this.registerParam('elevationSwing', { name: 'Height Swing', min: 0, max: 45, step: 1, defaultValue: 8, unit: '°' });
        this.registerParam('stereoWidth', { name: 'Stereo Width (Full mode)', min: 0, max: 120, step: 5, defaultValue: 40, unit: '°' });
        this.registerParam('bedLevel', { name: 'Ambient Bed Level (Center mode)', min: 0, max: 1.2, step: 0.05, defaultValue: 1.0, unit: 'x' });
        this.registerParam('bassKeep', { name: 'Keep Bass Centered Below', min: 60, max: 300, step: 10, defaultValue: 140, unit: 'Hz' });
        this.registerParam('rearCutoff', { name: 'Rear Shadow (Low-pass Behind You)', min: 2000, max: 20000, step: 250, defaultValue: 6500, unit: 'Hz' });
        this.registerParam('manualAzimuth', { name: 'Fixed Azimuth', min: -180, max: 180, step: 5, defaultValue: 0, unit: '°' });
        this.registerParam('manualElevation', { name: 'Fixed Elevation', min: -60, max: 80, step: 5, defaultValue: 0, unit: '°' });

        // ---------- Bass / high-band split (Linkwitz-Riley 4th order) ----------
        const filt = (type) => { const f = c.createBiquadFilter(); f.type = type; f.frequency.value = 140; f.Q.value = Math.SQRT1_2; return f; };
        this.lp1 = filt('lowpass'); this.lp2 = filt('lowpass');
        this.hp1 = filt('highpass'); this.hp2 = filt('highpass');
        this.lowDelay = c.createDelay(0.05);
        this.bedDelay = c.createDelay(0.05);
        this.lowDelay.delayTime.value = this.bedDelay.delayTime.value = 0.0058; // refined by calibration below

        this.effectInput.connect(this.lp1); this.lp1.connect(this.lp2);
        this.lp2.connect(this.lowDelay); this.lowDelay.connect(this.effectOutput);
        this.effectInput.connect(this.hp1); this.hp1.connect(this.hp2);

        // ---------- Matrix: stereo high band -> voice A / voice B feeds, and static bed ----------
        this.splitter = c.createChannelSplitter(2);
        this.hp2.connect(this.splitter);
        const g = (v = 0) => { const n = c.createGain(); n.gain.value = v; return n; };
        const mono = (n) => { n.channelCount = 1; n.channelCountMode = 'explicit'; return n; };
        this.aL = g(); this.aR = g(); this.bL = g(); this.bR = g();
        this.feedA = mono(g(1)); this.feedB = mono(g(1));
        this.splitter.connect(this.aL, 0); this.splitter.connect(this.aR, 1);
        this.splitter.connect(this.bL, 0); this.splitter.connect(this.bR, 1);
        this.aL.connect(this.feedA); this.aR.connect(this.feedA);
        this.bL.connect(this.feedB); this.bR.connect(this.feedB);

        // static side bed: L' = (L-R)/2, R' = -(L-R)/2
        this.bedLL = g(0.5); this.bedLR = g(-0.5); this.bedRL = g(-0.5); this.bedRR = g(0.5);
        this.bedL = mono(g(1)); this.bedR = mono(g(1));
        this.bedMerger = c.createChannelMerger(2);
        this.splitter.connect(this.bedLL, 0); this.splitter.connect(this.bedLR, 1);
        this.splitter.connect(this.bedRL, 0); this.splitter.connect(this.bedRR, 1);
        this.bedLL.connect(this.bedL); this.bedLR.connect(this.bedL);
        this.bedRL.connect(this.bedR); this.bedRR.connect(this.bedR);
        this.bedL.connect(this.bedMerger, 0, 0); this.bedR.connect(this.bedMerger, 0, 1);
        this.bedMerger.connect(this.bedDelay); this.bedDelay.connect(this.effectOutput);

        // ---------- Two HRTF voices ----------
        this.trim = g(1);
        this.trim.connect(this.effectOutput);
        this.voices = ['A', 'B'].map((tag) => {
            const feed = tag === 'A' ? this.feedA : this.feedB;
            const rearLP = c.createBiquadFilter(); rearLP.type = 'lowpass'; rearLP.Q.value = 0.5; rearLP.frequency.value = 20000;
            const rearGain = g(1);
            const panner = c.createPanner();
            panner.panningModel = 'HRTF';
            panner.distanceModel = 'inverse';
            panner.refDistance = 1; panner.maxDistance = 10000; panner.rolloffFactor = 0.5;
            panner.coneInnerAngle = 360; panner.coneOuterAngle = 0; panner.coneOuterGain = 0;
            feed.connect(rearLP); rearLP.connect(rearGain); rearGain.connect(panner); panner.connect(this.trim);
            return { tag, rearLP, rearGain, panner };
        });
        this._configureListener();

        // ---------- Motion model (audio-clock based) ----------
        const t0 = c.currentTime;
        this._segments = [{ t: t0, phase: 0, rate: 1 / this.params.orbitPeriod }];
        this._schedTime = -1;
        this._destroyed = false;
        this._lastPos = null;

        this._applyFilters();
        this._applyMix(0.01);
        this._applyTrim(0.01);
        this._timer = setInterval(() => this._tick(), TICK_MS);

        Spatial3DPlugin.measureHrtfLatency(c.sampleRate).then((d) => {
            if (!this._destroyed && d > 0 && d < 0.03) {
                this.lowDelay.delayTime.value = d;
                this.bedDelay.delayTime.value = d;
            }
        });
    }

    /** Render an impulse through an HRTF panner offline to find its latency (differs per browser). */
    static measureHrtfLatency(sampleRate) {
        Spatial3DPlugin._latencyCache = Spatial3DPlugin._latencyCache || {};
        if (Spatial3DPlugin._latencyCache[sampleRate]) return Spatial3DPlugin._latencyCache[sampleRate];
        const p = (async () => {
            try {
                const len = 2048;
                const off = new OfflineAudioContext(2, len, sampleRate);
                const buf = off.createBuffer(1, len, sampleRate);
                buf.getChannelData(0)[0] = 1;
                const src = off.createBufferSource(); src.buffer = buf;
                const pan = off.createPanner();
                pan.panningModel = 'HRTF'; pan.rolloffFactor = 0;
                pan.positionX.value = 0; pan.positionY.value = 0; pan.positionZ.value = -1;
                src.connect(pan); pan.connect(off.destination); src.start(0);
                const out = await off.startRendering();
                const a = out.getChannelData(0), b = out.getChannelData(1);
                let best = 0, idx = 0;
                for (let i = 0; i < len; i++) { const e = a[i] * a[i] + b[i] * b[i]; if (e > best) { best = e; idx = i; } }
                return idx / sampleRate;
            } catch (e) { return 0; }
        })();
        Spatial3DPlugin._latencyCache[sampleRate] = p;
        return p;
    }

    _configureListener() {
        const l = this.ctx.listener, now = this.ctx.currentTime;
        if (l.positionX) {
            [['positionX', 0], ['positionY', 0], ['positionZ', 0], ['forwardX', 0], ['forwardY', 0],
             ['forwardZ', -1], ['upX', 0], ['upY', 1], ['upZ', 0]].forEach(([k, v]) => l[k].setValueAtTime(v, now));
        } else if (l.setOrientation) {
            l.setPosition(0, 0, 0); l.setOrientation(0, 0, -1, 0, 1, 0);
        }
    }

    // ---------------- parameter handling ----------------
    onParamChange(key, value, rampTime) {
        if (key === 'orbitPeriod' || key === 'direction') this._retime();
        else if (key === 'imageMode' || key === 'bedLevel') this._applyMix(0.05);
        else if (key === 'radius') this._applyTrim(0.05);
        else if (key === 'bassKeep') this._applyFilters();
    }

    setState(state) {
        super.setState(state);
        this._retime();
        this._applyMix(0.05);
        this._applyTrim(0.05);
        this._applyFilters();
    }

    _applyFilters() {
        const f = this.params.bassKeep, now = this.ctx.currentTime;
        [this.lp1, this.lp2, this.hp1, this.hp2].forEach((n) => n.frequency.setTargetAtTime(f, now, 0.03));
    }

    _applyTrim(ramp) {
        const r = this.params.radius;
        // cancel the inverse-distance attenuation at the nominal radius so loudness stays constant
        const comp = 1 + 0.5 * (r - 1);
        this.trim.gain.setTargetAtTime(comp * 0.9, this.ctx.currentTime, ramp);
    }

    _applyMix(ramp) {
        const now = this.ctx.currentTime;
        const full = this.params.imageMode === 'full';
        const set = (n, v) => n.gain.setTargetAtTime(v, now, ramp);
        set(this.aL, full ? 1 : 0.5); set(this.aR, full ? 0 : 0.5);
        set(this.bL, 0); set(this.bR, full ? 1 : 0);
        const bed = full ? 0 : this.params.bedLevel;
        set(this.bedL, bed); set(this.bedR, bed);
    }

    _retime() {
        const tb = Math.max(this._schedTime, this.ctx.currentTime);
        const phase = this._phaseAt(tb);
        const rate = (this.params.direction === 'ccw' ? -1 : 1) / this.params.orbitPeriod;
        const last = this._segments[this._segments.length - 1];
        if (last.t === tb) { last.rate = rate; last.phase = phase; }
        else this._segments.push({ t: tb, phase, rate });
        if (this._segments.length > 24) this._segments.shift();
    }

    // ---------------- motion model ----------------
    _phaseAt(t) {
        const s = this._segments;
        let seg = s[0];
        for (let i = s.length - 1; i >= 0; i--) { if (s[i].t <= t) { seg = s[i]; break; } }
        return seg.phase + (t - seg.t) * seg.rate;   // cycles
    }

    _centerAt(t) {
        const P = this.params;
        const p = this._phaseAt(t) * TWO_PI;
        const d = P.radius, sw = P.elevationSwing * DEG;
        let az = 0, el = 0, x, y, z;
        switch (P.mode) {
            case 'spiral': az = p; el = sw * Math.sin(p * 0.25); break;
            case 'figure8': az = 100 * DEG * Math.sin(p); el = sw * Math.sin(2 * p); break;
            case 'manual': az = P.manualAzimuth * DEG; el = P.manualElevation * DEG; break;
            case 'flyover': break;
            default: az = p; el = sw * Math.sin(p * 0.5);
        }
        if (P.mode === 'flyover') {
            x = 0.3 * d * Math.sin(p * 0.5);
            y = d * Math.sin(p);
            z = -d * Math.cos(p);
        } else {
            x = d * Math.cos(el) * Math.sin(az);
            y = d * Math.sin(el);
            z = -d * Math.cos(el) * Math.cos(az);
        }
        return { x, y, z };
    }

    static _rotY(v, a) {
        const c = Math.cos(a), s = Math.sin(a);
        return { x: v.x * c - v.z * s, y: v.y, z: v.z * c + v.x * s };
    }

    _voicesAt(t) {
        const P = this.params;
        const center = this._centerAt(t);
        const full = P.imageMode === 'full';
        const half = full ? (P.stereoWidth * DEG) / 2 : 0;
        const pos = [Spatial3DPlugin._rotY(center, -half), Spatial3DPlugin._rotY(center, +half)];
        const fHigh = Math.min(20000, this.ctx.sampleRate * 0.45);
        const voices = pos.map((v) => {
            const az = Math.atan2(v.x, -v.z), el = Math.atan2(v.y, Math.hypot(v.x, v.z));
            const rear = 0.5 * (1 - Math.cos(az)) * Math.cos(el) * Math.cos(el);
            const cutoff = fHigh * Math.pow(clamp(P.rearCutoff, 1000, fHigh) / fHigh, rear);
            return { ...v, az, el, cutoff, gain: Math.pow(10, (-2 * rear) / 20) };
        });
        return { center, voices };
    }

    _scheduleAt(t, first) {
        const { voices } = this._voicesAt(t);
        const set = (param, v) => first ? param.setValueAtTime(v, t) : param.linearRampToValueAtTime(v, t);
        this.voices.forEach((voice, i) => {
            const s = voices[i], p = voice.panner;
            if (p.positionX) {
                set(p.positionX, s.x); set(p.positionY, s.y); set(p.positionZ, s.z);
            } else p.setPosition(s.x, s.y, s.z);
            set(voice.rearLP.frequency, s.cutoff);
            set(voice.rearGain.gain, s.gain);
        });
    }

    _tick() {
        if (this._destroyed || !this.enabled) return;
        const now = this.ctx.currentTime;
        if (this._schedTime < now) {       // first run, re-enable, or main thread stalled
            this._schedTime = now;
            this._scheduleAt(now, true);
        }
        const horizon = now + LOOKAHEAD;
        while (this._schedTime < horizon) {
            this._schedTime += STEP;
            this._scheduleAt(this._schedTime, false);
        }
    }

    /** What the listener is hearing right now (for the radar). */
    getCurrentCoords() {
        const lat = this.ctx.outputLatency || this.ctx.baseLatency || 0;
        const t = this.ctx.currentTime - lat;
        const { center, voices } = this._voicesAt(t);
        const full = this.params.imageMode === 'full';
        const azc = Math.atan2(center.x, -center.z);
        return {
            imageMode: this.params.imageMode,
            center,
            left: full ? { x: voices[0].x, y: voices[0].y, z: voices[0].z } : center,
            right: full ? { x: voices[1].x, y: voices[1].y, z: voices[1].z } : center,
            azimuthDeg: ((azc / DEG) + 360) % 360,
            elevationDeg: Math.atan2(center.y, Math.hypot(center.x, center.z)) / DEG,
            distance: Math.hypot(center.x, center.y, center.z)
        };
    }

    destroy() {
        this._destroyed = true;
        clearInterval(this._timer);
        super.destroy();
        [this.lp1, this.lp2, this.hp1, this.hp2, this.lowDelay, this.bedDelay, this.splitter, this.trim,
         this.aL, this.aR, this.bL, this.bR, this.feedA, this.feedB, this.bedL, this.bedR, this.bedMerger,
         this.bedLL, this.bedLR, this.bedRL, this.bedRR].forEach((n) => { try { n.disconnect(); } catch (e) {} });
        this.voices.forEach((v) => { try { v.rearLP.disconnect(); v.rearGain.disconnect(); v.panner.disconnect(); } catch (e) {} });
    }
}

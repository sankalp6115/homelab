import { BaseAudioPlugin } from '../BaseAudioPlugin.js';

/**
 * ReverbPlugin v2 - procedural stereo room
 *  - early reflections + diffuse tail with FREQUENCY-DEPENDENT decay (highs die first, like air)
 *  - low-cut on the reverb input so bass doesn't turn to mud
 *  - two convolvers cross-faded, so changing decay/room never pops
 */
export class ReverbPlugin extends BaseAudioPlugin {
    constructor(audioCtx, id = 'reverb', name = '3D Spatial Acoustic Reverb') {
        super(audioCtx, id, name, 'Acoustics');
        const c = this.ctx;

        this.lowCutFilter = c.createBiquadFilter();
        this.lowCutFilter.type = 'highpass';
        this.lowCutFilter.frequency.value = 200;
        this.lowCutFilter.Q.value = 0.7;

        this.preDelayNode = c.createDelay(1.0);
        this.dampingFilter = c.createBiquadFilter();
        this.dampingFilter.type = 'lowpass';
        this.dampingFilter.frequency.value = 7500;
        this.dampingFilter.Q.value = 0.7;

        this.convA = c.createConvolver(); this.convB = c.createConvolver();
        this.gainA = c.createGain(); this.gainB = c.createGain();
        this.gainA.gain.value = 1; this.gainB.gain.value = 0;
        this._active = 'A';

        this.effectInput.connect(this.lowCutFilter);
        this.lowCutFilter.connect(this.preDelayNode);
        this.preDelayNode.connect(this.convA); this.preDelayNode.connect(this.convB);
        this.convA.connect(this.gainA); this.convB.connect(this.gainB);
        this.gainA.connect(this.dampingFilter); this.gainB.connect(this.dampingFilter);
        this.dampingFilter.connect(this.effectOutput);

        this.registerParam('decayTime', { name: 'Decay Time (RT60)', min: 0.3, max: 8.0, step: 0.1, defaultValue: 2.4, unit: 's' });
        this.registerParam('preDelay', { name: 'Pre-Delay', min: 0, max: 120, step: 1, defaultValue: 22, unit: 'ms' });
        this.registerParam('damping', { name: 'Acoustic Damping', min: 1000, max: 18000, step: 200, defaultValue: 7500, unit: 'Hz' });
        this.registerParam('roomSize', { name: 'Room Space Size', min: 0.2, max: 2.0, step: 0.1, defaultValue: 1.0, unit: 'x' });
        this.registerParam('lowCut', { name: 'Reverb Low Cut', min: 20, max: 600, step: 10, defaultValue: 200, unit: 'Hz' });

        this.setWetDry(0.30);
        this.convA.buffer = this._buildImpulse();
        this._updatePreDelay();
    }

    onParamChange(key, value, rampTime) {
        const now = this.ctx.currentTime;
        if (key === 'damping') this.dampingFilter.frequency.setTargetAtTime(value, now, rampTime);
        else if (key === 'lowCut') this.lowCutFilter.frequency.setTargetAtTime(value, now, rampTime);
        else if (key === 'preDelay') this._updatePreDelay();
        else if (key === 'decayTime' || key === 'roomSize') {
            clearTimeout(this._debounce);
            this._debounce = setTimeout(() => this._swapImpulse(), 120);
        }
    }

    setState(state) {
        super.setState(state);
        this.lowCutFilter.frequency.setTargetAtTime(this.params.lowCut, this.ctx.currentTime, 0.05);
        this.dampingFilter.frequency.setTargetAtTime(this.params.damping, this.ctx.currentTime, 0.05);
        this._updatePreDelay();
    }

    _updatePreDelay() {
        this.preDelayNode.delayTime.setTargetAtTime(this.params.preDelay / 1000, this.ctx.currentTime, 0.02);
    }

    _swapImpulse() {
        const next = this._active === 'A' ? this.convB : this.convA;
        const nextGain = this._active === 'A' ? this.gainB : this.gainA;
        const curGain = this._active === 'A' ? this.gainA : this.gainB;
        next.buffer = this._buildImpulse();
        const now = this.ctx.currentTime;
        nextGain.gain.setTargetAtTime(1, now, 0.03);
        curGain.gain.setTargetAtTime(0, now, 0.03);
        this._active = this._active === 'A' ? 'B' : 'A';
    }

    _buildImpulse() {
        const sr = this.ctx.sampleRate;
        const room = this.params.roomSize;
        const rt60 = Math.max(0.2, this.params.decayTime * Math.sqrt(room));
        const len = Math.floor(sr * rt60);
        const buf = this.ctx.createBuffer(2, len, sr);
        const ch = [buf.getChannelData(0), buf.getChannelData(1)];
        const gauss = () => Math.random() + Math.random() + Math.random() - 1.5;

        // Diffuse tail: noise * exp decay * soft onset, through a low-pass whose cutoff falls over time
        for (let c = 0; c < 2; c++) {
            let y = 0;
            const d = ch[c];
            for (let i = 0; i < len; i++) {
                const t = i / sr;
                const env = Math.exp(-6.908 * t / rt60) * (1 - Math.exp(-t / 0.012));
                const cutoff = 12000 * (0.22 + 0.78 * Math.exp(-2.5 * t / rt60));
                const a = Math.exp(-2 * Math.PI * cutoff / sr);
                y = (1 - a) * gauss() * 2.2 * env + a * y;
                d[i] = y * 0.6;
            }
        }

        // Early reflections: sparse taps with alternating pan, decaying
        const taps = Math.round(10 + 8 * room);
        for (let i = 0; i < taps; i++) {
            const time = 0.004 + Math.random() * 0.07 * room;
            const idx = Math.floor(time * sr);
            if (idx + 2 >= len) continue;
            const amp = (Math.random() < 0.5 ? -1 : 1) * 0.55 * Math.exp(-i * 0.12);
            const pan = Math.random();
            for (let k = 0; k < 3; k++) {          // 3-sample triangle softens the click
                const w = [0.5, 1, 0.5][k];
                ch[0][idx + k] += amp * pan * w;
                ch[1][idx + k] += amp * (1 - pan) * w;
            }
        }
        return buf;   // ConvolverNode.normalize keeps loudness consistent
    }

    destroy() {
        clearTimeout(this._debounce);
        super.destroy();
        [this.lowCutFilter, this.preDelayNode, this.convA, this.convB, this.gainA, this.gainB, this.dampingFilter]
            .forEach((n) => { try { n.disconnect(); } catch (e) {} });
    }
}

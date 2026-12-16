import { BaseAudioPlugin } from '../BaseAudioPlugin.js';

/**
 * ReverbPlugin - Algorithmic Procedural Impulse Response Spatial Convolver
 * 
 * Synthesizes high-fidelity binaural room impulse responses on-the-fly:
 * - Early reflection cluster (psychoacoustic cues for room boundary & ceiling)
 * - Exponentially decaying late diffuse tail with stereo decorrelation
 * - Frequency-dependent acoustic absorption (high-frequency damping)
 * - True pre-delay modeling
 */
export class ReverbPlugin extends BaseAudioPlugin {
    constructor(audioCtx, id = 'reverb', name = '3D Spatial Acoustic Reverb') {
        super(audioCtx, id, name, 'Acoustics');

        this.convolver = this.ctx.createConvolver();
        this.preDelayNode = this.ctx.createDelay(1.0);
        this.dampingFilter = this.ctx.createBiquadFilter();

        this.dampingFilter.type = 'lowpass';
        this.dampingFilter.frequency.value = 8000;
        this.dampingFilter.Q.value = 0.7;

        // Routing: effectInput -> preDelay -> convolver -> dampingFilter -> effectOutput
        this.effectInput.connect(this.preDelayNode);
        this.preDelayNode.connect(this.convolver);
        this.convolver.connect(this.dampingFilter);
        this.dampingFilter.connect(this.effectOutput);

        // Parameters
        this.registerParam('decayTime', {
            name: 'Decay Time (RT60)',
            min: 0.3,
            max: 8.0,
            step: 0.1,
            defaultValue: 2.8,
            unit: 's'
        });

        this.registerParam('preDelay', {
            name: 'Pre-Delay',
            min: 0,
            max: 120,
            step: 1,
            defaultValue: 25,
            unit: 'ms'
        });

        this.registerParam('damping', {
            name: 'Acoustic Damping',
            min: 1000,
            max: 18000,
            step: 200,
            defaultValue: 7500,
            unit: 'Hz'
        });

        this.registerParam('roomSize', {
            name: 'Room Space Size',
            min: 0.2,
            max: 2.0,
            step: 0.1,
            defaultValue: 1.0,
            unit: 'x'
        });

        // Set default wet/dry blend (40% wet for immersive 3D music)
        this.setWetDry(0.40);

        // Generate initial impulse
        this._regenerateImpulseResponse();
        this._updatePreDelay();
    }

    onParamChange(key, value, rampTime) {
        if (key === 'damping') {
            this.dampingFilter.frequency.setTargetAtTime(value, this.ctx.currentTime, rampTime);
        } else if (key === 'preDelay') {
            this._updatePreDelay();
        } else if (key === 'decayTime' || key === 'roomSize') {
            // Debounce impulse regeneration to avoid CPU stutter during rapid slider dragging
            if (this._debounceTimer) clearTimeout(this._debounceTimer);
            this._debounceTimer = setTimeout(() => {
                this._regenerateImpulseResponse();
            }, 50);
        }
    }

    _updatePreDelay() {
        const sec = this.params.preDelay / 1000;
        this.preDelayNode.delayTime.setTargetAtTime(sec, this.ctx.currentTime, 0.02);
    }

    /**
     * Synthesizes a pristine, stereo-decorrelated, decaying impulse response buffer
     */
    _regenerateImpulseResponse() {
        const sampleRate = this.ctx.sampleRate;
        const decayTime = Math.max(0.1, this.params.decayTime * this.params.roomSize);
        const length = Math.floor(sampleRate * decayTime);
        const impulseBuffer = this.ctx.createBuffer(2, length, sampleRate);

        const leftChannel = impulseBuffer.getChannelData(0);
        const rightChannel = impulseBuffer.getChannelData(1);

        // Early reflection taps (psychoacoustic room geometry reflections)
        const numEarlyReflections = Math.floor(18 * this.params.roomSize);
        const earlyTaps = [];
        for (let i = 0; i < numEarlyReflections; i++) {
            earlyTaps.push({
                time: (0.005 + Math.random() * 0.08) * this.params.roomSize,
                gainL: (Math.random() * 2 - 1) * Math.exp(-i * 0.18),
                gainR: (Math.random() * 2 - 1) * Math.exp(-i * 0.18)
            });
        }

        // Apply early reflection spikes
        for (const tap of earlyTaps) {
            const sampleIdx = Math.floor(tap.time * sampleRate);
            if (sampleIdx < length) {
                leftChannel[sampleIdx] += tap.gainL * 0.6;
                rightChannel[sampleIdx] += tap.gainR * 0.6;
            }
        }

        // Exponential decay envelope constant: e^(-t / tau)
        // RT60 means energy drops by -60dB (factor of 0.001) at decayTime
        const tau = decayTime / 6.91; // ln(1000) approx 6.908

        // Lowpass damping filter simulation state variables
        let lastSampleL = 0;
        let lastSampleR = 0;
        const dampingFactor = Math.min(0.92, Math.max(0.05, 1 - (this.params.damping / 22050)));

        for (let i = 0; i < length; i++) {
            const t = i / sampleRate;
            const envelope = Math.exp(-t / tau);

            // Gaussian/uniform noise with independent random distribution for true stereo width
            const rawL = (Math.random() * 2 - 1) * envelope;
            const rawR = (Math.random() * 2 - 1) * envelope;

            // Progressive one-pole low-pass filter to simulate higher frequencies decaying faster
            lastSampleL = (1 - dampingFactor) * rawL + dampingFactor * lastSampleL;
            lastSampleR = (1 - dampingFactor) * rawR + dampingFactor * lastSampleR;

            leftChannel[i] += lastSampleL;
            rightChannel[i] += lastSampleR;
        }

        // Normalize buffer to avoid clipping or excessive gain spikes
        let maxPeak = 0;
        for (let i = 0; i < length; i++) {
            const absL = Math.abs(leftChannel[i]);
            const absR = Math.abs(rightChannel[i]);
            if (absL > maxPeak) maxPeak = absL;
            if (absR > maxPeak) maxPeak = absR;
        }

        if (maxPeak > 0) {
            const normGain = 0.85 / maxPeak;
            for (let i = 0; i < length; i++) {
                leftChannel[i] *= normGain;
                rightChannel[i] *= normGain;
            }
        }

        this.convolver.buffer = impulseBuffer;
    }

    destroy() {
        if (this._debounceTimer) clearTimeout(this._debounceTimer);
        super.destroy();
        this.preDelayNode.disconnect();
        this.convolver.disconnect();
        this.dampingFilter.disconnect();
    }
}


import { BaseAudioPlugin } from '../BaseAudioPlugin.js';

/**
 * ReverbPlugin - Algorithmic Procedural Impulse Response Spatial Convolver
 *
 * Synthesizes lush, studio-grade binaural room impulse responses on-the-fly:
 * - High-pass low-cut filter before reverb (prevents bass/kick muddiness)
 * - Smooth bloom attack on the diffuse tail (avoids grainy/slappy transients)
 * - Gaussian-approximated stereo-decorrelated noise tail with progressive HF damping
 * - RMS-calibrated normalization for consistent, enveloping acoustic energy
 */
export class ReverbPlugin extends BaseAudioPlugin {
    constructor(audioCtx, id = 'reverb', name = '3D Spatial Acoustic Reverb') {
        super(audioCtx, id, name, 'Acoustics');

        this.lowCutFilter = this.ctx.createBiquadFilter();
        this.lowCutFilter.type = 'highpass';
        this.lowCutFilter.frequency.value = 180;
        this.lowCutFilter.Q.value = 0.707;

        this.preDelayNode = this.ctx.createDelay(1.0);
        this.convolver = this.ctx.createConvolver();

        this.dampingFilter = this.ctx.createBiquadFilter();
        this.dampingFilter.type = 'lowpass';
        this.dampingFilter.frequency.value = 7500;
        this.dampingFilter.Q.value = 0.7;

        // Routing: effectInput -> lowCutFilter -> preDelay -> convolver -> dampingFilter -> effectOutput
        this.effectInput.connect(this.lowCutFilter);
        this.lowCutFilter.connect(this.preDelayNode);
        this.preDelayNode.connect(this.convolver);
        this.convolver.connect(this.dampingFilter);
        this.dampingFilter.connect(this.effectOutput);

        // Parameters
        this.registerParam('decayTime', {
            name: 'Decay Time (RT60)',
            min: 0.3,
            max: 8.0,
            step: 0.1,
            defaultValue: 2.6,
            unit: 's'
        });

        this.registerParam('preDelay', {
            name: 'Pre-Delay',
            min: 0,
            max: 120,
            step: 1,
            defaultValue: 28,
            unit: 'ms'
        });

        this.registerParam('lowCut', {
            name: 'Bass Low-Cut (Clarity)',
            min: 60,
            max: 500,
            step: 10,
            defaultValue: 180,
            unit: 'Hz'
        });

        this.registerParam('damping', {
            name: 'Acoustic Damping',
            min: 1000,
            max: 18000,
            step: 200,
            defaultValue: 7200,
            unit: 'Hz'
        });

        this.registerParam('roomSize', {
            name: 'Room Space Size',
            min: 0.2,
            max: 2.0,
            step: 0.1,
            defaultValue: 1.1,
            unit: 'x'
        });

        // Default wet/dry blend
        this.setWetDry(0.32);

        this._regenerateImpulseResponse();
        this._updatePreDelay();
    }

    onParamChange(key, value, rampTime) {
        if (key === 'damping') {
            this.dampingFilter.frequency.setTargetAtTime(value, this.ctx.currentTime, rampTime);
        } else if (key === 'lowCut') {
            this.lowCutFilter.frequency.setTargetAtTime(value, this.ctx.currentTime, rampTime);
        } else if (key === 'preDelay') {
            this._updatePreDelay();
        } else if (key === 'decayTime' || key === 'roomSize') {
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
     * Synthesizes a smooth, stereo-decorrelated, RMS-calibrated room impulse response
     */
    _regenerateImpulseResponse() {
        const sampleRate = this.ctx.sampleRate;
        const decayTime = Math.max(0.2, this.params.decayTime * this.params.roomSize);
        const length = Math.floor(sampleRate * decayTime);
        const impulseBuffer = this.ctx.createBuffer(2, length, sampleRate);

        const leftChannel = impulseBuffer.getChannelData(0);
        const rightChannel = impulseBuffer.getChannelData(1);

        // Early reflection taps (warm stereo room boundary cues, kept subtle)
        const numEarlyReflections = Math.floor(14 * this.params.roomSize);
        for (let i = 0; i < numEarlyReflections; i++) {
            const tapTime = (0.008 + Math.random() * 0.065) * this.params.roomSize;
            const sampleIdx = Math.floor(tapTime * sampleRate);
            if (sampleIdx < length) {
                const env = Math.exp(-i * 0.22) * 0.22;
                leftChannel[sampleIdx] += (Math.random() * 2 - 1) * env;
                rightChannel[sampleIdx] += (Math.random() * 2 - 1) * env;
            }
        }

        const tau = decayTime / 6.91;
        const bloomSamples = Math.max(1, Math.floor(0.028 * sampleRate)); // 28ms smooth bloom
        let lastSampleL = 0;
        let lastSampleR = 0;
        const dampingFactor = Math.min(0.92, Math.max(0.05, 1 - (this.params.damping / 22050)));

        let energySum = 0;

        for (let i = 0; i < length; i++) {
            const t = i / sampleRate;
            const bloom = i < bloomSamples ? (i / bloomSamples) : 1.0;
            const envelope = Math.exp(-t / tau) * bloom;

            // Triangular/Gaussian-like noise (smoother than uniform white noise)
            const noiseL = ((Math.random() - Math.random())) * envelope;
            const noiseR = ((Math.random() - Math.random())) * envelope;

            lastSampleL = (1 - dampingFactor) * noiseL + dampingFactor * lastSampleL;
            lastSampleR = (1 - dampingFactor) * noiseR + dampingFactor * lastSampleR;

            leftChannel[i] += lastSampleL;
            rightChannel[i] += lastSampleR;

            energySum += leftChannel[i] * leftChannel[i] + rightChannel[i] * rightChannel[i];
        }

        // RMS-calibrated normalization so reverb level stays consistent regardless of decay/peaks
        const rms = Math.sqrt(energySum / (length * 2));
        if (rms > 0) {
            const targetRms = 0.065;
            const normGain = Math.min(4.0, targetRms / rms);
            for (let i = 0; i < length; i++) {
                leftChannel[i] = Math.max(-1, Math.min(1, leftChannel[i] * normGain));
                rightChannel[i] = Math.max(-1, Math.min(1, rightChannel[i] * normGain));
            }
        }

        this.convolver.buffer = impulseBuffer;
    }

    destroy() {
        if (this._debounceTimer) clearTimeout(this._debounceTimer);
        super.destroy();
        this.lowCutFilter.disconnect();
        this.preDelayNode.disconnect();
        this.convolver.disconnect();
        this.dampingFilter.disconnect();
    }
}

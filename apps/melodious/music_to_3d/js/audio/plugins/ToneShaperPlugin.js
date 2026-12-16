import { BaseAudioPlugin } from '../BaseAudioPlugin.js';

/**
 * ToneShaperPlugin - 3D Equalizer & High-End Air Exciter
 * 
 * Shapes the spectral balance specifically optimized for 3D spatial acoustics:
 * - Sub-bass boost (lowshelf): Keeps sound grounded and powerful during 3D orbits
 * - Presence clarity (peaking): Prevents vocals and synths from blurring in reverb
 * - Air band shimmer (highshelf): Enhances the perception of elevation and overhead space
 */
export class ToneShaperPlugin extends BaseAudioPlugin {
    constructor(audioCtx, id = 'toneshape', name = '3D Tone Shaper & Air Exciter') {
        super(audioCtx, id, name, 'Tone');

        this.subBass = this.ctx.createBiquadFilter();
        this.subBass.type = 'lowshelf';
        this.subBass.frequency.value = 90;
        this.subBass.gain.value = 3.0; // +3dB default sub boost

        this.presence = this.ctx.createBiquadFilter();
        this.presence.type = 'peaking';
        this.presence.frequency.value = 2500;
        this.presence.Q.value = 1.0;
        this.presence.gain.value = 0.0;

        this.airBand = this.ctx.createBiquadFilter();
        this.airBand.type = 'highshelf';
        this.airBand.frequency.value = 11000;
        this.airBand.gain.value = 3.5; // +3.5dB default air shimmer

        // Chain filters: effectInput -> subBass -> presence -> airBand -> effectOutput
        this.effectInput.connect(this.subBass);
        this.subBass.connect(this.presence);
        this.presence.connect(this.airBand);
        this.airBand.connect(this.effectOutput);

        // Parameters
        this.registerParam('subBoost', {
            name: 'Sub Bass Foundation (90 Hz)',
            min: -12,
            max: 12,
            step: 0.5,
            defaultValue: 3.5,
            unit: 'dB'
        });

        this.registerParam('midPresence', {
            name: 'Presence Clarity (2.5 kHz)',
            min: -12,
            max: 12,
            step: 0.5,
            defaultValue: 1.0,
            unit: 'dB'
        });

        this.registerParam('airShimmer', {
            name: '3D Overhead Air (11 kHz)',
            min: -12,
            max: 12,
            step: 0.5,
            defaultValue: 4.0,
            unit: 'dB'
        });

        this.setWetDry(1.0);
    }

    onParamChange(key, value, rampTime) {
        const now = this.ctx.currentTime;
        if (key === 'subBoost') {
            this.subBass.gain.setTargetAtTime(value, now, rampTime);
        } else if (key === 'midPresence') {
            this.presence.gain.setTargetAtTime(value, now, rampTime);
        } else if (key === 'airShimmer') {
            this.airBand.gain.setTargetAtTime(value, now, rampTime);
        }
    }

    destroy() {
        super.destroy();
        this.subBass.disconnect();
        this.presence.disconnect();
        this.airBand.disconnect();
    }
}


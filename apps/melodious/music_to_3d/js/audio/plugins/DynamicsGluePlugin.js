import { BaseAudioPlugin } from '../BaseAudioPlugin.js';

/**
 * DynamicsGluePlugin - Mastering Dynamic Glue Compressor & Peak Limiter
 * 
 * Tightens and glues the multi-dimensional audio chain together, preventing clipping
 * from resonant filter peaks or delay buildups while imparting professional punch and clarity.
 */
export class DynamicsGluePlugin extends BaseAudioPlugin {
    constructor(audioCtx, id = 'dynamics', name = 'Mastering Dynamics Glue') {
        super(audioCtx, id, name, 'Dynamics');

        this.compressor = this.ctx.createDynamicsCompressor();
        this.makeupGain = this.ctx.createGain();

        // Default transparent mastering settings
        this.compressor.threshold.value = -16.0;
        this.compressor.knee.value = 12.0;
        this.compressor.ratio.value = 3.5;
        this.compressor.attack.value = 0.015; // 15ms transparent attack preserves transients
        this.compressor.release.value = 0.180; // 180ms smooth musical release
        this.makeupGain.gain.value = 1.25;

        // Routing: effectInput -> compressor -> makeupGain -> effectOutput
        this.effectInput.connect(this.compressor);
        this.compressor.connect(this.makeupGain);
        this.makeupGain.connect(this.effectOutput);

        // Parameters
        this.registerParam('threshold', {
            name: 'Compressor Threshold',
            min: -40,
            max: 0,
            step: 0.5,
            defaultValue: -16.0,
            unit: 'dB'
        });

        this.registerParam('ratio', {
            name: 'Compression Ratio',
            min: 1.0,
            max: 12.0,
            step: 0.5,
            defaultValue: 3.5,
            unit: ':1'
        });

        this.registerParam('makeup', {
            name: 'Output Makeup Gain',
            min: 0.5,
            max: 3.0,
            step: 0.05,
            defaultValue: 1.25,
            unit: 'x'
        });

        this.setWetDry(1.0);
    }

    onParamChange(key, value, rampTime) {
        const now = this.ctx.currentTime;
        if (key === 'threshold') {
            this.compressor.threshold.setTargetAtTime(value, now, rampTime);
        } else if (key === 'ratio') {
            this.compressor.ratio.setTargetAtTime(value, now, rampTime);
        } else if (key === 'makeup') {
            this.makeupGain.gain.setTargetAtTime(value, now, rampTime);
        }
    }

    getReduction() {
        return this.compressor.reduction;
    }

    destroy() {
        super.destroy();
        this.compressor.disconnect();
        this.makeupGain.disconnect();
    }
}


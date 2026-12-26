import { BaseAudioPlugin } from '../BaseAudioPlugin.js';

/**
 * PingPongDelayPlugin - Stereo Cross-Feedback Spatial Delay
 * 
 * Creates ping-pong echoes that bounce back and forth between Left and Right ears
 * in 3D binaural space. Features warm analog-style lowpass and highpass damping
 * so delay tails sit gracefully behind the primary music mix.
 */
export class PingPongDelayPlugin extends BaseAudioPlugin {
    constructor(audioCtx, id = 'delay', name = 'Spatial Ping-Pong Delay') {
        super(audioCtx, id, name, 'Time');

        // Delay lines
        this.delayL = this.ctx.createDelay(2.0);
        this.delayR = this.ctx.createDelay(2.0);

        // Feedback gains (cross-channel feedback)
        this.feedbackL = this.ctx.createGain();
        this.feedbackR = this.ctx.createGain();

        // Analog damping tone filters (one for each delay loop)
        this.filterL = this.ctx.createBiquadFilter();
        this.filterR = this.ctx.createBiquadFilter();
        this.filterL.type = 'lowpass';
        this.filterR.type = 'lowpass';
        this.filterL.frequency.value = 5000;
        this.filterR.frequency.value = 5000;

        // High-pass filters to prevent bass buildup in repeats
        this.hpFilterL = this.ctx.createBiquadFilter();
        this.hpFilterR = this.ctx.createBiquadFilter();
        this.hpFilterL.type = 'highpass';
        this.hpFilterR.type = 'highpass';
        this.hpFilterL.frequency.value = 180;
        this.hpFilterR.frequency.value = 180;

        // Channel splitter & merger
        this.splitter = this.ctx.createChannelSplitter(2);
        this.merger = this.ctx.createChannelMerger(2);

        // Signal Routing:
        // effectInput -> splitter
        // L -> delayL -> filterL -> hpFilterL -> merger(0)
        //                                     \-> feedbackL -> delayR
        // R -> delayR -> filterR -> hpFilterR -> merger(1)
        //                                     \-> feedbackR -> delayL
        // merger -> effectOutput

        this.effectInput.connect(this.splitter);

        // Input feeds delays
        this.splitter.connect(this.delayL, 0);
        this.splitter.connect(this.delayR, 1);

        // Left delay chain
        this.delayL.connect(this.filterL);
        this.filterL.connect(this.hpFilterL);
        this.hpFilterL.connect(this.merger, 0, 0);
        this.hpFilterL.connect(this.feedbackL);
        this.feedbackL.connect(this.delayR); // Cross-feeds to Right

        // Right delay chain
        this.delayR.connect(this.filterR);
        this.filterR.connect(this.hpFilterR);
        this.hpFilterR.connect(this.merger, 0, 1);
        this.hpFilterR.connect(this.feedbackR);
        this.feedbackR.connect(this.delayL); // Cross-feeds to Left

        this.merger.connect(this.effectOutput);

        // Parameters
        this.registerParam('timeLeft', {
            name: 'Left Delay Time',
            min: 50,
            max: 1000,
            step: 10,
            defaultValue: 350,
            unit: 'ms'
        });

        this.registerParam('timeRight', {
            name: 'Right Delay Time',
            min: 50,
            max: 1000,
            step: 10,
            defaultValue: 500,
            unit: 'ms'
        });

        this.registerParam('feedback', {
            name: 'Echo Feedback / Repeats',
            min: 0.0,
            max: 0.85,
            step: 0.02,
            defaultValue: 0.45,
            unit: ''
        });

        this.registerParam('damping', {
            name: 'Analog Tone Damping',
            min: 1000,
            max: 16000,
            step: 250,
            defaultValue: 4500,
            unit: 'Hz'
        });

        // Set default wet/dry blend (30% wet)
        this.setWetDry(0.30);

        this._applyAllParams(0.01);
    }

    onParamChange(key, value, rampTime) {
        const now = this.ctx.currentTime;
        if (key === 'timeLeft') {
            this.delayL.delayTime.setTargetAtTime(value / 1000, now, rampTime);
        } else if (key === 'timeRight') {
            this.delayR.delayTime.setTargetAtTime(value / 1000, now, rampTime);
        } else if (key === 'feedback') {
            this.feedbackL.gain.setTargetAtTime(value, now, rampTime);
            this.feedbackR.gain.setTargetAtTime(value, now, rampTime);
        } else if (key === 'damping') {
            this.filterL.frequency.setTargetAtTime(value, now, rampTime);
            this.filterR.frequency.setTargetAtTime(value, now, rampTime);
        }
    }

    _applyAllParams(rampTime) {
        this.onParamChange('timeLeft', this.params.timeLeft, rampTime);
        this.onParamChange('timeRight', this.params.timeRight, rampTime);
        this.onParamChange('feedback', this.params.feedback, rampTime);
        this.onParamChange('damping', this.params.damping, rampTime);
    }

    destroy() {
        super.destroy();
        this.splitter.disconnect();
        this.delayL.disconnect();
        this.delayR.disconnect();
        this.filterL.disconnect();
        this.filterR.disconnect();
        this.hpFilterL.disconnect();
        this.hpFilterR.disconnect();
        this.feedbackL.disconnect();
        this.feedbackR.disconnect();
        this.merger.disconnect();
    }
}


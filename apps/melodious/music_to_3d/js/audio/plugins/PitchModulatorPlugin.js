import { BaseAudioPlugin } from '../BaseAudioPlugin.js';

/**
 * PitchModulatorPlugin - Dual-Delay Granular Pitch Shifter & Dimensional Chorus
 * 
 * Implements real-time Web Audio pitch shifting using twin overlapping modulated delay lines
 * with Hann window crossfading (eliminating discontinuity clicks).
 * 
 * Also includes Dimensional Stereo Chorus & Vibrato modes for lush spatial micro-pitch modulation.
 */
export class PitchModulatorPlugin extends BaseAudioPlugin {
    constructor(audioCtx, id = 'pitch', name = 'Pitch Shifter & Dimensional Chorus') {
        super(audioCtx, id, name, 'Modulation');

        // Pitch shift buffer size (typically ~50ms to 100ms for musical pitch shifting)
        this.bufferTime = 0.080; // 80ms window

        // Modulated Delay lines for Pitch Shifting
        this.delay1 = this.ctx.createDelay(1.0);
        this.delay2 = this.ctx.createDelay(1.0);

        this.delay1Gain = this.ctx.createGain();
        this.delay2Gain = this.ctx.createGain();

        // Connect pitch shifter topology
        // effectInput -> delay1 -> delay1Gain -> effectOutput
        //             \-> delay2 -> delay2Gain -> effectOutput
        this.effectInput.connect(this.delay1);
        this.effectInput.connect(this.delay2);

        this.delay1.connect(this.delay1Gain);
        this.delay2.connect(this.delay2Gain);

        this.delay1Gain.connect(this.effectOutput);
        this.delay2Gain.connect(this.effectOutput);

        // Parameters
        this.registerParam('mode', {
            name: 'Pitch Effect Mode',
            type: 'select',
            defaultValue: 'pitch',
            options: [
                { value: 'pitch', label: 'Chromatic Pitch Shift' },
                { value: 'chorus', label: '3D Dimensional Chorus' },
                { value: 'vibrato', label: 'Tape Flutter / Vibrato' }
            ]
        });

        this.registerParam('pitchSemitones', {
            name: 'Pitch Shift (Semitones)',
            min: -12,
            max: 12,
            step: 1,
            defaultValue: 0,
            unit: 'st'
        });

        this.registerParam('fineTune', {
            name: 'Fine Detune',
            min: -50,
            max: 50,
            step: 1,
            defaultValue: 0,
            unit: 'cents'
        });

        this.registerParam('chorusDepth', {
            name: 'Modulation Depth',
            min: 1,
            max: 30,
            step: 1,
            defaultValue: 8,
            unit: 'ms'
        });

        this.registerParam('chorusRate', {
            name: 'Modulation Rate',
            min: 0.1,
            max: 5.0,
            step: 0.1,
            defaultValue: 0.8,
            unit: 'Hz'
        });

        // Set default wet/dry blend (50% wet for chorus/pitch)
        this.setWetDry(0.70);

        this._phase1 = 0;
        this._phase2 = 0.5; // 180 degrees out of phase for seamless crossfade
        this._lastTime = performance.now();
        this._isDestroyed = false;

        this._animate = this._animate.bind(this);
        requestAnimationFrame(this._animate);
    }

    onParamChange(key, value, rampTime) {
        // Handled dynamically in animation loop
    }

    _animate(currentTime) {
        if (this._isDestroyed) return;

        const dt = (currentTime - this._lastTime) / 1000;
        this._lastTime = currentTime;

        if (this.enabled) {
            const mode = this.params.mode;
            const now = this.ctx.currentTime;

            if (mode === 'pitch') {
                // Total semitones + cents converted to frequency ratio
                const totalSemitones = this.params.pitchSemitones + (this.params.fineTune / 100);
                const pitchRatio = Math.pow(2, totalSemitones / 12);
                
                // If pitchRatio is 1.0 (no shift), pass cleanly with steady delay
                if (Math.abs(pitchRatio - 1.0) < 0.001) {
                    this.delay1.delayTime.setTargetAtTime(0.01, now, 0.02);
                    this.delay2.delayTime.setTargetAtTime(0.01, now, 0.02);
                    this.delay1Gain.gain.setTargetAtTime(1.0, now, 0.02);
                    this.delay2Gain.gain.setTargetAtTime(0.0, now, 0.02);
                } else {
                    // Modulation frequency needed for pitch change:
                    // delayRate = 1 - pitchRatio
                    // cycleFreq = (1 - pitchRatio) / bufferTime
                    const delayRate = 1.0 - pitchRatio;
                    const freq = Math.abs(delayRate) / this.bufferTime;
                    const dir = delayRate >= 0 ? 1 : -1;

                    this._phase1 = (this._phase1 + dir * freq * dt) % 1.0;
                    if (this._phase1 < 0) this._phase1 += 1.0;

                    this._phase2 = (this._phase2 + dir * freq * dt) % 1.0;
                    if (this._phase2 < 0) this._phase2 += 1.0;

                    // Delay times for each line
                    const d1 = 0.005 + this._phase1 * this.bufferTime;
                    const d2 = 0.005 + this._phase2 * this.bufferTime;

                    // Triangular / Hann window crossfading gains
                    // Peak at 0.5, zero at 0 and 1
                    const g1 = Math.sin(this._phase1 * Math.PI);
                    const g2 = Math.sin(this._phase2 * Math.PI);

                    this.delay1.delayTime.setTargetAtTime(d1, now, 0.005);
                    this.delay2.delayTime.setTargetAtTime(d2, now, 0.005);
                    this.delay1Gain.gain.setTargetAtTime(g1, now, 0.005);
                    this.delay2Gain.gain.setTargetAtTime(g2, now, 0.005);
                }
            } else if (mode === 'chorus') {
                // Lush dimensional stereo chorus with sinusoidal delay modulation
                const rate = this.params.chorusRate;
                const depthSec = this.params.chorusDepth / 1000;
                const baseDelay = 0.015;

                this._phase1 = (this._phase1 + rate * dt) % 1.0;
                const lfo1 = Math.sin(this._phase1 * Math.PI * 2);
                const lfo2 = Math.cos(this._phase1 * Math.PI * 2);

                const d1 = baseDelay + lfo1 * depthSec;
                const d2 = baseDelay + lfo2 * depthSec;

                this.delay1.delayTime.setTargetAtTime(d1, now, 0.02);
                this.delay2.delayTime.setTargetAtTime(d2, now, 0.02);
                this.delay1Gain.gain.setTargetAtTime(0.7, now, 0.02);
                this.delay2Gain.gain.setTargetAtTime(0.7, now, 0.02);
            } else if (mode === 'vibrato') {
                // Pitch vibrato / tape flutter
                const rate = this.params.chorusRate * 2.0;
                const depthSec = (this.params.chorusDepth * 0.4) / 1000;
                const baseDelay = 0.010;

                this._phase1 = (this._phase1 + rate * dt) % 1.0;
                const lfo = Math.sin(this._phase1 * Math.PI * 2);
                const d = baseDelay + lfo * depthSec;

                this.delay1.delayTime.setTargetAtTime(d, now, 0.01);
                this.delay1Gain.gain.setTargetAtTime(1.0, now, 0.01);
                this.delay2Gain.gain.setTargetAtTime(0.0, now, 0.01);
            }
        }

        requestAnimationFrame(this._animate);
    }

    destroy() {
        this._isDestroyed = true;
        super.destroy();
        this.delay1.disconnect();
        this.delay2.disconnect();
        this.delay1Gain.disconnect();
        this.delay2Gain.disconnect();
    }
}

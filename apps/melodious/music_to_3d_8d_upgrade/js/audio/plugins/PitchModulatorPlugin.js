import { BaseAudioPlugin } from '../BaseAudioPlugin.js';

/**
 * PitchModulatorPlugin v2 - Stereo Chorus / Vibrato / Pitch Shifter
 *
 * All modulation runs on native audio-rate oscillators wired straight into the delay
 * AudioParams (no requestAnimationFrame stepping -> no zipper noise, and it keeps
 * working when the tab is in the background).
 * Pitch mode = classic two-tap delay-line shifter with complementary Hann cross-fade.
 */
export class PitchModulatorPlugin extends BaseAudioPlugin {
    constructor(audioCtx, id = 'pitch', name = 'Pitch Shifter & Dimensional Chorus') {
        super(audioCtx, id, name, 'Modulation');
        const c = this.ctx;
        this.W = 0.08; // pitch-shift window (s)

        this.registerParam('mode', {
            name: 'Pitch Effect Mode', type: 'select', defaultValue: 'chorus',
            options: [
                { value: 'chorus', label: '3D Dimensional Chorus' },
                { value: 'vibrato', label: 'Tape Flutter / Vibrato' },
                { value: 'pitch', label: 'Chromatic Pitch Shift' }
            ]
        });
        this.registerParam('pitchSemitones', { name: 'Pitch Shift (Semitones)', min: -12, max: 12, step: 1, defaultValue: 0, unit: 'st' });
        this.registerParam('fineTune', { name: 'Fine Detune', min: -50, max: 50, step: 1, defaultValue: 0, unit: 'cents' });
        this.registerParam('chorusDepth', { name: 'Modulation Depth', min: 1, max: 30, step: 1, defaultValue: 6, unit: 'ms' });
        this.registerParam('chorusRate', { name: 'Modulation Rate', min: 0.1, max: 5.0, step: 0.1, defaultValue: 0.6, unit: 'Hz' });

        const gain = (v) => { const g = c.createGain(); g.gain.value = v; return g; };
        this.delay1 = c.createDelay(1.0); this.delay2 = c.createDelay(1.0);
        this.g1 = gain(0.7); this.g2 = gain(0.7);
        this.effectInput.connect(this.delay1); this.effectInput.connect(this.delay2);
        this.delay1.connect(this.g1); this.delay2.connect(this.g2);
        this.g1.connect(this.effectOutput); this.g2.connect(this.effectOutput);

        // LFOs: sine + cosine (quadrature) and a sawtooth for pitch mode
        this.sinOsc = c.createOscillator(); this.sinOsc.type = 'sine';
        this.cosOsc = c.createOscillator();
        this.cosOsc.setPeriodicWave(c.createPeriodicWave(new Float32Array([0, 1]), new Float32Array([0, 0])));
        this.sawOsc = c.createOscillator(); this.sawOsc.type = 'sawtooth';
        this.sinG = gain(0); this.cosG = gain(0);
        this.sinOsc.connect(this.sinG); this.sinG.connect(this.delay1.delayTime);
        this.cosOsc.connect(this.cosG); this.cosG.connect(this.delay2.delayTime);

        this.slope1 = gain(0); this.slope2 = gain(0);
        this.winAmt1 = gain(0); this.winAmt2 = gain(0);
        const shaper = (fn) => {
            const s = c.createWaveShaper(); const n = 4096; const curve = new Float32Array(n);
            for (let i = 0; i < n; i++) curve[i] = fn((i / (n - 1)) * 2 - 1);
            s.curve = curve; return s;
        };
        const hann = (ph) => Math.pow(Math.sin(Math.PI * ph), 2);
        const shift = (x) => (((x + 1) / 2 + 0.5) % 1);
        this.shPhase2 = shaper((x) => shift(x) * 2 - 1);
        this.shWin1 = shaper((x) => hann((x + 1) / 2));
        this.shWin2 = shaper((x) => hann(shift(x)));
        this.sawOsc.connect(this.slope1); this.slope1.connect(this.delay1.delayTime);
        this.sawOsc.connect(this.shPhase2); this.shPhase2.connect(this.slope2); this.slope2.connect(this.delay2.delayTime);
        this.sawOsc.connect(this.shWin1); this.shWin1.connect(this.winAmt1); this.winAmt1.connect(this.g1.gain);
        this.sawOsc.connect(this.shWin2); this.shWin2.connect(this.winAmt2); this.winAmt2.connect(this.g2.gain);

        [this.sinOsc, this.cosOsc, this.sawOsc].forEach((o) => o.start());
        this.setWetDry(0.5);
        this._configure(0.01);
    }

    onParamChange() { this._configure(0.05); }
    setState(state) { super.setState(state); this._configure(0.05); }

    _configure(ramp) {
        const P = this.params, now = this.ctx.currentTime;
        const to = (param, v) => param.setTargetAtTime(v, now, ramp);
        const zeroSaw = () => { to(this.slope1.gain, 0); to(this.slope2.gain, 0); to(this.winAmt1.gain, 0); to(this.winAmt2.gain, 0); };

        if (P.mode === 'pitch') {
            const ratio = Math.pow(2, (P.pitchSemitones + P.fineTune / 100) / 12);
            const W = this.W;
            if (Math.abs(ratio - 1) < 0.001) {
                // no shift: single clean tap (avoids comb filtering from a delayed copy)
                zeroSaw();
                to(this.sinG.gain, 0); to(this.cosG.gain, 0);
                to(this.delay1.delayTime, 0.005); to(this.delay2.delayTime, 0.005);
                to(this.g1.gain, 1); to(this.g2.gain, 0);
                return;
            }
            const pol = ratio < 1 ? 1 : -1;
            to(this.sawOsc.frequency, Math.abs(1 - ratio) / W);
            to(this.sinG.gain, 0); to(this.cosG.gain, 0);
            to(this.delay1.delayTime, 0.005 + W / 2); to(this.delay2.delayTime, 0.005 + W / 2);
            to(this.slope1.gain, pol * W / 2); to(this.slope2.gain, pol * W / 2);
            to(this.winAmt1.gain, 1); to(this.winAmt2.gain, 1);
            to(this.g1.gain, 0); to(this.g2.gain, 0);
        } else if (P.mode === 'vibrato') {
            zeroSaw();
            const depth = (P.chorusDepth * 0.4) / 1000;
            to(this.sinOsc.frequency, P.chorusRate * 2);
            to(this.delay1.delayTime, depth + 0.003);
            to(this.sinG.gain, depth); to(this.cosG.gain, 0);
            to(this.g1.gain, 1); to(this.g2.gain, 0);
        } else {
            zeroSaw();
            const depth = P.chorusDepth / 1000;
            to(this.sinOsc.frequency, P.chorusRate); to(this.cosOsc.frequency, P.chorusRate);
            to(this.delay1.delayTime, depth + 0.012); to(this.delay2.delayTime, depth + 0.012);
            to(this.sinG.gain, depth); to(this.cosG.gain, depth);
            to(this.g1.gain, 0.7); to(this.g2.gain, 0.7);
        }
        if (P.mode !== 'chorus') to(this.cosOsc.frequency, P.chorusRate);
    }

    destroy() {
        super.destroy();
        [this.sinOsc, this.cosOsc, this.sawOsc].forEach((o) => { try { o.stop(); o.disconnect(); } catch (e) {} });
        [this.delay1, this.delay2, this.g1, this.g2, this.sinG, this.cosG, this.slope1, this.slope2,
         this.winAmt1, this.winAmt2, this.shPhase2, this.shWin1, this.shWin2].forEach((n) => { try { n.disconnect(); } catch (e) {} });
    }
}

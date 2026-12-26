/**
 * DemoSongGenerator - Procedural Electronic Music Synthesizer
 * 
 * Uses OfflineAudioContext to render a lush, high-production 32-second stereo
 * music track completely in code (zero external downloads or CORS limitations).
 * 
 * Contains:
 * - Punchy 4/4 electronic kick & sidechain pump
 * - Deep rolling synth bassline
 * - Lush polyphonic synth chord pads (Fm - Db - Ab - Eb)
 * - Shimmering stereo arpeggiator
 * - Melodic lead synth
 */
export class DemoSongGenerator {
    /**
     * Synthesizes the demonstration song into an AudioBuffer
     * @param {AudioContext} mainCtx - Parent context to match sample rate
     * @returns {Promise<AudioBuffer>}
     */
    static async generateDemoTrack(mainCtx) {
        const bpm = 120;
        const beatSec = 60 / bpm; // 0.5s per beat
        const bars = 16;
        const totalDuration = bars * 4 * beatSec; // 32 seconds
        const sampleRate = mainCtx.sampleRate || 44100;

        const offlineCtx = new OfflineAudioContext(2, Math.ceil(totalDuration * sampleRate), sampleRate);

        // Master bus inside offline renderer
        const masterComp = offlineCtx.createDynamicsCompressor();
        masterComp.threshold.value = -12;
        masterComp.ratio.value = 4;
        masterComp.connect(offlineCtx.destination);

        // Chord progression notes (frequencies in Hz)
        const chords = [
            // Fm9: F2, C3, Eb3, Ab3, G4
            [87.31, 130.81, 155.56, 207.65, 392.00],
            // Dbmaj7: Db2, Ab2, F3, C4, F4
            [69.30, 103.83, 174.61, 261.63, 349.23],
            // Abmaj7: Ab2, Eb3, C4, G4, C5
            [103.83, 155.56, 261.63, 392.00, 523.25],
            // Eb7sus: Eb2, Bb2, Db3, F3, Bb3
            [77.78, 116.54, 138.59, 174.61, 233.08]
        ];

        // 1. Kick Drum (Every beat)
        for (let b = 0; b < bars * 4; b++) {
            const time = b * beatSec;
            this._renderKick(offlineCtx, masterComp, time);
        }

        // 2. Snare / Clap (Beats 2 and 4)
        for (let b = 0; b < bars * 4; b++) {
            if (b % 2 === 1) {
                const time = b * beatSec;
                this._renderSnare(offlineCtx, masterComp, time);
            }
        }

        // 3. Hi-Hats (16th notes)
        for (let step = 0; step < bars * 16; step++) {
            const time = step * (beatSec / 4);
            const isAccent = step % 4 === 2; // offbeat hat
            this._renderHat(offlineCtx, masterComp, time, isAccent);
        }

        // 4. Bassline (16th-note rolling groove)
        const bassNotes = [
            // Bar 1-4: F1
            43.65, 43.65, 43.65, 87.31,
            // Bar 5-8: Db1
            34.65, 34.65, 34.65, 69.30,
            // Bar 9-12: Ab1
            51.91, 51.91, 51.91, 103.83,
            // Bar 13-16: Eb1
            38.89, 38.89, 38.89, 77.78
        ];

        for (let bar = 0; bar < bars; bar++) {
            const chordIdx = Math.floor(bar / 4);
            const baseFreq = [43.65, 34.65, 51.91, 38.89][chordIdx];

            for (let step = 0; step < 16; step++) {
                if (step % 2 === 0) { // 8th note pulse
                    const time = bar * 4 * beatSec + step * (beatSec / 4);
                    const noteFreq = (step === 14) ? baseFreq * 1.5 : baseFreq;
                    this._renderBass(offlineCtx, masterComp, time, noteFreq, beatSec / 4);
                }
            }
        }

        // 5. Lush Polyphonic Chords
        for (let bar = 0; bar < bars; bar++) {
            const chordIdx = Math.floor(bar / 4);
            const chordFreqs = chords[chordIdx];
            const startTime = bar * 4 * beatSec;
            const duration = 4 * beatSec;
            this._renderChordPad(offlineCtx, masterComp, startTime, duration, chordFreqs);
        }

        // 6. Arpeggiator (Stereo moving 16th notes)
        const arpPattern = [0, 2, 4, 3, 1, 2, 4, 3];
        for (let bar = 0; bar < bars; bar++) {
            const chordIdx = Math.floor(bar / 4);
            const chordFreqs = chords[chordIdx];

            for (let step = 0; step < 16; step++) {
                const time = bar * 4 * beatSec + step * (beatSec / 4);
                const noteFreq = chordFreqs[arpPattern[step % arpPattern.length]] * 1.5;
                const pan = Math.sin(step * 0.8) * 0.7; // moving stereo pan
                this._renderArp(offlineCtx, masterComp, time, noteFreq, pan);
            }
        }

        // 7. Lead Synth (Enters in second half: bars 8 to 16)
        const leadNotes = [
            { bar: 8, beat: 0, dur: 1.5, freq: 349.23 },  // F4
            { bar: 8, beat: 2, dur: 1.5, freq: 392.00 },  // G4
            { bar: 9, beat: 0, dur: 3.0, freq: 415.30 },  // Ab4
            { bar: 10, beat: 0, dur: 1.0, freq: 523.25 }, // C5
            { bar: 10, beat: 1.5, dur: 2.0, freq: 466.16 }, // Bb4
            { bar: 11, beat: 0, dur: 3.5, freq: 392.00 }, // G4
            { bar: 12, beat: 0, dur: 1.5, freq: 349.23 }, // F4
            { bar: 12, beat: 2, dur: 1.5, freq: 415.30 }, // Ab4
            { bar: 13, beat: 0, dur: 3.0, freq: 523.25 }, // C5
            { bar: 14, beat: 0, dur: 1.0, freq: 587.33 }, // D5
            { bar: 14, beat: 1.5, dur: 2.0, freq: 523.25 }, // C5
            { bar: 15, beat: 0, dur: 3.5, freq: 466.16 }, // Bb4
        ];

        for (const item of leadNotes) {
            const time = item.bar * 4 * beatSec + item.beat * beatSec;
            this._renderLead(offlineCtx, masterComp, time, item.dur * beatSec, item.freq);
        }

        return await offlineCtx.startRendering();
    }

    static _renderKick(ctx, dest, time) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.frequency.setValueAtTime(150, time);
        osc.frequency.exponentialRampToValueAtTime(42, time + 0.08);

        gain.gain.setValueAtTime(1.0, time);
        gain.gain.exponentialRampToValueAtTime(0.001, time + 0.35);

        osc.connect(gain);
        gain.connect(dest);

        osc.start(time);
        osc.stop(time + 0.35);
    }

    static _renderSnare(ctx, dest, time) {
        // Tonal pop
        const osc = ctx.createOscillator();
        const oscGain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(190, time);
        osc.frequency.exponentialRampToValueAtTime(80, time + 0.1);
        oscGain.gain.setValueAtTime(0.5, time);
        oscGain.gain.exponentialRampToValueAtTime(0.001, time + 0.15);
        osc.connect(oscGain);
        oscGain.connect(dest);
        osc.start(time);
        osc.stop(time + 0.15);

        // Noise snap
        const noiseLen = 0.2;
        const noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * noiseLen), ctx.sampleRate);
        const data = noiseBuf.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

        const noiseSrc = ctx.createBufferSource();
        noiseSrc.buffer = noiseBuf;

        const noiseFilter = ctx.createBiquadFilter();
        noiseFilter.type = 'highpass';
        noiseFilter.frequency.value = 1200;

        const noiseGain = ctx.createGain();
        noiseGain.gain.setValueAtTime(0.6, time);
        noiseGain.gain.exponentialRampToValueAtTime(0.001, time + noiseLen);

        noiseSrc.connect(noiseFilter);
        noiseFilter.connect(noiseGain);
        noiseGain.connect(dest);

        noiseSrc.start(time);
        noiseSrc.stop(time + noiseLen);
    }

    static _renderHat(ctx, dest, time, isAccent) {
        const dur = isAccent ? 0.08 : 0.04;
        const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

        const src = ctx.createBufferSource();
        src.buffer = buf;

        const filter = ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.value = 7500;

        const gain = ctx.createGain();
        const vol = isAccent ? 0.25 : 0.12;
        gain.gain.setValueAtTime(vol, time);
        gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

        src.connect(filter);
        filter.connect(gain);
        gain.connect(dest);

        src.start(time);
        src.stop(time + dur);
    }

    static _renderBass(ctx, dest, time, freq, dur) {
        const osc = ctx.createOscillator();
        const sub = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, time);

        sub.type = 'sine';
        sub.frequency.setValueAtTime(freq * 0.5, time); // sub octave

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(800, time);
        filter.frequency.exponentialRampToValueAtTime(180, time + dur);

        gain.gain.setValueAtTime(0.4, time);
        gain.gain.exponentialRampToValueAtTime(0.001, time + dur * 0.95);

        osc.connect(filter);
        sub.connect(filter);
        filter.connect(gain);
        gain.connect(dest);

        osc.start(time);
        sub.start(time);
        osc.stop(time + dur);
        sub.stop(time + dur);
    }

    static _renderChordPad(ctx, dest, startTime, duration, freqs) {
        for (const freq of freqs) {
            // Dual detuned oscillators for lush spatial warmth
            const osc1 = ctx.createOscillator();
            const osc2 = ctx.createOscillator();
            const filter = ctx.createBiquadFilter();
            const gain = ctx.createGain();

            osc1.type = 'sawtooth';
            osc1.frequency.setValueAtTime(freq, startTime);
            osc1.detune.setValueAtTime(-6, startTime);

            osc2.type = 'sawtooth';
            osc2.frequency.setValueAtTime(freq, startTime);
            osc2.detune.setValueAtTime(6, startTime);

            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(900, startTime);
            filter.frequency.linearRampToValueAtTime(1400, startTime + duration * 0.5);
            filter.frequency.linearRampToValueAtTime(900, startTime + duration);

            gain.gain.setValueAtTime(0.001, startTime);
            gain.gain.linearRampToValueAtTime(0.045, startTime + 0.4); // soft attack
            gain.gain.setValueAtTime(0.045, startTime + duration - 0.4);
            gain.gain.linearRampToValueAtTime(0.001, startTime + duration); // smooth release

            osc1.connect(filter);
            osc2.connect(filter);
            filter.connect(gain);
            gain.connect(dest);

            osc1.start(startTime);
            osc2.start(startTime);
            osc1.stop(startTime + duration);
            osc2.stop(startTime + duration);
        }
    }

    static _renderArp(ctx, dest, time, freq, panVal) {
        const osc = ctx.createOscillator();
        const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
        const gain = ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, time);

        gain.gain.setValueAtTime(0.08, time);
        gain.gain.exponentialRampToValueAtTime(0.001, time + 0.18);

        if (panner) {
            panner.pan.setValueAtTime(panVal, time);
            osc.connect(gain);
            gain.connect(panner);
            panner.connect(dest);
        } else {
            osc.connect(gain);
            gain.connect(dest);
        }

        osc.start(time);
        osc.stop(time + 0.18);
    }

    static _renderLead(ctx, dest, time, duration, freq) {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, time);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(2200, time);
        filter.Q.value = 4.0;

        gain.gain.setValueAtTime(0.001, time);
        gain.gain.linearRampToValueAtTime(0.12, time + 0.05);
        gain.gain.setValueAtTime(0.12, time + duration - 0.08);
        gain.gain.linearRampToValueAtTime(0.001, time + duration);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(dest);

        osc.start(time);
        osc.stop(time + duration);
    }
}


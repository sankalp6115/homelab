import { AudioRack } from './AudioRack.js';
import { Spatial3DPlugin } from './plugins/Spatial3DPlugin.js';
import { ReverbPlugin } from './plugins/ReverbPlugin.js';
import { PingPongDelayPlugin } from './plugins/PingPongDelayPlugin.js';
import { PitchModulatorPlugin } from './plugins/PitchModulatorPlugin.js';
import { ToneShaperPlugin } from './plugins/ToneShaperPlugin.js';
import { DynamicsGluePlugin } from './plugins/DynamicsGluePlugin.js';
import { PRESETS, DEFAULT_PRESET } from './presets.js';

/**
 * Aura3D - drop-in 8D/3D engine for any Web Audio player.
 *
 *   const aura = new Aura3D(audioCtx);
 *   aura.attachMediaElement(audioEl);     // or: yourSourceNode.connect(aura.input)
 *   aura.output.connect(audioCtx.destination);
 *   aura.setPreset('classic8d');
 *   aura.setEnabled(false);               // instant A/B with the original
 */
export class Aura3D {
    constructor(ctx) {
        this.ctx = ctx;
        this.rack = new AudioRack(ctx);
        this.plugins = {
            toneshape: new ToneShaperPlugin(ctx, 'toneshape', '3D Tone Shaper & Air Exciter'),
            pitch: new PitchModulatorPlugin(ctx, 'pitch', 'Pitch Shifter & Dimensional Chorus'),
            spatial3d: new Spatial3DPlugin(ctx, 'spatial3d', '3D Spatial Orbit & Binaural HRTF'),
            delay: new PingPongDelayPlugin(ctx, 'delay', 'Spatial Ping-Pong Delay'),
            reverb: new ReverbPlugin(ctx, 'reverb', '3D Spatial Acoustic Reverb'),
            dynamics: new DynamicsGluePlugin(ctx, 'dynamics', 'Mastering Dynamics Glue')
        };
        ['toneshape', 'pitch', 'spatial3d', 'delay', 'reverb', 'dynamics'].forEach((k) => this.rack.addPlugin(this.plugins[k]));
        this.input = this.rack.rackInput;
        this.output = this.rack.rackOutput;
        this.presetKey = null;
    }

    attachMediaElement(el) {
        // createMediaElementSource may only be called once per element.
        // Cross-origin audio (CDN) needs el.crossOrigin = 'anonymous' + CORS headers, or output is silent.
        this._mediaSource = this._mediaSource || this.ctx.createMediaElementSource(el);
        this._mediaSource.connect(this.input);
        return this._mediaSource;
    }

    static get presets() { return PRESETS; }

    setPreset(key) {
        if (!PRESETS[key]) return false;
        this.rack.loadPreset(PRESETS[key]);
        this.presetKey = key;
        return true;
    }

    setEnabled(on) { this.rack.setGlobalBypass(!on); }
    isEnabled() { return !this.rack.isGlobalBypassed(); }
    setSpeed(secondsPerLap) { this.plugins.spatial3d.setParam('orbitPeriod', secondsPerLap); }
    setStyle(mode) { this.plugins.spatial3d.setParam('mode', mode); }
    setAutoLevel(on) { this.rack.setAutoLevel(on); }

    destroy() { this.rack.destroy(); }
}

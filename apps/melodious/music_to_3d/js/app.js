import { AudioRack } from './audio/AudioRack.js';
import { Spatial3DPlugin } from './audio/plugins/Spatial3DPlugin.js';
import { ReverbPlugin } from './audio/plugins/ReverbPlugin.js';
import { PingPongDelayPlugin } from './audio/plugins/PingPongDelayPlugin.js';
import { PitchModulatorPlugin } from './audio/plugins/PitchModulatorPlugin.js';
import { ToneShaperPlugin } from './audio/plugins/ToneShaperPlugin.js';
import { DynamicsGluePlugin } from './audio/plugins/DynamicsGluePlugin.js';
import { DemoSongGenerator } from './audio/DemoSongGenerator.js';
import { RadarVisualizer } from './ui/RadarVisualizer.js';
import { UIController } from './ui/UIController.js';

class App {
    constructor() {
        this.ctx = null;
        this.rack = null;
        this.plugins = {};
        this.analyser = null;
        this.masterGain = null;

        // Player state
        this.audioBuffer = null;
        this.sourceNode = null;
        this.isPlaying = false;
        this.startTime = 0;
        this.pauseOffset = 0;
        this.duration = 0;

        this.init();
    }

    async init() {
        // Initialize Web Audio Context (AudioContext starts suspended until user interaction)
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AudioContextClass({
            latencyHint: 'interactive'
        });

        // Master nodes
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.9;

        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 512;
        this.analyser.smoothingTimeConstant = 0.8;

        // Create Effect Rack
        this.rack = new AudioRack(this.ctx);

        // Instantiate Pro Audio Plugins
        this.plugins.toneshape = new ToneShaperPlugin(this.ctx, 'toneshape', '3D Tone Shaper & Air Exciter');
        this.plugins.spatial3d = new Spatial3DPlugin(this.ctx, 'spatial3d', '3D Spatial Orbit & Binaural HRTF');
        this.plugins.reverb = new ReverbPlugin(this.ctx, 'reverb', '3D Spatial Acoustic Reverb');
        this.plugins.delay = new PingPongDelayPlugin(this.ctx, 'delay', 'Spatial Ping-Pong Delay');
        this.plugins.pitch = new PitchModulatorPlugin(this.ctx, 'pitch', 'Pitch Shifter & Dimensional Chorus');
        this.plugins.dynamics = new DynamicsGluePlugin(this.ctx, 'dynamics', 'Mastering Dynamics Glue');

        // Add plugins to rack in initial studio-standard order:
        // [Tone EQ] -> [Pitch Mod] -> [3D Spatial Orbit] -> [Ping-Pong Delay] -> [Reverb] -> [Dynamics Glue]
        this.rack.addPlugin(this.plugins.toneshape);
        this.rack.addPlugin(this.plugins.pitch);
        this.rack.addPlugin(this.plugins.spatial3d);
        this.rack.addPlugin(this.plugins.delay);
        this.rack.addPlugin(this.plugins.reverb);
        this.rack.addPlugin(this.plugins.dynamics);

        // Wire rack to master output and visualizer
        this.rack.connect(this.masterGain);
        this.masterGain.connect(this.analyser);
        this.analyser.connect(this.ctx.destination);

        // Initialize 3D Radar Visualizer
        const canvas = document.getElementById('radar-canvas');
        this.visualizer = new RadarVisualizer(canvas, this.plugins.spatial3d, this.analyser);

        // Initialize UI Controller
        this.ui = new UIController({
            audioCtx: this.ctx,
            rack: this.rack,
            plugins: this.plugins,
            radarCanvas: canvas,
            onPlayDemo: () => this.loadDemoTrack(),
            onPlayFile: (file) => this.loadUserFile(file),
            onTogglePlay: () => this.togglePlay(),
            onSeek: (percent) => this.seek(percent),
            onVolume: (val) => { this.masterGain.gain.value = val; }
        });

        // Automatically synthesize and prepare demo song
        await this.loadDemoTrack(false);

        // Start playback progress loop
        this._updateProgress = this._updateProgress.bind(this);
        requestAnimationFrame(this._updateProgress);
    }

    async _ensureContextRunning() {
        if (this.ctx.state === 'suspended') {
            await this.ctx.resume();
        }
    }

    async loadDemoTrack(autoPlay = true) {
        const loadingIndicator = document.getElementById('loading-indicator');
        if (loadingIndicator) loadingIndicator.style.display = 'flex';

        try {
            // Synthesize pristine high-production demo song
            this.audioBuffer = await DemoSongGenerator.generateDemoTrack(this.ctx);
            this.duration = this.audioBuffer.duration;
            this.pauseOffset = 0;

            if (this.isPlaying) {
                this._stopSource();
                this._startSource(0);
            } else if (autoPlay) {
                await this.play();
            } else {
                this.ui.updatePlayerState(false, 0, this.duration);
            }
        } catch (err) {
            console.error('Error generating demo track:', err);
        } finally {
            if (loadingIndicator) loadingIndicator.style.display = 'none';
        }
    }

    async loadUserFile(file) {
        const loadingIndicator = document.getElementById('loading-indicator');
        if (loadingIndicator) loadingIndicator.style.display = 'flex';

        try {
            const arrayBuffer = await file.arrayBuffer();
            this.audioBuffer = await this.ctx.decodeAudioData(arrayBuffer);
            this.duration = this.audioBuffer.duration;
            this.pauseOffset = 0;

            if (this.isPlaying) {
                this._stopSource();
            }
            await this.play();
        } catch (err) {
            alert('Could not decode audio file: ' + err.message);
        } finally {
            if (loadingIndicator) loadingIndicator.style.display = 'none';
        }
    }

    async togglePlay() {
        if (this.isPlaying) {
            this.pause();
        } else {
            await this.play();
        }
    }

    async play() {
        if (!this.audioBuffer) return;
        await this._ensureContextRunning();

        this._startSource(this.pauseOffset);
        this.isPlaying = true;
        this.startTime = this.ctx.currentTime - this.pauseOffset;
        this.ui.updatePlayerState(true, this.pauseOffset, this.duration);
    }

    pause() {
        if (!this.isPlaying) return;
        this.pauseOffset = this.getCurrentTime();
        this._stopSource();
        this.isPlaying = false;
        this.ui.updatePlayerState(false, this.pauseOffset, this.duration);
    }

    seek(percent) {
        if (!this.duration) return;
        const targetTime = (percent / 100) * this.duration;
        this.pauseOffset = targetTime;

        if (this.isPlaying) {
            this._stopSource();
            this._startSource(targetTime);
            this.startTime = this.ctx.currentTime - targetTime;
        } else {
            this.ui.updatePlayerState(false, targetTime, this.duration);
        }
    }

    getCurrentTime() {
        if (!this.isPlaying) return this.pauseOffset;
        const elapsed = this.ctx.currentTime - this.startTime;
        return elapsed % this.duration; // loop modulo
    }

    _startSource(offset) {
        this.sourceNode = this.ctx.createBufferSource();
        this.sourceNode.buffer = this.audioBuffer;
        this.sourceNode.loop = true;

        // Connect source into the plugin rack input
        this.sourceNode.connect(this.rack.rackInput);

        const safeOffset = Math.max(0, Math.min(offset, this.duration));
        this.sourceNode.start(0, safeOffset);
    }

    _stopSource() {
        if (this.sourceNode) {
            try {
                this.sourceNode.stop();
                this.sourceNode.disconnect();
            } catch (e) {}
            this.sourceNode = null;
        }
    }

    _updateProgress() {
        if (this.isPlaying && this.duration > 0) {
            const cur = this.getCurrentTime();
            this.ui.updatePlayerState(true, cur, this.duration);
        }
        requestAnimationFrame(this._updateProgress);
    }
}

// Bootstrap on DOM ready
window.addEventListener('DOMContentLoaded', () => {
    window.app = new App();
});


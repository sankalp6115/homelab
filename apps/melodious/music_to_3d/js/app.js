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
        this.sourceMode = 'demo'; // 'demo' | 'file'
        this.audioBuffer = null;
        this.sourceNode = null;

        // Streaming HTMLAudioElement for user files (instant playback, no full-file decode wait)
        this.audioEl = new Audio();
        this.audioEl.crossOrigin = 'anonymous';
        this.mediaElementSource = null;

        // Playlist queue for user files
        this.queue = []; // Array of { name, url, file }
        this.currentIndex = -1;
        this.loopMode = 'all'; // 'all' | 'one' | 'off'

        this.isPlaying = false;
        this.startTime = 0;
        this.pauseOffset = 0;
        this.duration = 0;

        this.init();
    }

    async init() {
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

        // Studio-standard signal chain:
        // [Tone EQ] -> [Pitch Mod] -> [3D Spatial Orbit] -> [Ping-Pong Delay] -> [Reverb] -> [Dynamics Glue]
        this.rack.addPlugin(this.plugins.toneshape);
        this.rack.addPlugin(this.plugins.pitch);
        this.rack.addPlugin(this.plugins.spatial3d);
        this.rack.addPlugin(this.plugins.delay);
        this.rack.addPlugin(this.plugins.reverb);
        this.rack.addPlugin(this.plugins.dynamics);

        // Connect HTMLAudioElement source into the rack
        this.mediaElementSource = this.ctx.createMediaElementSource(this.audioEl);
        this.mediaElementSource.connect(this.rack.rackInput);

        this._setupAudioElementEvents();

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
            onPlayDemo: () => this.loadDemoTrack(true),
            onFilesSelected: (files) => this.addFilesToQueue(files),
            onTogglePlay: () => this.togglePlay(),
            onSeek: (percent) => this.seek(percent),
            onVolume: (val) => { this.masterGain.gain.value = val; },
            onPrevTrack: () => this.prevTrack(),
            onNextTrack: () => this.nextTrack(),
            onSelectTrack: (idx) => this.playTrackAt(idx),
            onCycleLoop: () => this.cycleLoopMode()
        });

        // Automatically synthesize and prepare demo song
        await this.loadDemoTrack(false);

        // Start playback progress loop
        this._updateProgress = this._updateProgress.bind(this);
        requestAnimationFrame(this._updateProgress);
    }

    _setupAudioElementEvents() {
        this.audioEl.addEventListener('loadedmetadata', () => {
            if (this.sourceMode === 'file') {
                this.duration = Number.isFinite(this.audioEl.duration) ? this.audioEl.duration : 0;
                this.ui.updatePlayerState(this.isPlaying, this.audioEl.currentTime, this.duration);
            }
        });

        this.audioEl.addEventListener('ended', () => {
            if (this.sourceMode !== 'file') return;
            if (this.loopMode === 'one') {
                this.audioEl.currentTime = 0;
                this.audioEl.play();
            } else if (this.queue.length > 1 || this.loopMode === 'all') {
                const isLast = this.currentIndex >= this.queue.length - 1;
                if (isLast && this.loopMode === 'off') {
                    this.isPlaying = false;
                    this.ui.updatePlayerState(false, this.duration, this.duration);
                } else {
                    this.nextTrack();
                }
            } else {
                this.isPlaying = false;
                this.ui.updatePlayerState(false, 0, this.duration);
            }
        });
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
            this.pause();
            this.sourceMode = 'demo';
            this.currentIndex = -1;
            this.ui.updateQueue(this.queue, this.currentIndex);
            this.ui.updateTrackMetadata(
                'Cybernetic Horizon (Procedural 3D Synth)',
                'Synthesized in Web Audio API'
            );

            if (!this.audioBuffer) {
                this.audioBuffer = await DemoSongGenerator.generateDemoTrack(this.ctx);
            }
            this.duration = this.audioBuffer.duration;
            this.pauseOffset = 0;

            if (autoPlay) {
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

    addFilesToQueue(fileList) {
        const files = Array.from(fileList).filter(f => f.type.startsWith('audio/') || /\.(mp3|wav|flac|ogg|m4a|aac|opus)$/i.test(f.name));
        if (files.length === 0) return;

        const firstNewIndex = this.queue.length;
        for (const file of files) {
            this.queue.push({
                name: file.name.replace(/\.[^/.]+$/, ''),
                url: URL.createObjectURL(file),
                file
            });
        }

        // Start playing immediately if we were on the demo or nothing was playing
        if (this.sourceMode === 'demo' || this.currentIndex === -1) {
            this.playTrackAt(firstNewIndex);
        } else {
            this.ui.updateQueue(this.queue, this.currentIndex);
        }
    }

    async playTrackAt(index) {
        if (index < 0 || index >= this.queue.length) return;

        this._stopDemoSource();
        this.sourceMode = 'file';
        this.currentIndex = index;

        const track = this.queue[index];
        this.audioEl.src = track.url;
        this.audioEl.currentTime = 0;
        this.pauseOffset = 0;
        this.duration = 0;

        this.ui.updateTrackMetadata(track.name, `Local Track ${index + 1} of ${this.queue.length}`);
        this.ui.updateQueue(this.queue, this.currentIndex);

        await this.play();
    }

    nextTrack() {
        if (this.queue.length === 0) return;
        const nextIdx = (this.currentIndex + 1) % this.queue.length;
        this.playTrackAt(nextIdx);
    }

    prevTrack() {
        if (this.queue.length === 0) return;
        if (this.sourceMode === 'file' && this.audioEl.currentTime > 3) {
            this.audioEl.currentTime = 0;
            return;
        }
        const prevIdx = (this.currentIndex - 1 + this.queue.length) % this.queue.length;
        this.playTrackAt(prevIdx);
    }

    cycleLoopMode() {
        const modes = ['all', 'one', 'off'];
        const next = modes[(modes.indexOf(this.loopMode) + 1) % modes.length];
        this.loopMode = next;
        if (this.sourceNode) {
            this.sourceNode.loop = (this.loopMode !== 'off');
        }
        this.ui.updateLoopMode(this.loopMode);
    }

    async togglePlay() {
        if (this.isPlaying) {
            this.pause();
        } else {
            await this.play();
        }
    }

    async play() {
        await this._ensureContextRunning();

        if (this.sourceMode === 'file') {
            if (!this.audioEl.src) return;
            await this.audioEl.play();
            this.isPlaying = true;
            this.ui.updatePlayerState(true, this.audioEl.currentTime, this.duration || this.audioEl.duration || 0);
        } else {
            if (!this.audioBuffer) return;
            this._startDemoSource(this.pauseOffset);
            this.isPlaying = true;
            this.startTime = this.ctx.currentTime - this.pauseOffset;
            this.ui.updatePlayerState(true, this.pauseOffset, this.duration);
        }
    }

    pause() {
        if (!this.isPlaying) return;

        if (this.sourceMode === 'file') {
            this.audioEl.pause();
            this.pauseOffset = this.audioEl.currentTime;
        } else {
            this.pauseOffset = this.getCurrentTime();
            this._stopDemoSource();
        }

        this.isPlaying = false;
        this.ui.updatePlayerState(false, this.pauseOffset, this.duration);
    }

    seek(percent) {
        const dur = this.sourceMode === 'file' ? (this.audioEl.duration || this.duration) : this.duration;
        if (!dur) return;
        const targetTime = (percent / 100) * dur;
        this.pauseOffset = targetTime;

        if (this.sourceMode === 'file') {
            this.audioEl.currentTime = targetTime;
            this.ui.updatePlayerState(this.isPlaying, targetTime, dur);
        } else {
            if (this.isPlaying) {
                this._stopDemoSource();
                this._startDemoSource(targetTime);
                this.startTime = this.ctx.currentTime - targetTime;
            } else {
                this.ui.updatePlayerState(false, targetTime, dur);
            }
        }
    }

    getCurrentTime() {
        if (this.sourceMode === 'file') {
            return this.audioEl.currentTime || 0;
        }
        if (!this.isPlaying) return this.pauseOffset;
        const elapsed = this.ctx.currentTime - this.startTime;
        return this.duration > 0 ? (elapsed % this.duration) : 0;
    }

    _startDemoSource(offset) {
        this._stopDemoSource();
        this.sourceNode = this.ctx.createBufferSource();
        this.sourceNode.buffer = this.audioBuffer;
        this.sourceNode.loop = (this.loopMode !== 'off');
        this.sourceNode.connect(this.rack.rackInput);

        const safeOffset = Math.max(0, Math.min(offset, this.duration));
        this.sourceNode.start(0, safeOffset);
    }

    _stopDemoSource() {
        if (this.sourceNode) {
            try {
                this.sourceNode.stop();
                this.sourceNode.disconnect();
            } catch (e) {}
            this.sourceNode = null;
        }
    }

    _updateProgress() {
        if (this.isPlaying) {
            const dur = this.sourceMode === 'file' ? (this.audioEl.duration || this.duration) : this.duration;
            if (dur > 0) {
                this.duration = dur;
                const cur = this.getCurrentTime();
                this.ui.updatePlayerState(true, cur, dur);
            }
        }
        requestAnimationFrame(this._updateProgress);
    }
}

window.addEventListener('DOMContentLoaded', () => {
    window.app = new App();
});

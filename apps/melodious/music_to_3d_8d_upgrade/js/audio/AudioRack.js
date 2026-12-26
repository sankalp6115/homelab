/**
 * AudioRack - Modular Effect Chain Sequence Manager
 * 
 * Manages an ordered sequence of AudioPlugins. Supports:
 * - Dynamic live reordering of audio nodes in real time
 * - Inserting, removing, bypassing individual plugins
 * - Master A/B comparison (Global Bypass)
 * - Complete preset loading, serialization, and deserialization
 * 
 * Signal Chain:
 * [Rack Input] -> [Plugin 1] -> [Plugin 2] -> ... -> [Plugin N] -> [Rack Output]
 */
export class AudioRack {
    /**
     * @param {AudioContext} audioCtx 
     */
    constructor(audioCtx) {
        if (!audioCtx) {
            throw new Error('[AudioRack] AudioContext is required.');
        }
        this.ctx = audioCtx;
        this.plugins = [];
        this.globalBypass = false;

        // Rack boundary nodes
        this.rackInput = this.ctx.createGain();
        this.rackOutput = this.ctx.createGain();
        this.chainOut = this.ctx.createGain();

        // Master bypass route for instant A/B comparison
        this.bypassGain = this.ctx.createGain();
        this.processedGain = this.ctx.createGain();
        this.bypassGain.gain.value = 0; // default not bypassed
        this.processedGain.gain.value = 1.0;
        this.bypassGain.connect(this.rackOutput);
        this.processedGain.connect(this.rackOutput);

        // Safety limiter + loudness match on the processed path only
        this.matchGain = this.ctx.createGain();
        this.limiter = this.ctx.createDynamicsCompressor();
        this.limiter.threshold.value = -2;
        this.limiter.knee.value = 0;
        this.limiter.ratio.value = 20;
        this.limiter.attack.value = 0.003;
        this.limiter.release.value = 0.1;
        this.chainOut.connect(this.matchGain);
        this.matchGain.connect(this.limiter);
        this.limiter.connect(this.processedGain);

        // Level meters (pre = raw input, post = end of effect chain)
        this.preAnalyser = this.ctx.createAnalyser();
        this.postAnalyser = this.ctx.createAnalyser();
        this.preAnalyser.fftSize = this.postAnalyser.fftSize = 4096;
        this.chainOut.connect(this.postAnalyser);
        this._bufPre = new Float32Array(4096);
        this._bufPost = new Float32Array(4096);
        this._ePre = 0;
        this._ePost = 0;
        this.autoLevel = true;
        this._levelTimer = setInterval(() => this._levelTick(), 100);

        // Listeners for rack events (for UI synchronization)
        this.listeners = new Set();
        this.rebuildRouting();
    }

    /**
     * Rebuilds the Web Audio routing graph according to this.plugins array order.
     */
    rebuildRouting() {
        // Drop ALL rackInput connections (the old code left a stale link to the previous
        // first plugin, so reordering created a parallel duplicate signal path)
        try { this.rackInput.disconnect(); } catch (e) {}
        this.rackInput.connect(this.bypassGain);
        this.rackInput.connect(this.preAnalyser);

        for (const plugin of this.plugins) {
            try { plugin.disconnect(); } catch (e) {}
        }

        if (this.plugins.length === 0) {
            this.rackInput.connect(this.chainOut);
            this._notifyChange();
            return;
        }

        this.rackInput.connect(this.plugins[0].inputNode);
        for (let i = 0; i < this.plugins.length - 1; i++) {
            this.plugins[i].connect(this.plugins[i + 1].inputNode);
        }
        this.plugins[this.plugins.length - 1].connect(this.chainOut);
        this._notifyChange();
    }

    /**
     * Auto loudness match: keeps the processed signal at the same average loudness as the
     * original so A/B is fair and effects never get dramatically louder than the source.
     */
    setAutoLevel(on) {
        this.autoLevel = !!on;
        if (!this.autoLevel) this.matchGain.gain.setTargetAtTime(1.0, this.ctx.currentTime, 0.2);
        this._notifyChange();
    }

    _levelTick() {
        if (!this.autoLevel) return;
        this.preAnalyser.getFloatTimeDomainData(this._bufPre);
        this.postAnalyser.getFloatTimeDomainData(this._bufPost);
        let a = 0, b = 0;
        for (let i = 0; i < this._bufPre.length; i++) {
            a += this._bufPre[i] * this._bufPre[i];
            b += this._bufPost[i] * this._bufPost[i];
        }
        a /= this._bufPre.length; b /= this._bufPost.length;
        const k = 1 - Math.exp(-0.1 / 1.5);   // ~1.5 s smoothing
        this._ePre += (a - this._ePre) * k;
        this._ePost += (b - this._ePost) * k;
        if (this._ePre > 1e-6 && this._ePost > 1e-8) {
            const target = Math.min(2.0, Math.max(0.35, Math.sqrt(this._ePre / this._ePost)));
            this.matchGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.15);
        }
    }

    destroy() {
        clearInterval(this._levelTimer);
        for (const p of this.plugins) p.destroy();
        this.plugins = [];
    }

    /**
     * Add plugin to the rack at a specific position
     * @param {BaseAudioPlugin} plugin 
     * @param {number} atIndex 
     */
    addPlugin(plugin, atIndex = -1) {
        if (atIndex < 0 || atIndex >= this.plugins.length) {
            this.plugins.push(plugin);
        } else {
            this.plugins.splice(atIndex, 0, plugin);
        }
        this.rebuildRouting();
    }

    /**
     * Remove plugin by ID
     * @param {string} pluginId 
     */
    removePlugin(pluginId) {
        const index = this.plugins.findIndex(p => p.id === pluginId);
        if (index !== -1) {
            const [removed] = this.plugins.splice(index, 1);
            removed.destroy();
            this.rebuildRouting();
        }
    }

    /**
     * Move plugin in chain to change processing sequence
     * @param {number} fromIndex 
     * @param {number} toIndex 
     */
    movePlugin(fromIndex, toIndex) {
        if (fromIndex < 0 || fromIndex >= this.plugins.length ||
            toIndex < 0 || toIndex >= this.plugins.length ||
            fromIndex === toIndex) {
            return false;
        }

        const [item] = this.plugins.splice(fromIndex, 1);
        this.plugins.splice(toIndex, 0, item);
        this.rebuildRouting();
        return true;
    }

    /**
     * Shift plugin earlier in chain
     */
    moveUp(index) {
        return this.movePlugin(index, index - 1);
    }

    /**
     * Shift plugin later in chain
     */
    moveDown(index) {
        return this.movePlugin(index, index + 1);
    }

    /**
     * Global bypass toggle for Instant A/B comparison (Enhanced 3D vs Pure Original Track)
     * @param {boolean} bypass 
     */
    setGlobalBypass(bypass) {
        this.globalBypass = !!bypass;
        const now = this.ctx.currentTime;
        const ramp = 0.03;

        if (this.globalBypass) {
            // Raw Original
            this.bypassGain.gain.setTargetAtTime(1.0, now, ramp);
            this.processedGain.gain.setTargetAtTime(0.0, now, ramp);
        } else {
            // Enhanced 3D Audio
            this.bypassGain.gain.setTargetAtTime(0.0, now, ramp);
            this.processedGain.gain.setTargetAtTime(1.0, now, ramp);
        }
        this._notifyChange();
    }

    isGlobalBypassed() {
        return this.globalBypass;
    }

    getPlugins() {
        return [...this.plugins];
    }

    getPlugin(id) {
        return this.plugins.find(p => p.id === id);
    }

    /**
     * Connect rack to audio target (e.g. Master Gain or Analyser)
     */
    connect(target) {
        this.rackOutput.connect(target);
    }

    /**
     * Export complete rack configuration
     */
    exportPreset() {
        return {
            globalBypass: this.globalBypass,
            plugins: this.plugins.map(p => p.getState())
        };
    }

    /**
     * Load preset into rack
     */
    loadPreset(presetData) {
        if (!presetData || !Array.isArray(presetData.plugins)) return;

        // If plugin order matches, update states; otherwise reorder
        const newOrder = [];
        for (const savedState of presetData.plugins) {
            const plugin = this.plugins.find(p => p.id === savedState.id);
            if (plugin) {
                plugin.setState(savedState);
                newOrder.push(plugin);
            }
        }

        // Keep any existing plugins that weren't in preset
        for (const plugin of this.plugins) {
            if (!newOrder.includes(plugin)) {
                newOrder.push(plugin);
            }
        }

        this.plugins = newOrder;
        this.rebuildRouting();
        if (presetData.globalBypass !== undefined) {
            this.setGlobalBypass(presetData.globalBypass);
        }
    }

    subscribe(callback) {
        this.listeners.add(callback);
        return () => this.listeners.delete(callback);
    }

    _notifyChange() {
        for (const cb of this.listeners) {
            try { cb(this); } catch (e) { console.error(e); }
        }
    }
}


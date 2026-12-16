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

        // Master bypass route for instant A/B comparison
        this.bypassGain = this.ctx.createGain();
        this.processedGain = this.ctx.createGain();

        this.rackInput.connect(this.bypassGain);
        this.bypassGain.connect(this.rackOutput);
        this.bypassGain.gain.value = 0; // default not bypassed

        this.processedGain.connect(this.rackOutput);
        this.processedGain.gain.value = 1.0;

        // Listeners for rack events (for UI synchronization)
        this.listeners = new Set();
    }

    /**
     * Rebuilds the Web Audio routing graph according to this.plugins array order.
     */
    rebuildRouting() {
        // Disconnect rack input from previous chain start
        try {
            this.rackInput.disconnect(this.processedGain);
        } catch (e) {}

        // Disconnect all plugins
        for (const plugin of this.plugins) {
            try {
                plugin.disconnect();
            } catch (e) {}
        }

        if (this.plugins.length === 0) {
            // Direct pass-through if rack is empty
            this.rackInput.connect(this.processedGain);
            this._notifyChange();
            return;
        }

        // Connect rackInput -> first plugin
        this.rackInput.connect(this.plugins[0].inputNode);

        // Chain each plugin to the next
        for (let i = 0; i < this.plugins.length - 1; i++) {
            this.plugins[i].connect(this.plugins[i + 1].inputNode);
        }

        // Connect last plugin -> processedGain -> rackOutput
        this.plugins[this.plugins.length - 1].connect(this.processedGain);

        this._notifyChange();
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


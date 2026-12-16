/**
 * BaseAudioPlugin - Standard Audio Plugin Architecture for Web Audio API
 * 
 * Provides dry/wet crossfading (equal-power), bypass routing, parameter management,
 * and automated click-free parameter smoothing.
 * 
 * Signal Flow:
 *              +---> [ Dry Gain ] -----------------------+
 *              |                                         |
 * [ InputNode ]+                                         +---> [ OutputNode ]
 *              |                                         |
 *              +---> [ Effect Nodes In...Out ] -> [ Wet Gain ]
 */
export class BaseAudioPlugin {
    /**
     * @param {AudioContext} audioCtx
     * @param {string} id - Unique identifier instance
     * @param {string} name - Display name
     * @param {string} category - Category (e.g. 'Spatial', 'Time', 'Modulation', 'Dynamics')
     */
    constructor(audioCtx, id, name, category = 'Effect') {
        if (!audioCtx) {
            throw new Error(`[BaseAudioPlugin] AudioContext is required.`);
        }
        this.ctx = audioCtx;
        this.id = id;
        this.name = name;
        this.category = category;
        this.enabled = true;
        this._wetDry = 1.0; // 0 = 100% dry, 1 = 100% wet

        // Master input and output nodes for this plugin module
        this.inputNode = this.ctx.createGain();
        this.outputNode = this.ctx.createGain();

        // Dry / Wet crossfade bus
        this.dryGain = this.ctx.createGain();
        this.wetGain = this.ctx.createGain();

        // Subclass should wire its internal chain between effectInput and effectOutput
        this.effectInput = this.ctx.createGain();
        this.effectOutput = this.ctx.createGain();

        // Wire baseline bus
        this.inputNode.connect(this.dryGain);
        this.dryGain.connect(this.outputNode);

        this.inputNode.connect(this.effectInput);
        this.effectOutput.connect(this.wetGain);
        this.wetGain.connect(this.outputNode);

        // Parameter schema registry: key -> { name, min, max, step, defaultValue, unit, type }
        this.paramDefinitions = {};
        this.params = {};

        // Update default gain staging
        this._updateDryWetGains();
    }

    /**
     * Define a parameter that the UI and automation engine can control
     */
    registerParam(key, { name, min = 0, max = 1, step = 0.01, defaultValue = 0.5, unit = '', type = 'number', options = [] }) {
        this.paramDefinitions[key] = { name, min, max, step, defaultValue, unit, type, options };
        this.params[key] = defaultValue;
    }

    /**
     * Set a parameter with smooth transition to prevent audio clicks
     * @param {string} key 
     * @param {any} value 
     * @param {number} rampTime - Smooth transition time in seconds
     */
    setParam(key, value, rampTime = 0.03) {
        if (!(key in this.paramDefinitions)) {
            console.warn(`[${this.name}] Unknown parameter: ${key}`);
            return;
        }
        this.params[key] = value;
        this.onParamChange(key, value, rampTime);
    }

    /**
     * Hook overridden by subclasses when a parameter changes
     */
    onParamChange(key, value, rampTime) {
        // To be implemented by subclasses
    }

    /**
     * Set Dry/Wet blend (0.0 to 1.0) using constant-power crossfading
     * to maintain uniform perceived acoustic energy across the blend.
     * @param {number} value 
     */
    setWetDry(value) {
        this._wetDry = Math.max(0, Math.min(1, value));
        this._updateDryWetGains();
    }

    getWetDry() {
        return this._wetDry;
    }

    /**
     * Toggle bypass state (soft mute wet signal and preserve unity dry signal)
     * @param {boolean} enabled 
     */
    setEnabled(enabled) {
        this.enabled = !!enabled;
        this._updateDryWetGains();
    }

    isEnabled() {
        return this.enabled;
    }

    _updateDryWetGains() {
        const now = this.ctx.currentTime;
        const ramp = 0.02;

        if (!this.enabled) {
            // Completely bypassed: pure dry, zero wet
            this.dryGain.gain.setTargetAtTime(1.0, now, ramp);
            this.wetGain.gain.setTargetAtTime(0.0, now, ramp);
            return;
        }

        // Constant-power crossfade:
        // Gain_dry = cos(wetDry * pi/2), Gain_wet = sin(wetDry * pi/2)
        const angle = this._wetDry * (Math.PI / 2);
        const dryVal = Math.cos(angle);
        const wetVal = Math.sin(angle);

        this.dryGain.gain.setTargetAtTime(dryVal, now, ramp);
        this.wetGain.gain.setTargetAtTime(wetVal, now, ramp);
    }

    /**
     * Export plugin state for saving presets or serialization
     */
    getState() {
        return {
            id: this.id,
            enabled: this.enabled,
            wetDry: this._wetDry,
            params: { ...this.params }
        };
    }

    /**
     * Restore plugin state from a preset
     */
    setState(state) {
        if (state.enabled !== undefined) this.setEnabled(state.enabled);
        if (state.wetDry !== undefined) this.setWetDry(state.wetDry);
        if (state.params) {
            for (const [key, val] of Object.entries(state.params)) {
                this.setParam(key, val, 0.05);
            }
        }
    }

    /**
     * Connect output to next node
     */
    connect(target) {
        this.outputNode.connect(target);
    }

    /**
     * Disconnect output
     */
    disconnect() {
        this.outputNode.disconnect();
    }

    /**
     * Lifecycle cleanup
     */
    destroy() {
        this.disconnect();
        this.inputNode.disconnect();
        this.dryGain.disconnect();
        this.wetGain.disconnect();
        this.effectInput.disconnect();
        this.effectOutput.disconnect();
    }
}


/**
 * UIController - Connects Web Audio Engine, Plugin Rack, and Player UI
 */
export class UIController {
    /**
     * @param {Object} options
     * @param {AudioContext} options.audioCtx
     * @param {AudioRack} options.rack
     * @param {Object} options.plugins
     * @param {HTMLCanvasElement} options.radarCanvas
     * @param {Function} options.onPlayDemo
     * @param {Function} options.onPlayFile
     * @param {Function} options.onTogglePlay
     * @param {Function} options.onSeek
     * @param {Function} options.onVolume
     */
    constructor(options) {
        this.ctx = options.audioCtx;
        this.rack = options.rack;
        this.plugins = options.plugins;
        this.callbacks = options;

        this.rackContainer = document.getElementById('plugin-rack-list');
        this.presetSelect = document.getElementById('preset-select');
        this.globalBypassBtn = document.getElementById('btn-global-bypass');
        this.playPauseBtn = document.getElementById('btn-play-pause');
        this.progressBar = document.getElementById('track-progress');
        this.timeDisplay = document.getElementById('time-display');
        this.volumeSlider = document.getElementById('volume-slider');
        this.fileInput = document.getElementById('file-input');
        this.trackTitle = document.getElementById('track-title');
        this.trackArtist = document.getElementById('track-artist');

        // Collapsed state tracking per plugin ID (all open by default)
        this.collapsedPlugins = new Set();

        this._setupPlayerEvents();
        this._setupRackEvents();
        this._setupPresets();
        this._setupMobileTabs();
        this._setupRackTools();
        this.renderRack();
    }

    _setupMobileTabs() {
        const tabPlayer = document.getElementById('tab-btn-player');
        const tabRack = document.getElementById('tab-btn-rack');
        const leftPanel = document.querySelector('.left-panel');
        const rightPanel = document.querySelector('.right-panel');

        if (!tabPlayer || !tabRack || !leftPanel || !rightPanel) return;

        const switchTab = (tab) => {
            if (tab === 'player') {
                tabPlayer.classList.add('active');
                tabRack.classList.remove('active');
                leftPanel.classList.add('tab-visible');
                rightPanel.classList.remove('tab-visible');
            } else {
                tabRack.classList.add('active');
                tabPlayer.classList.remove('active');
                rightPanel.classList.add('tab-visible');
                leftPanel.classList.remove('tab-visible');
            }
        };

        tabPlayer.addEventListener('click', () => switchTab('player'));
        tabRack.addEventListener('click', () => switchTab('rack'));

        // Default initial state for mobile
        leftPanel.classList.add('tab-visible');
    }

    _setupRackTools() {
        const collapseAllBtn = document.getElementById('btn-collapse-all');
        const expandAllBtn = document.getElementById('btn-expand-all');

        if (collapseAllBtn) {
            collapseAllBtn.addEventListener('click', () => {
                const plugins = this.rack.getPlugins();
                plugins.forEach(p => this.collapsedPlugins.add(p.id));
                this.renderRack();
            });
        }

        if (expandAllBtn) {
            expandAllBtn.addEventListener('click', () => {
                this.collapsedPlugins.clear();
                this.renderRack();
            });
        }
    }

    _setupPlayerEvents() {
        this.playPauseBtn.addEventListener('click', () => {
            if (this.callbacks.onTogglePlay) this.callbacks.onTogglePlay();
        });

        this.progressBar.addEventListener('input', (e) => {
            if (this.callbacks.onSeek) this.callbacks.onSeek(parseFloat(e.target.value));
        });

        this.volumeSlider.addEventListener('input', (e) => {
            if (this.callbacks.onVolume) this.callbacks.onVolume(parseFloat(e.target.value));
        });

        this.fileInput.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file && this.callbacks.onPlayFile) {
                this.callbacks.onPlayFile(file);
                this.trackTitle.textContent = file.name.replace(/\.[^/.]+$/, "");
                this.trackArtist.textContent = "Custom Local Audio";
            }
        });

        document.getElementById('btn-load-demo').addEventListener('click', () => {
            if (this.callbacks.onPlayDemo) {
                this.callbacks.onPlayDemo();
                this.trackTitle.textContent = "Cybernetic Horizon (Procedural 3D Synth)";
                this.trackArtist.textContent = "Synthesized in Web Audio API";
            }
        });

        // Global A/B bypass
        this.globalBypassBtn.addEventListener('click', () => {
            const isCurrentlyBypassed = this.rack.isGlobalBypassed();
            const newBypass = !isCurrentlyBypassed;
            this.rack.setGlobalBypass(newBypass);
            this._updateGlobalBypassButton();
        });
    }

    _updateGlobalBypassButton() {
        const bypassed = this.rack.isGlobalBypassed();
        if (bypassed) {
            this.globalBypassBtn.classList.remove('active-enhanced');
            this.globalBypassBtn.classList.add('bypassed');
            this.globalBypassBtn.innerHTML = `
                <span class="status-dot bypass-dot"></span>
                <span class="ab-btn-text">ORIGINAL (BYPASSED)</span>
            `;
        } else {
            this.globalBypassBtn.classList.remove('bypassed');
            this.globalBypassBtn.classList.add('active-enhanced');
            this.globalBypassBtn.innerHTML = `
                <span class="status-dot active-dot"></span>
                <span class="ab-btn-text">3D ENHANCED (ACTIVE)</span>
            `;
        }
    }

    _setupRackEvents() {
        this.rack.subscribe(() => {
            this.renderRack();
        });
    }

    _setupPresets() {
        const presets = {
            'orbit8d': {
                name: '🌀 8D Binaural Orbit (Headphone Masterpiece)',
                plugins: [
                    { id: 'toneshape', enabled: true, wetDry: 1.0, params: { subBoost: 4.0, midPresence: 1.0, airShimmer: 4.5 } },
                    { id: 'spatial3d', enabled: true, wetDry: 1.0, params: { mode: 'orbit', orbitSpeed: 0.28, radius: 2.8, elevationRange: 1.2, stereoSpread: 0.75 } },
                    { id: 'reverb', enabled: true, wetDry: 0.35, params: { decayTime: 2.5, preDelay: 30, damping: 8000, roomSize: 1.1 } },
                    { id: 'delay', enabled: false, wetDry: 0.25, params: { timeLeft: 350, timeRight: 500, feedback: 0.4, damping: 4500 } },
                    { id: 'pitch', enabled: false, wetDry: 0.5, params: { mode: 'chorus', chorusDepth: 8, chorusRate: 0.8 } },
                    { id: 'dynamics', enabled: true, wetDry: 1.0, params: { threshold: -16, ratio: 3.5, makeup: 1.25 } }
                ]
            },
            'cathedral': {
                name: '🏛️ Cathedral in the Cosmos (Deep 3D Space)',
                plugins: [
                    { id: 'spatial3d', enabled: true, wetDry: 1.0, params: { mode: 'spiral', orbitSpeed: 0.22, radius: 3.5, elevationRange: 2.5, stereoSpread: 0.9 } },
                    { id: 'delay', enabled: true, wetDry: 0.35, params: { timeLeft: 450, timeRight: 600, feedback: 0.55, damping: 3800 } },
                    { id: 'reverb', enabled: true, wetDry: 0.55, params: { decayTime: 4.8, preDelay: 45, damping: 6500, roomSize: 1.8 } },
                    { id: 'toneshape', enabled: true, wetDry: 1.0, params: { subBoost: 3.0, midPresence: 0.5, airShimmer: 5.0 } },
                    { id: 'pitch', enabled: false, wetDry: 0.5, params: { mode: 'chorus', chorusDepth: 8, chorusRate: 0.8 } },
                    { id: 'dynamics', enabled: true, wetDry: 1.0, params: { threshold: -18, ratio: 4.0, makeup: 1.35 } }
                ]
            },
            'cyberpunk': {
                name: '⚡ Cyberpunk Dimensional Echoes (Chorus + Pitch)',
                plugins: [
                    { id: 'pitch', enabled: true, wetDry: 0.65, params: { mode: 'chorus', chorusDepth: 14, chorusRate: 0.65, pitchSemitones: 0, fineTune: 0 } },
                    { id: 'toneshape', enabled: true, wetDry: 1.0, params: { subBoost: 6.0, midPresence: 2.0, airShimmer: 3.5 } },
                    { id: 'spatial3d', enabled: true, wetDry: 1.0, params: { mode: 'figure8', orbitSpeed: 0.45, radius: 2.5, elevationRange: 1.5, stereoSpread: 0.85 } },
                    { id: 'delay', enabled: true, wetDry: 0.40, params: { timeLeft: 250, timeRight: 375, feedback: 0.50, damping: 5500 } },
                    { id: 'reverb', enabled: true, wetDry: 0.28, params: { decayTime: 2.0, preDelay: 15, damping: 9000, roomSize: 1.0 } },
                    { id: 'dynamics', enabled: true, wetDry: 1.0, params: { threshold: -14, ratio: 4.0, makeup: 1.3 } }
                ]
            },
            'vertical_flyover': {
                name: '🚀 Floor-to-Ceiling 3D Flyover (Top <-> Bottom)',
                plugins: [
                    { id: 'toneshape', enabled: true, wetDry: 1.0, params: { subBoost: 4.0, midPresence: 1.0, airShimmer: 6.0 } },
                    { id: 'spatial3d', enabled: true, wetDry: 1.0, params: { mode: 'elevation_sweep', orbitSpeed: 0.4, radius: 2.2, elevationRange: 3.2, stereoSpread: 0.7 } },
                    { id: 'reverb', enabled: true, wetDry: 0.38, params: { decayTime: 3.2, preDelay: 20, damping: 8500, roomSize: 1.3 } },
                    { id: 'delay', enabled: false, wetDry: 0.2, params: { timeLeft: 300, timeRight: 400, feedback: 0.3, damping: 5000 } },
                    { id: 'pitch', enabled: false, wetDry: 0.5, params: { mode: 'pitch', pitchSemitones: 0, fineTune: 0 } },
                    { id: 'dynamics', enabled: true, wetDry: 1.0, params: { threshold: -15, ratio: 3.2, makeup: 1.2 } }
                ]
            },
            'studio_polish': {
                name: '🎧 Subtle Audiophile Studio Polish (Natural Width)',
                plugins: [
                    { id: 'toneshape', enabled: true, wetDry: 1.0, params: { subBoost: 2.5, midPresence: 0.5, airShimmer: 3.0 } },
                    { id: 'reverb', enabled: true, wetDry: 0.20, params: { decayTime: 1.4, preDelay: 20, damping: 11000, roomSize: 0.8 } },
                    { id: 'spatial3d', enabled: true, wetDry: 1.0, params: { mode: 'orbit', orbitSpeed: 0.12, radius: 1.8, elevationRange: 0.4, stereoSpread: 0.6 } },
                    { id: 'delay', enabled: false, wetDry: 0.15, params: { timeLeft: 200, timeRight: 300, feedback: 0.2, damping: 6000 } },
                    { id: 'pitch', enabled: false, wetDry: 0.3, params: { mode: 'chorus', chorusDepth: 5, chorusRate: 0.4 } },
                    { id: 'dynamics', enabled: true, wetDry: 1.0, params: { threshold: -18, ratio: 2.5, makeup: 1.15 } }
                ]
            }
        };

        this.presetSelect.innerHTML = Object.entries(presets).map(([k, p]) => `
            <option value="${k}">${p.name}</option>
        `).join('');

        this.presetSelect.addEventListener('change', (e) => {
            const key = e.target.value;
            if (presets[key]) {
                this.rack.loadPreset(presets[key]);
                this.renderRack();
            }
        });

        // Load default preset
        this.rack.loadPreset(presets['orbit8d']);
    }

    renderRack() {
        const plugins = this.rack.getPlugins();
        this.rackContainer.innerHTML = '';

        // Update badge count
        const activeCount = plugins.filter(p => p.isEnabled()).length;
        const countBadge = document.getElementById('rack-count-badge');
        if (countBadge) countBadge.textContent = `${activeCount}/${plugins.length}`;

        plugins.forEach((plugin, index) => {
            const isCollapsed = this.collapsedPlugins.has(plugin.id);
            const card = document.createElement('div');
            card.className = `plugin-card ${plugin.isEnabled() ? 'is-enabled' : 'is-bypassed'} ${isCollapsed ? 'is-collapsed' : ''}`;
            card.dataset.id = plugin.id;

            // Header: Position, Name, Category, Order buttons, Bypass toggle
            const header = document.createElement('div');
            header.className = 'plugin-header';
            header.title = 'Click to Collapse / Expand effect';

            const info = document.createElement('div');
            info.className = 'plugin-title-wrap';

            // Chevron toggle indicator
            const chevron = document.createElement('span');
            chevron.className = 'collapse-chevron';
            chevron.innerHTML = isCollapsed ? '▶' : '▼';

            // Summary text for collapsed mode
            const summarySpan = document.createElement('span');
            summarySpan.className = 'plugin-summary-pill';
            const wetText = `${Math.round(plugin.getWetDry() * 100)}% Wet`;
            let extraInfo = '';
            if (plugin.params.mode) extraInfo = ` • ${plugin.params.mode}`;
            else if (plugin.params.decayTime) extraInfo = ` • ${plugin.params.decayTime}s`;
            else if (plugin.params.timeLeft) extraInfo = ` • ${plugin.params.timeLeft}ms`;
            else if (plugin.params.subBoost !== undefined) extraInfo = ` • Sub +${plugin.params.subBoost}dB`;
            summarySpan.textContent = `${wetText}${extraInfo}`;

            info.appendChild(chevron);
            info.innerHTML += `
                <span class="chain-step">${index + 1}</span>
                <span class="plugin-name">${plugin.name}</span>
                <span class="category-badge badge-${plugin.category.toLowerCase()}">${plugin.category}</span>
            `;
            info.appendChild(summarySpan);

            // Toggle collapse when clicking header (except on action buttons)
            header.addEventListener('click', (e) => {
                if (e.target.closest('.plugin-actions')) return;
                if (this.collapsedPlugins.has(plugin.id)) {
                    this.collapsedPlugins.delete(plugin.id);
                } else {
                    this.collapsedPlugins.add(plugin.id);
                }
                this.renderRack();
            });

            const actions = document.createElement('div');
            actions.className = 'plugin-actions';

            // Sequence buttons (Up / Down)
            const upBtn = document.createElement('button');
            upBtn.className = 'btn-icon';
            upBtn.title = 'Move Earlier in Signal Chain';
            upBtn.innerHTML = '▲';
            upBtn.disabled = index === 0;
            upBtn.onclick = (e) => {
                e.stopPropagation();
                this.rack.moveUp(index);
            };

            const downBtn = document.createElement('button');
            downBtn.className = 'btn-icon';
            downBtn.title = 'Move Later in Signal Chain';
            downBtn.innerHTML = '▼';
            downBtn.disabled = index === plugins.length - 1;
            downBtn.onclick = (e) => {
                e.stopPropagation();
                this.rack.moveDown(index);
            };

            // Power / Bypass Switch
            const powerBtn = document.createElement('button');
            powerBtn.className = `btn-power ${plugin.isEnabled() ? 'on' : 'off'}`;
            powerBtn.title = plugin.isEnabled() ? 'Bypass Effect' : 'Enable Effect';
            powerBtn.innerHTML = `<span class="led"></span> <span class="btn-power-text">${plugin.isEnabled() ? 'ACTIVE' : 'BYPASS'}</span>`;
            powerBtn.onclick = (e) => {
                e.stopPropagation();
                plugin.setEnabled(!plugin.isEnabled());
                this.renderRack();
            };

            actions.appendChild(upBtn);
            actions.appendChild(downBtn);
            actions.appendChild(powerBtn);

            header.appendChild(info);
            header.appendChild(actions);
            card.appendChild(header);

            // Controls Body (hidden when collapsed)
            const body = document.createElement('div');
            body.className = 'plugin-body';

            // Wet / Dry Mix Row
            const wetDryRow = document.createElement('div');
            wetDryRow.className = 'param-row wet-dry-row';
            wetDryRow.innerHTML = `
                <div class="param-label-wrap">
                    <label>Dry / Wet Blend</label>
                    <span class="param-val">${Math.round(plugin.getWetDry() * 100)}%</span>
                </div>
                <input type="range" class="param-slider slider-wetdry" min="0" max="1" step="0.01" value="${plugin.getWetDry()}">
            `;
            const wdSlider = wetDryRow.querySelector('input');
            const wdVal = wetDryRow.querySelector('.param-val');
            wdSlider.oninput = (e) => {
                const val = parseFloat(e.target.value);
                plugin.setWetDry(val);
                wdVal.textContent = `${Math.round(val * 100)}%`;
            };
            body.appendChild(wetDryRow);

            // Custom Parameters Grid
            const paramsGrid = document.createElement('div');
            paramsGrid.className = 'params-grid';

            for (const [key, def] of Object.entries(plugin.paramDefinitions)) {
                const paramWrap = document.createElement('div');
                paramWrap.className = 'param-control';

                if (def.type === 'select') {
                    paramWrap.innerHTML = `
                        <label>${def.name}</label>
                        <select class="param-select">
                            ${def.options.map(opt => `
                                <option value="${opt.value}" ${plugin.params[key] === opt.value ? 'selected' : ''}>
                                    ${opt.label}
                                </option>
                            `).join('')}
                        </select>
                    `;
                    const select = paramWrap.querySelector('select');
                    select.onchange = (e) => {
                        plugin.setParam(key, e.target.value);
                    };
                } else {
                    const currentVal = plugin.params[key];
                    paramWrap.innerHTML = `
                        <div class="param-label-wrap">
                            <label>${def.name}</label>
                            <span class="param-val">${currentVal}${def.unit}</span>
                        </div>
                        <input type="range" class="param-slider" 
                            min="${def.min}" max="${def.max}" step="${def.step}" value="${currentVal}">
                    `;
                    const slider = paramWrap.querySelector('input');
                    const valDisplay = paramWrap.querySelector('.param-val');
                    slider.oninput = (e) => {
                        const val = parseFloat(e.target.value);
                        plugin.setParam(key, val);
                        valDisplay.textContent = `${val}${def.unit}`;
                    };
                }

                paramsGrid.appendChild(paramWrap);
            }

            body.appendChild(paramsGrid);
            card.appendChild(body);
            this.rackContainer.appendChild(card);
        });

        this._updateSignalFlowDiagram(plugins);
    }

    _updateSignalFlowDiagram(plugins) {
        const flowEl = document.getElementById('signal-flow-nodes');
        if (!flowEl) return;

        const isBypassed = this.rack.isGlobalBypassed();
        if (isBypassed) {
            flowEl.innerHTML = `
                <span class="flow-tag bypassed-flow">Source Track</span>
                <span class="flow-arrow bypassed-flow">════(Direct Bypass)════></span>
                <span class="flow-tag bypassed-flow">Master Output (Unprocessed)</span>
            `;
            return;
        }

        const items = ['Source Track'];
        plugins.forEach(p => {
            const status = p.isEnabled() ? '' : ' (Bypassed)';
            items.push(`${p.name}${status}`);
        });
        items.push('Master Out');

        flowEl.innerHTML = items.map((name, i) => `
            <span class="flow-tag ${i === 0 ? 'flow-source' : (i === items.length - 1 ? 'flow-dest' : '')}">
                ${name}
            </span>
            ${i < items.length - 1 ? '<span class="flow-arrow">→</span>' : ''}
        `).join('');
    }

    updatePlayerState(isPlaying, currentTime, duration) {
        this.playPauseBtn.innerHTML = isPlaying ? '❚❚ PAUSE' : '▶ PLAY';
        if (isPlaying) {
            this.playPauseBtn.classList.add('playing');
        } else {
            this.playPauseBtn.classList.remove('playing');
        }

        if (duration > 0) {
            this.progressBar.value = (currentTime / duration) * 100;
            const curM = Math.floor(currentTime / 60);
            const curS = Math.floor(currentTime % 60).toString().padStart(2, '0');
            const durM = Math.floor(duration / 60);
            const durS = Math.floor(duration % 60).toString().padStart(2, '0');
            this.timeDisplay.textContent = `${curM}:${curS} / ${durM}:${durS}`;
        }
    }
}


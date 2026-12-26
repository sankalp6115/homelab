import { PRESETS, DEFAULT_PRESET } from '../audio/presets.js';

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
        this._setupQuickPanel();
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
        this.presetSelect.innerHTML = Object.entries(PRESETS).map(([k, p]) => `
            <option value="${k}">${p.name}</option>
        `).join('');

        const apply = (key) => {
            if (!PRESETS[key]) return;
            this.rack.loadPreset(PRESETS[key]);
            this.presetSelect.value = key;
            try { localStorage.setItem('aura3d.preset', key); } catch (e) {}
            this.renderRack();
        };

        this.presetSelect.addEventListener('change', (e) => apply(e.target.value));

        let saved = null;
        try { saved = localStorage.getItem('aura3d.preset'); } catch (e) {}
        apply(PRESETS[saved] ? saved : DEFAULT_PRESET);
    }

    _setupQuickPanel() {
        const style = document.getElementById('q-style');
        const speed = document.getElementById('q-speed');
        const speedVal = document.getElementById('q-speed-val');
        const auto = document.getElementById('q-autolevel');
        const sp = this.plugins.spatial3d;
        if (!style || !speed || !auto || !sp) return;

        style.innerHTML = sp.paramDefinitions.mode.options.map(o => `<option value="${o.value}">${o.label}</option>`).join('');
        style.addEventListener('change', (e) => { sp.setParam('mode', e.target.value); this.renderRack(); });
        speed.addEventListener('input', (e) => {
            const v = parseFloat(e.target.value);
            sp.setParam('orbitPeriod', v);
            speedVal.textContent = `${v}s / lap`;
        });
        speed.addEventListener('change', () => this.renderRack());
        auto.addEventListener('change', (e) => this.rack.setAutoLevel(e.target.checked));

        this._syncQuickPanel = () => {
            style.value = sp.params.mode;
            speed.value = sp.params.orbitPeriod;
            speedVal.textContent = `${sp.params.orbitPeriod}s / lap`;
            auto.checked = this.rack.autoLevel;
        };
        this._syncQuickPanel();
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
        if (this._syncQuickPanel) this._syncQuickPanel();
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


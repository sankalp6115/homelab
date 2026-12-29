import React, { useEffect, useMemo, useRef } from 'react';
import { usePlayerStore, selectCurrentSong } from '../stores/usePlayerStore';
import { useProgressStore } from '../stores/useProgressStore';
import { RadarVisualizer } from '@aura3d/js/ui/RadarVisualizer.js';
import { UIController } from '@aura3d/js/ui/UIController.js';
import rawAuraCss from '@aura3d/css/style.css?inline';

function buildScopedCss(cssText) {
  const transformed = cssText
    .replace(/:root\b/g, ':scope')
    .replace(/\bhtml,\s*body\b/g, ':scope')
    .replace(/\bbody\b/g, ':scope')
    .replace(/\*\s*,\s*\*::before\s*,\s*\*::after/g, ':scope, :scope *, :scope *::before, :scope *::after')
    .replace(/::-webkit-scrollbar/g, ':scope::-webkit-scrollbar');

  return `@scope (.tuner-scope) {\n${transformed}\n}
.tuner-scope {
  --bg-dark: #222b40;
  --bg-surface: rgba(44, 56, 84, 0.88);
  --bg-card: rgba(56, 71, 105, 0.9);
  --bg-card-hover: rgba(68, 86, 125, 0.95);
  --border-subtle: rgba(255, 255, 255, 0.16);
  --border-focus: rgba(0, 240, 255, 0.5);
  --text-primary: #f6f9ff;
  --text-secondary: #c5d2ea;
  --text-muted: #93a4c4;
  background: rgba(34, 44, 68, 0.82);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 16px;
  box-shadow: 0 14px 42px rgba(0, 0, 0, 0.45);
  color: var(--text-primary);
  font-family: var(--font-sans, 'Inter', sans-serif);
  width: 100%;
  height: 100%;
  overflow-y: auto;
  overflow-x: hidden;
}
.tuner-scope .app-container {
  min-height: auto;
  max-width: 100%;
  padding: 10px;
}
.tuner-scope .studio-header {
  padding: 16px 24px;
}
.tuner-scope .studio-workspace {
  grid-template-columns: minmax(280px, 370px) minmax(0, 1fr);
  gap: 22px;
  padding: 24px;
}
.tuner-scope .panel-card {
  padding: 24px;
}
.tuner-scope .quick-8d {
  padding: 16px 20px;
}
.tuner-scope .signal-flow-bar {
  padding: 12px 18px;
}
.tuner-scope .plugin-header {
  padding: 16px 20px;
}
.tuner-scope .plugin-body {
  padding: 18px 20px;
}
.tuner-scope .plugin-card{
  padding: 8px;
}
.tuner-scope .plugin-card.is-enabled,
.tuner-scope .plugin-card.is-bypassed {
  border-left: 1px solid var(--border-subtle);
}
.tuner-scope .left-panel {
  width: 100% !important;
  max-width: 100% !important;
  top: 70px;
  max-height: calc(100vh - 210px);
}
.tuner-scope .right-panel {
  width: 100% !important;
  max-width: 100% !important;
  flex: 1 1 auto !important;
  min-width: 0 !important;
}
@media (max-width: 1024px) {
  .tuner-scope .studio-workspace {
    grid-template-columns: minmax(0, 1fr);
  }
}`;
}

const Tuner = () => {
  const auraEngine = usePlayerStore((s) => s.auraEngine);
  const currentSong = usePlayerStore(selectCurrentSong);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const volume = usePlayerStore((s) => s.volume);
  const setVolume = usePlayerStore((s) => s.setVolume);
  const togglePlayPause = usePlayerStore((s) => s.togglePlayPause);
  const seek = usePlayerStore((s) => s.seek);
  const currentTime = useProgressStore((s) => s.currentTime);
  const duration = useProgressStore((s) => s.duration);

  const uiRef = useRef(null);
  const canvasRef = useRef(null);
  const latestCallbacksRef = useRef({});
  latestCallbacksRef.current = {
    togglePlayPause,
    seek,
    setVolume,
    duration,
  };

  const scopedCss = useMemo(() => buildScopedCss(rawAuraCss), []);

  useEffect(() => {
    if (!auraEngine) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const visualizer = new RadarVisualizer(
      canvas,
      auraEngine.aura.plugins.spatial3d,
      auraEngine.analyser
    );

    const ui = new UIController({
      audioCtx: auraEngine.ctx,
      rack: auraEngine.aura.rack,
      plugins: auraEngine.aura.plugins,
      radarCanvas: canvas,
      onTogglePlay: () => latestCallbacksRef.current.togglePlayPause?.(),
      onSeek: (percent) => {
        const d = latestCallbacksRef.current.duration || 0;
        if (d > 0) latestCallbacksRef.current.seek?.((percent / 100) * d);
      },
      onVolume: (val) => {
        latestCallbacksRef.current.setVolume?.(Math.round(val * 100));
      },
    });

    uiRef.current = ui;

    const rafId = requestAnimationFrame(() => visualizer.resize());
    const timerId = setTimeout(() => visualizer.resize(), 250);

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      visualizer.resizeObserver?.disconnect();
      uiRef.current = null;
    };
  }, [auraEngine]);

  useEffect(() => {
    const ui = uiRef.current;
    if (!ui) return;
    ui.updatePlayerState(isPlaying, currentTime, duration || 0);
  }, [isPlaying, currentTime, duration]);

  useEffect(() => {
    const ui = uiRef.current;
    if (!ui) return;
    if (ui.trackTitle) {
      ui.trackTitle.textContent = currentSong?.title || 'No Track Loaded';
    }
    if (ui.trackArtist) {
      ui.trackArtist.textContent = currentSong?.artist || 'Melodious Player';
    }
    if (ui.volumeSlider) {
      ui.volumeSlider.value = String((volume ?? 40) / 100);
    }
  }, [currentSong, volume]);

  return (
    <div className="tuner-scope">
      <style>{scopedCss}</style>
      <div className="app-container">
        <header className="studio-header">
          <div className="brand">
            <div className="brand-logo">
              <span className="logo-orb"></span>
              <span className="logo-pulse"></span>
            </div>
            <div className="brand-text">
              <h1>AURA <span>3D</span></h1>
              <span className="brand-tag">PRO AUDIO SPATIAL ENHANCER &amp; PLUGIN RACK</span>
            </div>
          </div>

          <div className="header-center" style={{ display: 'none' }}>
            <button
              id="btn-global-bypass"
              type="button"
              className="ab-compare-btn active-enhanced"
              title="Click to instantly compare 3D Enhanced Audio vs Raw Original Sound"
            >
              <span className="status-dot active-dot"></span>
              <span className="ab-btn-text">3D ENHANCED (ACTIVE)</span>
            </button>
          </div>

          <div className="header-right">
            <div className="preset-selector-wrap">
              <label htmlFor="preset-select">PRESET:</label>
              <select id="preset-select" className="preset-dropdown"></select>
            </div>
          </div>
        </header>

        <nav className="mobile-tabs-bar" aria-label="Mobile View Switcher">
          <button id="tab-btn-player" type="button" className="tab-btn active" data-tab="player">
            <span className="tab-icon">🎧</span>
            <span className="tab-label">Radar &amp; Player</span>
          </button>
          <button id="tab-btn-rack" type="button" className="tab-btn" data-tab="rack">
            <span className="tab-icon">🎛️</span>
            <span className="tab-label">Effect Rack (<span id="rack-count-badge">6</span>)</span>
          </button>
        </nav>

        <main className="studio-workspace">
          <section className="left-panel">
            <div className="panel-card radar-card">
              <div className="card-header">
                <h2>3D SPATIAL RADAR &amp; BINAURAL FIELD</h2>
                <span className="headphone-badge">🎧 WEAR HEADPHONES</span>
              </div>
              <div className="radar-container" style={{ minHeight: '260px' }}>
                <canvas id="radar-canvas" ref={canvasRef}></canvas>
              </div>
              <div className="radar-legend">
                <span className="legend-item"><span className="dot dot-l"></span> Left Channel</span>
                <span className="legend-item"><span className="dot dot-r"></span> Right Channel</span>
                <span className="legend-item"><span className="dot dot-c"></span> Listener (You)</span>
                <span className="legend-item"><span className="dot dot-h"></span> Elevation Vector</span>
              </div>
            </div>

            <div className="panel-card player-card" style={{ display: 'none' }}>
              <div className="card-header">
                <h2>AUDIO TRANSPORT</h2>
                <span className="engine-badge">MELODIOUS LIVE INPUT</span>
              </div>

              <div className="track-info">
                <div className="track-vinyl">
                  <div className="vinyl-groove"></div>
                  <div className="vinyl-center"></div>
                </div>
                <div className="track-metadata">
                  <h3 id="track-title">{currentSong?.title || 'No Track Loaded'}</h3>
                  <p id="track-artist">{currentSong?.artist || 'Melodious Player'}</p>
                </div>
              </div>

              <div className="timeline-wrap">
                <input type="range" id="track-progress" className="scrubber" min="0" max="100" defaultValue="0" step="0.1" />
                <div className="time-readout">
                  <span id="time-display">0:00 / 0:00</span>
                  <span className="loop-badge">⟳ Synced with Melodious</span>
                </div>
              </div>

              <div className="transport-controls">
                <button id="btn-play-pause" type="button" className="btn-play">▶ PLAY</button>
                <div className="volume-wrap">
                  <span className="vol-icon">🔊</span>
                  <input type="range" id="volume-slider" className="vol-slider" min="0" max="1" step="0.01" defaultValue={(volume ?? 40) / 100} />
                </div>
              </div>

              <div className="source-picker-row" style={{ display: 'none' }}>
                <button id="btn-load-demo" type="button" className="btn-secondary">↺ Reset Demo Song</button>
                <label className="btn-upload">
                  <input type="file" id="file-input" accept="audio/*" style={{ display: 'none' }} />
                </label>
              </div>
            </div>
          </section>

          <section className="right-panel">
            <div className="panel-card rack-card">
              <div className="rack-header">
                <div className="rack-title-wrap">
                  <h2>DSP EFFECT CHAIN &amp; PLUGIN SEQUENCE</h2>
                  <p className="rack-subtitle">Customize parameters, wet/dry ratios, and click ▲/▼ to change node order in real time</p>
                </div>
                <div className="rack-tools">
                  <button id="btn-collapse-all" type="button" className="btn-tool" title="Collapse all effect cards">⊟ Collapse All</button>
                  <button id="btn-expand-all" type="button" className="btn-tool" title="Expand all effect cards">⊞ Expand All</button>
                </div>
              </div>

              <div className="quick-8d">
                <div className="q-group">
                  <label htmlFor="q-style">MOVEMENT</label>
                  <select id="q-style" className="param-select"></select>
                </div>
                <div className="q-group">
                  <label htmlFor="q-speed">SPEED <span id="q-speed-val" className="q-val">14s / lap</span></label>
                  <input type="range" id="q-speed" className="param-slider" min="3" max="40" step="0.5" defaultValue="14" />
                </div>
                <label className="q-check" title="Keeps processed loudness equal to the original so A/B is fair and nothing clips">
                  <input type="checkbox" id="q-autolevel" defaultChecked /> Auto level-match
                </label>
              </div>

              <div className="signal-flow-bar">
                <span className="flow-label">SIGNAL FLOW:</span>
                <div id="signal-flow-nodes" className="flow-nodes"></div>
              </div>

              <div id="plugin-rack-list" className="plugin-rack-list"></div>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
};

export default Tuner;

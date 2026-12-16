/**
 * RadarVisualizer - Real-time 3D Binaural Spatial Radar & Spectrum Display
 * 
 * Renders:
 * - 3D Perspective Radar with listener head in center
 * - Orbital trajectory trails for Left (cyan) and Right (magenta) stereo sources
 * - Height/Elevation vertical stems indicating sound traveling Top vs Bottom
 * - Real-time polar coordinates readout (Azimuth, Elevation, Distance)
 * - Frequency spectrum visualizer ring
 */
export class RadarVisualizer {
    /**
     * @param {HTMLCanvasElement} canvas 
     * @param {Spatial3DPlugin} spatialPlugin 
     * @param {AnalyserNode} analyserNode 
     */
    constructor(canvas, spatialPlugin, analyserNode) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.spatialPlugin = spatialPlugin;
        this.analyser = analyserNode;

        this.historyL = [];
        this.historyR = [];
        this.maxHistory = 45;

        this.freqData = new Uint8Array(this.analyser.frequencyBinCount);

        this.resize();
        window.addEventListener('resize', () => this.resize());

        // Automatically adapt when parent container resizes or tab becomes visible
        if (window.ResizeObserver && this.canvas.parentElement) {
            this.resizeObserver = new ResizeObserver(() => this.resize());
            this.resizeObserver.observe(this.canvas.parentElement);
        }

        this.render = this.render.bind(this);
        requestAnimationFrame(this.render);
    }

    resize() {
        const rect = this.canvas.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;
        const dpr = window.devicePixelRatio || 1;
        this.canvas.width = Math.floor(rect.width * dpr);
        this.canvas.height = Math.floor(rect.height * dpr);
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        this.width = rect.width;
        this.height = rect.height;
    }

    render() {
        const ctx = this.ctx;
        const w = this.width;
        const h = this.height;
        const cx = w / 2;
        const cy = h / 2 + 10;
        const radarRadius = Math.min(w, h) * 0.38;

        // Clear canvas with subtle motion blur
        ctx.fillStyle = 'rgba(10, 12, 18, 0.45)';
        ctx.fillRect(0, 0, w, h);

        // Fetch frequency spectrum
        this.analyser.getByteFrequencyData(this.freqData);

        // 1. Draw Background Grid & Concentric Distance Rings
        this._drawRadarRings(ctx, cx, cy, radarRadius);

        // 2. Draw Audio Spectrum Aura around radar perimeter
        this._drawSpectrumAura(ctx, cx, cy, radarRadius);

        // 3. Draw Central Listener Head / Headphone Symbol
        this._drawListenerHead(ctx, cx, cy);

        // 4. Retrieve Current 3D Spatial Positions
        if (this.spatialPlugin && this.spatialPlugin.enabled) {
            const coords = this.spatialPlugin.getCurrentCoords();

            // Project 3D coordinates (X, Y, Z) into 2.5D Isometric Radar View
            // X: -left / +right, Z: -front / +behind, Y: +top / -bottom
            const scale = radarRadius / 3.5;

            // Center source position
            const screenX_C = cx + coords.center.x * scale;
            const screenY_C = cy + coords.center.z * (scale * 0.65) - coords.center.y * (scale * 0.45);

            // Left ear channel position
            const screenX_L = cx + coords.left.x * scale;
            const screenY_L = cy + coords.left.z * (scale * 0.65) - coords.left.y * (scale * 0.45);

            // Right ear channel position
            const screenX_R = cx + coords.right.x * scale;
            const screenY_R = cy + coords.right.z * (scale * 0.65) - coords.right.y * (scale * 0.45);

            // Push trails
            this.historyL.push({ x: screenX_L, y: screenY_L });
            this.historyR.push({ x: screenX_R, y: screenY_R });
            if (this.historyL.length > this.maxHistory) this.historyL.shift();
            if (this.historyR.length > this.maxHistory) this.historyR.shift();

            // Draw motion trails
            this._drawTrail(ctx, this.historyL, 'rgba(0, 240, 255, ');
            this._drawTrail(ctx, this.historyR, 'rgba(255, 0, 128, ');

            // Draw elevation stem (vertical line connecting ground plane to 3D height)
            const groundY_C = cy + coords.center.z * (scale * 0.65);
            ctx.beginPath();
            ctx.strokeStyle = coords.center.y >= 0 ? 'rgba(0, 255, 180, 0.5)' : 'rgba(120, 100, 255, 0.5)';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([3, 3]);
            ctx.moveTo(screenX_C, groundY_C);
            ctx.lineTo(screenX_C, screenY_C);
            ctx.stroke();
            ctx.setLineDash([]);

            // Draw ground shadow ellipse
            ctx.beginPath();
            ctx.ellipse(screenX_C, groundY_C, 8, 4, 0, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
            ctx.fill();

            const single = coords.imageMode === 'center';
            // Draw stereo connecting axis between L and R
            if (!single) {
            ctx.beginPath();
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
            ctx.lineWidth = 1;
            ctx.moveTo(screenX_L, screenY_L);
            ctx.lineTo(screenX_R, screenY_R);
            ctx.stroke();
            }

            if (single) {
                // Center Orbit mode: one moving source
                this._drawSoundOrb(ctx, screenX_C, screenY_C, '#00ffb0', '●');
            } else {
                this._drawSoundOrb(ctx, screenX_L, screenY_L, '#00f0ff', 'L');
                this._drawSoundOrb(ctx, screenX_R, screenY_R, '#ff007f', 'R');
            }

            // Draw Heads-Up Display Telemetry
            this._drawHUDTelemetry(ctx, coords);
        }

        requestAnimationFrame(this.render);
    }

    _drawRadarRings(ctx, cx, cy, radius) {
        // Oval rings to simulate 3D horizontal floor plane
        const ringSteps = [0.33, 0.66, 1.0];
        ctx.lineWidth = 1;

        for (const step of ringSteps) {
            ctx.beginPath();
            ctx.ellipse(cx, cy, radius * step, radius * step * 0.65, 0, 0, Math.PI * 2);
            ctx.strokeStyle = step === 1.0 ? 'rgba(0, 200, 255, 0.25)' : 'rgba(255, 255, 255, 0.08)';
            ctx.stroke();
        }

        // Cardinal Axes
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
        // Left - Right
        ctx.moveTo(cx - radius, cy);
        ctx.lineTo(cx + radius, cy);
        // Front - Back
        ctx.moveTo(cx, cy - radius * 0.65);
        ctx.lineTo(cx, cy + radius * 0.65);
        ctx.stroke();

        // Cardinal Direction Labels
        ctx.font = '10px "Inter", "Segoe UI", sans-serif';
        ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
        ctx.textAlign = 'center';
        ctx.fillText('FRONT (Z-)', cx, cy - radius * 0.65 - 8);
        ctx.fillText('REAR (Z+)', cx, cy + radius * 0.65 + 14);
        ctx.textAlign = 'right';
        ctx.fillText('LEFT (X-)', cx - radius - 8, cy + 4);
        ctx.textAlign = 'left';
        ctx.fillText('RIGHT (X+)', cx + radius + 8, cy + 4);
    }

    _drawSpectrumAura(ctx, cx, cy, radius) {
        const numBars = 48;
        const step = Math.floor(this.freqData.length / numBars);

        ctx.save();
        ctx.translate(cx, cy);

        for (let i = 0; i < numBars; i++) {
            const angle = (i / numBars) * Math.PI * 2;
            const val = this.freqData[i * step] / 255;
            const barLen = val * 26;

            const rx = radius + 12;
            const ry = (radius + 12) * 0.65;

            const x1 = Math.cos(angle) * rx;
            const y1 = Math.sin(angle) * ry;
            const x2 = Math.cos(angle) * (rx + barLen);
            const y2 = Math.sin(angle) * (ry + barLen * 0.65);

            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.strokeStyle = `hsla(${180 + val * 100}, 100%, 60%, ${0.2 + val * 0.6})`;
            ctx.lineWidth = 2;
            ctx.stroke();
        }

        ctx.restore();
    }

    _drawListenerHead(ctx, cx, cy) {
        // Head circle
        ctx.beginPath();
        ctx.arc(cx, cy, 14, 0, Math.PI * 2);
        ctx.fillStyle = '#1e2433';
        ctx.fill();
        ctx.strokeStyle = '#00f0ff';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Nose pointing Forward (up on screen)
        ctx.beginPath();
        ctx.moveTo(cx - 3, cy - 13);
        ctx.lineTo(cx, cy - 19);
        ctx.lineTo(cx + 3, cy - 13);
        ctx.fillStyle = '#00f0ff';
        ctx.fill();

        // Left ear cup
        ctx.beginPath();
        if (ctx.roundRect) {
            ctx.roundRect(cx - 17, cy - 5, 4, 10, 2);
        } else {
            ctx.rect(cx - 17, cy - 5, 4, 10);
        }
        ctx.fillStyle = '#00f0ff';
        ctx.fill();

        // Right ear cup
        ctx.beginPath();
        if (ctx.roundRect) {
            ctx.roundRect(cx + 13, cy - 5, 4, 10, 2);
        } else {
            ctx.rect(cx + 13, cy - 5, 4, 10);
        }
        ctx.fillStyle = '#ff007f';
        ctx.fill();

        // Headphone headband
        ctx.beginPath();
        ctx.arc(cx, cy, 16, Math.PI, 0, true);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
        ctx.lineWidth = 2;
        ctx.stroke();
    }

    _drawTrail(ctx, history, colorPrefix) {
        if (history.length < 2) return;
        ctx.lineWidth = 2;
        for (let i = 1; i < history.length; i++) {
            const alpha = (i / history.length) * 0.6;
            ctx.beginPath();
            ctx.strokeStyle = `${colorPrefix}${alpha})`;
            ctx.moveTo(history[i - 1].x, history[i - 1].y);
            ctx.lineTo(history[i].x, history[i].y);
            ctx.stroke();
        }
    }

    _drawSoundOrb(ctx, x, y, color, label) {
        // Outer glow
        const glow = ctx.createRadialGradient(x, y, 2, x, y, 16);
        glow.addColorStop(0, color);
        glow.addColorStop(0.5, 'rgba(0,0,0,0.1)');
        glow.addColorStop(1, 'rgba(0,0,0,0)');

        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(x, y, 16, 0, Math.PI * 2);
        ctx.fill();

        // Core orb
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.shadowColor = color;
        ctx.shadowBlur = 10;
        ctx.fill();
        ctx.shadowBlur = 0;

        // Label
        ctx.font = 'bold 8px monospace';
        ctx.fillStyle = '#0a0d14';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, x, y);
    }

    _drawHUDTelemetry(ctx, coords) {
        const hudX = 16;
        const hudY = 24;

        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';

        // 3D Direction Telemetry
        ctx.font = '11px "JetBrains Mono", monospace';
        ctx.fillStyle = '#00f0ff';
        ctx.fillText(`AZIMUTH:   ${Math.round(coords.azimuthDeg)}°`, hudX, hudY);

        const elevSign = coords.elevationDeg >= 0 ? '+' : '';
        const elevTag = coords.elevationDeg > 15 ? '▲ TOP' : (coords.elevationDeg < -15 ? '▼ BOTTOM' : '● EYE LEVEL');
        ctx.fillStyle = coords.elevationDeg >= 0 ? '#00ffb0' : '#a288ff';
        ctx.fillText(`ELEVATION: ${elevSign}${Math.round(coords.elevationDeg)}° (${elevTag})`, hudX, hudY + 16);

        ctx.fillStyle = '#ffaa00';
        ctx.fillText(`DISTANCE:  ${coords.distance.toFixed(1)}m`, hudX, hudY + 32);

        // Position coordinates XYZ
        ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.font = '10px monospace';
        ctx.fillText(`X:${coords.center.x.toFixed(2)} Y:${coords.center.y.toFixed(2)} Z:${coords.center.z.toFixed(2)}`, hudX, hudY + 48);
    }
}

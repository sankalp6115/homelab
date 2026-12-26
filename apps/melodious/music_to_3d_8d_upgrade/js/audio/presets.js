/**
 * AURA 3D presets. Each preset lists the plugins in signal order.
 * Anything not listed keeps its current state (but is moved to the end of the chain).
 * Typical "real" 8D tracks use 10-20 s per lap - much slower than most people expect.
 */
const off = (id, params = {}) => ({ id, enabled: false, wetDry: 0.3, params });
const tone = (sub, pres, air) => ({ id: 'toneshape', enabled: true, wetDry: 1.0, params: { subBoost: sub, midPresence: pres, airShimmer: air } });
const glue = (thr = -14, ratio = 2.5) => ({ id: 'dynamics', enabled: true, wetDry: 1.0, params: { threshold: thr, ratio, makeup: 1.0 } });
const verb = (wet, p) => ({ id: 'reverb', enabled: true, wetDry: wet, params: { preDelay: 22, damping: 7500, lowCut: 200, roomSize: 1.0, ...p } });
const spat = (p) => ({ id: 'spatial3d', enabled: true, wetDry: 1.0, params: {
    mode: 'orbit', imageMode: 'full', direction: 'cw', orbitPeriod: 14, radius: 2.5, elevationSwing: 8,
    stereoWidth: 40, bedLevel: 1.0, bassKeep: 140, rearCutoff: 6500, manualAzimuth: 0, manualElevation: 0, ...p } });

export const DEFAULT_PRESET = 'classic8d';

export const PRESETS = {
    classic8d: {
        name: '🌀 Classic 8D (whole mix orbits you)',
        plugins: [tone(2, 0.5, 2.5), spat({ orbitPeriod: 14 }), verb(0.28, { decayTime: 2.2 }),
                  off('delay'), off('pitch'), glue()]
    },
    centerOrbit: {
        name: '🎯 Center Orbit (vocals & drums circle, wide bed stays)',
        plugins: [tone(2, 0.5, 2.5), spat({ imageMode: 'center', orbitPeriod: 12, elevationSwing: 6 }),
                  verb(0.25, { decayTime: 2.0 }), off('delay'), off('pitch'), glue()]
    },
    dreamSpiral: {
        name: '🌌 Dream Spiral (slow, spacious, up & down)',
        plugins: [tone(2, 0, 3.5), spat({ mode: 'spiral', orbitPeriod: 22, elevationSwing: 28, stereoWidth: 50, radius: 3.5 }),
                  verb(0.42, { decayTime: 3.8, roomSize: 1.4, preDelay: 35 }),
                  { id: 'delay', enabled: true, wetDry: 0.18, params: { timeLeft: 375, timeRight: 500, feedback: 0.35, damping: 4000 } },
                  off('pitch'), glue(-16, 2.5)]
    },
    slowDrift: {
        name: '🌊 Slow Drift (subtle everyday listening)',
        plugins: [tone(1.5, 0.5, 2), spat({ orbitPeriod: 30, elevationSwing: 5, stereoWidth: 55 }),
                  verb(0.20, { decayTime: 1.8, roomSize: 0.9 }), off('delay'), off('pitch'), glue(-16, 2)]
    },
    fastSwirl: {
        name: '⚡ Fast Swirl (energetic figure-8)',
        plugins: [tone(3, 1, 3), spat({ mode: 'figure8', orbitPeriod: 7, elevationSwing: 20, stereoWidth: 35 }),
                  verb(0.22, { decayTime: 1.6 }), off('delay'), off('pitch'), glue()]
    },
    flyover: {
        name: '🚀 Fly-Over (front → overhead → behind)',
        plugins: [tone(2, 0.5, 4), spat({ mode: 'flyover', orbitPeriod: 12, radius: 2.5 }),
                  verb(0.30, { decayTime: 2.4 }), off('delay'), off('pitch'), glue()]
    },
    headphoneRoom: {
        name: '🎧 Headphone Room (no rotation, speakers in front)',
        plugins: [tone(1.5, 0.5, 1.5), spat({ mode: 'manual', manualAzimuth: 0, manualElevation: 0, stereoWidth: 60, rearCutoff: 20000 }),
                  verb(0.16, { decayTime: 1.2, roomSize: 0.8 }), off('delay'), off('pitch'), glue(-16, 2)]
    }
};
